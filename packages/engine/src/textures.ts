import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Deterministic 3D Value Noise & FBM on Sphere (seam-free planetary textures)
// ---------------------------------------------------------------------------

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz);
}

function fbm3(x: number, y: number, z: number, seed: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return value / norm;
}

function sphereCoords(u: number, v: number): [number, number, number] {
  const theta = u * Math.PI * 2;
  const phi = v * Math.PI;
  const sinPhi = Math.sin(phi);
  return [Math.cos(theta) * sinPhi, Math.cos(phi), Math.sin(theta) * sinPhi];
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: { wrapS?: THREE.Wrapping; wrapT?: THREE.Wrapping; srgb?: boolean; anisotropy?: number } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = options.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = options.wrapT ?? THREE.ClampToEdgeWrapping;
  if (options.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = options.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 1. Earth Day / Night / Specular Textures — Recognizable continents & city lights
// ---------------------------------------------------------------------------
interface GeoBlob {
  lon: number; // -180..180
  lat: number; // -90..90
  rx: number;  // degrees
  ry: number;  // degrees
  rot?: number; // radians
  weight?: number;
}

const EARTH_CONTINENT_BLOBS: readonly GeoBlob[] = [
  // North America
  { lon: -138, lat: 64, rx: 18, ry: 9, rot: -0.15, weight: 0.9 }, // Alaska
  { lon: -108, lat: 56, rx: 28, ry: 15, rot: -0.2, weight: 1.0 }, // Canada
  { lon: -96, lat: 40, rx: 24, ry: 13, rot: 0.08, weight: 1.0 }, // USA
  { lon: -115, lat: 36, rx: 11, ry: 10, rot: -0.4, weight: 0.7 }, // US West / Rockies
  { lon: -82, lat: 30, rx: 6, ry: 6, rot: 0.2, weight: 0.55 }, // Florida/SE
  { lon: -103, lat: 23, rx: 10, ry: 7, rot: -0.55, weight: 0.8 }, // Mexico
  { lon: -87, lat: 13, rx: 9, ry: 4.5, rot: -0.5, weight: 0.7 }, // Central America
  // Greenland & Caribbean
  { lon: -41, lat: 73, rx: 16, ry: 9.5, rot: 0.22, weight: 0.95 },
  { lon: -77, lat: 21, rx: 5, ry: 1.8, rot: -0.15, weight: 0.55 },
  // South America
  { lon: -61, lat: -3, rx: 19, ry: 13, rot: -0.2, weight: 1.0 }, // Amazon
  { lon: -46, lat: -11, rx: 14, ry: 11, rot: 0.35, weight: 0.95 }, // Brazil bulge
  { lon: -62, lat: -22, rx: 12, ry: 14, rot: 0.12, weight: 0.95 }, // Central SA
  { lon: -69, lat: -41, rx: 6.5, ry: 14, rot: 0.22, weight: 0.88 }, // Patagonia / Chile
  // Europe
  { lon: -4, lat: 40, rx: 5.5, ry: 4.2, weight: 0.72 }, // Iberia
  { lon: -2, lat: 54, rx: 4.2, ry: 4.5, rot: 0.2, weight: 0.62 }, // UK/Ireland
  { lon: 14, lat: 50, rx: 16, ry: 8.5, rot: -0.1, weight: 0.92 }, // Central Europe
  { lon: 14, lat: 42, rx: 3.5, ry: 5.5, rot: -0.55, weight: 0.58 }, // Italy
  { lon: 16, lat: 63, rx: 13, ry: 6.5, rot: 0.4, weight: 0.85 }, // Scandinavia
  // Africa
  { lon: 2, lat: 23, rx: 22, ry: 13, rot: 0.05, weight: 1.0 }, // West/North Sahara
  { lon: 24, lat: 18, rx: 17, ry: 12, rot: -0.08, weight: 1.0 }, // East Sahara
  { lon: 18, lat: 3, rx: 14, ry: 13, weight: 0.98 }, // Central Africa
  { lon: 42, lat: 9, rx: 9, ry: 6.5, rot: 0.3, weight: 0.82 }, // Horn of Africa
  { lon: 25, lat: -17, rx: 11, ry: 15, rot: -0.1, weight: 0.98 }, // Southern Africa
  { lon: 47, lat: -19, rx: 3.4, ry: 6.2, rot: 0.25, weight: 0.72 }, // Madagascar
  // Middle East & Eurasia
  { lon: 46, lat: 24, rx: 11, ry: 8.5, rot: -0.4, weight: 0.9 }, // Arabia
  { lon: 35, lat: 39, rx: 9.5, ry: 4.2, weight: 0.78 }, // Anatolia
  { lon: 65, lat: 57, rx: 40, ry: 15, rot: 0.05, weight: 1.0 }, // Western/Central Russia
  { lon: 122, lat: 61, rx: 42, ry: 13, rot: -0.08, weight: 1.0 }, // Siberia
  { lon: 165, lat: 62, rx: 18, ry: 7.5, rot: -0.25, weight: 0.8 }, // Far East Russia
  { lon: 66, lat: 35, rx: 18, ry: 12, weight: 0.95 }, // Iran/Central Asia
  { lon: 96, lat: 41, rx: 27, ry: 14, rot: 0.08, weight: 1.0 }, // China/Mongolia
  { lon: 115, lat: 31, rx: 14, ry: 12, rot: -0.2, weight: 0.95 }, // East China
  // India & Sri Lanka
  { lon: 78, lat: 23, rx: 10.5, ry: 7.5, weight: 0.95 }, // North India
  { lon: 78, lat: 14, rx: 5.8, ry: 7.5, weight: 0.92 }, // Peninsular India
  { lon: 81, lat: 7.5, rx: 2.2, ry: 2.4, weight: 0.58 }, // Sri Lanka
  // SE Asia, Korea & Japan
  { lon: 101, lat: 16, rx: 7.5, ry: 9, rot: -0.15, weight: 0.85 }, // Indochina
  { lon: 102, lat: 5, rx: 3.5, ry: 4.5, rot: -0.45, weight: 0.65 }, // Malay
  { lon: 127, lat: 36.5, rx: 3.2, ry: 4.2, rot: -0.2, weight: 0.6 }, // Korea
  { lon: 138, lat: 36, rx: 4.5, ry: 7.2, rot: 0.55, weight: 0.72 }, // Japan
  { lon: 114, lat: -1, rx: 12, ry: 4.5, rot: -0.15, weight: 0.6 }, // Borneo/Indonesia
  { lon: 122, lat: 12, rx: 3.2, ry: 5.5, rot: -0.2, weight: 0.55 }, // Philippines
  { lon: 142, lat: -6, rx: 8.5, ry: 3.5, rot: -0.25, weight: 0.65 }, // New Guinea
  // Australia & New Zealand
  { lon: 134, lat: -25, rx: 19, ry: 12, rot: -0.05, weight: 1.0 },
  { lon: 173, lat: -41, rx: 3.4, ry: 5.2, rot: 0.45, weight: 0.58 },
];

const EARTH_CITY_CORRIDORS: readonly GeoBlob[] = [
  // India
  { lon: 77.2, lat: 28.6, rx: 6.5, ry: 3.5, rot: -0.25, weight: 1.0 }, // Delhi / Ganges plain
  { lon: 84.5, lat: 24.5, rx: 6.0, ry: 3.0, rot: -0.15, weight: 0.9 }, // East Ganges / Kolkata
  { lon: 73.2, lat: 19.0, rx: 3.0, ry: 4.2, weight: 0.95 }, // Mumbai / Pune
  { lon: 77.6, lat: 12.9, rx: 4.0, ry: 3.8, weight: 0.92 }, // Bengaluru / Chennai / Hyderabad
  // Europe & Mediterranean
  { lon: 4.0, lat: 49.5, rx: 11.5, ry: 5.5, weight: 0.95 }, // UK / Benelux / France / Germany
  { lon: 13.0, lat: 43.0, rx: 6.5, ry: 4.0, rot: -0.35, weight: 0.85 }, // Italy
  { lon: -4.0, lat: 40.2, rx: 5.0, ry: 3.5, weight: 0.72 }, // Iberia
  { lon: 31.2, lat: 30.0, rx: 3.5, ry: 4.8, weight: 0.92 }, // Nile Delta & Cairo
  { lon: 37.6, lat: 55.7, rx: 7.0, ry: 4.2, weight: 0.72 }, // Moscow / Eastern Europe
  // East & SE Asia
  { lon: 118.0, lat: 34.0, rx: 8.5, ry: 8.5, weight: 1.0 }, // Beijing / Shanghai corridor
  { lon: 113.5, lat: 22.8, rx: 5.5, ry: 3.5, weight: 0.95 }, // Pearl River / HK
  { lon: 127.0, lat: 36.8, rx: 2.8, ry: 3.2, weight: 0.92 }, // Korea
  { lon: 138.8, lat: 35.8, rx: 4.2, ry: 5.2, rot: 0.5, weight: 1.0 }, // Japan
  { lon: 106.8, lat: -6.2, rx: 4.5, ry: 2.0, weight: 0.72 }, // Java
  { lon: 103.8, lat: 13.0, rx: 4.0, ry: 5.0, weight: 0.65 }, // Bangkok / Singapore
  // Americas
  { lon: -77.0, lat: 39.5, rx: 9.0, ry: 5.5, rot: 0.25, weight: 1.0 }, // US East Coast
  { lon: -88.0, lat: 38.0, rx: 8.5, ry: 6.5, weight: 0.8 }, // Midwest
  { lon: -97.0, lat: 30.5, rx: 5.5, ry: 4.5, weight: 0.78 }, // Texas
  { lon: -119.5, lat: 35.5, rx: 4.5, ry: 6.5, rot: -0.35, weight: 0.92 }, // California
  { lon: -99.1, lat: 19.4, rx: 4.2, ry: 3.0, weight: 0.78 }, // Mexico City
  { lon: -45.5, lat: -23.0, rx: 5.5, ry: 4.0, weight: 0.85 }, // São Paulo / Rio
  { lon: -58.5, lat: -34.6, rx: 4.0, ry: 3.0, weight: 0.72 }, // Buenos Aires
  // Middle East / Australia
  { lon: 51.0, lat: 25.0, rx: 6.5, ry: 3.8, rot: -0.2, weight: 0.8 }, // Gulf / Dubai
  { lon: 150.0, lat: -34.0, rx: 3.8, ry: 3.2, weight: 0.62 }, // Sydney / Melbourne
];

function evaluateGeoBlobs(lon: number, lat: number, blobs: readonly GeoBlob[]): number {
  let maxField = 0;
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i]!;
    let dl = lon - b.lon;
    if (dl > 180) dl -= 360;
    if (dl < -180) dl += 360;
    const dy = lat - b.lat;

    let px = dl;
    let py = dy;
    if (b.rot) {
      const c = Math.cos(b.rot);
      const s = Math.sin(b.rot);
      px = dl * c - dy * s;
      py = dl * s + dy * c;
    }

    const nx = px / b.rx;
    const ny = py / b.ry;
    const d2 = nx * nx + ny * ny;
    if (d2 < 2.2) {
      const val = Math.exp(-d2 * 1.45) * (b.weight ?? 1);
      if (val > maxField) maxField = val;
    }
  }
  return maxField;
}

