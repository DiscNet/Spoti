// Position and velocity are measured in scroll spans and spans per second.
const clamp = x => Math.min(1, Math.max(0, x));
function smooth(a,b,x) {
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}

// Exact solution of a critically damped spring for a stationary target over dt.
// Retaining velocity lets wheel pulses and direction changes blend together.
export function follow(state, target, dt) {
  const rate=10;
  const gap=state.position-target;
  const drift=(state.velocity+rate*gap)*dt;
  const decay=Math.exp(-rate*dt);
  state.position=target+(gap+drift)*decay;
  state.velocity=(state.velocity-rate*drift)*decay;
  if (Math.abs(target-state.position)<.00004 && Math.abs(state.velocity)<.0005) {
    state.position=target;
    state.velocity=0;
  }
}

// Integrate a ramp up, steady spin and long deceleration into one angle.
// Translation overlaps rotation instead of restarting the angular velocity.
export function motionAt(p) {
  const ramp=x=>x<=0 ? 0 : x<.3 ? x*x/.6 : x-.15;
  const turns=1.5*clamp((ramp(p+.08)-ramp(p-.7))/.78);
  return {
    turns,
    dock:smooth(.48,1,p),
    reveal:smooth(.61,.94,p),
    enter:smooth(-.58,.015,p)
  };
}

// The browser's sticky position has two abrupt changes of slope. Round off
// those corners in screen coordinates, independent of the delayed rotation.
export function softenPin(y, span, h) {
  const radius=Math.min(h*.26,span*.28);
  const bend=x=>Math.max(0,radius-Math.abs(x))**2/(4*radius);
  return bend(y)-bend(y-span);
}

export function cycles(turns, compact) {
  return (compact ? .78 : 1.12) + (compact ? 2.55 : 3.8)*turns/1.5;
}

// Two bundles of filaments share a moving envelope. A slow phase continues
// between gestures. Spatial frequency follows the actual angle in both directions.
export function createWaves(host,win) {
  const canvas=host.ownerDocument.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  let w,h,count,phase=0,elapsed=0,light,gradient;
  let lines;
  host.append(canvas);
  function resize() {
    w=host.clientWidth; h=host.clientHeight;
    const ratio=Math.min(win.devicePixelRatio||1,1,1000/Math.max(w,1));
    canvas.width=Math.round(w*ratio);
    canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    count=Math.max(64,Math.min(140,Math.ceil(w/7)));
    lines=new Float32Array((count+1)*4);
    light=undefined;
  }
  function draw(m,velocity,dt,changed) {
    elapsed+=dt;
    phase+=dt*(.54+.46*m.turns+Math.min(2.8,Math.abs(velocity)*1.6));
    const day=host.ownerDocument.documentElement.dataset.vimoTheme==='light';
    if (day===light && elapsed<(changed ? 1/30 : 1/20)) return;
    elapsed=0;
    if (day!==light) {
      light=day;
      gradient=ctx.createLinearGradient(0,0,w,0);
      const tones=day ? ['#59438b','#693bcb','#573896','#7449c4','#433277']
        : ['#7853cf','#c0a2ff','#8177ec','#d7d2ff','#8953ef'];
      tones.forEach((color,i)=>gradient.addColorStop(i/4,color));
    }
    ctx.clearRect(0,0,w,h);
    const compact=w<h;
    const amp=Math.min(w*.265,h*.27)*(1+Math.min(.22,Math.abs(velocity)*.09));
    const center=h*(.51+(compact ? .09 : .055)*m.dock);
    const tau=2*Math.PI;
    const freq=cycles(m.turns,compact);
    const shift=phase+m.turns*3.2;
    // Evaluate trigonometry once per column, then interpolate the strands.
    for (let i=0;i<=count;i++) {
      const x=i/count-.5, a=tau*x*freq-shift;
      const envelope=amp*(.65+.35*Math.sin(x*8+shift*.62));
      const mid=center+amp*.36*Math.sin(x*6+phase*.66);
      const k=i*4;
      lines[k]=mid+envelope*.85*Math.sin(a);
      lines[k+1]=mid+envelope*.53*Math.sin(a+.94+1.4*Math.cos(x*8-phase));
      lines[k+2]=mid+envelope*.46*Math.sin(a*.87+2.5);
      lines[k+3]=mid+envelope*.71*Math.sin(a*1.08+3.6);
    }
    ctx.strokeStyle=gradient;
    for (let band=0;band<2;band++) {
      const n=band?4:8;
      for (let j=0;j<=n;j++) {
        const u=j/n;
        ctx.beginPath();
        ctx.globalAlpha=(band ? .24 : .5)*(1-.79*u)*(day ? .68 : 1);
        ctx.lineWidth=(j===0?1.45:.85);
        for(let i=0;i<=count;i++){
          const k=i*4+2*band;
          ctx.lineTo(i*w/count,lines[k]+(lines[k+1]-lines[k])*u);
        }
        ctx.stroke();
      }
    }
    // Deterministic drifting particles with a continuous dissolve envelope.
    ctx.fillStyle=day?'#7961aa':'#c4aaff';
    for(let i=0;i<54;i++) {
      const life=(phase*.13+i*.61803398875)%1;
      const x=((i*.754877666)%1)*w;
      const y=center+Math.sin(i*2.399+phase*.3)*amp*(.5+life);
      ctx.globalAlpha=.28*Math.sin(Math.PI*life)**2;
      ctx.fillRect(x+Math.sin(phase+i)*12,y-life*28,1+i%2,1+i%2);
    }
    ctx.globalAlpha=1;
  }
  return {resize,draw,remove:()=>canvas.remove()};
}
