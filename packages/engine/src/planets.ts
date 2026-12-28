import * as THREE from 'three';
import type { BodyId } from '@spacetown/shared';
import {
  createEarthCloudsTexture,
  createEarthDayNightTextures,
  createIceGiantTexture,
  createJupiterTexture,
  createMarsTexture,
  createMercuryTexture,
  createMoonTexture,
  createSaturnTexture,
  createSolarCoronaTexture,
  createStarSpriteTexture,
  createVenusTexture,
} from './textures';

export interface BodyAnchor {
  pos: THREE.Vector3;
  radius: number;
  cameraOffset: THREE.Vector3;
}

export const SUN_POS = new THREE.Vector3(0, 0, 0);

// Default studio-stage sun direction (for floating-origin monument & backdrop lighting)
export const SUN_DIRECTION = new THREE.Vector3(0.78, 0.36, 0.51).normalize();

export const SOLAR_OVERVIEW_VIEW = {
  pos: new THREE.Vector3(-14, 62, 128),
  target: new THREE.Vector3(0, 0, 0),
};

// Heliocentric anchors around the Sun at (0, 0, 0)
export const BODY_ANCHORS: Record<BodyId, BodyAnchor> = {
  earth: {
    pos: new THREE.Vector3(19.6, 0, 12.0), // orbit r ≈ 23.0
    radius: 2.2,
    cameraOffset: new THREE.Vector3(3.8, 1.8, 6.2),
  },
  moon: {
    pos: new THREE.Vector3(24.6, 0.85, 9.0), // near Earth, r_orbit ≈ 5.8
    radius: 0.72,
    cameraOffset: new THREE.Vector3(1.35, 0.65, 2.55),
  },
  mars: {
    pos: new THREE.Vector3(-13.8, -0.4, -27.7), // orbit r ≈ 31.0
    radius: 1.35,
    cameraOffset: new THREE.Vector3(2.3, 1.1, 4.3),
  },
  saturn: {
    pos: new THREE.Vector3(-33.4, 1.2, 51.0), // orbit r ≈ 61.0
    radius: 2.75,
    cameraOffset: new THREE.Vector3(5.8, 3.6, 11.4),
  },
  frontier: {
    pos: new THREE.Vector3(0, 22.0, -76.0), // outer sanctuary overlooking solar system & Milky Way
    radius: 2.0,
    cameraOffset: new THREE.Vector3(0, 2.2, 9.2),
  },
};

export interface PlanetTextures {
  earth: THREE.CanvasTexture;
  earthNight: THREE.CanvasTexture;
  earthSpecular: THREE.CanvasTexture;
  earthClouds: THREE.CanvasTexture;
  moon: THREE.CanvasTexture;
  mars: THREE.CanvasTexture;
  saturn: THREE.CanvasTexture;
  mercury: THREE.CanvasTexture;
  venus: THREE.CanvasTexture;
  jupiter: THREE.CanvasTexture;
  uranus: THREE.CanvasTexture;
  neptune: THREE.CanvasTexture;
  solarCorona: THREE.CanvasTexture;
  starSprite: THREE.CanvasTexture;
}

export function createPlanetTextures(): PlanetTextures {
  const earthSet = createEarthDayNightTextures();
  return {
    earth: earthSet.day,
    earthNight: earthSet.night,
    earthSpecular: earthSet.specular,
    earthClouds: createEarthCloudsTexture(),
    moon: createMoonTexture(),
    mars: createMarsTexture(),
    saturn: createSaturnTexture(),
    mercury: createMercuryTexture(),
    venus: createVenusTexture(),
    jupiter: createJupiterTexture(),
    uranus: createIceGiantTexture('#8dd8e8', '#b8edf5'),
    neptune: createIceGiantTexture('#2e58c7', '#5582e8'),
    solarCorona: createSolarCoronaTexture(),
    starSprite: createStarSpriteTexture(),
  };
}

export function disposePlanetTextures(textures: PlanetTextures): void {
  textures.earth.dispose();
  textures.earthNight.dispose();
  textures.earthSpecular.dispose();
  textures.earthClouds.dispose();
  textures.moon.dispose();
  textures.mars.dispose();
  textures.saturn.dispose();
  textures.mercury.dispose();
  textures.venus.dispose();
  textures.jupiter.dispose();
  textures.uranus.dispose();
  textures.neptune.dispose();
  textures.solarCorona.dispose();
  textures.starSprite.dispose();
}

