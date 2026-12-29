import { hockey, penalty, pong } from '../src/app/games/sports';
import type { Factory, Host, Outcome, Player } from '../src/app/games/engine';

function play(factory: Factory, ai = false) {
  const state = {score: [0, 0], results: [] as Outcome[], hint: '', hits: 0, clicks: 0};
  const host: Host = {
    ai,
    keys: new Set(),
    touches: new Map(),
    score: (...scores) => state.score = scores,
    finish: winner => state.results.push(winner),
    sound(kind) {
      if (kind === 'hit') state.hits++;
      if (kind === 'click') state.clicks++;
    },
    hint: text => state.hint = text,
  };
  const game = factory(host);
  function tick(seconds: number) {
    for (let i = 0; i < seconds * 120; i++) game.update(1 / 120);
  }
  function touch(player: Player, x: number, y: number) {
    const t = {id: player, x, y, startX: x, startY: y, player};
    host.touches.set(t.id, t);
    game.pointer?.('down', t);
  }
  function key(code: string) {
    game.key?.(code, true);
    game.key?.(code, false);
  }
  return {state, tick, key, touch};
}

afterEach(() => { jest.restoreAllMocks(); });

test('桌球兩側觸控各自控制球拍，能接回往右下方的發球', () => {
  jest.spyOn(Math, 'random').mockReturnValue(.2);
  const {touch, tick, state} = play(pong);
  touch(0, 110, 160);
  touch(1, 851, 380);
  tick(1.8);
  expect(state.hits).toBe(1);
  expect(state.score).toEqual([0, 0]);
});

test('桌球電腦能接球，先得五分且只結算一次', () => {
  jest.spyOn(Math, 'random').mockReturnValue(.2);
  const {state, tick} = play(pong, true);
  tick(60);
  expect(state.hits).toBeGreaterThan(0);
  expect(state.score).toEqual([0, 5]);
  expect(state.results).toEqual([1]);
});

test('空氣曲棍球從發球、反彈、進球到三分結算', () => {
  jest.spyOn(Math, 'random').mockReturnValue(.2);
  const {state, tick} = play(hockey);
  tick(40);
  expect(state.clicks).toBeGreaterThan(5);
  expect(Math.max(...state.score)).toBe(3);
  expect(state.results).toHaveLength(1);
});

test('空氣曲棍球雙方同時壓向中線時仍能正常發球和進球', () => {
  jest.spyOn(Math, 'random').mockReturnValue(.5);
  const {state, tick, touch} = play(hockey);
  touch(0, 478, 270);
  touch(1, 482, 270);
  tick(10);
  expect(state.hits).toBeGreaterThan(0);
  expect(state.hits).toBeLessThan(50);
  expect(state.score[0] + state.score[1]).toBeGreaterThan(0);
});

test('十二碼鎖定方向後無法改選，平手加賽必須完成一整輪', () => {
  const {key, tick, touch, state} = play(penalty);
  for (let i = 0; i < 6; i++) {
    key('KeyA');
    key('KeyD');
    key('ArrowLeft');
    tick(2);
  }
  expect(state.score).toEqual([0, 0]);
  expect(state.hint).toContain('加賽第 1 輪');
  touch(0, 80, 488);
  touch(1, 884, 488);
  tick(2);
  expect(state.score).toEqual([1, 0]);
  expect(state.results).toHaveLength(0);
  key('KeyS');
  key('ArrowDown');
  tick(5);
  expect(state.results).toEqual([0]);
});

test('十二碼電腦在玩家選擇之前已決定方向，且拒絕代選', () => {
  const random = jest.spyOn(Math, 'random').mockReturnValue(.1);
  const {state, key, tick} = play(penalty, true);
  random.mockReturnValue(.99);
  key('ArrowRight');
  key('KeyA');
  tick(1.3);
  expect(state.hint).toContain('撲救');
  expect(state.score).toEqual([0, 0]);
});
