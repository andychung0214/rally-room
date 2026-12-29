import { BLUE, RED, clamp, type Factory, type Host, type Outcome, type Player, type Touch } from './engine';

type Ctx = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
type Mode = 'spinner' | 'sumo' | 'sword';
type Vec = { x: number; y: number };
type Particle = Vec & { vx: number; vy: number; life: number; color: string };
const tau = 2 * Math.PI;
const players = [0, 1] as const;
const colors = [BLUE, RED];
const darker = ['#163879', '#941d32'];
const lighter = ['#a4f4ff', '#ffd4a9'];
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const center = { x: 480, y: 270 };
const ground = 414;
const cooldown = { spinner: 1.55, sumo: 1.7, sword: .62 };
const controlX = (id: Player) => id ? 905 : 55;
const buttonZone = (touch: Touch) =>
  Math.hypot(touch.startX - controlX(touch.player), touch.startY - 459) < 55;

function fighter(id: Player, mode: Mode) {
  return {
    id, x: 480 + (id ? 1 : -1) * (mode === 'sumo' ? 111 : 205),
    y: mode === 'sword' ? ground : 270, vx: 0, vy: 0,
    attack: 0, wait: 0, stun: 0, guard: false, jumpHeld: false, struck: false,
    step: 0, trail: [] as Vec[],
  };
}
type Fighter = ReturnType<typeof fighter>;

const instructions = {
  spinner: '拖曳移動，衝刺撞擊對手，剩餘能量高者勝',
  sumo: '拖曳移動，用衝撞把對手推出圈外，先得 2 分',
  sword: '左右移動、上跳下擋，斬擊命中 3 次獲勝',
};