export interface EarthTextureSet {
  day: THREE.CanvasTexture;
  night: THREE.CanvasTexture;
  specular: THREE.CanvasTexture;
}

export function createEarthDayNightTextures(): EarthTextureSet {
  const w = 1024;
  const h = 512;

  const [dayCanvas, dayCtx] = makeCanvas(w, h);
  const [nightCanvas, nightCtx] = makeCanvas(w, h);
  const [specCanvas, specCtx] = makeCanvas(w, h);

  const dayImg = dayCtx.createImageData(w, h);
  const nightImg = nightCtx.createImageData(w, h);
  const specImg = specCtx.createImageData(w, h);

  const dData = dayImg.data;
  const nData = nightImg.data;
  const sData = specImg.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const latDeg = 90 - v * 180;
    const absLat = Math.abs(latDeg) / 90;

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const lonDeg = u * 360 - 180;
      const [sx, sy, sz] = sphereCoords(u, v);

      const coastNoise = fbm3(sx * 7.5, sy * 7.5, sz * 7.5, 211, 4);
      const microNoise = fbm3(sx * 16.0, sy * 16.0, sz * 16.0, 419, 3);
      const moisture = fbm3(sx * 3.8 + 4.2, sy * 3.8, sz * 3.8 + 1.9, 307, 3);

      // Geographic land mask with natural fractal coastline warping
      const baseMask = evaluateGeoBlobs(lonDeg, latDeg, EARTH_CONTINENT_BLOBS);
      const antarcticaMask = latDeg < -68 ? clamp01((-68 - latDeg) / 9 + (coastNoise - 0.5) * 0.45) : 0;
      const landSignal = Math.max(baseMask, antarcticaMask * 0.95) + (coastNoise - 0.5) * 0.34;
      const seaLevel = 0.44;
      const isLand = landSignal > seaLevel;

      let r = 0;
      let g = 0;
      let b = 0;
      let nr = 0;
      let ng = 0;
      let nb = 0;
      let specVal = 18;

      if (latDeg < -72 + (coastNoise - 0.5) * 6 || (absLat > 0.89 && isLand)) {
        // Polar ice caps
        r = 228 + (microNoise - 0.5) * 18;
        g = 236 + (microNoise - 0.5) * 14;
        b = 246 + (microNoise - 0.5) * 10;
        specVal = 36;
      } else if (!isLand) {
        // Deep sapphire ocean + bright turquoise coastal shelf
        const shelf = clamp01(1 - (seaLevel - landSignal) / 0.14);
        const shelfPow = Math.pow(shelf, 2.8);
        r = lerp(5, 22, shelfPow) + microNoise * 5;
        g = lerp(22, 92, shelfPow) + microNoise * 8;
        b = lerp(64, 152, shelfPow) + microNoise * 12;
        specVal = Math.round(lerp(225, 190, shelfPow));
      } else {
        const elev = clamp01((landSignal - seaLevel) / 0.58);
        // Subtropical deserts (Sahara, Arabia, Outback, SW US)
        const sahara =
          Math.exp(-Math.pow((latDeg - 23) / 11, 2)) *
          clamp01((lonDeg + 20) / 14) *
          clamp01((64 - lonDeg) / 16);
        const outback =
          Math.exp(-Math.pow((latDeg + 24) / 8, 2)) *
          clamp01((lonDeg - 116) / 10) *
          clamp01((148 - lonDeg) / 10);
        const desertBand = clamp01(
          Math.max(sahara, outback * 0.88) +
            Math.exp(-Math.pow((absLat - 0.28) / 0.11, 2)) * clamp01((0.46 - moisture) * 2.2) * 0.65
        );

        // Rich emerald forest / temperate green
        r = lerp(26, 62, microNoise);
        g = lerp(74, 118, moisture * 0.6 + microNoise * 0.4);
        b = lerp(38, 56, microNoise);

        // Desert ochre
        r = lerp(r, 178 + microNoise * 24, desertBand);
        g = lerp(g, 146 + microNoise * 20, desertBand);
        b = lerp(b, 98 + microNoise * 14, desertBand);

        // Highlands / mountain snow (Himalayas, Andes, Rockies)
        if (elev > 0.52) {
          const rock = clamp01((elev - 0.52) / 0.25);
          r = lerp(r, 122, rock * 0.8);
          g = lerp(g, 114, rock * 0.8);
          b = lerp(b, 106, rock * 0.8);
        }
        if (elev > 0.78 || (lonDeg > 74 && lonDeg < 100 && latDeg > 28 && latDeg < 37 && elev > 0.42)) {
          const snow = clamp01((elev - 0.62) / 0.25);
          r = lerp(r, 232, snow);
          g = lerp(g, 238, snow);
          b = lerp(b, 246, snow);
        }

        // Cool boreal latitudes
        const cold = clamp01((absLat - 0.64) / 0.22);
        r = lerp(r, 152, cold * 0.42);
        g = lerp(g, 166, cold * 0.42);
        b = lerp(b, 174, cold * 0.42);

        // Warm golden satellite city lights along populated corridors
        const corridor = evaluateGeoBlobs(lonDeg, latDeg, EARTH_CITY_CORRIDORS);
        if (corridor > 0.14) {
          const sparkle = fbm3(sx * 34.0, sy * 34.0, sz * 34.0, 977, 2);
          const cluster = Math.pow(clamp01((sparkle - 0.42) / 0.45), 1.65);
          const fineDot = hash3(px, py, 13, 557) > 0.965 ? 1.0 : 0.0;
          const intensity = clamp01(corridor * (cluster * 1.45 + fineDot * 0.65));
          nr = Math.round(intensity * 255);
          ng = Math.round(intensity * lerp(158, 214, cluster));
          nb = Math.round(intensity * lerp(64, 128, cluster));
        }

        specVal = 16;
      }

      const idx = (py * w + px) * 4;
      dData[idx] = Math.min(255, Math.max(0, Math.round(r)));
      dData[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      dData[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      dData[idx + 3] = 255;

      nData[idx] = nr;
      nData[idx + 1] = ng;
      nData[idx + 2] = nb;
      nData[idx + 3] = 255;

      sData[idx] = specVal;
      sData[idx + 1] = specVal;
      sData[idx + 2] = specVal;
      sData[idx + 3] = 255;
    }
  }

  dayCtx.putImageData(dayImg, 0, 0);
  nightCtx.putImageData(nightImg, 0, 0);
  specCtx.putImageData(specImg, 0, 0);

  return {
    day: finalizeTexture(dayCanvas, { srgb: true }),
    night: finalizeTexture(nightCanvas, { srgb: true }),
    specular: finalizeTexture(specCanvas, { srgb: false }),
  };
}

