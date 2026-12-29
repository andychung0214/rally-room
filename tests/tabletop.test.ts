import { chess, golf, pool } from '../src/app/games/tabletop';
import type { Factory, Host, Outcome } from '../src/app/games/engine';

beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(.5);
});
afterEach(() => jest.restoreAllMocks());

function table(factory: Factory, ai = false) {
  const state = {
    score: [0, 0], hints: [] as string[], results: [] as Outcome[], sounds: [] as string[]
  };
  const host: Host = {
    ai, keys: new Set(), touches: new Map(),
    score: (...scores) => state.score = scores,
    hint: text => state.hints.push(text),
    sound: s => state.sounds.push(s),
    finish: winner => state.results.push(winner)
  };
  const game = factory(host);

  function move(startX: number, startY: number, x = startX, y = startY, cancel = false) {
    const touch = {id: 1, x: startX, y: startY, startX, startY, player: 0 as const};
    game.pointer!('down', touch);
    game.pointer!('move', {...touch, x, y});
    game.pointer!(cancel ? 'cancel' : 'up', {...touch, x, y});
  }
  function tick(seconds: number) {
    for (let i = 0; i < seconds * 120; i++) game.update(1/120);
  }
  function chessMove(from: string, to: string, tap = false) {
    const position = (s: string): [number,number] =>
      [236 + ('abcdefgh'.indexOf(s[0])+.5)*61, 26 + (8.5-Number(s[1]))*61];
    if (tap) {
      move(...position(from));
      move(...position(to));
    } else move(...position(from), ...position(to));
  }
  return {state, move, tick, chessMove};
}

test('撞球取消拖曳不消耗回合，每位玩家完成七桿後結算一次', () => {
  const {state, move, tick} = table(pool);
  move(500,270,310,270,true);
  tick(6);
  expect(state.hints).toHaveLength(1);
  for (let i=0; i<16; i++) {
    move(500,270,490,270);
    tick(1);
  }
  expect(state.results).toEqual(['draw']);
  expect(state.sounds.filter(s => s === 'hit')).toHaveLength(14);
});

test('撞球電腦可接手出桿並交回控制權', () => {
  const {state, move, tick} = table(pool,true);
  move(500,270,310,270);
  tick(15);
  expect(state.hints.some(s => s.includes('電腦擊球'))).toBe(true);
  expect(state.hints.at(-1)).toContain('藍方擊球');
});

test('迷你高爾夫第一洞一桿進洞，對手四桿用盡後換洞', () => {
  const {state, move, tick} = table(golf);
  move(500,270,339,287);
  tick(4);
  expect(state.sounds).toContain('point');
  for (let i=0; i<4; i++) {
    move(500,270,490,270);
    tick(1);
  }
  tick(2);
  expect(state.score).toEqual([1,0]);
  expect(state.hints.at(-1)).toContain('第 2 洞');
});

test('迷你高爾夫電腦能交替完成三洞', () => {
  const {state, move, tick} = table(golf,true);
  for (let i=0; i<14; i++) {
    move(500,270,485,270);
    tick(12);
  }
  expect(state.results).toEqual([1]);
});

test('迷你高爾夫可從靠近邊線的發球處拉桿直達洞口', () => {
  const {state, move, tick} = table(golf);
  move(136,292,35,303);
  tick(4);
  expect(state.sounds).toContain('point');
  expect(state.hints.at(-1)).toContain('紅方');
});

test('西洋棋拒絕違規走法，點選與拖曳可交替完成將死', () => {
  const {state, chessMove} = table(chess);
  chessMove('e2','e5');
  expect(state.hints).toHaveLength(1);
  chessMove('f2','f3',true);
  chessMove('e7','e5');
  chessMove('g2','g4');
  chessMove('d8','h4',true);
  expect(state.score).toEqual([0,0]);
  expect(state.results).toEqual([1]);
});

test('西洋棋依吃過路兵與王車易位規則行棋', () => {
  const {state, chessMove} = table(chess);
  for (const step of ['e2e4','a7a6','e4e5','d7d5','e5d6','c7d6',
    'g1f3','g8f6','f1e2','e7e6','e1g1']) {
    chessMove(step.slice(0,2),step.slice(2));
  }
  expect(state.score).toEqual([1,1]);
  expect(state.hints).toHaveLength(12);
  expect(state.hints.at(-1)).toContain('黑方');
});

test('西洋棋可選擇升變棋子，確認後才計入吃子', () => {
  const {state, chessMove, move} = table(chess);
  for (const step of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8']) {
    chessMove(step.slice(0,2),step.slice(2));
  }
  expect(state.hints.at(-1)).toContain('升變');
  expect(state.score).toEqual([1,1]);
  move(630,275);
  expect(state.score).toEqual([6,1]);
  expect(state.hints.at(-1)).toContain('黑方');
});

test('西洋棋電腦落子前不接受代下', () => {
  const {state, chessMove, tick} = table(chess,true);
  chessMove('d2','d4');
  chessMove('e7','e5');
  expect(state.hints.at(-1)).toContain('思考');
  tick(1);
  expect(state.hints.at(-1)).toContain('白方');
});

test('西洋棋三次重複局面判為和棋', () => {
  const {state, chessMove} = table(chess);
  for (let i=0; i<2; i++) {
    chessMove('g1','f3');
    chessMove('g8','f6');
    chessMove('f3','g1');
    chessMove('f6','g8');
  }
  expect(state.results).toEqual(['draw']);
});
