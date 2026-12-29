import { BLUE, RED, LIME, clamp } from './engine';
import type { Factory, Player } from './engine';

type Ctx = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
const players = [0, 1] as const;
const colors = [BLUE, RED];
const keys = [['KeyD', 'KeyS', 'KeyA', 'KeyW', 'Space'], ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Enter']];
const dx = [1, 0, -1, 0];
const dy = [0, 1, 0, -1];
const tau = Math.PI * 2;

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: Ink) {
  c.fillStyle = fill;
  if (!r) { c.fillRect(x, y, w, h); return; }
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function dot(c: Ctx, x: number, y: number, r: number, fill: Ink) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function light(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  box(c, x - r, y - r, 2 * r, 2 * r, 0, g);
}

function sheen(c: Ctx, x: number, y: number, u: number, v: number, ...stops: string[]) {
  const g = c.createLinearGradient(x, y, u, v);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

function label(c: Ctx, text: string, x: number, y: number, size: number, color: string) {
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.font = 'bold ' + size + 'px system-ui, sans-serif';
  c.fillText(text, x, y);
}

// 固定圖層以兩倍解析度繪製，保留 1080p 細節。
function layer(w: number, h: number, paint: (c: Ctx) => void) {
  let cached: HTMLCanvasElement | undefined;
  return (ctx: Ctx, x = 0, y = 0) => {
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = w * 2;
      cached.height = h * 2;
      const c = cached.getContext('2d')!;
      c.scale(2, 2);
      paint(c);
    }
    ctx.drawImage(cached, x, y, w, h);
  };
}

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function sparks(c: Ctx, x: number, y: number, age: number, color: string) {
  if (age > .45 || age < 0) return;
  c.save();
  c.translate(x, y);
  c.globalAlpha = 1 - age / .45;
  for (let i = 0; i < 15; i++) {
    c.rotate(2.4);
    box(c, 14 + age * (80 + 27 * (i % 6)), -1, 12 - age * 20, 2.5, 1, color);
  }
  c.restore();
}

// 井字遊戲
const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6],
  [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];
const cellX = (i: number) => 330 + i % 3 * 150;
const cellY = (i: number) => 120 + Math.floor(i / 3) * 150;

function token(c: Ctx, p: Player, x: number, y: number, scale: number) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.beginPath();
  if (p === 0) {
    c.moveTo(-33, -33); c.lineTo(33, 33);
    c.moveTo(33, -33); c.lineTo(-33, 33);
  } else {
    c.arc(0, 0, 40, 0, tau);
  }
  c.lineCap = 'round';
  c.lineWidth = 19;
  c.shadowColor = colors[p];
  c.shadowBlur = 22;
  c.strokeStyle = colors[p];
  c.stroke();
  c.shadowBlur = 0;
  c.lineWidth = 12;
  c.strokeStyle = sheen(c, 0, -40, 0, 40, '#ffffff', p ? '#ffbeb2' : '#adeaff', colors[p]);
  c.stroke();
  c.restore();
}

