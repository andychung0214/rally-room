import { test, expect, type Page } from '@playwright/test';

async function tapBoard(page: Page, x: number, y: number) {
  const canvas = page.locator('canvas');
  const area = await canvas.boundingBox();
  if (!area) throw new Error('找不到遊戲畫布');
  await canvas.click({position: {x: area.width * x / 960, y: area.height * y / 540}});
}

test('雙人盃賽可接續進度，平手與勝場積分會依對戰模式分開儲存', async ({page}) => {
  const button = (name: string) => page.getByRole('button', {name, exact:true});
  const points = page.locator('.summary .total b');
  const rows = page.locator('.subpage .line');
  const hint = page.locator('.arena .hint');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('./');
  await button('盃賽模式').click();
  const picked = page.locator('.picks button[aria-pressed=true]');
  const defaults = await picked.count();
  for (let i = 0; i < defaults; i++) await picked.first().click();
  await button('井字遊戲').click();
  await expect(button('開始盃賽')).toBeDisabled();
  await button('西洋棋').click();
  await expect(picked).toHaveCount(2);
  await button('開始盃賽').click();
  await expect(page.getByRole('dialog')).toContainText('第 1 / 2 場');
  await button('開始對戰').click();
  await expect(page.getByLabel('井字遊戲對戰區')).toBeVisible();

  // 雙方交替填滿棋盤，沒有任何一條連線。
  for (const i of [0, 1, 2, 4, 3, 5, 7, 6, 8]) {
    await tapBoard(page, 330 + i%3*150, 120 + Math.floor(i/3)*150);
  }
  await expect(page.getByRole('heading', {name:'平手'})).toBeVisible();
  await expect(button('下一場・西洋棋')).toBeVisible();
  await button('返回盃賽').click();
  await expect(points).toHaveText('1 : 1');

  // 切換大廳的預設對手，再重新載入。進行中的盃賽應保留原本的雙人模式。
  await button('對戰紀錄').click();
  await button('單人 AI').last().click();
  await expect(page.getByText('尚無此模式的對戰紀錄')).toBeVisible();
  await page.reload();
  await button('盃賽模式').click();
  await expect(page.locator('.summary .eyebrow')).toContainText('雙人對戰 ・ 已完成 1 / 2 場');
  await expect(points).toHaveText('1 : 1');
  await button('下一場・西洋棋').click();
  await expect(page.getByRole('dialog')).toContainText('第 2 / 2 場');
  await button('開始對戰').click();
  await expect(page.getByLabel('西洋棋對戰區')).toBeVisible();
  await expect(page.locator('.scores')).toContainText('玩家 2');

  // 黑方兩步將死，整局沒吃子。應依勝負計分，不以畫面上的吃子價值決定。
  for (const sq of ['f2', 'f3', 'e7', 'e5', 'g2', 'g4', 'd8', 'h4']) {
    const file = 'abcdefgh'.indexOf(sq[0]);
    await tapBoard(page, 236 + (file+.5)*61, 26 + (8.5-Number(sq[1]))*61);
    if (sq === 'f3') {
      await page.keyboard.press('Escape');
      await button('繼續遊戲').click();
      await expect(hint).toContainText('黑方');
    }
  }
  await expect(page.getByRole('heading', {name:'玩家 2 獲勝'})).toBeVisible();
  await expect(page.locator('.final-score')).toHaveText('0 : 0');
  await button('查看盃賽結果').click();
  await expect(points).toHaveText('1 : 4');
  await expect(page.getByRole('heading', {name:'玩家 2 勝出'})).toBeVisible();
  await expect(rows.locator('strong')).toHaveText(['平手','玩家 2 勝']);

  // 鍵盤操作單人井字遊戲，讓電腦自行應戰。每次空白鍵會落在目前可下的位置。
  await button('遊戲大廳').click();
  await button('遊玩井字遊戲').click();
  await expect(page.getByRole('dialog').getByRole('button', {name:'單人 AI'})).toHaveAttribute('aria-pressed','true');
  await button('開始對戰').click();
  for (let i=0; i<5; i++) {
    await expect(hint).toHaveText(/藍方|三子連線|滿盤/);
    if (!(await hint.innerText()).includes('藍方')) break;
    await page.keyboard.press('Space');
    // 等到這次落子已顯示，才等候下一次藍方的操作機會。
    await expect(hint).toHaveText(/電腦思考中|三子連線|滿盤/);
  }
  await button('返回大廳').click();
  await page.reload();
  await button('對戰紀錄').click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('井字遊戲');
  await expect(rows.first()).not.toContainText('盃賽');
  await expect(page.locator('.summary .eyebrow')).toContainText('1 場對戰');
  await button('雙人對戰').last().click();
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('strong')).toHaveText(['玩家 2 勝','平手']);
  await expect(rows.locator('small')).toHaveText([/盃賽/, /盃賽/]);
  await expect(points).toHaveText('1 : 4');
  await button('盃賽模式').click();
  await expect(button('建立新盃賽')).toBeVisible();
  await expect(points).toHaveText('1 : 4');
  expect(errors).toEqual([]);
});
