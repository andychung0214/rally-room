import { BLUE, RED, LIME, clamp } from './engine';
import type { Factory, Host, Player, Touch } from './engine';

type Pen = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Point = {x: number; y: number};
type Body = Point & {vx: number; vy: number};
const sides = [0, 1] as const;
const colors = [BLUE, RED];
const shades = ['#123b96', '#a40927'];
const names = ['藍方', '紅方'];
const tau = Math.PI * 2;

function disc(c: Pen, x: number, y: number, r: number, paint: Paint, ry = r) {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, tau);
  c.fillStyle = paint;
  c.fill();
}

function ring(c: Pen, x: number, y: number, r: number, color: string, w: number, ry = r) {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, tau);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

function rect(c: Pen, x: number, y: number, w: number, h: number, paint: Paint, radius = 0) {
  c.fillStyle = paint;
  if (!radius) return c.fillRect(x, y, w, h);
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
}

function line(c: Pen, x: number, y: number, u: number, v: number, paint: Paint, w = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = w;
  c.strokeStyle = paint;
  c.stroke();
}

function gradient(g: CanvasGradient, stops: string[]) {
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

function linear(c: Pen, x: number, y: number, u: number, v: number, ...stops: string[]) {
  return gradient(c.createLinearGradient(x, y, u, v), stops);
}

function spot(c: Pen, x: number, y: number, r: number, ...stops: string[]) {
  return gradient(c.createRadialGradient(x, y, 0, x, y, r), stops);
}

function label(c: Pen, x: number, y: number, text: string, size: number, color = '#fff') {
  c.font = 'bold ' + size + 'px system-ui, sans-serif';
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y);
}

// 場地只繪製一次，保留 Full HD 的細節。
function backdrop(render: (c: Pen) => void) {
  let image: HTMLCanvasElement | undefined;
  return (ctx: Pen) => {
    if (!image) {
      image = document.createElement('canvas');
      image.width = 1920;
      image.height = 1080;
      const c = image.getContext('2d')!;
      c.scale(2, 2);
      render(c);
    }
    ctx.drawImage(image, 0, 0, 960, 540);
  };
}

function table(c: Pen) {
  rect(c, 0, 0, 960, 540, '#775539');
  for (let j = 0; j < 30; j++) {
    for (let i = -1; i < 6; i++) {
      const x = i * 170 + (j % 3) * 57;
      rect(c, x, j * 18, 169, 17, 'hsl(30, 42%, ' + (52 + Math.random() * 12) + '%)');
      for (let n = 0; n < 24; n++) {
        rect(c, x + Math.random() * 145, j * 18 + Math.random() * 16, 22, .6, '#582c0a20');
      }
    }
  }
  rect(c, 0, 0, 960, 540, spot(c, 410, 200, 625, '#3f303d66', '#23172296', '#181626cf'));
  c.shadowColor = '#000c';
  c.shadowBlur = 36;
  c.shadowOffsetY = 14;
  rect(c, 41, 25, 878, 496, '#081a2d', 5);
  c.shadowColor = 'transparent';
  rect(c, 41, 22, 878, 496, '#c5dcea', 5);
  rect(c, 43, 24, 874, 492, spot(c, 415, 125, 670, '#1b7994', '#155579', '#102f50'), 3);
  for (let i = 0; i < 59000; i++) {
    rect(c, 44 + 870 * Math.random(), 25 + 489 * Math.random(), 1, .6, '#fff1');
  }
  c.lineWidth = 4;
  c.strokeStyle = '#fffefa';
  c.strokeRect(49, 30, 862, 480);
  line(c, 49, 270, 911, 270, '#e9faff', 2);
  for (const i of sides) {
    rect(c, 44 + 870 * i, 26, 3, 488, colors[i]);
    rect(c, 51 + 839 * i, 32, 19, 476, colors[i] + '24');
  }
  // 網柱和網面投影
  rect(c, 477, 8, 19, 524, linear(c, 477, 0, 496, 0, '#07192ead', '#101c3100'));
  for (let y = 10; y <= 530; y += 4) line(c, 474, y, 483, y, '#bbcbd5', .8);
  for (let x = 474; x <= 483; x += 3) line(c, x, 10, x, 530, '#d0dbdf');
  rect(c, 474, 7, 3, 526, '#fff');
  for (const y of [5, 517]) {
    rect(c, 467, y, 25, 18, '#111b2b', 5);
    rect(c, 469, y + 1, 19, 14, linear(c, 469, 0, 488, 0, '#90a6b5', '#2b4356'), 4);
    disc(c, 478, y + 8, 4, '#c3d3df');
  }
}

