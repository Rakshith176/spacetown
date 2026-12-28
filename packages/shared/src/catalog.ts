import type {
  BodyId,
  MetalFinish,
  MonumentKit,
  NeighborhoodDef,
  OccasionId,
  OccasionPreset,
  PaletteDef,
  ParticleWeather,
  TerrariumBiome,
} from './types';

export const PALETTES: PaletteDef[] = [
  {
    id: 'rose_gold',
    name: 'Rose Gold',
    primaryHex: '#E8A598',
    secondaryHex: '#C77D6E',
    auraHex: '#F4B8A8',
    ribbonTextHex: '#FFF5F2',
  },
  {
    id: 'aurora_emerald',
    name: 'Aurora Emerald',
    primaryHex: '#5CE0B8',
    secondaryHex: '#1F9E7A',
    auraHex: '#7EF5D0',
    ribbonTextHex: '#EEFFF9',
  },
  {
    id: 'solar_amber',
    name: 'Solar Amber',
    primaryHex: '#F5B94C',
    secondaryHex: '#C97B18',
    auraHex: '#FFD27D',
    ribbonTextHex: '#FFF9EC',
  },
  {
    id: 'lunar_silver',
    name: 'Lunar Silver',
    primaryHex: '#D8E2F0',
    secondaryHex: '#8E9EB8',
    auraHex: '#EEF4FF',
    ribbonTextHex: '#FFFFFF',
  },
  {
    id: 'midnight_violet',
    name: 'Midnight Violet',
    primaryHex: '#B689FF',
    secondaryHex: '#6F42C1',
    auraHex: '#CFAEFF',
    ribbonTextHex: '#F7F2FF',
  },
  {
    id: 'champagne_ice',
    name: 'Champagne Ice',
    primaryHex: '#F3DFC1',
    secondaryHex: '#B7C9D6',
    auraHex: '#FFF0D9',
    ribbonTextHex: '#FFFDF8',
  },
];

export const NEIGHBORHOODS: NeighborhoodDef[] = [
  {
    id: 'earthrise_row',
    bodyId: 'earth',
    name: 'Earthrise Row',
    codePrefix: 'LEO-01',
    tagline: 'Sunlit low-Earth orbit where every cosmic journey begins.',
    tier: 'prime',
    priceLabel: '$89',
    district: 'showcase',
    totalSlots: 2400,
    claimedCount: 1842,
    distanceLabel: '420 km above Earth',
    viewLabel: 'Direct Earthrise Horizon',
    accentHex: '#5EA8FF',
    bandId: 'leo_earthrise',
  },
  {
    id: 'tranquility_rim',
    bodyId: 'moon',
    name: 'Tranquility Rim',
    codePrefix: 'LUN-04',
    tagline: 'A quiet silver ridge overlooking the blue marble from afar.',
    tier: 'prestige',
    priceLabel: '$49',
    district: 'sanctuary',
    totalSlots: 3600,
    claimedCount: 2115,
    distanceLabel: '384,400 km away',
    viewLabel: 'Lunar Horizon & Earthshine',
    accentHex: '#D8E2F0',
    bandId: 'lun_tranquility_rim',
  },
  {
    id: 'cassini_edge',
    bodyId: 'saturn',
    name: 'Cassini Edge',
    codePrefix: 'SAT-R3',
    tagline: 'Front-row sanctuary suspended along Saturn’s luminous ice rings.',
    tier: 'signature',
    priceLabel: '$129',
    district: 'sanctuary',
    totalSlots: 1200,
    claimedCount: 964,
    distanceLabel: '1.38B km away',
    viewLabel: 'Inside Saturn’s Ring Shadow',
    accentHex: '#F5B94C',
    bandId: 'sat_cassini_edge',
  },
  {
    id: 'red_orbit',
    bodyId: 'mars',
    name: 'Red Orbit',
    codePrefix: 'MRS-02',
    tagline: 'High-contrast frontier above rust canyons and twin moons.',
    tier: 'prime',
    priceLabel: '$39',
    district: 'showcase',
    totalSlots: 3000,
    claimedCount: 1418,
    distanceLabel: '225M km away',
    viewLabel: 'Olympus Mons Sunrise Arc',
    accentHex: '#E07A5F',
    bandId: 'mrs_red_orbit',
  },
  {
    id: 'deep_frontier',
    bodyId: 'frontier',
    name: 'Deep Frontier',
    codePrefix: 'FRN-09',
    tagline: 'Open starfield expanse where anyone can stake a luminous keepsake.',
    tier: 'free',
    priceLabel: 'Free',
    district: 'sanctuary',
    totalSlots: 50000,
    claimedCount: 14820,
    distanceLabel: '4.2 ly sector',
    viewLabel: 'Unbroken Nebula Starfield',
    accentHex: '#B689FF',
    bandId: 'free_nebula_a',
  },
];

