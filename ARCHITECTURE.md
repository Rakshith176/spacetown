# Spacetown — Technical Architecture

> *Simple enough to ship fast on Day 1. Engineered at the seams to scale effortlessly past 100k–1M+ plots with zero rewrites.*

This document defines the architecture, data contracts, rendering pipeline, AI layer, and evolution path supporting [VISION.md](./VISION.md).

---

## 1. Guiding Principle: Build Simple, Freeze the Seams

We will **not** deploy distributed microservices for our first 1,000 plots. Instead, we lock in **four future-proof seams** on Day 1 so scaling from 100 → 10,000 → 1,000,000 plots is purely an infrastructure swap—never a rewrite of the 3D engine or UX:

1. **Decoupled 3D Engine:** Pure TypeScript engine outside React's render tree.
2. **Polar Floating-Origin Coordinates:** Zero float32 jitter at any distance or scale.
3. **Binary Sector Tiles (`.bin`):** Typed-array wire format served from CDN edge—works equally well for 500 or 500,000 plots.
4. **Adapter-Backed Data Layer:** `TileProvider`, `PlotRepository`, `PaymentAdapter`, and `ModerationAdapter` interfaces cleanly isolate Day-1 mocks from live backend services.

---

## 2. Chosen Stack & Evolution Path

| Layer | Technology Choice | Why This Beats the Default Basic Stack |
|---|---|---|
| **3D Rendering Engine** | **Vanilla Three.js** (`WebGPURenderer` + **TSL** shaders, auto WebGL2 fallback) | Zero React reconciler overhead in the 60fps loop; unified TSL shaders across WebGPU and WebGL2; smallest tree-shaken bundle for fast mobile opens. |
| **UI Shell (HUD / Studio)** | **Vite + React 19 + TypeScript** (thin floating glass HUD) | Fast ecosystem & tooling while staying strictly decoupled from the 3D scene via lightweight state/events (`zustand` or EventTarget signals). |
| **Edge HTML / OG Layer** | **Cloudflare Worker** | Injects dynamic `<meta og:image>` movie-poster previews + inline hero poster on `/p/:slug` in <40ms globally with zero Node SSR hydration fighting GPU startup. |
| **Asset & Tile Storage** | **Cloudflare R2** (or S3-compatible CDN) | Egress-free global delivery for immutable `.bin` sector tiles, KTX2 GPU textures, ambient audio, and transcoded AVIF/WebP Memory Core photos. |
| **Core Database** | **Postgres** (+ `pgvector` when ready) | Strict transactional integrity for ownership (`UNIQUE (sector_id, slot_index)`), relational queries for Sparks/users, and semantic search without a separate vector DB. |
| **Locks & Rate Limits** | **Redis / Edge KV** | 10-minute checkout reservation holds + rate limiting for free-plot claims and Sparks. |
| **Backend API** | **Phase 2:** TypeScript (`Hono` on Workers/Node) → **Phase 3:** Optional **Go** service | Fastest solo/small-team iteration early with shared TS schemas; clean swap to Go for high-concurrency tile compilation & webhook bursts if traffic demands it. |
| **Payments** | **Abstracted `PaymentAdapter`** (Stripe + Razorpay) | Seamless global and regional checkout support with idempotent webhooks. |

### Scaling Stages (Zero Rewrite Path)

| Stage | Plot Count | Infrastructure | What Changes? |
|---|---|---|---|
| **Stage 1 — Magic Slice** | 100 – 5k (dev/demo) | Static site + local deterministic tile generator & encoded share links | **\$0/mo.** Full photorealistic 3D experience, Studio, and Unwrap flow. |
| **Stage 2 — Public Launch** | 5k – 100k | Vite static + CF Worker + Hono API + Postgres + R2 + Redis/KV | Plug in live `PlotRepository`, payments, auth, moderation, & tile rebuild worker. |
| **Stage 3 — Cosmic Scale** | 100k – 1M+ | Same frontend + CDN tiles + dedicated Go API / Tile Compiler + Postgres read replicas | Horizontal scaling only. Client engine & `.bin` protocol remain untouched. |

---

## 3. High-Level System Diagram

