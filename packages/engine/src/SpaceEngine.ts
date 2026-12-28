import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  decodeSectorTile,
  formatCelestialCode,
  generateBodyTileBuffer,
  getNeighborhoodByBody,
  getPalette,
  type BodyId,
  type LivingPlotRecipe,
  type PlotRecord,
} from '@spacetown/shared';
import {
  BODY_ANCHORS,
  SOLAR_OVERVIEW_VIEW,
  SUN_DIRECTION,
  SUN_POS,
  createDeepStarfield,
  createMilkyWayDome,
  createPlanetTextures,
  createSolarSystem,
  createStageBackdrop,
  disposePlanetTextures,
  type MilkyWayDomeHandle,
  type PlanetTextures,
  type SolarSystemHandle,
  type StageBackdropHandle,
  type StarfieldHandle,
} from './planets';
import { buildMonument, type MonumentHandle } from './monuments';

export interface PickedOrbitSpot {
  bodyId: BodyId;
  thetaRad: number;
  phiRad: number;
  slotIndex: number;
  code: string;
}

export interface FlightNavState {
  active: boolean;
  label: string;
  code?: string;
}

export interface SpaceEngineCallbacks {
  onSelectPlot?: (plot: PlotRecord) => void;
  onHoverPlot?: (plot: PlotRecord | null) => void;
  onBodyChange?: (bodyId: BodyId) => void;
  onOverviewChange?: (isOverview: boolean) => void;
  onPickEmptySpot?: (spot: PickedOrbitSpot | null) => void;
  onFlightStateChange?: (state: FlightNavState | null) => void;
  onUnwrapComplete?: () => void;
}

interface CameraFlight {
  active: boolean;
  elapsed: number;
  duration: number;
  fromPos: THREE.Vector3;
  midPos?: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  isUnwrap: boolean;
  fovBoost: number;
  warpStrength: number;
  arrivalAutoRotateSpeed?: number;
  onArrive?: () => void;
}

interface FeaturedMarker {
  plot: PlotRecord;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  ringMesh: THREE.Mesh;
  baseScale: number;
  phase: number;
  disposables: Array<{ dispose: () => void }>;
}

interface SparkBurst {
  points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  velocities: Float32Array;
  age: number;
  lifetime: number;
}

const BODY_IDS: readonly BodyId[] = ['earth', 'moon', 'saturn', 'mars', 'frontier'];

