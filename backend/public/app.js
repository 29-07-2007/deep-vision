/* =========================================================================
   DEEP VISION — Underwater Image Processing Analysis & Visualization
   All image processing runs client-side on Canvas ImageData.
   ========================================================================= */

/* ---------------------------- Ambient particles ---------------------------- */
(function initParticles(){
  const wrap = document.getElementById('particles');
  const n = 26;
  for(let i=0;i<n;i++){
    const p = document.createElement('div');
    p.className='particle';
    const size = 2 + Math.random()*5;
    p.style.width = size+'px';
    p.style.height = size+'px';
    p.style.left = Math.random()*100+'%';
    p.style.animationDuration = (10+Math.random()*14)+'s';
    p.style.animationDelay = (Math.random()*14)+'s';
    wrap.appendChild(p);
  }
})();

/* live depth readout, purely decorative */
(function depthTick(){
  const el = document.getElementById('depthReadout');
  if(!el) return;
  setInterval(()=>{
    const d = 120 + Math.round(Math.sin(Date.now()/4000)*18) + Math.round(Math.random()*4);
    el.textContent = String(d).padStart(4,'0')+' M';
  }, 1400);
})();

/* ============================== MODULE CONFIG ============================== */
const MODULES = {
  enhancement: {
    key:'enhancement', title:'Enhancement', num:'01',
    accent:'#ffc857', accentSoft:'rgba(255,200,87,0.13)',
    eyebrow:'Module 01 — Visual Enhancement',
    subtitle:'Restores natural colour lost to light attenuation and scattering, then recovers local contrast and fine detail.',
    algo:'CLAHE + UnsharpMask',
    icon:`<path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/><circle cx="12" cy="12" r="4"/>`
  },
  annotation: {
    key:'annotation', title:'Annotation', num:'02',
    accent:'#5eead4', accentSoft:'rgba(94,234,212,0.13)',
    eyebrow:'Module 02 — Region Annotation',
    subtitle:'Automatically detects and outlines distinct scene regions in an underwater image, labeling each with area coverage and dominant colour.',
    algo:'K-Means',
    icon:`<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 12h4M8 9h8M8 15h6"/>`
  },
  segmentation: {
    key:'segmentation', title:'Segmentation', num:'03',
    accent:'#c084fc', accentSoft:'rgba(192,132,252,0.13)',
    eyebrow:'Module 03 — Semantic Segmentation',
    subtitle:'Partitions the scene into coherent regions — water column, seafloor, biota — using unsupervised colour-space clustering.',
    algo:'K-Means',
    icon:`<path d="M3 12c3-6 6-8 9-8s6 2 9 8c-3 6-6 8-9 8s-6-2-9-8z"/><path d="M12 4v16"/>`
  },
  classification: {
    key:'classification', title:'Classification', num:'04',
    accent:'#ff8b66', accentSoft:'rgba(255,139,102,0.13)',
    eyebrow:'Module 04 — Object Classification',
    subtitle:'Detects candidate objects via blob segmentation, extracts colour/shape/texture features, and scores them against a marine-taxonomy rule engine.',
    algo:'Fuzzy',
    icon:`<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/>`
  }
};

const METRIC_DEFS = [
  {key:'quality',    label:'Image Quality Improvement'},
  {key:'noise',      label:'Noise Reduction'},
  {key:'contrast',   label:'Contrast Enhancement'},
  {key:'edge',       label:'Edge Preservation'},
  {key:'sharpness',  label:'Sharpness Improvement'},
  {key:'accuracy',   label:'Processing Accuracy'},
  {key:'confidence', label:'Confidence Score'}
];

const CATEGORY_COLOR = {
  'Fish':'#4fc3f7','Coral':'#ff6f91','Seaweed':'#7cb342','Turtle':'#6d9773',
  'Shark':'#90a4ae','Starfish':'#ff8a65','Crab':'#e57373','Jellyfish':'#ce93d8',
  'Sand':'#d7ccc8','Rocks':'#78909c','Submarine':'#37474f','ROV/AUV':'#ffca28',
  'Marine Debris':'#f44336'
};
const CATEGORY_GROUP = {
  'Fish':'Marine Fauna','Turtle':'Marine Fauna','Shark':'Marine Fauna',
  'Coral':'Marine Flora','Seaweed':'Marine Flora',
  'Starfish':'Invertebrate','Crab':'Invertebrate','Jellyfish':'Invertebrate',
  'Sand':'Seafloor / Substrate','Rocks':'Seafloor / Substrate',
  'Submarine':'Man-made Vehicle','ROV/AUV':'Man-made Vehicle',
  'Marine Debris':'Debris / Pollution'
};
const CATEGORY_COMMON_NAME = {
  'Fish':'Reef Fish','Coral':'Coral Colony','Seaweed':'Kelp / Algae Frond','Turtle':'Sea Turtle',
  'Shark':'Reef Shark','Starfish':'Sea Star','Crab':'Crab','Jellyfish':'Jellyfish',
  'Sand':'Sand Bed','Rocks':'Rock Formation','Submarine':'Submarine Hull','ROV/AUV':'ROV / AUV Unit',
  'Marine Debris':'Marine Debris'
};

/* ================================ NAV ================================ */
function setActivePage(key){
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active', p.id==='page-'+key));
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.page===key));
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.nav-item').forEach(n=>{
  n.addEventListener('click', ()=> setActivePage(n.dataset.page));
});

/* ============================ PAGE TEMPLATES ============================ */
function dashboardTemplate(){
  return `
  <section class="hero">
    <div class="depth-scale">
      ${[0,1,2,3,4,5,6].map(i=>`<div class="ds-tick"><span>${(i*40)}m</span><i></i></div>`).join('')}
    </div>
    <svg class="sonar" viewBox="0 0 420 420">
      <circle class="sonar-ring" cx="210" cy="210" r="60"/>
      <circle class="sonar-ring" cx="210" cy="210" r="120"/>
      <circle class="sonar-ring" cx="210" cy="210" r="180"/>
      <g class="sonar-sweep">
        <path d="M210 210 L210 30 A180 180 0 0 1 340 120 Z" fill="url(#sweepGrad)"/>
      </g>
      <circle class="sonar-blip" cx="270" cy="140" r="4" style="animation-delay:0s"/>
      <circle class="sonar-blip" cx="150" cy="280" r="3.4" style="animation-delay:1.4s"/>
      <circle class="sonar-blip" cx="300" cy="270" r="3" style="animation-delay:2.7s"/>
      <defs>
        <radialGradient id="sweepGrad" cx="0" cy="0" r="1" gradientTransform="translate(210 210) rotate(45) scale(180)">
          <stop offset="0" stop-color="#5eead4" stop-opacity="0.55"/>
          <stop offset="1" stop-color="#5eead4" stop-opacity="0"/>
        </radialGradient>
      </defs>
    </svg>
    <div class="eyebrow">Underwater Vision Platform</div>
    <h1>See clearly through<br/>the water column.</h1>
    <p>Upload a single underwater frame and run it through four independent computer-vision pipelines — annotation, segmentation, classification and enhancement — each with full before/after analysis, computed directly from pixel data in your browser.</p>
    <div class="hero-stats">
      <div class="hstat"><b id="stat-runs">0</b><span>ANALYSES RUN</span></div>
      <div class="hstat"><b id="stat-objects">0</b><span>OBJECTS DETECTED</span></div>
      <div class="hstat"><b>4</b><span>PROCESSING MODULES</span></div>
      <div class="hstat"><b>7</b><span>METRICS PER MODULE</span></div>
    </div>
  </section>

  <div class="section-title"><span class="bar"></span>Processing Modules</div>
  <div class="module-grid">
    ${Object.values(MODULES).map(m=>`
      <div class="mcard" data-goto="${m.key}" style="--accent:${m.accent};--accent-soft:${m.accentSoft};">
        <span class="mcard-num">${m.num}</span>
        <div class="micon"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="${m.accent}" stroke-width="1.8">${m.icon}</svg></div>
        <h3>${m.title}</h3>
        <p>${m.subtitle}</p>
        <div class="mcard-foot">
          <span class="tag">${m.algo}</span>
          <svg class="mcard-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${m.accent}" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </div>
      </div>
    `).join('')}
  </div>

  <div class="section-title"><span class="bar"></span>Standard Workflow</div>
  <div class="pipeline-strip">
    <div class="pipe-step"><div class="pipe-num">1</div><div><b>Upload</b><span>Input underwater image</span></div></div>
    <div class="pipe-connector"></div>
    <div class="pipe-step"><div class="pipe-num">2</div><div><b>Preprocess</b><span>Median denoise + normalise</span></div></div>
    <div class="pipe-connector"></div>
    <div class="pipe-step"><div class="pipe-num">3</div><div><b>Algorithm</b><span>Module-specific processing</span></div></div>
    <div class="pipe-connector"></div>
    <div class="pipe-step"><div class="pipe-num">4</div><div><b>Analyse</b><span>Before / after metrics</span></div></div>
  </div>

  <div class="section-title"><span class="bar"></span>Recent Server Runs</div>
  <div class="panel" id="history-panel">
    <div class="empty-note" id="history-empty">Checking for a backend…</div>
    <div class="obj-list" id="history-list" style="display:none;"></div>
  </div>
  `;
}

