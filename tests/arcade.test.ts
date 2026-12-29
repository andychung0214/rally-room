import { racing, snake, tic } from '../src/app/games/arcade';
import type { Factory, Host, Outcome, Player } from '../src/app/games/engine';

function fixture(factory: Factory, ai = false) {
  const scores = [0, 0];
  const outcomes: Outcome[] = [];
  const sounds: string[] = [];
  const host: Host = {
    ai, keys: new Set(), touches: new Map(),
    score(a, b) { scores[0] = a; scores[1] = b; },
    sound(kind) { sounds.push(kind); },
    finish(winner) { outcomes.push(winner); },
    hint() {}
  };
  const game = factory(host);
  return {
    game, scores, outcomes, sounds,
    run(seconds: number) {
      for (let i = 0; i < Math.round(120 * seconds); i++) game.update(1 / 120);
    },
    tap(i: number) {
      const x = 330 + (i % 3) * 150;
      const y = 120 + Math.floor(i / 3) * 150;
      game.pointer!('down', {id: 0, player: 0, x, y, startX: x, startY: y});
    },
    swipe(p: Player, delta: number) {
      const t = { id: p, player: p, x: 240 + 480 * p, y: 270, startX: 240 + 480 * p, startY: 270 };
      game.pointer!('down', t);
      game.pointer!('move', {...t, y: t.y + delta});
    }
  };
}

describe('井字遊戲', () => {
  test('忽略重複落子，在第一條連線結束時僅結算一次', () => {
    const f = fixture(tic);
    [0, 0, 3, 1, 4, 2, 5].forEach(f.tap);
    f.run(2);
    expect(f.scores).toEqual([1, 0]);
    expect(f.outcomes).toEqual([0]);
  });

  test('以雙方鍵盤落子，滿盤無連線為平手', () => {
    const f = fixture(tic);
    f.game.key!('KeyW', true);
    f.game.key!('KeyA', true);
    f.game.key!('Space', true); // 藍方左上角
    f.game.key!('Enter', true); // 紅方中央
    [2, 1, 3, 5, 7, 6, 8].forEach(f.tap);
    f.run(1);
    expect(f.outcomes).toEqual(['draw']);
  });

  test('電腦思考時不接受代替紅方的輸入', () => {
    const f = fixture(tic, true);
    f.tap(4);
    f.tap(0);
    f.game.key!('Enter', true);
    expect(f.sounds).toHaveLength(1);
    f.run(.6);
    expect(f.sounds).toEqual(['click', 'click']);
  });
});

describe('貪食蛇', () => {
  test('無法直接迴轉，兩方可同時吃光果', () => {
    const f = fixture(snake);
    f.game.key!('KeyA', true);
    f.game.key!('ArrowRight', true);
    f.run(1.2);
    expect(f.scores).toEqual([1, 1]);
  });

  test('一方撞牆時對手得兩分', () => {
    const f = fixture(snake);
    f.swipe(0, -40);
    f.run(1.2);
    expect(f.scores).toEqual([0, 2]);
  });

  test('兩指同時轉向並同步撞牆時皆不得分，時間到平手', () => {
    const f = fixture(snake);
    for (let i = 0; i < 125; i++) {
      f.swipe(0, -40);
      f.swipe(1, 40);
      f.run(.5);
    }
    expect(f.scores).toEqual([0, 0]);
    expect(f.outcomes).toEqual(['draw']);
  });

  test('電腦對戰可在時限內完成且只結算一次', () => {
    const f = fixture(snake, true);
    f.run(61);
    const [blue, red] = f.scores;
    expect(f.outcomes).toEqual([blue === red ? 'draw' : blue > red ? 0 : 1]);
  });
});

describe('賽車', () => {
  test('雙方車流及速度相同時可同時到達終點', () => {
    const f = fixture(racing);
    f.run(45);
    expect(f.scores).toEqual([1000, 1000]);
    expect(f.outcomes).toEqual(['draw']);
  });

  test('上滑觸發加速，冷卻期間無法重複觸發', () => {
    const f = fixture(racing);
    f.swipe(0, -60);
    f.game.key!('Space', true);
    f.run(1);
    expect(f.sounds).toEqual(['click']);
    expect(f.scores[0]).toBeGreaterThan(f.scores[1]);
    f.game.key!('Enter', true);
    expect(f.sounds).toEqual(['click', 'click']);
  });

  test('電腦控制右側，忽略右側玩家按鍵和觸控', () => {
    const f = fixture(racing, true);
    f.swipe(1, -80);
    f.game.key!('Enter', true);
    expect(f.sounds).toEqual([]);
    f.run(45);
    expect(f.outcomes).toHaveLength(1);
    expect(Math.max(...f.scores)).toBe(1000);
  });
});