export const tic: Factory = host => {
  const grid: (Player | null)[] = Array(9).fill(null);
  let turn: Player = 0;
  let cursor = 4, last = -1, age = 1, time = 0;
  let keyboard = false, done = false;
  let won: number[] | undefined;
  const board = layer(960, 540, c => {
    box(c, 0, 0, 960, 540, 0, sheen(c, 0, 0, 0, 540, '#162438', '#101828', '#060a14'));
    players.forEach(p => {
      light(c, p * 960, 250, 420, colors[p] + '38');
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(p * 960, 270, 165 + i * 25, 0, tau);
        c.strokeStyle = colors[p] + '27';
        c.lineWidth = 1;
        c.stroke();
      }
    });
    box(c, 239, 32, 482, 486, 36, '#040711');
    box(c, 239, 29, 482, 482, 36, sheen(c, 0, 29, 0, 511, '#4c5f71', '#222e41', '#101526'));
    box(c, 242, 32, 476, 476, 34, '#080f19');
    grid.forEach((_, i) => {
      const x = cellX(i) - 70, y = cellY(i) - 70;
      box(c, x, y, 140, 140, 22, sheen(c, x, y, x, y + 140, '#55687d', '#1d2b3b', '#030914'));
      box(c, x + 1, y + 2, 138, 134, 21, sheen(c, x, y, x + 65, y + 128, '#2e4055', '#202e41', '#172235'));
    });
  });

  function move(cell: number) {
    if (done || grid[cell] !== null) return;
    last = cell;
    age = 0;
    grid[cell] = turn;
    host.sound('click');
    won = lines.find(line => line.every(i => grid[i] === turn));
    if (won || !grid.includes(null)) {
      done = true;
      host.score(won && turn === 0 ? 1 : 0, won && turn === 1 ? 1 : 0);
      host.hint(won ? '三子連線！' : '滿盤平手');
      return;
    }
    turn = turn ? 0 : 1;
    cursor = grid[4] === null ? 4 : grid.indexOf(null);
    host.hint(turn ? host.ai ? '電腦思考中…' : '紅方落子 ○' : '藍方落子 ×');
  }

  function aiTurn() {
    const choices = grid.flatMap((v, i) => v === null ? [i] : []);
    for (const p of [1, 0]) {
      const pair = lines.find(line => line.filter(i => grid[i] === p).length === 2 && line.some(i => grid[i] === null));
      if (pair) return pair.find(i => grid[i] === null)!;
    }
    if (grid[4] === null && Math.random() < .83) return 4;
    const corners = choices.filter(i => i % 2 === 0);
    const priorities = corners.length && Math.random() < .75 ? corners : choices;
    return priorities[Math.floor(Math.random() * priorities.length)];
  }

  host.score(0, 0);
  host.hint('藍方先手 ×');
  return {
    pointer(type, t) {
      if (done || type !== 'down' || (turn && host.ai)) return;
      const col = Math.floor((t.x - 255) / 150);
      const row = Math.floor((t.y - 45) / 150);
      if (col < 0 || row < 0 || col > 2 || row > 2) return;
      keyboard = false;
      move(row * 3 + col);
    },
    key(code, down) {
      if (done || !down || (turn && host.ai)) return;
      const k = keys[turn].indexOf(code);
      if (k < 0) return;
      keyboard = true;
      if (k === 4) { move(cursor); return; }
      cursor = (cursor % 3 + dx[k] + 3) % 3 + 3 * ((Math.floor(cursor / 3) + dy[k] + 3) % 3);
    },
    update(dt) {
      time += dt;
      age += dt;
      if (done) {
        if (age >= .85 && age - dt < .85) host.finish(won ? turn : 'draw');
      } else if (host.ai && turn === 1 && age >= .52) move(aiTurn());
    },
    draw(c) {
      c.save();
      board(c);
      for (const p of players) {
        const x = p ? 840 : 120;
        const active = turn === p && (!done || !!won);
        c.globalAlpha = active ? 1 : .3;
        if (active) light(c, x, 260, 116 + 9 * Math.sin(time * 3), colors[p] + '42');
        token(c, p, x, 252, .94);
        label(c, host.ai && p ? 'AI' : 'P' + (p + 1), x, 340, 24, colors[p]);
        c.globalAlpha = 1;
      }
      grid.forEach((p, i) => {
        const x = cellX(i), y = cellY(i);
        if (keyboard && i === cursor && !done && !(host.ai && turn)) {
          c.strokeStyle = LIME;
          c.lineWidth = 4;
          c.beginPath(); c.roundRect(x - 67, y - 67, 134, 134, 20); c.stroke();
        }
        if (p === null) return;
        if (won?.includes(i)) box(c, x - 69, y - 69, 138, 136, 22, colors[p] + '45');
        token(c, p, x, y, last === i ? 1 - Math.exp(-age * 16) * Math.cos(age * 23) : 1);
      });
      if (won) {
        const [a, , b] = won;
        const progress = clamp((age - .15) / .32, 0, 1);
        c.strokeStyle = '#fff9d7';
        c.lineWidth = 8;
        c.lineCap = 'round';
        c.shadowBlur = 18;
        c.shadowColor = LIME;
        c.beginPath(); c.moveTo(cellX(a), cellY(a));
        c.lineTo(cellX(a) + (cellX(b) - cellX(a)) * progress, cellY(a) + (cellY(b) - cellY(a)) * progress);
        c.stroke();
      }
      c.restore();
    }
  };
};


// 貪食蛇
interface Cell { x: number; y: number }
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const step = (a: Cell, d: number): Cell => ({ x: a.x + dx[d], y: a.y + dy[d] });
const inside = ({ x, y }: Cell) => x >= 0 && x < 32 && y >= 0 && y < 18;
const px = ({ x }: Cell) => 46 + x * 28;
const py = ({ y }: Cell) => 32 + y * 28;

