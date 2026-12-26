// tslint:disable
/* eslint-disable */
import * as THREE from 'three';
import {TOWN_AND_WORLD_INTERACTABLES} from './constants';
import type {WorldRegionId} from './types';

export interface WarmLightPoint {
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  flickerAmp: number;
  flickerSpeed: number;
  phase: number;
  campfireId?: string;
}

let cachedWarmLights: WarmLightPoint[] | null = null;

/**
 * Shared registry of all warm lanterns, glowing hearth windows, outdoor forges,
 * campfires, shrine braziers, Whispering Ruins violet crystal glow points, and
 * Cinder Ridge lava fissures.
 * Used both by DynamicWarmPointLights and reactive character sprite highlights.
 */
export function getWorldWarmLights(): WarmLightPoint[] {
  if (cachedWarmLights) return cachedWarmLights;
  const list: WarmLightPoint[] = [];
  const add = (
    x: number,
    y: number,
    z: number,
    color: string,
    intensity: number,
    distance: number,
    flickerAmp = 0.14,
    flickerSpeed = 8.5,
    campfireId?: string,
  ) => {
    list.push({
      x,
      y,
      z,
      color,
      intensity,
      distance,
      flickerAmp,
      flickerSpeed,
      phase: x * 0.37 + z * 0.53 + list.length * 1.1,
      campfireId,
    });
  };

  // 1. Alderbrook Town Lanterns & West Bridge Lanterns (Warm flickering golden pools on cobblestones)
  const alderLanterns: Array<[number, number]> = [
    [-5.8, -16],
    [5.8, -16],
    [-16, -4.5],
    [-16, 6.5],
    [16, -4.5],
    [16, 6.5],
    [-6.5, 8.5],
    [6.5, 8.5],
    [-52.8, -2.45],
    [-43.2, 4.45],
  ];
  for (const [lx, lz] of alderLanterns) {
    add(lx, 3.1, lz, '#ffae47', 29, 15.5, 0.17, 9.2);
  }

  // 2. Alderbrook Glowing Building Windows & Armory Forge Coals
  add(-11.4, 2.0, -11, '#ff8e2b', 34, 15.0, 0.24, 11.2);
  add(11.6, 2.0, -11, '#ffb357', 24, 13.0, 0.1, 4.8);
  add(-11.2, 2.1, 13, '#ffb254', 26, 13.5, 0.1, 4.4);
  add(11.1, 2.1, 13, '#ffa43d', 28, 14.0, 0.12, 5.2);

  // 3. Briargate Outpost Lanterns & Windows (Traveling Merchant, Ranger Outpost Inn & Bounty Notice Hall)
  add(-129.2, 3.1, -3.4, '#ffae47', 29, 15.5, 0.17, 9.0);
  add(-100.8, 3.1, -3.4, '#ffae47', 29, 15.5, 0.17, 9.5);
  add(-102.6, 3.1, 6.4, '#ffae47', 28, 15.0, 0.16, 9.1);
  add(-115, 3.1, 6.2, '#ffae47', 31, 16.0, 0.17, 8.8);
  add(-123.2, 2.0, -4.8, '#ffb357', 24, 13.0, 0.1, 4.5);
  add(-106.8, 2.0, -4.8, '#ffa43d', 26, 13.5, 0.12, 5.2);
  add(-106.6, 2.0, 7.4, '#ffb559', 25, 13.5, 0.11, 4.9);

  // 4. Port Mire Misty Harbor Lanterns & Warm Windows
  add(104.5, 3.1, -3.4, '#ffb559', 32, 16.5, 0.16, 8.4);
  add(131.5, 3.1, -3.4, '#ffb559', 32, 16.5, 0.16, 8.8);
  add(117.0, 3.1, 15.2, '#ffbd66', 34, 17.0, 0.18, 9.4);
  add(123.0, 3.1, 15.2, '#ffbd66', 34, 17.0, 0.18, 9.1);
  add(110.5, 2.0, -4.8, '#ffaa4a', 25, 13.5, 0.11, 4.8);
  add(125.5, 2.0, -4.8, '#ffaa4a', 26, 14.0, 0.12, 5.0);

  // 4b. Whispering Ruins Violet Crystal Spore Ambient Glow Anchors
  const ruinsCrystalLights: Array<[number, number]> = [
    [62, -16],
    [88, -62],
    [152, -24],
    [32, -112],
    [-38, -114],
  ];
  for (const [rx, rz] of ruinsCrystalLights) {
    add(rx, 2.2, rz, '#b97aff', 18, 17.0, 0.16, 3.6);
  }

  // 5. Ashenwatch Bastion Ember Lanterns & Smithy Forge
  add(-5.2, 3.1, -194.2, '#ff8d36', 32, 16.0, 0.2, 10.2);
  add(5.2, 3.1, -194.2, '#ff8d36', 32, 16.0, 0.2, 10.6);
  add(-5.2, 3.1, -169.8, '#ff8d36', 32, 16.0, 0.2, 9.8);
  add(5.2, 3.1, -169.8, '#ff8d36', 32, 16.0, 0.2, 10.0);
  add(-8.5, 1.9, -182, '#ff641c', 36, 16.0, 0.26, 12.2);
  add(8.6, 2.0, -182, '#ffa84a', 25, 13.5, 0.12, 5.0);

  // 6. Cinder Ridge Glowing Lava Fissure Underlights
  const lavaLights: Array<[number, number]> = [
    [-42, -176],
    [44, -188],
    [-36, -228],
    [38, -234],
    [-78, -214],
    [80, -210],
  ];
  for (const [lx, lz] of lavaLights) {
    add(lx, 1.1, lz, '#ff5417', 34, 24, 0.18, 4.4);
  }

  // 6b. Alderbrook North Gate Airship Mooring Beacons & Lantern Mast (DEFAULT_AIRSHIP_POS = [16, -34])
  const alderMooringLights: Array<[number, number, string, number]> = [
    [11.6, -37.4, '#ffca66', 24],
    [20.4, -37.4, '#ffca66', 24],
    [11.6, -30.6, '#ffca66', 24],
    [20.4, -30.6, '#ffca66', 24],
    [10.4, -34.0, '#ffae47', 30],
  ];
  for (const [mx, mz, col, inten] of alderMooringLights) {
    add(mx, 2.3, mz, col, inten, 14.5, 0.14, 7.6);
  }

  // 6c. Dark Citadel Plateau Mooring Beacons & Ceremonial Citadel Braziers
  const citadelLandingBeacons: Array<[number, number]> = [
    [-11.5, -285.5],
    [11.5, -285.5],
    [-11.5, -294.5],
    [11.5, -294.5],
  ];
  for (const [bx, bz] of citadelLandingBeacons) {
    add(bx, 2.2, bz, '#c084fc', 26, 15.0, 0.16, 7.8);
  }
  const citadelAvenueBraziers: Array<[number, number]> = [
    [-6.4, -298.5],
    [6.4, -298.5],
    [-6.4, -304.5],
    [6.4, -304.5],
    [-11.5, -320.5],
    [11.5, -320.5],
  ];
  for (const [bx, bz] of citadelAvenueBraziers) {
    add(bx, 2.2, bz, '#e879f9', 32, 16.5, 0.22, 10.6);
  }

  // 7. Campfires & Shrine / Dungeon Entrance Braziers
  for (const def of TOWN_AND_WORLD_INTERACTABLES) {
    if (def.kind === 'campfire') {
      add(
        def.position[0],
        1.3,
        def.position[2],
        '#ff8129',
        36,
        16.5,
        0.26,
        12.5,
        def.id,
      );
    } else if (
      def.kind === 'dungeon_entrance' ||
      def.kind === 'boss_shrine' ||
      def.kind === 'hidden_shrine'
    ) {
      const col =
        def.bossRegion === 4
          ? '#d178ff'
          : def.kind === 'hidden_shrine'
            ? '#78d4ff'
            : '#ff9433';
      add(
        def.position[0] - 2.9,
        2.0,
        def.position[2] + 1.4,
        col,
        28,
        15.5,
        0.2,
        10.0,
      );
      add(
        def.position[0] + 2.9,
        2.0,
        def.position[2] + 1.4,
        col,
        28,
        15.5,
        0.2,
        10.5,
      );
    }
  }

  cachedWarmLights = list;
  return list;
}