export function createEarthTexture(): THREE.CanvasTexture {
  const set = createEarthDayNightTextures();
  set.night.dispose();
  set.specular.dispose();
  return set.day;
}

// ---------------------------------------------------------------------------
// 2. Earth Clouds Texture — Swirling translucent cloud bands
// ---------------------------------------------------------------------------
export function createEarthCloudsTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);

      // Swirl distortion along longitude
      const swirl = fbm3(sx * 2.5, sy * 2.5, sz * 2.5, 503, 3) * 0.7;
      const c1 = fbm3(
        (sx + swirl) * 3.6,
        sy * 5.2,
        (sz - swirl) * 3.6,
        619,
        5
      );
      const wisps = fbm3(sx * 9.0, sy * 11.0, sz * 9.0, 727, 4);
      const density = c1 * 0.72 + wisps * 0.28;
      const alpha = clamp01((density - 0.49) / 0.25);

      const idx = (py * w + px) * 4;
      data[idx] = 248;
      data[idx + 1] = 251;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(Math.pow(alpha, 1.35) * 215);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

// ---------------------------------------------------------------------------
// 3. Moon Texture — Cratered grey/silver regolith with Maria basins
// ---------------------------------------------------------------------------
export function createMoonTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Generate deterministic crater positions on unit sphere
  const rng = seededRandom(88421);
  interface Crater {
    x: number;
    y: number;
    z: number;
    radius: number;
    depth: number;
  }
  const craters: Crater[] = [];
  for (let i = 0; i < 160; i++) {
    const theta = rng() * Math.PI * 2;
    const z = rng() * 2 - 1;
    const rXY = Math.sqrt(Math.max(0, 1 - z * z));
    const isLarge = i < 18;
    craters.push({
      x: Math.cos(theta) * rXY,
      y: z,
      z: Math.sin(theta) * rXY,
      radius: isLarge ? 0.11 + rng() * 0.14 : 0.025 + rng() * 0.06,
      depth: isLarge ? 0.22 : 0.14 + rng() * 0.12,
    });
  }

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);

      const maria = fbm3(sx * 2.1, sy * 2.1, sz * 2.1, 41, 4);
      const regolith = fbm3(sx * 12.0, sy * 12.0, sz * 12.0, 99, 4);

      // Dark Maria basins vs bright highland regolith
      const basin = clamp01((0.52 - maria) * 3.0);
      let lum = lerp(0.68, 0.36, basin) + (regolith - 0.5) * 0.18;

      // Apply craters
      for (let i = 0; i < craters.length; i++) {
        const c = craters[i];
        const dx = sx - c.x;
        const dy = sy - c.y;
        const dz = sz - c.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const maxR = c.radius * 1.35;
        if (distSq < maxR * maxR) {
          const dist = Math.sqrt(distSq) / c.radius;
          if (dist < 0.82) {
            // Crater floor shadow
            const bowl = 1 - (dist / 0.82) * (dist / 0.82);
            lum -= bowl * c.depth * 0.7;
          } else if (dist < 1.3) {
            // Bright ejecta rim
            const rim = Math.exp(-Math.pow((dist - 0.96) / 0.14, 2));
            lum += rim * c.depth * 0.65;
          }
        }
      }

      lum = clamp01(lum);
      const r = Math.round(lum * 226);
      const g = Math.round(lum * 230);
      const b = Math.round(lum * 238);

      const idx = (py * w + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

// ---------------------------------------------------------------------------
// 4. Mars Texture — Rust/ochre/sienna surface, canyon bands, polar ice caps
// ---------------------------------------------------------------------------
export function createMarsTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = Math.abs(v - 0.5) * 2;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);

      const base = fbm3(sx * 2.8, sy * 2.8, sz * 2.8, 701, 5);
      const ridges = Math.abs(fbm3(sx * 5.2 + 2.0, sy * 8.0, sz * 5.2, 809, 4) - 0.5) * 2;
      const fine = fbm3(sx * 14.0, sy * 14.0, sz * 14.0, 911, 3);

      // Valles-like dark equatorial basalt band
      const canyonBelt = Math.exp(-Math.pow((v - 0.52) / 0.14, 2)) * clamp01((0.55 - ridges) * 1.9);

      let r = lerp(158, 218, base) + (fine - 0.5) * 24;
      let g = lerp(74, 126, base) + (fine - 0.5) * 16;
      let b = lerp(42, 74, base) + (fine - 0.5) * 10;

      // Dark sienna/basalt plains and canyons
      r = lerp(r, 98, canyonBelt * 0.65);
      g = lerp(g, 48, canyonBelt * 0.65);
      b = lerp(b, 34, canyonBelt * 0.65);

      // Polar dry-ice caps
      const polarThreshold = 0.89 - (fine - 0.5) * 0.05;
      if (lat > polarThreshold) {
        const capMix = clamp01((lat - polarThreshold) / 0.05);
        r = lerp(r, 242, capMix);
        g = lerp(g, 232, capMix);
        b = lerp(b, 224, capMix);
      }

      const idx = (py * w + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

// ---------------------------------------------------------------------------
// 5. Saturn Texture — Creamy champagne, gold, amber atmospheric bands
// ---------------------------------------------------------------------------
export function createSaturnTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = Math.abs(v - 0.5) * 2;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);

      const turbulence = fbm3(sx * 4.5, sy * 12.0, sz * 4.5, 1103, 4) - 0.5;
      const bandCoord = v * 22 + turbulence * 0.95;
      const band1 = Math.sin(bandCoord * Math.PI) * 0.5 + 0.5;
      const band2 = Math.sin(bandCoord * 2.7 * Math.PI + 1.1) * 0.5 + 0.5;
      const fine = fbm3(sx * 7.5, sy * 22.0, sz * 7.5, 1217, 3);

      const t = clamp01(band1 * 0.58 + band2 * 0.27 + fine * 0.15);

      // Creamy champagne -> golden ochre -> warm amber belts
      let r = lerp(196, 242, t);
      let g = lerp(164, 218, t);
      let b = lerp(112, 168, t);

      // Slightly cooler, muted hexagonal polar hue
      const polarTint = clamp01((lat - 0.72) / 0.25);
      r = lerp(r, 165, polarTint * 0.45);
      g = lerp(g, 162, polarTint * 0.42);
      b = lerp(b, 148, polarTint * 0.3);

      const idx = (py * w + px) * 4;
      data[idx] = Math.round(r);
      data[idx + 1] = Math.round(g);
      data[idx + 2] = Math.round(b);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