// ---------------------------------------------------------------------------
// Shared tilted galactic frame (58 deg inclination from ecliptic)
// ---------------------------------------------------------------------------
const GALAXY_TILT_RAD = (58 * Math.PI) / 180;
const GALAXY_COS = Math.cos(GALAXY_TILT_RAD);
const GALAXY_SIN = Math.sin(GALAXY_TILT_RAD);

// ---------------------------------------------------------------------------
// Milky Way Galactic Sky Dome (Custom GLSL ShaderMaterial)
// ---------------------------------------------------------------------------
export interface MilkyWayDomeHandle {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  dispose: () => void;
}

export function createMilkyWayDome(): MilkyWayDomeHandle {
  const geom = new THREE.SphereGeometry(290, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTiltCos: { value: GALAXY_COS },
      uTiltSin: { value: GALAXY_SIN },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTiltCos;
      uniform float uTiltSin;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float vnoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);

        float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);

        float nxy0 = mix(nx00, nx10, f.y);
        float nxy1 = mix(nx01, nx11, f.y);
        return mix(nxy0, nxy1, f.z);
      }

      float fbm(vec3 p) {
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          sum += amp * vnoise(p);
          p *= 2.07;
          amp *= 0.5;
        }
        return sum;
      }

      void main() {
        vec3 d = normalize(vDir);

        // Rotate into tilted galactic plane (rotate around Z/X)
        float gx = d.x;
        float gy = d.y * uTiltCos - d.z * uTiltSin;
        float gz = d.y * uTiltSin + d.z * uTiltCos;
        vec3 gd = normalize(vec3(gx, gy, gz));

        float galLat = abs(gd.y);
        float galCore = pow(max(0.0, dot(normalize(vec2(gd.x, gd.z)), normalize(vec2(-0.45, -0.89)))), 2.5);

        float n1 = fbm(gd * 4.2 + vec3(1.4, -2.1, 0.7));
        float n2 = fbm(gd * 9.5 + vec3(n1 * 0.9));
        float dust = fbm(gd * 7.2 + vec3(4.2, 1.1, -3.5));

        // Base deep void sky
        vec3 col = vec3(0.008, 0.012, 0.028);

        // Broad indigo outer halo
        float outerBand = exp(-pow(galLat / 0.34, 2.0));
        col += vec3(0.045, 0.068, 0.14) * outerBand * (0.55 + 0.75 * n1);

        // Luminous inner Milky Way star cloud band
        float innerBand = exp(-pow(galLat / 0.13, 2.0));
        vec3 bandCol = mix(vec3(0.18, 0.24, 0.38), vec3(0.38, 0.30, 0.22), galCore * 0.72 + n2 * 0.28);
        col += bandCol * innerBand * (0.45 + 0.9 * n2) * (0.68 + 0.65 * galCore);

        // Dark molecular dust rift lanes along the galactic equator
        float riftMask = exp(-pow(galLat / 0.062, 2.0)) * smoothstep(0.40, 0.74, dust);
        col *= 1.0 - riftMask * 0.68;

        // Delicate cyan / rose nebula hints tucked in galactic arms
        float cyanPatch = outerBand * smoothstep(0.56, 0.84, n1) * (1.0 - galCore * 0.5);
        float rosePatch = innerBand * smoothstep(0.58, 0.86, dust) * galCore;
        col += vec3(0.04, 0.14, 0.20) * cyanPatch * 0.45;
        col += vec3(0.22, 0.08, 0.14) * rosePatch * 0.38;

        // Gentle warm bulge at the galactic center
        float bulge = exp(-pow(galLat / 0.16, 2.0)) * pow(galCore, 1.4);
        col += vec3(0.26, 0.20, 0.14) * bulge * (0.6 + 0.4 * n1) * 0.58;

        // Keep restrained so planets, city lights, and beacons pop cleanly
        gl_FragColor = vec4(clamp(col, 0.0, 0.42), 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    dispose: () => {
      geom.dispose();
      mat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Realistic Day/Night Earth ShaderMaterial with City Lights & Ocean Glint
// ---------------------------------------------------------------------------
export function createEarthShaderMaterial(
  textures: PlanetTextures,
  sunDir: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: textures.earth },
      uNightMap: { value: textures.earthNight },
      uSpecMap: { value: textures.earthSpecular },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uSpecMap;
      uniform vec3 uSunDir;

      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = normalize(vNormalWorld);
        vec3 s = normalize(uSunDir);
        vec3 v = normalize(cameraPosition - vWorldPos);

        vec3 dayCol = texture2D(uDayMap, vUv).rgb;
        vec3 nightCol = texture2D(uNightMap, vUv).rgb;
        float specMask = texture2D(uSpecMap, vUv).r;

        float ndotl = dot(n, s);

        // Day illumination with soft civil twilight rolloff
        float dayFactor = smoothstep(-0.12, 0.22, ndotl);
        float diffuse = mix(0.05, 1.12, smoothstep(-0.08, 0.85, ndotl));
        vec3 color = dayCol * diffuse;

        // Blinn-Phong solar specular glint across oceans
        vec3 halfVec = normalize(s + v);
        float spec = pow(max(0.0, dot(n, halfVec)), 44.0) * specMask * smoothstep(0.0, 0.25, ndotl);
        color += vec3(1.0, 0.94, 0.84) * spec * 0.58;

        // Warm sunset band right along the day/night terminator
        float terminator = exp(-pow((ndotl + 0.02) / 0.11, 2.0));
        color += vec3(0.95, 0.48, 0.22) * terminator * 0.22;

        // Golden-amber city lights glowing across the dark hemisphere
        float nightFactor = smoothstep(0.08, -0.22, ndotl);
        color += nightCol * vec3(1.18, 0.96, 0.72) * nightFactor * 1.45;

        // Subtle cool Rayleigh rim scatter on sunlit limb
        float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.2);
        color += vec3(0.28, 0.62, 1.0) * fresnel * mix(0.14, 0.58, dayFactor);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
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

        float limbLimit = sqrt(max(0.01, 1.0 - uRatio * uRatio));
        float rim = clamp(-dot(n, v) / limbLimit, 0.0, 1.0);
        float glow = pow(rim, 2.4);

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
// Blazing Sun with Animated GLSL Plasma Photosphere & Dual Corona Sprites
// ---------------------------------------------------------------------------
interface SunHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function createSunObject(coronaTexture: THREE.Texture): SunHandle {
  const group = new THREE.Group();
  group.position.copy(SUN_POS);

  const geom = new THREE.SphereGeometry(5.4, 64, 48);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vObjPos;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i);
        float n100 = hash31(i + vec3(1,0,0));
        float n010 = hash31(i + vec3(0,1,0));
        float n110 = hash31(i + vec3(1,1,0));
        float n001 = hash31(i + vec3(0,0,1));
        float n101 = hash31(i + vec3(1,0,1));
        float n011 = hash31(i + vec3(0,1,1));
        float n111 = hash31(i + vec3(1,1,1));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.1;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = vObjPos * 4.4;
        float flow1 = fbm(p + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.06));
        float flow2 = fbm(p * 1.9 + vec3(flow1 * 1.3 - uTime * 0.07, uTime * 0.09, 0.0));
        float plasma = clamp(flow1 * 0.45 + flow2 * 0.55, 0.0, 1.0);

        // Realistic limb darkening toward glowing orange edge
        float limb = clamp(abs(vNormalView.z), 0.0, 1.0);
        float coreWeight = pow(limb, 0.55);

        vec3 darkOrange = vec3(0.95, 0.34, 0.05);
        vec3 golden = vec3(1.0, 0.78, 0.28);
        vec3 blazingWhite = vec3(1.0, 0.97, 0.88);

        vec3 col = mix(darkOrange, golden, smoothstep(0.18, 0.72, plasma * 0.85 + coreWeight * 0.35));
        col = mix(col, blazingWhite, smoothstep(0.62, 1.0, plasma * 0.5 + coreWeight * 0.65));

        gl_FragColor = vec4(col * 1.35, 1.0);
      }
    `,
    toneMapped: false,
  });

  const sunMesh = new THREE.Mesh(geom, mat);
  group.add(sunMesh);

  const haloMat1 = new THREE.SpriteMaterial({
    map: coronaTexture,
    color: '#ffd285',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo1 = new THREE.Sprite(haloMat1);
  halo1.scale.set(24, 24, 1);
  group.add(halo1);

  const haloMat2 = new THREE.SpriteMaterial({
    map: coronaTexture,
    color: '#ffebd1',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo2 = new THREE.Sprite(haloMat2);
  halo2.scale.set(42, 16, 1);
  group.add(halo2);

  return {
    group,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
      const pulse = 1 + 0.025 * Math.sin(elapsed * 1.6);
      halo1.scale.set(24 * pulse, 24 * pulse, 1);
      halo2.scale.set(42 * pulse, 16 * (0.96 + 0.04 * Math.sin(elapsed * 0.9)), 1);
    },
    dispose: () => {
      geom.dispose();
      mat.dispose();
      haloMat1.dispose();
      haloMat2.dispose();
    },
  };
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

        float ringlets =
          0.55 +
          0.22 * sin(t * 140.0) +
          0.14 * sin(t * 310.0 + 1.3) +
          0.09 * sin(t * 620.0 + 0.5);

        float cRing = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.16, 0.20, t)) * 0.24;
        float bRing = smoothstep(0.18, 0.22, t) * (1.0 - smoothstep(0.555, 0.58, t)) * 0.92;
        float cassini = 1.0 - smoothstep(0.565, 0.585, t) * (1.0 - smoothstep(0.635, 0.655, t)) * 0.94;
        float aRing = smoothstep(0.635, 0.66, t) * (1.0 - smoothstep(0.91, 0.94, t)) * 0.66;
        float encke = 1.0 - exp(-pow((t - 0.855) / 0.009, 2.0)) * 0.85;
        float fRing = exp(-pow((t - 0.975) / 0.008, 2.0)) * 0.34;

        float density = (cRing + bRing + aRing * encke + fRing) * cassini;
        float alpha = clamp(density * (0.72 + 0.34 * ringlets), 0.0, 0.95);
        if (alpha < 0.01) discard;

        vec3 innerCol = vec3(0.58, 0.52, 0.45);
        vec3 bCol = vec3(0.95, 0.87, 0.72);
        vec3 aCol = vec3(0.84, 0.78, 0.68);

        vec3 baseColor = mix(innerCol, bCol, smoothstep(0.14, 0.35, t));
        baseColor = mix(baseColor, aCol, smoothstep(0.58, 0.72, t));
        baseColor *= 0.84 + 0.24 * ringlets;

        // Analytical planet shadow cone cast away from the Sun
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
// Deep Starfield (5500 stars biased ~45% toward the Milky Way galactic band)
// ---------------------------------------------------------------------------
export interface StarfieldHandle {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createDeepStarfield(
  starSprite: THREE.Texture,
  count = 5500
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
    const inBand = i < Math.floor(count * 0.45);
    const radius = 130 + rand() * 125;
    let x = 0;
    let y = 0;
    let z = 0;

    if (inBand) {
      // Sample tightly around galactic equator then inverse-tilt into world frame
      const theta = rand() * Math.PI * 2;
      const gLat = ((rand() + rand() + rand()) / 3 - 0.5) * 0.52;
      const cosLat = Math.cos(gLat);
      const gx = radius * cosLat * Math.cos(theta);
      const gy = radius * Math.sin(gLat);
      const gz = radius * cosLat * Math.sin(theta);

      // Inverse of Milky Way tilt rotation
      x = gx;
      y = gy * GALAXY_COS + gz * GALAXY_SIN;
      z = -gy * GALAXY_SIN + gz * GALAXY_COS;
    } else {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const cosPhi = v * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      x = radius * sinPhi * Math.cos(theta);
      y = radius * cosPhi;
      z = radius * sinPhi * Math.sin(theta);
    }

    const i3 = i * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    const col = palette[Math.floor(rand() * palette.length)]!;
    const brightness = inBand ? 0.6 + rand() * 0.4 : 0.48 + rand() * 0.52;
    colors[i3] = col.r * brightness;
    colors[i3 + 1] = col.g * brightness;
    colors[i3 + 2] = col.b * brightness;

    const isHero = rand() > 0.95;
    sizes[i] = isHero ? 2.1 + rand() * 1.4 : 0.75 + rand() * 1.05;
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
        gl_PointSize = clamp(aSize * uPixelRatio * (220.0 / max(1.0, -mvPosition.z)), 1.2, 5.2);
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
// Hairline Orbital Track Helper
// ---------------------------------------------------------------------------
function createOrbitLoop(radius: number, opacity: number, colorHex = '#dce6ff'): THREE.LineLoop {
  const segments = 160;
  const pts = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts[i * 3] = Math.cos(a) * radius;
    pts[i * 3 + 1] = 0;
    pts[i * 3 + 2] = Math.sin(a) * radius;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineLoop(geom, mat);
}

// ---------------------------------------------------------------------------
// Macro Heliocentric Solar System Builder
// ---------------------------------------------------------------------------
export interface SolarSystemHandle {
  group: THREE.Group;
  bodyGroups: Record<BodyId, THREE.Group>;
  planetHitTargets: THREE.Mesh[];
  orbitPickTargets: Record<BodyId, THREE.Mesh>;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function createSolarSystem(textures: PlanetTextures): SolarSystemHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const planetHitTargets: THREE.Mesh[] = [];

  const sunDirFor = (bodyId: BodyId): THREE.Vector3 =>
    new THREE.Vector3().subVectors(SUN_POS, BODY_ANCHORS[bodyId].pos).normalize();

  const addHitTarget = (bodyGroup: THREE.Group, bodyId: BodyId, hitRadius: number): void => {
    const hitGeom = new THREE.SphereGeometry(hitRadius, 14, 10);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitMesh = new THREE.Mesh(hitGeom, hitMat);
    hitMesh.userData.bodyId = bodyId;
    bodyGroup.add(hitMesh);
    planetHitTargets.push(hitMesh);
    disposables.push(hitGeom, hitMat);
  };

  // 0. THE SUN (origin)
  const sun = createSunObject(textures.solarCorona);
  group.add(sun.group);

  // Orbital tracks centered at Sun
  const orbitalTracks: Array<{ r: number; opacity: number; color?: string }> = [
    { r: 11.5, opacity: 0.13 }, // Mercury
    { r: 16.5, opacity: 0.13 }, // Venus
    { r: Math.hypot(BODY_ANCHORS.earth.pos.x, BODY_ANCHORS.earth.pos.z), opacity: 0.24, color: '#78b8ff' }, // Earth
    { r: Math.hypot(BODY_ANCHORS.mars.pos.x, BODY_ANCHORS.mars.pos.z), opacity: 0.22, color: '#e8906e' }, // Mars
    { r: 46.5, opacity: 0.13 }, // Jupiter
    { r: Math.hypot(BODY_ANCHORS.saturn.pos.x, BODY_ANCHORS.saturn.pos.z), opacity: 0.24, color: '#f5cf86' }, // Saturn
    { r: 74.0, opacity: 0.12 }, // Uranus
    { r: 86.0, opacity: 0.12 }, // Neptune
  ];
  for (const t of orbitalTracks) {
    const loop = createOrbitLoop(t.r, t.opacity, t.color);
    group.add(loop);
    disposables.push(loop.geometry, loop.material as THREE.Material);
  }

  // Asteroid Belt between Mars & Jupiter (r = 35.5..39.5)
  const asteroidCount = 1400;
  const astPos = new Float32Array(asteroidCount * 3);
  const astColors = new Float32Array(asteroidCount * 3);
  let astSeed = 991177;
  const astRand = () => {
    astSeed = (Math.imul(astSeed, 1664525) + 1013904223) >>> 0;
    return astSeed / 4294967296;
  };
  for (let i = 0; i < asteroidCount; i++) {
    const r = 35.5 + astRand() * 4.0;
    const angle = astRand() * Math.PI * 2;
    const i3 = i * 3;
    astPos[i3] = Math.cos(angle) * r;
    astPos[i3 + 1] = (astRand() - 0.5) * 1.8;
    astPos[i3 + 2] = Math.sin(angle) * r;
    const shade = 0.46 + astRand() * 0.36;
    astColors[i3] = shade * 1.05;
    astColors[i3 + 1] = shade * 0.96;
    astColors[i3 + 2] = shade * 0.86;
  }
  const astGeom = new THREE.BufferGeometry();
  astGeom.setAttribute('position', new THREE.BufferAttribute(astPos, 3));
  astGeom.setAttribute('color', new THREE.BufferAttribute(astColors, 3));
  const astMat = new THREE.PointsMaterial({
    size: 0.28,
    vertexColors: true,
    transparent: true,
    opacity: 0.55,
    map: textures.starSprite,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const asteroidBelt = new THREE.Points(astGeom, astMat);
  group.add(asteroidBelt);
  disposables.push(astGeom, astMat);

  // Scenic Non-Claimable Planets
  const scenicMeshes: Array<{ mesh: THREE.Mesh; speed: number }> = [];
  const addScenicPlanet = (
    radius: number,
    orbitR: number,
    angle: number,
    tex: THREE.CanvasTexture,
    roughness: number,
    speed: number,
    atmoHex?: string,
    atmoIntensity?: number,
    tiltZ = 0
  ): THREE.Group => {
    const pGroup = new THREE.Group();
    const px = Math.cos(angle) * orbitR;
    const pz = Math.sin(angle) * orbitR;
    pGroup.position.set(px, 0, pz);
    pGroup.rotation.z = tiltZ;

    const pGeom = new THREE.SphereGeometry(radius, 40, 28);
    const pMat = new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0.04 });
    const mesh = new THREE.Mesh(pGeom, pMat);
    pGroup.add(mesh);
    scenicMeshes.push({ mesh, speed });
    disposables.push(pGeom, pMat);

    if (atmoHex) {
      const sd = new THREE.Vector3(-px, 0, -pz).normalize();
      const atmo = createBodyAtmosphere(radius, atmoHex, atmoIntensity ?? 0.5, sd);
      pGroup.add(atmo);
      disposables.push(atmo.geometry, atmo.material as THREE.Material);
    }

    group.add(pGroup);
    return pGroup;
  };

  addScenicPlanet(0.55, 11.5, 0.9, textures.mercury, 0.94, 0.02);
  addScenicPlanet(0.95, 16.5, 2.65, textures.venus, 0.82, 0.015, '#f2d39c', 0.52);
  addScenicPlanet(3.3, 46.5, 5.35, textures.jupiter, 0.78, 0.055, '#e8be8c', 0.35, 0.05);
  const uranusGroup = addScenicPlanet(1.65, 74.0, 3.6, textures.uranus, 0.75, 0.03, '#9fe8f5', 0.45, 0.98);
  const uRingGeom = new THREE.RingGeometry(2.15, 2.65, 64);
  const uRingMat = new THREE.MeshBasicMaterial({
    color: '#c2f0f7',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const uRing = new THREE.Mesh(uRingGeom, uRingMat);
  uRing.rotation.x = -Math.PI / 2;
  uranusGroup.add(uRing);
  disposables.push(uRingGeom, uRingMat);
  addScenicPlanet(1.6, 86.0, 0.35, textures.neptune, 0.75, 0.035, '#4b7fff', 0.58, 0.48);

  // ---------------------------------------------------------------------------
  // Claimable Worlds
  // ---------------------------------------------------------------------------

  // 1. EARTH (with realistic day/night city lights & ocean specular glint)
  const earthGroup = new THREE.Group();
  earthGroup.position.copy(BODY_ANCHORS.earth.pos);
  const earthSunDir = sunDirFor('earth');

  const earthGeom = new THREE.SphereGeometry(BODY_ANCHORS.earth.radius, 64, 48);
  const earthMat = createEarthShaderMaterial(textures, earthSunDir);
  const earthMesh = new THREE.Mesh(earthGeom, earthMat);
  earthMesh.rotation.z = 0.22;
  earthMesh.rotation.y = 0.8; // Show India/Eurasia/Africa nicely
  earthGroup.add(earthMesh);

  const cloudsGeom = new THREE.SphereGeometry(BODY_ANCHORS.earth.radius * 1.018, 64, 48);
  const cloudsMat = new THREE.MeshStandardMaterial({
    map: textures.earthClouds,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    roughness: 0.92,
  });
  const cloudsMesh = new THREE.Mesh(cloudsGeom, cloudsMat);
  cloudsMesh.rotation.z = 0.22;
  earthGroup.add(cloudsMesh);

  const earthAtmo = createBodyAtmosphere(BODY_ANCHORS.earth.radius, '#4fa8ff', 0.95, earthSunDir);
  earthGroup.add(earthAtmo);

  // Subtle Earthrise Row orbital band
  const earthOrbitGeom = new THREE.TorusGeometry(BODY_ANCHORS.earth.radius * 1.5, 0.012, 12, 128);
  const earthOrbitMat = new THREE.MeshBasicMaterial({
    color: '#5ea8ff',
    transparent: true,
    opacity: 0.32,
  });
  const earthOrbitRing = new THREE.Mesh(earthOrbitGeom, earthOrbitMat);
  earthOrbitRing.rotation.x = Math.PI / 2 - 0.18;
  earthGroup.add(earthOrbitRing);

  // Delicate lunar orbit track centered on Earth
  const lunarDist = BODY_ANCHORS.moon.pos.distanceTo(BODY_ANCHORS.earth.pos);
  const lunarTrack = createOrbitLoop(lunarDist, 0.18, '#d8e2f0');
  lunarTrack.rotation.z = 0.14;
  earthGroup.add(lunarTrack);

  addHitTarget(earthGroup, 'earth', 3.9);
  const earthPickGeom = new THREE.SphereGeometry(3.32, 32, 24);
  const earthPickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const earthPickMesh = new THREE.Mesh(earthPickGeom, earthPickMat);
  earthGroup.add(earthPickMesh);
  group.add(earthGroup);

  disposables.push(
    earthGeom, earthMat, cloudsGeom, cloudsMat,
    earthAtmo.geometry, earthAtmo.material as THREE.Material,
    earthOrbitGeom, earthOrbitMat,
    lunarTrack.geometry, lunarTrack.material as THREE.Material,
    earthPickGeom, earthPickMat
  );

  // 2. MOON
  const moonGroup = new THREE.Group();
  moonGroup.position.copy(BODY_ANCHORS.moon.pos);
  const moonSunDir = sunDirFor('moon');

  const moonGeom = new THREE.SphereGeometry(BODY_ANCHORS.moon.radius, 48, 36);
  const moonMat = new THREE.MeshStandardMaterial({
    map: textures.moon,
    roughness: 0.92,
    metalness: 0.02,
  });
  const moonMesh = new THREE.Mesh(moonGeom, moonMat);
  moonGroup.add(moonMesh);

  const moonAtmo = createBodyAtmosphere(BODY_ANCHORS.moon.radius, '#c8d6f0', 0.28, moonSunDir);
  moonGroup.add(moonAtmo);

  addHitTarget(moonGroup, 'moon', 2.0);
  const moonPickGeom = new THREE.SphereGeometry(1.48, 28, 20);
  const moonPickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const moonPickMesh = new THREE.Mesh(moonPickGeom, moonPickMat);
  moonGroup.add(moonPickMesh);
  group.add(moonGroup);

  disposables.push(moonGeom, moonMat, moonAtmo.geometry, moonAtmo.material as THREE.Material, moonPickGeom, moonPickMat);

  // 3. SATURN
  const saturnGroup = new THREE.Group();
  saturnGroup.position.copy(BODY_ANCHORS.saturn.pos);
  saturnGroup.rotation.z = 0.42;
  const saturnSunDir = sunDirFor('saturn');

  const saturnGeom = new THREE.SphereGeometry(BODY_ANCHORS.saturn.radius, 64, 48);
  const saturnMat = new THREE.MeshStandardMaterial({
    map: textures.saturn,
    roughness: 0.78,
    metalness: 0.04,
  });
  const saturnMesh = new THREE.Mesh(saturnGeom, saturnMat);
  saturnGroup.add(saturnMesh);

  const saturnAtmo = createBodyAtmosphere(BODY_ANCHORS.saturn.radius, '#f2cc8f', 0.55, saturnSunDir);
  saturnGroup.add(saturnAtmo);

  const saturnRing = createSaturnRingMesh(
    3.65,
    7.35,
    BODY_ANCHORS.saturn.pos,
    BODY_ANCHORS.saturn.radius,
    saturnSunDir
  );
  saturnGroup.add(saturnRing);

  addHitTarget(saturnGroup, 'saturn', 7.5);
  const saturnPickGeom = new THREE.RingGeometry(4.85, 7.35, 64);
  const saturnPickMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const saturnPickMesh = new THREE.Mesh(saturnPickGeom, saturnPickMat);
  saturnPickMesh.rotation.x = -Math.PI / 2;
  saturnGroup.add(saturnPickMesh);
  group.add(saturnGroup);

  disposables.push(
    saturnGeom, saturnMat,
    saturnAtmo.geometry, saturnAtmo.material as THREE.Material,
    saturnRing.geometry, saturnRing.material,
    saturnPickGeom, saturnPickMat
  );

  // 4. MARS
  const marsGroup = new THREE.Group();
  marsGroup.position.copy(BODY_ANCHORS.mars.pos);
  const marsSunDir = sunDirFor('mars');

  const marsGeom = new THREE.SphereGeometry(BODY_ANCHORS.mars.radius, 48, 36);
  const marsMat = new THREE.MeshStandardMaterial({
    map: textures.mars,
    roughness: 0.88,
    metalness: 0.04,
  });
  const marsMesh = new THREE.Mesh(marsGeom, marsMat);
  marsGroup.add(marsMesh);

  const marsAtmo = createBodyAtmosphere(BODY_ANCHORS.mars.radius, '#e87a4a', 0.6, marsSunDir);
  marsGroup.add(marsAtmo);

  addHitTarget(marsGroup, 'mars', 3.1);
  const marsPickGeom = new THREE.SphereGeometry(2.48, 28, 20);
  const marsPickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const marsPickMesh = new THREE.Mesh(marsPickGeom, marsPickMat);
  marsGroup.add(marsPickMesh);
  group.add(marsGroup);

  disposables.push(marsGeom, marsMat, marsAtmo.geometry, marsAtmo.material as THREE.Material, marsPickGeom, marsPickMat);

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

  const frontierRingGeom = new THREE.TorusGeometry(2.1, 0.014, 12, 96);
  const frontierRingMat = new THREE.MeshBasicMaterial({
    color: '#b689ff',
    transparent: true,
    opacity: 0.25,
  });
  const frontierRing = new THREE.Mesh(frontierRingGeom, frontierRingMat);
  frontierRing.rotation.x = Math.PI / 2.4;
  frontierGroup.add(frontierRing);

  addHitTarget(frontierGroup, 'frontier', 4.6);
  const frontierPickGeom = new THREE.SphereGeometry(4.2, 24, 18);
  const frontierPickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const frontierPickMesh = new THREE.Mesh(frontierPickGeom, frontierPickMat);
  frontierGroup.add(frontierPickMesh);
  group.add(frontierGroup);

  disposables.push(frontierRingGeom, frontierRingMat, frontierPickGeom, frontierPickMat);

  return {
    group,
    bodyGroups: {
      earth: earthGroup,
      moon: moonGroup,
      saturn: saturnGroup,
      mars: marsGroup,
      frontier: frontierGroup,
    },
    planetHitTargets,
    orbitPickTargets: {
      earth: earthPickMesh,
      moon: moonPickMesh,
      saturn: saturnPickMesh,
      mars: marsPickMesh,
      frontier: frontierPickMesh,
    },
    update: (elapsed: number, dt: number) => {
      sun.update(elapsed);
      asteroidBelt.rotation.y += dt * 0.008;
      earthMesh.rotation.y += dt * 0.026;
      cloudsMesh.rotation.y += dt * 0.036;
      moonMesh.rotation.y += dt * 0.018;
      saturnMesh.rotation.y += dt * 0.038;
      marsMesh.rotation.y += dt * 0.026;
      frontierRing.rotation.z = elapsed * 0.08;
      for (let i = 0; i < scenicMeshes.length; i++) {
        scenicMeshes[i]!.mesh.rotation.y += dt * scenicMeshes[i]!.speed;
      }
      for (let i = 0; i < nebulaSprites.length; i++) {
        const sprite = nebulaSprites[i]!;
        const baseOpacity = i === 0 ? 0.34 : 0.18;
        sprite.material.opacity = baseOpacity * (0.85 + 0.15 * Math.sin(elapsed * 0.7 + i * 1.4));
      }
    },
    dispose: () => {
      sun.dispose();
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

  const sphereGeom = new THREE.SphereGeometry(radius, 72, 54);
  let sphereMat: THREE.Material;
  if (bodyId === 'earth') {
    sphereMat = createEarthShaderMaterial(textures, SUN_DIRECTION);
  } else {
    const map =
      bodyId === 'moon'
        ? textures.moon
        : bodyId === 'mars'
          ? textures.mars
          : textures.saturn;
    sphereMat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.88,
      metalness: 0.04,
    });
  }
  const planetMesh = new THREE.Mesh(sphereGeom, sphereMat);
  if (bodyId === 'earth') {
    planetMesh.rotation.y = 0.9;
  }
  planetGroup.add(planetMesh);
  disposables.push(sphereGeom, sphereMat);

  let cloudsMesh: THREE.Mesh | null = null;
  if (bodyId === 'earth') {
    const cloudGeom = new THREE.SphereGeometry(radius * 1.012, 72, 54);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: textures.earthClouds,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      roughness: 0.92,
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
  const atmo = createBodyAtmosphere(radius, atmoColor, atmoIntensity, SUN_DIRECTION);
  planetGroup.add(atmo);
  disposables.push(atmo.geometry, atmo.material as THREE.Material);

  if (bodyId === 'saturn') {
    const ring = createSaturnRingMesh(radius * 1.32, radius * 2.58, centerPos, radius, SUN_DIRECTION);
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
