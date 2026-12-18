/* VimoBR signature: three flowing, solid machined ribbons inspired by the
   brand's own mark. The chamfers, depth and gaps are genuine mesh geometry. */
export const CAMERA = Object.freeze({ z: 6.85, fov: 37 });
export const REST_POSE = Object.freeze({ x: -.25, y: -.35, z: -.07 });
const DEPTH = .66;
const BEVEL = .047;
const WIDTH = .35;
const STEPS = 4;
const PROFILE = [[-1.72,-.38],[-.94,.18],[-.33,-.12],[.64,.69],[1.65,.39]];
const add = (a,b) => a.map((v,i)=>v+b[i]);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const mul = (a,k) => a.map(v=>v*k);
const unit = a => mul(a,1/(Math.hypot(...a)||1));
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mean = a => mul(a.reduce(add,[0,0,0]),1/a.length);
function catmull(a,b,c,d,t) {
  return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
}
// Sample a continuous rising, then falling waveform, not an image silhouette.
function waveform() {
  const points=[];
  for(let i=0;i<PROFILE.length-1;i++){
    const a=PROFILE[Math.max(0,i-1)],b=PROFILE[i],c=PROFILE[i+1],d=PROFILE[Math.min(i+2,PROFILE.length-1)];
    for(let j=0;j<STEPS;j++){
      const t=j/STEPS;
      points.push([b[0]+(c[0]-b[0])*t,catmull(a[1],b[1],c[1],d[1],t)]);
    }
  }
  points.push(PROFILE.at(-1));
  return points;
}
// Equal physical bevel width: offset adjoining edge normals into the solid.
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
  const faces=[], centerline=waveform();
  const n=centerline.length;
  function addFace(vertices,material) {
    faces.push({vertices,material,normal:unit(cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0])))});
  }
  for (const band of [-1,0,1]) {
    const center=band*.67-.12;
    const lower=centerline.map(([x,y])=>[x,y+center-WIDTH/2]);
    const upper=centerline.map(([x,y])=>[x,y+center+WIDTH/2]).reverse();
    const outline=[...lower,...upper], beveled=inset(outline,BEVEL);
    const zs=[DEPTH/2,DEPTH/2-BEVEL,-DEPTH/2+BEVEL,-DEPTH/2];
    const ring=zs.map((z,i)=>atZ(i===0||i===3?beveled:outline,z));
    const front=band===0?4:0, side=band===0?3:2;
    // Planar front/back strips keep the continuous curves and leave open space between bands.
    for(let i=0;i<n-1;i++){
      const j=i+1, u=2*n-1-i, v=u-1;
      addFace([ring[0][i],ring[0][j],ring[0][v],ring[0][u]],front);
      addFace([ring[3][j],ring[3][i],ring[3][u],ring[3][v]],front);
    }
    for(let i=0;i<outline.length;i++){
      const j=(i+1)%outline.length;
      for(let layer=0;layer<3;layer++)
        addFace([ring[layer][i],ring[layer+1][i],ring[layer+1][j],ring[layer][j]],layer===1?side:1);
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

const MATERIALS = [[158,160,169],[187,189,199],[83,86,98],[89,65,113],[128,98,160]];
const key=unit([-.7,.85,1]), fill=unit([.8,.22,.62]), rim=unit([.1,.85,-.8]);
export function shadeFace(face) {
  const n=face.normal, center=(face.material===0||face.material===4)?mul(n,DEPTH/2):face.center, view=unit(sub([0,0,CAMERA.z],center));
  const specular = Math.pow(Math.max(0,dot(n,unit(add(key,view)))),13);
  const bounce = Math.max(0,dot(n,fill));
  const diffuse=.43+.69*Math.max(0,dot(n,key))+.23*bounce+.32*Math.max(0,dot(n,rim));
  return MATERIALS[face.material].map((v,i)=>Math.round(Math.min(245,v*diffuse+specular*(face.material===1?46:27)+(i===2?2:0))));
}
