import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import { BLUE, RED, LIME, clamp, type Factory, type Host, type Player } from './engine';

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Point = { x: number; y: number };
type Motion = Point & { vx: number; vy: number };
type Rect = [number, number, number, number];
const tau = Math.PI * 2;
const colors = [BLUE, RED];
const other = (p: Player): Player => p === 0 ? 1 : 0;
const point = (x: number, y: number): Point => ({ x, y });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (a: Point, angle: number, d: number) =>
  point(a.x + Math.cos(angle) * d, a.y + Math.sin(angle) * d);
const heading = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const speed = (m: Motion) => Math.hypot(m.vx, m.vy);
const nameOf = (host: Host, p: Player) => p === 0 ? '藍方' : host.ai ? '電腦' : '紅方';

function stops(g: CanvasGradient, ...colors: string[]) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function rect(c: Context, x: number, y: number, w: number, h: number, r: number, color: Paint) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function disc(c: Context, p: Point, r: number, color: Paint) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, tau);
  c.fill();
}

function line(c: Context, a: Point, b: Point, w: number, color: Paint) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}

function label(c: Context, s: string, x: number, y: number, size: number, color: string) {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + size + 'px system-ui, sans-serif';
  c.fillText(s, x, y);
}

// 球桌、球道與棋盤在第一次繪製時建立高解析度快取。
function background(paint: (c: Context) => void) {
  let layer: HTMLCanvasElement | undefined;
  return (c: Context) => {
    if (!layer) {
      layer = document.createElement('canvas');
      layer.width = 1920;
      layer.height = 1080;
      const brush = layer.getContext('2d')!;
      brush.scale(2, 2);
      paint(brush);
    }
    c.drawImage(layer, 0, 0, 960, 540);
  };
}

function grain(c: Context, [x, y, w, h]: Rect, n: number) {
  let seed = 777;
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    c.fillStyle = rnd() > 0.5 ? '#fff9d01a' : '#0000001c';
    c.fillRect(x + w * rnd(), y + h * rnd(), rnd() * 1.7, rnd() * 1.5);
  }
}

function stage(c: Context) {
  rect(c, 0, 0, 960, 540, 0,
    stops(c.createRadialGradient(470, 170, 75, 480, 215, 580), '#4a5046', '#222623', '#111518'));
  for (let i = -225; i < 950; i += 75) {
    line(c, point(i, 0), point(i + 225, 540), 2, '#0003');
    line(c, point(i + 2, 0), point(i + 227, 540), 1.5, '#fff1');
  }
  grain(c, [0, 0, 960, 540], 24000);
}

function sphere(c: Context, p: Point, r: number, color: string, n?: number) {
  const { x, y } = p;
  disc(c, point(x + 2, y + 4), r + 5, stops(
    c.createRadialGradient(x + 2, y + 4, r * .7, x + 2, y + 4, r + 5), '#0009', '#0000'));
  disc(c, p, r, color);
  disc(c, p, r, stops(c.createRadialGradient(x - .32*r, y - .38*r, 0, x, y, r),
    '#fff7', '#fff0', '#0001', '#0008'));
  if (n) {
    disc(c, p, r * .53, '#fff8e9');
    label(c, String(n), x, y, r * .83, '#25272c');
  }
  c.beginPath();
  c.ellipse(x - .4*r, y - .55*r, .29*r, .125*r, -.53, 0, tau);
  c.fillStyle = '#fff9';
  c.fill();
}

function advance(m: Motion, dt: number, friction: number) {
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  const s = speed(m);
  const factor = s > 3 ? Math.max(0, 1 - dt * friction / s) : 0;
  m.vx *= factor;
  m.vy *= factor;
}

function rails(m: Motion, [x, y, w, h]: Rect, r: number, bounce: number) {
  const px = clamp(m.x, x + r, x + w - r);
  const py = clamp(m.y, y + r, y + h - r);
  if ((px - m.x) * m.vx < 0) m.vx *= -bounce;
  if ((py - m.y) * m.vy < 0) m.vy *= -bounce;
  m.x = px;
  m.y = py;
}

function result(host: Host, scores: number[]) {
  host.finish(scores[0] === scores[1] ? 'draw' : scores[0] > scores[1] ? 0 : 1);
}

type Shot = { angle: number; power: number };
function pull(from: Point, to: Point): Shot {
  // 貼近邊線時縮短滿力所需的拖曳距離，讓手指留在畫布內。
  const d = distance(from, to);
  const dx = to.x-from.x, dy = to.y-from.y;
  const reachX = dx ? d*(dx > 0 ? 960-from.x : from.x)/Math.abs(dx) : Infinity;
  const reachY = dy ? d*(dy > 0 ? 540-from.y : from.y)/Math.abs(dy) : Infinity;
  const limit = clamp(Math.min(reachX,reachY)*.89, 60, 190);
  return {angle: heading(to,from), power: clamp(d/limit,0,1)};
}