const TILE_COUNTS: Record<BodyId, number> = {
  earth: 750,
  moon: 450,
  saturn: 1100,
  mars: 550,
  frontier: 1400,
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export class SpaceEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: SpaceEngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly planetTextures: PlanetTextures;
  private readonly milkyWay: MilkyWayDomeHandle;
  private readonly starfield: StarfieldHandle;
  private readonly solarSystem: SolarSystemHandle;

  private readonly sunPointLight: THREE.PointLight;
  private readonly stageSunLight: THREE.DirectionalLight;

  private readonly tileGroups: THREE.Points[] = [];
  private readonly tileDisposables: Array<{ dispose: () => void }> = [];
  private readonly tileShaderMaterials: THREE.ShaderMaterial[] = [];

  private readonly featuredMarkers: FeaturedMarker[] = [];
  private readonly hitTargets: THREE.Mesh[] = [];

  // Interactive empty-orbit targeting reticles
  private readonly hoverReticle: THREE.Group;
  private readonly pinnedReticle: THREE.Group;
  private readonly reticleDisposables: Array<{ dispose: () => void }> = [];

  // Floating-origin monument stage
  private readonly stageGroup = new THREE.Group();
  private readonly stageLight: THREE.PointLight;
  private stageMonument: MonumentHandle | null = null;
  private stageBackdrop: StageBackdropHandle | null = null;
  private stageBodyId: BodyId = 'earth';
  private stageVerticalOffset = 0;
  private inStageMode = false;

  // Celebratory spark bursts & arrival pulses
  private readonly sparkBursts: SparkBurst[] = [];
  private readonly arrivalPulses: Array<{
    mesh: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
    age: number;
    lifetime: number;
  }> = [];

  // Camera-attached warp streaks (1 draw call)
  private readonly baseFov = 46;
  private readonly warpStreaks: THREE.LineSegments;
  private readonly warpStreaksMat: THREE.LineBasicMaterial;
  private readonly warpStreakData: Float32Array;
  private readonly warpStreakCount = 76;

  // Navigation & interaction state
  private currentBody: BodyId = 'earth';
  private isOverview = false;
  private flight: CameraFlight | null = null;
  private hoveredPlotId: number | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;

  constructor(container: HTMLElement, callbacks: SpaceEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#02040a');

    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 900);
    const earthAnchor = BODY_ANCHORS.earth;
    this.camera.position.copy(earthAnchor.pos).add(earthAnchor.cameraOffset);
    this.scene.add(this.camera);

    // Lightweight 3D warp streak tunnel mounted on camera local space
    this.warpStreakData = new Float32Array(this.warpStreakCount * 4);
    const streakPositions = new Float32Array(this.warpStreakCount * 2 * 3);
    for (let i = 0; i < this.warpStreakCount; i++) {
      const i4 = i * 4;
      const radius = 1.6 + Math.random() * 5.9;
      const angle = Math.random() * Math.PI * 2;
      const z = -2.0 - Math.random() * 36.0;
      const speed = 0.7 + Math.random() * 0.9;
      this.warpStreakData[i4] = radius;
      this.warpStreakData[i4 + 1] = angle;
      this.warpStreakData[i4 + 2] = z;
      this.warpStreakData[i4 + 3] = speed;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const i6 = i * 6;
      streakPositions[i6] = x;
      streakPositions[i6 + 1] = y;
      streakPositions[i6 + 2] = z;
      streakPositions[i6 + 3] = x;
      streakPositions[i6 + 4] = y;
      streakPositions[i6 + 5] = z - 1.5;
    }
    const streakGeom = new THREE.BufferGeometry();
    streakGeom.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    this.warpStreaksMat = new THREE.LineBasicMaterial({
      color: '#e6effc',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.warpStreaks = new THREE.LineSegments(streakGeom, this.warpStreaksMat);
    this.warpStreaks.frustumCulled = false;
    this.warpStreaks.visible = false;
    this.camera.add(this.warpStreaks);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.65;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 120;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.28;
    this.controls.target.copy(earthAnchor.pos);
    this.controls.update();

    // Macro heliocentric illumination from the Sun at (0, 0, 0)
    const hemiLight = new THREE.HemisphereLight('#8fb8ff', '#0a0d16', 0.34);
    this.scene.add(hemiLight);

    this.sunPointLight = new THREE.PointLight('#fff6e9', 3.4, 0, 0);
    this.sunPointLight.position.copy(SUN_POS);
    this.scene.add(this.sunPointLight);

    // Floating-origin stage studio lighting (active only inside stage mode)
    this.stageSunLight = new THREE.DirectionalLight('#fff6e9', 2.8);
    this.stageSunLight.position.copy(SUN_DIRECTION).multiplyScalar(28);
    this.stageGroup.add(this.stageSunLight);

    this.stageLight = new THREE.PointLight('#fff3e0', 5.2, 14, 1.4);
    this.stageLight.position.set(2.4, 2.2, 3.0);
    this.stageGroup.add(this.stageLight);

    // Procedural planet textures, Milky Way galactic dome, deep starfield, and solar system
    this.planetTextures = createPlanetTextures();
    this.milkyWay = createMilkyWayDome();
    this.scene.add(this.milkyWay.mesh);

    this.starfield = createDeepStarfield(this.planetTextures.starSprite, 5500);
    this.scene.add(this.starfield.points);

    this.solarSystem = createSolarSystem(this.planetTextures);
    this.scene.add(this.solarSystem.group);

    // Empty-orbit targeting reticles
    this.hoverReticle = this.createReticleGroup(0.16, 0.009, '#e6c78c', 0.65, false);
    this.hoverReticle.visible = false;
    this.scene.add(this.hoverReticle);

    this.pinnedReticle = this.createReticleGroup(0.2, 0.012, '#f5deb1', 0.96, true);
    this.pinnedReticle.visible = false;
    this.scene.add(this.pinnedReticle);

    this.stageGroup.visible = false;
    this.scene.add(this.stageGroup);

    // Mount SPT1 binary sector tiles for all 5 celestial neighborhoods
    this.mountSectorTiles();

    // Event listeners
    this.controls.addEventListener('start', this.handleControlStart);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.animate();
  }

  private createReticleGroup(
    radius: number,
    tube: number,
    colorHex: string,
    opacity: number,
    withOuterRing: boolean
  ): THREE.Group {
    const g = new THREE.Group();
    const ringGeom = new THREE.TorusGeometry(radius, tube, 10, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    g.add(ring);
    this.reticleDisposables.push(ringGeom, ringMat);

    const dotGeom = new THREE.SphereGeometry(tube * 2.2, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: '#fff9ec',
      transparent: true,
      opacity: Math.min(1, opacity + 0.15),
      depthWrite: false,
      toneMapped: false,
    });
    const dot = new THREE.Mesh(dotGeom, dotMat);
    g.add(dot);
    this.reticleDisposables.push(dotGeom, dotMat);

    if (withOuterRing) {
      const outerGeom = new THREE.TorusGeometry(radius * 1.48, tube * 0.55, 8, 42);
      const outerMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: opacity * 0.42,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(outerGeom, outerMat);
      g.add(outer);
      this.reticleDisposables.push(outerGeom, outerMat);
    }

    return g;
  }

  // ---------------------------------------------------------------------------
  // Binary SPT1 Sector Tiles Mounting
  // ---------------------------------------------------------------------------
  private mountSectorTiles(): void {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    for (const bodyId of BODY_IDS) {
      const { buffer } = generateBodyTileBuffer(bodyId, TILE_COUNTS[bodyId]);
      const tile = decodeSectorTile(buffer);

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(tile.positions, 3));
      geom.setAttribute('color', new THREE.BufferAttribute(tile.colors, 3));
      geom.setAttribute('aScale', new THREE.BufferAttribute(tile.scales, 1));

      const sparkIntensity = new Float32Array(tile.recordCount);
      for (let i = 0; i < tile.recordCount; i++) {
        sparkIntensity[i] = Math.min(1, tile.sparks[i]! / 140);
      }
      geom.setAttribute('aSpark', new THREE.BufferAttribute(sparkIntensity, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uSprite: { value: this.planetTextures.starSprite },
        },
        vertexShader: /* glsl */ `
          attribute float aScale;
          attribute float aSpark;
          varying vec3 vColor;
          varying float vPulse;
          uniform float uTime;
          uniform float uPixelRatio;

          void main() {
            vColor = color;
            float pulse = 0.84 + 0.16 * sin(uTime * (1.5 + aSpark * 2.0) + position.x * 3.1 + position.z * 2.7);
            vPulse = pulse * (0.85 + 0.45 * aSpark);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            float baseSize = (0.95 + aScale * 0.65 + aSpark * 0.55);
            gl_PointSize = clamp(baseSize * uPixelRatio * (18.0 / max(1.0, -mvPosition.z)), 1.5, 11.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSprite;
          varying vec3 vColor;
          varying float vPulse;

          void main() {
            vec4 tex = texture2D(uSprite, gl_PointCoord);
            float alpha = tex.a * 0.92;
            if (alpha < 0.03) discard;
            gl_FragColor = vec4(vColor * tex.rgb * vPulse, alpha);
          }
        `,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const points = new THREE.Points(geom, mat);
      if (bodyId === 'frontier') {
        points.scale.setScalar(0.45);
      }
      this.solarSystem.bodyGroups[bodyId].add(points);

      this.tileGroups.push(points);
      this.tileShaderMaterials.push(mat);
      this.tileDisposables.push(geom, mat);
    }
  }

  // ---------------------------------------------------------------------------
  // Featured Clickable Plot Markers
  // ---------------------------------------------------------------------------
  public setFeaturedPlots(plots: PlotRecord[]): void {
    this.clearFeaturedMarkers();

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < plots.length; i++) {
      const plot = plots[i]!;
      const bodyId = plot.address.bodyId;
      const bodyGroup = this.solarSystem.bodyGroups[bodyId];
      const palette = getPalette(plot.recipe.ribbon.palette);
      const auraColor = plot.recipe.atmosphere.auraHex || palette.auraHex;

      const markerGroup = new THREE.Group();
      const pos = this.computeFeaturedOrbitalPosition(plot, i, goldenAngle);
      markerGroup.position.copy(pos);

      const coreGeom = new THREE.OctahedronGeometry(0.085, 0);
      const coreMat = new THREE.MeshBasicMaterial({
        color: auraColor,
        toneMapped: false,
      });
      const coreMesh = new THREE.Mesh(coreGeom, coreMat);
      markerGroup.add(coreMesh);

      const haloMat = new THREE.SpriteMaterial({
        map: this.planetTextures.starSprite,
        color: auraColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.set(0.46, 0.46, 1);
      markerGroup.add(haloSprite);

      const ringGeom = new THREE.TorusGeometry(0.14, 0.01, 10, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: palette.primaryHex,
        transparent: true,
        opacity: 0.78,
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.rotation.x = Math.PI / 2.4;
      markerGroup.add(ringMesh);

      // Invisible generous raycast hitbox for smooth mobile/desktop selection
      const hitGeom = new THREE.SphereGeometry(0.28, 12, 10);
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hitMesh = new THREE.Mesh(hitGeom, hitMat);
      hitMesh.userData.plot = plot;
      markerGroup.add(hitMesh);

      bodyGroup.add(markerGroup);

      this.hitTargets.push(hitMesh);
      this.featuredMarkers.push({
        plot,
        group: markerGroup,
        hitMesh,
        coreMesh,
        haloSprite,
        ringMesh,
        baseScale: bodyId === 'moon' ? 0.85 : 1.0,
        phase: i * 1.15,
        disposables: [coreGeom, coreMat, haloMat, ringGeom, ringMat, hitGeom, hitMat],
      });
    }
  }

  private computeFeaturedOrbitalPosition(
    plot: PlotRecord,
    index: number,
    goldenAngle: number
  ): THREE.Vector3 {
    const bodyId = plot.address.bodyId;
    const theta = Number.isFinite(plot.address.thetaRad)
      ? plot.address.thetaRad
      : index * goldenAngle;
    const phi = Number.isFinite(plot.address.phiRad) ? plot.address.phiRad : 0.15;

    if (bodyId === 'saturn') {
      const r = 5.2 + ((index * 0.71) % 1.9);
      return new THREE.Vector3(
        r * Math.cos(theta),
        Math.sin(phi) * 0.22,
        r * Math.sin(theta)
      );
    }

    if (bodyId === 'frontier') {
      const r = 3.3 + ((index * 0.65) % 1.8);
      const cosPhi = Math.cos(phi);
      return new THREE.Vector3(
        r * cosPhi * Math.cos(theta),
        r * Math.sin(phi),
        r * cosPhi * Math.sin(theta)
      );
    }

    const anchorRadius = BODY_ANCHORS[bodyId].radius;
    const r =
      bodyId === 'earth'
        ? anchorRadius * 1.52
        : bodyId === 'moon'
          ? anchorRadius * 1.78
          : anchorRadius * 1.66;
    const cosPhi = Math.cos(phi);
    return new THREE.Vector3(
      r * cosPhi * Math.cos(theta),
      r * Math.sin(phi),
      r * cosPhi * Math.sin(theta)
    );
  }

  private clearFeaturedMarkers(): void {
    for (const marker of this.featuredMarkers) {
      marker.group.parent?.remove(marker.group);
      for (const d of marker.disposables) {
        d.dispose();
      }
    }
    this.featuredMarkers.length = 0;
    this.hitTargets.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Solar System Overview, Body Focus & Curved Spot Navigation
  // ---------------------------------------------------------------------------
  private computeSafeMidPos(
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3,
    center: THREE.Vector3,
    minSafeR: number,
    fallbackDir: THREE.Vector3
  ): THREE.Vector3 {
    const travelDist = fromPos.distanceTo(toPos);
    const mid = fromPos.clone().add(toPos).multiplyScalar(0.5);
    const midRel = mid.clone().sub(center);
    if (midRel.lengthSq() < 0.0001) {
      midRel.copy(fallbackDir);
    }
    const desiredR = Math.max(minSafeR, midRel.length() + Math.min(3.2, travelDist * 0.22));
    midRel.normalize().multiplyScalar(desiredR);
    return center.clone().add(midRel);
  }

  public focusOverview(): void {
    if (this.disposed) return;
    if (this.inStageMode) {
      this.teardownStageMode();
    }

    this.clearPickedSpot();
    this.isOverview = true;
    this.callbacks.onOverviewChange?.(true);

    this.controls.minDistance = 12;
    this.controls.maxDistance = 195;
    this.controls.autoRotate = false;

    const fromPos = this.camera.position.clone();
    const toPos = SOLAR_OVERVIEW_VIEW.pos.clone();
    const travelDist = fromPos.distanceTo(toPos);
    const midPos = this.computeSafeMidPos(
      fromPos,
      toPos,
      SOLAR_OVERVIEW_VIEW.target,
      24,
      new THREE.Vector3(0, 1, 0)
    );
    midPos.y += Math.min(18, travelDist * 0.14);

    this.callbacks.onFlightStateChange?.({ active: true, label: 'Solar System' });

    this.flight = {
      active: true,
      elapsed: 0,
      duration: Math.min(2.0, Math.max(1.25, 1.05 + travelDist * 0.008)),
      fromPos,
      midPos,
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: SOLAR_OVERVIEW_VIEW.target.clone(),
      isUnwrap: false,
      fovBoost: Math.min(11, 4.0 + travelDist * 0.08),
      warpStrength: Math.min(0.95, 0.3 + travelDist * 0.008),
      arrivalAutoRotateSpeed: 0.14,
      onArrive: () => {
        this.callbacks.onFlightStateChange?.(null);
      },
    };
  }

  public focusBody(bodyId: BodyId): void {
    if (this.disposed) return;
    if (this.inStageMode) {
      this.teardownStageMode();
    }

    this.clearPickedSpot();
    this.isOverview = false;
    this.callbacks.onOverviewChange?.(false);

    this.currentBody = bodyId;
    this.callbacks.onBodyChange?.(bodyId);

    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 120;
    this.controls.autoRotate = false;

    const anchor = BODY_ANCHORS[bodyId];
    const fromPos = this.camera.position.clone();
    const toTarget = anchor.pos.clone();
    const toPos = anchor.pos.clone().add(anchor.cameraOffset);
    const travelDist = fromPos.distanceTo(toPos);

    const midPos = this.computeSafeMidPos(
      fromPos,
      toPos,
      anchor.pos,
      bodyId === 'frontier' ? 0 : anchor.radius * 1.9,
      new THREE.Vector3(0, 1, 0.5).normalize()
    );
    if (travelDist > 12) {
      midPos.y += Math.min(12, travelDist * 0.12);
    }

    const neighborhood = getNeighborhoodByBody(bodyId);
    this.callbacks.onFlightStateChange?.({ active: true, label: neighborhood.name });

    this.flight = {
      active: true,
      elapsed: 0,
      duration: Math.min(1.85, Math.max(1.0, 0.9 + travelDist * 0.012)),
      fromPos,
      midPos,
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      isUnwrap: false,
      fovBoost: Math.min(10.5, 3.8 + travelDist * 0.1),
      warpStrength: Math.min(0.92, 0.25 + travelDist * 0.012),
      arrivalAutoRotateSpeed: 0.28,
      onArrive: () => {
        this.callbacks.onFlightStateChange?.(null);
      },
    };
  }

  public flyToSpot(
    bodyId: BodyId,
    localPoint: THREE.Vector3,
    options?: {
      label?: string;
      code?: string;
      pulseColor?: string;
      onArrive?: () => void;
    }
  ): void {
    if (this.disposed) return;
    if (this.inStageMode) {
      this.teardownStageMode();
    }

    this.isOverview = false;
    this.callbacks.onOverviewChange?.(false);
    this.currentBody = bodyId;
    this.callbacks.onBodyChange?.(bodyId);

    const bodyGroup = this.solarSystem.bodyGroups[bodyId];
    bodyGroup.updateWorldMatrix(true, false);

    const anchor = BODY_ANCHORS[bodyId];
    const spotWorld = bodyGroup.localToWorld(localPoint.clone());
    const fromPos = this.camera.position.clone();
    let toPos: THREE.Vector3;
    let radialDir: THREE.Vector3;

    if (bodyId === 'saturn') {
      const localOut = new THREE.Vector3(localPoint.x, 0, localPoint.z);
      if (localOut.lengthSq() < 0.0001) {
        localOut.set(1, 0, 0);
      } else {
        localOut.normalize();
      }
      const localTan = new THREE.Vector3(-localOut.z, 0, localOut.x);
      const localCam = localPoint
        .clone()
        .addScaledVector(localOut, 1.55)
        .addScaledVector(localTan, 1.05)
        .add(new THREE.Vector3(0, 0.92, 0));
      toPos = bodyGroup.localToWorld(localCam);
      radialDir = spotWorld.clone().sub(anchor.pos).normalize();
    } else {
      radialDir = spotWorld.clone().sub(anchor.pos);
      if (radialDir.lengthSq() < 0.0001) {
        radialDir.set(0, 0, 1);
      } else {
        radialDir.normalize();
      }
      const worldUp = new THREE.Vector3(0, 1, 0);
      const tangent = new THREE.Vector3().crossVectors(worldUp, radialDir);
      if (tangent.lengthSq() < 0.01) {
        tangent.set(1, 0, 0);
      } else {
        tangent.normalize();
      }
      const upOrtho = new THREE.Vector3().crossVectors(radialDir, tangent).normalize();
      const dist =
        bodyId === 'moon'
          ? 0.95
          : bodyId === 'mars'
            ? 1.25
            : bodyId === 'frontier'
              ? 1.75
              : 1.55;

      toPos = spotWorld
        .clone()
        .addScaledVector(radialDir, dist * 0.62)
        .addScaledVector(tangent, dist * 0.88)
        .addScaledVector(upOrtho, dist * 0.22);
    }

    const travelDist = fromPos.distanceTo(toPos);
    const minSafeR =
      bodyId === 'saturn'
        ? anchor.radius * 1.55
        : bodyId === 'frontier'
          ? 0
          : anchor.radius * 1.52;
    const midPos = this.computeSafeMidPos(fromPos, toPos, anchor.pos, minSafeR, radialDir);

    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 120;
    this.controls.autoRotate = false;

    const neighborhood = getNeighborhoodByBody(bodyId);
    this.callbacks.onFlightStateChange?.({
      active: true,
      label: options?.label ?? neighborhood.name,
      code: options?.code,
    });

    const targetLocal = localPoint.clone();
    const pulseColor = options?.pulseColor ?? '#f5deb1';

    this.flight = {
      active: true,
      elapsed: 0,
      duration: Math.min(1.8, Math.max(1.05, 0.95 + travelDist * 0.06)),
      fromPos,
      midPos,
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: spotWorld,
      isUnwrap: false,
      fovBoost: Math.min(10, 4.5 + travelDist * 0.32),
      warpStrength: Math.min(0.85, 0.28 + travelDist * 0.05),
      arrivalAutoRotateSpeed: 0.18,
      onArrive: () => {
        this.spawnArrivalPulse(bodyId, targetLocal, pulseColor);
        options?.onArrive?.();
        this.callbacks.onFlightStateChange?.(null);
      },
    };
  }

  public clearPickedSpot(): void {
    this.hoverReticle.visible = false;
    this.pinnedReticle.visible = false;
    if (this.pinnedReticle.parent !== this.scene) {
      this.scene.add(this.pinnedReticle);
    }
  }

  public setStageVerticalOffset(offsetY: number): void {
    this.stageVerticalOffset = offsetY;
    if (this.stageMonument) {
      this.stageMonument.group.position.y = -0.05 + this.stageVerticalOffset;
    }
    if (this.inStageMode && !this.flight?.isUnwrap) {
      this.controls.target.y = this.stageVerticalOffset * 0.55;
      this.controls.update();
    }
  }

  // ---------------------------------------------------------------------------
  // Floating-Origin Monument Stage & 5-Second Cinematic Unwrap
  // ---------------------------------------------------------------------------
  public enterPlotStage(plot: PlotRecord, cinematicUnwrap = false): void {
    if (this.disposed) return;

    this.hoveredPlotId = null;
    this.callbacks.onHoverPlot?.(null);
    this.clearPickedSpot();
    this.isOverview = false;
    this.callbacks.onOverviewChange?.(false);
    this.callbacks.onFlightStateChange?.(null);
    this.renderer.domElement.style.cursor = 'grab';

    this.inStageMode = true;
    this.stageBodyId = plot.address.bodyId;
    this.currentBody = plot.address.bodyId;
    this.callbacks.onBodyChange?.(plot.address.bodyId);

    this.solarSystem.group.visible = false;
    this.sunPointLight.visible = false;
    this.stageGroup.visible = true;

    this.clearStageAssets();
    this.clearArrivalPulses();

    this.stageBackdrop = createStageBackdrop(this.stageBodyId, this.planetTextures);
    this.stageGroup.add(this.stageBackdrop.group);

    this.stageMonument = buildMonument(plot.recipe);
    this.stageMonument.group.position.set(0, -0.05 + this.stageVerticalOffset, 0);
    this.stageGroup.add(this.stageMonument.group);

    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 8.5;

    const closeTarget = new THREE.Vector3(0, this.stageVerticalOffset * 0.55, 0);
    const closePos = new THREE.Vector3(0.45, 0.38 + this.stageVerticalOffset * 0.35, 3.65);

    if (cinematicUnwrap) {
      this.controls.autoRotate = false;
      const startPos = new THREE.Vector3(-4.6, 2.3, 7.2);
      const midPos = new THREE.Vector3(2.8, 1.15, 4.4);
      const startTarget = new THREE.Vector3(-0.6, -0.2, -1.5);

      this.camera.position.copy(startPos);
      this.controls.target.copy(startTarget);
      this.controls.update();

      this.flight = {
        active: true,
        elapsed: 0,
        duration: 5.0,
        fromPos: startPos,
        midPos,
        toPos: closePos,
        fromTarget: startTarget,
        toTarget: closeTarget,
        isUnwrap: true,
        fovBoost: 6.5,
        warpStrength: 0.42,
        arrivalAutoRotateSpeed: 0.45,
      };
    } else {
      this.flight = null;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.warpStreaks.visible = false;
      this.camera.position.copy(closePos);
      this.controls.target.copy(closeTarget);
      this.controls.autoRotate = true;
      this.controls.autoRotateSpeed = 0.45;
      this.controls.update();
    }
  }

  public updateStageRecipe(recipe: LivingPlotRecipe): void {
    if (this.disposed || !this.inStageMode) return;

    if (this.stageMonument) {
      this.stageGroup.remove(this.stageMonument.group);
      this.stageMonument.dispose();
      this.stageMonument = null;
    }

    this.stageMonument = buildMonument(recipe);
    this.stageMonument.group.position.set(0, -0.05 + this.stageVerticalOffset, 0);
    this.stageGroup.add(this.stageMonument.group);
  }

  public exitPlotStage(): void {
    if (this.disposed || !this.inStageMode) return;

    this.teardownStageMode();

    const anchor = BODY_ANCHORS[this.currentBody];
    const fromPos = this.camera.position.clone();
    const toPos = anchor.pos.clone().add(anchor.cameraOffset);
    this.flight = {
      active: true,
      elapsed: 0,
      duration: 1.1,
      fromPos,
      midPos: this.computeSafeMidPos(
        fromPos,
        toPos,
        anchor.pos,
        this.currentBody === 'frontier' ? 0 : anchor.radius * 1.8,
        new THREE.Vector3(0, 1, 0.5).normalize()
      ),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: anchor.pos.clone(),
      isUnwrap: false,
      fovBoost: 4.5,
      warpStrength: 0.25,
      arrivalAutoRotateSpeed: 0.28,
    };
  }

  private teardownStageMode(): void {
    this.inStageMode = false;
    this.stageVerticalOffset = 0;
    this.flight = null;
    this.callbacks.onFlightStateChange?.(null);
    this.warpStreaks.visible = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.28;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 120;

    this.clearStageAssets();
    this.clearSparkBursts();
    this.clearArrivalPulses();

    this.stageGroup.visible = false;
    this.solarSystem.group.visible = true;
    this.sunPointLight.visible = true;
  }

  private clearStageAssets(): void {
    if (this.stageMonument) {
      this.stageGroup.remove(this.stageMonument.group);
      this.stageMonument.dispose();
      this.stageMonument = null;
    }
    if (this.stageBackdrop) {
      this.stageGroup.remove(this.stageBackdrop.group);
      this.stageBackdrop.dispose();
      this.stageBackdrop = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Celebratory Spark Burst ("Leave a Spark")
  // ---------------------------------------------------------------------------
  public emitSparkBurst(colorHex = '#ffd27d'): void {
    if (this.disposed) return;

    const count = 72;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const r = 0.25 + Math.random() * 0.75;
      positions[i3] = Math.cos(angle) * r;
      positions[i3 + 1] = -0.35 + Math.random() * 0.4;
      positions[i3 + 2] = Math.sin(angle) * r;

      const outSpeed = 0.35 + Math.random() * 0.55;
      velocities[i3] = Math.cos(angle) * outSpeed;
      velocities[i3 + 1] = 0.85 + Math.random() * 1.15;
      velocities[i3 + 2] = Math.sin(angle) * outSpeed;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.14,
      map: this.planetTextures.starSprite,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geom, mat);
    points.renderOrder = 8;
    const targetParent = this.inStageMode ? this.stageGroup : this.solarSystem.bodyGroups[this.currentBody];
    targetParent.add(points);

    this.sparkBursts.push({
      points,
      velocities,
      age: 0,
      lifetime: 2.4,
    });
  }

  private updateSparkBursts(dt: number): void {
    for (let b = this.sparkBursts.length - 1; b >= 0; b--) {
      const burst = this.sparkBursts[b]!;
      burst.age += dt;
      const progress = burst.age / burst.lifetime;

      if (progress >= 1) {
        burst.points.parent?.remove(burst.points);
        burst.points.geometry.dispose();
        burst.points.material.dispose();
        this.sparkBursts.splice(b, 1);
        continue;
      }

      const posAttr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const vels = burst.velocities;
      const drag = Math.max(0, 1 - dt * 0.9);

      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = arr[i]! + vels[i]! * dt;
        arr[i + 1] = arr[i + 1]! + vels[i + 1]! * dt;
        arr[i + 2] = arr[i + 2]! + vels[i + 2]! * dt;

        vels[i] = vels[i]! * drag;
        vels[i + 1] = vels[i + 1]! * (1 - dt * 0.35);
        vels[i + 2] = vels[i + 2]! * drag;
      }
      posAttr.needsUpdate = true;

      burst.points.material.opacity = Math.pow(1 - progress, 1.4);
    }
  }

  private clearSparkBursts(): void {
    for (const burst of this.sparkBursts) {
      burst.points.parent?.remove(burst.points);
      burst.points.geometry.dispose();
      burst.points.material.dispose();
    }
    this.sparkBursts.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Snapshot & Lifecycle
  // ---------------------------------------------------------------------------
  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver.disconnect();
    this.controls.removeEventListener('start', this.handleControlStart);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);

    this.clearFeaturedMarkers();
    this.clearStageAssets();
    this.clearSparkBursts();
    this.clearArrivalPulses();
    this.clearPickedSpot();

    this.warpStreaks.geometry.dispose();
    this.warpStreaksMat.dispose();
    this.camera.remove(this.warpStreaks);

    for (const d of this.reticleDisposables) {
      d.dispose();
    }
    this.reticleDisposables.length = 0;

    for (const pts of this.tileGroups) {
      pts.parent?.remove(pts);
    }
    this.tileGroups.length = 0;
    this.tileShaderMaterials.length = 0;
    for (const d of this.tileDisposables) {
      d.dispose();
    }
    this.tileDisposables.length = 0;

    this.milkyWay.dispose();
    this.starfield.dispose();
    this.solarSystem.dispose();
    disposePlanetTextures(this.planetTextures);

    this.controls.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  // ---------------------------------------------------------------------------
  // Arrival Pulse Rings & Camera-Attached Warp Streaks
  // ---------------------------------------------------------------------------
  private spawnArrivalPulse(bodyId: BodyId, localPoint: THREE.Vector3, colorHex = '#f5deb1'): void {
    if (this.disposed) return;
    const bodyGroup = this.solarSystem.bodyGroups[bodyId];
    const geom = new THREE.TorusGeometry(0.14, 0.009, 8, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    bodyGroup.add(mesh);
    mesh.position.copy(localPoint);
    if (bodyId === 'saturn') {
      mesh.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      bodyGroup.updateWorldMatrix(true, false);
      mesh.lookAt(bodyGroup.localToWorld(localPoint.clone().multiplyScalar(2)));
    }
    this.arrivalPulses.push({ mesh, age: 0, lifetime: 0.9 });
  }

  private updateArrivalPulses(dt: number): void {
    for (let i = this.arrivalPulses.length - 1; i >= 0; i--) {
      const pulse = this.arrivalPulses[i]!;
      pulse.age += dt;
      const p = pulse.age / pulse.lifetime;
      if (p >= 1) {
        pulse.mesh.parent?.remove(pulse.mesh);
        pulse.mesh.geometry.dispose();
        pulse.mesh.material.dispose();
        this.arrivalPulses.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - p, 3);
      pulse.mesh.scale.setScalar(1.0 + ease * 3.8);
      pulse.mesh.material.opacity = 0.85 * Math.pow(1 - p, 1.5);
    }
  }

  private clearArrivalPulses(): void {
    for (const pulse of this.arrivalPulses) {
      pulse.mesh.parent?.remove(pulse.mesh);
      pulse.mesh.geometry.dispose();
      pulse.mesh.material.dispose();
    }
    this.arrivalPulses.length = 0;
  }

  private updateWarpStreaks(dt: number, intensity: number): void {
    if (intensity < 0.015) {
      this.warpStreaks.visible = false;
      return;
    }

    this.warpStreaks.visible = true;
    this.warpStreaksMat.opacity = Math.min(0.46, intensity * 0.46);

    const posAttr = this.warpStreaks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const length = 0.7 + intensity * 3.8;
    const speedBase = 24 + intensity * 46;

    for (let i = 0; i < this.warpStreakCount; i++) {
      const i4 = i * 4;
      const radius = this.warpStreakData[i4]!;
      const angle = this.warpStreakData[i4 + 1]!;
      let z = this.warpStreakData[i4 + 2]!;
      const speed = this.warpStreakData[i4 + 3]!;

      z += dt * speedBase * speed;
      if (z > -1.2) {
        z = -38.0 - Math.random() * 8.0;
      }
      this.warpStreakData[i4 + 2] = z;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const i6 = i * 6;
      arr[i6] = x;
      arr[i6 + 1] = y;
      arr[i6 + 2] = z;
      arr[i6 + 3] = x;
      arr[i6 + 4] = y;
      arr[i6 + 5] = z - length * speed;
    }
    posAttr.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // Internal Event Handlers & Render Loop
  // ---------------------------------------------------------------------------
  private handleControlStart = (): void => {
    if (this.flight && !this.flight.isUnwrap) {
      this.flight = null;
      this.warpStreaks.visible = false;
      this.callbacks.onFlightStateChange?.(null);
    }
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private pickOverviewBody(e: PointerEvent): BodyId | null {
    if (!this.isOverview || this.inStageMode) return null;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.solarSystem.planetHitTargets, false);
    if (hits.length === 0) return null;
    return (hits[0]!.object.userData.bodyId as BodyId | undefined) ?? null;
  }

  private pickPlot(e: PointerEvent): PlotRecord | null {
    if (this.inStageMode || this.isOverview || this.hitTargets.length === 0) return null;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return null;
    const plot = hits[0]!.object.userData.plot as PlotRecord | undefined;
    return plot ?? null;
  }

  private raycastOrbitSpot(
    e: PointerEvent
  ): { spot: PickedOrbitSpot; localPoint: THREE.Vector3 } | null {
    if (this.inStageMode || this.isOverview) return null;
    const bodyId = this.currentBody;
    const pickTarget = this.solarSystem.orbitPickTargets[bodyId];
    const bodyGroup = this.solarSystem.bodyGroups[bodyId];

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(pickTarget, false);
    if (hits.length === 0) return null;

    const worldPoint = hits[0]!.point;
    const localPoint = bodyGroup.worldToLocal(worldPoint.clone());
    const TWO_PI = Math.PI * 2;
    const thetaRad = Number((((Math.atan2(localPoint.z, localPoint.x) % TWO_PI) + TWO_PI) % TWO_PI).toFixed(4));
    const radius = Math.max(0.001, localPoint.length());
    const phiRad = Number(Math.asin(Math.max(-1, Math.min(1, localPoint.y / radius))).toFixed(4));

    const neighborhood = getNeighborhoodByBody(bodyId);
    const normTheta = thetaRad / TWO_PI;
    const normPhi = (phiRad + Math.PI / 2) / Math.PI;
    const rawSlot = Math.floor(((normTheta * 0.72 + normPhi * 0.28) % 1) * neighborhood.totalSlots);
    const slotIndex = Math.max(1, Math.min(neighborhood.totalSlots, rawSlot + 1));
    const code = formatCelestialCode(bodyId, slotIndex, thetaRad);

    return {
      spot: { bodyId, thetaRad, phiRad, slotIndex, code },
      localPoint,
    };
  }

  private placeReticleOnBody(reticle: THREE.Group, bodyId: BodyId, localPoint: THREE.Vector3): void {
    const bodyGroup = this.solarSystem.bodyGroups[bodyId];
    if (reticle.parent !== bodyGroup) {
      bodyGroup.add(reticle);
    }
    reticle.position.copy(localPoint);
    if (bodyId === 'saturn') {
      reticle.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      bodyGroup.updateWorldMatrix(true, false);
      reticle.lookAt(bodyGroup.localToWorld(localPoint.clone().multiplyScalar(2)));
    }
    reticle.visible = true;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.inStageMode) {
      if (this.hoveredPlotId !== null) {
        this.hoveredPlotId = null;
        this.callbacks.onHoverPlot?.(null);
      }
      this.hoverReticle.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    if (this.isOverview) {
      this.hoverReticle.visible = false;
      const hitBody = this.pickOverviewBody(e);
      this.renderer.domElement.style.cursor = hitBody ? 'pointer' : 'grab';
      return;
    }

    const plot = this.pickPlot(e);
    const nextId = plot?.id ?? null;
    if (nextId !== this.hoveredPlotId) {
      this.hoveredPlotId = nextId;
      this.callbacks.onHoverPlot?.(plot);
    }

    if (plot) {
      this.hoverReticle.visible = false;
      this.renderer.domElement.style.cursor = 'pointer';
      return;
    }

    const orbitHit = this.raycastOrbitSpot(e);
    if (orbitHit) {
      this.placeReticleOnBody(this.hoverReticle, orbitHit.spot.bodyId, orbitHit.localPoint);
      this.renderer.domElement.style.cursor = 'crosshair';
    } else {
      this.hoverReticle.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownPos) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;

    // Distinguish tap/click from camera orbit drag
    if (dx * dx + dy * dy > 36) return;

    if (this.isOverview) {
      const hitBody = this.pickOverviewBody(e);
      if (hitBody) {
        this.focusBody(hitBody);
      }
      return;
    }

    const plot = this.pickPlot(e);
    if (plot) {
      this.pinnedReticle.visible = false;
      this.callbacks.onPickEmptySpot?.(null);
      const marker = this.featuredMarkers.find((m) => m.plot.id === plot.id);
      if (marker) {
        this.flyToSpot(plot.address.bodyId, marker.group.position.clone(), {
          label: plot.recipe.dedication.headline,
          code: plot.address.code,
          pulseColor: plot.recipe.atmosphere.auraHex,
        });
      }
      this.callbacks.onSelectPlot?.(plot);
      return;
    }

    const orbitHit = this.raycastOrbitSpot(e);
    if (orbitHit) {
      this.placeReticleOnBody(this.pinnedReticle, orbitHit.spot.bodyId, orbitHit.localPoint);
      this.hoverReticle.visible = false;
      this.spawnArrivalPulse(orbitHit.spot.bodyId, orbitHit.localPoint, '#e6c78c');
      this.flyToSpot(orbitHit.spot.bodyId, orbitHit.localPoint.clone(), {
        label: getNeighborhoodByBody(orbitHit.spot.bodyId).name,
        code: orbitHit.spot.code,
      });
      this.callbacks.onPickEmptySpot?.(orbitHit.spot);
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerDownPos = null;
    this.hoverReticle.visible = false;
    if (this.hoveredPlotId !== null) {
      this.hoveredPlotId = null;
      this.callbacks.onHoverPlot?.(null);
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
  }

  private updateFlight(dt: number): void {
    if (!this.flight || !this.flight.active) {
      this.updateWarpStreaks(dt, 0);
      if (Math.abs(this.camera.fov - this.baseFov) > 0.05) {
        this.camera.fov += (this.baseFov - this.camera.fov) * Math.min(1, dt * 8);
        this.camera.updateProjectionMatrix();
      } else if (this.camera.fov !== this.baseFov) {
        this.camera.fov = this.baseFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const activeFlight = this.flight;
    activeFlight.elapsed += dt;
    const rawT = Math.min(1, activeFlight.elapsed / activeFlight.duration);
    const t = activeFlight.isUnwrap ? easeOutQuart(rawT) : easeInOutCubic(rawT);

    if (activeFlight.midPos) {
      const oneMinusT = 1 - t;
      this.camera.position
        .set(0, 0, 0)
        .addScaledVector(activeFlight.fromPos, oneMinusT * oneMinusT)
        .addScaledVector(activeFlight.midPos, 2 * oneMinusT * t)
        .addScaledVector(activeFlight.toPos, t * t);
    } else {
      this.camera.position.lerpVectors(activeFlight.fromPos, activeFlight.toPos, t);
    }

    this.controls.target.lerpVectors(activeFlight.fromTarget, activeFlight.toTarget, t);

    const pulseEnvelope = Math.sin(Math.PI * rawT);
    const targetFov = this.baseFov + activeFlight.fovBoost * Math.pow(Math.max(0, pulseEnvelope), 1.25);
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();

    const currentWarpIntensity = activeFlight.warpStrength * Math.max(0, pulseEnvelope);
    this.updateWarpStreaks(dt, currentWarpIntensity);

    if (rawT >= 1) {
      this.flight = null;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.updateWarpStreaks(dt, 0);

      if (activeFlight.arrivalAutoRotateSpeed !== undefined) {
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = activeFlight.arrivalAutoRotateSpeed;
      }

      if (activeFlight.isUnwrap) {
        this.callbacks.onUnwrapComplete?.();
      }
      activeFlight.onArrive?.();
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.starfield.update(this.elapsed);

    if (!this.inStageMode) {
      this.solarSystem.update(this.elapsed, dt);

      for (let i = 0; i < this.tileShaderMaterials.length; i++) {
        this.tileShaderMaterials[i]!.uniforms.uTime.value = this.elapsed;
      }

      for (let i = 0; i < this.featuredMarkers.length; i++) {
        const m = this.featuredMarkers[i]!;
        const isHovered = this.hoveredPlotId === m.plot.id;
        const pulse = 1 + 0.14 * Math.sin(this.elapsed * 2.5 + m.phase);
        const s = m.baseScale * (isHovered ? 1.45 : pulse);
        m.group.scale.setScalar(s);
        m.coreMesh.rotation.y += dt * 1.2;
        m.ringMesh.rotation.z -= dt * 0.9;
        m.haloSprite.material.opacity = isHovered ? 1.0 : 0.78 + 0.18 * Math.sin(this.elapsed * 2.5 + m.phase);
      }

      if (this.pinnedReticle.visible) {
        const pScale = 1 + 0.12 * Math.sin(this.elapsed * 3.8);
        this.pinnedReticle.scale.setScalar(pScale);
      }
    } else {
      this.stageBackdrop?.update(this.elapsed, dt);
      this.stageMonument?.update(this.elapsed, dt);
    }

    this.updateSparkBursts(dt);
    this.updateArrivalPulses(dt);
    this.updateFlight(dt);
    this.controls.update();

    this.renderer.render(this.scene, this.camera);
  };
}
