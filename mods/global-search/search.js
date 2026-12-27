// Zero-based Herdr cells are not JS string offsets. Keep only row references
// during search and reconstruct endpoints from fresh cells on activation.
export function decode(rows, base) {
  const lines=[];
  let text='', row=base;
  rows.forEach((line,i)=>{
    for(const c of line.cells) text+=c.text || ' ';
    if(!line.wrapped || i===rows.length-1){
      if(text.trim()) lines.push({text:text.trimEnd(),row,total:base+rows.length});
      text=''; row=base+i+1;
    }
  });
  return lines;
}

// Lowercasing a word can produce final sigma even when the query uses ordinary sigma.
const fold=text=>text.toLowerCase().replace(/ς/g,'σ');
export function find(lines, query) {
  const q=fold(query.trim());
  if(!q) return [];
  const hits=[];
  for(const line of lines){
    const s=fold(line.text);
    const start=s.indexOf(q);
    if(start<0) continue;
    // Case conversion can expand a character. Keep offsets in original UTF-16 units.
    if(s.length===line.text.length) hits.push({...line,start,end:start+q.length});
    else {
      let folded=0, original=0, from;
      for(const ch of line.text){
        folded+=fold(ch).length;
        if(from===undefined && folded>start) from=original;
        original+=ch.length;
        if(folded>=start+q.length){hits.push({...line,start:from,end:original});break;}
      }
    }
  }
  return hits.sort((a,b)=>b.row-a.row).slice(0,12);
}

export function locate(hit, rows, base){
  const matches=decode(rows,base).filter(l=>l.text===hit.text);
  const stable=!hit.detached && hit.total===base+rows.length;
  const line=matches.length===1 ? matches[0] : stable && matches.find(l=>l.row===hit.row);
  if(!line) return null;
  let offset=0, at;
  for(let i=line.row-base;i<rows.length;i++){
    let col=0;
    for(const cell of rows[i].cells){
      const point={row:i+base,col};
      offset+=(cell.text||' ').length;
      if(!at && offset>hit.start) at=point;
      if(at && offset>=hit.end) return {at,to:point};
      col+=cell.wide?2:1;
    }
    if(!rows[i].wrapped) break;
  }
  return null;
}

export function catalog(spaces,panes){
  const items=new Map();
  for(const space of spaces){
    if(space.machine) continue;
    for(const tab of space.tabs) for(const p of panes){
      if(!p.terminal || p.tab!==tab.id || items.has(p.terminal)) continue;
      items.set(p.terminal,{...p,spaceId:space.id,workspace:space.name,tabName:tab.name,path:[space.name,tab.name,p.name||p.app||p.terminal].join('  /  ')});
    }
  }
  return [...items.values()];
}
// The scanner appends one contiguous batch per pane. Keep headings out of
// keyboard navigation and reserve their height even on a continued page.
export function page(hits, at){
  if(!hits[at]) return [];
  const ids=hits.map(({item:p})=>`${p.spaceId}/${p.tab}/${p.pane}`);
  let lo=at, hi=at, free=424-30-32;
  function extend(left){
    const edge=left?lo:hi, next=edge+(left?-1:1);
    if(!hits[next]) return false;
    const cost=32+(ids[next]===ids[edge]?0:30);
    if(cost>free) return false;
    free-=cost;
    if(left) lo--; else hi++;
    return true;
  }
  while(free>=32){
    const left=at-lo<hi-at;
    if(!extend(left) && !extend(!left)) break;
  }
  const groups=[];
  for(let i=lo;i<=hi;i++){
    if(i===lo || ids[i]!==ids[i-1]){
      const id=ids[i];
      groups.push({item:hits[i].item,count:ids.filter(k=>k===id).length,indexes:[]});
    }
    groups[groups.length-1].indexes.push(i);
  }
  return groups;
}

export function delta(view,row){
  if(!view || !view.len) return 0;
  const top=Math.max(0,Math.min(view.total-view.len,Math.floor(row-view.len/2)));
  return top-view.offset;
}

export function unchanged(before,now){
  return Boolean(before && now && Object.keys(before).every(k=>before[k]===now[k]));
}
