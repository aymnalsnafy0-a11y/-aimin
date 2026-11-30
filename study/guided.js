export const phases=[
  'الكلمات الجديدة','الاستماع والنطق','شرح القواعد','تحليل الحوار',
  'تكوين الجمل','التدريب التفاعلي','اختبار الإتقان'
];

const prompt=(question,choices,answer,reason)=>({question,choices,answer,reason});
const written=(question,answer,reason)=>({question,answer,reason});
const grammar=[
  {
    title:'التخمين وطلب التأكيد بـ 吧', explanation:'تأتي 吧 في آخر العبارة عندما تتوقع شيئًا وتطلب تأكيده بلطف.',
    chinese:'你们就是她的学生吧？', pinyin:'Nǐmen jiù shì tā de xuésheng ba?', ar:'أنتما طالبتاها، على ما أظن، أليس كذلك؟',
    parts:[['你们','nǐmen','أنتما'],['就是','jiù shì','أنتما بالفعل'],['她的学生','tā de xuésheng','طالبتاها'],['吧','ba','طلب تأكيد']],
    check:prompt('ماذا تضيف 吧 في هذه الجملة؟',['توقعًا يطلب التأكيد','نفيًا','إشارة إلى الماضي'],'توقعًا يطلب التأكيد','هنا يتوقع المتحدث أن المخاطَبتين طالبتان، ويطلب تأكيد ذلك.'),
    retry:prompt('في 他是老师吧？ (Tā shì lǎoshī ba?)، ماذا يقصد المتحدث؟',['هو معلّم، أليس كذلك؟','لم يكن معلّمًا','هل سيصبح معلّمًا؟'],'هو معلّم، أليس كذلك؟','المتكلم يتوقع أنه معلم ويريد التأكد.')
  },{
    title:'إبراز التفاصيل بصيغة 是…的', explanation:'إذا كان الحدث معلومًا، يمكن استخدام 是…的 لتسليط الضوء على وقت حدوثه أو مكانه أو طريقته.',
    chinese:'我是坐飞机来的。',pinyin:'Wǒ shì zuò fēijī lái de.',ar:'جئت بالطائرة.',
    parts:[['我','wǒ','أنا'],['是','shì','بداية التركيب'],['坐飞机','zuò fēijī','بالطائرة'],['来的','lái de','فعل المجيء ونهاية التركيب']],
    check:prompt('ما التفصيل الذي تبرزه هذه الجملة؟',['طريقة المجيء','وقت المجيء','اسم المتحدث'],'طريقة المجيء','坐飞机 هي الطريقة التي جاء بها، وهي المعلومة الواقعة داخل التركيب.'),
    retry:prompt('في 他是昨天来的。 (Tā shì zuótiān lái de.)، ما التفصيل الذي تبرزه الجملة؟',['وقت المجيء','وسيلة النقل','الوجهة'],'وقت المجيء','昨天 تعني «أمس»، وهي المعلومة المبرزة.')
  },{
    title:'من يؤدي الفعل بعد 让؟', explanation:'في صيغة 让 + شخص + فعل، يكون ذلك الشخص هو من يقوم بالفعل التالي.',
    chinese:'一飞让我来接你们。',pinyin:'Yīfēi ràng wǒ lái jiē nǐmen.',ar:'طلبت مني ييفي أن آتي لاستقبالكما.',
    parts:[['一飞','Yīfēi','من طلبت'],['让','ràng','طلبت من'],['我','wǒ','من سينفّذ'],['来接你们','lái jiē nǐmen','آتي لاستقبالكما']],
    check:prompt('من الذي سيأتي للاستقبال؟',['المتكلم','ييفي','الطالبتان'],'المتكلم','الضمير 我 بعد 让 هو الذي يقوم بالفعل 来接.'),
    retry:prompt('في 老师让我读。 (Lǎoshī ràng wǒ dú.)، من الذي يقرأ؟',['أنا','المعلّم','لا أحد'],'أنا','我 هو مَن طلب منه المعلم القراءة.')
  }
];
const chunks=[
  ['一飞','Yīfēi'],['让','ràng'],['我','wǒ'],['来接你们','lái jiē nǐmen']
];
const retryWrite=written('اكتب كلمة «يستقبل» بالصينية.','接','接 (jiē) تعني هنا «يستقبل». انتبه إلى شكل الحرف ثم أعد المحاولة.');
export function guidedLesson(book,id){
  if(id!==1)return null;
  const lesson=book.lessons.find(item=>item.id===id), dialogue=book.dialogues.find(item=>item.lesson===id);
  if(!lesson||!dialogue)return null;
  const words=book.vocabulary.filter(word=>word.lesson===id&&word.verified);
  if(!words.length)return null;
  const steps=[
    ...words.map((word,i)=>({id:'word-'+i,phase:0,type:'word',...word})),
    ...words.map((word,i)=>({id:'sound-'+i,phase:1,type:'listen',term:word.term,pinyin:word.pinyin,ar:word.ar,
      check:prompt('اختر معنى الكلمة.',[word.ar,words[(i+1)%words.length].ar,words[(i+2)%words.length].ar],word.ar,word.term+' ('+word.pinyin+') تعني '+word.ar+'.'),
      retry:prompt('راجع نطق الكلمة، ثم اختر المعنى الصحيح مجددًا.',[words[(i+2)%words.length].ar,word.ar,words[(i+1)%words.length].ar],word.ar,'راجع معنى الكلمة مع نطقها المكتوب.')})),
    ...grammar.map((part,i)=>({id:'grammar-'+i,phase:2,type:'grammar',...part})),
    ...dialogue.lines.map((line,i)=>({id:'dialogue-'+i,phase:3,type:'dialogue',...line,page:dialogue.page})),
    {id:'arrange',phase:4,type:'reorder',title:'رتّب جملة الاستقبال',ar:'طلبت مني ييفي أن آتي لاستقبالكما.',chunks,
      check:written('رتّب الأجزاء من اليسار إلى اليمين.','一飞让我来接你们','تبدأ بمن طلبت 一飞، ثم 让، ثم 我 الذي يقوم بالفعل، وأخيرًا 来接你们.'),
      retry:prompt('أي جزء يأتي مباشرة بعد 让؟',['我','一飞','来接你们'],'我','بعد 让 يأتي الشخص المطلوب منه تنفيذ الفعل.')},
    {id:'compose',phase:4,type:'write',title:'اكتب الجملة من الذاكرة',ar:'طلبت مني ييفي أن آتي لاستقبالكما.',
      check:written('اكتب نفس الجملة بالصينية دون قطع مساعدة.','一飞让我来接你们','اكتب 一飞 + 让 + 我 + 来接你们. علامات الترقيم اختيارية هنا.'),retry:written('اكتب بالصينية: طلب مني أن آتي، بدون ذكر مَن طلب.','让我来','التركيب: 让 + 我 + 来 (ràng wǒ lái).')},
    {id:'practice-1',phase:5,type:'check',title:'من استقبل الطالبتين؟',check:prompt('من جاء لاستقبالهما في المطار؟',['وانغ ييشويه','آني','وانغ ييفي'],'وانغ ييشويه','ييشويه قدّمت نفسها، وقالت إن ييفي اتصلت بها لتستقبل الطالبتين.'),
      retry:prompt('من اتصلت بييشويه وطلبت منها أن تستقبل الطالبتين؟',['وانغ ييفي','آني','باي جيايويه'],'وانغ ييفي','في الحوار قالت ييشويه: 一飞给我打电话了 (Yīfēi gěi wǒ dǎ diànhuà le).')},
    {id:'mastery-word',phase:6,type:'check',title:'اختبار المفردات',check:prompt('ما معنى 接 (jiē) في حوار المطار؟',['يستقبل','يتصل هاتفيًا','يؤكد'],'يستقبل','接 يُستخدم هنا لمقابلة شخص واستقباله.'),retry:retryWrite},
    {id:'mastery-grammar',phase:6,type:'check',title:'اختبار القواعد',check:grammar[2].retry,retry:prompt('في 妈妈让我去。 (Māma ràng wǒ qù.)، من الذي يذهب؟',['أنا','أمي','كلاهما'],'أنا','الفاعل في 去 هو 我، وهو الشخص الذي طلبت منه الأم الذهاب.')},
    {id:'mastery-writing',phase:6,type:'write',title:'اختبار الكتابة',check:written('اكتب كلمة «يستقبل» بالصينية.','接','الحرف المطلوب هو 接 (jiē).'),retry:retryWrite}
  ];
  return {id,title:lesson.title,chinese:lesson.chinese,pinyin:'Tā qǐng wǒmen chī le Běijīng kǎoyā.',phases,steps};
}

