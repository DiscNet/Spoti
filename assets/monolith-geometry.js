/* A single machined block, with a through-cut and true bevel planes.
   Both renderers use these exact vertices; no raster asset or texture. */
export const CAMERA = Object.freeze({ z: 6.45, fov: 37 });
export const REST_POSE = Object.freeze({ x: -.23, y: -.51, z: -.12 });

export const OUTLINE = Object.freeze([
  [-1.42,-1.13],[-1.15,-1.40],[1.10,-1.40],[1.42,-1.08],
  [1.42,1.13],[1.16,1.39],[-1.07,1.39],[-1.42,1.04]
]);
export const APERTURE = Object.freeze([
  [-.62,-.67],[-.46,-.83],[.67,-.83],[.82,-.68],
  [.82,.68],[.67,.83],[-.46,.83],[-.62,.67]
]);
const DEPTH = .94;
const BEVEL = .075;
const add = (a,b) => a.map((v,i)=>v+b[i]);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const mul = (a,k) => a.map(v=>v*k);
const unit = a => mul(a,1/(Math.hypot(...a)||1));
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mean = a => mul(a.reduce(add,[0,0,0]),1/a.length);

// Offsets are measured perpendicular to each edge, then intersected at
// the corners. Every chamfer has the same physical width.
function inset(loop, distance) {
  return loop.map((p,i) => {
    const previous=loop[(i+loop.length-1)%loop.length], next=loop[(i+1)%loop.length];
    const edgeA=unit([p[0]-previous[0],p[1]-previous[1]]);
    const edgeB=unit([next[0]-p[0],next[1]-p[1]]);
    const a=[-edgeA[1],edgeA[0]], b=[-edgeB[1],edgeB[0]];
    const scale=distance/(1+dot(a,b));
    return [p[0]+(a[0]+b[0])*scale,p[1]+(a[1]+b[1])*scale];
  });
}
const atZ = (polygon,z) => polygon.map(([x,y])=>[x,y,z]);

export function createMonolithFaces() {
  const front=DEPTH/2, shoulder=front-BEVEL;
  const outerInset=inset(OUTLINE,BEVEL), innerInset=inset(APERTURE,-BEVEL);
  const zs=[front,shoulder,-shoulder,-front];
  const outer=zs.map((z,i)=>atZ(i===0||i===3?outerInset:OUTLINE,z));
  const inner=zs.map((z,i)=>atZ(i===0||i===3?innerInset:APERTURE,z));
  const faces=[];
  function addFace(vertices,material) {
    faces.push({vertices,material,normal:unit(cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0])))});
  }
  for(let i=0;i<OUTLINE.length;i++) {
    const j=(i+1)%OUTLINE.length;
    addFace([outer[0][i],outer[0][j],inner[0][j],inner[0][i]],0);
    addFace([outer[3][j],outer[3][i],inner[3][i],inner[3][j]],0);
    for(let layer=0;layer<3;layer++) {
      const side=layer===1;
      addFace([outer[layer][i],outer[layer+1][i],outer[layer+1][j],outer[layer][j]],side?2:1);
      addFace([inner[layer][j],inner[layer+1][j],inner[layer+1][i],inner[layer][i]],side?3:1);
    }
  }
  return faces;
}

// Euler ZYX: rotate about X, then Y, then Z, exactly as on the WebGL mesh.
export function rotatePoint([x,y,z],pose) {
  const cx=Math.cos(pose.x),sx=Math.sin(pose.x),cy=Math.cos(pose.y),sy=Math.sin(pose.y),cz=Math.cos(pose.z),sz=Math.sin(pose.z);
  const y1=y*cx-z*sx, z1=y*sx+z*cx;
  const x2=x*cy+z1*sy, z2=-x*sy+z1*cy;
  return [x2*cz-y1*sz,x2*sz+y1*cz,z2];
}

export function projectFaces(faces,pose,width,height) {
  const focal=height/(2*Math.tan(CAMERA.fov*Math.PI/360));
  return faces.map(face=>{
    const points=face.vertices.map(v=>rotatePoint(v,pose));
    const center=mean(points), normal=rotatePoint(face.normal,pose);
    const view=sub([0,0,CAMERA.z],center);
    const projected=points.map(([x,y,z])=>{
      const k=focal/(CAMERA.z-z);
      return [width/2+x*k,height/2-y*k];
    });
    return {points:projected,center,normal,depth:center[2],material:face.material,visible:dot(normal,view)>0};
  }).filter(f=>f.visible).sort((a,b)=>a.depth-b.depth);
}

const MATERIALS = [[133,136,144],[182,185,193],[87,91,99],[70,74,83]];
const key=unit([-.7,.85,1]), fill=unit([.8,.22,.62]), rim=unit([.1,.85,-.8]);
export function shadeFace(face) {
  const n=face.normal, center=face.material===0?mul(n,DEPTH/2):face.center, view=unit(sub([0,0,CAMERA.z],center));
  const specular = Math.pow(Math.max(0,dot(n,unit(add(key,view)))),13);
  const bounce = Math.max(0,dot(n,fill));
  const diffuse=.43+.69*Math.max(0,dot(n,key))+.23*bounce+.32*Math.max(0,dot(n,rim));
  return MATERIALS[face.material].map((v,i)=>Math.round(Math.min(245,v*diffuse+specular*(face.material===1?46:27)+(i===2?2:0))));
}