function aim(c: Context, p: Point, shot: Shot, d: number, tint: string) {
  c.save();
  if (d > 0) {
    const target = offset(p, shot.angle, d);
    c.setLineDash([5, 6]);
    line(c, p, target, 2, '#fffC');
    c.setLineDash([]);
    disc(c, target, 6, '#fffC');
  }
  c.lineWidth = 5;
  c.strokeStyle = '#12232e99';
  c.beginPath();
  c.arc(p.x, p.y, 24, 0, tau);
  c.stroke();
  c.strokeStyle = shot.power > .85 ? LIME : tint;
  c.beginPath();
  c.arc(p.x, p.y, 24, -Math.PI/2, shot.power * tau - Math.PI/2);
  c.stroke();
  c.restore();
}

const poolBounds: Rect = [60, 60, 840, 420];
const pockets = [60, 480, 900].flatMap(x => [60, 480].map(y => point(x, y)));
const ballRadius = 15;
type Ball = Motion & { number: number; sunk: boolean };

function drawTable(c: Context) {
  stage(c);
  rect(c, 14, 20, 932, 518, 42, '#0007');
  rect(c, 15, 14, 930, 518, 40, '#2d1911');
  rect(c, 15, 9, 930, 518, 40, stops(c.createLinearGradient(0, 8, 0, 524),
    '#d49d68', '#784331', '#4f261d', '#844f35', '#512619'));
  for (let i = 0; i < 22; i++) {
    c.beginPath();
    c.roundRect(18+i, 12+i, 924-i*2, 512-i*2, 38-i);
    c.strokeStyle = i === 7 ? '#efd3a588' : i % 2 === 0 ? '#34170f38' : '#ffc27224';
    c.lineWidth = 1;
    c.stroke();
  }
  for (let i = 1; i < 8; i++) {
    if (i !== 4) for (const y of [26, 509]) disc(c, point(60+i*105, y), 3.5, '#f2d8ad');
    if (i < 4) for (const x of [32, 928]) disc(c, point(x, 60+i*105), 3.5, '#f2d8ad');
  }
  rect(c, 38, 37, 884, 466, 24, '#082a26');
  rect(c, 41, 40, 878, 459, 22, '#249878');
  rect(c, 44, 44, 872, 454, 20, '#106950');
  rect(c, ...poolBounds, 9, stops(c.createRadialGradient(458, 220, 30, 480, 280, 462),
    '#169777', '#0f8168', '#0d5e53'));
  rect(c, 60, 60, 840, 14, 3, stops(c.createLinearGradient(0, 60, 0, 74), '#00263066', '#0000'));
  grain(c, poolBounds, 64000);
  line(c, point(270, 60), point(270, 480), 1, '#c2ffe633');
  disc(c, point(655, 270), 4, '#c2ffe66b');
  for (const p of pockets) {
    disc(c, p, 29, '#252421');
    disc(c, p, 26, '#bb9560');
    disc(c, p, 24, stops(c.createLinearGradient(0, p.y-24, 0, p.y+24),
      '#090a0a', '#060a0b', '#343a37'));
  }
}

function computerCue(cue: Ball, balls: Ball[]): Shot {
  const objects = balls.filter(b => b !== cue && !b.sunk);
  function obstructed(a: Point, b: Point, target: Ball) {
    const span = distance(a, b);
    const direction = heading(a, b);
    return objects.some(o => {
      if (o === target) return false;
      const t = clamp((o.x-a.x)*Math.cos(direction) + (o.y-a.y)*Math.sin(direction), 0, span);
      return distance(o, offset(a, direction, t)) < 29;
    });
  }
  let score = -Infinity;
  let best: Shot = {angle: heading(cue, objects[0]), power: .85};
  for (const b of objects) {
    for (const hole of pockets) {
      const target = offset(b, heading(hole, b), ballRadius * 2);
      if (target.x < 75 || target.y < 75 || target.x > 885 || target.y > 465) continue;
      const angle = heading(cue, target);
      const cos = Math.cos(angle - heading(b, hole));
      if (cos < .42 || obstructed(cue, target, b) || obstructed(b, hole, b)) continue;
      const travel = distance(cue, target) + distance(b, hole) / (cos*cos);
      const rating = cos - travel / 1300;
      if (rating > score) {
        best = { angle: angle + (Math.random() - .5) * .024,
          power: clamp(Math.sqrt(2 * 225 * travel + 140000) / 1130, .48, .97) };
        score = rating;
      }
    }
  }
  return best;
}