export const OCCASION_PRESETS: OccasionPreset[] = [
  {
    id: 'birthday',
    label: 'Birthday',
    emoji: '🎂',
    description: 'Bright orbital celebration with kinetic ribbons and confetti stardust.',
    recommendedBody: 'earth',
    monument: 'marquee',
    metalFinish: 'brushed_gold',
    palette: 'solar_amber',
    weather: 'confetti',
    ribbonText: 'ANOTHER GOLDEN ORBIT AROUND THE SUN',
    headline: 'Happy Orbit Day',
    soundscape: 'warm_synth_sparkle',
  },
  {
    id: 'anniversary',
    label: 'Anniversary',
    emoji: '💫',
    description: 'Twin cores in slow harmonic orbit framed by warm rose-gold light.',
    recommendedBody: 'saturn',
    monument: 'binary',
    metalFinish: 'rose_gold',
    palette: 'rose_gold',
    weather: 'stardust',
    ribbonText: 'STILL MY FAVORITE COORDINATE IN THE UNIVERSE',
    headline: 'Two Orbits, One Gravity',
    soundscape: 'velvet_piano_drift',
  },
  {
    id: 'wedding',
    label: 'Wedding & Proposal',
    emoji: '💍',
    description: 'A crystalline keepsake sealed in Saturn’s rings for forever milestones.',
    recommendedBody: 'saturn',
    monument: 'terrarium',
    biome: 'cherry_blossom',
    metalFinish: 'rose_gold',
    palette: 'champagne_ice',
    weather: 'petals',
    ribbonText: 'FROM THIS MOMENT THROUGH EVERY CONSTELLATION',
    headline: 'Always & Beyond',
    soundscape: 'celestial_strings',
  },
  {
    id: 'newborn',
    label: 'Newborn',
    emoji: '🌙',
    description: 'Gentle firefly lantern welcoming a brand-new traveler to the cosmos.',
    recommendedBody: 'moon',
    monument: 'lantern',
    metalFinish: 'titanium',
    palette: 'lunar_silver',
    weather: 'fireflies',
    ribbonText: 'WELCOME TO THE UNIVERSE LITTLE STARLIGHT',
    headline: 'First Light in Orbit',
    soundscape: 'lullaby_chime',
  },
  {
    id: 'memorial',
    label: 'Memorial',
    emoji: '🕯️',
    description: 'A serene sanctuary beacon that glows brighter with every visitor spark.',
    recommendedBody: 'moon',
    monument: 'terrarium',
    biome: 'lighthouse',
    metalFinish: 'obsidian',
    palette: 'aurora_emerald',
    weather: 'embers',
    ribbonText: 'LIGHT THAT NEVER LEAVES THE SKY',
    headline: 'Forever Held in Starlight',
    soundscape: 'quiet_harp_horizon',
  },
  {
    id: 'friends',
    label: 'Friends & Crew',
    emoji: '🪩',
    description: 'Spinning holo-vinyl monument for inside jokes, late nights, and crews.',
    recommendedBody: 'earth',
    monument: 'vinyl',
    metalFinish: 'obsidian',
    palette: 'midnight_violet',
    weather: 'aurora',
    ribbonText: 'NO MATTER THE TIME ZONE WE SHARE THIS SKY',
    headline: 'Day-One Frequency',
    soundscape: 'lofi_vinyl_orbit',
  },
  {
    id: 'achievement',
    label: 'Achievement',
    emoji: '🏆',
    description: 'Faceted crystal spire marking graduations, launches, and bold leaps.',
    recommendedBody: 'mars',
    monument: 'spire',
    metalFinish: 'brushed_gold',
    palette: 'solar_amber',
    weather: 'stardust',
    ribbonText: 'BUILT BEYOND THE EDGE OF THE MAP',
    headline: 'New Horizon Claimed',
    soundscape: 'triumphant_pad',
  },
  {
    id: 'just_because',
    label: 'Just Because',
    emoji: '✨',
    description: 'An unprompted pocket of quiet beauty for someone on your mind.',
    recommendedBody: 'frontier',
    monument: 'beacon',
    metalFinish: 'titanium',
    palette: 'aurora_emerald',
    weather: 'stardust',
    ribbonText: 'SAVED A QUIET CORNER OF SPACE FOR YOU',
    headline: 'Thought of You Tonight',
    soundscape: 'ambient_nebula_hum',
  },
];

