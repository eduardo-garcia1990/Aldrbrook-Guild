// tslint:disable
/* eslint-disable */
import * as THREE from 'three';

// ============================================================================
// BASE.PNG SPRITE SHEET PARSER, SLICER & 4-TONE PALETTE REMAPPER
// Models the attached `base.png` 15x6 overworld + 5x2 battle-stance sheet:
// - 5 color-tone columns: Peach (0), Bronze (1), Silver (2), Emerald (3), Rose (4)
// - 2 body builds: Sturdy (Rows 0-2 overworld + Row 6 battle) & Slim (Rows 3-5 + Row 7)
// - 3 overworld directions x 3 walk frames (stepL, stand, stepR): Down, Side, Up
// - 2 bottom 3/4 combat stance rows (Sturdy & Slim)
// Strict NearestFilter, imageSmoothingEnabled = false, transparent background key.
// ============================================================================

export type BaseBodyBuild = 'sturdy' | 'slim';
export type BaseToneColumn = 'peach' | 'bronze' | 'silver' | 'emerald' | 'rose';
export type BaseWalkDir = 'down' | 'side' | 'up';
export type BaseWalkFrame = 0 | 1 | 2; // 0 = stepL, 1 = stand, 2 = stepR

export interface BaseToneRamp {
  outline: string;
  shade: string;
  mid: string;
  light: string;
  hi: string;
  eye: string;
}

export const BASE_SHEET_TONES: Record<BaseToneColumn, BaseToneRamp> = {
  peach: {
    outline: '#161124',
    shade: '#994828',
    mid: '#d97c4a',
    light: '#f2a878',
    hi: '#ffd9b3',
    eye: '#ffffff',
  },
  bronze: {
    outline: '#161124',
    shade: '#4d2817',
    mid: '#7a462b',
    light: '#a66844',
    hi: '#c98e68',
    eye: '#ffffff',
  },
  silver: {
    outline: '#161124',
    shade: '#4b5d78',
    mid: '#7f95b0',
    light: '#b8cbe0',
    hi: '#e8f2fc',
    eye: '#ffffff',
  },
  emerald: {
    outline: '#161124',
    shade: '#144f1a',
    mid: '#2b852b',
    light: '#52bd48',
    hi: '#9ef086',
    eye: '#ffffff',
  },
  rose: {
    outline: '#161124',
    shade: '#6e193b',
    mid: '#b0325a',
    light: '#e65c7e',
    hi: '#ff9eb5',
    eye: '#ffffff',
  },
};

export const BASE_TONE_ORDER: readonly BaseToneColumn[] = [
  'peach',
  'bronze',
  'silver',
  'emerald',
  'rose',
];

export const BASE_SHEET_SPEC = {
  overworldCellW: 16,
  overworldCellH: 16,
  overworldColsPerTone: 3,
  overworldRowsPerBuild: 3,
  battleCellW: 24,
  battleCellH: 24,
  battleOriginY: 102,
  battleRowStrideY: 28,
  sheetW: 240,
  sheetH: 160,
} as const;

// ----------------------------------------------------------------------------
// EXACT PIXEL-ART TEMPLATES FOR `base.png` CELLS
// Tokens:
//   '.' = transparent
//   'k' = crisp 1px dark outline
//   '1' = deep shadow (4-tone ramp tier 1)
//   '2' = mid tone (4-tone ramp tier 2)
//   '3' = lit tone (4-tone ramp tier 3)
//   '4' = specular highlight (4-tone ramp tier 4)
//   'w' = crisp eye catchlight / sclera white
// ----------------------------------------------------------------------------

// 16x16 Overworld Front (Down) — Sturdy build (Row 0: stepL, stand, stepR)
const OW_STURDY_DOWN: readonly [readonly string[], readonly string[], readonly string[]] = [
  // Frame 0: Left stride
  [
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '..kk33322211kk..',
    '.k33k332211k21k.',
    '.k21k322211k11k.',
    '..kk.k2211k.kk..',
    '....k321k21k....',
    '...k211k.k11k...',
    '...k11k...kkk...',
    '....kk..........',
  ],
  // Frame 1: Neutral stand
  [
    '................',
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '..kk33322211kk..',
    '.k32k332211k21k.',
    '.k21k222111k11k.',
    '..kkk221111kkk..',
    '....k32k.k21k...',
    '....k11k.k11k...',
    '.....kk...kk....',
  ],
  // Frame 2: Right stride
  [
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '..kk33322211kk..',
    '.k32k332211k31k.',
    '.k11k222211k21k.',
    '..kk.k2211k.kk..',
    '....k21k321k....',
    '...k11k.k211k...',
    '...kkk...k11k...',
    '..........kk....',
  ],
];

