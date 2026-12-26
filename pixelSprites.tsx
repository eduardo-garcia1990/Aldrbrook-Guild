// tslint:disable
/* eslint-disable */
import React from 'react';
import * as THREE from 'three';
import {
  type BaseBodyBuild,
  type BaseWalkDir,
  type BaseWalkFrame,
  buildFourToneRamp,
  getBaseSpriteSheetAtlas,
  pickBaseToneColumnForSkin,
  stampRemappedBaseSheetFrame,
} from './baseSpriteSheet';
import {
  buildSheetMonsterFrame,
  MONSTER_SHEET_MAP,
} from './monsterSpriteSheet';
import type {ElementType, EnemyArchetype, HeroClassId} from './types';
import {createSeededRandom} from './utils';

// ============================================================================
// CORE PIXEL-ART CANVAS HELPERS (Strict NearestFilter, Zero Mipmaps)
// ============================================================================

export function makePixelTexture(
  w: number,
  h: number,
  draw: (
    px: (x: number, y: number, color: string) => void,
    rect: (x: number, y: number, rw: number, rh: number, color: string) => void,
    ctx: CanvasRenderingContext2D,
  ) => void,
  repeatX = 1,
  repeatY = 1,
): {texture: THREE.CanvasTexture; dataUrl: string} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  };
  const rect = (
    x: number,
    y: number,
    rw: number,
    rh: number,
    color: string,
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };

  draw(px, rect, ctx);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.__sharedPooled = true;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;

  return {texture, dataUrl: canvas.toDataURL()};
}

/**
 * Generates a crisp nearest-neighbor height/bump texture (linear space, zero mipmaps)
 * so 3D diorama surfaces catch directional sunlight and point lights with pixel-accurate relief.
 */
export function makePixelBumpTexture(
  w: number,
  h: number,
  draw: (
    px: (x: number, y: number, lum: number) => void,
    rect: (x: number, y: number, rw: number, rh: number, lum: number) => void,
  ) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const toGray = (lum: number) => {
    const v = Math.max(0, Math.min(255, Math.round(lum)));
    return `rgb(${v},${v},${v})`;
  };
  const px = (x: number, y: number, lum: number) => {
    ctx.fillStyle = toGray(lum);
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  };
  const rect = (
    x: number,
    y: number,
    rw: number,
    rh: number,
    lum: number,
  ) => {
    ctx.fillStyle = toGray(lum);
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };

  draw(px, rect);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
}

function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, Math.max(0, c.r * factor));
  c.g = Math.min(1, Math.max(0, c.g * factor));
  c.b = Math.min(1, Math.max(0, c.b * factor));
  return `#${c.getHexString()}`;
}

export const PIXEL_HAIR_COLORS: Record<HeroClassId, string> = {
  fighter: '#a8281c',
  mage: '#1e293b',
  cleric: '#d99b43',
  rogue: '#232852',
  paladin: '#e6c15a',
  ranger: '#7c4a21',
};

export const PIXEL_EYE_COLORS: Record<HeroClassId, string> = {
  fighter: '#38bdf8',
  mage: '#fde047',
  cleric: '#2563eb',
  rogue: '#c084fc',
  paladin: '#38bdf8',
  ranger: '#22c55e',
};

// Sentinel dark ink replaced per-pixel by tinted brown/navy/charcoal outlines in refineCharacterSpriteCanvas
const INK = '#161124';
const INK_R = 0x16;
const INK_G = 0x11;
const INK_B = 0x24;

let cachedOvalShadowTex: THREE.CanvasTexture | null = null;

/**
 * Shared soft feathered oval ground contact shadow texture placed directly under
 * every Hero, NPC, Villager, and Monster sprite's feet.
 */
export function getSoftOvalShadowTexture(): THREE.CanvasTexture {
  if (cachedOvalShadowTex) return cachedOvalShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 48);
  ctx.save();
  ctx.translate(32, 24);
  ctx.scale(1.0, 0.72);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  grad.addColorStop(0.0, 'rgba(18, 15, 24, 0.62)');
  grad.addColorStop(0.45, 'rgba(20, 17, 26, 0.44)');
  grad.addColorStop(0.78, 'rgba(22, 18, 28, 0.16)');
  grad.addColorStop(1.0, 'rgba(22, 18, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__allowLinear = true;
  tex.userData.__sharedPooled = true;
  tex.needsUpdate = true;
  cachedOvalShadowTex = tex;
  return tex;
}

/**
 * Post-processes any Hero, NPC, or Monster pixel canvas (zero blur, 100% pixel-exact) to:
 * 1. Replace harsh uniform outlines with darker hue-tinted outlines (deep warm brown,
 *    midnight navy, mossy charcoal, or slate charcoal) sampled from adjacent body colors.
 * 2. Sculpt 3-4 painterly directional shading tones across hair, cloaks, armor, and scales
 *    so sprites read as naturally shaded by the 3D miniature diorama lighting.
 */
function refineCharacterSpriteCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  skipShading = false,
): void {
  if (skipShading) return;
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;

  const isInkAt = (x: number, y: number): boolean => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    const o = (y * w + x) * 4;
    return (
      src[o + 3] > 200 &&
      Math.abs(src[o] - INK_R) <= 4 &&
      Math.abs(src[o + 1] - INK_G) <= 4 &&
      Math.abs(src[o + 2] - INK_B) <= 4
    );
  };

  const isOpaqueColorAt = (x: number, y: number): boolean => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    const o = (y * w + x) * 4;
    if (src[o + 3] <= 200) return false;
    return !isInkAt(x, y);
  };

  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (src[o + 3] <= 200) continue;

      if (isInkAt(x, y)) {
        // Sample adjacent colored neighbors to pick a rich darker tinted outline!
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ];
        for (let k = 0; k < dirs.length; k++) {
          const nx = x + dirs[k][0];
          const ny = y + dirs[k][1];
          if (isOpaqueColorAt(nx, ny)) {
            const no = (ny * w + nx) * 4;
            const wt = k < 4 ? 2 : 1;
            sr += src[no] * wt;
            sg += src[no + 1] * wt;
            sb += src[no + 2] * wt;
            cnt += wt;
          }
        }
        if (cnt > 0) {
          const ar = sr / cnt;
          const ag = sg / cnt;
          const ab = sb / cnt;
          // Blend into rich deep brown, midnight navy, mossy charcoal, or warm slate charcoal
          let baseR = 42;
          let baseG = 38;
          let baseB = 44; // warm charcoal fallback
          if (ar > ab + 16 && ar >= ag - 6) {
            // Warm tones (skin, crimson, wood, gold, auburn hair) -> deep warm chestnut brown
            baseR = 54;
            baseG = 34;
            baseB = 26;
          } else if (ab >= ar + 10) {
            // Cool tones (blue cloaks, silver armor, ice, violet) -> deep midnight navy
            baseR = 28;
            baseG = 37;
            baseB = 60;
          } else if (ag > ar + 10 && ag > ab + 6) {
            // Verdant tones (emerald cloaks, moss) -> deep woodland olive charcoal
            baseR = 28;
            baseG = 44;
            baseB = 31;
          }
          // Subtle hue tinting toward neighbor + slightly lighter on upper sunlit edge
          const topLit = y < h * 0.45 ? 1.12 : 0.96;
          dst[o] = clampByte((baseR * 0.72 + ar * 0.16) * topLit);
          dst[o + 1] = clampByte((baseG * 0.72 + ag * 0.16) * topLit);
          dst[o + 2] = clampByte((baseB * 0.72 + ab * 0.16) * topLit);
        } else {
          // Pure warm charcoal fallback (never harsh #000)
          dst[o] = 40;
          dst[o + 1] = 36;
          dst[o + 2] = 44;
        }
        continue;
      }

      // Interior sprite pixel: sculpt subtle 4-tone directional 3D diorama shading!
      const r = src[o];
      const g = src[o + 1];
      const b = src[o + 2];
      // Leave pure specular white glints (eyes/blade tips) & glowing bright yellows crisp
      if (r > 246 && g > 246 && b > 246) continue;

      const upIsEdge = !isOpaqueColorAt(x, y - 1);
      const leftIsEdge = !isOpaqueColorAt(x - 1, y);
      const downIsEdge = !isOpaqueColorAt(x, y + 1);
      const rightIsEdge = !isOpaqueColorAt(x + 1, y);

      // Quantized 4-tier lighting factor (upper-left sun catch -> mid -> warm shade -> deep lower-right crevice)
      let mult = 1.0;
      let warmShiftR = 0;
      let coolShiftB = 0;

      if ((upIsEdge || leftIsEdge) && y < h * 0.78) {
        // Tier 1: Warm golden-hour rim highlight along top/left contour
        mult = upIsEdge && leftIsEdge ? 1.16 : 1.1;
        warmShiftR = 8;
      } else if (downIsEdge && rightIsEdge) {
        // Tier 4: Deepest lower-right ambient occlusion pocket
        mult = 0.74;
        coolShiftB = 10;
      } else if (downIsEdge || rightIsEdge) {
        // Tier 3: Soft lower/right form shadow
        mult = 0.84;
        coolShiftB = 7;
      } else {
        // Subtle vertical diorama gradient + checkerboard micro-dither for painterly 4-tone richness
        const vNorm = y / Math.max(1, h - 1);
        const checker = ((x + y) & 1) === 0 ? 0.025 : -0.025;
        mult = 1.04 - vNorm * 0.13 + checker;
      }

      dst[o] = clampByte(r * mult + warmShiftR);
      dst[o + 1] = clampByte(g * mult + warmShiftR * 0.5);
      dst[o + 2] = clampByte(b * mult + coolShiftB);
    }
  }

  ctx.putImageData(img, 0, 0);
}

function makeCharacterPixelTexture(
  w: number,
  h: number,
  draw: (
    px: (x: number, y: number, color: string) => void,
    rect: (x: number, y: number, rw: number, rh: number, color: string) => void,
    ctx: CanvasRenderingContext2D,
  ) => void,
  skipRefine = false,
): {texture: THREE.CanvasTexture; dataUrl: string} {
  return makePixelTexture(w, h, (px, rect, ctx) => {
    draw(px, rect, ctx);
    refineCharacterSpriteCanvas(ctx, w, h, skipRefine);
  });
}

function stampArt(
  px: (x: number, y: number, color: string) => void,
  x0: number,
  y0: number,
  rows: readonly string[],
  pal: Record<string, string>,
) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const col = pal[ch];
      if (col) px(x0 + c, y0 + r, col);
    }
  }
}

// ============================================================================
// BASE.PNG-DRIVEN 16-BIT HERO SPRITES (Overworld 4-Dir Walk + Battle 3/4 Stance)
// ============================================================================

export type HeroSpriteFacing = BaseWalkDir;

export interface PixelAnimSet {
  // Battle 3/4 stance frames (derived from `base.png` Rows 6-7 + class/promotion overlays)
  idleA: THREE.CanvasTexture;
  idleB: THREE.CanvasTexture;
  walkA: THREE.CanvasTexture;
  walkB: THREE.CanvasTexture;
  action: THREE.CanvasTexture;
  kneelA: THREE.CanvasTexture;
  kneelB: THREE.CanvasTexture;
  guard: THREE.CanvasTexture;
  // Overworld directional walk cycles (derived from `base.png` Rows 0-5 + class/promotion overlays)
  downIdle: THREE.CanvasTexture;
  downWalkA: THREE.CanvasTexture;
  downWalkB: THREE.CanvasTexture;
  upIdle: THREE.CanvasTexture;
  upWalkA: THREE.CanvasTexture;
  upWalkB: THREE.CanvasTexture;
  sideIdle: THREE.CanvasTexture;
  sideWalkA: THREE.CanvasTexture;
  sideWalkB: THREE.CanvasTexture;
  portraitUrl: string;
  actionPortraitUrl: string;
}

const MAX_HERO_CACHE_ENTRIES = 64;
const heroCache = new Map<string, PixelAnimSet>();

function disposeHeroAnimSet(set: PixelAnimSet): void {
  const unique = new Set<THREE.CanvasTexture>([
    set.idleA,
    set.idleB,
    set.walkA,
    set.walkB,
    set.action,
    set.kneelA,
    set.kneelB,
    set.guard,
    set.downIdle,
    set.downWalkA,
    set.downWalkB,
    set.upIdle,
    set.upWalkA,
    set.upWalkB,
    set.sideIdle,
    set.sideWalkA,
    set.sideWalkB,
  ]);
  unique.forEach((tex) => {
    try {
      tex.dispose();
    } catch {
      // Ignore already-disposed textures.
    }
  });
}

function getHeroBaseBuild(classId: HeroClassId): BaseBodyBuild {
  return classId === 'fighter' ||
    classId === 'paladin' ||
    classId === 'ranger'
    ? 'sturdy'
    : 'slim';
}

function getHeroPaletteColors(opts: {
  classId: HeroClassId;
  tunic: string;
  pants: string;
  armorId: string | null;
  promoted: boolean;
}) {
  const {classId, tunic, pants, armorId, promoted} = opts;
  let torsoCol = tunic;
  let legsCol = pants;
  let bootsCol = '#7c4a21';

  if (classId === 'fighter') {
    if (promoted) {
      // Knight: gleaming steel-slate plate with hero's tunicColor surcoat/cape accents
      torsoCol = '#cbd5e1';
      legsCol = '#64748b';
      bootsCol = '#e2e8f0';
    } else if (armorId === 'iron_plate' || armorId === 'mithril_mail') {
      torsoCol = '#94a3b8';
    }
  } else if (classId === 'mage') {
    // Archmage: rich royal-trimmed robe preserving hero's tunicColor accent
    torsoCol = promoted ? shadeHex(tunic, 0.78) : tunic;
    legsCol = promoted ? '#172554' : shadeHex(tunic, 0.78);
    bootsCol = '#5c3618';
  } else if (classId === 'cleric') {
    torsoCol = '#f8fafc';
    legsCol = '#e2e8f0';
    bootsCol = promoted ? '#d9a432' : '#7c4a21';
  } else if (classId === 'rogue') {
    torsoCol = promoted ? '#272459' : tunic;
    legsCol = promoted ? '#18163a' : pants;
    bootsCol = promoted ? '#475569' : '#45240e';
  } else if (classId === 'paladin') {
    torsoCol = promoted ? '#f8fafc' : '#cbd5e1';
    legsCol = promoted ? '#e2e8f0' : pants;
    bootsCol = promoted ? '#f5c451' : '#94a3b8';
  } else if (classId === 'ranger') {
    torsoCol = promoted ? '#15803d' : tunic;
    legsCol = promoted ? '#064e3b' : pants;
    bootsCol = '#7c4a21';
  }

  return {torsoCol, legsCol, bootsCol};
}

function buildCommonHeroPal(opts: {
  classId: HeroClassId;
  skin: string;
  tunic: string;
  pants: string;
}): Record<string, string> {
  const {classId, skin, tunic, pants} = opts;
  const hair = PIXEL_HAIR_COLORS[classId];
  return {
    k: INK,
    s: skin,
    S: shadeHex(skin, 1.14),
    d: shadeHex(skin, 0.78),
    e: PIXEL_EYE_COLORS[classId],
    w: '#ffffff',
    W: '#ffffff',
    t: tunic,
    T: shadeHex(tunic, 1.24),
    u: shadeHex(tunic, 0.68),
    p: pants,
    P: shadeHex(pants, 1.18),
    q: shadeHex(pants, 0.72),
    h: hair,
    H: shadeHex(hair, 1.32),
    j: shadeHex(hair, 0.68),
    g: '#f5c451',
    G: '#fef08a',
    o: '#a16207',
    m: '#cbd5e1',
    M: '#f8fafc',
    n: '#64748b',
    b: '#7c4a21',
    B: '#b0723b',
    v: '#45240e',
    r: '#dc2626',
    R: '#f87171',
    x: '#7f1d1d',
    c: '#2563eb',
    C: '#60a5fa',
    z: '#172554',
    a: '#f8fafc',
    A: '#e2e8f0',
    i: '#94a3b8',
    f: '#15803d',
    F: '#34d399',
    l: '#064e3b',
    y: '#fde047',
    Q: '#38bdf8',
    E: '#c084fc',
    D: '#1e1b4b',
    N: '#312e81',
    V: '#110c1e',
  };
}

/**
 * Draws a unified, high-readability 32x32 battle hero sprite directly on top of
 * the sliced `base.png` overworld-proportioned side body (ensuring battle heroes
 * closely match their overworld proportions, palette, and 4-tone shading!) with
 * unmistakable base & promoted class outfits, capes, headgear, shields & weapons.
 */
