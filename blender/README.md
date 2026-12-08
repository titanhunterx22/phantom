# SWORD OF ASCENSION — Blender animation

A fully procedural, editable Blender swordfight scene. The project is generated from
`blender/create_scene.py` and uses no external models, textures, fonts or plugins.

## Animation

- 15 seconds at 24 fps (360 frames)
- Two stylised articulated armoured fighters
- A short duel with sword clashes and energy sparks
- Knockdown followed by a backflip recovery
- Ground strike, unfolding energy blade and a stylised non-graphic chest impact
- Defeated rival falls; victor cheers and ascends in a multicolour extraction beam
- Timeline markers identify each beat

## Build

The GitHub Actions workflow builds `SWORD-OF-ASCENSION.blend` with Blender on an Ubuntu runner and publishes it as an Actions artifact. No local build tools are needed.

Open the downloaded `.blend` in Blender. Press Space to play the animation, or scrub the timeline. Use the Render Animation command to render all frames.

All geometry, materials, lights, camera, choreography and particles are editable in the scene.
