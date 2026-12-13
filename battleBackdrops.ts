// tslint:disable
/* eslint-disable */
import * as THREE from 'three';
import type {DungeonId} from './types';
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
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  };
  const rect = (
    x: number,
    y: number,
    rw: number,
    rh: number,
    col: string,
  ) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };

  draw(px, rect, ctx);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (wrapHoriz) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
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
        const wx = ((cx + dx) % wWrap + wWrap) % wWrap;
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
  treeSpacing = 7,
  treeHeight = 14,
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
          : depth > 0.58
            ? dither
              ? cDeep
              : cMid
            : cMid;
      px(x, y, col);
    }
  }
  // Stamp serrated pixel pine spires along the ridge crest
  for (let tx = 2; tx < w - 2; tx += treeSpacing) {
    const jitterX = Math.floor((rng() - 0.5) * 3);
    const cx = Math.max(2, Math.min(w - 3, tx + jitterX));
    const th = Math.max(6, Math.round(treeHeight * (0.72 + rng() * 0.55)));
    const topY = Math.floor(baseYFn(cx)) - th + 3;
    for (let r = 0; r < th; r++) {
      const span = Math.max(1, Math.round(((r + 1) / th) * (th * 0.62)));
      const jag = r % 3 === 0 ? 1 : 0;
      const half = Math.floor((span + jag) / 2);
      const y = topY + r;
      if (y < 0 || y >= h) continue;
      for (let dx = -half; dx <= half; dx++) {
        const pxX = cx + dx;
        if (pxX < 0 || pxX >= w) continue;
        const col =
          dx < -half * 0.25 && r < th * 0.72
            ? cRim
            : dx > half * 0.35
              ? cDeep
              : cMid;
        px(pxX, y, col);
      }
    }
  }
  // Solid ground anchor row at bottom edge
  rect(0, h - 3, w, 3, cDeep);
}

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
  // Undulating ruined ground terrace along bottom
  for (let x = 0; x < w; x++) {
    const gy =
      h - 14 - Math.round(Math.sin(x * 0.045 + seed) * 4 + Math.cos(x * 0.11) * 2);
    rect(x, gy, 1, h - gy, cDeep);
    px(x, gy, cMid);
  }

  const spacing = Math.floor(w / archCount);
  for (let i = 0; i < archCount; i++) {
    const cx = Math.floor(i * spacing + spacing * 0.5 + (rng() - 0.5) * 8);
    const archW = 24 + Math.floor(rng() * 14);
    const archH = 26 + Math.floor(rng() * 20);
    const leftX = Math.max(2, cx - Math.floor(archW / 2));
    const rightX = Math.min(w - 3, cx + Math.floor(archW / 2));
    const topY = Math.max(8, h - 12 - archH);
    const pillarW = 5 + Math.floor(rng() * 2);
    const brokenRight = rng() < 0.45;
    const brokenTop = rng() < 0.55;

    // Left stone pier
    rect(leftX, topY + 6, pillarW, h - (topY + 6), cMid);
    rect(leftX, topY + 6, 2, h - (topY + 6), cRim);
    rect(leftX + pillarW - 2, topY + 6, 2, h - (topY + 6), cDeep);
    // Horizontal carved masonry notches
    for (let my = topY + 10; my < h - 8; my += 5) {
      rect(leftX, my, pillarW, 1, cDeep);
    }

    // Right stone pier (sometimes snapped shorter for authentic ruin silhouette)
    const rTop = brokenRight ? topY + 12 + Math.floor(rng() * 8) : topY + 6;
    rect(rightX - pillarW, rTop, pillarW, h - rTop, cMid);
    rect(rightX - pillarW, rTop, 2, h - rTop, cRim);
    rect(rightX - 2, rTop, 2, h - rTop, cDeep);
    for (let my = rTop + 4; my < h - 8; my += 5) {
      rect(rightX - pillarW, my, pillarW, 1, cDeep);
    }

    // Semicircular ruined stone arch spanning the piers
    const innerR = Math.max(4, Math.floor((rightX - leftX - pillarW * 2) / 2));
    const outerR = innerR + 5;
    const archCy = topY + outerR + 3;
    for (let dy = -outerR; dy <= 0; dy++) {
      for (let dx = -outerR; dx <= outerR; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= outerR * outerR && d2 >= innerR * innerR) {
          // Jagged snapped keystone gap on broken arches
          if (brokenTop && dx > 1 && dx < 6 && dy < -innerR + 2) continue;
          if (brokenRight && dx > 3) continue;
          const ax = cx + dx;
          const ay = archCy + dy;
          if (ax >= 0 && ax < w && ay >= 0 && ay < h) {
            const col =
              dy < -outerR + 2 || dx < -innerR
                ? cRim
                : dy > -2
                  ? cDeep
                  : cMid;
            px(ax, ay, col);
          }
        }
      }
    }

    // Subtle weathered battlements / moss / moonlight glint along upper lintel
    if (!brokenTop && !brokenRight) {
      for (let bx = leftX; bx <= rightX - 3; bx += 4) {
        if (rng() < 0.72) {
          rect(bx, topY + 1, 3, 3, cMid);
          rect(bx, topY + 1, 3, 1, cRim);
        }
      }
    }
    // Faint rune / lantern dot nestled on pillar
    if (rng() < 0.6) {
      rect(leftX + 2, topY + 14, 1, 3, cAccent);
    }
  }
}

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
    const topY = Math.max(4, h - pk.peakH);
    for (let y = topY; y < h; y++) {
      const prog = (y - topY) / Math.max(1, h - topY);
      const jag = Math.round(Math.sin(y * 0.45 + pk.cx) * 2.2);
      const half = Math.max(2, Math.round(pk.halfW * prog) + jag);
      const x0 = Math.max(0, pk.cx - half);
      const x1 = Math.min(w - 1, pk.cx + half);
      // Crater notch at caldera summit
      const isCraterTop = pk.hasCaldera && y < topY + 5;
      for (let x = x0; x <= x1; x++) {
        if (isCraterTop && Math.abs(x - pk.cx) < 5) continue;
        const u = (x - x0) / Math.max(1, x1 - x0);
        const dither = (x + y) % 2 === 0;
        let col = cMid;
        if (u < 0.16) col = dither ? cRim : cMid;
        else if (u > 0.62) col = dither ? cDeep : cMid;
        else if (u > 0.44) col = cDeep;
        px(x, y, col);
      }
      // Glowing molten lava fissure meandering down caldera slopes
      if (pk.hasCaldera && y >= topY + 4 && y < h - 4) {
        const veinX = pk.cx + Math.round(Math.sin(y * 0.25 + pk.cx) * 2.4);
        if (veinX >= 1 && veinX < w - 1) {
          px(veinX, y, y < topY + 14 ? cLavaBright : cLava);
          if ((y + pk.cx) % 3 === 0) px(veinX + 1, y, cLava);
        }
      }
    }
    // Glowing amber caldera rim light right inside crater mouth
    if (pk.hasCaldera) {
      rect(pk.cx - 4, topY + 3, 9, 2, cLava);
      rect(pk.cx - 2, topY + 4, 5, 1, cLavaBright);
    }
  }
  rect(0, h - 4, w, 4, cDeep);
}