function rink(c: Pen) {
  const chrome = linear(c, 0, 0, 0, 540, '#657989', '#15202e', '#6a7983', '#0f1c25');
  rect(c, 0, 0, 960, 540, '#0b141d');
  rect(c, 4, 4, 952, 532, chrome, 36);
  rect(c, 7, 7, 946, 526, '#101f30', 34);
  rect(c, 23, 23, 914, 494, chrome, 24);
  rect(c, 29, 29, 902, 482, spot(c, 480, 191, 598, '#f7fdff', '#d5ebf1', '#a5becc'), 19);
  for (const i of sides) {
    const ink = shades[i] + 'a3';
    c.save();
    c.translate(960 * i, 0);
    c.scale(i ? -1 : 1, 1);
    c.beginPath();
    c.rect(30, 30, 450, 480);
    c.clip();
    rect(c, 30, 30, 450, 480, linear(c, 30, 0, 480, 0, colors[i] + '45', colors[i] + '00'));
    disc(c, 30, 270, 130, colors[i] + '30');
    ring(c, 30, 270, 130, ink, 3);
    ring(c, 30, 270, 122, ink, 1);
    rect(c, 327, 30, 5, 480, ink);
    for (const y of [134, 406]) {
      ring(c, 214, y, 52, ink, 2);
      disc(c, 214, y, 6, ink);
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          line(c, 214 + dx * 51, y + dy * 6, 214 + dx * 61, y + dy * 6, ink, 2);
        }
      }
    }
    c.restore();
  }
  rect(c, 478, 30, 4, 480, '#2c516472');
  ring(c, 480, 270, 89, '#2c516492', 3);
  ring(c, 480, 270, 82, '#2c516472', 1);
  disc(c, 480, 270, 14, '#2c51647a');
  for (let y = 38; y < 510; y += 8) {
    for (let x = 38; x < 928; x += 8) {
      disc(c, x, y + .75, .85, '#ffffffd1');
      disc(c, x, y, .85, '#102c4961');
    }
  }
  for (const i of sides) {
    const paint = colors[i];
    c.save();
    c.translate(960 * i, 0);
    c.scale(i ? -1 : 1, 1);
    rect(c, 1, 144, 30, 252, '#070f18', 6);
    c.shadowBlur = 24;
    c.shadowColor = paint;
    for (const y of [13, 522]) {
      rect(c, 42, y, 410, 5, paint, 2);
      rect(c, 42, y + 1, 410, 1, '#fff');
    }
    rect(c, 10, 146, 6, 248, paint, 3);
    rect(c, 12, 146, 2, 248, '#fff');
    for (const y of [144, 396]) {
      disc(c, 28, y, 9, paint);
      disc(c, 27, y - 1, 6, '#fff');
    }
    c.restore();
  }
}

function bat(c: Pen, body: Body, i: Player) {
  c.save();
  c.translate(body.x, body.y);
  c.scale(i ? -1 : 1, 1);
  c.rotate(clamp(body.vy / -2300, -.24, .24));
  disc(c, 2, 9, 37, '#0a122e64', 58);
  rect(c, -83, -11, 69, 26, '#543021', 7);
  rect(c, -83, -12, 69, 22, linear(c, 0, -12, 0, 10, '#a8682e', '#f3ce95', '#af763c'), 7);
  rect(c, -81, -4, 53, 6, '#2c3444', 2);
  disc(c, 0, 1, 36, '#ffe4b6', 58);
  disc(c, 0, -2, 36, '#172338', 57);
  disc(c, 0, -4, 35, shades[i], 55);
  disc(c, 0, -6, 34, spot(c, -9, -26, 80, colors[i], shades[i]), 54);
  ring(c, 0, -6, 33, colors[i], 1.4, 53);
  for (let y = -48; y <= 36; y += 6) {
    const w = Math.sqrt(1 - ((y + 6) / 47) ** 2) * 28;
    line(c, -w, y, w, y, '#fff2');
  }
  c.restore();
}

