import type { Id } from './catalog';
import type { Outcome } from './games/engine';

export interface Round {
  id: Id;
  ai: boolean;
  winner: Outcome;
  scores: [number,number];
  date: number;
  cup: boolean;
}
export interface Cup {
  ai: boolean;
  games: Id[];
  results: Outcome[];
}
export interface Stats {
  played: number;
  wins: [number,number];
  draws: number;
  points: [number,number];
}
export const newStats = (): Stats => ({played: 0,wins:[0,0],draws:0,points:[0,0]});
export function addResult(stats:Stats, winner:Outcome) {
  stats.played++;
  if(winner === 'draw') {
    stats.draws++;
    stats.points[0]++;
    stats.points[1]++;
  } else {
    stats.wins[winner]++;
    stats.points[winner] += 3;
  }
  return stats;
}
export function standings(cup:Cup) {
  const scores = cup.results.reduce(addResult, newStats()).points;
  const winner: Outcome = scores[0] === scores[1] ? 'draw' : scores[0] > scores[1] ? 0 : 1;
  return {scores, winner, finished:cup.results.length >= cup.games.length};
}
export function randomGames(list:readonly Id[], count:number):Id[] {
  const bag = [...list];
  return Array.from({length:Math.min(count,bag.length)},()=> bag.splice(Math.floor(Math.random()*bag.length),1)[0]);
}
export const themes = [
  {name: '螢光綠', color:'#baff3b'},
  {name: '森林綠', color:'#6ee5a7'},
  {name: '酒紅色', color:'#ff8ca5'},
  {name: '倫敦藍', color:'#86c4ff'}
];
function defaults() {
  return {
    ai:false, sound:true, theme:0, fullHD:true,
    favorites:[] as Id[], recent:[] as Round[], cup:null as Cup|null,
    totals:[newStats(), newStats()]
  };
}
const key = 'rally-room.1';
export function loadProfile() {
  try {
    return {...defaults(), ...JSON.parse(localStorage.getItem(key) || '{}')} as ReturnType<typeof defaults>;
  } catch { return defaults(); }
}
export function saveProfile(profile:ReturnType<typeof defaults>) {
  try { localStorage.setItem(key,JSON.stringify(profile)); return true; }
  catch { return false; }
}