function drawHeroBattleFrameFromBase(
  px: (x: number, y: number, color: string) => void,
  rect: (x: number, y: number, rw: number, rh: number, color: string) => void,
  opts: {
    classId: HeroClassId;
    skin: string;
    tunic: string;
    pants: string;
    weaponId: string | null;
    armorId: string | null;
    promoted: boolean;
    frame: 'idleA' | 'idleB' | 'action' | 'kneelA' | 'kneelB' | 'guard';
  },
) {
  const {classId, skin, tunic, pants, weaponId, armorId, promoted, frame} = opts;
  const build = getHeroBaseBuild(classId);
  const tone = pickBaseToneColumnForSkin(skin);
  const {torsoCol, legsCol, bootsCol} = getHeroPaletteColors({
    classId,
    tunic,
    pants,
    armorId,
    promoted,
  });
  const basePal = buildCommonHeroPal({classId, skin, tunic, pants});

  const isKneel = frame === 'kneelA' || frame === 'kneelB';
  const isGuard = frame === 'guard';
  const isAct = frame === 'action';
  const bob =
    frame === 'kneelB'
      ? 1
      : frame === 'idleB' || isGuard
        ? 1
        : 0;
  // Compact chibi-heroic anchor inside 32x32 canvas: feet sit cleanly at y=30..31,
  // leaving generous 10px headroom for tall Archmage hats, Knight plumes, & Templar crowns!
  const squish = frame === 'kneelB' ? 3 : frame === 'kneelA' ? 2 : 0;
  const ox = isAct ? 9 : isGuard ? 7 : 8;
  const oy = 14 + bob; // 16px overworld side body occupies y=14..29 (kneel shifts upper body down)
  const hy = oy + squish;
  const sway = isAct ? -1 : frame === 'idleB' ? 1 : 0;

  // Choose the exact `base.png` overworld side walk/stand frame for authentic proportion match:
  // - idleA/idleB -> side stand (frame 1)
  // - action -> forward stride lunge (frame 0)
  // - guard / kneel -> braced wide stance (frame 2)
  const owFrame: BaseWalkFrame = isAct ? 0 : isGuard || isKneel ? 2 : 1;

  // =========================================================================
  // 1. REAR CAPE / MANTLE / QUIVER / OFF-HAND BLADE (Behind Hero Silhouette)
  // =========================================================================
  if (promoted) {
    if (classId === 'fighter') {
      // Knight: billowing crimson-and-gold shoulder cape
      stampArt(
        px,
        ox - 6 + sway,
        hy + 7,
        [
          '....kkkkk.',
          '...kRRrrk.',
          '..kRRrrrk.',
          '.kRRrrrxk.',
          'kRRrrrxxk.',
          'kRrrrxxxk.',
          'kggxxxxxk.',
          '.kGGggxxk.',
          '..kkkkkkk.',
        ],
        basePal,
      );
    } else if (classId === 'mage') {
      // Archmage: ornate layered midnight-and-gold arcane mantle
      stampArt(
        px,
        ox - 5 + sway,
        hy + 7,
        [
          '...kkkkk.',
          '..kGGcck.',
          '.kGcczzk.',
          'kCcczzzk.',
          'kczGGzzk.',
          'kGGggozk.',
          '.kkkkkkk.',
        ],
        basePal,
      );
    } else if (classId === 'cleric') {
      // High Priest: flowing white-and-gold ceremonial mantle
      stampArt(
        px,
        ox - 5 + sway,
        hy + 7,
        [
          '...kkkkk.',
          '..kAAaak.',
          '.kAAaaik.',
          'kAaaGGik.',
          'kAAaGGik.',
          'kGGgggik.',
          '.kkkkkkk.',
        ],
        basePal,
      );
    } else if (classId === 'rogue') {
      // Assassin: whipping crimson scarf/capelet + reverse off-hand curved blade
      stampArt(
        px,
        ox - 7 + sway,
        hy + 5,
        [
          '....kkkkkk',
          '..kkRRrrrk',
          '.kRRrrxxxk',
          'kRRrxxk.kk',
          'krrxk.....',
          '.kk.......',
        ],
        basePal,
      );
      // Off-hand reverse shadow blade visible behind hip
      stampArt(
        px,
        ox - 5,
        hy + 10,
        [
          '...kk..',
          '..kWWk.',
          '.kEBBk.',
          'kWEEk..',
          '.kkk...',
        ],
        {...basePal, W: '#ffffff', B: '#e879f9'},
      );
    } else if (classId === 'paladin') {
      // Templar: royal-blue & gold shoulder cape
      stampArt(
        px,
        ox - 6 + sway,
        hy + 7,
        [
          '...kkkkk.',
          '..kGGCCk.',
          '.kGCCCcck',
          'kCCCcczzk',
          'kCcczzzzk',
          'kGGggzzzk',
          '.kkkkkkkk',
        ],
        basePal,
      );
    } else if (classId === 'ranger') {
      // Marksman: billowing hooded emerald cloak
      stampArt(
        px,
        ox - 6 + sway,
        hy + 6,
        [
          '....kkkkk.',
          '...kFFffk.',
          '..kFFfffk.',
          '.kFFffllk.',
          'kFffflllk.',
          'kfffllllk.',
          'kGGgglllk.',
          '.kkkkkkkk.',
        ],
        basePal,
      );
    }
  } else {
    if (classId === 'ranger') {
      // Base Ranger: leather quiver with white feathered arrows slung on back
      stampArt(
        px,
        ox - 2,
        hy + 4,
        [
          'kWk..',
          'kWkk.',
          '.kBbk',
          '..kbk',
          '..kvk',
          '...kk',
        ],
        basePal,
      );
    } else if (classId === 'rogue') {
      // Base Rogue: fluttering headband & neck-scarf tails
      stampArt(
        px,
        ox - 4 + sway,
        hy + 2,
        [
          '...kk..',
          '..kTTkk',
          '.kTtkk.',
          'kttk...',
        ],
        basePal,
      );
    }
  }

  // =========================================================================
  // 2. STAMP PALETTE-REMAPPED `base.png` SIDE BODY (Exact Overworld Match!)
  // =========================================================================
  const headRamp =
    classId === 'mage'
      ? {hi: '#1e1b4b', light: '#181438', mid: '#120e29', shade: '#0b081a'}
      : buildFourToneRamp(skin);
  stampRemappedBaseSheetFrame(px, {
    frameSpec: {
      kind: 'overworld',
      build,
      dir: 'side',
      frame: owFrame,
      tone,
    },
    destX: ox,
    destY: oy,
    outlineColor: INK,
    headRamp,
    torsoRamp: buildFourToneRamp(torsoCol),
    legsRamp: buildFourToneRamp(legsCol),
    bootsRamp: buildFourToneRamp(bootsCol),
    eyeColor: classId === 'mage' ? '#fde047' : '#ffffff',
    squishBottomRows: squish,
  });

  // Ground sturdy 2px RPG boots cleanly to y=29..30 on both idle and kneel
  if (!isKneel) {
    const bootHi = shadeHex(bootsCol, 1.18);
    const bootDark = shadeHex(bootsCol, 0.72);
    const lx = isAct ? ox + 2 : ox + 4;
    const rx = isAct ? ox + 10 : ox + 8;
    rect(lx, 28, 4, 3, INK);
    rect(lx + 1, 29, 2, 1, bootHi);
    rect(rx, 28, 4, 3, INK);
    rect(rx + 1, 29, 2, 1, bootDark);
  }

  // =========================================================================
  // 3. CLASS & PROMOTION TORSO / ROBE / ARMOR / BELT / TABARD DETAILS
  // =========================================================================
  if (classId === 'fighter') {
    if (!promoted) {
      // Base Fighter: tunic + distinct steel pauldrons + diagonal leather belt strap
      rect(ox + 2, hy + 7, 4, 3, INK);
      rect(ox + 3, hy + 8, 2, 1, '#e2e8f0');
      rect(ox + 9, hy + 7, 4, 3, INK);
      rect(ox + 10, hy + 8, 2, 1, '#f8fafc');
      // Leather cross-strap & gold belt buckle
      px(ox + 5, hy + 9, '#7c4a21');
      px(ox + 6, hy + 10, '#7c4a21');
      rect(ox + 4, hy + 11, 8, 2, '#45240e');
      rect(ox + 7, hy + 11, 2, 2, '#f5c451');
    } else {
      // Promoted Knight: gleaming steel breastplate + hero tunicColor surcoat sash + heavy pauldrons
      rect(ox + 1, hy + 7, 5, 4, INK);
      rect(ox + 2, hy + 8, 3, 2, '#f8fafc');
      px(ox + 2, hy + 8, '#ffffff');
      rect(ox + 9, hy + 7, 5, 4, INK);
      rect(ox + 10, hy + 8, 3, 2, '#cbd5e1');
      px(ox + 10, hy + 8, '#fde047');
      // Hero's tunicColor royal surcoat accent across chest & waist
      rect(ox + 5, hy + 9, 5, 5, tunic);
      rect(ox + 6, hy + 10, 3, 2, shadeHex(tunic, 1.24));
      rect(ox + 4, hy + 11, 8, 2, '#f5c451');
      px(ox + 7, hy + 11, '#ffffff');
    }
  } else if (classId === 'mage') {
    // Flowing full-length robe hem (Base: gold band; Archmage: layered gold filigree trim)
    const hemY = isKneel ? hy + 12 : hy + 12;
    const hemH = isKneel ? 4 : 5;
    rect(ox + 2, hemY, 11, hemH, INK);
    rect(ox + 3, hemY, 9, hemH - 1, torsoCol);
    rect(ox + 3, hemY, 4, Math.max(1, hemH - 2), shadeHex(torsoCol, 1.2));
    if (promoted) {
      // Archmage layered gold trim + central arcane gold stole
      rect(ox + 6, hy + 8, 3, hemH + 3, '#f5c451');
      px(ox + 7, hy + 9, '#fef08a');
      rect(ox + 3, hemY + hemH - 2, 9, 1, '#fde047');
      // Gold shoulder mantle clasp
      rect(ox + 3, hy + 8, 9, 2, '#f5c451');
      px(ox + 7, hy + 8, '#38bdf8');
    } else {
      rect(ox + 3, hy + 11, 9, 1, '#f5c451');
      rect(ox + 3, hemY + hemH - 2, 9, 1, '#f5c451');
    }
    // Glowing golden eyes inside shadowed mage face
    rect(ox + 9, hy + 4, 2, 2, '#fde047');
    px(ox + 10, hy + 4, '#ffffff');
  } else if (classId === 'cleric') {
    // Flowing ivory vestment skirt
    const hemH = isKneel ? 4 : 5;
    rect(ox + 2, hy + 12, 11, hemH, INK);
    rect(ox + 3, hy + 12, 9, hemH - 1, '#f8fafc');
    rect(ox + 8, hy + 12, 4, hemH - 1, '#cbd5e1');
    if (!promoted) {
      // Base Cleric: unmistakable crimson triangular hem & collar trim + tunicColor sash
      rect(ox + 3, hy + 8, 9, 1, '#dc2626');
      rect(ox + 3, hy + 11, 9, 1, tunic);
      px(ox + 4, hy + 12 + hemH - 2, '#dc2626');
      px(ox + 7, hy + 12 + hemH - 2, '#dc2626');
      px(ox + 10, hy + 12 + hemH - 2, '#dc2626');
      rect(ox + 3, hy + 12 + hemH - 1, 9, 1, '#b91c1c');
    } else {
      // Promoted High Priest: gold filigree stole, crimson-gold vestments & radiant hem
      rect(ox + 3, hy + 8, 9, 2, '#f5c451');
      rect(ox + 6, hy + 8, 3, hemH + 3, '#dc2626');
      rect(ox + 7, hy + 9, 1, hemH + 1, '#fde047');
      rect(ox + 3, hy + 12 + hemH - 2, 9, 1, '#fde047');
    }
  } else if (classId === 'rogue') {
    if (!promoted) {
      // Base Rogue: agile tunic/vest + dark leather belt + neck scarf
      rect(ox + 4, hy + 8, 7, 1, shadeHex(tunic, 1.28));
      rect(ox + 4, hy + 11, 8, 2, '#45240e');
      px(ox + 7, hy + 11, '#f5c451');
      px(ox + 9, hy + 11, '#cbd5e1');
    } else {
      // Promoted Assassin: crimson scarf collar, dark shinobi face mask & segmented armor
      rect(ox + 3, hy + 7, 9, 2, '#dc2626');
      rect(ox + 4, hy + 7, 5, 1, '#f87171');
      // Masked lower face + glowing violet assassin eye
      rect(ox + 6, hy + 5, 6, 2, '#1e1b4b');
      px(ox + 10, hy + 4, '#e879f9');
      // Silver bracer & tunicColor sash
      rect(ox + 4, hy + 11, 8, 2, tunic);
      px(ox + 7, hy + 11, '#fde047');
    }
  } else if (classId === 'paladin') {
    if (!promoted) {
      // Base Paladin: gleaming steel shoulder pauldrons + hero tunicColor tabard & gold cross
      rect(ox + 2, hy + 7, 4, 3, INK);
      rect(ox + 3, hy + 8, 2, 1, '#f8fafc');
      rect(ox + 9, hy + 7, 4, 3, INK);
      rect(ox + 10, hy + 8, 2, 1, '#e2e8f0');
      rect(ox + 5, hy + 9, 5, 6, tunic);
      rect(ox + 7, hy + 10, 1, 4, '#fde047');
      rect(ox + 6, hy + 11, 3, 1, '#fde047');
    } else {
      // Promoted Templar: gilded white-and-gold holy plate pauldrons + holy tabard
      rect(ox + 1, hy + 7, 5, 4, INK);
      rect(ox + 2, hy + 8, 3, 2, '#fde047');
      px(ox + 2, hy + 8, '#ffffff');
      rect(ox + 9, hy + 7, 5, 4, INK);
      rect(ox + 10, hy + 8, 3, 2, '#f5c451');
      rect(ox + 5, hy + 9, 5, 6, '#f8fafc');
      rect(ox + 7, hy + 9, 1, 5, '#f5c451');
      rect(ox + 5, hy + 11, 5, 1, '#f5c451');
      px(ox + 7, hy + 11, '#38bdf8');
    }
  } else {
    // Ranger -> Marksman
    if (!promoted) {
      // Base Ranger: tunic + diagonal leather quiver strap & belt
      px(ox + 5, hy + 8, '#7c4a21');
      px(ox + 6, hy + 9, '#b0723b');
      px(ox + 7, hy + 10, '#7c4a21');
      rect(ox + 4, hy + 11, 8, 2, '#45240e');
      rect(ox + 7, hy + 11, 2, 1, '#f5c451');
    } else {
      // Promoted Marksman: reinforced studded leather cuirass + emerald cloak shoulder clasps
      rect(ox + 2, hy + 7, 10, 3, INK);
      rect(ox + 3, hy + 8, 8, 1, '#34d399');
      rect(ox + 6, hy + 8, 2, 1, '#fde047');
      rect(ox + 4, hy + 10, 7, 3, '#7c4a21');
      px(ox + 5, hy + 10, '#b0723b');
      px(ox + 8, hy + 10, '#f5c451');
      rect(ox + 4, hy + 12, 8, 1, '#f5c451');
    }
  }

  // =========================================================================
  // 4. HEADGEAR / HAIR / HELM / HAT / HOOD (Anchored to `base.png` Head)
  // =========================================================================
  if (classId === 'fighter') {
    if (!promoted) {
      // Spiky heroic fighter hair
      stampArt(
        px,
        ox + 1,
        hy - 4,
        [
          '...kk..kk...',
          '..kHHkkHHk..',
          '.kHHHhHHhhk.',
          '.kHHhhhhhhk.',
          '..kjjh..kkk.',
        ],
        basePal,
      );
    } else {
      // Knight: gleaming steel-and-gold crested helm with flowing crimson plume
      stampArt(
        px,
        ox - 1,
        hy - 6,
        [
          '..kkkk.......',
          '.kRRrxk......',
          'kRRrrkkMMk...',
          '.krxkMMMmmk..',
          '..kkMMCCcmnk.',
          '...kMMgGomnk.',
          '...kmnk..kkk.',
        ],
        basePal,
      );
    }
  } else if (classId === 'mage') {
    if (!promoted) {
      // Base Mage: classic wide-brimmed pointed wizard hat
      stampArt(
        px,
        ox - 1,
        hy - 6,
        [
          '....kkk........',
          '...kTTuk.......',
          '..kTTttuk......',
          '...kTTttuk.....',
          '..kTTTtttuuk...',
          '.kTGGggggook...',
          'kkTTTTttttuuukk',
          '.kkkkkkkkkkkkk.',
        ],
        basePal,
      );
    } else {
      // Promoted Archmage: taller ornate gold-filigree & star wizard hat!
      stampArt(
        px,
        ox - 1,
        hy - 8,
        [
          '....kkk........',
          '...kGcck.......',
          '..kCcGczk......',
          '...kCcQzzk.....',
          '..kCcGGGozk....',
          '.kCcczzzzzzk...',
          '.kGGGGggggoook.',
          'kkCCcczzzzzzzkk',
          'kGGGGgggggoooGk',
          '.kkkkkkkkkkkkk.',
        ],
        basePal,
      );
    }
  } else if (classId === 'cleric') {
    if (!promoted) {
      // Base Cleric: soft white hood/cowl with crimson edge wrapping head & nape
      stampArt(
        px,
        ox + 1,
        hy - 2,
        [
          '..kkkkkkkk..',
          '.kaaaAAAAak.',
          'kaaAAiiAArk.',
          'kaAi....krk.',
          'kAAi.....kk.',
          'kAir........',
        ],
        basePal,
      );
    } else {
      // Promoted High Priest: ornate golden mitre/circlet crown with sapphire gem & flowing hair
      stampArt(
        px,
        ox + 1,
        hy - 4,
        [
          '...kkkk.....',
          '..kGQQGk....',
          '.kGGGGGGk...',
          'kHHhHHhhhk..',
          'kHHh....hkk.',
          'khhj........',
        ],
        basePal,
      );
    }
  } else if (classId === 'rogue') {
    if (!promoted) {
      // Base Rogue: swept dark hair + colored headband
      stampArt(
        px,
        ox + 2,
        hy - 2,
        [
          '..kkkkkk...',
          '.kHHhhjjk..',
          '.kTTTtttuk.',
          '.khjk...kk.',
        ],
        basePal,
      );
    } else {
      // Promoted Assassin: sleek hooded shinobi cowl with silver-gold forehead plate
      stampArt(
        px,
        ox + 1,
        hy - 3,
        [
          '..kkkkkkkk..',
          '.kEENNDDNNk.',
          'kEENNDDNNDk.',
          'kNDkMmGGnok.',
          'kDk.....kkk.',
        ],
        basePal,
      );
    }
  } else if (classId === 'paladin') {
    if (!promoted) {
      // Base Paladin: noble hair + silver steel browband
      stampArt(
        px,
        ox + 2,
        hy - 2,
        [
          '..kkkkkk...',
          '.kHHhhjjk..',
          '.kMMMmmnnk.',
          '.khjk...kk.',
        ],
        basePal,
      );
    } else {
      // Promoted Templar: gleaming winged golden crown-helm
      stampArt(
        px,
        ox + 1,
        hy - 5,
        [
          '.kW.....Wk..',
          'kWGkGgkGWk..',
          '.kGGGGgook..',
          '.kHHhhjjhk..',
          '..khjk..kk..',
        ],
        basePal,
      );
    }
  } else {
    // Ranger -> Marksman
    if (!promoted) {
      // Base Ranger: classic feathered ranger cap
      stampArt(
        px,
        ox,
        hy - 4,
        [
          '..kRk........',
          '.kRGk.kkkk...',
          '..kGkTTTtuk..',
          '..kTTTtttuuk.',
          '...kHjk..kkk.',
        ],
        basePal,
      );
    } else {
      // Promoted Marksman: deep emerald ranger hood with gold trim
      stampArt(
        px,
        ox + 1,
        hy - 3,
        [
          '..kkkkkkkk..',
          '.kFFFffflfk.',
          'kFFffllGGfk.',
          'kFFl....kfk.',
          'kfll.....kk.',
        ],
        basePal,
      );
    }
  }

  // =========================================================================
  // 5. HELD CLASS WEAPON & SHIELD (Prominent, Crisp, Unclipped Inside 32x32)
  // =========================================================================
  const weaponDropY = isKneel ? 2 : 0;
  if (classId === 'fighter') {
    const bladeMid = promoted
      ? '#e0f2fe'
      : weaponId === 'silver_fang'
        ? '#38bdf8'
        : '#cbd5e1';
    const swPal = {...basePal, W: '#ffffff', B: bladeMid};
    if (isAct) {
      stampArt(
        px,
        ox + 10,
        hy + 6,
        promoted
          ? [
              '...kk..........',
              '..kGGk.........',
              '.kGGkkkkkkkkkk.',
              'kMkGWBBBBBBBWWk',
              'knkGWQQQQQQWWk.',
              '..kGGkkkkkkkkk.',
              '...kk..........',
            ]
          : [
              '...kk........',
              '..kGk........',
              'kkGkkkkkkkk..',
              'kGGWBBBBBBWk.',
              '..kGknnnnnkk.',
              '...kk........',
            ],
        swPal,
      );
    } else {
      stampArt(
        px,
        ox + 13,
        hy - (promoted ? 3 : 1) + weaponDropY,
        promoted
          ? [
              '..kk..',
              '.kWWk.',
              '.kWBk.',
              '.kQBk.',
              '.kWBk.',
              '.kQBk.',
              '.kWBk.',
              '.kQBk.',
              '.kWBk.',
              'kGGGGk',
              '.kGGk.',
              '.kbbk.',
            ]
          : [
              '..k..',
              '.kWk.',
              '.kBk.',
              '.kWk.',
              '.kBk.',
              '.kBk.',
              '.kBk.',
              'kGGgk',
              '.kbk.',
            ],
        swPal,
      );
    }
  } else if (classId === 'mage') {
    const orbCol = promoted
      ? '#38bdf8'
      : weaponId === 'star_scepter'
        ? '#c084fc'
        : weaponId === 'oak_staff'
          ? '#4ade80'
          : '#38bdf8';
    const stPal = {...basePal, O: orbCol, C: '#bae6fd'};
    stampArt(
      px,
      ox + (isAct ? 13 : 14),
      hy - (promoted ? 2 : 0) + weaponDropY,
      promoted
        ? [
            '..kWk..',
            '.kWCWk.',
            'kWOWOWk',
            '.kQOk..',
            '.kGGk..',
            '..kgk..',
            '..kok..',
            '..kgk..',
            '..kok..',
            '..kgk..',
            '..kok..',
            '...k...',
          ]
        : [
            '.kkk.',
            'kWOk.',
            'kOOk.',
            '.kGk.',
            '.kbk.',
            '.kvk.',
            '.kbk.',
            '.kvk.',
            '.kbk.',
            '..k..',
          ],
      stPal,
    );
  } else if (classId === 'cleric') {
    stampArt(
      px,
      ox + (isAct ? 13 : 14),
      hy - (promoted ? 2 : 0) + weaponDropY,
      promoted
        ? [
            '..kWk..',
            '.kWGWk.',
            'kWGyGWk',
            '.kWGWk.',
            '.kGGk..',
            '..kgk..',
            '..kok..',
            '..kgk..',
            '..kok..',
            '..kgk..',
            '...k...',
          ]
        : [
            '.kGk.',
            'kGwGk',
            '.kGk.',
            '.kBk.',
            '.kbk.',
            '.kvk.',
            '.kbk.',
            '.kvk.',
            '..k..',
          ],
      basePal,
    );
  } else if (classId === 'rogue') {
    const dgPal = {
      ...basePal,
      W: '#ffffff',
      B: promoted ? '#e879f9' : '#e2e8f0',
      Q: '#f5d0fe',
    };
    if (isAct) {
      stampArt(
        px,
        ox + 12,
        hy + 5,
        promoted
          ? [
              '....kkk...',
              '...kWQQk..',
              '..kWBBk...',
              'kkGkk.....',
              'kkGkkkk...',
              '..kWBBBBk.',
              '...kQWWk..',
            ]
          : ['...kkk..', 'kkGWBWk.', 'kkGknkk.', '...kk...'],
        dgPal,
      );
    } else {
      stampArt(
        px,
        ox + 13,
        hy + 4 + weaponDropY,
        promoted
          ? [
              '..kk..',
              '.kWWk.',
              '.kQBk.',
              'kWBk..',
              'kGGgk.',
              '.kbk..',
            ]
          : ['.kk.', 'kWk.', 'kBk.', 'kGGk', '.kbk'],
        dgPal,
      );
    }
  } else if (classId === 'paladin') {
    // Sword raised + Prominent Kite Shield (Base) or Ornate Winged Shield (Templar)
    stampArt(
      px,
      ox + 14,
      hy - (promoted ? 2 : 0) + weaponDropY,
      promoted
        ? ['.k.', 'kWk', 'kGk', 'kWk', 'kGk', 'kWk', 'kGGk']
        : ['.k.', 'kWk', 'kMk', 'kWk', 'kMk', 'kGGk'],
      basePal,
    );
    stampArt(
      px,
      ox + (isGuard ? 11 : 10),
      hy + 7 + (isKneel ? 1 : 0),
      promoted
        ? [
            'kWk....kWk',
            'kWGkkkkGWk',
            '.kGGMMGGk.',
            '.kGMQGMGk.',
            '.kGMMMMGk.',
            '..kGQQGk..',
            '...kGGk...',
            '....kk....',
          ]
        : [
            'kkkkkkk',
            'kMMMMMk',
            'kMTTTMk',
            'kMTGTMk',
            'kMTTTMk',
            '.kMTMk.',
            '..kkk..',
          ],
      basePal,
    );
  } else {
    // Ranger wooden bow / Marksman tall ornate gilded longbow
    const lbPal = {...basePal, W: '#ffffff', Q: '#38bdf8'};
    stampArt(
      px,
      ox + (isAct ? 11 : 13),
      hy + (promoted ? 1 : 3) + weaponDropY,
      promoted
        ? [
            '..kGk..',
            '.kGBGk.',
            'kQ..kBk',
            'kQ..kGk',
            isAct ? 'kQWWQWk' : 'kQ..kBk',
            'kQ..kGk',
            'kQ..kBk',
            '.kGBGk.',
            '..kGk..',
          ]
        : [
            '..kk..',
            '.kBbk.',
            'kw.kbk',
            isAct ? 'kGGkWk' : 'kw.kbk',
            'kw.kbk',
            '.kBbk.',
            '..kk..',
          ],
      lbPal,
    );
  }
}

/**
 * Draws a directional overworld hero frame (24x28) directly from `base.png`
 * Rows 0-5 (Sturdy/Slim x Down/Side/Up x 3 walk frames), remapped onto the
 * hero's skin, tunic/armor, and pants/boots, with matching base & promoted
 * class outfits (pauldrons, robes, hood, scarf, kite/winged shield, quiver/bow).
 */
function drawHeroOverworldFrameFromBase(
  px: (x: number, y: number, color: string) => void,
  rect: (x: number, y: number, rw: number, rh: number, color: string) => void,
  opts: {
    classId: HeroClassId;
    skin: string;
    tunic: string;
    pants: string;
    armorId: string | null;
    promoted: boolean;
    dir: BaseWalkDir;
    walkFrame: BaseWalkFrame;
  },
) {
  const {classId, skin, tunic, pants, armorId, promoted, dir, walkFrame} = opts;
  const build = getHeroBaseBuild(classId);
  const tone = pickBaseToneColumnForSkin(skin);
  const {torsoCol, legsCol, bootsCol} = getHeroPaletteColors({
    classId,
    tunic,
    pants,
    armorId,
    promoted,
  });
  const basePal = buildCommonHeroPal({classId, skin, tunic, pants});

  const ox = 4;
  const oy = 11;
  const stepBob = walkFrame === 1 ? 1 : 0;

  const capeCol =
    classId === 'fighter'
      ? '#dc2626'
      : classId === 'paladin'
        ? '#2563eb'
        : classId === 'ranger'
          ? '#15803d'
          : classId === 'rogue'
            ? '#b91c1c'
            : classId === 'cleric'
              ? '#f8fafc'
              : '#1e3a8a';

  if (promoted && dir !== 'up') {
    const capeX = dir === 'side' ? ox - 1 : ox + 2;
    const capeW = dir === 'side' ? 6 : 12;
    rect(capeX, oy + 8 + stepBob, capeW, 7, INK);
    rect(capeX + 1, oy + 9 + stepBob, capeW - 2, 5, capeCol);
    rect(capeX + 1, oy + 13 + stepBob, capeW - 2, 1, '#f5c451');
  } else if (!promoted && classId === 'ranger' && dir === 'side') {
    // Base Ranger quiver peeking behind shoulder on side walk
    rect(ox + 1, oy + 6 + stepBob, 3, 5, INK);
    px(ox + 2, oy + 6 + stepBob, '#ffffff');
    rect(ox + 2, oy + 7 + stepBob, 1, 3, '#7c4a21');
  }

  const headRamp =
    classId === 'mage' && dir !== 'up'
      ? {hi: '#1e1b4b', light: '#181438', mid: '#120e29', shade: '#0b081a'}
      : buildFourToneRamp(skin);
  stampRemappedBaseSheetFrame(px, {
    frameSpec: {kind: 'overworld', build, dir, frame: walkFrame, tone},
    destX: ox,
    destY: oy,
    outlineColor: INK,
    headRamp,
    torsoRamp: buildFourToneRamp(torsoCol),
    legsRamp: buildFourToneRamp(legsCol),
    bootsRamp: buildFourToneRamp(bootsCol),
    eyeColor: classId === 'mage' ? '#fde047' : '#ffffff',
  });

  if (dir === 'up') {
    if (promoted) {
      rect(ox + 3, oy + 8 + stepBob, 10, 7, INK);
      rect(ox + 4, oy + 9 + stepBob, 8, 5, capeCol);
      rect(ox + 4, oy + 13 + stepBob, 8, 1, '#f5c451');
    } else if (classId === 'ranger') {
      rect(ox + 9, oy + 7 + stepBob, 4, 6, INK);
      rect(ox + 10, oy + 8 + stepBob, 2, 4, '#7c4a21');
      px(ox + 10, oy + 7 + stepBob, '#ffffff');
    }
  } else {
    // Matching class torso & gear details on Overworld Down & Side views!
    if (classId === 'mage' || classId === 'cleric') {
      const trim = classId === 'cleric' && !promoted ? '#dc2626' : '#f5c451';
      rect(ox + 4, oy + 12 + stepBob, 8, 1, trim);
      if (promoted) {
        rect(ox + 7, oy + 9 + stepBob, 2, 4, classId === 'cleric' ? '#dc2626' : '#f5c451');
      }
      if (classId === 'mage' && dir === 'down') {
        px(ox + 6, oy + 5 + stepBob, '#fde047');
        px(ox + 9, oy + 5 + stepBob, '#fde047');
      } else if (classId === 'mage' && dir === 'side') {
        px(ox + 11, oy + 5 + stepBob, '#fde047');
      }
    } else if (classId === 'fighter') {
      // Pauldrons + belt matching Battle Fighter/Knight
      const pCol = promoted ? '#f8fafc' : '#cbd5e1';
      rect(ox + 2, oy + 8 + stepBob, 3, 2, pCol);
      rect(ox + 11, oy + 8 + stepBob, 3, 2, pCol);
      if (promoted) {
        rect(ox + 6, oy + 9 + stepBob, 4, 3, tunic);
      }
      rect(ox + 5, oy + 11 + stepBob, 6, 1, promoted ? '#f5c451' : '#45240e');
      rect(ox + 7, oy + 11 + stepBob, 2, 1, '#fde047');
    } else if (classId === 'paladin') {
      // Pauldrons + tabard + side kite/winged shield matching Battle Paladin/Templar
      const pCol = promoted ? '#fde047' : '#e2e8f0';
      rect(ox + 2, oy + 8 + stepBob, 3, 2, pCol);
      rect(ox + 11, oy + 8 + stepBob, 3, 2, pCol);
      rect(ox + 6, oy + 9 + stepBob, 4, 4, promoted ? '#f8fafc' : tunic);
      rect(ox + 7, oy + 9 + stepBob, 2, 3, '#fde047');
      if (dir === 'side') {
        rect(ox + 10, oy + 9 + stepBob, 4, 5, INK);
        rect(ox + 11, oy + 10 + stepBob, 2, 3, promoted ? '#fde047' : '#cbd5e1');
      }
    } else if (classId === 'rogue') {
      if (promoted) {
        rect(ox + 4, oy + 8 + stepBob, 8, 2, '#dc2626');
        if (dir === 'down') {
          rect(ox + 5, oy + 6 + stepBob, 6, 2, '#1e1b4b');
        }
      } else {
        rect(ox + 5, oy + 11 + stepBob, 6, 1, '#45240e');
        px(ox + 7, oy + 11 + stepBob, '#f5c451');
      }
    } else {
      // Ranger / Marksman belt & shoulder trim
      if (promoted) {
        rect(ox + 4, oy + 8 + stepBob, 8, 2, '#34d399');
        px(ox + 7, oy + 8 + stepBob, '#fde047');
      }
      rect(ox + 5, oy + 11 + stepBob, 6, 1, '#45240e');
      rect(ox + 7, oy + 11 + stepBob, 2, 1, '#f5c451');
    }
  }

  const hy = oy + stepBob;
  if (classId === 'fighter') {
    if (!promoted) {
      stampArt(
        px,
        ox + 2,
        hy - 4,
        ['...kk..kk...', '..kHHkkHHk..', '.kHHHhHHhhk.', '.kjjh..khhk.'],
        basePal,
      );
    } else {
      stampArt(
        px,
        ox + 2,
        hy - 5,
        ['...kRRrk....', '..kRRrrrk...', '.kMMMCCmmk..', '.kmnGGGGmnk.'],
        basePal,
      );
    }
  } else if (classId === 'mage') {
    stampArt(
      px,
      ox + 1,
      hy - (promoted ? 6 : 5),
      promoted
        ? [
            '.....kkk......',
            '....kGcck.....',
            '...kCcQzzk....',
            '..kCcGGGozk...',
            '.kGGGGggoook..',
            'kkCCcczzzzzkk.',
            '.kkkkkkkkkkk..',
          ]
        : [
            '.....kkk......',
            '....kTTuk.....',
            '...kTTttuk....',
            '..kTGGggook...',
            'kkTTTTttuuukk.',
            '.kkkkkkkkkkk..',
          ],
      basePal,
    );
  } else if (classId === 'cleric') {
    if (!promoted) {
      stampArt(
        px,
        ox + 2,
        hy - 2,
        ['..kkkkkkkk..', '.kaaaAAAAak.', '.kaAr..rAik.', '.kAik..kAik.'],
        basePal,
      );
    } else {
      stampArt(
        px,
        ox + 2,
        hy - 3,
        ['...kGQQGk...', '..kGGGGGGk..', '.kHHhHHhhhk.', '.khhj..jhhk.'],
        basePal,
      );
    }
  } else if (classId === 'rogue') {
    stampArt(
      px,
      ox + 2,
      hy - 2,
      promoted
        ? ['..kkkkkkkk..', '.kEENNDDNNk.', '.kMmGGGGmnk.']
        : ['..kkkkkkkk..', '.kHHhhjjhhk.', '.kTTTtttutk.'],
      basePal,
    );
  } else if (classId === 'paladin') {
    stampArt(
      px,
      ox + 2,
      hy - (promoted ? 4 : 2),
      promoted
        ? ['.kWk....kWk.', '.kWGkGgkGWk.', '..kGGGgook..', '..kHHhhjjk..']
        : ['..kkkkkkkk..', '.kHHhhjjhhk.', '.kMMMmmnnmk.'],
      basePal,
    );
  } else {
    stampArt(
      px,
      ox + 2,
      hy - 4,
      promoted
        ? ['..kkkkkkkk..', '.kFFFffflfk.', '.kFFlGGflfk.', '.kfll..kffk.']
        : ['..kRk.......', '.kRGkkkkk...', '.kTTTtttuuk.', '..kHjk.khk..'],
      basePal,
    );
  }
}

export function getHeroPixelSprites(
  classId: HeroClassId,
  skinColor: string,
  tunicColor: string,
  pantsColor: string,
  weaponId: string | null = null,
  armorId: string | null = null,
  promoted = false,
): PixelAnimSet {
  getBaseSpriteSheetAtlas();

  const key = `base_v6|${classId}|${skinColor}|${tunicColor}|${pantsColor}|${weaponId ?? ''}|${armorId ?? ''}|${promoted ? 'P' : 'B'}`;
  const cached = heroCache.get(key);
  if (cached) {
    heroCache.delete(key);
    heroCache.set(key, cached);
    return cached;
  }

  const makeBattle = (
    frame: 'idleA' | 'idleB' | 'action' | 'kneelA' | 'kneelB' | 'guard',
  ) =>
    makeCharacterPixelTexture(32, 32, (px, rect) =>
      drawHeroBattleFrameFromBase(px, rect, {
        classId,
        skin: skinColor,
        tunic: tunicColor,
        pants: pantsColor,
        weaponId,
        armorId,
        promoted,
        frame,
      }),
    );

  const makeOverworld = (dir: BaseWalkDir, walkFrame: BaseWalkFrame) =>
    makeCharacterPixelTexture(24, 28, (px, rect) =>
      drawHeroOverworldFrameFromBase(px, rect, {
        classId,
        skin: skinColor,
        tunic: tunicColor,
        pants: pantsColor,
        armorId,
        promoted,
        dir,
        walkFrame,
      }),
    );

  const idleA = makeBattle('idleA');
  const idleB = makeBattle('idleB');
  const actionFrame = makeBattle('action');
  const kneelA = makeBattle('kneelA');
  const kneelB = makeBattle('kneelB');
  const guardFrame = makeBattle('guard');

  const downIdle = makeOverworld('down', 1);
  const downWalkA = makeOverworld('down', 0);
  const downWalkB = makeOverworld('down', 2);
  const upIdle = makeOverworld('up', 1);
  const upWalkA = makeOverworld('up', 0);
  const upWalkB = makeOverworld('up', 2);
  const sideIdle = makeOverworld('side', 1);
  const sideWalkA = makeOverworld('side', 0);
  const sideWalkB = makeOverworld('side', 2);

  // Crisp 22x22 close-up bust portrait cropped cleanly from the unified 32x32 hero sprite
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = 22;
  portraitCanvas.height = 22;
  const pCtx = portraitCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = false;
  const srcImg = idleA.texture.image as HTMLCanvasElement;
  pCtx.drawImage(srcImg, 5, 6, 22, 22, 0, 0, 22, 22);

  // Crisp 30x24 upper-body action-pose crop for dramatic Level-4 Cut-In banners
  const actionCropCanvas = document.createElement('canvas');
  actionCropCanvas.width = 30;
  actionCropCanvas.height = 24;
  const aCtx = actionCropCanvas.getContext('2d')!;
  aCtx.imageSmoothingEnabled = false;
  const actImg = actionFrame.texture.image as HTMLCanvasElement;
  aCtx.drawImage(actImg, 2, 6, 30, 24, 0, 0, 30, 24);

  const set: PixelAnimSet = {
    idleA: idleA.texture,
    idleB: idleB.texture,
    walkA: sideWalkA.texture,
    walkB: sideWalkB.texture,
    action: actionFrame.texture,
    kneelA: kneelA.texture,
    kneelB: kneelB.texture,
    guard: guardFrame.texture,
    downIdle: downIdle.texture,
    downWalkA: downWalkA.texture,
    downWalkB: downWalkB.texture,
    upIdle: upIdle.texture,
    upWalkA: upWalkA.texture,
    upWalkB: upWalkB.texture,
    sideIdle: sideIdle.texture,
    sideWalkA: sideWalkA.texture,
    sideWalkB: sideWalkB.texture,
    portraitUrl: portraitCanvas.toDataURL(),
    actionPortraitUrl: actionCropCanvas.toDataURL(),
  };

  heroCache.set(key, set);
  while (heroCache.size > MAX_HERO_CACHE_ENTRIES) {
    const oldestKey = heroCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = heroCache.get(oldestKey);
    heroCache.delete(oldestKey);
    if (oldest) disposeHeroAnimSet(oldest);
  }
  return set;
}

// ============================================================================
// BASE.PNG-DRIVEN TOWNSPEOPLE, NPC & VILLAGER PIXEL SPRITES (24x28 4-Dir Walk)
// ============================================================================

export type NpcSpriteRole =
  | 'mayor'
  | 'inn'
  | 'armory'
  | 'apothecary'
  | 'guard'
  | 'guild_master'
  | 'villager';

