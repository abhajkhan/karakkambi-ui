import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeMessages} from '../src/utils/messages.ts';
const m=(id,createdAt='2026-12-10T00:00:00.000Z',text=id)=>({id,createdAt,text});
test('deduplicates overlapping REST and realtime results',()=>{
 const a=m('a'),b=m('b'),updated=m('b',b.createdAt,'updated');
 assert.deepEqual(mergeMessages([a,b],[updated]),[a,updated]);
});
test('sorts by timestamp then ID without mutating input',()=>{
 const a=m('a'),b=m('b'),c=m('c','2026-12-09T23:59:00Z');
 const input=[b,a,c];assert.deepEqual(mergeMessages(input),[c,a,b]);assert.deepEqual(input,[b,a,c]);
});
test('empty pages and repeated acknowledgements are stable',()=>{
 const a=m('a');assert.deepEqual(mergeMessages([],[],[a],[a]),[a]);assert.deepEqual(mergeMessages(),[]);
});
