import {guidedRequest,mountGuided} from '/guided-ui.js';
const main=document.getElementById('main');
const nav=document.querySelector('nav');
const names={meaning:'معرفة المعنى',production:'كتابة الكلمة الصينية',pinyin:'تمييز البينيين'};
const publisher='https://www.fltrp-clt.com/pages/book/sigleBook.jsp?id=460136b0fff644f8bf90d99d0d07c322';
let book,state,today,activeQuiz,quizHistory=[],renderId=0,speechId=0;
const el=(tag,text='',cls='')=>{
  const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;
};
function box(tag,cls,...children){const node=el(tag,'',cls);node.append(...children);return node;}
function link(text,to,cls=''){const a=el('a',text,cls);a.href=to;return a;}
function button(text,fn,cls=''){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;}
function source(page){return link('صفحة الملف '+page,'/book/source#page='+page,'button');}
function heading(title,subtitle){return box('header','panel',el('h1',title),el('p',subtitle,'muted'));}
function chinese(tag,value,cls=''){const node=el(tag,value,'zh '+cls);node.lang='zh-Hans';node.dir='ltr';return node;}
async function api(path,payload){
  const r=await fetch('/api/book'+path,payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const body=await r.json();if(!r.ok)throw Error(body.error);return body;
}
async function refresh(){state=await api('/state');}
function showError(error){main.append(el('p',error.message,'notice'));}
function panel(title,...children){return box('section','panel section',el('h2',title),...children);}
const verified=()=>book.vocabulary.filter(word=>word.verified);
function dashboard(){
  const step=today?.step||0, total=today?.total||1;
  const complete=step===total;
  const progress=el('progress','','track');progress.max=total;progress.value=step;progress.setAttribute('aria-label','تقدم درس اليوم');
  const intro=box('div','',el('p',complete?'درس اليوم · مكتمل':'درس اليوم · HSK 2'),
    chinese('h1',today?.chinese||book.lessons[0].chinese),el('p',today?.pinyin||'','hero-reading'),el('p',today?.title||book.lessons[0].title),
    progress,box('div','row section',link(complete?'نتيجة الدرس':step?'تابع الدراسة':'ابدأ درس اليوم','#learn/1','button primary'),link('صفحات الكتاب','#lesson/1','hero-link')));
  main.append(heading('مرحبًا! 你好','درس اليوم والمراجعات التي تنتظرك'),box('section','hero section',intro,chinese('div','学中文','seal')));
  main.append(box('div','grid section',
    box('section','card metric',el('h2','تقدّم الدرس'),el('strong',step+' / '+total),el('p',complete?'أنهيت جميع خطوات هذا المسار.':'يُحفظ موضعك بعد كل خطوة.')),
    box('section','card metric',el('h2','مراجعات مستحقة'),el('strong',String(state.due.length)),link('افتح المراجعة','#review'))
  ));
  const select=el('select');
  select.setAttribute('aria-label','وقت الدراسة اليومي بالدقائق');
  for(const n of [15,30,60,120]){const option=el('option',n+' دقيقة');option.value=n;select.append(option);}
  select.value=state.minutes;
  select.onchange=async()=>{try{await api('/plan',{minutes:Number(select.value)});await refresh();dashboardRedraw();}catch(error){showError(error);}};
  const reviewMinutes=state.due.length?Math.ceil(state.minutes*.4):Math.ceil(state.minutes*.2);
  const practiceMinutes=Math.ceil(state.minutes*.25);
  main.append(panel('خطة اليوم',box('div','row',select,el('p',reviewMinutes+' د مراجعة · '+(state.minutes-reviewMinutes-practiceMinutes)+' د درس · '+practiceMinutes+' د تدريب')),
    box('div','row section',link('محادثة مع المعلم','/?tutor=conversation','button'),link('اختبار تدريبي','#quiz','button'))));
  main.append(backupPanel());
  main.append(panel('نتائج مهارات التدريب',...Object.keys(names).map(skill=>{
    const result=state.skills.find(entry=>entry.skill===skill);
    return el('p',names[skill]+' · '+(result?result.correct+' صحيحة من '+result.total:'بانتظار أول محاولة'));
  })));
}
function backupPanel(){
  const file=el('input');file.type='file';file.accept='application/json,.json';file.hidden=true;
  const notice=el('p','','notice');notice.setAttribute('role','status');
  file.onchange=async()=>{
    const selected=file.files[0];
    if(!selected)return;
    try{
      if(selected.size>240000)throw Error('ملف النسخة الاحتياطية أكبر من الحد المدعوم.');
      await api('/restore',JSON.parse(await selected.text()));
      await refresh();dashboardRedraw();
      const message=main.querySelector('.backup-status');if(message)message.textContent='دُمجت النسخة مع التقدّم المحفوظ.';
    }catch(error){notice.textContent=error.message;}
    finally{file.value='';}
  };
  notice.classList.add('backup-status');
  const save=button('تصدير تقدّم الكتاب',async()=>{
    try{
      const data=await api('/backup');
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const download=link('تحميل',url);download.download='hsk2-progress.json';download.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){notice.textContent=error.message;}
  });
  return panel('نسخة من تقدّمك',box('div','row',save,button('استيراد تقدّم محفوظ',()=>file.click()),file),notice);
}
function dashboardRedraw(){if(!location.hash||location.hash==='#home'){main.replaceChildren();dashboard();}}
function lessons(){
  main.append(heading('دروس الكتاب','التنقل حسب ترتيب النسخة المرفوعة'));
  main.append(box('div','grid section',...book.lessons.map(lesson=>box('article','card',
    link('الدرس '+lesson.id,'#lesson/'+lesson.id),chinese('h3',lesson.chinese),el('p',lesson.title),el('small','صفحات الكتاب '+(lesson.first-16)+'–'+(lesson.last-16),'muted')))));
}
async function viewLesson(id,requestId){
  const lesson=book.lessons.find(item=>item.id===Number(id));
  if(!lesson)throw Error('الدرس غير موجود.');
  const [position]=await Promise.all([api('/position?lesson='+lesson.id),api('/read',{lesson:lesson.id})]);
  if(requestId!==renderId)return;
  const arabicPage=n=>String(n-16).padStart(3,'0');
  main.append(heading(lesson.title,'الدرس '+lesson.id+' · صفحات الكتاب '+arabicPage(lesson.first)+'–'+arabicPage(lesson.last)));
  const title=chinese('p',lesson.chinese,'book-lesson-title');
  const select=el('select'); select.setAttribute('aria-label','رقم صفحة الكتاب');
  for(let n=lesson.first;n<=lesson.last;n++){
    const option=el('option','صفحة '+arabicPage(n));option.value=n;select.append(option);
  }
  select.value=position.page;
  const raw=el('pre','','source-lines');raw.dir='auto';
  const original=source(position.page);
  const figure=el('img','','book-page-image');figure.decoding='async';
  const warning=el('p','','notice');warning.setAttribute('role','status');warning.hidden=true;
  figure.onerror=()=>{figure.hidden=true;warning.hidden=false;warning.textContent='تعذّرت معاينة الصورة. افتح الصفحة من ملف الكتاب الأصلي.';};
  const teach=link('علّمني هذه الصفحة','/?bookPage='+position.page,'button primary');
  const previous=button('الصفحة السابقة',()=>move(-1));
  const next=button('الصفحة التالية',()=>move(1));
  const pageLabel=el('p','','muted');pageLabel.setAttribute('role','status');
  const controls=box('div','row book-toolbar',previous,select,next);
  const scan=box('figure','book-page-frame',pageLabel,figure,warning);
  const ocr=box('details','book-ocr',el('summary','عرض النص المستخرج آليًا'),raw);
  let pendingSave=Promise.resolve();
  function move(delta){select.value=Number(select.value)+delta;read();}
  async function read(){
    const page=Number(select.value);
    previous.disabled=page<=lesson.first;next.disabled=page>=lesson.last;
    pageLabel.textContent='صفحة الكتاب '+arabicPage(page);
    original.href='/book/source#page='+page;
    original.textContent='افتح في الكتاب الأصلي';
    teach.href='/?bookPage='+page;
    figure.alt='صورة صفحة '+arabicPage(page)+' من درس '+lesson.title;
    warning.hidden=true;figure.hidden=false;
    figure.src='/api/book/page-image?page='+page;
    raw.textContent='جارٍ تحميل النص…';
    pendingSave=pendingSave.catch(()=>{}).then(()=>api('/position',{lesson:lesson.id,page}));
    try{
      const data=await api('/page?page='+page);
      if(Number(select.value)===page)raw.textContent=data.lines.join('\n')||'لا يوجد نص مقروء في هذه الصفحة.';
      await pendingSave;
    }catch(error){if(Number(select.value)===page){warning.hidden=false;warning.textContent=error.message;}}
  }
  select.onchange=read;
  main.append(panel('صفحات الدرس بالترتيب الأصلي',title,controls,scan,box('div','row section',teach,original),ocr));
  const hits=book.textHeaders.filter(item=>item.page>=lesson.first&&item.page<=lesson.last);
  if(hits.length)main.append(panel('انتقل إلى نص في الدرس',box('div','row',...hits.map(hit=>button('النص '+hit.number+' · ص '+arabicPage(hit.page),()=>{select.value=hit.page;read();scan.scrollIntoView({block:'start'});})))));
  const grammar=box('details','panel section',el('summary','موضوعات القواعد في فهرس الكتاب'),...lesson.grammar.map(rule=>el('p',rule)));
  main.append(grammar);
  if(lesson.id===1)main.append(panel('تدريب إضافي على الدرس الأول',link('تابع المسار التفاعلي','#learn/1','button'),link('افتح حوار المطار المراجع','#dialogue','button'),button('درّبني على حوار المطار',async event=>{
    const control=event.currentTarget;control.disabled=true;
    try{const result=await api('/teach',{lesson:1});location.href='/?bookLesson='+encodeURIComponent(result.pageId);}
    catch(error){control.disabled=false;showError(error);}
  })));
  await read();
}
function words(){
  main.append(heading('الكلمات','مدخلات الملحق المستخرجة آليًا تحمل وسم «للتدقيق». التدريبات تستخدم الكلمات المراجعة.'));
  const search=el('input','','search');search.type='search';search.placeholder='ابحث بالصينية أو البينيين أو العربية';search.setAttribute('aria-label',search.placeholder);
  const list=el('div','','grid section');
  const clean=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function paint(){
    const query=clean(search.value.trim());
    const matches=[...verified(),...book.vocabulary.filter(word=>!word.verified)].filter(word=>clean([word.term,word.pinyin,word.ar||''].join(' ')).includes(query));
    list.replaceChildren(...matches.map(word=>box('article','card',chinese('h3',word.term),el('p',word.pinyin),el('p',word.ar||'للتدقيق','muted'),link('عرض الكلمة','#word/'+encodeURIComponent(word.term)))));
  }
  search.oninput=paint;main.append(box('div','section',search),list);paint();
}
function speech(text,rate,onend){
  const engine=window.speechSynthesis;
  const voice=engine?.getVoices().find(item=>/^zh([-_]|$)/i.test(item.lang));
  if(!voice){showError(Error('لا يتوفر صوت صيني في هذا المتصفح. استخدم تسجيلات الناشر أو المعلم الصوتي.'));return false;}
  const utterance=new SpeechSynthesisUtterance(text);utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=rate;
  utterance.onend=onend||null;utterance.onerror=event=>{if(!['canceled','interrupted'].includes(event.error))showError(Error('تعذر تشغيل الصوت في المتصفح.'));};
  engine.speak(utterance);return true;
}
function wordDetail(term){
  const word=book.vocabulary.find(item=>item.term===decodeURIComponent(term));
  if(!word)throw Error('الكلمة غير موجودة.');
  main.append(heading('الكلمة','الدرس '+word.lesson),box('section','panel section',chinese('h2',word.term,'word'),el('p',word.pinyin),el('p',word.ar||'مدخل مستخرج آليًا يحتاج تدقيقًا.'),el('p',word.en||''),el('p',word.pos||''),box('div','row section',source(word.page),button('استمع · صوت المتصفح',()=>{window.speechSynthesis?.cancel();speech(word.term,1);}),button('استمع ببطء',()=>{window.speechSynthesis?.cancel();speech(word.term,.7);}))));
  if(word.example)main.append(panel('مثال تدريبي',chinese('p',word.example),el('p',word.examplePinyin),el('p',word.exampleAr),link('تدرّب على الكلمات','#quiz','button')));
}
function grammar(){
  main.append(heading('القواعد','موضوعات الدروس كما ظهرت في فهرس الكتاب، مع شرح تدريبي مستقل لترتيب الجملة.'));
  main.append(panel('ترتيب شائع للجملة',box('div','grammar-map section',...['فاعل · 我','زمان · 今天','مكان · 在学校','فعل · 学习','مفعول · 汉语'].map(part=>el('span',part))),chinese('p','我今天在学校学习汉语。'),el('p','أنا أدرس الصينية في المدرسة اليوم. يمكن أن يأتي الزمان في أول الجملة أيضًا.'),link('جرّب ترتيب جملة','#sentences','button')));
  for(const lesson of book.lessons)main.append(panel('الدرس '+lesson.id+' · '+lesson.title,...lesson.grammar.map(rule=>el('p',rule)),source(lesson.first)));
}
function dialogue(){
  const d=book.dialogues[0];
  main.append(heading(d.title,'الحوار الأول المراجع · أصوات التشغيل محلية من المتصفح إن توفرت'));
  const speed=el('select');speed.setAttribute('aria-label','سرعة النطق');for(const rate of [.7,1,1.15]){const o=el('option',String(rate));o.value=rate;speed.append(o);}speed.value=1;
  const translation=el('input');translation.type='checkbox';translation.checked=true;
  const pinyin=el('input');pinyin.type='checkbox';pinyin.checked=true;
  const role=el('select');role.setAttribute('aria-label','إخفاء جمل الشخصية');for(const speaker of ['',...new Set(d.lines.map(line=>line.speaker))]){const o=el('option',speaker||'اعرض كل الأدوار');o.value=speaker;role.append(o);}
  let rows=[];
  function play(index,all=false){
    const session=++speechId;window.speechSynthesis?.cancel();
    function step(i){
      if(session!==speechId||!d.lines[i])return;
      rows.forEach((row,n)=>row.setAttribute('aria-current',String(n===i)));
      if(role.value===d.lines[i].speaker){if(all)return;return;}
      speech(d.lines[i].text,Number(speed.value),()=>{if(all)step(i+1);else rows[i].setAttribute('aria-current','false');});
    }
    step(index);
  }
  const content=el('div');
  function paint(){
    rows=d.lines.map((line,i)=>{
      const concealed=role.value===line.speaker;
      const parts=[chinese('strong',line.speaker),concealed?el('p','دورك في الحوار'):chinese('p',line.text)];
      if(!concealed&&pinyin.checked)parts.push(el('p',line.pinyin,'muted'));
      if(!concealed&&translation.checked)parts.push(el('p',line.ar));
      const hear=button('استمع',()=>play(i));hear.hidden=concealed;
      return box('div','dialogue-line',box('div','',...parts),hear);
    });content.replaceChildren(...rows);
  }
  translation.onchange=paint;pinyin.onchange=paint;role.onchange=()=>{window.speechSynthesis?.cancel();speechId++;paint();};paint();
  main.append(panel('مشغّل الحوار',box('div','row',button('شغّل الحوار',()=>play(0,true),'primary'),button('أوقف الصوت',()=>{speechId++;window.speechSynthesis?.cancel();rows.forEach(row=>row.removeAttribute('aria-current'));}),speed,source(d.page),link('تسجيلات الناشر',publisher,'button')),
    box('div','row section',box('label','',translation,el('span','الترجمة')),box('label','',pinyin,el('span','البينيين')),role),content));
}
function sentences(){
  main.append(heading('مختبر تكوين الجمل','رتّب أجزاء المثال التدريبي. يمكنك الضغط على كل جزء بالماوس أو بلوحة المفاتيح.'));
  const parts=['我','今天','在学校','学习','汉语'];
  const tileOrder=[2,4,0,3,1];
  const selected=[];
  const workspace=el('div','','row section'), answer=el('div','','row section'), feedback=el('p','','notice');feedback.setAttribute('role','status');
  function paint(){
    workspace.replaceChildren(...tileOrder.filter(i=>!selected.includes(i)).map(i=>button(parts[i],()=>{selected.push(i);paint();})));
    answer.replaceChildren(...selected.map((i,n)=>button(parts[i],()=>{selected.splice(n,1);paint();})));
  }
  main.append(panel('أنا أدرس الصينية في المدرسة اليوم',workspace,answer,box('div','row',button('تحقق',()=>{
    const result=selected.map(i=>parts[i]).join('');
    feedback.textContent=['我今天在学校学习汉语','今天我在学校学习汉语'].includes(result)?'ترتيب صحيح. يمكن وضع عبارة الزمان أول الجملة أو بعد الفاعل.':'حاول ترتيب الزمان والمكان قبل الفعل، ثم أضف المفعول بعده.';
  },'primary'),button('إعادة',()=>{selected.length=0;feedback.textContent='';paint();})),feedback));paint();
}
function writing(){
  main.append(heading('كتابة الحروف','شاهد ترتيب الخطوط ثم اكتب الحرف بإصبعك أو الفأرة.'));
  const target=el('div','','stroke-board');
  const filter=el('select');filter.setAttribute('aria-label','الحرف المراد كتابته');
  const chars=[...new Set(verified().flatMap(word=>Array.from(word.term)))];
  for(const char of chars){const option=el('option',char);option.value=char;filter.append(option);}
  const result=el('p','','notice');result.setAttribute('role','status');
  let writer;
  function load(){
    writer?.cancelQuiz();
    target.replaceChildren();
    result.textContent='';
    if(!window.HanziWriter){result.textContent='تعذر تحميل مكتبة الكتابة.';return;}
    writer=window.HanziWriter.create(target,filter.value,{
      width:220,height:220,padding:16,strokeColor:'#165743',drawingColor:'#192923',
      charDataLoader:(char,done,fail)=>fetch('/api/hanzi?char='+encodeURIComponent(char)).then(response=>{
        if(!response.ok)throw Error('لا تتوفر بيانات رسم لهذا الحرف.');
        return response.json();
      }).then(done).catch(error=>{result.textContent=error.message;fail(error);})
    });
  }
  filter.onchange=load;
  main.append(panel('تدريب الخطوط',box('div','row',filter,button('اعرض ترتيب الخطوط',()=>{writer?.cancelQuiz();writer?.animateCharacter();}),button('تتبّع الحرف',()=>practice(true)),button('اكتب من الذاكرة',()=>practice(false),'primary')),target,result));
  function practice(outline){
    if(!writer)return;
    if(outline)writer.showOutline();else writer.hideOutline();
    writer.quiz({showHintAfterMisses:outline?2:false,onMistake:()=>{result.textContent='جرّب مرة أخرى. راجع موضع الخط واتجاهه.';},onComplete:summary=>{result.textContent='اكتمل الحرف · الأخطاء: '+summary.totalMistakes;}});
  }
  load();
}
function shuffled(values){
  const result=[...values];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
function questionSet(review){
  if(review)return state.due.filter(item=>verified().some(word=>word.term===item.term));
  return shuffled(verified()).flatMap(word=>[{term:word.term,skill:'meaning'},{term:word.term,skill:'production'},{term:word.term,skill:'pinyin'}]);
}
function quiz(review){
  main.append(heading(review?'المراجعة الذكية':'اختبار الكلمات','تدريب محلي على الكلمات المراجعة، ويُحفظ أداؤك لكل مهارة.'));
  const questions=questionSet(review);quizHistory=[];
  if(!questions.length){main.append(panel('لا توجد عناصر مستحقة الآن',link('اختبر الكلمات','#quiz','button')));return;}
  activeQuiz={questions,index:0,right:0,started:Date.now(),review};
  const deck=el('div');main.append(deck);renderQuestion(deck);
}
function renderQuestion(deck){
  const current=activeQuiz, item=current.questions[current.index];
  deck.replaceChildren();
  if(!item){
    deck.append(panel('نتيجة التدريب',el('p',current.right+' صحيحة من '+current.questions.length+' · '+Math.max(1,Math.round((Date.now()-current.started)/1000))+' ثانية'),
      ...quizHistory.filter(row=>!row.correct).map(row=>el('p',row.term+' · إجابتك: '+row.answer+' · المتوقع: '+row.expected)),link('أخطائي','#mistakes','button')));
    return;
  }
  const word=verified().find(w=>w.term===item.term);
  const prompt=item.skill==='meaning'?'ما معنى '+word.term+'؟':item.skill==='pinyin'?'اختر البينيين الصحيح لكلمة '+word.term:'اكتب بالصينية: '+word.ar;
  const card=panel('سؤال '+(current.index+1)+' من '+current.questions.length,el('p',prompt));
  const response=el('p','','notice');response.setAttribute('role','status');
  let busy=false;
  async function submit(answer){
    if(busy||!answer.trim())return;
    busy=true;
    try{
      const result=await api('/attempt',{term:item.term,skill:item.skill,answer});
      if(activeQuiz!==current||!deck.isConnected)return;
      quizHistory.push({term:item.term,answer,...result});
      current.right+=Number(result.correct);
      if(!current.review&&item.skill==='meaning'&&!result.correct){
        const next=current.questions.findIndex((q,index)=>index>current.index&&q.term===item.term&&q.skill==='production');
        if(next>=0){const [hard]=current.questions.splice(next,1);current.questions.splice(Math.min(current.index+3,current.questions.length),0,hard);}
      }
      response.className='feedback '+(result.correct?'correct':'incorrect');
      response.textContent=(result.correct?'إجابة صحيحة. ':'الإجابة المتوقعة: '+result.expected+' · ')+result.example;
      card.querySelectorAll('button,input').forEach(control=>control.disabled=true);
      card.append(button('متابعة',()=>{current.index++;renderQuestion(deck);},'primary'));
    }catch(error){busy=false;response.textContent=error.message;}
  }
  if(item.skill==='production'){
    const form=el('form','','row section'),input=el('input');input.required=true;input.setAttribute('aria-label','إجابتك بالصينية');
    const send=el('button','تحقق','primary');form.append(input,send);form.onsubmit=event=>{event.preventDefault();submit(input.value);};card.append(form);
  }else{
    const key=item.skill==='meaning'?'ar':'pinyin';
    for(const choice of shuffled(verified().map(word=>word[key])))card.append(button(choice,()=>submit(choice),'option'));
  }
  card.append(response);deck.append(card);
}
function mistakes(){
  main.append(heading('أخطائي','المحاولات الخاطئة في تدريبات الكتاب'));
  if(!state.mistakes.length){main.append(panel('لم تُسجّل أخطاء بعد',link('ابدأ تدريبًا','#quiz','button')));return;}
  for(const item of state.mistakes){
    const word=verified().find(candidate=>candidate.term===item.term);
    if(!word)continue;
    const expected=item.skill==='meaning'?word.ar:item.skill==='pinyin'?word.pinyin:word.term;
    main.append(panel(item.term+' · '+names[item.skill],el('p','إجابتك: '+item.answer),el('p','الإجابة المتوقعة: '+expected),el('p',word.exampleAr)));
  }
}
async function route(){
  const requestId=++renderId;
  window.speechSynthesis?.cancel();speechId++;activeQuiz=null;
  document.documentElement.classList.remove('learning-focus');
  window.dispatchEvent(new Event('guided-leave'));
  const [view='home',id]=(location.hash.slice(1)||'home').split('/');
  for(const a of nav.querySelectorAll('a'))a.toggleAttribute('aria-current',false);
  nav.querySelector('a[href="#'+(['lesson','word'].includes(view)?view==='lesson'?'lessons':'words':Object.keys(views).includes(view)?view:'home')+'"]')?.setAttribute('aria-current','page');
  main.replaceChildren();
  try{
    if(view==='learn'){await mountGuided(main,id,()=>requestId===renderId);return;}
    await Promise.all([refresh(),guidedRequest('/summary').then(result=>today=result)]);
    if(requestId!==renderId)return;
    if(view==='lesson')await viewLesson(id,requestId);
    else if(view==='word')wordDetail(id);
    else (views[view]||dashboard)();
    if(requestId!==renderId)return;
    main.prepend(button(document.documentElement.classList.contains('focus')?'إنهاء التركيز':'وضع التركيز',event=>{
      const enabled=document.documentElement.classList.toggle('focus');event.currentTarget.textContent=enabled?'إنهاء التركيز':'وضع التركيز';
    },'focus-toggle'));
  }catch(error){if(requestId===renderId)showError(error);}
}
const views={home:dashboard,lessons,words,grammar,dialogue,sentences,writing,quiz:()=>quiz(false),review:()=>quiz(true),mistakes};
try{book=await api('');window.addEventListener('hashchange',route);await route();}catch(error){main.replaceChildren();showError(error);}






