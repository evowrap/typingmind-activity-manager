'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const a = require('./activity-manager.js');
const stamp = '2026-12-10T12:00:00Z';
const message=(role,text,id='m1')=>({role,content:[{type:'text',text}],uuid:id,createdAt:stamp});
const chat=(messages=[message('assistant','A draft for review.')],extra={})=>a.normalize('CHAT_fixture',{id:'fixture',chatID:'fixture',chatTitle:'Example',messages,createdAt:stamp,updatedAt:stamp,...extra});

test('normalizes verified schema without modifying original objects',()=>{
 const value={id:'fixture',chatTitle:'Example',messages:[message('assistant','Hello')],updatedAt:new Date(stamp)};
 const before=JSON.stringify(value);const c=a.normalize('CHAT_fixture',value);
 assert.equal(c.title,'Example');assert.equal(c.assistantText,'Hello');assert.equal(c.updated,Date.parse(stamp));assert.equal(JSON.stringify(value),before);
});
test('excludes unrelated keys, deleted chats and mismatched identities',()=>{
 assert.equal(a.normalize('SECRET',{messages:[]}),null);
 assert.equal(chat([],{deletedAt:stamp}),null);
 assert.equal(a.normalize('CHAT_a',{id:'b',messages:[]}),null);
 assert.equal(a.normalize('CHAT_a',{messages:'invalid'}),null);
});
test('archived flag is retained for opt-in filtering',()=>assert.equal(chat([],{archivedAt:stamp}).archived,true));
test('message activity can advance an older chat update timestamp',()=>{
 const c=chat([{...message('assistant','New'),createdAt:'2026-12-11T12:00:00Z'}]);assert.equal(c.updated,Date.parse('2026-12-11T12:00:00Z'));
});
test('ignores attachments, reasoning and arbitrary content objects',()=>{
 assert.equal(a.textOf([{type:'image_url',text:'not text'},{type:'text',text:'Visible'}]),'Visible');assert.equal(a.textOf({text:'not supported'}),'');
});
test('first installation establishes a read baseline without assigning completion',()=>{
 const c=chat();const result=a.advance(null,c);assert.equal(result.record.status,'unknown');assert.equal(result.record.unread,false);assert.equal(result.responseEvent,false);
});
test('finished assistant output defaults to review, never completed',()=>{
 assert.equal(a.classify('Done! I finished writing the document.').status,'review');assert.equal(a.classify('The task is complete.').status,'review');
});
test('input requests are actionable and optional questions are not overclassified',()=>{
 assert.equal(a.classify('Before I proceed, please confirm the delivery date.').status,'action');
 assert.equal(a.classify('Can you confirm which option you prefer?').status,'action');
 assert.equal(a.classify('Would you like any other help?').status,'review');
 assert.equal(a.classify('Do not approve the request.').status,'review');
});
test('external waiting must be explicit',()=>{
 assert.equal(a.classify('We are waiting for the supplier to reply.').status,'external');
 assert.equal(a.classify('We could wait for the supplier.').status,'review');
});
test('explicit markers classify but quoted and fenced examples do not',()=>{
 for(const [marker,status]of Object.entries({ACTION_REQUIRED:'action',READY_FOR_REVIEW:'review',AWAITING_EXTERNAL:'external',COMPLETED:'completed',ON_HOLD:'hold'}))assert.equal(a.classify('Result.\n[TMAM:'+marker+']').status,status);
 assert.equal(a.classify('Example:\n```\n[TMAM:COMPLETED]\n```').status,'review');
 assert.equal(a.classify('Example:\n> [TMAM:COMPLETED]').status,'review');
 assert.equal(a.classify('[TMAM:COMPLETED]',false).status,'review');
 assert.equal(a.classify('Do not use [TMAM:COMPLETED]').status,'review');
});
test('a new saved response is unread and yields one response event',()=>{
 const before=chat(),prev=a.initialRecord(before),next=chat([message('assistant','New response','m2')]);
 const first=a.advance(prev,next);assert.equal(first.record.status,'review');assert.equal(first.record.unread,true);assert.equal(first.responseEvent,true);
 assert.equal(a.advance(first.record,next).responseEvent,false);
});
test('streaming or unsettled text cannot trigger premature review or unread',()=>{
 const before=chat(),next=chat([message('assistant','Partial','m2')]);
 let r=a.advance(a.initialRecord(before),next,{active:true,settled:false});assert.equal(r.record.status,'progress');assert.equal(r.responseEvent,false);assert.equal(r.record.unread,false);
 r=a.advance(r.record,next,{active:false,settled:false});assert.equal(r.record.status,'action');assert.equal(r.responseEvent,false);
 r=a.advance(r.record,next,{active:false,settled:true});assert.equal(r.record.status,'review');assert.equal(r.responseEvent,true);
});
test('manual statuses survive new responses and active generation',()=>{
 const before=chat(),prev={...a.initialRecord(before),auto:false,status:'hold'};
 const next=chat([message('assistant','Please confirm.','m2')]);
 assert.equal(a.advance(prev,next).record.status,'hold');assert.equal(a.advance(prev,next).record.unread,true);
 assert.equal(a.advance(prev,next,{active:true}).record.status,'hold');
});
test('a saved instruction is not evidence of ongoing background work',()=>{
 const prev=a.initialRecord(chat());const next=chat([message('user','Do the task','m2')]);assert.equal(a.advance(prev,next).record.status,'action');
});
test('explicit pause instructions are narrow and do not match conditional examples',()=>{
 assert.equal(a.explicitPause('Please pause this project.'),true);assert.equal(a.explicitPause('If needed, pause this project.'),false);
 const r=a.advance(a.initialRecord(chat()),chat([message('user','Put this project on hold','m2')]));assert.equal(r.record.status,'hold');
});
test('disabled automation leaves status unchanged while unread tracking remains independent',()=>{
 const prev={...a.initialRecord(chat()),status:'external'};const next=chat([message('assistant','Please confirm','m2')]);
 assert.equal(a.advance(prev,next,{automation:false}).record.status,'external');assert.equal(a.advance(prev,next,{unread:false}).record.unread,false);
});
test('sort is global latest activity and filters never mutate original arrays',()=>{
 const rows=[{id:'older',updated:1},{id:'newer',updated:2},{id:'archived',updated:3,archived:true}];const records={older:{status:'action'},newer:{status:'review',unread:true}};
 assert.deepEqual(a.selectChats(rows,records).map(c=>c.id),['newer','older']);assert.equal(rows[0].id,'older');
 assert.deepEqual(a.selectChats(rows,records,'action').map(c=>c.id),['older']);assert.deepEqual(a.selectChats(rows,records,'unread').map(c=>c.id),['newer']);
 assert.equal(a.selectChats(rows,records,'all',true).length,3);
});
test('settings and imports are bounded and reject arbitrary fields',()=>{
 assert.equal(a.validSettings({recentLimit:100000}).recentLimit,100);assert.equal(a.validSettings({recentLimit:-3}).recentLimit,3);
 assert.equal(a.validSettings({apiKey:'secret'}).apiKey,undefined);assert.equal(a.validRecord({status:'hacked',reason:'a'.repeat(900)}).reason.length,500);assert.equal(a.validRecord({status:'hacked'}).status,'unknown');
});
test('reader opens only an existing database and only a readonly chat-key range',async()=>{
 const modes=[],ranges=[];const values=[['CHAT_fixture',{id:'fixture',messages:[message('assistant','Synthetic')]}]];
 const fake={IDBKeyRange:{bound:(from,to)=>{ranges.push([from,to]);return {from,to};}},indexedDB:{databases:async()=>[{name:'keyval-store'}],open(name){assert.equal(name,'keyval-store');const req={};queueMicrotask(()=>{req.result={objectStoreNames:{contains:x=>x==='keyval'},close(){},transaction(store,mode){assert.equal(store,'keyval');modes.push(mode);const tx={objectStore(){return {openCursor(){const cursorReq={};let i=0;const step=()=>queueMicrotask(()=>{cursorReq.result=i<values.length?{key:values[i][0],value:values[i][1],continue(){i++;step();}}:null;cursorReq.onsuccess();if(!cursorReq.result)queueMicrotask(()=>tx.oncomplete());});step();return cursorReq;}};}};return tx;}};req.onsuccess();});return req;}}};
 const rows=await a.readChats(fake);assert.equal(rows.length,1);assert.deepEqual(modes,['readonly']);assert.deepEqual(ranges,[['CHAT_','CHAT_\uffff']]);
});
test('reader will not create a missing database',async()=>{
 let opened=false;await assert.rejects(a.readChats({indexedDB:{databases:async()=>[],open(){opened=true;}}}),/not found/);assert.equal(opened,false);
});
test('upgrade path is aborted rather than creating or migrating the core database',async()=>{
 let aborted=false;const w={indexedDB:{open(){const r={transaction:{abort(){aborted=true;}}};queueMicrotask(()=>r.onupgradeneeded());return r;}}};
 await assert.rejects(a.readChats(w),/creation was blocked/);assert.equal(aborted,true);
});
test('production source has no network, eval, credential reads or database writes',()=>{
 const source=fs.readFileSync(require.resolve('./activity-manager.js'),'utf8');
 assert.doesNotMatch(source,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|eval)\s*\(/);
 assert.doesNotMatch(source.slice(source.indexOf('async function openReadOnly'),source.indexOf('function start(w)')),/\.(?:put|add|delete|clear|deleteDatabase|createObjectStore)\s*\(/);
 assert.doesNotMatch(source,/['"]readwrite['"]/);
 assert.doesNotMatch(source,/localStorage\.(?:clear|removeItem)\s*\(/);
});
