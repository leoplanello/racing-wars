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
  page.on('response',r=>{if(r.status()>=400 && r.url().includes('127.0.0.1') && !r.url().endsWith('favicon.ico')) console.warn(r.status(),r.url())});
  page.on('pageerror',e=>{ errors.push(e.message); console.error(e.message); });
  await page.setViewport({width:960,height:540});
  await page.goto('http://127.0.0.1:'+app.port+'/?track=rio&q=ultra');
  await page.waitForFunction(()=>window.__start);
  await page.evaluate(async()=>{
    for(let i=0;i<4;i++) window.__rw.bots.set(i,{color:i});
    await window.__start();
  });
  assert.ok(await page.evaluate(()=>!!window.__rw.game), "Falha no carregamento do Rio");
  await page.waitForFunction(()=>window.__rw.game.time>1.5,{timeout:60000});
  for(const [name,frac] of Object.entries({onibus:.072,transito:.112,obras:.147,baile:.471,cristo:.895,lapa:.191,orla:.001,salto:.921,serra:.706})) {
    const result=await page.evaluate(async f=>{
      const {placeCar}=await import('/sim/car.js');
      const g=window.__rw.game;
      if (g.state !== 'RACING') throw Error(g.state);
      for(const [i,c] of g.cars.entries()) {
        const s=g.track.length*f-7*Math.floor(i/2);
        placeCar(c,g.track,s,i%2?3:-3);
        c.progress=s; c.locked=true;
      }
      g.camera.ready=false; // teletransporte entre tomadas, sem o deslize de reagrupamento
      g.frameCamera(true);
      const people = window.__people.all;
      if (people.filter(r=>r.street).length < 350 || people.filter(r=>r.outfit==='surfer').length<800) throw Error('Público incompleto');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      return [g.track.def.id,g.camera.rfov,g.cars.map(c=>{
        const p=g.camera.projectView(c.x,c.y+.6,c.z);
        return p.d>0 ? Math.max(Math.abs(p.nx),Math.abs(p.ny)) : Infinity;
      })];
    },frac);
    console.log(name,result);
    assert.equal(result[0],'rio');
    assert.ok(result[2].every(y=>Math.abs(y)<1));
    await page.screenshot({path:join(process.argv[2],name+'.png')});
  }
  // Vista de conjunto do próprio modelo, sem HUD.
  const png=await page.evaluate(async()=>{
    const THREE=await import('three');
    const {buildWorld}=await import('/host/render/world.js');
    const game=window.__rw.game;
    const world=buildWorld(game.track,'high');
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0xfac391);
    scene.add(world.group,new THREE.HemisphereLight(0xfff5ee,0xbba398,1.85));
    const sun=new THREE.DirectionalLight(0xffe1c0,2.25);
    sun.position.set(150,280,-180);
    scene.add(sun);
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(1600,1080);
    const camera=new THREE.OrthographicCamera(-758,758,512,-512,1,4500);
    camera.position.set(0,1530,-840);
    camera.lookAt(0,0,390);
    renderer.render(scene,camera);
    const src=renderer.domElement.toDataURL();
    renderer.dispose();
    return src.split(',')[1];
  });
  const {writeFileSync}=await import('node:fs');
  writeFileSync(join(process.argv[2],'Rio-3D.png'),Buffer.from(png,'base64'));
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  app.close?.();
}