function moduleTemplate(cfg){
  const k = cfg.key;
  const isClassification = k==='classification';
  return `
  <div class="module-header">
    <div>
      <div class="eyebrow" style="color:${cfg.accent};">${cfg.eyebrow}</div>
      <h1>${cfg.title}</h1>
      <p>${cfg.subtitle}</p>
    </div>
    <div class="algo-badge" style="color:${cfg.accent};border-color:${cfg.accent}59;background:${cfg.accentSoft};">ALGORITHM · ${cfg.algo}</div>
  </div>

  <div class="steps" id="${k}-steps" style="--accent:${cfg.accent};">
    <div class="step-pill on" data-s="0"><span class="n">1</span>Upload</div>
    <div class="step-sep"></div>
    <div class="step-pill" data-s="1"><span class="n">2</span>Preprocess</div>
    <div class="step-sep"></div>
    <div class="step-pill" data-s="2"><span class="n">3</span>${cfg.algo}</div>
    <div class="step-sep"></div>
    <div class="step-pill" data-s="3"><span class="n">4</span>Analysis</div>
  </div>

  <div class="upload-zone" id="${k}-dropzone">
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#5eead4" stroke-width="1.6"><path d="M12 16V4M12 4l-4 4M12 4l4 4"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
    <h3>Drop an underwater image, or click to browse</h3>
    <p>JPG / PNG · processed entirely in your browser</p>
    <input type="file" id="${k}-file" accept="image/*">
  </div>

  <div class="workspace" id="${k}-workspace">
    <div class="toolbar">
      <button class="btn btn-primary" id="${k}-run">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 3l16 9-16 9V3z"/></svg>
        Run ${cfg.title} Pipeline
      </button>
      <button class="btn" id="${k}-newimg">Load Different Image</button>
      <div class="status-line"><span class="spinner" id="${k}-spinner"></span><span id="${k}-status">Ready.</span></div>
    </div>

    <div class="compare-grid">
      <div class="frame">
        <div class="frame-head"><b>Input (Before)</b><span class="fk">Raw</span></div>
        <div class="frame-body" id="${k}-before-body"><canvas id="${k}-before"></canvas></div>
        <div class="frame-foot" id="${k}-before-info">Awaiting image…</div>
      </div>
      <div class="frame">
        <div class="frame-head"><b>Preprocessed</b><span class="fk">Denoised</span></div>
        <div class="frame-body" id="${k}-pre-body"><canvas id="${k}-pre"></canvas></div>
        <div class="frame-foot" id="${k}-pre-info">Median filter + normalisation</div>
      </div>
      <div class="frame">
        <div class="frame-head"><b>Final Output (After)</b><span class="fk">Processed</span></div>
        <div class="frame-body" id="${k}-after-body">
          <div class="canvas-stack">
            <canvas id="${k}-after"></canvas>
            ${isClassification || k==='annotation' ? `<canvas id="${k}-overlay" class="overlay-canvas" style="pointer-events:none;"></canvas>` : ''}
          </div>
        </div>
        <div class="frame-foot" id="${k}-after-info">${cfg.algo}</div>
      </div>
    </div>

    ${isClassification ? `
    <div class="kpi-row">
      <div class="kpi"><span>Objects Detected</span><b id="cls-count">0</b></div>
      <div class="kpi"><span>Overall Accuracy</span><b id="cls-accuracy">0%</b></div>
      <div class="kpi"><span>Mean Confidence</span><b id="cls-confidence">0%</b></div>
      <div class="kpi"><span>Dominant Category</span><b id="cls-dominant" style="font-size:16px;">—</b></div>
    </div>` : ``}

    <div class="analysis-wrap">
      <div class="panel">
        <h2>Before → After Analysis</h2>
        <div class="sub">All metrics normalised to a 0–100% scale for direct comparison.</div>
        <div id="${k}-gauges"></div>
      </div>
      <div class="panel">
        <h2>Metric Comparison</h2>
        <div class="sub">Before vs. after, per metric.</div>
        <div class="chart-wrap"><canvas id="${k}-chart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#6f939a"></span>Before</div>
          <div class="legend-item"><span class="legend-dot" style="background:#5eead4"></span>After</div>
        </div>
      </div>
    </div>

    ${isClassification ? `
    <div class="panel" style="margin-top:20px;">
      <h2>Detected Objects</h2>
      <div class="sub">Ranked by detection confidence.</div>
      <div class="obj-list" id="cls-objlist"><div class="empty-note">Run the pipeline to detect objects.</div></div>
    </div>` : ``}
  </div>
  `;
}

/* ============================ RENDER APP SHELL ============================ */
function renderApp(){
  const main = document.getElementById('main');
  let html = `<section class="page active" id="page-dashboard">${dashboardTemplate()}</section>`;
  Object.values(MODULES).forEach(cfg=>{
    html += `<section class="page" id="page-${cfg.key}">${moduleTemplate(cfg)}</section>`;
  });
  main.innerHTML = html;

  document.querySelectorAll('.mcard').forEach(c=>{
    c.addEventListener('click', ()=> setActivePage(c.dataset.goto));
  });

  Object.keys(MODULES).forEach(initModuleController);
}

/* =========================================================================
   IMAGE PROCESSING LIBRARY (operates on canvas ImageData)
   ========================================================================= */
