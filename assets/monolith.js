import { CAMERA, REST_POSE, createMonolithFaces, projectFaces, shadeFace } from './monolith-geometry.js?v=2';

const root=document.documentElement;
const faces=createMonolithFaces();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,dt,rate)=>a+(b-a)*(1-Math.exp(-dt*rate));
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

function softwareRenderer(canvas) {
  const context=canvas.getContext('2d',{alpha:true});
  if(!context)return null;
  return {
    resize(w,h,dpr){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)},
    draw(pose){
      const w=canvas.width,h=canvas.height;
      context.clearRect(0,0,w,h);
      const visible=projectFaces(faces,pose,w,h);
      function path(points){
        context.moveTo(...points[0]);
        for(const p of points.slice(1))context.lineTo(...p);
        context.closePath();
      }
      function gradientFor(face,flat=false){
        const rgb=shadeFace(face),points=face.points;
        const low=Math.min(...points.map(p=>p[1])),high=Math.max(...points.map(p=>p[1]));
        const gradient=flat
          ? context.createLinearGradient(w*.20,h*.12,w*.76,h*.94)
          : context.createLinearGradient(points[0][0],low,points[0][0]+Math.max(1,w*.16),Math.max(low+1,high));
        const color=amount=>'rgb('+rgb.map(v=>Math.round(clamp(v*amount,0,255))).join(',')+')';
        gradient.addColorStop(0,color(1.13));gradient.addColorStop(1,color(.90));
        return gradient;
      }
      // The coplanar ribbon faces share the same plane. Fill each material as a
      // compound path so triangulation edges never become visible seams.
      for(const face of visible.filter(f=>f.material!==0&&f.material!==4)){
        const gradient=gradientFor(face);
        context.beginPath();path(face.points);
        context.fillStyle=gradient;context.fill();
        context.strokeStyle=gradient;context.lineWidth=.50;context.stroke();
      }
      for (const material of [0,4]) {
        const flat=visible.filter(f=>f.material===material);
        if(flat.length){
          context.beginPath();for(const face of flat)path(face.points);
          context.fillStyle=gradientFor(flat[0],true);context.fill();
        }
      }
    }
  };
}