/**
 * Zero-GC reactive lantern/campfire warmth evaluator for character & NPC sprites.
 * Returns normalized warm rim glow intensity [0..1] based on proximity to the nearest
 * active lantern, hearth window, campfire, brazier, or lava fissure.
 */
export function sampleSpriteWarmth(
  wx: number,
  wz: number,
  time: number,
): number {
  const lights = getWorldWarmLights();
  let best = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const dx = wx - l.x;
    const dz = wz - l.z;
    const dSq = dx * dx + dz * dz;
    const maxR = Math.min(10.5, l.distance * 0.78);
    if (dSq >= maxR * maxR) continue;
    const falloff = 1 - Math.sqrt(dSq) / maxR;
    const flick =
      0.92 +
      Math.sin(time * l.flickerSpeed + l.phase) * (l.flickerAmp * 0.85);
    const contrib = falloff * falloff * flick;
    if (contrib > best) best = contrib;
  }
  return Math.min(1, best);
}

// ============================================================================
// POOLED REGIONAL PIXEL-SNAPPED AMBIENT PARTICLE ASSETS (Zero Blur · Mobile 60fps)
// Single shared PlaneGeometry + strict NearestFilter 8x8 pixel-art quad sprites
// - Verdant Wilds: drifting leaf motes + golden-lime fireflies
// - Whispering Ruins: drifting rune crystal dust + floating violet crystal spores
// - Cinder Ridge: rising dark volcanic ash flakes + rising ember sparks
// - Frostpeak Isle: drifting crisp snow flecks + ice crystal glints
// ============================================================================

