import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Matrix4,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from '../assets/vendor/three-r160.module.min.js';
import {createHeadphones,poseHeadphones} from '../home-headphones-model.js';
import {landing} from '../home-headphones.js';

const read = path=>readFileSync(new URL('../'+path,import.meta.url));
const model = ()=>createHeadphones(()=>new MeshBasicMaterial());

test('the audio scene follows the hero and links to existing tools',()=>{
  const html=read('home.html').toString(), tools=read('index.html').toString();
  const start=html.indexOf('id="audio"');
  assert.ok(start>html.indexOf('class="home-hero-shell') && start<html.indexOf('id="recursos"'));
  for (const tool of ['local-audio','shazam']) {
    assert.ok(html.includes('/ferramentas?tool='+tool));
    assert.ok(tools.includes('id="panel-'+tool+'"'));
  }
  for (const path of ['assets/audio/headphones.webp','assets/audio/headphones-orbit.webp']) {
    const file=read(path);
    assert.equal(file.toString('ascii',8,12),'WEBP');
    assert.equal(file.readUInt32LE(4)+8,file.length);
  }
  const libs=['assets/vendor/gsap-3.13.0.min.js','assets/vendor/ScrollTrigger-3.13.0.min.js','home-headphones.js'];
  let last=0;
  for (const path of libs) {
    assert.ok(read(path).length>0);
    assert.ok(html.indexOf('/'+path)>last);
    last=html.indexOf('/'+path);
  }
});

test('the center lands on the lower right slot after desktop and portrait resizing',()=>{
  for (const [width,height,side,size,gap] of [[1440,900,819,468,43],[390,844,417,250,12],[844,390,355,203,25]]) {
    const slot={offsetWidth:size,offsetHeight:size,offsetLeft:width-gap-size,offsetTop:height-gap-size};
    const {x,y,scale}=landing({clientWidth:width,clientHeight:height},{offsetWidth:side},slot);
    assert.ok(x>0 && y>0 && scale>0 && scale<1);
    assert.ok(Math.abs(width/2+x-side*scale/2-slot.offsetLeft)<1e-6);
    assert.ok(Math.abs(height/2+y-side*scale/2-slot.offsetTop)<1e-6);
  }
});

test('each earcup has a separate pivot and the mirrored pads share a buffer',()=>{
  const root=model(), parts=root.userData.sculptRuntime.nodes;
  root.updateMatrixWorld(true);
  for (const suffix of ['R','L']) {
    const cup=parts.get('cup'+suffix);
    for (const id of ['pad','cap','shell','grille','rim','imprint']) {
      const piece=parts.get(id+suffix);
      assert.equal(piece.parent,cup);
      assert.ok(piece.geometry.getAttribute('position').array.every(Number.isFinite));
    }
    const center=cup.getWorldPosition(new Vector3());
    const direction=new Vector3(Math.sign(center.x),0,0);
    const ray=new Raycaster(center.clone().addScaledVector(direction,5),direction.negate());
    assert.ok(ray.intersectObject(parts.get('cap'+suffix)).length);
  }
  assert.equal(parts.get('padR').geometry,parts.get('padL').geometry);
  assert.notEqual(parts.get('padR').parent,parts.get('padL').parent);
  assert.equal(parts.get('light').parent,parts.get('cupR'));
  assert.equal(parts.get('port').parent,parts.get('cupL'));
});

test('turning 360 then 180 degrees is reversible and fits the square viewport at every sample',()=>{
  const root=model(), camera=new PerspectiveCamera(20,1,.1,40);
  camera.position.z=15.1;
  camera.updateMatrixWorld(true);
  const view=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const matrix=new Matrix4(), point=new Vector3();
  poseHeadphones(root,0);
  const initial=root.rotation.clone(), start=root.position.clone();
  let extent=0;
  for (let i=0;i<=63;i++) {
    poseHeadphones(root,i/42);
    if (i===42 || i===63) assert.ok(Math.abs(root.rotation.y-initial.y-i/42*2*Math.PI)<1e-8);
    root.updateMatrixWorld(true);
    root.traverse(node=>{
      if (!node.isMesh) return;
      const attr=node.geometry.getAttribute('position');
      matrix.multiplyMatrices(view,node.matrixWorld);
      for (let j=0;j<attr.count;j++) {
        point.fromBufferAttribute(attr,j).applyMatrix4(matrix);
        extent=Math.max(extent,Math.abs(point.x),Math.abs(point.y));
      }
    });
  }
  assert.ok(extent>.75 && extent<1,'projected extent '+extent);
  poseHeadphones(root,0);
  assert.ok(root.rotation.equals(initial) && root.position.equals(start));
});