// ---------------------------------------------------------------------------
// 6. Orbiting Ribbon Texture — Transparent glowing horizontal banner
// ---------------------------------------------------------------------------
export function createRibbonTexture(
  text: string,
  colorHex: string,
  textHex: string,
  style: 'editorial' | 'kinetic' | 'minimal'
): THREE.CanvasTexture {
  const w = 2048;
  const h = 192;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const cleanText = (text || 'SPACETOWN').trim().toUpperCase();

  // Soft translucent luminous ribbon band
  const bandGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (style === 'minimal') {
    bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.28, `${colorHex}18`);
    bandGrad.addColorStop(0.5, `${colorHex}33`);
    bandGrad.addColorStop(0.72, `${colorHex}18`);
    bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
  } else if (style === 'kinetic') {
    bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.16, `${colorHex}30`);
    bandGrad.addColorStop(0.5, `${colorHex}66`);
    bandGrad.addColorStop(0.84, `${colorHex}30`);
    bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    // editorial
    bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.18, `${colorHex}22`);
    bandGrad.addColorStop(0.5, `${colorHex}48`);
    bandGrad.addColorStop(0.82, `${colorHex}22`);
    bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
  }

  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 14, w, h - 28);

  // Fine hairline border lines for editorial / kinetic luxury finish
  if (style !== 'minimal') {
    ctx.strokeStyle = `${colorHex}88`;
    ctx.lineWidth = style === 'kinetic' ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(w, 28);
    ctx.moveTo(0, h - 28);
    ctx.lineTo(w, h - 28);
    ctx.stroke();
  }

  // Typography setup
  const font =
    style === 'editorial'
      ? '500 50px "Georgia", "Times New Roman", serif'
      : style === 'kinetic'
        ? '700 52px "Inter", "Segoe UI", system-ui, sans-serif'
        : '400 44px "Inter", "Segoe UI", system-ui, sans-serif';

  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const unit = `${cleanText}   ✦   `;
  const unitWidth = Math.max(ctx.measureText(unit).width, 120);
  const repeats = Math.max(2, Math.round(w / unitWidth));
  const stepWidth = w / repeats;

  // Measure actual text vs divider so each slot centers cleanly & wraps seamlessly
  const divider = style === 'minimal' ? '·' : '✦';
  const phraseWidth = ctx.measureText(cleanText).width;
  const scaleX = phraseWidth > stepWidth * 0.78 ? (stepWidth * 0.78) / phraseWidth : 1;

  ctx.shadowColor = colorHex;
  ctx.shadowBlur = style === 'kinetic' ? 18 : 12;
  ctx.fillStyle = textHex;

  for (let i = 0; i < repeats; i++) {
    const startX = i * stepWidth;
    ctx.save();
    ctx.translate(startX + stepWidth * 0.44, h / 2 + 2);
    ctx.scale(scaleX, 1);
    ctx.textAlign = 'center';
    ctx.fillText(cleanText, 0, 0);
    ctx.restore();

    // Divider dot/star
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'center';
    ctx.fillStyle = colorHex;
    ctx.fillText(divider, startX + stepWidth * 0.92, h / 2 + 1);
    ctx.restore();
  }

  return finalizeTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    srgb: true,
    anisotropy: 8,
  });
}