function match(host: Host, mode: Mode): ReturnType<Factory> {
  const spin = mode === 'spinner', sumoMode = mode === 'sumo', duel = mode === 'sword';
  const units = [fighter(0, mode), fighter(1, mode)];
  const score = spin ? [100, 100] : [0, 0];
  const sparks: Particle[] = [];
  const trigger = [false, false];
  let scene: HTMLCanvasElement | undefined;
  let paused = 0, clock = 0, t = 0, hitDelay = 0, ended = false, shake = 0;
  let result: Outcome | undefined;
  let ring = 232, cpuThink = 0, cpuX = 0, cpuY = 0;
  let timer = spin ? 25 : 40;
  const heading = () => host.hint(instructions[mode]);
  heading();
  host.score(score[0], score[1]);

  function burst(x: number, y: number, n: number, tint = '#ffd479') {
    shake = Math.max(shake, n * .22);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * tau, v = Math.random() * 350 + 60;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: Math.random() * .27 + .08, color: i % 3 ? tint : '#fff' });
    }
  }

  function conclude(winner: Outcome) {
    result = winner;
    paused = .78;
    host.sound(winner === 'draw' ? 'miss' : 'point');
    const who = winner === 0 ? '玩家 1' : host.ai ? '電腦' : '玩家 2';
    host.hint(winner === 'draw' ? (score[0] === score[1] ? '平手' : '同時出圈，領先者獲勝')
      : who + (sumoMode ? ' 推出對手！' : ' 勝出！'));
  }

  function joystick(id: Player): Touch | undefined {
    for (const touch of host.touches.values()) {
      if (touch.player === id && !buttonZone(touch)) return touch;
    }
    return undefined;
  }

  function input(f: Fighter, other: Fighter, dt: number) {
    const id = f.id;
    const dx = other.x - f.x, dy = other.y - f.y;
    const dist = Math.hypot(dx, dy) || 1;
    const computer = id === 1 && host.ai;
    let x = 0, y = 0, attack = trigger[id];
    trigger[id] = false;
    if (computer) {
      cpuThink -= dt;
      if (cpuThink <= 0) {
        cpuThink = .14 + Math.random() * .17;
        if (duel) {
          const reach = Math.abs(dx);
          cpuX = Math.sign(dx) * (reach > 102 ? 1 : reach < 72 ? -.85 : 0);
          cpuY = 0;
          if (reach < 161 && Math.random() < .35 && f.wait < .24) cpuY = 1;
          else if (reach < 144 && f.wait < .08 && Math.random() < .72) attack = true;
          else if (reach < 260 && Math.random() < .12) cpuY = -1;
        } else {
          const sidestep = (Math.random() - .5) * (sumoMode ? .65 : 1);
          const cornered = sumoMode && distance(f, center) > ring * .6;
          cpuX = cornered ? (480 - f.x) / 90 : dx / dist - dy / dist * sidestep;
          cpuY = cornered ? (270 - f.y) / 90 : dy / dist + dx / dist * sidestep;
          attack = dist < (sumoMode ? 151 : 245) && Math.random() < (sumoMode ? .25 : .32) && !cornered;
        }
      }
      x = cpuX; y = cpuY;
    } else {
      const k = (left: string, right: string) => +host.keys.has(id ? right : left);
      x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
      y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
      attack ||= !!k('Space', 'Enter');
      const touch = joystick(id);
      if (touch) {
        const mx = touch.x - touch.startX, my = touch.y - touch.startY;
        x = Math.abs(mx) < 6 ? 0 : clamp(mx / 32, -1, 1);
        y = Math.abs(my) < 6 ? 0 : clamp(my / 32, -1, 1);
      }
    }
    const len = Math.max(1, Math.hypot(x, y));
    if (f.stun > 0) return;
    if (duel) {
      const grounded = f.y >= ground;
      f.guard = y > .53 && grounded && f.attack <= 0;
      if (grounded && y < -.53 && !f.jumpHeld && f.attack <= 0) {
        f.vy = -605;
        host.sound('click');
      }
      f.jumpHeld = y < -.53;
      f.vx += (x * (f.guard ? 45 : 245) - f.vx) * dt * 13;
      if (attack && f.wait <= 0 && !f.guard) {
        f.struck = false; f.attack = .34; f.wait = cooldown.sword;
        f.vx += Math.sign(dx) * 240;
        host.sound('click');
      }
    } else if (f.attack <= 0) {
      const pace = (spin ? 305 : 177) * (computer ? (spin ? .95 : .8) : 1);
      const accel = spin ? 3.3 : 7.7;
      f.vx += (x / len * pace - f.vx) * dt * accel;
      f.vy += (y / len * pace - f.vy) * dt * accel;
      if (attack && f.wait <= 0) {
        const speed = spin ? 690 : 460;
        f.vx = speed * (x || y ? x / len : dx / dist);
        f.vy = speed * (x || y ? y / len : dy / dist);
        f.wait = cooldown[mode]; f.attack = spin ? .235 : .18;
        host.sound('click');
      }
    }
  }

  function fight() {
    const [a, b] = units;
    const gap = Math.abs(a.x - b.x);
    const vertical = Math.abs(a.y - b.y);
    if (gap < 58 && vertical < 68) {
      const adjust = (58 - gap) * .5 * (a.x < b.x ? 1 : -1);
      a.x = clamp(a.x - adjust, 58, 902); b.x = clamp(b.x + adjust, 58, 902);
    }
    const swing = (f: Fighter) => f.attack > .092 && f.attack < .235 && !f.struck;
    if (gap > 143 || vertical > 76 || (!swing(a) && !swing(b))) return;
    const attacker = swing(a) ? a : b, target = attacker === a ? b : a;
    const sign = Math.sign(target.x - attacker.x) || 1;
    attacker.struck = true;
    if (target.guard || swing(target)) {
      target.struck = true;
      attacker.vx = -350 * sign; target.vx = 240 * sign;
      attacker.stun = .18; target.stun = .08;
      burst((a.x + b.x) / 2, (a.y + b.y) / 2 - 69, 14, '#9ae9ff');
      host.sound('miss');
      return;
    }
    score[attacker.id]++;
    host.score(score[0], score[1]);
    target.vx = sign * 625; target.vy = -178; target.stun = .36;
    target.attack = 0; target.guard = false;
    burst(target.x, target.y - 73, 29);
    host.sound('hit');
    if (score[attacker.id] >= 3) conclude(attacker.id);
  }

  function collide() {
    const [a, b] = units;
    const width = spin ? 67 : 84;
    const d = distance(a, b);
    if (d >= width) return;
    const nx = d ? (b.x - a.x) / d : 1, ny = d ? (b.y - a.y) / d : 0;
    const overlap = (width - d) * .5;
    a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
    const av = a.vx * nx + a.vy * ny, bv = -b.vx * nx - b.vy * ny;
    if (av + bv <= 0) return;
    const dash = +(a.attack > 0) - +(b.attack > 0);
    const kick = (av + bv) * (spin ? .98 : .59);
    const impulseA = kick * (1 - dash * .35), impulseB = kick * (1 + dash * .35);
    a.vx -= impulseA * nx; a.vy -= impulseA * ny;
    b.vx += impulseB * nx; b.vy += impulseB * ny;
    if (hitDelay > 0 || av + bv < (spin ? 50 : 92)) return;
    hitDelay = .23;
    host.sound('hit');
    burst((a.x + b.x) / 2, (a.y + b.y) / 2, Math.min(30, 10 + Math.floor(kick / 40)),
      spin ? '#ffb547' : '#ffc996');
    if (spin) {
      const impact = (v: number) => Math.round(4 + Math.max(0, v) / 31);
      score[0] = Math.max(0, score[0] - impact(bv));
      score[1] = Math.max(0, score[1] - impact(av));
      host.score(score[0], score[1]);
    } else {
      if (a.attack > 0) b.stun = .22;
      if (b.attack > 0) a.stun = .22;
    }
    a.attack = b.attack = 0;
  }

  function update(dt: number) {
    if (ended) return;
    t += dt;
    shake *= Math.exp(-17 * dt);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 440 * dt; p.life -= dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    if (paused > 0 && result !== undefined) {
      paused -= dt;
      if (paused > 0) return;
      if (!sumoMode || score.includes(2) || result === 'draw') {
        ended = true;
        host.finish(result === 'draw' && score[0] !== score[1] ? (score[0] > score[1] ? 0 : 1) : result);
        return;
      }
      for (const id of players) units[id] = fighter(id, mode);
      clock = 0; ring = 232; result = undefined; cpuThink = 0;
      trigger.fill(false); heading();
      return;
    }
    clock += dt;
    if (sumoMode && score[0] + score[1] > 0 && clock < .52) return;
    hitDelay -= dt;
    timer -= dt;
    for (const id of players) {
      const f = units[id];
      f.attack = Math.max(0, f.attack - dt); f.wait = Math.max(0, f.wait - dt);
      f.stun = Math.max(0, f.stun - dt);
      input(f, units[1 - id], dt);
    }
    for (const f of units) {
      if (duel) f.vy += 1540 * dt;
      if (f.stun > 0) { f.vx *= Math.exp(-dt * 3.8); if (!duel) f.vy *= Math.exp(-dt * 3.8); }
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.step += Math.hypot(f.vx, f.vy) * dt * .045;
      if (duel) {
        f.x = clamp(f.x, 58, 902);
        if (f.y >= ground) { f.y = ground; f.vy = 0; }
      } else if (spin) {
        if (f.x < 130 || f.x > 830 || f.y < 75 || f.y > 465) {
          if (Math.hypot(f.vx, f.vy) > 210) {
            burst(f.x, f.y, 8, lighter[f.id]);
            host.sound('click');
          }
          if (f.x < 130 || f.x > 830) f.vx *= -.88;
          if (f.y < 75 || f.y > 465) f.vy *= -.88;
          f.x = clamp(f.x, 130, 830); f.y = clamp(f.y, 75, 465);
        }
        f.trail.unshift({ x: f.x, y: f.y });
        if (f.trail.length > 22) f.trail.pop();
      }
    }
    if (duel) fight(); else collide();
    if (sumoMode) {
      ring = Math.max(0, 232 - Math.max(0, clock - 7) * 19);
      const out = units.map(f => distance(f, center) >= ring);
      if (out[0] || out[1]) {
        const winner = out[0] && out[1] ? 'draw' : (out[0] ? 1 : 0);
        if (winner !== 'draw') {
          score[winner]++; host.score(score[0], score[1]);
          const loser = units[1 - winner];
          burst(loser.x, loser.y, 24, '#ffce8a');
        }
        conclude(winner);
      }
    } else if (result === undefined && (timer <= 0 || (spin && score.includes(0)))) {
      conclude(score[0] === score[1] ? 'draw' : score[0] > score[1] ? 0 : 1);
    }
  }

  function draw(c: Ctx) {
    if (!scene) {
      scene = document.createElement('canvas');
      scene.width = 1920; scene.height = 1080;
      const bg = scene.getContext('2d')!;
      bg.scale(2, 2);
      if (duel) mountain(bg); else if (spin) steel(bg); else dojo(bg);
    }
    c.save();
    if (shake > 1) box(c, 0, 0, 960, 540, '#10131c');
    c.translate(shake * Math.sin(t * 113), shake * Math.cos(t * 142));
    c.drawImage(scene, -1, -1, 962, 542);
    if (sumoMode && ring < 232) {
      c.save(); c.beginPath(); c.arc(480, 270, 232, 0, tau);
      c.arc(480, 270, ring, 0, tau, true);
      c.fillStyle = '#41100e86'; c.fill();
      oval(c, 480, 270, ring, ring, '', '#ffed93', 3); c.restore();
    } else if (duel) petals(c, t);
    for (const f of units) {
      const other = units[1 - f.id];
      if (spin) top(c, f, t, score[f.id]);
      else if (sumoMode) wrestler(c, f, other);
      else samurai(c, f, other, t);
    }
    for (const spark of sparks) {
      c.globalAlpha = Math.min(1, spark.life * 6);
      line(c, spark.x, spark.y, spark.x - spark.vx * .028, spark.y - spark.vy * .028, spark.color, 2.8);
    }
    c.restore();
    if (!sumoMode) {
      box(c, 439, 9, 82, 37, '#091220dc', 18);
      label(c, String(Math.ceil(Math.max(0, timer))) + ' s', 480, 28, timer < 6 ? '#ffa05e' : '#fff', 18);
    }
    for (const id of players) {
      if (id === 1 && host.ai) continue;
      const touch = joystick(id);
      if (touch) {
        const dx = touch.x - touch.startX, dy = touch.y - touch.startY;
        const length = Math.max(1, Math.hypot(dx, dy) / 40);
        oval(c, touch.startX, touch.startY, 45, 45, '#08112166', '#ffffff99', 2);
        oval(c, touch.startX + dx / length, touch.startY + dy / length, 19, 19, colors[id] + 'd0', '#fff', 2);
      }
      const x = controlX(id), y = 459, wait = units[id].wait;
      oval(c, x, y, 41, 41, '#09101beb', '#ffffff44', 2);
      oval(c, x, y, 33, 33, colors[id] + (wait ? '20' : '68'));
      c.beginPath(); c.arc(x, y, 37, -tau / 4, tau * (.75 - wait / cooldown[mode]));
      c.strokeStyle = colors[id]; c.lineWidth = 4; c.stroke();
      label(c, wait ? wait.toFixed(1) : duel ? '斬擊' : spin ? '衝刺' : '衝撞', x, y, '#fff', 19);
    }
  }

  return {
    draw, update,
    key(code, down) {
      if (down && code === 'Space') trigger[0] = true;
      if (down && code === 'Enter' && !host.ai) trigger[1] = true;
    },
    pointer(type, touch) {
      if (type !== 'down' || (touch.player === 1 && host.ai)) return;
      const stick = joystick(touch.player);
      if (buttonZone(touch) || (stick && stick.id !== touch.id)) trigger[touch.player] = true;
    },
  };
}