export interface NpcPixelSet {
  idleA: THREE.CanvasTexture;
  walkA: THREE.CanvasTexture;
  walkB: THREE.CanvasTexture;
  downIdle: THREE.CanvasTexture;
  downWalkA: THREE.CanvasTexture;
  downWalkB: THREE.CanvasTexture;
  sideIdle: THREE.CanvasTexture;
  sideWalkA: THREE.CanvasTexture;
  sideWalkB: THREE.CanvasTexture;
  upIdle: THREE.CanvasTexture;
  upWalkA: THREE.CanvasTexture;
  upWalkB: THREE.CanvasTexture;
  portraitUrl: string;
}

const MAX_NPC_CACHE_ENTRIES = 48;
const npcCache = new Map<string, NpcPixelSet>();

function disposeNpcPixelSet(set: NpcPixelSet): void {
  const unique = new Set<THREE.CanvasTexture>([
    set.idleA,
    set.walkA,
    set.walkB,
    set.downIdle,
    set.downWalkA,
    set.downWalkB,
    set.sideIdle,
    set.sideWalkA,
    set.sideWalkB,
    set.upIdle,
    set.upWalkA,
    set.upWalkB,
  ]);
  unique.forEach((tex) => {
    try {
      tex.dispose();
    } catch {
      // Ignore already-disposed textures.
    }
  });
}

export function getNpcPixelSprites(
  skin: string,
  clothes: string,
  pants: string,
  role: NpcSpriteRole,
): NpcPixelSet {
  getBaseSpriteSheetAtlas();
  const key = `base_v5|${skin}|${clothes}|${pants}|${role}`;
  const hit = npcCache.get(key);
  if (hit) {
    npcCache.delete(key);
    npcCache.set(key, hit);
    return hit;
  }

  const build: BaseBodyBuild =
    role === 'mayor' ||
    role === 'armory' ||
    role === 'guard' ||
    role === 'guild_master'
      ? 'sturdy'
      : 'slim';
  const tone = pickBaseToneColumnForSkin(skin);
  const headRamp = buildFourToneRamp(skin);
  const torsoRamp = buildFourToneRamp(clothes);
  const legsRamp = buildFourToneRamp(pants);
  const bootsRamp = buildFourToneRamp(role === 'guard' ? '#64748b' : '#5e3c22');

  const drawNpc = (dir: BaseWalkDir, walkFrame: BaseWalkFrame) =>
    makeCharacterPixelTexture(24, 28, (px, rect) => {
      const ox = 4;
      const oy = 11;
      const bob = walkFrame === 1 ? 1 : 0;
      const clothesSh = shadeHex(clothes, 0.72);
      const clothesDeep = shadeHex(clothes, 0.54);

      if ((role === 'mayor' || role === 'guild_master') && dir !== 'up') {
        rect(ox + 2, oy + 8 + bob, 12, 7, INK);
        rect(ox + 3, oy + 9 + bob, 10, 5, clothesSh);
        rect(ox + 9, oy + 10 + bob, 4, 4, clothesDeep);
      }

      stampRemappedBaseSheetFrame(px, {
        frameSpec: {kind: 'overworld', build, dir, frame: walkFrame, tone},
        destX: ox,
        destY: oy,
        outlineColor: INK,
        headRamp,
        torsoRamp,
        legsRamp,
        bootsRamp,
      });

      if (dir === 'up') {
        if (role === 'mayor' || role === 'guild_master') {
          rect(ox + 3, oy + 8 + bob, 10, 7, INK);
          rect(ox + 4, oy + 9 + bob, 8, 5, clothesSh);
          rect(ox + 4, oy + 13 + bob, 8, 1, '#e6b84c');
        }
      } else {
        if (role === 'inn' || role === 'apothecary') {
          rect(ox + 5, oy + 10 + bob, 6, 4, '#ede2c7');
          rect(ox + 5, oy + 10 + bob, 3, 3, '#faf3e1');
        } else if (role === 'armory') {
          rect(ox + 5, oy + 9 + bob, 6, 5, '#4c453e');
          rect(ox + 5, oy + 9 + bob, 3, 3, '#665e56');
        } else if (role === 'guild_master') {
          rect(ox + 5, oy + 9 + bob, 6, 5, '#d9a432');
          rect(ox + 6, oy + 10 + bob, 4, 3, '#593685');
        }
        rect(ox + 5, oy + 11 + bob, 6, 1, '#54351d');
        rect(ox + 7, oy + 11 + bob, 2, 1, '#e8bc54');
      }

      if (role === 'mayor') {
        rect(ox + 2, oy - 1 + bob, 12, 3, INK);
        rect(ox + 3, oy + bob, 10, 2, '#28457a');
        rect(ox + 4, oy - 2 + bob, 8, 2, '#365a96');
        rect(ox + 5, oy - 3 + bob, 4, 2, '#5178b5');
        rect(ox + 4, oy + bob, 8, 1, '#e6b84c');
      } else if (role === 'guild_master') {
        rect(ox + 3, oy - 2 + bob, 10, 4, INK);
        rect(ox + 4, oy - 1 + bob, 8, 2, '#d9a432');
        rect(ox + 4, oy - 1 + bob, 4, 1, '#fce37c');
        px(ox + 5, oy - 2 + bob, '#fce37c');
        px(ox + 8, oy - 2 + bob, '#ffffff');
        px(ox + 10, oy - 2 + bob, '#fce37c');
        rect(ox + 14, oy + 4 + bob, 2, 13, INK);
        rect(ox + 14, oy + 5 + bob, 1, 11, '#c98e32');
        rect(ox + 13, oy + 1 + bob, 4, 4, INK);
        rect(ox + 14, oy + 2 + bob, 2, 2, '#56b4e3');
        px(ox + 14, oy + 2 + bob, '#ffffff');
      } else if (role === 'guard') {
        rect(ox + 3, oy - 1 + bob, 10, 4, INK);
        rect(ox + 4, oy + bob, 8, 2, '#8b95a1');
        rect(ox + 4, oy + bob, 4, 1, '#cbd4de');
        rect(ox + 7, oy - 2 + bob, 2, 2, '#b83935');
        rect(ox + 14, oy + 2 + bob, 2, 15, INK);
        rect(ox + 14, oy + 4 + bob, 1, 12, '#694324');
        rect(ox + 13, oy + bob, 3, 4, '#c5cfd9');
        px(ox + 13, oy + bob, '#ffffff');
      } else {
        const hairCol =
          role === 'inn'
            ? '#8a4c24'
            : role === 'armory'
              ? '#3b3a3d'
              : role === 'apothecary'
                ? '#366341'
                : '#6e4526';
        const hairHi = shadeHex(hairCol, 1.32);
        const hairSh = shadeHex(hairCol, 0.72);
        rect(ox + 2, oy - 1 + bob, 12, 4, INK);
        rect(ox + 3, oy + bob, 10, 2, hairCol);
        rect(ox + 3, oy + bob, 5, 1, hairHi);
        rect(ox + 9, oy + 1 + bob, 4, 1, hairSh);
        if (dir === 'up') {
          rect(ox + 3, oy + 2 + bob, 10, 4, hairCol);
          rect(ox + 3, oy + 4 + bob, 10, 2, hairSh);
        } else {
          rect(ox + 3, oy + 2 + bob, 2, 2, hairSh);
          rect(ox + 11, oy + 2 + bob, 2, 2, hairSh);
        }
      }
    });

  const downIdle = drawNpc('down', 1);
  const downWalkA = drawNpc('down', 0);
  const downWalkB = drawNpc('down', 2);
  const sideIdle = drawNpc('side', 1);
  const sideWalkA = drawNpc('side', 0);
  const sideWalkB = drawNpc('side', 2);
  const upIdle = drawNpc('up', 1);
  const upWalkA = drawNpc('up', 0);
  const upWalkB = drawNpc('up', 2);

  // Close-up 20x20 NPC bust portrait cropped cleanly from the `base.png`-derived front idle
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = 20;
  portraitCanvas.height = 20;
  const pCtx = portraitCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = false;
  const srcImg = downIdle.texture.image as HTMLCanvasElement;
  pCtx.drawImage(srcImg, 2, 6, 20, 20, 0, 0, 20, 20);

  const set: NpcPixelSet = {
    idleA: downIdle.texture,
    walkA: sideWalkA.texture,
    walkB: sideWalkB.texture,
    downIdle: downIdle.texture,
    downWalkA: downWalkA.texture,
    downWalkB: downWalkB.texture,
    sideIdle: sideIdle.texture,
    sideWalkA: sideWalkA.texture,
    sideWalkB: sideWalkB.texture,
    upIdle: upIdle.texture,
    upWalkA: upWalkA.texture,
    upWalkB: upWalkB.texture,
    portraitUrl: portraitCanvas.toDataURL(),
  };

  npcCache.set(key, set);
  while (npcCache.size > MAX_NPC_CACHE_ENTRIES) {
    const oldestKey = npcCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = npcCache.get(oldestKey);
    npcCache.delete(oldestKey);
    if (oldest) disposeNpcPixelSet(oldest);
  }
  return set;
}

// ============================================================================
// MONSTER PIXEL SPRITES (28x28 normal / 36x36 bosses, facing LEFT toward heroes)
// ============================================================================

export interface MonsterPixelSet {
  idleA: THREE.CanvasTexture;
  idleB: THREE.CanvasTexture;
  idleC: THREE.CanvasTexture;
  hit: THREE.CanvasTexture;
  portraitUrl: string;
}

const monsterCache = new Map<string, MonsterPixelSet>();

function drawMonsterCanvas(
  archetype: EnemyArchetype,
  primary: string,
  accent: string,
  phase: 0 | 1 | 2 | 3, // 0 = idleA, 1 = idleB (inhale), 2 = white hit flash, 3 = idleC (exhale/flare)
): {texture: THREE.CanvasTexture; dataUrl: string} {
  const isBoss =
    archetype === 'moss_boss' ||
    archetype === 'warlord_boss' ||
    archetype === 'wyvern_boss' ||
    archetype === 'overlord_boss' ||
    archetype === 'frost_sovereign_boss' ||
    archetype === 'abyssal_leviathan_boss';
  const size = isBoss ? 48 : 28;
  const isHit = phase === 2;
  const col = isHit ? '#ffffff' : primary;
  const colBright = isHit ? '#ffffff' : shadeHex(primary, 1.42);
  const colHi = isHit ? '#ffffff' : shadeHex(primary, 1.24);
  const colDark = isHit ? '#fef08a' : shadeHex(primary, 0.72);
  const colDeep = isHit ? '#fde047' : shadeHex(primary, 0.5);
  const acc = isHit ? '#fef08a' : accent;
  const accHi = isHit ? '#ffffff' : shadeHex(accent, 1.28);
  const accDark = isHit ? '#fde047' : shadeHex(accent, 0.68);
  const ink = isHit ? '#fde047' : INK;
  const b = phase === 1 ? 1 : phase === 3 ? -1 : 0;

  return makeCharacterPixelTexture(size, size, (px, rect) => {
    // ========================================================================
    // INTRICATELY SHADED 48x48 TOWERING SHRINE, ENDGAME & SECRET BOSS SPRITES
    // 4-tone sculpted shading, runes, armor plates, wings, & breathing idle motion
    // ========================================================================
    if (archetype === 'moss_boss') {
      // MOSSBACK COLOSSUS — Towering Ancient Forest Golem Titan (48x48)
      const heave = b;
      const sway = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      // Massive mossy stone crag crown & ancient twisted antlers/roots
      rect(11, 2 + heave, 4, 8, ink);
      rect(12, 3 + heave, 2, 6, '#5c4129');
      rect(33, 2 + heave, 4, 8, ink);
      rect(34, 3 + heave, 2, 6, '#5c4129');
      // Layered lush mossy canopy cap (4 green tones)
      rect(10, 6 + heave, 28, 9, ink);
      rect(11, 7 + heave, 26, 7, '#2d4728');
      rect(12, 7 + heave, 22, 4, '#436634');
      rect(13, 7 + heave, 15, 2, '#698c4a');
      rect(15, 7 + heave, 8, 1, accHi);
      // Hanging forest vine tendrils
      rect(12 + sway, 14 + heave, 2, 7, '#38572e');
      rect(34 - sway, 14 + heave, 2, 8, '#2d4728');
      // Broad monolithic stone shoulders & carved torso (4 weathered slate tones)
      rect(8, 13 + heave, 32, 20, ink);
      rect(9, 14 + heave, 30, 18, col);
      rect(9, 14 + heave, 16, 8, colHi);
      rect(10, 14 + heave, 10, 3, colBright);
      rect(26, 16 + heave, 13, 15, colDark);
      rect(31, 21 + heave, 8, 11, colDeep);
      // Carved mossy chest plates & glowing emerald heart sigil
      rect(17, 17 + heave, 14, 12, ink);
      rect(18, 18 + heave, 12, 10, '#2a3829');
      rect(20, 20 + heave, 8, 6, accDark);
      rect(21, 21 + heave, 6, 4, acc);
      rect(22, 22 + heave, 4, 2, '#ffffff');
      // Glowing recessed eyes beneath mossy brow
      rect(16, 12 + heave, 4, 3, ink);
      rect(17, 13 + heave, 2, 1, '#fef08a');
      rect(27, 12 + heave, 4, 3, ink);
      rect(28, 13 + heave, 2, 1, '#fef08a');
      // Massive boulder-club left fist (raised menacingly forward-left)
      rect(1, 18 + heave, 9, 17, ink);
      rect(2, 19 + heave, 7, 15, col);
      rect(2, 19 + heave, 4, 10, colHi);
      rect(6, 23 + heave, 3, 11, colDeep);
      rect(2, 19 + heave, 6, 3, '#4f7339');
      // Right armored stone fist
      rect(38, 18 - heave, 9, 17, ink);
      rect(39, 19 - heave, 7, 15, colDark);
      rect(39, 19 - heave, 4, 9, col);
      rect(42, 24 - heave, 4, 10, colDeep);
      // Tree-trunk stone pillar legs planted on ground
      rect(11, 33, 10, 13, ink);
      rect(12, 34, 8, 11, colDark);
      rect(12, 34, 4, 10, col);
      rect(12, 42, 8, 3, colDeep);
      rect(27, 33, 10, 13, ink);
      rect(28, 34, 8, 11, colDark);
      rect(28, 34, 4, 10, col);
      rect(28, 42, 8, 3, colDeep);
      return;
    }

    if (archetype === 'warlord_boss') {
      // BONE WARLORD — Towering Undead Sovereign in Tattered Royal Mantle (48x48)
      const heave = b;
      const capeWave = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      // Billowing tattered royal-violet war mantle right
      rect(24 + capeWave, 14 + heave, 20, 29, ink);
      rect(25 + capeWave, 15 + heave, 18, 27, '#3b1d5e');
      rect(26 + capeWave, 16 + heave, 13, 22, '#5a2d8c');
      rect(27 + capeWave, 16 + heave, 7, 12, '#7d46b8');
      rect(25 + capeWave, 38 + heave, 18, 4, '#24103d');
      // Towering horned skeletal helm & gilded war crown
      rect(16, 4 + heave, 16, 12, ink);
      rect(17, 5 + heave, 14, 10, '#e2e8f0');
      rect(17, 5 + heave, 8, 5, '#ffffff');
      rect(25, 7 + heave, 6, 8, '#94a3b8');
      // Swept curved obsidian war-horns
      rect(9, 1 + heave, 8, 5, ink);
      rect(10, 2 + heave, 6, 3, '#cbd5e1');
      rect(10, 2 + heave, 4, 1, '#ffffff');
      rect(31, 1 + heave, 8, 5, ink);
      rect(32, 2 + heave, 6, 3, '#94a3b8');
      // Blazing spectral violet eye sockets & jaw teeth
      rect(19, 8 + heave, 4, 3, ink);
      rect(20, 9 + heave, 2, 1, accHi);
      rect(25, 8 + heave, 4, 3, ink);
      rect(26, 9 + heave, 2, 1, accHi);
      rect(19, 13 + heave, 10, 2, ink);
      px(20, 13 + heave, '#ffffff');
      px(23, 13 + heave, '#ffffff');
      px(26, 13 + heave, '#ffffff');
      // Spiked iron pauldrons & ribcage dread-plate
      rect(9, 15 + heave, 30, 18, ink);
      rect(10, 16 + heave, 28, 16, '#334155');
      rect(10, 16 + heave, 10, 8, '#64748b');
      rect(11, 16 + heave, 6, 3, '#94a3b8');
      rect(28, 16 + heave, 10, 8, '#475569');
      rect(17, 18 + heave, 14, 12, '#1e293b');
      // Articulated bone ribs gleaming through armor
      for (let ry = 0; ry < 4; ry++) {
        rect(18, 19 + ry * 3 + heave, 12, 2, '#e2e8f0');
        rect(18, 19 + ry * 3 + heave, 6, 1, '#ffffff');
      }
      // Armored warlord greaves
      rect(14, 33, 8, 13, ink);
      rect(15, 34, 6, 11, '#475569');
      rect(15, 34, 3, 10, '#94a3b8');
      rect(26, 33, 8, 13, ink);
      rect(27, 34, 6, 11, '#334155');
      rect(27, 34, 3, 10, '#64748b');
      // Enormous Runic Soul-Cleaver Greatsword held forward-left
      rect(1, 7 + heave, 10, 25, ink);
      rect(2, 8 + heave, 8, 23, '#94a3b8');
      rect(3, 9 + heave, 4, 21, '#e2e8f0');
      rect(4, 9 + heave, 2, 19, '#ffffff');
      rect(5, 13 + heave, 2, 11, acc);
      rect(0, 31 + heave, 13, 3, '#f5c451');
      rect(5, 34 + heave, 3, 6, '#5c3a21');
      return;
    }

    if (archetype === 'wyvern_boss') {
      // DREAD WYVERN — Towering Winged Volcanic Dragon Lord (48x48)
      const flap = phase === 1 ? -4 : phase === 3 ? 3 : 0;
      const heave = b;
      // Sweeping leathery volcanic wings with glowing ember veins
      rect(20, 2 + flap, 26, 17, ink);
      rect(21, 3 + flap, 24, 15, '#591616');
      rect(22, 4 + flap, 21, 11, col);
      rect(23, 4 + flap, 15, 5, colHi);
      rect(26, 8 + flap, 16, 2, acc);
      rect(30, 12 + flap, 12, 2, accDark);
      // Spined wing bone rim
      rect(20, 2 + flap, 24, 3, '#3b1515');
      rect(21, 3 + flap, 20, 1, colBright);
      // Fierce horned dragon skull & flaming jaws facing left
      rect(2, 11 + heave, 17, 11, ink);
      rect(3, 12 + heave, 15, 9, col);
      rect(3, 12 + heave, 13, 4, colHi);
      rect(4, 12 + heave, 8, 2, colBright);
      // Swept jagged crown horns
      rect(13, 5 + heave, 6, 7, ink);
      rect(14, 6 + heave, 4, 5, acc);
      rect(14, 6 + heave, 2, 4, '#fef08a');
      // Blazing golden eye & sharp ivory fangs
      rect(7, 14 + heave, 4, 3, ink);
      rect(8, 15 + heave, 2, 1, '#fef08a');
      px(4, 19 + heave, '#ffffff');
      px(8, 19 + heave, '#ffffff');
      px(11, 19 + heave, '#ffffff');
      // Sinuous armored dragon neck & massive chest plates with molten underbelly
      rect(12, 19 + heave, 21, 18, ink);
      rect(13, 20 + heave, 19, 16, col);
      rect(14, 20 + heave, 11, 6, colHi);
      rect(24, 23 + heave, 8, 12, colDeep);
      // Glowing ridged volcanic chest scales
      for (let sy = 0; sy < 4; sy++) {
        rect(13, 22 + sy * 3 + heave, 8, 2, sy % 2 === 0 ? accHi : acc);
      }
      // Coiled spiked dragon tail sweeping right
      rect(32, 27 + heave, 14, 7, ink);
      rect(33, 28 + heave, 12, 5, colDark);
      rect(33, 28 + heave, 10, 2, col);
      rect(42, 24 + heave, 4, 5, acc);
      // Heavy clawed dragon talons
      rect(14, 37, 7, 9, ink);
      rect(15, 38, 5, 7, colDark);
      rect(15, 43, 5, 2, '#e2e8f0');
      rect(24, 37, 7, 9, ink);
      rect(25, 38, 5, 7, colDeep);
      rect(25, 43, 5, 2, '#cbd5e1');
      return;
    }

    if (archetype === 'overlord_boss') {
      // OBSIDIAN OVERLORD — Towering Endgame Citadel Emperor (48x48)
      const hover = phase === 1 ? -2 : phase === 3 ? 1 : 0;
      const capeSw = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      // Billowing cosmic-violet cape with crimson-gold embroidered hem
      rect(24 + capeSw, 12 + hover, 21, 31, ink);
      rect(25 + capeSw, 13 + hover, 19, 29, '#31125e');
      rect(26 + capeSw, 14 + hover, 14, 24, '#56219e');
      rect(27 + capeSw, 14 + hover, 8, 14, '#7e3bd6');
      rect(25 + capeSw, 37 + hover, 19, 4, acc);
      rect(25 + capeSw, 39 + hover, 19, 2, '#fde047');
      // Towering Obsidian Horned Crown & Shadowed Helm
      rect(15, 5 + hover, 18, 12, ink);
      rect(16, 6 + hover, 16, 10, '#1e1b4b');
      rect(16, 6 + hover, 9, 4, '#3730a3');
      // 3 Regal Crown Spires
      rect(12, 1 + hover, 5, 7, ink);
      rect(13, 2 + hover, 3, 5, acc);
      rect(21, 0 + hover, 6, 7, ink);
      rect(22, 1 + hover, 4, 5, '#fde047');
      rect(23, 1 + hover, 2, 3, '#ffffff');
      rect(31, 1 + hover, 5, 7, ink);
      rect(32, 2 + hover, 3, 5, acc);
      // Burning Crimson Eyes
      rect(18, 10 + hover, 4, 3, '#f43f5e');
      px(19, 10 + hover, '#ffffff');
      rect(26, 10 + hover, 4, 3, '#f43f5e');
      px(27, 10 + hover, '#ffffff');
      // Broad Spiked Obsidian Breastplate (4-tone metallic indigo) + Blazing Void Core
      rect(11, 17 + hover, 26, 18, ink);
      rect(12, 18 + hover, 24, 16, col);
      rect(12, 18 + hover, 14, 6, colHi);
      rect(13, 18 + hover, 8, 3, colBright);
      rect(26, 20 + hover, 10, 13, colDeep);
      // Pauldron gold filigree trim
      rect(11, 18 + hover, 7, 3, '#f5c451');
      rect(30, 18 + hover, 7, 3, '#f5c451');
      // Glowing Abyssal Reactor Core in Chest
      rect(19, 22 + hover, 10, 8, ink);
      rect(20, 23 + hover, 8, 6, accDark);
      rect(21, 24 + hover, 6, 4, acc);
      rect(22, 25 + hover, 4, 2, '#ffffff');
      // Hovering Obsidian Greaves
      rect(15, 35 + hover, 7, 10, ink);
      rect(16, 36 + hover, 5, 8, colDark);
      rect(16, 36 + hover, 2, 7, colHi);
      rect(26, 35 + hover, 7, 10, ink);
      rect(27, 36 + hover, 5, 8, colDeep);
      rect(27, 36 + hover, 2, 7, col);
      // Enormous Flaming Void Greatsword held forward-left
      rect(1, 6 + hover, 10, 26, ink);
      rect(2, 7 + hover, 8, 24, accDark);
      rect(3, 8 + hover, 6, 22, acc);
      rect(4, 9 + hover, 4, 20, '#fde047');
      rect(5, 10 + hover, 2, 18, '#ffffff');
      rect(0, 31 + hover, 13, 3, '#fde047');
      rect(5, 34 + hover, 3, 7, '#475569');
      return;
    }

    if (archetype === 'frost_sovereign_boss') {
      // GLACIER SOVEREIGN — Towering Frostpeak Secret Endgame Boss (48x48)
      const hover = phase === 1 ? -2 : phase === 3 ? 1 : 0;
      const cloakSw = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      // Flowing aurora ice-silk cloak right
      rect(24 + cloakSw, 11 + hover, 21, 32, ink);
      rect(25 + cloakSw, 12 + hover, 19, 30, '#075985');
      rect(26 + cloakSw, 13 + hover, 14, 25, '#0284c7');
      rect(27 + cloakSw, 14 + hover, 8, 16, '#38bdf8');
      rect(25 + cloakSw, 37 + hover, 19, 4, '#e0f2fe');
      // Jagged Crystalline Ice Crown & Helm
      rect(15, 5 + hover, 18, 12, ink);
      rect(16, 6 + hover, 16, 10, '#0c4a6e');
      rect(16, 6 + hover, 10, 4, '#0284c7');
      rect(12, 1 + hover, 5, 7, ink);
      rect(13, 2 + hover, 3, 5, '#bae6fd');
      rect(21, 0 + hover, 6, 7, ink);
      rect(22, 1 + hover, 4, 6, '#e0f2fe');
      rect(23, 1 + hover, 2, 4, '#ffffff');
      rect(31, 1 + hover, 5, 7, ink);
      rect(32, 2 + hover, 3, 5, '#bae6fd');
      // Piercing crystalline eyes
      rect(18, 10 + hover, 4, 3, '#7dd3fc');
      px(19, 10 + hover, '#ffffff');
      rect(26, 10 + hover, 4, 3, '#7dd3fc');
      px(27, 10 + hover, '#ffffff');
      // Frozen Diamond Plate Armor & Glacial Heart
      rect(11, 17 + hover, 26, 18, ink);
      rect(12, 18 + hover, 24, 16, col);
      rect(12, 18 + hover, 15, 6, acc);
      rect(13, 18 + hover, 9, 3, '#f0f9ff');
      rect(26, 20 + hover, 10, 13, colDeep);
      rect(19, 22 + hover, 10, 8, ink);
      rect(20, 23 + hover, 8, 6, '#38bdf8');
      rect(21, 24 + hover, 6, 4, '#e0f2fe');
      rect(22, 25 + hover, 4, 2, '#ffffff');
      // Floating frost greaves
      rect(15, 35 + hover, 7, 10, ink);
      rect(16, 36 + hover, 5, 8, colDark);
      rect(16, 36 + hover, 2, 7, acc);
      rect(26, 35 + hover, 7, 10, ink);
      rect(27, 36 + hover, 5, 8, colDeep);
      // Giant Glacial Crystal Halberd / Greatsword held forward-left
      rect(1, 5 + hover, 11, 27, ink);
      rect(2, 6 + hover, 9, 25, '#38bdf8');
      rect(3, 7 + hover, 7, 23, '#bae6fd');
      rect(4, 8 + hover, 4, 21, '#f0f9ff');
      rect(5, 9 + hover, 2, 19, '#ffffff');
      rect(0, 31 + hover, 13, 3, '#7dd3fc');
      rect(5, 34 + hover, 3, 8, '#cbd5e1');
      return;
    }

    if (archetype === 'abyssal_leviathan_boss') {
      // ABYSSAL LEVIATHAN — Towering Sunken Atoll Secret Endgame Boss (48x48)
      const wave = phase === 1 ? 2 : phase === 3 ? -2 : 0;
      const heave = b;
      // Bioluminescent coral dorsal crests & fin plumes
      rect(19, 2 + wave, 11, 7, ink);
      rect(20, 3 + wave, 9, 5, '#14b8a6');
      rect(21, 3 + wave, 5, 2, '#99f6e4');
      rect(29, 6 - wave, 12, 8, ink);
      rect(30, 7 - wave, 10, 6, '#ec4899');
      rect(31, 7 - wave, 6, 3, '#fbcfe8');
      // Massive horned sea-dragon head facing left
      rect(2, 9 + heave, 21, 13, ink);
      rect(3, 10 + heave, 19, 11, col);
      rect(4, 10 + heave, 15, 4, colHi);
      rect(5, 10 + heave, 10, 2, colBright);
      // Fierce glowing gold-teal eye & ivory coral fangs
      rect(8, 13 + heave, 4, 4, ink);
      rect(9, 14 + heave, 2, 2, '#fde047');
      px(9, 14 + heave, '#ffffff');
      px(5, 19 + heave, '#ffffff');
      px(9, 19 + heave, '#ffffff');
      px(13, 19 + heave, '#ffffff');
      // Thick coiled abyssal serpent body with glowing teal runes
      rect(13, 20 + heave, 22, 18, ink);
      rect(14, 21 + heave, 20, 16, col);
      rect(15, 21 + heave, 10, 6, colHi);
      rect(26, 23 + heave, 8, 13, colDeep);
      rect(17, 25 + heave, 4, 8, acc);
      rect(18, 26 + heave, 2, 6, '#ffffff');
      rect(25, 25 + heave, 4, 8, acc);
      rect(26, 26 + heave, 2, 6, '#ffffff');
      // Sweeping rear tail coil & luminous sea-fin
      rect(33, 17 - wave, 13, 19, ink);
      rect(34, 18 - wave, 11, 17, colDark);
      rect(35, 19 - wave, 6, 12, col);
      rect(37, 21 - wave, 5, 9, '#2dd4bf');
      // Surging tidal maelstrom foam base
      rect(2, 37, 44, 9, ink);
      rect(3, 38, 42, 7, '#0f766e');
      rect(5 + wave, 39, 14, 3, '#5eead4');
      rect(8 + wave, 39, 8, 1, '#ffffff');
      rect(23 - wave, 40, 16, 3, '#99f6e4');
      rect(26 - wave, 40, 10, 1, '#ffffff');
      return;
    }

    // ========================================================================
    // STANDARD & MAJOR OVERWORLD / SEA / DUNGEON MONSTERS (28x28)
    // ========================================================================
    if (archetype === 'slime') {
      const sy = b > 0 ? 1 : 0;
      rect(5, 13 + sy, 18, 13 - sy, ink);
      rect(7, 10 + sy, 14, 15 - sy, ink);
      rect(6, 14 + sy, 16, 11 - sy, col);
      rect(8, 11 + sy, 12, 13 - sy, col);
      rect(8, 11 + sy, 10, 4, colHi);
      rect(6, 22, 16, 3, colDark);
      // Glossy specular pixels
      rect(9, 13 + sy, 3, 2, '#ffffff');
      // Glowing core
      rect(12, 18 + sy, 4, 4, acc);
      // Cute fierce pixel eyes facing left
      rect(8, 16 + sy, 3, 3, ink);
      px(8, 16 + sy, '#ffffff');
      rect(14, 16 + sy, 3, 3, ink);
      px(14, 16 + sy, '#ffffff');
    } else if (archetype === 'wolf') {
      // Fierce timber wolf facing left (3-tone fur shading)
      rect(4, 11 + b, 9, 7, ink);
      rect(5, 12 + b, 7, 5, col);
      rect(5, 12 + b, 5, 2, colHi);
      rect(5, 16 + b, 7, 1, colDark);
      // Snout left + fang
      rect(1, 14 + b, 5, 4, ink);
      rect(2, 15 + b, 4, 2, acc);
      px(2, 17 + b, '#ffffff');
      // Ears
      rect(8, 8 + b, 3, 4, ink);
      px(9, 9 + b, colHi);
      px(9, 10 + b, colDark);
      // Glowing eye
      rect(5, 13 + b, 2, 2, '#fde047');
      // Shaded 3-tone torso & mane ruff
      rect(10, 13 + b, 13, 8, ink);
      rect(11, 14 + b, 11, 6, col);
      rect(11, 14 + b, 10, 2, colHi);
      rect(11, 18 + b, 11, 2, colDark);
      rect(10, 14 + b, 3, 5, acc);
      // Fluffy shaded tail
      rect(22, 10 + b, 4, 5, ink);
      rect(23, 11 + b, 2, 3, acc);
      px(23, 11 + b, accHi);
      // Four legs
      rect(9 - b, 20, 3, 7, ink);
      rect(10 - b, 20, 1, 6, colDark);
      rect(14 + b, 20, 3, 7, ink);
      rect(15 + b, 20, 1, 6, col);
      rect(19 - b, 20, 3, 7, ink);
      rect(20 - b, 20, 1, 6, colDeep);
    } else if (archetype === 'goblin') {
      // Pointy-eared Goblin Raider with 3-tone skin, leather armor & cleaver
      rect(9, 6 + b, 10, 8, ink);
      rect(10, 7 + b, 8, 6, col);
      rect(10, 7 + b, 6, 2, colHi);
      rect(10, 11 + b, 8, 2, colDark);
      // Pointy ears
      rect(5, 8 + b, 5, 2, ink);
      rect(6, 8 + b, 4, 1, colHi);
      rect(18, 8 + b, 5, 2, ink);
      rect(18, 8 + b, 4, 1, colDark);
      // Fierce eyes
      rect(11, 9 + b, 2, 2, '#fde047');
      rect(15, 9 + b, 2, 2, '#fde047');
      // 3-tone leather armor torso & belt
      rect(9, 14 + b, 10, 8, ink);
      rect(10, 15 + b, 8, 6, acc);
      rect(10, 15 + b, 6, 2, accHi);
      rect(10, 19 + b, 8, 2, accDark);
      rect(10, 18 + b, 8, 1, '#f5c451');
      // Legs & boots
      rect(10, 22, 3, 5, ink);
      rect(11, 22, 1, 4, colDark);
      rect(15, 22, 3, 5, ink);
      rect(16, 22, 1, 4, colDark);
      // Iron cleaver raised left with gleaming edge
      rect(3, 10 + b, 6, 4, ink);
      rect(4, 11 + b, 4, 2, '#cbd5e1');
      rect(4, 11 + b, 4, 1, '#ffffff');
      rect(7, 14 + b, 2, 5, '#78350f');
    } else if (archetype === 'skeleton') {
      // Horned Skeleton Knight facing left (3-tone bone & steel plate)
      rect(10, 4 + b, 10, 9, ink);
      rect(11, 5 + b, 8, 7, col);
      rect(11, 5 + b, 5, 3, colBright);
      rect(16, 6 + b, 3, 6, colDark);
      rect(7, 2 + b, 4, 3, ink);
      rect(8, 3 + b, 2, 2, '#f8fafc');
      rect(19, 2 + b, 4, 3, ink);
      rect(20, 3 + b, 2, 2, '#cbd5e1');
      rect(12, 7 + b, 2, 2, acc);
      rect(16, 7 + b, 2, 2, acc);
      rect(9, 13 + b, 12, 10, ink);
      rect(10, 14 + b, 10, 8, '#334155');
      rect(10, 14 + b, 4, 3, '#64748b');
      rect(17, 15 + b, 3, 7, '#1e293b');
      rect(12, 15 + b, 6, 1, colBright);
      rect(12, 17 + b, 6, 1, col);
      rect(12, 19 + b, 6, 1, colDark);
      rect(10, 23, 4, 5, ink);
      rect(11, 23, 2, 4, colDark);
      rect(16, 23, 4, 5, ink);
      rect(17, 23, 2, 4, colDark);
      rect(2, 10 + b, 8, 3, ink);
      rect(3, 11 + b, 6, 1, accHi);
      rect(7, 8 + b, 2, 8, '#cbd5e1');
    } else if (archetype === 'golem') {
      // Bramble Golem — Hulking 3-tone moss-crowned stone guardian
      rect(5, 6 + b, 18, 14, ink);
      rect(6, 7 + b, 16, 12, col);
      rect(6, 7 + b, 9, 5, colHi);
      rect(16, 11 + b, 6, 8, colDark);
      rect(7, 6 + b, 14, 4, acc);
      rect(8, 6 + b, 9, 2, accHi);
      rect(15, 8 + b, 5, 2, accDark);
      rect(11, 12 + b, 6, 6, ink);
      rect(12, 13 + b, 4, 4, acc);
      rect(13, 14 + b, 2, 2, '#ffffff');
      rect(2, 12 + b, 5, 10, ink);
      rect(3, 13 + b, 3, 8, col);
      rect(3, 13 + b, 2, 4, colHi);
      rect(21, 12 + b, 5, 10, ink);
      rect(22, 13 + b, 3, 8, colDark);
      rect(7, 20, 5, 7, ink);
      rect(8, 21, 3, 5, colDark);
      rect(16, 20, 5, 7, ink);
      rect(17, 21, 3, 5, colDeep);
    } else if (archetype === 'drake') {
      // Ember Drake — Winged 3-tone flame wyrm facing left
      const flap = phase === 1 ? -3 : phase === 3 ? 2 : 0;
      rect(14, 3 + flap, 13, 10, ink);
      rect(15, 4 + flap, 11, 8, acc);
      rect(16, 4 + flap, 8, 3, accHi);
      rect(19, 9 + flap, 7, 3, colDark);
      rect(2, 8 + b, 10, 7, ink);
      rect(3, 9 + b, 8, 5, col);
      rect(3, 9 + b, 6, 2, colHi);
      rect(9, 4 + b, 4, 4, accHi);
      rect(5, 10 + b, 2, 2, '#fde047');
      px(3, 13 + b, '#ffffff');
      rect(9, 13 + b, 13, 11, ink);
      rect(10, 14 + b, 11, 9, col);
      rect(10, 14 + b, 6, 3, colHi);
      rect(17, 16 + b, 4, 7, colDark);
      rect(10, 16 + b, 5, 6, acc);
      rect(10, 16 + b, 3, 3, accHi);
      rect(21, 18 + b, 7, 4, ink);
      rect(22, 19 + b, 5, 2, colDark);
      rect(10, 24, 4, 4, ink);
      rect(16, 24, 4, 4, ink);
    } else if (archetype === 'sea_serpent') {
      // Azure Sea Serpent rising from ocean spray, facing left (3-tone scales & fins, 28x28)
      const wave = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      rect(12, 3 + b, 5, 3, ink);
      rect(13, 4 + b, 3, 2, '#fde047');
      px(13, 4 + b, '#ffffff');
      rect(17, 7 + b, 5, 3, ink);
      rect(18, 8 + b, 3, 2, acc);
      px(18, 8 + b, accHi);
      rect(3, 6 + b, 11, 7, ink);
      rect(4, 7 + b, 9, 5, col);
      rect(4, 7 + b, 8, 2, colHi);
      rect(4, 11 + b, 9, 1, colDark);
      rect(6, 8 + b, 2, 2, '#fde047');
      px(5, 11 + b, '#ffffff');
      rect(9, 12 + b, 7, 10, ink);
      rect(10, 13 + b, 5, 8, col);
      rect(10, 13 + b, 2, 8, acc);
      rect(10, 13 + b, 1, 5, accHi);
      rect(13, 14 + b, 2, 7, colDark);
      rect(15, 16 + wave, 9, 8, ink);
      rect(16, 17 + wave, 7, 6, col);
      rect(17, 18 + wave, 5, 2, colHi);
      rect(16, 21 + wave, 7, 2, colDark);
      rect(22, 11 + wave, 5, 6, ink);
      rect(23, 12 + wave, 3, 4, acc);
      px(23, 12 + wave, accHi);
      rect(4, 22, 20, 4, ink);
      rect(5, 23, 18, 2, '#e0f2fe');
      rect(7, 23, 4, 1, '#38bdf8');
      rect(16, 23, 5, 1, '#38bdf8');
    } else if (archetype === 'kraken_spawn') {
      // Abyssal Kraken with 3-tone bulbous mantle, glaring eyes & curled tentacles (28x28)
      const wr = phase === 1 ? 1 : phase === 3 ? -1 : 0;
      rect(7, 3 + b, 14, 12, ink);
      rect(8, 4 + b, 12, 10, col);
      rect(9, 4 + b, 8, 4, colHi);
      rect(9, 4 + b, 4, 2, colBright);
      rect(15, 7 + b, 5, 7, colDark);
      rect(10, 6 + b, 2, 2, acc);
      rect(16, 5 + b, 2, 2, accHi);
      rect(9, 10 + b, 3, 3, ink);
      rect(10, 11 + b, 2, 2, '#fde047');
      rect(15, 10 + b, 3, 3, ink);
      rect(15, 11 + b, 2, 2, '#fde047');
      rect(3, 15 + wr, 5, 9, ink);
      rect(4, 16 + wr, 3, 7, col);
      rect(4, 16 + wr, 1, 5, colHi);
      px(5, 19 + wr, accHi);
      rect(8, 15 - wr, 5, 11, ink);
      rect(9, 16 - wr, 3, 9, colDark);
      rect(9, 16 - wr, 1, 6, col);
      px(10, 20 - wr, acc);
      rect(14, 15 + wr, 5, 11, ink);
      rect(15, 16 + wr, 3, 9, col);
      rect(15, 16 + wr, 1, 5, colHi);
      px(16, 21 + wr, accHi);
      rect(20, 15 - wr, 5, 9, ink);
      rect(21, 16 - wr, 3, 7, colDark);
      rect(22, 18 - wr, 2, 5, colDeep);
      px(22, 19 - wr, acc);
    } else if (archetype === 'frost_stalker') {
      // Rare Glacial Stalker — 3-tone icy crystal-maned prowler facing left (28x28)
      const stride = phase === 1 ? 1 : 0;
      rect(11, 5 + b, 4, 5, ink);
      rect(12, 6 + b, 2, 3, '#e0f2fe');
      px(12, 6 + b, '#ffffff');
      rect(16, 7 + b, 4, 5, ink);
      rect(17, 8 + b, 2, 3, '#7dd3fc');
      px(17, 8 + b, '#e0f2fe');
      rect(3, 9 + b, 10, 8, ink);
      rect(4, 10 + b, 8, 6, col);
      rect(4, 10 + b, 8, 2, colHi);
      rect(4, 14 + b, 8, 2, colDark);
      rect(1, 13 + b, 5, 4, ink);
      rect(2, 14 + b, 3, 2, acc);
      px(2, 16 + b, '#ffffff');
      rect(5, 11 + b, 2, 2, '#fde047');
      rect(10, 12 + b, 14, 9, ink);
      rect(11, 13 + b, 12, 7, col);
      rect(11, 13 + b, 11, 2, accHi);
      rect(11, 18 + b, 12, 2, colDark);
      rect(23, 8 + b, 4, 7, ink);
      rect(24, 9 + b, 2, 5, '#bae6fd');
      px(24, 9 + b, '#ffffff');
      rect(8 - stride, 20, 3, 7, ink);
      rect(9 - stride, 20, 1, 6, acc);
      rect(13 + stride, 20, 3, 7, ink);
      rect(14 + stride, 20, 1, 6, colDark);
      rect(19 - stride, 20, 3, 7, ink);
      rect(20 - stride, 20, 1, 6, colDeep);
    } else if (archetype === 'mimic') {
      // Gilded Mimic — Classic toothed golden treasure chest monster facing left (28x28)
      const chomp = phase === 1 ? 2 : phase === 3 ? -1 : 0;
      // Hinged gilded upper lid gaping open with glowing eyes inside
      rect(4, 3 - chomp, 20, 9, ink);
      rect(5, 4 - chomp, 18, 7, col);
      rect(5, 4 - chomp, 18, 2, colHi);
      rect(5, 5 - chomp, 18, 1, acc); // bright gold strap
      rect(8, 3 - chomp, 2, 8, acc);
      rect(18, 3 - chomp, 2, 8, acc);
      rect(8, 3 - chomp, 1, 7, accHi);
      // Glowing crimson predator eyes peeking from under the lid
      rect(7, 8 - chomp, 4, 3, ink);
      rect(8, 9 - chomp, 2, 2, '#ff2e63');
      px(8, 9 - chomp, '#ffffff');
      rect(14, 8 - chomp, 4, 3, ink);
      rect(15, 9 - chomp, 2, 2, '#ff2e63');
      px(15, 9 - chomp, '#ffffff');
      // Jagged ivory upper fangs
      px(6, 12 - chomp, '#ffffff');
      px(10, 12 - chomp, '#ffffff');
      px(14, 12 - chomp, '#ffffff');
      px(18, 12 - chomp, '#ffffff');
      px(21, 12 - chomp, '#ffffff');
      // Cavernous crimson maw + whipping tongue
      rect(4, 11, 20, 7, ink);
      rect(5, 12, 18, 5, '#7f1d1d');
      rect(6, 13, 14, 3, '#b91c1c');
      rect(2, 15 + chomp, 9, 3, ink);
      rect(3, 16 + chomp, 7, 1, '#f43f5e');
      px(3, 16 + chomp, '#fda4af');
      // Lower jagged ivory fangs
      px(7, 15, '#ffffff');
      px(11, 15, '#ffffff');
      px(15, 15, '#ffffff');
      px(19, 15, '#ffffff');
      // Heavy timber & gold-banded chest base
      rect(4, 17, 20, 9, ink);
      rect(5, 18, 18, 7, col);
      rect(5, 18, 18, 2, colHi);
      rect(5, 23, 18, 2, colDeep);
      rect(8, 17, 2, 9, acc);
      rect(18, 17, 2, 9, acc);
      rect(12, 17, 4, 4, accHi);
      rect(13, 18, 2, 2, '#b45309');
    } else if (archetype === 'crypt_acolyte') {
      // Crypt Acolyte — Hooded healer/support cultist carrying a glowing emerald-gold staff (28x28)
      const hover = phase === 1 ? -1 : phase === 3 ? 1 : 0;
      // Billowing violet-obsidian hooded robe
      rect(10, 4 + hover, 11, 8, ink);
      rect(11, 5 + hover, 9, 6, col);
      rect(11, 5 + hover, 5, 3, colHi);
      // Shadowed face & glowing emerald healer eyes
      rect(10, 7 + hover, 7, 4, ink);
      px(11, 8 + hover, accHi);
      px(14, 8 + hover, accHi);
      // Ornate gold mantle & flowing vestments
      rect(8, 12 + hover, 14, 13, ink);
      rect(9, 13 + hover, 12, 11, col);
      rect(9, 13 + hover, 5, 9, colHi);
      rect(17, 15 + hover, 4, 9, colDeep);
      rect(12, 13 + hover, 4, 10, '#f5c451');
      rect(13, 14 + hover, 2, 8, '#fef08a');
      rect(9, 22 + hover, 12, 2, acc);
      // Glowing Emerald Regen Staff held forward-left
      rect(3, 5 + hover, 4, 21, ink);
      rect(4, 9 + hover, 2, 16, '#7c4a21');
      rect(2, 2 + hover, 6, 6, ink);
      rect(3, 3 + hover, 4, 4, acc);
      px(3, 3 + hover, '#ffffff');
      px(5, 5 + hover, accHi);
      // Tiny orbiting healing cross motes
      px(1, 3 - hover, '#4ade80');
      px(8, 2 + hover, '#bbf7d0');
    } else if (archetype === 'abyssal_crystal') {
      // Abyssal Crystal — Floating obsidian-magenta ward crystal protecting Overlord (28x28)
      const fl = phase === 1 ? -2 : phase === 3 ? 1 : 0;
      rect(11, 2 + fl, 6, 5, ink);
      rect(8, 6 + fl, 12, 12, ink);
      rect(11, 17 + fl, 6, 6, ink);
      // Faceted crystalline body
      rect(12, 3 + fl, 4, 4, accHi);
      rect(9, 7 + fl, 10, 10, col);
      rect(9, 7 + fl, 5, 8, acc);
      rect(10, 8 + fl, 3, 5, accHi);
      rect(10, 8 + fl, 2, 3, '#ffffff');
      rect(12, 18 + fl, 4, 4, colDark);
      // Orbiting rune shard sparks
      rect(3, 10 - fl, 3, 3, accHi);
      px(4, 11 - fl, '#ffffff');
      rect(22, 13 + fl, 3, 3, acc);
      px(23, 14 + fl, '#ffffff');
      rect(12, 24, 4, 2, '#d946ef');
    }
  }, isHit);
}

