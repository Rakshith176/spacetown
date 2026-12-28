import * as THREE from 'three';
import {
  getPalette,
  type LivingPlotRecipe,
  type MetalFinish,
  type ParticleWeather,
  type TerrariumBiome,
} from '@spacetown/shared';
import {
  createMarqueeTexture,
  createRibbonTexture,
  createStarSpriteTexture,
} from './textures';

export interface MonumentHandle {
  group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

type Disposable = { dispose: () => void };

function createMetalMaterial(finish: MetalFinish): THREE.MeshStandardMaterial {
  switch (finish) {
    case 'brushed_gold':
      return new THREE.MeshStandardMaterial({
        color: '#d8b24a',
        metalness: 0.92,
        roughness: 0.26,
      });
    case 'titanium':
      return new THREE.MeshStandardMaterial({
        color: '#a7b4c8',
        metalness: 0.88,
        roughness: 0.24,
      });
    case 'rose_gold':
      return new THREE.MeshStandardMaterial({
        color: '#dfa090',
        metalness: 0.9,
        roughness: 0.25,
      });
    case 'obsidian':
    default:
      return new THREE.MeshStandardMaterial({
        color: '#191d28',
        metalness: 0.84,
        roughness: 0.2,
      });
  }
}

function createRoundedRectFrameGeometry(
  width: number,
  height: number,
  radius: number,
  border: number,
  depth: number
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const outer = new THREE.Shape();
  outer.moveTo(-hw + radius, -hh);
  outer.lineTo(hw - radius, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + radius);
  outer.lineTo(hw, hh - radius);
  outer.quadraticCurveTo(hw, hh, hw - radius, hh);
  outer.lineTo(-hw + radius, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - radius);
  outer.lineTo(-hw, -hh + radius);
  outer.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

  const ihw = hw - border;
  const ihh = hh - border;
  const ir = Math.max(0.02, radius - border * 0.7);
  const hole = new THREE.Path();
  hole.moveTo(-ihw + ir, -ihh);
  hole.lineTo(ihw - ir, -ihh);
  hole.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  hole.lineTo(ihw, ihh - ir);
  hole.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  hole.lineTo(-ihw + ir, ihh);
  hole.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  hole.lineTo(-ihw, -ihh + ir);
  hole.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geom.center();
  return geom;
}

// ---------------------------------------------------------------------------
// Terrarium Biomes
// ---------------------------------------------------------------------------
function buildTerrariumBiome(
  biome: TerrariumBiome,
  accentHex: string,
  disposables: Disposable[]
): { group: THREE.Group; update: (elapsed: number, dt: number) => void } {
  const group = new THREE.Group();
  let updateFn: (elapsed: number, dt: number) => void = () => {};

  if (biome === 'lighthouse') {
    // Ocean base disc
    const seaGeom = new THREE.CylinderGeometry(0.68, 0.56, 0.08, 32);
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#103554',
      roughness: 0.25,
      metalness: 0.2,
    });
    const sea = new THREE.Mesh(seaGeom, seaMat);
    sea.position.y = -0.34;
    group.add(sea);
    disposables.push(seaGeom, seaMat);

