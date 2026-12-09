// Cartoon arena contact rule for the Canvas port, in game coordinates.
// Requires two distinct opposing capsule surfaces, not a single impact.
export const CRUSH_RULE=Object.freeze({opposition:-.75,compression:.35,contactSlop:.05,deepContact:.20});
export function capsuleCrushContact(b,p){
 if(!p||p.swallowed||!Number.isFinite(b.r)||b.r<=0)return null;
 const ux=Math.cos(p.angle),uy=Math.sin(p.angle);
 const dx=b.x-p.x,dy=b.y-p.y,t=Math.max(-p.half,Math.min(p.half,dx*ux+dy*uy));
 const x=dx-t*ux,y=dy-t*uy,d=Math.hypot(x,y);
 if(d<1e-8)return null;
 return {id:p.id,nx:x/d,ny:y/d,gap:d-p.rad-b.r};
}
export function crushPair(body,platforms){
 if(!body||body.eliminated||!Number.isFinite(body.r)||body.r<=0)return null;
 const r=body.r,k=CRUSH_RULE,contacts=platforms.map(p=>capsuleCrushContact(body,p)).filter(c=>c&&c.gap<=r*k.contactSlop);
 for(let i=0;i<contacts.length;i++)for(let j=i+1;j<contacts.length;j++){
  const a=contacts[i],b=contacts[j];
  if(a.id===b.id||a.nx*b.nx+a.ny*b.ny>k.opposition)continue;
  if(Math.min(a.gap,b.gap)>-r*k.deepContact)continue;
  if(a.gap+b.gap<=-r*k.compression)return {a:a.id,b:b.id};
 }
 return null;
}
