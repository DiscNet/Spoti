import * as THREE from './vendor/three-r160.module.min.js';

// A shallow lathed pressing with a rolled outer edge and a recessed label.
export function createPressing(holder) {
  const canvas = document.createElement('canvas');
  const options = {alpha: true, antialias: true, powerPreference: 'low-power'};
  const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!context) return;
  const renderer = new THREE.WebGLRenderer({canvas, context, ...options});
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
  camera.position.z = 3;
  const profile = [[.025,0],[.299,0],[.315,.004],[.325,.015],[.96,.015],[.977,.022],[.989,.024],[.997,.012],[1,-.008],[.992,-.025]];
  const geometry = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)),192);
  geometry.rotateX(Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {angle: {value: 0}, lightShift: {value: 0}},
    vertexShader: `
      varying vec2 point;
      varying vec3 faceNormal;
      void main() {
        point = position.xy;
        faceNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: `
      uniform float angle;
      uniform float lightShift;
      varying vec2 point;
      varying vec3 faceNormal;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
      }
      void main() {
        float r = length(point);
        float theta = atan(point.y,point.x);
        vec2 p = mat2(cos(angle),sin(angle),-sin(angle),cos(angle)) * point;
        float warp = noise(p*2.8) + .45*noise(p*6.0);
        float smoke = noise(vec2(p.x*3.8+warp*2.2,p.y*2.4-warp*1.9));
        float vein = pow(1.0-abs(sin(5.0*smoke+warp*3.4)),3.5);
        vec3 ink = mix(vec3(.13,.035,.27),vec3(.43,.13,.76),smoke);
        ink += vein * vec3(.095,.044,.16);
        float beam = pow(abs(cos(theta-.92-lightShift+r*.17)),12.0);
        float softBeam = pow(abs(cos(theta-.92-lightShift)),3.0);
        float rimLight = smoothstep(.90,.99,r)*pow(abs(cos(theta-1.8)),4.0);
        float groove = .5+.5*cos(r*650.0);
        float band = smoothstep(.009,.022,abs(fract(r*7.4-.22)-.5));
        float edge = smoothstep(.956,.989,r);
        ink = ink * (.84+.20*groove) + beam*vec3(.63,.36,.88)*(.62+.38*groove) + softBeam*vec3(.18,.07,.31) + rimLight*vec3(.19,.09,.26);
        ink *= .76 + .24*band;
        ink = mix(ink,vec3(.37,.16,.53)+.33*abs(normalize(faceNormal).y),edge*.8);
        gl_FragColor = vec4(ink,1.0);
      }`
  });
  scene.add(new THREE.Mesh(geometry, material));
  function draw(angle, lightShift = 0) {
    material.uniforms.angle.value = angle;
    material.uniforms.lightShift.value = lightShift;
    renderer.render(scene,camera);
  }
  function resize() {
    const side = Math.max(1,Math.min(720,Math.ceil(holder.clientWidth * Math.min(devicePixelRatio,1.5))));
    if (canvas.width !== side) renderer.setSize(side,side,false);
    draw(material.uniforms.angle.value,material.uniforms.lightShift.value);
  }
  resize();
  holder.insertBefore(canvas,holder.querySelector('.sleeve'));
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(holder);
  canvas.addEventListener('webglcontextlost', () => {
    sizeObserver.disconnect();
    canvas.remove();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }, {once: true});
  return {draw(angle, lightShift) { if (canvas.isConnected) draw(angle,lightShift); }};
}