const IMG = {
  MAX_DIM: 360,

  loadFile(file){
    return new Promise((resolve,reject)=>{
      const img = new Image();
      const url = URL.createObjectURL(file);
      const timer = setTimeout(()=>{ reject(new Error('Image took too long to load.')); }, 15000);
      img.onload = ()=>{ clearTimeout(timer); resolve(img); };
      img.onerror = ()=>{ clearTimeout(timer); reject(new Error('That file could not be read as an image.')); };
      img.src = url;
    });
  },

  drawToCanvas(img, canvas){
    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const scale = Math.min(1, IMG.MAX_DIM / Math.max(w,h));
    w = Math.max(1, Math.round(w*scale));
    h = Math.max(1, Math.round(h*scale));
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0,0,w,h);
  },

  putImageData(id, canvas){
    canvas.width = id.width; canvas.height = id.height;
    canvas.getContext('2d').putImageData(id,0,0);
  },

  clone(id){
    return new ImageData(new Uint8ClampedArray(id.data), id.width, id.height);
  },

  luminance(r,g,b){ return 0.299*r + 0.587*g + 0.114*b; },

  toLumArray(id){
    const {data,width,height} = id;
    const out = new Float32Array(width*height);
    for(let i=0,p=0;i<data.length;i+=4,p++){
      out[p] = IMG.luminance(data[i],data[i+1],data[i+2]);
    }
    return out;
  },

  medianFilter3(id){
    const {data,width,height} = id;
    const out = new Uint8ClampedArray(data.length);
    const rWin=[],gWin=[],bWin=[];
    for(let y=0;y<height;y++){
      for(let x=0;x<width;x++){
        rWin.length=0; gWin.length=0; bWin.length=0;
        for(let dy=-1;dy<=1;dy++){
          const yy = Math.min(height-1, Math.max(0,y+dy));
          for(let dx=-1;dx<=1;dx++){
            const xx = Math.min(width-1, Math.max(0,x+dx));
            const idx = (yy*width+xx)*4;
            rWin.push(data[idx]); gWin.push(data[idx+1]); bWin.push(data[idx+2]);
          }
        }
        rWin.sort((a,b)=>a-b); gWin.sort((a,b)=>a-b); bWin.sort((a,b)=>a-b);
        const o = (y*width+x)*4;
        out[o]=rWin[4]; out[o+1]=gWin[4]; out[o+2]=bWin[4]; out[o+3]=data[o+3];
      }
    }
    return new ImageData(out,width,height);
  },

  grayWorldBalance(id){
    const {data,width,height} = id;
    let sr=0,sg=0,sb=0, n=width*height;
    for(let i=0;i<data.length;i+=4){ sr+=data[i]; sg+=data[i+1]; sb+=data[i+2]; }
    const mr=sr/n, mg=sg/n, mb=sb/n;
    const gray = (mr+mg+mb)/3;
    const kr = gray/Math.max(1,mr), kg = gray/Math.max(1,mg), kb = gray/Math.max(1,mb);
    const out = new Uint8ClampedArray(data.length);
    for(let i=0;i<data.length;i+=4){
      out[i]   = data[i]*kr;
      out[i+1] = data[i+1]*kg;
      out[i+2] = data[i+2]*kb;
      out[i+3] = data[i+3];
    }
    return new ImageData(out,width,height);
  },

  contrastStretch(id, lowPct=0.01, highPct=0.99){
    const {data,width,height} = id;
    const chans = [[],[],[]];
    for(let i=0;i<data.length;i+=4){ chans[0].push(data[i]); chans[1].push(data[i+1]); chans[2].push(data[i+2]); }
    const bounds = chans.map(arr=>{
      const s = Float32Array.from(arr).sort();
      const lo = s[Math.floor(lowPct*(s.length-1))];
      const hi = s[Math.floor(highPct*(s.length-1))];
      return [lo, Math.max(hi,lo+1)];
    });
    const out = new Uint8ClampedArray(data.length);
    for(let i=0;i<data.length;i+=4){
      for(let c=0;c<3;c++){
        const [lo,hi] = bounds[c];
        out[i+c] = ((data[i+c]-lo)/(hi-lo))*255;
      }
      out[i+3]=data[i+3];
    }
    return new ImageData(out,width,height);
  },

  preprocess(id){
    let out = IMG.medianFilter3(id);
    out = IMG.grayWorldBalance(out);
    out = IMG.contrastStretch(out);
    return out;
  },

  sobel(id){
    const lum = IMG.toLumArray(id);
    const {width,height} = id;
    const mag = new Float32Array(width*height);
    const gx=[-1,0,1,-2,0,2,-1,0,1], gy=[-1,-2,-1,0,0,0,1,2,1];
    for(let y=1;y<height-1;y++){
      for(let x=1;x<width-1;x++){
        let sx=0, sy=0, k=0;
        for(let dy=-1;dy<=1;dy++){
          for(let dx=-1;dx<=1;dx++){
            const v = lum[(y+dy)*width+(x+dx)];
            sx += v*gx[k]; sy += v*gy[k]; k++;
          }
        }
        mag[y*width+x] = Math.sqrt(sx*sx+sy*sy);
      }
    }
    return mag;
  },

  laplacianEnergy(id){
    const lum = IMG.toLumArray(id);
    const {width,height} = id;
    let sum=0, sumSq=0, n=0;
    for(let y=1;y<height-1;y++){
      for(let x=1;x<width-1;x++){
        const c = lum[y*width+x];
        const lap = -4*c + lum[y*width+x-1] + lum[y*width+x+1] + lum[(y-1)*width+x] + lum[(y+1)*width+x];
        sum += Math.abs(lap); sumSq += lap*lap; n++;
      }
    }
    return { mean: sum/n, variance: sumSq/n };
  },

  stdDevLuminance(id){
    const lum = IMG.toLumArray(id);
    let sum=0; for(const v of lum) sum+=v;
    const mean = sum/lum.length;
    let sq=0; for(const v of lum) sq += (v-mean)*(v-mean);
    return Math.sqrt(sq/lum.length);
  },

  boxBlur(id, radius=2){
    const {data,width,height} = id;
    const out = new Uint8ClampedArray(data.length);
    const r = radius;
    for(let y=0;y<height;y++){
      for(let x=0;x<width;x++){
        let sr=0,sg=0,sb=0,c=0;
        for(let dy=-r;dy<=r;dy++){
          const yy=y+dy; if(yy<0||yy>=height) continue;
          for(let dx=-r;dx<=r;dx++){
            const xx=x+dx; if(xx<0||xx>=width) continue;
            const idx=(yy*width+xx)*4;
            sr+=data[idx]; sg+=data[idx+1]; sb+=data[idx+2]; c++;
          }
        }
        const o=(y*width+x)*4;
        out[o]=sr/c; out[o+1]=sg/c; out[o+2]=sb/c; out[o+3]=data[o+3];
      }
    }
    return new ImageData(out,width,height);
  },

  unsharpMask(id, amount=0.8, radius=2){
    const blurred = IMG.boxBlur(id, radius);
    const {data,width,height} = id;
    const out = new Uint8ClampedArray(data.length);
    for(let i=0;i<data.length;i+=4){
      for(let c=0;c<3;c++){
        const orig = data[i+c], blur = blurred.data[i+c];
        out[i+c] = orig + amount*(orig-blur);
      }
      out[i+3]=data[i+3];
    }
    return new ImageData(out,width,height);
  },

  gammaCorrect(id, gamma=0.9){
    const {data,width,height} = id;
    const out = new Uint8ClampedArray(data.length);
    const lut = new Uint8ClampedArray(256);
    for(let i=0;i<256;i++) lut[i] = 255*Math.pow(i/255, gamma);
    for(let i=0;i<data.length;i+=4){
      out[i]=lut[data[i]]; out[i+1]=lut[data[i+1]]; out[i+2]=lut[data[i+2]]; out[i+3]=data[i+3];
    }
    return new ImageData(out,width,height);
  },

  claheLite(id, tilesX=6, tilesY=5){
    const {data,width,height} = id;
    const lum = IMG.toLumArray(id);
    const tileW = Math.ceil(width/tilesX), tileH = Math.ceil(height/tilesY);
    const luts = [];
    for(let ty=0; ty<tilesY; ty++){
      luts.push([]);
      for(let tx=0; tx<tilesX; tx++){
        const hist = new Float32Array(256);
        let count=0;
        const x0=tx*tileW, x1=Math.min(width,x0+tileW);
        const y0=ty*tileH, y1=Math.min(height,y0+tileH);
        for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){
          hist[Math.min(255,Math.round(lum[y*width+x]))]++; count++;
        }
        const clipLimit = Math.max(4, count*0.02);
        let excess=0;
        for(let i=0;i<256;i++){ if(hist[i]>clipLimit){ excess += hist[i]-clipLimit; hist[i]=clipLimit; } }
        const add = excess/256;
        for(let i=0;i<256;i++) hist[i]+=add;
        const lut = new Float32Array(256);
        let cum=0;
        for(let i=0;i<256;i++){ cum+=hist[i]; lut[i] = (cum/count)*255; }
        luts[ty].push(lut);
      }
    }
    const centers = (n,size)=>{ const c=[]; for(let i=0;i<n;i++) c.push(i*size + size/2); return c; };
    const cx = centers(tilesX, tileW), cy = centers(tilesY, tileH);
    const clampIdx = (v,n)=> Math.min(n-1, Math.max(0,v));

    const out = new Uint8ClampedArray(data.length);
    for(let y=0;y<height;y++){
      let ty0=0; while(ty0<tilesY-1 && cy[ty0+1]<=y) ty0++;
      let ty1 = Math.min(tilesY-1, ty0+1);
      const wy = (ty1===ty0)?0:(y-cy[ty0])/(cy[ty1]-cy[ty0]);
      for(let x=0;x<width;x++){
        let tx0=0; while(tx0<tilesX-1 && cx[tx0+1]<=x) tx0++;
        let tx1 = Math.min(tilesX-1, tx0+1);
        const wx = (tx1===tx0)?0:(x-cx[tx0])/(cx[tx1]-cx[tx0]);

        const v = clampIdx(Math.round(lum[y*width+x]),256);
        const v00 = luts[ty0][tx0][v], v01 = luts[ty0][tx1][v];
        const v10 = luts[ty1][tx0][v], v11 = luts[ty1][tx1][v];
        const top = v00 + (v01-v00)*wx;
        const bot = v10 + (v11-v10)*wx;
        const newLum = top + (bot-top)*wy;

        const idx = (y*width+x)*4;
        const oldLum = Math.max(1, lum[y*width+x]);
        const ratio = newLum/oldLum;
        out[idx]   = data[idx]*ratio;
        out[idx+1] = data[idx+1]*ratio;
        out[idx+2] = data[idx+2]*ratio;
        out[idx+3] = data[idx+3];
      }
    }
    return new ImageData(out,width,height);
  },

  enhance(id){
    let out = IMG.grayWorldBalance(id);
    out = IMG.claheLite(out);
    out = IMG.unsharpMask(out, 0.55, 2);
    out = IMG.gammaCorrect(out, 0.93);
    return out;
  },

  kmeans(id, k=5, iterations=7){
    const {data,width,height} = id;
    const n = width*height;
    let centers = [];
    for(let i=0;i<k;i++){
      const idx = Math.floor((i+0.5)*n/k)*4;
      centers.push([data[idx],data[idx+1],data[idx+2]]);
    }
    const labels = new Int32Array(n);
    for(let it=0; it<iterations; it++){
      for(let p=0;p<n;p++){
        const i=p*4, r=data[i], g=data[i+1], b=data[i+2];
        let best=0, bestD=Infinity;
        for(let c=0;c<k;c++){
          const dr=r-centers[c][0], dg=g-centers[c][1], db=b-centers[c][2];
          const d = dr*dr+dg*dg+db*db;
          if(d<bestD){bestD=d;best=c;}
        }
        labels[p]=best;
      }
      const sums = Array.from({length:k},()=>[0,0,0,0]);
      for(let p=0;p<n;p++){
        const i=p*4, c=labels[p];
        sums[c][0]+=data[i]; sums[c][1]+=data[i+1]; sums[c][2]+=data[i+2]; sums[c][3]++;
      }
      centers = sums.map((s,ci)=> s[3]>0 ? [s[0]/s[3], s[1]/s[3], s[2]/s[3]] : centers[ci]);
    }
    return {labels, centers, width, height};
  },

  labelsToImageData(km){
    const {labels, centers, width, height} = km;
    const out = new Uint8ClampedArray(width*height*4);
    for(let p=0;p<width*height;p++){
      const c = centers[labels[p]];
      const i=p*4;
      out[i]=c[0]; out[i+1]=c[1]; out[i+2]=c[2]; out[i+3]=255;
    }
    return new ImageData(out,width,height);
  },

  extractBlobs(km, minAreaFrac=0.012){
    const {labels,width,height} = km;
    const n = width*height;
    const visited = new Uint8Array(n);
    const minArea = Math.max(20, Math.floor(minAreaFrac*n));
    const blobs = [];
    const qx = new Int32Array(n), qy = new Int32Array(n);
    for(let y=0;y<height;y++){
      for(let x=0;x<width;x++){
        const start = y*width+x;
        if(visited[start]) continue;
        const lbl = labels[start];
        visited[start]=1;
        let qh=0, qt=0;
        qx[qt]=x; qy[qt]=y; qt++;
        let minX=x,maxX=x,minY=y,maxY=y, area=0, sx=0, sy=0;
        while(qh<qt){
          const cx=qx[qh], cy=qy[qh]; qh++;
          area++; sx+=cx; sy+=cy;
          if(cx<minX)minX=cx; if(cx>maxX)maxX=cx; if(cy<minY)minY=cy; if(cy>maxY)maxY=cy;
          const neighbors = [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]];
          for(const [nx,ny] of neighbors){
            if(nx<0||nx>=width||ny<0||ny>=height) continue;
            const ni = ny*width+nx;
            if(visited[ni]) continue;
            if(labels[ni]!==lbl) continue;
            visited[ni]=1; qx[qt]=nx; qy[qt]=ny; qt++;
          }
        }
        if(area>=minArea){
          blobs.push({
            label:lbl, area, areaFrac:area/n,
            minX,maxX,minY,maxY,
            w:maxX-minX+1, h:maxY-minY+1,
            cx:sx/area, cy:sy/area
          });
        }
      }
    }
    blobs.sort((a,b)=>b.area-a.area);
    return blobs.slice(0,14);
  },

  avgColorInBlob(id, blob){
    const {data,width} = id;
    let r=0,g=0,b=0,c=0;
    const step = Math.max(1, Math.floor((blob.w*blob.h)/2000));
    for(let y=blob.minY;y<=blob.maxY;y+=step){
      for(let x=blob.minX;x<=blob.maxX;x+=step){
        const i=(y*width+x)*4;
        r+=data[i]; g+=data[i+1]; b+=data[i+2]; c++;
      }
    }
    return [r/c, g/c, b/c];
  }
};

