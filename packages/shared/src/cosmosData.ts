import { getNeighborhoodByBody, getPalette, PALETTES } from './catalog';
import { encodeSectorTile, monumentKitToId, type TileRecordInput } from './tileCodec';
import type {
  BodyId,
  MonumentKit,
  ParticleWeather,
  PlotRecord,
  PlotTier,
} from './types';

const TWO_PI = Math.PI * 2;
const VALID_BODY_IDS: ReadonlySet<BodyId> = new Set([
  'earth',
  'moon',
  'mars',
  'saturn',
  'frontier',
]);

const BODY_SEEDS: Record<BodyId, number> = {
  earth: 0x45415254,
  moon: 0x4d4f4f4e,
  mars: 0x4d415253,
  saturn: 0x53415455,
  frontier: 0x46524e54,
};

const TIER_TO_BYTE: Record<PlotTier, number> = {
  free: 0,
  prime: 1,
  prestige: 2,
  signature: 3,
};

const WEATHER_TO_FX_ID: Record<ParticleWeather, number> = {
  none: 0,
  stardust: 1,
  embers: 2,
  petals: 3,
  fireflies: 4,
  confetti: 5,
  aurora: 6,
};

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatCelestialCode(
  bodyId: BodyId,
  slotIndex: number,
  thetaRad: number,
): string {
  const neighborhood = getNeighborhoodByBody(bodyId);
  const normalizedRad = ((thetaRad % TWO_PI) + TWO_PI) % TWO_PI;
  const degrees = ((normalizedRad * 180) / Math.PI).toFixed(1);
  const paddedSlot = String(Math.max(0, Math.floor(slotIndex))).padStart(5, '0');
  return `${neighborhood.codePrefix} • ${degrees}° • #${paddedSlot}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const parsed = Number.parseInt(clean, 16);
  if (Number.isNaN(parsed)) {
    return { r: 232, g: 165, b: 152 };
  }
  return {
    r: (parsed >> 16) & 0xff,
    g: (parsed >> 8) & 0xff,
    b: parsed & 0xff,
  };
}

export function generateFeaturedPlots(): PlotRecord[] {
  const earth = getNeighborhoodByBody('earth');
  const moon = getNeighborhoodByBody('moon');
  const saturn = getNeighborhoodByBody('saturn');
  const mars = getNeighborhoodByBody('mars');
  const frontier = getNeighborhoodByBody('frontier');

  return [
    {
      id: 101,
      slug: 'maya-dev-fifth-orbit',
      address: {
        code: formatCelestialCode('saturn', 412, 2.4923),
        bodyId: 'saturn',
        bandId: saturn.bandId,
        sectorId: 'sat_r3_s014',
        slotIndex: 412,
        thetaRad: 2.4923,
        phiRad: 0.018,
        altitudeKm: 136800,
        district: 'sanctuary',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'anniversary',
        tier: 'signature',
        monument: {
          kit: 'binary',
          metalFinish: 'rose_gold',
          scale: 1.15,
        },
        ribbon: {
          text: 'FIVE YEARS, ONE GRAVITY — MAYA & DEV',
          style: 'editorial',
          palette: 'rose_gold',
        },
        atmosphere: {
          auraHex: getPalette('rose_gold').auraHex,
          weather: 'stardust',
          charms: ['crescent_moon', 'twin_star'],
          soundscape: 'velvet_piano_drift',
        },
        dedication: {
          headline: 'Two Orbits, Still Colliding Gently',
          recipientName: 'Maya',
          senderName: 'Dev',
          letter:
            'You asked once what five years looks like from far away. I picked a quiet spot on Saturn’s outer edge so every time the rings catch the sun, you remember how effortlessly you turned ordinary Tuesdays into home.',
          statusPulse: '5th Orbit • Tokyo → Lisbon',
        },
        memoryCore: {
          visibility: 'public',
          timeCapsuleUnlockAt: '2030-06-14T00:00:00Z',
        },
      },
      claimedAt: '2026-06-14T20:15:00Z',
      sparks: 148,
      flybys: 912,
      viewLabel: saturn.viewLabel,
      distanceLabel: saturn.distanceLabel,
      priceLabel: saturn.priceLabel,
    },
    {
      id: 102,
      slug: 'nora-thirty-earthrise',
      address: {
        code: formatCelestialCode('earth', 118, 0.9145),
        bodyId: 'earth',
        bandId: earth.bandId,
        sectorId: 'leo_01_s003',
        slotIndex: 118,
        thetaRad: 0.9145,
        phiRad: 0.24,
        altitudeKm: 420,
        district: 'showcase',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'birthday',
        tier: 'prime',
        monument: {
          kit: 'marquee',
          metalFinish: 'brushed_gold',
          scale: 1.2,
        },
        ribbon: {
          text: 'NORA’S 30TH • BEST SEAT ABOVE THE PACIFIC',
          style: 'kinetic',
          palette: 'solar_amber',
        },
        atmosphere: {
          auraHex: getPalette('solar_amber').auraHex,
          weather: 'confetti',
          charms: ['crown', 'spark'],
          soundscape: 'warm_synth_sparkle',
        },
        dedication: {
          headline: 'Thirty Trips Around the Sun',
          recipientName: 'Nora',
          senderName: 'Sam, Priya & Theo',
          letter:
            'We chipped in for front-row low-Earth orbit because an ordinary card felt criminally small. Every sixteen sunrises up here belong to you—go make decade three loud, weird, and sunlit.',
          statusPulse: 'Celebrating Tonight ✨',
        },
        memoryCore: {
          visibility: 'public',
        },
      },
      claimedAt: '2026-09-02T17:40:00Z',
      sparks: 214,
      flybys: 1540,
      viewLabel: earth.viewLabel,
      distanceLabel: earth.distanceLabel,
      priceLabel: earth.priceLabel,
    },
    {
      id: 103,
      slug: 'arjun-claire-cassini-vows',
      address: {
        code: formatCelestialCode('saturn', 77, 4.1818),
        bodyId: 'saturn',
        bandId: saturn.bandId,
        sectorId: 'sat_r3_s002',
        slotIndex: 77,
        thetaRad: 4.1818,
        phiRad: -0.012,
        altitudeKm: 137200,
        district: 'sanctuary',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'wedding',
        tier: 'signature',
        monument: {
          kit: 'terrarium',
          biome: 'cherry_blossom',
          metalFinish: 'rose_gold',
          scale: 1.25,
        },
        ribbon: {
          text: 'CLAIRE & ARJUN • OCTOBER UNDER THE RINGS',
          style: 'editorial',
          palette: 'champagne_ice',
        },
        atmosphere: {
          auraHex: getPalette('champagne_ice').auraHex,
          weather: 'petals',
          charms: ['blossom', 'ring'],
          soundscape: 'celestial_strings',
        },
        dedication: {
          headline: 'Sealed Inside the Ice Rings',
          recipientName: 'Claire & Arjun',
          senderName: 'Elena',
          letter:
            'Underneath cherry blossoms that never drop in zero gravity, here is a small permanent sanctuary for the life you are building together. Open the vault on your tenth anniversary.',
          statusPulse: 'Newlyweds • Oct 18',
        },
        memoryCore: {
          visibility: 'public',
          timeCapsuleUnlockAt: '2036-10-18T00:00:00Z',
        },
      },
      claimedAt: '2026-10-18T19:00:00Z',
      sparks: 179,
      flybys: 840,
      viewLabel: saturn.viewLabel,
      distanceLabel: saturn.distanceLabel,
      priceLabel: saturn.priceLabel,
    },
    {
      id: 104,
      slug: 'baby-sora-tranquility-lantern',
      address: {
        code: formatCelestialCode('moon', 1089, 1.5428),
        bodyId: 'moon',
        bandId: moon.bandId,
        sectorId: 'lun_04_s019',
        slotIndex: 1089,
        thetaRad: 1.5428,
        phiRad: 0.31,
        altitudeKm: 120,
        district: 'sanctuary',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'newborn',
        tier: 'prestige',
        monument: {
          kit: 'lantern',
          metalFinish: 'titanium',
          scale: 1.05,
        },
        ribbon: {
          text: 'FOR SORA • BORN UNDER A WAXING MOON',
          style: 'minimal',
          palette: 'lunar_silver',
        },
        atmosphere: {
          auraHex: getPalette('lunar_silver').auraHex,
          weather: 'fireflies',
          charms: ['crescent_moon', 'paper_plane'],
          soundscape: 'lullaby_chime',
        },
        dedication: {
          headline: 'Welcome to the Sky, Little Traveler',
          recipientName: 'Sora',
          senderName: 'Mom & Dad',
          letter:
            'We lit this lantern above the Sea of Tranquility the night you fell asleep in our arms for the very first time. Whenever you look up at the moon, know this light was waiting for you from day one.',
          statusPulse: 'Day 12 on Earth',
        },
        memoryCore: {
          visibility: 'public',
          timeCapsuleUnlockAt: '2044-11-05T00:00:00Z',
        },
      },
      claimedAt: '2026-11-05T04:22:00Z',
      sparks: 312,
      flybys: 1185,
      viewLabel: moon.viewLabel,
      distanceLabel: moon.distanceLabel,
      priceLabel: moon.priceLabel,
    },
    {
      id: 105,
      slug: 'grandpa-harold-lighthouse-rim',
      address: {
        code: formatCelestialCode('moon', 304, 5.2185),
        bodyId: 'moon',
        bandId: moon.bandId,
        sectorId: 'lun_04_s006',
        slotIndex: 304,
        thetaRad: 5.2185,
        phiRad: -0.19,
        altitudeKm: 135,
        district: 'sanctuary',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'memorial',
        tier: 'prestige',
        monument: {
          kit: 'terrarium',
          biome: 'lighthouse',
          metalFinish: 'obsidian',
          scale: 1.1,
        },
        ribbon: {
          text: 'CAPTAIN HAROLD VANCE • 1941 – 2026',
          style: 'editorial',
          palette: 'aurora_emerald',
        },
        atmosphere: {
          auraHex: getPalette('aurora_emerald').auraHex,
          weather: 'embers',
          charms: ['lighthouse', 'compass'],
          soundscape: 'quiet_harp_horizon',
        },
        dedication: {
          headline: 'A Lighthouse Facing Home',
          recipientName: 'Harold Vance',
          senderName: 'The Vance Family',
          letter:
            'You spent forty winters guiding ships past the Maine shoals and taught every grandchild the names of the winter constellations. We placed your lighthouse where it can watch over Earth forever.',
          statusPulse: 'Leave a Spark in Memory',
        },
        memoryCore: {
          visibility: 'public',
        },
      },
      claimedAt: '2026-08-19T22:10:00Z',
      sparks: 486,
      flybys: 2040,
      viewLabel: moon.viewLabel,
      distanceLabel: moon.distanceLabel,
      priceLabel: moon.priceLabel,
    },
    {
      id: 106,
      slug: 'studio-4b-nightshift-vinyl',
      address: {
        code: formatCelestialCode('earth', 642, 3.6652),
        bodyId: 'earth',
        bandId: earth.bandId,
        sectorId: 'leo_01_s011',
        slotIndex: 642,
        thetaRad: 3.6652,
        phiRad: -0.28,
        altitudeKm: 435,
        district: 'showcase',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'friends',
        tier: 'prime',
        monument: {
          kit: 'vinyl',
          metalFinish: 'obsidian',
          scale: 1.12,
        },
        ribbon: {
          text: 'APT 4B • SAME PLAYLIST ACROSS FOUR TIME ZONES',
          style: 'kinetic',
          palette: 'midnight_violet',
        },
        atmosphere: {
          auraHex: getPalette('midnight_violet').auraHex,
          weather: 'aurora',
          charms: ['music_note', 'coffee'],
          soundscape: 'lofi_vinyl_orbit',
        },
        dedication: {
          headline: 'The 2AM Rooftop Frequency',
          recipientName: 'Jules, Kira & Mateo',
          senderName: 'Rafi',
          letter:
            'New York, Berlin, Seoul, and Austin still feel a little too far apart—so I parked our old living-room record player directly overhead. Whenever anyone hits play, we are all in the same room again.',
          statusPulse: 'Spinning Side B 🎧',
        },
        memoryCore: {
          visibility: 'public',
        },
      },
      claimedAt: '2026-07-29T02:05:00Z',
      sparks: 129,
      flybys: 780,
      viewLabel: earth.viewLabel,
      distanceLabel: earth.distanceLabel,
      priceLabel: earth.priceLabel,
    },
    {
      id: 107,
      slug: 'dr-lin-olympus-spire',
      address: {
        code: formatCelestialCode('mars', 219, 1.9897),
        bodyId: 'mars',
        bandId: mars.bandId,
        sectorId: 'mrs_02_s005',
        slotIndex: 219,
        thetaRad: 1.9897,
        phiRad: 0.16,
        altitudeKm: 510,
        district: 'showcase',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'achievement',
        tier: 'prime',
        monument: {
          kit: 'spire',
          metalFinish: 'brushed_gold',
          scale: 1.18,
        },
        ribbon: {
          text: 'DR. MEI LIN • PHD DEFENDED ABOVE OLYMPUS MONS',
          style: 'editorial',
          palette: 'solar_amber',
        },
        atmosphere: {
          auraHex: getPalette('solar_amber').auraHex,
          weather: 'stardust',
          charms: ['grad_cap', 'telescope'],
          soundscape: 'triumphant_pad',
        },
        dedication: {
          headline: 'Built Beyond the Known Horizon',
          recipientName: 'Dr. Mei Lin',
          senderName: 'Astrophysics Lab Cohort',
          letter:
            'Seven years of late-night spectral pipelines, broken cryostats, and impossible deadlines—and you proved the thesis anyway. Earth felt too modest for your defense party, so we claimed Mars.',
          statusPulse: 'Doctorate Conferred 🚀',
        },
        memoryCore: {
          visibility: 'public',
        },
      },
      claimedAt: '2026-05-21T16:30:00Z',
      sparks: 95,
      flybys: 610,
      viewLabel: mars.viewLabel,
      distanceLabel: mars.distanceLabel,
      priceLabel: mars.priceLabel,
    },
    {
      id: 108,
      slug: 'quiet-frontier-beacon-tessa',
      address: {
        code: formatCelestialCode('frontier', 8421, 5.7596),
        bodyId: 'frontier',
        bandId: frontier.bandId,
        sectorId: 'frn_09_s140',
        slotIndex: 8421,
        thetaRad: 5.7596,
        phiRad: 0.42,
        altitudeKm: 42000000,
        district: 'sanctuary',
      },
      recipe: {
        schemaVersion: 1,
        occasion: 'just_because',
        tier: 'free',
        monument: {
          kit: 'beacon',
          metalFinish: 'titanium',
          scale: 1.0,
        },
        ribbon: {
          text: 'NO OCCASION — JUST PROUD OF YOU, TESSA',
          style: 'minimal',
          palette: 'aurora_emerald',
        },
        atmosphere: {
          auraHex: getPalette('aurora_emerald').auraHex,
          weather: 'stardust',
          charms: ['spark'],
          soundscape: 'ambient_nebula_hum',
        },
        dedication: {
          headline: 'A Quiet Pocket of Deep Space',
          recipientName: 'Tessa',
          senderName: 'Hana',
          letter:
            'You’ve been carrying a heavy month without asking anyone for help. Nothing special happened today—I just wanted you to open a link and remember someone is cheering for you out in the quiet.',
          statusPulse: 'Thinking of You',
        },
        memoryCore: {
          visibility: 'public',
        },
      },
      claimedAt: '2026-12-03T11:48:00Z',
      sparks: 64,
      flybys: 312,
      viewLabel: frontier.viewLabel,
      distanceLabel: frontier.distanceLabel,
      priceLabel: frontier.priceLabel,
    },
  ];
}

export function generateBodyTileBuffer(
  bodyId: BodyId,
  count: number,
): { buffer: ArrayBuffer; anchorCount: number } {
  const safeCount = Math.max(0, Math.floor(count));
  const rand = mulberry32(BODY_SEEDS[bodyId]);
  const neighborhood = getNeighborhoodByBody(bodyId);
  const tierByte = TIER_TO_BYTE[neighborhood.tier];
  const districtByte = neighborhood.district === 'showcase' ? 1 : 0;

  const kits: readonly MonumentKit[] =
    neighborhood.tier === 'free'
      ? ['beacon', 'lantern', 'spire']
      : ['beacon', 'lantern', 'spire', 'terrarium', 'vinyl', 'marquee', 'binary'];

  const records: TileRecordInput[] = new Array(safeCount);

  for (let i = 0; i < safeCount; i++) {
    let localX = 0;
    let localY = 0;
    let localZ = 0;

    if (bodyId === 'earth') {
      const r = 3.16 + rand() * 0.34;
      const theta = rand() * TWO_PI;
      const phi = (rand() * 2 - 1) * 0.95;
      const cosPhi = Math.cos(phi);
      localX = r * cosPhi * Math.cos(theta);
      localY = r * Math.sin(phi);
      localZ = r * cosPhi * Math.sin(theta);
    } else if (bodyId === 'moon') {
      const r = 1.4 + rand() * 0.24;
      const theta = rand() * TWO_PI;
      const phi = Math.asin(rand() * 2 - 1) * 0.85;
      const cosPhi = Math.cos(phi);
      localX = r * cosPhi * Math.cos(theta);
      localY = r * Math.sin(phi);
      localZ = r * cosPhi * Math.sin(theta);
    } else if (bodyId === 'mars') {
      const r = 2.36 + rand() * 0.32;
      const theta = rand() * TWO_PI;
      const phi = Math.asin(rand() * 2 - 1) * 0.88;
      const cosPhi = Math.cos(phi);
      localX = r * cosPhi * Math.cos(theta);
      localY = r * Math.sin(phi);
      localZ = r * cosPhi * Math.sin(theta);
    } else if (bodyId === 'saturn') {
      const bandRoll = rand();
      // Keep the Cassini gap subtle between ~6.25 and ~6.45
      const r =
        bandRoll < 0.52
          ? 5.0 + Math.sqrt(rand()) * 1.24
          : 6.46 + Math.sqrt(rand()) * 1.14;
      const theta = rand() * TWO_PI;
      localX = r * Math.cos(theta);
      localY = (rand() - 0.5) * 0.22;
      localZ = r * Math.sin(theta);
    } else {
      // Frontier: wide spherical starfield shell (radius 14..26)
      const u = rand();
      const r = 14 + Math.cbrt(u) * 12;
      const theta = rand() * TWO_PI;
      const phi = Math.acos(2 * rand() - 1) - Math.PI / 2;
      const cosPhi = Math.cos(phi);
      localX = r * cosPhi * Math.cos(theta);
      localY = r * Math.sin(phi);
      localZ = r * cosPhi * Math.sin(theta);
    }

    const palette = PALETTES[Math.floor(rand() * PALETTES.length)]!;
    const rgb = hexToRgb(rand() > 0.35 ? palette.auraHex : neighborhood.accentHex);
    const kit = kits[Math.floor(rand() * kits.length)]!;

    records[i] = {
      localX,
      localY,
      localZ,
      r: rgb.r,
      g: rgb.g,
      b: rgb.b,
      a: 205 + Math.floor(rand() * 51),
      plotId: 1000 + i,
      kitId: monumentKitToId(kit),
      tier: tierByte,
      district: districtByte,
      hasCapsule: rand() < 0.22,
      isAnniversary: rand() < 0.14,
      scale: 0.75 + rand() * 0.75,
      fxId: WEATHER_TO_FX_ID[rand() < 0.2 ? 'aurora' : 'stardust'],
      sparks: Math.floor(Math.pow(rand(), 2) * 180),
      yaw: rand() * TWO_PI,
    };
  }

  return {
    buffer: encodeSectorTile(records),
    anchorCount: records.length,
  };
}

export function encodeGiftLink(plot: PlotRecord): string {
  const json = JSON.stringify(plot);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeGiftLink(encoded: string): PlotRecord | null {
  try {
    const trimmed = encoded.trim();
    if (!trimmed) return null;

    const base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (!isPlotRecord(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isPlotRecord(value: unknown): value is PlotRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<PlotRecord>;
  if (typeof candidate.id !== 'number' || typeof candidate.slug !== 'string') {
    return false;
  }
  if (!candidate.address || typeof candidate.address !== 'object') {
    return false;
  }
  if (!VALID_BODY_IDS.has(candidate.address.bodyId)) {
    return false;
  }
  if (!candidate.recipe || typeof candidate.recipe !== 'object') {
    return false;
  }
  return candidate.recipe.schemaVersion === 1;
}
