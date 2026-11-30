const node=(tag,text='',className='')=>{
  const result=document.createElement(tag);
  result.textContent=text;if(className)result.className=className;return result;
};
function group(tag,className,...children){const result=node(tag,'',className);result.append(...children);return result;}
function control(label,action,kind=''){const result=node('button',label,kind);result.type='button';result.onclick=action;return result;}
function zh(tag,text,className=''){const result=node(tag,text,'zh '+className);result.lang='zh-Hans';result.dir='ltr';return result;}
function pinyin(value){const text=node('p',value,'reading');text.dir='ltr';return text;}
function anchor(label,href,className=''){const result=node('a',label,className);result.href=href;return result;}
export async function guidedRequest(path='',payload){
  const response=await fetch('/api/guided'+path,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{});
  const result=await response.json();if(!response.ok)throw Error(result.error);return result;
}
function audio(text,rate,status,fallback){
  const synth=window.speechSynthesis;
  const available=synth?.getVoices().filter(voice=>/^zh([-_]|$)/i.test(voice.lang))||[];
  const voice=available.find(option=>/^zh[-_]CN$/i.test(option.lang))||available.find(option=>/mandarin/i.test(option.name));
  if(!voice){status.textContent='صوت الماندرين غير متاح في المتصفح. استعن بالبينيين المكتوب.';fallback?.();return;}
  synth.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=rate;
  utterance.onerror=event=>{if(!['canceled','interrupted'].includes(event.error)){status.textContent='تعذر تشغيل الصوت. يمكنك متابعة التدريب بالقراءة.';fallback?.();}};
  status.textContent='صوت المتصفح';
  synth.speak(utterance);
}
function soundControls(text,status,showReading){
  return group('div','row sound-actions',control('استمع',()=>audio(text,1,status,showReading)),control('استمع ببطء',()=>audio(text,.65,status,showReading)));
}
function repetition(isCurrent){
  const section=node('div','','row section');
  const playback=node('audio');
  playback.controls=true;playback.hidden=true;
  const status=node('p','','muted');status.setAttribute('role','status');
  let recorder,stream,url,disposed=false;
  const record=control('سجّل ترديدك',async()=>{
    if(recorder?.state==='recording'){recorder.stop();return;}
    record.disabled=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(disposed||!isCurrent()){stream.getTracks().forEach(track=>track.stop());return;}
      recorder=new MediaRecorder(stream);
      const chunks=[];
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onstop=()=>{
        stream.getTracks().forEach(track=>track.stop());
        if(disposed)return;
        if(url)URL.revokeObjectURL(url);
        if(chunks.length){
          url=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));
          playback.src=url;playback.hidden=false;
        }
        record.textContent='سجّل مرة أخرى';
        status.textContent='استمع إلى تسجيلك وقارنه بنطق المعلم.';
      };
      recorder.start();
      record.textContent='أوقِف التسجيل';
      status.textContent='التسجيل محلي على جهازك.';
    }catch{stream?.getTracks().forEach(track=>track.stop());status.textContent='تعذّر استخدام الميكروفون. يمكنك الترديد دون تسجيل.';}
    finally{record.disabled=false;}
  });
  section.append(record,playback,status);
  return {section,cleanup(){
    disposed=true;
    if(recorder?.state==='recording')recorder.stop();
    stream?.getTracks().forEach(track=>track.stop());
    if(url)URL.revokeObjectURL(url);
  }};
}
function exerciseChoices(question,submit){
  return group('div','guided-options',...question.choices.map(choice=>control(choice,()=>submit(choice),'choice')));
}
function writtenInput(question,submit){
  const form=node('form','','row guided-input');
  const input=node('input');input.dir='ltr';input.required=true;input.maxLength=500;input.setAttribute('aria-label',question.question);
  const send=node('button','تحقّق','primary');
  form.append(input,send);
  form.onsubmit=event=>{event.preventDefault();if(input.value.trim())submit(input.value);};
  return form;
}
function rearrange(card,submit){
  const start=[...card.chunks].reverse(), selected=[];
  const pool=node('div','','tiles'), sentence=node('div','','tiles ordered');
  for(const target of [pool,sentence])target.dir='ltr';
  sentence.setAttribute('aria-label','الجملة المرتبة');
  const check=control('تحقّق من الترتيب',()=>submit(selected.map(item=>item[0]).join('')),'primary');
  function tile(part,action){
    const b=control('',action,'tile zh');
    b.append(zh('strong',part[0]),node('small',part[1],'reading'));
    return b;
  }
  function paint(){
    pool.replaceChildren(...start.filter(part=>!selected.includes(part)).map(part=>{
      const b=tile(part,()=>add(part));b.draggable=true;
      b.ondragstart=event=>event.dataTransfer.setData('text/plain',String(start.indexOf(part)));
      return b;
    }));
    sentence.replaceChildren(...selected.map((part,index)=>tile(part,()=>{selected.splice(index,1);paint();})));
    check.disabled=selected.length!==start.length;
  }
  function add(part){if(part&&!selected.includes(part)){selected.push(part);paint();}}
  sentence.ondragover=event=>event.preventDefault();
  sentence.ondrop=event=>{event.preventDefault();const value=event.dataTransfer.getData('text/plain');if(/^\d+$/u.test(value))add(start[Number(value)]);};
  paint();
  return group('div','arrange',pool,node('p','ضع القطع هنا من اليسار إلى اليمين.','muted'),sentence,check);
}
export async function mountGuided(main,id,isCurrent){
  let model=await guidedRequest('?lesson='+encodeURIComponent(id));
  if(!isCurrent())return;
  document.documentElement.classList.add('learning-focus');
  let cleanRecording;
  window.addEventListener('guided-leave',()=>cleanRecording?.(),{once:true});
  function render(){
    if(!isCurrent())return;
    cleanRecording?.();cleanRecording=undefined;
    const progress=node('progress','','track');progress.max=model.total;progress.value=model.step;progress.setAttribute('aria-label','تقدم الدرس');
    const label=node('p',model.step+' من '+model.total+' خطوات','muted');
    const back=anchor('الخروج وحفظ التقدّم','#home');
    const top=group('header','guided-top',group('div','row guided-topline',back,label),progress);
    const card=model.card;
    if(!card){
      main.replaceChildren(top,group('section','learn-card finish',node('h1','أكملت المسار الأول'),node('p','أنهيت تدريبات المفردات والقواعد وفهم الحوار والكتابة.'),anchor('العودة إلى درس اليوم','#home','button primary'),anchor('افتح الحوار من المرجع','#dialogue','button')));
      return;
    }
    const phase=node('p',model.phases[card.phase],'phase-label');
    const feedback=node('p','','guided-feedback');feedback.setAttribute('role','status');
    const sound=node('p','','muted sound-status');sound.setAttribute('role','status');
    const content=group('section','learn-card',phase);
    const footer=node('div','','guided-footer');
    let pending=false;
    async function submit(answer){
      if(pending)return;
      pending=true;
      const controls=[...content.querySelectorAll('button,input'),...footer.querySelectorAll('button')];
      const enabled=controls.filter(button=>!button.disabled);
      enabled.forEach(button=>button.disabled=true);
      try{
        const result=await guidedRequest('',{lesson:model.lesson,step:card.id,retry:Number(card.usingRetry),answer});
        if(!isCurrent())return;
        model=result.state;
        if(!card.question){render();return;}
        feedback.textContent=(result.correct?result.remedied?'صحيح. الآن أعد السؤال الأساسي. ':'إجابة صحيحة. ':'راجع الفكرة قبل المتابعة. ')+(result.reason||'');
        feedback.classList.add(result.correct?'correct':'incorrect');
        footer.replaceChildren(control(result.correct?'متابعة':'جرّب سؤالًا مشابهًا',render,'primary'));
        footer.querySelector('button').focus();
      }catch(error){pending=false;feedback.textContent=error.message;enabled.forEach(button=>button.disabled=false);}
    }
    if(card.usingRetry){
      content.append(node('h1','فرصة ثانية'));
    }else if(card.type==='word'){
      content.append(zh('h1',card.term,'big-hanzi'),pinyin(card.pinyin),node('p',card.ar,'translation'),
        soundControls(card.term,sound),group('div','example',zh('strong',card.example),pinyin(card.examplePinyin),node('p',card.exampleAr)));
    }else if(card.type==='listen'){
      const revealed=group('div','reading-fallback',zh('strong',card.term),pinyin(card.pinyin));revealed.hidden=true;
      const reveal=()=>{revealed.hidden=false;};
      const recording=repetition(isCurrent);cleanRecording=recording.cleanup;
      content.append(node('h1','استمع وردّد'),soundControls(card.term,sound,reveal),control('أظهر البينيين للتدريب بالقراءة',reveal),revealed,recording.section);
    }else if(card.type==='grammar'){
      const detail=node('p','اضغط جزءًا من الجملة لتعرف وظيفته.','muted');detail.setAttribute('role','status');
      const fragments=group('div','grammar-fragments');
      fragments.dir='ltr';
      card.parts.forEach(([part,reading,meaning],index)=>{
        const b=control('',()=>{
          for(const tile of fragments.children)tile.setAttribute('aria-pressed','false');
          b.setAttribute('aria-pressed','true');detail.textContent=part+' · '+meaning;
        },'fragment tone-'+index);
        b.setAttribute('aria-pressed','false');b.append(zh('strong',part),node('small',reading,'reading'));fragments.append(b);
      });
      content.append(node('h1',card.title),node('p',card.explanation),fragments,detail,zh('p',card.chinese),pinyin(card.pinyin),node('p',card.ar));
    }else if(card.type==='dialogue'){
      content.append(node('h1','حوار المطار'),group('div','speech-card',zh('strong',card.speaker),zh('p',card.text),pinyin(card.pinyin),node('p',card.ar)),soundControls(card.text,sound));
    }else{
      content.append(node('h1',card.title||'تدرّب'));
      if(card.ar)content.append(node('p',card.ar,'translation'));
    }
    if(card.question){
      content.append(node('p',card.question.question,'question'));
      if(card.type==='reorder')content.append(rearrange(card,submit));
      else if(card.question.choices)content.append(exerciseChoices(card.question,submit));
      else content.append(writtenInput(card.question,submit));
    }else footer.append(control('متابعة',()=>submit(''),'primary'));
    content.append(sound,feedback);
    main.replaceChildren(top,content,footer);
    content.querySelector('h1')?.setAttribute('tabindex','-1');
    content.querySelector('h1')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  render();
}