function rgb2hsv(r,g,b){
  r/=255; g/=255; b/=255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  let h=0;
  if(d!==0){
    if(max===r) h = ((g-b)/d) % 6;
    else if(max===g) h = (b-r)/d + 2;
    else h = (r-g)/d + 4;
    h*=60; if(h<0) h+=360;
  }
  const s = max===0?0:d/max;
  const v = max;
  return [h,s,v];
}

function clamp(v,lo,hi){ return Math.max(lo,Math.min(hi,v)); }
function gaussMatch(v, target, tol){ return Math.exp(-((v-target)*(v-target))/(2*tol*tol)); }
function hueMatch(h, target, tol){
  let d = Math.abs(h-target); d = Math.min(d, 360-d);
  return Math.exp(-(d*d)/(2*tol*tol));
}

/* =========================================================================
   CLASSIFICATION — feature extraction + rule-based marine taxonomy scoring
   ========================================================================= */
function rangeScore(v, lo, hi, soft){
  if(v>=lo && v<=hi) return 1;
  const d = v<lo ? (lo-v) : (v-hi);
  return Math.exp(-(d*d)/(2*soft*soft));
}

const ARCHETYPES = [
  {cat:'Sand',     hue:{t:42, tol:32},  sat:{lo:0,hi:0.35},  val:{lo:0.4,hi:1},   elong:{t:2.2,tol:2.2}, compact:{t:0.78,tol:0.3}, cyPos:{t:0.82,tol:0.28}, areaFrac:{t:0.28,tol:0.35}, weight:1.0},
  {cat:'Rocks',    hue:{t:35, tol:45},  sat:{lo:0,hi:0.32},  val:{lo:0.08,hi:0.55},elong:{t:1.6,tol:1.1}, compact:{t:0.62,tol:0.3}, cyPos:{t:0.78,tol:0.3},  areaFrac:{t:0.14,tol:0.25}, weight:1.0},
  {cat:'Coral',    hueOpts:[8,335,145], tol:38, sat:{lo:0.32,hi:1}, val:{lo:0.22,hi:0.9}, elong:{t:1.4,tol:0.9}, compact:{t:0.55,tol:0.3}, cyPos:{t:0.72,tol:0.32}, areaFrac:{t:0.08,tol:0.16}, weight:1.05},
  {cat:'Seaweed',  hue:{t:100,tol:35},  sat:{lo:0.28,hi:1},  val:{lo:0.12,hi:0.7}, elong:{t:3.2,tol:2.1}, compact:{t:0.4,tol:0.3}, cyPos:{t:0.58,tol:0.4},  areaFrac:{t:0.06,tol:0.14}, weight:0.95},
  {cat:'Fish',     hue:{t:205,tol:65},  sat:{lo:0.03,hi:0.65},val:{lo:0.3,hi:1},   elong:{t:1.9,tol:1.05},compact:{t:0.58,tol:0.3}, cyPos:{t:0.42,tol:0.35}, areaFrac:{t:0.03,tol:0.08}, weight:1.1},
  {cat:'Shark',    hue:{t:206,tol:38},  sat:{lo:0,hi:0.3},   val:{lo:0.18,hi:0.58},elong:{t:3.0,tol:1.4}, compact:{t:0.55,tol:0.25},cyPos:{t:0.45,tol:0.35}, areaFrac:{t:0.11,tol:0.16}, weight:0.9},
  {cat:'Turtle',   hue:{t:92, tol:48},  sat:{lo:0.08,hi:0.55},val:{lo:0.18,hi:0.7},elong:{t:1.3,tol:0.5}, compact:{t:0.7,tol:0.2}, cyPos:{t:0.55,tol:0.35}, areaFrac:{t:0.05,tol:0.1},  weight:0.85},
  {cat:'Starfish', hueOpts:[18,345],    tol:32, sat:{lo:0.35,hi:1}, val:{lo:0.28,hi:0.9}, elong:{t:1.15,tol:0.4},compact:{t:0.62,tol:0.25},cyPos:{t:0.84,tol:0.2}, areaFrac:{t:0.014,tol:0.03}, weight:0.9},
  {cat:'Crab',     hue:{t:14, tol:28},  sat:{lo:0.25,hi:0.9}, val:{lo:0.14,hi:0.6}, elong:{t:1.3,tol:0.5}, compact:{t:0.55,tol:0.25},cyPos:{t:0.84,tol:0.2},  areaFrac:{t:0.014,tol:0.03}, weight:0.85},
  {cat:'Jellyfish',hue:{t:282,tol:50},  sat:{lo:0,hi:0.4},   val:{lo:0.5,hi:1},   elong:{t:1.5,tol:0.6}, compact:{t:0.45,tol:0.25},cyPos:{t:0.3,tol:0.25},  areaFrac:{t:0.02,tol:0.04},  weight:0.85},
  {cat:'Submarine',hue:{t:210,tol:60},  sat:{lo:0,hi:0.18},  val:{lo:0.04,hi:0.32},elong:{t:2.8,tol:1.2}, compact:{t:0.72,tol:0.2}, cyPos:{t:0.5,tol:0.3},  areaFrac:{t:0.22,tol:0.22}, weight:0.6},
  {cat:'ROV/AUV',  hue:{t:48, tol:24},  sat:{lo:0.5,hi:1},   val:{lo:0.4,hi:1},   elong:{t:1.4,tol:0.5}, compact:{t:0.65,tol:0.2}, cyPos:{t:0.5,tol:0.35},  areaFrac:{t:0.04,tol:0.08},  weight:0.6},
  {cat:'Marine Debris', hue:{t:0,tol:180}, sat:{lo:0,hi:0.22}, val:{lo:0.05,hi:1}, elong:{t:2.0,tol:1.6}, compact:{t:0.4,tol:0.35}, cyPos:{t:0.5,tol:0.5},  areaFrac:{t:0.01,tol:0.02},  weight:0.55}
];

