// tslint:disable
/* eslint-disable */
import * as THREE from 'three';
import type {EnemyArchetype} from './types';

// ============================================================================
// 64x64 MONSTER SPRITE SHEET ATLAS (`sprite-sheet-64x64.png` + Individual Variants)
// Grid: 10 columns x 4 rows of crisp 64x64 pixel-art monster frames (640x256)
//   Row 0 = Moss / Poison     (Olive-green & toxic lime accents)
//   Row 1 = Cinder / Crimson  (Terracotta, obsidian-black & fiery red-orange)
//   Row 2 = Frost / Abyssal   (Midnight slate-blue & icy cyan glow)
//   Row 3 = Pale / Void       (Silver-lavender / obsidian & glowing magenta-violet)
// Strict NearestFilter, imageSmoothingEnabled = false, generateMipmaps = false,
// anisotropy = 1, transparent background with zero edge bleeding.
// ============================================================================

export const MONSTER_SHEET_SPEC = {
  cols: 10,
  rows: 4,
  cellSize: 64,
  atlasWidth: 640,
  atlasHeight: 256,
} as const;

export interface MonsterSheetRef {
  col: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  row: 0 | 1 | 2 | 3;
  assetName: string;
}

/**
 * Canonical mapping from each sheet-backed EnemyArchetype to its exact (col, row)
 * 64x64 cell inside `sprite-sheet-64x64.png` and corresponding individual asset name.
 */
export const MONSTER_SHEET_MAP: Partial<Record<EnemyArchetype, MonsterSheetRef>> = {
  // Col 0: Wyrms (Sand / Rot / Rime / Void)
  briar_wyrm: {col: 0, row: 0, assetName: 'sprite-sheet-64x64.png[0,0]'},
  cinder_wyrm: {col: 0, row: 1, assetName: 'sprite-sheet-64x64.png[0,1]'},
  frost_wyrm: {col: 0, row: 2, assetName: 'sprite-sheet-64x64.png[0,2]'},

  // Col 1: Boneworms (boneworm-green / black / blue / white)
  boneworm_green: {col: 1, row: 0, assetName: 'boneworm-green.png'},
  boneworm_black: {col: 1, row: 1, assetName: 'boneworm-black.png'},
  boneworm_blue: {col: 1, row: 2, assetName: 'boneworm-blue.png'},
  boneworm_white: {col: 1, row: 3, assetName: 'boneworm-white.png'},

  // Col 2: Dire-Rats (Plague / Cinder / Dusk / Ghost)
  plague_rat: {col: 2, row: 0, assetName: 'sprite-sheet-64x64.png[2,0]'},
  cinder_rat: {col: 2, row: 1, assetName: 'sprite-sheet-64x64.png[2,1]'},
  crypt_rat: {col: 2, row: 2, assetName: 'sprite-sheet-64x64.png[2,2]'},

  // Col 3: Scorpions (Venom / Obsidian / Frost / Void)
  venom_scorpion: {col: 3, row: 0, assetName: 'sprite-sheet-64x64.png[3,0]'},
  obsidian_scorpion: {col: 3, row: 1, assetName: 'sprite-sheet-64x64.png[3,1]'},
  void_scorpion: {col: 3, row: 3, assetName: 'sprite-sheet-64x64.png[3,3]'},

  // Col 4: Widow / Rune Spiders
  moss_spider: {col: 4, row: 0, assetName: 'sprite-sheet-64x64.png[4,0]'},
  cinder_spider: {col: 4, row: 1, assetName: 'sprite-sheet-64x64.png[4,1]'},
  frost_spider: {col: 4, row: 2, assetName: 'sprite-sheet-64x64.png[4,2]'},
  void_spider: {col: 4, row: 3, assetName: 'sprite-sheet-64x64.png[4,3]'},

  // Col 5: Dire Wolves / Hounds (including upgraded `wolf` -> Thornwood Timberwolf)
  wolf: {col: 5, row: 0, assetName: 'sprite-sheet-64x64.png[5,0]'},
  shadow_wolf: {col: 5, row: 1, assetName: 'sprite-sheet-64x64.png[5,1]'},
  frost_wolf: {col: 5, row: 3, assetName: 'sprite-sheet-64x64.png[5,3]'},

  // Col 6: Three-Headed Cerberus (cerberus-green / red / black / white)
  cerberus_green: {col: 6, row: 0, assetName: 'cerberus-green.png'},
  cerberus_red: {col: 6, row: 1, assetName: 'cerberus-red.png'},
  cerberus_black: {col: 6, row: 2, assetName: 'cerberus-black.png'},
  cerberus_white: {col: 6, row: 3, assetName: 'cerberus-white.png'},

  // Col 7: Classic Gelatinous Slimes (including upgraded `slime` -> Verdant Slime)
  slime: {col: 7, row: 0, assetName: 'sprite-sheet-64x64.png[7,0]'},
  cinder_slime: {col: 7, row: 1, assetName: 'sprite-sheet-64x64.png[7,1]'},
  frost_slime: {col: 7, row: 2, assetName: 'sprite-sheet-64x64.png[7,2]'},

  // Col 8: Towering Ooze Fiends (`ooze-black.png` & Mire/Magma variants)
  mire_ooze: {col: 8, row: 0, assetName: 'sprite-sheet-64x64.png[8,0]'},
  magma_ooze: {col: 8, row: 1, assetName: 'sprite-sheet-64x64.png[8,1]'},
  ooze_black: {col: 8, row: 3, assetName: 'ooze-black.png'},

  // Col 9: Banshee / Wraith Skulls
  mire_wraith: {col: 9, row: 0, assetName: 'sprite-sheet-64x64.png[9,0]'},
  cinder_wraith: {col: 9, row: 1, assetName: 'sprite-sheet-64x64.png[9,1]'},
  frost_wraith: {col: 9, row: 2, assetName: 'sprite-sheet-64x64.png[9,2]'},
  void_wraith: {col: 9, row: 3, assetName: 'sprite-sheet-64x64.png[9,3]'},
};