const normalize=value=>value.normalize('NFKC').trim().replace(/[。！？.!?]+$/u,'').replace(/\s+/gu,'');
export function makeGuidedApi(db,book){
  if(!book)return null;
  const id=book.id;
  const cursor=lesson=>db.prepare('SELECT step,retry FROM guided_progress WHERE book_id=? AND lesson=?').get(id,lesson)||{step:0,retry:0};
  function publicState(course){
    const progress=cursor(course.id);
    const step=course.steps[progress.step];
    let card=null;
    if(step){
      const {check,retry,...display}=step;
      const exercise=progress.retry===1?retry:check;
      card={...display,usingRetry:progress.retry===1};
      if(exercise){const {answer,reason,...question}=exercise;card.question=question;}
      if(progress.retry===1){card.type='check';delete card.chunks;}
    }
    return {lesson:course.id,title:course.title,chinese:course.chinese,pinyin:course.pinyin,phases,
      step:progress.step,total:course.steps.length,card};
  }
  return {
    summary(){
      const course=guidedLesson(book,1), state=course&&publicState(course);
      return state?{lesson:state.lesson,title:state.title,chinese:state.chinese,pinyin:state.pinyin,step:state.step,total:state.total,phase:state.card?.phase??phases.length}:null;
    },
    get(url,res,json){
      const course=guidedLesson(book,Number(url.searchParams.get('lesson')));
      return json(res,course?200:404,course?publicState(course):{error:'المسار التفاعلي لهذا الدرس يحتاج محتوى مراجعًا.'});
    },
    post(data,res,json){
      const course=guidedLesson(book,data?.lesson);
      if(!course)return json(res,404,{error:'الدرس غير متاح.'});
      const progress=cursor(course.id),step=course.steps[progress.step];
      if(!step||step.id!==data.step||progress.retry!==data.retry)return json(res,409,{error:'تغيّر موضع الدرس. حدّث الصفحة للمتابعة.'});
      const exercise=progress.retry===1?step.retry:step.check;
      if(exercise&&(typeof data.answer!=='string'||!data.answer.trim()||data.answer.length>500))return json(res,400,{error:'أدخل إجابتك أولًا.'});
      const correct=!exercise||normalize(data.answer)===normalize(exercise.answer);
      const next=correct&&progress.retry===0?progress.step+1:progress.step;
      const retry=correct?0:step.retry?1:0;
      const now=Date.now();
      db.exec('BEGIN');
      try{
        if(exercise)db.prepare('INSERT INTO guided_attempts(book_id,lesson,step,skill,answer,correct,created) VALUES(?,?,?,?,?,?,?)').run(id,course.id,step.id,phases[step.phase],data.answer,Number(correct),now);
        db.prepare('INSERT INTO guided_progress VALUES(?,?,?,?,?) ON CONFLICT(book_id,lesson) DO UPDATE SET step=excluded.step,retry=excluded.retry,updated=excluded.updated').run(id,course.id,next,retry,now);
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error;}
      return json(res,200,{correct,reason:exercise?.reason,remedied:correct&&progress.retry===1,state:publicState(course)});
    }
  };
}

