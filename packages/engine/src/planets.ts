import * as THREE from 'three';
import type { BodyId } from '@spacetown/shared';
import {
  createEarthCloudsTexture,
  createEarthTexture,
  createMarsTexture,
  createMoonTexture,
  createSaturnTexture,
  createStarSpriteTexture,
} from './textures';

export interface BodyAnchor {
  pos: THREE.Vector3;
  radius: number;
  cameraOffset: THREE.Vector3;
}

export const BODY_ANCHORS: Record<BodyId, BodyAnchor> = {
  earth: {
    pos: new THREE.Vector3(0, 0, 0),
    radius: 2.2,
    cameraOffset: new THREE.Vector3(3.4, 1.8, 6.2),
  },
  moon: {
    pos: new THREE.Vector3(7.5, 1.4, -4.5),
    radius: 0.85,
    cameraOffset: new THREE.Vector3(1.5, 0.8, 2.9),
  },
  saturn: {
    pos: new THREE.Vector3(-15.5, 2.2, -12.0),
    radius: 2.8,
    cameraOffset: new THREE.Vector3(5.6, 3.8, 11.4),
  },
  mars: {
    pos: new THREE.Vector3(14.0, -1.6, -13.5),
    radius: 1.5,
    cameraOffset: new THREE.Vector3(2.4, 1.2, 4.6),
  },
  frontier: {
    pos: new THREE.Vector3(0, 2.5, -24.0),
    radius: 2.0,
    cameraOffset: new THREE.Vector3(0, 1.5, 7.2),
  },
};

export const SUN_DIRECTION = new THREE.Vector3(0.78, 0.36, 0.51).normalize();

export interface PlanetTextures {
  earth: THREE.CanvasTexture;
  earthClouds: THREE.CanvasTexture;
  moon: THREE.CanvasTexture;
  mars: THREE.CanvasTexture;
  saturn: THREE.CanvasTexture;
  starSprite: THREE.CanvasTexture;
}

export function createPlanetTextures(): PlanetTextures {
  return {
    earth: createEarthTexture(),
    earthClouds: createEarthCloudsTexture(),
    moon: createMoonTexture(),
    mars: createMarsTexture(),
    saturn: createSaturnTexture(),
    starSprite: createStarSpriteTexture(),
  };
}

export function disposePlanetTextures(textures: PlanetTextures): void {
  textures.earth.dispose();
  textures.earthClouds.dispose();
  textures.moon.dispose();
  textures.mars.dispose();
  textures.saturn.dispose();
  textures.starSprite.dispose();
}

// ---------------------------------------------------------------------------
// Custom Fresnel Atmosphere Shader (Additive, BackSide)
// ---------------------------------------------------------------------------
export function createBodyAtmosphere(
  radius: number,
  colorHex: string,
  intensity = 1.0,
  sunDir: THREE.Vector3 = SUN_DIRECTION
): THREE.Mesh {
  const shellRadius = radius * 1.15;
  const geom = new THREE.SphereGeometry(shellRadius, 64, 48);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uSunDir: { value: sunDir.clone().normalize() },
      uRatio: { value: radius / shellRadius },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform vec3 uSunDir;
      uniform float uRatio;

      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = normalize(vNormalWorld);
        vec3 v = normalize(cameraPosition - vWorldPos);

        // On BackSide, dot(n, v) is -cos(theta_limb) at planet limb and 0 at outer shell edge
        float limbLimit = sqrt(max(0.01, 1.0 - uRatio * uRatio));
        float rim = clamp(-dot(n, v) / limbLimit, 0.0, 1.0);
        float glow = pow(rim, 2.4);

        // Sun-lit crescent boost with subtle nightside airglow
        float sunWeight = smoothstep(-0.35, 0.65, dot(n, normalize(uSunDir)));
        float lighting = mix(0.2, 1.15, sunWeight);

        float alpha = glow * lighting * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 2;
  return mesh;
}

