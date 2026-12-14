/* Optical Lab v7 port: Snell refraction, softened medial axis, weighted RGB dispersion and directional perimeter reflection. SVG backdrop samples actual page pixels; no DOM snapshot or external dependency. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const root=document.documentElement;
  const reduceTransparency=matchMedia('(prefers-reduced-transparency: reduce)');
  const contrast=matchMedia('(prefers-contrast: more)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const chromium=/Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent)&&!/CriOS\/|EdgiOS\//.test(navigator.userAgent);
  const optical=chromium&&CSS.supports('backdrop-filter','url("#spoti-glass-test")');
  const compact=matchMedia('(max-width: 720px), (pointer: coarse)');
  const nodes=[...document.querySelectorAll('.category-tabs,.tool-tabs,.chat-launch,.form-row,.form-row .field,.lab-preview-switch,.lab-effects,#ai-form,.audio-action')];
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');
  Object.assign(svg.style,{position:'fixed',top:'0',left:'0',pointerEvents:'none',overflow:'hidden'});
  const defs=document.createElementNS(NS,'defs');svg.append(defs);document.body.append(svg);
  function element(tag,attributes){
    const el=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attributes)) el.setAttribute(k,String(v));
    return el;
  }
  // Optical Lab v7: analytic surface and Snell transmission, in CSS pixel coordinates.
  const V7=Object.freeze({ior:1.90,depth:65,bevel:45,zoom:15,dispersion:1.70,shine:1});
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/Math.max(1e-6,b-a));return t*t*(3-2*t)};
  function distance(x,y,w,h,r){
    const qx=Math.abs(x)-w/2+r,qy=Math.abs(y)-h/2+r;
    return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r;
  }
  function opticalV7(x,y,w,h,r,bevelScale=1,depthScale=1){
    const hw=w/2,hh=h/2,half=Math.min(hw,hh),d=distance(x,y,w,h,r);
    const form=smooth(.01,.12,(Math.max(hw,hh)-r)/Math.max(hw,hh,1));
    const blend=form*smooth(1,half*.65,-d),e=mix(.45,Math.max(3,half*.34),blend);
    const nx=(distance(x+e,y,w,h,r)-distance(x-e,y,w,h,r))/(2*e);
    const ny=(distance(x,y+e,w,h,r)-distance(x,y-e,w,h,r))/(2*e);
    const nl=Math.max(.0001,Math.hypot(nx,ny)),gx=mix(nx/nl,nx,form),gy=mix(ny/nl,ny,form);
    const radial=Math.max(.0001,Math.hypot(x,y,form*half*.22));
    const bevel=Math.min(V7.bevel*bevelScale,half*.83),s=clamp(-d/Math.max(1,bevel));
    const rim=smooth(.02,.24,s)*(1-smooth(.38,.84,s));
    const shoulder=smooth(.10,.34,s)*(1-smooth(.22,.56,s)),core=smooth(.34,.9,s);
    const slope=(2.45+2.3*rim+.8*shoulder)*Math.hypot(gx,gy),z0=1+.12*core,norm=Math.hypot(slope,z0);
    const nz=z0/norm,nxy=slope/norm,eta=1/V7.ior,k=eta*nz-Math.sqrt(Math.max(0,1-eta*eta*(1-nz*nz)));
    const travel=V7.depth*depthScale*(.72+.26*rim+.08*shoulder);
    const amount=Math.min(Math.abs(k*nxy*travel/Math.max(.22,eta-k*nz)),bevel*(.34+.22*rim));
    const mag=V7.zoom*(.0022+.0056*core),base=amount*(.14+1.15*rim+.18*shoulder),pinch=amount*(.05+.17*core);
    const chroma=V7.dispersion*2.8*(.08+.92*rim+.10*shoulder)*(1-.96*core)*clamp(travel/45,0,1.2)*smooth(1,1.15,V7.ior);
    const coverage=1-smooth(-.55,.55,d);
    return {dx:(-x*mag-gx*base-x/radial*pinch)*coverage,dy:(-y*mag-gy*base-y/radial*pinch)*coverage,cx:gx*chroma*coverage,cy:gy*chroma*coverage,d,gx,gy,coverage};
  }
  // Five weighted spectral samples, as in v7; no blur or saturation pass.
  const spectral=[[-1,[0,0,.44]],[-.5,[0,.13,.38]],[0,[.18,.74,.18]],[.5,[.38,.13,0]],[1,[.44,0,0]]];
  function bakeV7(w,h,r){
    const ratio=Math.min(1,(compact.matches?256:420)/Math.max(w,h));
    const cw=Math.max(2,Math.ceil(w*ratio)),ch=Math.max(2,Math.ceil(h*ratio));
    const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
    const maps=spectral.map(()=>ctx.createImageData(cw,ch));
    const glint=ctx.createImageData(cw,ch),darkMap=ctx.createImageData(cw,ch);
    const bs=h<=60?.63:h<=85?.78:1,ds=h<=60?.65:h<=85?.8:1;
    const scale=2*Math.ceil(Math.hypot(w,h)*V7.zoom*.0039+V7.bevel*.8+V7.dispersion*4+4);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const p=opticalV7((x+.5)*w/cw-w/2,(y+.5)*h/ch-h/2,w,h,r,bs,ds),i=(y*cw+x)*4;
      for(let j=0;j<maps.length;j++){
        const a=maps[j].data,f=spectral[j][0];
        a[i]=Math.round(255*clamp(.5+(p.dx+f*p.cx)/scale));
        a[i+1]=Math.round(255*clamp(.5+(p.dy+f*p.cy)/scale));a[i+2]=128;a[i+3]=255;
      }
      const facing=(p.gx*-.64+p.gy*-.77)/Math.hypot(.64,.77);
      const arcA=smooth(.05,.94,facing),arcB=smooth(.22,.98,-facing),flank=1-Math.abs(facing);
      const pixel=Math.max(w/cw,h/ch),edge=Math.exp(-(((p.d+.14)/Math.max(.64,pixel*.85))**2));
      const skirt=Math.exp(-(((p.d+.62)/Math.max(1.25,pixel))**2));
      const reflection=clamp((edge*(.10+.71*arcA+.51*arcB)+skirt*(.07*arcA+.035*arcB))*V7.shine,0,.93)*p.coverage;
      glint.data.set([255,254,253,Math.round(reflection*255)],i);
      darkMap.data.set([0,0,0,Math.round(clamp(skirt*(.035+.17*flank+.09*arcB)*.65*V7.shine*p.coverage)*255)],i);
    }
    const encode=im=>{ctx.putImageData(im,0,0);return canvas.toDataURL('image/png')};
    return {scale,maps:maps.map(encode),glint:encode(glint),dark:encode(darkMap)};
  }
  const filters=new Map();
  function clear(node){
    if(!filters.has(node)&&!node.dataset.optical)return;
    filters.get(node)?.filter.remove();filters.delete(node);
    delete node.dataset.optical;node.style.removeProperty('--glass-filter');
  }
  function refresh(node){
    if(compact.matches||node.dataset.v7Pixels==='ready'||node.matches('.category-tabs,.tool-tabs,.glass-traveller,.glass-frame')||!optical||reduceTransparency.matches||contrast.matches){clear(node);return}
    const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
    const w=node.offsetWidth||Math.round(rect.width),h=node.offsetHeight||Math.round(rect.height);
    if(!optical||reduceTransparency.matches||contrast.matches||w<12||h<12||style.display==='none'||w*h>(compact.matches?90000:240000)||
      (node.matches('.form-row')&&style.display==='grid')||
      (node.matches('.form-row .field')&&getComputedStyle(node.parentElement).display!=='grid')){clear(node);return}
    const r=node.matches('.glass-traveller')?Math.min(w,h)/2:Math.min(w/2,h/2,parseFloat(style.borderTopLeftRadius)||0);
    const key=[w,h,r,compact.matches].join(':');if(filters.get(node)?.key===key)return;
    clear(node);
    try{
      const id='spoti-optic-'+nodes.indexOf(node);
      const f=element('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,width:w,height:h,'color-interpolation-filters':'sRGB'});
      const baked=bakeV7(w,h,r);
      const image=(href,result)=>element('feImage',{href,x:0,y:0,width:w,height:h,preserveAspectRatio:'none',result});
      for(let j=0;j<spectral.length;j++){
        const [shift,weights]=spectral[j], [red,green,blue]=weights;
        f.append(image(baked.maps[j],'map'+j));
        f.append(element('feDisplacementMap',{in:'SourceGraphic',in2:'map'+j,scale:baked.scale,xChannelSelector:'R',yChannelSelector:'G',result:'ray'+j}));
        f.append(element('feColorMatrix',{in:'ray'+j,type:'matrix',values:[red,0,0,0,0,0,green,0,0,0,0,0,blue,0,0,0,0,0,1,0].join(' '),result:'band'+j}));
        if(j)f.append(element('feComposite',{in:j===1?'band0':'sum'+(j-1),in2:'band'+j,operator:'arithmetic',k1:0,k2:1,k3:1,k4:0,result:'sum'+j}));
      }
      f.append(element('feColorMatrix',{in:'sum4',type:'matrix',values:'0.99 0 0 0 0.0094 0 0.99 0 0 0.00965 0 0 0.99 0 0.01 0 0 0 1 0',result:'clearTint'}));
      f.append(image(baked.dark,'darkRim'),element('feComposite',{in:'darkRim',in2:'clearTint',operator:'over',result:'shaded'}));
      f.append(image(baked.glint,'glint'),element('feComposite',{in:'glint',in2:'shaded',operator:'over'}));
      defs.append(f);filters.set(node,{key,filter:f});
      node.style.setProperty('--glass-filter','url("#'+id+'")');node.dataset.optical='ready';
    }catch{clear(node)}
  }

  // Direct pixel renderer for the navigation lens. The existing fluted canvas is the
  // live optical source (not a screenshot, static gradient, or a CSS border).
  const sceneCanvas=document.querySelector('.studio-fluted-canvas');
  const scenePane=sceneCanvas?.parentElement;
  const forcedColors=matchMedia('(forced-colors: active)');
  const pixelLenses=new Map();
  let pixelsFrame=0;
  // Shared, composited header texture. Refresh only on a source frame or style change.
  const preparedScene=document.createElement('canvas');
  const preparedCtx=preparedScene.getContext('2d');
  const sharpScene=document.createElement('canvas'),sharpCtx=sharpScene.getContext('2d');
  const softScratch=document.createElement('canvas'),softCtx=softScratch.getContext('2d');
  let sceneRevision=0,preparedRevision=-1,preparedStyle='',renderCost=0,quality=1,fastFrames=0;
  // CSS-pixel blur mapped to the source texture's actual resolution (including mobile zoom).
  function navigationBlurRadius(w,h,bounds,mobile){
    const scale=Math.min(w/Math.max(1,bounds.width),h/Math.max(1,bounds.height));
    return Math.max(.5,Math.min(7,(mobile?3.5:5)*scale));
  }
  function prepareScene(bounds){
    if(!preparedCtx||!sharpCtx||!sceneCanvas?.width||!sceneCanvas?.height)return false;
    const sourceStyle=getComputedStyle(sceneCanvas),paneStyle=getComputedStyle(scenePane);
    const filter=sourceStyle.filter||'none',tint=getComputedStyle(scenePane,'::after').backgroundColor;
    const w=sceneCanvas.width,h=sceneCanvas.height;
    const radius=Math.round(navigationBlurRadius(w,h,bounds,compact.matches)*10)/10;
    const style=[w,h,filter,tint,paneStyle.backgroundColor,radius].join(':');
    if(preparedRevision===sceneRevision&&preparedStyle===style)return true;
    for(const canvas of [preparedScene,sharpScene]){
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    }
    sharpCtx.setTransform(1,0,0,1,0,0);
    sharpCtx.fillStyle=paneStyle.backgroundColor||'#1b0b30';sharpCtx.fillRect(0,0,w,h);
    sharpCtx.save();if('filter' in sharpCtx)sharpCtx.filter=filter;
    sharpCtx.drawImage(sceneCanvas,0,0,w,h);sharpCtx.restore();
    if(tint){sharpCtx.fillStyle=tint;sharpCtx.fillRect(0,0,w,h)}
    // Blur only the scene before refraction. The shader still draws sharp specular rims,
    // and the HTML labels remain untouched. Both navigation bars share this one texture.
    preparedCtx.setTransform(1,0,0,1,0,0);
    preparedCtx.imageSmoothingEnabled=true;preparedCtx.imageSmoothingQuality='high';
    preparedCtx.drawImage(sharpScene,0,0,w,h);
    let nativeBlur=false;
    if('filter' in preparedCtx){
      preparedCtx.save();
      try{
        preparedCtx.filter='blur('+radius+'px)';
        if(preparedCtx.filter!=='none'){
          // The opaque base avoids transparent/dark halos at the texture boundary.
          preparedCtx.drawImage(sharpScene,0,0,w,h);nativeBlur=true;
        }
      }finally{preparedCtx.restore()}
    }
    // Canvas-filter compatibility path: bilinear downsample/upsample, no pixel readback.
    if(!nativeBlur&&softCtx){
      const factor=Math.max(2,radius*1.65),sw=Math.max(1,Math.ceil(w/factor)),sh=Math.max(1,Math.ceil(h/factor));
      if(softScratch.width!==sw||softScratch.height!==sh){softScratch.width=sw;softScratch.height=sh}
      softCtx.imageSmoothingEnabled=true;softCtx.imageSmoothingQuality='high';
      softCtx.drawImage(sharpScene,0,0,sw,sh);
      preparedCtx.drawImage(softScratch,0,0,w,h);
    }
    preparedStyle=style;preparedRevision=sceneRevision;textureRevision++;return true;
  }
  let textureRevision=0,cpuWorker=null,workerFailed=false,workerBusy=false,workerTimer=0,nextLensId=0;
  const pendingTiles=new Map(),workerKeys=new Map(),entriesById=new Map();
  function failWorker(){
    clearTimeout(workerTimer);cpuWorker?.terminate();cpuWorker=null;workerFailed=true;workerBusy=false;pendingTiles.clear();workerKeys.clear();
    for(const entry of entriesById.values())entry.lastDraw='';
    schedulePixels();
  }
  function dispatchWorker(){
    if(workerBusy||!cpuWorker||document.hidden||!pendingTiles.size)return;
    const [id,m]=pendingTiles.entries().next().value;pendingTiles.delete(id);
    const entry=entriesById.get(id);if(!entry||entry.lens.hidden||entry.key!==m.key){dispatchWorker();return}
    const transfer=[m.raw];
    if(workerKeys.get(id)!==m.key){m.map=entry.map.slice().buffer;transfer.push(m.map);workerKeys.set(id,m.key)}
    workerBusy=true;
    try{cpuWorker.postMessage(m,transfer);workerTimer=setTimeout(failWorker,1800)}catch{failWorker()}
  }
  function queueWorker(entry,raw,sw,sh,cw,ch){
    if(workerFailed||typeof Worker!=='function')return false;
    if(!cpuWorker){
      try{
        cpuWorker=new Worker('/liquid-glass-optical-worker.js?v=optimized1');
        cpuWorker.onerror=failWorker;
        cpuWorker.onmessage=({data:m})=>{
          clearTimeout(workerTimer);workerBusy=false;
          if(m.error){failWorker();return}
          const e=entriesById.get(m.id);
          if(e&&!e.lens.hidden&&e.key===m.key&&e.canvas.width===m.cw&&e.canvas.height===m.ch&&m.serial>=e.appliedSerial){
            if(!reduceTransparency.matches&&!contrast.matches&&!forcedColors.matches){
              e.appliedSerial=m.serial;e.ctx.putImageData(new ImageData(new Uint8ClampedArray(m.out),m.cw,m.ch),0,0);
              clear(e.lens);e.lens.dataset.v7Pixels='ready';e.lens.dataset.glassRenderer='worker';
            }
          }
          dispatchWorker();
        };
      }catch{failWorker();return false}
    }
    pendingTiles.set(entry.id,{id:entry.id,key:entry.key,serial:++entry.serial,raw:raw.buffer,sw,sh,cw,ch});
    dispatchWorker();return !workerFailed;
  }

  function attachPixelLens(lens){
    const canvas=document.createElement('canvas'),source=document.createElement('canvas'),surface=document.createElement('canvas');
    canvas.className='v7-selection-canvas v7-cpu';canvas.setAttribute('aria-hidden','true');
    surface.className='v7-selection-canvas v7-gpu';surface.setAttribute('aria-hidden','true');
    lens.append(canvas,surface);
    const ctx=canvas.getContext('2d'),sc=source.getContext('2d',{willReadFrequently:true});
    if(ctx&&sc){const entry={id:++nextLensId,lens,canvas,surface,source,ctx,sc,map:null,key:'',lastDraw:'',serial:0,appliedSerial:0};pixelLenses.set(lens,entry);entriesById.set(entry.id,entry);}
  }
  function pixelFallback(lens){delete lens.dataset.v7Pixels;delete lens.dataset.glassRenderer;const entry=pixelLenses.get(lens);if(entry){entry.lastDraw='';entry.appliedSerial=++entry.serial;pendingTiles.delete(entry.id)}refresh(lens)}
  function renderSelection(lens,entry,sceneBounds,sceneReady){
    if(lens.hidden||!lens.offsetWidth||!lens.offsetHeight)return;
    if(!sceneCanvas||scenePane?.dataset.rendered!=='true'||reduceTransparency.matches||contrast.matches||forcedColors.matches){pixelFallback(lens);return}
    const box=lens.getBoundingClientRect(),bg=sceneBounds;
    if(!box.width||!box.height||!bg?.width||!bg?.height||box.right<=bg.left||box.left>=bg.right||box.bottom<=bg.top||box.top>=bg.bottom){pixelFallback(lens);return}
    // The spring scales the target geometry. Sample using its *current* screen bounds.
    const w=lens.offsetWidth,h=lens.offsetHeight,r=Math.min(w,h)/2;
    const isFrame=lens.classList.contains('glass-frame'),mobile=compact.matches;
    // Backing resolution stays stable for the frame throughout its width transition.
    const backingW=isFrame?(Number(lens.parentElement.dataset.glassWidth)||w):w;
    const k=Math.min(devicePixelRatio||1,mobile?1:1.5,(mobile?400:720)/backingW,100/h)*quality;
    const cw=Math.max(1,Math.round(backingW*k)),ch=Math.max(1,Math.round(h*k));
    const kx=cw/w,ky=ch/h,pad=36,pw=Math.ceil(pad*kx),ph=Math.ceil(pad*ky),sw=cw+2*pw,sh=ch+2*ph;
    const {canvas,surface,source,ctx,sc}=entry;
    try{
      if(!sceneReady){pixelFallback(lens);return}
      const drawKey=[textureRevision,box.left-bg.left,box.top-bg.top,box.width,box.height,cw,ch].map(v=>Math.round(v*100)/100).join(':');
      if(entry.lastDraw===drawKey)return;
      entry.lastDraw=drawKey;
      if(window.VimoGlassOptimized?.draw({surface,scene:preparedScene,revision:textureRevision,box,bg,w,h,cw,ch})){
        clear(lens);lens.dataset.v7Pixels='ready';lens.dataset.glassRenderer='webgl';return;
      }
      // Avoid CPU geometry regeneration on each intermediate frame of the outer morph.
      if(isFrame&&lens.parentElement.dataset.glassMorph==='moving'){entry.lastDraw='';return}
      if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
      if(source.width!==sw||source.height!==sh){source.width=sw;source.height=sh}
      sc.setTransform(1,0,0,1,0,0);
      sc.fillStyle=getComputedStyle(scenePane).backgroundColor||'#1b0b30';sc.fillRect(0,0,sw,sh);
      const sx=box.width/w,sy=box.height/h;
      sc.drawImage(preparedScene,pw+(bg.left-box.left)/sx*kx,ph+(bg.top-box.top)/sy*ky,bg.width/sx*kx,bg.height/sy*ky);
      const raw=sc.getImageData(0,0,sw,sh).data;
      const key=[w,h,cw,ch].join(':');
      if(entry.key!==key){
        const map=new Float32Array(cw*ch*8),bs=h<=60?.63:h<=85?.78:1,ds=h<=60?.65:h<=85?.8:1;
        const pixel=Math.max(1/kx,1/ky);
        for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
          const p=opticalV7((x+.5)/kx-w/2,(y+.5)/ky-h/2,w,h,r,bs,ds),i=(y*cw+x)*8;
          const facing=(-.64*p.gx-.77*p.gy)/Math.hypot(.64,.77),arcA=smooth(.05,.94,facing),arcB=smooth(.22,.98,-facing),flank=1-Math.abs(facing);
          const edge=Math.exp(-(((p.d+.14)/Math.max(.64,pixel*.85))**2)),skirt=Math.exp(-(((p.d+.62)/Math.max(1.25,pixel))**2));
          map[i]=pw+x+p.dx*kx;map[i+1]=ph+y+p.dy*ky;map[i+2]=p.cx*kx;map[i+3]=p.cy*ky;map[i+4]=p.coverage;
          map[i+5]=clamp((edge*(.10+.71*arcA+.51*arcB)+skirt*(.07*arcA+.035*arcB))*V7.shine,0,.93);
          map[i+6]=skirt*(.035+.17*flank+.09*arcB)*V7.shine;
          map[i+7]=Math.hypot(p.cx,p.cy);
        }
        entry.key=key;entry.map=map;entry.image=ctx.createImageData(cw,ch);
      }
      if(queueWorker(entry,raw,sw,sh,cw,ch))return;
      function sample(x,y,c){
        x=clamp(x,0,sw-1);y=clamp(y,0,sh-1);
        const ix=Math.floor(x),iy=Math.floor(y),jx=Math.min(ix+1,sw-1),jy=Math.min(iy+1,sh-1),fx=x-ix,fy=y-iy;
        return mix(mix(raw[(iy*sw+ix)*4+c],raw[(iy*sw+jx)*4+c],fx),mix(raw[(jy*sw+ix)*4+c],raw[(jy*sw+jx)*4+c],fx),fy)/255;
      }
      const map=entry.map,out=entry.image.data;
      for(let i=0,j=0;i<map.length;i+=8,j+=4){
        const a=map[i+4];if(a<=0){out[j+3]=0;continue}
        const x=map[i],y=map[i+1],cx=map[i+2],cy=map[i+3];
        let rr=sample(x,y,0),gg=sample(x,y,1),bb=sample(x,y,2);
        if(map[i+7]>.001){
          rr=.44*sample(x+cx,y+cy,0)+.38*sample(x+cx*.5,y+cy*.5,0)+.18*rr;
          gg=.13*sample(x+cx*.5,y+cy*.5,1)+.74*gg+.13*sample(x-cx*.5,y-cy*.5,1);
          bb=.44*sample(x-cx,y-cy,2)+.38*sample(x-cx*.5,y-cy*.5,2)+.18*bb;
        }
        const lum=.2126*rr+.7152*gg+.0722*bb,dark=map[i+6]*(.35+.65*lum),spec=map[i+5];
        out[j]=255*clamp(mix(mix(rr,.94,.010)*(1-dark),1,spec));
        out[j+1]=255*clamp(mix(mix(gg,.965,.010)*(1-dark),.995,spec));
        out[j+2]=255*clamp(mix(mix(bb,1,.010)*(1-dark),.992,spec));
        out[j+3]=255*a;
      }
      ctx.putImageData(entry.image,0,0);
      clear(lens);lens.dataset.v7Pixels='ready';lens.dataset.glassRenderer='cpu';
    }catch{pixelFallback(lens)}
  }
  let lastPixelPaint=-Infinity,pixelTimer=0;
  function schedulePixels(){
    if(compact.matches||pixelsFrame||pixelTimer||document.hidden)return;
    const interval=compact.matches?1000/24:1000/45;
    const wait=interval-(performance.now()-lastPixelPaint);
    if(wait>3){pixelTimer=setTimeout(()=>{pixelTimer=0;schedulePixels()},wait);return}
    pixelsFrame=requestAnimationFrame(()=>{
      pixelsFrame=0;if(compact.matches||document.hidden)return;
      lastPixelPaint=performance.now();
      const begin=performance.now();
      // Read the common source bounds and composite its tint only once per optical frame.
      const sceneBounds=sceneCanvas?.getBoundingClientRect();
      const visible=sceneBounds&&sceneBounds.bottom>0&&sceneBounds.top<window.innerHeight&&sceneBounds.width>0&&sceneBounds.height>0;
      if(!visible){pendingTiles.clear();return}
      const sceneReady=scenePane?.dataset.rendered==='true'&&!reduceTransparency.matches&&!contrast.matches&&!forcedColors.matches&&prepareScene(sceneBounds);
      for(const [lens,entry] of pixelLenses)renderSelection(lens,entry,sceneBounds,sceneReady);
      const cost=performance.now()-begin;
      renderCost=renderCost*.8+cost*.2;
      // Adapt sampling density, never IOR, refraction, dispersion or shine.
      const before=quality;
      if(renderCost>15){quality=Math.max(.65,quality-.1);fastFrames=0}
      else if(renderCost<6){if(++fastFrames>=24){quality=Math.min(1,quality+.05);fastFrames=0}}
      else fastFrames=0;
      if(before!==quality||toolBar?.dataset.glassMorph==='moving')schedulePixels();
    });
  }
  document.addEventListener('spoti:fluted-frame',()=>{sceneRevision++;schedulePixels()});
  document.addEventListener('vimo:theme',()=>{preparedRevision=-1;for(const entry of pixelLenses.values())entry.lastDraw='';schedulePixels();for(const [input,entry] of ranges){entry.key='';queueRange(input)}});
  document.querySelectorAll('.header-navigation nav').forEach(nav=>nav.addEventListener('scroll',()=>{const frame=nav.querySelector(':scope > .glass-frame');if(frame)frame.style.transform='translateX('+nav.scrollLeft+'px)';schedulePixels()},{passive:true}));
  document.addEventListener('spoti:glass-restored',()=>{for(const entry of pixelLenses.values())entry.lastDraw='';schedulePixels()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(pixelsFrame)cancelAnimationFrame(pixelsFrame);clearTimeout(pixelTimer);pixelsFrame=pixelTimer=0;pendingTiles.clear()}else{schedulePixels();dispatchWorker()}});
  forcedColors.addEventListener('change',schedulePixels);
  if(scenePane&&'IntersectionObserver' in window){const sourceVisibility=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){for(const e of pixelLenses.values())e.lastDraw='';schedulePixels()}});sourceVisibility.observe(scenePane);}
  // Persistent liquid lens: independent spring-driven edges retain velocity on retarget.
  const segments=[...document.querySelectorAll('.category-tabs,.tool-tabs,.lab-preview-switch,.lab-effects')];
  const lenses=new Map();
  for(const nav of segments){
    const lens=document.createElement('span');
    lens.className='glass-traveller';lens.setAttribute('aria-hidden','true');lens.hidden=true;
    nav.prepend(lens);
    const opticalSelection=nav.matches('.category-tabs,.tool-tabs');
    if(opticalSelection){
      nodes.push(lens);attachPixelLens(lens);
      const frame=document.createElement('span');frame.className='glass-frame';frame.setAttribute('aria-hidden','true');frame.style.transform='translateX('+nav.scrollLeft+'px)';nav.prepend(frame);attachPixelLens(frame);
    }
    lenses.set(nav,{lens,opticalSelection,edges:null,target:null,velocity:[0,0,0,0]});
  }
  let animation=0,lastTime=0;
  const canMove=()=>!document.hidden&&!reducedMotion.matches&&root.dataset.motion!=='paused';
  function paint(state){
    const [l,r,t,b]=state.edges;
    const w=Math.max(1,r-l),h=Math.max(1,b-t);
    if(state.opticalSelection||compact.matches){
      // Bake the target geometry once, then stretch that same optical surface during the spring.
      // This avoids generating five displacement maps for every animation frame.
      const tw=Math.max(1,state.target[1]-state.target[0]),th=Math.max(1,state.target[3]-state.target[2]);
      state.lens.style.width=tw+'px';state.lens.style.height=th+'px';
      state.lens.style.transform='translate3d('+l.toFixed(3)+'px,'+t.toFixed(3)+'px,0) scale('+(w/tw).toFixed(5)+','+(h/th).toFixed(5)+')';
      schedulePixels();
    }else{
      state.lens.style.transform='translate3d('+l.toFixed(3)+'px,'+t.toFixed(3)+'px,0)';
      state.lens.style.width=w.toFixed(3)+'px';state.lens.style.height=h.toFixed(3)+'px';
    }
  }
  function snap(state){state.edges=state.target.slice();state.velocity.fill(0);paint(state)}
  function tick(now){
    animation=0;
    const elapsed=lastTime?Math.min((now-lastTime)/1000,.04):1/60;lastTime=now;
    let moving=false;
    for(const state of lenses.values()){
      if(!state.target||!state.edges||state.lens.hidden)continue;
      if(!canMove()){snap(state);continue}
      const steps=Math.max(1,Math.ceil(elapsed/(1/120))),dt=elapsed/steps;
      // Leading edge moves faster than trailing edge for subtle elastic stretching.
      const direction=(state.target[0]+state.target[1])-(state.edges[0]+state.edges[1]);
      const rates=direction>=0?[16,21,19,19]:[21,16,19,19];
      for(let step=0;step<steps;step++)for(let i=0;i<4;i++){
        const rate=rates[i];
        const acceleration=rate*rate*(state.target[i]-state.edges[i])-2*.93*rate*state.velocity[i];
        state.velocity[i]+=acceleration*dt;
        state.edges[i]+=state.velocity[i]*dt;
      }
      const unsettled=state.edges.some((v,i)=>Math.abs(v-state.target[i])>.12||Math.abs(state.velocity[i])>.5);
      if(unsettled){paint(state);moving=true}else snap(state);
    }
    if(moving)animation=requestAnimationFrame(tick);else lastTime=0;
  }
  function indicator(nav){
    const state=lenses.get(nav);
    const button=nav.querySelector('button[aria-pressed="true"]:not([hidden]),button[aria-selected="true"]:not([hidden])');
    if(!button||!nav.offsetWidth||!button.offsetWidth){
      if(!state.lens.hidden)state.lens.hidden=true;
      if(state.opticalSelection)pixelFallback(state.lens);
      delete nav.dataset.glassTraveller;state.edges=null;state.target=null;state.velocity.fill(0);return;
    }
    const x=button.offsetLeft,y=button.offsetTop,w=button.offsetWidth,h=button.offsetHeight;
    const target=[x,x+w,y,y+h];
    const unchanged=state.target&&target.every((v,i)=>v===state.target[i]);
    state.target=target;
    if(!state.edges||state.lens.hidden||!canMove())snap(state);
    if(state.lens.hidden)state.lens.hidden=false;
    if(state.opticalSelection){paint(state);refresh(state.lens);schedulePixels();}
    nav.dataset.glassTraveller='';
    if(!unchanged&&canMove()&&!animation){lastTime=0;animation=requestAnimationFrame(tick)}
  }

  // Lower tool bar morphs its outer geometry when the category changes.
  const toolBar=document.querySelector('.header-navigation .tool-tabs');
  let morphTimer=0,morphTarget=0;
  function naturalToolWidth(nav){
    const style=getComputedStyle(nav),buttons=[...nav.querySelectorAll(':scope > button:not([hidden])')];
    const n=v=>parseFloat(v)||0;
    const width=buttons.reduce((sum,b)=>sum+b.offsetWidth+n(getComputedStyle(b).marginLeft)+n(getComputedStyle(b).marginRight),0)
      +Math.max(0,buttons.length-1)*n(style.columnGap)+n(style.paddingLeft)+n(style.paddingRight)+n(style.borderLeftWidth)+n(style.borderRightWidth);
    return Math.max(1,Math.min(Math.ceil(width),nav.parentElement.clientWidth||Math.ceil(width)));
  }
  function settleToolMorph(){
    clearTimeout(morphTimer);if(!toolBar)return;
    delete toolBar.dataset.glassMorph;
    for(const entry of pixelLenses.values())if(entry.lens.parentElement===toolBar)entry.lastDraw='';
    schedulePixels();
  }
  function updateToolWidth(){
    if(!toolBar||!toolBar.parentElement.clientWidth)return;
    const next=naturalToolWidth(toolBar);
    if(next===morphTarget)return;
    const animate=!compact.matches&&morphTarget>0&&canMove()&&typeof toolBar.animate==='function';
    morphTarget=next;toolBar.dataset.glassWidth=String(next);
    if(!animate){
      toolBar.style.transition='none';toolBar.style.width=next+'px';
      // Commit the initial width before allowing transitions.
      void toolBar.offsetWidth;toolBar.style.removeProperty('transition');settleToolMorph();return;
    }
    toolBar.dataset.glassMorph='moving';toolBar.style.width=next+'px';
    clearTimeout(morphTimer);morphTimer=setTimeout(settleToolMorph,480);schedulePixels();
  }
  toolBar?.addEventListener('transitionend',event=>{if(event.target===toolBar&&event.propertyName==='width')settleToolMorph()});
  toolBar?.addEventListener('transitioncancel',event=>{if(event.target===toolBar&&event.propertyName==='width')schedulePixels()});
  function updateIndicators(){updateToolWidth();segments.forEach(indicator)}
  let frame=0;
  function schedule(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;updateIndicators();nodes.forEach(refresh)});
  }
  if('ResizeObserver' in window){
    const resize=new ResizeObserver(schedule);
    nodes.filter(n=>!n.matches('.category-tabs,.tool-tabs,.glass-traveller')).forEach(n=>resize.observe(n));
    if(toolBar)resize.observe(toolBar.parentElement);
    for(const nav of segments)for(const button of nav.querySelectorAll('button'))resize.observe(button);
  }
  for(const nav of segments){
    new MutationObserver(schedule).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-pressed','aria-selected','hidden']});
  }
  window.addEventListener('resize',schedule,{passive:true});
  for(const mq of [reduceTransparency,contrast,compact])mq.addEventListener('change',()=>{schedule();schedulePixels()});
  reducedMotion.addEventListener('change',updateIndicators);
  document.addEventListener('spoti:motion',updateIndicators);
  document.addEventListener('visibilitychange',updateIndicators);
  document.addEventListener('spoti:tool',schedule);
  // Only the light position moves, not the artwork or the hit target.
  for(const node of nodes){
    let pointerFrame=0,last;
    node.addEventListener('pointermove',event=>{
      if(event.pointerType!=='mouse'||reducedMotion.matches||root.dataset.motion==='paused')return;
      last=event;if(pointerFrame)return;
      pointerFrame=requestAnimationFrame(()=>{
        pointerFrame=0;if(!last)return;const r=node.getBoundingClientRect();if(!r.width||!r.height)return;
        node.style.setProperty('--glass-x',((last.clientX-r.left)/r.width*100).toFixed(1)+'%');
        node.style.setProperty('--glass-y',((last.clientY-r.top)/r.height*100).toFixed(1)+'%');
      });
    },{passive:true});
    node.addEventListener('pointerleave',()=>{last=null;node.style.removeProperty('--glass-x');node.style.removeProperty('--glass-y')},{passive:true});
  }
  // v7 optical thumb: the native range remains the accessible and interactive input.
  const ranges=new Map(),rangeQueue=new Set();let rangeFrame=0;
  function queueRange(input){if(!input||compact.matches)return;rangeQueue.add(input);if(!rangeFrame)rangeFrame=requestAnimationFrame(()=>{rangeFrame=0;for(const el of rangeQueue)paintRange(el);rangeQueue.clear()});}
  function paintRange(input){
    const entry=ranges.get(input);if(compact.matches)return;if(!entry||input.closest('[hidden]'))return;
    const {wrap,canvas,source}=entry,w=wrap.clientWidth,h=wrap.clientHeight;
    if(w<41||h<22)return;
    const min=Number(input.min||0),max=Number(input.max||100),v=Number(input.value),f=clamp((v-min)/Math.max(.0001,max-min));
    const k=Math.min(devicePixelRatio||1,compact.matches?1:2),cw=Math.round(w*k),ch=Math.round(h*k);
    const isLight=root.dataset.vimoTheme==='light',accent=root.dataset.vimoAccent||'purple';
    const trackPalette=({purple:['#dcd1e9','#39323f','#956dc4','#bca6d8','#f8f6fc','#18141e'],green:['#cfe3d7','#2a3c32','#438862','#9dc9ac','#f3faf6','#101b16'],wine:['#ead0d9','#402b33','#a45a75','#d8a4b7','#fcf5f7','#1d1117']})[accent]||['#dcd1e9','#39323f','#956dc4','#bca6d8','#f8f6fc','#18141e'];
    const key=[cw,ch,f,input.disabled,reduceTransparency.matches,contrast.matches,isLight,accent].join(':');if(key===entry.key)return;
    entry.key=key;if(canvas.width!==cw||canvas.height!==ch){canvas.width=source.width=cw;canvas.height=source.height=ch}
    const c=canvas.getContext('2d'),sc=source.getContext('2d',{willReadFrequently:true});if(!c||!sc)return;
    const cx=20+f*(w-40),cy=h/2;
    const track=ctx=>{ctx.beginPath();ctx.roundRect(0,cy-2.5,w,5,2.5);ctx.fillStyle=trackPalette[isLight?0:1];ctx.fill();ctx.beginPath();ctx.roundRect(0,cy-2.5,Math.max(2,cx),5,2.5);ctx.fillStyle=trackPalette[isLight?2:3];ctx.fill()};
    sc.setTransform(cw/w,0,0,ch/h,0,0);sc.clearRect(0,0,w,h);sc.fillStyle=trackPalette[isLight?4:5];sc.fillRect(0,0,w,h);track(sc);
    c.setTransform(cw/w,0,0,ch/h,0,0);c.clearRect(0,0,w,h);track(c);c.setTransform(1,0,0,1,0,0);
    const raw=sc.getImageData(0,0,cw,ch).data,x0=Math.max(0,Math.floor((cx-21)*cw/w)),x1=Math.min(cw,Math.ceil((cx+21)*cw/w)),im=c.getImageData(x0,0,x1-x0,ch),out=im.data;
    function sample(x,y,j){x=clamp(x*cw/w-.5,0,cw-1);y=clamp(y*ch/h-.5,0,ch-1);const a=Math.floor(x),b=Math.floor(y),xx=Math.min(a+1,cw-1),yy=Math.min(b+1,ch-1),fx=x-a,fy=y-b;return (raw[(b*cw+a)*4+j]*(1-fx)+raw[(b*cw+xx)*4+j]*fx)*(1-fy)+(raw[(yy*cw+a)*4+j]*(1-fx)+raw[(yy*cw+xx)*4+j]*fx)*fy}
    const sd=(x,y)=>distance(x,y,38,22,11);
    for(let y=0;y<ch;y++)for(let x=x0;x<x1;x++){
      const px=(x+.5)*w/cw,py=(y+.5)*h/ch,dx=px-cx,dy=py-cy,d=sd(dx,dy),j=(y*(x1-x0)+x-x0)*4;if(d>1)continue;
      const e=.4+2.5*smooth(0,1,-d/7),nx=(sd(dx+e,dy)-sd(dx-e,dy))/(2*e),ny=(sd(dx,dy+e)-sd(dx,dy-e))/(2*e);
      const rim=smooth(0,1,-d/2)*(1-smooth(0,1,(-d-3)/5)),shift=2+4*rim,ux=px-nx*shift-dx*.06,uy=py-ny*shift-dy*.06;
      const edge=Math.exp(-((d+.22)**2)/.7),facing=-nx*.55-ny*.83,reflect=edge*(.18+.57*smooth(0,1,(facing+.1)/.9)+.26*smooth(0,1,(-facing-.2)/.8)),alpha=1-smooth(0,1,(d+.6)/1.2);
      const a0=out[j+3]/255,a=alpha+a0*(1-alpha);if(!a)continue;
      for(let q=0;q<3;q++){const offset=(1-q)*.45*rim,t=sample(ux+nx*offset,uy+ny*offset,q)*.90+[177,192,218][q]*.10,lit=t*(1-reflect)+250*reflect;out[j+q]=Math.round((out[j+q]*a0*(1-alpha)+lit*alpha)/a)}
      out[j+3]=Math.round(a*255);
    }
    c.putImageData(im,x0,0);
  }
  const rangeObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const e of entries)queueRange(e.target.querySelector('input'))}):null;
  function initRanges(){
    if(compact.matches)return;
    if(!('CanvasRenderingContext2D' in window)||typeof CanvasRenderingContext2D.prototype.roundRect!=='function')return;
    for(const input of document.querySelectorAll('.lab-range input[type=range],.cut-range input[type=range],.vl-range input[type=range],.cut-trim-sliders input[type=range]')){
      if(ranges.has(input))continue;
      const wrap=document.createElement('span'),canvas=document.createElement('canvas');
      wrap.className='v7-range-shell';canvas.setAttribute('aria-hidden','true');
      input.before(wrap);wrap.append(canvas,input);ranges.set(input,{wrap,canvas,source:document.createElement('canvas'),key:''});
      rangeObserver?.observe(wrap);input.addEventListener('input',()=>queueRange(input));input.addEventListener('change',()=>queueRange(input));queueRange(input);
    }
  }
  initRanges();
  // Programmatic updates from the editor's number inputs, presets and reset buttons.
  window.setInterval(()=>{if(document.hidden||compact.matches)return;for(const [input,entry] of ranges){if(!input.isConnected){rangeObserver?.unobserve(entry.wrap);ranges.delete(input)}else if(!input.closest('[hidden]')&&entry.wrap.offsetWidth){const value=[input.value,input.disabled].join(':');if(entry.lastValue!==value){entry.lastValue=value;queueRange(input)}}}},250);
  compact.addEventListener('change',()=>{if(!compact.matches){initRanges();for(const input of ranges.keys())queueRange(input)}else{pendingTiles.clear();for(const lens of pixelLenses.keys())pixelFallback(lens)}});
  document.addEventListener('spoti:tool',initRanges);
  schedule();
})();
