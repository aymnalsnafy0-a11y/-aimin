import {WebSocket} from 'ws';
export function createVoiceProvider(env=process.env){
  const key=env.GEMINI_API_KEY?.trim();
  const model=env.GEMINI_LIVE_MODEL||'gemini-3.1-flash-live-preview';
  const endpoint='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
  const provider={
    name:'Google Gemini Live',model,configured:!!key,
    connect({instruction,tools=[],voice='Puck',ptt=false}){
      const socket=new WebSocket(endpoint,{headers:{'x-goog-api-key':key},handshakeTimeout:10000,maxPayload:2000000});
      socket.on('open',()=>socket.send(JSON.stringify({setup:{
        model:'models/'+model,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}},
        inputAudioTranscription:{},outputAudioTranscription:{},
        realtimeInputConfig:{automaticActivityDetection:{disabled:ptt}},
        systemInstruction:{parts:[{text:instruction}]},
        ...(tools.length?{tools:[{functionDeclarations:tools}]}:{})
      }})));
      return socket;
    }
  };
  return provider;
}
export const memoryTools=[
  {name:'record_correction',description:'Save a confirmed real learner mistake after a student attempt. Never call for examples or hypotheses.',parameters:{type:'OBJECT',required:['original','corrected','rule','reason'],properties:{original:{type:'STRING'},corrected:{type:'STRING'},rule:{type:'STRING'},reason:{type:'STRING'}}}},
  {name:'rate_review',description:'After a new real student attempt, rate the due item using its provided numeric id',parameters:{type:'OBJECT',required:['id','rating'],properties:{id:{type:'INTEGER'},rating:{type:'STRING',enum:['again','hard','good','easy']}}}}
];

