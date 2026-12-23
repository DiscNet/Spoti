// Coordinates in headset space. X crosses the ears, Y is vertical, Z faces forward.
import * as T from './assets/vendor/three-r160.module.min.js';

const {PI, sin, cos} = Math;

function mesh(parent, name, geometry, material) {
  const part = new T.Mesh(geometry, material);
  part.name = name;
  parent.add(part);
  return part;
}

// A continuous strip of rounded rectangular sections along an elliptical spine.
function band(from, to, width, thickness, inset, steps = 64) {
  const path = new T.Shape();
  const h = thickness / 2, w = width / 2, r = h * .66;
  path.moveTo(h,w-r);
  path.quadraticCurveTo(h,w,h-r,w);
  path.lineTo(r-h,w);
  path.quadraticCurveTo(-h,w,-h,w-r);
  path.lineTo(-h,r-w);
  path.quadraticCurveTo(-h,-w,r-h,-w);
  path.lineTo(h-r,-w);
  path.quadraticCurveTo(h,-w,h,r-w);
  path.closePath();
  const section = path.getPoints(4);
  section.pop(); // continuous perimeter
  const positions=[], indices=[], n=section.length;
  for (let i=0; i<=steps; i++) {
    const t = from+(to-from)*i/steps;
    const flare = T.MathUtils.smoothstep(Math.abs(t),1.41,1.77);
    const end = T.MathUtils.smoothstep(Math.abs(t),.88,1.065);
    for (let j=0; j<n; j++) {
      const {x,y} = section[j];
      const offset = inset>0 ? (x-inset)*(1-.7*end) - .04*end : x-inset-.017*flare;
      positions.push((1.592+offset)*sin(t),.045+(2.257+offset)*cos(t),y*(1+.76*flare));
      if (i===steps) continue;
      const a=i*n+j,b=i*n+(j+1)%n;
      indices.push(a,b,b+n, a,b+n,a+n);
    }
  }
  // Independent end caps leave a crease where the slider starts.
  for (const k of [0,steps]) {
    const a=positions.length/3;
    positions.push(...positions.slice(3*k*n,3*(k+1)*n));
    for(let i=1; i<n-1; i++) indices.push(a,a+i+(k?0:1),a+i+(k?1:0));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Revolve an oval profile around the acoustic axis. The x coordinate is
// the depth relative to the cup pivot.
function oval(profile, depth=.88, segments=80) {
  const curve = profile.map(([x,r]) => new T.Vector2(r,x));
  const g = new T.LatheGeometry(curve,segments);
  g.rotateZ(-PI/2);
  g.scale(1,1,depth);
  return g;
}

const shellProfile = [
  [-.227,0],[-.227,.969],[-.212,.991],[-.177,1],[-.10,1],[.006,.989],
  [.12,.954],[.246,.876],[.326,.817],[.347,.78],[.348,0]
];
const cushionProfile = [
  [-.23,.684],[-.245,.606],[-.32,.569],[-.51,.56],[-.602,.605],[-.648,.66],
  [-.66,.708],[-.645,.808],[-.602,.885],[-.533,.948],[-.436,.982],
  [-.332,.985],[-.272,.966],[-.232,.906],[-.225,.81],[-.23,.684]
];

// A small analytical studio in view space. The broad strips stay still while
// the cups turn. This avoids a downloaded HDR map and a live shadow pass.
const vertexShader = `
  varying vec3 pos, normalV, eye;
  varying vec2 brush;
  void main() {
    pos = position;
    normalV = normalMatrix * normal;
    vec4 mv = modelViewMatrix * vec4(position,1.);
    eye = -mv.xyz;
    vec3 key = vec3(-.69,.84,.37);
    brush = vec2(dot(key,modelViewMatrix[1].xyz),dot(key,modelViewMatrix[2].xyz));
    gl_Position = projectionMatrix * mv;
  }
`;
const fragmentShader = `
  uniform float kind;
  varying vec3 pos, normalV, eye;
  varying vec2 brush;
  float lobe(vec3 n, vec3 axis, float sharp) {
    return pow(max(0.,dot(n,normalize(axis))),sharp);
  }
  float noise3(vec3 p) {
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z)-.5;
  }
  void main() {
    vec3 n=normalize(normalV), v=normalize(eye);
    vec3 r=reflect(-v,n);
    float edge=pow(1.-clamp(dot(v,n),0.,1.),3.);
    float light=lobe(n, vec3(-.36,.84,.57),1.);
    float spec=lobe(r,vec3(-.62,.82,.3),5.);
    float bounce=lobe(r,vec3(.65,.54,-.4),7.);
    float silk=lobe(r,vec3(.62,.38,.94),4.);
    float fill=lobe(r,vec3(-.83,-.55,-.33),6.);
    float grit=noise3(floor(pos*410.));
    float sweep=lobe(r,vec3(-1.,.32,-.16),8.);
    float level=.029+.111*light+.264*spec+.135*silk+.27*bounce+.088*fill+.187*sweep;
    if(kind==1.) {
      // Rolled leatherette, with a dark contact patch around the driver.
      float grain=noise3(floor(pos*174.));
      level=(.043+.09*light+.184*spec+.234*bounce+.116*silk+.12*fill)
        *(1.+grit*.44+grain*.26);
      if(pos.x<-.2) level*=.44+.56*smoothstep(.505,.768,length(pos.yz*vec2(1.,1.18)));
    } else if(kind==2.) {
      // Directional streaks on the spun plate follow each cup's own axis.
      vec2 q=pos.yz;
      float radius=length(q);
      float align=dot(q/max(radius,.0001),brush/max(length(brush),.001));
      float fan=pow(abs(align),4.)+.38*pow(abs(align),25.);
      float rings=sin(radius*1240.)*(1.-smoothstep(.002,.008,fwidth(radius)));
      float plate=.035+.03*light+fan*.154+.008*rings+grit*.012;
      level=mix(level,plate,smoothstep(.362,.367,pos.x));
    } else if(kind==3.) {
      level=.023+.072*light+.02*grit+.03*silk;
      level*=1.-.74*smoothstep(.24,.615,length(pos.yz*vec2(1.,1.21)));
    } else if(kind==4.) {
      level=.21+.38*light+.55*spec+.38*silk+.63*bounce+.49*fill;
    }
    vec3 col=vec3(.967,.974,1.)*level;
    // Reflected strips on both shoulders keep the black silhouette legible.
    float softbox=pow(max(0.,r.y*.53-r.x*.22-r.z*.82),14.);
    float kicker=lobe(r,vec3(.94,.35,-.85),18.);
    col+=vec3(.76,.81,.97)*(softbox*.52+edge*.28);
    col+=vec3(.52,.38,.87)*kicker*.47;
    gl_FragColor=vec4(col,1.);
  }
`;
function finish(kind) {
  return new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms:{kind:{value:kind}},
    extensions:{derivatives:true}
  });
}

