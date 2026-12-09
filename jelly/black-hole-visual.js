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
 gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 uv;uniform sampler2D scene;uniform float strength;uniform float age;
 void main(){
  vec2 p=(uv-.5)*2.;float d=length(p),core=1./4.3;
  if(d>1.){gl_FragColor=vec4(0.);return;}
  float t=clamp((d-core)/(1.-core),0.,1.);
  float angle=atan(p.y,p.x),fade=pow(1.-t,1.5);
  float bend=.68*strength*fade*sin(3.14159265*t+.55);
  float turn=.34*strength*fade*(1.+.13*sin(angle*3.-age*.9));
  float cs=cos(turn),sn=sin(turn);
  vec2 warped=mat2(cs,-sn,sn,cs)*p*(1.+bend);
  vec3 col=texture2D(scene,clamp(.5+warped*.5,0.,1.)).rgb;
  float ripple=.84+.16*sin(angle*3.+t*13.-age*1.5);
  float hot=exp(-pow((d-core-.10)/.13,2.))*ripple;
  float bloom=exp(-pow((d-core-.15)/.28,2.));
  float fold=exp(-pow((d-core-.44)/.065,2.))*.18;
  col=mix(col,col*.72+vec3(.15,.19,.25),fold*strength);
  col=mix(col,vec3(1.,.40,.025),bloom*.83);
  col=mix(col,vec3(1.,.85,.24),hot*.94);
  col=mix(col,vec3(0.),1.-smoothstep(core-.006,core+.008,d));
  gl_FragColor=vec4(col,1.-smoothstep(.86,1.,d));
 }`));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(gl.getUniformLocation(program,'scene'),0);
 return {surface,patch,gl,texture,program,strength:gl.getUniformLocation(program,'strength'),age:gl.getUniformLocation(program,'age')};
}
let fallbackPatch=null;
function fallback(ctx,canvas,h){
 // Canvas-only devices also warp the scene, using nested annular samples.
 const m=ctx.getTransform(),s=Math.hypot(m.a,m.b),R=h.r*4.3*s,px=h.x*m.a+h.y*m.c+m.e,py=h.x*m.b+h.y*m.d+m.f;
 if(R<1||!Number.isFinite(R))return;
 fallbackPatch??=document.createElement('canvas');const n=Math.max(16,Math.min(384,Math.ceil(R*2)));
 if(fallbackPatch.width!==n){fallbackPatch.width=n;fallbackPatch.height=n}
 const g=fallbackPatch.getContext('2d');g.clearRect(0,0,n,n);g.drawImage(canvas,px-R,py-R,2*R,2*R,0,0,n,n);
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.translate(px,py);
 for(let k=0;k<12;k++){const outer=R*(1-k/13),inner=R*(1-(k+1)/13),f=1+.42*Math.sin(k/13*Math.PI);
  ctx.save();ctx.beginPath();ctx.arc(0,0,outer,0,Math.PI*2);ctx.arc(0,0,inner,0,Math.PI*2,true);ctx.clip();ctx.rotate(k*.025);ctx.drawImage(fallbackPatch,-R*f,-R*f,R*2*f,R*2*f);ctx.restore()
 }
 const r=h.r*s,glow=ctx.createRadialGradient(0,0,r*.9,0,0,R);glow.addColorStop(0,'#ffdb55');glow.addColorStop(.16,'#ffc12be8');glow.addColorStop(.38,'#ff7500b8');glow.addColorStop(.68,'#ff790037');glow.addColorStop(1,'#ff790000');
 ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.fill();ctx.fillStyle='#000';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore()
}
export function renderHoleLens(ctx,canvas,h){
 if(lens===null){try{lens=createLens()||false}catch{lens=false}}
 if(!lens||lens.gl.isContextLost()){fallback(ctx,canvas,h);return}
 const transform=ctx.getTransform(),outer=h.r*4.3;
 const dpr=Math.hypot(transform.a,transform.b),px=h.x*transform.a+h.y*transform.c+transform.e,py=h.x*transform.b+h.y*transform.d+transform.f;
 const diameter=outer*2*dpr;if(!Number.isFinite(diameter)||diameter<2)return;
 const x=px-diameter/2,y=py-diameter/2;
 if(x>canvas.width||y>canvas.height||x+diameter<0||y+diameter<0)return;
 const n=Math.max(16,Math.min(512,Math.ceil(diameter))),{surface,patch,gl,texture,strength,age}=lens;
 if(surface.width!==n||surface.height!==n){surface.width=surface.height=n;patch.width=patch.height=n}
 const g=patch.getContext('2d');g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(canvas.width,x+diameter),bottom=Math.min(canvas.height,y+diameter);
 if(right>left&&bottom>top)g.drawImage(canvas,left,top,right-left,bottom-top,(left-x)*n/diameter,(top-y)*n/diameter,(right-left)*n/diameter,(bottom-top)*n/diameter);
 try{gl.viewport(0,0,n,n);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,patch);gl.uniform1f(strength,Math.min(1,Math.max(0,h.age*5)));gl.uniform1f(age,h.age||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,x,y,diameter,diameter);ctx.restore()}catch{fallback(ctx,canvas,h)}
}
