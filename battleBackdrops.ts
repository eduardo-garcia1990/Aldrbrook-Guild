// tslint:disable
/* eslint-disable */
import * as THREE from 'three';
import type {DungeonId, WorldRegionId} from './types';
import {createSeededRandom} from './utils';

export type BattleBackdropTheme =
  | 'wilds'
  | 'ruins'
  | 'ridge'
  | 'citadel'
  | 'ocean'
  | 'frostpeak'
  | 'atoll'
  | 'dungeon_moss'
  | 'dungeon_crypt'
  | 'dungeon_caldera';

export interface BattleBackdropLayerLayout {
  position: [number, number, number];
  size: [number, number];
}

/**
 * Ultrawide-safe (up to 32:9 + camera zoom/shake) parallax horizon plane layouts.
 * Every layer extends comfortably past the horizontal camera frustum with zero
 * visible left/right edges while keeping pixel density closely matched to the
 * foreground diorama trees.
 */
export const BATTLE_BACKDROP_LAYOUT = {
  sky: {
    position: [0, 27, -56] as [number, number, number],
    size: [290, 78] as [number, number],
  },
  clouds: {
    position: [0, 22, -44] as [number, number, number],
    size: [240, 42] as [number, number],
  },
  farRidge: {
    position: [0, 12.6, -32] as [number, number, number],
    size: [192, 30] as [number, number],
  },
  midRidge: {
    position: [0, 7.6, -20.5] as [number, number, number],
    size: [144, 21] as [number, number],
  },
  mist: {
    position: [0, 3.0, -15.2] as [number, number, number],
    size: [118, 10.5] as [number, number],
  },
} as const;

export interface BattleBackdropSet {
  skyTex: THREE.CanvasTexture;
  cloudTex: THREE.CanvasTexture;
  farRidgeTex: THREE.CanvasTexture;
  midRidgeTex: THREE.CanvasTexture;
  mistTex: THREE.CanvasTexture;
  cloudSpeed: number;
  mistSpeed: number;
  cloudOpacity: number;
  mistOpacity: number;
}

const backdropCache = new Map<BattleBackdropTheme, BattleBackdropSet>();

function makeSharpCanvasTex(
  w: number,
  h: number,
  draw: (
    px: (x: number, y: number, col: string) => void,
    rect: (x: number, y: number, rw: number, rh: number, col: string) => void,
    ctx: CanvasRenderingContext2D,
  ) => void,
  wrapHoriz = false,
  repeatX = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, col: string) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (iy < 0 || iy >= h) return;
    if (wrapHoriz) {
      const wx = ((ix % w) + w) % w;
      ctx.fillStyle = col;
      ctx.fillRect(wx, iy, 1, 1);
    } else if (ix >= 0 && ix < w) {
      ctx.fillStyle = col;
      ctx.fillRect(ix, iy, 1, 1);
    }
  };
  const rect = (
    x: number,
    y: number,
    rw: number,
    rh: number,
    col: string,
  ) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const irw = Math.floor(rw);
    const irh = Math.floor(rh);
    if (irw <= 0 || irh <= 0) return;
    ctx.fillStyle = col;
    if (wrapHoriz) {
      const startX = ((ix % w) + w) % w;
      if (startX + irw <= w) {
        ctx.fillRect(startX, iy, irw, irh);
      } else {
        const firstPart = w - startX;
        ctx.fillRect(startX, iy, firstPart, irh);
        ctx.fillRect(0, iy, Math.min(w, irw - firstPart), irh);
      }
    } else {
      ctx.fillRect(ix, iy, irw, irh);
    }
  };

  draw(px, rect, ctx);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__transient = true;
  if (wrapHoriz) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (repeatX !== 1) {
      tex.repeat.set(repeatX, 1);
    }
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Explicitly disposes all 5 transient CanvasTextures for a battle backdrop theme
 * and evicts it from the cache when unmounting a battle stage or switching biomes.
 */
export function disposeBattleBackdropSet(theme: BattleBackdropTheme): void {
  const set = backdropCache.get(theme);
  if (!set) return;
  backdropCache.delete(theme);
  const textures = [
    set.skyTex,
    set.cloudTex,
    set.farRidgeTex,
    set.midRidgeTex,
    set.mistTex,
  ];
  for (let i = 0; i < textures.length; i++) {
    const tex = textures[i];
    try {
      tex.dispose();
    } catch {
      // Ignore already-disposed textures.
    }
  }
}