export const pool: Factory = host => {
  const table = background(drawTable);
  const paint = ['#fffbed', '#ffcc23', '#197be4', '#f13d42', '#9158c6', '#ff7728', '#44c581', '#a41c3a'];
  const balls = [[270,270], [620,270], [647,254], [647,286], [674,238], [674,270],
    [674,302], [705,270]].map(([x,y], number): Ball => ({x, y, number, vx: 0, vy: 0, sunk: false}));
  const cue = balls[0];
  const scores = [0, 0];
  let turn: Player = 0;
  let moving = false, ended = false;
  let shotCount = 0, clock = 0, lastClick = 0;
  let finger: number | undefined;
  let preview: Shot | undefined;
  let flash: { p: Point; t: number }[] = [];

  function ready() {
    clock = 0;
    const bot = turn === 1 && host.ai;
    preview = bot ? computerCue(cue, balls) : undefined;
    host.hint((Math.floor(shotCount/2)+1) + ' / 7　' + nameOf(host, turn) +
      (bot ? '瞄準中' : '擊球・往後拉，放開出桿'));
  }
  function shoot(shot: Shot) {
    cue.vx = Math.cos(shot.angle) * shot.power * 1130;
    cue.vy = Math.sin(shot.angle) * shot.power * 1130;
    moving = true;
    preview = undefined;
    host.sound('hit');
    host.hint(nameOf(host,turn) + '擊球・每顆色球 1 分，先得 4 分獲勝');
  }
  function settle() {
    moving = false;
    shotCount++;
    if (Math.max(...scores) >= 4 || shotCount === 14) {
      ended = true;
      result(host, scores);
      return;
    }
    if (cue.sunk) {
      for (let i = 0; i < 12; i++) {
        cue.x = 270;
        cue.y = 270 + Math.ceil(i/2)*31*(i%2 ? 1 : -1);
        if (balls.every(b => b.sunk || distance(cue, b) > 30)) break;
      }
      cue.sunk = false;
    }
    turn = other(turn);
    ready();
  }
  host.score(0, 0);
  ready();
  return {
    pointer(type, t) {
      if (moving || ended || (turn === 1 && host.ai)) return;
      if (type === 'down' && finger == null) finger = t.id;
      if (t.id !== finger) return;
      preview = pull(point(t.startX, t.startY), t);
      if (type === 'up' || type === 'cancel') {
        finger = undefined;
        if (type === 'up' && preview.power >= .05) shoot(preview);
        preview = undefined;
      }
    },
    update(dt) {
      if (ended) return;
      clock += dt;
      lastClick -= dt;
      for (const f of flash) f.t += dt;
      if (flash.length && flash[0].t > .5) flash = flash.filter(f => f.t < .5);
      if (!moving) {
        if (turn === 1 && host.ai && clock > 1.15 && preview) shoot(preview);
        return;
      }
      for (const b of balls) {
        if (b.sunk) continue;
        advance(b, dt, 220);
        const pocket = pockets.find(p => distance(b, p) < 26);
        if (pocket) {
          b.sunk = true;
          b.vx = b.vy = 0;
          flash.push({ p: pocket, t: 0 });
          if (b !== cue) {
            scores[turn]++;
            host.score(scores[0], scores[1]);
            host.sound('point');
          } else {
            host.sound('miss');
            host.hint('白球落袋，下桿回到發球區');
          }
        } else rails(b, poolBounds, ballRadius, .86);
      }
      for (const a of balls) for (const b of balls) {
        if (b.number <= a.number || a.sunk || b.sunk) continue;
        const d = distance(a, b);
        if (d >= 30 || d === 0) continue;
        const nx = (a.x-b.x)/d, ny = (a.y-b.y)/d;
        const overlap = (30-d)/2;
        a.x += nx * overlap;
        a.y += ny * overlap;
        b.x -= nx * overlap;
        b.y -= ny * overlap;
        const impulse = .977 * ((b.vx-a.vx)*nx + (b.vy-a.vy)*ny);
        if (impulse <= 0) continue;
        a.vx += nx * impulse;
        a.vy += ny * impulse;
        b.vx -= nx * impulse;
        b.vy -= ny * impulse;
        if (impulse > 45 && lastClick <= 0) {
          host.sound('hit');
          lastClick = .07;
        }
      }
      if (!balls.some(b => !b.sunk && speed(b) > 0)) settle();
    },
    draw(c) {
      table(c);
      for (const {p,t} of flash) {
        c.save();
        c.globalAlpha = Math.max(0, 1-t*2);
        for (let i = 0; i < 12; i++) disc(c, offset(p, tau*i/12, 25+t*100), 3, '#ffec9a');
        c.restore();
      }
      if (!moving && !ended && !cue.sunk) {
        const { angle, power } = preview ?? { angle: heading(cue, balls.find(b => !b.sunk && b !== cue)!), power: 0 };
        if (preview) {
          let d = 16;
          for (; d < 930; d += 3) {
            const p = offset(cue, angle, d);
            if (p.x < 75 || p.x > 885 || p.y < 75 || p.y > 465 ||
              balls.some(b => !b.sunk && b !== cue && distance(b, p) < 30)) break;
          }
          aim(c, cue, preview, d, colors[turn]);
          disc(c, offset(cue, angle, d), 15, '#ffffff44');
        }
        c.save();
        c.translate(cue.x, cue.y);
        c.rotate(angle);
        c.translate(-26 - 66*power, 0);
        rect(c, -350, -2, 350, 13, 4, '#0003');
        rect(c, -350, -6, 350, 12, 4, stops(c.createLinearGradient(0, -6, 0, 6), '#ad7636', '#ffe4b2', '#825423'));
        rect(c, -350, -7, 130, 14, 4, '#10222c');
        rect(c, -236, -7, 16, 14, 1, colors[turn]);
        rect(c, -15, -6, 14, 12, 1, '#f8efe2');
        rect(c, -4, -6, 5, 12, 1, colors[turn]);
        c.restore();
      }
      for (const b of balls) if (!b.sunk) sphere(c, b, ballRadius, paint[b.number], b.number);
    }
  };
};