// ---------------------------------------------------------------------------
// Saturn Volumetric-Style Multi-Band Ring Shader with Cassini Gap & Shadow
// ---------------------------------------------------------------------------
export function createSaturnRingMesh(
  innerRadius: number,
  outerRadius: number,
  planetCenter: THREE.Vector3,
  planetRadius: number,
  sunDir: THREE.Vector3 = SUN_DIRECTION
): THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial> {
  const geom = new THREE.RingGeometry(innerRadius, outerRadius, 220, 4);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uPlanetCenter: { value: planetCenter.clone() },
      uPlanetRadius: { value: planetRadius },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform vec3 uSunDir;

      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos.xy);
        float t = clamp((r - uInnerRadius) / (uOuterRadius - uInnerRadius), 0.0, 1.0);

        // Multi-frequency fine ringlet ripples
        float ringlets =
          0.55 +
          0.22 * sin(t * 140.0) +
          0.14 * sin(t * 310.0 + 1.3) +
          0.09 * sin(t * 620.0 + 0.5);

        // Radial ring zones:
        // C Ring (0.00 - 0.19): dusky translucent crepe band
        float cRing = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.16, 0.20, t)) * 0.24;

        // B Ring (0.19 - 0.57): dense bright champagne-gold rings
        float bRing = smoothstep(0.18, 0.22, t) * (1.0 - smoothstep(0.555, 0.58, t)) * 0.92;

        // Cassini Division (0.58 - 0.645): realistic dark gap
        float cassini = 1.0 - smoothstep(0.565, 0.585, t) * (1.0 - smoothstep(0.635, 0.655, t)) * 0.94;

        // A Ring (0.645 - 0.93): warm ivory/taupe outer band with Encke gap at ~0.855
        float aRing = smoothstep(0.635, 0.66, t) * (1.0 - smoothstep(0.91, 0.94, t)) * 0.66;
        float encke = 1.0 - exp(-pow((t - 0.855) / 0.009, 2.0)) * 0.85;

        // F Ring (0.962 - 0.988): delicate outer braid
        float fRing = exp(-pow((t - 0.975) / 0.008, 2.0)) * 0.34;

        float density = (cRing + bRing + aRing * encke + fRing) * cassini;
        float alpha = clamp(density * (0.72 + 0.34 * ringlets), 0.0, 0.95);
        if (alpha < 0.01) discard;

        // Color gradient across bands
        vec3 innerCol = vec3(0.58, 0.52, 0.45);
        vec3 bCol = vec3(0.95, 0.87, 0.72);
        vec3 aCol = vec3(0.84, 0.78, 0.68);

        vec3 baseColor = mix(innerCol, bCol, smoothstep(0.14, 0.35, t));
        baseColor = mix(baseColor, aCol, smoothstep(0.58, 0.72, t));
        baseColor *= 0.84 + 0.24 * ringlets;

        // Analytical planet shadow cone cast onto the rings
        vec3 rel = vWorldPos - uPlanetCenter;
        vec3 sun = normalize(uSunDir);
        float proj = dot(rel, sun);
        float shadowFactor = 1.0;
        if (proj < 0.0) {
          vec3 perp = rel - sun * proj;
          float distToAxis = length(perp);
          float umbra = smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.04, distToAxis);
          shadowFactor = mix(0.08, 1.0, umbra);
        }

        // Subtle forward/back scatter glow
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float scatter = 0.88 + 0.22 * pow(max(0.0, dot(-viewDir, sun)), 2.0);

        gl_FragColor = vec4(baseColor * shadowFactor * scatter, alpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });

  const ring = new THREE.Mesh(geom, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  return ring;
}

// ---------------------------------------------------------------------------
// Deep Starfield (4500 tinted stars)
// ---------------------------------------------------------------------------
export interface StarfieldHandle {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createDeepStarfield(
  starSprite: THREE.Texture,
  count = 4500
): StarfieldHandle {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#dbeafe'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#e0e7ff'),
    new THREE.Color('#fbcfe8'),
  ];

  let seed = 424242;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const cosPhi = v * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const radius = 85 + rand() * 115;

    const i3 = i * 3;
    positions[i3] = radius * sinPhi * Math.cos(theta);
    positions[i3 + 1] = radius * cosPhi;
    positions[i3 + 2] = radius * sinPhi * Math.sin(theta);