function striker(c: Pen, body: Body, i: Player) {
  const {x, y} = body;
  disc(c, x + 2, y + 6, 40, '#10213849');
  disc(c, x, y, 38, shades[i]);
  disc(c, x, y - 3, 37, spot(c, x, y - 24, 58, '#fff', colors[i], shades[i]));
  ring(c, x, y - 3, 33, '#ffffffa6', 1);
  disc(c, x, y - 2, 25, shades[i]);
  disc(c, x, y - 8, 22, linear(c, x, y - 30, x, y + 14, '#fff', colors[i], shades[i]));
  disc(c, x, y - 8, 18, spot(c, x - 6, y - 19, 34, colors[i], shades[i]));
  ring(c, x, y - 8, 18, '#ffffff6c', 1);
}

function movement(host: Host, player: Player, paddle: Body, dt: number, free: boolean) {
  const speed = free ? 660 : 555;
  const [left, right, up, down] = player
    ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    : ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
  const pressed = (k: string) => Number(host.keys.has(k));
  const dx = free ? pressed(right) - pressed(left) : 0;
  const dy = pressed(down) - pressed(up);
  const reach = speed * dt / Math.max(1, Math.hypot(dx, dy));
  const finger = [...host.touches.values()].find(t => t.player === player);
  return finger
    ? {x: free ? finger.x : paddle.x, y: finger.y, velocity: 960}
    : {x: paddle.x + dx * reach, y: paddle.y + dy * reach, velocity: speed};
}

