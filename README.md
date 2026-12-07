# Model Workshop

Make 3D models, animations, apps and 3D games in the browser.

Website: https://rashidtrader.github.io/Model-wockshop-/ (turn it on once in **Settings → Pages → Branch: main, / (root)**).

- `index.html`: the whole app.
- `ai/`: the on-device depth AI for **Phone AI** (Depth Anything V2 Small, Apache-2.0) and ONNX Runtime Web (MIT). See `ai/NOTICE.txt`.
- **Cloud AI** (one photo to a full 3D model, like Tripo) calls free AI apps on Hugging Face, one after another until one is free: TRELLIS.2 and TRELLIS (Microsoft), Hunyuan3D 2.1, 2 and 2 Turbo (Tencent), Stable Fast 3D (Stability AI) and TripoSG (VAST). Each model it makes follows the license of the AI that made it.
- Without a key, each AI makes only a few models a day for you. A free Hugging Face key (Read type), pasted in the app, gives more and unlocks TRELLIS.2 and Hunyuan3D 2.1. The key stays in your browser only.