// ---------------------------------------------------------------------------
// 7. Marquee Editorial Sign Texture
// ---------------------------------------------------------------------------
export function createMarqueeTexture(
  headline: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);

  // Obsidian matte backing gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090b12');
  bg.addColorStop(0.5, '#111524');
  bg.addColorStop(1, '#080a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient glow bloom behind center
  const radial = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.52);
  radial.addColorStop(0, `${accentHex}33`);
  radial.addColorStop(0.65, `${accentHex}0d`);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  // Inner editorial frame border
  ctx.strokeStyle = `${accentHex}80`;
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 40, w - 80, h - 80);

  // Corner registration ticks
  ctx.fillStyle = accentHex;
  const tick = 10;
  for (const [cx, cy] of [
    [28, 28],
    [w - 28, 28],
    [28, h - 28],
    [w - 28, h - 28],
  ]) {
    ctx.fillRect(cx - tick / 2, cy - tick / 2, tick, tick);
  }

  // Top label
  ctx.fillStyle = accentHex;
  ctx.font = '600 22px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPACETOWN  •  CELESTIAL MARQUEE', w / 2, 86);

  // Main headline (auto-fitted, wrapped up to 2 lines)
  const cleanHeadline = (headline || 'A Quiet Corner of the Cosmos').trim();
  ctx.fillStyle = '#f8fafc';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 18;

  const maxLineW = w - 150;
  let fontSize = 62;
  ctx.font = `600 ${fontSize}px "Georgia", "Times New Roman", serif`;
  const words = cleanHeadline.split(/\s+/);
  const lines: string[] = [];

  if (ctx.measureText(cleanHeadline).width <= maxLineW) {
    lines.push(cleanHeadline);
  } else {
    fontSize = 50;
    ctx.font = `600 ${fontSize}px "Georgia", "Times New Roman", serif`;
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxLineW && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }

  const visibleLines = lines.slice(0, 3);
  const lineH = fontSize * 1.22;
  const centerY = subtitle.trim() ? h * 0.47 : h * 0.52;
  const startY = centerY - ((visibleLines.length - 1) * lineH) / 2;

  for (let i = 0; i < visibleLines.length; i++) {
    ctx.fillText(visibleLines[i], w / 2, startY + i * lineH, maxLineW);
  }

  // Divider rule & subtitle
  ctx.shadowBlur = 0;
  if (subtitle.trim()) {
    ctx.strokeStyle = `${accentHex}70`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 90, h - 146);
    ctx.lineTo(w / 2 + 90, h - 146);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '400 28px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle.trim(), w / 2, h - 102, w - 160);
  }

  return finalizeTexture(canvas, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    srgb: true,
    anisotropy: 8,
  });
}