```text
  [ WhatsApp / iMessage / Instagram / Desktop Browser ]
                         │
                         ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │                   GLOBAL EDGE LAYER (CDN)                       │
 │  • /p/:slug      → Injects OG Movie Poster + Instant Hero Frame │
 │  • /tiles/:hash  → Immutable Binary Sector Tiles (.bin, gzip)   │
 │  • /assets/*     → KTX2 Textures, Master Kits, Audio (R2)       │
 └────────────────┬──────────────────────────────────┬─────────────┘
                  │ (~99% cache hit, zero DB load)   │ (writes, search, private media)
                  ▼                                  ▼
 ┌───────────────────────────────┐     ┌────────────────────────────┐
 │     CLIENT BROWSER (60 FPS)   │     │     CORE API & WORKERS     │
 │                               │     │  • Atomic Claims & Holds   │
 │  [Thin React 19 HUD / Studio] │     │  • Payment Webhooks        │
 │              ▲                │     │  • Sparks / Guestbook      │
 │    (Typed Events / Signals)   │     │  • Auth & Abuse Scoring    │
 │              ▼                │     │  • Tile Compiler Worker    │
 │  [Pure TS 3D Space Engine]    │     └──────┬──────────────┬──────┘
 │   • Dual-Scale Floating Origin│            │              │
 │   • TSL Shaders (WebGPU/GL2)  │            ▼              ▼
 │   • Instanced Starfield LOD   │     ┌─────────────┐ ┌────────────┐
 │   • Worker .bin Tile Decoder  │     │  Postgres   │ │ Async Jobs │
 └───────────────────────────────┘     │  (+pgvector)│ │ • .bin     │
                                       │ Source of   │ │ • OG/Print │
                                       │    Truth    │ │ • AI Mod   │
                                       └─────────────┘ └────────────┘
```

---

## 4. Coordinate Math & Anti-Jitter Design

Standard WebGL `float32` collapses when objects span planetary distances (`~1.4 billion km` from Earth to Saturn), causing violent camera shaking and Z-fighting.

### Canonical Coordinate Model (Source of Truth)
Every plot is addressed in **64-bit polar orbital coordinates**—never fragile global XYZ:

```ts
export interface CelestialAddress {
  code: string;         // Human-facing brag code, e.g. "SAT-R3 • 142.8° • #00412"
  bodyId: BodyId;       // 'earth' | 'moon' | 'mars' | 'saturn' | 'jupiter' | 'frontier'
  bandId: string;       // e.g. 'leo_earthrise' | 'sat_cassini_edge' | 'free_nebula_a'
  sectorId: string;     // Deterministic partition, e.g. 'sat_r3_s042'
  slotIndex: number;    // Unique integer slot inside sector
  thetaRad: number;     // Azimuthal orbital angle [0, 2π) — float64
  phiRad: number;       // Inclination / latitude [-π/2, π/2] — float64
  altitudeKm: number;   // Real-world canonical altitude/radius (used for metadata + ordering)
  district: 'sanctuary' | 'showcase';
}
```

### Dual-Scale Floating-Origin Rendering
The engine coordinates two mathematically linked spaces:
1. **Macro Solar Space:** Sunlit hero planets (Earth, Moon, Saturn, Mars) placed with smoothly compressed logarithmic distances so cinematic travel from Earth → Saturn feels vast *and* finishes in ~4–5 seconds during an Unwrap.
2. **Local Floating-Origin Plot Space:** When approaching or unwrapping any plot, that plot's monument is rendered at **GPU origin `(0, 0, 0)`**. Surrounding plots and the curved planetary backdrop are transformed relative to the camera in `float64` on the CPU before uploading `float32` matrices.
   - **Result:** Razor-sharp glass refractions, crisp text ribbons, zero Z-fighting, zero shimmer at any zoom level.

---

## 5. Binary Sector Tile Protocol (`.bin`)

Even at 100k+ plots, `JSON.parse()` destroys mobile frame pacing. All public plot positions and visual hints travel in compact, immutable **sector tiles** compiled per `sectorId` and referenced by a tiny `manifest.json` containing content hashes.

### Tile Wire Format (`v1`, little-endian)
- **Header (16 bytes):**
  - `magic`: `4B` (`"SPT1"`)
  - `version`: `u16` (`1`)
  - `recordCount`: `u32` (number of plots in this sector)
  - `flags`: `u16` (reserved: compression/LOD level)
  - `reserved`: `4B`
- **Record Stride (32 bytes per plot — `recordCount × 32`):**
  - `localX, localY, localZ`: `3 × float32` (`12B`) — offset relative to sector anchor
  - `auraRGBA`: `4 × uint8` (`4B`) — packed base glow + intensity
  - `plotNumericId`: `uint32` (`4B`) — lookup handle for lazy detail fetch
  - `monumentKitId`: `uint8` (`1B`) — enum (Beacon, Lantern, Spire, Terrarium, Vinyl, Marquee, Binary)
  - `tierAndDistrict`: `uint8` (`1B`) — bitflags (`tier`, `sanctuary/showcase`, `hasCapsule`, `isAnniversary`)
  - `scaleByte`: `uint8` (`1B`) — normalized scale multiplier
  - `fxId`: `uint8` (`1B`) — particle weather preset
  - `sparkCount`: `uint16` (`2B`) — drives subtle brightness & pulse
  - `rotationYaw`: `uint16` (`2B`) — quantized orientation `[0..65535]`
  - `reserved`: `4B` — future attributes (e.g., constellation link flag)