// A local mask for the tiny markings. The two relief steps keep the edges
// legible without an extra font request or a texture of the photographed cup.
function imprint(text) {
  const full=text.length>1;
  const canvas=document.createElement('canvas');
  canvas.width=full?512:96; canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='600 108px Arial, sans-serif';
  for (const [y,color] of [[4,'#050507'],[-2,'#96969c'],[0,full?'#626369':'#070709']]) {
    ctx.fillStyle=color;
    ctx.fillText(text,canvas.width/2,68+y,canvas.width*.94);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
}

export function createHeadphones(label=imprint) {
  const root = new T.Group();
  const wordmark=label('EDIFIER');
  root.name = 'root';
  const polymer=finish(0), leather=finish(1), metal=finish(2), fabric=finish(3), trim=finish(4);
  mesh(root,'band',band(-1.351,1.351,.68,.116,0),polymer);
  mesh(root,'lining',band(-1.06,1.06,.596,.164,.132),leather);
  // Both sides share the same vertex buffers. The parent groups mirror them.
  const shell=oval(shellProfile,.875);
  const vertices=shell.getAttribute('position');
  for (let i=0; i<vertices.count; i++) {
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const shoulder = T.MathUtils.smoothstep(y,.65,.98) * Math.exp(-5*z*z);
    vertices.setY(i,y+.124*shoulder*(1-T.MathUtils.smoothstep(x,.012,.235)));
  }
  shell.computeVertexNormals();
  const drivers=[
    ['shell',shell,polymer],
    ['cap',oval([[.338,0],[.338,.785],[.349,.796],[.362,.796],[.367,.791],[.367,.77],[.367,0]],.965),metal],
    ['pad',oval(cushionProfile,.835),leather],
    ['grille',oval([[-.29,0],[-.274,.61],[-.20,.69],[-.193,0]],.832),fabric],
    ['rim',oval([[-.23,.94],[-.227,.977],[-.218,.983],[-.204,.98],[-.20,.96],[-.23,.94]],.873),trim]
  ];
  const logoGeometry=new T.PlaneGeometry(.441,.137);
  const screwGeometry=new T.CylinderGeometry(.033,.033,.024,16);
  const recessGeometry=new T.TorusGeometry(.033,.006,6,16);
  for (const side of [-1,1]) {
    const suffix = side<0 ? 'R' : 'L';
    const start = side > 0 ? 1.356 : -1.78;
    mesh(root,'runner'+suffix,band(start,start+.424,.678,.114,0,22),polymer);
    mesh(root,'joint'+suffix,band(side*1.3535-.004,side*1.3535+.004,.653,.102,0,1),fabric);
    const cup = new T.Group();
    cup.name='cup'+suffix;
    cup.position.set(side*1.204,-.972,0);
    cup.rotation.z=-side*.259;
    cup.scale.x=side;
    root.add(cup);
    for (const [name,geometry,material] of drivers) mesh(cup,name+suffix,geometry,material);
    const logo=mesh(cup,'imprint'+suffix,logoGeometry,wordmark);
    logo.rotation.y=PI/2;
    logo.scale.x=side;
    logo.position.x=.368;
    logo.userData.explodeWithParent=true;
    const tag=mesh(root,'ear'+suffix,new T.PlaneGeometry(.09,.112),label(suffix));
    tag.rotation.set(0,-side*PI/2,-side*.083,'ZYX');
    tag.position.set(side*1.511,.29,0);
    tag.userData.explodeWithParent=true;
    if (side<0) {
      const key = mesh(cup,'power',new T.CapsuleGeometry(.043,.114,6,18),polymer);
      key.position.set(.373,.592,0);
      const led=mesh(cup,'light',new T.SphereGeometry(.017,16,10),new T.MeshBasicMaterial({color:0x1ecfee}));
      led.position.set(.405,.649,0);
    } else {
      const port=mesh(cup,'port',new T.TorusGeometry(.05,.016,10,26),fabric);
      port.rotation.x=PI/2;
      port.position.set(-.05,-.994,0);
    }
    for (const z of [-.133,.133]) {
      const screw = mesh(root,'screw'+suffix+(z<0?'':'2'),screwGeometry,metal);
      screw.position.set(side*1.443,.787,z);
      screw.rotation.z=-1.26*side;
      const recess=mesh(root,'recess'+suffix+(z<0?'':'2'),recessGeometry,fabric);
      recess.position.copy(screw.position);
      recess.rotation.set(0,PI/2,-side*.252,'ZYX');
    }
  }
  // Retain the physical hierarchy for inspection and pose changes.
  const parts = new Map();
  root.traverse(node => {
    if (node.name) parts.set(node.name,node);
    if (node!==root) {
      node.updateMatrix();
      node.matrixAutoUpdate=false;
    }
  });
  root.userData.sculptRuntime = {nodes:parts};
  return root;
}

// One turn at center, then a half turn in transit. The hinge assembly itself
// never rotates independently, so the band and the two cups stay together.
export function poseHeadphones(root, turns) {
  const phase = turns * 2 * PI;
  root.rotation.set(-.21+.215*sin(phase)**2, .819+phase, .255*cos(phase*2/3), 'ZXY');
  root.position.set(.10*cos(phase*2/3),-.143,0);
}

export function makeHeadphoneView(canvas, context) {
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(20,1,.1,40);
  const root=createHeadphones();
  camera.position.z=15.1;
  scene.add(root);
  return {
    draw(turns, side) {
      if (side!==canvas.width) renderer.setSize(side,side,false);
      poseHeadphones(root,turns);
      renderer.render(scene,camera);
    },
    dispose() {
      const materials=new Set(), geometries=new Set();
      root.traverse(node=>{
        if (!node.isMesh) return;
        geometries.add(node.geometry);
        materials.add(node.material);
      });
      geometries.forEach(g=>g.dispose());
      materials.forEach(m=>{m.map?.dispose();m.dispose()});
      renderer.dispose();
    }
  };
}