export function getMonsterPixelSprites(
  archetype: EnemyArchetype,
  primary: string,
  accent: string,
): MonsterPixelSet {
  const sheetRef = MONSTER_SHEET_MAP[archetype];
  if (sheetRef) {
    const key = `sheet64|${archetype}|${sheetRef.col},${sheetRef.row}`;
    const cached = monsterCache.get(key);
    if (cached) return cached;

    const idleA = buildSheetMonsterFrame(sheetRef, 0);
    const set: MonsterPixelSet = {
      idleA: idleA.texture,
      idleB: buildSheetMonsterFrame(sheetRef, 1).texture,
      idleC: buildSheetMonsterFrame(sheetRef, 3).texture,
      hit: buildSheetMonsterFrame(sheetRef, 2).texture,
      portraitUrl: idleA.dataUrl,
    };
    monsterCache.set(key, set);
    return set;
  }

  const key = `v3|${archetype}|${primary}|${accent}`;
  const cached = monsterCache.get(key);
  if (cached) return cached;

  const idleA = drawMonsterCanvas(archetype, primary, accent, 0);
  const set: MonsterPixelSet = {
    idleA: idleA.texture,
    idleB: drawMonsterCanvas(archetype, primary, accent, 1).texture,
    idleC: drawMonsterCanvas(archetype, primary, accent, 3).texture,
    hit: drawMonsterCanvas(archetype, primary, accent, 2).texture,
    portraitUrl: idleA.dataUrl,
  };
  monsterCache.set(key, set);
  return set;
}

// ============================================================================
// PIXEL-ART WORLD PROPS & SEAMLESS 3D DIORAMA TEXTURES
// ============================================================================

// ============================================================================
// OVERWORLD VEHICLE PIXEL SPRITES (Sailing Ship & Airship, 16-bit SNES style)
// ============================================================================

export interface VehiclePixelAssets {
  shipA: THREE.CanvasTexture;
  shipB: THREE.CanvasTexture;
  airshipA: THREE.CanvasTexture;
  airshipB: THREE.CanvasTexture;
}

let cachedVehicleAssets: VehiclePixelAssets | null = null;

export function getVehiclePixelSprites(): VehiclePixelAssets {
  if (cachedVehicleAssets) return cachedVehicleAssets;

  const makeShip = (phase: 0 | 1) =>
    makeCharacterPixelTexture(36, 36, (px, rect) => {
      const bob = phase === 1 ? 1 : 0;
      const penShift = phase === 1 ? 1 : 0;
      // Crimson guild mast pennant fluttering in wind
      rect(16, 2 + bob, 9, 4, INK);
      rect(17, 3 + bob, 7, 2, '#ef4444');
      rect(23 + penShift, 4 + bob, 3, 2, '#f87171');
      // Tall wooden mainmast
      rect(16, 4 + bob, 4, 21, INK);
      rect(17, 5 + bob, 2, 19, '#92400e');
      // Cross-yard beams
      rect(8, 8 + bob, 20, 2, INK);
      rect(9, 8 + bob, 18, 1, '#b45309');
      rect(9, 19 + bob, 18, 2, INK);
      // Billowing main square sail (warm ivory + royal blue guild stripe)
      rect(9, 9 + bob, 18, 11, INK);
      rect(10, 10 + bob, 16, 9, '#fef9ef');
      rect(10, 10 + bob, 15, 2, '#ffffff');
      rect(10, 13 + bob, 16, 3, '#2563eb');
      rect(15, 13 + bob, 6, 3, '#f5c451'); // golden guild crest on sail
      rect(10, 17 + bob, 16, 2, '#dbeafe');
      // Forward jib sail (right prow)
      rect(26, 12 + bob, 6, 9, INK);
      rect(27, 13 + bob, 4, 7, '#f8fafc');
      rect(27, 16 + bob, 3, 2, '#93c5fd');
      // Classic wooden caravel hull (stern left, golden figurehead prow right)
      rect(4, 21 + bob, 28, 9, INK);
      rect(5, 22 + bob, 26, 7, '#7c4a21');
      rect(5, 22 + bob, 26, 2, '#b0723b'); // bright upper rail
      rect(6, 24 + bob, 24, 2, '#92400e');
      rect(7, 27 + bob, 22, 2, '#45240e');
      // Raised stern quarterdeck cabin (left)
      rect(4, 18 + bob, 8, 5, INK);
      rect(5, 19 + bob, 6, 3, '#92400e');
      rect(6, 20 + bob, 2, 2, '#fde047'); // glowing cabin window
      rect(9, 20 + bob, 2, 2, '#fde047');
      // Golden bowsprit & prow ornament (right)
      rect(30, 19 + bob, 5, 4, INK);
      rect(31, 20 + bob, 3, 2, '#f5c451');
      px(33, 20 + bob, '#fef08a');
      // Hull porthole shields
      rect(12, 24 + bob, 3, 3, '#f5c451');
      rect(17, 24 + bob, 3, 3, '#f5c451');
      rect(22, 24 + bob, 3, 3, '#f5c451');
      // Sparkling sea-foam wake along the waterline
      rect(3, 29, 30, 4, '#0284c7');
      rect(4 + phase, 30, 8, 2, '#e0f2fe');
      rect(15 - phase, 30, 9, 2, '#ffffff');
      rect(26 + phase, 30, 6, 2, '#bae6fd');
    }).texture;

  const makeAirship = (phase: 0 | 1) =>
    makeCharacterPixelTexture(40, 36, (px, rect) => {
      const bob = phase === 1 ? -1 : 0;
      // Overhead twin sky-rotor / spinning propeller atop mast!
      if (phase === 0) {
        rect(6, 3 + bob, 28, 3, INK);
        rect(7, 4 + bob, 26, 1, '#f8fafc');
        rect(17, 3 + bob, 6, 3, '#f5c451');
      } else {
        rect(12, 3 + bob, 16, 3, INK);
        rect(13, 4 + bob, 14, 1, '#bae6fd');
        rect(17, 3 + bob, 6, 3, '#fde047');
      }
      // Brass rotor pylon
      rect(18, 5 + bob, 4, 8, INK);
      rect(19, 6 + bob, 2, 6, '#f5c451');
      // Sleek royal-blue & ivory dirigible canopy / upper sky-sail wing
      rect(7, 10 + bob, 26, 9, INK);
      rect(8, 11 + bob, 24, 7, '#2563eb');
      rect(9, 11 + bob, 22, 2, '#60a5fa');
      rect(11, 13 + bob, 18, 3, '#f8fafc'); // bright white aero-stripe
      rect(17, 13 + bob, 6, 3, '#fde047'); // golden guild emblem
      rect(8, 16 + bob, 24, 2, '#1e3a8a');
      // Rigging cables connecting canopy to sky-galleon hull
      rect(12, 18 + bob, 2, 4, INK);
      rect(26, 18 + bob, 2, 4, INK);
      // Gilded sky-galleon hull (crimson-and-mahogany with gold trim)
      rect(5, 20 + bob, 30, 10, INK);
      rect(6, 21 + bob, 28, 8, '#8c3b1e');
      rect(6, 21 + bob, 28, 2, '#f5c451'); // golden deck rail
      rect(7, 23 + bob, 26, 3, '#b91c1c'); // crimson hull band
      rect(8, 26 + bob, 24, 3, '#542312'); // deep keel
      // Glowing cabin windows along side
      rect(12, 23 + bob, 3, 2, '#fde047');
      rect(18, 23 + bob, 3, 2, '#fde047');
      rect(24, 23 + bob, 3, 2, '#fde047');
      // Winged brass prow (right)
      rect(33, 19 + bob, 6, 6, INK);
      rect(34, 20 + bob, 4, 4, '#f5c451');
      px(36, 21 + bob, '#ffffff');
      // Spinning stern thruster propeller (left)
      rect(1, 22 + bob, 5, 6, INK);
      rect(2, 23 + bob, 3, 4, phase === 0 ? '#38bdf8' : '#fef08a');
      if (phase === 0) {
        rect(0, 20 + bob, 3, 10, '#e0f2fe');
      } else {
        rect(0, 23 + bob, 3, 4, '#7dd3fc');
      }
      // Subtle cyan aether thrusters beneath keel
      rect(13, 30 + bob, 4, 2, '#38bdf8');
      rect(23, 30 + bob, 4, 2, '#38bdf8');
      if (phase === 1) {
        rect(14, 32 + bob, 2, 2, '#bae6fd');
        rect(24, 32 + bob, 2, 2, '#bae6fd');
      }
    }).texture;

  cachedVehicleAssets = {
    shipA: makeShip(0),
    shipB: makeShip(1),
    airshipA: makeAirship(0),
    airshipB: makeAirship(1),
  };
  return cachedVehicleAssets;
}