export const spinner: Factory = host => match(host, 'spinner');
export const sumo: Factory = host => match(host, 'sumo');
export const sword: Factory = host => match(host, 'sword');


// A static 2× arena keeps the grain and fine inlays crisp without redrawing them each frame.
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, ink: Ink, edge?: Ink, w = 1) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, tau);
  if (ink) { c.fillStyle = ink; c.fill(); }
  if (edge) { c.lineWidth = w; c.strokeStyle = edge; c.stroke(); }
}
function box(c: Ctx, x: number, y: number, w: number, h: number, ink: Ink, radius = 0) {
  c.fillStyle = ink;
  if (radius) { c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill(); }
  else c.fillRect(x, y, w, h);
}
function line(c: Ctx, x: number, y: number, X: number, Y: number, ink: Ink, width = 1) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.lineWidth = width; c.strokeStyle = ink; c.stroke();
}
function poly(c: Ctx, ink: Ink, ...p: number[]) {
  c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath(); c.fillStyle = ink; c.fill();
}
function grad(c: Ctx, y: number, h: number, ...stops: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop));
  return g;
}
function glow(c: Ctx, x: number, y: number, r: number, inner: string, outer: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  return g;
}
function label(c: Ctx, value: string, x: number, y: number, color: string, size: number) {
  c.save(); c.font = 'bold ' + size + 'px "Barlow", "Noto Sans TC Variable", sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color;
  c.fillText(value, x, y + 1); c.restore();
}
function weave() {
  let seed = 82631;
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

function steel(c: Ctx) {
  const rand = weave();
  box(c, 0, 0, 960, 540, grad(c, 0, 540, '#233447', '#121720', '#222c39'));
  for (let i = 0; i < 960; i += 24) line(c, i, 0, i, 540, '#0e151e', 2);
  for (let i = 0; i < 540; i += 32) line(c, 0, i, 960, i, '#0e151e', 2);
  box(c, 62, 10, 836, 520, '#05080c', 66);
  box(c, 66, 14, 828, 512, grad(c, 14, 510, '#667485', '#1a2333', '#435161', '#101923'), 62);
  box(c, 78, 23, 804, 494, '#060a12', 52);
  box(c, 84, 30, 792, 480, grad(c, 30, 480, '#132634', '#40546c', '#617388'), 47);
  box(c, 91, 37, 778, 466, '#0c1723', 40);
  c.save(); c.beginPath(); c.roundRect(96, 41, 768, 458, 35); c.clip();
  box(c, 96, 41, 768, 458, glow(c, 467, 241, 438, '#344458', '#0a121f'));
  for (let i = 0; i < 21; i++) {
    for (let j = 0; j < 26; j++) {
      const x = 83 + j * 31.18 + (i % 2) * 15.59, y = 34 + i * 27;
      poly(c, '#020e191e', x, y - 17.5, x + 15.2, y - 8.75, x + 15.2, y + 8.75,
        x, y + 17.5, x - 15.2, y + 8.75, x - 15.2, y - 8.75);
    }
  }
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 840, y = rand() * 540;
    line(c, x, y, x + rand() * 65, y + rand(), i % 4 ? '#a1e5ff08' : '#03040620', .5);
  }
  c.translate(480, 270);
  for (const r of [65, 78, 152, 194, 199, 235]) oval(c, 0, 0, r, r, '', '#a4d3f934', 1.5);
  for (let i = 0; i < 120; i++) {
    c.rotate(tau / 120);
    line(c, 0, 180, 0, i % 10 ? 187 : 194, '#afd4e94f', i % 10 ? 1 : 3);
  }
  poly(c, '#e0f8ff33', 2, -47, -31, 6, -5, 6, -14, 47, 29, -11, 3, -11, 16, -47);
  c.restore();
  for (const id of players) {
    c.save(); if (id) { c.translate(960, 540); c.rotate(Math.PI); }
    const color = colors[id];
    box(c, 97, 95, 185, 350, glow(c, 97, 270, 175, color + '52', color + '00'));
    for (let i = 0; i < 7; i++) {
      box(c, 18, 106 + i * 43, 30, 33, '#090e16', 4);
      box(c, 22, 109 + i * 43, 22, 27, grad(c, 106 + i * 43, 33, '#405269', '#091120'), 3);
    }
    for (let i = 0; i < 4; i++) {
      const x = 136 + i * 94;
      oval(c, x, 20, 5, 5, '#798a98', '#0b1119', 2);
      line(c, x - 3, 20, x + 3, 20, '#182637', 2);
    }
    for (let i = 0; i < 2; i++) {
      c.save(); if (i) { c.translate(0, 540); c.scale(1, -1); }
      c.shadowColor = color; c.shadowBlur = 20;
      box(c, 81, 85, 6, 166, color, 3);
      box(c, 132, 27, 287, 5, color, 3);
      c.shadowBlur = 0;
      box(c, 83, 86, 2, 162, lighter[id], 1);
      box(c, 135, 28, 281, 1.5, lighter[id], 1);
      for (let j = 0; j < 8; j++) {
        const x = 129 + j * 15;
        poly(c, color + '99', x, 58, x + 7, 58, x - 2, 73, x - 9, 73);
      }
      c.restore();
    }
    c.restore();
  }
}

