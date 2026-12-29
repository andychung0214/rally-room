import { Component, ElementRef, HostListener, ViewChild, signal } from '@angular/core';
import { NgTemplateOutlet, DatePipe } from '@angular/common';
import { MatRippleModule } from '@angular/material/core';
import { Arena } from './arena';
import { Icon } from './icon';
import { Effects } from './audio';
import { catalog, categories, features, ids, type Category, type Id } from './catalog';
import { addResult, loadProfile, newStats, randomGames, saveProfile, standings, themes, type Round } from './records';

type Page = 'home'|'cup'|'history';
type Dialog = 'game'|'settings'|'reset'|'abandon';

@Component({
  selector:'rr-app',
  imports:[Arena,Icon,MatRippleModule,NgTemplateOutlet,DatePipe],
  templateUrl:'./app.html',
  host:{'[style.--accent]':'themes[profile.theme].color'}
})
export class App {
  @ViewChild('modal',{static:true}) modal!:ElementRef<HTMLDialogElement>;
  readonly entries = catalog;
  readonly ids = ids;
  readonly features = features;
  readonly categories = categories;
  readonly themes = themes;
  readonly profile = loadProfile();
  readonly screenAvailable = !!document.fullscreenEnabled;
  readonly nav = [
    {key:'home', icon:'Gamepad2', name:'遊戲大廳'},
    {key:'cup', icon:'Trophy', name:'盃賽模式'},
    {key:'history', icon:'ChartNoAxesColumn', name:'對戰紀錄'}
  ] as const;
  page: Page = 'home';
  popup: Dialog = 'game';
  filter:Category = '全部';
  slide = 0;
  chosen:Id = 'pong';
  playing = false;
  inCup = false;
  series = '';
  schedule:Id[] = ['pong','racing','hockey'];
  full = !!document.fullscreenElement;
  cached=signal(false);
  warning = signal('');
  private bannerX = 0;
  private readonly effects = new Effects();
  private warningTimer = 0;
  readonly playSound = this.effects.play.bind(this.effects);

  constructor(){
    this.effects.enabled=this.profile.sound;
    if('serviceWorker' in navigator) {
      void navigator.serviceWorker.ready.then(()=>this.cached.set(true));
    }
  }

  get visible(){
    return this.ids.filter(id=>this.filter==='全部'||this.filter===catalog[id].category||
      this.filter==='收藏'&&this.profile.favorites.includes(id));
  }
  get featured(){return features[this.slide];}
  get cup(){return this.profile.cup;}
  get table(){return this.cup?standings(this.cup):null;}
  get activeAI(){return this.inCup && this.cup ? this.cup.ai : this.profile.ai;}
  get stats(){return this.profile.totals[Number(this.profile.ai)];}
  get recent(){return this.profile.recent.filter(r=>r.ai===this.profile.ai);}
  get next(){
    if(!this.cup||this.table?.finished)return '';
    return '下一場・'+catalog[this.cup.games[this.cup.results.length]].title;
  }
  label(result:Round['winner'],ai:boolean){
    return result==='draw'?'平手':(result===0?'玩家 1':ai?'電腦 AI':'玩家 2')+' 勝';
  }
  navigate(page: Page){
    this.page=page;
    this.filter='全部';
    window.scrollTo(0,0);
  }
  save(){
    if(!saveProfile(this.profile)) this.toast('此瀏覽器無法儲存紀錄，關閉網頁後將會遺失進度。');
  }
  toast(message:string){
    this.warning.set(message);
    clearTimeout(this.warningTimer);
    this.warningTimer=window.setTimeout(()=>this.warning.set(''),4200);
  }
  mode(ai:boolean){
    this.profile.ai=ai;
    this.effects.unlock();
    this.effects.play('click');
    this.save();
  }
  toggleSound(){
    this.effects.enabled=this.profile.sound=!this.profile.sound;
    this.effects.unlock();
    this.effects.play('click');
    this.save();
  }
  async toggleScreen(){
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {this.toast('瀏覽器目前無法切換全螢幕。');}
  }
  @HostListener('document:fullscreenchange') updateFull(){this.full=!!document.fullscreenElement;}
  @HostListener('window:offline-unavailable') offlineWarning(){this.toast('離線檔案未完整載入，請連線後重新整理。');}
  favorite(id:Id){
    const index=this.profile.favorites.indexOf(id);
    if(index>=0)this.profile.favorites.splice(index,1);
    else this.profile.favorites.push(id);
    this.save();
  }
  shift(amount:number){ this.slide=(this.slide+amount+features.length)%features.length; }
  swipeStart(e:TouchEvent){this.bannerX=e.touches[0].clientX;}
  swipeEnd(e:TouchEvent){
    const diff=this.bannerX-e.changedTouches[0].clientX;
    if(Math.abs(diff)>58)this.shift(Math.sign(diff));
  }
  show(dialog:Dialog){
    this.popup=dialog;
    this.modal.nativeElement.showModal();
  }
  close(){this.modal.nativeElement.close();}
  select(id:Id,series=false){
    this.inCup=series;
    this.chosen=id;
    this.series=series && this.cup ? '第 '+(this.cup.results.length+1)+' / '+this.cup.games.length+' 場':'';
    this.show('game');
  }
  random(){
    this.select(randomGames(ids.filter(id=>id!==this.featured),1)[0]);
  }
  play(){
    this.effects.unlock();
    this.effects.play('click');
    this.close();
    this.playing=true;
  }
  leave(){
    this.playing=false;
    if(this.inCup)this.page='cup';
    this.inCup=false;
  }
  complete(round:Round){
    this.profile.recent.unshift(round);
    this.profile.recent.length=Math.min(100,this.profile.recent.length);
    addResult(this.profile.totals[Number(round.ai)],round.winner);
    if(this.cup&&round.cup)this.cup.results.push(round.winner);
    this.save();
  }
  pick(id:Id){
    const index=this.schedule.indexOf(id);
    if(index===-1)this.schedule.push(id);
    else this.schedule.splice(index,1);
  }
  shuffle(){this.schedule=randomGames(ids,Math.max(3,this.schedule.length));}
  startCup(){
    if(this.schedule.length<2)return;
    this.profile.cup={games:[...this.schedule],results:[],ai:this.profile.ai};
    this.save();
    this.advance();
  }
  advance(){
    this.playing=false;
    this.page='cup';
    if(!this.cup||this.table?.finished){this.inCup=false;return;}
    this.select(this.cup.games[this.cup.results.length],true);
  }
  resetCup(){
    if(this.cup)this.schedule=[...this.cup.games];
    this.profile.cup=null;
    this.save();
    this.close();
  }
  resetHistory(){
    this.profile.recent=[];
    this.profile.totals=[newStats(),newStats()];
    this.save();
    this.close();
  }
}