interface CellPalette {
  ink: string;
  bodyDeep: string;
  bodyDark: string;
  bodyMid: string;
  bodyHi: string;
  accentDark: string;
  accentMid: string;
  accentHi: string;
  bone: string;
  boneDark: string;
  white: string;
  eye: string;
}

// Per-column, per-row faithful palettes matching `sprite-sheet-64x64.png` & individual PNGs
function getSheetCellPalette(col: number, row: 0 | 1 | 2 | 3): CellPalette {
  const ink = '#14111f';
  const bone = '#eceff4';
  const boneDark = '#94a3b8';
  const white = '#ffffff';

  // Col 0: Wyrms
  if (col === 0) {
    const wyrmRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#4a4e26', bodyDark: '#6b7034', bodyMid: '#8f944a', bodyHi: '#b8bd68', accentDark: '#9e8c28', accentMid: '#e6d35c', accentHi: '#fff6a8', bone, boneDark, white, eye: '#fde047'},
      1: {ink, bodyDeep: '#4f2822', bodyDark: '#7a3d33', bodyMid: '#a65749', bodyHi: '#cc7a68', accentDark: '#c2410c', accentMid: '#f97316', accentHi: '#fed7aa', bone, boneDark, white, eye: '#fb923c'},
      2: {ink, bodyDeep: '#282d40', bodyDark: '#3d455e', bodyMid: '#596485', bodyHi: '#818fb3', accentDark: '#0369a1', accentMid: '#38bdf8', accentHi: '#e0f2fe', bone, boneDark, white, eye: '#38bdf8'},
      3: {ink, bodyDeep: '#5b5670', bodyDark: '#827c9c', bodyMid: '#b0abc9', bodyHi: '#dcd9ed', accentDark: '#a21caf', accentMid: '#ec4899', accentHi: '#fbcfe8', bone, boneDark, white, eye: '#f472b6'},
    };
    return wyrmRows[row];
  }

  // Col 1: Boneworms (`boneworm-green`, `boneworm-black`, `boneworm-blue`, `boneworm-white`)
  if (col === 1) {
    const bwRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#363230', bodyDark: '#524b47', bodyMid: '#736a64', bodyHi: '#968c85', accentDark: '#15803d', accentMid: '#4ade80', accentHi: '#d9f99d', bone, boneDark, white, eye: '#84cc16'},
      1: {ink, bodyDeep: '#1a1b24', bodyDark: '#2c2e3d', bodyMid: '#43475c', bodyHi: '#626882', accentDark: '#991b1b', accentMid: '#ef4444', accentHi: '#fca5a5', bone, boneDark, white, eye: '#ef4444'},
      2: {ink, bodyDeep: '#1e2436', bodyDark: '#303b54', bodyMid: '#48597a', bodyHi: '#6c82ab', accentDark: '#0284c7', accentMid: '#22d3ee', accentHi: '#cffafe', bone, boneDark, white, eye: '#22d3ee'},
      3: {ink, bodyDeep: '#58566b', bodyDark: '#85839e', bodyMid: '#b7b5cf', bodyHi: '#e6e5f5', accentDark: '#a21caf', accentMid: '#e879f9', accentHi: '#f5d0fe', bone, boneDark, white, eye: '#e879f9'},
    };
    return bwRows[row];
  }

  // Col 2: Dire-Rats
  if (col === 2) {
    const ratRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#4a5228', bodyDark: '#6b7539', bodyMid: '#8e994e', bodyHi: '#b4bf6f', accentDark: '#3f6212', accentMid: '#84cc16', accentHi: '#d9f99d', bone, boneDark, white, eye: '#a3e635'},
      1: {ink, bodyDeep: '#3b2416', bodyDark: '#5c3823', bodyMid: '#7d4e32', bodyHi: '#a36b49', accentDark: '#991b1b', accentMid: '#ef4444', accentHi: '#fca5a5', bone, boneDark, white, eye: '#84cc16'},
      2: {ink, bodyDeep: '#1f2330', bodyDark: '#31384a', bodyMid: '#49526b', bodyHi: '#687494', accentDark: '#991b1b', accentMid: '#f43f5e', accentHi: '#fda4af', bone, boneDark, white, eye: '#ef4444'},
      3: {ink, bodyDeep: '#62667d', bodyDark: '#8b90ab', bodyMid: '#bcc1db', bodyHi: '#e6e9fa', accentDark: '#0284c7', accentMid: '#38bdf8', accentHi: '#e0f2fe', bone, boneDark, white, eye: '#38bdf8'},
    };
    return ratRows[row];
  }

  // Col 3: Scorpions
  if (col === 3) {
    const scorpRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#3c4022', bodyDark: '#595e32', bodyMid: '#7c8248', bodyHi: '#a3a865', accentDark: '#3f6212', accentMid: '#84cc16', accentHi: '#d9f99d', bone, boneDark, white, eye: '#a3e635'},
      1: {ink, bodyDeep: '#171921', bodyDark: '#262936', bodyMid: '#3c4052', bodyHi: '#5b6078', accentDark: '#991b1b', accentMid: '#ef4444', accentHi: '#fca5a5', bone, boneDark, white, eye: '#ef4444'},
      2: {ink, bodyDeep: '#26293d', bodyDark: '#3c415e', bodyMid: '#565d85', bodyHi: '#7b83b0', accentDark: '#0284c7', accentMid: '#38bdf8', accentHi: '#bae6fd', bone, boneDark, white, eye: '#38bdf8'},
      3: {ink, bodyDeep: '#5c5a73', bodyDark: '#8582a3', bodyMid: '#b5b2d1', bodyHi: '#e0def5', accentDark: '#a21caf', accentMid: '#e879f9', accentHi: '#f5d0fe', bone, boneDark, white, eye: '#e879f9'},
    };
    return scorpRows[row];
  }

  // Col 4: Widow / Rune Spiders
  if (col === 4) {
    const spRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#1b1d26', bodyDark: '#2c3040', bodyMid: '#434961', bodyHi: '#626a87', accentDark: '#16a34a', accentMid: '#4ade80', accentHi: '#d9f99d', bone, boneDark, white, eye: '#4ade80'},
      1: {ink, bodyDeep: '#1b1922', bodyDark: '#2d2836', bodyMid: '#453e52', bodyHi: '#635b75', accentDark: '#b91c1c', accentMid: '#ef4444', accentHi: '#fca5a5', bone, boneDark, white, eye: '#ef4444'},
      2: {ink, bodyDeep: '#1a2030', bodyDark: '#2c364f', bodyMid: '#445275', bodyHi: '#6678a3', accentDark: '#0284c7', accentMid: '#22d3ee', accentHi: '#cffafe', bone, boneDark, white, eye: '#22d3ee'},
      3: {ink, bodyDeep: '#585770', bodyDark: '#8281a1', bodyMid: '#b5b4d4', bodyHi: '#e4e3f7', accentDark: '#a21caf', accentMid: '#e879f9', accentHi: '#f5d0fe', bone, boneDark, white, eye: '#e879f9'},
    };
    return spRows[row];
  }

  // Col 5: Dire Wolves / Hounds
  if (col === 5) {
    const wfRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#3d4024', bodyDark: '#595e36', bodyMid: '#7b804e', bodyHi: '#9ea36c', accentDark: '#3f6212', accentMid: '#84cc16', accentHi: '#d9f99d', bone: '#f1f5f9', boneDark: '#94a3b8', white, eye: '#a3e635'},
      1: {ink, bodyDeep: '#181b24', bodyDark: '#272c3a', bodyMid: '#3d4457', bodyHi: '#5b647d', accentDark: '#991b1b', accentMid: '#ef4444', accentHi: '#fca5a5', bone: '#f1f5f9', boneDark: '#94a3b8', white, eye: '#ef4444'},
      2: {ink, bodyDeep: '#283045', bodyDark: '#3f4b69', bodyMid: '#5c6c91', bodyHi: '#8395bd', accentDark: '#0284c7', accentMid: '#38bdf8', accentHi: '#bae6fd', bone: '#f1f5f9', boneDark: '#94a3b8', white, eye: '#38bdf8'},
      3: {ink, bodyDeep: '#6a6e8a', bodyDark: '#9499ba', bodyMid: '#c4c9e3', bodyHi: '#eef0fc', accentDark: '#ca8a04', accentMid: '#fde047', accentHi: '#fef9c3', bone: '#ffffff', boneDark: '#cbd5e1', white, eye: '#fde047'},
    };
    return wfRows[row];
  }

  // Col 6: Three-Headed Cerberus (`cerberus-green`, `cerberus-red`, `cerberus-black`, `cerberus-white`)
  if (col === 6) {
    const cerbRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#2e361b', bodyDark: '#48542a', bodyMid: '#68783e', bodyHi: '#8fa358', accentDark: '#4d7c0f', accentMid: '#84cc16', accentHi: '#d9f99d', bone, boneDark, white, eye: '#a3e635'},
      1: {ink, bodyDeep: '#6b1010', bodyDark: '#a61c1c', bodyMid: '#dc2626', bodyHi: '#f97316', accentDark: '#b45309', accentMid: '#facc15', accentHi: '#fef08a', bone, boneDark, white, eye: '#fde047'},
      2: {ink, bodyDeep: '#151824', bodyDark: '#23283b', bodyMid: '#373e57', bodyHi: '#535d80', accentDark: '#991b1b', accentMid: '#ef4444', accentHi: '#fca5a5', bone, boneDark, white, eye: '#ef4444'},
      3: {ink, bodyDeep: '#5c6282', bodyDark: '#878fb5', bodyMid: '#bcc4e6', bodyHi: '#edf0ff', accentDark: '#0284c7', accentMid: '#38bdf8', accentHi: '#e0f2fe', bone, boneDark, white, eye: '#38bdf8'},
    };
    return cerbRows[row];
  }

  // Col 7: Classic Gelatinous Slimes
  if (col === 7) {
    const slRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#14532d', bodyDark: '#16a34a', bodyMid: '#4ade80', bodyHi: '#bef264', accentDark: '#22c55e', accentMid: '#a3e635', accentHi: '#ecfccb', bone, boneDark, white, eye: '#ffffff'},
      1: {ink, bodyDeep: '#7c1d12', bodyDark: '#dc2626', bodyMid: '#f97316', bodyHi: '#facc15', accentDark: '#ea580c', accentMid: '#fde047', accentHi: '#fef9c3', bone, boneDark, white, eye: '#ffffff'},
      2: {ink, bodyDeep: '#0c4a6e', bodyDark: '#0284c7', bodyMid: '#0ea5e9', bodyHi: '#38bdf8', accentDark: '#0369a1', accentMid: '#7dd3fc', accentHi: '#e0f2fe', bone, boneDark, white, eye: '#ffffff'},
      3: {ink, bodyDeep: '#181824', bodyDark: '#2d2d40', bodyMid: '#484861', bodyHi: '#6b6b8a', accentDark: '#3f3f57', accentMid: '#8a8aad', accentHi: '#c8c8e6', bone, boneDark, white, eye: '#e2e8f0'},
    };
    return slRows[row];
  }

  // Col 8: Towering Ooze Fiends (`ooze-black.png` & Mire/Magma/Frost variants)
  if (col === 8) {
    const oozeRows: Record<0 | 1 | 2 | 3, CellPalette> = {
      0: {ink, bodyDeep: '#14532d', bodyDark: '#16a34a', bodyMid: '#4ade80', bodyHi: '#bef264', accentDark: '#365314', accentMid: '#a3e635', accentHi: '#f7fee7', bone, boneDark, white, eye: '#ecfccb'},
      1: {ink, bodyDeep: '#7f1d1d', bodyDark: '#dc2626', bodyMid: '#f97316', bodyHi: '#facc15', accentDark: '#991b1b', accentMid: '#fde047', accentHi: '#fef9c3', bone, boneDark, white, eye: '#fef08a'},
      2: {ink, bodyDeep: '#0c4a6e', bodyDark: '#0284c7', bodyMid: '#0ea5e9', bodyHi: '#38bdf8', accentDark: '#075985', accentMid: '#7dd3fc', accentHi: '#e0f2fe', bone, boneDark, white, eye: '#e0f2fe'},
      3: {ink, bodyDeep: '#14141f', bodyDark: '#242436', bodyMid: '#3a3a52', bodyHi: '#575775', accentDark: '#7e22ce', accentMid: '#d946ef', accentHi: '#f5d0fe', bone, boneDark, white, eye: '#e879f9'},
    };
    return oozeRows[row];
  }

  // Col 9: Banshee / Wraith Skulls
  const wrRows: Record<0 | 1 | 2 | 3, CellPalette> = {
    0: {ink, bodyDeep: '#14532d', bodyDark: '#16a34a', bodyMid: '#4ade80', bodyHi: '#bef264', accentDark: '#15803d', accentMid: '#86efac', accentHi: '#ecfccb', bone: '#f1f5f9', boneDark: '#94a3b8', white, eye: '#84cc16'},
    1: {ink, bodyDeep: '#7f1d1d', bodyDark: '#dc2626', bodyMid: '#f97316', bodyHi: '#fde047', accentDark: '#b91c1c', accentMid: '#fb923c', accentHi: '#fef08a', bone: '#f8fafc', boneDark: '#94a3b8', white, eye: '#fde047'},
    2: {ink, bodyDeep: '#0c4a6e', bodyDark: '#0284c7', bodyMid: '#38bdf8', bodyHi: '#bae6fd', accentDark: '#0369a1', accentMid: '#7dd3fc', accentHi: '#e0f2fe', bone: '#f1f5f9', boneDark: '#94a3b8', white, eye: '#38bdf8'},
    3: {ink, bodyDeep: '#4c1d95', bodyDark: '#7e22ce', bodyMid: '#c026d3', bodyHi: '#f472b6', accentDark: '#6b21a8', accentMid: '#e879f9', accentHi: '#fbcfe8', bone: '#f8fafc', boneDark: '#a78bfa', white, eye: '#e879f9'},
  };
  return wrRows[row];
}

