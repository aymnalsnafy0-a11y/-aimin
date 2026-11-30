import assert from 'node:assert/strict';
import {test} from 'node:test';
import {VoiceTranscript} from '../voice-transcript.js';

test('Provider tokens are removed even when split between transcript chunks',()=>{
  const transcript=new VoiceTranscript();
  assert.equal(transcript.push('مرحبًا <ct'),'مرحبًا ');
  assert.equal(transcript.push('rl46><ctrl46>了<ctrl'),'了');
  assert.equal(transcript.push('12',true),'');
  assert.equal(transcript.controlCount,2);
  assert.equal(transcript.push(' أبسط مثال',true),' أبسط مثال');
});
