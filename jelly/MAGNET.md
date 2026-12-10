# Magnet Gun / Ímã — source-informed Jelly revision
Source: supplied Bopl_Magnetic_Extraido.zip and Bopl_Magnetic_Instrucoes_Gerais.md, MagnetGun component 2420, Ability 2414, AnimationData 2060.
- State flow: entering, prepulling, pulling, locked, paused, exiting. 28/8/17 frame-tick durations, ten-second channel, five-second slot cooldown; capture resets timer.
- Directional band, nearest capture circle, wall-limited reach, source Hermite curve, polar retention, ownership transfer and parry circles.
- Source sprite metadata (39 frames), nine clips; compact 420x360 indexed PNG at 15% source frame resolution, source pivots and PPU preserved. Red details not colorized by the existing green material filter.
- Arena-specific integration remains approximate for impulse/rigid-body/ragdoll/rocket categories, moving wall torque, local gravity and recoil. Not an exact reconstruction of original fixed-point code. Other original object types not yet available in Jelly. FSB5 sound clips and serialized particle effects not ported; existing tones and Canvas effects retained. No external asset downloads added.