export interface PixelWorldAssets {
  grassTex: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  cobbleTex: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  roadTex: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadFillTex: THREE.CanvasTexture;
  roadFillBump: THREE.CanvasTexture;
  roadVergeTex: THREE.CanvasTexture;
  ruinsFloorTex: THREE.CanvasTexture;
  ruinsBump: THREE.CanvasTexture;
  ridgeFloorTex: THREE.CanvasTexture;
  ridgeBump: THREE.CanvasTexture;
  citadelFloorTex: THREE.CanvasTexture;
  citadelBump: THREE.CanvasTexture;
  lakeWaterTex: THREE.CanvasTexture;
  oceanWaterTex: THREE.CanvasTexture;
  beachSandTex: THREE.CanvasTexture;
  frostFloorTex: THREE.CanvasTexture;
  atollFloorTex: THREE.CanvasTexture;
  dungeonMossTex: THREE.CanvasTexture;
  dungeonMossBump: THREE.CanvasTexture;
  dungeonCryptTex: THREE.CanvasTexture;
  dungeonCryptBump: THREE.CanvasTexture;
  dungeonCalderaTex: THREE.CanvasTexture;
  dungeonCalderaBump: THREE.CanvasTexture;
  plasterWallTex: THREE.CanvasTexture;
  plasterWallBump: THREE.CanvasTexture;
  stoneWallTex: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  roofTileTex: THREE.CanvasTexture;
  roofTileBump: THREE.CanvasTexture;
  cliffWallTex: THREE.CanvasTexture;
  cliffWallBump: THREE.CanvasTexture;
  timberTex: THREE.CanvasTexture;
  timberBump: THREE.CanvasTexture;
  pineSprite: THREE.CanvasTexture;
  snowPineSprite: THREE.CanvasTexture;
  palmSprite: THREE.CanvasTexture;
  mountainSprite: THREE.CanvasTexture;
  oakSprite: THREE.CanvasTexture;
  blossomSprite: THREE.CanvasTexture;
  autumnSprite: THREE.CanvasTexture;
  shrubSprite: THREE.CanvasTexture;
  boulderSprite: THREE.CanvasTexture;
  pillarSprite: THREE.CanvasTexture;
  monolithSprite: THREE.CanvasTexture;
  monolithReadSprite: THREE.CanvasTexture;
}

let cachedWorldAssets: PixelWorldAssets | null = null;

export function getPixelWorldAssets(): PixelWorldAssets {
  if (cachedWorldAssets) return cachedWorldAssets;

  // 1. RICH 64x64 PAINTERLY MOSSY MEADOW GRASS (Multi-scale variation + deep bump relief)
  const grassTex = makePixelTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, '#3a4f2d');
      const rng = createSeededRandom(101);
      // Broad organic tabletop diorama moss/clover/earth patches so terrain never feels flat
      for (let i = 0; i < 26; i++) {
        const cx = Math.floor(rng() * 64);
        const cy = Math.floor(rng() * 64);
        const rx = 4 + Math.floor(rng() * 8);
        const ry = 3 + Math.floor(rng() * 7);
        const kind = rng();
        const col =
          kind < 0.38
            ? '#2d4023' // deep shaded pine moss hollow
            : kind < 0.72
              ? '#495f36' // sunlit mossy olive rise
              : kind < 0.9
                ? '#596b3d' // warm dry wheat-moss patch
                : '#5c503a'; // subtle worn ochre soil peek
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (d <= 1.0 && (d < 0.65 || ((cx + dx + cy + dy) & 1) === 0)) {
              px((cx + dx + 64) % 64, (cy + dy + 64) % 64, col);
            }
          }
        }
      }
      // Painterly pixel dither across meadow micro-tones
      for (let i = 0; i < 820; i++) {
        const x = Math.floor(rng() * 64);
        const y = Math.floor(rng() * 64);
        const r = rng();
        px(
          x,
          y,
          r < 0.34
            ? '#465c34'
            : r < 0.66
              ? '#293a20'
              : r < 0.88
                ? '#5e7041'
                : '#757f4b',
        );
      }
      // Hand-placed shadowed grass blade tufts & scattered weathered pebbles
      for (let i = 0; i < 46; i++) {
        const x = Math.floor(rng() * 61) + 1;
        const y = Math.floor(rng() * 60) + 1;
        px(x, y, '#798750');
        px(x + 1, y, '#5f7342');
        px(x + 1, y - 1, '#6f8049');
        px(x, y + 1, '#1e2c17');
        px(x + 1, y + 1, '#24341c');
      }
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(rng() * 60) + 2;
        const y = Math.floor(rng() * 60) + 2;
        rect(x, y, 2, 1, '#787162');
        px(x, y + 1, '#3d3930');
      }
    },
    52,
    50,
  ).texture;

  const grassBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 114);
      const rng = createSeededRandom(101);
      for (let i = 0; i < 26; i++) {
        const cx = Math.floor(rng() * 64);
        const cy = Math.floor(rng() * 64);
        const rx = 4 + Math.floor(rng() * 8);
        const ry = 3 + Math.floor(rng() * 7);
        const kind = rng();
        const lum = kind < 0.38 ? 72 : kind < 0.72 ? 156 : kind < 0.9 ? 174 : 88;
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (d <= 1.0) {
              px((cx + dx + 64) % 64, (cy + dy + 64) % 64, lum);
            }
          }
        }
      }
      for (let i = 0; i < 720; i++) {
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          78 + Math.floor(rng() * 110),
        );
      }
      for (let i = 0; i < 46; i++) {
        const x = Math.floor(rng() * 61) + 1;
        const y = Math.floor(rng() * 60) + 1;
        px(x, y, 232);
        px(x + 1, y - 1, 214);
        px(x, y + 1, 44);
      }
    },
    52,
    50,
  );

  // 2. WORN 64x64 MEDIEVAL COBBLESTONES (Irregular weathered stones, mossy seams, cracks & deep bump)
  const cobbleStones: Array<{x: number; y: number; w: number; h: number; c: string; crack: boolean; moss: boolean}> = [];
  {
    const rng = createSeededRandom(202);
    const palette = [
      '#61625d',
      '#545755',
      '#6e6b62',
      '#5a5954',
      '#4e5150',
      '#69645a', // warm ochre-tinted worn stone
    ];
    const rowHeights = [8, 7, 9, 8, 8, 7, 9, 8]; // sums to 64
    let cy = 0;
    for (let r = 0; r < rowHeights.length; r++) {
      const rh = rowHeights[r];
      let cx = (r % 2) * -4;
      while (cx < 64) {
        const sw = 7 + Math.floor(rng() * 6);
        const c = palette[Math.floor(rng() * palette.length)];
        cobbleStones.push({
          x: cx,
          y: cy,
          w: sw,
          h: rh,
          c,
          crack: rng() < 0.22,
          moss: rng() < 0.34,
        });
        cx += sw;
      }
      cy += rh;
    }
  }

  const cobbleTex = makePixelTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, '#212221'); // deep dark weathered mortar crevices
      const rng = createSeededRandom(212);
      for (const st of cobbleStones) {
        const drawTile = (ox: number) => {
          const x = st.x + ox;
          const y = st.y;
          const iw = Math.max(3, st.w - 1);
          const ih = Math.max(3, st.h - 1);
          // Rounded-corner worn stone body
          rect(x + 1, y + 1, iw - 1, ih - 1, st.c);
          // Sunlit warm-slate upper-left bevel
          rect(x + 1, y + 1, iw - 2, 1, shadeHex(st.c, 1.24));
          rect(x + 1, y + 1, 1, ih - 2, shadeHex(st.c, 1.12));
          // Deep shaded lower-right undercut
          rect(x + 1, y + ih - 1, iw - 1, 1, shadeHex(st.c, 0.68));
          rect(x + iw - 1, y + 2, 1, ih - 2, shadeHex(st.c, 0.74));
          // Weathering grain & micro-pits inside stone
          for (let k = 0; k < 4; k++) {
            const gx = x + 2 + Math.floor(rng() * Math.max(1, iw - 3));
            const gy = y + 2 + Math.floor(rng() * Math.max(1, ih - 3));
            px(gx, gy, rng() < 0.5 ? shadeHex(st.c, 0.84) : shadeHex(st.c, 1.1));
          }
          if (st.crack && iw >= 6) {
            px(x + 3, y + 2, '#2d2d2b');
            px(x + 4, y + 3, '#2d2d2b');
            px(x + 4, y + 4, '#2d2d2b');
          }
          if (st.moss) {
            px(x + 1, y + ih, '#384d2a');
            px(x + 2, y + ih, '#4b6136');
            if (rng() < 0.45) px(x + iw, y + 2, '#3d522d');
          }
        };
        drawTile(0);
        if (st.x < 0) drawTile(64);
        if (st.x + st.w > 64) drawTile(-64);
      }
    },
    8,
    8,
  ).texture;

  const cobbleBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 16); // deep recessed mortar channels
      const rng = createSeededRandom(212);
      for (const st of cobbleStones) {
        const hBase = 165 + Math.floor(rng() * 56);
        const drawTile = (ox: number) => {
          const x = st.x + ox;
          const y = st.y;
          const iw = Math.max(3, st.w - 1);
          const ih = Math.max(3, st.h - 1);
          rect(x + 1, y + 1, iw - 1, ih - 1, hBase);
          if (iw >= 5 && ih >= 5) {
            rect(x + 2, y + 2, iw - 3, ih - 3, Math.min(250, hBase + 26));
          }
          if (st.crack && iw >= 6) {
            px(x + 3, y + 2, 48);
            px(x + 4, y + 3, 42);
            px(x + 4, y + 4, 48);
          }
        };
        drawTile(0);
        if (st.x < 0) drawTile(64);
        if (st.x + st.w > 64) drawTile(-64);
      }
    },
    8,
    8,
  );

  // 3. SEAMLESS WARM OCHRE DIRT ROADS (64x64 isotropic packed earth, wrapping cleanly across all edges!)
  // Zero baked-in green stripes or directional bars so straights, curves, T-junctions & aprons merge seamlessly.
  const drawSeamlessRoadFill = (
    px: (x: number, y: number, col: string) => void,
  ) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        px(x, y, '#856541');
      }
    }
    const rng = createSeededRandom(303);
    // Soft organic wrapping ochre mounds & damp umber hollows
    for (let i = 0; i < 28; i++) {
      const cx = Math.floor(rng() * 64);
      const cy = Math.floor(rng() * 64);
      const rx = 4 + Math.floor(rng() * 7);
      const ry = 4 + Math.floor(rng() * 7);
      const col =
        i % 3 === 0 ? '#96754d' : i % 3 === 1 ? '#745636' : '#7d5f3c';
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          if (d <= 1.0 && (d < 0.6 || ((cx + dx + cy + dy) & 1) === 0)) {
            px((cx + dx + 64) % 64, (cy + dy + 64) % 64, col);
          }
        }
      }
    }
    // Fine gritty warm ochre & sienna dither
    for (let i = 0; i < 820; i++) {
      const x = Math.floor(rng() * 64);
      const y = Math.floor(rng() * 64);
      const r = rng();
      px(
        x,
        y,
        r < 0.34
          ? '#997950'
          : r < 0.66
            ? '#705334'
            : r < 0.88
              ? '#5e452a'
              : '#ab8a5d',
      );
    }
    // Subtle scattered weathered cobbles & sunlit pebbles (wrapping cleanly)
    for (let i = 0; i < 22; i++) {
      const x = Math.floor(rng() * 64);
      const y = Math.floor(rng() * 64);
      const pw = rng() < 0.35 ? 3 : 2;
      for (let dx = 0; dx < pw; dx++) {
        px((x + dx) % 64, y, dx === 0 ? '#9c9280' : '#807768');
        px((x + dx) % 64, (y + 1) % 64, '#736a5c');
        px((x + dx) % 64, (y + 2) % 64, '#47392a');
      }
    }
  };

  const roadFillTex = makePixelTexture(
    64,
    64,
    (px) => drawSeamlessRoadFill(px),
    1,
    1,
  ).texture;
  roadFillTex.wrapS = THREE.RepeatWrapping;
  roadFillTex.wrapT = THREE.RepeatWrapping;
  roadFillTex.needsUpdate = true;

  const roadFillBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 138);
      const rng = createSeededRandom(303);
      for (let i = 0; i < 28; i++) {
        const cx = Math.floor(rng() * 64);
        const cy = Math.floor(rng() * 64);
        const rx = 4 + Math.floor(rng() * 7);
        const ry = 4 + Math.floor(rng() * 7);
        const lum = i % 3 === 0 ? 166 : i % 3 === 1 ? 108 : 132;
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (d <= 1.0) {
              px((cx + dx + 64) % 64, (cy + dy + 64) % 64, lum);
            }
          }
        }
      }
      for (let i = 0; i < 650; i++) {
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          94 + Math.floor(rng() * 84),
        );
      }
      for (let i = 0; i < 22; i++) {
        const x = Math.floor(rng() * 64);
        const y = Math.floor(rng() * 64);
        const pw = rng() < 0.35 ? 3 : 2;
        for (let dx = 0; dx < pw; dx++) {
          px((x + dx) % 64, y, 232);
          px((x + dx) % 64, (y + 1) % 64, 210);
        }
      }
    },
    1,
    1,
  );
  roadFillBump.wrapS = THREE.RepeatWrapping;
  roadFillBump.wrapT = THREE.RepeatWrapping;
  roadFillBump.needsUpdate = true;

  // Transitional olive-earth road verge border texture (Layer 1 below Layer 2 roadFillTex)
  // Softens dirt-to-meadow edges around straights, curved corners & junctions cleanly.
  const roadVergeTex = makePixelTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, '#505734');
      const rng = createSeededRandom(317);
      for (let i = 0; i < 24; i++) {
        const cx = Math.floor(rng() * 64);
        const cy = Math.floor(rng() * 64);
        const rx = 4 + Math.floor(rng() * 6);
        const ry = 4 + Math.floor(rng() * 6);
        const col = i % 2 === 0 ? '#63563a' : '#404f2d';
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (d <= 1.0 && (d < 0.55 || ((cx + dx + cy + dy) & 1) === 0)) {
              px((cx + dx + 64) % 64, (cy + dy + 64) % 64, col);
            }
          }
        }
      }
      for (let i = 0; i < 720; i++) {
        const r = rng();
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          r < 0.38 ? '#69583a' : r < 0.72 ? '#455430' : '#58663a',
        );
      }
    },
    1,
    1,
  ).texture;
  roadVergeTex.wrapS = THREE.RepeatWrapping;
  roadVergeTex.wrapT = THREE.RepeatWrapping;
  roadVergeTex.needsUpdate = true;

  // Legacy battle-clearing & fallback alias (repeat 3x3, clean seamless dirt with no baked green stripes)
  const roadTex = makePixelTexture(
    64,
    64,
    (px) => drawSeamlessRoadFill(px),
    3,
    3,
  ).texture;

  const roadBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 138);
      const rng = createSeededRandom(303);
      for (let i = 0; i < 650; i++) {
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          94 + Math.floor(rng() * 88),
        );
      }
      for (let i = 0; i < 22; i++) {
        const x = Math.floor(rng() * 64);
        const y = Math.floor(rng() * 64);
        rect(x, y, 2, 2, 232);
      }
    },
    3,
    3,
  );

  // 4. WHISPERING RUINS (64x64) — MOODY MOSS & HALF-BURIED WEATHERED SLATE FLAGSTONES
  const ruinsFloorTex = makePixelTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, '#2d3b34');
      const rng = createSeededRandom(404);
      // Damp moss hollows & weathered stone mounds
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(rng() * 54);
        const y = Math.floor(rng() * 54);
        rect(x, y, 6 + Math.floor(rng() * 8), 5 + Math.floor(rng() * 7), rng() < 0.5 ? '#23302a' : '#394a41');
      }
      // Partially buried cracked slate flagstones
      for (let i = 0; i < 16; i++) {
        const sx = Math.floor(rng() * 54);
        const sy = Math.floor(rng() * 54);
        const sw = 6 + Math.floor(rng() * 5);
        const sh = 5 + Math.floor(rng() * 4);
        rect(sx, sy, sw, sh, '#485257');
        rect(sx, sy, sw, 1, '#636e73');
        rect(sx, sy + sh - 1, sw, 1, '#202827');
        if (rng() < 0.4) px(sx + 2, sy + 2, '#2d3b34');
      }
      for (let i = 0; i < 720; i++) {
        const r = rng();
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          r < 0.36 ? '#3a4a42' : r < 0.72 ? '#232e29' : '#535e63',
        );
      }
    },
    28,
    28,
  ).texture;

  const ruinsBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 96);
      const rng = createSeededRandom(404);
      for (let i = 0; i < 16; i++) {
        const sx = Math.floor(rng() * 54);
        const sy = Math.floor(rng() * 54);
        const sw = 6 + Math.floor(rng() * 5);
        const sh = 5 + Math.floor(rng() * 4);
        rect(sx, sy, sw, sh, 212);
        rect(sx, sy + sh, sw, 1, 32);
      }
      for (let i = 0; i < 540; i++) {
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          72 + Math.floor(rng() * 90),
        );
      }
    },
    28,
    28,
  );

  // 5. CINDER RIDGE (64x64) — FRACTURED BASALT PLATES, WARM OCHRE ASH & EMBER CRACKS
  const ridgeFloorTex = makePixelTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, '#332824');
      const rng = createSeededRandom(505);
      for (let i = 0; i < 24; i++) {
        const sx = Math.floor(rng() * 54);
        const sy = Math.floor(rng() * 54);
        const sw = 5 + Math.floor(rng() * 7);
        const sh = 4 + Math.floor(rng() * 5);
        rect(sx, sy, sw, sh, rng() < 0.5 ? '#453731' : '#3b2e2a');
        rect(sx, sy, sw, 1, '#57463e');
        rect(sx, sy + sh, sw, 1, '#1d1614');
      }
      for (let i = 0; i < 760; i++) {
        const r = rng();
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          r < 0.38
            ? '#4a3b34'
            : r < 0.76
              ? '#241c1a'
              : r < 0.93
                ? '#695141'
                : '#a84f26',
        );
      }
    },
    28,
    14,
  ).texture;

  const ridgeBump = makePixelBumpTexture(
    64,
    64,
    (px, rect) => {
      rect(0, 0, 64, 64, 98);
      const rng = createSeededRandom(505);
      for (let i = 0; i < 24; i++) {
        const sx = Math.floor(rng() * 54);
        const sy = Math.floor(rng() * 54);
        const sw = 5 + Math.floor(rng() * 7);
        const sh = 4 + Math.floor(rng() * 5);
        rect(sx, sy, sw, sh, 206);
        rect(sx, sy + sh, sw, 1, 30);
      }
      for (let i = 0; i < 560; i++) {
        px(
          Math.floor(rng() * 64),
          Math.floor(rng() * 64),
          68 + Math.floor(rng() * 124),
        );
      }
    },
    28,
    14,
  );

  // 6. DARK CITADEL — WEATHERED OBSIDIAN MASONRY TILES
  const citadelFloorTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#181621');
      const rng = createSeededRandom(555);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * 8;
          const y = row * 8;
          const c = rng() < 0.5 ? '#292536' : '#221f2e';
          rect(x + 1, y + 1, 6, 6, c);
          rect(x + 1, y + 1, 6, 1, '#3b354d');
          if (rng() < 0.16) px(x + 3, y + 3, '#8b6eb3');
        }
      }
    },
    22,
    14,
  ).texture;

  const citadelBump = makePixelBumpTexture(
    32,
    32,
    (_px, rect) => {
      rect(0, 0, 32, 32, 26);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          rect(col * 8 + 1, row * 8 + 1, 6, 6, 195);
          rect(col * 8 + 2, row * 8 + 2, 4, 4, 224);
        }
      }
    },
    22,
    14,
  );

  // 7. PAINTERLY MARITIME SLATE-TEAL WATERS (Mire Lake & Outer Ocean)
  const lakeWaterTex = makePixelTexture(
    32,
    32,
    (_px, rect) => {
      rect(0, 0, 32, 32, '#21485e');
      rect(2, 5, 8, 2, '#32637d');
      rect(16, 13, 10, 2, '#477b94');
      rect(5, 22, 9, 2, '#32637d');
      rect(20, 27, 7, 2, '#6d9cb0');
      rect(10, 8, 5, 1, '#163345');
      rect(22, 18, 6, 1, '#163345');
    },
    10,
    8,
  ).texture;

  const oceanWaterTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#1a3f57');
      // Soft painterly maritime wave swells & muted seafoam crests
      rect(3, 5, 7, 2, '#285875');
      rect(5, 4, 4, 1, '#79a6ba');
      rect(18, 12, 9, 2, '#285875');
      rect(20, 11, 5, 1, '#9cc2d1');
      rect(6, 21, 8, 2, '#285875');
      rect(8, 20, 4, 1, '#79a6ba');
      rect(21, 27, 7, 2, '#285875');
      rect(23, 26, 3, 1, '#bdd6de');
      // Deep trough shadows
      rect(11, 9, 6, 1, '#112c3f');
      rect(2, 16, 7, 1, '#112c3f');
      rect(15, 24, 6, 1, '#112c3f');
      px(14, 5, '#467d99');
      px(29, 17, '#467d99');
    },
    95,
    82,
  ).texture;

  // 8. WARM MUTED DUNE SAND, OVERCAST FROST & CORAL ATOLL
  const beachSandTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#bfa57a');
      const rng = createSeededRandom(612);
      for (let i = 0; i < 190; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          rng() < 0.42 ? '#cfb68c' : rng() < 0.82 ? '#a68b62' : '#8a714c',
        );
      }
      px(6, 9, '#dfd0b0');
      px(22, 18, '#b57b7a'); // muted shell fleck
      px(14, 26, '#c7d3d9');
    },
    10,
    4,
  ).texture;

  const frostFloorTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#bcc9d1');
      const rng = createSeededRandom(623);
      for (let i = 0; i < 210; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          rng() < 0.48 ? '#cfdbe0' : rng() < 0.84 ? '#9eb0bc' : '#7b909e',
        );
      }
      rect(4, 10, 6, 1, '#e1eaef');
      rect(18, 22, 7, 1, '#e1eaef');
    },
    16,
    16,
  ).texture;

  const atollFloorTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#3d665c');
      const rng = createSeededRandom(634);
      for (let i = 0; i < 210; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          rng() < 0.4 ? '#4d7a6e' : rng() < 0.82 ? '#2f5249' : '#b5787d',
        );
      }
    },
    16,
    16,
  ).texture;

  // 9. LOW-FREQUENCY 64x64 16-BIT DUNGEON STONE FLAGSTONES + MATCHING BUMP RELIEF
  // Large staggered flagstones (4 slabs per 6m cell) with broad 4px recessed grout channels
  // and subtle painterly mossy/mineral variation — stays razor-sharp with zero moiré shimmer at oblique angles.
  interface DungeonFlagstonePalette {
    seed: number;
    groutDeep: string;
    groutEdge: string;
    slabs: readonly [string, string, string, string];
    accentA: string;
    accentB: string;
    patchDark: string;
    patchLight: string;
  }

  // 4 large staggered flagstones spanning 64x64 with seamless edge wrapping & 4px broad grout seams
  const FLAGSTONE_SLABS: ReadonlyArray<{
    x: number;
    y: number;
    w: number;
    h: number;
    idx: number;
  }> = [
    // Upper course (y = 2..29, 28px tall; 2px top + 2px bottom = 4px horizontal grout)
    {x: 2, y: 2, w: 30, h: 28, idx: 0},
    {x: 36, y: 2, w: 26, h: 28, idx: 1},
    // Lower course staggered by 16px (y = 34..61, 28px tall; wraps seamlessly at x = 0/64)
    {x: 18, y: 34, w: 28, h: 28, idx: 2},
    {x: 50, y: 34, w: 28, h: 28, idx: 3},
  ];

  const drawWrappedRect = (
    rectFn: (x: number, y: number, w: number, h: number, val: any) => void,
    x: number,
    y: number,
    w: number,
    h: number,
    val: any,
  ) => {
    const drawSeg = (sx: number, sw: number) => {
      if (sw <= 0 || h <= 0) return;
      rectFn(sx, y, sw, h, val);
    };
    const rx = ((x % 64) + 64) % 64;
    if (rx + w <= 64) {
      drawSeg(rx, w);
    } else {
      const firstW = 64 - rx;
      drawSeg(rx, firstW);
      drawSeg(0, w - firstW);
    }
  };

  const makeDungeonFlagstoneTex = (pal: DungeonFlagstonePalette) => {
    const res = makePixelTexture(
      64,
      64,
      (_px, rect) => {
        // Broad dark weathered grout base
        rect(0, 0, 64, 64, pal.groutDeep);
        const rng = createSeededRandom(pal.seed);

        // Soft 1px outer mortar lip along horizontal grout seams
        rect(0, 0, 64, 1, pal.groutEdge);
        rect(0, 31, 64, 1, pal.groutEdge);
        rect(0, 32, 64, 1, pal.groutEdge);
        rect(0, 63, 64, 1, pal.groutEdge);

        // Draw each large beveled 16-bit flagstone slab
        for (const s of FLAGSTONE_SLABS) {
          const base = pal.slabs[s.idx];
          const hi = shadeHex(base, 1.18);
          const midHi = shadeHex(base, 1.09);
          const sh = shadeHex(base, 0.8);
          const deepSh = shadeHex(base, 0.68);

          // Main chamfered stone body (2px inset corners so stones look gently worn)
          drawWrappedRect(rect, s.x + 2, s.y, s.w - 4, s.h, base);
          drawWrappedRect(rect, s.x, s.y + 2, s.w, s.h - 4, base);
          drawWrappedRect(rect, s.x + 1, s.y + 1, s.w - 2, s.h - 2, base);

          // Broad 2px upper-left sunlit stone bevel (low-frequency, zero moiré!)
          drawWrappedRect(rect, s.x + 2, s.y, s.w - 5, 2, hi);
          drawWrappedRect(rect, s.x, s.y + 2, 2, s.h - 5, midHi);

          // Broad 2px lower-right shaded undercut
          drawWrappedRect(rect, s.x + 2, s.y + s.h - 2, s.w - 4, 2, deepSh);
          drawWrappedRect(rect, s.x + s.w - 2, s.y + 2, 2, s.h - 4, sh);

          // Painterly low-frequency weathered stone patches (4x4 / 6x4 blocks — never 1px speckle!)
          for (let k = 0; k < 3; k++) {
            const pw = 4 + Math.floor(rng() * 5);
            const ph = 3 + Math.floor(rng() * 4);
            const px0 = s.x + 3 + Math.floor(rng() * Math.max(1, s.w - pw - 6));
            const py0 = s.y + 3 + Math.floor(rng() * Math.max(1, s.h - ph - 6));
            drawWrappedRect(
              rect,
              px0,
              py0,
              pw,
              ph,
              rng() < 0.5 ? pal.patchLight : pal.patchDark,
            );
          }

          // Subtle mossy / mineral corner accents creeping from grout seams onto stone edges
          if (rng() < 0.85) {
            const mw = 4 + Math.floor(rng() * 4);
            const mh = 2 + Math.floor(rng() * 2);
            const sideLeft = rng() < 0.5;
            const sideTop = rng() < 0.5;
            const mx = sideLeft ? s.x : s.x + s.w - mw;
            const my = sideTop ? s.y : s.y + s.h - mh;
            drawWrappedRect(rect, mx, my, mw, mh, pal.accentA);
            drawWrappedRect(
              rect,
              mx + (sideLeft ? 1 : 0),
              my + (sideTop ? 0 : mh - 1),
              Math.max(2, mw - 2),
              1,
              pal.accentB,
            );
          }
        }

        // Broad mossy / mineral tufts nestled inside the 4px grout junctions
        const groutTufts: ReadonlyArray<[number, number, number, number]> = [
          [32, 0, 4, 3],
          [0, 30, 5, 4],
          [46, 31, 6, 3],
          [14, 61, 5, 3],
          [33, 14, 3, 5],
          [15, 44, 3, 5],
        ];
        for (let i = 0; i < groutTufts.length; i++) {
          const [gx, gy, gw, gh] = groutTufts[i];
          drawWrappedRect(
            rect,
            gx,
            gy,
            gw,
            gh,
            i % 2 === 0 ? pal.accentA : pal.accentB,
          );
        }
      },
      1,
      1,
    ).texture;
    res.wrapS = THREE.RepeatWrapping;
    res.wrapT = THREE.RepeatWrapping;
    res.needsUpdate = true;
    return res;
  };

  const makeDungeonFlagstoneBump = (seed: number) => {
    const tex = makePixelBumpTexture(
      64,
      64,
      (_px, rect) => {
        // Broad 4px recessed mortar channel
        rect(0, 0, 64, 64, 28);
        const rng = createSeededRandom(seed);
        for (const s of FLAGSTONE_SLABS) {
          const hBase = 192 + Math.floor(rng() * 24);
          // Soft bevel step at slab perimeter
          drawWrappedRect(rect, s.x + 1, s.y, s.w - 2, s.h, 138);
          drawWrappedRect(rect, s.x, s.y + 1, s.w, s.h - 2, 138);
          // Smooth flat raised flagstone plateau (zero 1px noise shimmer!)
          drawWrappedRect(rect, s.x + 2, s.y + 2, s.w - 4, s.h - 4, hBase);
          // Gentle broad weathered indentation
          const pw = 5 + Math.floor(rng() * 5);
          const ph = 4 + Math.floor(rng() * 4);
          const px0 = s.x + 4 + Math.floor(rng() * Math.max(1, s.w - pw - 8));
          const py0 = s.y + 4 + Math.floor(rng() * Math.max(1, s.h - ph - 8));
          drawWrappedRect(rect, px0, py0, pw, ph, hBase - 22);
        }
      },
      1,
      1,
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  const dungeonMossTex = makeDungeonFlagstoneTex({
    seed: 811,
    groutDeep: '#1a241c',
    groutEdge: '#243326',
    slabs: ['#364839', '#3f5240', '#334538', '#425541'],
    accentA: '#3d5e35',
    accentB: '#567a44',
    patchDark: '#2c3c2f',
    patchLight: '#495e49',
  });
  const dungeonMossBump = makeDungeonFlagstoneBump(811);

  const dungeonCryptTex = makeDungeonFlagstoneTex({
    seed: 822,
    groutDeep: '#161824',
    groutEdge: '#23273a',
    slabs: ['#34394d', '#3e4459', '#313648', '#434961'],
    accentA: '#4e456e',
    accentB: '#6c5d91',
    patchDark: '#2a2e40',
    patchLight: '#4c536e',
  });
  const dungeonCryptBump = makeDungeonFlagstoneBump(822);

  const dungeonCalderaTex = makeDungeonFlagstoneTex({
    seed: 833,
    groutDeep: '#1c1412',
    groutEdge: '#2b1e1a',
    slabs: ['#3d2e2a', '#483732', '#382a26', '#4d3a33'],
    accentA: '#7a3b20',
    accentB: '#a65326',
    patchDark: '#2f2320',
    patchLight: '#57433c',
  });
  const dungeonCalderaBump = makeDungeonFlagstoneBump(833);

  // 10. AGED TIMBER-FRAMED PLASTER WALLS, WEATHERED SLATE MASONRY & SHINGLES + BUMP MAPS
  const plasterWallTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#d1c2a7');
      const rng = createSeededRandom(606);
      // Painterly weathered stucco speckles & subtle age stains
      for (let i = 0; i < 120; i++) {
        const r = rng();
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          r < 0.45 ? '#c2b295' : r < 0.85 ? '#dfd2b8' : '#a89779',
        );
      }
      // Subtle weathered base dampness
      rect(0, 26, 32, 3, '#b8a88c');
      // Aged dark oak timber framing beams with grain highlights
      rect(0, 0, 32, 3, '#3c2719');
      rect(0, 1, 32, 1, '#523724');
      rect(0, 15, 32, 3, '#3c2719');
      rect(0, 16, 32, 1, '#523724');
      rect(0, 29, 32, 3, '#332115');
      rect(0, 0, 3, 32, '#3c2719');
      rect(1, 0, 1, 32, '#523724');
      rect(29, 0, 3, 32, '#3c2719');
      rect(15, 0, 2, 32, '#3c2719');
      // Diagonal medieval brace beams
      for (let i = 3; i < 15; i++) {
        px(i, i, '#4a3120');
        px(i, i + 1, '#2b1b11');
        px(31 - i, i, '#4a3120');
        px(31 - i, i + 1, '#2b1b11');
      }
    },
    1,
    1,
  ).texture;

  const plasterWallBump = makePixelBumpTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, 95);
      const rng = createSeededRandom(606);
      for (let i = 0; i < 90; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          78 + Math.floor(rng() * 38),
        );
      }
      // Raised timber beams standing proud of the plaster
      rect(0, 0, 32, 3, 232);
      rect(0, 15, 32, 3, 232);
      rect(0, 29, 32, 3, 232);
      rect(0, 0, 3, 32, 232);
      rect(29, 0, 3, 32, 232);
      rect(15, 0, 2, 32, 224);
      for (let i = 3; i < 15; i++) {
        px(i, i, 210);
        px(31 - i, i, 210);
      }
    },
    1,
    1,
  );

  const stoneWallTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#2b2c2d'); // deep slate mortar
      const rng = createSeededRandom(707);
      const stones = ['#646769', '#575b5e', '#706e69', '#5d5f60'];
      for (let row = 0; row < 4; row++) {
        const off = (row % 2) * 5;
        for (let col = -1; col <= 3; col++) {
          const x = col * 10 + off;
          const y = row * 8;
          const base = stones[Math.floor(rng() * stones.length)];
          rect(x + 1, y + 1, 8, 6, base);
          rect(x + 1, y + 1, 8, 1, shadeHex(base, 1.2));
          rect(x + 1, y + 6, 8, 1, shadeHex(base, 0.72));
          if (rng() < 0.45) px(x + 4, y + 3, shadeHex(base, 0.84));
          if (rng() < 0.35) px(x + 2, y + 5, '#465c36'); // weathered moss pocket
          if (rng() < 0.25) px(x + 7, y + 2, '#50663d');
        }
      }
    },
    6,
    2,
  ).texture;

  const stoneWallBump = makePixelBumpTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, 22);
      const rng = createSeededRandom(707);
      for (let row = 0; row < 4; row++) {
        const off = (row % 2) * 5;
        for (let col = -1; col <= 3; col++) {
          const x = col * 10 + off;
          const y = row * 8;
          const h = 172 + Math.floor(rng() * 52);
          rect(x + 1, y + 1, 8, 6, h);
          rect(x + 2, y + 2, 6, 4, Math.min(248, h + 22));
          if (rng() < 0.3) px(x + 4, y + 4, 110);
        }
      }
    },
    6,
    2,
  );

  const roofTileTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#d8d5ce');
      const rng = createSeededRandom(755);
      for (let row = 0; row < 8; row++) {
        const y = row * 4;
        const off = (row % 2) * 4;
        rect(0, y, 32, 4, row % 2 === 0 ? '#cfc9be' : '#bfb8ac');
        rect(0, y + 3, 32, 1, '#756f66'); // shadowed shingle overlap lip
        for (let col = 0; col < 5; col++) {
          const sx = col * 8 + off;
          rect(sx, y, 1, 3, '#8c867c');
          if (rng() < 0.3) px(sx + 3, y + 1, '#e6e1d8');
          if (rng() < 0.22) px(sx + 5, y + 2, '#8c9678'); // hint of roof lichen
        }
      }
    },
    3,
    3,
  ).texture;

  const roofTileBump = makePixelBumpTexture(
    32,
    32,
    (_px, rect) => {
      rect(0, 0, 32, 32, 140);
      for (let row = 0; row < 8; row++) {
        const y = row * 4;
        const off = (row % 2) * 4;
        rect(0, y, 32, 1, 165);
        rect(0, y + 1, 32, 2, 224);
        rect(0, y + 3, 32, 1, 34); // crisp deep shingle step
        for (let col = 0; col < 5; col++) {
          rect(col * 8 + off, y, 1, 4, 60);
        }
      }
    },
    3,
    3,
  );

  // 11. STRATIFIED DIORAMA CLIFF FACE TEXTURE + BUMP (Weathered Slate & Ochre Strata + Moss Lip)
  const cliffWallTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#4a4a48');
      const rng = createSeededRandom(919);
      // Horizontal sedimentary strata & vertical fracture blocks
      const bands = ['#5b5954', '#4d4d4c', '#5e564c', '#424445'];
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        const colBase = bands[row % bands.length];
        rect(0, y, 32, 8, colBase);
        rect(0, y + 7, 32, 1, '#262729');
        for (let seg = 0; seg < 4; seg++) {
          const sx = seg * 8 + ((row % 2) * 3);
          rect(sx, y, 1, 8, '#2b2c2e');
          rect(sx + 1, y + 1, 6, 2, shadeHex(colBase, 1.15));
          rect(sx + 2, y + 5, 5, 2, shadeHex(colBase, 0.8));
        }
      }
      // Fine gritty rock dither
      for (let i = 0; i < 110; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          rng() < 0.5 ? '#6b675f' : '#353738',
        );
      }
      // Overhanging mossy grass turf lip clinging to top edge of cliff!
      rect(0, 0, 32, 3, '#415734');
      rect(0, 0, 32, 1, '#5b7344');
      for (let x = 0; x < 32; x++) {
        const drop = 2 + (Math.floor(rng() * 3));
        rect(x, 2, 1, drop, rng() < 0.5 ? '#35482a' : '#4a6239');
        px(x, 2 + drop, '#242921');
      }
    },
    3,
    1,
  ).texture;

  const cliffWallBump = makePixelBumpTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, 128);
      const rng = createSeededRandom(919);
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        rect(0, y + 7, 32, 1, 24); // deep horizontal fissure
        for (let seg = 0; seg < 4; seg++) {
          const sx = seg * 8 + ((row % 2) * 3);
          rect(sx, y, 1, 8, 32);
          rect(sx + 1, y + 1, 6, 5, 195 + Math.floor(rng() * 40));
        }
      }
      rect(0, 0, 32, 4, 242); // proud overhanging mossy turf rim
      for (let i = 0; i < 90; i++) {
        px(
          Math.floor(rng() * 32),
          Math.floor(rng() * 32),
          80 + Math.floor(rng() * 140),
        );
      }
    },
    3,
    1,
  );

  // 12. AGED TIMBER PLANKS + BUMP (Piers, Palisades, Beams)
  const timberTex = makePixelTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, '#4f3825');
      const rng = createSeededRandom(942);
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        const c = row % 2 === 0 ? '#573e29' : '#4a3422';
        rect(0, y, 32, 7, c);
        rect(0, y + 7, 32, 1, '#291c12');
        for (let i = 0; i < 24; i++) {
          px(Math.floor(rng() * 32), y + Math.floor(rng() * 7), rng() < 0.5 ? '#694c33' : '#3a281a');
        }
      }
    },
    3,
    2,
  ).texture;

  const timberBump = makePixelBumpTexture(
    32,
    32,
    (px, rect) => {
      rect(0, 0, 32, 32, 150);
      const rng = createSeededRandom(942);
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        rect(0, y + 7, 32, 1, 28);
        for (let i = 0; i < 22; i++) {
          px(Math.floor(rng() * 32), y + Math.floor(rng() * 6), 115 + Math.floor(rng() * 95));
        }
      }
    },
    3,
    2,
  );

  // ==========================================================================
  // LAYERED, MULTI-TONED PAINTERLY PIXEL-ART FOLIAGE & NATURAL PROPS
  // ==========================================================================

  // Deep Mossy Mountain Pine (40x48 — 5 rich muted evergreen tones + bark & dithered boughs)
  const pineSprite = makePixelTexture(40, 48, (px, rect) => {
    // Aged gnarled bark trunk with flared roots
    rect(16, 34, 8, 13, INK);
    rect(17, 35, 6, 11, '#4a3322');
    rect(17, 35, 3, 11, '#634730');
    rect(21, 35, 2, 11, '#332216');
    rect(14, 45, 12, 3, INK);
    rect(15, 46, 10, 1, '#543b27');

    // 4 staggered layered needle boughs with jagged hanging tips & warm golden-hour upper edge
    const tiers = [
      {y: 26, w: 34, h: 12, cDeep: '#1d2e22', cDark: '#273d2b', cMid: '#355236', cHi: '#4e6c44', cRim: '#6d824f'},
      {y: 17, w: 28, h: 12, cDeep: '#1f3224', cDark: '#2b442f', cMid: '#3c5b3b', cHi: '#567549', cRim: '#788c56'},
      {y: 9, w: 20, h: 11, cDeep: '#233827', cDark: '#304c33', cMid: '#436541', cHi: '#607f50', cRim: '#84965d'},
      {y: 2, w: 12, h: 9, cDeep: '#263d2a', cDark: '#365438', cMid: '#4a6e46', cHi: '#6b8a58', cRim: '#8fa064'},
    ];
    for (const t of tiers) {
      for (let r = 0; r < t.h; r++) {
        const progress = (r + 1) / t.h;
        const jag = r === t.h - 1 ? 0 : (r % 2 === 0 ? 1 : -1);
        const span = Math.max(2, Math.round(t.w * progress) + jag);
        const x0 = Math.floor(20 - span / 2);
        rect(x0 - 1, t.y + r, span + 2, 1, INK);
        for (let c = 0; c < span; c++) {
          const u = c / Math.max(1, span - 1);
          const dither = (c + r) % 2 === 0;
          let col = t.cMid;
          if (r >= t.h - 2) col = dither ? t.cDeep : t.cDark;
          else if (u > 0.72) col = dither ? t.cDark : t.cDeep;
          else if (u < 0.25 && r < t.h - 3) col = dither ? t.cRim : t.cHi;
          else if (u < 0.55) col = dither ? t.cHi : t.cMid;
          px(x0 + c, t.y + r, col);
        }
      }
      // Jagged drooping needle fringe pixels along bottom edge of tier
      for (let fx = Math.floor(20 - t.w / 2) + 2; fx < Math.floor(20 + t.w / 2) - 1; fx += 4) {
        px(fx, t.y + t.h, INK);
        px(fx, t.y + t.h - 1, t.cDeep);
      }
    }
    px(19, 1, INK);
    px(20, 1, INK);
  }).texture;

  // Multi-Toned Layered Painterly Broadleaf Canopy Tree (44x48 — 5 rich leaf tones + leaf dither)
  const makeCanopyTree = (
    cDeep: string,
    cDark: string,
    cMid: string,
    cHi: string,
    cRim: string,
  ) =>
    makePixelTexture(44, 48, (px, rect) => {
      const rng = createSeededRandom(
        cMid.charCodeAt(1) * 97 + cHi.charCodeAt(3) * 31,
      );
      // Weathered bark trunk with forked upper branches & mossy root flare
      rect(18, 25, 8, 21, INK);
      rect(19, 26, 6, 19, '#4c3523');
      rect(19, 26, 3, 19, '#664932');
      rect(23, 26, 2, 19, '#332216');
      // Bark groove details
      px(21, 31, '#2b1c11');
      px(21, 36, '#2b1c11');
      px(20, 41, '#435935'); // moss on base of trunk
      rect(14, 44, 16, 4, INK);
      rect(15, 45, 14, 2, '#4c3523');
      rect(16, 45, 6, 1, '#664932');

      // 6 overlapping irregular foliage crown lobes for lush miniature diorama silhouette
      const puffs = [
        [22, 12, 10],
        [12, 18, 9],
        [32, 18, 9],
        [17, 23, 9],
        [27, 23, 9],
        [22, 18, 11],
      ];
      // Outline pass
      for (const [cx, cy, rad] of puffs) {
        for (let y = -rad - 1; y <= rad + 1; y++) {
          for (let x = -rad - 1; x <= rad + 1; x++) {
            const d = x * x + y * y;
            if (d <= (rad + 0.9) * (rad + 0.9) && d > (rad - 0.6) * (rad - 0.6)) {
              px(cx + x, cy + y, INK);
            }
          }
        }
      }
      // Layered multi-tone painterly leaf fill pass
      for (const [cx, cy, rad] of puffs) {
        for (let y = -rad; y <= rad; y++) {
          for (let x = -rad; x <= rad; x++) {
            const d2 = x * x + y * y;
            if (d2 <= rad * rad) {
              const wx = cx + x;
              const wy = cy + y;
              const light = -y * 0.68 - x * 0.48 + (rng() - 0.5) * 3.2;
              const dither = (wx + wy) % 2 === 0;
              let col = cMid;
              if (light > rad * 0.58) col = dither ? cRim : cHi;
              else if (light > rad * 0.12) col = dither ? cHi : cMid;
              else if (light < -rad * 0.42) col = dither ? cDeep : cDark;
              else if (light < -rad * 0.1) col = dither ? cDark : cMid;
              px(wx, wy, col);
            }
          }
        }
      }
      // Subtle interior leaf shadow pockets for depth between clusters
      for (let i = 0; i < 18; i++) {
        const lx = 10 + Math.floor(rng() * 24);
        const ly = 12 + Math.floor(rng() * 14);
        px(lx, ly, cDeep);
        px(lx + 1, ly - 1, cHi);
      }
    }).texture;

  const oakSprite = makeCanopyTree(
    '#1e2e1e',
    '#2d4429',
    '#425e36',
    '#5c7846',
    '#7c9157',
  );
  // Warm golden-ochre autumn tree & muted dusty-rose orchard tree (painterly, zero neon pink!)
  const autumnSprite = makeCanopyTree(
    '#47281a',
    '#6b3c22',
    '#945a2c',
    '#b87c3b',
    '#cfa157',
  );
  const blossomSprite = makeCanopyTree(
    '#5e3442',
    '#854c5d',
    '#ad6e7d',
    '#c9919d',
    '#dec0c4',
  );

  // Overcast Alpine Snow Pine (40x48 — muted spruce + soft slate-snow drifts)
  const snowPineSprite = makePixelTexture(40, 48, (px, rect) => {
    rect(16, 34, 8, 13, INK);
    rect(17, 35, 6, 11, '#47362b');
    rect(17, 35, 3, 11, '#5e493b');
    const tiers = [
      {y: 26, w: 34, h: 12, cDark: '#233b42', cMid: '#33535c', cSnow: '#c2cfd6', cSnowHi: '#dce6eb'},
      {y: 17, w: 28, h: 12, cDark: '#28434b', cMid: '#3a5e69', cSnow: '#cbd7de', cSnowHi: '#e3ecf0'},
      {y: 9, w: 20, h: 11, cDark: '#2f4d57', cMid: '#436c78', cSnow: '#d2dde3', cSnowHi: '#eaf1f5'},
      {y: 2, w: 12, h: 9, cDark: '#365863', cMid: '#4d7985', cSnow: '#dae4e8', cSnowHi: '#f0f5f7'},
    ];
    for (const t of tiers) {
      for (let r = 0; r < t.h; r++) {
        const span = Math.max(2, Math.round((t.w * (r + 1)) / t.h));
        const x0 = Math.floor(20 - span / 2);
        rect(x0 - 1, t.y + r, span + 2, 1, INK);
        for (let c = 0; c < span; c++) {
          const isSnowCap = r < 4 && (c + r) % 3 !== 0;
          const col = isSnowCap
            ? c < span * 0.45
              ? t.cSnowHi
              : t.cSnow
            : r > t.h - 3
              ? t.cDark
              : t.cMid;
          px(x0 + c, t.y + r, col);
        }
      }
    }
    px(19, 1, INK);
    px(20, 1, INK);
  }).texture;

  // Weathered Coastal Palm (36x46 — rich muted olive fronds & ringed driftwood trunk)
  const palmSprite = makePixelTexture(36, 46, (_px, rect) => {
    for (let i = 0; i < 25; i++) {
      const tx = 15 + Math.round(Math.sin(i * 0.14) * 3);
      rect(tx - 1, 19 + i, 5, 1, INK);
      rect(tx, 19 + i, 3, 1, i % 3 === 0 ? '#694d34' : '#8a6948');
    }
    const fronds = [
      [4, 11, 13, 4],
      [19, 11, 13, 4],
      [7, 6, 11, 4],
      [18, 6, 11, 4],
      [3, 15, 11, 4],
      [22, 15, 11, 4],
      [13, 4, 10, 5],
    ];
    for (const [fx, fy, fw, fh] of fronds) {
      rect(fx - 1, fy - 1, fw + 2, fh + 2, INK);
    }
    for (const [fx, fy, fw, fh] of fronds) {
      rect(fx, fy, fw, fh, '#2f5438');
      rect(fx, fy, fw, Math.max(1, fh - 2), '#4d7348');
      rect(fx + 1, fy, Math.max(2, fw - 4), 1, '#6f8f59');
    }
    rect(15, 17, 3, 3, '#47301e');
    rect(19, 17, 3, 3, '#47301e');
  }).texture;

  // Painterly Craggy Weathered Slate Mountain Peak (52x46)
  const mountainSprite = makePixelTexture(52, 46, (px, rect) => {
    const rng = createSeededRandom(981);
    for (let r = 0; r < 40; r++) {
      const span = Math.max(4, Math.round((48 * (r + 1)) / 40));
      const x0 = Math.floor(26 - span / 2);
      rect(x0 - 1, 4 + r, span + 2, 1, INK);
      const isCap = r < 11 + ((r * 3) % 3);
      const mid = Math.floor(span * 0.44);
      for (let c = 0; c < span; c++) {
        const lit = c < mid;
        const dither = (c + r) % 2 === 0;
        let col = lit
          ? isCap
            ? dither
              ? '#cfd6db'
              : '#b8c1c7'
            : dither
              ? '#6e6d68'
              : '#5c5d5c'
          : isCap
            ? dither
              ? '#8d969e'
              : '#757e87'
            : dither
              ? '#41444a'
              : '#33363b';
        if (rng() < 0.08 && !isCap) col = '#4a4742';
        px(x0 + c, 4 + r, col);
      }
    }
    rect(2, 43, 48, 3, INK);
  }).texture;

  // Layered Multi-Toned Mossy Woodland Shrub (28x22)
  const shrubSprite = makePixelTexture(28, 22, (px, rect) => {
    const lobes = [
      [14, 12, 7],
      [8, 14, 5],
      [20, 14, 5],
      [14, 9, 5],
    ];
    for (const [cx, cy, rad] of lobes) {
      for (let y = -rad - 1; y <= rad + 1; y++) {
        for (let x = -rad - 1; x <= rad + 1; x++) {
          const d = x * x + y * y;
          if (d <= (rad + 0.8) * (rad + 0.8) && d > (rad - 0.5) * (rad - 0.5)) {
            px(cx + x, cy + y, INK);
          }
        }
      }
    }
    for (const [cx, cy, rad] of lobes) {
      for (let y = -rad; y <= rad; y++) {
        for (let x = -rad; x <= rad; x++) {
          if (x * x + y * y <= rad * rad) {
            const wx = cx + x;
            const wy = cy + y;
            const dither = (wx + wy) % 2 === 0;
            const col =
              y < -rad * 0.25 && x < rad * 0.2
                ? dither
                  ? '#7c8f56'
                  : '#5e7845'
                : y > rad * 0.35
                  ? dither
                    ? '#233321'
                    : '#31452b'
                  : dither
                    ? '#466139'
                    : '#395230';
            px(wx, wy, col);
          }
        }
      }
    }
    // Tiny muted wild berries / meadow blossoms
    px(9, 13, '#d4b45c');
    px(18, 11, '#c48378');
    px(14, 15, '#dfd4b4');
  }).texture;

  // Weathered Mossy Slate Boulder (26x22)
  const boulderSprite = makePixelTexture(26, 22, (px, rect) => {
    rect(3, 8, 20, 12, INK);
    rect(6, 4, 14, 15, INK);
    rect(4, 9, 18, 10, '#5a5c5c');
    rect(7, 5, 12, 12, '#737470');
    rect(7, 5, 7, 4, '#8d8c84');
    rect(4, 16, 18, 3, '#3d3f40');
    // Mossy cap & rock cracks
    rect(8, 5, 5, 2, '#53693f');
    px(13, 6, '#435734');
    px(15, 11, '#3d3f40');
    px(16, 12, '#3d3f40');
  }).texture;

  // Weathered Carved Ruin Pillar (22x38)
  const pillarSprite = makePixelTexture(22, 38, (px, rect) => {
    rect(3, 32, 16, 6, INK);
    rect(4, 33, 14, 4, '#56595c');
    rect(6, 6, 10, 27, INK);
    rect(7, 7, 8, 25, '#6d7070');
    rect(7, 7, 3, 25, '#8a8b87');
    rect(13, 7, 2, 25, '#4b4e52');
    // Cracked weathered capital + creeping moss
    rect(4, 4, 14, 4, INK);
    rect(5, 5, 12, 2, '#8a8b87');
    rect(6, 7, 3, 2, '#495e39');
    px(12, 26, '#495e39');
    // Subtle muted arcane violet rune
    rect(10, 15, 2, 6, '#9c7cc4');
  }).texture;

  const makeMonolith = (glowCore: string, glowOuter: string) =>
    makePixelTexture(24, 42, (px, rect) => {
      // Stepped ancient weathered slate pedestal
      rect(3, 35, 18, 6, INK);
      rect(4, 36, 16, 4, '#474c52');
      rect(4, 36, 16, 1, '#71787d');
      // Tapered carved stone obelisk body
      rect(6, 7, 12, 29, INK);
      rect(7, 8, 10, 27, '#343940');
      rect(7, 8, 4, 27, '#585f66');
      rect(14, 8, 3, 27, '#22262b');
      // Pointed pyramidion cap
      rect(8, 4, 8, 4, INK);
      rect(9, 5, 6, 3, '#585f66');
      rect(10, 2, 4, 3, INK);
      rect(11, 3, 2, 2, glowCore);
      // Glowing vertical rune glyphs down the face
      rect(10, 11, 4, 20, glowOuter);
      rect(11, 12, 2, 3, glowCore);
      rect(9, 16, 6, 2, glowCore);
      rect(11, 19, 2, 4, glowCore);
      rect(9, 24, 6, 2, glowCore);
      rect(11, 27, 2, 3, glowCore);
      px(11, 13, '#ffffff');
      px(12, 20, '#ffffff');
      px(11, 28, '#ffffff');
    }).texture;

  const monolithSprite = makeMonolith('#67c7e8', '#144459');
  const monolithReadSprite = makeMonolith('#ebd065', '#184a36');

  cachedWorldAssets = {
    grassTex,
    grassBump,
    cobbleTex,
    cobbleBump,
    roadTex,
    roadBump,
    roadFillTex,
    roadFillBump,
    roadVergeTex,
    ruinsFloorTex,
    ruinsBump,
    ridgeFloorTex,
    ridgeBump,
    citadelFloorTex,
    citadelBump,
    lakeWaterTex,
    oceanWaterTex,
    beachSandTex,
    frostFloorTex,
    atollFloorTex,
    dungeonMossTex,
    dungeonMossBump,
    dungeonCryptTex,
    dungeonCryptBump,
    dungeonCalderaTex,
    dungeonCalderaBump,
    plasterWallTex,
    plasterWallBump,
    stoneWallTex,
    stoneWallBump,
    roofTileTex,
    roofTileBump,
    cliffWallTex,
    cliffWallBump,
    timberTex,
    timberBump,
    pineSprite,
    snowPineSprite,
    palmSprite,
    mountainSprite,
    oakSprite,
    blossomSprite,
    autumnSprite,
    shrubSprite,
    boulderSprite,
    pillarSprite,
    monolithSprite,
    monolithReadSprite,
  };
  return cachedWorldAssets;
}

