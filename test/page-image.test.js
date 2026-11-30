import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pageMaterial,validPageImage} from '../page-image.js';
test('Checks uploaded page type, encoding, signature and size',()=>{
  const png=Buffer.from([137,80,78,71,13,10,26,10,1]).toString('base64');
  assert.equal(validPageImage('image/png',png),true);
  assert.equal(validPageImage('image/jpeg',png),false);
  assert.equal(validPageImage('image/svg+xml',png),false);
  assert.equal(validPageImage('image/png','AAAA!AAA'),false);
  const big=Buffer.alloc(5*1024*1024+1);
  Buffer.from(png,'base64').copy(big);
  assert.equal(validPageImage('image/png',big.toString('base64')),false);
});

test('Page material preserves the ordered sentences and rejects missing source text',()=>{
  const sentences=[
    {text:'还有时间。',pronunciation:'Hái yǒu shíjiān.',meaning:'ما زال لدينا وقت.'},
    {text:'你上来吧。',pronunciation:'Nǐ shànglái ba.',meaning:'اصعد إليّ.'}
  ];
  const payload={title:'موعد اللقاء',notes:'حوار عن الوقت',words:[],sentences};
  assert.deepEqual(pageMaterial(payload).sentences,sentences);
  assert.throws(()=>pageMaterial({...payload,sentences:[]}));
});
