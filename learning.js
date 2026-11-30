import {englishMethod} from './english-method.js';

export const languages = {
  en: {name:'الإنجليزية',level:1,locale:'en-US', title:'قدّم نفسك', rule:'I am + الاسم أو الصفة', cards:[['Hello!','مرحبًا!'],['My name is Sara.','اسمي سارة.'],['I am a student.','أنا طالب.']]},
  zh: {name:'الصينية',level:2,locale:'zh-CN', title:'ما الذي فعلته أمس؟', rule:'فاعل + زمن + فعل + 了 + مفعول', cards:[['我昨天买了一本书。','اشتريت كتابًا أمس. · Wǒ zuótiān mǎi le yì běn shū.'],['你昨天做了什么？','ماذا فعلت أمس؟ · Nǐ zuótiān zuò le shénme?'],['我昨天去了学校。','ذهبت إلى المدرسة أمس. · Wǒ zuótiān qù le xuéxiào.']]}
};
export function nextInterval(days, rating) {
  if (rating === 'again') return 0;
  const factor = {hard:1.2, good:2, easy:3}[rating];
  if (typeof factor !== 'number') throw new Error('Invalid rating');
  return Math.min(365, Math.max(rating === 'easy' ? 3 : 1, Math.ceil(days * factor)));
}
export function tutorInstruction(lang) {
  if(lang==='en')return englishMethod;
  const lesson=languages[lang];
  return 'You are a language tutor for an Arabic speaker studying '+(lang==='en'?'English at beginner level 1':'Simplified Mandarin at level 2')+'. Explain briefly in Arabic when needed. Keep spoken turns short and ask one question at a time. Give a clear correction when appropriate. Never grade pronunciation from transcripts. Current lesson: '+lesson.title;
}

