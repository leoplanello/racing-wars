// node tools/check-rio.mjs <diretório existente>
import { start } from '../server/app.js';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const {default:puppeteer} = await import(existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>{ errors.push(e.message); console.error(e.message); });
  await page.setViewport({width:960,height:540});
  await page.goto('http://127.0.0.1:'+app.port+'/?track=rio&q=ultra');
  await page.waitForFunction(()=>window.__start);
  await page.evaluate(async()=>{
    for(let i=0;i<4;i++) window.__rw.bots.set(i,{color:i});
    await window.__start();
  });
  await page.waitForFunction(()=>window.__rw.game.time>1.5,{timeout:60000});
  for(const [name,frac] of Object.entries({baile:.498,cristo:.909,lapa:.278,orla:.018,salto:.941})) {
    const result=await page.evaluate(async f=>{
      const {placeCar}=await import('/sim/car.js');
      const g=window.__rw.game;
      if (g.state !== 'RACING') throw Error(g.state);
      for(const [i,c] of g.cars.entries()) {
        const s=g.track.length*f-7*Math.floor(i/2);
        placeCar(c,g.track,s,i%2?3:-3);
        c.progress=s; c.locked=true;
      }
      g.frameCamera(true);
      const people = window.__people.all;
      if (people.filter(r=>r.street).length < 350 || people.filter(r=>r.outfit==='surfer').length<800) throw Error('Público incompleto');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      return [g.track.def.id,g.camera.rfov,g.cars.map(c=>g.camera.projectView(c.x,c.y+.6,c.z).ny)];
    },frac);
    console.log(name,result);
    assert.equal(result[0],'rio');
    assert.ok(result[2].every(y=>Math.abs(y)<1));
    await page.screenshot({path:join(process.argv[2],name+'.png')});
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  app.close?.();
}