/**
 * Crisp 16-bit pixel-art hero portrait badge rendered directly from the hero's pixel sprite.
 */
export function PixelHeroPortrait({
  classId,
  skinColor = '#f6d2b5',
  tunicColor,
  pantsColor = '#1e293b',
  weaponId = null,
  armorId = null,
  promoted = false,
  size = 28,
}: {
  classId: HeroClassId;
  skinColor?: string;
  tunicColor: string;
  pantsColor?: string;
  weaponId?: string | null;
  armorId?: string | null;
  promoted?: boolean;
  size?: number;
}) {
  const sprites = getHeroPixelSprites(
    classId,
    skinColor,
    tunicColor,
    pantsColor,
    weaponId,
    armorId,
    promoted,
  );

  return (
    <div
      className={`shrink-0 rounded-none border overflow-hidden flex items-center justify-center ${
        promoted
          ? 'border-[#fde047] bg-[#2a1f47] shadow-[0_0_6px_rgba(253,224,71,0.55)]'
          : 'border-[#e8bc54] bg-[#161b33]'
      }`}
      style={{width: size, height: size}}>
      <img
        src={sprites.portraitUrl}
        alt={classId}
        className="w-full h-full object-contain"
        style={{imageRendering: 'pixelated'}}
      />
    </div>
  );
}

/**
 * Crisp 16-bit pixel-art NPC portrait for Dialogue, Inn, Armory & Apothecary windows.
 */
export function PixelNpcPortrait({
  skinColor = '#f6d2b5',
  clothesColor = '#2563eb',
  pantsColor = '#1e293b',
  role = 'mayor',
  size = 44,
}: {
  skinColor?: string;
  clothesColor?: string;
  pantsColor?: string;
  role?:
    | 'mayor'
    | 'inn'
    | 'armory'
    | 'apothecary'
    | 'guard'
    | 'guild_master'
    | 'villager';
  size?: number;
}) {
  const sprites = getNpcPixelSprites(skinColor, clothesColor, pantsColor, role);
  return (
    <div
      className="shrink-0 rounded-none border border-[#e8bc54] bg-[#161b33] overflow-hidden flex items-center justify-center"
      style={{width: size, height: size}}>
      <img
        src={sprites.portraitUrl}
        alt={role}
        className="w-full h-full object-contain"
        style={{imageRendering: 'pixelated'}}
      />
    </div>
  );
}

/**
 * Crisp 16-bit pixel-art Monster portrait for the Bestiary & Target menus.
 */