function snakeBoard(c: Ctx) {
  box(c, 0, 0, 960, 540, 0, '#070e18');
  box(c, 26, 12, 908, 516, 12, sheen(c, 0, 0, 960, 0, BLUE, '#e7ebff', RED));
  box(c, 29, 15, 902, 510, 9, '#0b1421');
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 18; j++) {
      const x = 32 + i * 28, y = 18 + j * 28;
      box(c, x + .5, y + .5, 27, 27, 3, (i + j) % 2 ? '#152538' : '#122033');
      if (i && j && !(i % 4 || j % 3)) dot(c, x, y, 2, '#748595');
    }
  }
  for (const p of players) {
    light(c, 960 * p, 270, 380, colors[p] + '26');
    for (let i = 0; i < 8; i++) {
      box(c, 12 + p * 932, 46 + 58 * i, 4, 42, 2, colors[p] + '86');
    }
  }
  for (let y = 25; y < 520; y += 21) box(c, 479, y, 2, 9, 1, '#bbddff44');
}

export const snake: Factory = host => {
  const field = layer(960, 540, snakeBoard);
  const points = [0, 0];
  const turns: number[][] = [[], []];
  const anchors = new Map<number, Cell>();
  const dirs = [0, 2];
  const bodies: Cell[][] = [[], []];
  const previous: Cell[][] = [[], []];
  const crashed = [false, false];
  const flashes: { at: Cell; t: number; color: string }[] = [];
  const fruit: Cell[] = [];
  let elapsed = 0, wait = 0, acc = 0, end = false, finished = false, seconds = 60;

  function reset() {
    for (const p of players) {
      dirs[p] = 2 * p;
      turns[p].length = 0;
      crashed[p] = false;
      bodies[p] = Array.from({length: 6}, (_, i) => ({ x: p ? 25 + i : 6 - i, y: p ? 12 : 5 }));
      previous[p] = bodies[p].slice();
    }
    fruit.splice(0, fruit.length, {x: 12, y: 5}, {x: 19, y: 12}, {x: 15, y: 2}, {x: 16, y: 15});
    acc = 0;
  }

  function choose(p: Player, direction: number) {
    const q = turns[p];
    const prev = q.length ? q[q.length - 1] : dirs[p];
    if (direction >= 0 && direction < 4 && (direction + prev) % 2 && q.length < 2) q.push(direction);
  }

  function aiDirection() {
    const choices = [dirs[1], (dirs[1] + 1) % 4, (dirs[1] + 3) % 4];
    const human = bodies[0][0];
    const blocked = (a: Cell) => !inside(a) || bodies.some(b => b.some(v => same(v, a)));
    let best = dirs[1], value = -Infinity;
    for (const d of choices) {
      const next = step(bodies[1][0], d);
      if (blocked(next)) continue;
      const space = dx.filter((_, j) => !blocked(step(next, j))).length;
      const danger = Math.abs(human.x - next.x) + Math.abs(human.y - next.y) <= 1;
      const distance = Math.min(...fruit.map(f => Math.abs(f.x - next.x) + Math.abs(f.y - next.y)));
      const rank = -distance - (danger ? 15 : 0) - (space <= 1 ? 8 : 0)
        + (d === dirs[1] ? 2 : 0) + Math.random() * 7;
      if (rank > value) { value = rank; best = d; }
    }
    return best;
  }

  // 先比較兩邊同一刻的下一步，避免移動先後影響碰撞。
  function tick() {
    dirs[0] = turns[0].shift() ?? dirs[0];
    dirs[1] = host.ai ? aiDirection() : turns[1].shift() ?? dirs[1];
    const heads = players.map(p => step(bodies[p][0], dirs[p]));
    const eats = heads.map(head => fruit.findIndex(v => same(v, head)));
    for (const p of players) {
      const head = heads[p];
      crashed[p] = !inside(head) || same(heads[0], heads[1]) ||
        bodies.some((b, i) => b.some((v, j) => same(head, v) && (j < b.length - 1 || eats[i] >= 0)));
    }
    if (crashed.some(Boolean)) {
      for (const p of players) {
        if (crashed[p]) flashes.push({ at: bodies[p][0], t: elapsed, color: colors[p] });
        else points[p] += 2;
      }
      host.sound('miss');
      wait = .72;
    } else {
      for (const p of players) {
        previous[p] = bodies[p].slice();
        bodies[p].unshift(heads[p]);
        if (eats[p] < 0) bodies[p].pop();
        else {
          points[p]++;
          flashes.push({ at: heads[p], t: elapsed, color: '#ffdc72' });
          host.sound('point');
        }
      }
      for (const index of eats) {
        if (index < 0) continue;
        const start = Math.floor(Math.random() * 576);
        for (let j = 0; j < 576; j++) {
          const i = (start + j) % 576;
          const next = { x: i % 32, y: Math.floor(i / 32) };
          if (!fruit.some(v => same(v, next)) && !bodies.some(b => b.some(v => same(v, next)))) {
            fruit[index] = next;
            break;
          }
        }
      }
    }
    if (wait || eats.some(i => i >= 0)) host.score(points[0], points[1]);
    if (Math.max(...points) >= 7) {
      end = true;
      wait = Math.max(.4, wait);
    }
  }

  reset();
  host.score(0, 0);
  host.hint('60 秒 · 先得 7 分');
  return {
    key(code, down) {
      if (!down || wait || end) return;
      for (const p of players) if (!p || !host.ai) choose(p, keys[p].indexOf(code));
    },
    pointer(type, t) {
      if (type === 'up' || type === 'cancel') { anchors.delete(t.id); return; }
      if (t.player && host.ai) return;
      const a = anchors.get(t.id);
      if (!a || type === 'down') { anchors.set(t.id, {x: t.x, y: t.y}); return; }
      const x = t.x - a.x, y = t.y - a.y;
      if (Math.max(Math.abs(x), Math.abs(y)) < 17) return;
      if (!wait && !end) choose(t.player, Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : (y > 0 ? 1 : 3));
      anchors.set(t.id, {x: t.x, y: t.y});
    },
    update(dt) {
      if (finished) return;
      elapsed += dt;
      while (flashes.length && elapsed - flashes[0].t > .46) flashes.shift();
      if (wait > 0) {
        wait = Math.max(0, wait - dt);
        if (!wait && !end) reset();
      } else if (!end) {
        acc += dt;
        const pace = .185 - Math.max(...points) * .007;
        if (acc >= pace) { acc -= pace; tick(); }
      }
      const remaining = Math.max(0, Math.ceil(60 - elapsed));
      if (remaining !== seconds) {
        seconds = remaining;
        host.hint(seconds + ' 秒 · 先得 7 分');
      }
      if ((end && !wait) || !remaining) {
        finished = true;
        host.finish(points[0] === points[1] ? 'draw' : points[0] > points[1] ? 0 : 1);
      }
    },
    draw(c) {
      c.save();
      field(c);
      fruit.forEach((f, i) => {
        const x = px(f), y = py(f);
        const pulse = Math.sin(elapsed * 5 + i * 3);
        light(c, x, y, 37 + pulse * 5, '#ffb40070');
        dot(c, x, y + 2, 11, '#6d3109');
        dot(c, x, y, 11 + pulse, sheen(c, x, y - 10, x, y + 10, '#fffac0', '#ffdf58', '#fd8404'));
        dot(c, x - 3, y - 4, 3, '#ffffff');
      });
      // 邏輯仍以整格移動，繪製時平滑連接前後位置。
      const progress = wait ? 1 : clamp(acc / .12, 0, 1);
      for (const p of players) {
        const body = bodies[p].map((next, i) => {
          const last = previous[p][i] ?? next;
          return {x: last.x + (next.x - last.x) * progress, y: last.y + (next.y - last.y) * progress};
        });
        const head = body[0];
        const color = colors[p];
        const deep = p ? '#a90f3a' : '#1559ce';
        if (crashed[p]) c.globalAlpha = .45 + .3 * Math.cos(wait * 30);
        light(c, px(head), py(head), 60, color + '99');
        for (let i = body.length - 1; i >= 0; i--) {
          const x = px(body[i]), y = py(body[i]);
          const r = i === 0 ? 14 : i === body.length - 1 ? 10 : 12.5;
          if (i > 0) {
            const u = px(body[i - 1]), v = py(body[i - 1]);
            box(c, Math.min(x, u) - 7, Math.min(y, v) - 7, Math.abs(u - x) + 14, Math.abs(v - y) + 14, 5, deep);
          }
          box(c, x - r, y - r, 2 * r, 2 * r, i ? 8 : 10,
            sheen(c, x, y - r, x, y + r, i ? color : '#ffffff', color, deep));
          box(c, x - 6, y - r + 3, 12, 2.5, 1, '#ffffff64');
          if (i) dot(c, x, y + 1, 3, '#ffffff2a');
        }
        c.save();
        c.translate(px(head), py(head));
        c.rotate(dirs[p] * Math.PI / 2);
        for (const sign of [-1, 1]) {
          dot(c, 5, 6 * sign, 4.4, 'white');
          dot(c, 6.5, 6 * sign, 2.7, '#04101d');
        }
        c.restore();
        c.globalAlpha = 1;
      }
      for (const f of flashes) sparks(c, px(f.at), py(f.at), elapsed - f.t, f.color);
      c.restore();
    }
  };
};