type Course = { start: Point; cup: Point; walls: Rect[]; sand: Rect[]; path: Point[] };
const fairway: Rect = [54, 65, 852, 410];
const courses: Course[] = [
  {
    start: point(136, 292), cup: point(800, 222), path: [],
    walls: [[460,65,42,125], [460,329,42,146]],
    sand: [[292,147,100,44], [687,383,106,57]]
  },
  {
    start: point(132, 194), cup: point(786, 159), path: [point(394,385), point(552,385)],
    walls: [[440,65,49,240], [658,298,248,40]],
    sand: [[275,135,77,35], [790,406,86,38]]
  },
  {
    start: point(119, 355), cup: point(814, 157), path: [point(270,137), point(420,154), point(549,392), point(695,401)],
    walls: [[330,225,40,250], [573,65,40,245]],
    sand: [[170,147,60,39], [775,321,74,42]]
  }
];

function drawCourse(c: Context, course: Course) {
  rect(c, 0, 0, 960, 540, 0, stops(c.createLinearGradient(0,0,900,520), '#126e78','#153b4a'));
  for (let i = 0; i < 450; i++) {
    const x = i*151.21%960, y = i*83.78%540;
    rect(c,x,y,6+i%33,1.7,1,'#cefbe83a');
  }
  rect(c, 29,48,902,465,39,'#081d20aa');
  rect(c, 35,48,890,454,37,'#553a27');
  rect(c, 35,46,890,448,37,'#d0985f');
  rect(c, 38,49,884,442,35,'#f2ce94');
  rect(c, 41,52,878,436,32,'#ab7846');
  rect(c, 52,63,856,414,21,'#5a402b');
  c.save();
  c.beginPath();
  c.roundRect(...fairway,18);
  c.clip();
  rect(c,...fairway,0,stops(c.createRadialGradient(390,225,0,426,265,500),'#88bc51','#609e41','#38753e'));
  for (let i = -90; i < 950; i += 115) {
    line(c,point(i,50),point(i+245,490),50,'#dbffb011');
  }
  const {cup, start} = course;
  disc(c, cup, 88, '#103e2133');
  disc(c, cup, 85, '#a5cc66bb');
  disc(c, cup, 60, '#b4de7c44');
  disc(c, start, 40, '#183d2733');
  disc(c, start, 38, '#b3db7666');
  for (const [x,y,w,h] of course.sand) {
    for (const [offset, tint] of [[-3,'#285f36'],[0,'#caaa68'],[5,'#f3da96']] as const) {
      c.beginPath();
      c.ellipse(x,y+offset/2,w-offset,h-offset,.18,0,tau);
      c.fillStyle = tint;
      c.fill();
    }
    for (let row = -2; row < 3; row++) {
      const y0 = y + row*h*.27;
      line(c, point(x-w*.55,y0-6), point(x+w*.55,y0+6), 2, '#bb873832');
    }
  }
  grain(c,fairway,54000);
  for (const [x,y,w,h] of course.walls) {
    rect(c,x+4,y+6,w+4,h+4,10,'#0f282e4a');
    rect(c,x,y,w,h,7,'#543821');
    rect(c,x,y-4,w,h,7,'#cf8745');
    rect(c,x+2,y-5,w-4,h-4,6,'#f6d99c');
    rect(c,x+5,y-2,w-10,h-10,4,'#cf9e61');
    for (let j = 20; j < Math.max(w,h); j+=41) {
      const a = point(x+(w<h?w*.5:j), y+(w<h?j:h*.5)-4);
      disc(c,a,4,'#79512d');
      disc(c,point(a.x,a.y+1),3,'#9c7c52');
    }
  }
  for (let i=0; i<7; i++) {
    c.strokeStyle = '#163f2811';
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(54+i*1.5,65+i*1.5,852-i*3,410-i*3,18);
    c.stroke();
  }
  c.restore();
  for (let i = 0; i < 32; i++) {
    const center = point(i%2 ? 13 + i%4*6 : 940+i%3*8, (i*73)%567);
    disc(c, point(center.x+5,center.y+9),28,'#051b2266');
    for (let k = 0; k < 9; k++) {
      const b = offset(center,k*2.47,18-k);
      disc(c,b,13,stops(c.createRadialGradient(b.x-4,b.y-4,0,b.x,b.y,13),'#7ca94a','#205138'));
    }
  }
  disc(c,cup,16,'#e4f0bf');
  disc(c,cup,14,'#102015');
  disc(c,point(cup.x,cup.y+3),10,'#243b2b');
}

function bunker(p: Point, course: Course) {
  return course.sand.some(([x,y,w,h]) => {
    const dx = p.x-x, dy = p.y-y;
    return ((dx*.984+dy*.179)/w)**2 + ((dy*.984-dx*.179)/h)**2 < 1;
  });
}

