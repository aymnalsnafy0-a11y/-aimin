const text = {type:'STRING'};
const cells = {type:'ARRAY',items:text};
const element = {id:text};
const content = {...element,text};
const pair = {from:text,to:text};
const specs = {
  write_text: ['Write a heading or short explanation',content],
  write_chinese: ['Write simplified Chinese',content],
  write_pinyin: ['Write Pinyin with tone marks',content],
  write_translation: ['Write Arabic translation',content],
  draw_arrow: ['Draw an arrow between two existing elements',pair],
  draw_line: ['Draw a line between two existing elements',pair],
  draw_shape: ['Frame an existing element',element],
  highlight_word: ['Highlight a word within an element',{...element,word:text}],
  underline_word: ['Underline a word within an element',{...element,word:text}],
  create_table: ['Display table cells in rows; choose the column count',{...element,cells,columns:{type:'INTEGER'}}],
  create_timeline: ['Display ordered milestones',{...element,cells}],
  animate_text: ['Animate an existing element',element],
  move_element: ['Move an existing element before another',pair],
  replace_element: ['Replace text on an existing element',content],
  erase_element: ['Remove an existing element',element],
  clear_board: ['Clear teacher board',{}],
  display_question: ['Write a question without revealing the answer',content],
  reveal_answer: ['Show the answer only after a genuine student attempt',content],
  show_correction: ['Show the original, correction and reason',{...element,original:text,corrected:text,reason:text}],
  focus_element: ['Show focus on an existing element',element],
  wait_for_student: ['End this explanation and wait for the student after audio plays',{}]
};
export const boardTools=Object.entries(specs).map(([name,[description,properties]])=>({
  name,description,parameters:{type:'OBJECT',properties,required:Object.keys(properties)}
}));
export function validateBoardEvent(name,args){
  if(!Object.hasOwn(specs,name)||!args||typeof args!=='object'||Array.isArray(args))throw Error('Invalid board command');
  const [,fields]=specs[name];
  if(Object.keys(args).length!==Object.keys(fields).length)throw Error('Unexpected fields');
  for(const [field,schema] of Object.entries(fields)){
    const value=args[field];
    const validText=value=>typeof value==='string'&&value.trim().length>0&&value.length<=500;
    const valid=schema.type==='ARRAY'?Array.isArray(value)&&value.length>=2&&value.length<=24&&value.every(validText):
      schema.type==='INTEGER'?Number.isInteger(value)&&value>=2&&value<=5:validText(value);
    if(!valid)throw Error('Invalid field: '+field);
  }
  if(name==='create_table'&&args.cells.length%args.columns!==0)throw Error('Incomplete table row');
  return {name,args};
}
export function updateBoard(board,event){
  const {name,args}=event;
  if(name==='clear_board')return [];
  if(name==='wait_for_student')return board;
  const byId=id=>board.find(item=>item.id===id);
  const current=byId(args.id);
  if(name==='erase_element')return board.filter(item=>item!==current&&item.from!==args.id&&item.to!==args.id);
  if(name==='move_element'){
    const from=byId(args.from),to=byId(args.to);
    if(!from||!to||from===to)return board;
    const result=board.filter(item=>item!==from);
    result.splice(result.indexOf(to),0,from);
    return result;
  }
  if(name==='draw_arrow'||name==='draw_line'){
    if(!byId(args.from)||!byId(args.to)||args.from===args.to)return board;
    const id=JSON.stringify([name,args.from,args.to]);
    if(board.some(item=>item.id===id))return board;
    return [...board,{name,id,...args}].slice(-60);
  }
  if(['draw_shape','highlight_word','underline_word','focus_element','animate_text','replace_element'].includes(name)){
    if(!current)return board;
    const change=name==='replace_element'?{text:args.text}:name==='highlight_word'?{highlight:args.word}:
      name==='underline_word'?{underline:args.word}:name==='draw_shape'?{framed:true}:name==='focus_element'?{focused:true}:{animated:true};
    return board.map(item=>item===current?{...item,...change}:name==='focus_element'?{...item,focused:false}:item);
  }
  const item={name,...args};
  return current?board.map(entry=>entry===current?item:entry):[...board,item].slice(-60);
}
export class BoardTimeline {
  pending=[];
  scheduled=[];
  add(event){if(this.pending.length<60)this.pending.push(event);}
  attach(start,end){
    for(const event of this.pending){
      const at=event.name==='wait_for_student'?end:start;
      this.scheduled.push({at,event});
    }
    this.pending=[];
    this.scheduled.sort((a,b)=>a.at-b.at);
  }
  tick(clock){
    const due=[];
    while(this.scheduled[0]?.at<=clock)due.push(this.scheduled.shift().event);
    return due;
  }
  remove(ids){
    this.pending=this.pending.filter(event=>!ids.includes(event.id));
    this.scheduled=this.scheduled.filter(({event})=>!ids.includes(event.id));
  }
  cancel(){this.pending=[];this.scheduled=[];}
}