// ---------------------------------------------------------------------------
// 8. Star Sprite Texture — Soft radial glow sprite for points & halos
// ---------------------------------------------------------------------------
export function createStarSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.16, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.38, 'rgba(235, 245, 255, 0.36)');
  grad.addColorStop(0.7, 'rgba(180, 210, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeTexture(canvas, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    srgb: true,
    anisotropy: 1,
  });
}

// ---------------------------------------------------------------------------
// 9. Scenic Solar System Planet Textures (512x256 for fast startup)
// ---------------------------------------------------------------------------
export function createMercuryTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const rng = seededRandom(31337);
  const craters: Array<{ x: number; y: number; z: number; r: number }> = [];
  for (let i = 0; i < 95; i++) {
    const theta = rng() * Math.PI * 2;
    const z = rng() * 2 - 1;
    const rXY = Math.sqrt(Math.max(0, 1 - z * z));
    craters.push({ x: Math.cos(theta) * rXY, y: z, z: Math.sin(theta) * rXY, r: 0.04 + rng() * 0.09 });
  }

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);
      const base = fbm3(sx * 4.5, sy * 4.5, sz * 4.5, 191, 4);
      let lum = lerp(0.32, 0.62, base);

      for (let i = 0; i < craters.length; i++) {
        const c = craters[i]!;
        const dx = sx - c.x;
        const dy = sy - c.y;
        const dz = sz - c.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const maxR = c.r * 1.25;
        if (d2 < maxR * maxR) {
          const d = Math.sqrt(d2) / c.r;
          lum += d < 0.8 ? -(1 - d * d) * 0.14 : Math.exp(-Math.pow((d - 0.95) / 0.15, 2)) * 0.12;
        }
      }

      lum = clamp01(lum);
      const idx = (py * w + px) * 4;
      data[idx] = Math.round(lum * 198);
      data[idx + 1] = Math.round(lum * 190);
      data[idx + 2] = Math.round(lum * 182);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