function top(c: Ctx, f: Fighter, time: number, hp: number) {
  const id = f.id, color = colors[id], strong = !!f.attack;
  c.save(); c.lineCap = 'round';
  for (let i = f.trail.length - 1; i > 0; i--) {
    const a = f.trail[i], b = f.trail[i - 1];
    c.globalAlpha = (1 - i / 22) * (strong ? .68 : .17);
    line(c, a.x, a.y, b.x, b.y, color, 49 - 2 * i);
  }
  c.globalAlpha = 1;
  c.translate(f.x, f.y);
  oval(c, 2, 7, 43, 39, glow(c, 0, 6, 44, '#010617', '#02040c00'));
  if (strong) oval(c, 0, 0, 63, 63, glow(c, 0, 0, 63, '#fafbff', color + '00'));
  oval(c, 0, 0, 33, 33, grad(c, -35, 70, '#ebf4ff', '#6c839f', '#0a1425', '#748ba5'), color, 2);
  oval(c, 0, 0, 28, 28, '#111b2c', '#b1c7db', 1);
  c.save();
  c.rotate(time * (id ? 1 : -1) * (3 + hp * .075));
  for (let i = 0; i < 6; i++) {
    c.rotate(tau / 6);
    poly(c, darker[id], -11, -8, -9, -25, 14, -33, 20, -26, 6, -23, -3, -8);
    poly(c, color, -10, -13, -9, -26, 14, -33, 15, -29, 3, -23, -3, -14);
    poly(c, lighter[id], -9, -26, 14, -33, 13, -31, -8, -24);
    oval(c, -3, -23, 2, 2, '#e7f4f9');
  }
  c.restore();
  oval(c, 0, 0, 16, 16, grad(c, -16, 32, '#e2e6ef', '#131a2a'), '#192638', 2);
  oval(c, 0, 0, 12, 12, glow(c, -4, -5, 17, '#fff', color), '#02112b', 1.5);
  oval(c, -3, -5, 4, 2, '#ffffffc0');
  c.restore();
  const y = f.y < 106 ? f.y + 47 : f.y - 48;
  box(c, f.x - 30, y - 4, 60, 8, '#09101d', 4);
  if (hp) box(c, f.x - 28, y - 2, 56 * hp / 100, 4, color, 2);
}

