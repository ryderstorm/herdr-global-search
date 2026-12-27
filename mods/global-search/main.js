import {View, div} from 'gpui-kit';
import {v_flex,h_flex,Input,InputState} from 'gpui-base';
import {spaces,panes,focused,terminalRows,hc,theme,run,props,closeOverlay,notify} from 'herdr';
import {catalog,decode,find,locate,page,delta,unchanged} from './search.js';

import {options} from './config.js';

function bounded(value, min, max, fallback){
  return Number.isInteger(value) && value>=min && value<=max ? value : fallback;
}
const LIMIT=bounded(options.historyRows,64,4096,1024);
const duration=options.revealMs===0 ? 0 : bounded(options.revealMs,2000,6000,2000);
// Round cumulative boundaries, not individual phases, to preserve total time.
const burst=[258,50,259,50,258];
let elapsed=0;
const phases=[...burst,250,...burst].map((ms,i)=>{
  const start=Math.round(elapsed*duration/2000);
  elapsed+=ms;
  return [i%2===0,Math.round(elapsed*duration/2000)-start];
});
function grid(id){
  const view=terminalRows(id,0,1);
  if(!view) return null;
  const start=Math.max(0,view.total-LIMIT), rows=[];
  for(let i=start;i<view.total;i+=128){
    const part=terminalRows(id,i,Math.min(128,view.total-i));
    if(!part || part.total!==view.total) return null;
    rows.push(...part.rows);
  }
  return {rows,start};
}

