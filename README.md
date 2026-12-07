# Deep Vision — Underwater Image Processing Lab

This project has **two ways to run**:

## 1. Client-only (no backend, no install)
Just open `public/index.html` directly in a browser. All 4 modules
(Annotation, Segmentation, Classification, Enhancement) run entirely
in-browser using Canvas + JavaScript. This always works, with or without
the backend running.

## 2. With the backend (recommended)
The backend does the exact same image processing server-side (Node.js),
and additionally keeps a **persistent history** of every run in
`backend/data/history.json`.

### Setup
```bash
cd backend
npm install
npm start
```
Then open **http://localhost:3000** in your browser (port 3000 by default —
set `PORT=xxxx` env var to change it).

When the backend is reachable, the sidebar will show **BACKEND: CONNECTED**
and every "Run Pipeline" click is processed on the server instead of the
browser (look at the "Final Output" caption — it will say
"processed on backend (Nms)"). If the backend is not running, the app
automatically falls back to in-browser processing — nothing breaks.

### API endpoints
- `GET  /api/health` — health check
- `POST /api/process/:module` — `module` is one of `annotation`,
  `segmentation`, `classification`, `enhancement`. Send the image as
  `multipart/form-data` field `image`. Returns JSON with before/preprocessed/
  after images (base64 PNG), the 7 analysis metrics, and (for classification)
  the detected objects.
- `GET  /api/history?limit=20` — list recent runs
- `DELETE /api/history` — clear history
- `GET  /api/stats` — aggregate run counts

### Folder structure
```
backend/
  server.js              Express app, routes, JSON-file history store
  lib/imageProcessing.js Node port of the pixel-processing pipeline (Jimp, no native deps)
  public/                the frontend (index.html + app.js) — served statically
  data/history.json      run history ("database")
  package.json
```

No native build tools are required — image decode/encode uses the pure-JS
`jimp` library, so `npm install` works on any machine with Node.js, no
compiler needed.
