/* =========================================================================
   SERVER-SIDE IMAGE PROCESSING ENGINE
   Node.js port of the browser pipeline (same algorithms, same maths) using
   the 'canvas' package so a real backend can do the identical processing
   the client does, plus persist a history of every run.
   ========================================================================= */
const { Jimp } = require('jimp');

const MAX_DIM = 360;

/* ---------------------------- core helpers ---------------------------- */
function makeImageData(data, width, height){
  return { data, width, height };
}

async function bufferToImageData(buffer){
  const img = await Jimp.read(buffer);
  const scale = Math.min(1, MAX_DIM / Math.max(img.bitmap.width, img.bitmap.height));
  const w = Math.max(1, Math.round(img.bitmap.width * scale));
  const h = Math.max(1, Math.round(img.bitmap.height * scale));
  img.scaleToFit({ w, h });
  return makeImageData(new Uint8ClampedArray(img.bitmap.data), img.bitmap.width, img.bitmap.height);
}

async function imageDataToDataURL(id){
  const img = new Jimp({ data: Buffer.from(id.data), width: id.width, height: id.height });
  return img.getBase64('image/png');
}

function clone(id){ return makeImageData(new Uint8ClampedArray(id.data), id.width, id.height); }
function luminance(r,g,b){ return 0.299*r + 0.587*g + 0.114*b; }
function toLumArray(id){
  const { data, width, height } = id;
  const out = new Float32Array(width*height);
  for(let i=0,p=0;i<data.length;i+=4,p++) out[p] = luminance(data[i],data[i+1],data[i+2]);
  return out;
}
function clamp(v,lo,hi){ return Math.max(lo, Math.min(hi, v)); }

/* ---------------------------- preprocessing ---------------------------- */
function medianFilter3(id){
  const { data, width, height } = id;
  const out = new Uint8ClampedArray(data.length);
  const rWin=[], gWin=[], bWin=[];
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      rWin.length=0; gWin.length=0; bWin.length=0;
      for(let dy=-1;dy<=1;dy++){
        const yy = Math.min(height-1, Math.max(0,y+dy));
        for(let dx=-1;dx<=1;dx++){
          const xx = Math.min(width-1, Math.max(0,x+dx));
          const idx=(yy*width+xx)*4;
          rWin.push(data[idx]); gWin.push(data[idx+1]); bWin.push(data[idx+2]);
        }
      }
      rWin.sort((a,b)=>a-b); gWin.sort((a,b)=>a-b); bWin.sort((a,b)=>a-b);
      const o=(y*width+x)*4;
      out[o]=rWin[4]; out[o+1]=gWin[4]; out[o+2]=bWin[4]; out[o+3]=data[o+3];
    }
  }
  return makeImageData(out,width,height);
}

function grayWorldBalance(id){
  const { data, width, height } = id;
  let sr=0,sg=0,sb=0, n=width*height;
  for(let i=0;i<data.length;i+=4){ sr+=data[i]; sg+=data[i+1]; sb+=data[i+2]; }
  const mr=sr/n, mg=sg/n, mb=sb/n, gray=(mr+mg+mb)/3;
  const kr=gray/Math.max(1,mr), kg=gray/Math.max(1,mg), kb=gray/Math.max(1,mb);
  const out = new Uint8ClampedArray(data.length);
  for(let i=0;i<data.length;i+=4){
    out[i]=data[i]*kr; out[i+1]=data[i+1]*kg; out[i+2]=data[i+2]*kb; out[i+3]=data[i+3];
  }
  return makeImageData(out,width,height);
}

function contrastStretch(id, lowPct=0.01, highPct=0.99){
  const { data, width, height } = id;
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
    for(let c=0;c<3;c++){ const [lo,hi]=bounds[c]; out[i+c] = ((data[i+c]-lo)/(hi-lo))*255; }
    out[i+3]=data[i+3];
  }
  return makeImageData(out,width,height);
}

function preprocess(id){ return contrastStretch(grayWorldBalance(medianFilter3(id))); }

