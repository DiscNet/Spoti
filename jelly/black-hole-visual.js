// Source material #49 (mBlackhole2): rectSprite (#652), blackHoleColor
// (1,.4392157,0), _HoleBrightness=0, _Distortion=-1, _DistortionRing=.5,
// _OuterDistRingSize=2.15, _ProximityMod=3.3, _Scale=100.
// Independent WebGL screen-space lens, not the compiled Unity shader.
// Copy only a local patch of the already-rendered arena, then warp it.
// Never sample the active destination texture or read pixels to CPU.
export const LENS_RADIUS=4.5;
const smooth=(x)=>{x=Math.max(0,Math.min(1,x));return x*x*x*(x*(x*6-15)+10)};
export function lensWarp(d,angle,age){const core=1/LENS_RADIUS,t=Math.max(0,Math.min(1,(d-core)/(1-core))),strength=smooth(age/.55),e=Math.sin(Math.PI*t)**2,amount=e*(1-.35*t)*strength;return {r:d+.26*amount,angle:angle+.42*amount*(1+.10*Math.sin(angle*2-age*.8)),mix:1-smooth((t-.58)/.42),strength}}
let lens=null;
function createLens(){
 const surface=document.createElement('canvas'),patch=document.createElement('canvas');
 const gl=surface.getContext('webgl',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});
 if(!gl)return null;
 const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
 const program=gl.createProgram();
 gl.attachShader(program,compile(gl.VERTEX_SHADER,`attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`));
 gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 uv;uniform sampler2D scene;uniform float strength;uniform float age;
 void main(){
  vec2 p=(uv-.5)*2.;float d=length(p),core=1./4.5;
  if(d>=1.){gl_FragColor=vec4(0.);return;}
  float t=clamp((d-core)/(1.-core),0.,1.);
  float angle=d>.00001?atan(p.y,p.x):0.;
  float env=sin(3.14159265*t);env*=env;
  float amount=env*(1.-.35*t)*strength;
  float sr=d+.26*amount;
  float theta=angle+.42*amount*(1.+.10*sin(angle*2.-age*.8));
  vec2 q=vec2(cos(theta),sin(theta))*sr;
  vec3 original=texture2D(scene,uv).rgb;
  vec3 refracted=texture2D(scene,.5+q*.5).rgb;
  float v=clamp((t-.58)/.42,0.,1.);
  float edge=1.-v*v*v*(v*(v*6.-15.)+10.);
  vec3 col=mix(original,refracted,edge*strength);
  // Local emissive glow; no artificial circular border.
  float hd=(d-core-.055)/.078,bd=(d-core-.09)/.175;
  float hot=exp(-hd*hd),bloom=exp(-bd*bd);
  col=mix(col,vec3(1.,.36,.015),bloom*.76*strength*edge);
  col=mix(col,vec3(1.,.84,.24),hot*.88*strength*edge);
  col=mix(col,vec3(0.),1.-smoothstep(core-.009,core+.009,d));
  gl_FragColor=vec4(col,edge);
 }`));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(gl.getUniformLocation(program,'scene'),0);
 return {surface,patch,gl,texture,program,strength:gl.getUniformLocation(program,'strength'),age:gl.getUniformLocation(program,'age')};
}
let fallbackPatch=null;
let fallbackOutput=null;
function fallback(ctx,canvas,h){
 const m=ctx.getTransform(),s=Math.hypot(m.a,m.b),R=h.r*LENS_RADIUS*s,px=h.x*m.a+h.y*m.c+m.e,py=h.x*m.b+h.y*m.d+m.f;
 if(R<1||!Number.isFinite(R))return;
 fallbackPatch??=document.createElement('canvas');fallbackOutput??=document.createElement('canvas');
 const n=Math.max(16,Math.min(192,Math.ceil(R*2)));
 if(fallbackPatch.width!==n||fallbackPatch.height!==n){fallbackPatch.width=fallbackPatch.height=fallbackOutput.width=fallbackOutput.height=n}
 const g=fallbackPatch.getContext('2d',{willReadFrequently:true}),out=fallbackOutput.getContext('2d');
 g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,px-R),top=Math.max(0,py-R),right=Math.min(canvas.width,px+R),bottom=Math.min(canvas.height,py+R);
 if(right<=left||bottom<=top)return;
 g.drawImage(canvas,left,top,right-left,bottom-top,(left-px+R)*n/(2*R),(top-py+R)*n/(2*R),(right-left)*n/(2*R),(bottom-top)*n/(2*R));
 try{
 const src=g.getImageData(0,0,n,n).data,img=out.createImageData(n,n),dst=img.data,core=1/LENS_RADIUS,age=h.age||0;
 const orange=[255,92,4],yellow=[255,214,61];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const dx=(x+.5)*2/n-1,dy=(y+.5)*2/n-1,d=Math.hypot(dx,dy),i=(y*n+x)*4;if(d>=1)continue;
  const w=lensWarp(d,Math.atan2(dy,dx),age),sx=Math.max(0,Math.min(n-1,(1+Math.cos(w.angle)*w.r)*n/2-.5)),sy=Math.max(0,Math.min(n-1,(1+Math.sin(w.angle)*w.r)*n/2-.5));
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(n-1,x0+1),y1=Math.min(n-1,y0+1),fx=sx-x0,fy=sy-y0;
  const hot=Math.exp(-Math.pow((d-core-.055)/.078,2)),bloom=Math.exp(-Math.pow((d-core-.09)/.175,2)),black=1-smooth((d-core+.009)/.018),mix=w.mix*w.strength;
  for(let c=0;c<3;c++){const a=src[(y0*n+x0)*4+c]*(1-fx)+src[(y0*n+x1)*4+c]*fx,b=src[(y1*n+x0)*4+c]*(1-fx)+src[(y1*n+x1)*4+c]*fx;
   let value=src[i+c]*(1-mix)+(a*(1-fy)+b*fy)*mix;let k=bloom*.76*mix;value=value*(1-k)+orange[c]*k;k=hot*.88*mix;value=value*(1-k)+yellow[c]*k;dst[i+c]=value*(1-black)}
  dst[i+3]=255*w.mix;
 }
 out.putImageData(img,0,0);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(fallbackOutput,px-R,py-R,2*R,2*R);ctx.restore()
 }catch{ctx.save();ctx.translate(h.x,h.y);const r=h.r,g=ctx.createRadialGradient(0,0,r,0,0,r*3);g.addColorStop(0,'#ffbf39');g.addColorStop(1,'#ff790000');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r*3,0,Math.PI*2);ctx.fill();ctx.fillStyle='#000';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore()}
}
export function renderHoleLens(ctx,canvas,h){
 if(lens===null){try{lens=createLens()||false}catch{lens=false}}
 if(!lens||lens.gl.isContextLost()){fallback(ctx,canvas,h);return}
 const transform=ctx.getTransform(),outer=h.r*LENS_RADIUS;
 const dpr=Math.hypot(transform.a,transform.b),px=h.x*transform.a+h.y*transform.c+transform.e,py=h.x*transform.b+h.y*transform.d+transform.f;
 const diameter=outer*2*dpr;if(!Number.isFinite(diameter)||diameter<2)return;
 const x=px-diameter/2,y=py-diameter/2;
 if(x>canvas.width||y>canvas.height||x+diameter<0||y+diameter<0)return;
 const n=Math.max(16,Math.min(512,Math.ceil(diameter))),{surface,patch,gl,texture,strength,age}=lens;
 if(surface.width!==n||surface.height!==n){surface.width=surface.height=n;patch.width=patch.height=n}
 const g=patch.getContext('2d');g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(canvas.width,x+diameter),bottom=Math.min(canvas.height,y+diameter);
 if(right>left&&bottom>top)g.drawImage(canvas,left,top,right-left,bottom-top,(left-x)*n/diameter,(top-y)*n/diameter,(right-left)*n/diameter,(bottom-top)*n/diameter);
 try{gl.viewport(0,0,n,n);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,patch);gl.uniform1f(strength,smooth((h.age||0)/.55));gl.uniform1f(age,h.age||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(gl.getError()!==gl.NO_ERROR)throw Error('Lens WebGL error');ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,x,y,diameter,diameter);ctx.restore()}catch{fallback(ctx,canvas,h)}
}