function rally(host: Host, ice: boolean) {
  const drawField = backdrop(ice ? rink : table);
  const win = ice ? 3 : 5;
  const hint = ice ? '在自己的半場拖曳擊球器，先進 3 球獲勝' : '在自己的半場上下拖曳球拍，先得 5 分獲勝';
  const ball: Body = {x: 480, y: 270, vx: 0, vy: 0};
  const paddles: [Body, Body] = [
    {x: ice ? 136 : 86, y: 270, vx: 0, vy: 0},
    {x: ice ? 824 : 874, y: 270, vx: 0, vy: 0},
  ];
  const points = [0, 0];
  const trail: Point[] = [];
  const waves: (Point & {age: number; color: string})[] = [];
  let delay = .6;
  let direction = Math.random() < .5 ? 1 : -1;
  let aiError = 0;
  let aiTimer = 0;
  let aiGoal = {x: 824, y: 270};
  let finished = false;
  let hits = 0;
  host.score(0, 0);
  host.hint(hint);

  function serve() {
    const angle = (.22 + Math.random() * .39) * (Math.random() < .5 ? 1 : -1);
    const speed = ice ? 394 : 432;
    ball.vx = speed * Math.cos(angle) * direction;
    ball.vy = speed * Math.sin(angle);
    aiError = (Math.random() - .5) * 68;
    aiTimer = 0;
    hits = 0;
    host.hint(hint);
    host.sound('click');
  }

  function point(i: Player) {
    points[i]++;
    host.score(points[0], points[1]);
    host.sound('point');
    host.hint(names[i] + '得分！');
    if (points[i] >= win) {
      finished = true;
      host.finish(i);
      return;
    }
    waves.push({x: ball.x, y: ball.y, age: 0, color: colors[i]});
    ball.x = 480;
    ball.y = 270;
    ball.vx = ball.vy = 0;
    trail.length = 0;
    if (ice) {
      paddles[0].x = 136;
      paddles[1].x = 824;
      paddles[0].y = paddles[1].y = 270;
    }
    direction = i ? -1 : 1;
    delay = 1;
  }

  function opponent(dt: number) {
    aiTimer -= dt;
    if (aiTimer <= 0) {
      aiTimer = .09 + Math.random() * .05;
      const {x, y, vx, vy} = ball;
      if (ice) {
        // 預估球穿過防守線的位置，先對準，再向前擊球。
        const intercept = clamp((750 - x) / Math.max(1, vx), 0, .75);
        const approach = vx > 0 && x >= 430 && x < 775;
        const crossing = y + vy * intercept;
        const predicted = crossing > 488 ? 976 - crossing : crossing < 52 ? 104 - crossing : crossing;
        const strike = approach && x > 660 && x < paddles[1].x;
        aiGoal = {
          x: strike ? 680 : 818,
          y: approach ? predicted + vy * .035 + (predicted - 270) * .04 + aiError * 1.4 : 270 + (y - 270) * .38,
        };
      } else {
        aiGoal = {x: 874, y: vx > 0 ? y + vy * .08 + aiError : 270};
      }
    }
    return {...aiGoal, velocity: ice ? 343 : 367};
  }

  function movePaddle(i: Player, dt: number) {
    const b = paddles[i];
    const goal = i && host.ai ? opponent(dt) : movement(host, i, b, dt, ice);
    // 邊框和中線都保留球所需的空隙，避免兩人同時壓向中線時夾住球。
    const dx = ice ? clamp(goal.x, i ? 544 : 114, i ? 846 : 416) - b.x : 0;
    const dy = clamp(goal.y, ice ? 114 : 84, ice ? 426 : 456) - b.y;
    const fraction = Math.min(1, dt * goal.velocity / (Math.hypot(dx, dy) || 1));
    b.vx = dx * fraction / dt;
    b.vy = dy * fraction / dt;
    b.x += dx * fraction;
    b.y += dy * fraction;
  }

  function bounce(i: Player) {
    const p = paddles[i];
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    if (ice) {
      const d = Math.hypot(dx, dy);
      if (d >= 60 || d < .001) return;
      const nx = dx / d;
      const ny = dy / d;
      const inward = (ball.vx - p.vx) * nx + (ball.vy - p.vy) * ny;
      ball.x = p.x + nx * 60;
      ball.y = p.y + ny * 60;
      if (inward >= 0) return;
      ball.vx -= 1.92 * inward * nx;
      ball.vy -= 1.92 * inward * ny;
      const velocity = Math.hypot(ball.vx, ball.vy);
      const scale = clamp(velocity, 342, 1090) / Math.max(velocity, 1);
      ball.vx *= scale;
      ball.vy *= scale;
      if (Math.abs(ball.vx) < 124) ball.vx = i ? -138 : 138;
    } else {
      const sign = i ? -1 : 1;
      if (sign * ball.vx >= 0 || sign * dx < 0 || Math.hypot(dx / 47, dy / 69) > 1) return;
      const speed = Math.min(920, 477 + 43 * hits);
      const angle = clamp(dy * .016 + p.vy * .00038, -1.08, 1.08);
      ball.vx = sign * speed * Math.cos(angle);
      ball.vy = speed * Math.sin(angle);
    }
    hits++;
    if (i === 0 || ice) aiError = (Math.random() - .5) * (hits > 4 ? 150 : 98);
    waves.push({x: ball.x, y: ball.y, age: 0, color: colors[i]});
    host.sound('hit');
  }

  function update(dt: number) {
    if (finished || dt <= 0) return;
    for (let j = waves.length - 1; j >= 0; j--) {
      waves[j].age += dt;
      if (waves[j].age > .3) waves.splice(j, 1);
    }
    for (const i of sides) movePaddle(i, dt);
    if (delay > 0) {
      delay -= dt;
      if (delay <= 0) serve();
      return;
    }
    trail.push({x: ball.x, y: ball.y});
    if (trail.length > 14) trail.shift();
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    for (const i of sides) bounce(i);
    const top = ice ? 52 : 42;
    if (ball.y < top || ball.y > 540 - top) {
      ball.vy = (ball.y < top ? 1 : -1) * Math.abs(ball.vy);
      ball.y = clamp(ball.y, top, 540 - top);
      host.sound('click');
    }
    if (ice) {
      if (Math.hypot(ball.vx, ball.vy) > 334) {
        const drag = Math.exp(-.12 * dt);
        ball.vx *= drag;
        ball.vy *= drag;
      }
      if (Math.abs(ball.vx) < 119) ball.vx = ball.vx < 0 ? -119 : 119;
      if (ball.x < 52 || ball.x > 908) {
        if (Math.abs(ball.y - 270) < 108) {
          if (ball.x < 26 || ball.x > 934) point(ball.x < 480 ? 1 : 0);
          return;
        }
        ball.vx = Math.abs(ball.vx) * (ball.x < 52 ? 1 : -1);
        ball.x = clamp(ball.x, 52, 908);
        // 圓角邊框會將沿邊滑行的球導回場內。
        if (Math.abs(ball.y - 270) > 154 && Math.abs(ball.vy) < 135) {
          ball.vy = (ball.y < 270 ? 1 : -1) * 145;
        }
        host.sound('click');
      }
    } else if (ball.x < 42 || ball.x > 918) {
      point(ball.x < 480 ? 1 : 0);
    }
  }

  function draw(c: Pen) {
    c.save();
    drawField(c);
    for (const i of sides) (ice ? striker : bat)(c, paddles[i], i);
    const {x, y} = ball;
    for (const wave of waves) {
      c.globalAlpha = 1 - wave.age / .3;
      ring(c, wave.x, wave.y, 22 + 125 * wave.age, wave.color, 4);
    }
    trail.forEach((pos, j) => {
      const strength = j / 14;
      c.globalAlpha = strength * .28;
      disc(c, pos.x, pos.y, strength * (ice ? 20 : 11), ice ? '#657d91' : '#ffda93');
    });
    c.globalAlpha = 1;
    if (ice) {
      disc(c, x + 1, y + 4, 23, '#101a3052');
      disc(c, x, y, 22, '#050815');
      disc(c, x, y - 3, 21, linear(c, x - 12, y - 22, x + 10, y + 19, '#506072', '#212633', '#080e18'));
      ring(c, x, y - 3, 17, '#758799', 1.5);
      ring(c, x, y - 3, 9, '#aebfcb', 2);
    } else {
      disc(c, x + 6, y + 13, 12, '#03122760', 9);
      disc(c, x, y, 12, spot(c, x - 4, y - 5, 18, '#fff', '#fffbe8', '#d9b898'));
    }
    c.restore();
  }
  return {update, draw};
}

