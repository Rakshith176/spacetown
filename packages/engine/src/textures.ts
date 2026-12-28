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
// 1. Earth Texture — Deep oceans, stylized realistic continents, polar ice
// ---------------------------------------------------------------------------
export function createEarthTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 poles
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [sx, sy, sz] = sphereCoords(u, v);

      // Domain-warped continent noise
      const warpX = fbm3(sx * 2.1 + 3.1, sy * 2.1, sz * 2.1, 17, 3) - 0.5;
      const warpY = fbm3(sx * 2.1, sy * 2.1 + 5.7, sz * 2.1, 31, 3) - 0.5;
      const continent = fbm3(
        (sx + warpX * 0.45) * 2.35,
        (sy + warpY * 0.45) * 2.35,
        (sz + warpX * 0.35) * 2.35,
        101,
        5
      );
      const detail = fbm3(sx * 7.5, sy * 7.5, sz * 7.5, 211, 4);
      const moisture = fbm3(sx * 3.8 + 4.2, sy * 3.8, sz * 3.8 + 1.9, 307, 3);

      const elevation = continent * 0.85 + detail * 0.15;
      const seaLevel = 0.515;

      let r = 0;
      let g = 0;
      let b = 0;

      // Polar ice cap blend
      const iceThreshold = 0.84 - (detail - 0.5) * 0.08;
      if (lat > iceThreshold) {
        const iceMix = clamp01((lat - iceThreshold) / 0.07);
        r = lerp(195, 240, iceMix);
        g = lerp(215, 248, iceMix);
        b = lerp(235, 255, iceMix);
      } else if (elevation < seaLevel) {
        // Deep oceanic bathymetry + turquoise coastal shelves
        const depth = clamp01((seaLevel - elevation) / 0.22);
        const shelf = Math.pow(1 - depth, 3.2);
        r = lerp(8, 28, shelf) + detail * 6;
        g = lerp(28, 108, shelf) + detail * 10;
        b = lerp(74, 168, shelf) + detail * 12;
      } else {
        // Land biomes: emerald lowlands, warm ochre/arid bands near subtropics, alpine peaks
        const landHeight = clamp01((elevation - seaLevel) / 0.26);
        const desertBand = clamp01(1 - Math.abs(lat - 0.28) / 0.22) * clamp01((0.56 - moisture) * 2.4);

        // Forest / temperate green
        let lr = lerp(34, 72, detail);
        let lg = lerp(92, 132, moisture);
        let lb = lerp(52, 68, detail);

        // Subtropical savannah / desert
        lr = lerp(lr, 168 + detail * 28, desertBand);
        lg = lerp(lg, 142 + detail * 22, desertBand);
        lb = lerp(lb, 98 + detail * 16, desertBand);

        // Highlands / mountain snow caps
        if (landHeight > 0.48) {
          const rockMix = clamp01((landHeight - 0.48) / 0.26);
          lr = lerp(lr, 125, rockMix);
          lg = lerp(lg, 118, rockMix);
          lb = lerp(lb, 112, rockMix);
        }
        if (landHeight > 0.74) {
          const snowMix = clamp01((landHeight - 0.74) / 0.2);
          lr = lerp(lr, 232, snowMix);
          lg = lerp(lg, 238, snowMix);
          lb = lerp(lb, 245, snowMix);
        }

        // Subtle polar tundra cooling
        const cold = clamp01((lat - 0.62) / 0.22);
        r = lerp(lr, 175, cold * 0.55);
        g = lerp(lg, 188, cold * 0.55);
        b = lerp(lb, 196, cold * 0.55);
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
