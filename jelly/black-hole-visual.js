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
 gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 uv;uniform sampler2D scene;uniform float strength;
 void main(){
  vec2 p=(uv-.5)*2.;float d=length(p),core=1./2.15;
  if(d>1.){gl_FragColor=vec4(0.);return;}
  float t=clamp((d-core)/(1.-core),0.,1.);
  float displacement=.5*strength*pow(1.-t,2.)*sin(t*3.14159265*.5+.35);
  vec2 sampleUV=.5+p*(1.+displacement)*.5;
  vec3 col=texture2D(scene,clamp(sampleUV,0.,1.)).rgb;
  float rim=exp(-pow((d-core-.018)/.025,2.));
  col=mix(col,vec3(1.,.4392157,0.),rim*.88);
  col=mix(col,vec3(0.),1.-smoothstep(core-.012,core+.006,d));
  float a=1.-smoothstep(.91,1.,d);
  gl_FragColor=vec4(col,a);
 }`));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(gl.getUniformLocation(program,'scene'),0);
 return {surface,patch,gl,texture,program,strength:gl.getUniformLocation(program,'strength')};
}
function fallback(ctx,h){
 ctx.save();ctx.translate(h.x,h.y);const r=h.r,g=ctx.createRadialGradient(0,0,r*.96,0,0,r*2.15);g.addColorStop(0,'#ff7000cc');g.addColorStop(.12,'#ff700035');g.addColorStop(1,'#ff700000');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r*2.15,0,Math.PI*2);ctx.fill();ctx.fillStyle='#000';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore()
}
export function renderHoleLens(ctx,canvas,h){
 if(lens===null){try{lens=createLens()||false}catch{lens=false}}
 if(!lens||lens.gl.isContextLost()){fallback(ctx,h);return}
 const transform=ctx.getTransform(),outer=h.r*2.15;
 const dpr=Math.hypot(transform.a,transform.b),px=h.x*transform.a+h.y*transform.c+transform.e,py=h.x*transform.b+h.y*transform.d+transform.f;
 const diameter=outer*2*dpr;if(!Number.isFinite(diameter)||diameter<2)return;
 const x=px-diameter/2,y=py-diameter/2;
 if(x>canvas.width||y>canvas.height||x+diameter<0||y+diameter<0)return;
 const n=Math.max(16,Math.min(512,Math.ceil(diameter))),{surface,patch,gl,texture,strength}=lens;
 if(surface.width!==n||surface.height!==n){surface.width=surface.height=n;patch.width=patch.height=n}
 const g=patch.getContext('2d');g.clearRect(0,0,n,n);g.fillStyle='#201c35';g.fillRect(0,0,n,n);
 const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(canvas.width,x+diameter),bottom=Math.min(canvas.height,y+diameter);
 if(right>left&&bottom>top)g.drawImage(canvas,left,top,right-left,bottom-top,(left-x)*n/diameter,(top-y)*n/diameter,(right-left)*n/diameter,(bottom-top)*n/diameter);
 try{gl.viewport(0,0,n,n);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,patch);gl.uniform1f(strength,Math.min(1,Math.max(0,h.age*5)));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(surface,x,y,diameter,diameter);ctx.restore()}catch{fallback(ctx,h)}
}
