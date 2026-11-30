import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {dailyOxford,englishCoach} from '../english-coach.js';

test('daily Oxford chooses the requested number of unique A1 words and keeps them on resume',()=>{
  const db=new DatabaseSync(':memory:');
  for(const id of ['008','009'])db.exec(readFileSync(new URL('../migrations/'+id+'.sql',import.meta.url),'utf8'));
  const words=['apple','bridge','chair','door'].map(word=>({word,level:'A1',pos:'noun'}));
  words.push({...words[0],pos:'verb'},{word:'calendar',level:'A2',pos:'noun'});
  const today='2026-11-29', tomorrow='2026-11-30';
  assert.equal(dailyOxford(db,undefined,today,words).items.length,0);
  assert.throws(()=>dailyOxford(db,5,today,words));
  const plan=dailyOxford(db,2,today,words);
  assert.equal(new Set(plan.items.map(item=>item.word)).size,2);
  assert.ok(plan.items.every(item=>item.level==='A1'));
  assert.deepEqual(dailyOxford(db,3,today,words),plan);
  const next=dailyOxford(db,2,tomorrow,words);
  assert.ok(next.items.every(item=>plan.items.every(previous=>previous.word!==item.word)));
  const coach=englishCoach(db,words,plan.items);
  assert.throws(()=>coach.assess({id:'A1:'+next.items[0].word+':noun',step:'recall',correct:true},'learner answer',true));
  db.close();
});

test('Oxford practice requires separate attempts and resumes with an 80% mastery gate',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/008.sql',import.meta.url),'utf8'));
  const words=Array.from({length:21},(_,index)=>({word:'word'+index,level:'A1',pos:'noun'}));
  const coach=englishCoach(db,words);
  const stages=['recall','test','sentence','conversation','writing'];
  const itemId=index=>'A1:word'+index+':noun';
  assert.throws(()=>coach.assess({id:itemId(20),step:'recall',correct:true},'answer',true));
  const wrong=coach.assess({id:itemId(0),step:'recall',correct:false},'wrong answer',true);
  assert.equal(wrong.course.group[0].errors,1);
  assert.throws(()=>coach.assess({id:itemId(0),step:'recall',correct:true},'same turn',true));

  let result;
  for(let index=0;index<16;index++){
    for(const step of stages){
      coach.nextTurn();
      const args={id:itemId(index),step,correct:true};
      if(step==='writing')assert.throws(()=>coach.assess(args,'spoken paragraph',false));
      result=coach.assess(args,'learner answer for '+step,true);
    }
    if(index===14)assert.equal(result.course.group[0].id,itemId(0));
  }
  assert.equal(result.course.group[0].id,itemId(20));
  assert.equal(result.course.remedial.length,4);
  assert.match(englishCoach(db,words).context(),/"id":"A1:word20:noun"/);
  db.prepare('UPDATE english_progress SET due=0 WHERE id=?').run(itemId(0));
  coach.nextTurn();
  assert.equal(coach.assess({id:itemId(0),step:'review',correct:true},'new review answer',true,true).saved,true);
  assert.equal(db.prepare('SELECT review_round FROM english_progress WHERE id=?').get(itemId(0)).review_round,1);
  db.close();
});
