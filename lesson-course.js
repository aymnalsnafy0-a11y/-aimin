import {createEmptyCard,fsrs,Rating} from 'ts-fsrs';
const scheduler=fsrs();
const steps={
  words:'Teach this word: pronounce it, explain its meaning and use in Arabic, and ask the learner for a new example or to recall it. Wait.',
  listening:'Read the original dialogue or passage at normal speed, then ask one general comprehension question. Do not give the translation first. Wait.',
  sentences:'Read only the selected sentence in its source language and ask the learner to guess its meaning. Withhold meaning and grammar until an attempt. Then explain each meaningful grammar pattern and why it is used, with board examples.',
  pronunciation:'Read the selected sentence slowly, then invite the learner to repeat aloud. A typed answer is not pronunciation evidence. If the learner cannot use the microphone, offer a written exercise on the same sentence and state that pronunciation remains unverified.',
  comprehension:'Ask a specific question about the meaning of the source dialogue, in the target language at learner level.',
  roles:'Assign one role from the source and deliver a natural line for the learner to complete. Ask only one thing and wait.',
  recall:'Prompt recall in the target language without displaying the source sentence, translation or Pinyin first.',
  transfer:'Present a new context and ask the learner to create a sentence using a word or grammar pattern from the lesson.',
  quiz:'Ask one new question for the indicated assessment skill; wait for an answer before giving feedback.'
};
export function lessonObjectives(notes,sentences){
  const words=Array.isArray(notes.words)?notes.words:[];
  return [
    ...words.map((word,index)=>({stage:'words',index,data:word})),
    {stage:'listening',index:0},
    ...sentences.map((sentence,index)=>({stage:'sentences',index,data:sentence})),
    ...sentences.map((sentence,index)=>({stage:'pronunciation',index,data:sentence})),
    {stage:'comprehension',index:0},
    {stage:'roles',index:0,data:'Learner plays the first speaker.'},
    {stage:'roles',index:1,data:'Switch roles: learner plays the second speaker.'},
    {stage:'recall',index:0},{stage:'transfer',index:0},
    ...['vocabulary recall','dialogue comprehension','new sentence using the grammar'].map((data,index)=>({stage:'quiz',index,data}))
  ].map(unit=>({...unit,id:unit.stage+':'+unit.index,instruction:steps[unit.stage]}));
}
export const assessTool={name:'assess_attempt',description:'After a real learner reply, record whether it shows the current objective. Call once per reply. Give feedback aloud and stop. The app decides whether to advance.',parameters:{type:'OBJECT',required:['passed','feedback'],properties:{passed:{type:'BOOLEAN'},feedback:{type:'STRING'}}}};
export function makeCourse(db,id,lang,objectives,review=false){
  const progress=db.prepare('SELECT cursor FROM page_progress WHERE lesson_id=?').get(id);
  const scheduled=db.prepare('SELECT objective,due FROM page_review_items WHERE lesson_id=? ORDER BY due').all(id);
  if(review&&scheduled.length){
    const now=Date.now();
    const due=scheduled.filter(item=>item.due<=now);
    const selected=new Set((due.length?due:scheduled.slice(0,5)).map(item=>item.objective));
    const targets=objectives.filter(unit=>selected.has(unit.id));
    if(targets.length)objectives=targets;
  }
  let cursor=review?0:Math.min(progress?.cursor||0,objectives.length);
  let attemptSaved=false, masteryConfirmed=false;
  const weak=db.prepare('SELECT a.objective,a.feedback FROM page_attempts a JOIN page_lessons l ON l.id=a.lesson_id WHERE l.language=? AND a.passed=0 ORDER BY a.observed DESC LIMIT 12').all(lang);
  return {
    weak,
    get unit(){return objectives[cursor];},
    get state(){const unit=objectives[cursor];return {stage:unit?.stage||'complete',index:unit?.index||0,completed:cursor,total:objectives.length};},
    beginAttempt(){attemptSaved=false;masteryConfirmed=false;},
    assess(args,evidence){
      if(!objectives[cursor]||attemptSaved||!evidence?.trim()||typeof args?.passed!=='boolean'||typeof args.feedback!=='string'||!args.feedback.trim()||args.feedback.length>600)throw Error('Needs a real learner attempt and concise feedback.');
      const unit=objectives[cursor],now=Date.now();
      const existing=db.prepare('SELECT card FROM page_review_items WHERE lesson_id=? AND objective=?').get(id,unit.id);
      const prior=existing?JSON.parse(existing.card):createEmptyCard(new Date(now));
      if(existing){prior.due=new Date(prior.due);if(prior.last_review)prior.last_review=new Date(prior.last_review);}
      const {card}=scheduler.next(prior,new Date(now),args.passed?Rating.Good:Rating.Again);
      db.exec('BEGIN');
      try{
        db.prepare('INSERT INTO page_attempts(lesson_id,objective,answer,passed,feedback,observed) VALUES(?,?,?,?,?,?)').run(id,unit.id,evidence.slice(0,2000),Number(args.passed),args.feedback,now);
        db.prepare('INSERT INTO page_review_items VALUES(?,?,?,?) ON CONFLICT(lesson_id,objective) DO UPDATE SET due=excluded.due,card=excluded.card').run(id,unit.id,card.due.getTime(),JSON.stringify(card));
        const due=db.prepare('SELECT MIN(due) AS due FROM page_review_items WHERE lesson_id=?').get(id).due;
        db.prepare('INSERT INTO page_progress VALUES(?,?,?,?) ON CONFLICT(lesson_id) DO UPDATE SET review_due=excluded.review_due,updated=excluded.updated').run(id,0,due,now);
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error;}
      attemptSaved=true;masteryConfirmed=args.passed;
      return args.passed;
    },
    advance(){
      if(!objectives[cursor]||!masteryConfirmed)return false;
      masteryConfirmed=false;
      cursor++;
      const now=Date.now();
      if(!review)db.prepare('INSERT INTO page_progress VALUES(?,?,?,?) ON CONFLICT(lesson_id) DO UPDATE SET cursor=MAX(cursor,excluded.cursor),updated=excluded.updated').run(id,cursor,null,now);
    }
  };
}


