import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Feather,
  Lock,
  Palette,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatCelestialCode,
  getNeighborhoodByBody,
  getOccasionPreset,
  getPalette,
  METAL_FINISHES,
  MONUMENT_CATALOG,
  NEIGHBORHOODS,
  OCCASION_PRESETS,
  PALETTES,
  TERRARIUM_BIOMES,
  WEATHER_OPTIONS,
  type BodyId,
  type MetalFinish,
  type MonumentKit,
  type OccasionId,
  type ParticleWeather,
  type PlotRecord,
  type TerrariumBiome,
} from '@spacetown/shared';
import type { PickedOrbitSpot } from '@spacetown/engine';

export type StudioTab = 'occasion' | 'spot' | 'design' | 'message';

export interface GiftStudioProps {
  initialPlot?: PlotRecord | null;
  initialBodyId?: BodyId;
  initialSpot?: PickedOrbitSpot | null;
  onClose: () => void;
  onPreviewPlot: (plot: PlotRecord) => void;
  onSelectBody: (bodyId: BodyId) => void;
  onClaim: (plot: PlotRecord) => void;
}

interface DraftState {
  occasion: OccasionId;
  bodyId: BodyId;
  kit: MonumentKit;
  biome: TerrariumBiome;
  metalFinish: MetalFinish;
  paletteId: string;
  weather: ParticleWeather;
  ribbonText: string;
  ribbonStyle: 'editorial' | 'kinetic' | 'minimal';
  headline: string;
  recipientName: string;
  senderName: string;
  letter: string;
  visibility: 'public' | 'link_only' | 'passphrase';
  timeCapsuleDate: string;
  slotIndex: number;
  thetaRad: number;
  phiRad: number;
}

function makeSeededSlot(bodyId: BodyId): {
  slotIndex: number;
  thetaRad: number;
  phiRad: number;
} {
  const n = getNeighborhoodByBody(bodyId);
  const slotIndex = Math.min(n.totalSlots, n.claimedCount + 17);
  const thetaRad = Number((((slotIndex * 1.6180339) % 1) * Math.PI * 2).toFixed(4));
  const phiRad = bodyId === 'saturn' ? 0.015 : 0.18;
  return { slotIndex, thetaRad, phiRad };
}

function createInitialDraft(
  initialPlot?: PlotRecord | null,
  initialBodyId?: BodyId,
  initialSpot?: PickedOrbitSpot | null,
): DraftState {
  if (initialPlot) {
    return {
      occasion: initialPlot.recipe.occasion,
      bodyId: initialPlot.address.bodyId,
      kit: initialPlot.recipe.monument.kit,
      biome: initialPlot.recipe.monument.biome ?? 'cherry_blossom',
      metalFinish: initialPlot.recipe.monument.metalFinish,
      paletteId: initialPlot.recipe.ribbon.palette,
      weather: initialPlot.recipe.atmosphere.weather,
      ribbonText: initialPlot.recipe.ribbon.text,
      ribbonStyle: initialPlot.recipe.ribbon.style,
      headline: initialPlot.recipe.dedication.headline,
      recipientName: initialPlot.recipe.dedication.recipientName ?? '',
      senderName: initialPlot.recipe.dedication.senderName ?? '',
      letter: initialPlot.recipe.dedication.letter ?? '',
      visibility: initialPlot.recipe.memoryCore.visibility,
      timeCapsuleDate: initialPlot.recipe.memoryCore.timeCapsuleUnlockAt
        ? initialPlot.recipe.memoryCore.timeCapsuleUnlockAt.slice(0, 10)
        : '',
      slotIndex: initialPlot.address.slotIndex + 1,
      thetaRad: initialPlot.address.thetaRad + 0.14,
      phiRad: initialPlot.address.phiRad,
    };
  }

  const preset = getOccasionPreset('anniversary');
  const bodyId = initialSpot?.bodyId ?? initialBodyId ?? preset.recommendedBody;
  const coords = initialSpot
    ? {
        slotIndex: initialSpot.slotIndex,
        thetaRad: initialSpot.thetaRad,
        phiRad: initialSpot.phiRad,
      }
    : makeSeededSlot(bodyId);

  return {
    occasion: preset.id,
    bodyId,
    kit: preset.monument,
    biome: preset.biome ?? 'cherry_blossom',
    metalFinish: preset.metalFinish,
    paletteId: preset.palette,
    weather: preset.weather,
    ribbonText: preset.ribbonText,
    ribbonStyle: 'editorial',
    headline: preset.headline,
    recipientName: '',
    senderName: '',
    letter: '',
    visibility: 'public',
    timeCapsuleDate: '',
    ...coords,
  };
}

