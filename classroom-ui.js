export function renderBoard(container,board,status){
  const create=(tag,text,className)=>{
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(className)node.className=className;
    return node;
  };
  const wrapText=(item)=>{
    const node=create(item.name==='write_chinese'?'h3':'p',null,item.name);
    node.dir='auto';
    const word=item.highlight||item.underline, value=item.text||'';
    const at=word?value.indexOf(word):-1;
    if(at<0)node.textContent=value;
    else node.append(value.slice(0,at),create(item.highlight?'mark':'u',word),value.slice(at+word.length));
    return node;
  };
  container.replaceChildren();
  if(!board.length){container.append(create('p',status,'board-empty'));return;}
  const elements=new Map();
  for(const item of board){
    if(item.name==='draw_arrow'||item.name==='draw_line')continue;
    const box=create('div',null,['board-item',item.framed?'framed':'',item.focused?'focused':'',item.animated?'animated':''].join(' '));
    if(item.name==='show_correction'){
      const before=create('del',item.original), after=create('strong',item.corrected);
      before.dir='auto';after.dir='auto';
      box.append(before,create('span',' ← '),after,create('p',item.reason));
    }else if(item.name==='create_table'){
      const table=create('table');
      for(let i=0;i<item.cells.length;i+=item.columns){
        const row=table.insertRow();
        for(const cell of item.cells.slice(i,i+item.columns))row.insertCell().textContent=cell;
      }
      box.append(table);
    }else if(item.name==='create_timeline'){
      const list=create('ol',null,'milestones');
      for(const cell of item.cells)list.append(create('li',cell));
      box.append(list);
    }else box.append(wrapText(item));
    elements.set(item.id,box);container.append(box);
  }
  const edges=board.filter(e=>(e.name==='draw_arrow'||e.name==='draw_line')&&elements.has(e.from)&&elements.has(e.to));
  if(!edges.length)return;
  const relations=create('div',null,'relations');
  for(const edge of edges){
    const source=elements.get(edge.from).textContent;
    const target=elements.get(edge.to).textContent;
    const relation=create('p',null,'relation');relation.dir='ltr';
    for(const [tag,value] of [['bdi',source],['span',edge.name==='draw_arrow'?'⟶':'―'],['bdi',target]])relation.append(create(tag,value));
    relations.append(relation);
  }
  container.append(relations);
}
