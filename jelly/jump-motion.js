// Source: Bopl Battle Assembly-CSharp.dll, PlayerPhysics.Jump (method 0x7e3)
// and PlayerPhysics.AirealMovement. Screen Y is inverted relative to Unity.
// Jump impulse belongs to selfImposedVelocity, not externalVelocity.
export function jumpSelfVelocity(q,tangentSpeed,scale,k){
 const up=Math.max(0,Math.min(1,(1-q.ny)/k.jumpNormalScaleFactor));
 return {x:-q.ny*tangentSpeed*k.jumpKeptMomentum+q.nx*k.jumpExtraXStrength*k.jumpStrength*scale,y:q.nx*tangentSpeed*k.jumpKeptMomentum-up*k.jumpStrength*scale};
}
// The original adds directional acceleration before damping the resulting X.
export function airSelfX(v,axis,scale,k,ticks=1,blend=1){
 const t=Math.min(1,Math.max(0,ticks))*blend;
 const accelerated=v+axis*k.airAccel*scale*t;
 return accelerated-accelerated*(k.airAccel/(k.maxSpeed+k.airAccel))*t;
}