    // Craggy coastal rock
    const rockGeom = new THREE.DodecahedronGeometry(0.28, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#3c4352',
      roughness: 0.9,
      flatShading: true,
    });
    const rock = new THREE.Mesh(rockGeom, rockMat);
    rock.scale.set(1.25, 0.72, 1.1);
    rock.position.set(0, -0.2, 0);
    group.add(rock);
    disposables.push(rockGeom, rockMat);

    // Lighthouse tower
    const towerGeom = new THREE.CylinderGeometry(0.065, 0.11, 0.44, 16);
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.45,
    });
    const tower = new THREE.Mesh(towerGeom, towerMat);
    tower.position.set(0.02, 0.1, 0);
    group.add(tower);
    disposables.push(towerGeom, towerMat);

    // Red/accent stripe band
    const bandGeom = new THREE.CylinderGeometry(0.082, 0.094, 0.11, 16);
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#d9534f',
      roughness: 0.5,
    });
    const band = new THREE.Mesh(bandGeom, bandMat);
    band.position.set(0.02, 0.08, 0);
    group.add(band);
    disposables.push(bandGeom, bandMat);

    // Lantern dome + glowing bulb
    const capGeom = new THREE.ConeGeometry(0.075, 0.08, 16);
    const capMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.3 });
    const cap = new THREE.Mesh(capGeom, capMat);
    cap.position.set(0.02, 0.41, 0);
    group.add(cap);
    disposables.push(capGeom, capMat);

    const bulbGeom = new THREE.SphereGeometry(0.055, 16, 12);
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe599' });
    const bulb = new THREE.Mesh(bulbGeom, bulbMat);
    bulb.position.set(0.02, 0.34, 0);
    group.add(bulb);
    disposables.push(bulbGeom, bulbMat);

    // Rotating warm light beam cones
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0.02, 0.34, 0);
    const beamGeom = new THREE.ConeGeometry(0.18, 0.62, 16, 1, true);
    beamGeom.translate(0, -0.31, 0);
    beamGeom.rotateZ(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffd97d',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam1 = new THREE.Mesh(beamGeom, beamMat);
    const beam2 = new THREE.Mesh(beamGeom, beamMat);
    beam2.rotation.y = Math.PI;
    beamPivot.add(beam1, beam2);
    group.add(beamPivot);
    disposables.push(beamGeom, beamMat);

    updateFn = (_elapsed, dt) => {
      beamPivot.rotation.y += dt * 1.15;
    };
  } else if (biome === 'cherry_blossom') {
    // Mossy hill
    const hillGeom = new THREE.SphereGeometry(0.66, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45);
    const hillMat = new THREE.MeshStandardMaterial({
      color: '#2d4c3e',
      roughness: 0.85,
    });
    const hill = new THREE.Mesh(hillGeom, hillMat);
    hill.scale.set(1, 0.42, 1);
    hill.position.y = -0.42;
    group.add(hill);
    disposables.push(hillGeom, hillMat);

    // Sculpted trunk & branches
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3228', roughness: 0.9 });
    const trunkGeom = new THREE.CylinderGeometry(0.04, 0.085, 0.48, 10);
    const trunk = new THREE.Mesh(trunkGeom, trunkMat);
    trunk.position.set(-0.04, -0.08, 0);
    trunk.rotation.z = -0.14;
    group.add(trunk);

    const branchGeom = new THREE.CylinderGeometry(0.022, 0.038, 0.28, 8);
    const branch = new THREE.Mesh(branchGeom, trunkMat);
    branch.position.set(0.09, 0.14, 0.03);
    branch.rotation.z = -0.7;
    group.add(branch);
    disposables.push(trunkGeom, branchGeom, trunkMat);

    // Pink blossom clusters
    const blossomMat1 = new THREE.MeshStandardMaterial({
      color: '#ffb7c5',
      emissive: '#ff8fab',
      emissiveIntensity: 0.22,
      roughness: 0.65,
    });
    const blossomMat2 = new THREE.MeshStandardMaterial({
      color: '#ffd6e0',
      emissive: '#ffa6c1',
      emissiveIntensity: 0.18,
      roughness: 0.65,
    });
    const puffGeom = new THREE.IcosahedronGeometry(0.16, 1);
    const puffs: Array<[number, number, number, number, boolean]> = [
      [0.02, 0.28, 0.0, 1.35, true],
      [-0.18, 0.22, 0.08, 1.05, false],
      [0.2, 0.24, -0.05, 1.1, true],
      [0.08, 0.36, 0.1, 0.9, false],
      [-0.08, 0.33, -0.12, 0.95, true],
    ];
    for (const [px, py, pz, s, useFirst] of puffs) {
      const m = new THREE.Mesh(puffGeom, useFirst ? blossomMat1 : blossomMat2);
      m.position.set(px, py, pz);
      m.scale.setScalar(s);
      group.add(m);
    }
    disposables.push(puffGeom, blossomMat1, blossomMat2);
  } else if (biome === 'pine_peak') {
    // Alpine rocky terrain base
    const baseGeom = new THREE.CylinderGeometry(0.66, 0.56, 0.08, 28);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#2b3844', roughness: 0.88 });
    const base = new THREE.Mesh(baseGeom, baseMat);
    base.position.y = -0.34;
    group.add(base);
    disposables.push(baseGeom, baseMat);

    // Mountain peak + snow cap
    const mtnGeom = new THREE.ConeGeometry(0.36, 0.66, 7);
    const mtnMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.88,
      flatShading: true,
    });
    const mtn = new THREE.Mesh(mtnGeom, mtnMat);
    mtn.position.set(0.02, 0.02, -0.06);
    group.add(mtn);

    const snowGeom = new THREE.ConeGeometry(0.15, 0.27, 7);
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.55,
      flatShading: true,
    });
    const snow = new THREE.Mesh(snowGeom, snowMat);
    snow.position.set(0.02, 0.225, -0.06);
    group.add(snow);
    disposables.push(mtnGeom, mtnMat, snowGeom, snowMat);

    // Stylized pine trees
    const pineMat = new THREE.MeshStandardMaterial({
      color: '#1b4d3e',
      roughness: 0.8,
      flatShading: true,
    });
    const pineGeom = new THREE.ConeGeometry(0.09, 0.24, 6);
    const treePositions: Array<[number, number, number, number]> = [
      [-0.26, -0.18, 0.16, 1.0],
      [-0.14, -0.2, 0.26, 0.82],
      [0.24, -0.19, 0.2, 0.92],
      [0.32, -0.21, -0.05, 0.78],
    ];
    for (const [tx, ty, tz, ts] of treePositions) {
      const tree = new THREE.Mesh(pineGeom, pineMat);
      tree.position.set(tx, ty, tz);
      tree.scale.setScalar(ts);
      group.add(tree);
    }
    disposables.push(pineGeom, pineMat);
  } else {
    // floating_isle
    const islandGroup = new THREE.Group();
    const rockGeom = new THREE.ConeGeometry(0.42, 0.44, 7);
    rockGeom.rotateX(Math.PI);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#463f54',
      roughness: 0.85,
      flatShading: true,
    });
    const rock = new THREE.Mesh(rockGeom, rockMat);
    rock.position.y = -0.18;
    islandGroup.add(rock);

    const grassGeom = new THREE.CylinderGeometry(0.43, 0.4, 0.08, 7);
    const grassMat = new THREE.MeshStandardMaterial({
      color: '#347a66',
      roughness: 0.75,
      flatShading: true,
    });
    const grass = new THREE.Mesh(grassGeom, grassMat);
    grass.position.y = 0.05;
    islandGroup.add(grass);

    // Levitating center crystal
    const crystalGeom = new THREE.OctahedronGeometry(0.14, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.25,
      roughness: 0.15,
      metalness: 0.2,
    });
    const crystal = new THREE.Mesh(crystalGeom, crystalMat);
    crystal.scale.set(0.75, 1.45, 0.75);
    crystal.position.y = 0.34;
    islandGroup.add(crystal);

    group.add(islandGroup);
    disposables.push(rockGeom, rockMat, grassGeom, grassMat, crystalGeom, crystalMat);

    updateFn = (elapsed) => {
      islandGroup.position.y = Math.sin(elapsed * 1.4) * 0.045;
      crystal.rotation.y = elapsed * 0.9;
    };
  }

  return { group, update: updateFn };
}