// 16x16 Overworld Side (Facing RIGHT in canvas; flipped horizontally for Left) — Sturdy (Row 1)
const OW_STURDY_SIDE: readonly [readonly string[], readonly string[], readonly string[]] = [
  // Frame 0: Forward stride
  [
    '....kkkkkkk.....',
    '...k3344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3322kk....',
    '...k2333221k....',
    '..k22k3322k2k...',
    '..k11k2221k2k...',
    '...kkk2211kk....',
    '...k21k.k32k....',
    '..k11k...k21k...',
    '..kkk.....kkk...',
    '................',
  ],
  // Frame 1: Neutral side stand
  [
    '................',
    '....kkkkkkk.....',
    '...k3344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3322kk....',
    '...k2333221k....',
    '...k2k33221k....',
    '...k1k22111k....',
    '....kk2211k.....',
    '....k21k21k.....',
    '....k11k11k.....',
    '.....kk.kk......',
  ],
  // Frame 2: Passing stride
  [
    '....kkkkkkk.....',
    '...k3344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3322kk....',
    '...k2333221k....',
    '...k23k322k1k...',
    '...k12k221k1k...',
    '....kk2211kk....',
    '....k32kk21k....',
    '....k21kk11k....',
    '.....kkk.kk.....',
    '................',
  ],
];

// 16x16 Overworld Back (Up) — Sturdy build (Row 2)
const OW_STURDY_UP: readonly [readonly string[], readonly string[], readonly string[]] = [
  // Frame 0: Left stride
  [
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '..kk33322211kk..',
    '.k32k332211k21k.',
    '.k21k222111k11k.',
    '..kk.k2211k.kk..',
    '....k221k21k....',
    '...k111k.k11k...',
    '...k11k...kkk...',
    '....kk..........',
  ],
  // Frame 1: Neutral back stand
  [
    '................',
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '..kk33322211kk..',
    '.k32k332211k21k.',
    '.k21k222111k11k.',
    '..kkk221111kkk..',
    '....k21k.k21k...',
    '....k11k.k11k...',
    '.....kk...kk....',
  ],
  // Frame 2: Right stride
  [
    '....kkkkkkkk....',
    '...k44333221k...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '..kk33322211kk..',
    '.k32k332211k31k.',
    '.k11k222111k21k.',
    '..kk.k2211k.kk..',
    '....k21k221k....',
    '...k11k.k111k...',
    '...kkk...k11k...',
    '..........kk....',
  ],
];

// 16x16 Overworld Front (Down) — Slim build (Row 3: sleeker waist & shoulders)
const OW_SLIM_DOWN: readonly [readonly string[], readonly string[], readonly string[]] = [
  // Frame 0: Left stride
  [
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '...kk332211kk...',
    '..k32k3221k21k..',
    '..k21k2211k11k..',
    '...kk.k21k.kk...',
    '....k32kk21k....',
    '...k21k..k11k...',
    '...kkk....kk....',
    '................',
  ],
  // Frame 1: Neutral stand
  [
    '................',
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '...kk332211kk...',
    '..k32k3221k21k..',
    '..k21k2211k11k..',
    '...kkk2211kkk...',
    '....k21kk21k....',
    '....k11kk11k....',
    '.....kk..kk.....',
  ],
  // Frame 2: Right stride
  [
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k4333222211k..',
    '..k3322222111k..',
    '..k3k2k22k2k1k..',
    '..k2kwk22kwk1k..',
    '...k22222211k...',
    '...kk332211kk...',
    '..k32k3221k31k..',
    '..k11k2211k21k..',
    '...kk.k21k.kk...',
    '....k21kk32k....',
    '...k11k..k21k...',
    '....kk....kkk...',
    '................',
  ],
];