**Scale math:**
- **2,000 plots** = `16 + 64,000 bytes` (~64 KB raw, **~20–30 KB gzipped**).
- A **Web Worker** fetches and slices the `ArrayBuffer` straight into typed arrays uploaded to GPU `InstancedBufferAttribute`—**zero GC pauses, zero JSON parsing**.
- **Lazy Hydration:** Full `LivingPlotRecipe`, dedication text, photos, voice note URLs, and Spark notes are fetched **only** when a user hovers, selects, or unwraps a specific plot (`GET /api/plots/:id`).

---

## 6. Modular Expression Schema (`LivingPlotRecipe`)

No arbitrary user-uploaded 3D meshes. Every plot's rich identity serializes into a tiny JSON recipe (~400–800 bytes) rendered by procedural GPU shaders + shared KTX2-compressed master kits:

```ts
export interface LivingPlotRecipe {
  schemaVersion: 1;
  occasion:
    | 'birthday'
    | 'anniversary'
    | 'wedding'
    | 'newborn'
    | 'memorial'
    | 'friends'
    | 'achievement'
    | 'just_because';
  tier: 'free' | 'prime' | 'signature' | 'prestige';
  monument: {
    kit: 'beacon' | 'lantern' | 'spire' | 'terrarium' | 'vinyl' | 'marquee' | 'binary';
    biome?: 'lighthouse' | 'cherry_blossom' | 'pine_peak' | 'floating_isle'; // terrarium only
    metalFinish: 'obsidian' | 'brushed_gold' | 'titanium' | 'rose_gold';
    scale: number;
  };
  ribbon: {
    text: string;          // short orbiting banner text (moderated)
    style: 'editorial' | 'kinetic' | 'minimal';
    palette: string;       // curated luxury palette ID
  };
  atmosphere: {
    auraHex: string;
    weather: 'none' | 'stardust' | 'embers' | 'petals' | 'fireflies' | 'confetti' | 'aurora';
    charms: string[];      // max 3 curated floating icon IDs
    soundscape: string;    // ambient audio preset ID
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
    photoKeys: string[];         // R2 AVIF/WebP keys
    voiceNoteKey?: string;
    timeCapsuleUnlockAt?: string; // ISO date
  };
}
```

---

## 7. Core Workflows & Consistency

### A. Atomic Plot Claim (Zero Double-Booking)
1. Client selects `SAT-R3 • 142.8° • #00412` → `POST /api/holds` creates a **10-minute reservation lock** in Redis/KV (or Postgres for Stage 2 simplicity).
2. Checkout completes via `PaymentAdapter` (Stripe / Razorpay). Free plots skip step 2 and pass **verified auth + soft claim limit + abuse score**.
3. Webhook / claim commit runs inside a Postgres transaction with **`UNIQUE (sector_id, slot_index)`**—mathematically preventing double-ownership under concurrency.
4. Post-commit event triggers:
   - Debounced **sector `.bin` tile rebuild** (2–5s batching during traffic spikes) + CDN manifest update.
   - Async **OG movie-poster + Story card** generation.
   - Scheduled gift delivery email/link job (if `deliverAt` is set).

### B. Sub-1s Share & Print Pipeline
- **Open Graph & Story Cards (`~80–150ms`, near-zero cost):** Rather than running an expensive GPU Chrome farm for every gift, composite **pre-rendered multi-angle cinematic planet backdrops** (Earthrise, Saturn Cassini Edge, Tranquility Rim, Deep Space) with deterministic **SVG/Skia (`@resvg` / Satori / Sharp)** typography, exact coordinates, aura glow, and QR code.
- **Museum Print Deed:** High-DPI vector SVG/PDF export generated directly from canonical coordinates + claim metadata + QR link to the live 3D spot.
- **Live 3D Snapshot (Client-Side):** Optional one-tap high-res WebGL capture directly from the user's GPU (`canvas.toBlob()`).

### C. Semantic Zoom (Level of Detail)
| Camera Distance | What Renders | Target Cost |
|---|---|---|
| **Macro (System)** | Instanced jewel-like starfield points (1 draw call per tile batch) + hero planet spheres & Saturn volumetric ring shader | 100k+ plots at 60fps |
| **Mid (Orbital)** | Highlighted landmark beacons, faint Constellation Threads, top-spark glow pulsing, subtle hover hit-test via spatial ray/k-d lookup | < 30 draw calls |
| **Close (Plot / Unwrap)** | Full procedural 3D monument (floating origin), orbiting curved text ribbon, particle weather, glass refraction, Memory Core panes & ambient audio | Hero cinematic quality |