export function createVenusTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);
      const swirl = fbm3(sx * 3.0, sy * 5.0, sz * 3.0, 271, 4) - 0.5;
      const band = Math.sin((v * 10 + swirl * 1.6) * Math.PI) * 0.5 + 0.5;
      const haze = fbm3(sx * 6.0, sy * 9.0, sz * 6.0, 389, 3);
      const t = clamp01(band * 0.55 + haze * 0.45);

      const idx = (py * w + px) * 4;
      data[idx] = Math.round(lerp(182, 240, t));
      data[idx + 1] = Math.round(lerp(142, 212, t));
      data[idx + 2] = Math.round(lerp(90, 152, t));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

export function createJupiterTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const latDeg = 90 - v * 180;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const lonDeg = u * 360 - 180;
      const [sx, sy, sz] = sphereCoords(u, v);

      const turb = (fbm3(sx * 5.5, sy * 14.0, sz * 5.5, 443, 4) - 0.5) * 0.85;
      const b1 = Math.sin((v * 18 + turb) * Math.PI) * 0.5 + 0.5;
      const b2 = Math.sin((v * 32 + turb * 1.3 + 0.8) * Math.PI) * 0.5 + 0.5;
      const stripe = clamp01(b1 * 0.65 + b2 * 0.35);

      // Blend ivory zones, warm ochre belts, and rust-brown equatorial streaks
      let r = lerp(152, 232, stripe);
      let g = lerp(110, 214, stripe);
      let b = lerp(84, 186, stripe);

      const rustBelt = Math.exp(-Math.pow((Math.abs(latDeg) - 18) / 10, 2)) * (1 - stripe * 0.55);
      r = lerp(r, 174, rustBelt * 0.55);
      g = lerp(g, 96, rustBelt * 0.55);
      b = lerp(b, 64, rustBelt * 0.55);

      // Great Red Spot at ~(-22 deg lat, 32 deg lon)
      const dx = (lonDeg - 32) / 18;
      const dy = (latDeg + 22) / 7.5;
      const spotDist = dx * dx + dy * dy;
      if (spotDist < 2.1) {
        const spot = Math.exp(-spotDist * 1.6);
        const swirlSpot = 0.82 + 0.18 * Math.sin(Math.sqrt(spotDist) * 14.0);
        r = lerp(r, 198 * swirlSpot, spot * 0.88);
        g = lerp(g, 88 * swirlSpot, spot * 0.88);
        b = lerp(b, 58 * swirlSpot, spot * 0.88);
      }

      // Cool muted poles
      const pole = clamp01((Math.abs(latDeg) - 64) / 24);
      r = lerp(r, 128, pole * 0.5);
      g = lerp(g, 126, pole * 0.5);
      b = lerp(b, 132, pole * 0.5);

      const idx = (py * w + px) * 4;
      data[idx] = Math.round(r);
      data[idx + 1] = Math.round(g);
      data[idx + 2] = Math.round(b);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