/* ---------------------------- quality metrics ---------------------------- */
function sobel(id){
  const lum = toLumArray(id);
  const { width, height } = id;
  const mag = new Float32Array(width*height);
  const gx=[-1,0,1,-2,0,2,-1,0,1], gy=[-1,-2,-1,0,0,0,1,2,1];
  for(let y=1;y<height-1;y++){
    for(let x=1;x<width-1;x++){
      let sx=0, sy=0, k=0;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        const v = lum[(y+dy)*width+(x+dx)]; sx+=v*gx[k]; sy+=v*gy[k]; k++;
      }
      mag[y*width+x]=Math.sqrt(sx*sx+sy*sy);
    }
  }
  return mag;
}
function laplacianEnergy(id){
  const lum = toLumArray(id);
  const { width, height } = id;
  let sum=0, sumSq=0, n=0;
  for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++){
    const c=lum[y*width+x];
    const lap=-4*c+lum[y*width+x-1]+lum[y*width+x+1]+lum[(y-1)*width+x]+lum[(y+1)*width+x];
    sum+=Math.abs(lap); sumSq+=lap*lap; n++;
  }
  return { mean: sum/n, variance: sumSq/n };
}
function stdDevLuminance(id){
  const lum = toLumArray(id);
  let sum=0; for(const v of lum) sum+=v;
  const mean=sum/lum.length;
  let sq=0; for(const v of lum) sq+=(v-mean)*(v-mean);
  return Math.sqrt(sq/lum.length);
}
function percentile(arr,p){ const s=Float32Array.from(arr).sort(); return s[Math.floor(p*(s.length-1))]; }
function stdev(arr){ const m=arr.reduce((a,b)=>a+b,0)/arr.length; return Math.sqrt(arr.reduce((s,v)=>s+(v-m)*(v-m),0)/arr.length); }
function edgePreservationPct(beforeData, afterData){
  const mb=sobel(beforeData), ma=sobel(afterData);
  const thrB=percentile(mb,0.85), thrA=percentile(ma,0.85);
  let match=0, total=0;
  for(let i=0;i<mb.length;i++){ if(mb[i]>thrB){ total++; if(ma[i]>thrA) match++; } }
  return total>0 ? clamp(match/total*100,0,100) : 100;
}
function round1(v){ return Math.round(v*10)/10; }

function computeMetrics(beforeData, preData, afterData, classificationExtra){
  const contrastScore = X=>clamp(stdDevLuminance(X)/85*100,0,100);
  const sharpnessScore = X=>clamp(Math.sqrt(laplacianEnergy(X).variance)/38*100,0,100);
  const noiseLevelScore = X=>100-clamp(laplacianEnergy(X).mean/22*100,0,100);

  const contrastBefore=contrastScore(beforeData), contrastAfter=contrastScore(afterData);
  const sharpBefore=sharpnessScore(beforeData), sharpAfter=sharpnessScore(afterData);
  const noiseBefore=noiseLevelScore(beforeData), noiseAfter=noiseLevelScore(preData);
  const edgeBefore=100, edgeAfter=edgePreservationPct(beforeData, afterData);
  const qualityBefore=clamp((contrastBefore+sharpBefore+noiseBefore+100)/4,0,100);
  const qualityAfter=clamp((contrastAfter+sharpAfter+noiseAfter+edgeAfter)/4,0,100);

  let accuracyBefore=clamp(qualityBefore*0.6+100*0.4,0,100);
  let accuracyAfter=clamp(qualityAfter*0.6+edgeAfter*0.4,0,100);
  const b4=[contrastBefore,sharpBefore,noiseBefore,100], a4=[contrastAfter,sharpAfter,noiseAfter,edgeAfter];
  let confidenceBefore=clamp(100-stdev(b4)*1.4,25,99);
  let confidenceAfter=clamp(100-stdev(a4)*1.4,25,99);

  if(classificationExtra){
    accuracyBefore=Math.round(classificationExtra.beforeAccuracy);
    accuracyAfter=Math.round(classificationExtra.afterAccuracy);
    confidenceBefore=Math.round(classificationExtra.beforeConfidence);
    confidenceAfter=Math.round(classificationExtra.afterConfidence);
  }
  return {
    quality:    { before: round1(qualityBefore),  after: round1(qualityAfter) },
    noise:      { before: round1(noiseBefore),     after: round1(noiseAfter) },
    contrast:   { before: round1(contrastBefore),  after: round1(contrastAfter) },
    edge:       { before: round1(edgeBefore),      after: round1(edgeAfter) },
    sharpness:  { before: round1(sharpBefore),     after: round1(sharpAfter) },
    accuracy:   { before: round1(accuracyBefore),  after: round1(accuracyAfter) },
    confidence: { before: round1(confidenceBefore),after: round1(confidenceAfter) }
  };
}

