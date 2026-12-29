import { Component, ElementRef, inject, Input } from '@angular/core';
import {
  Gamepad2, Trophy, ChartNoAxesColumn, UsersRound, Bot, Volume2, VolumeX, Settings,
  Maximize, Minimize, Heart, Play, ChevronLeft, ChevronRight, Shuffle, Zap, X, ArrowLeft,
  Keyboard, Hand, Pause, RotateCcw, RotateCw, House, Check, Medal,
  Trash2, CircleCheck, ArrowRight,
  createElement
} from 'lucide';
const icons = {
  Gamepad2,Trophy,ChartNoAxesColumn,UsersRound,Bot,Volume2,VolumeX,Settings,Maximize,
  Minimize,Heart,Play,ChevronLeft,ChevronRight,Shuffle,Zap,X,ArrowLeft,
  Keyboard,Hand,Pause,RotateCcw,RotateCw,House,Check,Medal,Trash2,
  CircleCheck,ArrowRight
};
@Component({selector:'rr-icon', template:'', host:{'aria-hidden':'true'}})
export class Icon {
  private host = inject(ElementRef<HTMLElement>);
  @Input({required:true}) set name(id:keyof typeof icons) {
    this.host.nativeElement.replaceChildren(createElement(icons[id]));
  }
}
