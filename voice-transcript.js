export class VoiceTranscript {
  tail='';
  controlCount=0;
  push(chunk='',finished=false){
    const input=this.tail+chunk;
    this.tail=finished?'':(input.match(/<(?:c(?:t(?:r(?:l\d{0,6})?)?)?)?$/i)?.[0]||'');
    const complete=input.slice(0,input.length-this.tail.length);
    return complete.replace(/<ctrl\d{1,6}>/gi,()=>{this.controlCount++;return '';})
      .replace(/<(?:noise|silence)>/gi,'')
      .replace(finished?/<(?:c(?:t(?:r(?:l\d{0,6})?)?)?)?$/i:/^$/,'');
  }
}