/* ---------------------------- enhancement pipeline ---------------------------- */
function boxBlur(id, radius=2){
  const { data, width, height } = id;
  const out = new Uint8ClampedArray(data.length);
  const r = radius;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    let sr=0,sg=0,sb=0,c=0;
    for(let dy=-r;dy<=r;dy++){
      const yy=y+dy; if(yy<0||yy>=height) continue;
      for(let dx=-r;dx<=r;dx++){
        const xx=x+dx; if(xx<0||xx>=width) continue;
        const idx=(yy*width+xx)*4; sr+=data[idx]; sg+=data[idx+1]; sb+=data[idx+2]; c++;
      }
    }
    const o=(y*width+x)*4; out[o]=sr/c; out[o+1]=sg/c; out[o+2]=sb/c; out[o+3]=data[o+3];
  }
  return makeImageData(out,width,height);
}
function unsharpMask(id, amount=0.8, radius=2){
  const blurred = boxBlur(id, radius);
  const { data, width, height } = id;
  const out = new Uint8ClampedArray(data.length);
  for(let i=0;i<data.length;i+=4){
    for(let c=0;c<3;c++){ const o=data[i+c], b=blurred.data[i+c]; out[i+c]=o+amount*(o-b); }
    out[i+3]=data[i+3];
  }
  return makeImageData(out,width,height);
}
function gammaCorrect(id, gamma=0.9){
  const { data, width, height } = id;
  const out = new Uint8ClampedArray(data.length);
  const lut = new Uint8ClampedArray(256);
  for(let i=0;i<256;i++) lut[i]=255*Math.pow(i/255, gamma);
  for(let i=0;i<data.length;i+=4){ out[i]=lut[data[i]]; out[i+1]=lut[data[i+1]]; out[i+2]=lut[data[i+2]]; out[i+3]=data[i+3]; }
  return makeImageData(out,width,height);
}
function claheLite(id, tilesX=6, tilesY=5){
  const { data, width, height } = id;
  const lum = toLumArray(id);
  const tileW=Math.ceil(width/tilesX), tileH=Math.ceil(height/tilesY);
  const luts=[];
  for(let ty=0;ty<tilesY;ty++){
    luts.push([]);
    for(let tx=0;tx<tilesX;tx++){
      const hist=new Float32Array(256); let count=0;
      const x0=tx*tileW, x1=Math.min(width,x0+tileW), y0=ty*tileH, y1=Math.min(height,y0+tileH);
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){ hist[Math.min(255,Math.round(lum[y*width+x]))]++; count++; }
      const clipLimit=Math.max(4,count*0.02);
      let excess=0;
      for(let i=0;i<256;i++){ if(hist[i]>clipLimit){ excess+=hist[i]-clipLimit; hist[i]=clipLimit; } }
      const add=excess/256; for(let i=0;i<256;i++) hist[i]+=add;
      const lut=new Float32Array(256); let cum=0;
      for(let i=0;i<256;i++){ cum+=hist[i]; lut[i]=(cum/count)*255; }
      luts[ty].push(lut);
    }
  }
  const centers=(n,size)=>{ const c=[]; for(let i=0;i<n;i++) c.push(i*size+size/2); return c; };
  const cx=centers(tilesX,tileW), cy=centers(tilesY,tileH);
  const out = new Uint8ClampedArray(data.length);
  for(let y=0;y<height;y++){
    let ty0=0; while(ty0<tilesY-1 && cy[ty0+1]<=y) ty0++;
    let ty1=Math.min(tilesY-1,ty0+1);
    const wy=(ty1===ty0)?0:(y-cy[ty0])/(cy[ty1]-cy[ty0]);
    for(let x=0;x<width;x++){
      let tx0=0; while(tx0<tilesX-1 && cx[tx0+1]<=x) tx0++;
      let tx1=Math.min(tilesX-1,tx0+1);
      const wx=(tx1===tx0)?0:(x-cx[tx0])/(cx[tx1]-cx[tx0]);
      const v=Math.min(255,Math.max(0,Math.round(lum[y*width+x])));
      const v00=luts[ty0][tx0][v], v01=luts[ty0][tx1][v], v10=luts[ty1][tx0][v], v11=luts[ty1][tx1][v];
      const top=v00+(v01-v00)*wx, bot=v10+(v11-v10)*wx, newLum=top+(bot-top)*wy;
      const idx=(y*width+x)*4, oldLum=Math.max(1,lum[y*width+x]), ratio=newLum/oldLum;
      out[idx]=data[idx]*ratio; out[idx+1]=data[idx+1]*ratio; out[idx+2]=data[idx+2]*ratio; out[idx+3]=data[idx+3];
    }
  }
  return makeImageData(out,width,height);
}
function enhance(id){ return gammaCorrect(unsharpMask(claheLite(grayWorldBalance(id)),0.55,2),0.93); }

