import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  encodeGiftLink,
  getNeighborhoodByBody,
  getOccasionPreset,
  type PlotRecord,
} from '@spacetown/shared';
import { downloadCelestialDeed } from '../deedCard';

export interface UnwrapOverlayProps {
  plot: PlotRecord;
  isWarping: boolean;
  onLeaveSpark: () => void;
  onExploreCosmos: () => void;
  onClaimOwn: () => void;
  onToast: (message: string) => void;
}

export function UnwrapOverlay({
  plot,
  isWarping,
  onLeaveSpark,
  onExploreCosmos,
  onClaimOwn,
  onToast,
}: UnwrapOverlayProps) {
  const [hudHidden, setHudHidden] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const neighborhood = getNeighborhoodByBody(plot.address.bodyId);
  const occasion = getOccasionPreset(plot.recipe.occasion);
  const recipient = plot.recipe.dedication.recipientName?.trim();
  const sender = plot.recipe.dedication.senderName?.trim();

  const handleCopyGiftLink = async () => {
    const encoded = encodeGiftLink(plot);
    const url = `${window.location.origin}${window.location.pathname}?gift=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      onToast('Gift link copied to clipboard');
    } catch {
      onToast('Gift link ready in address bar');
    }
  };

  const handleDownloadDeed = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadCelestialDeed(plot);
      onToast('Celestial Deed PNG downloaded');
    } catch {
      onToast('Unable to export deed right now');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="unwrap-overlay">
      {/* Top Bar */}
      <div className="unwrap-topbar">
        <button
          type="button"
          className="btn btn-glass btn-sm hud-interactive"
          onClick={onExploreCosmos}
        >
          <Compass size={14} />
          <span>Explore Cosmos</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-glass btn-sm hud-interactive"
            onClick={() => setHudHidden((prev) => !prev)}
            title={hudHidden ? 'Show Overlay' : 'Hide HUD for pure viewing'}
          >
            {hudHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>{hudHidden ? 'Show HUD' : 'Pure View'}</span>
          </button>
        </div>
      </div>

      {/* 5-second Warp Intro Banner */}
      {isWarping && !hudHidden && (
        <div className="unwrap-approach-banner">
          <div className="unwrap-approach-code">
            Approaching {neighborhood.codePrefix} • {neighborhood.name}
          </div>
          <div className="unwrap-approach-place">
            {plot.address.code}
          </div>
          <div className="coord-chip" style={{ marginTop: 4 }}>
            {plot.viewLabel} • {plot.distanceLabel}
          </div>
        </div>
      )}

      {/* Revealed Editorial Card + Expandable Memory Core Drawer */}
      <div
        className={`unwrap-reveal-wrap ${
          isWarping || hudHidden ? 'unwrap-reveal-wrap--hidden' : ''
        }`}
      >
        <div className="unwrap-editorial-card glass-panel hud-interactive">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span className="eyebrow">
              {occasion.emoji} {occasion.label}
            </span>
            <span className="coord-chip">{plot.address.code}</span>
          </div>

          <h1 className="unwrap-headline">
            {plot.recipe.dedication.headline}
          </h1>

          {(recipient || sender) && (
            <div className="unwrap-fromto">
              {recipient && (
                <span>
                  For <strong>{recipient}</strong>
                </span>
              )}
              {recipient && sender && <span>•</span>}
              {sender && (
                <span>
                  From <strong>{sender}</strong>
                </span>
              )}
            </div>
          )}

          <div className="unwrap-actions">
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={onLeaveSpark}
            >
              <Flame size={14} />
              <span>Leave a Spark ({plot.sparks})</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMemoryOpen((prev) => !prev)}
            >
              {memoryOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              <span>{memoryOpen ? 'Hide Memory Core' : 'Open Memory Core'}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleDownloadDeed}
              disabled={downloading}
            >
              <Download size={14} />
              <span>{downloading ? 'Rendering…' : 'Download Deed'}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleCopyGiftLink}
            >
              <Copy size={14} />
              <span>Copy Gift Link</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClaimOwn}
            >
              <Sparkles size={14} />
              <span>Claim Your Own</span>
            </button>
          </div>
        </div>

        {memoryOpen && (
          <div className="memory-core-drawer glass-panel hud-interactive">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span className="eyebrow">Memory Core</span>
              <span
                className={`badge-vibe ${
                  plot.address.district === 'sanctuary'
                    ? 'badge-vibe--sanctuary'
                    : 'badge-vibe--showcase'
                }`}
              >
                {plot.address.district}
              </span>
            </div>

            {plot.recipe.dedication.letter ? (
              <p className="memory-letter">{plot.recipe.dedication.letter}</p>
            ) : (
              <p className="memory-letter" style={{ opacity: 0.72 }}>
                “{plot.recipe.ribbon.text}”
              </p>
            )}

            <div className="memory-stats">
              <span className="coord-chip">{plot.viewLabel}</span>
              <span className="coord-chip">{plot.distanceLabel}</span>
              <span className="coord-chip">{plot.sparks} Sparks</span>
              <span className="coord-chip">{plot.flybys} Flybys</span>
              {plot.recipe.memoryCore.timeCapsuleUnlockAt && (
                <span className="coord-chip" style={{ color: '#e6c78c' }}>
                  <Lock size={11} />
                  Vault {plot.recipe.memoryCore.timeCapsuleUnlockAt.slice(0, 10)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
