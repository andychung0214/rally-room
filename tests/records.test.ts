import { addResult, standings, newStats, randomGames } from '../src/app/records';

test('不同遊戲勝場計 3 分、平手各得 1 分',()=>{
  const stats = newStats();
  addResult(stats,'draw');
  addResult(stats,1);
  expect(stats).toEqual({played:2,wins:[0,1],draws:1,points:[1,4]});
  expect(standings({ai:false,games:['chess','pong'],results:[0,1]})).toEqual({scores:[3,3],winner:'draw',finished:true});
  expect(standings({ai:true,games:['golf','pong'],results:[0]})).toEqual({scores:[3,0],winner:0,finished:false});
});
test('隨機賽程沒有重複項目',()=>{
  const games = ['pong','racing','pool'] as const;
  expect(new Set(randomGames(games,12))).toEqual(new Set(games));
  expect(randomGames(games,2)).toHaveLength(2);
});
