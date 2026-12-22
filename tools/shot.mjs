// node tools/shot.mjs <arquivo.html|url> <saida.png> [largura] [altura]  -- foto rapida de uma pagina
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const [src, out, w = 900, h = 620] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const pg = await b.newPage();
await pg.setViewport({ width: +w, height: +h });
await pg.goto(/^https?:/.test(src) ? src : pathToFileURL(src).href);
await new Promise((r) => setTimeout(r, 400));
await pg.screenshot({ path: out, fullPage: true });
await b.close();
