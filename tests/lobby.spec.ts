import { test, expect, type Page } from '@playwright/test';

const games = ['空氣曲棍球','賽車','撞球','陀螺對戰','足球十二碼','貪食蛇','相撲','劍術對決','迷你高爾夫','西洋棋','井字遊戲','桌球'];
const byName = (page:Page,name:string) => page.getByRole('button',{name,exact:true});
const errorsOn = (page:Page) => {
  const errors:string[] = [];
  page.on('pageerror', e=>errors.push(e.message));
  return errors;
};

for(const mode of ['雙人對戰','單人 AI']){
  test(mode+'可開啟所有遊戲、暫停、繼續及返回大廳',async({page})=>{
    test.setTimeout(120000);
    const errors=errorsOn(page);
    await page.goto('./');
    await page.locator('.top-mode').getByText(mode).click();
    for(const id of games){
      await byName(page,'遊玩'+id).click();
      await expect(page.getByRole('dialog').getByText(mode)).toHaveAttribute('aria-pressed','true');
      await byName(page,'開始對戰').click();
      const canvas=page.locator('canvas');
      await expect(canvas).toBeVisible();
      await expect(canvas).toHaveAttribute('width','1920');
      await expect(canvas).toHaveAttribute('height','1080');
      await expect(page.locator('.scores b.red')).toHaveText(mode==='單人 AI'?'電腦 AI':'玩家 2');
      // Check that a scene rendered to the canvas, including in offline mode.
      const colors=await canvas.evaluate(node=>{
        const c=node.getContext('2d')!;
        const data=c.getImageData(0,0,node.width,node.height).data;
        const samples=new Set<number>();
        for(let i=0;i<data.length;i+=4004)samples.add(data[i]*65536+data[i+1]*256+data[i+2]);
        return samples.size;
      });
      expect(colors).toBeGreaterThan(20);
      await byName(page,'暫停').click();
      await byName(page,'繼續遊戲').click();
      await page.keyboard.press('Escape');
      await byName(page,'返回大廳').click();
    }
    expect(errors).toEqual([]);
  });
}

test('瀏覽器離線重開，可保留收藏和畫質並重新對戰',async({page,context})=>{
  const errors=errorsOn(page);
  await page.goto('./');
  await byName(page,'收藏迷你高爾夫').click();
  await byName(page,'設定').click();
  await page.getByLabel('畫面解析度').selectOption('low');
  await byName(page,'倫敦藍').click();
  await byName(page,'完成').click();
  await expect(page.locator('.offline')).toBeVisible({timeout:20000});
  await context.setOffline(true);
  await page.reload();
  await byName(page,'收藏').click();
  await expect(page.locator('.game-card')).toHaveCount(1);
  await expect(page.locator('.game-card img')).toHaveJSProperty('complete',true);
  await byName(page,'遊玩迷你高爾夫').click();
  await byName(page,'開始對戰').click();
  await expect(page.locator('canvas')).toHaveAttribute('width','1280');
  await expect(page.locator('.hint')).toContainText('洞');
  expect(errors).toEqual([]);
});

test('手機和平板可調整方向，桌球兩個觸點可同時操控左右球拍',async({page,context})=>{
  const errors=errorsOn(page);
  await page.goto('./');
  for(const [width,height] of [[320,700],[390,844],[768,1024],[1024,768],[844,390]]) {
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await expect(page.locator('.hero .primary')).toBeInViewport();
  }
  await byName(page,'開始遊戲').click();
  await byName(page,'開始對戰').click();
  const canvas=page.locator('canvas');
  await expect(canvas).toBeVisible();
  const bounds=(await canvas.boundingBox())!;
  const cdps=await context.newCDPSession(page);
  const touch=(x:number,y:number,id:number)=>({x:bounds.x+bounds.width*x/960,y:bounds.y+bounds.height*y/540,id});
  await cdps.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch(100,270,1),touch(860,270,2)]});
  await cdps.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[touch(100,130,1),touch(860,400,2)]});
  await expect(page.locator('.countdown')).toHaveCount(0,{timeout:10000});
  await expect.poll(()=>canvas.evaluate(canvas=>{
    const c=canvas.getContext('2d')!;
    const pixel=(x:number,y:number)=>c.getImageData(2*x,2*y,1,1).data;
    const left=pixel(86,130),right=pixel(874,400);
    return left[2]>left[0]+90 && left[2]>185 && right[0]>right[2]+90;
  })).toBe(true);
  await cdps.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await byName(page,'暫停').click();
  await byName(page,'重新開始').click();
  await expect(page.locator('.countdown')).toBeVisible();
  expect(errors).toEqual([]);
});