// 16x16 Overworld Side (Facing RIGHT; flipped for Left) — Slim build (Row 4)
const OW_SLIM_SIDE: readonly [readonly string[], readonly string[], readonly string[]] = [
  [
    '.....kkkkkk.....',
    '...kk344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3221kk....',
    '...k2k3221k.....',
    '..k21k2211k2k...',
    '...kkk2211kk....',
    '....k21k.k32k...',
    '...k11k...k21k..',
    '...kkk.....kkk..',
    '................',
    '................',
  ],
  [
    '................',
    '.....kkkkkk.....',
    '...kk344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3221kk....',
    '....k33221k.....',
    '...k2k2211k.....',
    '...k1k2211k.....',
    '....kk211k......',
    '....k21k21k.....',
    '....k11k11k.....',
    '.....kk.kk......',
  ],
  [
    '.....kkkkkk.....',
    '...kk344332k....',
    '..k233443322k...',
    '..k223333222k...',
    '..k1222222k2k...',
    '..k1122222kwk...',
    '...k11222222k...',
    '....kk3221kk....',
    '....k33221k.....',
    '...k2k322k1k....',
    '....kk221kk.....',
    '....k32kk21k....',
    '....k21kk11k....',
    '.....kkk.kk.....',
    '................',
    '................',
  ],
];

// 16x16 Overworld Back (Up) — Slim build (Row 5)
const OW_SLIM_UP: readonly [readonly string[], readonly string[], readonly string[]] = [
  [
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '...kk332211kk...',
    '..k32k3221k21k..',
    '..k21k2211k11k..',
    '...kk.k21k.kk...',
    '....k22kk21k....',
    '...k11k..k11k...',
    '...kkk....kk....',
    '................',
  ],
  [
    '................',
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '...kk332211kk...',
    '..k32k3221k21k..',
    '..k21k2211k11k..',
    '...kkk2211kkk...',
    '....k21kk21k....',
    '....k11kk11k....',
    '.....kk..kk.....',
  ],
  [
    '.....kkkkkk.....',
    '...kk443321kk...',
    '..k4433322211k..',
    '..k3332222111k..',
    '..k2222211111k..',
    '..k2211111111k..',
    '..k1111111111k..',
    '...k11111111k...',
    '...kk332211kk...',
    '..k32k3221k31k..',
    '..k11k2211k21k..',
    '...kk.k21k.kk...',
    '....k21kk22k....',
    '...k11k..k11k...',
    '....kk....kkk...',
    '................',
  ],
];

// 24x24 Bottom Combat 3/4 Stance — Sturdy Build (Row 6, facing RIGHT for BattleArena3D)
const BATTLE_STURDY_STANCE: readonly string[] = [
  '........................',
  '.......kkkkkkkk.........',
  '.....kk33444332kk.......',
  '....k233444333221k......',
  '....k233333332221k......',
  '....k122222222k22k......',
  '....k122222222kw2k......',
  '.....k1122222222k.......',
  '......kk122222kk........',
  '.....kk33332211kk.......',
  '....k333433221122k......',
  '...k32k3332211k322k.....',
  '...k21k3322111k221k.....',
  '...k11k2221111k11k......',
  '....kkk2221111kkk.......',
  '.....k332211122k........',
  '.....k2211kkk221k.......',
  '....k221k....k221k......',
  '....k21k......k221k.....',
  '...k211k......k211k.....',
  '...k111k......k111k.....',
  '..k2111k......k2111k....',
  '..kkkkkk......kkkkkk....',
  '........................',
];

// 24x24 Bottom Combat 3/4 Stance — Slim Build (Row 7, facing RIGHT for BattleArena3D)
const BATTLE_SLIM_STANCE: readonly string[] = [
  '........................',
  '........kkkkkkk.........',
  '......kk3444332k........',
  '.....k2334433322k.......',
  '.....k2333333222k.......',
  '.....k12222222k2k.......',
  '.....k12222222kwk.......',
  '......k112222222k.......',
  '.......kk12222kk........',
  '......kk333221kk........',
  '.....k3333221122k.......',
  '....k32k33221k32k.......',
  '....k21k22211k21k.......',
  '.....kkk22111kkk........',
  '......k3221122k.........',
  '.....k2211kk221k........',
  '.....k211k..k221k.......',
  '....k211k....k211k......',
  '....k11k......k21k......',
  '...k211k......k111k.....',
  '...k11k........k11k.....',
  '..k2111k......k2111k....',
  '..kkkkkk......kkkkkk....',
  '........................',
];

export interface BaseSpriteSheetAtlas {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
  externalLoaded: boolean;
}

let cachedBaseSheetAtlas: BaseSpriteSheetAtlas | null = null;