// 賽車。距離以公尺計，每公尺在賽道上佔 8 個邏輯像素。
const laneX = (lane: number) => 120 + lane * 120;
const palettes = [
  ['#0c3f92', '#1873f4', '#79d7ff'],
  ['#870f29', '#f9293f', '#ff9e84'],
  ['#514e47', '#ada79d', '#f7f5e9'],
  ['#6b3804', '#f9a627', '#fff597'],
  ['#304352', '#577991', '#ccdeef'],
  ['#145545', '#289881', '#8ce4c0'],
];

function paintCar(c: Ctx, style: number) {
  const [dark, mid, high] = palettes[style];
  const sport = style < 2;
  c.translate(50, 74);
  c.shadowColor = '#000000e8';
  c.shadowOffsetY = 9;
  c.shadowBlur = 15;
  box(c, -29, -52, 58, 110, 12, '#030609');
  c.shadowColor = 'transparent';
  for (const sign of [-1, 1]) {
    for (const y of [-43, 27]) box(c, sign * 28 - 4, y, 8, 20, 3, '#030609');
  }
  const body = sheen(c, -31, 0, 31, 0, dark, high, mid, mid, mid, high, dark);
  box(c, -30, -54, 60, 108, 12, body);
  box(c, -28, -57, 56, 32, 12, body);
  box(c, -27, -55, 54, 36, 12, sheen(c, 0, -55, 0, -21, high, mid, dark));
  box(c, -14, -56, 28, 3, 2, '#091622');
  if (sport) {
    for (const x of [-6, 1]) {
      box(c, x, -53, 5, 103, 1, '#f0f4ffd6');
    }
  }
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    box(c, 24, -18, 12, 6, 3, '#08151c');
    box(c, 28, -19, 9, 4, 2, high);
    box(c, 26, -15, 4, 39, 2, dark);
    box(c, 26, -15, 2, 36, 1, high);
    box(c, 13, -51, 12, 7, 3, '#152432');
    box(c, 14, -51, 11, 4, 2, '#c3f9ff');
    dot(c, 22, -49, 2.1, 'white');
    if (sport) {
      for (const y of [-41, -37, -33]) box(c, 12, y, 7, 2, .8, dark);
      box(c, 20, 20, 6, 14, 3, '#17232b');
    }
    box(c, 10, 46, 16, 7, 3, '#421323');
    box(c, 11, 47, 14, 3, 1.5, '#ff5251');
    box(c, 12, 47, 8, 1, .5, '#ffd2bc');
    dot(c, 16, 54, 3.6, '#86909a');
    dot(c, 16, 54, 2.6, '#0d0d0d');
    c.restore();
  }
  const glass = sheen(c, -20, -24, 16, 21, '#10202d', '#55728b', '#142638', '#0a121e', '#2e4c5d');
  c.beginPath();
  c.moveTo(-24, -14);
  c.quadraticCurveTo(-24, -28, 0, -27);
  c.quadraticCurveTo(24, -28, 24, -14);
  c.lineTo(23, 25);
  c.quadraticCurveTo(0, 44, -23, 25);
  c.closePath();
  c.fillStyle = glass;
  c.fill();
  const roof = sport ? 19 : 24;
  box(c, -19, -6, 38, roof + 6, 6, body);
  box(c, -18, -6, 36, 2, 1, high);
  if (sport) {
    for (const x of [-6, 1]) box(c, x, -6, 5, roof + 6, 1, '#f0f4ffd6');
    box(c, -31, 38, 62, 7, 2, '#080f1c');
    box(c, -31, 38, 62, 2, 1, '#587082');
    for (const x of [-31, 28]) box(c, x, 36, 3, 10, 1, dark);
  }
  box(c, -6, 47, 12, 5, 1, '#efeddc');
}

