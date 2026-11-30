import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {test} from 'node:test';
import {WebSocket} from 'ws';
import {nextInterval} from '../learning.js';

test('Review intervals depend on performance and prior interval',()=>{
  assert.equal(nextInterval(8,'again'),0);
  assert.equal(nextInterval(8,'hard'),10);
  assert.equal(nextInterval(8,'good'),16);
  assert.equal(nextInterval(8,'easy'),24);
  assert.throws(()=>nextInterval(8,'invalid'));
});
test('Local HTTP persistence, language isolation and credential gating',{timeout:12000},async t=>{
  const env={...process.env,PORT:'13650',TEACHER_DB:':memory:',GEMINI_API_KEY:''};
  const child=spawn(process.execPath,['server.js'],{env,stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [signal,data]=await Promise.race([
    once(child.stdout,'data').then(([output])=>['started',output.toString()]),
    once(child,'exit').then(([code])=>['exited',code])
  ]);
  assert.equal(signal,'started',String(data));
  const origin=data.trim();
  const api=(path,body)=>fetch(origin+path,body===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const read=async lang=>(await api('/api/state?lang='+lang)).json();
  const page=await api('/');
  assert.equal(page.status,200);
  assert.match(await page.text(),/المعلم المتكامل/);
  assert.equal((await api('/app.js')).status,200);
  assert.equal((await api('/capture.js')).status,200);
  assert.equal((await api('/api/chat',{consent:true,text:'Hello'})).status,503);
  await new Promise((resolve,reject)=>{
    const ws=new WebSocket('ws://'+new URL(origin).host+'/live?lang=en&consent=yes',{origin});
    ws.once('error',reject);
    ws.once('message',data=>{
      try{assert.match(JSON.parse(data.toString()).error,/مفتاح Gemini/);resolve();}
      catch(error){reject(error);}
    });
  });
  const card={prompt:'Hello',answer:'مرحبًا'};
  assert.equal((await api('/api/card?lang=en',card)).status,200);
  assert.equal((await api('/api/card?lang=en',card)).status,200);
  const en=await read('en');
  assert.equal(en.cards.length,1);
  assert.equal((await read('zh')).cards.length,0);
  const id=en.cards[0].id;
  assert.equal((await api('/api/rate?lang=zh',{id,rating:'good'})).status,404);
  assert.equal((await api('/api/rate?lang=en',{id,rating:'good'})).status,200);
  assert.ok((await read('en')).cards[0].due>Date.now());
  const board={note:'درس',strokes:[[[0,0],[1,1]]]};
  assert.equal((await api('/api/board?lang=zh',board)).status,200);
  assert.deepEqual((await read('zh')).board,board);
  assert.equal((await read('en')).board,null);
  assert.equal((await api('/api/board?lang=zh',{...board,strokes:[[[2,0]]]})).status,400);
  assert.equal((await fetch(origin+'/api/card',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/json'},body:JSON.stringify(card)})).status,403);
});
