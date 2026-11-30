import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {lessonObjectives,makeCourse} from '../lesson-course.js';

test('A lesson stays at the same objective until a real attempt passes, then resumes from saved progress',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const name of ['003','004'])db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'));
  db.prepare('INSERT INTO page_lessons VALUES(?,?,?,?,?,?,?,?)').run('one','zh','{}','[]','[]','image/png',Buffer.from([1]),Date.now());
  const objectives=lessonObjectives({words:[{term:'上来'}]},[{text:'你上来吧。'}]);
  assert.deepEqual(objectives.slice(0,4).map(unit=>unit.stage),['words','listening','sentences','pronunciation']);
  const course=makeCourse(db,'one','zh',objectives);
  assert.equal(course.advance(),false);
  assert.throws(()=>course.assess({passed:true,feedback:'صحيح'},''));
  assert.equal(course.assess({passed:false,feedback:'الاتجاه نحو المتحدث'},'ينزل'),false);
  assert.equal(course.advance(),false);
  assert.throws(()=>course.assess({passed:true,feedback:'صحيح'},'يصعد'));
  course.beginAttempt();
  assert.equal(course.assess({passed:true,feedback:'صحيح'},'يصعد'),true);
  course.advance();
  assert.equal(makeCourse(db,'one','zh',objectives).unit.stage,'listening');
  assert.equal(makeCourse(db,'one','zh',objectives,true).unit.stage,'words');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM page_attempts').get().n,2);
  assert.ok(db.prepare('SELECT review_due FROM page_progress').get().review_due>Date.now());
});