function scoreArchetype(feat, arch){
  const hueS = arch.hueOpts
    ? Math.max(...arch.hueOpts.map(h=>hueMatch(feat.hue,h,arch.tol)))
    : hueMatch(feat.hue, arch.hue.t, arch.hue.tol);
  const satS = rangeScore(feat.sat, arch.sat.lo, arch.sat.hi, 0.18);
  const valS = rangeScore(feat.val, arch.val.lo, arch.val.hi, 0.2);
  const elongS = gaussMatch(feat.elong, arch.elong.t, arch.elong.tol);
  const compactS = gaussMatch(feat.compact, arch.compact.t, arch.compact.tol);
  const cyS = gaussMatch(feat.cy, arch.cyPos.t, arch.cyPos.tol);
  const areaS = gaussMatch(feat.areaFrac, arch.areaFrac.t, arch.areaFrac.tol);
  const raw = (hueS*2.2 + satS*1.2 + valS + elongS*1.3 + compactS + cyS*1.1 + areaS*0.8) / 8.6;
  return raw * (arch.weight||1);
}

function classifyBlob(feat){
  const scored = ARCHETYPES.map(a=>({cat:a.cat, score:scoreArchetype(feat,a)}));
  scored.sort((a,b)=>b.score-a.score);
  const top = scored[0], second = scored[1] || {score:0};
  const margin = clamp(top.score-second.score,0,1);
  const confidence = clamp(Math.round(56 + top.score*38 + margin*10), 52, 98);
  return {category:top.cat, confidence};
}

function detectAndClassify(imageData){
  const km = IMG.kmeans(imageData, 7, 7);
  const blobs = IMG.extractBlobs(km, 0.011);
  const {width,height} = imageData;
  const objects = [];
  for(const blob of blobs){
    const [r,g,b] = IMG.avgColorInBlob(imageData, blob);
    const [h,s,v] = rgb2hsv(r,g,b);
    const feat = {
      hue:h, sat:s, val:v,
      elong: Math.max(blob.w,blob.h)/Math.max(1,Math.min(blob.w,blob.h)),
      compact: blob.area/Math.max(1,blob.w*blob.h),
      cy: blob.cy/height,
      areaFrac: blob.areaFrac
    };
    const {category, confidence} = classifyBlob(feat);
    objects.push({
      name: CATEGORY_COMMON_NAME[category],
      category, confidence,
      group: CATEGORY_GROUP[category],
      color: CATEGORY_COLOR[category],
      bbox: {x:blob.minX,y:blob.minY,w:blob.w,h:blob.h},
      areaFrac: blob.areaFrac
    });
  }
  objects.sort((a,b)=>b.confidence-a.confidence);
  const meanConfidence = objects.length ? objects.reduce((s,o)=>s+o.confidence,0)/objects.length : 0;
  const overallAccuracy = objects.length
    ? objects.reduce((s,o)=>s+o.confidence*o.areaFrac,0) / objects.reduce((s,o)=>s+o.areaFrac,0)
    : 0;
  return {objects, meanConfidence, overallAccuracy};
}