/**
 * Strips solid background keys (such as opaque white #ffffff or magenta #ff00ff
 * sampled from image corners) from an imported `base.png` sprite sheet canvas so
 * zero stray white/background pixels leak onto sliced hero or villager sprites.
 */
export function stripSheetBackgroundKey(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  if (d.length < 4) return;
  // Check top-left corner alpha; if already transparent, also guard stray pure-white outer borders
  const bgA = d[3];
  if (bgA < 16) return;
  const bgR = d[0];
  const bgG = d[1];
  const bgB = d[2];
  const isNearBg = (r: number, g: number, b: number, a: number) =>
    a > 0 &&
    Math.abs(r - bgR) <= 10 &&
    Math.abs(g - bgG) <= 10 &&
    Math.abs(b - bgB) <= 10;

  // Flood-fill from outer border pixels so interior white eye glints stay 100% preserved!
  const visited = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (isNearBg(d[o], d[o + 1], d[o + 2], d[o + 3])) {
      visited[idx] = 1;
      stack.push(idx);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length > 0) {
    const idx = stack.pop()!;
    const o = idx * 4;
    d[o + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  ctx.putImageData(img, 0, 0);
}

function drawTemplateCell(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  rows: readonly string[],
  ramp: BaseToneRamp,
): void {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const col =
        ch === 'k'
          ? ramp.outline
          : ch === '1'
            ? ramp.shade
            : ch === '2'
              ? ramp.mid
              : ch === '3'
                ? ramp.light
                : ch === '4'
                  ? ramp.hi
                  : ch === 'w'
                    ? ramp.eye
                    : null;
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x0 + c, y0 + r, 1, 1);
    }
  }
}

/**
 * Builds and caches the canonical `base.png` sprite sheet canvas & NearestFilter
 * texture atlas synchronously with zero external 404 fetches.
 */
export function getBaseSpriteSheetAtlas(): BaseSpriteSheetAtlas {
  if (cachedBaseSheetAtlas) return cachedBaseSheetAtlas;

  const {
    sheetW,
    sheetH,
    overworldCellW,
    overworldCellH,
    battleCellW,
    battleOriginY,
    battleRowStrideY,
  } = BASE_SHEET_SPEC;
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, sheetW, sheetH);

  // Render all 5 color-tone columns across Rows 0-5 (Sturdy & Slim x Down/Side/Up x 3 frames)
  for (let toneIdx = 0; toneIdx < BASE_TONE_ORDER.length; toneIdx++) {
    const toneKey = BASE_TONE_ORDER[toneIdx];
    const ramp = BASE_SHEET_TONES[toneKey];
    const colBase = toneIdx * 3;

    const buildRows: ReadonlyArray<
      readonly [readonly string[], readonly string[], readonly string[]]
    > = [
      OW_STURDY_DOWN,
      OW_STURDY_SIDE,
      OW_STURDY_UP,
      OW_SLIM_DOWN,
      OW_SLIM_SIDE,
      OW_SLIM_UP,
    ];

    for (let rowIdx = 0; rowIdx < buildRows.length; rowIdx++) {
      const triple = buildRows[rowIdx];
      for (let f = 0; f < 3; f++) {
        drawTemplateCell(
          ctx,
          (colBase + f) * overworldCellW,
          rowIdx * overworldCellH,
          triple[f],
          ramp,
        );
      }
    }

    // Bottom Battle Stance Rows (Row 6 = Sturdy, Row 7 = Slim) centered under each 48px tone column
    const battleX = toneIdx * (overworldCellW * 3) + Math.floor((overworldCellW * 3 - battleCellW) / 2);
    drawTemplateCell(ctx, battleX, battleOriginY, BATTLE_STURDY_STANCE, ramp);
    drawTemplateCell(
      ctx,
      battleX,
      battleOriginY + battleRowStrideY,
      BATTLE_SLIM_STANCE,
      ramp,
    );
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.__sharedPooled = true;
  texture.needsUpdate = true;

  cachedBaseSheetAtlas = {
    canvas,
    texture,
    width: sheetW,
    height: sheetH,
    externalLoaded: false,
  };
  return cachedBaseSheetAtlas;
}

/**
 * Computes source rectangle [sx, sy, sw, sh] inside `base.png` for any
 * overworld walk frame or battle stance frame.
 */