/* ---------------------------- k-means + blobs (annotation / segmentation / classification) ---------------------------- */
function kmeans(id, k=5, iterations=7){
  const { data, width, height } = id;
  const n = width*height;
  let centers=[];
  for(let i=0;i<k;i++){ const idx=Math.floor((i+0.5)*n/k)*4; centers.push([data[idx],data[idx+1],data[idx+2]]); }
  const labels = new Int32Array(n);
  for(let it=0; it<iterations; it++){
    for(let p=0;p<n;p++){
      const i=p*4, r=data[i], g=data[i+1], b=data[i+2];
      let best=0, bestD=Infinity;
      for(let c=0;c<k;c++){
        const dr=r-centers[c][0], dg=g-centers[c][1], db=b-centers[c][2];
        const d=dr*dr+dg*dg+db*db; if(d<bestD){bestD=d;best=c;}
      }
      labels[p]=best;
    }
    const sums=Array.from({length:k},()=>[0,0,0,0]);
    for(let p=0;p<n;p++){ const i=p*4, c=labels[p]; sums[c][0]+=data[i]; sums[c][1]+=data[i+1]; sums[c][2]+=data[i+2]; sums[c][3]++; }
    centers = sums.map((s,ci)=> s[3]>0 ? [s[0]/s[3], s[1]/s[3], s[2]/s[3]] : centers[ci]);
  }
  return { labels, centers, width, height };
}
function labelsToImageData(km){
  const { labels, centers, width, height } = km;
  const out = new Uint8ClampedArray(width*height*4);
  for(let p=0;p<width*height;p++){ const c=centers[labels[p]]; const i=p*4; out[i]=c[0]; out[i+1]=c[1]; out[i+2]=c[2]; out[i+3]=255; }
  return makeImageData(out,width,height);
}
function extractBlobs(km, minAreaFrac=0.012){
  const { labels, width, height } = km;
  const n = width*height;
  const visited = new Uint8Array(n);
  const minArea = Math.max(20, Math.floor(minAreaFrac*n));
  const blobs = [];
  const qx = new Int32Array(n), qy = new Int32Array(n);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const start=y*width+x;
    if(visited[start]) continue;
    const lbl=labels[start]; visited[start]=1;
    let qh=0, qt=0; qx[qt]=x; qy[qt]=y; qt++;
    let minX=x,maxX=x,minY=y,maxY=y, area=0, sx=0, sy=0;
    while(qh<qt){
      const cx=qx[qh], cy=qy[qh]; qh++;
      area++; sx+=cx; sy+=cy;
      if(cx<minX)minX=cx; if(cx>maxX)maxX=cx; if(cy<minY)minY=cy; if(cy>maxY)maxY=cy;
      const neigh=[[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]];
      for(const [nx,ny] of neigh){
        if(nx<0||nx>=width||ny<0||ny>=height) continue;
        const ni=ny*width+nx;
        if(visited[ni]||labels[ni]!==lbl) continue;
        visited[ni]=1; qx[qt]=nx; qy[qt]=ny; qt++;
      }
    }
    if(area>=minArea) blobs.push({ label:lbl, area, areaFrac:area/n, minX,maxX,minY,maxY, w:maxX-minX+1, h:maxY-minY+1, cx:sx/area, cy:sy/area });
  }
  blobs.sort((a,b)=>b.area-a.area);
  return blobs.slice(0,14);
}
function avgColorInBlob(id, blob){
  const { data, width } = id;
  let r=0,g=0,b=0,c=0;
  const step = Math.max(1, Math.floor((blob.w*blob.h)/2000));
  for(let y=blob.minY;y<=blob.maxY;y+=step) for(let x=blob.minX;x<=blob.maxX;x+=step){
    const i=(y*width+x)*4; r+=data[i]; g+=data[i+1]; b+=data[i+2]; c++;
  }
  return [r/c,g/c,b/c];
}