/** Disposes every cached battle backdrop texture set (used on full scene teardown). */
export function disposeAllBattleBackdrops(): void {
  const themes = Array.from(backdropCache.keys());
  for (let i = 0; i < themes.length; i++) {
    disposeBattleBackdropSet(themes[i]);
  }
}

/**
 * 16-bit Bayer-ordered dithered horizontal sky band helper (zero smooth gradients — 100% crisp pixel bands).
 */
function fillDitheredBands(
  px: (x: number, y: number, col: string) => void,
  w: number,
  h: number,
  bands: string[],
) {
  const n = bands.length;
  for (let y = 0; y < h; y++) {
    const t = (y / Math.max(1, h - 1)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(t));
    const frac = t - i;
    const cA = bands[i];
    const cB = bands[i + 1];
    for (let x = 0; x < w; x++) {
      // Classic 2x2 ordered Bayer pixel dither for authentic 16-bit sky transitions
      const bayer = ((x & 1) * 2 + ((x ^ y) & 1)) / 4;
      px(x, y, frac > bayer + 0.12 ? cB : cA);
    }
  }
}

function drawPixelDisc(
  px: (x: number, y: number, col: string) => void,
  cx: number,
  cy: number,
  r: number,
  col: string,
) {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) {
        px(cx + dx, cy + dy, col);
      }
    }
  }
}

function drawCloudPuff(
  px: (x: number, y: number, col: string) => void,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cTop: string,
  cMid: string,
  cBot: string,
  wWrap: number,
) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const nx = dx / rx;
      const ny = dy / ry;
      if (nx * nx + ny * ny <= 1.0) {
        const wx = (((cx + dx) % wWrap) + wWrap) % wWrap;
        const wy = cy + dy;
        const dither = (Math.floor(wx) + Math.floor(wy)) % 2 === 0;
        let col = cMid;
        if (ny < -0.25) col = dither ? cTop : cMid;
        else if (ny > 0.3) col = dither ? cBot : cMid;
        px(wx, wy, col);
      }
    }
  }
}

/**
 * Seamlessly tileable pixel-art pine ridge silhouette with fine serrated boughs
 * tuned to match the foreground diorama tree pixel density.
 */
function drawPineSilhouetteRow(
  px: (x: number, y: number, col: string) => void,
  rect: (x: number, y: number, rw: number, rh: number, col: string) => void,
  w: number,
  h: number,
  baseYFn: (x: number) => number,
  cRim: string,
  cMid: string,
  cDeep: string,
  seed: number,
  treeSpacing = 9,
  treeHeight = 24,
) {
  const rng = createSeededRandom(seed);
  // Fill rolling hillside body beneath tree crowns
  for (let x = 0; x < w; x++) {
    const gy = Math.floor(baseYFn(x));
    for (let y = gy; y < h; y++) {
      const depth = (y - gy) / Math.max(1, h - gy);
      const dither = (x + y) % 2 === 0;
      const col =
        depth < 0.14
          ? dither
            ? cRim
            : cMid
          : depth > 0.56
            ? dither
              ? cDeep
              : cMid
            : cMid;
      px(x, y, col);
    }
  }
  // Stamp crisp multi-tiered pixel pine spires seamlessly wrapping across [0, w)
  for (let tx = 0; tx < w; tx += treeSpacing) {
    const jitterX = Math.floor((rng() - 0.5) * 4);
    const cx = (((tx + jitterX) % w) + w) % w;
    const th = Math.max(10, Math.round(treeHeight * (0.74 + rng() * 0.5)));
    const topY = Math.floor(baseYFn(cx)) - th + 5;
    for (let r = 0; r < th; r++) {
      // Crisp stepped bough notches every 4 rows so distant pines echo foreground pixel pines
      const tierStep = r % 4 === 3 ? 2 : r % 4 === 0 ? -1 : 0;
      const span = Math.max(
        1,
        Math.round(((r + 1) / th) * (th * 0.58)) + tierStep,
      );
      const half = Math.max(0, Math.floor(span / 2));
      const y = topY + r;
      if (y < 0 || y >= h) continue;
      for (let dx = -half; dx <= half; dx++) {
        const col =
          dx < -half * 0.25 && r < th * 0.75
            ? cRim
            : dx > half * 0.3
              ? cDeep
              : cMid;
        px(cx + dx, y, col);
      }
    }
  }
  // Solid ground anchor row at bottom edge
  rect(0, h - 4, w, 4, cDeep);
}

