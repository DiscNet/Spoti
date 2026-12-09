// Source material #49 (mBlackhole2): rectSprite (#652), blackHoleColor
// (1,.4392157,0), _HoleBrightness=0, _Distortion=-1, _DistortionRing=.5,
// _OuterDistRingSize=2.15, _ProximityMod=3.3, _Scale=100.
// Independent WebGL screen-space lens, not the compiled Unity shader.
// Copy only a local patch of the already-rendered arena, then warp it.
// Never sample the active destination texture or read pixels to CPU.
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
  vec2 p=(uv-.5)*2.;float d=length(p),core=1./5.;
  if(d>=1.){gl_FragColor=vec4(0.);return;}
  float t=clamp((d-core)/(1.-core),0.,1.);
  float angle=atan(p.y,p.x);
  // Separate a strong folded lens annulus from the emissive inner ring.
  // The outer boundary returns continuously to the original scene UVs.
  float edge=1.-smoothstep(.76,1.,t);
  float fold=sin(t*6.2831853);
  float displacement=(.47*fold+.16*sin(t*12.56637))*edge*strength;
  float srcR=clamp(d+displacement,core*.3,1.);
  float turn=(.82*sin(t*3.14159265)+.18*sin(t*9.424778))*edge*strength;
  turn*=1.+.13*sin(angle*3.-age*.9);
  vec2 q=vec2(cos(angle+turn),sin(angle+turn))*srcR;
  vec3 col=texture2D(scene,clamp(.5+q*.5,0.,1.)).rgb;
  // Sample both sides of the warped ring to emphasize real scene curvature.
  vec2 side=vec2(cos(angle+turn),sin(angle+turn))*.022;
  vec3 c1=texture2D(scene,clamp(.5+q*.5+side,0.,1.)).rgb;
  vec3 c2=texture2D(scene,clamp(.5+q*.5-side,0.,1.)).rgb;
  float ridge=exp(-pow((t-.68)/.075,2.)),lip=exp(-pow((t-.84)/.044,2.));
  col=mix(col,c1,ridge*.28*strength);
  col+=abs(c1-c2)*ridge*.8*strength;
  col=mix(col,col*.62,ridge*.38*strength);
  col=mix(col,min(vec3(1.),col*1.38+vec3(.035,.055,.075)),lip*.62*strength);
  // Inner glow does not obscure the outer lensed scene.
  float ripple=.9+.1*sin(angle*3.+t*17.-age*1.5);
  float hot=exp(-pow((t-.085)/.105,2.))*ripple;
  float bloom=exp(-pow((t-.11)/.205,2.));
  col=mix(col,vec3(1.,.34,.015),bloom*.82);
  col=mix(col,vec3(1.,.86,.30),hot*.96);
  col=mix(col,vec3(0.),1.-smoothstep(core-.005,core+.008,d));
  gl_FragColor=vec4(col,1.-smoothstep(.93,1.,d));
 }`));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(gl.getUniformLocation(program,'scene'),0);
 return {surface,patch,gl,texture,program,strength:gl.getUniformLocation(program,'strength'),age:gl.getUniformLocation(program,'age')};
}
let fallbackPatch=null;
function fallback(ctx,canvas,h){
 const m=ctx.getTransform(),s=Math.hypot(m.a,m.b),R=h.r*5*s,px=h.x*m.a+h.y*m.c+m.e,py=h.x*m.b+h.y*m.d+m.f;
 if(R<1||!Number.isFinite(R))return;
 fallbackPatch??=document.createElement('canvas');const n=Math.max(16,Math.min(512,Math.ceil(R*2)));
 if(fallbackPatch.width!==n||fallbackPatch.height!==n){fallbackPatch.width=n;fallbackPatch.height=n}
 const g=fallbackPatch.getContext('2d');g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,px-R),top=Math.max(0,py-R),right=Math.min(canvas.width,px+R),bottom=Math.min(canvas.height,py+R);
 if(right<=left||bottom<=top)return;
 g.drawImage(canvas,left,top,right-left,bottom-top,(left-px+R)*n/(2*R),(top-py+R)*n/(2*R),(right-left)*n/(2*R),(bottom-top)*n/(2*R));
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.translate(px,py);
 const r=h.r*s,core=.2,steps=32,strength=Math.min(1,Math.max(0,(h.age||0)*5));
 for(let k=steps-1;k>=0;k--){
  const t=(k+.5)/steps,d=core+(1-core)*t,edge=1-Math.max(0,Math.min(1,(t-.76)/.24));
  const src=Math.max(.06,Math.min(1,d+(.47*Math.sin(t*2*Math.PI)+.16*Math.sin(t*4*Math.PI))*edge*strength));
  const scale=d/src,turn=(.82*Math.sin(t*Math.PI)+.18*Math.sin(t*3*Math.PI))*edge*strength;
  const outer=R*(core+(1-core)*(k+1)/steps),inner=R*(core+(1-core)*k/steps);
  ctx.save();ctx.beginPath();ctx.arc(0,0,outer+.3,0,Math.PI*2);ctx.arc(0,0,Math.max(0,inner-.3),0,Math.PI*2,true);ctx.clip();
  ctx.globalAlpha=Math.min(1,(1-d)/.07);ctx.rotate(-turn);ctx.drawImage(fallbackPatch,-R*scale,-R*scale,R*2*scale,R*2*scale);ctx.restore()
 }
 const fold=ctx.createRadialGradient(0,0,r,0,0,R);
 fold.addColorStop(0,'#00000000');fold.addColorStop(.60,'#00000000');fold.addColorStop(.68,'#0d1d3738');fold.addColorStop(.76,'#00000000');fold.addColorStop(.84,'#b2d5ff45');fold.addColorStop(.90,'#00000000');fold.addColorStop(1,'#00000000');
 ctx.fillStyle=fold;ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.fill();
 const glow=ctx.createRadialGradient(0,0,r*.9,0,0,R);
 glow.addColorStop(0,'#ffdd55');glow.addColorStop(.12,'#ffd32aef');glow.addColorStop(.27,'#ff7800aa');glow.addColorStop(.46,'#ff790015');glow.addColorStop(.56,'#ff790000');glow.addColorStop(1,'#ff790000');
 ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.fill();ctx.fillStyle='#000';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore()
}
export function renderHoleLens(ctx,canvas,h){
 if(lens===null){try{lens=createLens()||false}catch{lens=false}}
 if(!lens||lens.gl.isContextLost()){fallback(ctx,canvas,h);return}
 const transform=ctx.getTransform(),outer=h.r*5;
 const dpr=Math.hypot(transform.a,transform.b),px=h.x*transform.a+h.y*transform.c+transform.e,py=h.x*transform.b+h.y*transform.d+transform.f;
 const diameter=outer*2*dpr;if(!Number.isFinite(diameter)||diameter<2)return;
 const x=px-diameter/2,y=py-diameter/2;
 if(x>canvas.width||y>canvas.height||x+diameter<0||y+diameter<0)return;
 const n=Math.max(16,Math.min(512,Math.ceil(diameter))),{surface,patch,gl,texture,strength,age}=lens;
 if(surface.width!==n||surface.height!==n){surface.width=surface.height=n;patch.width=patch.height=n}
 const g=patch.getContext('2d');g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(canvas.width,x+diameter),bottom=Math.min(canvas.height,y+diameter);
 if(right>left&&bottom>top)g.drawImage(canvas,left,top,right-left,bottom-top,(left-x)*n/diameter,(top-y)*n/diameter,(right-left)*n/diameter,(bottom-top)*n/diameter);
 try{gl.viewport(0,0,n,n);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,patch);gl.uniform1f(strength,Math.min(1,Math.max(0,h.age*5)));gl.uniform1f(age,h.age||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(gl.getError()!==gl.NO_ERROR)throw Error('Lens WebGL error');ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,x,y,diameter,diameter);ctx.restore()}catch{fallback(ctx,canvas,h)}
}