export function getBaseSheetFrameRect(
  opts:
    | {
        kind: 'overworld';
        build: BaseBodyBuild;
        dir: BaseWalkDir;
        frame: BaseWalkFrame;
        tone?: BaseToneColumn;
      }
    | {
        kind: 'battle';
        build: BaseBodyBuild;
        tone?: BaseToneColumn;
      },
): {sx: number; sy: number; sw: number; sh: number} {
  const toneIdx = Math.max(
    0,
    BASE_TONE_ORDER.indexOf(opts.tone ?? 'peach'),
  );
  if (opts.kind === 'overworld') {
    const dirIdx = opts.dir === 'down' ? 0 : opts.dir === 'side' ? 1 : 2;
    const row = (opts.build === 'sturdy' ? 0 : 3) + dirIdx;
    const col = toneIdx * 3 + opts.frame;
    return {
      sx: col * BASE_SHEET_SPEC.overworldCellW,
      sy: row * BASE_SHEET_SPEC.overworldCellH,
      sw: BASE_SHEET_SPEC.overworldCellW,
      sh: BASE_SHEET_SPEC.overworldCellH,
    };
  }
  const battleX =
    toneIdx * (BASE_SHEET_SPEC.overworldCellW * 3) +
    Math.floor(
      (BASE_SHEET_SPEC.overworldCellW * 3 - BASE_SHEET_SPEC.battleCellW) / 2,
    );
  const battleY =
    BASE_SHEET_SPEC.battleOriginY +
    (opts.build === 'sturdy' ? 0 : BASE_SHEET_SPEC.battleRowStrideY);
  return {
    sx: battleX,
    sy: battleY,
    sw: BASE_SHEET_SPEC.battleCellW,
    sh: BASE_SHEET_SPEC.battleCellH,
  };
}

/**
 * Picks the closest `base.png` tone column for a given hex skin color so
 * source frames naturally match warm peach, rich bronze, or pale/cool skin ramps
 * before exact 4-tone palette remapping.
 */
export function pickBaseToneColumnForSkin(skinHex: string): BaseToneColumn {
  const c = new THREE.Color(skinHex);
  const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
  if (c.b > c.r + 0.08 && c.b > c.g) return 'silver';
  if (c.g > c.r + 0.08 && c.g > c.b + 0.05) return 'emerald';
  if (lum < 0.56) return 'bronze';
  return 'peach';
}

export interface FourToneRamp {
  hi: string;
  light: string;
  mid: string;
  shade: string;
}

export function buildFourToneRamp(baseHex: string): FourToneRamp {
  const make = (f: number) => {
    const c = new THREE.Color(baseHex);
    c.r = Math.min(1, Math.max(0, c.r * f));
    c.g = Math.min(1, Math.max(0, c.g * f));
    c.b = Math.min(1, Math.max(0, c.b * f));
    return `#${c.getHexString()}`;
  };
  return {
    hi: make(1.24),
    light: make(1.06),
    mid: make(0.9),
    shade: make(0.64),
  };
}

const scratchSliceCanvas = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  return c;
})();

/**
 * Slices a frame from `base.png` with strict nearest-neighbor sampling and
 * remaps its 4-tone cel-shaded luminance tiers onto the target character's
 * Head (skin), Torso/Arms (tunic/clothes), and Legs/Boots (pants/boots) ramps!
 * Preserves the exact `base.png` silhouette, specular forehead highlights,
 * expressive eyes, and crisp dark outlines with zero background leakage.
 */