/**
 * Seamlessly tileable ruined stone archway silhouette row.
 */
function drawRuinedArchSilhouettes(
  px: (x: number, y: number, col: string) => void,
  rect: (x: number, y: number, rw: number, rh: number, col: string) => void,
  w: number,
  h: number,
  cRim: string,
  cMid: string,
  cDeep: string,
  cAccent: string,
  archCount: number,
  seed: number,
) {
  const rng = createSeededRandom(seed);
  const twoPi = Math.PI * 2;
  // Seamless undulating ruined ground terrace along bottom
  for (let x = 0; x < w; x++) {
    const phase = (x / w) * twoPi;
    const gy =
      h -
      18 -
      Math.round(Math.sin(phase * 3 + seed) * 5 + Math.cos(phase * 6) * 2.5);
    rect(x, gy, 1, h - gy, cDeep);
    px(x, gy, cMid);
  }

  const spacing = Math.floor(w / archCount);
  for (let i = 0; i < archCount; i++) {
    const cx = Math.floor(i * spacing + spacing * 0.5 + (rng() - 0.5) * 10);
    const archW = 34 + Math.floor(rng() * 18);
    const archH = 38 + Math.floor(rng() * 24);
    const leftX = cx - Math.floor(archW / 2);
    const rightX = cx + Math.floor(archW / 2);
    const topY = Math.max(10, h - 16 - archH);
    const pillarW = 7 + Math.floor(rng() * 3);
    const brokenRight = rng() < 0.45;
    const brokenTop = rng() < 0.55;

    // Left stone pier
    rect(leftX, topY + 8, pillarW, h - (topY + 8), cMid);
    rect(leftX, topY + 8, 2, h - (topY + 8), cRim);
    rect(leftX + pillarW - 2, topY + 8, 2, h - (topY + 8), cDeep);
    for (let my = topY + 13; my < h - 10; my += 6) {
      rect(leftX, my, pillarW, 1, cDeep);
    }

    // Right stone pier
    const rTop = brokenRight ? topY + 16 + Math.floor(rng() * 10) : topY + 8;
    rect(rightX - pillarW, rTop, pillarW, h - rTop, cMid);
    rect(rightX - pillarW, rTop, 2, h - rTop, cRim);
    rect(rightX - 2, rTop, 2, h - rTop, cDeep);
    for (let my = rTop + 5; my < h - 10; my += 6) {
      rect(rightX - pillarW, my, pillarW, 1, cDeep);
    }

    // Semicircular ruined stone arch spanning the piers
    const innerR = Math.max(6, Math.floor((rightX - leftX - pillarW * 2) / 2));
    const outerR = innerR + 7;
    const archCy = topY + outerR + 4;
    for (let dy = -outerR; dy <= 0; dy++) {
      for (let dx = -outerR; dx <= outerR; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= outerR * outerR && d2 >= innerR * innerR) {
          if (brokenTop && dx > 2 && dx < 8 && dy < -innerR + 3) continue;
          if (brokenRight && dx > 4) continue;
          const ay = archCy + dy;
          if (ay >= 0 && ay < h) {
            const col =
              dy < -outerR + 2 || dx < -innerR
                ? cRim
                : dy > -2
                  ? cDeep
                  : cMid;
            px(cx + dx, ay, col);
          }
        }
      }
    }

    if (!brokenTop && !brokenRight) {
      for (let bx = leftX; bx <= rightX - 4; bx += 5) {
        if (rng() < 0.72) {
          rect(bx, topY + 1, 4, 4, cMid);
          rect(bx, topY + 1, 4, 1, cRim);
        }
      }
    }
    if (rng() < 0.65) {
      rect(leftX + 3, topY + 18, 2, 4, cAccent);
    }
  }
}

/**
 * Seamlessly tileable volcanic/alpine peak silhouette row.
 */