export function resolveBattleBackdropTheme(
  region: 1 | 2 | 3 | 4,
  dungeonId?: DungeonId,
  battleBiome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  isOcean?: boolean,
): BattleBackdropTheme {
  if (isOcean || battleBiome === 'ocean') return 'ocean';
  if (battleBiome === 'frostpeak') return 'frostpeak';
  if (battleBiome === 'atoll') return 'atoll';
  if (dungeonId === 'mossback_hollow') return 'dungeon_moss';
  if (dungeonId === 'sunken_crypt') return 'dungeon_crypt';
  if (dungeonId === 'volcanic_caldera') return 'dungeon_caldera';
  if (region === 4) return 'citadel';
  if (region === 3) return 'ridge';
  if (region === 2) return 'ruins';
  return 'wilds';
}

/**
 * Builds & caches crisp NearestFilter layered pixel-art parallax backdrop textures
 * tailored to each frontier region, island, ocean, and dungeon.
 */
export function getBattleBackdropSet(
  theme: BattleBackdropTheme,
): BattleBackdropSet {
  const hit = backdropCache.get(theme);
  if (hit) return hit;

  const W = 240;
  const SKY_H = 112;
  const CLOUD_H = 72;
  const RIDGE_H = 84;
  const MIST_H = 44;

  // ==========================================================================
  // 1. VERDANT WILDS — Golden-hour sky, soft drifting clouds & misty pine ridges
  // ==========================================================================
  if (theme === 'wilds') {
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
      fillDitheredBands(px, W, SKY_H, [
        '#7e99ab',
        '#9ab0b8',
        '#bcc0b2',
        '#d6c7a3',
        '#e8cea0',
        '#f2d9ad',
      ]);
      // Soft golden-hour low sun disc & warm concentric halo
      drawPixelDisc(px, 178, 66, 15, '#f2d9a8');
      drawPixelDisc(px, 178, 66, 10, '#fae5ba');
      drawPixelDisc(px, 178, 66, 6, '#fff2d1');
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [28, 22, 22, 8],
          [44, 24, 18, 7],
          [112, 16, 26, 9],
          [132, 19, 18, 7],
          [194, 26, 24, 8],
          [214, 28, 16, 6],
          [74, 38, 18, 6],
          [164, 42, 20, 6],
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
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      // Distant pale misty mountain chain behind pine ridge
      drawPineSilhouetteRow(
        px,
        rect,
        W,
        RIDGE_H,
        (x) =>
          38 +
          Math.sin(x * 0.032) * 10 +
          Math.cos(x * 0.078 + 1.2) * 5,
        '#98a89a',
        '#788c7f',
        '#5c7066',
        1011,
        8,
        12,
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      // Closer rich mossy pine ridge framing the battle clearing
      drawPineSilhouetteRow(
        px,
        rect,
        W,
        RIDGE_H,
        (x) =>
          44 +
          Math.sin(x * 0.045 + 2.1) * 8 +
          Math.cos(x * 0.095) * 4,
        '#697d4d',
        '#445938',
        '#2c3d27',
        1022,
        6,
        17,
      );
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 9; i++) {
          drawCloudPuff(
            px,
            i * 28 + 12,
            24 + (i % 2) * 4,
            24,
            7,
            '#f2e3c4',
            '#e3d1ae',
            '#d1be99',
            W,
          );
        }
      },
      true,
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
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
      fillDitheredBands(px, W, SKY_H, [
        '#1d283d',
        '#2b3b57',
        '#3d5173',
        '#54698c',
        '#6c81a3',
        '#8397b5',
      ]);
      // Crisp twinkling pixel stars
      const rng = createSeededRandom(2021);
      for (let i = 0; i < 48; i++) {
        const sx = Math.floor(rng() * W);
        const sy = Math.floor(rng() * 54);
        px(sx, sy, rng() < 0.35 ? '#ffffff' : '#bfd4f2');
      }
      // Luminous pale pixel full moon with cool halo
      drawPixelDisc(px, 66, 32, 17, '#587199');
      drawPixelDisc(px, 66, 32, 12, '#8da8cf');
      drawPixelDisc(px, 66, 32, 8, '#dce9fa');
      drawPixelDisc(px, 64, 30, 5, '#f2f7ff');
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [34, 24, 26, 7],
          [56, 26, 20, 6],
          [124, 18, 28, 8],
          [148, 22, 22, 6],
          [206, 28, 26, 7],
          [92, 42, 24, 6],
          [184, 46, 26, 6],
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
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawRuinedArchSilhouettes(
        px,
        rect,
        W,
        RIDGE_H,
        '#8ca0bd',
        '#576985',
        '#3c4a63',
        '#b99ee6',
        5,
        2041,
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawRuinedArchSilhouettes(
        px,
        rect,
        W,
        RIDGE_H,
        '#728299',
        '#404d61',
        '#263040',
        '#c084fc',
        4,
        2088,
      );
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 10; i++) {
          drawCloudPuff(
            px,
            i * 24 + 10,
            23 + (i % 3) * 3,
            26,
            8,
            '#d4e3f5',
            '#a5bcd6',
            '#7a93b0',
            W,
          );
        }
      },
      true,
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
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
      fillDitheredBands(px, W, SKY_H, [
        '#291c1a',
        '#3f2822',
        '#5c3627',
        '#7d442a',
        '#a8572d',
        '#d17234',
      ]);
      // Distant volcanic ember sparks in upper ash sky
      const rng = createSeededRandom(3031);
      for (let i = 0; i < 40; i++) {
        px(
          Math.floor(rng() * W),
          20 + Math.floor(rng() * 78),
          rng() < 0.4 ? '#ffbe66' : '#e06b2d',
        );
      }
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        const puffs: Array<[number, number, number, number]> = [
          [26, 22, 24, 9],
          [52, 26, 22, 8],
          [110, 18, 28, 10],
          [138, 23, 22, 8],
          [194, 24, 26, 9],
          [220, 29, 20, 8],
          [82, 42, 24, 7],
          [168, 44, 24, 7],
        ];
        for (const [cx, cy, rx, ry] of puffs) {
          // Dark charcoal smoke above, warm glowing volcanic amber underside!
          drawCloudPuff(
            px,
            cx,
            cy,
            rx,
            ry,
            '#3d2d2a',
            '#633f31',
            '#c96a30',
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawVolcanicPeaks(
        px,
        rect,
        W,
        RIDGE_H,
        '#9c6143',
        '#573930',
        '#36231f',
        '#e85d1a',
        '#ffd269',
        [
          {cx: 28, peakH: 58, halfW: 34},
          {cx: 82, peakH: 74, halfW: 44, hasCaldera: true},
          {cx: 144, peakH: 64, halfW: 38},
          {cx: 196, peakH: 76, halfW: 46, hasCaldera: true},
        ],
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawVolcanicPeaks(
        px,
        rect,
        W,
        RIDGE_H,
        '#7d4c37',
        '#3d2924',
        '#241816',
        '#ff691f',
        '#ffe07d',
        [
          {cx: 16, peakH: 48, halfW: 30},
          {cx: 62, peakH: 42, halfW: 28},
          {cx: 118, peakH: 54, halfW: 36, hasCaldera: true},
          {cx: 172, peakH: 44, halfW: 30},
          {cx: 222, peakH: 52, halfW: 32},
        ],
      );
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 9; i++) {
          drawCloudPuff(
            px,
            i * 27 + 10,
            24 + (i % 2) * 3,
            24,
            8,
            '#ff9d47',
            '#d96624',
            '#7a3118',
            W,
          );
        }
      },
      true,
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
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
      fillDitheredBands(px, W, SKY_H, [
        '#140e21',
        '#211736',
        '#31224d',
        '#452f69',
        '#5e3d82',
      ]);
      // Ominous eclipse ring
      drawPixelDisc(px, 120, 34, 15, '#c084fc');
      drawPixelDisc(px, 120, 34, 12, '#f472b6');
      drawPixelDisc(px, 120, 34, 10, '#181029');
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 7; i++) {
          drawCloudPuff(
            px,
            i * 35 + 14,
            22 + (i % 3) * 7,
            26,
            8,
            '#7e5fa8',
            '#48326b',
            '#25183d',
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawVolcanicPeaks(
        px,
        rect,
        W,
        RIDGE_H,
        '#6a558c',
        '#36284d',
        '#1f1630',
        '#a855f7',
        '#f472b6',
        [
          {cx: 34, peakH: 66, halfW: 28},
          {cx: 92, peakH: 76, halfW: 32},
          {cx: 152, peakH: 74, halfW: 30},
          {cx: 206, peakH: 68, halfW: 30},
        ],
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawRuinedArchSilhouettes(
        px,
        rect,
        W,
        RIDGE_H,
        '#5d4b7d',
        '#2c2140',
        '#171024',
        '#e879f9',
        5,
        4011,
      );
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 9; i++) {
          drawCloudPuff(
            px,
            i * 27 + 8,
            24,
            24,
            8,
            '#c084fc',
            '#7e3bd6',
            '#3b1b63',
            W,
          );
        }
      },
      true,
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
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
      fillDitheredBands(px, W, SKY_H, [
        '#526b82',
        '#6f899e',
        '#8da4b5',
        '#adc0cc',
        '#cbd9e0',
      ]);
      drawPixelDisc(px, 174, 38, 12, '#e8f4fa');
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 7; i++) {
          drawCloudPuff(
            px,
            i * 36 + 16,
            20 + (i % 2) * 8,
            26,
            8,
            '#f0f7fa',
            '#d2e0e8',
            '#a2b6c4',
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawVolcanicPeaks(
        px,
        rect,
        W,
        RIDGE_H,
        '#e6f0f5',
        '#8ba3b5',
        '#586e80',
        '#bae6fd',
        '#ffffff',
        [
          {cx: 34, peakH: 64, halfW: 38},
          {cx: 102, peakH: 76, halfW: 46},
          {cx: 168, peakH: 68, halfW: 40},
          {cx: 218, peakH: 60, halfW: 36},
        ],
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawPineSilhouetteRow(
        px,
        rect,
        W,
        RIDGE_H,
        (x) => 46 + Math.sin(x * 0.04) * 7,
        '#d9e6ed',
        '#4b6b78',
        '#2a434d',
        5022,
        7,
        16,
      );
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 9; i++) {
          drawCloudPuff(
            px,
            i * 27 + 12,
            24,
            24,
            7,
            '#eef6fa',
            '#c9dce6',
            '#9eb6c4',
            W,
          );
        }
      },
      true,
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
    const skyTex = makeSharpCanvasTex(W, SKY_H, (px, rect) => {
      fillDitheredBands(
        px,
        W,
        78,
        isAtoll
          ? ['#4e787d', '#6e9996', '#9ab8ab', '#ccd1b0', '#ebd4a4']
          : ['#587c94', '#7599ad', '#9ab5bf', '#c7ccc0', '#ebd5ab'],
      );
      drawPixelDisc(px, 168, 56, 12, '#fae6b8');
      drawPixelDisc(px, 168, 56, 7, '#fff6db');
      // Distant shimmering sea horizon band along bottom of sky curtain
      rect(0, 78, W, SKY_H - 78, '#1e4a63');
      for (let y = 80; y < SKY_H; y += 3) {
        rect(0, y, W, 1, y < 90 ? '#5b90ab' : '#2a607d');
      }
      // Golden sun reflection column dancing on the distant sea
      for (let y = 79; y < SKY_H; y += 2) {
        const span = 6 + Math.floor(((y - 79) / 28) * 14);
        rect(168 - Math.floor(span / 2), y, span, 1, '#f2d9a0');
      }
    });

    const cloudTex = makeSharpCanvasTex(
      W,
      CLOUD_H,
      (px) => {
        for (let i = 0; i < 7; i++) {
          drawCloudPuff(
            px,
            i * 36 + 14,
            18 + (i % 3) * 7,
            26,
            8,
            '#fff4db',
            '#e8d8ba',
            '#b8b29e',
            W,
          );
        }
      },
      true,
    );

    const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      drawVolcanicPeaks(
        px,
        rect,
        W,
        RIDGE_H,
        isAtoll ? '#7fa89b' : '#7395a6',
        isAtoll ? '#487368' : '#3d6175',
        isAtoll ? '#2b4d45' : '#234254',
        '#8cc2b0',
        '#e8d4a2',
        [
          {cx: 38, peakH: 34, halfW: 36},
          {cx: 126, peakH: 26, halfW: 34},
          {cx: 204, peakH: 38, halfW: 40},
        ],
      );
    });

    const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
      if (isAtoll) {
        drawRuinedArchSilhouettes(
          px,
          rect,
          W,
          RIDGE_H,
          '#87ab99',
          '#476b5f',
          '#27453d',
          '#7dd3fc',
          4,
          6044,
        );
      } else {
        // Gentle horizon wave silhouette band
        for (let x = 0; x < W; x++) {
          const wy = RIDGE_H - 12 - Math.round(Math.sin(x * 0.08) * 2);
          rect(x, wy, 1, RIDGE_H - wy, '#193d54');
          px(x, wy, '#76a6bd');
        }
      }
    });

    const mistTex = makeSharpCanvasTex(
      W,
      MIST_H,
      (px) => {
        for (let i = 0; i < 8; i++) {
          drawCloudPuff(
            px,
            i * 30 + 10,
            24,
            24,
            6,
            '#f2e5c9',
            '#c9d8de',
            '#8eb0bf',
            W,
          );
        }
      },
      true,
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

  const skyTex = makeSharpCanvasTex(W, SKY_H, (px) => {
    fillDitheredBands(px, W, SKY_H, skyBands);
    const rng = createSeededRandom(isCaldera ? 703 : isCrypt ? 702 : 701);
    for (let i = 0; i < 55; i++) {
      px(
        Math.floor(rng() * W),
        10 + Math.floor(rng() * 88),
        rng() < 0.35 ? glowDot : skyBands[skyBands.length - 1],
      );
    }
  });

  const cloudTex = makeSharpCanvasTex(
    W,
    CLOUD_H,
    (px) => {
      for (let i = 0; i < 8; i++) {
        drawCloudPuff(
          px,
          i * 30 + 12,
          28 + (i % 2) * 8,
          26,
          9,
          skyBands[4],
          skyBands[3],
          skyBands[1],
          W,
        );
      }
    },
    true,
  );

  const farRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
    drawRuinedArchSilhouettes(
      px,
      rect,
      W,
      RIDGE_H,
      skyBands[4],
      skyBands[2],
      skyBands[0],
      glowDot,
      5,
      7100,
    );
  });

  const midRidgeTex = makeSharpCanvasTex(W, RIDGE_H, (px, rect) => {
    drawRuinedArchSilhouettes(
      px,
      rect,
      W,
      RIDGE_H,
      skyBands[3],
      skyBands[1],
      skyBands[0],
      glowDot,
      4,
      7200,
    );
  });

  const mistTex = makeSharpCanvasTex(
    W,
    MIST_H,
    (px) => {
      for (let i = 0; i < 9; i++) {
        drawCloudPuff(
          px,
          i * 27 + 8,
          24,
          24,
          8,
          glowDot,
          skyBands[4],
          skyBands[2],
          W,
        );
      }
    },
    true,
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
