export type Player = 0 | 1;
export type Outcome = Player | 'draw';
export interface Touch { id: number; x: number; y: number; startX: number; startY: number; player: Player }
export interface Host {
  ai: boolean;
  keys: Set<string>; // KeyboardEvent.code
  touches: Map<number, Touch>;
  score(p1: number, p2: number): void;
  hint(text: string): void;
  finish(winner: Outcome): void;
  sound(kind: 'hit'|'point'|'click'|'miss'|'win'): void;
}
export interface Game {
  update(dt: number): void; // seconds, fixed 1/120
  draw(ctx: CanvasRenderingContext2D): void; // 960 x 540
  pointer?(type:'down'|'move'|'up'|'cancel', touch:Touch): void;
  key?(code:string, down:boolean): void;
}
export type Factory = (host: Host) => Game;
export const BLUE = '#479bff';
export const RED = '#ff595e';
export const LIME = '#c1ff45';
export const clamp = (v:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,v));