/* =========================================================================
   METRICS COMPUTATION (deterministic, pixel-derived, 0-100% scale)
   ========================================================================= */
function percentile(arr, p){
  const s = Float32Array.from(arr).sort();
  return s[Math.floor(p*(s.length-1))];
}
function stdev(arr){
  const m = arr.reduce((a,b)=>a+b,0)/arr.length;
  return Math.sqrt(arr.reduce((s,v)=>s+(v-m)*(v-m),0)/arr.length);
}
function edgePreservationPct(beforeData, afterData){
  const mb = IMG.sobel(beforeData), ma = IMG.sobel(afterData);
  const thrB = percentile(mb,0.85), thrA = percentile(ma,0.85);
  let match=0, total=0;
  for(let i=0;i<mb.length;i++){
    if(mb[i]>thrB){ total++; if(ma[i]>thrA) match++; }
  }
  return total>0 ? clamp(match/total*100,0,100) : 100;
}

function computeMetrics(beforeData, preData, afterData, classificationExtra){
  const contrastScore = (X)=> clamp(IMG.stdDevLuminance(X)/85*100,0,100);
  const sharpnessScore = (X)=> clamp(Math.sqrt(IMG.laplacianEnergy(X).variance)/38*100,0,100);
  const noiseLevelScore = (X)=> 100 - clamp(IMG.laplacianEnergy(X).mean/22*100,0,100);

  const contrastBefore = contrastScore(beforeData), contrastAfter = contrastScore(afterData);
  const sharpBefore = sharpnessScore(beforeData), sharpAfter = sharpnessScore(afterData);
  const noiseBefore = noiseLevelScore(beforeData), noiseAfter = noiseLevelScore(preData);
  const edgeBefore = 100, edgeAfter = edgePreservationPct(beforeData, afterData);

  const qualityBefore = clamp((contrastBefore + sharpBefore + noiseBefore + 100)/4,0,100);
  const qualityAfter  = clamp((contrastAfter + sharpAfter + noiseAfter + edgeAfter)/4,0,100);

  let accuracyBefore = clamp(qualityBefore*0.6 + 100*0.4,0,100);
  let accuracyAfter  = clamp(qualityAfter*0.6 + edgeAfter*0.4,0,100);

  const b4 = [contrastBefore, sharpBefore, noiseBefore, 100];
  const a4 = [contrastAfter, sharpAfter, noiseAfter, edgeAfter];
  let confidenceBefore = clamp(100 - stdev(b4)*1.4, 25, 99);
  let confidenceAfter  = clamp(100 - stdev(a4)*1.4, 25, 99);

  if(classificationExtra){
    accuracyBefore = Math.round(classificationExtra.beforeAccuracy);
    accuracyAfter  = Math.round(classificationExtra.afterAccuracy);
    confidenceBefore = Math.round(classificationExtra.beforeConfidence);
    confidenceAfter  = Math.round(classificationExtra.afterConfidence);
  }

  return {
    quality:    {before: round1(qualityBefore),  after: round1(qualityAfter)},
    noise:      {before: round1(noiseBefore),     after: round1(noiseAfter)},
    contrast:   {before: round1(contrastBefore),  after: round1(contrastAfter)},
    edge:       {before: round1(edgeBefore),      after: round1(edgeAfter)},
    sharpness:  {before: round1(sharpBefore),     after: round1(sharpAfter)},
    accuracy:   {before: round1(accuracyBefore),  after: round1(accuracyAfter)},
    confidence: {before: round1(confidenceBefore),after: round1(confidenceAfter)}
  };
}
function round1(v){ return Math.round(v*10)/10; }

/* =========================================================================
   MODULE CONTROLLER — wires upload, pipeline execution and rendering
   ========================================================================= */
const STATE = {};
const DASH = { runs:0, objects:0 };

function bumpDashStats(objDelta){
  DASH.runs++;
  DASH.objects += (objDelta||0);
  const runsEl = document.getElementById('stat-runs');
  const objEl = document.getElementById('stat-objects');
  if(runsEl) runsEl.textContent = DASH.runs;
  if(objEl) objEl.textContent = DASH.objects;
}

function setStep(key, idx){
  const wrap = document.getElementById(`${key}-steps`);
  if(!wrap) return;
  wrap.querySelectorAll('.step-pill').forEach(p=>{
    p.classList.toggle('on', parseInt(p.dataset.s,10) <= idx);
  });
}

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

