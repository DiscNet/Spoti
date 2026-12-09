# Edge jump source comparison
Source inspected: supplied Bopl Battle.rar, BoplBattle_Data/Managed/Assembly-CSharp.dll.
- PlayerPhysics.Jump, MethodDef 0x7e3, IL 0x0090–0x00d7: tangent times groundedSpeed and jumpKeptMomentum plus normal-derived jump vector times jumpStrength, stored in PlayerBody.selfImposedVelocity.
- PlayerPhysics.AirealMovement: add horizontal acceleration, then subtract horizontal velocity times airAccel/(maxSpeed+airAccel).
- PlayerPhysics.UnGround clears groundedSpeed and separates from surface.
The previous Canvas implementation classified the edge component as external velocity, bypassing air damping. This change corrects the velocity channel and acceleration/damping order; existing platform motion, external forces, contact separation and gravity adaptation remain. Exact fixed-point integration and original collision solver are not ported.