export const pong: Factory = host => rally(host, false);
export const hockey: Factory = host => rally(host, true);

function stadium(c: Pen) {
  rect(c, 0, 0, 960, 224, linear(c, 0, 0, 0, 224, '#050f20', '#182d46', '#0b1728'));
  for (const y of [28, 96, 163]) {
    rect(c, 0, y, 960, 8, '#314354');
    rect(c, 0, y, 960, 1, '#718896');
    for (let i = 0; i < 2700; i++) {
      const x = Math.random() * 960;
      if (x % 137 < 12) continue;
      const tone = ['#aec2d678', '#3c6990', '#c1204754', '#eed8bc91', '#5b6a78'][i % 5];
      disc(c, x, y + 12 + Math.random() * 47, Math.random() * 1.8, tone);
    }
  }
  rect(c, 0, 180, 960, 38, '#14283d');
  for (let x = 0; x < 960; x += 40) {
    line(c, x, 209, x + 12, 188, '#a8d3ed65', 8);
    line(c, x + 10, 209, x + 22, 188, '#a8d3ed65', 4);
  }
  for (const x of [102, 480, 858]) {
    disc(c, x, 16, 140, spot(c, x, 16, 140, '#d6efff9f', '#b1d9ff18', '#b1d9ff00'));
    c.shadowColor = '#b1d9ff';
    c.shadowBlur = 22;
    for (let j = -5; j <= 5; j++) {
      rect(c, x + j * 13 - 5, 10, 10, 9, '#fbffff', 2);
    }
    c.shadowBlur = 0;
  }
  rect(c, 0, 217, 960, 323, linear(c, 0, 217, 0, 540, '#40864c', '#1e663d', '#082920'));
  for (let j = -5; j < 6; j += 2) {
    c.beginPath();
    c.moveTo(480 + j * 93, 217);
    c.lineTo(480 + (j + 1) * 93, 217);
    c.lineTo(480 + (j + 1) * 295, 540);
    c.lineTo(480 + j * 295, 540);
    c.fillStyle = '#9cb9482d';
    c.fill();
  }
  for (let j = 0; j < 34000; j++) {
    const y = 217 + Math.random() * 323;
    rect(c, Math.random() * 960, y, 2, .3 + (y - 217) * .004, j % 2 ? '#e6ff951f' : '#051f2a30');
  }
  line(c, 0, 245, 960, 245, '#ddeacaba', 3);
  line(c, 0, 302, 960, 302, '#ddeacaba', 4);
  disc(c, 480, 393, 39, '#f7ffdfba', 6);
  // 球門的側網、後網和橫樑
  rect(c, 219, 87, 522, 140, '#04162240');
  for (let j = 0; j <= 36; j++) {
    const u = j / 36;
    line(c, 193 + u * 574, 58, 219 + u * 522, 87, '#fcffff8c');
    line(c, 219 + u * 522, 87, 219 + u * 522, 227, '#ffffff9c');
  }
  for (let j = 0; j <= 11; j++) {
    const y = 87 + (140 * j) / 11;
    line(c, 219, y, 741, y, '#ffffff9c');
    line(c, 193, 58 + 17 * j, 219, y, '#ffffff91');
    line(c, 767, 58 + 17 * j, 741, y, '#ffffff91');
  }
  for (let j = 1; j <= 3; j++) {
    line(c, 193 + 6.5 * j, 58 + 7.25 * j, 767 - 6.5 * j, 58 + 7.25 * j, '#eeeeee98');
    for (const i of sides) {
      const x = i ? 767 - 6.5 * j : 193 + 6.5 * j;
      line(c, x, 58 + 7.25 * j, x, 245 - 4.5 * j, '#ffffff91');
    }
  }
  for (const x of [187, 761]) {
    rect(c, x, 52, 12, 195, linear(c, x, 0, x + 12, 0, '#7b96a6', '#fff', '#e0eaf3'), 3);
  }
  rect(c, 187, 52, 586, 12, linear(c, 0, 52, 0, 64, '#fff', '#fff', '#96abb6'), 3);
  rect(c, 0, 0, 960, 540, spot(c, 480, 225, 526, '#111c2c00', '#111c2c00', '#06142657'));
}

