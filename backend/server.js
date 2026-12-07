/* =========================================================================
   DEEP VISION — Backend API server
   Express + Multer + a lightweight JSON-file "database" for run history.
   Run:  npm install && npm start   (then open http://localhost:3000)
   ========================================================================= */
const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { runModule } = require('./lib/imageProcessing');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const VALID_MODULES = ['annotation', 'segmentation', 'classification', 'enhancement'];

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(HISTORY_FILE)) fs.writeFileSync(HISTORY_FILE, '[]');

function readHistory() {
  try { return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')); }
  catch { return []; }
}
function writeHistory(list) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(list, null, 2));
}
function appendHistory(record) {
  const list = readHistory();
  list.unshift(record);
  // keep the file bounded
  writeHistory(list.slice(0, 200));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image files are accepted.'));
    cb(null, true);
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---------------------------- health check ---------------------------- */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'deep-vision-backend', time: new Date().toISOString() });
});

/* ---------------------------- run a processing module ---------------------------- */
app.post('/api/process/:module', upload.single('image'), async (req, res) => {
  const module = req.params.module;
  if (!VALID_MODULES.includes(module)) {
    return res.status(400).json({ ok: false, error: `Unknown module "${module}". Expected one of: ${VALID_MODULES.join(', ')}` });
  }
  if (!req.file) {
    return res.status(400).json({ ok: false, error: 'No image file was uploaded (expected multipart/form-data field "image").' });
  }

  try {
    const started = Date.now();
    const result = await runModule(module, req.file.buffer);
    const durationMs = Date.now() - started;

    const record = {
      id: uuidv4(),
      module,
      fileName: req.file.originalname,
      dims: result.dims,
      metrics: result.metrics,
      objectCount: result.objects ? result.objects.length : null,
      overallAccuracy: result.metrics.accuracy.after,
      confidence: result.metrics.confidence.after,
      durationMs,
      timestamp: new Date().toISOString()
    };
    appendHistory(record);

    res.json({ ok: true, id: record.id, durationMs, ...result });
  } catch (err) {
    console.error(`[/api/process/${module}] failed:`, err);
    res.status(500).json({ ok: false, error: err.message || 'Processing failed on the server.' });
  }
});

/* ---------------------------- history ---------------------------- */
app.get('/api/history', (req, res) => {
  const limit = Math.min(100, parseInt(req.query.limit, 10) || 20);
  const list = readHistory().slice(0, limit);
  res.json({ ok: true, count: list.length, runs: list });
});

app.delete('/api/history', (req, res) => {
  writeHistory([]);
  res.json({ ok: true, cleared: true });
});

app.get('/api/stats', (req, res) => {
  const list = readHistory();
  const totalObjects = list.reduce((s, r) => s + (r.objectCount || 0), 0);
  const byModule = {};
  VALID_MODULES.forEach(m => { byModule[m] = list.filter(r => r.module === m).length; });
  res.json({ ok: true, totalRuns: list.length, totalObjects, byModule });
});

/* ---------------------------- fallback to SPA ---------------------------- */
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: err.message || 'Unexpected server error.' });
});

app.listen(PORT, () => {
  console.log(`Deep Vision backend running at http://localhost:${PORT}`);
});