export type AmbientParticleBiome =
  | 'wilds'
  | 'ruins'
  | 'ridge'
  | 'frost'
  | 'sky'
  | 'desert';

export interface AmbientParticleProfile {
  biome: AmbientParticleBiome;
  pixelSnapUnits: number; // world-space pixel grid subdivisions per unit (e.g. 16 = 1/16m crisp snap)
  primaryPalette: readonly string[];
  accentPalette: readonly string[];
  primarySize: number;
  accentSize: number;
  primaryVy: number; // negative = gentle fall, positive = thermal rise
  accentVy: number;
  primaryDriftX: number;
  accentDriftX: number;
  primarySwayAmp: number;
  accentSwayAmp: number;
  accentBlinkSpeed: number;
}

export function resolveAmbientParticleBiome(
  region: WorldRegionId,
): AmbientParticleBiome {
  if (region === 'ridge' || region === 'ashenwatch') return 'ridge';
  if (region === 'ruins' || region === 'port_mire' || region === 'citadel') {
    return 'ruins';
  }
  if (region === 'frostpeak_isle') return 'frost';
  if (region === 'skypass_shrine') return 'sky';
  if (region === 'sunscorched_wastes') return 'desert';
  return 'wilds';
}

const REGIONAL_PARTICLE_PROFILES: Record<
  AmbientParticleBiome,
  AmbientParticleProfile