function football(c: Pen, x: number, y: number, r: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r, r);
  disc(c, 0, 0, 1, '#fcfaf0');
  c.clip();
  for (let j = 0; j < 5; j++) {
    c.rotate(tau / 5);
    line(c, 0, -.3, 0, -.8, '#314353', .032);
    c.beginPath();
    c.moveTo(0, -.695);
    c.lineTo(.262, -.86);
    c.lineTo(.193, -1.02);
    c.lineTo(-.193, -1.02);
    c.lineTo(-.262, -.86);
    c.closePath();
    c.fillStyle = '#152035';
    c.fill();
    line(c, .262, -.86, .59, -.78, '#667383', .022);
    line(c, -.262, -.86, -.59, -.78, '#667383', .022);
  }
  c.beginPath();
  for (let j = 0; j < 5; j++) c.lineTo(Math.sin(tau * j / 5) * .36, -Math.cos(tau * j / 5) * .36);
  c.fillStyle = '#121e35';
  c.fill();
  c.rotate(-angle);
  disc(c, 0, 0, 1, spot(c, -.34, -.4, 1.42, '#ffffff70', '#ffffff00', '#00142ac0'));
  c.restore();
}

function keeper(c: Pen, i: Player, x: number, y: number, bend: number, stretch: number) {
  c.save();
  c.translate(x, y);
  c.rotate(bend);
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    const knee = side * (23 - 10 * stretch);
    const foot = side * (28 - 10 * stretch);
    const elbow = side * (35 - 10 * stretch);
    const hand = side * (46 - 34 * stretch);
    line(c, side * 8, 12, knee, 28, '#11202d', 19);
    line(c, knee, 32, foot, 53, shades[i], 12);
    line(c, knee + 1, 36, foot + 1, 51, colors[i], 8);
    line(c, foot, 56, foot + side * 8, 56, '#0c1922', 10);
    line(c, side * 12, -16, elbow, -10 - stretch * 32, shades[i], 13);
    line(c, elbow, -10 - stretch * 32, hand, -25 - 38 * stretch, colors[i], 12);
    disc(c, hand, -25 - 38 * stretch, 8, '#e6edf2', 10);
    disc(c, hand - 6 * side, -22 - 38 * stretch, 4, '#fff');
  }
  rect(c, -18, -24, 36, 43, linear(c, -18, 0, 18, 0, shades[i], colors[i], shades[i]), 9);
  line(c, -16, -14, 16, -14, '#fff9', 3);
  label(c, 0, 1, '1', 19);
  disc(c, 0, -38, 12, '#c58053', 15);
  disc(c, 0, -42, 13, '#25242b', 11);
  disc(c, 0, -36, 11, '#e3a779', 10);
  disc(c, -4, -36, 1.45, '#262128');
  disc(c, 4, -36, 1.45, '#262128');
  c.restore();
}

