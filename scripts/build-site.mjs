import {mkdir,readdir,copyFile,cp,rm,writeFile,readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {mkdtemp} from 'node:fs/promises';
import {compileAccentStyles} from './accent-palette.mjs';
const out='dist';await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const entry of await readdir('.',{withFileTypes:true})){if(entry.isFile()&&/\.(?:html|js|css|svg|txt|xml)$/.test(entry.name)&&!entry.name.startsWith('.'))await copyFile(entry.name,join(out,entry.name))}
for(const dir of ['assets','vendor','ps2','jelly'])await cp(dir,join(out,dir),{recursive:true});
const base='https://raw.githubusercontent.com/alekseichmsk/ps2-web/213b9cc14c0042db1b912ba3242e525b3eb9940f/site/emulator/';
const files={'Play.js':'5599ff16ae5e3534f9b779736aedfa20661821d57be7f03e587e31ef8d090317','Play.wasm':'c7cdaee26e8fd0a3aab50cfe27ac6ec5ca2bfba0cc5962958b07d739c1a73ab3','License.txt':'e9089da5950600267bb657503aba6eb59cb679b455c2997d341d83144144daab'};
const dest=join(out,'ps2','engine');await mkdir(dest,{recursive:true});
for(const [name,hash] of Object.entries(files)){const r=await fetch(base+name,{signal:AbortSignal.timeout(45000),redirect:'error'});if(!r.ok)throw Error('Play! asset '+name+': '+r.status);const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>8*1024*1024||createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Play! checksum mismatch: '+name);await writeFile(join(dest,name),bytes);console.log('Play! verified:',name,bytes.length)}
await writeFile(join(dest,'PROVENANCE.txt'),'Play! 0.77-13-gd44bfa18 — experimental web build.\nUpstream source: https://github.com/jpd002/Play-\nOriginal origin: https://playjs.purei.org/\nPinned artifact mirror: '+base+'\nLicense: see License.txt. SHA-256 checksums: '+JSON.stringify(files,null,2)+'\n');
// Generate browser-ready original sprites in the build container, not on visitors' devices.
const jellyDeps=await mkdtemp(join(tmpdir(),'jelly-pillow-'));
try {
  execFileSync('python3',['-m','pip','install','--disable-pip-version-check','--only-binary=:all:','--target',jellyDeps,'Pillow==12.0.0'],{stdio:'inherit',timeout:120000});
  execFileSync('python3',['scripts/build-jelly-assets.py',join(out,'jelly','assets')],{stdio:'inherit',timeout:360000,env:{...process.env,PYTHONPATH:jellyDeps}});
} finally {await rm(jellyDeps,{recursive:true,force:true})}
// Version the entire game output, including generated assets, on every build.
const jellyHash=createHash('sha256');
async function hashJelly(dir,prefix=''){
 for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const rel=prefix+entry.name,path=join(dir,entry.name);
  if(entry.isDirectory())await hashJelly(path,rel+'/');
  else if(entry.isFile()&&rel!=='version.json'){
   const bytes=await readFile(path);jellyHash.update(rel+'\0'+bytes.length+'\0');jellyHash.update(bytes);
  }
 }
}
await hashJelly(join(out,'jelly'));
const jellyVersion=jellyHash.digest('hex'),jellyIndex=join(out,'jelly','index.html');
const jellyHtml=await readFile(jellyIndex,'utf8');
if(!jellyHtml.includes('__JELLY_BUILD__'))throw Error('Missing Jelly version marker');
await writeFile(jellyIndex,jellyHtml.replace('__JELLY_BUILD__',jellyVersion));
await writeFile(join(out,'jelly','version.json'),JSON.stringify({version:jellyVersion})+'\n');
console.log('Jelly build:',jellyVersion);
// Keep the source index as the existing workspace; publish the lightweight introduction at the domain root.
await copyFile(join(out,'index.html'),join(out,'ferramentas.html'));
await copyFile(join(out,'home.html'),join(out,'index.html'));
await rm(join(out,'home.html'));
await compileAccentStyles(out);
// Version the deployed site itself; no manual increments and no secrets in the manifest.
const releaseHash=createHash('sha256');
for(const entry of (await readdir(out,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
 if(entry.isFile()){const bytes=await readFile(join(out,entry.name));releaseHash.update(entry.name+'\0'+bytes.length+'\0');releaseHash.update(bytes)}
}
const commit=process.env.VERCEL_GIT_COMMIT_SHA||'';
if(/^[a-f0-9]{40}$/i.test(commit))releaseHash.update(commit.toLowerCase());
const siteVersion=releaseHash.digest('hex');
for(const page of ['index.html','ferramentas.html','perfil.html','login.html','termos.html','privacidade.html','admin.html','upload.html','docs.html','api-dashboard.html','community.html','group-chat.html']){
 const path=join(out,page),html=await readFile(path,'utf8');
 if(!html.includes('__VIMO_BUILD__'))throw Error('Missing site version marker: '+page);
 await writeFile(path,html.replace('__VIMO_BUILD__',siteVersion).replace(/\/appearance\.js(?:\?v=[\w.-]+)?(?=["'])/g,'/appearance.js?v='+siteVersion.slice(0,12)));
}
await writeFile(join(out,'site-version.json'),JSON.stringify({schema:1,version:siteVersion,commit:/^[a-f0-9]{40}$/i.test(commit)?commit.toLowerCase():null,builtAt:new Date().toISOString()})+'\n');
console.log('VimoBr build:',siteVersion);

// Public build manifest: static output only, no environment secrets or user data.
const manifest={schema:1,builtAt:new Date().toISOString(),version:/^[a-f0-9]{40}$/i.test(process.env.VERCEL_GIT_COMMIT_SHA||'')?process.env.VERCEL_GIT_COMMIT_SHA.slice(0,12):null,files:0,bytes:0,groups:{site:0,assets:0,games:0,vendor:0}};
async function countStatic(dir,group='site'){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory()){const next=dir===out?(['jelly','ps2'].includes(entry.name)?'games':entry.name==='assets'?'assets':entry.name==='vendor'?'vendor':'site'):group;await countStatic(path,next)}
  else if(entry.isFile()){const size=(await stat(path)).size;manifest.files++;manifest.bytes+=size;manifest.groups[group]+=size}
 }
}
await countStatic(out);
await writeFile(join(out,'site-diagnostics.json'),JSON.stringify(manifest)+'\n');
console.log('Static site built in dist/');