function swing(m: Motion, shot: Shot) {
  m.vx = 560 * shot.power * Math.cos(shot.angle);
  m.vy = 560 * shot.power * Math.sin(shot.angle);
}

function roll(m: Motion, dt: number, course: Course) {
  advance(m, dt, bunker(m, course) ? 610 : 165);
  rails(m,fairway,11,.78);
  for (const [x,y,w,h] of course.walls) {
    const dx = m.x-clamp(m.x,x,x+w), dy = m.y-clamp(m.y,y,y+h);
    const d = Math.hypot(dx,dy);
    if (d >= 11 || !d) continue;
    m.x += dx*(11-d)/d;
    m.y += dy*(11-d)/d;
    const f = (dx*m.vx + dy*m.vy)/(d*d);
    if (f < 0) {
      m.vx -= 1.78*f*dx;
      m.vy -= 1.78*f*dy;
    }
  }
  return distance(m, course.cup) < 15 && speed(m) < 180;
}

function golfBot(m: Motion, course: Course) {
  const waypoints = [...course.path, course.cup].reverse();
  const target = waypoints.find(p => {
    const d = distance(m,p);
    const a = heading(m,p);
    for (let i = 12; i < d; i+=10) {
      const s = offset(m,a,i);
      if (course.walls.some(([x,y,w,h]) => s.x > x-14 && s.x < x+w+14 && s.y > y-14 && s.y < y+h+14)) return false;
    }
    return true;
  }) ?? course.cup;
  const angle = heading(m,target);
  const power = Math.sqrt(330 * (distance(m,target) + (target === course.cup ? 18 : 0))) / 560;
  let best = {angle, power};
  let score = Infinity;
  for (const delta of [0,.1,-.1,.21,-.21,.4,-.4]) {
    for (let n = 0; n < 6; n++) {
      const shot = {angle: angle + delta, power: Math.min(1, power+n*.085)};
      const test = {...m};
      swing(test, shot);
      let sunk = false;
      while (speed(test) && !sunk) sunk = roll(test,1/120,course);
      const next = sunk ? -1 : distance(test, target);
      if (next < score) {
        score = next;
        best = shot;
      }
    }
  }
  return {angle: best.angle + (Math.random()-.5)*.095, power: Math.min(1,best.power*(.97+.06*Math.random()))};
}