// ---------------------------------------------------------------------------
// Particle Weather System
// ---------------------------------------------------------------------------
function buildParticleWeather(
  weather: ParticleWeather,
  auraHex: string,
  primaryHex: string,
  spriteTex: THREE.Texture,
  disposables: Disposable[]
): { points: THREE.Points | null; update: (elapsed: number, dt: number) => void } {
  if (weather === 'none') {
    return { points: null, update: () => {} };
  }

  const count = weather === 'aurora' ? 140 : 95;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  const cAura = new THREE.Color(auraHex);
  const cPrim = new THREE.Color(primaryHex);
  const confettiColors = [
    new THREE.Color('#ffd166'),
    new THREE.Color('#ef476f'),
    new THREE.Color('#06d6a0'),
    new THREE.Color('#70d6ff'),
    new THREE.Color('#e0aaff'),
  ];
  const emberColors = [new THREE.Color('#ff7b39'), new THREE.Color('#ffb703'), cAura];
  const petalColors = [new THREE.Color('#ffb7c5'), new THREE.Color('#ffd6e0'), new THREE.Color('#ffe5ec')];
  const auroraColors = [new THREE.Color('#5ce0b8'), new THREE.Color('#7b61ff'), new THREE.Color('#48cae4')];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const angle = (i / count) * Math.PI * 2 + (i % 7) * 0.4;
    const radius = 1.05 + ((i * 37) % 100) / 100 * 1.45;
    positions[i3] = Math.cos(angle) * radius;
    positions[i3 + 1] = (((i * 53) % 100) / 100 - 0.5) * 2.4;
    positions[i3 + 2] = Math.sin(angle) * radius;

    seeds[i3] = ((i * 19) % 100) / 100;
    seeds[i3 + 1] = ((i * 71) % 100) / 100;
    seeds[i3 + 2] = ((i * 97) % 100) / 100;

    let col = cAura;
    if (weather === 'confetti') {
      col = confettiColors[i % confettiColors.length]!;
    } else if (weather === 'embers') {
      col = emberColors[i % emberColors.length]!;
    } else if (weather === 'petals') {
      col = petalColors[i % petalColors.length]!;
    } else if (weather === 'aurora') {
      col = auroraColors[i % auroraColors.length]!;
    } else if (weather === 'fireflies') {
      col = i % 3 === 0 ? cPrim : new THREE.Color('#ffe58f');
    } else {
      col = i % 2 === 0 ? cAura : cPrim;
    }

    colors[i3] = col.r;
    colors[i3 + 1] = col.g;
    colors[i3 + 2] = col.b;
  }

  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: weather === 'aurora' ? 0.16 : weather === 'confetti' ? 0.11 : 0.095,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: weather === 'aurora' ? 0.72 : 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geom, mat);
  disposables.push(geom, mat);

  const update = (elapsed: number, dt: number) => {
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const s0 = seeds[i3]!;
      const s1 = seeds[i3 + 1]!;
      const s2 = seeds[i3 + 2]!;

      if (weather === 'embers') {
        positions[i3 + 1] += dt * (0.28 + s0 * 0.25);
        positions[i3] += Math.sin(elapsed * 1.6 + s1 * 10) * dt * 0.18;
        positions[i3 + 2] += Math.cos(elapsed * 1.3 + s2 * 10) * dt * 0.18;
        if (positions[i3 + 1]! > 1.55) positions[i3 + 1] = -1.35;
      } else if (weather === 'petals') {
        positions[i3 + 1] -= dt * (0.18 + s0 * 0.14);
        positions[i3] += Math.cos(elapsed * 1.2 + s1 * 12) * dt * 0.26;
        positions[i3 + 2] += Math.sin(elapsed * 1.0 + s2 * 12) * dt * 0.22;
        if (positions[i3 + 1]! < -1.4) positions[i3 + 1] = 1.45;
      } else if (weather === 'confetti') {
        positions[i3 + 1] -= dt * (0.14 + s0 * 0.16);
        const angle = dt * (0.55 + s1 * 0.45);
        const x = positions[i3]!;
        const z = positions[i3 + 2]!;
        positions[i3] = x * Math.cos(angle) - z * Math.sin(angle);
        positions[i3 + 2] = x * Math.sin(angle) + z * Math.cos(angle);
        if (positions[i3 + 1]! < -1.35) positions[i3 + 1] = 1.4;
      } else if (weather === 'fireflies') {
        positions[i3] += Math.sin(elapsed * (0.8 + s0) + s1 * 20) * dt * 0.22;
        positions[i3 + 1] += Math.cos(elapsed * (0.9 + s1) + s2 * 20) * dt * 0.18;
        positions[i3 + 2] += Math.sin(elapsed * (0.7 + s2) + s0 * 20) * dt * 0.22;
      } else if (weather === 'aurora') {
        const theta = s0 * Math.PI * 2 + elapsed * 0.18;
        const r = 1.45 + Math.sin(elapsed * 0.7 + s1 * 6) * 0.35;
        positions[i3] = Math.cos(theta) * r;
        positions[i3 + 2] = Math.sin(theta) * r;
        positions[i3 + 1] = 0.25 + Math.sin(theta * 2.0 + elapsed * 1.2) * 0.55 + (s2 - 0.5) * 0.45;
      } else {
        // stardust
        const spin = dt * (0.16 + s0 * 0.14);
        const x = positions[i3]!;
        const z = positions[i3 + 2]!;
        positions[i3] = x * Math.cos(spin) - z * Math.sin(spin);
        positions[i3 + 2] = x * Math.sin(spin) + z * Math.cos(spin);
        positions[i3 + 1] += Math.sin(elapsed * 0.8 + s1 * 12) * dt * 0.06;
      }
    }
    posAttr.needsUpdate = true;

    if (weather === 'fireflies') {
      mat.opacity = 0.65 + 0.28 * Math.sin(elapsed * 2.4);
    }
  };

  return { points, update };
}

