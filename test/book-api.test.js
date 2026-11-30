import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {createBookApi} from '../study/book-api.js';

test('Book answers are graded, scheduled and stored separately for each book and skill',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(readFileSync(new URL('../migrations/005.sql',import.meta.url),'utf8'));
    db.exec(readFileSync(new URL('../migrations/007.sql',import.meta.url),'utf8'));
    const catalog={lessons:[{id:1,first:17,last:25}],pages:[{number:18,lines:['谢谢您。']}],vocabulary:[
      {term:'接',verified:true,ar:'يستقبل',pinyin:'jiē',example:'我来接你们。'},
      {term:'班',pinyin:'bān'}
    ]};
    const first=createBookApi(db,{...catalog,id:'one'},'');
    const second=createBookApi(db,{...catalog,id:'two'},'');
    const json=(res,status,data)=>({status,data});
    const request=(book,path,body)=>book.post('/api/book/'+path,body,json,{});
    assert.equal(request(first,'attempt',{term:'班',skill:'production',answer:'班'}).status,400);
    assert.equal(request(first,'attempt',{term:'接',skill:'meaning',answer:'ينزل'}).data.correct,false);
    assert.equal(request(first,'attempt',{term:'接',skill:'production',answer:' 接 '}).data.correct,true);
    assert.equal(request(first,'read',{lesson:1}).status,200);
    assert.equal(request(first,'position',{lesson:1,page:19}).status,200);
    assert.equal(request(first,'position',{lesson:1,page:26}).status,400);
    const position=book=>book.get('/api/book/position',new URL('http://local/?lesson=1'),{},{},json).data.page;
    assert.equal(position(first),19);
    assert.equal(position(second),17);
    assert.equal(request(first,'plan',{minutes:15}).status,200);
    const state=book=>book.get('/api/book/state',new URL('http://local/'),{},{},json).data;
    assert.equal(state(first).reads.length,1);
    assert.equal(state(first).mistakes.length,1);
    assert.equal(state(first).minutes,15);
    assert.equal(state(first).skills.length,2);
    assert.equal(state(second).skills.length,0);
    const backup=first.get('/api/book/backup',new URL('http://local/'),{},{},json).data;
    assert.equal(request(second,'restore',backup).status,400);
    assert.equal(request(first,'restore',backup).status,200);
    assert.equal(state(first).skills.reduce((sum,item)=>sum+item.total,0),2);
    const restored=createBookApi(db,{...catalog,id:'restored'},'');
    assert.equal(request(restored,'restore',{...backup,bookId:'restored'}).status,200);
    assert.deepEqual(state(restored).skills,state(first).skills);
    assert.equal(state(restored).minutes,15);
    assert.equal(db.prepare('SELECT count(*) AS n FROM book_cards WHERE book_id=? AND due>?').get('one',Date.now()).n,2);
    assert.equal(request(first,'attempt',{term:'接',skill:'invalid',answer:'接'}).status,400);
  }finally{db.close();}
});