function lantern(c: Ctx, x: number, y: number, scale: number) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  oval(c, 0, 0, 72, 72, glow(c, 0, 0, 72, '#fc8e3aa0', '#f8773000'));
  line(c, 0, 18, 0, 39, '#aa4327', 3);
  oval(c, 0, 0, 16, 22, glow(c, -4, -5, 27, '#fff6bf', '#ef551d'), '#793320', 1.5);
  for (let i = -15; i < 16; i += 5) {
    const width = Math.sqrt(1 - i * i / 484) * 16;
    line(c, -width, i, width, i, '#8c250459', 1);
  }
  for (const j of [-22, 18]) box(c, -10, j, 20, 5, '#46202a', 1);
  c.restore();
}

function dojo(c: Ctx) {
  const rand = weave();
  for (let i = 0; i < 15; i++) {
    const x = i * 64;
    box(c, x, 0, 64, 540, grad(c, 0, 540, '#1a0e15', i % 3 ? '#89472e' : '#71412e', '#271516'));
    line(c, x, 0, x, 540, '#241414', 2);
    line(c, x + 1.5, 0, x + 1.5, 540, '#d584564c');
    for (let j = 0; j < 48; j++) {
      const a = x + rand() * 64, b = rand() * 540;
      line(c, a, b, a + rand() * 2, b + rand() * 290, j % 2 ? '#ffc66416' : '#25050431', rand() * 1.5);
    }
  }
  for (const id of players) {
    c.save(); if (id) { c.translate(960, 0); c.scale(-1, 1); }
    box(c, 113, 0, 100, 540, '#21110988');
    box(c, 118, 0, 90, 540, grad(c, 0, 540, '#160f19', darker[id], '#110a14'));
    for (const x of [121, 204]) line(c, x, 0, x, 540, '#dcb677', 2);
    c.save(); c.translate(163, 268);
    for (let i = 0; i < 5; i++) {
      c.rotate(tau / 5); oval(c, 0, -17, 9, 13, '#e1b365');
    }
    oval(c, 0, 0, 36, 36, '', '#e1b365', 2);
    c.restore();
    for (const y of [62, 474]) lantern(c, 163, y, 1.56);
    c.restore();
  }
  c.save(); c.translate(480, 270);
  oval(c, 0, 7, 268, 268, '#160c0c96');
  oval(c, 0, 0, 260, 260, grad(c, -246, 500, '#f1af66', '#472920', '#b67d42'), '#1e130e', 4);
  oval(c, 0, 0, 237, 237, glow(c, -22, -71, 319, '#f5d8a1', '#bc7644'), '#69351d', 4);
  for (let i = 0; i < 13500; i++) {
    const r = 232 * Math.sqrt(rand()), a = rand() * tau;
    box(c, r * Math.cos(a), r * Math.sin(a), 1 + rand() * 1.8, rand() * 1.7,
      i % 2 ? '#79361e42' : '#fffadb62');
  }
  for (let i = 0; i < 54; i++) {
    c.rotate(tau / 54);
    box(c, -13.7, -255, 27.4, 17, grad(c, -255, 17, '#a45528', '#ffdd8f', '#955327'), 4);
    for (let k = -8; k <= 8; k += 4) line(c, k, -255, k, -238, '#894a2470');
  }
  for (const x of [-48, 48]) line(c, x, -44, x, 44, '#fff7d7ea', 7);
  oval(c, 0, 0, 232, 232, '', '#ffefd2', 3.5);
  c.restore();
}