export function PixelMonsterPortrait({
  archetype,
  primaryColor,
  accentColor,
  size = 38,
}: {
  archetype: EnemyArchetype;
  primaryColor: string;
  accentColor: string;
  size?: number;
}) {
  const sprites = getMonsterPixelSprites(archetype, primaryColor, accentColor);
  return (
    <div
      className="shrink-0 rounded-none border border-[#5a6696] bg-[#13172b] overflow-hidden flex items-center justify-center"
      style={{width: size, height: size}}>
      <img
        src={sprites.portraitUrl}
        alt={archetype}
        className="w-full h-full object-contain"
        style={{imageRendering: 'pixelated'}}
      />
    </div>
  );
}

/**
 * Crisp 10x10 pixel-art elemental weakness/affinity icon for compact enemy plates & skill info.
 */
export function ElementPixelIcon({
  element,
  size = 10,
}: {
  element: ElementType;
  size?: number;
}) {
  if (element === 'fire') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        aria-label="Fire"
        className="shrink-0">
        <rect x="3" y="0" width="2" height="2" fill="#fde047" />
        <rect x="2" y="2" width="4" height="2" fill="#fb923c" />
        <rect x="1" y="4" width="6" height="3" fill="#ef4444" />
        <rect x="2" y="7" width="4" height="1" fill="#b91c1c" />
        <rect x="3" y="4" width="2" height="2" fill="#fef08a" />
      </svg>
    );
  }
  if (element === 'ice') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        aria-label="Ice"
        className="shrink-0">
        <rect x="3" y="0" width="2" height="8" fill="#38bdf8" />
        <rect x="0" y="3" width="8" height="2" fill="#38bdf8" />
        <rect x="1" y="1" width="2" height="2" fill="#bae6fd" />
        <rect x="5" y="1" width="2" height="2" fill="#bae6fd" />
        <rect x="1" y="5" width="2" height="2" fill="#0284c7" />
        <rect x="5" y="5" width="2" height="2" fill="#0284c7" />
        <rect x="3" y="3" width="2" height="2" fill="#ffffff" />
      </svg>
    );
  }
  if (element === 'holy') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        aria-label="Holy"
        className="shrink-0">
        <rect x="3" y="0" width="2" height="8" fill="#fde047" />
        <rect x="0" y="3" width="8" height="2" fill="#fde047" />
        <rect x="2" y="2" width="4" height="4" fill="#fef08a" />
        <rect x="3" y="3" width="2" height="2" fill="#ffffff" />
      </svg>
    );
  }
  if (element === 'poison') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        aria-label="Poison"
        className="shrink-0">
        <rect x="3" y="0" width="2" height="2" fill="#a3e635" />
        <rect x="2" y="2" width="4" height="2" fill="#84cc16" />
        <rect x="1" y="4" width="6" height="3" fill="#4d7c0f" />
        <rect x="2" y="7" width="4" height="1" fill="#365314" />
        <rect x="2" y="4" width="2" height="2" fill="#d9f99d" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-label="Steel"
      className="shrink-0">
      <rect x="5" y="0" width="3" height="2" fill="#ffffff" />
      <rect x="3" y="2" width="3" height="2" fill="#e2e8f0" />
      <rect x="1" y="4" width="3" height="2" fill="#94a3b8" />
      <rect x="0" y="5" width="3" height="3" fill="#f59e0b" />
    </svg>
  );
}

/**
 * Tiny 10x10 pixel-art shield emblem for compact enemy overhead plates & target bar.
 */
export function PixelShieldIcon({
  broken = false,
  size = 10,
}: {
  broken?: boolean;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="1" y="0" width="6" height="5" fill={broken ? '#ef4444' : '#38bdf8'} />
      <rect x="2" y="5" width="4" height="2" fill={broken ? '#b91c1c' : '#0284c7'} />
      <rect x="3" y="7" width="2" height="1" fill={broken ? '#7f1d1d' : '#0369a1'} />
      {broken ? (
        <>
          <rect x="3" y="1" width="1" height="2" fill="#0b0e1d" />
          <rect x="4" y="3" width="1" height="2" fill="#0b0e1d" />
          <rect x="3" y="5" width="1" height="1" fill="#0b0e1d" />
        </>
      ) : (
        <rect x="2" y="1" width="2" height="2" fill="#e0f2fe" />
      )}
    </svg>
  );
}

/**
 * Classic 16-bit SNES RPG white gloved pointing-hand cursor (pointing right).
 */
