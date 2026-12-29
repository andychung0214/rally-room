import { spinner, sumo, sword } from '../src/app/games/action';
import type { Factory, Host, Outcome, Touch } from '../src/app/games/engine';

function run(factory: Factory, ai = false, keys: string[] = []) {
  const scores: [number, number][] = [];
  const outcomes: Outcome[] = [];
  const host: Host = {
    ai, keys: new Set(keys), touches: new Map(),
    hint() {}, sound() {},
    score(a, b) { scores.push([a, b]); },
    finish(outcome) { outcomes.push(outcome); },
  };
  const game = factory(host);
  return {
    host, scores, outcomes,
    tick(seconds: number) {
      for (let frame = 0; frame < seconds * 120; frame++) game.update(1 / 120);
    },
    press(touch: Touch) {
      host.touches.set(touch.id, touch);
      game.pointer?.('down', touch);
    },
    lift(touch: Touch) {
      host.touches.delete(touch.id);
      game.pointer?.('up', touch);
    },
  };
}

describe.each([
  { name: '陀螺對戰', factory: spinner },
  { name: '相撲', factory: sumo },
  { name: '劍術對決', factory: sword },
])('$name', ({ factory }) => {
  test('無操作時可平手結束，持續更新不會重複計分', () => {
    const match = run(factory);
    match.tick(50);
    expect(match.outcomes).toEqual(['draw']);
  });

  test('雙方鍵盤控制可各自得勝', () => {
    for (const player of [0, 1]) {
      const keys = player === 0 ? ['KeyD', 'Space'] : ['ArrowLeft', 'Enter'];
      const match = run(factory, false, keys);
      match.tick(12);
      expect(match.outcomes).toEqual([player]);
      const score = match.scores.at(-1)!;
      expect(score[player]).toBeGreaterThan(score[1 - player]);
    }
  });

  test('電腦可主動對戰並忽略第二位玩家的按鍵', () => {
    let seed = 84167;
    const random = jest.spyOn(Math, 'random').mockImplementation(() =>
      (seed = seed * 16807 % 2147483647) / 2147483647);
    try {
      const match = run(factory, true, ['ArrowRight', 'ArrowDown']);
      match.tick(35);
      expect(match.outcomes).toEqual([1]);
    } finally {
      random.mockRestore();
    }
  });
});

test('雙方同時拖曳與格擋，鬆開格擋後斬擊可命中', () => {
  const match = run(sword);
  const walk: Touch = { id: 1, player: 0, startX: 150, startY: 230, x: 192, y: 230 };
  const guard: Touch = { id: 2, player: 1, startX: 792, startY: 210, x: 792, y: 262 };
  const slash: Touch = { id: 3, player: 0, startX: 55, startY: 459, x: 55, y: 459 };
  match.press(walk);
  match.press(guard);
  match.tick(2);
  match.press(slash);
  match.lift(slash);
  match.tick(1);
  expect(match.scores.at(-1)).toEqual([0, 0]);
  match.lift(guard);
  match.press(slash);
  match.lift(slash);
  match.tick(1);
  expect(match.scores.at(-1)).toEqual([1, 0]);
});