function drawVolcanicPeaks(
  px: (x: number, y: number, col: string) => void,
  rect: (x: number, y: number, rw: number, rh: number, col: string) => void,
  w: number,
  h: number,
  cRim: string,
  cMid: string,
  cDeep: string,
  cLava: string,
  cLavaBright: string,
  peaks: Array<{cx: number; peakH: number; halfW: number; hasCaldera?: boolean}>,
) {
  for (const pk of peaks) {
    const topY = Math.max(6, h - pk.peakH);
    for (let y = topY; y < h; y++) {
      const prog = (y - topY) / Math.max(1, h - topY);
      const jag = Math.round(Math.sin(y * 0.38 + pk.cx) * 2.8);
      const half = Math.max(3, Math.round(pk.halfW * prog) + jag);
      const isCraterTop = pk.hasCaldera && y < topY + 7;
      for (let dx = -half; dx <= half; dx++) {
        if (isCraterTop && Math.abs(dx) < 7) continue;
        const u = (dx + half) / Math.max(1, half * 2);
        const dither = (pk.cx + dx + y) % 2 === 0;
        let col = cMid;
        if (u < 0.16) col = dither ? cRim : cMid;
        else if (u > 0.62) col = dither ? cDeep : cMid;
        else if (u > 0.44) col = cDeep;
        px(pk.cx + dx, y, col);
      }
      if (pk.hasCaldera && y >= topY + 6 && y < h - 5) {
        const veinX = pk.cx + Math.round(Math.sin(y * 0.22 + pk.cx) * 3.2);
        px(veinX, y, y < topY + 18 ? cLavaBright : cLava);
        if ((y + pk.cx) % 3 === 0) px(veinX + 1, y, cLava);
      }
    }
    if (pk.hasCaldera) {
      rect(pk.cx - 6, topY + 4, 13, 3, cLava);
      rect(pk.cx - 3, topY + 5, 7, 2, cLavaBright);
    }
  }
  rect(0, h - 5, w, 5, cDeep);
}

/**
 * Maps an overworld region ID to the matching outdoor battle arena region
 * and parallax biome so roaming elites & wild encounters never show a vault backdrop.
 */
export function resolveOverworldBattleBiomeAndRegion(
  worldRegion: WorldRegionId,
): {
  region: 1 | 2 | 3 | 4;
  biome: 'standard' | 'ocean' | 'frostpeak' | 'atoll';
} {
  switch (worldRegion) {
    case 'ocean':
      return {region: 2, biome: 'ocean'};
    case 'frostpeak_isle':
      return {region: 3, biome: 'frostpeak'};
    case 'sunken_atoll':
      return {region: 2, biome: 'atoll'};
    case 'wilds':
    case 'briargate':
    case 'town':
    case 'skypass_shrine':
    case 'mossback_hollow':
      return {region: 1, biome: 'standard'};
    case 'ruins':
    case 'port_mire':
    case 'sunscorched_wastes':
    case 'pirate_cove':
    case 'lighthouse_isle':
    case 'corsair_shoal':
    case 'sunken_crypt':
    case 'sunken_lighthouse':
      return {region: 2, biome: 'standard'};
    case 'citadel':
      return {region: 4, biome: 'standard'};
    case 'ridge':
    case 'ashenwatch':
    case 'volcanic_caldera':
    default:
      return {region: 3, biome: 'standard'};
  }
}

export function resolveBattleBackdropTheme(
  region: 1 | 2 | 3 | 4,
  dungeonId?: DungeonId,
  battleBiome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  isOcean?: boolean,
  activeDungeon?: DungeonId | null,
): BattleBackdropTheme {
  if (isOcean || battleBiome === 'ocean') return 'ocean';
  if (battleBiome === 'frostpeak') return 'frostpeak';
  if (battleBiome === 'atoll') return 'atoll';
  // Only select indoor dungeon/vault backdrops when an indoor dungeon is actually active
  const effectiveDungeon =
    activeDungeon === null ? undefined : (dungeonId ?? activeDungeon);
  if (effectiveDungeon === 'mossback_hollow') return 'dungeon_moss';
  if (effectiveDungeon === 'sunken_crypt') return 'dungeon_crypt';
  if (effectiveDungeon === 'volcanic_caldera') return 'dungeon_caldera';
  if (region === 4) return 'citadel';
  if (region === 3) return 'ridge';
  if (region === 2) return 'ruins';
  return 'wilds';
}

/**
 * Builds & caches crisp NearestFilter ultrawide-seamless layered pixel-art
 * parallax backdrop textures whose distant pixel density closely matches the
 * foreground diorama trees and structures.
 */