export const golf: Factory = host => {
  let hole = 0;
  let course = courses[hole];
  let ground = background(c => drawCourse(c,course));
  const pair = () => [0,1].map(() => ({...course.start, vx: 0, vy: 0, strokes: 0, sunk: false}));
  let balls = pair();
  let turn: Player = 0;
  const scores = [0,0];
  let finger: number | undefined;
  let preview: Shot | undefined;
  let time = 0, delay = 0, change = 0;
  let ended = false, moving = false;
  const title = () => '第 ' + (hole+1) + ' 洞　';
  function ready() {
    const bot = host.ai && turn === 1;
    delay = 1.1;
    preview = bot ? golfBot(balls[turn],course) : undefined;
    host.hint(title() + nameOf(host, turn) + ' 第 ' + (balls[turn].strokes+1) + ' 桿' +
      (bot ? '・瞄準中' : '・往後拉，放開推桿'));
  }
  function hit(shot: Shot) {
    const m = balls[turn];
    swing(m,shot);
    m.strokes++;
    moving = true;
    preview = undefined;
    host.sound('hit');
  }
  function settle() {
    moving = false;
    const done = (p: Player) => balls[p].sunk || balls[p].strokes >= 4;
    if (!done(other(turn))) turn = other(turn);
    if (!done(turn)) {
      ready();
      return;
    }
    const metrics = balls.map(b => b.sunk ? b.strokes : 5 + Math.round(distance(b,course.cup)));
    const winner = metrics[0] === metrics[1] ? undefined : metrics[0] < metrics[1] ? 0 : 1;
    if (winner !== undefined) scores[winner]++;
    host.score(scores[0],scores[1]);
    host.hint(title() + (winner === undefined ? '平手' : nameOf(host,winner) + '拿下這一洞'));
    change = 1.65;
  }
  host.score(0,0);
  ready();
  return {
    pointer(type,t) {
      if (ended || moving || change > 0 || (turn === 1 && host.ai)) return;
      if (type === 'down' && finger == null) finger = t.id;
      if (t.id !== finger) return;
      preview = pull(point(t.startX,t.startY),t);
      if (type === 'up' || type === 'cancel') {
        finger = undefined;
        if (type === 'up' && preview.power >= .04) hit(preview);
        preview = undefined;
      }
    },
    update(dt) {
      if (ended) return;
      time += dt;
      if (change > 0) {
        change -= dt;
        if (change <= 0) {
          if (hole === courses.length-1) {
            ended = true;
            result(host,scores);
          } else {
            course = courses[++hole];
            ground = background(c => drawCourse(c,course));
            balls = pair();
            turn = hole%2 ? 1 : 0;
            ready();
          }
        }
        return;
      }
      if (!moving) {
        delay -= dt;
        if (turn === 1 && host.ai && preview && delay < 0) hit(preview);
        return;
      }
      const m = balls[turn];
      const before = speed(m);
      if (roll(m,dt,course)) {
        m.sunk = true;
        m.vx = m.vy = 0;
        host.sound('point');
        settle();
      } else if (speed(m) === 0) settle();
      else if (speed(m) < before-16) host.sound('click');
    },
    draw(c) {
      ground(c);
      const holePos = course.cup;
      const flagTop = point(holePos.x, holePos.y-75);
      line(c,holePos,offset(holePos,-.47,60),4,'#1a392550');
      line(c,holePos,flagTop,3,'#fff9df');
      c.beginPath();
      c.moveTo(flagTop.x,flagTop.y);
      c.lineTo(flagTop.x+41,flagTop.y+13+3*Math.sin(time*4));
      c.lineTo(flagTop.x,flagTop.y+29);
      c.fillStyle = '#f24440';
      c.fill();
      label(c,String(hole+1),flagTop.x+11,flagTop.y+14,15,'#fff');
      for (const p of [other(turn),turn]) {
        const b = balls[p];
        if (b.sunk) continue;
        if (p === turn && !moving && change <= 0 && !ended) {
          disc(c,b,21+Math.sin(4*time)*2,'#fff6');
          disc(c,b,17,colors[p]);
          c.save();
          c.translate(b.x,b.y);
          c.rotate(preview?.angle ?? heading(b,course.cup));
          c.translate(-31-(preview?.power ?? 0)*47,0);
          rect(c,-7,-12,14,38,5,'#19382e66');
          rect(c,-11,-18,14,36,5,'#24333b');
          rect(c,-10,-17,12,34,4,stops(c.createLinearGradient(-10,0,3,0),'#687e88','#f7faf0','#83949b'));
          rect(c,-7,-14,3,28,1,'#2b393f');
          line(c,point(-3,0),point(-31,75),5,'#435966');
          line(c,point(-4,0),point(-32,75),2,'#e5f1e9');
          line(c,point(-25,58),point(-38,94),8,'#192b32');
          line(c,point(-25,58),point(-27,64),8,colors[p]);
          c.restore();
          if (preview) {
            const test = {...b};
            swing(test,preview);
            c.save();
            c.globalAlpha = .83;
            for (let j = 0; j < 330; j++) {
              const sunk = roll(test,1/120,course);
              if (j%7 === 0) disc(c,test,2.5,'white');
              if (sunk || !speed(test)) break;
            }
            c.beginPath();
            c.arc(test.x,test.y,11,0,tau);
            c.lineWidth = 2;
            c.strokeStyle = '#fff';
            c.stroke();
            c.restore();
            aim(c,b,preview,0,colors[p]);
          }
        }
        sphere(c,b,11,colors[p]);
      }
      for (const p of [0,1]) {
        const b = balls[p];
        const x = p ? 711 : 249;
        rect(c,x-90,8,180,32,16,'#051a25bf');
        disc(c,point(x-68,24),7,colors[p]);
        for (let j=0; j<4; j++) disc(c,point(x-39+j*23,24),6,j < b.strokes ? '#fff' : '#fff4');
        if (b.sunk) label(c,'✓',x+62,23,19,LIME);
      }
      label(c,'HOLE   0'+(hole+1)+'  /  03',480,25,17,'#fff');
    }
  };
};

const files = 'abcdefgh';
const side = 61, boardX = 236, boardY = 26;
const material: Record<PieceSymbol,number> = {p:1,n:3,b:3,r:5,q:9,k:0};
const promotions: PieceSymbol[] = ['q','r','b','n'];

function squareAt(t: Point): Square | undefined {
  const file = Math.floor((t.x-boardX)/side);
  const rank = 8-Math.floor((t.y-boardY)/side);
  return file >= 0 && file < 8 && rank > 0 && rank <= 8 ? (files[file]+rank) as Square : undefined;
}

function center(sq: Square) {
  return point(boardX + side*(files.indexOf(sq[0])+.5),boardY + side*(8.5-Number(sq[1])));
}

function chessBoard(c: Context) {
  stage(c);
  rect(c,213,9,534,535,12,'#0006');
  rect(c,215,5,530,530,11,stops(c.createLinearGradient(0,0,120,520),
    '#c79d6c','#5c3923','#8f6440','#57301e'));
  rect(c,218,8,524,524,9,'#38271d');
  rect(c,233,23,494,494,3,'#c9aa78');
  for (let i = 0; i < 8; i++) {
    const x = boardX + (i+.5)*side, y = boardY + (i+.5)*side;
    for (const ty of [16,524]) label(c, files[i], x, ty, 12, '#fbe5bf');
    for (const tx of [225,735]) label(c, String(8-i), tx, y, 12, '#fbe5bf');
    for (let j = 0; j < 8; j++) {
      const left = boardX + j*side, top = boardY + i*side;
      const wood = c.createLinearGradient(left,top,left+40,top+62);
      rect(c,left,top,side,side,0,(i+j)%2 ? stops(wood,'#8f6245','#80563f') : stops(wood,'#f3dfb6','#e4c79e'));
      for (let k = 0; k < 20; k++) {
        const y0 = top+1+k*3;
        const len = (k*31+i*27+j*19)%60;
        const x0 = left+(side-len)*(k%5)/4;
        line(c,point(x0,y0),point(x0+len,y0+1.3),.87,k%2 ? '#3b170e1a' : '#fff7ba24');
      }
    }
  }
  grain(c,[boardX,boardY,side*8,side*8],15000);
}