function wrestler(c: Ctx, f: Fighter, other: Fighter) {
  const id = f.id, accent = colors[id], step = Math.sin(f.step) * 5;
  const skin = glow(c, 16, -4, 60, '#ffdfa2', '#d26c3f');
  c.save(); c.translate(f.x, f.y);
  oval(c, 3, 8, 49, 46, '#5d231f60');
  c.rotate(Math.atan2(other.y - f.y, other.x - f.x));
  if (f.attack) {
    for (let j = -1; j <= 1; j++) {
      line(c, -30, j * 22, -80 + Math.abs(j) * 19, j * 27, accent + 'ad', 5);
    }
  }
  for (const s of [-1, 1]) {
    oval(c, -17 - step * s, s * 28, 20, 12, skin, '#783625', 2);
    oval(c, -7 - step * s, s * 28, 6, 12, '#f4ead8');
  }
  oval(c, -7, 0, 35, 40, darker[id], '#472333', 2);
  oval(c, -2, 0, 33, 41, accent);
  oval(c, 7, 0, 30, 40, skin, '#843923', 2);
  for (const s of [-1, 1]) {
    const x = f.attack ? 45 : 32 + s * step * .5;
    c.lineCap = 'round';
    line(c, 4, 31 * s, x, 27 * s, '#843923', 27);
    line(c, 4, 31 * s, x, 27 * s, skin, 23);
    line(c, x - 8, 18 * s, x - 6, 36 * s, '#fffbec', 6);
    oval(c, x, 26 * s, 11, 12, skin, '#924631', 1.5);
  }
  oval(c, 7, 0, 25, 25, '#55251a66');
  oval(c, 12, 0, 24, 24, skin, '#743323', 2);
  oval(c, 3, 0, 21, 24, grad(c, -24, 48, '#353344', '#191822', '#070715'));
  box(c, -30, -7, 27, 14, '#161621', 5);
  line(c, -17, -7, -17, 7, '#f9c362', 4);
  line(c, 22, -19, 22, 19, accent, 5);
  for (const s of [-1, 1]) line(c, 27, s * 4, 30, s * 11, '#251620', 3);
  c.restore();
}


