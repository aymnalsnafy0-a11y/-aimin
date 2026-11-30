import {languages} from './learning.js';
import {BoardTimeline,updateBoard} from './board-engine.js';
import {renderBoard} from './classroom-ui.js';

const $=id=>document.getElementById(id);
let lang='zh', activity='', state={}, session=null, board=[], pageId='', pageLabel='', pageBoard=[], pageSentences=[], sentenceIndex=0, pageImageURL='';
let selectedImages=[], imageCount=1, imageIndex=0, pageReview=false, pageStage='words', meaningRevealed=false;
const courseTitles={words:'المفردات',listening:'الاستماع',sentences:'فهم الجمل والقواعد',pronunciation:'النطق',comprehension:'فهم الحوار',roles:'تبادل الأدوار',recall:'الاسترجاع',transfer:'استخدام جديد',quiz:'الاختبار',complete:'اكتمل الدرس'};
let courseState=null;
const titles={page:'شرح الصفحة',lesson:'درس مع المعلم',conversation:'محادثة مع المعلم',review:'مراجعة مع المعلم'};
function status(text,active=false){
  $('voice-state').textContent=text;
  $('indicator').classList.toggle('active',active);
}
function notice(text){$('notice').textContent=text;}
async function api(path,data,language=lang){
  const response=await fetch('/api/'+path+'?lang='+language,data===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  return result;
}
async function refresh(){
  const current=lang, data=await api('state',undefined,current);
  if(current!==lang)return;
  state=data;
  renderDaily(data.dailyOxford);
  renderSavedPages(data.pageLessons);
  const count=data.cards.filter(card=>card.due<=Date.now()).length;
  $('due').textContent=count?'مراجعة صوتية · '+count+' عناصر مستحقة':'مراجعة صوتية';
}
function configure(start=false){
  const info=$('provider-info');
  info.replaceChildren();
  for(const [label,value] of Object.entries({'مزود الذكاء والصوت':state.provider||'Google Gemini Live','نموذج الصوت':state.voiceModel||'—','نموذج النص':state.textModel||'—','الخادم المحلي':location.origin,'حالة الإعداد':state.configured?'المفتاح موجود، اختبر الاتصال':'المفتاح غير موجود'})){
    for(const [tag,text] of [['dt',label],['dd',value]]){
      const el=document.createElement(tag);el.textContent=text;info.append(el);
    }
  }
  $('setup-help').textContent=state.configured?'اختبار الاتصال يهيئ جلسة قصيرة دون ميكروفون أو بيانات تعليمية.':'أضف مفتاح Google AI Studio إلى GEMINI_API_KEY في ملف .env ثم أعد تشغيل الخادم. قد يتعذر الاتصال من الصين القارية.';
  $('start-from-settings').hidden=!start||!state.configured;
  $('check-result').textContent='';
  $('preferences').showModal();
}
function renderDaily(plan){
  $('english-daily').hidden=lang!=='en';
  const items=plan?.items||[];
  const count=$('daily-count');
  $('daily-count-label').hidden=items.length>0;
  count.disabled=items.length>0||!plan?.available;
  count.max=String(plan?.available||1);
  if(plan?.available&&Number(count.value)>plan.available)count.value=String(plan.available);
  $('daily-start').disabled=!plan?.available&&!items.length;
  $('daily-start').textContent=items.length?'تابع كلمات اليوم':'ابدأ';
  $('daily-summary').textContent=items.length?items.length+' كلمات محفوظة لليوم':plan&&!plan.available?'ملف أكسفورد غير متاح.':'';
  $('daily-words').hidden=!items.length;
  $('daily-words').replaceChildren(...items.map(item=>{
    const entry=document.createElement('li');
    entry.textContent=item.word;
    return entry;
  }));
}
$('english-daily').onsubmit=async event=>{
  event.preventDefault();
  if(lang!=='en')return;
  $('daily-start').disabled=true;
  try{
    const plan=await api('english-daily',{count:Number($('daily-count').value)},'en');
    if(lang!=='en')return;
    state.dailyOxford=plan;
    renderDaily(plan);
    openActivity('lesson');
  }catch(error){
    $('daily-summary').textContent=error.message;
    $('daily-start').disabled=false;
  }
};
$('settings').onclick=()=>configure();
$('check').onclick=async()=>{
  $('check').disabled=true;$('check-result').textContent='جارٍ اختبار تهيئة الاتصال…';
  try{const result=await api('provider-check',{});$('check-result').textContent='اتصل نموذج الصوت خلال '+result.ms+' مللي ثانية.';}
  catch(error){$('check-result').textContent=error.message;}
  finally{$('check').disabled=false;}
};
$('start-from-settings').onclick=()=>{
  if(!$('consent').checked){$('check-result').textContent='وافق على الإرسال لتبدأ الجلسة.';return;}
  $('preferences').close();startVoice();
};
$('consent').onchange=()=>{if(!$('consent').checked&&session)endVoice('أُوقف إرسال الصوت.');};
function draw(empty='تظهر كتابات المعلم هنا أثناء الشرح.'){
  renderBoard($('board-content'),activity==='page'&&!courseState&&(pageStage==='words'||pageStage==='sentences'&&meaningRevealed)?[...pageBoard,...board]:board,empty);
  $('board-content').scrollTop=board.length?$('board-content').scrollHeight:0;
}
function voiceConsent(){return activity==='page'?Boolean(pageId)&&$('page-consent').checked:$('consent').checked;}
function showPageStage(){
  $('page-stage-title').textContent=courseTitles[pageStage]||'الدرس';
  $('sentence-details').hidden=!['sentences','pronunciation'].includes(pageStage);
  $('source-figure').hidden=['listening','recall','quiz'].includes(pageStage);
  $('stage-instructions').textContent=courseState
    ?pageStage==='complete'?'حُفظت نتائجك ومواعيد المراجعة.':'تقدّمك: '+courseState.completed+' من '+courseState.total+' تدريبات. المعلم ينتظر محاولتك قبل الانتقال.'
    :'';
  if(['sentences','pronunciation'].includes(pageStage))showSentence();
}
function showSentence(){
  const sentence=pageSentences[sentenceIndex];
  if(!sentence)return;
  $('sentence-progress').textContent='الجملة '+(sentenceIndex+1)+' من '+pageSentences.length;
  $('sentence-text').textContent=sentence.text;
  $('sentence-pronunciation').textContent=sentence.pronunciation;
  $('sentence-meaning').textContent=meaningRevealed?sentence.meaning:'';
  $('sentence-meaning').hidden=!meaningRevealed;
  $('guess-hint').hidden=meaningRevealed;
}
function openActivity(next){
  $('page-practice').hidden=next!=='page';
  if(next==='page'){$('source-image').src=pageImageURL;showImage();showPageStage();}
  activity=next;
  $('saved-pages').hidden=true;
  $('home').hidden=true;$('classroom').hidden=false;
  const lesson=languages[lang];
  $('level').textContent=lesson.name+' · المستوى '+lesson.level;
  $('lesson').textContent=next==='page'&&pageReview?'مراجعة · '+pageLabel:next==='lesson'?(lang==='zh'?'استخدام 了 مع الأفعال المكتملة':'تدريب أكسفورد مع المعلم'):titles[next];
  $('board-status').textContent='';
  $('transcript').replaceChildren();
  board=[];draw();
  if(matchMedia('(max-width: 730px)').matches)$('transcript').parentElement.open=false;
  if(!state.configured||!voiceConsent()){status('اضبط اتصال المعلم لتبدأ.');configure(true);}
  else startVoice();
}
for(const button of document.querySelectorAll('[data-activity]')){
  button.onclick=()=>openActivity(button.dataset.activity);
}
$('home-button').onclick=()=>{
  endVoice();
  if(activity==='page'){$('teach-form-slot').append($('page-form'));resetPage();}
  activity='';$('classroom').hidden=true;$('home').hidden=false;notice('');
  refresh().catch(error=>notice(error.message));
};
$('language').onchange=()=>{
  if(activity)$('home-button').click();
  lang=$('language').value;state={};

  const lesson=document.querySelector('[data-activity=lesson]');
  lesson.hidden=lang==='en';
  renderDaily();
  refresh().catch(error=>notice(error.message));
};
function renderSavedPages(lessons){
  const list=$('saved-page-list');
  list.replaceChildren();
  $('saved-pages').hidden=Boolean(activity)||!lessons.length;
  for(const lesson of lessons){
    const button=document.createElement('button');
    button.textContent='راجع · '+lesson.title;
    button.onclick=()=>openSavedPage(lesson,true);
    const resume=document.createElement('button');
    resume.textContent='تابع · '+lesson.title;
    resume.onclick=()=>openSavedPage(lesson,false);
    if(lesson.due&&lesson.due<=Date.now())button.textContent='حان وقت مراجعة · '+lesson.title;
    list.append(resume);
    list.append(button);
  }
}
function pageImagePath(id){return '/api/page-lesson-image?'+new URLSearchParams({id,lang,position:imageIndex});}
async function openSavedPage(lesson,review){
  const current=lang;
  try{
    const response=await fetch('/api/page-lesson?'+new URLSearchParams({id:lesson.id,lang:current}));
    const saved=await response.json();
    if(!response.ok)throw Error(saved.error);
    if(current!==lang||activity||$('page-dialog').open)return;
    $('page-dialog').append($('page-form'));
    resetPage();
    pageReview=review;
    pageId=saved.id;pageLabel=lesson.title;pageBoard=saved.board;pageSentences=saved.sentences;
    imageCount=saved.imageCount||1;pageImageURL=pageImagePath(pageId);
    $('page-upload').hidden=true;
    $('read-page').hidden=true;
    $('start-page').hidden=false;
    $('start-page').textContent='ابدأ المراجعة بالصوت';
    $('page-consent-label').textContent='أوافق على إرسال محتوى الدرس المحفوظ إلى Google للمراجعة.';
    $('page-result').textContent=lesson.title;
    $('page-dialog').showModal();
  }catch(error){notice(error.message);}
}
function resetPage(){
  $('page-form').reset();
  pageId='';pageLabel='';pageBoard=[];pageSentences=[];sentenceIndex=0;pageImageURL='';
  selectedImages=[];imageCount=1;imageIndex=0;courseState=null;pageReview=false;pageStage='words';meaningRevealed=false;
  $('page-upload').hidden=false;
  $('read-page').hidden=false;
  $('start-page').hidden=true;
  $('start-page').textContent='ابدأ الشرح بالصوت';
  $('page-consent-label').textContent='أوافق على إرسال الصورة ومحتواها إلى Google لشرح الصفحة.';
  $('page-result').textContent='';
  $('selected-image').textContent='';
}
$('teach-form-slot').append($('page-form'));
$('page-dialog').addEventListener('close',()=>{if(activity!=='page'){$('teach-form-slot').append($('page-form'));resetPage();}});
function selectImages(files){
  selectedImages=[...files];
  $('selected-image').textContent=files.length?'الصور المختارة: '+[...files].map(file=>file.name).join('، '):'';
}
$('page-file').onchange=()=>selectImages($('page-file').files);
$('paste-image').onclick=()=>{$('selected-image').textContent='انسخ الصور ثم اضغط Ctrl+V هنا.';};
$('page-form').addEventListener('paste',event=>{
  if($('page-dialog').open||$('read-page').disabled)return;
  const files=[...(event.clipboardData?.items||[])].filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
  if(!files.length)return;
  event.preventDefault();
  selectImages([...selectedImages,...files]);
});
$('page-upload').ondragover=event=>event.preventDefault();
$('page-upload').ondrop=event=>{event.preventDefault();if(!$('read-page').disabled)selectImages(event.dataTransfer.files);};
function showImage(){
  $('source-image').src=pageImagePath(pageId);
  $('source-nav').hidden=imageCount<2;
  $('previous-source').disabled=imageIndex===0;
  $('next-source').disabled=imageIndex>=imageCount-1;
}
$('previous-source').onclick=()=>{if(imageIndex>0){imageIndex--;showImage();}};
$('next-source').onclick=()=>{if(imageIndex<imageCount-1){imageIndex++;showImage();}};
$('page-form').onsubmit=async event=>{
  event.preventDefault();
  if($('page-dialog').open)return;
  const files=selectedImages,current=lang;
  const accepted=['image/png','image/jpeg','image/webp'];
  if(!files.length||files.length>3||files.some(file=>!accepted.includes(file.type)||file.size>5*1024*1024)){
    $('page-result').textContent='اختر من صورة إلى ثلاث صور PNG أو JPG أو WebP، حتى ٥ ميغابايت لكل صورة.';
    return;
  }
  const read=$('read-page');
  read.disabled=true;$('page-file').disabled=true;
  $('page-result').textContent='يقرأ المعلم الصور ويجهز الدرس…';
  try{
    const images=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve({type:file.type,image:reader.result.split(',')[1]});
      reader.onerror=()=>reject(Error('تعذر قراءة ملف الصورة.'));
      reader.readAsDataURL(file);
    })));
    if(!$('page-consent').checked||current!==lang||selectedImages!==files)return;
    const result=await api('page-image',{images,consent:true},current);
    if(current!==lang||!$('page-consent').checked||selectedImages!==files)return;
    pageId=result.id;pageLabel=result.board[0]?.text||'';
    pageBoard=result.board;pageSentences=result.sentences;imageCount=result.imageCount||1;imageIndex=0;
    pageImageURL=pageImagePath(pageId);
    $('page-result').textContent='حُفظ الدرس.';
    openActivity('page');
  }catch(error){$('page-result').textContent=error.message;}
  finally{read.disabled=false;$('page-file').disabled=false;}
};
$('start-page').onclick=()=>{
  if(!pageId)return;
  if(!$('page-consent').checked){$('page-result').textContent='وافق على الإرسال لبدء الجلسة.';return;}
  openActivity('page');
  $('page-dialog').close();
};
function addTurn(role,text){
  const line=document.createElement('p'), label=document.createElement('strong');
  line.dir='auto';
  label.textContent=role==='user'?'أنت · ':'المعلم · ';
  const content=document.createTextNode(text);
  line.append(label,content);$('transcript').append(line);
  $('transcript').scrollTop=$('transcript').scrollHeight;
  return content;
}
function clearPlayback(s){
  for(const source of s.sources)source.stop();
  s.sources.clear();s.timeline.cancel();s.next=0;s.wait=[];s.turnAudio=[];s.turnOpen=false;
}
function endVoice(message=''){
  const s=session;session=null;
  if(s){
    s.socket?.close();s.stream?.getTracks().forEach(track=>track.stop());
    clearPlayback(s);s.context?.close().catch(()=>{});cancelAnimationFrame(s.frame);
  }
  if(s?.queuedText&&!$('message').value)$('message').value=s.queuedText;
  $('connect').textContent='ابدأ الصوت';$('talk').hidden=true;
  $('pause').disabled=true;$('repeat').disabled=true;
  $('pause').textContent='إيقاف الشرح مؤقتًا';
  status(message||'بانتظار بدء الجلسة');
}
function decode(ctx,chunk,rate){
  const bytes=Uint8Array.from(atob(chunk),c=>c.charCodeAt(0)), pcm=new DataView(bytes.buffer);
  const buffer=ctx.createBuffer(1,Math.floor(bytes.length/2),rate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=pcm.getInt16(i*2,true)/32768;
  return buffer;
}
function play(s,buffer,attach){
  const ctx=s.context, source=ctx.createBufferSource();
  const speed=Number($('speed').value);
  const start=Math.max(ctx.currentTime+.025,s.next);
  source.buffer=buffer;source.playbackRate.value=speed;source.connect(ctx.destination);
  s.next=start+buffer.duration/speed;
  if(attach)s.timeline.attach(start,s.next);
  s.sources.add(source);source.onended=()=>s.sources.delete(source);source.start(start);
}
function clock(s){
  if(session!==s)return;
  if(!s.paused){
    for(const event of s.timeline.tick(s.context.currentTime)){
      board=updateBoard(board,event);
      if(event.name==='wait_for_student')s.waiting=true;
      else{
        $('board-status').textContent=event.name==='show_correction'?'يصحح إجابتك':'يكتب على السبورة';
        draw();
      }
      if(s.socket?.readyState===1)s.socket.send('played:'+event.id);
    }
    if(s.courseAdvance&&!s.turnOpen&&s.context.currentTime>=s.next&&s.socket?.readyState===1){
      s.courseAdvance=false;s.turnOpen=true;
      s.socket.send('course:played');
    }
    if(s.queuedText&&courseState?.stage!=='complete'&&!s.turnOpen&&s.context.currentTime>=s.next&&s.socket?.readyState===1){
      const text=s.queuedText;
      s.queuedText='';
      s.turnOpen=true;
      s.waiting=false;
      s.socket.send('text:'+text);
      addTurn('user',text);
      notice('');
    }
    if(s.ready){
      if(courseState?.stage==='complete')status('اكتمل الدرس وحُفظ تقدّمك');
      else if(s.context.currentTime<s.next)status('المعلم يتحدث',true);
      else if(s.turnOpen)status('المعلم يفكر',true);
      else if(!s.stream)status(activity==='page'?'اكتب إجابتك أو اسأل المعلم':'المايك غير متاح · اكتب إجابتك',true);
      else status(s.talking?'يسجّل محاولتك':s.waiting?'بانتظار إجابتك':s.ptt?'اضغط لتتحدث':'المعلم يستمع',true);
    }
  }
  if(activity==='page'){
    const locked=courseState?.stage==='complete'||!s.ready||s.turnOpen||s.talking||s.queuedText||s.paused||s.context.currentTime<s.next;
    $('talk').disabled=Boolean(s.enablingMic||courseState?.stage==='complete'||(s.stream&&!s.talking&&locked));
  }
  s.frame=requestAnimationFrame(()=>clock(s));
}
async function enableMicrophone(s){
  if(s.stream||s.enablingMic)return;
  let stream;
  s.enablingMic=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
    if(session!==s){stream.getTracks().forEach(track=>track.stop());return;}
    await s.context.audioWorklet.addModule('/capture.js');
    if(session!==s){stream.getTracks().forEach(track=>track.stop());return;}
    const capture=new AudioWorkletNode(s.context,'capture');
    const silent=s.context.createGain();silent.gain.value=0;
    s.context.createMediaStreamSource(stream).connect(capture).connect(silent).connect(s.context.destination);
    capture.port.onmessage=event=>{
      const socket=s.socket;
      if(s.hasAudio&&socket?.readyState===1&&socket.bufferedAmount<64000&&(!s.ptt||s.talking)&&!s.paused)socket.send(event.data);
    };
    s.stream=stream;
    notice('');
  }catch(error){
    stream?.getTracks().forEach(track=>track.stop());
    if(session===s){
      const reason=error.name==='NotAllowedError'?'إذن الميكروفون مرفوض':error.name==='NotFoundError'?'لم يُعثر على ميكروفون':'تعذر فتح الميكروفون';
      notice(reason+'. يمكنك سماع الشرح والرد كتابةً.');
      $('transcript').parentElement.open=true;
    }
  }finally{s.enablingMic=false;}
}
$('enable-mic').onclick=()=>{
  $('mic-dialog').close();
  if(session)enableMicrophone(session);
};
async function startVoice(){
  if(!state.configured||!voiceConsent()){configure(true);return;}
  if(session)return;
  if(activity==='page'&&pageStage==='sentences'){meaningRevealed=false;board=[];showSentence();draw();}
  if(activity!=='page'){board=[];draw();$('board-status').textContent='';}
  const s={sources:new Set(),timeline:new BoardTimeline(),next:0,wait:[],turnAudio:[],transcripts:{},ptt:activity==='page'||lang==='en'||$('mode').value==='ptt'};
  session=s;
  $('connect').textContent='أنهِ الصوت';
  status('بانتظار إذن الميكروفون…');
  try{
    s.context=new AudioContext();
    await s.context.resume();
    if(activity!=='page'||$('page-mic').checked)await enableMicrophone(s);
    if(session!==s)return;
    if(activity==='page')$('transcript').parentElement.open=true;
    const socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/live?'+new URLSearchParams({lang,activity,...(activity==='page'?{pageId,course:'yes',sentence:sentenceIndex,stage:pageStage,pageReview:pageReview?'yes':'no'}:{}),mode:s.ptt?'ptt':'auto',voice:$('voice').value,consent:'yes'}));
    s.socket=socket;
    status('جارٍ الاتصال بمعلم Gemini…');
    socket.onmessage=event=>{
      if(session!==s)return;
      const m=JSON.parse(event.data);
      if(m.course){
        courseState=m.course;pageStage=m.course.stage;sentenceIndex=m.course.index;
        meaningRevealed=pageStage==='pronunciation';s.turnOpen=pageStage!=='complete';
        board=[];showPageStage();draw();
      }
      if(m.courseAdvance)s.courseAdvance=true;
      if(m.showMeaning&&activity==='page'&&pageStage==='sentences'){meaningRevealed=true;showSentence();draw();}
      if(m.error){endVoice(m.error);return;}
      if(m.ready){
        s.ready=true;s.turnOpen=true;
        $('talk').hidden=activity!=='page'&&!s.ptt;
        $('talk').textContent='تكلّم';
        $('pause').disabled=false;
        clock(s);
      }
      if(m.retryOpening){clearPlayback(s);s.turnOpen=true;notice('يعيد المعلم محاولة بدء الشرح الصوتي…');}
      if(m.voiceWarning)notice(m.voiceWarning);
      if(m.interrupted){clearPlayback(s);s.interrupted=true;s.waiting=false;delete s.transcripts.model;}
      if(m.cancelEvents){
        s.timeline.remove(m.cancelEvents);
        s.wait=s.wait.filter(event=>!m.cancelEvents.includes(event.id));
      }
      if(m.event){
        const event={...m.event,id:m.eventId};
        if(event.name==='wait_for_student')s.wait.push(event);
        else s.timeline.add(event);
      }
      if(m.audio){
        if(!s.hasAudio)s.hasAudio=true;
        const pcm=decode(s.context,m.audio,m.rate||24000);
        s.turnOpen=true;s.waiting=false;
        if(s.turnAudio.length<600)s.turnAudio.push(pcm);
        play(s,pcm,true);
      }
      if(m.text){
        if(m.role==='user')s.waiting=false;
        const prior=s.transcripts[m.role];
        if(prior)prior.appendData(m.text);
        else s.transcripts[m.role]=addTurn(m.role,m.text);
        if(m.finished)delete s.transcripts[m.role];
      }
      if(m.saved){notice('حُدّث سجل المراجعة.');refresh().catch(()=>{});}
      if(m.turnComplete){
        if(!s.interrupted&&s.turnAudio.length){
          s.timeline.attach(s.next,s.next);
          for(const item of s.wait)s.timeline.scheduled.push({at:s.next,event:item});
          s.lastAudio=s.turnAudio;$('repeat').disabled=false;
        }
        s.timeline.pending=[];s.wait=[];s.turnAudio=[];s.turnOpen=false;s.interrupted=false;
        s.transcripts={};
      }
    };
    socket.onclose=()=>{if(session===s)endVoice('انقطع الاتصال. يمكنك إعادة بدء الصوت.');};
  }catch{if(session===s)endVoice('تعذر بدء تشغيل الصوت في المتصفح. حاول بدء الجلسة مجددًا.');}
}
$('connect').onclick=()=>session?endVoice('انتهت الجلسة الصوتية.'):startVoice();
$('talk').onclick=()=>{
  const s=session;if(!s?.ready)return;
  if(!s.stream){$('mic-dialog').showModal();return;}
  if(s.paused)return;
  if(activity==='page'&&!s.talking&&(s.turnOpen||s.queuedText||s.context.currentTime<s.next))return;
  s.talking=!s.talking;
  if(s.talking){clearPlayback(s);s.waiting=false;}
  s.socket.send(s.talking?'start':'end');
  if(activity==='page'&&!s.talking)s.turnOpen=true;
  $('talk').textContent=s.talking?'أنهِ التسجيل':'تكلّم';
};
$('pause').onclick=async()=>{
  const s=session;if(!s?.ready)return;
  s.paused=!s.paused;
  $('pause').textContent=s.paused?'استأنف الشرح':'إيقاف الشرح مؤقتًا';
  if(s.paused){status('الشرح متوقف مؤقتًا');await s.context.suspend();}
  else await s.context.resume();
};
$('repeat').onclick=()=>{
  const s=session;if(!s?.lastAudio||s.turnOpen||s.context.currentTime<s.next||s.paused)return;
  for(const buffer of s.lastAudio)play(s,buffer,false);
};
$('chat').onsubmit=async event=>{
  event.preventDefault();
  if(!voiceConsent()||!state.configured){configure(true);return;}
  const field=$('message'), text=field.value.trim(), current=lang;
  if(!text)return;
  const s=session;
  if(s){
    if(!s.ready||s.paused){notice('انتظر اتصال الصوت أو استأنف الجلسة قبل الإرسال.');return;}
    if(activity==='page'){
      if(s.talking){notice('أنه التسجيل قبل إرسال رسالة.');return;}
      if(s.queuedText){notice('هناك إجابة تنتظر الإرسال.');return;}
      s.queuedText=text;field.value='';
      if(s.turnOpen||s.context.currentTime<s.next)notice('سيُرسل ردك بعد انتهاء المقطع الصوتي.');
      return;
    }
    s.socket.send('text:'+text);addTurn('user',text);field.value='';return;
  }
  if(activity==='page'){notice('ابدأ الصوت مجددًا لتسأل عن الصفحة في نفس الجلسة.');return;}
  const button=event.currentTarget.querySelector('button');button.disabled=true;
  try{
    const result=await api('chat',{text,consent:true},current);
    if(lang===current&&activity){addTurn('user',text);addTurn('model',result.reply);field.value='';}
  }catch(error){notice(error.message);}
  finally{button.disabled=false;}
};
refresh().then(async()=>{
  const query=new URLSearchParams(location.search);
  const lesson=state.pageLessons.find(item=>item.id===query.get('bookLesson'));
  if(query.has('bookPage')){
    const page=Number(query.get('bookPage'));
    if(!Number.isInteger(page)||page<17||page>156)throw Error('صفحة الكتاب غير صالحة.');
    const response=await fetch('/api/book/page-image?page='+page);
    if(!response.ok)throw Error('تعذّر تجهيز صفحة الكتاب للدرس.');
    const file=new File([await response.blob()],'HSK2 - صفحة '+(page-16)+'.jpg',{type:'image/jpeg'});
    selectImages([file]);
    $('page-result').textContent='صفحة الكتاب جاهزة. وافق على الإرسال ثم اضغط «ابدأ الدرس».';
    $('page-consent').focus();
    return;
  }
  if(lesson)openSavedPage(lesson,false);
  else if(query.get('tutor')==='conversation')openActivity('conversation');
}).catch(error=>notice(error.message));