const shapes: Record<PieceSymbol,string> = {
  p:'M-15 17Q-14 9 -8 7L-5 -2C-15 -9 -10 -21 0 -21C10 -21 15 -9 5 -2L8 7Q14 9 15 17Z',
  n:'M-16 17Q-15 5 -3 1L-3 -5L-14 2L-20 -5L-10 -18L-11 -25L-4 -21Q17 -20 15 5L18 17Z',
  r:'M-16 17L-12 10L-10 -5L-16 -11V-21H-9V-15H-4V-21H4V-15H9V-21H16V-11L10 -5L12 10L16 17Z',
  b:'M-17 17Q-15 11 -8 8L-6 2Q-20 -8 0 -23L4 -19L-3 -8L0 -5L8 -15Q17 -4 6 2L8 8Q15 11 17 17Z',
  q:'M-17 17L-11 7L-20 -15L-9 -7L-11 -20L-4 -9L0 -23L4 -9L11 -20L9 -7L20 -15L11 7L17 17Z',
  k:'M-17 17L-11 7C-28 -11 -9 -17 -2 -7V-16H-8V-20H-2V-25H2V-20H8V-16H2V-7C9 -17 28 -11 11 7L17 17Z'
};

function carve(c: Context, type: PieceSymbol, light: boolean, p: Point, scale = 1) {
  const edge = light ? '#50331f' : '#fceac3';
  const trim = light ? '#947658' : '#849198';
  c.save();
  c.translate(p.x,p.y);
  c.scale(scale,scale);
  c.beginPath();
  c.ellipse(1,22,22,5,0,0,tau);
  c.fillStyle = '#28160555';
  c.fill();
  const finish = c.createLinearGradient(-18,1,18,-4);
  if (light) stops(finish,'#c8ad86','#fffdf5','#fff8e9','#dfc89e','#ae9069');
  else stops(finish,'#12161e','#4d5964','#232a34','#12151c','#080a0e');
  const path = new Path2D(shapes[type]);
  c.fillStyle = finish;
  c.fill(path);
  c.lineJoin = 'round';
  c.lineWidth = 1.65;
  c.strokeStyle = edge;
  c.stroke(path);
  if (type === 'n') {
    disc(c,point(-6,-13),2.1,edge);
    const mane = new Path2D('M-1 -17Q12 -13 10 5');
    c.strokeStyle = trim;
    c.stroke(mane);
  } else if (type === 'q') {
    for (const [x,y] of [[-19,-15],[-11,-20],[0,-23],[11,-20],[19,-15]]) {
      disc(c,point(x,y),3.2,edge);
      disc(c,point(x,y),2.1,finish);
    }
  } else if (type === 'b') {
    disc(c,point(0,-22),4,edge);
    disc(c,point(0,-22),2.8,finish);
  }
  if (type !== 'n') {
    const width = type === 'p' ? 7 : type === 'b' ? 9 : 12;
    const y = type === 'p' ? -1 : type === 'r' ? -5 : 5;
    rect(c,-width-1,y-2,width*2+2,4,2,trim);
    rect(c,-width,y-1,width*2,2,1,finish);
  }
  rect(c,-19,14,38,8,3,edge);
  rect(c,-17.5,15,35,5.5,2,finish);
  line(c,point(-15,18),point(15,18),1,trim);
  c.restore();
}

function chooseChessMove(game: Chess) {
  const moves = game.moves({verbose:true});
  let best = moves[0], bestScore = -Infinity;
  for (const move of moves) {
    if (move.san.endsWith('#')) return move;
    const next = new Chess(move.after);
    let reward = move.captured ? material[move.captured] : 0;
    if (move.promotion) reward += material[move.promotion]-1;
    if (move.isKingsideCastle() || move.isQueensideCastle()) reward += .65;
    if (next.inCheck()) reward += .23;
    if (move.piece === 'p' || move.piece === 'n') reward += .12;
    const strength = material[move.promotion ?? move.piece];
    if (next.isAttacked(move.to,'w')) {
      const attackers = next.attackers(move.to,'w').map(s => material[next.get(s)!.type]);
      const repay = next.isAttacked(move.to,'b') ? Math.min(...attackers) : 0;
      reward -= Math.max(0,strength - repay*.92);
    }
    reward -= distance(center(move.to),point(480,270)) / 580;
    reward += Math.random()*.33;
    if (reward > bestScore) {
      bestScore = reward;
      best = move;
    }
  }
  return best;
}