// ============================================================================
// CRISP 32x32 MASTER SILHOUETTES FOR ALL 10 COLUMNS (Scaled 2x -> Exact 64x64)
// Draws directly into a 32x32 logical pixel grid (each pixel = 2x2 on 64x64 cell)
// matching the attached `sprite-sheet-64x64.png` composition, outlines & detail.
// ============================================================================

function drawMonsterCol32(
  col: number,
  row: 0 | 1 | 2 | 3,
  p: CellPalette,
  px: (x: number, y: number, c: string) => void,
  rect: (x: number, y: number, w: number, h: number, c: string) => void,
  bob = 0,
  flare = 0,
): void {
  const k = p.ink;

  // --- COL 0: SAND / ROT / RIME / VOID WYRM ---
  if (col === 0) {
    // Coiled tail on right
    rect(21, 18 + bob, 9, 10, k);
    rect(22, 19 + bob, 7, 8, p.bodyDark);
    rect(23, 20 + bob, 5, 5, p.bodyMid);
    rect(27, 15 + bob, 4, 6, k);
    rect(28, 16 + bob, 2, 4, p.bodyMid);
    px(29, 16 + bob, p.bodyHi);
    // Row 3 Void Wyrm has glowing magenta dorsal crystals on tail
    if (row === 3) {
      rect(24, 15 + bob, 3, 4, k);
      px(25, 16 + bob, p.accentMid);
      px(25, 17 + bob, p.accentHi);
      px(28, 15 + bob, p.accentMid);
    }

    // Thick lower coiled torso
    rect(6, 20, 21, 10, k);
    rect(7, 21, 19, 8, p.bodyMid);
    rect(7, 26, 19, 3, p.bodyDeep);
    rect(8, 21, 15, 2, p.bodyHi);
    // Horizontal segmentation ribs
    rect(8, 23, 16, 1, p.bodyDeep);
    rect(8, 26, 16, 1, p.bodyDeep);

    // Upright arched neck & head dome
    rect(4, 3 + bob, 16, 20, k);
    rect(5, 4 + bob, 14, 18, p.bodyMid);
    rect(7, 4 + bob, 9, 4, p.bodyHi);
    rect(14, 6 + bob, 5, 15, p.bodyDark);
    rect(16, 10 + bob, 3, 11, p.bodyDeep);
    // Neck segment bands
    rect(6, 13 + bob, 12, 1, p.bodyDeep);
    rect(6, 16 + bob, 12, 1, p.bodyDeep);
    rect(6, 19 + bob, 12, 1, p.bodyDeep);

    // Circular toothed maw facing left!
    rect(2, 6 + bob, 9, 9, k);
    rect(3, 7 + bob, 7, 7, p.accentMid);
    rect(4, 8 + bob, 5, 5, k);
    // 4-point tooth ring inside circular mouth
    px(5, 8 + bob, p.white);
    px(7, 8 + bob, p.white);
    px(4, 10 + bob, p.white);
    px(8, 10 + bob, p.white);
    px(5, 12 + bob, p.white);
    px(7, 12 + bob, p.white);
    px(6, 10 + bob, flare > 0 ? p.accentHi : p.accentDark);
    return;
  }

  // --- COL 1: BONEWORM (`boneworm-green/black/blue/white.png`) ---
  if (col === 1) {
    // Swept segmented tail right
    rect(21, 19 + bob, 9, 9, k);
    rect(22, 20 + bob, 7, 7, p.bodyDark);
    rect(23, 21 + bob, 5, 4, p.bodyMid);
    rect(27, 16 + bob, 4, 5, k);
    rect(28, 17 + bob, 2, 3, row === 1 ? p.bone : p.bodyHi);

    // Lower armored segments
    rect(7, 20, 19, 10, k);
    rect(8, 21, 17, 8, p.bodyMid);
    rect(8, 27, 17, 2, p.bodyDeep);
    rect(9, 23, 15, 1, p.bodyDeep);
    rect(9, 26, 15, 1, p.bodyDeep);

    // Tall hooded/armored upper body
    rect(4, 5 + bob, 16, 18, k);
    rect(5, 6 + bob, 14, 16, p.bodyMid);
    rect(7, 6 + bob, 9, 4, p.bodyHi);
    rect(14, 8 + bob, 5, 14, p.bodyDeep);
    rect(6, 14 + bob, 12, 1, p.bodyDeep);
    rect(6, 17 + bob, 12, 1, p.bodyDeep);

    // Curved bony white tusks flaring outward!
    rect(1, 12 + bob, 4, 6, k);
    rect(2, 13 + bob, 2, 4, p.bone);
    px(2, 13 + bob, p.white);
    rect(15, 13 + bob, 5, 6, k);
    rect(16, 14 + bob, 3, 4, p.bone);
    rect(13, 17 + bob, 5, 3, k);
    rect(14, 18 + bob, 3, 1, p.white);

    // Glowing circular maw + dripping ichor waterfall down the front!
    rect(4, 8 + bob, 8, 8, k);
    rect(5, 9 + bob, 6, 6, p.accentMid);
    rect(6, 10 + bob, 4, 4, k);
    px(6, 10 + bob, p.white);
    px(9, 10 + bob, p.white);
    px(6, 13 + bob, p.white);
    px(9, 13 + bob, p.white);
    px(7, 11 + bob, p.accentHi);
    px(8, 12 + bob, p.accentHi);
    // Dripping toxic/blood/frost/void ooze streaming down to ground
    rect(5, 15 + bob, 5, 13 - bob, k);
    rect(6, 15 + bob, 3, 12 - bob, p.accentMid);
    rect(7, 16 + bob, 1, 10 - bob, p.accentHi);
    // Puddle drip at feet
    rect(4, 28, 7, 2, p.accentDark);
    rect(5, 28, 4, 1, p.accentMid);
    return;
  }

  // --- COL 2: DIRE-RAT (Plague / Cinder / Crypt / Ghost) ---
  if (col === 2) {
    // High curled tail arching up-right
    rect(21, 4 + bob, 9, 4, k);
    rect(22, 5 + bob, 7, 2, p.bodyDark);
    rect(27, 6 + bob, 4, 10, k);
    rect(28, 7 + bob, 2, 8, p.bodyMid);
    rect(25, 14 + bob, 5, 4, k);
    rect(26, 15 + bob, 3, 2, p.bodyDark);

    // Rounded furry body
    rect(9, 13 + bob, 18, 11, k);
    rect(10, 14 + bob, 16, 9, p.bodyMid);
    rect(11, 14 + bob, 12, 3, p.bodyHi);
    rect(10, 20 + bob, 16, 3, p.bodyDeep);
    // Plague/ember/frost spot on flank
    rect(21, 19 + bob, 3, 2, p.accentMid);
    px(22, 19 + bob, p.accentHi);

    // Pointed ears & snarling snout left
    rect(8, 10 + bob, 4, 5, k);
    rect(9, 11 + bob, 2, 3, p.bodyHi);
    rect(2, 14 + bob, 9, 9, k);
    rect(3, 15 + bob, 8, 7, p.bodyMid);
    rect(3, 15 + bob, 6, 2, p.bodyHi);
    rect(1, 16 + bob, 3, 4, k);
    rect(2, 17 + bob, 2, 2, p.bodyDark);
    // Glowing piercing eyes
    px(5, 18 + bob, p.eye);
    px(8, 18 + bob, p.eye);
    px(3, 21 + bob, p.white); // fang

    // Four crouched clawed legs
    rect(3, 23, 4, 6, k);
    rect(4, 24, 2, 4, p.bodyDark);
    px(4, 27, p.bone);
    rect(10, 23, 4, 6, k);
    rect(11, 24, 2, 4, p.bodyMid);
    px(11, 27, p.bone);
    rect(18, 22, 4, 7, k);
    rect(19, 23, 2, 5, p.bodyDark);
    rect(23, 22, 5, 7, k);
    rect(24, 23, 3, 5, p.bodyDeep);
    px(25, 27, p.bone);
    return;
  }

  // --- COL 3: SCORPION (Venom / Obsidian / Frost / Void) ---
  if (col === 3) {
    // Segmented stinger tail curving high over back
    rect(15, 2 + bob, 12, 5, k);
    rect(16, 3 + bob, 10, 3, p.bodyMid);
    rect(17, 3 + bob, 7, 1, p.bodyHi);
    // Venomous stinger barb pointing left
    rect(12, 3 + bob, 5, 4, k);
    rect(13, 4 + bob, 3, 2, p.accentMid);
    px(13, 4 + bob, p.accentHi);
    // Vertical tail arch right
    rect(23, 5 + bob, 6, 14, k);
    rect(24, 6 + bob, 4, 12, p.bodyDark);
    rect(25, 6 + bob, 2, 10, p.bodyMid);
    rect(24, 9 + bob, 4, 1, k);
    rect(24, 13 + bob, 4, 1, k);

    // Armored carapace torso + glowing rune mark on back
    rect(8, 15 + bob, 18, 11, k);
    rect(9, 16 + bob, 16, 9, p.bodyMid);
    rect(10, 16 + bob, 12, 3, p.bodyHi);
    rect(9, 22 + bob, 16, 3, p.bodyDeep);
    // Glowing rune symbol on shell
    rect(13, 18 + bob, 5, 3, p.accentDark);
    px(14, 18 + bob, p.accentHi);
    px(16, 18 + bob, p.accentHi);
    px(15, 19 + bob, p.accentMid);
    px(14, 20 + bob, p.accentHi);
    px(16, 20 + bob, p.accentHi);

    // Twin front pincers facing left
    rect(1, 16 + bob, 9, 7, k);
    rect(2, 17 + bob, 7, 5, p.bodyMid);
    rect(2, 17 + bob, 5, 2, p.bodyHi);
    rect(1, 19 + bob, 4, 2, k); // claw notch
    rect(6, 21 + bob, 8, 6, k);
    rect(7, 22 + bob, 6, 4, p.bodyDark);
    rect(7, 22 + bob, 4, 2, p.bodyMid);

    // Articulated arachnid legs
    for (let li = 0; li < 3; li++) {
      const lx = 12 + li * 4;
      rect(lx, 25, 3, 5, k);
      px(lx + 1, 26, p.bodyDark);
      px(lx + 1, 28, p.bodyDeep);
    }
    return;
  }

  // --- COL 4: WIDOW / RUNE SPIDER ---
  if (col === 4) {
    // 4 pairs of splayed jointed spider legs left & right
    const legRows = [6, 11, 16, 21];
    for (let i = 0; i < legRows.length; i++) {
      const ly = legRows[i] + (i % 2 === 0 ? bob : -bob);
      // Left leg
      rect(2, ly, 8, 3, k);
      rect(3, ly + 1, 6, 1, p.bodyMid);
      rect(1, ly + 2, 3, 4, k);
      px(2, ly + 3, p.bodyDark);
      // Right leg
      rect(22, ly, 8, 3, k);
      rect(23, ly + 1, 6, 1, p.bodyDark);
      rect(28, ly + 2, 3, 4, k);
      px(29, ly + 3, p.bodyDeep);
    }

    // Large elongated abdomen (top-center)
    rect(9, 4 + bob, 14, 17, k);
    rect(10, 5 + bob, 12, 15, p.bodyMid);
    rect(11, 6 + bob, 5, 11, p.bodyHi);
    rect(17, 7 + bob, 5, 12, p.bodyDeep);

    // Bright glowing 4-point cross rune down abdomen!
    rect(15, 7 + bob, 2, 11, p.accentMid);
    rect(12, 11 + bob, 8, 2, p.accentMid);
    rect(15, 9 + bob, 2, 7, p.accentHi);
    px(15, 11 + bob, flare > 0 ? p.white : p.accentHi);
    px(16, 12 + bob, p.accentHi);

    // Cephalothorax, glowing eyes & venomous mandibles (bottom)
    rect(11, 20 + bob, 10, 8, k);
    rect(12, 21 + bob, 8, 6, p.bodyDark);
    px(13, 23 + bob, p.eye);
    px(15, 22 + bob, p.eye);
    px(16, 22 + bob, p.eye);
    px(18, 23 + bob, p.eye);
    // Twin fangs
    rect(12, 27 + bob, 3, 3, k);
    px(13, 28 + bob, p.white);
    rect(17, 27 + bob, 3, 3, k);
    px(18, 28 + bob, p.white);
    return;
  }

  // --- COL 5: DIRE WOLF / HOUND (`wolf`, `shadow_wolf`, `frost_wolf`) ---
  if (col === 5) {
    // Raised bushy white-tipped tail on right
    rect(24, 5 + bob, 6, 11, k);
    rect(25, 6 + bob, 4, 9, p.bodyMid);
    rect(26, 6 + bob, 3, 4, p.bone);
    px(27, 6 + bob, p.white);

    // Muscular hound torso
    rect(9, 13 + bob, 18, 10, k);
    rect(10, 14 + bob, 16, 8, p.bodyMid);
    rect(11, 14 + bob, 13, 3, p.bodyHi);
    rect(10, 20 + bob, 16, 2, p.bodyDeep);

    // Wolf head facing left with pointed ears
    rect(4, 8 + bob, 10, 10, k);
    rect(5, 9 + bob, 8, 8, p.bodyMid);
    rect(6, 9 + bob, 6, 3, p.bodyHi);
    // Pointed ears
    rect(5, 5 + bob, 3, 4, k);
    px(6, 6 + bob, p.bodyHi);
    rect(10, 5 + bob, 3, 4, k);
    px(11, 6 + bob, p.bodyDark);
    // Snout & gleaming eyes
    rect(2, 12 + bob, 4, 5, k);
    rect(3, 13 + bob, 3, 3, p.bodyDark);
    px(5, 11 + bob, p.eye);
    px(9, 11 + bob, p.eye);
    px(3, 16 + bob, p.white);

    // Four legs with pale paws/ankles
    const legs = [
      [5, 22, 4, 7],
      [11, 22, 4, 7],
      [18, 21, 4, 8],
      [24, 21, 4, 8],
    ];
    for (let i = 0; i < legs.length; i++) {
      const [lx, ly, lw, lh] = legs[i];
      rect(lx, ly, lw, lh, k);
      rect(lx + 1, ly + 1, lw - 2, lh - 3, i % 2 === 0 ? p.bodyMid : p.bodyDark);
      rect(lx + 1, ly + lh - 3, lw - 2, 2, p.bone);
    }
    return;
  }

  // --- COL 6: THREE-HEADED CERBERUS (`cerberus-green/red/black/white.png`) ---
  if (col === 6) {
    // High curled tail arching right
    rect(24, 4 + bob, 6, 5, k);
    rect(25, 5 + bob, 4, 3, p.bodyMid);
    rect(27, 8 + bob, 4, 10, k);
    rect(28, 9 + bob, 2, 8, p.bodyDark);

    // Broad muscular hound body
    rect(8, 14 + bob, 20, 10, k);
    rect(9, 15 + bob, 18, 8, p.bodyMid);
    rect(10, 15 + bob, 14, 3, p.bodyHi);
    rect(9, 21 + bob, 18, 2, p.bodyDeep);
    // Accent glowing flank rune
    px(22, 18 + bob, p.accentMid);
    px(23, 19 + bob, p.accentHi);

    // Three snarling heads arranged left, center-top, and right-shoulder!
    const drawHead = (hx: number, hy: number) => {
      rect(hx, hy, 9, 8, k);
      rect(hx + 1, hy + 1, 7, 6, p.bodyMid);
      rect(hx + 1, hy + 1, 5, 2, p.bodyHi);
      // Twin ears
      rect(hx + 1, hy - 2, 2, 3, k);
      px(hx + 1, hy - 1, p.bodyHi);
      rect(hx + 6, hy - 2, 2, 3, k);
      px(hx + 6, hy - 1, p.bodyDark);
      // Glowing eyes & ivory fangs
      px(hx + 2, hy + 3, p.eye);
      px(hx + 6, hy + 3, p.eye);
      px(hx + 2, hy + 6, p.white);
      px(hx + 5, hy + 6, p.white);
    };
    drawHead(15, 9 + bob); // Rear/right head
    drawHead(8, 6 + bob); // Center alpha head
    drawHead(1, 10 + bob); // Front left head

    // Four stout clawed legs
    const legs = [
      [4, 23, 5, 7],
      [11, 23, 5, 7],
      [18, 22, 5, 8],
      [24, 22, 5, 8],
    ];
    for (let i = 0; i < legs.length; i++) {
      const [lx, ly, lw, lh] = legs[i];
      rect(lx, ly, lw, lh, k);
      rect(lx + 1, ly + 1, lw - 2, lh - 3, i % 2 === 0 ? p.bodyMid : p.bodyDark);
      rect(lx + 1, ly + lh - 2, lw - 2, 1, p.accentMid);
    }
    return;
  }

  // --- COL 7: CLASSIC GELATINOUS SLIME (`slime`, `cinder_slime`, `frost_slime`) ---
  if (col === 7) {
    const sq = bob > 0 ? 1 : 0;
    // Wide rippled gelatinous base
    rect(2, 22 + sq, 28, 7 - sq, k);
    rect(4, 15 + sq, 24, 13 - sq, k);
    rect(7, 10 + sq, 18, 17 - sq, k);
    rect(10, 8 + sq, 12, 18 - sq, k);
    // Layered glossy dome fills
    rect(3, 23 + sq, 26, 5 - sq, p.bodyDark);
    rect(5, 16 + sq, 22, 11 - sq, p.bodyMid);
    rect(8, 11 + sq, 16, 14 - sq, p.bodyMid);
    rect(11, 9 + sq, 10, 12 - sq, p.bodyHi);
    // Deep gelatinous lower skirt shadow
    rect(4, 25, 24, 3, p.bodyDeep);
    rect(6, 26, 20, 1, p.bodyDark);
    // Bright top-left specular jelly gleam
    rect(11, 10 + sq, 5, 3, p.accentHi);
    rect(12, 11 + sq, 3, 2, p.white);
    px(9, 14 + sq, p.accentHi);
    // Inner translucent core shimmer
    rect(15, 18 + sq, 5, 4, p.bodyDark);
    rect(16, 19 + sq, 3, 2, p.accentMid);
    return;
  }

  // --- COL 8: TOWERING OOZE FIEND (`ooze-black.png`, `mire_ooze`, `magma_ooze`) ---
  if (col === 8) {
    // Towering melted dome silhouette with dripping skirt lobes
    rect(4, 11 + bob, 24, 18 - bob, k);
    rect(6, 6 + bob, 20, 22 - bob, k);
    rect(9, 3 + bob, 14, 24 - bob, k);
    // Multi-tone viscous slime body
    rect(5, 12 + bob, 22, 16 - bob, p.bodyDark);
    rect(7, 7 + bob, 18, 19 - bob, p.bodyMid);
    rect(10, 4 + bob, 12, 12 - bob, p.bodyHi);
    rect(11, 5 + bob, 5, 4, p.accentHi);
    px(12, 6 + bob, p.white);

    // Melted dripping bottom tendril lobes
    rect(5, 27, 4, 3, k);
    rect(6, 27, 2, 2, p.bodyMid);
    rect(11, 28, 5, 3, k);
    rect(12, 28, 3, 2, p.bodyDark);
    rect(18, 28, 5, 3, k);
    rect(19, 28, 3, 2, p.bodyMid);
    rect(24, 27, 4, 3, k);
    rect(25, 27, 2, 2, p.bodyDark);

    // Hollow sunken menacing eyes + vertical dripping horror maw!
    rect(8, 13 + bob, 5, 5, k);
    rect(9, 15 + bob, 3, 2, p.accentMid);
    px(10, 15 + bob, p.eye);

    rect(18, 13 + bob, 5, 5, k);
    rect(19, 15 + bob, 3, 2, p.accentMid);
    px(20, 15 + bob, p.eye);

    // Melted gaping skull-like mouth with dripping ooze strands
    rect(10, 19 + bob, 11, 7, k);
    rect(11, 20 + bob, 9, 5, p.accentDark);
    rect(12, 20 + bob, 2, 5, p.bodyMid);
    rect(16, 20 + bob, 2, 5, p.bodyMid);
    px(14, 21 + bob, p.accentHi);
    px(15, 22 + bob, p.accentMid);
    px(18, 21 + bob, p.accentHi);
    return;
  }

  // --- COL 9: BANSHEE / WRAITH SKULL ---
  // Huge sweeping ethereal flame/ectoplasm trail curling up & around to the right
  const wv = flare;
  rect(8, 3 + bob, 19, 8, k);
  rect(14, 5 + bob, 16, 17, k);
  rect(19, 14 + bob, 12, 13, k);
  rect(11 + wv, 24 + bob, 17, 5, k);
  // Layered spectral fire plumes (3 vivid energy tones)
  rect(9, 4 + bob, 17, 6, p.bodyMid);
  rect(15, 6 + bob, 14, 15, p.bodyMid);
  rect(11, 5 + bob, 13, 3, p.bodyHi);
  rect(18, 8 + bob, 9, 11, p.bodyHi);
  rect(20, 15 + bob, 10, 11, p.bodyDark);
  rect(22, 17 + bob, 6, 8, p.bodyMid);
  rect(12 + wv, 25 + bob, 15, 3, p.bodyDark);
  rect(15 + wv, 26 + bob, 10, 1, p.bodyMid);
  // Floating spectral ember sparks on left
  px(3, 8 + bob - wv, p.bodyMid);
  px(2, 18 + bob + wv, p.bodyHi);
  px(5, 24 + bob, p.bodyMid);

  // Pale grinning skull facing left
  rect(5, 8 + bob, 12, 13, k);
  rect(6, 9 + bob, 10, 11, p.bone);
  rect(7, 9 + bob, 7, 4, p.white);
  rect(12, 11 + bob, 4, 8, p.boneDark);
  // Dark hollow eye sockets with glowing pupils
  rect(7, 12 + bob, 3, 3, k);
  px(8, 13 + bob, p.eye);
  rect(12, 12 + bob, 3, 3, k);
  px(13, 13 + bob, p.eye);
  // Nasal cavity & grinning teeth jaw
  px(10, 15 + bob, k);
  rect(6, 17 + bob, 9, 4, k);
  px(7, 18 + bob, p.white);
  px(9, 18 + bob, p.white);
  px(11, 18 + bob, p.white);
  px(13, 18 + bob, p.white);
  px(8, 20 + bob, p.bone);
  px(10, 20 + bob, p.bone);
  px(12, 20 + bob, p.bone);
}