> = {
  wilds: {
    biome: 'wilds',
    pixelSnapUnits: 16,
    primaryPalette: ['#a7c971', '#d6bf7c', '#7fa858', '#c8a560'],
    accentPalette: ['#fef08a', '#bef264', '#fde047', '#ecfccb'],
    primarySize: 0.28,
    accentSize: 0.24,
    primaryVy: -0.34, // drifting leaf motes float softly downward
    accentVy: 0.08, // fireflies bob lazily through meadow air
    primaryDriftX: 0.68,
    accentDriftX: 0.22,
    primarySwayAmp: 1.85,
    accentSwayAmp: 2.35,
    accentBlinkSpeed: 3.1,
  },
  ruins: {
    biome: 'ruins',
    pixelSnapUnits: 16,
    primaryPalette: ['#a78bfa', '#c4b5fd', '#94a3b8', '#8b5cf6'],
    accentPalette: ['#e879f9', '#c084fc', '#f0abfc', '#a855f7'],
    primarySize: 0.22,
    accentSize: 0.3,
    primaryVy: 0.24, // arcane dust rises gently from ancient flagstones
    accentVy: 0.38, // violet crystal spores drift upward & weave softly
    primaryDriftX: 0.34,
    accentDriftX: -0.26,
    primarySwayAmp: 1.5,
    accentSwayAmp: 2.1,
    accentBlinkSpeed: 2.4,
  },
  ridge: {
    biome: 'ridge',
    pixelSnapUnits: 16,
    primaryPalette: ['#57534e', '#44403c', '#78716c', '#3b3532'],
    accentPalette: ['#fef08a', '#fb923c', '#f97316', '#fde047'],
    primarySize: 0.27,
    accentSize: 0.24,
    primaryVy: 0.92, // volcanic ash rises steadily on hot updrafts
    accentVy: 1.72, // bright ember sparks shoot upward with lively flicker
    primaryDriftX: 0.56,
    accentDriftX: 0.48,
    primarySwayAmp: 1.35,
    accentSwayAmp: 1.7,
    accentBlinkSpeed: 7.4,
  },
  frost: {
    biome: 'frost',
    pixelSnapUnits: 16,
    primaryPalette: ['#f1f5f9', '#e2e8f0', '#cbd5e1', '#ffffff'],
    accentPalette: ['#bae6fd', '#7dd3fc', '#e0f2fe', '#ffffff'],
    primarySize: 0.24,
    accentSize: 0.24,
    primaryVy: -0.62, // crisp snow flecks descend cleanly
    accentVy: -0.24, // frost crystal glints twinkle in alpine drafts
    primaryDriftX: 0.52,
    accentDriftX: 0.28,
    primarySwayAmp: 1.6,
    accentSwayAmp: 1.4,
    accentBlinkSpeed: 4.2,
  },
  sky: {
    biome: 'sky',
    pixelSnapUnits: 16,
    primaryPalette: ['#f8fafc', '#e0f2fe', '#fef9c3', '#ffffff'],
    accentPalette: ['#fde047', '#bae6fd', '#fef08a', '#ffffff'],
    primarySize: 0.3,
    accentSize: 0.24,
    primaryVy: 0.14, // gentle cloud/wind wisps drift across Skycrest
    accentVy: 0.32, // golden sky motes shimmer upward
    primaryDriftX: 1.45,
    accentDriftX: 0.85,
    primarySwayAmp: 1.8,
    accentSwayAmp: 1.5,
    accentBlinkSpeed: 3.4,
  },
  desert: {
    biome: 'desert',
    pixelSnapUnits: 16,
    primaryPalette: ['#f2d28b', '#deb86a', '#c99b4f', '#fae4b4'],
    accentPalette: ['#fde047', '#fed7aa', '#fef3c7', '#fbbf24'],
    primarySize: 0.22,
    accentSize: 0.2,
    primaryVy: 0.08, // warm drifting desert sand motes
    accentVy: 0.18, // shimmering sun-dust glints
    primaryDriftX: 1.2,
    accentDriftX: 0.72,
    primarySwayAmp: 2.1,
    accentSwayAmp: 1.6,
    accentBlinkSpeed: 4.8,
  },
};

export function getRegionalParticleProfile(
  biome: AmbientParticleBiome,
): AmbientParticleProfile {
  return REGIONAL_PARTICLE_PROFILES[biome];
}

// Single pooled 1x1 quad geometry shared by ambient particle InstancedMeshes,
// ground light pools, rectangular pixel water/foam surfaces, and spell VFX quads
// (prevents geometry allocation/GC churn across Overworld <-> Dungeon <-> Battle transitions)
let sharedAmbientQuadGeo: THREE.PlaneGeometry | null = null;

export function getSharedAmbientQuadGeometry(): THREE.PlaneGeometry {
  if (!sharedAmbientQuadGeo) {
    sharedAmbientQuadGeo = new THREE.PlaneGeometry(1, 1);
    sharedAmbientQuadGeo.userData.__sharedPooled = true;
  }
  return sharedAmbientQuadGeo;
}

// Single pooled 1x1x1 unit box geometry shared by instanced particle bursts & debris
let sharedUnitBoxGeo: THREE.BoxGeometry | null = null;

export function getSharedUnitBoxGeometry(): THREE.BoxGeometry {
  if (!sharedUnitBoxGeo) {
    sharedUnitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    sharedUnitBoxGeo.userData.__sharedPooled = true;
  }
  return sharedUnitBoxGeo;
}

// Single pooled soft radial warm light-pool texture shared across Overworld, Dungeon & Battle arenas
let cachedWarmPoolTex: THREE.CanvasTexture | null = null;