function webglRenderer(THREE,canvas,context,options) {
  const renderer=new THREE.WebGLRenderer({canvas,context,...options});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.09;
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(CAMERA.fov,1,.1,25);
  camera.position.z=CAMERA.z;
  const geometry=new THREE.BufferGeometry(), positions=[],normals=[];
  // Five material batches, rather than one draw call per face.
  for(let material=0;material<5;material++){
    const start=positions.length/3;
    for(const face of faces.filter(face=>face.material===material)){
      for(const index of [0,1,2,0,2,3]){
        positions.push(...face.vertices[index]);normals.push(...face.normal);
      }
    }
    geometry.addGroup(start,positions.length/3-start,material);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.computeBoundingSphere();
  const materials=[
    new THREE.MeshStandardMaterial({color:0x9b9da8,metalness:.68,roughness:.49,envMapIntensity:1.05}),
    new THREE.MeshStandardMaterial({color:0xc2c0cd,metalness:.78,roughness:.31,envMapIntensity:1.12}),
    new THREE.MeshStandardMaterial({color:0x575a68,metalness:.70,roughness:.43,envMapIntensity:1.02}),
    new THREE.MeshStandardMaterial({color:0x594171,metalness:.67,roughness:.45,envMapIntensity:.94}),
    new THREE.MeshStandardMaterial({color:0x896bad,metalness:.64,roughness:.44,envMapIntensity:1.05})
  ];
  const mesh=new THREE.Mesh(geometry,materials);mesh.rotation.order='ZYX';scene.add(mesh);
  scene.add(new THREE.HemisphereLight(0xe8eaf0,0x343239,1.1));
  function light(color,intensity,x,y,z){
    const lamp=new THREE.DirectionalLight(color,intensity);lamp.position.set(x,y,z);scene.add(lamp);
  }
  light(0xe8ebf3,2.0,-4,6,7); light(0xd7d9e0,.8,4,1,3); light(0xe4d7f7,1.25,2,4,-5);

  // Physically based reflections from procedural softboxes, not an image.
  // This room exists only during the one-time reflection bake.
  const room=new THREE.Scene();room.background=new THREE.Color(0x27292e);
  const panels=[];
  function panel(x,y,z,w,h,intensity,tint=0xffffff){
    const material=new THREE.MeshBasicMaterial({color:new THREE.Color(tint).multiplyScalar(intensity),toneMapped:false,side:THREE.DoubleSide});
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
    plane.position.set(x,y,z);plane.lookAt(0,0,0);room.add(plane);panels.push(plane);
  }
  panel(-3.8,4.1,5.3,5.3,3.2,2.9,0xf0f1f7);
  panel(5.0,.6,2.4,1.25,5.7,2.4,0xe8ebf0);
  panel(.6,4.0,-5.5,4.4,1.25,2.1,0xebdff8);
  panel(-3.1,-2.0,2.8,2.1,2.1,.48,0xb5b8c2);
  let reflection;
  const pmrem=new THREE.PMREMGenerator(renderer);
  try {reflection=pmrem.fromScene(room,.04,.1,20);scene.environment=reflection.texture}
  catch { /* Direct studio lighting remains available on limited GPUs. */ }
  finally {pmrem.dispose();for(const plane of panels){plane.geometry.dispose();plane.material.dispose()}}
  return {
    resize(w,h,dpr){
      renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
      camera.aspect=w/h;camera.updateProjectionMatrix();
    },
    draw(pose){mesh.rotation.set(pose.x,pose.y,pose.z,'ZYX');renderer.render(scene,camera)},
    dispose(){geometry.dispose();for(const material of materials)material.dispose();reflection?.dispose();renderer.dispose()}
  };
}

export function mountMonolith() {
  const art=document.querySelector('#panel-spotify .monolith-art');
  const preview=art?.querySelector('.monolith-preview');
  const player=document.getElementById('player'), result=document.getElementById('result');
  if(!art||!preview||!player)return;
  const fallback=softwareRenderer(preview);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width:760px),(pointer:coarse)');
  const pose={...REST_POSE};
  let gpu=null,gpuCanvas=null,attempted=false,loading=false,visible=false,frame=0,last=0;
  let width=0,height=0,dpr=1,yaw=REST_POSE.y,pitch=REST_POSE.x,hoverX=0,hoverY=0,velocity=0,drag=null;
  const enabled=()=>visible&&!document.hidden&&!reduced.matches&&root.dataset.motion==='playing';
  const playing=()=>!player.paused&&!player.ended&&!player.error;
  const targetSpeed=()=>playing()? .23 : root.dataset.track==='preparing'? .09 : 0;
  function measure(){
    const w=art.clientWidth,h=art.clientHeight;
    if(w<2||h<2)return false;
    const nextDpr=Math.min(devicePixelRatio||1,compact.matches?1.25:1.5,960/Math.max(w,h));
    if(width!==w||height!==h||dpr!==nextDpr){
      width=w;height=h;dpr=nextDpr;
      fallback?.resize(width,height,dpr);gpu?.resize(width,height,dpr);
    }
    return true;
  }
  function draw(){
    if(!visible||document.hidden||width<2||height<2)return;
    if(gpu){try{gpu.draw(pose)}catch{discardGPU()}}else fallback?.draw(pose);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;last=0;
  }
  function schedule(){
    if(!frame&&enabled())frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;
    if(!enabled()){last=0;return}
    const dt=last?Math.min((now-last)/1000,.045):1/60;last=now;
    if(!drag){
      velocity=mix(velocity,targetSpeed(),dt,velocity===0?3:2.6);
      if(Math.abs(velocity)<.008&&!targetSpeed())velocity=0;
      yaw=wrap(yaw+velocity*dt);
    }
    const tx=pitch+hoverX,ty=yaw+hoverY;
    pose.x=mix(pose.x,tx,dt,9.5);pose.y=wrap(pose.y+wrap(ty-pose.y)*(1-Math.exp(-dt*9.5)));
    draw();
    if((!drag&&(velocity||targetSpeed()))||Math.abs(pose.x-tx)>.002||Math.abs(wrap(ty-pose.y))>.002)schedule();
    else {pose.x=tx;pose.y=wrap(ty);last=0;draw()}
  }
  function restore(){
    stop();drag=null;velocity=0;hoverX=hoverY=0;
    yaw=REST_POSE.y;pitch=REST_POSE.x;Object.assign(pose,REST_POSE);
  }
  function discardGPU(){
    if(gpu){try {gpu.dispose()} catch{}}
    gpu=null;gpuCanvas?.remove();gpuCanvas=null;
    art.dataset.renderer='software';draw();
  }
  async function upgrade(){
    if(attempted||loading||!visible||document.hidden||navigator.connection?.saveData)return;
    loading=true;
    try {
      const canvas=document.createElement('canvas');canvas.className='monolith-webgl';
      canvas.setAttribute('aria-hidden','true');
      const options={alpha:true,antialias:true,powerPreference:'low-power'};
      // Do not even download Three.js on browsers whose GPU is disabled.
      const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options);
      if(!context){attempted=true;return}
      const THREE=await import('./vendor/three-r160.module.min.js');
      if(!visible||document.hidden){context.getExtension('WEBGL_lose_context')?.loseContext();return}
      attempted=true;
      gpuCanvas=canvas;
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();discardGPU();
      },{once:true});
      gpu=webglRenderer(THREE,canvas,context,options);
      gpu.resize(width,height,dpr);gpu.draw(pose);
      art.append(canvas);art.dataset.renderer='webgl';
    }catch{attempted=true;discardGPU()}
    finally{loading=false}
  }
  function sync(){
    art.toggleAttribute('data-playing',playing());
    if(!enabled()){
      stop();
      if(reduced.matches||root.dataset.motion!=='playing'){
        restore();
        if(result&&window.gsap){window.gsap.killTweensOf(result);window.gsap.set(result,{clearProps:'opacity,transform'})}
      }
      else {drag=null;velocity=0;hoverX=hoverY=0}
      if(visible)draw();
      return;
    }
    if(measure())draw();
    if(targetSpeed())schedule();
  }
  art.dataset.renderer='software';
  function show(isVisible){
    visible=isVisible;
    if(visible&&measure()){draw();upgrade()}
    sync();
  }
  const observer=typeof IntersectionObserver==='function'
    ? new IntersectionObserver(([entry])=>show(entry.isIntersecting),{threshold:.02}) : null;
  if(observer)observer.observe(art);else show(true);
  const resize=()=>{if(measure())draw()};
  const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
  if(resizeObserver)resizeObserver.observe(art);else window.addEventListener('resize',resize,{passive:true});
  const fine=matchMedia('(hover:hover) and (pointer:fine)');
  art.addEventListener('pointerdown',event=>{
    if(!enabled()||!event.isPrimary||event.button!==0)return;
    const w=art.getBoundingClientRect().width;
    if(!w)return;
    hoverX=hoverY=0;velocity=0;
    drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,yaw,pitch,width:w,time:event.timeStamp,speed:0};
    art.setPointerCapture(event.pointerId);
  });
  art.addEventListener('pointermove',event=>{
    if(!enabled())return;
    if(drag?.id===event.pointerId){
      const previous=yaw;
      yaw=wrap(drag.yaw+(event.clientX-drag.startX)/drag.width*3.4);
      if(event.pointerType==='mouse')pitch=clamp(drag.pitch+(event.clientY-drag.startY)/drag.width*1.7,-.46,.30);
      drag.speed=clamp(wrap(yaw-previous)*1000/Math.max(9,event.timeStamp-drag.time),-1.65,1.65);
      drag.time=event.timeStamp;schedule();
    }else if(!drag&&fine.matches&&event.pointerType==='mouse'){
      const rect=art.getBoundingClientRect();
      hoverX=clamp(.5-(event.clientY-rect.top)/rect.height,-.5,.5)*.14;
      hoverY=clamp((event.clientX-rect.left)/rect.width-.5,-.5,.5)*.22;
      schedule();
    }
  },{passive:true});
  function release(event){
    if(event.pointerId!==drag?.id)return;
    velocity=event.type==='pointerup'&&event.timeStamp-drag.time<120?drag.speed:0;
    drag=null;hoverX=hoverY=0;schedule();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])art.addEventListener(name,release);
  art.addEventListener('pointerleave',()=>{if(!drag){hoverX=hoverY=0;schedule()}});
  for(const event of ['playing','pause','ended','emptied','error'])player.addEventListener(event,sync);
  for(const event of ['spoti:tool','spoti:motion','visibilitychange'])document.addEventListener(event,sync);
  document.addEventListener('spoti:track',()=>{
    sync();
    if(result&&enabled()&&root.dataset.track==='ready'&&window.gsap){
      window.gsap.fromTo(result,{y:6,opacity:.7},{y:0,opacity:1,duration:.25,ease:'power2.out',overwrite:true,clearProps:'opacity,transform'});
    }
  });
  reduced.addEventListener('change',sync);
  compact.addEventListener('change',resize);
  window.addEventListener('pagehide',event=>{stop();if(!event.persisted){observer?.disconnect();resizeObserver?.disconnect();discardGPU()}});
  window.addEventListener('pageshow',()=>{if(visible){resize();upgrade();sync()}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&visible)upgrade()});
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountMonolith,{once:true});
  else mountMonolith();
}