function mountain(c: Ctx) {
  const rand = weave();
  box(c, 0, 0, 960, 540, grad(c, 0, 348, '#181c40', '#6a5783', '#f58884', '#ffcb94'));
  for (let i = 0; i < 90; i++) oval(c, rand() * 960, rand() * 135, rand(), 1, '#ffeed596');
  oval(c, 489, 138, 167, 167, glow(c, 489, 138, 167, '#ff9362af', '#ffe39d00'));
  oval(c, 489, 138, 75, 75, grad(c, 63, 150, '#fff8dc', '#ffc18f'));
  for (let i = 0; i < 74; i++) {
    const x = rand() * 960, y = 95 + rand() * 135;
    oval(c, x, y, rand() * 130 + 14, rand() * 2.6 + .4, '#ffbeac4f');
  }
  function ridge(base: number, amp: number, color: string, frequency: number) {
    c.beginPath(); c.moveTo(0, 374);
    for (let x = 0; x <= 963; x += 3) {
      const y = base + amp * (.6 * Math.sin(x / frequency) + .35 * Math.cos(x / 30) + .16 * Math.sin(x / 17)) + rand() * 8;
      c.lineTo(x, y);
    }
    c.lineTo(960, 376); c.closePath(); c.fillStyle = color; c.fill();
  }
  ridge(206, 38, '#8d617d', 84);
  poly(c, grad(c, 135, 180, '#5b5375', '#a16979'), 92, 328, 315, 226, 417, 175,
    465, 135, 505, 135, 545, 166, 648, 230, 808, 325);
  poly(c, '#ffc5ae', 395, 188, 417, 175, 465, 135, 505, 135, 545, 166, 573, 184,
    523, 162, 539, 180, 488, 152, 478, 174, 470, 155, 445, 178, 451, 159);
  ridge(261, 37, '#554662', 58);
  for (let j = 0; j < 4; j++) {
    const x = 740, y = 136 + j * 35, w = 31 + j * 10;
    box(c, x - w, y, w * 2, 40, '#2a2647');
    for (let i = -w + 4; i < w - 6; i += 9) {
      box(c, x + i, y + 14, 5, 13, i % 3 ? '#ffbc7e' : '#ad5869');
    }
    poly(c, '#231f3a', x - w - 18, y + 4, x - w, y + 5, x - 9, y - 12, x, y - 22,
      x + 9, y - 12, x + w, y + 5, x + w + 18, y + 4, x + w, y + 13, x - w, y + 13);
    line(c, x - w - 18, y + 4, x - 9, y - 12, '#e2a194', 1.6);
  }
  line(c, 740, 124, 740, 80, '#322248', 3);
  for (let i = 0; i < 4; i++) oval(c, 740, 90 + i * 6, 2 + i * 1.5, 2, '#322248');
  ridge(283, 33, '#393656', 118);
  for (let i = 0; i < 92; i++) {
    const x = rand() * 960, y = 265 + rand() * 49;
    oval(c, x, y, 134 * rand(), rand() * 4, '#ffc8b025');
  }
  box(c, 0, 313, 960, 94, grad(c, 313, 94, '#ad7684', '#372e52'));
  for (let i = 0; i < 428; i++) {
    const x = rand() * 960, y = 313 + rand() * 90;
    line(c, x, y, x + 5 + rand() * 38, y, Math.abs(x - 480) < 70 ? '#ffc29691' : '#e2acb643', 1);
  }
  for (const id of players) {
    c.save(); if (id) { c.translate(960, 0); c.scale(-1, 1); }
    poly(c, '#191a32', 0, 50, 74, 140, 110, 164, 117, 196, 183, 203, 208, 230,
      277, 244, 315, 294, 385, 320, 0, 341);
    for (let i = 0; i < 49; i++) {
      const x = rand() * 316, y = 116 + x * .66 - rand() * 55;
      const size = 42 + 60 * rand();
      for (let j = 0; j < 4; j++) {
        const w = size * (.13 + j * .04), a = y + size * j * .17;
        poly(c, '#191a32', x, a, x - w, a + size * .53, x, a + size * .48, x + w, a + size * .53);
      }
    }
    c.restore();
  }
  for (let i = 0; i < 19; i++) box(c, 4 + i * 54, 349, 10, 68, '#17172a');
  box(c, 0, 342, 960, 12, '#121124'); box(c, 0, 342, 960, 2, '#bb7467');
  box(c, 0, 383, 960, 7, '#1c172a');
  for (let i = 0; i < 6; i++) {
    const x = 55 + 170 * i;
    box(c, x - 12, 312, 24, 107, '#211a2a');
    box(c, x - 15, 309, 30, 11, '#100f20', 3);
    lantern(c, x, 290, .88);
  }
  box(c, 0, ground - 11, 960, 137, grad(c, ground - 11, 137, '#ae6e62', '#663c46', '#151429', '#101326'));
  for (let i = 0; i < 21; i++) {
    const x = i * 54 - 60, X = (x - 480) * 1.38 + 480;
    line(c, x, ground - 10, X, 540, '#110e204f', 2.5);
    line(c, x + 2, ground - 10, X + 2, 540, '#ffbd941e');
  }
  for (let i = 0; i < 450; i++) {
    const x = rand() * 960, y = ground - 10 + rand() * 135;
    const l = rand() * 29;
    line(c, x, y, x + (x - 480) * .003 * l, y + l, '#f1a59516', rand() * 2.7);
  }
  for (const y of [436, 485]) {
    line(c, 0, y, 960, y, '#06082288', 3);
    line(c, 0, y + 2, 960, y + 2, '#f6986e3d');
  }
  for (const id of players) {
    c.save(); if (id) { c.translate(960, 0); c.scale(-1, 1); }
    poly(c, '#17132b', 0, 0, 0, 236, 35, 127, 32, 96, 125, 46, 185, 40,
      313, 0, 273, 0, 185, 25, 75, 26, 42, 42, 52, 0);
    for (let j = 0; j < 85; j++) {
      const x = rand() * 315, y = rand() * 88 - x * .21;
      for (let i = 0; i < 16; i++) {
        oval(c, x + rand() * 38 - 19, y + rand() * 30, 2 + rand() * 4, 1 + rand() * 3,
          ['#5e2d52', '#432043', '#883252', '#af475d', '#f07386'][Math.floor(rand() * 5)]);
      }
    }
    line(c, 113, 0, 113, 86, '#15132c', 3);
    lantern(c, 113, 116, 1.52);
    c.restore();
  }
}

function petals(c: Ctx, time: number) {
  for (let i = 0; i < 44; i++) {
    const x = ((i * 439 + time * 52 + Math.sin(time + i) * 29) % 1020) - 30;
    const y = ((i * 141 + time * (34 + i % 12) + 20 * Math.cos(time + i)) % 557) - 22;
    c.save(); c.translate(x, y); c.rotate(time * 2.4 + i);
    oval(c, 0, 0, 3 + i % 3, 1.4, '#ffacb3c3'); c.restore();
  }
}