export default class GlobalSearch extends View {
  init(_,cx){
    this.handle=cx.focus_handle();
    this.input=InputState.new({placeholder:'Find text, a tab, or a working folder…'});
    this.at=0; this.hits=[]; this.generation=0;
    this.status=`Search local panes · recent ${LIMIT} rows per terminal`;
    this.input.on('change',(_,ctx)=>this.change(ctx));
    this.input.on('submit',(_,ctx)=>this.go(this.hits[this.at],ctx));
    this.input.focus();
  }
  close(){ this.generation++; closeOverlay(props().overlay); }
  change(cx){
    if(this.revealing) return;
    this.done=false;
    const token=++this.generation, q=this.input.value().trim();
    this.at=0; this.hits=[];
    this.status=q?'Waiting…':'Type to search local terminal history';
    cx.notify();
    if(!q) return;
    cx.spawn(async cx=>{
      await cx.sleep(220);
      if(token!==this.generation) return;
      const list=catalog(spaces(),panes()), current=focused()?.terminal;
      list.sort((a,b)=>Number(b.terminal===current)-Number(a.terminal===current));
      let failed=0;
      for(let i=0;i<=list.length;i++){
        if(token!==this.generation) return;
        this.done=i===list.length;
        this.status=`${this.hits.length} results   ·   ${i}/${list.length} panes`+(failed?`   ·   ${failed} unavailable`:'');
        cx.notify();
        if(i===list.length) break;
        const item=list[i], id=item.terminal;
        await cx.sleep(8);
        if(token!==this.generation) return;
        let lines=[];
        try {
          const view=grid(id);
          if(view) lines=decode(view.rows,view.start);
          else {
            const r=await hc(['read',id,'--lines',String(LIMIT)]);
            if(r.code!==0) throw Error('Unavailable');
            lines=r.stdout.replace(/\r?\n$/,'').split(/\r?\n/).slice(-LIMIT).map((text,row)=>({text:text.trimEnd(),row,detached:true}));
          }
        } catch {failed++;}
        if(token!==this.generation) return;
        const matches=find(lines,q).map(hit=>({...hit,item}));
        const meta=find([{text:[item.path,item.title,item.cwd].filter(Boolean).join(' · '),row:-1}],q);
        if(meta.length) matches.push({...meta[0],item,meta:true});
        this.hits.push(...matches);
      }
    });
  }
  go(hit,cx){
    if(!hit || this.revealing) return;
    const p=catalog(spaces(),panes()).find(x=>x.terminal===hit.item.terminal && x.pane===hit.item.pane);
    if(!p){this.status='Pane closed · change the query to refresh';cx.notify();return;}
    const token=++this.generation, terminal=p.terminal;
    this.revealing=true;
    cx.notify();
    run('space.select',{id:p.spaceId});
    run('tab.select',{id:p.tab});
    run('pane.focus',{pane:p.pane});
    const state=()=>{
      const f=focused(), s=panes().find(x=>x.pane===p.pane)?.scroll;
      if(f?.terminal!==terminal || f.pane!==p.pane) return null;
      return {token:this.generation,id:f.terminal,pane:f.pane,offset:s?.offset,
        total:s?.total,len:s?.len,selection:JSON.stringify(f.selection)};
    };
    cx.spawn(async ctx=>{
      try {
        let view, previous;
        for(let tries=0;tries<10;tries++){
          await ctx.sleep(35);
          if(this.generation!==token) return;
          const current=state();
          if(!current){if(previous) return; continue;}
          if(hit.meta) return;
          if(!previous){previous=current;continue;}
          // Let the newly attached view settle before calculating an offset.
          if(previous.selection!==current.selection) return;
          if(previous.total!==current.total || previous.len!==current.len){previous=current;continue;}
          if(previous.offset!==current.offset) return;
          view=grid(terminal);
          if(view) break;
        }
        if(!state()) return notify({title:'Could not focus that terminal'});
        const range=view && locate(hit,view.rows,view.start);
        if(!range) return notify({title:'Pane opened · line moved or is unavailable'});
        const scroll=panes().find(x=>x.pane===p.pane)?.scroll;
        const lines=delta(scroll,(range.at.row+range.to.row)/2);
        if(lines) run('terminal.scroll',{terminal,lines});
        if(!duration || !scroll || !scroll.len) return run('terminal.select',{terminal,...range});
        const expectedOffset=scroll.offset+lines;
        for(const [line,ms] of phases){
          run('terminal.select',{terminal,...range,...(line?{mode:'line'}:{})});
          await ctx.sleep(40);
          const own=state(), sel=focused()?.selection;
          if(!own || own.offset!==expectedOffset || own.total!==previous.total || own.len!==previous.len || !sel || sel.start.row!==range.at.row || sel.end.row!==range.to.row) return;
          if(line ? sel.start.col!==0 : (sel.start.col!==range.at.col || sel.end.col!==range.to.col)) return;
          for(let left=ms-40;left>0;left-=50){
            await ctx.sleep(Math.min(left,50));
            if(!unchanged(own,state())) return;
          }
          const fresh=grid(terminal);
          const verified=fresh && locate(hit,fresh.rows,fresh.start);
          if(JSON.stringify(verified)!==JSON.stringify(range) || !unchanged(own,state())) return;
        }
        run('terminal.select',{terminal,...range});
      } finally {if(this.generation===token) this.close();}
    });
  }
  render(){
    if(this.revealing) return div().size_full();
    const t=theme();
    const root=v_flex().id('global-search').track_focus(this.handle).size_full().p(18).rounded(12)
      .bg(t.popover).text_color(t.foreground).gap(8).text_size(13)
      .on_key_down((e,cx)=>{
        if(e.key==='escape') return this.close();
        if(!['up','down'].includes(e.key)) return;
        const n=this.hits.length||1;
        this.at=(this.at+(e.key==='up'?-1:1)+n)%n;
        cx.stop_propagation();cx.notify();
      })
      .child(h_flex().items_center().child(div().flex_1().font_semibold().text_size(18).child('Global search'))
        .child(div().id('dismiss').cursor_pointer().on_click(()=>this.close()).text_color(t.muted).child('Esc   ×')))
      .child(h_flex().h(38).flex_none().rounded(7).border_1().border_color(t.accent).bg(t.background).items_center().px(10)
        .child(Input.new(this.input).flex_1().h_full().text_size(15).text_color(t.foreground)));
    let body=v_flex().flex_1().min_h(0);
    if(!this.hits.length){
      const hint=!this.input.value().trim()?'Search across local spaces, tabs and panes':
        this.done?'No matches in the panes searched':'Searching…';
      body=body.child(div().pt(20).text_color(t.muted).child(hint));
    }
    for(const group of page(this.hits,this.at)){
      const p=group.item;
      body=body.child(h_flex().h(30).flex_none().px(6).gap(9).items_center().text_size(12)
        .child(div().truncate().font_semibold().child(p.workspace))
        .child(div().text_color(t.muted).child('›'))
        .child(div().truncate().text_color(t.muted).child('Tab '+p.tabName))
        .child(div().truncate().flex_1().text_color(t.accent).child(p.name||p.app||p.terminal))
        .child(div().text_color(t.muted).child(group.count+(group.count===1?' match':' matches'))));
      for(const i of group.indexes){
        const hit=this.hits[i], selected=i===this.at;
        const start=Math.max(0,hit.start-22);
        const before=(start?'…':'')+hit.text.slice(start,hit.start).trimStart();
        body=body.child(h_flex().flex_none().h(32).items_center().id('result-'+i).rounded(6).px(7).cursor_pointer()
          .bg(selected?t.raised:t.popover).border_1().border_color(selected?t.accent:t.popover)
          .hover(s=>s.bg(t.hover)).on_click((_,cx)=>this.go(hit,cx))
          .child(div().w(18).flex_none().text_color(t.accent).child(selected?'›':''))
          .child(div().flex_none().text_size(12).text_color(t.muted).child(hit.meta?'Location  ':''))
          .child(div().truncate().child(before))
          .child(div().truncate().text_color(t.accent).font_semibold().child(hit.text.slice(hit.start,hit.end)))
          .child(div().min_w(0).flex_1().truncate().child(hit.text.slice(hit.end,hit.end+100))));
      }
    }
    return root.child(body).child(h_flex().text_color(t.muted).child(div().flex_1().child(this.status))
      .child(div().child('↑ ↓  Browse     Enter  Jump')));
  }
}