function asphalt(c: Ctx) {
  const rnd = seeded(62441);
  box(c, 0, 0, 480, 540, 0, '#0e1821');
  box(c, 52, 0, 376, 540, 0, sheen(c, 52, 0, 428, 0, '#1d2530', '#414b55', '#303a46', '#394352', '#1b2530'));
  for (let lane = 0; lane < 3; lane++) {
    for (const sign of [-1, 1]) {
      const x = laneX(lane) + sign * 26;
      box(c, x - 15, 0, 30, 540, 0, sheen(c, x - 15, 0, x + 15, 0, '#050a1000', '#050a103c', '#050a1000'));
    }
  }
  for (let i = 0; i < 43000; i++) {
    box(c, rnd() * 480, rnd() * 540, rnd() * 2 + .5, rnd() * 3, 0, rnd() > .52 ? '#00000022' : '#ffffff15');
  }
  for (const x of [180, 300]) {
    for (let j = 0; j < 5; j++) box(c, x - 2, 108 * j, 4, 51, 0, '#e2e8edb8');
  }
  for (const sign of [-1, 1]) {
    c.save();
    if (sign === 1) { c.translate(480, 0); c.scale(-1, 1); }
    box(c, 58, 0, 4, 540, 0, '#e8e5cf');
    box(c, 0, 0, 29, 540, 0, sheen(c, 0, 0, 29, 0, '#060c10', '#263848', '#12202a'));
    box(c, 34, 0, 15, 540, 0, sheen(c, 34, 0, 49, 0, '#172636', '#8291a0', '#24303c', '#0a151d'));
    for (let i = 0; i < 12; i++) {
      box(c, 23, i * 45, 13, 6, 1, '#475863');
      box(c, 49, i * 45, 7, 45, 0, i % 2 ? '#c2474b' : '#d5d3cb');
      box(c, 23, i * 45 + 6, 10, 6, 0, '#101722');
      dot(c, 41, i * 45 + 3, 1.7, '#273744');
    }
    c.restore();
  }
}

