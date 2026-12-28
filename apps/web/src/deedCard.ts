import {
  getNeighborhoodByBody,
  getOccasionPreset,
  getPalette,
  type PlotRecord,
} from '@spacetown/shared';

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || (words.length === 1 && words[0] === '')) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          lines[maxLines - 1] = `${lines[maxLines - 1]!.replace(/[.,;:!?]*$/, '')}…`;
          return lines;
        }
      }
      current = word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines;
}

function formatClaimDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Genesis Era';
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function downloadCelestialDeed(plot: PlotRecord): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if webfont loading fails offline
    }
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize 2D canvas for Celestial Deed export.');
  }

  const palette = getPalette(plot.recipe.ribbon.palette);
  const neighborhood = getNeighborhoodByBody(plot.address.bodyId);
  const occasion = getOccasionPreset(plot.recipe.occasion);
  const aura = plot.recipe.atmosphere.auraHex || palette.auraHex;
  const rng = createRng(hashSeed(`${plot.address.code}|${plot.slug}|${plot.id}`));

  // 1. Deep Obsidian Museum Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#05070d');
  bgGrad.addColorStop(0.42, '#080b14');
  bgGrad.addColorStop(1, '#030408');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle nebula wash tinted by plot palette
  const nebulaGrad = ctx.createRadialGradient(540, 390, 40, 540, 390, 620);
  nebulaGrad.addColorStop(0, `${aura}2b`);
  nebulaGrad.addColorStop(0.45, `${palette.secondaryHex}16`);
  nebulaGrad.addColorStop(1, 'rgba(3, 4, 8, 0)');
  ctx.fillStyle = nebulaGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Deterministic Star Speckles
  for (let i = 0; i < 190; i++) {
    const sx = rng() * width;
    const sy = rng() * (height * 0.72);
    const radius = rng() < 0.85 ? 0.6 + rng() * 0.9 : 1.5 + rng() * 1.1;
    const alpha = 0.16 + rng() * 0.68;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fillStyle = i % 11 === 0 ? `${aura}` : `rgba(246, 244, 239, ${alpha.toFixed(2)})`;
    ctx.fill();
  }

  // 3. Concentric Orbital Lines & Stylized Luminous Planetary Arc
  const centerX = width * 0.5;
  const planetCenterY = 515;
  const planetRadius = 212;

  ctx.save();
  for (let i = 0; i < 4; i++) {
    const orbitR = planetRadius + 58 + i * 56;
    ctx.beginPath();
    ctx.arc(centerX, planetCenterY, orbitR, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle =
      i === 1 ? 'rgba(230, 199, 140, 0.24)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = i === 1 ? 1.25 : 1;
    if (i === 2) ctx.setLineDash([4, 8]);
    else ctx.setLineDash([]);
    ctx.stroke();
  }
  ctx.restore();

  // Atmospheric Halo behind planet
  const haloGrad = ctx.createRadialGradient(
    centerX,
    planetCenterY - 24,
    planetRadius * 0.72,
    centerX,
    planetCenterY,
    planetRadius + 95,
  );
  haloGrad.addColorStop(0, `${aura}66`);
  haloGrad.addColorStop(0.55, `${palette.primaryHex}26`);
  haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(centerX, planetCenterY, planetRadius + 95, 0, Math.PI * 2);
  ctx.fill();

  // Planetary Sphere Silhouette + Lit Crescent Arc
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, planetCenterY, planetRadius, 0, Math.PI * 2);
  ctx.clip();

  const sphereGrad = ctx.createRadialGradient(
    centerX - 64,
    planetCenterY - 120,
    24,
    centerX,
    planetCenterY + 40,
    planetRadius * 1.35,
  );
  sphereGrad.addColorStop(0, `${palette.primaryHex}cc`);
  sphereGrad.addColorStop(0.28, `${palette.secondaryHex}66`);
  sphereGrad.addColorStop(0.68, '#0b101b');
  sphereGrad.addColorStop(1, '#04060b');
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(
    centerX - planetRadius,
    planetCenterY - planetRadius,
    planetRadius * 2,
    planetRadius * 2,
  );
  ctx.restore();

  // Crisp luminous rim along top arc
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, planetCenterY, planetRadius, Math.PI * 1.12, Math.PI * 1.88);
  ctx.strokeStyle = aura;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = aura;
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();

  // Optional Saturn Ring Arc
  if (plot.address.bodyId === 'saturn') {
    ctx.save();
    ctx.translate(centerX, planetCenterY - 10);
    ctx.rotate(-0.18);
    ctx.beginPath();
    ctx.ellipse(0, 0, 355, 68, 0, Math.PI * 0.95, Math.PI * 2.05);
    ctx.strokeStyle = 'rgba(230, 199, 140, 0.42)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 386, 76, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Luminous plot beacon marker on the orbital arc
  const markerAngle = Math.PI * 1.38;
  const markerR = planetRadius + 114;
  const mx = centerX + Math.cos(markerAngle) * markerR;
  const my = planetCenterY + Math.sin(markerAngle) * markerR;

  ctx.save();
  const sparkGrad = ctx.createRadialGradient(mx, my, 2, mx, my, 28);
  sparkGrad.addColorStop(0, '#ffffff');
  sparkGrad.addColorStop(0.3, '#e6c78c');
  sparkGrad.addColorStop(1, 'rgba(230, 199, 140, 0)');
  ctx.fillStyle = sparkGrad;
  ctx.beginPath();
  ctx.arc(mx, my, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Fade lower planetary region smoothly into editorial panel
  const fadeMask = ctx.createLinearGradient(0, 470, 0, 690);
  fadeMask.addColorStop(0, 'rgba(5, 7, 13, 0)');
  fadeMask.addColorStop(1, 'rgba(5, 7, 13, 0.96)');
  ctx.fillStyle = fadeMask;
  ctx.fillRect(48, 470, width - 96, 230);

  // 4. Museum Hairline Border Frame
  ctx.strokeStyle = 'rgba(230, 199, 140, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // 5. Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e6c78c';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('SPACETOWN  •  VERIFIED DIGITAL CELESTIAL DEED', centerX, 108);

  ctx.fillStyle = 'rgba(246, 244, 239, 0.5)';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText(
    `${neighborhood.name.toUpperCase()}  •  GENESIS ERA`,
    centerX,
    138,
  );

  // 6. Editorial Headline & Recipient
  ctx.fillStyle = 'rgba(230, 199, 140, 0.9)';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(occasion.label.toUpperCase(), centerX, 558);

  ctx.fillStyle = '#f6f4ef';
  ctx.font = '500 66px "Cormorant Garamond", Georgia, serif';
  const headlineLines = wrapTextLines(
    ctx,
    plot.recipe.dedication.headline || 'Luminous Corner of the Cosmos',
    width - 180,
    2,
  );
  let textY = 626;
  for (const line of headlineLines) {
    ctx.fillText(line, centerX, textY);
    textY += 70;
  }

  const recipient = plot.recipe.dedication.recipientName?.trim();
  const sender = plot.recipe.dedication.senderName?.trim();
  if (recipient || sender) {
    ctx.fillStyle = 'rgba(246, 244, 239, 0.78)';
    ctx.font = '400 22px "Inter", sans-serif';
    const dedicationLine = [
      recipient ? `Dedicated to ${recipient}` : null,
      sender ? `From ${sender}` : null,
    ]
      .filter(Boolean)
      .join('   •   ');
    ctx.fillText(dedicationLine, centerX, textY + 6);
    textY += 44;
  } else {
    textY += 16;
  }

  // 7. Monospace Celestial Address Code Pill
  const codeText = plot.address.code;
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const codeW = Math.min(width - 160, ctx.measureText(codeText).width + 64);
  const pillX = centerX - codeW / 2;
  const pillY = textY + 8;

  drawRoundedRect(ctx, pillX, pillY, codeW, 48, 24);
  ctx.fillStyle = 'rgba(230, 199, 140, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 199, 140, 0.45)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.fillStyle = '#f5deb1';
  ctx.fillText(codeText, centerX, pillY + 31);

  // 8. Metadata Strip (View, Distance, District Vibe, Claimed Date)
  const metaY = pillY + 82;
  const colW = (width - 168) / 2;
  const leftX = 84;
  const rightX = 84 + colW + 24;

  const metaItems = [
    { label: 'HORIZON VIEW', value: plot.viewLabel, x: leftX, y: metaY },
    { label: 'CELESTIAL DISTANCE', value: plot.distanceLabel, x: rightX, y: metaY },
    {
      label: 'DISTRICT CHARACTER',
      value:
        plot.address.district === 'sanctuary'
          ? 'Sanctuary District'
          : 'Showcase District',
      x: leftX,
      y: metaY + 74,
    },
    {
      label: 'OCCASION & CLAIMED',
      value: `${occasion.label}  •  ${formatClaimDate(plot.claimedAt)}`,
      x: rightX,
      y: metaY + 74,
    },
  ];

  ctx.textAlign = 'left';
  for (const item of metaItems) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(item.x, item.y);
    ctx.lineTo(item.x + colW - 12, item.y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(246, 244, 239, 0.45)';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(item.label, item.x, item.y + 22);

    ctx.fillStyle = '#f6f4ef';
    ctx.font = '400 18px "Inter", sans-serif';
    ctx.fillText(item.value, item.x, item.y + 48);
  }

  // 9. Short Letter Excerpt
  const letterText =
    plot.recipe.dedication.letter?.trim() ||
    plot.recipe.ribbon.text ||
    'A quiet corner of the cosmos held in luminous memory.';
  const excerptY = metaY + 170;

  ctx.fillStyle = 'rgba(230, 199, 140, 0.72)';
  ctx.fillRect(84, excerptY - 14, 2.5, 92);

  ctx.fillStyle = 'rgba(246, 244, 239, 0.84)';
  ctx.font = 'italic 400 25px "Cormorant Garamond", Georgia, serif';
  const excerptLines = wrapTextLines(ctx, `“${letterText}”`, width - 200, 3);
  excerptLines.forEach((line, idx) => {
    ctx.fillText(line, 106, excerptY + 12 + idx * 32);
  });

  // 10. Deterministic Coordinate Matrix Block & Footer Mark
  const footerTop = height - 168;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(84, footerTop - 22);
  ctx.lineTo(width - 84, footerTop - 22);
  ctx.stroke();

  // 9x9 Deterministic Matrix Seal
  const matrixSize = 9;
  const cell = 8;
  const matrixX = 84;
  const matrixY = footerTop;
  const matrixSeed = createRng(hashSeed(`${plot.address.sectorId}:${plot.address.slotIndex}:${plot.slug}`));

  for (let row = 0; row < matrixSize; row++) {
    for (let col = 0; col < matrixSize; col++) {
      const isCorner =
        (row < 2 && col < 2) ||
        (row < 2 && col >= matrixSize - 2) ||
        (row >= matrixSize - 2 && col < 2);
      const active = isCorner || matrixSeed() > 0.46;
      if (active) {
        ctx.fillStyle = isCorner ? '#e6c78c' : 'rgba(246, 244, 239, 0.76)';
        ctx.fillRect(matrixX + col * (cell + 2), matrixY + row * (cell + 2), cell, cell);
      }
    }
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(246, 244, 239, 0.48)';
  ctx.font = '400 13px "JetBrains Mono", monospace';
  ctx.fillText(`SECTOR ${plot.address.sectorId.toUpperCase()}`, 194, footerTop + 24);
  ctx.fillText(
    `θ ${plot.address.thetaRad.toFixed(4)} rad  •  φ ${plot.address.phiRad.toFixed(4)} rad`,
    194,
    footerTop + 48,
  );
  ctx.fillText(`REGISTRY ID  #${String(plot.address.slotIndex).padStart(5, '0')}`, 194, footerTop + 72);

  // Right-aligned Spacetown archival wordmark
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f6f4ef';
  ctx.font = '500 34px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('spacetown', width - 84, footerTop + 42);

  ctx.fillStyle = '#e6c78c';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('DIGITAL KEEPSAKE  •  NOT A PHYSICAL LAND CLAIM', width - 84, footerTop + 70);

  // 11. Export clean PNG download
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/png'),
  );

  const safeSlug = (plot.slug || `plot-${plot.id}`).replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `spacetown-deed-${safeSlug}.png`;

  const link = document.createElement('a');
  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } else {
    link.href = canvas.toDataURL('image/png');
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}