---

## 8. AI Architecture Layer (High Leverage, *Off* the 60fps Hot Path)

AI never runs inside the rendering frame loop. It operates asynchronously or on explicit user intent:

1. **Tiered Safety & Aesthetic Moderation (Publish Gate)**
   - *Layer 1 (ms, ultra-cheap):* Regex/blocklist + fast text toxicity classifier + image NSFW/spam classifier.
   - *Layer 2 (borderline only):* Vision/LLM judgment checking context (e.g., playful friend roast vs. harassment/hate/spam near Sanctuary memorials).
   - Holds flagged free/public banners out of `.bin` tiles until cleared; private `link_only` letters skip harsh public filters except hard safety checks.
2. **"Director's Cut" Gift Concierge (Creation Studio)**
   - User enters 1 sentence (*"1st anniversary with Maya, cozy stargazing vibe, playful"*).
   - Structured-output LLM returns a validated **`LivingPlotRecipe`** + suggests 3 ideal orbital spots (*"Cassini Edge sunset angle"*), materializing a live 3D preview in seconds.
3. **Semantic Cosmos Discovery (`pgvector`)**
   - Embeddings over public tags/occasions/dedications let visitors search natural vibes (*"serene memorials"*, *"funny birthday banners near Earth"*).
4. **Abuse & Bot Anomaly Scoring**
   - Lightweight scoring on claim frequency, ASN/IP reputation, duplicate dedication similarity, and session signals protects free plots from scripted farming with minimal CAPTCHA friction.

---

## 9. Non-Negotiable Performance Budgets

| Metric | Mid-Range Mobile (4G) | Desktop | Enforcement Mechanism |
|---|---|---|---|
| **First Visual Frame (`/p/:slug`)** | `< 800 ms` | `< 400 ms` | Edge-injected HTML + pre-rendered poster before JS boots |
| **Interactive 3D Ready** | `< 2.5 s` | `< 1.2 s` | Progressive boot: hero planet shell → nearby `.bin` tiles → Memory Core |
| **Initial JS + Engine Bundle** | `< 280 KB gz` | `< 280 KB gz` | Lazy-load Studio, post-FX, audio, and Deed exporter chunks |
| **Frame Rate** | `60 fps` (30 fps fallback) | `60–120 fps` | Adaptive `dpr` scaling (cap 1.5–2.0 on mobile) + strict instancing |
| **Draw Calls** | `< 60` | `< 100` | Instanced starfield, shared master geometries, batched ribbons |
| **VRAM Ceiling** | `< 180 MB` | `< 500 MB` | KTX2/Basis compressed textures + LRU eviction for distant sectors |

---

## 10. Proposed Repository Structure

```text
spacetown/
├── VISION.md
├── ARCHITECTURE.md
├── package.json                # Workspace root (pnpm)
├── packages/
│   ├── shared/                 # Canonical types, Polar math, CelestialAddress,
│   │                           # LivingPlotRecipe schema, .bin tile encoder/decoder
│   └── engine/                 # Pure TS Three.js engine (zero React dependency)
│       ├── core/               # Renderer (WebGPU/TSL + GL2 fallback), FloatingOrigin
│       ├── solar/              # Earth, Moon, Mars, Saturn rings, procedural starfield
│       ├── monuments/          # Procedural kits (Terrarium, Lantern, Spire, Vinyl, Marquee, Binary)
│       ├── fx/                 # Particle weather, orbiting text ribbons, nebula halos
│       ├── camera/             # Smooth fly-to, 5s cinematic Unwrap director
│       └── workers/            # Background .bin tile fetcher & typed-array decoder
├── apps/
│   ├── web/                    # Vite + React 19 thin HUD, Explorer, Gift Studio, Deed export
│   └── edge/                   # Cloudflare Worker for /p/:slug OG poster injection & caching
└── services/                   # (Phase 2+) API, Postgres migrations, tile compiler, AI moderation
```

---

## 11. Security & Trust Essentials
- **Private Memory Cores:** `link_only` and `passphrase` plots use signed, short-lived media URLs; passphrases verified via Argon2/bcrypt hash—never sent to the client.
- **Public Tile Hygiene:** `.bin` tiles contain **only** public spatial/visual fields (never emails, private letters, or unmoderated strings).
- **Content Integrity:** All uploaded images stripped of EXIF/GPS metadata and re-encoded to AVIF/WebP at upload.
- **Ownership Verifiability:** Every deed carries an immutable `claim_id`, timestamp, and canonical address inside Spacetown (future-ready for optional post-lock-in transfers).
- **No Lock-In Speculation at Launch:** Transfer/resale table stays disabled behind a future feature flag with configurable `lock_in_until` timestamps.