interface Traffic {
  start: number;
  cars: { lane: number; style: number }[];
  passed: boolean;
  impact?: { lane: number; time: number };
}
interface Racer {
  x: number;
  target: number;
  lean: number;
  speed: number;
  distance: number;
  turbo: number;
  cooldown: number;
  collision: number;
  reaction: number;
  traffic: Traffic[];
  meters: number;
}

function generateTraffic(seed: number): Traffic[] {
  const rnd = seeded(seed);
  return Array.from({length: 32}, (_, i) => {
    const first = i === 0 ? 0 : i === 1 ? 1 : Math.floor(rnd() * 3);
    const lanes = [first];
    if (i === 0 || (i > 2 && rnd() < .42)) {
      lanes.push(i === 0 ? 2 : (first + 1 + Math.floor(rnd() * 2)) % 3);
    }
    return {
      start: 32 + 33 * i,
      cars: lanes.map(lane => ({lane, style: 2 + Math.floor(rnd() * 4)})),
      passed: false
    };
  });
}

const trafficGap = (r: Racer, t: Traffic, time: number) => t.start + time * 11 - r.distance;

export const racing: Factory = host => {
  const seed = Math.floor(Math.random() * 1e7);
  const road = layer(480, 540, asphalt);
  const vehicles = palettes.map((_, i) => layer(100, 148, c => paintCar(c, i)));
  const racers: Racer[] = players.map(() => ({
    x: 240, target: 240, lean: 0, speed: 32, distance: 0, turbo: 0, cooldown: 0,
    collision: 0, reaction: 0, traffic: generateTraffic(seed), meters: 0
  }));
  let time = 0, done = false;
  const swiped = new Set<number>();
  host.score(0, 0);
  host.hint('1,000 公尺 · 閃避車流');

  function boost(r: Racer) {
    if (r.cooldown > 0 || r.collision > 0) return;
    r.cooldown = 5;
    r.turbo = 1.8;
    host.sound('click');
  }

  function driveAI(r: Racer, dt: number) {
    r.reaction -= dt;
    if (r.reaction > 0) return;
    r.reaction = .21 + Math.random() * .19;
    const wave = r.traffic.find(t => !t.passed && trafficGap(r, t, time) > -10);
    if (!wave) return;
    const gap = trafficGap(r, wave, time);
    if (gap < 34 && gap > 10) {
      const free = [0, 1, 2].filter(lane => !wave.cars.some(car => car.lane === lane));
      const best = free.sort((a, b) => Math.abs(laneX(a) - r.x) - Math.abs(laneX(b) - r.x))[0];
      r.target = laneX(best);
    }
    if (gap < 20 && Math.random() < .28) boost(r);
  }

  function updateRacer(p: Player, dt: number) {
    const r = racers[p];
    r.collision = Math.max(0, r.collision - dt);
    r.turbo = Math.max(0, r.turbo - dt);
    r.cooldown = Math.max(0, r.cooldown - dt);
    if (p && host.ai) driveAI(r, dt);
    else {
      const dir = +host.keys.has(keys[p][0]) - +host.keys.has(keys[p][2]);
      if (dir) r.target = clamp(r.x + dir * 440 * dt, 92, 388);
    }
    const move = clamp(r.target - r.x, -440 * dt, 440 * dt);
    r.lean += (move / dt / 440 - r.lean) * Math.min(1, 15 * dt);
    r.x += move;
    const desired = r.turbo > 0 ? 58 : 42;
    r.speed += clamp(desired - r.speed, -24 * dt, (r.turbo > 0 ? 52 : 25) * dt);
    r.distance += r.speed * dt;
    for (const wave of r.traffic) {
      if (wave.passed) continue;
      const gap = trafficGap(r, wave, time);
      if (gap > 12) break;
      if (gap < -12) { wave.passed = true; continue; }
      const struck = wave.cars.find(car => Math.abs(laneX(car.lane) - r.x) < 53);
      if (!r.collision && struck) {
        wave.impact = {lane: struck.lane, time};
        wave.passed = true;
        r.collision = .85;
        r.turbo = 0;
        r.speed = 14;
        host.sound('miss');
      }
    }
  }

  function vehicle(c: Ctx, x: number, y: number, style: number, tilt: number, turbo: boolean) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt * .15);
    if (style > 1) c.scale(.88, .88);
    for (const sign of [-1, 1]) {
      const xLamp = sign * 20;
      const g = sheen(c, 0, -52, 0, -174, '#c7f0ff6b', '#c7f0ff26', '#c7f0ff00');
      c.beginPath();
      c.moveTo(xLamp - 5, -48); c.lineTo(xLamp - 46, -174);
      c.lineTo(xLamp + 46, -174); c.lineTo(xLamp + 5, -48);
      c.fillStyle = g;
      c.fill();
      if (turbo) {
        const length = 56 + 13 * Math.sin(time * 50);
        const x = sign * 16;
        c.beginPath();
        c.moveTo(x - 5, 52); c.lineTo(x + 5, 52); c.lineTo(x, 52 + length);
        c.fillStyle = sheen(c, 0, 52, 0, 52 + length, '#ffffff', '#73edff', '#2e60ff00');
        c.fill();
        light(c, x, 66, 23, '#50ddffbc');
      }
    }
    vehicles[style](c, -50, -74);
    for (const sign of [-1, 1]) {
      light(c, sign * 19, -52, 21, '#c7f0ff90');
      light(c, sign * 17, 49, 16, '#ff3d2e88');
    }
    c.restore();
  }

  function drawHalf(c: Ctx, p: Player) {
    const r = racers[p];
    c.save();
    c.translate(p * 480, 0);
    c.beginPath(); c.rect(0, 0, 480, 540); c.clip();
    const offset = (r.distance * 8) % 540;
    road(c, 0, offset - 540);
    road(c, 0, offset);
    for (const x of [26, 454]) {
      for (let y = offset - 540; y < 540; y += 270) {
        light(c, x, y, 149, colors[p] + '68');
        box(c, x - 6, y - 32, 12, 64, 2, colors[p]);
        box(c, x - 3, y - 30, 6, 60, 2, '#e6f8ff');
      }
    }
    for (const i of [0, 1]) {
      const y = 398 - (1000 * i - r.distance) * 8;
      if (y < -40 || y > 570) continue;
      for (let j = 0; j < 40; j++) {
        box(c, 60 + j % 20 * 18, y + (j < 20 ? -18 : 0), 18, 18, 0, (j + Math.floor(j / 20)) % 2 ? '#e9ebe4' : '#1a2330');
      }
    }
    const lamp = (r.distance * 8) % 270;
    for (const wave of r.traffic) {
      const gap = trafficGap(r, wave, time);
      const y = 398 - gap * 8;
      if (y < -80 || y > 720) continue;
      // 撞車後讓車流淡出，玩家仍能切換車道。
      for (const car of wave.cars) {
        const age = wave.impact?.lane === car.lane ? time - wave.impact.time : 0;
        if (age >= .42) continue;
        c.globalAlpha = 1 - age / .42;
        const spin = (car.lane === 0 ? -1 : 1) * age * 15;
        vehicle(c, laneX(car.lane), y, car.style, spin, false);
        c.globalAlpha = 1;
      }
    }
    if (r.turbo) {
      for (let i = 0; i < 26; i++) {
        const x = i % 2 ? 475 - (i * 37) % 89 : 5 + (i * 37) % 89;
        box(c, x, (i * 307 + time * 840) % 620 - 80, 1.5, 72, 0, '#e7fbff89');
      }
    }
    const shake = r.collision * 4 * Math.sin(time * 62);
    const y = 398 + shake;
    light(c, r.x, y, 102, colors[p] + '66');
    if (r.collision) c.globalAlpha = .7 + .27 * Math.cos(time * 32);
    vehicle(c, r.x, y, p, r.lean, r.turbo > 0);
    c.globalAlpha = 1;
    sparks(c, r.x, 346, .85 - r.collision, '#ffce6b');
    const reflection = 1 - Math.abs(lamp - 128) / 128;
    if (reflection > 0) {
      c.globalAlpha = reflection;
      light(c, r.x, y - 9, 58, '#f1fbff55');
      c.globalAlpha = 1;
    }
    box(c, 0, 457, 480, 83, 0, sheen(c, 0, 457, 0, 540, '#08121c00', '#08121cf5', '#08121c'));
    label(c, Math.floor(r.speed * 3.6) + ' km/h', 111, 501, 23, 'white');
    const ready = !r.cooldown;
    label(c, r.turbo ? '加速中' : ready ? '加速' : r.cooldown.toFixed(1) + ' s', 232, 502, 18, ready ? LIME : '#dee8f2');
    box(c, 274, 495, 137, 13, 5, '#465364');
    const charge = r.turbo ? r.turbo / 1.8 : 1 - r.cooldown / 5;
    box(c, 274, 495, 137 * charge, 13, 5, ready ? LIME : colors[p]);
    box(c, 0, 0, 480, 6, 0, '#03070f');
    box(c, 0, 0, Math.min(480, .48 * r.distance), 6, 0, colors[p]);
    c.restore();
  }

  return {
    key(code, down) {
      if (!down || done) return;
      for (const p of players) if ((!p || !host.ai) && code === keys[p][4]) boost(racers[p]);
    },
    pointer(type, t) {
      if (type === 'up' || type === 'cancel') { swiped.delete(t.id); return; }
      if ((host.ai && t.player) || done) return;
      const r = racers[t.player];
      r.target = clamp(t.x - 480 * t.player, 92, 388);
      if (t.startY - t.y > 42 && !swiped.has(t.id)) {
        swiped.add(t.id);
        boost(r);
      }
    },
    update(dt) {
      if (done) return;
      time += dt;
      for (const p of players) updateRacer(p, dt);
      const [blue, red] = racers;
      // 在同一個更新週期衝線時，依先抵達者的時間計算雙方里程。
      const blueExtra = (blue.distance - 1000) / blue.speed;
      const redExtra = (red.distance - 1000) / red.speed;
      const extra = Math.max(blueExtra, redExtra);
      if (extra >= 0) {
        done = true;
        for (const r of racers) r.distance -= extra * r.speed;
        if (Math.abs(blueExtra - redExtra) < .00001) blue.distance = red.distance = 1000;
      }
      if (racers.some(r => r.meters !== Math.floor(r.distance))) {
        for (const r of racers) r.meters = Math.min(1000, Math.floor(r.distance));
        host.score(blue.meters, red.meters);
      }
      if (done) host.finish(blue.distance === red.distance ? 'draw' : blue.distance > red.distance ? 0 : 1);
    },
    draw(c) {
      c.save();
      drawHalf(c, 0);
      drawHalf(c, 1);
      box(c, 478, 0, 4, 540, 0, '#03070f');
      c.restore();
    }
  };
};