const controls = [['KeyA', 'KeyS', 'KeyD'], ['ArrowLeft', 'ArrowDown', 'ArrowRight']];
const padText = [['左   A', '中   S', '右   D'], ['左   ←', '中   ↓', '右   →']];

export const penalty: Factory = host => {
  const field = backdrop(stadium);
  const goals = [0, 0];
  const history: [boolean[], boolean[]] = [[], []];
  const choices = [-1, -1];
  let shooter: Player = 0;
  let phase: 'pick' | 'kick' | 'review' | 'over' = 'pick';
  let timer = 0;
  let aiLane = 0;
  const defended = () => choices[0] === choices[1];
  const turn = () => Math.floor((history[0].length + history[1].length) / 2) + 1;

  function ready() {
    phase = 'pick';
    timer = 0;
    choices.fill(-1);
    // 先決定電腦的方向，避免根據玩家的輸入改選。
    aiLane = Math.floor(Math.random() * 3);
    const n = turn();
    host.hint((n <= 3 ? '第 ' + n + ' 輪' : '加賽第 ' + (n - 3) + ' 輪') +
      '　' + names[shooter] + '射門，雙方各選一個方向');
  }
  host.score(0, 0);
  ready();

  function select(i: Player, lane: number) {
    if (phase !== 'pick' || choices[i] !== -1 || lane < 0 || lane > 2) return;
    choices[i] = lane;
    if (choices.includes(-1)) {
      host.sound('click');
      host.hint(names[1 - i] + '請選擇' + (i === shooter ? '撲救' : '射門') + '方向');
      return;
    }
    phase = 'kick';
    timer = 0;
    host.sound('hit');
    host.hint(names[shooter] + '起腳！');
  }

  function update(dt: number) {
    timer += dt;
    if (phase === 'pick' && host.ai && choices[1] < 0 && timer >= .54) select(1, aiLane);
    if (phase === 'kick' && timer >= .58) {
      phase = 'review';
      timer = 0;
      history[shooter].push(!defended());
      if (!defended()) {
        goals[shooter]++;
        host.score(goals[0], goals[1]);
      }
      host.sound(defended() ? 'miss' : 'point');
      host.hint(defended() ? names[1 - shooter] + '成功撲救！' : names[shooter] + '進球！');
    } else if (phase === 'review' && timer >= 1.18) {
      if (shooter === 1 && history[1].length >= 3 && goals[0] !== goals[1]) {
        phase = 'over';
        host.finish(goals[0] > goals[1] ? 0 : 1);
      } else {
        shooter = shooter ? 0 : 1;
        ready();
      }
    }
  }

  function panel(c: Pen, i: Player) {
    const x = i * 480;
    const locked = choices[i] >= 0;
    const reveal = phase !== 'pick';
    const start = Math.max(0, history[0].length - 3);
    const role = shooter === i ? '射門' : '守門';
    const who = i && host.ai ? '電腦' : names[i];
    rect(c, x + 6, 406, 468, 128, '#071420ed', 16);
    label(c, x + 110, 430, who + '  ·  ' + role, 22, colors[i]);
    for (let j = 0; j < 3; j++) {
      const result = history[i][j + start];
      const u = x + 231 + j * 29;
      if (result === undefined) ring(c, u, 429, 8, '#ffffff70', 1.5);
      else if (result) disc(c, u, 429, 8, LIME);
      else {
        line(c, u - 6, 423, u + 6, 435, '#ff7275', 3);
        line(c, u + 6, 423, u - 6, 435, '#ff7275', 3);
      }
    }
    label(c, x + 388, 430, reveal ? '' : locked ? '已鎖定' : '選方向', 20, locked ? LIME : '#fff');
    for (let j = 0; j < 3; j++) {
      const u = x + 18 + j * 151;
      const lit = reveal && choices[i] === j;
      const muted = locked && !lit;
      rect(c, u, 452, 142, 71, lit ? '#fff' : muted ? '#ffffff17' : shades[i], 12);
      if (!lit && !muted) {
        rect(c, u, 452, 142, 67, linear(c, u, 452, u, 519, colors[i], shades[i]), 12);
      }
      const text = i && host.ai ? ['左', '中', '右'][j] : padText[i][j];
      label(c, u + 71, 486, text, 28, lit ? '#102236' : muted ? '#91a3b4' : '#fff');
    }
  }

  function draw(c: Pen) {
    c.save();
    field(c);
    const progress = phase === 'pick' ? 0 : phase === 'kick' ? timer / .58 : 1;
    const jump = Math.sin(progress * Math.PI / 2);
    const dive = progress ? choices[1 - shooter] - 1 : 0;
    const goal = progress ? choices[shooter] - 1 : 0;
    const px = 480 + dive * jump * 147;
    const py = 184 - Math.abs(dive) * jump * 22 + (phase === 'pick' ? 2 * Math.sin(5 * timer) : 0);
    disc(c, px, 243, 50 + 19 * Math.abs(dive) * jump, '#001b2552', 6);
    keeper(c, shooter ? 0 : 1, px, py, dive * jump * 1.17, jump);
    const review = phase === 'review' || phase === 'over';
    const fall = review && !defended() ? clamp(timer * 1.6, 0, 1) : 0;
    const x = 480 + goal * 206 * progress;
    const y = 356 - progress * 216 - Math.sin(progress * Math.PI) * 52 + 76 * fall * fall;
    const radius = 35 - progress * 21;
    disc(c, x + 2, 391 - progress * 150, radius, '#0315236a', radius * .21);
    football(c, x, y, radius, -.13 + progress * 7);
    if (review) {
      rect(c, 374, 298, 212, 56, '#071725e8', 28);
      label(c, 480, 326, defended() ? '成功撲救' : '進球！', 29, LIME);
    }
    for (const i of sides) panel(c, i);
    c.restore();
  }

  function pointer(type: 'down' | 'move' | 'up' | 'cancel', t: Touch) {
    if (type !== 'down' || t.y < 440 || (t.player && host.ai)) return;
    select(t.player, clamp(Math.floor((t.x - 480 * t.player - 14) / 151), 0, 2));
  }

  function key(code: string, down: boolean) {
    if (!down) return;
    for (const i of sides) {
      if (i && host.ai) continue;
      select(i, controls[i].indexOf(code));
    }
  }

  return {update, draw, pointer, key};
};