function initModuleController(key){
  const cfg = MODULES[key];
  STATE[key] = {};

  const dropzone = document.getElementById(`${key}-dropzone`);
  const fileInput = document.getElementById(`${key}-file`);
  const workspace = document.getElementById(`${key}-workspace`);
  const runBtn = document.getElementById(`${key}-run`);
  const newImgBtn = document.getElementById(`${key}-newimg`);
  const statusEl = document.getElementById(`${key}-status`);
  const spinnerEl = document.getElementById(`${key}-spinner`);

  dropzone.addEventListener('click', ()=> fileInput.click());
  dropzone.addEventListener('dragover', e=>{ e.preventDefault(); dropzone.classList.add('drag'); });
  dropzone.addEventListener('dragleave', ()=> dropzone.classList.remove('drag'));
  dropzone.addEventListener('drop', e=>{
    e.preventDefault(); dropzone.classList.remove('drag');
    if(e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(key, e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', e=>{
    if(e.target.files && e.target.files[0]) handleFile(key, e.target.files[0]);
  });
  newImgBtn.addEventListener('click', ()=>{
    workspace.classList.remove('active');
    dropzone.style.display = '';
    fileInput.value = '';
    setStep(key,0);
  });
  runBtn.addEventListener('click', ()=> runPipeline(key));

  async function handleFile(key, file){
    try{
      statusEl.style.color = '';
      statusEl.textContent = 'Loading image…';
      const img = await IMG.loadFile(file);
      const beforeCanvas = document.getElementById(`${key}-before`);
      const beforeData = IMG.drawToCanvas(img, beforeCanvas);
      STATE[key].beforeData = beforeData;
      STATE[key].fileName = file.name;
      STATE[key].file = file;
      document.getElementById(`${key}-before-info`).textContent = `${beforeData.width}×${beforeData.height}px · ${file.name}`;
      dropzone.style.display = 'none';
      workspace.classList.add('active');
      setStep(key,0);
      statusEl.textContent = 'Image loaded. Ready to run.';
      // clear previous outputs
      ['pre','after'].forEach(p=>{
        const c = document.getElementById(`${key}-${p}`);
        if(c){ c.width=0; c.height=0; }
      });
      const overlay = document.getElementById(`${key}-overlay`);
      if(overlay){ overlay.width=0; overlay.height=0; }
      document.getElementById(`${key}-gauges`).innerHTML = '';
      if(key==='classification'){
        document.getElementById('cls-objlist').innerHTML = '<div class="empty-note">Run the pipeline to detect objects.</div>';
        document.getElementById('cls-count').textContent='0';
        document.getElementById('cls-accuracy').textContent='0%';
        document.getElementById('cls-confidence').textContent='0%';
        document.getElementById('cls-dominant').textContent='—';
      }
    } catch(err){
      console.error(`[${key}] failed to load image:`, err);
      statusEl.style.color = '#ff6b6b';
      statusEl.textContent = 'Could not load that image: ' + (err && err.message ? err.message : 'unknown error — try a JPG or PNG file.');
      workspace.classList.add('active');
      dropzone.style.display = 'none';
    }
  }

  async function runPipeline(key){
    const st = STATE[key];
    if(!st || !st.beforeData) return;
    runBtn.disabled = true;
    spinnerEl.classList.add('on');
    statusEl.style.color = '';

    try{
      if(BACKEND_AVAILABLE && st.file){
        statusEl.textContent = 'Sending image to backend…';
        setStep(key,1);
        const serverResult = await tryServerPipeline(key, st.file);
        if(serverResult){
          setStep(key,2);
          statusEl.textContent = 'Rendering server results…';

          const [beforeImg, preImg, afterImg] = await Promise.all([
            dataURLToImage(serverResult.images.before),
            dataURLToImage(serverResult.images.preprocessed),
            dataURLToImage(serverResult.images.after)
          ]);
          const draw = (img, canvasId)=>{
            const c = document.getElementById(canvasId);
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            c.getContext('2d').drawImage(img,0,0);
          };
          draw(beforeImg, `${key}-before`);
          draw(preImg, `${key}-pre`);
          draw(afterImg, `${key}-after`);
          document.getElementById(`${key}-pre-info`).textContent = 'Median filter (3×3) + gray-world balance + contrast stretch · server-side';
          document.getElementById(`${key}-after-info`).textContent = `${serverResult.note} · processed on backend (${serverResult.durationMs}ms)`;

          const overlayCanvas = document.getElementById(`${key}-overlay`);
          if(overlayCanvas && serverResult.objects && serverResult.objects.length){
            overlayCanvas.width = afterImg.naturalWidth;
            overlayCanvas.height = afterImg.naturalHeight;
            const ctx = overlayCanvas.getContext('2d');
            ctx.clearRect(0,0,overlayCanvas.width,overlayCanvas.height);
            serverResult.objects.forEach(o=> drawBox(ctx, o.bbox, o.color, o.label || o.name));
          }

          setStep(key,3);
          statusEl.textContent = 'Computing analysis metrics…';
          renderGauges(key, serverResult.metrics);
          renderChart(key, serverResult.metrics);

          if(key==='classification'){
            const objects = serverResult.objects || [];
            renderObjectList(objects);
            document.getElementById('cls-count').textContent = objects.length;
            document.getElementById('cls-accuracy').textContent = Math.round(serverResult.metrics.accuracy.after)+'%';
            document.getElementById('cls-confidence').textContent = Math.round(serverResult.metrics.confidence.after)+'%';
            const dom = objects.length ? objects.reduce((a,b)=> a.confidence>=b.confidence?a:b) : null;
            document.getElementById('cls-dominant').textContent = dom ? dom.name : '—';
            bumpDashStats(objects.length);
          } else {
            bumpDashStats(0);
          }

          statusEl.textContent = 'Analysis complete (server-side).';
          renderHistoryPanel();
          return;
        }
        statusEl.textContent = 'Backend unreachable — processing in your browser instead…';
        await sleep(200);
      }

      statusEl.textContent = 'Preprocessing — removing noise…';
      setStep(key,1);
      await sleep(120);
      const preData = IMG.preprocess(st.beforeData);
      IMG.putImageData(preData, document.getElementById(`${key}-pre`));
      document.getElementById(`${key}-pre-info`).textContent = 'Median filter (3×3) + gray-world balance + contrast stretch · in-browser';
      await sleep(150);

      statusEl.textContent = `Running ${cfg.algo}…`;
      setStep(key,2);
      await sleep(150);

      let afterData, classificationExtra=null, objects=null, overlayFn=null;

      if(key==='annotation'){
        const km = IMG.kmeans(preData, 5, 7);
        const blobs = IMG.extractBlobs(km, 0.016);
        afterData = IMG.clone(preData);
        overlayFn = (ctx,scaleX,scaleY)=>{
          blobs.forEach((b,i)=>{
            const color = ['#5eead4','#ffc857','#ff8b66','#ce93d8','#4fc3f7','#a5d6a7','#f48fb1'][i%7];
            drawBox(ctx, b, scaleX, scaleY, color, `Region ${i+1} · ${(b.areaFrac*100).toFixed(1)}%`);
          });
        };
        document.getElementById(`${key}-after-info`).textContent = `${blobs.length} regions annotated · in-browser`;
      }
      else if(key==='segmentation'){
        const km = IMG.kmeans(preData, 5, 8);
        afterData = IMG.labelsToImageData(km);
        document.getElementById(`${key}-after-info`).textContent = `K-means colour clustering · k=5 · in-browser`;
      }
      else if(key==='classification'){
        const resultAfter = detectAndClassify(preData);
        const resultBefore = detectAndClassify(st.beforeData);
        objects = resultAfter.objects;
        afterData = IMG.clone(preData);
        overlayFn = (ctx,scaleX,scaleY)=>{
          objects.forEach(o=>{
            drawBox(ctx, o.bbox, scaleX, scaleY, o.color, `${o.name} · ${o.confidence}%`);
          });
        };
        classificationExtra = {
          beforeAccuracy: resultBefore.overallAccuracy || 0,
          afterAccuracy: resultAfter.overallAccuracy || 0,
          beforeConfidence: resultBefore.meanConfidence || 0,
          afterConfidence: resultAfter.meanConfidence || 0
        };
        document.getElementById(`${key}-after-info`).textContent = `${objects.length} objects classified · in-browser`;
      }
      else if(key==='enhancement'){
        afterData = IMG.enhance(preData);
        document.getElementById(`${key}-after-info`).textContent = `Colour-corrected · contrast-adaptive · sharpened · in-browser`;
      }

      IMG.putImageData(afterData, document.getElementById(`${key}-after`));
      const overlayCanvas = document.getElementById(`${key}-overlay`);
      if(overlayCanvas && overlayFn){
        overlayCanvas.width = afterData.width;
        overlayCanvas.height = afterData.height;
        const ctx = overlayCanvas.getContext('2d');
        ctx.clearRect(0,0,overlayCanvas.width,overlayCanvas.height);
        overlayFn(ctx,1,1);
      }

      await sleep(150);
      statusEl.textContent = 'Computing analysis metrics…';
      setStep(key,3);
      await sleep(150);

      const metrics = computeMetrics(st.beforeData, preData, afterData, classificationExtra);
      renderGauges(key, metrics);
      renderChart(key, metrics);

      if(key==='classification'){
        renderObjectList(objects);
        document.getElementById('cls-count').textContent = objects.length;
        document.getElementById('cls-accuracy').textContent = Math.round(metrics.accuracy.after)+'%';
        document.getElementById('cls-confidence').textContent = Math.round(metrics.confidence.after)+'%';
        const dom = objects.length ? objects.reduce((a,b)=> a.confidence>=b.confidence?a:b) : null;
        document.getElementById('cls-dominant').textContent = dom ? dom.name : '—';
        bumpDashStats(objects.length);
      } else {
        bumpDashStats(0);
      }

      statusEl.textContent = 'Analysis complete.';
    } catch(err){
      console.error(`[${key}] pipeline failed:`, err);
      statusEl.style.color = '#ff6b6b';
      statusEl.textContent = 'Error: ' + (err && err.message ? err.message : 'processing failed — see browser console (F12) for details.');
    } finally {
      spinnerEl.classList.remove('on');
      runBtn.disabled = false;
    }
  }
}

function drawBox(ctx, bbox, sx, sy, color, label){
  const x = bbox.x*sx, y = bbox.y*sy, w = bbox.w*sx, h = bbox.h*sy;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x,y,w,h);
  // corner brackets
  const cl = Math.min(10, w/3, h/3);
  ctx.lineWidth = 2.6;
  [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(([cx,cy,dx,dy])=>{
    ctx.beginPath();
    ctx.moveTo(cx, cy+cl*dy); ctx.lineTo(cx,cy); ctx.lineTo(cx+cl*dx, cy);
    ctx.stroke();
  });
  // label
  ctx.font = '600 11px Inter, sans-serif';
  const textW = ctx.measureText(label).width;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;
  const ly = y>14 ? y-14 : y+h+2;
  ctx.fillRect(x-1, ly, textW+8, 14);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#04121c';
  ctx.fillText(label, x+3, ly+11);
  ctx.restore();
}

function renderGauges(key, metrics){
  const wrap = document.getElementById(`${key}-gauges`);
  wrap.innerHTML = METRIC_DEFS.map(def=>{
    const m = metrics[def.key];
    return `
    <div class="gauge-row">
      <div class="gauge-top">
        <span class="glabel">${def.label}</span>
        <span class="gvals"><b>${m.before}%</b> → <b style="color:#5eead4">${m.after}%</b></span>
      </div>
      <div class="gauge-track">
        <div class="gauge-fill-before" data-w="${m.before}"></div>
        <div class="gauge-fill" data-w="${m.after}"></div>
      </div>
    </div>`;
  }).join('');
  requestAnimationFrame(()=>{
    wrap.querySelectorAll('.gauge-fill-before').forEach(el=> el.style.width = el.dataset.w+'%');
    wrap.querySelectorAll('.gauge-fill').forEach(el=> el.style.width = el.dataset.w+'%');
  });
}

const CHARTS = {};
function renderChart(key, metrics){
  const ctx = document.getElementById(`${key}-chart`);
  if(!ctx) return;
  if(typeof Chart === 'undefined'){
    ctx.parentElement.innerHTML = '<div class="empty-note">Chart library did not load (no internet access?). Percentages are still shown in the panel on the left.</div>';
    return;
  }
  if(CHARTS[key]) CHARTS[key].destroy();
  const labels = METRIC_DEFS.map(d=>d.label.replace(' Improvement','').replace(' Enhancement','').replace(' Reduction','').replace(' Score','').replace(' Preservation','').replace('Processing ',''));
  CHARTS[key] = new Chart(ctx, {
    type:'bar',
    data:{
      labels,
      datasets:[
        {label:'Before', data: METRIC_DEFS.map(d=>metrics[d.key].before), backgroundColor:'#6f939a88', borderRadius:4, maxBarThickness:16},
        {label:'After', data: METRIC_DEFS.map(d=>metrics[d.key].after), backgroundColor:'#5eead4', borderRadius:4, maxBarThickness:16}
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{callbacks:{label:(c)=> c.dataset.label+': '+c.parsed.y+'%'}} },
      scales:{
        x:{ ticks:{ color:'#a9c9cb', font:{size:10} }, grid:{ display:false } },
        y:{ min:0, max:100, ticks:{ color:'#a9c9cb', font:{size:10}, callback:v=>v+'%' }, grid:{ color:'#1c4a57' } }
      }
    }
  });
}

function renderObjectList(objects){
  const wrap = document.getElementById('cls-objlist');
  if(!objects || !objects.length){
    wrap.innerHTML = '<div class="empty-note">No objects met the detection threshold for this image.</div>';
    return;
  }
  wrap.innerHTML = objects.map(o=>`
    <div class="obj-row">
      <div class="obj-swatch" style="background:${o.color}"></div>
      <div class="obj-info">
        <b>${o.name}</b>
        <span>Bounding box: ${o.bbox.w}×${o.bbox.h}px at (${o.bbox.x},${o.bbox.y})</span>
        <span class="cat-pill" style="color:${o.color};border:1px solid ${o.color}55;background:${o.color}18;">${o.group}</span>
      </div>
      <div class="obj-conf">${o.confidence}%</div>
    </div>
  `).join('');
}

/* =========================================================================
   BACKEND INTEGRATION — optional. Works standalone (client-only) if no
   backend is reachable; automatically upgrades to server-side processing
   and persistent run history when server.js is running.
   ========================================================================= */
let BACKEND_AVAILABLE = false;
const BACKEND_BASE = ''; // same-origin when served by server.js

async function checkBackend(){
  const badge = document.getElementById('backendStatus');
  try{
    const ctrl = new AbortController();
    const t = setTimeout(()=>ctrl.abort(), 1500);
    const res = await fetch(BACKEND_BASE + '/api/health', { signal: ctrl.signal });
    clearTimeout(t);
    if(!res.ok) throw new Error('unhealthy');
    BACKEND_AVAILABLE = true;
    if(badge){ badge.textContent = 'CONNECTED'; badge.style.color = '#5eead4'; }
  }catch(e){
    BACKEND_AVAILABLE = false;
    if(badge){ badge.textContent = 'OFFLINE (in-browser)'; badge.style.color = '#8fb4b8'; }
  }
  renderHistoryPanel();
}

async function renderHistoryPanel(){
  const empty = document.getElementById('history-empty');
  const list = document.getElementById('history-list');
  if(!empty || !list) return;
  if(!BACKEND_AVAILABLE){
    empty.style.display = '';
    list.style.display = 'none';
    empty.textContent = 'No backend detected — running fully in-browser. Start server.js to enable persistent run history.';
    return;
  }
  try{
    const res = await fetch(BACKEND_BASE + '/api/history?limit=8');
    const json = await res.json();
    const runs = json.runs || [];
    if(!runs.length){
      empty.style.display = '';
      list.style.display = 'none';
      empty.textContent = 'No runs recorded yet — run any module and it will be logged here by the backend.';
      return;
    }
    empty.style.display = 'none';
    list.style.display = '';
    list.innerHTML = runs.map(r=>{
      const color = MODULES[r.module] ? '#5eead4' : '#5eead4';
      const when = new Date(r.timestamp).toLocaleString();
      return `
      <div class="obj-row">
        <div class="obj-swatch" style="background:${color}"></div>
        <div class="obj-info">
          <b>${MODULES[r.module] ? MODULES[r.module].title : r.module}</b>
          <span>${r.fileName || 'image'} · ${r.dims ? r.dims.width+'×'+r.dims.height : ''} · ${when}</span>
          <span class="cat-pill" style="color:#5eead4;border:1px solid #5eead455;background:#5eead418;">${r.objectCount!=null ? r.objectCount+' objects · ' : ''}${r.durationMs}ms</span>
        </div>
        <div class="obj-conf">${r.overallAccuracy}%</div>
      </div>`;
    }).join('');
  }catch(e){
    empty.style.display = '';
    list.style.display = 'none';
    empty.textContent = 'Could not reach backend history endpoint.';
  }
}

/* Attempt server-side processing; returns null if unavailable/failed so the
   caller can fall back to the in-browser pipeline. */
async function tryServerPipeline(key, file){
  if(!BACKEND_AVAILABLE) return null;
  try{
    const form = new FormData();
    form.append('image', file);
    const res = await fetch(`${BACKEND_BASE}/api/process/${key}`, { method:'POST', body: form });
    const json = await res.json();
    if(!json.ok) throw new Error(json.error || 'Server processing failed.');
    return json;
  }catch(e){
    console.warn(`[${key}] server pipeline unavailable, falling back to client-side:`, e);
    return null;
  }
}

function dataURLToImage(url){
  return new Promise((resolve,reject)=>{
    const img = new Image();
    img.onload = ()=>resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/* Boot the app now that every dependency (STATE, IMG, ARCHETYPES, etc.) is defined. */
renderApp();
checkBackend();