export interface MonsterSpriteSheetAtlas {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

let cachedMonsterSheetAtlas: MonsterSpriteSheetAtlas | null = null;

/**
 * Builds and caches the canonical `640x256` (`10 cols x 4 rows` of `64x64` cells)
 * `sprite-sheet-64x64.png` pixel-art atlas with strict NearestFilter, zero mipmaps,
 * anisotropy = 1, and transparent background.
 */
export function getMonsterSpriteSheetAtlas(): MonsterSpriteSheetAtlas {
  if (cachedMonsterSheetAtlas) return cachedMonsterSheetAtlas;
  const {atlasWidth, atlasHeight, cols, rows, cellSize} = MONSTER_SHEET_SPEC;
  const canvas = document.createElement('canvas');
  canvas.width = atlasWidth;
  canvas.height = atlasHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, atlasWidth, atlasHeight);

  for (let r = 0; r < rows; r++) {
    const rowIdx = r as 0 | 1 | 2 | 3;
    for (let c = 0; c < cols; c++) {
      const x0 = c * cellSize;
      const y0 = r * cellSize;
      const pal = getSheetCellPalette(c, rowIdx);
      const px = (x: number, y: number, colStr: string) => {
        if (x < 0 || x >= 32 || y < 0 || y >= 32) return;
        ctx.fillStyle = colStr;
        ctx.fillRect(x0 + Math.floor(x) * 2, y0 + Math.floor(y) * 2, 2, 2);
      };
      const rect = (
        x: number,
        y: number,
        rw: number,
        rh: number,
        colStr: string,
      ) => {
        const cx0 = Math.max(0, Math.floor(x));
        const cy0 = Math.max(0, Math.floor(y));
        const cx1 = Math.min(32, Math.floor(x + rw));
        const cy1 = Math.min(32, Math.floor(y + rh));
        if (cx1 <= cx0 || cy1 <= cy0) return;
        ctx.fillStyle = colStr;
        ctx.fillRect(x0 + cx0 * 2, y0 + cy0 * 2, (cx1 - cx0) * 2, (cy1 - cy0) * 2);
      };
      drawMonsterCol32(c, rowIdx, pal, px, rect, 0, 0);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.__sharedPooled = true;
  texture.needsUpdate = true;

  cachedMonsterSheetAtlas = {canvas, texture};
  return cachedMonsterSheetAtlas;
}

/**
 * Slices a crisp `64x64` cell from `sprite-sheet-64x64.png` (or renders its
 * 4-phase animated/hit variant on the exact same `64x64` grid with zero edge
 * bleeding, transparent background, and strict NearestFilter).
 */
export function buildSheetMonsterFrame(
  ref: MonsterSheetRef,
  phase: 0 | 1 | 2 | 3, // 0 = base atlas slice, 1 = inhale, 2 = white hit flash, 3 = flare/exhale
): {texture: THREE.CanvasTexture; dataUrl: string} {
  const atlas = getMonsterSpriteSheetAtlas();
  const {cellSize} = MONSTER_SHEET_SPEC;
  const canvas = document.createElement('canvas');
  canvas.width = cellSize;
  canvas.height = cellSize;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cellSize, cellSize);

  if (phase === 0) {
    // Exact 64x64 nearest-neighbor slice directly from the cached sheet atlas
    ctx.drawImage(
      atlas.canvas,
      ref.col * cellSize,
      ref.row * cellSize,
      cellSize,
      cellSize,
      0,
      0,
      cellSize,
      cellSize,
    );
  } else {
    const basePal = getSheetCellPalette(ref.col, ref.row);
    const isHit = phase === 2;
    const pal: CellPalette = isHit
      ? {
          ink: '#fde047',
          bodyDeep: '#fef08a',
          bodyDark: '#ffffff',
          bodyMid: '#ffffff',
          bodyHi: '#ffffff',
          accentDark: '#fde047',
          accentMid: '#fef08a',
          accentHi: '#ffffff',
          bone: '#ffffff',
          boneDark: '#fef08a',
          white: '#ffffff',
          eye: '#ffffff',
        }
      : basePal;
    const bob = phase === 1 ? 1 : phase === 3 ? -1 : 0;
    const flare = phase === 3 ? 1 : 0;
    const px = (x: number, y: number, colStr: string) => {
      if (x < 0 || x >= 32 || y < 0 || y >= 32) return;
      ctx.fillStyle = colStr;
      ctx.fillRect(Math.floor(x) * 2, Math.floor(y) * 2, 2, 2);
    };
    const rect = (
      x: number,
      y: number,
      rw: number,
      rh: number,
      colStr: string,
    ) => {
      const cx0 = Math.max(0, Math.floor(x));
      const cy0 = Math.max(0, Math.floor(y));
      const cx1 = Math.min(32, Math.floor(x + rw));
      const cy1 = Math.min(32, Math.floor(y + rh));
      if (cx1 <= cx0 || cy1 <= cy0) return;
      ctx.fillStyle = colStr;
      ctx.fillRect(cx0 * 2, cy0 * 2, (cx1 - cx0) * 2, (cy1 - cy0) * 2);
    };
    drawMonsterCol32(ref.col, ref.row, pal, px, rect, bob, flare);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.__sharedPooled = true;
  texture.needsUpdate = true;

  return {
    texture,
    dataUrl: phase === 0 ? canvas.toDataURL() : '',
  };
}
