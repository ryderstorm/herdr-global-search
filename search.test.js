import test from 'node:test';
import assert from 'node:assert/strict';
import {find, decode, locate, catalog} from './mods/global-search/search.js';
const grid=(...lines)=>lines.map(s=>({wrapped:s.endsWith('~'),cells:[...s.replace(/~$/,'')].map(text=>({text,wide:text==='猫'}))}));
test('only contiguous matches, newest first, empty ignored',()=>{
 const rows=decode(grid('Error','e r r','ERROR','noise'),10);
 assert.deepEqual(find(rows,'err').map(x=>x.row),[12,10]);
 assert.deepEqual(find(rows,'  '),[]);
});
test('soft wrap and wide cells preserve inclusive endpoints',()=>{
 const [hit]=find(decode(grid('猫ab~','cd'),40),'bcd');
 assert.deepEqual(locate(hit,grid('猫ab~','cd'),40),{at:{row:40,col:3},to:{row:41,col:1}});
});
test('shifted output is relocated, stale or ambiguous matches never guessed',()=>{
 const [hit]=find(decode(grid('needle'),40),'needle');
 assert.equal(locate(hit,grid('x','needle'),40).at.row,41);
 assert.equal(locate(hit,grid('gone'),40),null);
 assert.equal(locate(hit,grid('needle','needle'),12),null);
});
test('local tabs only, ignore mod panes and duplicate terminals',()=>{
 const spaces=[{name:'Local',tabs:[{id:'a',name:'Dev'}]},{machine:'remote',tabs:[{id:'b'}]}];
 const items=catalog(spaces,[{tab:'a',terminal:'t1'},{tab:'a',terminal:'t1'},{tab:'b',terminal:'x'},{tab:'a'}]);
 assert.deepEqual(items.map(i=>i.terminal),['t1']);
});test('grok and map require adjacent letters in output and metadata',()=>{
 const rows=decode(grid('Still missing from Desktop:', 'bindings for those keys', 'Grok-bot', 'terminal panes','mod API','keymaps','exploration-map'),0);
 for(const [q,expected] of [['grok',['Grok-bot']],['map',['exploration-map','keymaps']]]){
   const hits=find(rows,q);
   assert.deepEqual(hits.map(h=>h.text),expected);
   for(const h of hits) assert.equal(h.text.slice(h.start,h.end).toLowerCase(),q);
 }
});
import * as api from './mods/global-search/search.js';
const hit = pane=>({item:{spaceId:'s',tab:'t',pane,path:'Same name'}});
test('group headers count the full pane and never consume a hit index',()=>{
  const hits=[hit('a'),hit('a'),hit('b')];
  const groups=api.page(hits,1);
  assert.deepEqual(groups.map(g=>[g.count,g.indexes]),[[2,[0,1]],[1,[2]]]);
});
test('bounded window retains selected index and continued heading as scans append',()=>{
  const hits=Array.from({length:25},()=>hit('a'));
  for(let i=0;i<12;i++) hits.push(hit(String(i)));
  for(let at=0;at<hits.length;at++){
    const groups=api.page(hits,at);
    assert.ok(groups.flatMap(g=>g.indexes).includes(at));
    assert.ok(groups.reduce((n,g)=>n+30+32*g.indexes.length,0)<=424);
  }
  assert.equal(api.page(hits,20)[0].count,25);
  assert.deepEqual(api.page([],0),[]);
});
test('centering is relative, clamps and tolerates an unavailable viewport',()=>{
  const view={offset:20,total:100,len:20};
  assert.deepEqual([1,50,99].map(n=>api.delta(view,n)),[-20,20,60]);
  assert.equal(api.delta(null,40),0);
});
test('a later jump, focus, output, manual scroll or selection cancels the cue',()=>{
  const before={token:3,id:'t1',offset:8,total:80,selection:'own',pane:'a',len:20};
  assert.ok(api.unchanged(before,{...before}));
  for(const k of Object.keys(before)) assert.ok(!api.unchanged(before,{...before,[k]:null}));
});
test('expanded lowercase maps back to original cells and preview',()=>{
 const rows=grid('İabc');
 const [hit]=find(decode(rows,0),'abc');
 assert.equal(hit.text.slice(hit.start,hit.end),'abc');
 assert.deepEqual(locate(hit,rows,0),{at:{row:0,col:1},to:{row:0,col:3}});
});
test('sigma variants match in final position and preserve original offsets',()=>{
 const rows=grid('İΟΣ');
 for(const query of ['Σ','σ','ς']){
   const [hit]=find(decode(rows,0),query);
   assert.ok(hit);
   assert.equal(hit.text.slice(hit.start,hit.end),'Σ');
   assert.deepEqual(locate(hit,rows,0),{at:{row:0,col:2},to:{row:0,col:2}});
 }
 assert.equal(find([{text:'ς'}],'σ').length,1);
});
test('only trust duplicate row numbers from a stable grid',()=>{
 const rows=grid('same','same');
 const [hit]=find(decode(rows,0),'same');
 assert.equal(locate(hit,rows,0).at.row,1);
 assert.equal(locate({...hit,detached:true},rows,0),null);
 assert.equal(locate(hit,grid('same','same','other'),0),null);
});