function samurai(c: Ctx, f: Fighter, other: Fighter, time: number) {
  const id = f.id, color = colors[id], trim = lighter[id], shade = darker[id];
  const face = f.x < other.x ? 1 : -1, airborne = f.y < ground;
  const swing = f.attack > 0, progress = 1 - f.attack / .34;
  const bob = f.guard ? 12 : f.stun ? 8 : swing ? 4 : 1.6 * Math.sin(time * 4);
  const step = airborne ? 6 : Math.sin(f.step * .84) * Math.min(11, Math.abs(f.vx) / 21);
  c.save(); c.translate(f.x, f.y); c.scale(face, 1); c.lineCap = 'round';
  oval(c, 0, ground - f.y + 2, 48 - .1 * (ground - f.y), 7, '#130c1fa1');
  for (const side of [-1, 1]) {
    const hip = 10 * side, knee = (22 + step) * side + 6;
    const foot = (28 + step) * side - 2, y = airborne ? (side === 1 ? -23 : -8) : -3;
    line(c, hip, -49 + bob, knee, y - 21, '#131329', 20);
    line(c, knee, y - 21, foot, y - 5, shade, 14);
    for (let i = 0; i < 3; i++) line(c, foot - 5, y - 7 - 5 * i, foot + 5, y - 7 - 5 * i, color, 2);
    line(c, foot - 4, y, foot + 8, y, '#0c1021', 10);
    line(c, foot - 6, y + 4, foot + 11, y + 4, '#f0b076', 2);
  }
  c.translate(0, bob);
  if (f.stun) c.rotate(-.19);
  const flutter = 5 * Math.sin(time * 8 + id);
  poly(c, shade, 3, -75, -24, -80, -50, -92 + flutter, -87, -80 - flutter, -66, -80,
    -78, -72 - flutter, -48, -78 + flutter, -21, -64);
  poly(c, color, 3, -75, -26, -80, -50, -92 + flutter, -87, -80 - flutter, -48, -87 + flutter);
  poly(c, '#111327', -21, -81, 19, -82, 14, -51, 27, -29, -25, -29, -15, -51);
  box(c, -18, -80, 36, 30, grad(c, -80, 30, color, shade), 5);
  for (let i = 0; i < 4; i++) {
    const y = -73 + i * 5;
    line(c, -14, y, 14, y, '#12162e9c', 2);
    oval(c, -10, y, 1.4, 1.4, '#fbe091');
  }
  box(c, -18, -53, 36, 7, '#ce8946', 2);
  box(c, -3, -53, 8, 7, '#ffeaa9', 1);
  for (const s of [-1, 1]) {
    poly(c, shade, 3 * s, -46, s * 18, -46, s * 29, -25, s * 8, -27);
    for (let i = 0; i < 3; i++) {
      line(c, s * (6 + i), -44 + i * 7, s * (18 + i * 4), -43 + i * 7, color, 2);
    }
  }
  oval(c, 0, -94, 21, 22, '#151829', '#0d0c1a', 2);
  box(c, -6, -101, 27, 10, '#edab74', 4);
  line(c, 6, -99, 13, -97, '#191223', 2.8);
  poly(c, shade, 15, -91, 22, -94, 16, -78, -5, -74, -19, -89);
  c.beginPath(); c.ellipse(-2, -104, 23, 20, 0, Math.PI, tau);
  c.fillStyle = grad(c, -124, 22, color, shade, '#15162d'); c.fill();
  box(c, -27, -106, 56, 6, '#191528', 3);
  line(c, -20, -105, 26, -105, '#fed18f', 2.3);
  poly(c, '#facb78', 8, -107, -9, -132, 10, -117, 28, -132, 14, -107);
  oval(c, 10, -112, 4, 4, '#fff0bd');
  for (let i = 0; i < 3; i++) {
    line(c, -20 - i * 2, -98 + i * 6, -8 - i, -98 + i * 6, shade, 6);
    line(c, -20 - i * 2, -96 + i * 6, -8 - i, -96 + i * 6, color, 2);
  }
  if (f.stun) {
    oval(c, 0, -95, 42, 46, glow(c, 0, -95, 46, '#fff6c89e', '#ffffff00'));
  }
  const phase = Math.min(1, Math.max(0, (progress - .18) / .62));
  const angle = f.guard ? -1.45 : f.stun ? 1.1 : swing ? -2.12 + 2.97 * phase : -.65;
  const handX = f.guard ? 45 : swing ? 24 + 27 * Math.sin(phase * Math.PI) : 29;
  const handY = f.guard ? -40 : swing ? -102 + phase * 57 : -61;
  line(c, -16, -71, handX / 4, handY + 9, '#11152f', 17);
  line(c, handX / 4, handY + 9, handX, handY, shade, 14);
  box(c, -27, -79, 25, 16, color, 4);
  line(c, -25, -76, -6, -76, trim, 2);
  line(c, -24, -67, -6, -67, shade, 3);
  c.save(); c.translate(handX, handY);
  if (swing && phase > .02 && phase < 1) {
    const length = Math.min(1.4, phase * 2.97);
    for (let i = 0; i < 6; i++) {
      c.beginPath(); c.arc(0, 0, 84 - i * 4, angle - length, angle);
      c.strokeStyle = i === 0 ? '#ffffffda' : color + '9b'; c.lineWidth = 4;
      c.stroke();
    }
  }
  c.rotate(angle);
  line(c, -18, 0, 12, 0, '#191b32', 7);
  line(c, 9, -8, 9, 8, '#ffd98a', 4);
  poly(c, '#c4dcff', 12, -3, 75, -4, 92, -9, 84, -2, 68, 2, 12, 3);
  line(c, 13, 1, 74, -1, '#fff', 2);
  oval(c, 0, 0, 6, 7, '#291e28', trim, 1.5);
  c.restore();
  if (f.guard) {
    c.beginPath(); c.arc(1, -65, 65, -1.04, 1.04);
    c.strokeStyle = trim; c.lineWidth = 3; c.stroke();
    c.fillStyle = color + '66'; c.fill();
  }
  c.restore();
}
