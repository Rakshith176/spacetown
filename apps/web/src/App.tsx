import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Flame,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  decodeGiftLink,
  encodeGiftLink,
  generateFeaturedPlots,
  getNeighborhoodByBody,
  getOccasionPreset,
  NEIGHBORHOODS,
  type BodyId,
  type PlotRecord,
} from '@spacetown/shared';
import { SpaceEngine, type FlightNavState, type PickedOrbitSpot } from '@spacetown/engine';
import { cosmicAudio } from './audio';
import { GiftStudio } from './components/GiftStudio';
import { UnwrapOverlay } from './components/UnwrapOverlay';
import { downloadCelestialDeed } from './deedCard';

type AppMode = 'explore' | 'studio' | 'unwrap';

export default function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpaceEngine | null>(null);

  const [featuredPlots, setFeaturedPlots] = useState<PlotRecord[]>(() =>
    generateFeaturedPlots(),
  );
  const [mode, setMode] = useState<AppMode>('explore');
  const [activeBody, setActiveBody] = useState<BodyId>('earth');
  const [isOverview, setIsOverview] = useState(false);
  const [selectedPlot, setSelectedPlot] = useState<PlotRecord | null>(null);
  const [pickedSpot, setPickedSpot] = useState<PickedOrbitSpot | null>(null);
  const [navFlight, setNavFlight] = useState<FlightNavState | null>(null);
  const [unwrapPlot, setUnwrapPlot] = useState<PlotRecord | null>(null);
  const [isWarping, setIsWarping] = useState(false);
  const [studioSeedPlot, setStudioSeedPlot] = useState<PlotRecord | null>(null);
  const [studioSeedSpot, setStudioSeedSpot] = useState<PickedOrbitSpot | null>(null);
  const [claimedPlot, setClaimedPlot] = useState<PlotRecord | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const studioBodyRef = useRef<BodyId>('earth');
  const studioStageEnteredRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // Initialize headless Three.js SpaceEngine once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const initialPlots = generateFeaturedPlots();
    const engine = new SpaceEngine(host, {
      onSelectPlot: (plot) => {
        setPickedSpot(null);
        setSelectedPlot(plot);
        setActiveBody(plot.address.bodyId);
        cosmicAudio.playWarp();
      },
      onPickEmptySpot: (spot) => {
        if (spot) {
          setSelectedPlot(null);
          setPickedSpot(spot);
          cosmicAudio.playWarp();
        } else {
          setPickedSpot(null);
        }
      },
      onFlightStateChange: (state) => {
        setNavFlight(state);
      },
      onOverviewChange: (overview) => {
        setIsOverview(overview);
        if (overview) {
          setSelectedPlot(null);
          setPickedSpot(null);
        }
      },
      onBodyChange: (bodyId) => {
        setActiveBody(bodyId);
      },
      onUnwrapComplete: () => {
        setIsWarping(false);
      },
    });

    engine.setFeaturedPlots(initialPlots);
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const giftParam = params.get('gift');
    if (giftParam) {
      const gifted = decodeGiftLink(giftParam);
      if (gifted) {
        setUnwrapPlot(gifted);
        setActiveBody(gifted.address.bodyId);
        setMode('unwrap');
        setIsWarping(true);
        engine.enterPlotStage(gifted, true);
      } else {
        engine.focusBody('earth');
      }
    } else {
      engine.focusBody('earth');
    }

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    const nowOn = cosmicAudio.toggle();
    setSoundOn(nowOn);
    showToast(nowOn ? 'Cosmic ambience enabled' : 'Sound muted');
  }, [showToast]);

  const handleFocusOverview = useCallback(() => {
    setSelectedPlot(null);
    setPickedSpot(null);
    setIsOverview(true);
    cosmicAudio.playWarp();
    engineRef.current?.focusOverview();
  }, []);

  const handleFocusBody = useCallback((bodyId: BodyId) => {
    setIsOverview(false);
    setActiveBody(bodyId);
    setSelectedPlot(null);
    setPickedSpot(null);
    cosmicAudio.playWarp();
    engineRef.current?.focusBody(bodyId);
  }, []);

  const handleOpenStudio = useCallback(
    (seedPlot: PlotRecord | null = null, seedSpot: PickedOrbitSpot | null = null) => {
      setClaimedPlot(null);
      setStudioSeedPlot(seedPlot);
      setStudioSeedSpot(seedSpot);
      setSelectedPlot(null);
      setPickedSpot(null);
      setMode('studio');

      const engine = engineRef.current;
      if (!engine) return;
      engine.clearPickedSpot();
      engine.setStageVerticalOffset(window.innerWidth <= 768 ? 0.55 : 0);

      if (seedPlot) {
        studioBodyRef.current = seedPlot.address.bodyId;
        studioStageEnteredRef.current = true;
        setActiveBody(seedPlot.address.bodyId);
        engine.enterPlotStage(seedPlot, false);
      } else if (seedSpot) {
        studioBodyRef.current = seedSpot.bodyId;
        studioStageEnteredRef.current = false;
        setActiveBody(seedSpot.bodyId);
      } else {
        studioBodyRef.current = activeBody;
        studioStageEnteredRef.current = false;
      }
    },
    [activeBody],
  );

  const handleCloseStudio = useCallback(() => {
    setMode('explore');
    setStudioSeedPlot(null);
    setStudioSeedSpot(null);
    studioStageEnteredRef.current = false;
    engineRef.current?.setStageVerticalOffset(0);
    engineRef.current?.exitPlotStage();
    engineRef.current?.focusBody(activeBody);
  }, [activeBody]);

  const handleStudioPreviewPlot = useCallback((plot: PlotRecord) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStageVerticalOffset(window.innerWidth <= 768 ? 0.55 : 0);
    if (!studioStageEnteredRef.current || plot.address.bodyId !== studioBodyRef.current) {
      studioBodyRef.current = plot.address.bodyId;
      studioStageEnteredRef.current = true;
      setActiveBody(plot.address.bodyId);
      engine.enterPlotStage(plot, false);
    } else {
      engine.updateStageRecipe(plot.recipe);
    }
  }, []);

  const handleStudioSelectBody = useCallback((bodyId: BodyId) => {
    studioBodyRef.current = bodyId;
    setActiveBody(bodyId);
  }, []);

  const handleOpenUnwrap = useCallback((plot: PlotRecord) => {
    setSelectedPlot(null);
    setPickedSpot(null);
    setClaimedPlot(null);
    setUnwrapPlot(plot);
    setActiveBody(plot.address.bodyId);
    setMode('unwrap');
    setIsWarping(true);
    cosmicAudio.playUnwrapChime();
    engineRef.current?.setStageVerticalOffset(0);
    engineRef.current?.enterPlotStage(plot, true);
  }, []);

  const handleExitUnwrap = useCallback(() => {
    setMode('explore');
    setIsWarping(false);
    setUnwrapPlot(null);
    if (window.location.search.includes('gift=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('gift');
      window.history.replaceState({}, '', url.toString());
    }
    engineRef.current?.setStageVerticalOffset(0);
    engineRef.current?.exitPlotStage();
    engineRef.current?.focusBody(activeBody);
  }, [activeBody]);

  const handleLeaveSpark = useCallback(() => {
    if (!unwrapPlot) return;
    cosmicAudio.playSpark();
    engineRef.current?.emitSparkBurst(unwrapPlot.recipe.atmosphere.auraHex);
    setUnwrapPlot((prev) =>
      prev ? { ...prev, sparks: prev.sparks + 1 } : null,
    );
    setFeaturedPlots((prev) =>
      prev.map((p) =>
        p.id === unwrapPlot.id ? { ...p, sparks: p.sparks + 1 } : p,
      ),
    );
    showToast('Your spark is now orbiting this monument');
  }, [unwrapPlot, showToast]);

  const handleClaim = useCallback(
    (plot: PlotRecord) => {
      const nextPlots = [plot, ...featuredPlots];
      setFeaturedPlots(nextPlots);
      engineRef.current?.setFeaturedPlots(nextPlots);
      engineRef.current?.setStageVerticalOffset(0);
      cosmicAudio.playSpark();
      engineRef.current?.emitSparkBurst(plot.recipe.atmosphere.auraHex);
      setClaimedPlot(plot);
      setCopiedLink(false);
      setMode('explore');
      engineRef.current?.enterPlotStage(plot, false);
      showToast(
        plot.priceLabel === 'Free'
          ? 'Free plot claimed in Deep Frontier'
          : 'Preview spot reserved — share link ready',
      );
    },
    [featuredPlots, showToast],
  );

  const shareUrl = useMemo(() => {
    if (!claimedPlot) return '';
    const encoded = encodeGiftLink(claimedPlot);
    return `${window.location.origin}${window.location.pathname}?gift=${encoded}`;
  }, [claimedPlot]);

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast('Shareable gift link copied');
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showToast('Copy the link from the box below');
    }
  };

  const handleDownloadClaimedDeed = async () => {
    if (!claimedPlot) return;
    try {
      await downloadCelestialDeed(claimedPlot);
      showToast('Celestial Deed PNG downloaded');
    } catch {
      showToast('Unable to export deed right now');
    }
  };

  const activeNeighborhood = getNeighborhoodByBody(activeBody);
  const selectedNeighborhood = selectedPlot
    ? getNeighborhoodByBody(selectedPlot.address.bodyId)
    : null;
  const selectedOccasion = selectedPlot
    ? getOccasionPreset(selectedPlot.recipe.occasion)
    : null;
  const pickedNeighborhood = pickedSpot
    ? getNeighborhoodByBody(pickedSpot.bodyId)
    : null;

  return (
    <div className="spacetown-app">
      {/* Full-viewport headless Three.js canvas */}
      <div ref={hostRef} className="spacetown-canvas-host" />
      <div className="spacetown-vignette" />

      {/* Explorer HUD */}
      {mode === 'explore' && (
        <div className="hud-layer">
          <header className="top-bar">
            <div className="brand-lockup">
              <div className="brand-orbit-mark" aria-hidden="true" />
              <div className="brand-wordmark">
                <span className="brand-title">SPACETOWN</span>
                <span className="brand-era">
                  {isOverview
                    ? 'Solar System • 8 Worlds'
                    : `${activeNeighborhood.name} • ${activeNeighborhood.distanceLabel}`}
                </span>
              </div>
            </div>

            <div className="top-actions hud-interactive">
              <button
                type="button"
                className="btn btn-glass btn-icon btn-sm"
                onClick={handleToggleSound}
                aria-label={soundOn ? 'Mute cosmic audio' : 'Enable cosmic audio'}
                title={soundOn ? 'Mute cosmic audio' : 'Enable cosmic audio'}
              >
                {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
              <button
                type="button"
                className="btn btn-glass btn-sm"
                onClick={() => {
                  const random =
                    featuredPlots[
                      Math.floor(Math.random() * featuredPlots.length)
                    ];
                  if (random) handleOpenUnwrap(random);
                }}
              >
                <Compass size={14} />
                <span>Surprise Me</span>
              </button>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => handleOpenStudio(null, null)}
              >
                <Sparkles size={14} />
                <span>Gift a Spot</span>
              </button>
            </div>
          </header>

          {/* Non-blocking navigation telemetry pill */}
          {navFlight?.active && (
            <div className="nav-flight-pill glass-panel" aria-live="polite">
              <span className="nav-flight-dot" aria-hidden="true" />
              <span className="nav-flight-label">Navigating to {navFlight.label}</span>
              {navFlight.code && (
                <span className="nav-flight-code font-mono">{navFlight.code}</span>
              )}
            </div>
          )}

          {/* Selected Featured Plot Inspector */}
          {selectedPlot && selectedNeighborhood && selectedOccasion && (
            <aside className="inspector-card glass-panel hud-interactive">
              <div className="inspector-header">
                <div>
                  <div className="eyebrow">
                    {selectedOccasion.emoji} {selectedOccasion.label}
                  </div>
                  <h2 className="inspector-title font-serif">
                    {selectedPlot.recipe.dedication.headline}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => {
                    setSelectedPlot(null);
                    cosmicAudio.playWarp();
                    engineRef.current?.focusBody(activeBody);
                  }}
                  aria-label="Close plot inspector"
                >
                  <X size={16} />
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span className="coord-chip">{selectedPlot.address.code}</span>
                <span
                  className={`badge-vibe ${
                    selectedPlot.address.district === 'sanctuary'
                      ? 'badge-vibe--sanctuary'
                      : 'badge-vibe--showcase'
                  }`}
                >
                  {selectedPlot.address.district}
                </span>
              </div>

              <div className="inspector-meta-grid">
                <div className="meta-box">
                  <div className="meta-label">Neighborhood</div>
                  <div className="meta-value">{selectedNeighborhood.name}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">Tier</div>
                  <div className="meta-value">{selectedPlot.priceLabel}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">View</div>
                  <div className="meta-value">{selectedPlot.viewLabel}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">Sparks</div>
                  <div className="meta-value">
                    <Flame
                      size={12}
                      style={{
                        display: 'inline',
                        verticalAlign: '-1px',
                        marginRight: 4,
                        color: '#e6c78c',
                      }}
                    />
                    {selectedPlot.sparks}
                  </div>
                </div>
              </div>

              {selectedPlot.recipe.dedication.letter && (
                <p className="inspector-letter-preview">
                  “{selectedPlot.recipe.dedication.letter}”
                </p>
              )}

              <div className="inspector-footer">
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ flex: 1 }}
                  onClick={() => handleOpenUnwrap(selectedPlot)}
                >
                  <Sparkles size={14} />
                  <span>Open &amp; Unwrap</span>
                </button>
                <button
                  type="button"
                  className="btn btn-glass"
                  onClick={() => handleOpenStudio(selectedPlot, null)}
                >
                  Customize
                </button>
              </div>
            </aside>
          )}

          {/* Available Empty-Orbit Spot Inspector */}
          {!selectedPlot && pickedSpot && pickedNeighborhood && (
            <aside className="inspector-card glass-panel hud-interactive">
              <div className="inspector-header">
                <div>
                  <div className="eyebrow">Available Coordinate</div>
                  <h2 className="inspector-title font-serif">
                    {pickedNeighborhood.name}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => {
                    setPickedSpot(null);
                    engineRef.current?.clearPickedSpot();
                    cosmicAudio.playWarp();
                    engineRef.current?.focusBody(activeBody);
                  }}
                  aria-label="Clear selected coordinate"
                >
                  <X size={16} />
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span className="coord-chip">{pickedSpot.code}</span>
                <span
                  className={`badge-vibe ${
                    pickedNeighborhood.district === 'sanctuary'
                      ? 'badge-vibe--sanctuary'
                      : 'badge-vibe--showcase'
                  }`}
                >
                  {pickedNeighborhood.district}
                </span>
              </div>

              <div className="inspector-meta-grid">
                <div className="meta-box">
                  <div className="meta-label">View</div>
                  <div className="meta-value">{pickedNeighborhood.viewLabel}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">Price</div>
                  <div className="meta-value">{pickedNeighborhood.priceLabel}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">Distance</div>
                  <div className="meta-value">{pickedNeighborhood.distanceLabel}</div>
                </div>
                <div className="meta-box">
                  <div className="meta-label">Status</div>
                  <div className="meta-value" style={{ color: '#8cd4b0' }}>
                    Unclaimed
                  </div>
                </div>
              </div>

              <div className="inspector-footer">
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ flex: 1 }}
                  onClick={() => handleOpenStudio(null, pickedSpot)}
                >
                  <Sparkles size={14} />
                  <span>Claim This Exact Spot</span>
                </button>
              </div>
            </aside>
          )}

          {/* Bottom Neighborhood Navigation Dock */}
          <nav className="neighborhood-dock-wrap" aria-label="Neighborhoods">
            <div className="dock-hint">
              {isOverview
                ? 'Drag to orbit • Tap any highlighted planet to warp'
                : 'Drag to orbit • Tap any empty orbit to claim • Tap glowing beacons to inspect'}
            </div>
            <div className="neighborhood-dock glass-panel hud-interactive">
              <button
                type="button"
                className={`dock-item ${isOverview ? 'dock-item--active' : ''}`}
                onClick={handleFocusOverview}
              >
                <span
                  className="dock-dot"
                  style={{
                    backgroundColor: '#ffcf6e',
                    boxShadow: isOverview ? '0 0 12px #ffcf6e' : 'none',
                  }}
                />
                <span className="dock-name">Solar System</span>
                <span className="dock-price">8 Worlds</span>
              </button>
              {NEIGHBORHOODS.map((n) => {
                const isActive = !isOverview && activeBody === n.bodyId;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`dock-item ${isActive ? 'dock-item--active' : ''}`}
                    onClick={() => handleFocusBody(n.bodyId)}
                  >
                    <span
                      className="dock-dot"
                      style={{
                        backgroundColor: n.accentHex,
                        boxShadow: isActive ? `0 0 12px ${n.accentHex}` : 'none',
                      }}
                    />
                    <span className="dock-name">{n.name}</span>
                    <span className="dock-price">{n.priceLabel}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Occasion-First Gift Studio */}
      {mode === 'studio' && (
        <GiftStudio
          initialPlot={studioSeedPlot}
          initialBodyId={activeBody}
          initialSpot={studioSeedSpot}
          onClose={handleCloseStudio}
          onPreviewPlot={handleStudioPreviewPlot}
          onSelectBody={handleStudioSelectBody}
          onClaim={handleClaim}
        />
      )}

      {/* 5-Second Cinematic Unwrap Experience */}
      {mode === 'unwrap' && unwrapPlot && (
        <UnwrapOverlay
          plot={unwrapPlot}
          isWarping={isWarping}
          onLeaveSpark={handleLeaveSpark}
          onExploreCosmos={handleExitUnwrap}
          onClaimOwn={() => handleOpenStudio(null, null)}
          onToast={showToast}
        />
      )}

      {/* Claim & Share Modal */}
      {claimedPlot && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setClaimedPlot(null);
            engineRef.current?.exitPlotStage();
            engineRef.current?.focusBody(claimedPlot.address.bodyId);
          }}
        >
          <div
            className="share-modal glass-panel hud-interactive"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inspector-header">
              <div>
                <div className="eyebrow">
                  {claimedPlot.priceLabel === 'Free'
                    ? 'Plot Claimed'
                    : 'Preview Spot Reserved'}
                </div>
                <h2 className="inspector-title font-serif">
                  {claimedPlot.recipe.dedication.headline}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => {
                  setClaimedPlot(null);
                  engineRef.current?.exitPlotStage();
                  engineRef.current?.focusBody(claimedPlot.address.bodyId);
                }}
                aria-label="Close share modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="coord-chip">{claimedPlot.address.code}</div>

            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.68)', lineHeight: 1.55 }}>
              Anyone with this link opens straight into a 5-second cinematic
              unwrap at these exact coordinates—zero app download required.
            </p>

            <div className="share-link-box">
              <div className="share-link-url font-mono">{shareUrl}</div>
              <button
                type="button"
                className="btn btn-glass btn-sm"
                onClick={handleCopyShareUrl}
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-gold"
                style={{ flex: 1 }}
                onClick={() => handleOpenUnwrap(claimedPlot)}
              >
                <Sparkles size={14} />
                <span>Preview Unwrap</span>
              </button>
              <button
                type="button"
                className="btn btn-glass"
                style={{ flex: 1 }}
                onClick={handleDownloadClaimedDeed}
              >
                <Download size={14} />
                <span>Download Deed</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && <div className="toast-pill glass-panel">{toast}</div>}
    </div>
  );
}