export function getBattleBackdropSet(
  theme: BattleBackdropTheme,
): BattleBackdropSet {
  const hit = backdropCache.get(theme);
  if (hit) return hit;

  // Higher-resolution seamless pixel canvases paired with repeatX = 2 on wide
  // horizon planes so distant trees & arches keep fine, foreground-matched texel density
  const SKY_W = 512;
  const SKY_H = 144;
  const CLOUD_W = 384;
  const CLOUD_H = 92;
  const RIDGE_W = 512;
  const RIDGE_H = 112;
  const MIST_W = 384;
  const MIST_H = 48;
  const TWO_PI = Math.PI * 2;

  // ==========================================================================
  // 1. VERDANT WILDS — Golden-hour sky, soft drifting clouds & misty pine ridges
  // ==========================================================================
  if (theme === 'wilds') {
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
      fillDitheredBands(px, SKY_W, SKY_H, [
        '#7e99ab',
        '#9ab0b8',
        '#bcc0b2',
        '#d6c7a3',
        '#e8cea0',
        '#f2d9ad',
      ]);
      // Soft golden-hour low sun disc & warm concentric halo in visible central-right sky
      drawPixelDisc(px, 316, 86, 18, '#f2d9a8');
      drawPixelDisc(px, 316, 86, 12, '#fae5ba');
      drawPixelDisc(px, 316, 86, 7, '#fff2d1');
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [32, 26, 28, 10],
          [56, 29, 22, 8],
          [128, 20, 32, 11],
          [154, 24, 22, 8],
          [226, 30, 30, 10],
          [252, 33, 20, 7],
          [318, 22, 28, 9],
          [344, 26, 20, 7],
          [94, 48, 24, 7],
          [194, 52, 26, 7],
          [296, 46, 24, 7],
        ];
        for (const [cx, cy, rx, ry] of puffs) {
          drawCloudPuff(
            px,
            cx,
            cy,
            rx,
            ry,
            '#fff4db',
            '#ebd8b8',
            '#c9b393',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawPineSilhouetteRow(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          (x) => {
            const p = (x / RIDGE_W) * TWO_PI;
            return 52 + Math.sin(p * 2) * 12 + Math.cos(p * 5 + 1.2) * 6;
          },
          '#98a89a',
          '#788c7f',
          '#5c7066',
          1011,
          10,
          20,
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawPineSilhouetteRow(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          (x) => {
            const p = (x / RIDGE_W) * TWO_PI;
            return 58 + Math.sin(p * 3 + 2.1) * 10 + Math.cos(p * 6) * 5;
          },
          '#697d4d',
          '#445938',
          '#2c3d27',
          1022,
          9,
          27,
        );
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 12,
            26 + (i % 2) * 4,
            28,
            8,
            '#f2e3c4',
            '#e3d1ae',
            '#d1be99',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.012,
      mistSpeed: 0.02,
      cloudOpacity: 0.86,
      mistOpacity: 0.34,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 2. WHISPERING RUINS — Moonlit twilight, ruined stone arches & drifting fog
  // ==========================================================================
  if (theme === 'ruins') {
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
      fillDitheredBands(px, SKY_W, SKY_H, [
        '#1d283d',
        '#2b3b57',
        '#3d5173',
        '#54698c',
        '#6c81a3',
        '#8397b5',
      ]);
      const rng = createSeededRandom(2021);
      for (let i = 0; i < 110; i++) {
        const sx = Math.floor(rng() * SKY_W);
        const sy = Math.floor(rng() * 72);
        px(sx, sy, rng() < 0.35 ? '#ffffff' : '#bfd4f2');
      }
      // Luminous pale pixel full moon in visible central-left sky
      drawPixelDisc(px, 206, 42, 20, '#587199');
      drawPixelDisc(px, 206, 42, 14, '#8da8cf');
      drawPixelDisc(px, 206, 42, 9, '#dce9fa');
      drawPixelDisc(px, 203, 39, 6, '#f2f7ff');
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [40, 28, 32, 8],
          [72, 31, 24, 7],
          [148, 22, 36, 9],
          [184, 27, 26, 7],
          [264, 32, 32, 8],
          [332, 24, 30, 8],
          [114, 52, 28, 7],
          [232, 56, 30, 7],
          [328, 52, 26, 7],
        ];
        for (const [cx, cy, rx, ry] of puffs) {
          drawCloudPuff(
            px,
            cx,
            cy,
            rx,
            ry,
            '#c9daf0',
            '#96adc9',
            '#687e9c',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawRuinedArchSilhouettes(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#8ca0bd',
          '#576985',
          '#3c4a63',
          '#b99ee6',
          7,
          2041,
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawRuinedArchSilhouettes(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#728299',
          '#404d61',
          '#263040',
          '#c084fc',
          6,
          2088,
        );
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 12,
            25 + (i % 3) * 3,
            30,
            9,
            '#d4e3f5',
            '#a5bcd6',
            '#7a93b0',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.015,
      mistSpeed: 0.028,
      cloudOpacity: 0.65,
      mistOpacity: 0.46,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 3. CINDER RIDGE — Jagged volcanic peaks, caldera smoke & glowing ash haze
  // ==========================================================================
  if (theme === 'ridge') {
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
      fillDitheredBands(px, SKY_W, SKY_H, [
        '#291c1a',
        '#3f2822',
        '#5c3627',
        '#7d442a',
        '#a8572d',
        '#d17234',
      ]);
      const rng = createSeededRandom(3031);
      for (let i = 0; i < 90; i++) {
        px(
          Math.floor(rng() * SKY_W),
          22 + Math.floor(rng() * 102),
          rng() < 0.4 ? '#ffbe66' : '#e06b2d',
        );
      }
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [32, 26, 30, 10],
          [66, 31, 26, 9],
          [138, 22, 34, 11],
          [176, 28, 26, 9],
          [248, 28, 32, 10],
          [286, 34, 24, 9],
          [342, 24, 28, 10],
          [104, 52, 28, 8],
          [214, 54, 28, 8],
          [318, 52, 26, 8],
        ];
        for (const [cx, cy, rx, ry] of puffs) {
          drawCloudPuff(
            px,
            cx,
            cy,
            rx,
            ry,
            '#3d2d2a',
            '#633f31',
            '#c96a30',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawVolcanicPeaks(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#9c6143',
          '#573930',
          '#36231f',
          '#e85d1a',
          '#ffd269',
          [
            {cx: 42, peakH: 78, halfW: 52},
            {cx: 122, peakH: 96, halfW: 64, hasCaldera: true},
            {cx: 214, peakH: 84, halfW: 56},
            {cx: 302, peakH: 98, halfW: 66, hasCaldera: true},
            {cx: 392, peakH: 82, halfW: 58},
            {cx: 468, peakH: 92, halfW: 58, hasCaldera: true},
          ],
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawVolcanicPeaks(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#7d4c37',
          '#3d2924',
          '#241816',
          '#ff691f',
          '#ffe07d',
          [
            {cx: 28, peakH: 64, halfW: 44},
            {cx: 102, peakH: 56, halfW: 42},
            {cx: 186, peakH: 72, halfW: 52, hasCaldera: true},
            {cx: 272, peakH: 58, halfW: 44},
            {cx: 356, peakH: 70, halfW: 48, hasCaldera: true},
            {cx: 442, peakH: 62, halfW: 46},
          ],
        );
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 12,
            26 + (i % 2) * 3,
            28,
            9,
            '#ff9d47',
            '#d96624',
            '#7a3118',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.018,
      mistSpeed: 0.032,
      cloudOpacity: 0.78,
      mistOpacity: 0.42,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 4. DARK CITADEL — Stormy obsidian spires, eclipse sky & violet mist
  // ==========================================================================
  if (theme === 'citadel') {
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
      fillDitheredBands(px, SKY_W, SKY_H, [
        '#140e21',
        '#211736',
        '#31224d',
        '#452f69',
        '#5e3d82',
      ]);
      // Ominous eclipse ring centered cleanly over the arena
      drawPixelDisc(px, 256, 46, 18, '#c084fc');
      drawPixelDisc(px, 256, 46, 14, '#f472b6');
      drawPixelDisc(px, 256, 46, 12, '#181029');
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 10; i++) {
          drawCloudPuff(
            px,
            i * 38 + 16,
            26 + (i % 3) * 8,
            30,
            9,
            '#7e5fa8',
            '#48326b',
            '#25183d',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawVolcanicPeaks(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#6a558c',
          '#36284d',
          '#1f1630',
          '#a855f7',
          '#f472b6',
          [
            {cx: 48, peakH: 86, halfW: 40},
            {cx: 132, peakH: 98, halfW: 46},
            {cx: 218, peakH: 94, halfW: 42},
            {cx: 306, peakH: 90, halfW: 44},
            {cx: 392, peakH: 96, halfW: 44},
            {cx: 472, peakH: 88, halfW: 42},
          ],
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawRuinedArchSilhouettes(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#5d4b7d',
          '#2c2140',
          '#171024',
          '#e879f9',
          7,
          4011,
        );
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 10,
            26,
            28,
            9,
            '#c084fc',
            '#7e3bd6',
            '#3b1b63',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.022,
      mistSpeed: 0.03,
      cloudOpacity: 0.72,
      mistOpacity: 0.36,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 5. FROSTPEAK ISLE — Alpine winter twilight & snow-capped jagged crags
  // ==========================================================================
  if (theme === 'frostpeak') {
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
      fillDitheredBands(px, SKY_W, SKY_H, [
        '#526b82',
        '#6f899e',
        '#8da4b5',
        '#adc0cc',
        '#cbd9e0',
      ]);
      drawPixelDisc(px, 312, 48, 15, '#e8f4fa');
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 10; i++) {
          drawCloudPuff(
            px,
            i * 38 + 16,
            24 + (i % 2) * 9,
            30,
            9,
            '#f0f7fa',
            '#d2e0e8',
            '#a2b6c4',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawVolcanicPeaks(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          '#e6f0f5',
          '#8ba3b5',
          '#586e80',
          '#bae6fd',
          '#ffffff',
          [
            {cx: 52, peakH: 84, halfW: 54},
            {cx: 142, peakH: 98, halfW: 64},
            {cx: 236, peakH: 88, halfW: 56},
            {cx: 328, peakH: 94, halfW: 62},
            {cx: 422, peakH: 82, halfW: 54},
          ],
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawPineSilhouetteRow(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          (x) => 60 + Math.sin((x / RIDGE_W) * TWO_PI * 3) * 9,
          '#d9e6ed',
          '#4b6b78',
          '#2a434d',
          5022,
          9,
          25,
        );
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 12,
            26,
            28,
            8,
            '#eef6fa',
            '#c9dce6',
            '#9eb6c4',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.015,
      mistSpeed: 0.025,
      cloudOpacity: 0.78,
      mistOpacity: 0.36,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 6. OUTER OCEAN & SUNKEN ATOLL — Golden maritime clouds, distant isles & sea arches
  // ==========================================================================
  if (theme === 'ocean' || theme === 'atoll') {
    const isAtoll = theme === 'atoll';
    const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px, rect) => {
      fillDitheredBands(
        px,
        SKY_W,
        100,
        isAtoll
          ? ['#4e787d', '#6e9996', '#9ab8ab', '#ccd1b0', '#ebd4a4']
          : ['#587c94', '#7599ad', '#9ab5bf', '#c7ccc0', '#ebd5ab'],
      );
      drawPixelDisc(px, 306, 72, 15, '#fae6b8');
      drawPixelDisc(px, 306, 72, 9, '#fff6db');
      rect(0, 100, SKY_W, SKY_H - 100, '#1e4a63');
      for (let y = 102; y < SKY_H; y += 3) {
        rect(0, y, SKY_W, 1, y < 116 ? '#5b90ab' : '#2a607d');
      }
      for (let y = 101; y < SKY_H; y += 2) {
        const span = 8 + Math.floor(((y - 101) / 36) * 18);
        rect(306 - Math.floor(span / 2), y, span, 1, '#f2d9a0');
      }
    });

    const cloudTex = makeSharpCanvasTex(
      CLOUD_W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 10; i++) {
          drawCloudPuff(
            px,
            i * 38 + 14,
            22 + (i % 3) * 8,
            30,
            9,
            '#fff4db',
            '#e8d8ba',
            '#b8b29e',
            CLOUD_W,
          );
        }
      },
      true,
      2,
    );

    const farRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        drawVolcanicPeaks(
          px,
          rect,
          RIDGE_W,
          RIDGE_H,
          isAtoll ? '#7fa89b' : '#7395a6',
          isAtoll ? '#487368' : '#3d6175',
          isAtoll ? '#2b4d45' : '#234254',
          '#8cc2b0',
          '#e8d4a2',
          [
            {cx: 56, peakH: 46, halfW: 54},
            {cx: 172, peakH: 36, halfW: 52},
            {cx: 292, peakH: 50, halfW: 58},
            {cx: 416, peakH: 40, halfW: 52},
          ],
        );
      },
      true,
      2,
    );

    const midRidgeTex = makeSharpCanvasTex(
      RIDGE_W,
      RIDGE_H,
      (px, rect) => {
        if (isAtoll) {
          drawRuinedArchSilhouettes(
            px,
            rect,
            RIDGE_W,
            RIDGE_H,
            '#87ab99',
            '#476b5f',
            '#27453d',
            '#7dd3fc',
            6,
            6044,
          );
        } else {
          for (let x = 0; x < RIDGE_W; x++) {
            const wy =
              RIDGE_H -
              16 -
              Math.round(Math.sin((x / RIDGE_W) * TWO_PI * 6) * 3);
            rect(x, wy, 1, RIDGE_H - wy, '#193d54');
            px(x, wy, '#76a6bd');
          }
        }
      },
      true,
      2,
    );

    const mistTex = makeSharpCanvasTex(
      MIST_W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 12; i++) {
          drawCloudPuff(
            px,
            i * 32 + 10,
            26,
            28,
            7,
            '#f2e5c9',
            '#c9d8de',
            '#8eb0bf',
            MIST_W,
          );
        }
      },
      true,
      2,
    );

    const set: BattleBackdropSet = {
      skyTex,
      cloudTex,
      farRidgeTex,
      midRidgeTex,
      mistTex,
      cloudSpeed: 0.014,
      mistSpeed: 0.022,
      cloudOpacity: 0.82,
      mistOpacity: 0.3,
    };
    backdropCache.set(theme, set);
    return set;
  }

  // ==========================================================================
  // 7. INDOOR DUNGEONS (Mossback Hollow, Sunken Crypt, Volcanic Caldera)
  // Vaulted subterranean stone archways, glowing spores/runes/magma & mist
  // ==========================================================================
  const isCrypt = theme === 'dungeon_crypt';
  const isCaldera = theme === 'dungeon_caldera';
  const skyBands = isCaldera
    ? ['#1a0d0b', '#2b1511', '#451f16', '#692d1b', '#99401f']
    : isCrypt
      ? ['#100e1c', '#1a172e', '#262342', '#333059', '#454173']
      : ['#0d1a14', '#162920', '#203b2c', '#2c4f3b', '#3b664b'];
  const glowDot = isCaldera ? '#ff9933' : isCrypt ? '#c084fc' : '#6ee7b7';

  const skyTex = makeSharpCanvasTex(SKY_W, SKY_H, (px) => {
    fillDitheredBands(px, SKY_W, SKY_H, skyBands);
    const rng = createSeededRandom(isCaldera ? 703 : isCrypt ? 702 : 701);
    for (let i = 0; i < 110; i++) {
      px(
        Math.floor(rng() * SKY_W),
        12 + Math.floor(rng() * 114),
        rng() < 0.35 ? glowDot : skyBands[skyBands.length - 1],
      );
    }
  });

  const cloudTex = makeSharpCanvasTex(
    CLOUD_W,
    CLOUD_H,
    (px) => {
      for (let i = 0; i < 10; i++) {
        drawCloudPuff(
          px,
          i * 38 + 14,
          32 + (i % 2) * 9,
          30,
          10,
          skyBands[4],
          skyBands[3],
          skyBands[1],
          CLOUD_W,
        );
      }
    },
    true,
    2,
  );

  const farRidgeTex = makeSharpCanvasTex(
    RIDGE_W,
    RIDGE_H,
    (px, rect) => {
      drawRuinedArchSilhouettes(
        px,
        rect,
        RIDGE_W,
        RIDGE_H,
        skyBands[4],
        skyBands[2],
        skyBands[0],
        glowDot,
        7,
        7100,
      );
    },
    true,
    2,
  );

  const midRidgeTex = makeSharpCanvasTex(
    RIDGE_W,
    RIDGE_H,
    (px, rect) => {
      drawRuinedArchSilhouettes(
        px,
        rect,
        RIDGE_W,
        RIDGE_H,
        skyBands[3],
        skyBands[1],
        skyBands[0],
        glowDot,
        6,
        7200,
      );
    },
    true,
    2,
  );

  const mistTex = makeSharpCanvasTex(
    MIST_W,
    MIST_H,
    (px) => {
      for (let i = 0; i < 12; i++) {
        drawCloudPuff(
          px,
          i * 32 + 10,
          26,
          28,
          9,
          glowDot,
          skyBands[4],
          skyBands[2],
          MIST_W,
        );
      }
    },
    true,
    2,
  );

  const set: BattleBackdropSet = {
    skyTex,
    cloudTex,
    farRidgeTex,
    midRidgeTex,
    mistTex,
    cloudSpeed: 0.01,
    mistSpeed: 0.02,
    cloudOpacity: 0.48,
    mistOpacity: 0.32,
  };
  backdropCache.set(theme, set);
  return set;
}
