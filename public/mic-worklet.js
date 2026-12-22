// Hands microphone samples to the page in ~43 ms blocks. Runs on the audio thread; nothing leaves the device.
class MicTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.used = 0;
  }

  process([input]) {
    const channel = input && input[0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i += 1) {
      this.block[this.used] = channel[i];
      this.used += 1;
      if (this.used === this.block.length) {
        this.port.postMessage(this.block.slice());
        this.used = 0;
      }
    }
    return true;
  }
}

registerProcessor('mic-tap', MicTap);
