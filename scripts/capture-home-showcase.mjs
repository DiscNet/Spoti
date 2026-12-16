/* Capture the actual repository UI in Chromium. No fabricated screenshots. */
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const require=createRequire(process.env.VIMO_CAPTURE_PACKAGE||import.meta.url);
const {chromium}=require('playwright');
const base='http://127.0.0.1:4173',out=resolve('assets/showcase'),sample=join(out,'compare-before.webp');
const screenshots=[];
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1600,height:900},deviceScaleFactor:1,colorScheme:'dark',reducedMotion:'reduce',locale:'pt-BR'});
 // Guest session, no live accounts, no external requests or secrets.
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')||route.request().url().startsWith('data:')||route.request().url().startsWith('blob:')?route.continue():route.abort());
 // Answer the privacy prompt beforehand so it never covers the captured interface.
 await context.addInitScript(()=>{try{localStorage.setItem('spoti.privacy.v1',JSON.stringify({analytics:false,weather:false}))}catch{}});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 async function tool(id){
  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof window.SpotiNavigation?.open==='function');
  const opened=await page.evaluate(id=>window.SpotiNavigation.open(id),id);
  if(!opened)throw Error('Tool not found: '+id);
  await page.locator('#panel-'+id).waitFor({state:'visible'});
  await page.evaluate(()=>document.fonts.ready);
 }
 async function capture(name){
  await page.evaluate(()=>scrollTo(0,0));
  await page.waitForTimeout(500);
  await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:94,animations:'disabled'});
  const data=await readFile(join(out,name+'.jpg'));
  if(data.length<15000||data[0]!==255||data[1]!==216)throw Error('Invalid capture '+name);
  screenshots.push(name);console.log('Actual Chromium capture:',name,data.length);
 }
 await tool('image-lab');
 await page.locator('#lab-file').setInputFiles(sample);
 await page.locator('#lab-canvas').waitFor({state:'visible'});
 await page.locator('button[data-lab-effect="glyph"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-lab-effect="glyph"]').getAttribute('aria-pressed')==='true'&&document.querySelector('#lab-meta').textContent.includes('símbolos')&&document.querySelector('#lab-canvas').width>200);
 await capture('image-lab');
 await tool('liquid-glass-lab');
 await page.locator('#lg-stage').waitFor({state:'visible'});
 await capture('glass-lab');
 await tool('video-cut');
 const png=join(tmpdir(),'vimo-showcase-frame.png'),video=join(tmpdir(),'vimo-showcase-video.webm');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',sample,'-frames:v','1',png]);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-loop','1','-i',png,'-t','4','-r','25','-vf','scale=1280:720,format=yuv420p','-c:v','libvpx-vp9','-b:v','900k','-an',video]);
 await page.locator('#video-cut-file').setInputFiles(video);
 await page.locator('#video-cut-workspace').waitFor({state:'visible'});
 await capture('video-cut');
 await page.goto(base+'/docs.html',{waitUntil:'domcontentloaded'});
 await page.locator('#docs-catalog').waitFor({state:'visible'});
 await page.evaluate(()=>document.fonts.ready);
 await capture('docs');
 // Validate the landing comparison itself with the actual supplied images.
 await page.goto(base+'/home.html',{waitUntil:'domcontentloaded'});
 await page.locator('#showcase-stage').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#showcase-stage').dataset.ready==='true');
 for(const value of [0,35,70,100]){
  const state=await page.locator('#showcase-range').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));return document.querySelector('#showcase-stage').style.getPropertyValue('--split')},value);
  if(state!==value+'%')throw Error('Comparison divider not synchronized');
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('#showcase-stage').scrollIntoViewIfNeeded();
 const dimensions=await page.locator('#showcase-stage').boundingBox();
 if(!dimensions||Math.abs(dimensions.width/dimensions.height-16/9)>.03)throw Error('Mobile aspect ratio mismatch');
 await writeFile(join(out,'captures.json'),JSON.stringify({kind:'browser-capture',screenshots,viewport:{width:1600,height:900},sourceCommit:process.env.GITHUB_SHA||null,capturedAt:new Date().toISOString()},null,2)+'\n');
}finally{await browser.close()}