export const chess: Factory = host => {
  const game = new Chess();
  const backdrop = background(chessBoard);
  const taken: PieceSymbol[][] = [[],[]];
  const scores = [0,0];
  let turn: Player = 0;
  let previous: Move | undefined;
  let selected: Square | undefined;
  let choices: Move[] = [], pending: Move[] = [];
  let drag: (Point & {id: number; held: boolean}) | undefined;
  let wait = 0, ended = false;
  const sideName = () => turn === 0 ? '白方' : host.ai ? '電腦（黑方）' : '黑方';

  function prompt() {
    host.hint((game.inCheck() ? '將軍！' : '') + sideName() +
      (host.ai && turn === 1 ? '思考中' : '行棋・點選棋子與落點，或拖曳移動'));
  }
  function play(move: Move) {
    previous = game.move(move);
    selected = undefined;
    choices = [];
    pending = [];
    if (move.captured) {
      taken[turn].push(move.captured);
      scores[turn] += material[move.captured];
      host.score(scores[0],scores[1]);
    }
    host.sound(move.captured ? 'hit' : 'click');
    if (game.isCheckmate() || game.isDraw()) {
      ended = true;
      const mate = game.isCheckmate();
      host.hint(mate ? sideName() + '將死對手' : '和棋');
      host.finish(mate ? turn : 'draw');
      return;
    }
    turn = other(turn);
    wait = .85;
    prompt();
  }

  host.score(0,0);
  prompt();
  return {
    update(dt) {
      if (!ended && host.ai && turn === 1) {
        wait -= dt;
        if (wait <= 0) play(chooseChessMove(game));
      }
    },
    pointer(type,t) {
      if (ended || (host.ai && turn === 1)) return;
      const sq = squareAt(t);
      if (pending.length) {
        if (type === 'down' && t.y >= 230 && t.y <= 320 && t.x >= 280 && t.x < 680) {
          const symbol = promotions[Math.floor((t.x-280)/100)];
          play(pending.find(m => m.promotion === symbol)!);
        }
        return;
      }
      if (type === 'down' && !drag) {
        drag = {x:t.x,y:t.y,id:t.id,held:false};
        if (sq && game.get(sq)?.color === game.turn()) {
          selected = sq;
          choices = game.moves({square:sq,verbose:true});
          drag.held = true;
          host.sound('click');
        }
        return;
      }
      if (drag?.id !== t.id) return;
      if (type === 'move') {
        drag.x = t.x;
        drag.y = t.y;
        return;
      }
      drag = undefined;
      if (type === 'cancel' || selected === sq) return;
      const legal = choices.filter(m => m.to === sq);
      if (legal.length > 1) {
        pending = legal;
        host.hint(sideName()+'兵升變・請選擇新棋子');
      } else if (legal.length === 1) play(legal[0]);
      else {
        selected = undefined;
        choices = [];
      }
    },
    draw(c) {
      backdrop(c);
      for (const p of [0,1]) {
        const x = p === 0 ? 108 : 852;
        const active = turn === p;
        rect(c,x-83,105,166,330,18,'#13181ec2');
        if (active) rect(c,x-54,105,108,5,2,colors[p]);
        carve(c,'k',p===0,point(x,163),1.25);
        label(c,p === 0 ? '白 方' : host.ai ? '電 腦' : '黑 方',x,219,21,active ? colors[p] : '#dad8cd');
        line(c,point(x-60,248),point(x+60,248),1,'#fff3');
        label(c,'吃子分值  '+scores[p],x,272,16,'#ded9cd');
        taken[p].forEach((piece,i) => carve(c,piece,p===1,point(x-56+i%5*28,312+Math.floor(i/5)*36),.58));
        if (previous && p !== turn) label(c,previous.san,x,412,19,'#f2dfba');
      }
      function shade(s: Square, tint: string) {
        const pos = center(s);
        rect(c,pos.x-side/2,pos.y-side/2,side,side,0,tint);
      }
      if (previous) {
        shade(previous.from,'#fff36266');
        shade(previous.to,'#fff36288');
      }
      if (selected) shade(selected,colors[turn]+'c0');
      for (const m of choices) {
        if (m.captured) shade(m.to,'#f85342a6');
        else disc(c,center(m.to),8,'#183d32a6');
      }
      const checked = game.inCheck();
      for (const row of game.board()) for (const piece of row) {
        if (!piece) continue;
        if (piece.type === 'k' && piece.color === game.turn() && checked) shade(piece.square,'#ff392fc4');
        if (drag?.held && selected === piece.square) continue;
        carve(c,piece.type,piece.color === 'w',center(piece.square));
      }
      if (drag?.held && selected) carve(c,game.get(selected)!.type,turn === 0,drag,1.09);
      if (pending.length) {
        rect(c,0,0,960,540,0,'#0008');
        rect(c,265,178,430,159,16,'#1e262b');
        label(c,'選擇升變棋子',480,205,20,'#f9f2d7');
        promotions.forEach((piece,i) => {
          rect(c,284+i*100,230,92,90,9,'#dec8a1');
          carve(c,piece,turn === 0,point(330+i*100,275),1.35);
        });
      }
    }
  };
};
