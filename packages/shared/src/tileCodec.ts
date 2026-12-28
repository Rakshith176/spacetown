import type { MonumentKit, TileDecodeResult } from './types';

export const TILE_MAGIC = 'SPT1';
export const TILE_HEADER_BYTES = 16;
export const TILE_RECORD_BYTES = 32;

const TILE_VERSION = 1;
const TWO_PI = Math.PI * 2;

const MONUMENT_KIT_ORDER: readonly MonumentKit[] = [
  'beacon',
  'lantern',
  'spire',
  'terrarium',
  'vinyl',
  'marquee',
  'binary',
];

export interface TileRecordInput {
  localX: number;
  localY: number;
  localZ: number;
  r: number;
  g: number;
  b: number;
  a: number;
  plotId: number;
  kitId: number;
  tier: number;
  district: number;
  hasCapsule: boolean;
  isAnniversary: boolean;
  scale: number;
  fxId: number;
  sparks: number;
  yaw: number;
}

export function monumentKitToId(kit: MonumentKit): number {
  const idx = MONUMENT_KIT_ORDER.indexOf(kit);
  return idx >= 0 ? idx : 0;
}

export function idToMonumentKit(id: number): MonumentKit {
  return MONUMENT_KIT_ORDER[id] ?? 'beacon';
}

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clampUint16(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(65535, Math.round(value)));
}

export function encodeSectorTile(records: TileRecordInput[]): ArrayBuffer {
  const recordCount = records.length;
  const buffer = new ArrayBuffer(TILE_HEADER_BYTES + recordCount * TILE_RECORD_BYTES);
  const view = new DataView(buffer);

  // Header (16 bytes, little-endian)
  for (let i = 0; i < 4; i++) {
    view.setUint8(i, TILE_MAGIC.charCodeAt(i));
  }
  view.setUint16(4, TILE_VERSION, true);
  view.setUint16(6, 0, true);
  view.setUint32(8, recordCount >>> 0, true);
  view.setUint32(12, 0, true);

  for (let i = 0; i < recordCount; i++) {
    const rec = records[i]!;
    const offset = TILE_HEADER_BYTES + i * TILE_RECORD_BYTES;

    view.setFloat32(offset, rec.localX, true);
    view.setFloat32(offset + 4, rec.localY, true);
    view.setFloat32(offset + 8, rec.localZ, true);

    const isNormalized = rec.r <= 1 && rec.g <= 1 && rec.b <= 1 && rec.a <= 1;
    const colorScale = isNormalized ? 255 : 1;
    view.setUint8(offset + 12, clampByte(rec.r * colorScale));
    view.setUint8(offset + 13, clampByte(rec.g * colorScale));
    view.setUint8(offset + 14, clampByte(rec.b * colorScale));
    view.setUint8(offset + 15, clampByte(rec.a * colorScale));

    view.setUint32(offset + 16, rec.plotId >>> 0, true);
    view.setUint8(offset + 20, clampByte(rec.kitId));

    const flagsByte =
      (rec.tier & 0x03) |
      ((rec.district & 0x01) << 2) |
      ((rec.hasCapsule ? 1 : 0) << 3) |
      ((rec.isAnniversary ? 1 : 0) << 4);
    view.setUint8(offset + 21, flagsByte);

    view.setUint8(offset + 22, clampByte(rec.scale * 64));
    view.setUint8(offset + 23, clampByte(rec.fxId));
    view.setUint16(offset + 24, clampUint16(rec.sparks), true);

    const wrappedYaw = ((rec.yaw % TWO_PI) + TWO_PI) % TWO_PI;
    view.setUint16(offset + 26, clampUint16((wrappedYaw / TWO_PI) * 65535), true);
    view.setUint32(offset + 28, 0, true);
  }

  return buffer;
}

export function decodeSectorTile(buffer: ArrayBuffer): TileDecodeResult {
  if (buffer.byteLength < TILE_HEADER_BYTES) {
    throw new Error(`Invalid sector tile: expected at least ${TILE_HEADER_BYTES} bytes.`);
  }

  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );

  if (magic !== TILE_MAGIC) {
    throw new Error(`Invalid sector tile magic "${magic}", expected "${TILE_MAGIC}".`);
  }

  const version = view.getUint16(4, true);
  const recordCount = view.getUint32(8, true);
  const expectedBytes = TILE_HEADER_BYTES + recordCount * TILE_RECORD_BYTES;

  if (buffer.byteLength < expectedBytes) {
    throw new Error(
      `Truncated sector tile: expected ${expectedBytes} bytes for ${recordCount} records, got ${buffer.byteLength}.`,
    );
  }

  const positions = new Float32Array(recordCount * 3);
  const colors = new Float32Array(recordCount * 3);
  const plotIds = new Uint32Array(recordCount);
  const kitIds = new Uint8Array(recordCount);
  const flags = new Uint8Array(recordCount);
  const scales = new Float32Array(recordCount);
  const sparks = new Uint16Array(recordCount);

  for (let i = 0; i < recordCount; i++) {
    const offset = TILE_HEADER_BYTES + i * TILE_RECORD_BYTES;
    const vecIndex = i * 3;

    positions[vecIndex] = view.getFloat32(offset, true);
    positions[vecIndex + 1] = view.getFloat32(offset + 4, true);
    positions[vecIndex + 2] = view.getFloat32(offset + 8, true);

    colors[vecIndex] = view.getUint8(offset + 12) / 255;
    colors[vecIndex + 1] = view.getUint8(offset + 13) / 255;
    colors[vecIndex + 2] = view.getUint8(offset + 14) / 255;

    plotIds[i] = view.getUint32(offset + 16, true);
    kitIds[i] = view.getUint8(offset + 20);
    flags[i] = view.getUint8(offset + 21);
    scales[i] = view.getUint8(offset + 22) / 64;
    sparks[i] = view.getUint16(offset + 24, true);
  }

  return {
    magic,
    version,
    recordCount,
    positions,
    colors,
    plotIds,
    kitIds,
    flags,
    scales,
    sparks,
  };
}