    const col = palette[Math.floor(rand() * palette.length)]!;
    const brightness = 0.55 + rand() * 0.45;
    colors[i3] = col.r * brightness;
    colors[i3 + 1] = col.g * brightness;
    colors[i3 + 2] = col.b * brightness;

    const isHero = rand() > 0.94;
    sizes[i] = isHero ? 2.4 + rand() * 1.8 : 0.7 + rand() * 1.3;
    phases[i] = rand() * Math.PI * 2;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSprite: { value: starSprite },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;

      void main() {
        vColor = color;
        vTwinkle = 0.76 + 0.24 * sin(uTime * 1.4 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (260.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSprite;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec4 tex = texture2D(uSprite, gl_PointCoord);
        float alpha = tex.a * vTwinkle;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * tex.rgb, alpha);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;

  return {
    points,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geom.dispose();
      mat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Macro Solar System Builder
// ---------------------------------------------------------------------------
export interface SolarSystemHandle {
  group: THREE.Group;
  bodyGroups: Record<BodyId, THREE.Group>;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function createSolarSystem(textures: PlanetTextures): SolarSystemHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. EARTH
  const earthGroup = new THREE.Group();
  earthGroup.position.copy(BODY_ANCHORS.earth.pos);

  const earthGeom = new THREE.SphereGeometry(BODY_ANCHORS.earth.radius, 64, 48);
  const earthMat = new THREE.MeshStandardMaterial({
    map: textures.earth,
    roughness: 0.72,
    metalness: 0.06,
  });
  const earthMesh = new THREE.Mesh(earthGeom, earthMat);
  earthMesh.rotation.z = 0.22;
  earthGroup.add(earthMesh);

  const cloudsGeom = new THREE.SphereGeometry(BODY_ANCHORS.earth.radius * 1.018, 64, 48);
  const cloudsMat = new THREE.MeshStandardMaterial({
    map: textures.earthClouds,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    roughness: 0.9,
  });
  const cloudsMesh = new THREE.Mesh(cloudsGeom, cloudsMat);
  cloudsMesh.rotation.z = 0.22;
  earthGroup.add(cloudsMesh);

  const earthAtmo = createBodyAtmosphere(BODY_ANCHORS.earth.radius, '#4fa8ff', 0.95);
  earthGroup.add(earthAtmo);

  // Subtle orbital plot ring around Earth (Earthrise Row)
  const earthOrbitGeom = new THREE.TorusGeometry(BODY_ANCHORS.earth.radius * 1.48, 0.012, 12, 128);
  const earthOrbitMat = new THREE.MeshBasicMaterial({
    color: '#5ea8ff',
    transparent: true,
    opacity: 0.34,
  });
  const earthOrbitRing = new THREE.Mesh(earthOrbitGeom, earthOrbitMat);
  earthOrbitRing.rotation.x = Math.PI / 2 - 0.18;
  earthGroup.add(earthOrbitRing);
  group.add(earthGroup);

  disposables.push(
    earthGeom,
    earthMat,
    cloudsGeom,
    cloudsMat,
    earthAtmo.geometry,
    earthAtmo.material as THREE.Material,
    earthOrbitGeom,
    earthOrbitMat
  );

  // 2. MOON
  const moonGroup = new THREE.Group();
  moonGroup.position.copy(BODY_ANCHORS.moon.pos);

  const moonGeom = new THREE.SphereGeometry(BODY_ANCHORS.moon.radius, 48, 36);
  const moonMat = new THREE.MeshStandardMaterial({
    map: textures.moon,
    roughness: 0.92,
    metalness: 0.02,
  });
  const moonMesh = new THREE.Mesh(moonGeom, moonMat);
  moonGroup.add(moonMesh);

  const moonAtmo = createBodyAtmosphere(BODY_ANCHORS.moon.radius, '#c8d6f0', 0.32);
  moonGroup.add(moonAtmo);
  group.add(moonGroup);

  disposables.push(
    moonGeom,
    moonMat,
    moonAtmo.geometry,
    moonAtmo.material as THREE.Material
  );

  // 3. SATURN
  const saturnGroup = new THREE.Group();
  saturnGroup.position.copy(BODY_ANCHORS.saturn.pos);
  saturnGroup.rotation.z = 0.42;

  const saturnGeom = new THREE.SphereGeometry(BODY_ANCHORS.saturn.radius, 64, 48);
  const saturnMat = new THREE.MeshStandardMaterial({
    map: textures.saturn,
    roughness: 0.78,
    metalness: 0.04,
  });
  const saturnMesh = new THREE.Mesh(saturnGeom, saturnMat);
  saturnGroup.add(saturnMesh);

  const saturnAtmo = createBodyAtmosphere(BODY_ANCHORS.saturn.radius, '#f2cc8f', 0.55);
  saturnGroup.add(saturnAtmo);

  const saturnRing = createSaturnRingMesh(
    3.7,
    7.4,
    BODY_ANCHORS.saturn.pos,
    BODY_ANCHORS.saturn.radius
  );
  saturnGroup.add(saturnRing);
  group.add(saturnGroup);

  disposables.push(
    saturnGeom,
    saturnMat,
    saturnAtmo.geometry,
    saturnAtmo.material as THREE.Material,
    saturnRing.geometry,
    saturnRing.material
  );

  // 4. MARS
  const marsGroup = new THREE.Group();
  marsGroup.position.copy(BODY_ANCHORS.mars.pos);

  const marsGeom = new THREE.SphereGeometry(BODY_ANCHORS.mars.radius, 48, 36);
  const marsMat = new THREE.MeshStandardMaterial({
    map: textures.mars,
    roughness: 0.88,
    metalness: 0.04,
  });
  const marsMesh = new THREE.Mesh(marsGeom, marsMat);
  marsGroup.add(marsMesh);

  const marsAtmo = createBodyAtmosphere(BODY_ANCHORS.mars.radius, '#e87a4a', 0.6);
  marsGroup.add(marsAtmo);
  group.add(marsGroup);

  disposables.push(
    marsGeom,
    marsMat,
    marsAtmo.geometry,
    marsAtmo.material as THREE.Material
  );

  // 5. FRONTIER (Ethereal Nebula Halo Cluster)
  const frontierGroup = new THREE.Group();
  frontierGroup.position.copy(BODY_ANCHORS.frontier.pos);

  const nebulaColors = ['#b689ff', '#5ce0b8', '#7c62ff', '#f4b8a8'];
  const nebulaSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.starSprite,
      color: nebulaColors[i % nebulaColors.length],
      transparent: true,
      opacity: i === 0 ? 0.34 : 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const angle = (i / 6) * Math.PI * 2;
    const spread = i === 0 ? 0 : 1.15;
    sprite.position.set(
      Math.cos(angle) * spread,
      Math.sin(angle * 1.5) * 0.65,
      Math.sin(angle) * spread * 0.6
    );
    const scale = i === 0 ? 6.5 : 4.2 + (i % 3) * 1.1;
    sprite.scale.set(scale, scale * 0.72, 1);
    frontierGroup.add(sprite);
    nebulaSprites.push(sprite);
    disposables.push(mat);
  }

  // Subtle frontier beacon ring
  const frontierRingGeom = new THREE.TorusGeometry(2.1, 0.014, 12, 96);
  const frontierRingMat = new THREE.MeshBasicMaterial({
    color: '#b689ff',
    transparent: true,
    opacity: 0.25,
  });
  const frontierRing = new THREE.Mesh(frontierRingGeom, frontierRingMat);
  frontierRing.rotation.x = Math.PI / 2.4;
  frontierGroup.add(frontierRing);
  group.add(frontierGroup);

  disposables.push(frontierRingGeom, frontierRingMat);

  return {
    group,
    bodyGroups: {
      earth: earthGroup,
      moon: moonGroup,
      saturn: saturnGroup,
      mars: marsGroup,
      frontier: frontierGroup,
    },
    update: (elapsed: number, dt: number) => {
      earthMesh.rotation.y += dt * 0.032;
      cloudsMesh.rotation.y += dt * 0.044;
      moonMesh.rotation.y += dt * 0.018;
      saturnMesh.rotation.y += dt * 0.04;
      marsMesh.rotation.y += dt * 0.028;
      frontierRing.rotation.z = elapsed * 0.08;
      for (let i = 0; i < nebulaSprites.length; i++) {
        const sprite = nebulaSprites[i]!;
        const baseOpacity = i === 0 ? 0.34 : 0.18;
        sprite.material.opacity = baseOpacity * (0.85 + 0.15 * Math.sin(elapsed * 0.7 + i * 1.4));
      }
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Sunlit Curved Planet Backdrop for Floating-Origin Monument Stage
// ---------------------------------------------------------------------------
export interface StageBackdropHandle {
  group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function createStageBackdrop(
  bodyId: BodyId,
  textures: PlanetTextures
): StageBackdropHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  if (bodyId === 'frontier') {
    const colors = ['#b689ff', '#5ce0b8', '#9f7aea'];
    const sprites: THREE.Sprite[] = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.starSprite,
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.24 - i * 0.03,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set((i - 1.5) * 3.8, -1.2 + (i % 2) * 1.6, -15 - i * 1.5);
      const s = 14 - i * 1.8;
      sprite.scale.set(s, s * 0.75, 1);
      group.add(sprite);
      sprites.push(sprite);
      disposables.push(mat);
    }
    return {
      group,
      update: (elapsed: number) => {
        for (let i = 0; i < sprites.length; i++) {
          sprites[i]!.material.opacity =
            (0.22 - i * 0.03) * (0.88 + 0.12 * Math.sin(elapsed * 0.5 + i));
        }
      },
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }

  const radius = bodyId === 'saturn' ? 9.5 : bodyId === 'moon' ? 8.2 : 10.5;
  const centerPos =
    bodyId === 'saturn'
      ? new THREE.Vector3(-4.2, -7.8, -18.5)
      : new THREE.Vector3(-2.6, -9.2, -14.2);

  const planetGroup = new THREE.Group();
  planetGroup.position.copy(centerPos);
  if (bodyId === 'saturn') {
    planetGroup.rotation.z = 0.36;
  }

  const map =
    bodyId === 'earth'
      ? textures.earth
      : bodyId === 'moon'
        ? textures.moon
        : bodyId === 'mars'
          ? textures.mars
          : textures.saturn;

  const sphereGeom = new THREE.SphereGeometry(radius, 72, 54);
  const sphereMat = new THREE.MeshStandardMaterial({
    map,
    roughness: bodyId === 'earth' ? 0.72 : 0.88,
    metalness: 0.04,
  });
  const planetMesh = new THREE.Mesh(sphereGeom, sphereMat);
  planetGroup.add(planetMesh);
  disposables.push(sphereGeom, sphereMat);

  let cloudsMesh: THREE.Mesh | null = null;
  if (bodyId === 'earth') {
    const cloudGeom = new THREE.SphereGeometry(radius * 1.012, 72, 54);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: textures.earthClouds,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      roughness: 0.9,
    });
    cloudsMesh = new THREE.Mesh(cloudGeom, cloudMat);
    planetGroup.add(cloudsMesh);
    disposables.push(cloudGeom, cloudMat);
  }

  const atmoColor =
    bodyId === 'earth'
      ? '#4fa8ff'
      : bodyId === 'moon'
        ? '#cbd5e1'
        : bodyId === 'mars'
          ? '#e87a4a'
          : '#f2cc8f';
  const atmoIntensity = bodyId === 'earth' ? 1.05 : bodyId === 'moon' ? 0.35 : 0.65;
  const atmo = createBodyAtmosphere(radius, atmoColor, atmoIntensity);
  planetGroup.add(atmo);
  disposables.push(atmo.geometry, atmo.material as THREE.Material);

  if (bodyId === 'saturn') {
    const ring = createSaturnRingMesh(radius * 1.32, radius * 2.58, centerPos, radius);
    planetGroup.add(ring);
    disposables.push(ring.geometry, ring.material);
  }

  group.add(planetGroup);

  return {
    group,
    update: (_elapsed: number, dt: number) => {
      planetMesh.rotation.y += dt * 0.012;
      if (cloudsMesh) {
        cloudsMesh.rotation.y += dt * 0.017;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
