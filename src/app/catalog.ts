import type { Factory } from './games/engine';
import { hockey, penalty, pong } from './games/sports';
import { snake, racing, tic } from './games/arcade';
import { spinner, sumo, sword } from './games/action';
import { pool, chess, golf } from './games/tabletop';

export const ids = ['hockey','racing','pool','spinner','penalty','snake','sumo','sword','golf','chess','tic','pong'] as const;
export type Id = typeof ids[number];
export const categories = ['全部','運動','動作','益智','收藏'] as const;
export type Category = typeof categories[number];
export interface Entry {
  title: string;
  en: string;
  category: Exclude<Category, '全部'|'收藏'>;
  factory: Factory;
  goal: string;
  controls: string;
  keyboard: string;
}
const move = '玩家 1 用 WASD 移動、空白鍵出招。玩家 2 用方向鍵移動、Enter 出招。';
const pull = '在場上往擊球的反方向拖曳，拉得越遠力道越強，放開擊球。';
export const catalog: Record<Id,Entry> = {
  pong: {
    title: '桌球', en: 'Ping Pong', category: '運動', factory: pong,
    goal: '掌握反擊角度，搶先拿下 5 分！',
    controls: '在各自半場上下拖曳球拍。用球拍邊緣回擊，能讓球路更刁鑽。',
    keyboard: '玩家 1 按 W／S，玩家 2 按 ↑／↓。'
  },
  hockey: {
    title: '空氣曲棍球', en: 'Air Hockey', category: '運動', factory: hockey,
    goal: '把球打進對方球門，先得 3 分獲勝！',
    controls: '在自己的半場拖曳擊球器，利用邊牆反彈攻破對手的防線。',
    keyboard: '玩家 1 用 WASD，玩家 2 用方向鍵。'
  },
  racing: {
    title: '賽車', en: 'Racing', category: '動作', factory: racing,
    goal: '閃避車流，搶先衝過 1,000 公尺終點線！',
    controls: '車輛自動前進。在自己的半場左右拖曳轉向，向上滑動加速。',
    keyboard: '玩家 1 按 A／D 轉向、空白鍵加速。玩家 2 按 ←／→ 轉向、Enter 加速。'
  },
  pool: {
    title: '撞球', en: 'Pool', category: '運動', factory: pool,
    goal: '每顆色球 1 分，先得 4 分或各打 7 桿後高分者勝。',
    controls: pull + '輪流出桿，白球落袋後重置。', keyboard: ''
  },
  spinner: {
    title: '陀螺對戰', en: 'Spinner Battle', category: '動作', factory: spinner,
    goal: '撞擊對手，25 秒內守住更多能量！',
    controls: '在各自半場拖曳移動。點按外側圓鈕或用第二指輕點，衝刺撞擊對手。', keyboard: move
  },
  penalty: {
    title: '足球十二碼', en: 'Penalty Shootout', category: '運動', factory: penalty,
    goal: '各踢 3 球，進球多者獲勝，平手加賽。',
    controls: '射手與守門員各自點選左、中、右。守門員猜中方向就能撲救。',
    keyboard: '玩家 1 按 A／S／D，玩家 2 按 ←／↓／→。'
  },
  snake: {
    title: '貪食蛇', en: 'Snake', category: '動作', factory: snake,
    goal: '搶先得到 7 分，或在 60 秒結束時領先！',
    controls: '在各自半場滑動轉向。吃到光果得 1 分，對手單獨撞牆或撞蛇得 2 分。',
    keyboard: '玩家 1 用 WASD，玩家 2 用方向鍵。'
  },
  sumo: {
    title: '相撲', en: 'Sumo', category: '動作', factory: sumo,
    goal: '把對手推出漸漸縮小的圓圈，先得 2 分獲勝！',
    controls: '在各自半場拖曳移動，點按外側圓鈕或用第二指輕點衝撞。', keyboard: move
  },
  sword: {
    title: '劍術對決', en: 'Sword Duel', category: '動作', factory: sword,
    goal: '先命中 3 次，或在 40 秒結束時領先！',
    controls: '左右拖曳移動，往上跳躍、往下格擋。點按外側圓鈕或用第二指輕點斬擊。', keyboard: move
  },
  golf: {
    title: '迷你高爾夫', en: 'Mini Golf', category: '運動', factory: golf,
    goal: '共 3 洞，每洞桿數少者得 1 分。',
    controls: pull + '每洞輪流最多 4 桿，皆未進洞就比誰離洞口近。', keyboard: ''
  },
  chess: {
    title: '西洋棋', en: 'Chess', category: '益智', factory: chess,
    goal: '白方先行，將死對方的國王就獲勝。',
    controls: '點選棋子再點落點，或直接拖曳。分數顯示吃子價值，勝負依棋局判定。', keyboard: ''
  },
  tic: {
    title: '井字遊戲', en: 'Tic-Tac-Toe', category: '益智', factory: tic,
    goal: '搶先讓三個記號連成一線！',
    controls: '藍方先手。輪流點選空格，橫、直、斜線皆可，滿盤無連線為平手。',
    keyboard: '玩家 1 用 WASD 和空白鍵，玩家 2 用方向鍵和 Enter。'
  }
};
export const features: Id[] = ['pong', 'racing', 'spinner', 'hockey'];
