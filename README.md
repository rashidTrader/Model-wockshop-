# Model Workshop

Make 3D models, animations, apps and 3D games in the browser.

Website: https://rashidtrader.github.io/Model-wockshop-/ (turn it on once in **Settings → Pages → Branch: main, / (root)**).

- `index.html`: the whole app.
- `horror.html`: **The Ward**, a first-person 3D horror game (flashlight with real-time shadows, crates you can grab and throw, a creature that hunts you, jumpscares). Play it at https://rashidtrader.github.io/Model-wockshop-/horror.html
- `kalkutu/`: **Kalkutu**, a cave survival horror game in Hindi or English. A picnic goes wrong, and you must escape a mountain cave where a horned, winged demon lives. It has 8 checkpoints, story cutscenes, a torch with a battery, food, water, hiding spots, glow sticks, and a 3D model viewer with blockout and textured looks. Play it at https://rashidtrader.github.io/Model-wockshop-/kalkutu/
- `ai/`: the AIs that run on your phone, inside the page (nothing is uploaded). See `ai/NOTICE.txt` for each one's authors and license.
  - **Smart match** (Photo to 3D): TinyCLIP (MIT) says what the photo shows, from about 100 everyday things, animals and people; then a clean model of that kind of thing is built and fitted to the photo: a box gets its real width, height and depth, a pipe becomes a cylinder, a bottle is turned round its middle, and a person is built from 33 body points found by MediaPipe Pose (Apache-2.0), each with its own depth.
  - **Main-object AI**: U²-Net-p (Apache-2.0) finds the main thing in the photo, so the whole object is picked, down to where it stands.
  - **Phone AI** depth: Depth Anything V2 Small (Apache-2.0), run with ONNX Runtime Web (MIT).
- **Cloud AI** (one photo to a full 3D model, like Tripo) calls free AI apps on Hugging Face, one after another until one is free: TRELLIS.2 and TRELLIS (Microsoft), Hunyuan3D 2.1, 2 and 2 Turbo (Tencent), Stable Fast 3D (Stability AI) and TripoSG (VAST). Each model it makes follows the license of the AI that made it.
- Without a key, each Cloud AI makes only a few models a day for you. A free Hugging Face key (Read type), pasted in the app, gives more and unlocks TRELLIS.2 and Hunyuan3D 2.1. The key stays in your browser only.