/* ---------------------------- classification ---------------------------- */
function rgb2hsv(r,g,b){
  r/=255; g/=255; b/=255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  let h=0;
  if(d!==0){
    if(max===r) h=((g-b)/d)%6; else if(max===g) h=(b-r)/d+2; else h=(r-g)/d+4;
    h*=60; if(h<0) h+=360;
  }
  return [h, max===0?0:d/max, max];
}
function gaussMatch(v,t,tol){ return Math.exp(-((v-t)*(v-t))/(2*tol*tol)); }
function hueMatch(h,t,tol){ let d=Math.abs(h-t); d=Math.min(d,360-d); return Math.exp(-(d*d)/(2*tol*tol)); }
function rangeScore(v,lo,hi,soft){ if(v>=lo&&v<=hi) return 1; const d=v<lo?lo-v:v-hi; return Math.exp(-(d*d)/(2*soft*soft)); }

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
  const hueS = arch.hueOpts ? Math.max(...arch.hueOpts.map(h=>hueMatch(feat.hue,h,arch.tol))) : hueMatch(feat.hue, arch.hue.t, arch.hue.tol);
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
  const top=scored[0], second=scored[1]||{score:0};
  const margin = clamp(top.score-second.score,0,1);
  const confidence = clamp(Math.round(56+top.score*38+margin*10), 52, 98);
  return { category: top.cat, confidence };
}
function detectAndClassify(imageData){
  const km = kmeans(imageData, 7, 7);
  const blobs = extractBlobs(km, 0.011);
  const { width, height } = imageData;
  const objects = [];
  for(const blob of blobs){
    const [r,g,b] = avgColorInBlob(imageData, blob);
    const [h,s,v] = rgb2hsv(r,g,b);
    const feat = { hue:h, sat:s, val:v, elong: Math.max(blob.w,blob.h)/Math.max(1,Math.min(blob.w,blob.h)), compact: blob.area/Math.max(1,blob.w*blob.h), cy: blob.cy/height, areaFrac: blob.areaFrac };
    const { category, confidence } = classifyBlob(feat);
    objects.push({ name: CATEGORY_COMMON_NAME[category], category, confidence, group: CATEGORY_GROUP[category], color: CATEGORY_COLOR[category], bbox: {x:blob.minX,y:blob.minY,w:blob.w,h:blob.h}, areaFrac: blob.areaFrac });
  }
  objects.sort((a,b)=>b.confidence-a.confidence);
  const meanConfidence = objects.length ? objects.reduce((s,o)=>s+o.confidence,0)/objects.length : 0;
  const overallAccuracy = objects.length ? objects.reduce((s,o)=>s+o.confidence*o.areaFrac,0)/objects.reduce((s,o)=>s+o.areaFrac,0) : 0;
  return { objects, meanConfidence, overallAccuracy };
}

