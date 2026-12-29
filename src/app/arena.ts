import {
  AfterViewInit, Component, ElementRef, HostListener, Input, OnDestroy,
  ViewChild, output, signal
} from '@angular/core';
import { MatRippleModule } from '@angular/material/core';
import { catalog, type Id } from './catalog';
import { clamp, type Game, type Host, type Outcome, type Touch } from './games/engine';
import type { Round } from './records';
import { Icon } from './icon';

@Component({
  selector: 'rr-arena',
  imports:[Icon,MatRippleModule],
  templateUrl:'./arena.html'
})
export class Arena implements AfterViewInit, OnDestroy {
  @Input({required:true}) id!:Id;
  @Input() ai = false;
  @Input() hd = true;
  @Input() series = '';
  @Input() next = '';
  @Input() muted = false;
  @Input() fullscreen = false;
  @Input() canFullscreen = false;
  @Input({required:true}) playSound!: Host['sound'];
  toggleSound = output<void>();
  toggleScreen = output<void>();
  complete = output<Round>();
  leave = output<void>();
  advance = output<void>();
  @ViewChild('board',{static:true}) board!:ElementRef<HTMLCanvasElement>;
  score = signal<[number,number]>([0,0]);
  hint = signal('');
  phase = signal<'play'|'paused'|'finished'>('play');
  count = signal(0);
  result = signal<Outcome>('draw');
  get entry(){ return catalog[this.id]; }
  get rival(){ return this.ai?'電腦 AI':'玩家 2'; }
  private context!:CanvasRenderingContext2D;
  private game!:Game;
  private frameId = 0;
  private then = 0;
  private clock = 0;
  private accumulator = 0;
  private keys = new Set<string>();
  private touches = new Map<number,Touch>();
  private readonly allowedKeys = ['KeyW','KeyA','KeyS','KeyD','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'];

  ngAfterViewInit(){
    this.context = this.board.nativeElement.getContext('2d',{alpha:false})!;
    this.start();
    this.frameId=requestAnimationFrame(this.frame);
  }
  ngOnDestroy(){ cancelAnimationFrame(this.frameId); }
  start(){
    this.clearInput();
    this.phase.set('play');
    this.hint.set('');
    this.score.set([0,0]);
    this.accumulator = 0;
    this.then = 0;
    this.clock = ['chess','tic','golf','pool','penalty'].includes(this.id) ? 0 : 1.8;
    this.count.set(Math.ceil(this.clock/.6));
    this.game = this.entry.factory({
      ai:this.ai, keys:this.keys, touches:this.touches,
      score:(a,b)=>this.score.set([a,b]),
      hint:text=>this.hint.set(text),
      sound:this.playSound,
      finish:outcome=>this.finish(outcome)
    });
    this.draw();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  private finish(winner:Outcome){
    if(this.phase() !== 'play') return;
    this.result.set(winner);
    this.phase.set('finished');
    this.playSound(winner==='draw'?'point':'win');
    this.complete.emit({id:this.id,ai:this.ai,winner,scores:this.score(),date:Date.now(),cup:!!this.series});
  }
  private draw(){
    const ctx = this.context;
    ctx.save();
    const scale=ctx.canvas.width/960;
    ctx.setTransform(scale,0,0,scale,0,0);
    this.game.draw(ctx);
    ctx.restore();
  }
  private frame = (now:number)=>{
    const elapsed = this.then ? Math.min((now-this.then)/1000, .08) : 0;
    this.then=now;
    if(this.phase() === 'play'){
      if(this.clock>0){
        this.clock = Math.max(0,this.clock-elapsed);
        this.count.set(Math.ceil(this.clock/.6));
      }else {
        this.accumulator+=elapsed;
        const step = 1/120;
        while(this.accumulator >= step && this.phase() === 'play'){
          this.game.update(step);
          this.accumulator-=step;
        }
        this.draw();
      }
    }
    this.frameId=requestAnimationFrame(this.frame);
  };
  private clearInput(){
    for(const key of this.keys) this.game?.key?.(key,false);
    this.keys.clear();
    for(const item of this.touches.values()) this.game?.pointer?.('cancel',item);
    this.touches.clear();
  }
  pause(){
    if(this.phase() !== 'play')return;
    this.phase.set('paused');
    this.clearInput();
  }
  resume(){
    this.then=0;
    this.phase.set('play');
    this.board.nativeElement.focus({preventScroll:true});
  }
  @HostListener('window:blur') onBlur(){ this.pause(); }
  @HostListener('document:visibilitychange') onHidden(){ if(document.hidden) this.pause(); }
  @HostListener('window:keydown',['$event'])
  @HostListener('window:keyup',['$event'])
  keyboard(event:KeyboardEvent){
    if(event.ctrlKey||event.altKey||event.metaKey) return;
    const down = event.type === 'keydown';
    if(event.code==='Escape' && down && !event.repeat){
      if(this.phase()==='paused') this.resume();
      else this.pause();
      return;
    }
    if(this.phase()!=='play'||!this.allowedKeys.includes(event.code)) return;
    if (down && event.target instanceof HTMLButtonElement && ['Enter','Space'].includes(event.code)) return;
    event.preventDefault();
    if(event.repeat) return;
    if(down) this.keys.add(event.code);
    else this.keys.delete(event.code);
    this.game.key?.(event.code,down);
  }
  pointer(event:PointerEvent,type:'down'|'move'|'up'|'cancel'){
    if(this.phase()!=='play') return;
    const canvas = this.board.nativeElement, id=event.pointerId;
    let item=this.touches.get(id);
    if(type!=='down' && !item) return;
    event.preventDefault();
    const box = canvas.getBoundingClientRect();
    const x=clamp((event.clientX-box.left)*960/box.width,0,960);
    const y=clamp((event.clientY-box.top)*540/box.height,0,540);
    if(type==='down'){
      canvas.focus({preventScroll:true});
      canvas.setPointerCapture(id);
      item={id,x,y,startX:x,startY:y,player:x<480?0:1};
      this.touches.set(id,item);
    }
    if(!item)return;
    item.x=x;
    item.y=y;
    if(type==='up'||type==='cancel') this.touches.delete(id);
    this.game.pointer?.(type,item);
    if(this.phase()==='finished')this.draw();
  }
}