export function PixelHandCursor({
  size = 15,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const height = Math.round((size * 10) / 14);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 14 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 rpg-cursor-bob ${className}`}>
      {/* Dark pixel outline */}
      <rect x="4" y="0" width="4" height="1" fill="#070b1f" />
      <rect x="3" y="1" width="6" height="1" fill="#070b1f" />
      <rect x="1" y="2" width="12" height="1" fill="#070b1f" />
      <rect x="0" y="3" width="14" height="3" fill="#070b1f" />
      <rect x="1" y="6" width="10" height="2" fill="#070b1f" />
      <rect x="2" y="8" width="8" height="1" fill="#070b1f" />
      <rect x="3" y="9" width="5" height="1" fill="#070b1f" />
      {/* White gloved hand body */}
      <rect x="4" y="1" width="4" height="1" fill="#ffffff" />
      <rect x="2" y="2" width="6" height="1" fill="#ffffff" />
      <rect x="1" y="3" width="12" height="2" fill="#ffffff" />
      <rect x="2" y="5" width="8" height="2" fill="#f1f5f9" />
      <rect x="3" y="7" width="6" height="1" fill="#cbd5e1" />
      <rect x="4" y="8" width="4" height="1" fill="#cbd5e1" />
      {/* Subtle finger crease & glove cuff pixels */}
      <rect x="8" y="5" width="2" height="1" fill="#94a3b8" />
      <rect x="1" y="3" width="1" height="2" fill="#cbd5e1" />
    </svg>
  );
}

/**
 * Crisp 16-bit pixel-art Sailing Ship icon for the Realm Map & HUD prompts.
 */
export function PixelShipIcon({size = 16}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-label="Sailing Ship"
      className="shrink-0">
      <rect x="5" y="1" width="1" height="8" fill="#070b1f" />
      <rect x="6" y="1" width="3" height="2" fill="#ef4444" />
      <rect x="3" y="3" width="6" height="4" fill="#ffffff" />
      <rect x="3" y="4" width="6" height="1" fill="#2563eb" />
      <rect x="5" y="4" width="2" height="1" fill="#fde047" />
      <rect x="1" y="7" width="10" height="3" fill="#070b1f" />
      <rect x="2" y="8" width="8" height="2" fill="#92400e" />
      <rect x="9" y="7" width="2" height="1" fill="#f5c451" />
      <rect x="1" y="10" width="10" height="1" fill="#7dd3fc" />
    </svg>
  );
}

/**
 * Crisp 16-bit pixel-art Airship icon for the Realm Map & HUD prompts.
 */
export function PixelAirshipIcon({size = 16}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-label="Airship"
      className="shrink-0">
      <rect x="2" y="1" width="8" height="1" fill="#fde047" />
      <rect x="5" y="2" width="2" height="2" fill="#f5c451" />
      <rect x="2" y="3" width="8" height="3" fill="#2563eb" />
      <rect x="3" y="4" width="6" height="1" fill="#ffffff" />
      <rect x="1" y="6" width="10" height="4" fill="#070b1f" />
      <rect x="2" y="7" width="8" height="2" fill="#b91c1c" />
      <rect x="2" y="7" width="8" height="1" fill="#f5c451" />
      <rect x="0" y="7" width="2" height="2" fill="#7dd3fc" />
      <rect x="10" y="7" width="2" height="2" fill="#fde047" />
    </svg>
  );
}

/**
 * Crisp 16-bit pixel-art equipped weapon sprites for hero battle swing animations.
 * Reflects the hero's actual equipped weapon (or class starter weapon) with NearestFilter clarity.
 */
const weaponSpriteCache = new Map<
  string,
  {
    texture: THREE.CanvasTexture;
    isRanged: boolean;
    isStaff: boolean;
    isDagger: boolean;
    isHolyBlade: boolean;
  }
>();

export function getEquippedWeaponSprite(
  classId: HeroClassId,
  weaponId: string | null = null,
  promoted = false,
): {
  texture: THREE.CanvasTexture;
  isRanged: boolean;
  isStaff: boolean;
  isDagger: boolean;
  isHolyBlade: boolean;
} {
  const key = `v2|${classId}|${weaponId ?? ''}|${promoted ? 'P' : 'B'}`;
  const cached = weaponSpriteCache.get(key);
  if (cached) return cached;

  const isBow =
    weaponId === 'ashwood_bow' ||
    weaponId === 'ult_frostwind_bow' ||
    (!weaponId && classId === 'ranger');
  const isStaff =
    weaponId === 'oak_staff' ||
    weaponId === 'mireglass_wand' ||
    weaponId === 'star_scepter' ||
    weaponId === 'aether_archstaff' ||
    weaponId === 'coral_scepter' ||
    weaponId === 'ult_astral_staff' ||
    (!weaponId && (classId === 'mage' || classId === 'cleric'));
  const isDagger =
    weaponId === 'briar_dirks' ||
    weaponId === 'silver_fang' ||
    weaponId === 'ult_eclipse_blades' ||
    (!weaponId && classId === 'rogue');
  const isHolyBlade = classId === 'paladin' && !isBow && !isStaff && !isDagger;

  // Distinct pixel palette based on exact equipped weapon!
  let bladeHi = '#ffffff';
  let bladeMid = '#cbd5e1';
  let bladeDark = '#64748b';
  let hiltCol = '#f5c451';
  let gemCol = '#38bdf8';

  if (weaponId === 'ult_excalibur') {
    bladeHi = '#ffffff';
    bladeMid = '#fef08a';
    bladeDark = '#f59e0b';
    hiltCol = '#38bdf8';
    gemCol = '#ffffff';
  } else if (weaponId === 'frostbrand_blade') {
    bladeHi = '#f0f9ff';
    bladeMid = '#38bdf8';
    bladeDark = '#0284c7';
    hiltCol = '#e2e8f0';
    gemCol = '#bae6fd';
  } else if (weaponId === 'dragonbane_blade') {
    bladeHi = '#fef08a';
    bladeMid = '#fb923c';
    bladeDark = '#dc2626';
    hiltCol = '#f5c451';
    gemCol = '#fde047';
  } else if (weaponId === 'ult_eclipse_blades') {
    bladeHi = '#f5d0fe';
    bladeMid = '#c084fc';
    bladeDark = '#581c87';
    hiltCol = '#f5c451';
    gemCol = '#f472b6';
  } else if (weaponId === 'silver_fang') {
    bladeHi = '#ffffff';
    bladeMid = '#7dd3fc';
    bladeDark = '#0369a1';
    hiltCol = '#f5c451';
  } else if (weaponId === 'iron_blade') {
    bladeHi = '#ffffff';
    bladeMid = '#e2e8f0';
    bladeDark = '#64748b';
    hiltCol = '#d97706';
  } else if (weaponId === 'ult_astral_staff') {
    bladeHi = '#ffffff';
    bladeMid = '#fde047';
    bladeDark = '#b45309';
    gemCol = '#c084fc';
  } else if (weaponId === 'coral_scepter') {
    bladeHi = '#ccfbf1';
    bladeMid = '#2dd4bf';
    bladeDark = '#0f766e';
    gemCol = '#f472b6';
  } else if (weaponId === 'star_scepter') {
    bladeHi = '#e0e7ff';
    bladeMid = '#818cf8';
    bladeDark = '#4338ca';
    gemCol = '#f0abfc';
  } else if (weaponId === 'briar_dirks') {
    bladeHi = '#e0f2fe';
    bladeMid = '#6ee7b7';
    bladeDark = '#065f46';
    hiltCol = '#b0723b';
  } else if (weaponId === 'mireglass_wand') {
    bladeHi = '#e0f2fe';
    bladeMid = '#38bdf8';
    bladeDark = '#0369a1';
    gemCol = '#bae6fd';
  } else if (weaponId === 'aether_archstaff') {
    bladeHi = '#ffffff';
    bladeMid = '#c084fc';
    bladeDark = '#581c87';
    gemCol = '#fde047';
  } else if (weaponId === 'oak_staff') {
    bladeHi = '#b0723b';
    bladeMid = '#7c4a21';
    bladeDark = '#45240e';
    gemCol = '#4ade80';
  } else if (weaponId === 'ult_frostwind_bow') {
    bladeHi = '#e0f2fe';
    bladeMid = '#38bdf8';
    bladeDark = '#0369a1';
    gemCol = '#fde047';
  } else if (weaponId === 'ashwood_bow') {
    bladeHi = '#d4a373';
    bladeMid = '#92400e';
    bladeDark = '#451a03';
    gemCol = '#fde047';
  } else if (promoted) {
    // Promoted class signature weapons (Knight, Archmage, High Priest, Assassin, Templar, Marksman)
    if (classId === 'paladin') {
      bladeHi = '#ffffff';
      bladeMid = '#fef08a';
      bladeDark = '#d97706';
      gemCol = '#38bdf8';
    } else if (classId === 'rogue') {
      bladeHi = '#f5d0fe';
      bladeMid = '#e879f9';
      bladeDark = '#6b21a8';
      hiltCol = '#f5c451';
    } else if (classId === 'cleric') {
      bladeHi = '#fef08a';
      bladeMid = '#f5c451';
      bladeDark = '#a16207';
      gemCol = '#ffffff';
    } else if (classId === 'mage') {
      bladeHi = '#fef08a';
      bladeMid = '#f5c451';
      bladeDark = '#92400e';
      gemCol = '#38bdf8';
    } else if (classId === 'ranger') {
      bladeHi = '#fef08a';
      bladeMid = '#10b981';
      bladeDark = '#065f46';
      gemCol = '#38bdf8';
    } else {
      // Knight broadsword
      bladeHi = '#ffffff';
      bladeMid = '#e0f2fe';
      bladeDark = '#38bdf8';
      hiltCol = '#f5c451';
      gemCol = '#fde047';
    }
  }

  const {texture} = makeCharacterPixelTexture(20, 20, (px, rect) => {
    if (isBow) {
      // Crisp 16-bit curved bow held vertically with glowing drawn arrow
      rect(6, 2, 4, 2, INK);
      rect(8, 4, 4, 3, INK);
      rect(10, 7, 3, 6, INK);
      rect(8, 13, 4, 3, INK);
      rect(6, 16, 4, 2, INK);
      rect(7, 3, 2, 1, bladeHi);
      rect(9, 4, 2, 3, bladeMid);
      rect(11, 7, 1, 6, bladeMid);
      rect(9, 13, 2, 3, bladeDark);
      rect(7, 16, 2, 1, bladeDark);
      // Bowstring
      rect(6, 4, 1, 12, '#f8fafc');
      // Nocked luminous arrow pointing right
      rect(3, 9, 14, 2, INK);
      rect(4, 9, 11, 1, '#fef08a');
      rect(14, 8, 4, 4, INK);
      rect(15, 9, 2, 2, gemCol);
      px(17, 9, '#ffffff');
    } else if (isStaff) {
      // Diagonal ornate mage/cleric staff pointing up-right
      for (let i = 0; i < 11; i++) {
        const sx = 3 + i;
        const sy = 16 - i;
        rect(sx - 1, sy - 1, 3, 3, INK);
        px(sx, sy, i % 2 === 0 ? bladeMid : bladeDark);
        px(sx, sy - 1, bladeHi);
      }
      // Glowing crystal / sun-orb staff head (top-right)
      rect(12, 2, 6, 6, INK);
      rect(13, 3, 4, 4, gemCol);
      rect(13, 3, 2, 2, '#ffffff');
      px(12, 2, '#fde047');
      px(17, 7, '#fde047');
    } else if (isDagger) {
      // Razor-sharp curved rogue dagger / twinblade
      rect(3, 14, 4, 4, INK);
      rect(4, 15, 2, 2, '#7c4a21');
      rect(5, 11, 5, 5, INK);
      rect(6, 12, 3, 3, hiltCol);
      for (let i = 0; i < 8; i++) {
        const bx = 8 + i;
        const by = 12 - i;
        rect(bx - 1, by - 1, 3, 3, INK);
        px(bx, by, bladeMid);
        px(bx - 1, by, bladeHi);
      }
      px(15, 4, '#ffffff');
    } else {
      // Heroic 16-bit broadsword / claymore / Excalibur diagonal blade
      // Pommel & grip (bottom-left)
      rect(2, 15, 4, 4, INK);
      rect(3, 16, 2, 2, '#7c4a21');
      // Crossguard
      rect(4, 10, 3, 7, INK);
      rect(4, 13, 7, 3, INK);
      rect(5, 11, 2, 5, hiltCol);
      rect(5, 14, 5, 1, '#fef08a');
      // Wide gleaming diagonal sword blade pointing up-right
      for (let i = 0; i < 11; i++) {
        const bx = 7 + i;
        const by = 12 - i;
        rect(bx - 1, by - 1, 4, 4, INK);
      }
      for (let i = 0; i < 10; i++) {
        const bx = 7 + i;
        const by = 12 - i;
        px(bx, by - 1, bladeHi);
        px(bx, by, bladeMid);
        px(bx + 1, by, bladeDark);
        px(bx + 1, by + 1, bladeDark);
      }
      px(17, 2, '#ffffff');
      px(16, 2, bladeHi);
      // Gem in hilt
      px(6, 13, gemCol);
    }
  });

  const entry = {
    texture,
    isRanged: isBow,
    isStaff,
    isDagger,
    isHolyBlade,
  };
  weaponSpriteCache.set(key, entry);
  return entry;
}

/**
 * Distinct 16-bit pixel-art combat spell & impact VFX sprites (NearestFilter, zero mipmaps).
 */
export interface BattleVfxPixelAssets {
  fireA: THREE.CanvasTexture;
  fireB: THREE.CanvasTexture;
  iceShard: THREE.CanvasTexture;
  holyPillar: THREE.CanvasTexture;
  poisonBubble: THREE.CanvasTexture;
  healSparkle: THREE.CanvasTexture;
  slashArc: THREE.CanvasTexture;
  buffSpark: THREE.CanvasTexture;
  arrowStreak: THREE.CanvasTexture;
}

let cachedBattleVfxAssets: BattleVfxPixelAssets | null = null;

export function getBattleVfxSprites(): BattleVfxPixelAssets {
  if (cachedBattleVfxAssets) return cachedBattleVfxAssets;

  // 1. Fiery Burst (2-frame flickering 16-bit pixel flames)
  const makeFire = (phase: 0 | 1) =>
    makePixelTexture(24, 24, (px, rect) => {
      const sh = phase === 1 ? 1 : -1;
      // Outer crimson tongues
      rect(6, 8, 12, 13, '#b91c1c');
      rect(4, 11, 16, 9, '#dc2626');
      rect(9 + sh, 3, 6, 7, '#ef4444');
      rect(5 - sh, 6, 4, 6, '#ef4444');
      rect(15 + sh, 5, 4, 7, '#ef4444');
      // Bright orange core flames
      rect(7, 9, 10, 10, '#f97316');
      rect(10 + sh, 5, 4, 6, '#fb923c');
      rect(6, 13, 12, 6, '#fb923c');
      // Blazing yellow-white center
      rect(9, 12, 6, 6, '#fde047');
      rect(10, 14, 4, 3, '#ffffff');
      // Flying pixel embers
      px(3, 5 + phase, '#fde047');
      px(20, 7 - phase, '#fb923c');
      px(11 - sh, 1, '#fef08a');
      px(18, 3 + phase, '#fde047');
    }).texture;

  // 2. Falling Crystal Ice Shard
  const iceShard = makePixelTexture(16, 26, (px, rect) => {
    // Tapered razor crystal icicle pointing downward
    rect(7, 1, 2, 3, '#0369a1');
    rect(6, 3, 4, 5, '#0284c7');
    rect(4, 7, 8, 9, '#0284c7');
    rect(5, 8, 6, 8, '#38bdf8');
    rect(6, 4, 2, 13, '#e0f2fe');
    rect(6, 9, 2, 5, '#ffffff');
    rect(5, 16, 6, 4, '#38bdf8');
    rect(6, 19, 4, 3, '#7dd3fc');
    rect(7, 22, 2, 3, '#ffffff');
    // Frost diamond sparkles flanking the shard
    px(2, 10, '#ffffff');
    px(13, 13, '#bae6fd');
    px(3, 18, '#7dd3fc');
  }).texture;

  // 3. Towering Golden Holy Light Pillar
  const holyPillar = makePixelTexture(20, 40, (px, rect) => {
    // Outer translucent golden aura bands
    rect(3, 0, 14, 40, 'rgba(250, 204, 21, 0.35)');
    rect(5, 0, 10, 40, 'rgba(253, 224, 71, 0.72)');
    rect(7, 0, 6, 40, '#fef08a');
    rect(9, 0, 2, 40, '#ffffff');
    // Pixel cross-star radiance glints inside pillar
    rect(2, 10, 16, 2, '#fef08a');
    rect(1, 22, 18, 2, '#ffffff');
    rect(3, 32, 14, 2, '#fde047');
    // Ascending holy diamond motes
    px(2, 5, '#ffffff');
    px(17, 15, '#ffffff');
    px(2, 28, '#fef08a');
    px(17, 36, '#ffffff');
  }).texture;

  // 4. Bubbling Purple Poison Cloud
  const poisonBubble = makePixelTexture(24, 24, (px, rect) => {
    // Layered dark violet / purple pixel miasma puffs
    rect(5, 9, 14, 11, '#3b0764');
    rect(3, 12, 18, 8, '#581c87');
    rect(7, 6, 10, 12, '#6b21a8');
    rect(6, 10, 12, 8, '#9333ea');
    // Bubbling toxic spheres with bright lilac/acid highlights
    rect(5, 13, 5, 5, '#7e22ce');
    rect(6, 14, 2, 2, '#e879f9');
    rect(12, 9, 6, 6, '#a855f7');
    rect(13, 10, 2, 2, '#f5d0fe');
    rect(15, 15, 4, 4, '#7e22ce');
    px(16, 16, '#d9f99d');
    // Rising small venom bubbles
    rect(8, 3, 3, 3, '#a855f7');
    px(9, 4, '#f5d0fe');
    rect(16, 4, 3, 3, '#9333ea');
    px(17, 5, '#d9f99d');
    px(4, 8, '#e879f9');
  }).texture;

  // 5. Shimmering Green Heal Sparkle & Pixel Cross
  const healSparkle = makePixelTexture(18, 18, (px, rect) => {
    // Glowing emerald 4-point pixel star
    rect(8, 1, 2, 16, '#22c55e');
    rect(1, 8, 16, 2, '#22c55e');
    rect(7, 3, 4, 12, '#4ade80');
    rect(3, 7, 12, 4, '#4ade80');
    rect(6, 6, 6, 6, '#bbf7d0');
    rect(8, 7, 2, 4, '#ffffff');
    rect(7, 8, 4, 2, '#ffffff');
    // Satellite tiny green pixel pluses
    px(3, 3, '#86efac');
    px(14, 4, '#ffffff');
    px(4, 14, '#ffffff');
    px(14, 14, '#86efac');
  }).texture;

  // 6. Crisp 16-bit Diagonal Slash Crescent Arc
  const slashArc = makePixelTexture(24, 24, (_px, rect) => {
    for (let i = 0; i < 18; i++) {
      const x = 3 + i;
      const y = 3 + Math.round(i * 0.85 + Math.sin((i / 17) * Math.PI) * -4.5);
      rect(x, y, 3, 3, '#ffffff');
      rect(x - 1, y + 2, 2, 2, '#bae6fd');
      if (i > 3 && i < 15) {
        rect(x + 1, y - 1, 2, 2, '#fef08a');
      }
    }
  }).texture;

  // 7. Upward Golden/Sky Buff Aura Spark
  const buffSpark = makePixelTexture(18, 18, (_px, rect) => {
    // Upward chevron arrow + sparkle
    rect(8, 2, 2, 2, '#ffffff');
    rect(6, 4, 6, 2, '#fde047');
    rect(4, 6, 3, 2, '#f59e0b');
    rect(11, 6, 3, 2, '#f59e0b');
    rect(8, 7, 2, 7, '#fef08a');
    rect(3, 12, 2, 2, '#38bdf8');
    rect(13, 12, 2, 2, '#38bdf8');
  }).texture;

  // 8. Luminous Pixel Arrow Projectile Streak
  const arrowStreak = makePixelTexture(24, 8, (_px, rect) => {
    rect(0, 3, 14, 2, '#38bdf8');
    rect(4, 3, 14, 2, '#fde047');
    rect(16, 2, 6, 4, '#ffffff');
    rect(21, 3, 3, 2, '#fde047');
    rect(1, 1, 4, 2, '#f8fafc');
    rect(1, 5, 4, 2, '#f8fafc');
  }).texture;

  cachedBattleVfxAssets = {
    fireA: makeFire(0),
    fireB: makeFire(1),
    iceShard,
    holyPillar,
    poisonBubble,
    healSparkle,
    slashArc,
    buffSpark,
    arrowStreak,
  };
  return cachedBattleVfxAssets;
}

// ============================================================================
// COMBAT STATE PIXEL OVERLAYS (Strict NearestFilter, Zero Mipmaps)
// Raised Guard Shield · Aegis Holy Shield · Low-HP Sweat Drop
// Broken Cracked-Shield Overlay · Stunned Dizzy Pixel Stars
// ============================================================================

export interface CombatStateOverlayAssets {
  guardShield: THREE.CanvasTexture;
  aegisShield: THREE.CanvasTexture;
  sweatDrop: THREE.CanvasTexture;
  crackedShield: THREE.CanvasTexture;
  dizzyStarsA: THREE.CanvasTexture;
  dizzyStarsB: THREE.CanvasTexture;
}

let cachedCombatStateOverlays: CombatStateOverlayAssets | null = null;

export function getCombatStateOverlays(): CombatStateOverlayAssets {
  if (cachedCombatStateOverlays) return cachedCombatStateOverlays;

  const makeShield = (
    rimHi: string,
    rimMid: string,
    rimDark: string,
    fieldHi: string,
    fieldMid: string,
    fieldDark: string,
    crossCol: string,
  ) =>
    makeCharacterPixelTexture(18, 20, (px, rect) => {
      // Ornate 16-bit kite shield silhouette with tinted dark outline & 3-tone shading
      rect(2, 1, 14, 11, INK);
      rect(3, 12, 12, 3, INK);
      rect(5, 15, 8, 2, INK);
      rect(7, 17, 4, 2, INK);
      // Beveled metallic rim
      rect(3, 2, 12, 10, rimMid);
      rect(4, 12, 10, 2, rimMid);
      rect(6, 14, 6, 2, rimDark);
      rect(8, 16, 2, 2, rimDark);
      rect(3, 2, 12, 1, rimHi);
      rect(3, 2, 1, 9, rimHi);
      // Inner heraldic field (3-tone shaded)
      rect(4, 3, 10, 8, fieldMid);
      rect(4, 3, 5, 4, fieldHi);
      rect(9, 7, 5, 4, fieldDark);
      rect(5, 11, 8, 2, fieldDark);
      rect(7, 13, 4, 2, fieldDark);
      // Center emblem cross & specular glints
      rect(8, 4, 2, 9, crossCol);
      rect(5, 6, 8, 2, crossCol);
      px(8, 6, '#ffffff');
      px(4, 3, '#ffffff');
      px(5, 4, '#ffffff');
    }).texture;

  const guardShield = makeShield(
    '#f8fafc',
    '#cbd5e1',
    '#64748b',
    '#60a5fa',
    '#2563eb',
    '#1e3a8a',
    '#fef08a',
  );

  const aegisShield = makeShield(
    '#ffffff',
    '#fde047',
    '#b45309',
    '#93c5fd',
    '#3b82f6',
    '#1d4ed8',
    '#ffffff',
  );

  // Crisp tiny 16-bit cyan sweat-drop pixel beside a kneeling/panting low-HP hero
  const sweatDrop = makeCharacterPixelTexture(8, 10, (px, rect) => {
    rect(3, 1, 2, 2, INK);
    rect(2, 3, 4, 3, INK);
    rect(1, 5, 6, 3, INK);
    rect(2, 8, 4, 1, INK);
    rect(3, 2, 2, 2, '#bae6fd');
    rect(2, 4, 4, 3, '#38bdf8');
    rect(3, 7, 2, 1, '#0284c7');
    px(2, 5, '#ffffff');
    px(3, 4, '#e0f2fe');
  }).texture;

  // Cracked / shattered 16-bit shield overlay displayed on BROKEN enemies
  const crackedShield = makePixelTexture(24, 24, (px, rect) => {
    // Left fractured half (shifted slightly left-up)
    rect(2, 3, 9, 10, '#070b1f');
    rect(3, 13, 7, 4, '#070b1f');
    rect(5, 17, 5, 3, '#070b1f');
    rect(3, 4, 7, 9, '#ef4444');
    rect(3, 4, 4, 5, '#fca5a5');
    rect(4, 13, 5, 3, '#b91c1c');
    rect(6, 16, 3, 3, '#991b1b');
    rect(3, 4, 7, 1, '#fde047');

    // Right fractured half (shifted slightly right-down to show dramatic split!)
    rect(13, 5, 9, 10, '#070b1f');
    rect(13, 15, 7, 4, '#070b1f');
    rect(13, 19, 5, 3, '#070b1f');
    rect(14, 6, 7, 9, '#dc2626');
    rect(14, 6, 3, 4, '#f87171');
    rect(14, 15, 5, 3, '#991b1b');
    rect(14, 18, 3, 3, '#7f1d1d');
    rect(14, 6, 7, 1, '#f59e0b');

    // Jagged glowing amber-white lightning fracture zig-zag right down the split!
    rect(10, 2, 2, 3, '#fef08a');
    rect(11, 5, 2, 3, '#ffffff');
    rect(10, 8, 2, 3, '#fde047');
    rect(12, 11, 2, 3, '#ffffff');
    rect(10, 14, 2, 3, '#fde047');
    rect(11, 17, 2, 4, '#fb923c');

    // Flying broken pixel shield splinters around the crack
    rect(0, 8, 2, 2, '#fca5a5');
    px(1, 8, '#ffffff');
    rect(22, 11, 2, 2, '#f87171');
    px(22, 11, '#fde047');
    rect(18, 1, 2, 2, '#fde047');
    rect(4, 21, 2, 2, '#fb923c');
  }).texture;

  // 2-frame orbiting golden dizzy/stunned pixel stars floating above BROKEN enemies
  const makeDizzyStars = (phase: 0 | 1) =>
    makePixelTexture(30, 12, (px, rect) => {
      const drawStar = (cx: number, cy: number, col: string, hi: string) => {
        rect(cx - 1, cy - 2, 3, 5, '#070b1f');
        rect(cx - 2, cy - 1, 5, 3, '#070b1f');
        rect(cx, cy - 2, 1, 5, col);
        rect(cx - 2, cy, 5, 1, col);
        px(cx, cy, hi);
      };
      // Faint dotted stun orbit trail
      for (let x = 4; x <= 25; x += 4) {
        const oy = 6 + Math.round(Math.sin((x / 26) * Math.PI * 2 + phase * Math.PI) * 2);
        px(x, oy, 'rgba(254, 240, 138, 0.72)');
      }
      if (phase === 0) {
        drawStar(5, 6, '#fde047', '#ffffff');
        drawStar(15, 3, '#fb923c', '#fef08a');
        drawStar(25, 7, '#fde047', '#ffffff');
      } else {
        drawStar(9, 8, '#fb923c', '#fef08a');
        drawStar(19, 4, '#fde047', '#ffffff');
        drawStar(26, 5, '#38bdf8', '#ffffff');
      }
    }).texture;

  cachedCombatStateOverlays = {
    guardShield,
    aegisShield,
    sweatDrop,
    crackedShield,
    dizzyStarsA: makeDizzyStars(0),
    dizzyStarsB: makeDizzyStars(1),
  };
  return cachedCombatStateOverlays;
}

// ============================================================================
// FLOATING 16-BIT TOWN BUILDING SIGNIFIER ICONS (Strict NearestFilter, 20x20)
// Sword (Armory) · Potion (Apothecary) · Foaming Mug (Inn) · Scroll (Bounty Board)
// ============================================================================

export type BuildingSignKind = 'sword' | 'potion' | 'inn' | 'scroll';

export interface BuildingSignAssets {
  sword: THREE.CanvasTexture;
  potion: THREE.CanvasTexture;
  inn: THREE.CanvasTexture;
  scroll: THREE.CanvasTexture;
}

let cachedBuildingSigns: BuildingSignAssets | null = null;

export function getBuildingSignSprites(): BuildingSignAssets {
  if (cachedBuildingSigns) return cachedBuildingSigns;

  const makeMedallion = (
    bgTop: string,
    bgBot: string,
    rimCol: string,
    drawIcon: (
      px: (x: number, y: number, color: string) => void,
      rect: (x: number, y: number, rw: number, rh: number, color: string) => void,
    ) => void,
  ) =>
    makePixelTexture(20, 20, (px, rect) => {
      // Crisp dark pixel shield/plaque outer outline
      rect(3, 1, 14, 17, '#060a1f');
      rect(2, 2, 16, 15, '#060a1f');
      rect(1, 3, 18, 13, '#060a1f');
      // Small downward pointer tip so signifiers cleanly point to the landmark below
      rect(8, 18, 4, 1, '#060a1f');
      rect(9, 19, 2, 1, '#060a1f');
      // Gilded / bright pixel frame
      rect(3, 2, 14, 15, rimCol);
      rect(2, 3, 16, 13, rimCol);
      rect(9, 17, 2, 2, rimCol);
      rect(4, 2, 12, 1, '#fef08a');
      // Inner plaque background (2-tone retro shading)
      rect(3, 3, 14, 13, bgBot);
      rect(3, 3, 14, 6, bgTop);
      // Corner rivets
      px(3, 3, '#fef08a');
      px(16, 3, '#fef08a');
      px(3, 15, '#b45309');
      px(16, 15, '#b45309');
      drawIcon(px, rect);
    }).texture;

  // 1. SWORD (Iron Anvil Armory & Frontier Smiths)
  const sword = makeMedallion('#7f1d1d', '#450a0a', '#f5c451', (px, rect) => {
    // Pommel & leather grip (bottom-left)
    rect(4, 12, 3, 3, '#060a1f');
    rect(5, 13, 1, 1, '#fde047');
    px(6, 12, '#7c4a21');
    // Golden crossguard
    rect(5, 9, 6, 3, '#060a1f');
    rect(6, 9, 2, 4, '#060a1f');
    rect(6, 10, 4, 1, '#f5c451');
    rect(7, 9, 1, 3, '#fef08a');
    // Gleaming diagonal steel broadsword blade pointing up-right
    for (let i = 0; i < 7; i++) {
      const bx = 8 + i;
      const by = 10 - i;
      rect(bx - 1, by - 1, 3, 3, '#060a1f');
    }
    for (let i = 0; i < 6; i++) {
      const bx = 8 + i;
      const by = 10 - i;
      px(bx, by, '#e2e8f0');
      px(bx, by - 1, '#ffffff');
      px(bx + 1, by, '#94a3b8');
    }
    px(14, 4, '#ffffff');
    px(13, 4, '#ffffff');
  });

  // 2. POTION (Moonleaf Apothecary & Frontier Alchemists)
  const potion = makeMedallion('#14532d', '#052e16', '#4ade80', (px, rect) => {
    // Cork stopper & narrow glass neck
    rect(8, 3, 4, 3, '#060a1f');
    rect(9, 4, 2, 1, '#d97706');
    rect(7, 5, 6, 2, '#060a1f');
    rect(8, 5, 4, 1, '#e0f2fe');
    // Bulbous glass flask filled with glowing ruby-crimson potion
    rect(6, 7, 8, 8, '#060a1f');
    rect(5, 8, 10, 6, '#060a1f');
    rect(7, 7, 6, 7, '#dc2626');
    rect(6, 8, 8, 5, '#ef4444');
    rect(6, 11, 8, 2, '#b91c1c');
    // Liquid meniscus & crisp specular glass gleam
    rect(7, 8, 6, 1, '#fca5a5');
    rect(7, 9, 2, 3, '#ffffff');
    px(8, 9, '#fef08a');
    px(12, 10, '#fda4af');
  });

  // 3. FOAMING GOLDEN MUG (Golden Flagon Inn & Frontier Inns)
  const inn = makeMedallion('#92400e', '#451a03', '#fde047', (px, rect) => {
    // Curved mug handle (right side)
    rect(12, 7, 4, 7, '#060a1f');
    rect(13, 8, 2, 5, '#f5c451');
    rect(12, 9, 2, 3, '#451a03');
    // Sturdy golden-oak tankard body
    rect(5, 6, 8, 9, '#060a1f');
    rect(6, 7, 6, 7, '#d97706');
    rect(6, 7, 2, 7, '#f59e0b');
    rect(10, 7, 2, 7, '#92400e');
    // Gleaming iron tankard bands
    rect(6, 9, 6, 1, '#fef08a');
    rect(6, 12, 6, 1, '#fde047');
    // Overflowing white tavern foam crown atop the flagon!
    rect(5, 4, 8, 4, '#060a1f');
    rect(6, 5, 6, 2, '#ffffff');
    rect(7, 4, 4, 1, '#ffffff');
    px(6, 7, '#f1f5f9');
    px(9, 7, '#f1f5f9');
    px(11, 7, '#e2e8f0');
  });

  // 4. PARCHMENT SCROLL (Guild Bounty Board & Frontier Notice Boards)
  const scroll = makeMedallion('#1d3c99', '#09164a', '#fde047', (px, rect) => {
    // Top & bottom wooden scroll rollers
    rect(4, 4, 12, 3, '#060a1f');
    rect(5, 5, 10, 1, '#b45309');
    px(5, 5, '#fde047');
    px(14, 5, '#fde047');
    rect(4, 13, 12, 3, '#060a1f');
    rect(5, 14, 10, 1, '#b45309');
    px(5, 14, '#fde047');
    px(14, 14, '#fde047');
    // Unrolled cream parchment body
    rect(5, 6, 10, 8, '#060a1f');
    rect(6, 6, 8, 8, '#fef3c7');
    rect(6, 6, 8, 1, '#ffffff');
    rect(6, 13, 8, 1, '#d6c39c');
    // Inked bounty quest lines + crimson wax seal
    rect(7, 8, 5, 1, '#475569');
    rect(7, 10, 4, 1, '#475569');
    rect(11, 10, 3, 3, '#dc2626');
    px(12, 11, '#fca5a5');
  });

  cachedBuildingSigns = {sword, potion, inn, scroll};
  return cachedBuildingSigns;
}

/**
 * Crisp 16-bit SNES pixel-art Alderbrook Guild crest & banner emblem for the Start Screen.
 */
export function PixelGuildCrest({size = 44}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_3px_0_rgba(5,9,30,0.9)]">
      {/* Crossed silver pixel broadswords behind crest */}
      <rect x="1" y="1" width="3" height="2" fill="#070b1f" />
      <rect x="2" y="2" width="2" height="2" fill="#ffffff" />
      <rect x="4" y="4" width="2" height="2" fill="#e2e8f0" />
      <rect x="6" y="6" width="2" height="2" fill="#cbd5e1" />
      <rect x="20" y="1" width="3" height="2" fill="#070b1f" />
      <rect x="20" y="2" width="2" height="2" fill="#ffffff" />
      <rect x="18" y="4" width="2" height="2" fill="#e2e8f0" />
      <rect x="16" y="6" width="2" height="2" fill="#cbd5e1" />
      {/* Sword hilts sticking out at bottom */}
      <rect x="2" y="18" width="4" height="2" fill="#f5c451" />
      <rect x="1" y="20" width="3" height="2" fill="#92400e" />
      <rect x="18" y="18" width="4" height="2" fill="#f5c451" />
      <rect x="20" y="20" width="3" height="2" fill="#92400e" />
      {/* Golden pixel crown atop shield */}
      <rect x="7" y="1" width="2" height="3" fill="#070b1f" />
      <rect x="11" y="0" width="2" height="4" fill="#070b1f" />
      <rect x="15" y="1" width="2" height="3" fill="#070b1f" />
      <rect x="6" y="3" width="12" height="3" fill="#070b1f" />
      <rect x="7" y="2" width="2" height="2" fill="#fde047" />
      <rect x="11" y="1" width="2" height="3" fill="#fef08a" />
      <rect x="15" y="2" width="2" height="2" fill="#fde047" />
      <rect x="7" y="4" width="10" height="2" fill="#f5c451" />
      <rect x="11" y="4" width="2" height="1" fill="#ef4444" />
      {/* Shield outer dark outline */}
      <rect x="4" y="6" width="16" height="11" fill="#070b1f" />
      <rect x="5" y="17" width="14" height="3" fill="#070b1f" />
      <rect x="7" y="20" width="10" height="2" fill="#070b1f" />
      <rect x="9" y="22" width="6" height="2" fill="#070b1f" />
      {/* Golden beveled shield trim */}
      <rect x="5" y="7" width="14" height="10" fill="#f5c451" />
      <rect x="6" y="17" width="12" height="2" fill="#f5c451" />
      <rect x="8" y="19" width="8" height="2" fill="#d97706" />
      <rect x="10" y="21" width="4" height="2" fill="#d97706" />
      <rect x="5" y="7" width="14" height="1" fill="#fef08a" />
      {/* Royal-blue inner heraldic field */}
      <rect x="6" y="8" width="12" height="9" fill="#1d4ed8" />
      <rect x="7" y="17" width="10" height="2" fill="#1e3a8a" />
      <rect x="9" y="19" width="6" height="2" fill="#172554" />
      {/* Quadrant crimson accent + pixel 4-star emblem */}
      <rect x="12" y="8" width="6" height="5" fill="#b91c1c" />
      <rect x="6" y="13" width="6" height="4" fill="#1e40af" />
      {/* Center luminous 4-point guild star */}
      <rect x="11" y="9" width="2" height="8" fill="#fef08a" />
      <rect x="8" y="12" width="8" height="2" fill="#fef08a" />
      <rect x="10" y="11" width="4" height="4" fill="#fde047" />
      <rect x="11" y="12" width="2" height="2" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit golden Victory Crown icon earned by defeating the Obsidian Overlord
 * and persisted onto the player's save file for post-game exploration.
 */
export function PixelVictoryCrownIcon({size = 16}: {size?: number}) {
  const height = Math.round((size * 11) / 14);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 14 11"
      shapeRendering="crispEdges"
      aria-label="Victory Crown"
      className="shrink-0 drop-shadow-[0_1px_0_rgba(5,9,30,0.9)]">
      {/* Dark pixel outline */}
      <rect x="1" y="1" width="2" height="3" fill="#070b1f" />
      <rect x="6" y="0" width="2" height="4" fill="#070b1f" />
      <rect x="11" y="1" width="2" height="3" fill="#070b1f" />
      <rect x="0" y="3" width="14" height="7" fill="#070b1f" />
      <rect x="1" y="10" width="12" height="1" fill="#070b1f" />
      {/* Gleaming gold crown points & band */}
      <rect x="1" y="2" width="2" height="2" fill="#fde047" />
      <rect x="6" y="1" width="2" height="3" fill="#fef08a" />
      <rect x="11" y="2" width="2" height="2" fill="#fde047" />
      <rect x="1" y="4" width="12" height="5" fill="#f5c451" />
      <rect x="1" y="4" width="12" height="1" fill="#fef08a" />
      <rect x="1" y="8" width="12" height="1" fill="#b45309" />
      {/* Royal crimson & sapphire jewels */}
      <rect x="3" y="6" width="2" height="2" fill="#38bdf8" />
      <rect x="6" y="5" width="2" height="3" fill="#ef4444" />
      <rect x="6" y="5" width="1" height="1" fill="#ffffff" />
      <rect x="9" y="6" width="2" height="2" fill="#38bdf8" />
    </svg>
  );
}

/**
 * Crisp 16-bit golden coin icon for the Tactical Top HUD Bar and Inspector header.
 */
export function PixelCoinIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_0_rgba(5,9,30,0.9)]">
      <rect x="3" y="0" width="4" height="1" fill="#060a1f" />
      <rect x="1" y="1" width="8" height="8" fill="#060a1f" />
      <rect x="0" y="3" width="10" height="4" fill="#060a1f" />
      <rect x="3" y="9" width="4" height="1" fill="#060a1f" />
      <rect x="3" y="1" width="4" height="8" fill="#f5c451" />
      <rect x="1" y="3" width="8" height="4" fill="#f5c451" />
      <rect x="2" y="2" width="6" height="6" fill="#fde047" />
      <rect x="2" y="2" width="4" height="2" fill="#fef08a" />
      <rect x="4" y="3" width="2" height="4" fill="#b45309" />
      <rect x="4" y="3" width="1" height="3" fill="#ffffff" />
      <rect x="6" y="6" width="2" height="2" fill="#d97706" />
    </svg>
  );
}

/**
 * Crisp 16-bit location beacon / diamond compass pin for the Top HUD location pill.
 */
export function PixelCompassPinIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_0_rgba(5,9,30,0.9)]">
      <rect x="3" y="0" width="4" height="1" fill="#060a1f" />
      <rect x="1" y="1" width="8" height="5" fill="#060a1f" />
      <rect x="2" y="6" width="6" height="2" fill="#060a1f" />
      <rect x="3" y="8" width="4" height="1" fill="#060a1f" />
      <rect x="4" y="9" width="2" height="1" fill="#060a1f" />
      <rect x="3" y="1" width="4" height="5" fill="#fde047" />
      <rect x="2" y="2" width="6" height="4" fill="#f5c451" />
      <rect x="3" y="6" width="4" height="2" fill="#d97706" />
      <rect x="4" y="8" width="2" height="1" fill="#b45309" />
      <rect x="4" y="2" width="2" height="2" fill="#1d4ed8" />
      <rect x="4" y="2" width="1" height="1" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit tri-fold parchment Realm Map icon shared by the Top HUD and World Map modal.
 */
export function PixelMapIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="0" y="1" width="12" height="10" fill="#060a1f" />
      <rect x="1" y="2" width="3" height="8" fill="#fef3c7" />
      <rect x="4" y="3" width="4" height="7" fill="#e6cfa0" />
      <rect x="8" y="2" width="3" height="8" fill="#fef3c7" />
      <rect x="4" y="2" width="1" height="8" fill="#b45309" />
      <rect x="7" y="2" width="1" height="8" fill="#b45309" />
      <rect x="2" y="4" width="2" height="3" fill="#22c55e" />
      <rect x="5" y="4" width="2" height="2" fill="#38bdf8" />
      <rect x="8" y="6" width="2" height="2" fill="#22c55e" />
      <rect x="5" y="6" width="2" height="2" fill="#ef4444" />
      <rect x="5" y="5" width="2" height="1" fill="#fde047" />
    </svg>
  );
}

/**
 * Crisp 16-bit pixel menu bars icon for the Top HUD Menu trigger.
 */
export function PixelMenuBarsIcon({size = 12}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="0" y="1" width="10" height="2" fill="#060a1f" />
      <rect x="1" y="1" width="8" height="1" fill="#fde047" />
      <rect x="0" y="4" width="10" height="2" fill="#060a1f" />
      <rect x="1" y="4" width="8" height="1" fill="#ffffff" />
      <rect x="0" y="7" width="10" height="2" fill="#060a1f" />
      <rect x="1" y="7" width="8" height="1" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit pixel shrine crystal icon for World Progress & Stats cards.
 */
export function PixelShrineIcon({size = 14}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="5" y="0" width="2" height="1" fill="#060a1f" />
      <rect x="3" y="1" width="6" height="8" fill="#060a1f" />
      <rect x="2" y="9" width="8" height="3" fill="#060a1f" />
      <rect x="5" y="1" width="2" height="2" fill="#fef08a" />
      <rect x="4" y="2" width="4" height="6" fill="#38bdf8" />
      <rect x="4" y="2" width="2" height="4" fill="#bae6fd" />
      <rect x="6" y="4" width="2" height="4" fill="#0284c7" />
      <rect x="3" y="9" width="6" height="2" fill="#cbd5e1" />
      <rect x="3" y="9" width="6" height="1" fill="#fde047" />
    </svg>
  );
}

/**
 * Crisp 16-bit bounty scroll & star emblem for Active Bounty HUD and Inspector cards.
 */
export function PixelBountyStarIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_0_rgba(5,9,30,0.9)]">
      <rect x="4" y="0" width="2" height="10" fill="#060a1f" />
      <rect x="0" y="4" width="10" height="2" fill="#060a1f" />
      <rect x="2" y="2" width="6" height="6" fill="#060a1f" />
      <rect x="4" y="1" width="2" height="8" fill="#fde047" />
      <rect x="1" y="4" width="8" height="2" fill="#fde047" />
      <rect x="3" y="3" width="4" height="4" fill="#fef08a" />
      <rect x="4" y="4" width="2" height="2" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit weapon slot icon (WPN) for the High-Contrast Guild Ledger.
 */
export function PixelWeaponSlotIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="6" y="0" width="4" height="4" fill="#060a1f" />
      <rect x="4" y="2" width="4" height="4" fill="#060a1f" />
      <rect x="2" y="4" width="4" height="4" fill="#060a1f" />
      <rect x="0" y="6" width="4" height="4" fill="#060a1f" />
      <rect x="7" y="1" width="2" height="2" fill="#ffffff" />
      <rect x="5" y="3" width="2" height="2" fill="#e2e8f0" />
      <rect x="3" y="5" width="2" height="2" fill="#cbd5e1" />
      <rect x="2" y="4" width="1" height="3" fill="#fde047" />
      <rect x="3" y="7" width="3" height="1" fill="#fde047" />
      <rect x="1" y="7" width="2" height="2" fill="#b45309" />
    </svg>
  );
}

/**
 * Crisp 16-bit armor slot icon (ARM) for the High-Contrast Guild Ledger.
 */
export function PixelArmorSlotIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="1" y="0" width="8" height="9" fill="#060a1f" />
      <rect x="2" y="1" width="2" height="2" fill="#bae6fd" />
      <rect x="6" y="1" width="2" height="2" fill="#7dd3fc" />
      <rect x="2" y="3" width="6" height="5" fill="#38bdf8" />
      <rect x="3" y="3" width="4" height="2" fill="#e0f2fe" />
      <rect x="4" y="5" width="2" height="3" fill="#0284c7" />
      <rect x="2" y="7" width="6" height="1" fill="#fde047" />
    </svg>
  );
}

/**
 * Crisp 16-bit relic slot icon (RLC) for the High-Contrast Guild Ledger.
 */
export function PixelRelicSlotIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="3" y="0" width="4" height="2" fill="#060a1f" />
      <rect x="2" y="2" width="6" height="6" fill="#060a1f" />
      <rect x="3" y="8" width="4" height="2" fill="#060a1f" />
      <rect x="4" y="1" width="2" height="1" fill="#fde047" />
      <rect x="3" y="3" width="4" height="4" fill="#34d399" />
      <rect x="3" y="3" width="2" height="2" fill="#d1fae5" />
      <rect x="5" y="5" width="2" height="2" fill="#059669" />
      <rect x="4" y="8" width="2" height="1" fill="#fde047" />
    </svg>
  );
}

/**
 * Crisp 16-bit healing heart-plus emblem for the HEAL ALL action button.
 */
export function PixelHealHeartIcon({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="1" y="1" width="3" height="2" fill="#060a1f" />
      <rect x="6" y="1" width="3" height="2" fill="#060a1f" />
      <rect x="0" y="2" width="10" height="4" fill="#060a1f" />
      <rect x="1" y="6" width="8" height="2" fill="#060a1f" />
      <rect x="3" y="8" width="4" height="2" fill="#060a1f" />
      <rect x="2" y="2" width="2" height="2" fill="#4ade80" />
      <rect x="6" y="2" width="2" height="2" fill="#4ade80" />
      <rect x="1" y="3" width="8" height="3" fill="#22c55e" />
      <rect x="2" y="6" width="6" height="1" fill="#16a34a" />
      <rect x="4" y="7" width="2" height="2" fill="#15803d" />
      <rect x="4" y="3" width="2" height="4" fill="#ffffff" />
      <rect x="3" y="4" width="4" height="2" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit treasure chest icon for the Realm Map header counter.
 */
export function PixelChestIcon({size = 12}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="0" y="1" width="10" height="8" fill="#060a1f" />
      <rect x="1" y="2" width="8" height="2" fill="#d97706" />
      <rect x="1" y="2" width="8" height="1" fill="#f59e0b" />
      <rect x="1" y="4" width="8" height="1" fill="#fde047" />
      <rect x="1" y="5" width="8" height="3" fill="#92400e" />
      <rect x="4" y="4" width="2" height="2" fill="#fef08a" />
      <rect x="4" y="5" width="2" height="1" fill="#b45309" />
    </svg>
  );
}

/**
 * Crisp 16-bit glowing Lore Monolith tablet icon for the Realm Map header counter.
 */
export function PixelLoreIcon({size = 12}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="2" y="0" width="6" height="10" fill="#060a1f" />
      <rect x="1" y="8" width="8" height="2" fill="#060a1f" />
      <rect x="3" y="1" width="4" height="7" fill="#475569" />
      <rect x="3" y="1" width="2" height="7" fill="#64748b" />
      <rect x="4" y="2" width="2" height="5" fill="#38bdf8" />
      <rect x="4" y="3" width="1" height="3" fill="#e0f2fe" />
      <rect x="2" y="8" width="6" height="1" fill="#94a3b8" />
    </svg>
  );
}

/**
 * Crisp 16-bit crackling campfire icon for Realm Map camp fast-travel buttons.
 */
export function PixelCampfireIcon({size = 12}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="4" y="0" width="2" height="2" fill="#fde047" />
      <rect x="3" y="2" width="4" height="2" fill="#fb923c" />
      <rect x="2" y="4" width="6" height="3" fill="#ef4444" />
      <rect x="4" y="4" width="2" height="2" fill="#fef08a" />
      <rect x="1" y="7" width="8" height="2" fill="#7c4a21" />
      <rect x="2" y="8" width="6" height="1" fill="#45240e" />
    </svg>
  );
}

/**
 * Crisp 16-bit Auto-Battle crossed-spark icon for the Battle Turn Order strip.
 */
export function PixelAutoBattleIcon({size = 11}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="2" y="1" width="6" height="2" fill="#060a1f" />
      <rect x="1" y="2" width="2" height="5" fill="#060a1f" />
      <rect x="7" y="3" width="2" height="5" fill="#060a1f" />
      <rect x="2" y="7" width="6" height="2" fill="#060a1f" />
      <rect x="3" y="1" width="4" height="1" fill="#fde047" />
      <rect x="6" y="1" width="2" height="2" fill="#fef08a" />
      <rect x="2" y="2" width="1" height="4" fill="#38bdf8" />
      <rect x="7" y="4" width="1" height="4" fill="#38bdf8" />
      <rect x="3" y="8" width="4" height="1" fill="#fde047" />
      <rect x="2" y="7" width="2" height="2" fill="#fef08a" />
    </svg>
  );
}

/**
 * Crisp 16-bit fast-forward double chevron icon for Battle Speed (1x / 2x) toggle.
 */
export function PixelSpeedIcon({size = 11}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="0" y="1" width="4" height="8" fill="#060a1f" />
      <rect x="5" y="1" width="4" height="8" fill="#060a1f" />
      <rect x="1" y="2" width="1" height="6" fill="#fde047" />
      <rect x="2" y="3" width="1" height="4" fill="#fde047" />
      <rect x="3" y="4" width="1" height="2" fill="#fef08a" />
      <rect x="6" y="2" width="1" height="6" fill="#fde047" />
      <rect x="7" y="3" width="1" height="4" fill="#fde047" />
      <rect x="8" y="4" width="1" height="2" fill="#fef08a" />
    </svg>
  );
}

/**
 * Crisp 16-bit arcane spell star icon for the Battle Skills command.
 */
export function PixelSkillCmdIcon({size = 11}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="4" y="0" width="2" height="10" fill="#060a1f" />
      <rect x="0" y="4" width="10" height="2" fill="#060a1f" />
      <rect x="2" y="2" width="6" height="6" fill="#060a1f" />
      <rect x="4" y="1" width="2" height="8" fill="#38bdf8" />
      <rect x="1" y="4" width="8" height="2" fill="#38bdf8" />
      <rect x="3" y="3" width="4" height="4" fill="#bae6fd" />
      <rect x="4" y="4" width="2" height="2" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp 16-bit apothecary potion flask icon for the Battle Items command.
 */
export function PixelBagCmdIcon({size = 11}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="3" y="0" width="4" height="3" fill="#060a1f" />
      <rect x="2" y="3" width="6" height="6" fill="#060a1f" />
      <rect x="3" y="9" width="4" height="1" fill="#060a1f" />
      <rect x="4" y="1" width="2" height="1" fill="#f5c451" />
      <rect x="4" y="2" width="2" height="1" fill="#e2e8f0" />
      <rect x="3" y="4" width="4" height="4" fill="#22c55e" />
      <rect x="3" y="4" width="2" height="2" fill="#86efac" />
      <rect x="4" y="8" width="2" height="1" fill="#16a34a" />
    </svg>
  );
}