export function getWarmLightPoolTexture(): THREE.CanvasTexture {
  if (cachedWarmPoolTex) return cachedWarmPoolTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0.0, 'rgba(255, 224, 152, 0.95)');
  gr.addColorStop(0.28, 'rgba(255, 174, 72, 0.62)');
  gr.addColorStop(0.62, 'rgba(235, 128, 38, 0.22)');
  gr.addColorStop(1.0, 'rgba(200, 95, 20, 0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__allowLinear = true;
  tex.userData.__sharedPooled = true;
  tex.needsUpdate = true;
  cachedWarmPoolTex = tex;
  return tex;
}

export interface AmbientQuadTexturePair {
  primary: THREE.CanvasTexture;
  accent: THREE.CanvasTexture;
}

let cachedAmbientQuadTextures: Record<
  AmbientParticleBiome,
  AmbientQuadTexturePair
> | null = null;

function makeNearestPixelQuadTexture(
  draw: (
    px: (x: number, y: number, color: string) => void,
    rect: (x: number, y: number, w: number, h: number, color: string) => void,
  ) => void,
): THREE.CanvasTexture {
  const size = 8;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);

  const px = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  draw(px, rect);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates and caches crisp 8x8 NearestFilter pixel-art particle quad textures
 * (hard pixel silhouettes, zero soft gradients, zero mipmaps, zero blur).
 */
export function getAmbientPixelQuadTextures(): Record<
  AmbientParticleBiome,
  AmbientQuadTexturePair