export function createIceGiantTexture(baseHex: string, bandHex: string): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const base = new THREE.Color(baseHex);
  const band = new THREE.Color(bandHex);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);
      const haze = fbm3(sx * 3.5, sy * 10.0, sz * 3.5, 613, 3);
      const stripe = Math.sin((v * 14 + (haze - 0.5) * 0.6) * Math.PI) * 0.5 + 0.5;
      const t = clamp01(stripe * 0.6 + haze * 0.4);

      const idx = (py * w + px) * 4;
      data[idx] = Math.round(lerp(base.r, band.r, t) * 255);
      data[idx + 1] = Math.round(lerp(base.g, band.g, t) * 255);
      data[idx + 2] = Math.round(lerp(base.b, band.b, t) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, { srgb: true });
}

// ---------------------------------------------------------------------------
// 10. Solar Corona & Anamorphic Lens Flare Texture
// ---------------------------------------------------------------------------
export function createSolarCoronaTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  const radial = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  radial.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  radial.addColorStop(0.14, 'rgba(255, 240, 190, 0.92)');
  radial.addColorStop(0.32, 'rgba(255, 186, 92, 0.42)');
  radial.addColorStop(0.58, 'rgba(255, 128, 36, 0.12)');
  radial.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal IMAX anamorphic flare streak
  ctx.save();
  ctx.translate(cx, cx);
  ctx.scale(1.0, 0.08);
  const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, cx);
  flare.addColorStop(0.0, 'rgba(255, 248, 224, 0.55)');
  flare.addColorStop(0.4, 'rgba(255, 206, 130, 0.22)');
  flare.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.arc(0, 0, cx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return finalizeTexture(canvas, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    srgb: true,
    anisotropy: 1,
  });
}
