import type { Host } from './games/engine';
export class Effects {
  private context?: AudioContext;
  enabled = true;
  unlock() {
    if(!this.enabled || !window.AudioContext) return;
    this.context ??= new AudioContext();
    if(this.context.state === 'suspended') void this.context.resume();
  }
  play(kind:Parameters<Host['sound']>[0]) {
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    const [start,end,duration] = {
      click:[550,420,.045],hit:[220,76,.085],point:[440,800,.19],
      miss:[210,72,.25],win:[460,1160,.36]
    }[kind];
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'hit' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(start,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(kind === 'hit' ? .21 : .09,t+.005);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t+duration+.01);
  }
}
