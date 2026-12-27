import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as lib from './mods/global-search/search.js';
const source=readFileSync(new URL('./mods/global-search/main.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace('export default class','return class');
async function play(interrupt=false, options={}){
  let time=0, selection=null, task;
  const calls=[], scroll={offset:0,len:20,total:1};
  const item={pane:'p',terminal:'t',tab:'b',scroll};
  const env={...lib,options,View:class{},spaces:()=>[{tabs:[{id:'b'}]}],panes:()=>[item],focused:()=>({...item,selection}),
    terminalRows:()=>({total:1,rows:[{cells:[...'a grok log'].map(text=>({text}))}]}),
    run:(cmd,a)=>{if(cmd==='terminal.select'){
      calls.push([a.mode||'word',time]);
      selection={start:a.mode?{row:0,col:0}:a.at,end:a.mode?{row:0,col:9}:a.to};
    }}};
  const Mod=new Function(...Object.keys(env),source)(...Object.values(env));
  const mod=new Mod();mod.generation=0;mod.close=()=>{};
  mod.go({item,text:'a grok log',row:0,start:2,end:6},{notify(){},spawn(fn){task=fn({async sleep(ms){time+=ms;if(interrupt&&calls.length===3&&(interrupt==='early'||time-calls[2][1]>100))scroll.offset=1;}});}});
  await task;return calls;
}
test('two triple bursts span two seconds with a 250 ms pause',async()=>{
  const calls=await play();
  assert.deepEqual(calls.map(c=>c[0]),Array(6).fill(['line','word']).flat());
  assert.equal(calls.at(-1)[1]-calls[0][1],2000);
  for(let i=1;i<calls.length;i++) assert.equal(calls[i][1]-calls[i-1][1],[258,50,259,50,258,250,258,50,259,50,258][i-1]);
});
test('scrolling during second pulse stops further selections',async()=>{
  assert.deepEqual((await play(true)).map(c=>c[0]),['line','word','line']);
});
test('zero timing selects the word without blinking',async()=>{
  assert.deepEqual((await play(false,{revealMs:0})).map(c=>c[0]),['word']);
});
test('custom timing changes duration',async()=>{
  const calls=await play(false,{revealMs:3000});
  assert.equal(calls.at(-1)[1]-calls[0][1],3000);
});

test('depth applies to grid reads and unsafe values fall back to defaults',()=>{
  for(const [historyRows,expected] of [[64,64],[512,512],[0,1024],[5000,1024]]){
    const get=new Function('View','options','terminalRows',source.replace('return class','class')+';return grid');
    const grid=get(class{},{historyRows},(_,start,n)=>({total:5000,rows:Array(n).fill({})}));
    assert.equal(grid('t1').rows.length,expected);
  }
});
test('scroll during selection acknowledgement stops the cue',async()=>{
  assert.equal((await play('early')).length,3);
});
test('detached history preserves oldest row and metadata survives read failure',async()=>{
  const item={pane:'p',tab:'b',terminal:'t',cwd:'needle'};
  for(const code of [0,1]){
    const env={...lib,options:{historyRows:64},View:class{},spaces:()=>[{tabs:[{id:'b'}]}],panes:()=>[item],focused:()=>item,
      terminalRows:()=>null,hc:async()=>({code,stdout:'needle\n'+'x\n'.repeat(63)})};
    const Mod=new Function(...Object.keys(env),source)(...Object.values(env));
    const mod=new Mod();mod.generation=0;mod.input={value:()=>'needle'};
    let task;
    mod.change({notify(){},spawn(fn){task=fn({notify(){},async sleep(){}});}});
    await task;
    assert.deepEqual(mod.hits.map(h=>h.meta?'meta':'text'),code?['meta']:['text','meta']);
  }
});
