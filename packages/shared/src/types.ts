export type BodyId = 'earth' | 'moon' | 'mars' | 'saturn' | 'frontier';

export type DistrictVibe = 'sanctuary' | 'showcase';

export type PlotTier = 'free' | 'prime' | 'signature' | 'prestige';

export type OccasionId =
  | 'birthday'
  | 'anniversary'
  | 'wedding'
  | 'newborn'
  | 'memorial'
  | 'friends'
  | 'achievement'
  | 'just_because';

export type MonumentKit =
  | 'beacon'
  | 'lantern'
  | 'spire'
  | 'terrarium'
  | 'vinyl'
  | 'marquee'
  | 'binary';

export type TerrariumBiome =
  | 'lighthouse'
  | 'cherry_blossom'
  | 'pine_peak'
  | 'floating_isle';

export type MetalFinish = 'obsidian' | 'brushed_gold' | 'titanium' | 'rose_gold';

export type ParticleWeather =
  | 'none'
  | 'stardust'
  | 'embers'
  | 'petals'
  | 'fireflies'
  | 'confetti'
  | 'aurora';

export interface CelestialAddress {
  code: string;
  bodyId: BodyId;
  bandId: string;
  sectorId: string;
  slotIndex: number;
  thetaRad: number;
  phiRad: number;
  altitudeKm: number;
  district: DistrictVibe;
}

export interface LivingPlotRecipe {
  schemaVersion: 1;
  occasion: OccasionId;
  tier: PlotTier;
  monument: {
    kit: MonumentKit;
    biome?: TerrariumBiome;
    metalFinish: MetalFinish;
    scale: number;
  };
  ribbon: {
    text: string;
    style: 'editorial' | 'kinetic' | 'minimal';
    palette: string;
  };
  atmosphere: {
    auraHex: string;
    weather: ParticleWeather;
    charms: string[];
    soundscape: string;
  };
  dedication: {
    headline: string;
    recipientName?: string;
    senderName?: string;
    letter?: string;
    statusPulse?: string;
  };
  memoryCore: {
    visibility: 'public' | 'link_only' | 'passphrase';
    timeCapsuleUnlockAt?: string;
  };
}

export interface PlotRecord {
  id: number;
  slug: string;
  address: CelestialAddress;
  recipe: LivingPlotRecipe;
  claimedAt: string;
  sparks: number;
  flybys: number;
  viewLabel: string;
  distanceLabel: string;
  priceLabel: string;
}

export interface NeighborhoodDef {
  id: string;
  bodyId: BodyId;
  name: string;
  codePrefix: string;
  tagline: string;
  tier: PlotTier;
  priceLabel: string;
  district: DistrictVibe;
  totalSlots: number;
  claimedCount: number;
  distanceLabel: string;
  viewLabel: string;
  accentHex: string;
  bandId: string;
}

export interface PaletteDef {
  id: string;
  name: string;
  primaryHex: string;
  secondaryHex: string;
  auraHex: string;
  ribbonTextHex: string;
}

export interface OccasionPreset {
  id: OccasionId;
  label: string;
  emoji: string;
  description: string;
  recommendedBody: BodyId;
  monument: MonumentKit;
  biome?: TerrariumBiome;
  metalFinish: MetalFinish;
  palette: string;
  weather: ParticleWeather;
  ribbonText: string;
  headline: string;
  soundscape: string;
}

export interface TileDecodeResult {
  magic: string;
  version: number;
  recordCount: number;
  positions: Float32Array;
  colors: Float32Array;
  plotIds: Uint32Array;
  kitIds: Uint8Array;
  flags: Uint8Array;
  scales: Float32Array;
  sparks: Uint16Array;
}