> {
  if (cachedAmbientQuadTextures) return cachedAmbientQuadTextures;

  // 1. VERDANT WILDS — Drifting Leaf Mote + Crisp Pixel Firefly
  const leafMote = makeNearestPixelQuadTexture((px, rect) => {
    // Diagonal 16-bit woodland leaf silhouette with tinted dark outline & center vein
    px(5, 1, '#2c3d22');
    px(6, 1, '#2c3d22');
    rect(3, 2, 4, 1, '#2c3d22');
    rect(2, 3, 5, 2, '#2c3d22');
    rect(1, 5, 4, 2, '#2c3d22');
    px(1, 7, '#2c3d22');
    // 3-tone leaf body (white/light grayscale-tinted so instanceColor tints cleanly!)
    px(5, 2, '#ffffff');
    rect(3, 3, 3, 1, '#f0f7e6');
    rect(2, 4, 3, 1, '#d8e8c8');
    rect(2, 5, 2, 1, '#b8d1a3');
    px(4, 3, '#ffffff'); // bright leaf vein pixel
  });

  const firefly = makeNearestPixelQuadTexture((px, rect) => {
    // Crisp 16-bit golden-lime firefly pixel diamond (hard edges, zero blur)
    px(3, 1, '#9ab842');
    px(4, 1, '#9ab842');
    rect(2, 2, 4, 4, '#d9f99d');
    px(1, 3, '#9ab842');
    px(1, 4, '#9ab842');
    px(6, 3, '#9ab842');
    px(6, 4, '#9ab842');
    px(3, 6, '#9ab842');
    px(4, 6, '#9ab842');
    rect(3, 3, 2, 2, '#ffffff');
  });

  // 2. WHISPERING RUINS — Crystal Dust Speck + Floating Violet Crystal Spore
  const crystalDust = makeNearestPixelQuadTexture((px, rect) => {
    rect(3, 1, 2, 6, '#3b2459');
    rect(1, 3, 6, 2, '#3b2459');
    rect(3, 2, 2, 4, '#e9d5ff');
    rect(2, 3, 4, 2, '#d8b4fe');
    px(3, 3, '#ffffff');
  });

  const violetSpore = makeNearestPixelQuadTexture((px, rect) => {
    // Faceted 16-bit floating violet crystal spore diamond with dark plum outline
    px(3, 0, '#2e104d');
    px(4, 0, '#2e104d');
    rect(2, 1, 4, 1, '#2e104d');
    rect(1, 2, 6, 4, '#2e104d');
    rect(2, 6, 4, 1, '#2e104d');
    px(3, 7, '#2e104d');
    px(4, 7, '#2e104d');
    // 3-tone crystal facets
    rect(3, 1, 2, 6, '#c084fc');
    rect(2, 2, 4, 4, '#d8b4fe');
    rect(2, 2, 2, 2, '#f5d0fe');
    rect(4, 4, 2, 2, '#9333ea');
    px(3, 3, '#ffffff');
  });

  // 3. CINDER RIDGE — Rising Volcanic Ash Flake + Crisp Glowing Ember Spark
  const volcanicAsh = makeNearestPixelQuadTexture((px, rect) => {
    // Jagged charred ash flake with crisp stepped pixel edges
    rect(2, 2, 4, 4, '#1c1917');
    px(1, 3, '#1c1917');
    px(6, 4, '#1c1917');
    px(3, 1, '#1c1917');
    rect(3, 2, 2, 3, '#a8a29e');
    px(2, 3, '#d6d3d1');
    px(5, 4, '#78716c');
  });

  const emberSpark = makeNearestPixelQuadTexture((px, rect) => {
    // Crisp rising pixel ember spark with fiery tail pixel
    px(3, 1, '#9a3412');
    px(4, 1, '#9a3412');
    rect(2, 2, 4, 3, '#fb923c');
    rect(3, 2, 2, 2, '#ffffff');
    px(3, 5, '#ea580c');
    px(4, 5, '#f97316');
    px(3, 6, '#9a3412');
  });

  // 4. FROSTPEAK ISLE — Crisp Pixel Snow Fleck + Ice Crystal Glint
  const snowFlake = makeNearestPixelQuadTexture((px, rect) => {
    rect(3, 1, 2, 6, '#94a3b8');
    rect(1, 3, 6, 2, '#94a3b8');
    rect(2, 2, 4, 4, '#f8fafc');
    rect(3, 3, 2, 2, '#ffffff');
  });

  const frostGlint = makeNearestPixelQuadTexture((px, rect) => {
    px(3, 0, '#0284c7');
    px(4, 0, '#0284c7');
    rect(2, 2, 4, 4, '#7dd3fc');
    rect(3, 1, 2, 6, '#e0f2fe');
    rect(1, 3, 6, 2, '#e0f2fe');
    rect(3, 3, 2, 2, '#ffffff');
  });

  // 5. SKYCREST — Soft drifting cloud wisp + radiant sky spark
  const cloudWisp = makeNearestPixelQuadTexture((_px, rect) => {
    rect(1, 3, 6, 3, '#e2e8f0');
    rect(2, 2, 4, 3, '#f8fafc');
    rect(3, 2, 3, 2, '#ffffff');
  });

  const skySpark = makeNearestPixelQuadTexture((px, rect) => {
    rect(3, 1, 2, 6, '#fef08a');
    rect(1, 3, 6, 2, '#fef08a');
    rect(2, 2, 4, 4, '#ffffff');
    px(3, 3, '#fde047');
  });

  // 6. SUNSCORCHED WASTES — Warm blowing sand grain + sunlit mirage glint
  const sandGrain = makeNearestPixelQuadTexture((px, rect) => {
    rect(2, 3, 4, 2, '#e6c27a');
    px(1, 4, '#c99b4f');
    px(6, 3, '#c99b4f');
    px(3, 2, '#fae4b4');
    px(4, 3, '#ffffff');
  });

  cachedAmbientQuadTextures = {
    wilds: {primary: leafMote, accent: firefly},
    ruins: {primary: crystalDust, accent: violetSpore},
    ridge: {primary: volcanicAsh, accent: emberSpark},
    frost: {primary: snowFlake, accent: frostGlint},
    sky: {primary: cloudWisp, accent: skySpark},
    desert: {primary: sandGrain, accent: skySpark},
  };
  return cachedAmbientQuadTextures;
}

// Cached crisp 8x8 NearestFilter shoreline mist puff texture (shared across Creek, Pier & Dungeon pools)
let cachedMistPuffTex: THREE.CanvasTexture | null = null;

export function getPixelMistPuffTexture(): THREE.CanvasTexture {
  if (cachedMistPuffTex) return cachedMistPuffTex;
  const tex = makeNearestPixelQuadTexture((px, rect) => {
    // Hard-edged pixel mist puff silhouette (zero blur, transparent margins)
    rect(2, 3, 4, 2, '#e0f2fe');
    rect(1, 4, 6, 2, '#bae6fd');
    rect(3, 2, 3, 1, '#f8fafc');
    px(2, 5, '#f0f9ff');
    px(5, 3, '#ffffff');
    px(3, 6, '#dbeafe');
  });
  tex.userData.__sharedPooled = true;
  cachedMistPuffTex = tex;
  return tex;
}
