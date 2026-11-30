class Capture extends AudioWorkletProcessor {
  samples = [];
  offset = 0;
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const sample of input) {
      this.offset += 16000;
      if (this.offset < sampleRate) continue;
      this.offset -= sampleRate;
      this.samples.push(Math.round(Math.max(-1, Math.min(1, sample)) * 32767));
      if (this.samples.length === 1600) {
        const pcm = new ArrayBuffer(3200);
        const bytes = new DataView(pcm);
        this.samples.forEach((value,index)=>bytes.setInt16(index*2,value,true));
        this.port.postMessage(pcm,[pcm]);
        this.samples = [];
      }
    }
    return true;
  }
}
registerProcessor('capture', Capture);