/* ---------------------------- top-level pipeline per module ---------------------------- */
async function runModule(module, buffer){
  const beforeData = await bufferToImageData(buffer);
  const preData = preprocess(beforeData);
  let afterData, objects=null, classificationExtra=null, note='';

  if(module==='annotation'){
    const km = kmeans(preData, 5, 7);
    const blobs = extractBlobs(km, 0.016);
    afterData = clone(preData);
    const palette = ['#5eead4','#ffc857','#ff8b66','#ce93d8','#4fc3f7','#a5d6a7','#f48fb1'];
    blobs.forEach((b,i)=> drawBoxOnImageData(afterData, b, palette[i%palette.length]));
    objects = blobs.map((b,i)=>({
      name: `Region ${i+1}`, category:'Region', group:'Annotated Region',
      color: palette[i%palette.length],
      bbox: { x:b.minX, y:b.minY, w:b.w, h:b.h },
      areaFrac: b.areaFrac, label: `Region ${i+1} - ${(b.areaFrac*100).toFixed(1)}%`
    }));
    note = `${blobs.length} regions annotated`;
  } else if(module==='segmentation'){
    const km = kmeans(preData, 5, 8);
    afterData = labelsToImageData(km);
    note = 'K-means colour clustering - k=5';
  } else if(module==='classification'){
    const resultAfter = detectAndClassify(preData);
    const resultBefore = detectAndClassify(beforeData);
    objects = resultAfter.objects.map(o=>({ ...o, label: `${o.name} - ${o.confidence}%` }));
    classificationExtra = {
      beforeAccuracy: resultBefore.overallAccuracy||0, afterAccuracy: resultAfter.overallAccuracy||0,
      beforeConfidence: resultBefore.meanConfidence||0, afterConfidence: resultAfter.meanConfidence||0
    };
    afterData = clone(preData);
    objects.forEach(o=> drawBoxOnImageData(afterData, o.bbox, o.color));
    note = `${objects.length} objects classified`;
  } else if(module==='enhancement'){
    afterData = enhance(preData);
    note = 'Colour-corrected - contrast-adaptive - sharpened';
  } else {
    throw new Error('Unknown module: '+module);
  }

  const metrics = computeMetrics(beforeData, preData, afterData, classificationExtra);

  const [before, preprocessed, after] = await Promise.all([
    imageDataToDataURL(beforeData),
    imageDataToDataURL(preData),
    imageDataToDataURL(afterData)
  ]);

  return {
    module, note,
    dims: { width: beforeData.width, height: beforeData.height },
    images: { before, preprocessed, after },
    metrics,
    objects
  };
}

/* Draws a coloured rectangle outline directly into an ImageData-like buffer
   (no canvas / native deps needed). Label text is sent separately in the
   JSON `objects` array so the frontend can render it with its own canvas
   overlay, exactly like the client-side pipeline does. */
function hexToRgb(hex){
  const h = hex.replace('#','');
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}
function drawBoxOnImageData(id, bbox, colorHex, thickness=2){
  const [r,g,b] = hexToRgb(colorHex);
  const { data, width, height } = id;
  const x0 = Math.max(0, bbox.x), y0 = Math.max(0, bbox.y);
  const x1 = Math.min(width-1, bbox.x+bbox.w), y1 = Math.min(height-1, bbox.y+bbox.h);
  const setPx = (x,y)=>{
    if(x<0||x>=width||y<0||y>=height) return;
    const i=(y*width+x)*4;
    data[i]=r; data[i+1]=g; data[i+2]=b; data[i+3]=255;
  };
  for(let t=0;t<thickness;t++){
    for(let x=x0;x<=x1;x++){ setPx(x,y0+t); setPx(x,y1-t); }
    for(let y=y0;y<=y1;y++){ setPx(x0+t,y); setPx(x1-t,y); }
  }
}

module.exports = { runModule };