// ---------------------------------------------------------------------------
// Main Procedural Living Plot Monument Builder
// ---------------------------------------------------------------------------
export function buildMonument(recipe: LivingPlotRecipe): MonumentHandle {
  const group = new THREE.Group();
  const disposables: Disposable[] = [];
  const updaters: Array<(elapsed: number, dt: number) => void> = [];

  const palette = getPalette(recipe.ribbon.palette);
  const primaryHex = palette.primaryHex;
  const secondaryHex = palette.secondaryHex;
  const auraHex = recipe.atmosphere.auraHex || palette.auraHex;
  const ribbonTextHex = palette.ribbonTextHex;

  const metalMat = createMetalMaterial(recipe.monument.metalFinish);
  disposables.push(metalMat);

  const starSprite = createStarSpriteTexture();
  disposables.push(starSprite);

  // Subtle nebula aura halo sprite behind the monument
  const haloMat = new THREE.SpriteMaterial({
    map: starSprite,
    color: auraHex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.position.set(0, 0.05, -0.55);
  haloSprite.scale.set(3.8, 3.8, 1);
  group.add(haloSprite);
  disposables.push(haloMat);

  // Centerpiece scaled monument group
  const centerpiece = new THREE.Group();
  const monumentScale = THREE.MathUtils.clamp(recipe.monument.scale || 1, 0.65, 1.5);
  centerpiece.scale.setScalar(monumentScale);
  group.add(centerpiece);

  const kit = recipe.monument.kit;

  if (kit === 'beacon') {
    const coreGroup = new THREE.Group();

    const outerCrystalGeom = new THREE.OctahedronGeometry(0.56, 0);
    const outerCrystalMat = new THREE.MeshPhysicalMaterial({
      color: primaryHex,
      emissive: secondaryHex,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
    });
    const outerCrystal = new THREE.Mesh(outerCrystalGeom, outerCrystalMat);
    outerCrystal.scale.set(0.86, 1.28, 0.86);
    coreGroup.add(outerCrystal);

    const heartGeom = new THREE.OctahedronGeometry(0.24, 0);
    const heartMat = new THREE.MeshStandardMaterial({
      color: auraHex,
      emissive: auraHex,
      emissiveIntensity: 1.65,
      roughness: 0.1,
    });
    const heart = new THREE.Mesh(heartGeom, heartMat);
    heart.scale.set(0.86, 1.25, 0.86);
    coreGroup.add(heart);

    // Double gimbal rings
    const ring1Geom = new THREE.TorusGeometry(0.82, 0.022, 16, 80);
    const ring2Geom = new THREE.TorusGeometry(0.98, 0.018, 16, 80);
    const ring1 = new THREE.Mesh(ring1Geom, metalMat);
    const ring2 = new THREE.Mesh(ring2Geom, metalMat);
    ring1.rotation.x = 0.6;
    ring2.rotation.y = 0.8;

    // Accent node beads on gimbal
    const beadGeom = new THREE.SphereGeometry(0.045, 16, 12);
    const beadMat = new THREE.MeshStandardMaterial({
      color: auraHex,
      emissive: auraHex,
      emissiveIntensity: 1.3,
    });
    const beadA = new THREE.Mesh(beadGeom, beadMat);
    beadA.position.set(0.82, 0, 0);
    const beadB = new THREE.Mesh(beadGeom, beadMat);
    beadB.position.set(-0.82, 0, 0);
    ring1.add(beadA, beadB);

    centerpiece.add(coreGroup, ring1, ring2);
    disposables.push(outerCrystalGeom, outerCrystalMat, heartGeom, heartMat, ring1Geom, ring2Geom, beadGeom, beadMat);

    updaters.push((elapsed, dt) => {
      coreGroup.rotation.y += dt * 0.45;
      ring1.rotation.x += dt * 0.35;
      ring1.rotation.z += dt * 0.22;
      ring2.rotation.y -= dt * 0.3;
      ring2.rotation.x += dt * 0.18;
      heartMat.emissiveIntensity = 1.45 + 0.35 * Math.sin(elapsed * 2.2);
    });
  } else if (kit === 'lantern') {
    const lanternGroup = new THREE.Group();

    // Graceful curved lathe shell
    const pts = [
      new THREE.Vector2(0.24, -0.62),
      new THREE.Vector2(0.48, -0.35),
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.46, 0.38),
      new THREE.Vector2(0.24, 0.62),
    ];
    const shellGeom = new THREE.LatheGeometry(pts, 32);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#fff6eb',
      emissive: primaryHex,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(shellGeom, shellMat);
    lanternGroup.add(shell);

    // Metallic top & bottom caps + finial ring
    const topCapGeom = new THREE.CylinderGeometry(0.14, 0.28, 0.12, 24);
    const botCapGeom = new THREE.CylinderGeometry(0.28, 0.14, 0.12, 24);
    const topCap = new THREE.Mesh(topCapGeom, metalMat);
    topCap.position.y = 0.66;
    const botCap = new THREE.Mesh(botCapGeom, metalMat);
    botCap.position.y = -0.66;

    const bailGeom = new THREE.TorusGeometry(0.1, 0.015, 12, 32);
    const bail = new THREE.Mesh(bailGeom, metalMat);
    bail.position.y = 0.8;

    // 6 delicate exterior ribs
    const ribMat = metalMat;
    const ribCurvePoints = pts.map((p) => new THREE.Vector3(p.x + 0.016, p.y, 0));
    const ribCurve = new THREE.CatmullRomCurve3(ribCurvePoints);
    const ribGeom = new THREE.TubeGeometry(ribCurve, 24, 0.011, 8, false);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(ribGeom, ribMat);
      rib.rotation.y = (i / 6) * Math.PI * 2;
      lanternGroup.add(rib);
    }

    // Inner glowing ember heart
    const flameGeom = new THREE.OctahedronGeometry(0.16, 1);
    const flameMat = new THREE.MeshBasicMaterial({ color: auraHex });
    const flame = new THREE.Mesh(flameGeom, flameMat);
    lanternGroup.add(topCap, botCap, bail, flame);

    centerpiece.add(lanternGroup);
    disposables.push(shellGeom, shellMat, topCapGeom, botCapGeom, bailGeom, ribGeom, flameGeom, flameMat);

    updaters.push((elapsed, dt) => {
      lanternGroup.rotation.y += dt * 0.24;
      lanternGroup.position.y = Math.sin(elapsed * 1.1) * 0.05;
      shellMat.emissiveIntensity = 0.68 + 0.16 * Math.sin(elapsed * 1.8);
    });
  } else if (kit === 'spire') {
    const spireGroup = new THREE.Group();

    const shaftGeom = new THREE.CylinderGeometry(0.14, 0.42, 1.5, 6);
    const shaft = new THREE.Mesh(shaftGeom, metalMat);
    shaft.position.y = -0.15;
    spireGroup.add(shaft);

    // Glowing inlay trim rings
    const collarGeom = new THREE.TorusGeometry(0.32, 0.016, 12, 48);
    const glowMat = new THREE.MeshStandardMaterial({
      color: auraHex,
      emissive: auraHex,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const collar = new THREE.Mesh(collarGeom, glowMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.45;
    spireGroup.add(collar);

    // Floating capstone crystal
    const capGeom = new THREE.OctahedronGeometry(0.22, 0);
    const cap = new THREE.Mesh(capGeom, glowMat);
    cap.scale.set(0.75, 1.45, 0.75);
    cap.position.y = 0.88;
    spireGroup.add(cap);

    // Tilted orbital halo around tip
    const haloRingGeom = new THREE.TorusGeometry(0.58, 0.016, 14, 72);
    const haloRing = new THREE.Mesh(haloRingGeom, metalMat);
    haloRing.position.y = 0.55;
    haloRing.rotation.x = 1.25;
    haloRing.rotation.y = 0.3;
    spireGroup.add(haloRing);

    centerpiece.add(spireGroup);
    disposables.push(shaftGeom, collarGeom, glowMat, capGeom, haloRingGeom);

    updaters.push((elapsed, dt) => {
      spireGroup.rotation.y += dt * 0.22;
      cap.position.y = 0.88 + Math.sin(elapsed * 1.6) * 0.06;
      cap.rotation.y -= dt * 0.8;
      haloRing.rotation.z += dt * 0.45;
    });
  } else if (kit === 'terrarium') {
    const terrariumGroup = new THREE.Group();

    // Sculpted metal pedestal
    const pedGeom = new THREE.CylinderGeometry(0.54, 0.68, 0.2, 36);
    const ped = new THREE.Mesh(pedGeom, metalMat);
    ped.position.y = -0.82;
    terrariumGroup.add(ped);

    const trimRingGeom = new THREE.TorusGeometry(0.58, 0.018, 12, 64);
    const trimMat = new THREE.MeshStandardMaterial({
      color: auraHex,
      emissive: auraHex,
      emissiveIntensity: 1.1,
    });
    const trimRing = new THREE.Mesh(trimRingGeom, trimMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = -0.72;
    terrariumGroup.add(trimRing);

    // Interior biome
    const biomeId: TerrariumBiome = recipe.monument.biome ?? 'lighthouse';
    const biomeHandle = buildTerrariumBiome(biomeId, primaryHex, disposables);
    biomeHandle.group.position.y = -0.1;
    terrariumGroup.add(biomeHandle.group);

    // Refracting crystal glass globe
    const glassGeom = new THREE.SphereGeometry(0.86, 48, 36);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e8f4ff',
      roughness: 0.05,
      metalness: 0.04,
      transmission: 0.62,
      ior: 1.48,
      thickness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(glassGeom, glassMat);
    glass.position.y = -0.02;
    glass.renderOrder = 4;
    terrariumGroup.add(glass);

    // Crisp rim highlight ring on glass silhouette
    const meridianGeom = new THREE.TorusGeometry(0.87, 0.008, 10, 72);
    const meridian = new THREE.Mesh(meridianGeom, metalMat);
    meridian.position.y = -0.02;
    meridian.rotation.y = 0.5;
    terrariumGroup.add(meridian);

    centerpiece.add(terrariumGroup);
    disposables.push(pedGeom, trimRingGeom, trimMat, glassGeom, glassMat, meridianGeom);

    updaters.push((elapsed, dt) => {
      terrariumGroup.rotation.y += dt * 0.16;
      biomeHandle.update(elapsed, dt);
    });
  } else if (kit === 'vinyl') {
    const vinylPivot = new THREE.Group();
    vinylPivot.rotation.x = 0.42;
    vinylPivot.rotation.z = -0.18;

    const discGeom = new THREE.CylinderGeometry(0.95, 0.95, 0.036, 64);
    const discMat = new THREE.MeshStandardMaterial({
      color: '#121520',
      metalness: 0.72,
      roughness: 0.22,
    });
    const disc = new THREE.Mesh(discGeom, discMat);
    vinylPivot.add(disc);

    // Glowing concentric frequency rings
    const grooveRadii = [0.46, 0.64, 0.82];
    const grooveMat1 = new THREE.MeshBasicMaterial({ color: primaryHex, transparent: true, opacity: 0.85 });
    const grooveMat2 = new THREE.MeshBasicMaterial({ color: auraHex, transparent: true, opacity: 0.7 });
    disposables.push(discGeom, discMat, grooveMat1, grooveMat2);

    for (let i = 0; i < grooveRadii.length; i++) {
      const r = grooveRadii[i]!;
      const ringGeom = new THREE.TorusGeometry(r, 0.011, 10, 72);
      const ring = new THREE.Mesh(ringGeom, i % 2 === 0 ? grooveMat1 : grooveMat2);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      vinylPivot.add(ring);
      disposables.push(ringGeom);
    }

    // Center label + gold spindle
    const labelGeom = new THREE.CylinderGeometry(0.3, 0.3, 0.042, 48);
    const labelMat = new THREE.MeshStandardMaterial({
      color: primaryHex,
      emissive: secondaryHex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.3,
    });
    const label = new THREE.Mesh(labelGeom, labelMat);
    vinylPivot.add(label);

    const spindleGeom = new THREE.CylinderGeometry(0.035, 0.045, 0.18, 20);
    const spindleMat = createMetalMaterial('brushed_gold');
    const spindle = new THREE.Mesh(spindleGeom, spindleMat);
    spindle.position.y = 0.06;
    vinylPivot.add(spindle);

    // Floating stylus arc outside spinning disc
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.06, 0.14, 0.42),
      new THREE.Vector3(0.86, 0.16, 0.18),
      new THREE.Vector3(0.56, 0.08, 0.04),
    ]);
    const armGeom = new THREE.TubeGeometry(armCurve, 20, 0.018, 10, false);
    const arm = new THREE.Mesh(armGeom, metalMat);
    vinylPivot.add(arm);

    centerpiece.add(vinylPivot);
    disposables.push(labelGeom, labelMat, spindleGeom, spindleMat, armGeom);

    updaters.push((elapsed, dt) => {
      disc.rotation.y -= dt * 1.1;
      label.rotation.y -= dt * 1.1;
      vinylPivot.position.y = Math.sin(elapsed * 1.1) * 0.04;
    });
  } else if (kit === 'marquee') {
    const marqueeGroup = new THREE.Group();

    const width = 2.18;
    const height = 1.14;
    const bezelGeom = createRoundedRectFrameGeometry(width, height, 0.14, 0.08, 0.09);
    const bezel = new THREE.Mesh(bezelGeom, metalMat);
    marqueeGroup.add(bezel);

    // Soft emissive edge liner
    const linerGeom = createRoundedRectFrameGeometry(width + 0.04, height + 0.04, 0.15, 0.016, 0.04);
    const linerMat = new THREE.MeshBasicMaterial({
      color: auraHex,
      transparent: true,
      opacity: 0.72,
    });
    const liner = new THREE.Mesh(linerGeom, linerMat);
    marqueeGroup.add(liner);

    // Crisp marquee display screen
    const subtitleParts = [
      recipe.dedication.recipientName ? `For ${recipe.dedication.recipientName}` : '',
      recipe.dedication.senderName ? `From ${recipe.dedication.senderName}` : '',
    ].filter(Boolean);
    const subtitle = subtitleParts.join('  •  ') || recipe.dedication.statusPulse || '';

    const marqueeTex = createMarqueeTexture(
      recipe.dedication.headline,
      subtitle,
      primaryHex
    );
    const screenGeom = new THREE.PlaneGeometry(width - 0.14, height - 0.14);
    const screenMat = new THREE.MeshBasicMaterial({
      map: marqueeTex,
      toneMapped: false,
    });
    const frontScreen = new THREE.Mesh(screenGeom, screenMat);
    frontScreen.position.z = 0.018;
    marqueeGroup.add(frontScreen);

    // Rear backing plate so back-view stays solid and refined
    const backPlateMat = new THREE.MeshStandardMaterial({
      color: '#0e111a',
      metalness: 0.75,
      roughness: 0.3,
    });
    const backPlate = new THREE.Mesh(screenGeom, backPlateMat);
    backPlate.position.z = -0.018;
    backPlate.rotation.y = Math.PI;
    marqueeGroup.add(backPlate);

    centerpiece.add(marqueeGroup);
    disposables.push(bezelGeom, linerGeom, linerMat, marqueeTex, screenGeom, screenMat, backPlateMat);

    updaters.push((elapsed) => {
      marqueeGroup.position.y = Math.sin(elapsed * 1.0) * 0.045;
      marqueeGroup.rotation.y = Math.sin(elapsed * 0.45) * 0.09;
    });
  } else {
    // 'binary'
    const binaryGroup = new THREE.Group();
    binaryGroup.rotation.z = 0.18;

    const orbitRadius = 0.56;
    const sphereAGeom = new THREE.SphereGeometry(0.28, 32, 24);
    const sphereBGeom = new THREE.SphereGeometry(0.22, 32, 24);

    const matA = new THREE.MeshStandardMaterial({
      color: primaryHex,
      emissive: primaryHex,
      emissiveIntensity: 1.2,
      roughness: 0.15,
      metalness: 0.2,
    });
    const matB = new THREE.MeshStandardMaterial({
      color: auraHex,
      emissive: secondaryHex,
      emissiveIntensity: 1.35,
      roughness: 0.15,
      metalness: 0.2,
    });

    const coreA = new THREE.Mesh(sphereAGeom, matA);
    const coreB = new THREE.Mesh(sphereBGeom, matB);

    // Luminous shared orbital bridge ring
    const bridgeGeom = new THREE.TorusGeometry(orbitRadius, 0.014, 14, 84);
    const bridgeMat = new THREE.MeshBasicMaterial({
      color: auraHex,
      transparent: true,
      opacity: 0.62,
    });
    const bridge = new THREE.Mesh(bridgeGeom, bridgeMat);
    bridge.rotation.x = Math.PI / 2;

    const outerGimbalGeom = new THREE.TorusGeometry(0.95, 0.016, 12, 84);
    const outerGimbal = new THREE.Mesh(outerGimbalGeom, metalMat);
    outerGimbal.rotation.x = 0.9;

    binaryGroup.add(coreA, coreB, bridge, outerGimbal);
    centerpiece.add(binaryGroup);
    disposables.push(sphereAGeom, sphereBGeom, matA, matB, bridgeGeom, bridgeMat, outerGimbalGeom);

    updaters.push((elapsed, dt) => {
      const a = elapsed * 1.05;
      coreA.position.set(Math.cos(a) * orbitRadius, Math.sin(a * 2) * 0.05, Math.sin(a) * orbitRadius);
      coreB.position.set(-Math.cos(a) * orbitRadius, -Math.sin(a * 2) * 0.05, -Math.sin(a) * orbitRadius);
      outerGimbal.rotation.y += dt * 0.3;
    });
  }

  // Orbiting curved text ribbon
  const ribbonText = recipe.ribbon.text.trim();
  if (ribbonText.length > 0) {
    const ribbonRadius = kit === 'marquee' ? 1.72 : 1.48 * Math.max(0.92, monumentScale * 0.92);
    const ribbonTex = createRibbonTexture(
      ribbonText,
      primaryHex,
      ribbonTextHex,
      recipe.ribbon.style
    );
    const ribbonGeom = new THREE.CylinderGeometry(ribbonRadius, ribbonRadius, 0.25, 96, 1, true);
    const ribbonMat = new THREE.MeshBasicMaterial({
      map: ribbonTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeom, ribbonMat);
    ribbonMesh.rotation.z = 0.1;
    ribbonMesh.rotation.x = 0.08;
    ribbonMesh.position.y = -0.06;
    ribbonMesh.renderOrder = 5;
    group.add(ribbonMesh);

    disposables.push(ribbonTex, ribbonGeom, ribbonMat);
    updaters.push((elapsed, dt) => {
      ribbonMesh.rotation.y -= dt * (recipe.ribbon.style === 'kinetic' ? 0.36 : 0.22);
      ribbonMesh.position.y = -0.06 + Math.sin(elapsed * 0.9) * 0.03;
    });
  }

  // Particle weather system
  const weatherSys = buildParticleWeather(
    recipe.atmosphere.weather,
    auraHex,
    primaryHex,
    starSprite,
    disposables
  );
  if (weatherSys.points) {
    weatherSys.points.renderOrder = 6;
    group.add(weatherSys.points);
    updaters.push(weatherSys.update);
  }

  return {
    group,
    update: (elapsed: number, dt: number) => {
      haloSprite.material.opacity = 0.34 + 0.06 * Math.sin(elapsed * 1.1);
      for (let i = 0; i < updaters.length; i++) {
        updaters[i]!(elapsed, dt);
      }
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