export function stampRemappedBaseSheetFrame(
  px: (x: number, y: number, color: string) => void,
  opts: {
    frameSpec:
      | {
          kind: 'overworld';
          build: BaseBodyBuild;
          dir: BaseWalkDir;
          frame: BaseWalkFrame;
          tone?: BaseToneColumn;
        }
      | {
          kind: 'battle';
          build: BaseBodyBuild;
          tone?: BaseToneColumn;
        };
    destX: number;
    destY: number;
    scaleY?: number;
    flipX?: boolean;
    outlineColor?: string;
    headRamp: FourToneRamp;
    torsoRamp: FourToneRamp;
    legsRamp: FourToneRamp;
    bootsRamp?: FourToneRamp;
    eyeColor?: string;
    /** Row thresholds inside the sliced cell separating head -> torso -> legs -> boots. */
    splitRows?: {headEnd: number; torsoEnd: number; bootsStart: number};
    /** Optional y-shift per row for kneeling crouch / guard brace poses. */
    squishBottomRows?: number;
  },
): void {
  const atlas = getBaseSpriteSheetAtlas();
  const rect = getBaseSheetFrameRect(opts.frameSpec);
  const srcCanvas = scratchSliceCanvas ?? document.createElement('canvas');
  const sCtx = srcCanvas.getContext('2d', {willReadFrequently: true})!;
  sCtx.imageSmoothingEnabled = false;
  sCtx.clearRect(0, 0, rect.sw, rect.sh);
  sCtx.drawImage(
    atlas.canvas,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    rect.sw,
    rect.sh,
  );

  const img = sCtx.getImageData(0, 0, rect.sw, rect.sh).data;
  const toneRamp = BASE_SHEET_TONES[opts.frameSpec.tone ?? 'peach'];
  const cOutline = new THREE.Color(toneRamp.outline);
  const cShade = new THREE.Color(toneRamp.shade);
  const cMid = new THREE.Color(toneRamp.mid);
  const cLight = new THREE.Color(toneRamp.light);
  const cHi = new THREE.Color(toneRamp.hi);

  const colorDistSq = (
    r: number,
    g: number,
    b: number,
    target: THREE.Color,
  ) => {
    const dr = r / 255 - target.r;
    const dg = g / 255 - target.g;
    const db = b / 255 - target.b;
    return dr * dr + dg * dg + db * db;
  };

  const defaults =
    opts.frameSpec.kind === 'battle'
      ? {headEnd: 9, torsoEnd: 16, bootsStart: 20}
      : {headEnd: 8, torsoEnd: 12, bootsStart: 14};
  const splits = opts.splitRows ?? defaults;
  const outlineCol = opts.outlineColor ?? '#161124';
  const bootsRamp = opts.bootsRamp ?? opts.legsRamp;
  const squish = opts.squishBottomRows ?? 0;

  for (let sy = 0; sy < rect.sh; sy++) {
    // For kneeling/crouching battle stance, compress lower legs cleanly while keeping feet planted
    if (squish > 0 && sy >= splits.torsoEnd && sy < splits.torsoEnd + squish) {
      continue;
    }
    const dstRow =
      squish > 0 && sy < splits.torsoEnd
        ? opts.destY + sy + squish
        : opts.destY + sy;

    for (let sx = 0; sx < rect.sw; sx++) {
      const o = (sy * rect.sw + sx) * 4;
      const a = img[o + 3];
      if (a < 128) continue;

      const r = img[o];
      const g = img[o + 1];
      const b = img[o + 2];

      const dx = opts.flipX
        ? opts.destX + (rect.sw - 1 - sx)
        : opts.destX + sx;

      // Preserve pure white eye catchlights cleanly
      if (r > 244 && g > 244 && b > 244) {
        px(dx, dstRow, opts.eyeColor ?? '#ffffff');
        continue;
      }

      // Classify exact 4-tone shading tier from `base.png` reference pixel
      const dOut = colorDistSq(r, g, b, cOutline);
      if (dOut < 0.03) {
        px(dx, dstRow, outlineCol);
        continue;
      }

      const d1 = colorDistSq(r, g, b, cShade);
      const d2 = colorDistSq(r, g, b, cMid);
      const d3 = colorDistSq(r, g, b, cLight);
      const d4 = colorDistSq(r, g, b, cHi);

      let tier: 'shade' | 'mid' | 'light' | 'hi' = 'mid';
      let best = d2;
      if (d1 < best) {
        best = d1;
        tier = 'shade';
      }
      if (d3 < best) {
        best = d3;
        tier = 'light';
      }
      if (d4 < best) {
        tier = 'hi';
      }

      // Map body zone to appropriate character ramp
      let zoneRamp: FourToneRamp;
      if (sy < splits.headEnd) {
        zoneRamp = opts.headRamp;
      } else if (sy < splits.torsoEnd) {
        // Outer hand/fist pixels on sturdy/slim arms keep skin tone for crisp readability!
        const isOuterHand =
          opts.frameSpec.kind === 'overworld' &&
          sy >= splits.headEnd + 1 &&
          sy <= splits.torsoEnd - 1 &&
          (sx <= 2 || sx >= rect.sw - 3);
        zoneRamp = isOuterHand ? opts.headRamp : opts.torsoRamp;
      } else if (sy < splits.bootsStart) {
        zoneRamp = opts.legsRamp;
      } else {
        zoneRamp = bootsRamp;
      }

      px(dx, dstRow, zoneRamp[tier]);
    }
  }
}
