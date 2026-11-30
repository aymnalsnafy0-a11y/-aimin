import {readFileSync,createReadStream,statSync} from 'node:fs';
import {createEmptyCard,fsrs,Rating} from 'ts-fsrs';

const manifest=new URL('../data/hsk2/catalog.json',import.meta.url);
const image=new URL('../data/hsk2/dialogue-018.jpg',import.meta.url);
const scheduler=fsrs();
const normalize=value=>value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
const skills={meaning:'ar',production:'term',pinyin:'pinyin'};
export function loadBook(){
  try{return JSON.parse(readFileSync(manifest,'utf8'));}
  catch(error){if(error.code==='ENOENT')return null;throw error;}
}
export function createBookApi(db,book,defaultPdf){
  if(!book)return null;
  const id=book.id;
  const verified=book.vocabulary.filter(word=>word.verified);
  const sql=query=>db.prepare(query);
  function record(input){
    const word=verified.find(entry=>entry.term===input.term);
    if(!word||!Object.hasOwn(skills,input.skill)||typeof input.answer!=='string'||!input.answer.trim()||input.answer.length>500)return null;
    const expected=word[skills[input.skill]];
    const correct=normalize(input.answer)===normalize(expected);
    const now=new Date();
    const key=[id,word.term,input.skill];
    const row=sql('SELECT card FROM book_cards WHERE book_id=? AND term=? AND skill=?').get(...key);
    const prior=row?JSON.parse(row.card):createEmptyCard(now);
    if(row){prior.due=new Date(prior.due);if(prior.last_review)prior.last_review=new Date(prior.last_review);}
    const {card}=scheduler.next(prior,now,correct?Rating.Good:Rating.Again);
    db.exec('BEGIN');
    try{
      sql('INSERT INTO book_attempts(book_id,term,skill,answer,correct,created) VALUES(?,?,?,?,?,?)').run(...key,input.answer.trim(),Number(correct),+now);
      sql('INSERT INTO book_cards VALUES(?,?,?,?,?) ON CONFLICT(book_id,term,skill) DO UPDATE SET due=excluded.due,card=excluded.card').run(...key,+card.due,JSON.stringify(card));
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    return {correct,expected,due:+card.due,example:word.example,explanation:word.ar};
  }
  return {
    get(path,url,req,res,json){
      if(path==='/api/book'){
        const {pages,...catalog}=book;
        return json(res,200,catalog);
      }
      if(path==='/api/book/page-image'){
        const page=Number(url.searchParams.get('page'));
        if(!Number.isInteger(page)||!book.lessons.some(lesson=>page>=lesson.first&&page<=lesson.last))return json(res,404,{error:'صفحة الدرس غير موجودة.'});
        const name='book-'+String(page).padStart(3,'0')+'.jpg';
        let bytes;
        try{bytes=readFileSync(new URL('../data/hsk2/pages/'+name,import.meta.url));}
        catch(error){if(error.code==='ENOENT')return json(res,404,{error:'اعرض الصفحة من ملف الكتاب الأصلي.'});throw error;}
        res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':bytes.length});
        return res.end(bytes);
      }
      if(path==='/api/book/position'){
        const lesson=book.lessons.find(entry=>entry.id===Number(url.searchParams.get('lesson')));
        if(!lesson)return json(res,404,{error:'الدرس غير موجود.'});
        const saved=sql('SELECT page FROM book_positions WHERE book_id=? AND lesson=?').get(id,lesson.id);
        return json(res,200,{page:saved?.page||lesson.first});
      }
      if(path==='/api/book/page'){
        const page=book.pages.find(entry=>entry.number===Number(url.searchParams.get('page')));
        return json(res,page?200:404,page||{error:'الصفحة غير موجودة.'});
      }
      if(path==='/api/book/backup'){
        const reads=sql('SELECT lesson,viewed FROM book_reads WHERE book_id=?').all(id);
        const attempts=sql('SELECT term,skill,answer,correct,created FROM book_attempts WHERE book_id=? ORDER BY id').all(id);
        const cards=sql('SELECT term,skill,due,card FROM book_cards WHERE book_id=?').all(id);
        const minutes=sql('SELECT minutes FROM book_preferences WHERE book_id=?').get(id)?.minutes||30;
        return json(res,200,{version:1,bookId:id,reads,attempts,cards,minutes});
      }
      if(path==='/api/book/state'){
        const reads=sql('SELECT lesson,viewed FROM book_reads WHERE book_id=? ORDER BY viewed DESC').all(id);
        const skills=sql('SELECT skill,COUNT(*) AS total,SUM(correct) AS correct FROM book_attempts WHERE book_id=? GROUP BY skill').all(id);
        const due=sql('SELECT term,skill,due FROM book_cards WHERE book_id=? AND due<=? ORDER BY due').all(id,Date.now());
        const mistakes=sql('SELECT term,skill,answer,created FROM book_attempts WHERE book_id=? AND correct=0 ORDER BY created DESC LIMIT 50').all(id);
        const minutes=sql('SELECT minutes FROM book_preferences WHERE book_id=?').get(id)?.minutes||30;
        return json(res,200,{reads,skills,due,mistakes,minutes});
      }
      if(path==='/book/source'){
        let file;
        try{file=statSync(defaultPdf);}catch{return json(res,404,{error:'ملف الكتاب المحلي غير موجود.'});}
        const range=req.headers.range;
        const match=range?.match(/^bytes=(\d*)-(\d*)$/);
        const start=match?.[1]?Number(match[1]):match?.[2]?Math.max(0,file.size-Number(match[2])):0;
        const end=match?.[1]&&match[2]?Math.min(file.size-1,Number(match[2])):file.size-1;
        if(range&&(!match||start>end||start>=file.size)){
          res.writeHead(416,{'Content-Range':'bytes */'+file.size});return res.end();
        }
        const headers={'Content-Type':'application/pdf','Accept-Ranges':'bytes','Content-Length':end-start+1};
        if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+file.size;
        res.writeHead(range?206:200,headers);
        const stream=createReadStream(defaultPdf,{start,end});
        res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());
        return stream.pipe(res);
      }
    },
    post(path,input,json,res){
      if(path==='/api/book/restore'){
        const booksMatch=input?.version===1&&input.bookId===id;
        const known=new Set(verified.map(word=>word.term));
        const safeDate=value=>Number.isSafeInteger(value)&&value>0&&value<8640000000000000;
        const knownSkill=row=>row&&known.has(row.term)&&Object.hasOwn(skills,row.skill);
        const validRead=row=>row&&book.lessons.some(lesson=>lesson.id===row.lesson)&&safeDate(row.viewed);
        const validAttempt=row=>knownSkill(row)&&typeof row.answer==='string'&&row.answer.length>0&&row.answer.length<=500&&[0,1].includes(row.correct)&&safeDate(row.created);
        function validCard(row){
          if(!knownSkill(row)||!safeDate(row.due)||typeof row.card!=='string'||row.card.length>2500)return false;
          try{
            const card=JSON.parse(row.card);
            return +new Date(card.due)===row.due&&safeDate(+new Date(card.last_review))
              &&[0,1,2,3].includes(card.state)&&['stability','difficulty','elapsed_days','scheduled_days','reps','lapses','learning_steps'].every(field=>typeof card[field]==='number'&&Number.isFinite(card[field])&&card[field]>=0);
          }catch{return false;}
        }
        if(!booksMatch||![15,30,60,120].includes(input.minutes)||
          ![[input.reads,validRead],[input.attempts,validAttempt],[input.cards,validCard]].every(([list,check])=>Array.isArray(list)&&list.length<=10000&&list.every(check))){
          return json(res,400,{error:'نسخة احتياطية غير صالحة لهذا الكتاب.'});
        }
        db.exec('BEGIN');
        try{
          const read=sql('INSERT INTO book_reads VALUES(?,?,?) ON CONFLICT(book_id,lesson) DO UPDATE SET viewed=MAX(viewed,excluded.viewed)');
          const find=sql('SELECT 1 FROM book_attempts WHERE book_id=? AND term=? AND skill=? AND answer=? AND correct=? AND created=?');
          const insert=sql('INSERT INTO book_attempts(book_id,term,skill,answer,correct,created) VALUES(?,?,?,?,?,?)');
          const lookup=sql('SELECT card FROM book_cards WHERE book_id=? AND term=? AND skill=?');
          const write=sql('INSERT INTO book_cards VALUES(?,?,?,?,?) ON CONFLICT(book_id,term,skill) DO UPDATE SET due=excluded.due,card=excluded.card');
          input.reads.forEach(row=>read.run(id,row.lesson,row.viewed));
          for(const row of input.attempts){
            const params=[id,row.term,row.skill,row.answer,row.correct,row.created];
            if(!find.get(...params))insert.run(...params);
          }
          for(const row of input.cards){
            const current=lookup.get(id,row.term,row.skill);
            if(!current||Date.parse(JSON.parse(current.card).last_review)<Date.parse(JSON.parse(row.card).last_review))write.run(id,row.term,row.skill,row.due,row.card);
          }
          sql('INSERT OR IGNORE INTO book_preferences VALUES(?,?)').run(id,input.minutes);
          db.exec('COMMIT');
        }catch(error){db.exec('ROLLBACK');throw error;}
        return json(res,200,{ok:true});
      }
      if(path==='/api/book/position'){
        const lesson=book.lessons.find(entry=>entry.id===input.lesson);
        if(!lesson||!Number.isInteger(input.page)||input.page<lesson.first||input.page>lesson.last)return json(res,400,{error:'الصفحة خارج هذا الدرس.'});
        sql('INSERT INTO book_positions VALUES(?,?,?,?) ON CONFLICT(book_id,lesson) DO UPDATE SET page=excluded.page,updated=excluded.updated').run(id,lesson.id,input.page,Date.now());
        return json(res,200,{ok:true});
      }
      if(path==='/api/book/read'){
        const lesson=book.lessons.find(entry=>entry.id===input.lesson);
        if(!lesson)return json(res,400,{error:'درس غير صالح.'});
        sql('INSERT INTO book_reads VALUES(?,?,?) ON CONFLICT(book_id,lesson) DO UPDATE SET viewed=excluded.viewed').run(id,input.lesson,Date.now());
        return json(res,200,{ok:true});
      }
      if(path==='/api/book/attempt'){
        const result=record(input);
        return json(res,result?200:400,result||{error:'تمرين أو إجابة غير صالحة.'});
      }
      if(path==='/api/book/plan'){
        if(![15,30,60,120].includes(input.minutes))return json(res,400,{error:'مدة غير صالحة.'});
        sql('INSERT INTO book_preferences VALUES(?,?) ON CONFLICT(book_id) DO UPDATE SET minutes=excluded.minutes').run(id,input.minutes);
        return json(res,200,{ok:true});
      }
      if(path==='/api/book/teach'){
        if(input.lesson!==1)return json(res,400,{error:'المحتوى الصوتي المراجع متاح للحوار الأول.'});
        const pageId=id+'-dialogue-1';
        const dialogue=book.dialogues[0];
        const board=[{name:'write_text',id:'source-title',text:'HSK 2 · '+dialogue.title}];
        const sentences=dialogue.lines.map(line=>({text:line.text,pronunciation:line.pinyin,meaning:line.ar}));
        const notes=JSON.stringify({title:dialogue.title,words:verified.map(word=>({term:word.term,pronunciation:word.pinyin,meaning:word.ar})),sentences,dialogue:dialogue.lines});
        if(!sql('SELECT id FROM page_lessons WHERE id=?').get(pageId)){
          try{
            sql('INSERT INTO page_lessons VALUES(?,?,?,?,?,?,?,?)').run(pageId,'zh',notes,JSON.stringify(board),JSON.stringify(sentences),'image/jpeg',readFileSync(image),Date.now());
          }catch(error){if(error.code==='ENOENT')return json(res,404,{error:'صورة الحوار غير موجودة محليًا.'});throw error;}
        }
        return json(res,200,{pageId});
      }
    }
  };
}