function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  return cleaned || 'celestial-keepsake';
}

export function GiftStudio({
  initialPlot,
  initialBodyId,
  initialSpot,
  onClose,
  onPreviewPlot,
  onSelectBody,
  onClaim,
}: GiftStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('occasion');
  const [draft, setDraft] = useState<DraftState>(() =>
    createInitialDraft(initialPlot, initialBodyId, initialSpot),
  );

  const neighborhood = useMemo(
    () => getNeighborhoodByBody(draft.bodyId),
    [draft.bodyId],
  );
  const palette = useMemo(() => getPalette(draft.paletteId), [draft.paletteId]);
  const preset = useMemo(() => getOccasionPreset(draft.occasion), [draft.occasion]);

  const previewPlot = useMemo<PlotRecord>(() => {
    const codePrefixSlug = neighborhood.codePrefix.toLowerCase().replace('-', '_');
    const altitudeMap: Record<BodyId, number> = {
      earth: 420,
      moon: 120,
      mars: 510,
      saturn: 136800,
      frontier: 42000000,
    };

    const recipientSlug = draft.recipientName.trim()
      ? `${slugify(draft.recipientName)}-${slugify(draft.headline)}`
      : slugify(draft.headline);

    return {
      id: 9000 + draft.slotIndex,
      slug: `${recipientSlug}-${draft.slotIndex}`,
      address: {
        code: formatCelestialCode(draft.bodyId, draft.slotIndex, draft.thetaRad),
        bodyId: draft.bodyId,
        bandId: neighborhood.bandId,
        sectorId: `${codePrefixSlug}_s001`,
        slotIndex: draft.slotIndex,
        thetaRad: draft.thetaRad,
        phiRad: draft.phiRad,
        altitudeKm: altitudeMap[draft.bodyId],
        district: neighborhood.district,
      },
      recipe: {
        schemaVersion: 1,
        occasion: draft.occasion,
        tier: neighborhood.tier,
        monument: {
          kit: draft.kit,
          biome: draft.kit === 'terrarium' ? draft.biome : undefined,
          metalFinish: draft.metalFinish,
          scale: 1.15,
        },
        ribbon: {
          text: draft.ribbonText.trim() || preset.ribbonText,
          style: draft.ribbonStyle,
          palette: palette.id,
        },
        atmosphere: {
          auraHex: palette.auraHex,
          weather: draft.weather,
          charms: ['spark'],
          soundscape: preset.soundscape,
        },
        dedication: {
          headline: draft.headline.trim() || preset.headline,
          recipientName: draft.recipientName.trim() || undefined,
          senderName: draft.senderName.trim() || undefined,
          letter: draft.letter.trim() || undefined,
        },
        memoryCore: {
          visibility: draft.visibility,
          timeCapsuleUnlockAt: draft.timeCapsuleDate
            ? `${draft.timeCapsuleDate}T00:00:00Z`
            : undefined,
        },
      },
      claimedAt: new Date().toISOString(),
      sparks: 1,
      flybys: 1,
      viewLabel: neighborhood.viewLabel,
      distanceLabel: neighborhood.distanceLabel,
      priceLabel: neighborhood.priceLabel,
    };
  }, [draft, neighborhood, palette, preset]);

  useEffect(() => {
    onPreviewPlot(previewPlot);
  }, [previewPlot, onPreviewPlot]);

  const applyOccasion = (occasionId: OccasionId) => {
    const p = getOccasionPreset(occasionId);
    const keepPickedSpot = Boolean(initialSpot);
    const nextBody = keepPickedSpot ? draft.bodyId : p.recommendedBody;
    const coords = keepPickedSpot
      ? {
          slotIndex: draft.slotIndex,
          thetaRad: draft.thetaRad,
          phiRad: draft.phiRad,
        }
      : makeSeededSlot(nextBody);
    setDraft((prev) => ({
      ...prev,
      occasion: p.id,
      bodyId: nextBody,
      kit: p.monument,
      biome: p.biome ?? prev.biome,
      metalFinish: p.metalFinish,
      paletteId: p.palette,
      weather: p.weather,
      ribbonText: p.ribbonText,
      headline: p.headline,
      ...coords,
    }));
    onSelectBody(nextBody);
  };

  const applyNeighborhood = (bodyId: BodyId) => {
    const coords = makeSeededSlot(bodyId);
    setDraft((prev) => ({
      ...prev,
      bodyId,
      ...coords,
    }));
    onSelectBody(bodyId);
  };

  const isFree = neighborhood.tier === 'free';

  return (
    <aside className="studio-drawer glass-panel hud-interactive" aria-label="Gift Studio">
      <div className="studio-drag-handle" aria-hidden="true" />
      <div className="studio-header">
        <div>
          <div className="eyebrow">Gift Studio</div>
          <h2 className="studio-heading">Compose Your Monument</h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          aria-label="Close Gift Studio"
        >
          <X size={16} />
        </button>
      </div>

      <div className="studio-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'occasion'}
          className={`studio-tab ${activeTab === 'occasion' ? 'studio-tab--active' : ''}`}
          onClick={() => setActiveTab('occasion')}
        >
          <Sparkles size={13} />
          <span>Occasion</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'spot'}
          className={`studio-tab ${activeTab === 'spot' ? 'studio-tab--active' : ''}`}
          onClick={() => setActiveTab('spot')}
        >
          <Compass size={13} />
          <span>Spot</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'design'}
          className={`studio-tab ${activeTab === 'design' ? 'studio-tab--active' : ''}`}
          onClick={() => setActiveTab('design')}
        >
          <Palette size={13} />
          <span>Design</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'message'}
          className={`studio-tab ${activeTab === 'message' ? 'studio-tab--active' : ''}`}
          onClick={() => setActiveTab('message')}
        >
          <Feather size={13} />
          <span>Message</span>
        </button>
      </div>

      <div className="studio-body">
        {activeTab === 'occasion' && (
          <div>
            <div className="studio-section-title">
              Director&apos;s Cut Occasion Presets
            </div>
            <div className="studio-grid-2">
              {OCCASION_PRESETS.map((item) => {
                const selected = draft.occasion === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`option-card ${selected ? 'option-card--selected' : ''}`}
                    onClick={() => applyOccasion(item.id)}
                  >
                    <div className="option-card-top">
                      <span className="option-title">
                        {item.emoji} {item.label}
                      </span>
                      {selected && <Check size={13} color="#e6c78c" />}
                    </div>
                    <div className="option-subtitle">{item.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'spot' && (
          <div>
            <div className="studio-section-title">
              Select Celestial Neighborhood
            </div>
            <div className="studio-stack">
              {NEIGHBORHOODS.map((n) => {
                const selected = draft.bodyId === n.bodyId;
                const remaining = Math.max(0, n.totalSlots - n.claimedCount);
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`option-card ${selected ? 'option-card--selected' : ''}`}
                    onClick={() => applyNeighborhood(n.bodyId)}
                  >
                    <div className="option-card-top">
                      <span className="option-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="dock-dot"
                          style={{
                            backgroundColor: n.accentHex,
                            boxShadow: `0 0 10px ${n.accentHex}`,
                          }}
                        />
                        {n.name}
                      </span>
                      <span
                        className={`option-tag ${
                          n.tier === 'free' ? 'option-tag--free' : 'option-tag--premium'
                        }`}
                      >
                        {n.priceLabel}
                      </span>
                    </div>
                    <div className="option-subtitle">{n.tagline}</div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 8,
                        marginTop: 6,
                      }}
                    >
                      <span
                        className={`badge-vibe ${
                          n.district === 'sanctuary'
                            ? 'badge-vibe--sanctuary'
                            : 'badge-vibe--showcase'
                        }`}
                      >
                        {n.district}
                      </span>
                      <span className="coord-chip" style={{ fontSize: 10 }}>
                        {n.viewLabel}
                      </span>
                      <span className="studio-price-note" style={{ marginLeft: 'auto' }}>
                        {remaining.toLocaleString()} open
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'design' && (
          <>
            <div>
              <div className="studio-section-title">3D Monument Kit</div>
              <div className="studio-stack">
                {MONUMENT_CATALOG.map((kit) => {
                  const selected = draft.kit === kit.id;
                  return (
                    <button
                      key={kit.id}
                      type="button"
                      className={`option-card ${selected ? 'option-card--selected' : ''}`}
                      onClick={() => setDraft((prev) => ({ ...prev, kit: kit.id }))}
                    >
                      <div className="option-card-top">
                        <span className="option-title">{kit.label}</span>
                        <span
                          className={`option-tag ${
                            kit.premiumOnly ? 'option-tag--premium' : 'option-tag--free'
                          }`}
                        >
                          {kit.premiumOnly ? 'Premium' : 'Free'}
                        </span>
                      </div>
                      <div className="option-subtitle">{kit.tagline}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {draft.kit === 'terrarium' && (
              <div>
                <div className="studio-section-title">Terrarium Biome</div>
                <div className="swatch-row">
                  {TERRARIUM_BIOMES.map((biome) => (
                    <button
                      key={biome.id}
                      type="button"
                      className={`swatch-pill ${
                        draft.biome === biome.id ? 'swatch-pill--selected' : ''
                      }`}
                      onClick={() => setDraft((prev) => ({ ...prev, biome: biome.id }))}
                    >
                      {biome.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="studio-section-title">Metal Finish</div>
              <div className="swatch-row">
                {METAL_FINISHES.map((finish) => (
                  <button
                    key={finish.id}
                    type="button"
                    className={`swatch-pill ${
                      draft.metalFinish === finish.id ? 'swatch-pill--selected' : ''
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, metalFinish: finish.id }))
                    }
                  >
                    <span
                      className="swatch-dot"
                      style={{ backgroundColor: finish.hex }}
                    />
                    <span>{finish.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="studio-section-title">Curated Palette</div>
              <div className="swatch-row">
                {PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    className={`swatch-pill ${
                      draft.paletteId === pal.id ? 'swatch-pill--selected' : ''
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, paletteId: pal.id }))
                    }
                  >
                    <span
                      className="swatch-dot"
                      style={{
                        background: `linear-gradient(135deg, ${pal.primaryHex}, ${pal.secondaryHex})`,
                      }}
                    />
                    <span>{pal.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="studio-section-title">Particle Weather</div>
              <div className="swatch-row">
                {WEATHER_OPTIONS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`swatch-pill ${
                      draft.weather === w.id ? 'swatch-pill--selected' : ''
                    }`}
                    onClick={() => setDraft((prev) => ({ ...prev, weather: w.id }))}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <div className="field-label">
                <span>Orbiting Text Ribbon</span>
                <span className="font-mono" style={{ fontSize: 10 }}>
                  {draft.ribbonText.length}/54
                </span>
              </div>
              <input
                type="text"
                maxLength={54}
                className="field-input"
                placeholder="ANOTHER GOLDEN ORBIT AROUND THE SUN"
                value={draft.ribbonText}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, ribbonText: e.target.value }))
                }
              />
            </div>
          </>
        )}

        {activeTab === 'message' && (
          <>
            <div className="studio-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="studio-recipient">
                  For (Recipient)
                </label>
                <input
                  id="studio-recipient"
                  type="text"
                  maxLength={40}
                  className="field-input"
                  placeholder="Maya"
                  value={draft.recipientName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, recipientName: e.target.value }))
                  }
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="studio-sender">
                  From (Sender)
                </label>
                <input
                  id="studio-sender"
                  type="text"
                  maxLength={40}
                  className="field-input"
                  placeholder="Dev"
                  value={draft.senderName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, senderName: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="studio-headline">
                Editorial Headline
              </label>
              <input
                id="studio-headline"
                type="text"
                maxLength={64}
                className="field-input"
                placeholder={preset.headline}
                value={draft.headline}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, headline: e.target.value }))
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="studio-letter">
                Memory Core Letter
              </label>
              <textarea
                id="studio-letter"
                maxLength={500}
                className="field-textarea"
                placeholder="Write a note sealed inside this celestial monument..."
                value={draft.letter}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, letter: e.target.value }))
                }
              />
            </div>

            <div className="field-group">
              <div className="field-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Lock size={11} /> Memory Core Privacy
                </span>
              </div>
              <div className="segmented-control">
                {(['public', 'link_only', 'passphrase'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`segmented-item ${
                      draft.visibility === mode ? 'segmented-item--active' : ''
                    }`}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, visibility: mode }))
                    }
                  >
                    {mode === 'public'
                      ? 'Public'
                      : mode === 'link_only'
                        ? 'Link-Only'
                        : 'Passphrase'}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="studio-capsule">
                <span>Time Capsule Unlock Date (Optional)</span>
              </label>
              <input
                id="studio-capsule"
                type="date"
                className="field-input"
                value={draft.timeCapsuleDate}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    timeCapsuleDate: e.target.value,
                  }))
                }
              />
            </div>
          </>
        )}
      </div>

      <div className="studio-footer">
        <div className="studio-price-row">
          <span className="coord-chip">{previewPlot.address.code}</span>
          <span className="studio-price-note">
            {isFree
              ? 'Free Genesis Starter'
              : `${neighborhood.priceLabel} • Preview Claim`}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-gold btn-block"
          onClick={() => onClaim(previewPlot)}
        >
          <Sparkles size={15} />
          <span>
            {isFree
              ? 'Claim & Generate Gift Link'
              : 'Preview Claim — No Card Charged'}
          </span>
        </button>
      </div>
    </aside>
  );
}
