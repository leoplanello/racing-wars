// node tools/check-load.mjs <raiz do repositorio> <pista,...>  -- abre cada pista no Chrome, larga com 6 bots e mostra erro de pagina ou de shader.
import { pathToFileURL } from 'node:url';
const root=process.argv[2]; process.chdir(root);
const { start } = await import(pathToFileURL(root+'/server/app.js').href);
const { default: pup } = await import('file:///C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js');
const app=await start(0), b=await pup.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11','--enable-gpu']});
for (const id of process.argv[3].split(',')) {const p=await b.newPage();p.on('pageerror',e=>{process.exitCode=1;console.log(id,'ERRO',e.message,(e.stack||'').split('\n').slice(0,5).join(' | '))});p.on('console',m=>{if(m.type()==='error'||/warn/.test(m.type())&&/THREE|shader/i.test(m.text()))console.log(id,(/Shader Error/.test(m.text())?m.text().slice(0,3000):m.text().slice(0,160)))});
await p.goto(`http://127.0.0.1:${app.port}/?track=${id}&q=ultra`);await p.waitForFunction(()=>window.__rw&&window.__start);const t=Date.now();
await p.evaluate(()=>{for(let c=0;c<6;c++)window.__rw.bots.set(c,{color:c});return window.__start()}).catch(e=>console.log(id,'start',e.message.slice(0,300)));
for(let i=0;i<60;i++){const s=await p.evaluate(()=>({g:!!window.__rw.game,st:window.__rw.state}));if(s.g||i===59){console.log(id,JSON.stringify(s),Date.now()-t,'ms');break}await new Promise(r=>setTimeout(r,1000))} await p.evaluate(()=>new Promise(r=>setTimeout(r,2500))); await p.close();}
await b.close();await app.close();process.exit();
