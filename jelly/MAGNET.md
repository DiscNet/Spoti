# Magnet Gun / Ímã — Jelly implementation
- Original public behavior: https://steamcommunity.com/app/1686940/eventcomments/715612604938092304/ and https://bopl-battle.fandom.com/wiki/Magnet_Gun
- Original supplied archive: MagnetGun Texture2D, 1024×2048 BC7, streaming offset 0x077fb7c0 in sharedassets0.assets.resS; icon index 18 verified visually.
- Five-second cooldown documented. Remaining timings, direction cone, smoothing and speed are web-game estimates, not recovered Unity constants. Sprite crops selected visually; not a complete extraction of the animation state machine.
- Supports current arena entities; platforms remain fixed. Abilities not implemented in Jelly are outside scope. Released rockets use existing arcade movement.
- Host simulates; snapshots replicate visible state. Visual/physics parity and browser playtesting remain pending.

- Build fix: three source frames are bundled in a 321×89 indexed PNG (reduced resolution and palette), extracted from the original archive offline. Rendering retains original world-space dimensions. No remote raw magnet texture request during deploy.