export const MONUMENT_CATALOG: Array<{
  id: MonumentKit;
  label: string;
  tagline: string;
  premiumOnly: boolean;
}> = [
  {
    id: 'beacon',
    label: 'Orbital Beacon',
    tagline: 'Minimalist sunlit prism casting a clean signal pulse.',
    premiumOnly: false,
  },
  {
    id: 'lantern',
    label: 'Celestial Lantern',
    tagline: 'Warm zero-G paper-glass lantern suspended in quiet light.',
    premiumOnly: false,
  },
  {
    id: 'spire',
    label: 'Crystal Spire',
    tagline: 'Faceted monolith catching real-time planetary reflections.',
    premiumOnly: false,
  },
  {
    id: 'terrarium',
    label: 'Glass Terrarium',
    tagline: 'Miniature living biome sealed inside refracting obsidian glass.',
    premiumOnly: true,
  },
  {
    id: 'vinyl',
    label: 'Holo-Vinyl Disc',
    tagline: 'Translucent spinning record radiating concentric frequency rings.',
    premiumOnly: true,
  },
  {
    id: 'marquee',
    label: 'Orbital Marquee',
    tagline: 'Architectural floating frame built for bold showcase dedications.',
    premiumOnly: true,
  },
  {
    id: 'binary',
    label: 'Binary Twin Cores',
    tagline: 'Two counter-orbiting luminous spheres bound in shared gravity.',
    premiumOnly: true,
  },
];

export const METAL_FINISHES: Array<{
  id: MetalFinish;
  label: string;
  hex: string;
}> = [
  { id: 'obsidian', label: 'Obsidian', hex: '#1B1F2A' },
  { id: 'brushed_gold', label: 'Brushed Gold', hex: '#D4AF37' },
  { id: 'titanium', label: 'Titanium', hex: '#9BA6B8' },
  { id: 'rose_gold', label: 'Rose Gold', hex: '#D99B8C' },
];

export const WEATHER_OPTIONS: Array<{
  id: ParticleWeather;
  label: string;
}> = [
  { id: 'none', label: 'Clear Vacuum' },
  { id: 'stardust', label: 'Golden Stardust' },
  { id: 'embers', label: 'Drifting Embers' },
  { id: 'petals', label: 'Zero-G Petals' },
  { id: 'fireflies', label: 'Lantern Fireflies' },
  { id: 'confetti', label: 'Prism Confetti' },
  { id: 'aurora', label: 'Aurora Veil' },
];

export const TERRARIUM_BIOMES: Array<{
  id: TerrariumBiome;
  label: string;
}> = [
  { id: 'lighthouse', label: 'Lighthouse Rock' },
  { id: 'cherry_blossom', label: 'Cherry Blossom' },
  { id: 'pine_peak', label: 'Alpine Pine Peak' },
  { id: 'floating_isle', label: 'Floating Isle' },
];

export function getPalette(id: string): PaletteDef {
  return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0]!;
}

export function getNeighborhoodByBody(bodyId: BodyId): NeighborhoodDef {
  return (
    NEIGHBORHOODS.find((neighborhood) => neighborhood.bodyId === bodyId) ??
    NEIGHBORHOODS[0]!
  );
}

export function getOccasionPreset(id: OccasionId): OccasionPreset {
  return OCCASION_PRESETS.find((preset) => preset.id === id) ?? OCCASION_PRESETS[0]!;
}
