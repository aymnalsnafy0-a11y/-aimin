import {existsSync,readFileSync} from 'node:fs';

const levels=['A1','A2','B1','B2','C1'];
const steps=['recall','test','sentence','conversation','writing','review'];
const intervals=[1,3,7,14,30];
const day=86400000;
const source=new URL('./data/oxford5000.csv',import.meta.url);
let cachedWords;

function curriculum(){
  if(cachedWords)return cachedWords;
  if(!existsSync(source))return [];
  const words=readFileSync(source,'utf8').split(/\r?\n/).slice(1).flatMap(line=>{
    const match=line.match(/^([^,"]+),(A1|A2|B1|B2|C1),(.+)$/);
    if(!match)return [];
    const [,word,level,pos]=match;
    return [{word,level,pos:pos.replace(/^"|"$/g,'')}];
  });
  cachedWords=[...new Map(words.map(item=>[key(item),item])).values()].sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level));
  return cachedWords;
}
const key=item=>item.level+':'+item.word+':'+item.pos;
const normalize=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'});
export const dailyLimit=30;

export function dailyOxford(db,count,date=dayFormat.format(new Date()),words=curriculum()){
  const unique=new Map();
  for(const item of words){
    if(item.level==='A1'&&!unique.has(item.word.toLowerCase()))unique.set(item.word.toLowerCase(),item);
  }
  const available=Math.min(dailyLimit,unique.size);
  const read=db.prepare('SELECT items FROM english_daily WHERE date=?');
  let saved=read.get(date);
  if(!saved&&count!==undefined){
    if(!Number.isInteger(count)||count<1||count>available)throw Error('عدد الكلمات خارج النطاق');
    const lastUsed=new Map();
    for(const row of db.prepare('SELECT date,items FROM english_daily ORDER BY date').all()){
      for(const item of JSON.parse(row.items))lastUsed.set(item.word.toLowerCase(),row.date);
    }
    const progress=new Map(db.prepare('SELECT id,stage FROM english_progress').all().map(row=>[row.id,row.stage]));
    const rank=item=>lastUsed.get(item.word.toLowerCase())||'';
    const selected=[...unique.values()].map(item=>({...item,tie:Math.random()}))
      .sort((a,b)=>rank(a).localeCompare(rank(b))||Number(progress.has(key(a)))-Number(progress.has(key(b)))||a.tie-b.tie)
      .slice(0,count).map(({tie,...item})=>item);
    db.prepare('INSERT INTO english_daily(date,items) VALUES(?,?)').run(date,JSON.stringify(selected));
    saved=read.get(date);
  }
  return {date,available,items:saved?JSON.parse(saved.items):[]};
}

export const englishResultTool={
  name:'record_english_attempt',
  description:'Record one actual scored Oxford attempt. Use only the item id and next stage from the course context. Use review only for a due item. Never call on your own examples.',
  parameters:{type:'OBJECT',required:['id','step','correct'],properties:{
    id:{type:'STRING'},step:{type:'STRING',enum:steps},correct:{type:'BOOLEAN'}
  }}
};

export function englishCoach(db,words=curriculum(),dailyItems=[]){
  const select=db.prepare('SELECT * FROM english_progress');
  const save=db.prepare(`INSERT INTO english_progress(id,stage,errors,last_answer,due,review_round)
    VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET stage=excluded.stage,errors=excluded.errors,
    last_answer=excluded.last_answer,due=excluded.due,review_round=excluded.review_round`);
  const groups=levels.flatMap(level=>{
    const items=words.filter(item=>item.level===level);
    return Array.from({length:Math.ceil(items.length/20)},(_,index)=>items.slice(index*20,index*20+20));
  });
  let scoredThisTurn=false;
  function snapshot(){
    const rows=new Map(select.all().map(row=>[row.id,row]));
    const describe=item=>{
      const id=key(item), row=rows.get(id);
      return {...item,id,next:steps[row?.stage??0],errors:row?.errors??0};
    };
    const due=words.filter(item=>{
      const row=rows.get(key(item));
      return row && row.stage===5 && row.due<=Date.now();
    }).sort((a,b)=>rows.get(key(b)).errors-rows.get(key(a)).errors||rows.get(key(a)).due-rows.get(key(b)).due).slice(0,5).map(describe);
    const groupIndex=groups.findIndex(items=>items.filter(item=>rows.get(key(item))?.stage===5).length<Math.ceil(items.length*.8));
    const group=dailyItems.length?dailyItems:groups[groupIndex]??[];
    const remedial=(dailyItems.length?[]:groups.slice(0,groupIndex<0?groups.length:groupIndex).flat())
      .filter(item=>rows.get(key(item))?.stage!==5)
      .map(describe).sort((a,b)=>b.errors-a.errors).slice(0,5);
    return {group:group.map(describe),due,remedial,mastered:group.filter(item=>rows.get(key(item))?.stage===5).length,total:group.length};
  }
  return {
    context(){
      const daily=dailyItems.length?' This is the fixed A1 list for today. Introduce the list briefly, then start the first unfinished word. Teach new words only from this list. Keep the same list after 80%; use that score for your report and strengthen remaining words. Older due words are only for review.':'';
      return 'Oxford data follows as reference only. The next milestones are recall of meaning, a separate test, original sentence, extended conversation answer, and a written paragraph. Review is only for due items. Remedial items are unfinished words from previous groups; practice their listed stage along with due and new items. On success or error use the provided tool if available; do not claim saving when it is absent.'+daily+' '+JSON.stringify(snapshot());
    },
    nextTurn(){scoredThisTurn=false;},
    assess(args,evidence,typed,reviewOnly=false){
      const answer=normalize(evidence);
      if(scoredThisTurn||!answer||typeof args?.correct!=='boolean'||(args.step==='writing'&&!typed))throw Error('A fresh learner attempt is required');
      const state=snapshot();
      const items=args.step==='review'?state.due:reviewOnly?state.remedial:[...state.group,...state.remedial];
      const item=items.find(word=>word.id===args.id&&word.next===args.step);
      if(!item)throw Error('Oxford item or stage is unavailable');
      const row=db.prepare('SELECT * FROM english_progress WHERE id=?').get(item.id);
      if(row?.last_answer===answer)throw Error('Ask for a different example');
      const isReview=args.step==='review';
      const stage=(row?.stage??0)+Number(args.correct&&!isReview);
      const round=isReview?(args.correct?Math.min(intervals.length-1,row.review_round+1):0):0;
      const due=stage===5?Date.now()+(isReview&&!args.correct?600000:intervals[round]*day):0;
      save.run(item.id,stage,item.errors+Number(!args.correct),answer,due,round);
      scoredThisTurn=true;
      const updated=snapshot();
      return {saved:true,next:steps[stage],mastered:stage===5,course:updated};
    }
  };
}
