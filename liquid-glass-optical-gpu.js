/* Optical Lab 07 optimized — adapted to the VimoBr live header texture.
 * Same analytic surface and spectral coefficients as liquid-glass-optimized.html.
 * Direct composited GPU surfaces, reusable scene textures, transparent output tiles.
 */
(() => {
 'use strict';
 function createGPU(surface){
  const gl=surface.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false,depth:false,stencil:false,preserveDrawingBuffer:false});
  if(!gl)return null;
  const vert='attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.,1.);}';
  const frag=
  'precision highp float;\n'+
  'uniform sampler2D uScene;uniform vec2 uSize,uResolution,uOrigin,uSceneScale,uViewport,uLight;uniform vec4 uRect;uniform vec3 uParam;uniform float uIOR,uDepth,uBevel,uZoom,uDisp,uShine;\n'+
  'float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}\n'+
  'float nonCircle(vec2 b,float r){return smoothstep(.01,.12,(max(b.x,b.y)-r)/max(max(b.x,b.y),1.));}\n'+
  'vec2 grad(vec2 p,vec2 b,float r,float d){float form=nonCircle(b,r);float blend=form*smoothstep(1.,min(b.x,b.y)*.65,-d);float e=mix(.45,max(3.,min(b.x,b.y)*.34),blend);vec2 g=vec2(sd(p+vec2(e,0.),b,r)-sd(p-vec2(e,0.),b,r),sd(p+vec2(0.,e),b,r)-sd(p-vec2(0.,e),b,r))/(2.*e);return mix(g/max(length(g),.0001),g,form);}\n'+
  'vec3 sampleScene(vec2 p){return texture2D(uScene,clamp((uOrigin+p*uSceneScale)/uSize,vec2(.0005),vec2(.9995))).rgb;}\n'+
  'vec2 offsetRay(vec3 n,float ior,float travel){vec3 t=refract(vec3(0.,0.,-1.),n,1./max(1.,ior));return t.xy/max(.22,-t.z)*travel;}\n'+
  'void main(){vec2 p=gl_FragCoord.xy/uResolution;p.y=uViewport.y-p.y;vec2 local=p-uRect.xy,halfSize=uRect.zw*.5;float r=min(uParam.x,min(halfSize.x,halfSize.y)),d=sd(local,halfSize,r);if(d>.55){gl_FragColor=vec4(0.);return;}float coverage=1.-smoothstep(-.55,.55,d);float bevel=min(uBevel*uParam.y,min(halfSize.x,halfSize.y)*.83);float s=clamp(-d/max(1.,bevel),0.,1.);vec2 outward=grad(local,halfSize,r,d);float softCore=nonCircle(halfSize,r)*min(halfSize.x,halfSize.y)*.22;vec2 radial=local/max(sqrt(dot(local,local)+softCore*softCore),.0001);\n'+
  'float rim=smoothstep(.02,.24,s)*(1.-smoothstep(.38,.84,s));float shoulder=smoothstep(.10,.34,s)*(1.-smoothstep(.22,.56,s));float core=smoothstep(.34,.9,s);vec3 edgeNormal=normalize(vec3(outward*(2.45+2.3*rim+0.8*shoulder),1.0+0.12*core));float thickness=uDepth*uParam.z*(.72+.26*rim+.08*shoulder);float limit=bevel*(.34+.22*rim);vec2 magnify=-local*(uZoom*.0022+uZoom*.0056*core);float amount=min(length(offsetRay(edgeNormal,uIOR,thickness)),limit);vec2 base=-outward*amount*(0.14+1.15*rim+.18*shoulder);vec2 pinch=-radial*amount*(0.05+.17*core);\n'+
  'float chroma=uDisp*2.8*(.08+.92*rim+.10*shoulder)*(1.-.96*core)*clamp(thickness/45.,0.,1.2)*smoothstep(1.,1.15,uIOR);vec2 ca=outward*chroma;vec2 uv=p+magnify+base+pinch;vec3 c0=sampleScene(uv),through=c0;if(chroma>.001){vec3 cp=sampleScene(uv+ca),ch=sampleScene(uv+ca*.5),cm=sampleScene(uv-ca),cl=sampleScene(uv-ca*.5);through=vec3(.44*cp.r+.38*ch.r+.18*c0.r,.13*ch.g+.74*c0.g+.13*cl.g,.44*cm.b+.38*cl.b+.18*c0.b);}\n'+
  'vec2 ld=normalize(uLight);float facing=dot(outward,ld),arcA=smoothstep(.05,.94,facing),arcB=smoothstep(.22,.98,-facing),flank=1.-abs(facing);float pxWidth=max(1./uResolution.x,1./uResolution.y),edgeWidth=max(.64,pxWidth*.85),ed=(d+.14)/edgeWidth,edge=exp(-ed*ed),sk=(d+.62)/max(1.25,pxWidth),skirt=exp(-sk*sk),lum=dot(through,vec3(.2126,.7152,.0722));float dark=skirt*(.035+.17*flank+.09*arcB)*(.35+.65*lum)*uShine,spec=edge*(.10+.71*arcA+.51*arcB)*uShine,halo=skirt*(.07*arcA+.035*arcB)*uShine;vec3 glass=mix(through,vec3(.94,.965,1.),.010)*(1.-dark);glass=mix(glass,vec3(1.,.995,.992),clamp(spec+halo,0.,.93));gl_FragColor=vec4(clamp(glass,0.,1.),coverage);}';
  function compile(type,source){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader}
  const program=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,vert),fs=compile(gl.FRAGMENT_SHADER,frag);
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vs);gl.deleteShader(fs);gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(program,'aPosition');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value);
  const u={};for(const name of ['uScene','uSize','uResolution','uOrigin','uSceneScale','uViewport','uLight','uRect','uParam','uIOR','uDepth','uBevel','uZoom','uDisp','uShine'])u[name]=gl.getUniformLocation(program,name);
  gl.uniform1i(u.uScene,0);gl.uniform1f(u.uIOR,1.90);gl.uniform1f(u.uDepth,65);gl.uniform1f(u.uBevel,45);gl.uniform1f(u.uZoom,15);gl.uniform1f(u.uDisp,1.70);gl.uniform1f(u.uShine,1);
  let ready=false,lastRevision=-1,tw=0,th=0,lost=false;
  surface.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;ready=false});
  // Re-create the resources lazily after context restoration.
  surface.addEventListener('webglcontextrestored',()=>{lost=true});
  return {
   draw({scene,revision,box,bg,w,h,cw,ch,ctx,light,radius}){
    if(lost||gl.isContextLost())return false;
    if(cw<1||ch<1)return false;
    if(surface.width!==cw||surface.height!==ch){surface.width=cw;surface.height=ch}
    gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    if(!ready||tw!==scene.width||th!==scene.height){
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene);
     tw=scene.width;th=scene.height;ready=true;lastRevision=revision;
    }else if(lastRevision!==revision){
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,scene);lastRevision=revision;
    }
    gl.viewport(0,0,cw,ch);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uSize,bg.width,bg.height);gl.uniform2f(u.uOrigin,box.left-bg.left,box.top-bg.top);
    gl.uniform2f(u.uSceneScale,box.width/w,box.height/h);
    gl.uniform2f(u.uResolution,cw/w,ch/h);gl.uniform2f(u.uViewport,w,h);
    gl.uniform2f(u.uLight,light?.[0]??-.64,light?.[1]??-.77);
    gl.uniform4f(u.uRect,w/2,h/2,w,h);gl.uniform3f(u.uParam,Math.max(0,Math.min(radius??Math.min(w,h)/2,Math.min(w,h)/2)),h<=60?.63:h<=85?.78:1,h<=60?.65:h<=85?.8:1);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    // The browser composites the WebGL canvas directly, without a readback.
    return true;
   }
  };
 }
 const renderers=new WeakMap();
 window.VimoGlassOptimized={
  draw(options){
   const surface=options.surface;if(!surface)return false;
   let entry=renderers.get(surface);
   if(!entry){
    entry={gpu:null,failed:false};renderers.set(surface,entry);
    surface.addEventListener('webglcontextrestored',()=>{renderers.delete(surface);document.dispatchEvent(new Event('spoti:glass-restored'))});
   }
   if(entry.failed)return false;
   try{entry.gpu??=createGPU(surface);if(!entry.gpu||!entry.gpu.draw(options)){entry.failed=true;return false}return true}catch{entry.failed=true;return false}
  }
 };
})();
