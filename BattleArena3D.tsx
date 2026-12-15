// tslint:disable
/* eslint-disable */
import {useFrame, useThree} from '@react-three/fiber';
import type {MutableRefObject} from 'react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {
  BATTLE_BACKDROP_LAYOUT,
  disposeBattleBackdropSet,
  getBattleBackdropSet,
  resolveBattleBackdropTheme,
} from './battleBackdrops';
import {HeroVisual} from './HeroVisual';
import {getMonsterDisplayHeight, MonsterVisual} from './MonsterVisual';
import {
  getBattleVfxSprites,
  getEquippedWeaponSprite,
  getPixelWorldAssets,
} from './pixelSprites';
import type {BattleState, HeroMember} from './types';
import {disposeTransientObjectTree} from './utils';
import {BATTLE_ARENA_X} from './worldTerrain';

const ARENA_X = BATTLE_ARENA_X;

// Pre-allocated scratch vectors & layout buffers for zero-GC screen-space plate projection & collision avoidance
const projVec = new THREE.Vector3();
const MAX_ENEMY_SLOTS = 4;
interface PlateLayout {
  idx: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  spriteLeft: number;
  spriteRight: number;
  spriteTop: number;
  spriteBottom: number;
}
const plateLayouts: PlateLayout[] = Array.from({length: MAX_ENEMY_SLOTS}, () => ({
  idx: -1,
  cx: 0,
  cy: 0,
  w: 92,
  h: 22,
  spriteLeft: 0,
  spriteRight: 0,
  spriteTop: 0,
  spriteBottom: 0,
}));

const HERO_SLOTS_LANDSCAPE: Array<[number, number, number]> = [
  [ARENA_X - 3.65, 0, -2.55],
  [ARENA_X - 4.15, 0, -0.85],
  [ARENA_X - 4.15, 0, 0.85],
  [ARENA_X - 3.65, 0, 2.55],
];

const HERO_SLOTS_PORTRAIT: Array<[number, number, number]> = [
  [ARENA_X - 2.15, 0, -2.55],
  [ARENA_X - 2.55, 0, -0.85],
  [ARENA_X - 2.55, 0, 0.85],
  [ARENA_X - 2.15, 0, 2.45],
];

export function getBattleHeroSlot(
  index: number,
  isPortrait: boolean,
): [number, number, number] {
  const arr = isPortrait ? HERO_SLOTS_PORTRAIT : HERO_SLOTS_LANDSCAPE;
  return arr[index] ?? arr[0];
}

function getHeroSlot(
  index: number,
  isPortrait: boolean,
): [number, number, number] {
  return getBattleHeroSlot(index, isPortrait);
}

/**
 * Computes the smooth 0..1 dramatic arena ambient dimming envelope during a
 * Level-4 Signature Skill cut-in (0.8s at 1x, 0.45s at 2x). Zero-GC pure helper
 * shared by BattleArena3D (backdrop + caster spotlight) and Game.tsx (lighting rig).
 */
export function computeUltimateDimFactor(
  vfx: BattleState['vfx'] | null | undefined,
): number {
  if (!vfx || !vfx.isUltimate || !vfx.cutInDurationMs) return 0;
  const ageMs = performance.now() - vfx.timestamp;
  const dur = vfx.cutInDurationMs;
  const endMs = dur * 1.25;
  if (ageMs < 0 || ageMs >= endMs) return 0;
  const fadeInEnd = dur * 0.14;
  const holdEnd = dur * 0.88;
  if (ageMs < fadeInEnd) {
    return THREE.MathUtils.clamp(ageMs / Math.max(1, fadeInEnd), 0, 1);
  }
  if (ageMs <= holdEnd) return 1;
  return THREE.MathUtils.clamp(
    1 - (ageMs - holdEnd) / Math.max(1, endMs - holdEnd),
    0,
    1,
  );
}

/**
 * Well-separated, distinct X/Z enemy formations.
 * Every enemy occupies a unique horizontal screen column AND staggered Z depth
 * so monster sprites and their floating HP/Shield bars never stack on top of each other.
 */
function getEnemySlot(
  index: number,
  count: number,
  isPortrait: boolean,
): [number, number, number] {
  if (count === 1) {
    return isPortrait
      ? [ARENA_X + 1.95, 0, -0.3]
      : [ARENA_X + 3.35, 0, -0.2];
  }
  if (count === 2) {
    if (isPortrait) {
      return index === 0
        ? [ARENA_X + 0.95, 0, -2.55]
        : [ARENA_X + 2.75, 0, 1.65];
    }
    return index === 0
      ? [ARENA_X + 1.85, 0, -2.55]
      : [ARENA_X + 4.35, 0, 1.85];
  }
  if (count === 3) {
    if (isPortrait) {
      const slots: Array<[number, number, number]> = [
        [ARENA_X + 2.35, 0, -3.45], // Back-center column
        [ARENA_X + 0.55, 0, -0.2], // Mid-left column
        [ARENA_X + 2.75, 0, 2.35], // Front-right column (inward from right margin)
      ];
      return slots[index] ?? [ARENA_X + 1.8, 0, 0];
    }
    const slots: Array<[number, number, number]> = [
      [ARENA_X + 3.85, 0, -3.35], // Back-center column
      [ARENA_X + 1.35, 0, -0.25], // Mid-inner column
      [ARENA_X + 4.25, 0, 2.25], // Front-outer column
    ];
    return slots[index] ?? [ARENA_X + 3.0, 0, 0];
  }
  // 4+ enemies fallback: wide staggered diamond across distinct X/Z lanes
  const quadSlots: Array<[number, number, number]> = isPortrait
    ? [
        [ARENA_X + 2.55, 0, -3.7],
        [ARENA_X + 0.5, 0, -1.3],
        [ARENA_X + 2.85, 0, 0.85],
        [ARENA_X + 1.15, 0, 2.8],
      ]
    : [
        [ARENA_X + 4.45, 0, -3.6],
        [ARENA_X + 1.35, 0, -1.45],
        [ARENA_X + 4.75, 0, 0.95],
        [ARENA_X + 2.25, 0, 2.9],
      ];
  return quadSlots[index % quadSlots.length];
}

// ============================================================================
// DISTINCT 16-BIT PIXEL-ART ELEMENTAL SPELL & IMPACT VFX SYSTEM
// Fire bursts · Falling Ice shards · Golden Holy pillars · Bubbling Purple Poison
// Green Heal sparkles · Steel Slash arcs · Luminous Bow Arrows
// ============================================================================

type SpellStyle =
  | 'fire'
  | 'ice'
  | 'holy'
  | 'poison'
  | 'heal'
  | 'buff'
  | 'arrow'
  | 'slash';

const SPELL_POOL_SIZE = 24;

interface SpellSpriteSlot {
  active: boolean;
  style: SpellStyle;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  delay: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
  rotZ: number;
  phase: number;
}

function resolveSpellStyle(
  battle: BattleState,
  party: HeroMember[],
): SpellStyle {
  const vfx = battle.vfx;
  if (!vfx) return 'slash';
  if (vfx.kind === 'heal') return 'heal';
  if (vfx.kind === 'buff') return 'buff';
  if (vfx.element === 'fire') return 'fire';
  if (vfx.element === 'ice') return 'ice';
  if (vfx.element === 'holy') return 'holy';
  if (vfx.element === 'poison') return 'poison';
  if (vfx.actorSide === 'hero') {
    const hero = party[vfx.actorIndex];
    if (hero) {
      const wep = getEquippedWeaponSprite(
        hero.classId,
        hero.weaponId,
        Boolean(hero.promoted),
      );
      if (wep.isRanged && vfx.kind === 'melee') return 'arrow';
      if (wep.isRanged && vfx.element === 'steel') return 'arrow';
    }
  }
  return 'slash';
}

function ElementalSpellVfx({
  battle,
  party,
  battleSpeed = 1,
  isPortrait,
  paused,
}: {
  battle: BattleState;
  party: HeroMember[];
  battleSpeed?: 1 | 2;
  isPortrait: boolean;
  paused: boolean;
}) {
  const vfxSprites = useMemo(() => getBattleVfxSprites(), []);
  const meshRefs = useRef<Array<THREE.Mesh | null>>(
    Array.from({length: SPELL_POOL_SIZE}, () => null),
  );
  const matRefs = useRef<Array<THREE.MeshBasicMaterial | null>>(
    Array.from({length: SPELL_POOL_SIZE}, () => null),
  );
  const haloRef = useRef<THREE.Mesh>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const slotsRef = useRef<SpellSpriteSlot[]>(
    Array.from({length: SPELL_POOL_SIZE}, () => ({
      active: false,
      style: 'slash',
      startX: ARENA_X,
      startY: -20,
      startZ: 0,
      endX: ARENA_X,
      endY: -20,
      endZ: 0,
      delay: 0,
      duration: 0.5,
      baseScaleX: 1,
      baseScaleY: 1,
      rotZ: 0,
      phase: 0,
    })),
  );

  const lastVfxIdRef = useRef(0);
  const vfxStartMsRef = useRef(0);
  const vfxStyleRef = useRef<SpellStyle>('slash');
  const vfxTintRef = useRef('#ffffff');
  const haloCenterRef = useRef<[number, number, number]>([ARENA_X, -20, 0]);
  const haloActiveRef = useRef(false);

  useEffect(() => {
    const vfx = battle.vfx;
    if (!vfx || vfx.id === lastVfxIdRef.current) return;
    lastVfxIdRef.current = vfx.id;
    vfxStartMsRef.current = vfx.timestamp;

    const style = resolveSpellStyle(battle, party);
    vfxStyleRef.current = style;
    vfxTintRef.current =
      style === 'slash'
        ? vfx.impactTag === 'CRIT' || vfx.isUltimate
          ? '#fde047'
          : '#ffffff'
        : '#ffffff';

    // Gather all target world anchor points
    const targets: Array<[number, number, number]> = [];
    if (vfx.targetIndex === 'all') {
      if (vfx.targetSide === 'enemy') {
        battle.enemies.forEach((_, idx) => {
          targets.push(getEnemySlot(idx, battle.enemies.length, isPortrait));
        });
      } else {
        party.forEach((h, idx) => {
          if (h.hp > 0) targets.push(getHeroSlot(idx, isPortrait));
        });
      }
      if (targets.length === 0) {
        targets.push([
          vfx.targetSide === 'enemy'
            ? ARENA_X + (isPortrait ? 1.8 : 3.0)
            : ARENA_X - (isPortrait ? 2.4 : 3.8),
          0,
          0,
        ]);
      }
    } else if (vfx.targetSide === 'enemy') {
      targets.push(
        getEnemySlot(vfx.targetIndex, battle.enemies.length, isPortrait),
      );
    } else {
      targets.push(getHeroSlot(vfx.targetIndex, isPortrait));
    }

    const actorSlot =
      vfx.actorSide === 'hero'
        ? getHeroSlot(vfx.actorIndex, isPortrait)
        : getEnemySlot(vfx.actorIndex, battle.enemies.length, isPortrait);

    const slots = slotsRef.current;
    for (let i = 0; i < SPELL_POOL_SIZE; i++) {
      slots[i].active = false;
    }

    const isHeavy = Boolean(vfx.isUltimate || vfx.impactTier === 'heavy');
    const scaleBoost = vfx.isUltimate ? 1.32 : isHeavy ? 1.15 : 1.0;

    // Ground aura ring for Holy pillars, Fire bursts, Heals & Buffs
    const avgX = targets.reduce((s, t) => s + t[0], 0) / targets.length;
    const avgZ = targets.reduce((s, t) => s + t[2], 0) / targets.length;
    haloCenterRef.current = [avgX, 0.08, avgZ];
    haloActiveRef.current =
      style === 'holy' ||
      style === 'fire' ||
      style === 'heal' ||
      style === 'buff' ||
      style === 'poison';
    if (haloMatRef.current) {
      haloMatRef.current.color.set(
        style === 'holy'
          ? '#fde047'
          : style === 'fire'
            ? '#fb923c'
            : style === 'poison'
              ? '#a855f7'
              : style === 'heal'
                ? '#4ade80'
                : '#60a5fa',
      );
    }

    let cursor = 0;
    const pushSlot = (spec: Omit<SpellSpriteSlot, 'active'>) => {
      if (cursor >= SPELL_POOL_SIZE) return;
      slots[cursor] = {...spec, active: true};
      cursor++;
    };

    const perTarget = Math.max(
      2,
      Math.floor(SPELL_POOL_SIZE / Math.max(1, targets.length)),
    );

    // Level-4 Signature Skill Dedicated Sprite Choreography
    if (vfx.isUltimate && vfx.skillId) {
      const skId = vfx.skillId;
      if (skId === 'meteor_storm') {
        // Blazing pixel meteors plunging diagonally from upper sky + erupting ground flames!
        targets.forEach((tPos, tIdx) => {
          for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * 0.85;
            const oz = ((k % 2) - 0.5) * 0.7;
            pushSlot({
              style: 'fire',
              startX: tPos[0] - 4.4 + ox,
              startY: 8.4 + k * 0.85,
              startZ: tPos[2] + oz + 0.35,
              endX: tPos[0] + ox * 0.5,
              endY: 0.9 + (k % 2) * 0.25,
              endZ: tPos[2] + oz + 0.35,
              delay: tIdx * 0.055 + k * 0.06,
              duration: 0.34,
              baseScaleX: 2.35 * scaleBoost,
              baseScaleY: 2.65 * scaleBoost,
              rotZ: -0.58,
              phase: k + tIdx,
            });
          }
          // Ground fireball eruption on meteor impact
          pushSlot({
            style: 'fire',
            startX: tPos[0],
            startY: 0.85,
            startZ: tPos[2] + 0.42,
            endX: tPos[0],
            endY: 2.35,
            endZ: tPos[2] + 0.42,
            delay: 0.26 + tIdx * 0.06,
            duration: 0.46,
            baseScaleX: 3.1 * scaleBoost,
            baseScaleY: 3.1 * scaleBoost,
            rotZ: 0,
            phase: tIdx * 2,
          });
        });
        return;
      }
      if (skId === 'divine_bastion') {
        // Radial golden Holy Pillars beaming down onto EVERY living ally + protective chevrons!
        targets.forEach((tPos, tIdx) => {
          pushSlot({
            style: 'holy',
            startX: tPos[0],
            startY: 4.3,
            startZ: tPos[2] + 0.35,
            endX: tPos[0],
            endY: 3.1,
            endZ: tPos[2] + 0.35,
            delay: tIdx * 0.05,
            duration: 0.64,
            baseScaleX: 2.25 * scaleBoost,
            baseScaleY: 6.8 * scaleBoost,
            rotZ: 0,
            phase: tIdx,
          });
          for (let k = 0; k < 2; k++) {
            const side = k === 0 ? -0.75 : 0.75;
            pushSlot({
              style: 'buff',
              startX: tPos[0] + side,
              startY: 0.45,
              startZ: tPos[2] + 0.44,
              endX: tPos[0] + side * 1.15,
              endY: 3.1,
              endZ: tPos[2] + 0.44,
              delay: 0.08 + tIdx * 0.04 + k * 0.07,
              duration: 0.56,
              baseScaleX: 1.25 * scaleBoost,
              baseScaleY: 1.25 * scaleBoost,
              rotZ: 0,
              phase: k + tIdx,
            });
          }
        });
        return;
      }
      if (skId === 'mass_heal') {
        // Radiant Holy Light Pillars + lush spiraling emerald Heal Sparkles around every hero!
        targets.forEach((tPos, tIdx) => {
          pushSlot({
            style: 'holy',
            startX: tPos[0],
            startY: 4.1,
            startZ: tPos[2] + 0.3,
            endX: tPos[0],
            endY: 3.0,
            endZ: tPos[2] + 0.3,
            delay: tIdx * 0.04,
            duration: 0.58,
            baseScaleX: 1.9 * scaleBoost,
            baseScaleY: 6.2 * scaleBoost,
            rotZ: 0,
            phase: tIdx,
          });
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2 + tIdx * 0.9;
            pushSlot({
              style: 'heal',
              startX: tPos[0] + Math.cos(ang) * 0.7,
              startY: 0.45 + (k % 2) * 0.3,
              startZ: tPos[2] + Math.sin(ang) * 0.45 + 0.42,
              endX: tPos[0] + Math.cos(ang + 1.8) * 1.0,
              endY: 3.25 + (k % 2) * 0.4,
              endZ: tPos[2] + Math.sin(ang + 1.8) * 0.45 + 0.42,
              delay: 0.04 + k * 0.07,
              duration: 0.62,
              baseScaleX: 1.25 * scaleBoost,
              baseScaleY: 1.25 * scaleBoost,
              rotZ: 0,
              phase: k * 1.3 + tIdx,
            });
          }
        });
        return;
      }
      if (skId === 'piercing_gale') {
        // Sweeping emerald-and-frost arrow barrage + plunging ice crystal shards across all foes!
        targets.forEach((tPos, tIdx) => {
          for (let k = 0; k < 2; k++) {
            pushSlot({
              style: 'arrow',
              startX: actorSlot[0] + 1.4,
              startY: 1.35 + (k - 0.5) * 0.55,
              startZ: actorSlot[2] + 0.32,
              endX: tPos[0],
              endY: 1.3 + (k - 0.5) * 0.45,
              endZ: tPos[2] + 0.38,
              delay: 0.02 + tIdx * 0.045 + k * 0.07,
              duration: 0.22,
              baseScaleX: 2.55 * scaleBoost,
              baseScaleY: 0.82 * scaleBoost,
              rotZ: 0,
              phase: k + tIdx,
            });
          }
          for (let k = 0; k < 3; k++) {
            const spreadX = (k - 1) * 0.65;
            pushSlot({
              style: 'ice',
              startX: tPos[0] + spreadX - 0.75,
              startY: 6.4 + k * 0.7,
              startZ: tPos[2] + 0.35,
              endX: tPos[0] + spreadX,
              endY: 0.65 + (k % 2) * 0.25,
              endZ: tPos[2] + 0.35,
              delay: 0.1 + tIdx * 0.045 + k * 0.055,
              duration: 0.36,
              baseScaleX: 1.15 * scaleBoost,
              baseScaleY: 2.0 * scaleBoost,
              rotZ: 0.14,
              phase: k + tIdx,
            });
          }
        });
        return;
      }
      if (skId === 'whirlwind') {
        // High-speed sweeping cyclone of wide crescent slashes ripping across every enemy!
        targets.forEach((tPos, tIdx) => {
          for (let k = 0; k < 3; k++) {
            pushSlot({
              style: 'slash',
              startX: tPos[0] - 0.75 + k * 0.3,
              startY: 1.9 - k * 0.25,
              startZ: tPos[2] + 0.44,
              endX: tPos[0] + 0.75 - k * 0.2,
              endY: 1.0 + k * 0.2,
              endZ: tPos[2] + 0.44,
              delay: 0.04 + tIdx * 0.05 + k * 0.095,
              duration: 0.32,
              baseScaleX: 2.75 * scaleBoost,
              baseScaleY: 2.6 * scaleBoost,
              rotZ: (k - 1) * 1.05,
              phase: k + tIdx,
            });
          }
        });
        return;
      }
      if (skId === 'eviscerate') {
        // Blistering 4-beat criss-crossing shadow-crimson X-slash flurry on the single target!
        const tPos = targets[0];
        const angles = [0.22, -1.45, 0.55, -1.15];
        angles.forEach((ang, k) => {
          pushSlot({
            style: 'slash',
            startX: tPos[0] + (k % 2 === 0 ? -0.55 : 0.55),
            startY: 1.95 - (k % 2) * 0.35,
            startZ: tPos[2] + 0.45,
            endX: tPos[0] + (k % 2 === 0 ? 0.55 : -0.55),
            endY: 1.05 + (k % 2) * 0.35,
            endZ: tPos[2] + 0.45,
            delay: 0.02 + k * 0.085,
            duration: 0.28,
            baseScaleX: 2.85 * scaleBoost,
            baseScaleY: 2.85 * scaleBoost,
            rotZ: ang,
            phase: k,
          });
        });
        return;
      }
    }

    if (style === 'fire') {
      // Fiery explosive pixel bursts erupting around each target!
      targets.forEach((tPos, tIdx) => {
        const count = Math.min(5, perTarget);
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + tIdx * 0.7;
          const rad = k === 0 ? 0 : 0.85 + (k % 2) * 0.45;
          pushSlot({
            style: 'fire',
            startX: tPos[0] + Math.cos(ang) * (rad * 0.35),
            startY: 0.75 + (k % 2) * 0.35,
            startZ: tPos[2] + Math.sin(ang) * (rad * 0.35) + 0.35,
            endX: tPos[0] + Math.cos(ang) * rad,
            endY: 1.9 + (k % 3) * 0.55,
            endZ: tPos[2] + Math.sin(ang) * rad + 0.35,
            delay: k * 0.045,
            duration: 0.54,
            baseScaleX: (k === 0 ? 2.5 : 1.75) * scaleBoost,
            baseScaleY: (k === 0 ? 2.6 : 1.85) * scaleBoost,
            rotZ: (k - 2) * 0.14,
            phase: k * 1.1,
          });
        }
      });
    } else if (style === 'ice') {
      // Falling crystalline pixel shards plunging from sky onto each target!
      const isRangedIce =
        vfx.actorSide === 'hero' &&
        party[vfx.actorIndex]?.classId === 'ranger';
      targets.forEach((tPos, tIdx) => {
        if (isRangedIce) {
          // Piercing Gale: luminous frost arrow streaking across + plunging crystal ice shards!
          pushSlot({
            style: 'arrow',
            startX: actorSlot[0] + 1.5,
            startY: 1.45,
            startZ: actorSlot[2] + 0.3,
            endX: tPos[0],
            endY: 1.4,
            endZ: tPos[2] + 0.35,
            delay: 0.05 + tIdx * 0.04,
            duration: 0.22,
            baseScaleX: 2.25 * scaleBoost,
            baseScaleY: 0.76 * scaleBoost,
            rotZ: 0,
            phase: tIdx,
          });
        }
        const count = Math.min(isRangedIce ? 4 : 5, perTarget);
        for (let k = 0; k < count; k++) {
          const spreadX = (k - (count - 1) / 2) * 0.65;
          const spreadZ = ((k % 2) - 0.5) * 0.75;
          pushSlot({
            style: 'ice',
            startX: tPos[0] + spreadX - 0.8,
            startY: 6.4 + k * 0.75,
            startZ: tPos[2] + spreadZ + 0.3,
            endX: tPos[0] + spreadX,
            endY: 0.65 + (k % 2) * 0.25,
            endZ: tPos[2] + spreadZ + 0.3,
            delay: tIdx * 0.04 + k * 0.055,
            duration: 0.36,
            baseScaleX: 1.05 * scaleBoost,
            baseScaleY: 1.85 * scaleBoost,
            rotZ: 0.14,
            phase: k * 0.8,
          });
        }
      });
    } else if (style === 'holy') {
      // Towering golden pixel pillars of light beaming down onto each target!
      targets.forEach((tPos, tIdx) => {
        pushSlot({
          style: 'holy',
          startX: tPos[0],
          startY: 4.1,
          startZ: tPos[2] + 0.35,
          endX: tPos[0],
          endY: 3.1,
          endZ: tPos[2] + 0.35,
          delay: tIdx * 0.05,
          duration: 0.62,
          baseScaleX: 2.35 * scaleBoost,
          baseScaleY: 6.4 * scaleBoost,
          rotZ: 0,
          phase: tIdx,
        });
        // Secondary shimmering radiant cross flares flanking the pillar
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -0.9 : 0.9;
          pushSlot({
            style: 'buff',
            startX: tPos[0] + side,
            startY: 0.6,
            startZ: tPos[2] + 0.45,
            endX: tPos[0] + side * 1.25,
            endY: 3.0,
            endZ: tPos[2] + 0.45,
            delay: 0.08 + k * 0.08,
            duration: 0.52,
            baseScaleX: 1.15 * scaleBoost,
            baseScaleY: 1.15 * scaleBoost,
            rotZ: 0,
            phase: k * 1.5,
          });
        }
      });
    } else if (style === 'poison') {
      // Bubbling purple toxic clouds swelling & rising over target(s)!
      targets.forEach((tPos, tIdx) => {
        const count = Math.min(5, perTarget);
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + tIdx;
          const rx = Math.cos(ang) * 0.78;
          const rz = Math.sin(ang) * 0.55;
          pushSlot({
            style: 'poison',
            startX: tPos[0] + rx * 0.5,
            startY: 0.6 + (k % 2) * 0.35,
            startZ: tPos[2] + rz + 0.35,
            endX: tPos[0] + rx * 1.15,
            endY: 2.35 + (k % 3) * 0.45,
            endZ: tPos[2] + rz + 0.35,
            delay: k * 0.06,
            duration: 0.62,
            baseScaleX: (1.55 + (k % 2) * 0.45) * scaleBoost,
            baseScaleY: (1.55 + (k % 2) * 0.45) * scaleBoost,
            rotZ: (k % 2 === 0 ? 1 : -1) * 0.12,
            phase: k * 1.4,
          });
        }
      });
    } else if (style === 'heal') {
      // Shimmering green pixel sparkles spiraling gently upward around healed heroes!
      targets.forEach((tPos, tIdx) => {
        const count = Math.min(4, perTarget);
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + tIdx * 0.8;
          pushSlot({
            style: 'heal',
            startX: tPos[0] + Math.cos(ang) * 0.68,
            startY: 0.45 + (k % 2) * 0.28,
            startZ: tPos[2] + Math.sin(ang) * 0.45 + 0.35,
            endX: tPos[0] + Math.cos(ang + 1.4) * 0.9,
            endY: 2.95 + (k % 2) * 0.45,
            endZ: tPos[2] + Math.sin(ang + 1.4) * 0.45 + 0.35,
            delay: k * 0.07,
            duration: 0.6,
            baseScaleX: 1.12 * scaleBoost,
            baseScaleY: 1.12 * scaleBoost,
            rotZ: 0,
            phase: k * 1.2,
          });
        }
      });
    } else if (style === 'buff') {
      // Ascending golden/sky buff chevrons around hero(es)
      targets.forEach((tPos, tIdx) => {
        const count = Math.min(3, perTarget);
        for (let k = 0; k < count; k++) {
          const ox = (k - 1) * 0.68;
          pushSlot({
            style: 'buff',
            startX: tPos[0] + ox,
            startY: 0.45,
            startZ: tPos[2] + 0.38,
            endX: tPos[0] + ox,
            endY: 2.75,
            endZ: tPos[2] + 0.38,
            delay: tIdx * 0.03 + k * 0.07,
            duration: 0.55,
            baseScaleX: 1.1 * scaleBoost,
            baseScaleY: 1.1 * scaleBoost,
            rotZ: 0,
            phase: k,
          });
        }
      });
    } else if (style === 'arrow') {
      // Luminous pixel arrow(s) zipping straight from Ranger/Marksman to target(s)!
      targets.forEach((tPos, tIdx) => {
        const shots = vfx.isUltimate ? 3 : 1;
        for (let k = 0; k < shots; k++) {
          pushSlot({
            style: 'arrow',
            startX: actorSlot[0] + 1.6,
            startY: 1.45 + (k - (shots - 1) / 2) * 0.35,
            startZ: actorSlot[2] + 0.3,
            endX: tPos[0],
            endY: 1.4 + (k - (shots - 1) / 2) * 0.35,
            endZ: tPos[2] + 0.35,
            delay: 0.08 + tIdx * 0.05 + k * 0.07,
            duration: 0.24,
            baseScaleX: 2.15 * scaleBoost,
            baseScaleY: 0.72 * scaleBoost,
            rotZ: 0,
            phase: k,
          });
        }
        // Impact slash burst on target
        pushSlot({
          style: 'slash',
          startX: tPos[0],
          startY: 1.45,
          startZ: tPos[2] + 0.4,
          endX: tPos[0],
          endY: 1.45,
          endZ: tPos[2] + 0.4,
          delay: 0.26 + tIdx * 0.05,
          duration: 0.3,
          baseScaleX: 1.9 * scaleBoost,
          baseScaleY: 1.9 * scaleBoost,
          rotZ: 0.4,
          phase: 0,
        });
      });
    } else {
      // Crisp 16-bit melee crescent slash tearing across target(s)
      targets.forEach((tPos, tIdx) => {
        const strikes = vfx.isUltimate ? 2 : 1;
        for (let k = 0; k < strikes; k++) {
          pushSlot({
            style: 'slash',
            startX: tPos[0] - 0.35,
            startY: 1.75,
            startZ: tPos[2] + 0.42,
            endX: tPos[0] + 0.35,
            endY: 1.15,
            endZ: tPos[2] + 0.42,
            delay: 0.1 + tIdx * 0.05 + k * 0.12,
            duration: 0.32,
            baseScaleX: 2.35 * scaleBoost,
            baseScaleY: 2.35 * scaleBoost,
            rotZ: k === 1 ? -1.45 : 0.15,
            phase: k,
          });
        }
      });
    }
  }, [battle.vfx, battle.enemies, party, isPortrait]);

  useFrame(() => {
    if (paused) return;
    const vfx = battle.vfx;
    const hitStopMs = vfx?.hitStopMs ?? 0;
    const speedScale = battleSpeed === 2 ? 1.65 : 1.0;
    const castLeadMs =
      vfx?.isUltimate && vfx.cutInDurationMs ? vfx.cutInDurationMs * 0.36 : 0;
    const rawAgeMs = vfx ? performance.now() - vfxStartMsRef.current : 99000;
    if (rawAgeMs < castLeadMs) {
      if (haloRef.current) haloRef.current.visible = false;
      for (let i = 0; i < SPELL_POOL_SIZE; i++) {
        const m = meshRefs.current[i];
        if (m) m.visible = false;
      }
      return;
    }
    const postLeadMs = rawAgeMs - castLeadMs;
    const ageSec =
      (Math.max(0, postLeadMs - hitStopMs * 0.4) / 1000) * speedScale;

    // Ground glowing ring pulse
    const halo = haloRef.current;
    const haloMat = haloMatRef.current;
    if (halo && haloMat) {
      if (haloActiveRef.current && ageSec < 0.68) {
        const u = ageSec / 0.68;
        halo.visible = true;
        halo.position.set(
          haloCenterRef.current[0],
          haloCenterRef.current[1],
          haloCenterRef.current[2],
        );
        const radiusScale = 0.75 + Math.sin(u * Math.PI) * 1.45;
        halo.scale.set(radiusScale, radiusScale, 1);
        halo.rotation.z = ageSec * 3.2;
        haloMat.opacity = Math.sin(u * Math.PI) * 0.85;
      } else {
        halo.visible = false;
      }
    }

    const slots = slotsRef.current;
    for (let i = 0; i < SPELL_POOL_SIZE; i++) {
      const mesh = meshRefs.current[i];
      const mat = matRefs.current[i];
      const sl = slots[i];
      if (!mesh || !mat) continue;

      if (!sl.active) {
        mesh.visible = false;
        continue;
      }
      const localT = (ageSec - sl.delay) / sl.duration;
      if (localT < 0 || localT > 1) {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      const eased =
        sl.style === 'ice'
          ? localT * localT // Accelerate downward like real falling icicles!
          : sl.style === 'arrow'
            ? localT
            : 1 - Math.pow(1 - localT, 2);

      let px = THREE.MathUtils.lerp(sl.startX, sl.endX, eased);
      let py = THREE.MathUtils.lerp(sl.startY, sl.endY, eased);
      const pz = THREE.MathUtils.lerp(sl.startZ, sl.endZ, eased);

      if (sl.style === 'poison') {
        // Gentle bubbling wobble as purple clouds rise
        px += Math.sin(ageSec * 14 + sl.phase) * 0.16;
      } else if (sl.style === 'heal') {
        px += Math.sin(ageSec * 10 + sl.phase) * 0.22;
      }

      mesh.position.set(px, py, pz);
      mesh.rotation.set(0, 0, sl.rotZ);

      // Select crisp pixel-art texture for this spell element
      let tex = vfxSprites.slashArc;
      if (sl.style === 'fire') {
        tex =
          Math.floor(ageSec * 16 + sl.phase) % 2 === 0
            ? vfxSprites.fireA
            : vfxSprites.fireB;
      } else if (sl.style === 'ice') {
        tex = vfxSprites.iceShard;
      } else if (sl.style === 'holy') {
        tex = vfxSprites.holyPillar;
      } else if (sl.style === 'poison') {
        tex = vfxSprites.poisonBubble;
      } else if (sl.style === 'heal') {
        tex = vfxSprites.healSparkle;
      } else if (sl.style === 'buff') {
        tex = vfxSprites.buffSpark;
      } else if (sl.style === 'arrow') {
        tex = vfxSprites.arrowStreak;
      }

      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      // Subtle HDR lift on magic spells so Fire, Ice, Holy, Poison & Heal VFX catch selective bloom
      const isEmeraldGale =
        sl.style === 'arrow' && vfx?.skillId === 'piercing_gale';
      const isShadowEvisc =
        sl.style === 'slash' && vfx?.skillId === 'eviscerate';
      mat.color.set(
        isEmeraldGale
          ? '#6ee7b7'
          : isShadowEvisc
            ? '#f0abfc'
            : sl.style === 'slash'
              ? vfxTintRef.current
              : '#ffffff',
      );
      if (sl.style !== 'slash') {
        mat.color.multiplyScalar(
          sl.style === 'holy' || sl.style === 'fire' || isEmeraldGale ? 1.85 : 1.6,
        );
      } else {
        mat.color.multiplyScalar(isShadowEvisc ? 1.75 : 1.4);
      }

      // Shape scale & opacity curves per element
      if (sl.style === 'holy') {
        const widthEnv = Math.sin(localT * Math.PI);
        mesh.scale.set(
          Math.max(0.05, sl.baseScaleX * (0.35 + widthEnv * 0.85)),
          sl.baseScaleY,
          1,
        );
        mat.opacity = Math.min(1, widthEnv * 1.4);
      } else if (sl.style === 'fire') {
        const pop = Math.sin(localT * Math.PI);
        mesh.scale.set(
          sl.baseScaleX * (0.5 + pop * 0.75),
          sl.baseScaleY * (0.5 + pop * 0.85),
          1,
        );
        mat.opacity = Math.min(1, (1 - localT) * 1.65);
      } else if (sl.style === 'ice') {
        mesh.scale.set(sl.baseScaleX, sl.baseScaleY, 1);
        mat.opacity = localT < 0.82 ? 1 : (1 - localT) / 0.18;
      } else if (sl.style === 'poison') {
        const swell = 0.65 + Math.sin(localT * Math.PI) * 0.65;
        mesh.scale.set(sl.baseScaleX * swell, sl.baseScaleY * swell, 1);
        mat.opacity = Math.sin(localT * Math.PI) * 0.95;
      } else if (sl.style === 'heal' || sl.style === 'buff') {
        const twinkle = 0.75 + Math.sin(ageSec * 22 + sl.phase) * 0.25;
        mesh.scale.set(
          sl.baseScaleX * twinkle,
          sl.baseScaleY * twinkle,
          1,
        );
        mat.opacity = Math.sin(localT * Math.PI);
      } else if (sl.style === 'arrow') {
        mesh.scale.set(sl.baseScaleX, sl.baseScaleY, 1);
        mat.opacity = 1;
      } else {
        // Slash crescent pop
        const env = Math.sin(localT * Math.PI);
        mesh.scale.set(
          sl.baseScaleX * (0.65 + env * 0.5),
          sl.baseScaleY * (0.65 + env * 0.5),
          1,
        );
        mat.opacity = Math.min(1, env * 1.5);
      }
    }
  });

  return (
    <group>
      <mesh
        ref={haloRef}
        visible={false}
        position={[ARENA_X, -20, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.15, 1.85, 20]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color="#fde047"
          toneMapped={false}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {Array.from({length: SPELL_POOL_SIZE}, (_, i) => (
        <mesh
          key={`sp-${i}`}
          ref={(el) => {
            meshRefs.current[i] = el;
          }}
          visible={false}
          position={[ARENA_X, -20, 0]}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            ref={(el) => {
              matRefs.current[i] = el;
            }}
            map={vfxSprites.slashArc}
            toneMapped={false}
            transparent
            alphaTest={0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

// Secondary crisp pixel-cube sparkle burst tuned to each element
const BURST_COUNT = 28;
const burstDummy = new THREE.Object3D();

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  gravity: number;
}

function BattleVfxBurst({
  battle,
  battleSpeed = 1,
  isPortrait,
  paused,
}: {
  battle: BattleState;
  battleSpeed?: 1 | 2;
  isPortrait: boolean;
  paused: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const lastVfxIdRef = useRef(0);
  const particlesRef = useRef<BurstParticle[]>(
    Array.from({length: BURST_COUNT}, () => ({
      x: ARENA_X,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      gravity: 4.2,
    })),
  );

  useEffect(() => {
    const vfx = battle.vfx;
    if (!vfx || vfx.id === lastVfxIdRef.current) return;
    lastVfxIdRef.current = vfx.id;

    if (matRef.current) {
      const col =
        vfx.kind === 'heal'
          ? '#4ade80'
          : vfx.element === 'fire'
            ? '#fb923c'
            : vfx.element === 'ice'
              ? '#7dd3fc'
              : vfx.element === 'holy'
                ? '#fde047'
                : vfx.element === 'poison'
                  ? '#c084fc'
                  : vfx.color;
      matRef.current.color.set(col).multiplyScalar(1.65);
    }

    let cx = ARENA_X;
    let cz = 0;
    if (vfx.targetIndex === 'all') {
      cx =
        vfx.targetSide === 'enemy'
          ? ARENA_X + (isPortrait ? 1.75 : 2.95)
          : ARENA_X - (isPortrait ? 2.4 : 3.8);
      cz = 0;
    } else if (vfx.targetSide === 'enemy') {
      const slot = getEnemySlot(
        vfx.targetIndex,
        battle.enemies.length,
        isPortrait,
      );
      cx = slot[0];
      cz = slot[2];
    } else {
      const slot = getHeroSlot(vfx.targetIndex, isPortrait);
      cx = slot[0];
      cz = slot[2];
    }

    const isHeavy = Boolean(vfx.isUltimate || vfx.impactTier === 'heavy');
    const isFloatUp =
      vfx.kind === 'heal' ||
      vfx.kind === 'buff' ||
      vfx.element === 'holy' ||
      vfx.element === 'poison';
    const arr = particlesRef.current;
    for (let i = 0; i < BURST_COUNT; i++) {
      const angle = (i / BURST_COUNT) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (isHeavy ? 3.2 : 2.1) + Math.random() * (isHeavy ? 4.8 : 3.4);
      arr[i].x = cx + (Math.random() - 0.5) * 0.7;
      arr[i].y =
        vfx.element === 'ice'
          ? 2.6 + Math.random() * 2.4
          : 0.9 + Math.random() * 0.9;
      arr[i].z =
        cz +
        (Math.random() - 0.5) * (vfx.targetIndex === 'all' ? 4.2 : 0.8);
      arr[i].vx = Math.cos(angle) * spd * (isFloatUp ? 0.55 : 1);
      arr[i].vy = isFloatUp
        ? 2.4 + Math.random() * 2.6
        : vfx.element === 'ice'
          ? -3.5 - Math.random() * 2.5
          : (isHeavy ? 2.2 : 1.2) + Math.random() * 3.2;
      arr[i].vz = Math.sin(angle) * spd * (isFloatUp ? 0.55 : 1);
      arr[i].gravity = isFloatUp ? -0.6 : 4.6;
      arr[i].life = (isHeavy ? 0.74 : 0.56) + Math.random() * 0.22;
    }
  }, [battle.vfx, battle.enemies.length, isPortrait]);

  useFrame((_, delta) => {
    if (paused || !meshRef.current) return;
    const vfx = battle.vfx;
    const hitStopMs = vfx?.hitStopMs ?? 0;
    const castLeadMs =
      vfx?.isUltimate && vfx.cutInDurationMs ? vfx.cutInDurationMs * 0.42 : 0;
    if (vfx) {
      const ageMs = performance.now() - vfx.timestamp;
      if (ageMs < castLeadMs) {
        for (let i = 0; i < BURST_COUNT; i++) {
          burstDummy.position.set(ARENA_X, -20, 0);
          burstDummy.scale.setScalar(0.001);
          burstDummy.updateMatrix();
          meshRef.current.setMatrixAt(i, burstDummy.matrix);
        }
        meshRef.current.instanceMatrix.needsUpdate = true;
        return;
      }
      if (hitStopMs > 0 && ageMs < castLeadMs + hitStopMs) return;
    }
    const dt = Math.min(delta, 0.05) * (battleSpeed === 2 ? 1.6 : 1.0);
    const arr = particlesRef.current;
    for (let i = 0; i < BURST_COUNT; i++) {
      const p = arr[i];
      if (p.life > 0) {
        p.life = Math.max(0, p.life - dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= p.gravity * dt;
        const sc = Math.max(0.001, p.life * 0.34);
        burstDummy.position.set(p.x, Math.max(0.1, p.y), p.z);
        burstDummy.rotation.set(p.life * 6, p.life * 8, 0);
        burstDummy.scale.setScalar(sc);
      } else {
        burstDummy.position.set(ARENA_X, -20, 0);
        burstDummy.scale.setScalar(0.001);
      }
      burstDummy.updateMatrix();
      meshRef.current.setMatrixAt(i, burstDummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, BURST_COUNT]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial ref={matRef} color="#fde047" toneMapped={false} />
    </instancedMesh>
  );
}

// ============================================================================
// LEVEL-4 SIGNATURE SKILL PIXEL PARTICLE BURSTS (Zero-GC 72-Particle InstancedMesh)
// Falling Meteor Embers · Radial Holy Pillars · Emerald Arrow Trails
// Steel Cyclone Vortex · Shadow-Crimson Flurry · Emerald-Gold Heal Ribbons
// ============================================================================

const ULT_PARTICLE_COUNT = 72;
const ultDummy = new THREE.Object3D();
const ultColorTmp = new THREE.Color();
const backdropTintTmp = new THREE.Color();
const backdropDimColor = new THREE.Color('#2c3a6b');
const backdropWhiteColor = new THREE.Color('#ffffff');

interface UltParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  rotZ: number;
  delay: number;
  life: number;
  maxLife: number;
  gravity: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  anchorX: number;
  anchorZ: number;
  mode: 'ballistic' | 'vortex' | 'pillar' | 'streak';
}

function UltimateSkillParticles({
  battle,
  party,
  battleSpeed = 1,
  isPortrait,
  paused,
}: {
  battle: BattleState;
  party: HeroMember[];
  battleSpeed?: 1 | 2;
  isPortrait: boolean;
  paused: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const lastVfxIdRef = useRef(0);
  const startMsRef = useRef(0);
  const activeRef = useRef(false);
  const particlesRef = useRef<UltParticle[]>(
    Array.from({length: ULT_PARTICLE_COUNT}, () => ({
      x: ARENA_X,
      y: -25,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      sx: 0.25,
      sy: 0.25,
      sz: 0.25,
      rotY: 0,
      rotZ: 0,
      delay: 0,
      life: 0,
      maxLife: 0.8,
      gravity: 0,
      orbitRadius: 1,
      orbitAngle: 0,
      orbitSpeed: 6,
      anchorX: ARENA_X,
      anchorZ: 0,
      mode: 'ballistic',
    })),
  );

  useEffect(() => {
    const mesh = meshRef.current;
    const vfx = battle.vfx;
    if (!mesh || !vfx || vfx.id === lastVfxIdRef.current) return;
    lastVfxIdRef.current = vfx.id;

    if (!vfx.isUltimate || !vfx.skillId) {
      activeRef.current = false;
      for (let i = 0; i < ULT_PARTICLE_COUNT; i++) {
        ultDummy.position.set(ARENA_X, -25, 0);
        ultDummy.scale.setScalar(0.001);
        ultDummy.updateMatrix();
        mesh.setMatrixAt(i, ultDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return;
    }

    activeRef.current = true;
    startMsRef.current = vfx.timestamp;
    const skId = vfx.skillId;
    const actorSlot = getHeroSlot(vfx.actorIndex, isPortrait);
    const enemyCenterX = ARENA_X + (isPortrait ? 1.75 : 2.95);
    const heroCenterX = ARENA_X - (isPortrait ? 2.35 : 3.85);
    const singleEnemySlot =
      typeof vfx.targetIndex === 'number' && vfx.targetSide === 'enemy'
        ? getEnemySlot(vfx.targetIndex, battle.enemies.length, isPortrait)
        : [enemyCenterX, 0, 0];

    const livingHeroSlots = party
      .map((h, i) => (h.hp > 0 ? getHeroSlot(i, isPortrait) : null))
      .filter(Boolean) as Array<[number, number, number]>;
    const enemySlots = battle.enemies.map((_, i) =>
      getEnemySlot(i, battle.enemies.length, isPortrait),
    );

    const arr = particlesRef.current;
    for (let i = 0; i < ULT_PARTICLE_COUNT; i++) {
      const p = arr[i];
      const u = i / ULT_PARTICLE_COUNT;

      if (skId === 'meteor_storm') {
        // FALLING METEOR EMBERS: diagonal blazing streaks + bouncing molten embers!
        const target = enemySlots[i % Math.max(1, enemySlots.length)] ?? [
          enemyCenterX,
          0,
          0,
        ];
        const isBoulder = i < 24;
        const spreadX = (Math.random() - 0.5) * 3.8;
        const spreadZ = (Math.random() - 0.5) * 4.4;
        p.mode = 'ballistic';
        p.x = target[0] - 4.6 + spreadX;
        p.y = (isBoulder ? 8.2 : 6.2) + Math.random() * 4.6;
        p.z = target[2] + spreadZ;
        p.vx = 5.4 + Math.random() * 2.8;
        p.vy = -(9.5 + Math.random() * 4.5);
        p.vz = (Math.random() - 0.5) * 1.4;
        p.sx = isBoulder ? 0.36 : 0.18;
        p.sy = isBoulder ? 0.44 : 0.24;
        p.sz = isBoulder ? 0.36 : 0.18;
        p.rotY = Math.random() * Math.PI;
        p.rotZ = -0.52;
        p.delay = (i % 12) * 0.028;
        p.maxLife = 0.85 + Math.random() * 0.35;
        p.life = p.maxLife;
        p.gravity = 5.2;
        const col =
          i % 4 === 0
            ? '#ffffff'
            : i % 4 === 1
              ? '#fde047'
              : i % 4 === 2
                ? '#fb923c'
                : '#ef4444';
        ultColorTmp.set(col).multiplyScalar(1.7);
      } else if (skId === 'divine_bastion') {
        // RADIAL HOLY PILLARS: golden/ivory/sky-blue light motes spiraling up around the party!
        const slot =
          livingHeroSlots[i % Math.max(1, livingHeroSlots.length)] ?? [
            heroCenterX,
            0,
            0,
          ];
        const isBeam = i < 28;
        p.mode = 'pillar';
        p.anchorX = slot[0];
        p.anchorZ = slot[2];
        p.orbitRadius = isBeam ? 0.45 + (i % 3) * 0.35 : 1.15 + Math.random() * 1.4;
        p.orbitAngle = u * Math.PI * 10;
        p.orbitSpeed = isBeam ? 4.2 : -3.2;
        p.x = p.anchorX + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.y = isBeam ? 0.2 + (i % 7) * 0.65 : 0.15 + Math.random() * 0.6;
        p.z = p.anchorZ + Math.sin(p.orbitAngle) * p.orbitRadius * 0.8;
        p.vx = 0;
        p.vy = isBeam ? 4.4 + Math.random() * 2.4 : 2.8 + Math.random() * 2.2;
        p.vz = 0;
        p.sx = isBeam ? 0.14 : 0.22;
        p.sy = isBeam ? 0.72 : 0.22;
        p.sz = isBeam ? 0.14 : 0.22;
        p.rotY = 0;
        p.rotZ = 0;
        p.delay = (i % 10) * 0.025;
        p.maxLife = 0.85 + Math.random() * 0.3;
        p.life = p.maxLife;
        p.gravity = 0;
        const col =
          i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fde047' : '#60a5fa';
        ultColorTmp.set(col).multiplyScalar(1.75);
      } else if (skId === 'mass_heal') {
        // MASS HEAL: twin ascending emerald-and-gold pixel blessing ribbons around all allies!
        const slot =
          livingHeroSlots[i % Math.max(1, livingHeroSlots.length)] ?? [
            heroCenterX,
            0,
            0,
          ];
        p.mode = 'pillar';
        p.anchorX = slot[0];
        p.anchorZ = slot[2];
        p.orbitRadius = 0.55 + (i % 5) * 0.24;
        p.orbitAngle = u * Math.PI * 12;
        p.orbitSpeed = i % 2 === 0 ? 5.2 : -4.4;
        p.x = p.anchorX + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.y = 0.15 + (i % 6) * 0.28;
        p.z = p.anchorZ + Math.sin(p.orbitAngle) * p.orbitRadius * 0.75;
        p.vx = 0;
        p.vy = 3.2 + Math.random() * 2.6;
        p.vz = 0;
        p.sx = 0.2;
        p.sy = 0.2;
        p.sz = 0.2;
        p.rotY = 0;
        p.rotZ = Math.PI / 4;
        p.delay = (i % 12) * 0.025;
        p.maxLife = 0.88 + Math.random() * 0.25;
        p.life = p.maxLife;
        p.gravity = 0;
        const col =
          i % 3 === 0 ? '#4ade80' : i % 3 === 1 ? '#bbf7d0' : '#fde047';
        ultColorTmp.set(col).multiplyScalar(1.7);
      } else if (skId === 'piercing_gale') {
        // EMERALD ARROW TRAILS & FROST SHARDS: zipping emerald streaks from Ranger to every foe!
        const target = enemySlots[i % Math.max(1, enemySlots.length)] ?? [
          enemyCenterX,
          0,
          0,
        ];
        const isArrowTrail = i < 42;
        p.mode = isArrowTrail ? 'streak' : 'ballistic';
        if (isArrowTrail) {
          const laneY = 1.05 + (i % 7) * 0.28;
          p.x = actorSlot[0] + 0.8 + (i % 4) * 0.45;
          p.y = laneY;
          p.z = actorSlot[2] + (Math.random() - 0.5) * 1.1;
          const dx = target[0] - p.x;
          const dz = target[2] - p.z;
          const dist = Math.max(1, Math.hypot(dx, dz));
          const spd = 17.5 + Math.random() * 6.5;
          p.vx = (dx / dist) * spd;
          p.vy = (Math.random() - 0.5) * 1.1;
          p.vz = (dz / dist) * spd;
          p.sx = 0.78;
          p.sy = 0.13;
          p.sz = 0.13;
          p.rotY = -Math.atan2(dz, dx);
          p.rotZ = 0;
          p.delay = (i % 14) * 0.022;
          p.maxLife = 0.44 + Math.random() * 0.16;
          p.gravity = 0;
        } else {
          // Crystalline emerald/cyan impact shatter sparks around enemies
          const ang = Math.random() * Math.PI * 2;
          const spd = 3.2 + Math.random() * 4.4;
          p.x = target[0] + (Math.random() - 0.5) * 0.9;
          p.y = 1.3 + Math.random() * 1.6;
          p.z = target[2] + (Math.random() - 0.5) * 0.9;
          p.vx = Math.cos(ang) * spd;
          p.vy = 2.0 + Math.random() * 3.4;
          p.vz = Math.sin(ang) * spd;
          p.sx = 0.22;
          p.sy = 0.3;
          p.sz = 0.22;
          p.rotY = Math.random() * Math.PI;
          p.rotZ = Math.random() * Math.PI;
          p.delay = 0.18 + (i % 8) * 0.024;
          p.maxLife = 0.65 + Math.random() * 0.22;
          p.gravity = 5.4;
        }
        p.life = p.maxLife;
        const col =
          i % 3 === 0 ? '#34d399' : i % 3 === 1 ? '#a7f3d0' : '#38bdf8';
        ultColorTmp.set(col).multiplyScalar(1.7);
      } else if (skId === 'whirlwind') {
        // WHIRLWIND: expanding steel-and-amber cyclone vortex tearing across all enemies!
        p.mode = 'vortex';
        p.anchorX = enemyCenterX;
        p.anchorZ = 0;
        p.orbitRadius = 0.9 + (i % 9) * 0.44;
        p.orbitAngle = u * Math.PI * 10;
        p.orbitSpeed = 12.5 + (i % 4) * 2.2;
        p.x = p.anchorX + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.y = 0.35 + (i % 10) * 0.34;
        p.z = p.anchorZ + Math.sin(p.orbitAngle) * p.orbitRadius;
        p.vx = 0;
        p.vy = 1.6 + Math.random() * 1.9;
        p.vz = 0;
        p.sx = 0.56;
        p.sy = 0.14;
        p.sz = 0.18;
        p.rotY = -p.orbitAngle;
        p.rotZ = 0.18;
        p.delay = (i % 10) * 0.022;
        p.maxLife = 0.78 + Math.random() * 0.22;
        p.life = p.maxLife;
        p.gravity = 0;
        const col =
          i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fb923c' : '#93c5fd';
        ultColorTmp.set(col).multiplyScalar(1.7);
      } else {
        // EVISCERATE: criss-crossing crimson & violet shadow slash streaks bursting through target!
        const diagSign = i % 2 === 0 ? 1 : -1;
        const isSlash = i < 40;
        p.mode = isSlash ? 'streak' : 'ballistic';
        if (isSlash) {
          p.x = singleEnemySlot[0] - diagSign * 2.6;
          p.y = 1.45 + (i % 5 - 2) * 0.35 - diagSign * 1.1;
          p.z = singleEnemySlot[2] + (Math.random() - 0.5) * 0.65;
          p.vx = diagSign * (14.5 + Math.random() * 5.0);
          p.vy = diagSign * (5.6 + Math.random() * 2.4);
          p.vz = (Math.random() - 0.5) * 1.2;
          p.sx = 0.82;
          p.sy = 0.12;
          p.sz = 0.14;
          p.rotY = 0;
          p.rotZ = diagSign * 0.42;
          p.delay = (i % 8) * 0.036;
          p.maxLife = 0.34 + Math.random() * 0.12;
          p.gravity = 0;
        } else {
          const ang = Math.random() * Math.PI * 2;
          const spd = 3.8 + Math.random() * 5.2;
          p.x = singleEnemySlot[0] + (Math.random() - 0.5) * 0.5;
          p.y = 1.45 + (Math.random() - 0.5) * 0.9;
          p.z = singleEnemySlot[2] + (Math.random() - 0.5) * 0.5;
          p.vx = Math.cos(ang) * spd;
          p.vy = 1.8 + Math.random() * 3.8;
          p.vz = Math.sin(ang) * spd;
          p.sx = 0.22;
          p.sy = 0.22;
          p.sz = 0.22;
          p.rotY = Math.random() * Math.PI;
          p.rotZ = Math.random() * Math.PI;
          p.delay = 0.12 + (i % 6) * 0.03;
          p.maxLife = 0.62 + Math.random() * 0.22;
          p.gravity = 5.2;
        }
        p.life = p.maxLife;
        const col =
          i % 3 === 0 ? '#e879f9' : i % 3 === 1 ? '#f43f5e' : '#ffffff';
        ultColorTmp.set(col).multiplyScalar(1.75);
      }

      mesh.setColorAt(i, ultColorTmp);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [battle.vfx, battle.enemies, party, isPortrait]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (paused || !mesh || !activeRef.current) return;
    const vfx = battle.vfx;
    const speedScale = battleSpeed === 2 ? 1.65 : 1.0;
    const cutInMs = vfx?.cutInDurationMs ?? 0;
    const castLeadMs = cutInMs * 0.34;
    const rawAgeMs = vfx ? performance.now() - startMsRef.current : 99000;

    if (rawAgeMs < castLeadMs) {
      for (let i = 0; i < ULT_PARTICLE_COUNT; i++) {
        ultDummy.position.set(ARENA_X, -25, 0);
        ultDummy.scale.setScalar(0.001);
        ultDummy.updateMatrix();
        mesh.setMatrixAt(i, ultDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return;
    }

    const hitStopMs = vfx?.hitStopMs ?? 0;
    const impactStopAt = cutInMs * 0.52;
    if (
      hitStopMs > 0 &&
      rawAgeMs >= impactStopAt &&
      rawAgeMs < impactStopAt + hitStopMs
    ) {
      return;
    }

    const dt = Math.min(delta, 0.05) * speedScale;
    const arr = particlesRef.current;
    let anyAlive = false;

    for (let i = 0; i < ULT_PARTICLE_COUNT; i++) {
      const p = arr[i];
      if (p.delay > 0) {
        p.delay = Math.max(0, p.delay - dt);
        ultDummy.position.set(ARENA_X, -25, 0);
        ultDummy.scale.setScalar(0.001);
        ultDummy.updateMatrix();
        mesh.setMatrixAt(i, ultDummy.matrix);
        anyAlive = true;
        continue;
      }
      if (p.life > 0) {
        anyAlive = true;
        p.life = Math.max(0, p.life - dt);
        const ratio = p.life / Math.max(0.01, p.maxLife);

        if (p.mode === 'vortex' || p.mode === 'pillar') {
          p.orbitAngle += p.orbitSpeed * dt;
          if (p.mode === 'vortex') {
            p.orbitRadius += dt * 1.45;
          }
          p.x = p.anchorX + Math.cos(p.orbitAngle) * p.orbitRadius;
          p.z =
            p.anchorZ +
            Math.sin(p.orbitAngle) *
              p.orbitRadius *
              (p.mode === 'pillar' ? 0.8 : 1.0);
          p.y += p.vy * dt;
          p.rotY = -p.orbitAngle;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= p.gravity * dt;
          // Bounce falling meteor embers briskly off the stone battle platform!
          if (p.mode === 'ballistic' && p.y < 0.14 && p.vy < 0) {
            p.y = 0.14;
            p.vy = -p.vy * 0.42;
            p.vx *= 0.65;
            p.vz *= 0.65;
          }
        }

        const fadeScale =
          ratio < 0.25 ? ratio / 0.25 : ratio > 0.88 ? (1 - ratio) / 0.12 : 1.0;
        const sc = Math.max(0.001, fadeScale);
        ultDummy.position.set(p.x, Math.max(0.08, p.y), p.z);
        ultDummy.rotation.set(0, p.rotY, p.rotZ);
        ultDummy.scale.set(p.sx * sc, p.sy * sc, p.sz * sc);
      } else {
        ultDummy.position.set(ARENA_X, -25, 0);
        ultDummy.scale.setScalar(0.001);
      }
      ultDummy.updateMatrix();
      mesh.setMatrixAt(i, ultDummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (!anyAlive) activeRef.current = false;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, ULT_PARTICLE_COUNT]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * Region-Matched Layered Pixel-Art Parallax Backdrop behind the 3D Battle Arena.
 * Fills the entire portrait & landscape skyline with crisp NearestFilter pixel-art skies,
 * drifting clouds/moonlit fog/glowing ash haze, distant silhouettes, and mid-ground ridges,
 * and smoothly dims during Level-4 Signature Skill cut-ins.
 */
function BattleParallaxBackdrop({
  battle,
  paused,
}: {
  battle: BattleState;
  paused: boolean;
}) {
  const theme = resolveBattleBackdropTheme(
    battle.region,
    battle.dungeonId,
    battle.battleBiome,
    battle.isOcean,
  );
  const backdrop = useMemo(() => getBattleBackdropSet(theme), [theme]);
  const backdropGroupRef = useRef<THREE.Group>(null);

  // Dispose transient battle parallax backdrop CanvasTextures, geometries & materials on unmount or biome switch
  useEffect(() => {
    const grp = backdropGroupRef.current;
    return () => {
      disposeBattleBackdropSet(theme);
      disposeTransientObjectTree(grp);
    };
  }, [theme]);

  const cloudMeshRef = useRef<THREE.Mesh>(null);
  const farMeshRef = useRef<THREE.Mesh>(null);
  const midMeshRef = useRef<THREE.Mesh>(null);
  const mistMeshRef = useRef<THREE.Mesh>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const cloudMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const farMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const midMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const mistMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({clock, camera}, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    // Gentle seamless horizontal scroll on drifting clouds, moonlit fog & glowing ash haze
    backdrop.cloudTex.offset.x =
      (backdrop.cloudTex.offset.x + dt * backdrop.cloudSpeed) % 1;
    backdrop.mistTex.offset.x =
      (backdrop.mistTex.offset.x - dt * backdrop.mistSpeed + 1) % 1;

    // Subtle HD-2D parallax depth shift responding to battle camera shake + gentle idle sway
    const camDx = camera.position.x - ARENA_X;
    const idleSway = Math.sin(t * 0.28) * 0.65;
    if (cloudMeshRef.current) {
      cloudMeshRef.current.position.x = (camDx + idleSway) * 0.14;
    }
    if (farMeshRef.current) {
      farMeshRef.current.position.x = (camDx + idleSway) * 0.24;
    }
    if (midMeshRef.current) {
      midMeshRef.current.position.x = (camDx + idleSway) * 0.42;
    }
    if (mistMeshRef.current) {
      mistMeshRef.current.position.x = (camDx + idleSway) * 0.56;
    }

    // Dim the parallax sky & silhouettes dramatically during Level-4 Signature Skill cut-ins
    const dim = computeUltimateDimFactor(battle.vfx);
    backdropTintTmp.copy(backdropWhiteColor).lerp(backdropDimColor, dim * 0.85);
    const tintBlend = Math.min(1, dt * 14);
    if (skyMatRef.current) skyMatRef.current.color.lerp(backdropTintTmp, tintBlend);
    if (cloudMatRef.current) cloudMatRef.current.color.lerp(backdropTintTmp, tintBlend);
    if (farMatRef.current) farMatRef.current.color.lerp(backdropTintTmp, tintBlend);
    if (midMatRef.current) midMatRef.current.color.lerp(backdropTintTmp, tintBlend);
    if (mistMatRef.current) mistMatRef.current.color.lerp(backdropTintTmp, tintBlend);
  });

  return (
    <group ref={backdropGroupRef} position={[0, 0, 0]}>
      {/* Layer 0: Ultrawide-Seamless 16-bit Dithered Sky Curtain (extends past 32:9 frustum with zero left/right edges) */}
      <mesh position={BATTLE_BACKDROP_LAYOUT.sky.position}>
        <planeGeometry args={BATTLE_BACKDROP_LAYOUT.sky.size} />
        <meshBasicMaterial
          ref={skyMatRef}
          map={backdrop.skyTex}
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Layer 1: Ultrawide Drifting Pixel Clouds / Moonlit Fog Ribbons / Glowing Volcanic Ash Plumes */}
      <mesh ref={cloudMeshRef} position={BATTLE_BACKDROP_LAYOUT.clouds.position}>
        <planeGeometry args={BATTLE_BACKDROP_LAYOUT.clouds.size} />
        <meshBasicMaterial
          ref={cloudMatRef}
          map={backdrop.cloudTex}
          transparent
          opacity={backdrop.cloudOpacity}
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Layer 2: Ultrawide Distant Misty Pine Ridges / Ruined Stone Arches / Jagged Volcanic Peaks */}
      <mesh ref={farMeshRef} position={BATTLE_BACKDROP_LAYOUT.farRidge.position}>
        <planeGeometry args={BATTLE_BACKDROP_LAYOUT.farRidge.size} />
        <meshBasicMaterial
          ref={farMatRef}
          map={backdrop.farRidgeTex}
          alphaTest={0.08}
          transparent
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Layer 3: Ultrawide Mid-Ground Scenic Silhouette Ridge matching foreground tree pixel density */}
      <mesh ref={midMeshRef} position={BATTLE_BACKDROP_LAYOUT.midRidge.position}>
        <planeGeometry args={BATTLE_BACKDROP_LAYOUT.midRidge.size} />
        <meshBasicMaterial
          ref={midMatRef}
          map={backdrop.midRidgeTex}
          alphaTest={0.08}
          transparent
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Layer 4: Ultrawide Low Drifting Ground Mist / Moonlit Fog / Glowing Amber Ash Haze */}
      <mesh ref={mistMeshRef} position={BATTLE_BACKDROP_LAYOUT.mist.position}>
        <planeGeometry args={BATTLE_BACKDROP_LAYOUT.mist.size} />
        <meshBasicMaterial
          ref={mistMatRef}
          map={backdrop.mistTex}
          transparent
          opacity={backdrop.mistOpacity}
          fog={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Pulsing crimson/amber Boss Charge Telegraph aura around a Shrine Boss charging
 * its party-wide special attack. Immediately disappears when Shield Break disrupts
 * the charge (`enemy.chargingSpecial` becomes false).
 */
function BossChargeTelegraphAura({
  scale,
  paused,
}: {
  scale: number;
  paused: boolean;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const shellRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const pulse = 1 + Math.sin(t * 7.5) * 0.1;
    if (ringRef.current) {
      ringRef.current.scale.set(pulse, pulse, 1);
      ringRef.current.rotation.z = t * 1.8;
    }
    if (outerRingRef.current) {
      const wave = (t * 1.65) % 1;
      const sc = 0.92 + wave * 0.68;
      outerRingRef.current.scale.set(sc, sc, 1);
      outerRingRef.current.rotation.z = -t * 1.4;
    }
    if (shellRef.current) {
      shellRef.current.rotation.y = t * 2.1;
      shellRef.current.rotation.x = Math.sin(t * 3.0) * 0.22;
      const s = 0.96 + Math.sin(t * 8.5) * 0.08;
      shellRef.current.scale.setScalar(s);
    }
  });

  return (
    <group>
      <mesh
        ref={ringRef}
        position={[0, 0.08, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.15 * scale, 1.54 * scale, 24]} />
        <meshBasicMaterial
          color="#f97316"
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        ref={outerRingRef}
        position={[0, 0.07, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45 * scale, 1.66 * scale, 24]} />
        <meshBasicMaterial
          color="#fde047"
          toneMapped={false}
          transparent
          opacity={0.72}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={shellRef} position={[0, 1.35 * scale, 0]}>
        <icosahedronGeometry args={[1.05 * scale, 1]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#f97316"
          emissiveIntensity={1.95}
          toneMapped={false}
          transparent
          opacity={0.34}
          wireframe
        />
      </mesh>
    </group>
  );
}

/**
 * Crisp amber-gold ground vulnerability ring beneath a Shield Broken enemy
 * signaling its active 1.35x damage & 1-turn stun tactical window.
 */
function BrokenVulnerabilityRing({
  scale,
  paused,
}: {
  scale: number;
  paused: boolean;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (paused || !ringRef.current) return;
    const t = clock.getElapsedTime();
    const s = 0.96 + Math.sin(t * 6.5) * 0.07;
    ringRef.current.scale.set(s, s, 1);
    ringRef.current.rotation.z = -t * 1.4;
  });

  return (
    <mesh
      ref={ringRef}
      position={[0, 0.07, 0]}
      rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.92 * scale, 1.24 * scale, 16]} />
      <meshBasicMaterial
        color="#fde047"
        toneMapped={false}
        transparent
        opacity={0.82}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

export function BattleArena3D({
  party,
  battle,
  battleSpeed = 1,
  highlightedEnemyIdx = null,
  showLabels,
  paused,
  enemyPlateElsRef,
  vfxFloatElRef,
  onSelectEnemy,
  onHoverEnemy,
}: {
  party: HeroMember[];
  battle: BattleState;
  battleSpeed?: 1 | 2;
  highlightedEnemyIdx?: number | null;
  showLabels: boolean;
  paused: boolean;
  enemyPlateElsRef: MutableRefObject<Array<HTMLButtonElement | null>>;
  vfxFloatElRef: MutableRefObject<HTMLDivElement | null>;
  onSelectEnemy: (index: number) => void;
  onHoverEnemy?: (index: number | null) => void;
}) {
  const arenaRootRef = useRef<THREE.Group>(null);
  const size = useThree((s) => s.size);
  const isPortrait = size.width < size.height;
  const heroRefs = useRef<Array<THREE.Group | null>>([null, null, null, null]);

  // Explicitly dispose all transient battle stage geometries, materials & transient textures on unmount
  useEffect(() => {
    const root = arenaRootRef.current;
    return () => {
      disposeTransientObjectTree(root);
    };
  }, []);
  const enemyRefs = useRef<Array<THREE.Group | null>>([null, null, null]);
  const [hitFlashOn, setHitFlashOn] = useState(false);
  const [swingActive, setSwingActive] = useState(false);
  const [floatStage, setFloatStage] = useState<'idle' | 'show' | 'fade'>('idle');

  // Crisp timed step-forward/weapon-swing, hit-flash & fading floating numbers at 1x and 2x speed
  const vfxId = battle.vfx?.id ?? 0;
  const vfxCutInMs = battle.vfx?.isUltimate ? (battle.vfx.cutInDurationMs ?? 0) : 0;
  useEffect(() => {
    if (!vfxId) {
      setHitFlashOn(false);
      setSwingActive(false);
      setFloatStage('idle');
      return;
    }
    setSwingActive(true);
    const stopPad = battle.vfx?.hitStopMs ?? 0;
    const impactLeadMs = vfxCutInMs > 0 ? Math.round(vfxCutInMs * 0.48) : 0;
    const flashMs = impactLeadMs + (battleSpeed === 2 ? 170 : 280) + stopPad;
    const swingMs = impactLeadMs + (battleSpeed === 2 ? 340 : 580) + stopPad;
    const fadeStartMs = impactLeadMs + (battleSpeed === 2 ? 290 : 540) + stopPad;
    const endMs = impactLeadMs + (battleSpeed === 2 ? 430 : 820) + stopPad;

    const timers: number[] = [];
    if (impactLeadMs > 0) {
      setHitFlashOn(false);
      setFloatStage('idle');
      timers.push(
        window.setTimeout(() => {
          setHitFlashOn(true);
          setFloatStage('show');
        }, impactLeadMs),
      );
    } else {
      setHitFlashOn(true);
      setFloatStage('show');
    }

    timers.push(window.setTimeout(() => setHitFlashOn(false), flashMs));
    timers.push(window.setTimeout(() => setSwingActive(false), swingMs));
    timers.push(window.setTimeout(() => setFloatStage('fade'), fadeStartMs));
    timers.push(window.setTimeout(() => setFloatStage('idle'), endMs));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [vfxId, battleSpeed, battle.vfx?.hitStopMs, vfxCutInMs]);

  const currentActor = battle.turnOrder[battle.turnCursor];
  const activeHeroId =
    currentActor?.side === 'hero' && battle.phase !== 'VICTORY_BANNER'
      ? currentActor.id
      : null;

  const isSelectingEnemy =
    battle.phase === 'SELECT_TARGET' &&
    (battle.pendingAction?.type === 'attack' ||
      (battle.pendingAction?.type === 'skill' &&
        battle.pendingAction.skill.target === 'single_enemy'));

  const isVictoryPhase = battle.phase === 'VICTORY_BANNER';
  const survivorIds = battle.rewards?.survivorIds;

  // 3-Beat 16-bit Step-Forward -> Hold/Swing -> Step-Back animation + Screen-Clamped Overhead Plates
  useFrame(({camera, size: viewSize}) => {
    const portraitNow = viewSize.width < viewSize.height;
    const vfx = battle.vfx;
    const rawAgeMs = vfx ? performance.now() - vfx.timestamp : 99000;
    const hitStopMs = vfx?.hitStopMs ?? 0;
    const inHitStop = Boolean(vfx && hitStopMs > 0 && rawAgeMs < hitStopMs);

    const cutInMs = vfx?.isUltimate ? (vfx.cutInDurationMs ?? 0) : 0;
    const impactLeadMs = cutInMs > 0 ? cutInMs * 0.48 : 0;
    const inUltHitStop = Boolean(
      vfx &&
        hitStopMs > 0 &&
        rawAgeMs >= impactLeadMs &&
        rawAgeMs < impactLeadMs + hitStopMs,
    );

    if (!paused && !(cutInMs > 0 ? inUltHitStop : inHitStop)) {
      const speedFactor = battleSpeed === 2 ? 1.55 : 1.0;
      const elapsed = vfx
        ? (Math.max(0, rawAgeMs - (rawAgeMs >= impactLeadMs ? hitStopMs : 0)) /
            1000) *
          speedFactor
        : 99;
      const holdExtraSec = (cutInMs / 1000) * speedFactor * 0.68;
      const holdEnd = 0.44 + holdExtraSec;
      const stepTotal = 0.64 + holdExtraSec;

      // 3-beat trapezoid step curve (extended seamlessly during Level-4 Signature Cut-In):
      // 0.00..0.13s = brisk step forward, 0.13..holdEnd = dramatic cut-in & swing hold, holdEnd..stepTotal = step back
      let heroStepForward = 0;
      let heroStepHop = 0;
      if (elapsed < 0.13) {
        const u = elapsed / 0.13;
        heroStepForward = u;
        heroStepHop = Math.sin(u * Math.PI) * 0.24;
      } else if (elapsed < holdEnd) {
        heroStepForward = 1;
        heroStepHop = 0;
      } else if (elapsed < stepTotal) {
        const u = (elapsed - holdEnd) / 0.2;
        heroStepForward = 1 - u;
        heroStepHop = Math.sin(u * Math.PI) * 0.2;
      }

      const postImpactSec =
        vfx && rawAgeMs >= impactLeadMs
          ? (Math.max(0, rawAgeMs - impactLeadMs - hitStopMs) / 1000) *
            speedFactor
          : 99;
      const recoilPulse =
        postImpactSec < 0.36 ? Math.sin((postImpactSec / 0.36) * Math.PI) : 0;

      party.forEach((hero, i) => {
        const grp = heroRefs.current[i];
        if (!grp) return;
        const base = getHeroSlot(i, portraitNow);
        const isTurn = hero.id === activeHeroId && hero.hp > 0;
        const isActing =
          vfx?.actorSide === 'hero' &&
          vfx.actorIndex === i &&
          elapsed < stepTotal;
        const isHit =
          vfx?.targetSide === 'hero' &&
          (vfx.targetIndex === i || vfx.targetIndex === 'all') &&
          vfx.kind !== 'heal' &&
          vfx.kind !== 'buff' &&
          postImpactSec < 0.36;

        const stepDist = portraitNow
          ? vfx?.kind === 'melee'
            ? 1.65
            : 0.95
          : vfx?.kind === 'melee'
            ? 2.45
            : 1.45;
        const targetX =
          base[0] +
          (isTurn && !isVictoryPhase ? (portraitNow ? 0.42 : 0.62) : 0) +
          (isActing ? heroStepForward * stepDist : 0) -
          (isHit ? recoilPulse * 0.42 : 0);

        grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, 0.28);
        grp.position.y = isActing ? heroStepHop : 0;
        grp.position.z = base[2];
      });

      battle.enemies.forEach((enemy, i) => {
        const grp = enemyRefs.current[i];
        if (!grp) return;
        const base = getEnemySlot(i, battle.enemies.length, portraitNow);
        const isActing =
          vfx?.actorSide === 'enemy' && vfx.actorIndex === i && elapsed < 0.48;
        const isHit =
          vfx?.targetSide === 'enemy' &&
          (vfx.targetIndex === i || vfx.targetIndex === 'all') &&
          postImpactSec < 0.36;

        const enemyLunge =
          elapsed < 0.48 ? Math.sin((elapsed / 0.48) * Math.PI) : 0;
        const lungeDist = portraitNow ? 1.05 : 1.65;
        const targetX =
          base[0] -
          (isActing ? enemyLunge * lungeDist : 0) +
          (isHit ? recoilPulse * 0.45 : 0);
        grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, 0.24);
        grp.position.z = base[2];
      });
    }

    // ------------------------------------------------------------------------
    // SCREEN-SPACE ENEMY OVERHEAD PLATE PROJECTION, COLLISION AVOIDANCE & CLAMPING
    // Guarantees centered alignment above each enemy, zero overlap, zero sprite covering,
    // and zero right/left/top/bottom viewport clipping on every portrait & landscape screen!
    // ------------------------------------------------------------------------
    camera.updateMatrixWorld();
    const vw = viewSize.width;
    const vh = viewSize.height;
    const edgePadX = 10;
    const safeTopY = portraitNow ? 114 : 62;
    const safeBottomY = vh - (portraitNow ? 168 : 144);

    let activeCount = 0;
    for (let i = 0; i < battle.enemies.length; i++) {
      const enemy = battle.enemies[i];
      const el = enemyPlateElsRef.current[i];
      const grp = enemyRefs.current[i];
      if (!el) continue;
      if (!showLabels || enemy.hp <= 0 || !grp) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const dispH = getMonsterDisplayHeight(enemy.templateId, enemy.scale);
      const halfSpanW = dispH * 0.36;

      // Project sprite top-center
      projVec.set(grp.position.x, dispH + 0.12, grp.position.z).project(camera);
      const topX = (projVec.x * 0.5 + 0.5) * vw;
      const topY = (-projVec.y * 0.5 + 0.5) * vh;

      // Project sprite feet & horizontal extent for sprite-avoidance bounding box
      projVec.set(grp.position.x, 0, grp.position.z).project(camera);
      const botY = (-projVec.y * 0.5 + 0.5) * vh;
      projVec
        .set(grp.position.x - halfSpanW, dispH * 0.5, grp.position.z)
        .project(camera);
      const spLeft = (projVec.x * 0.5 + 0.5) * vw;
      projVec
        .set(grp.position.x + halfSpanW, dispH * 0.5, grp.position.z)
        .project(camera);
      const spRight = (projVec.x * 0.5 + 0.5) * vw;

      const pw = el.offsetWidth || 92;
      const ph = el.offsetHeight || 22;

      const slot = plateLayouts[activeCount];
      slot.idx = i;
      slot.w = pw;
      slot.h = ph;
      slot.spriteLeft = Math.min(spLeft, spRight);
      slot.spriteRight = Math.max(spLeft, spRight);
      slot.spriteTop = Math.min(topY, botY);
      slot.spriteBottom = Math.max(topY, botY);
      // Anchor directly centered above the enemy sprite with clean 6px vertical gap
      slot.cx = THREE.MathUtils.clamp(
        topX,
        edgePadX + pw * 0.5,
        vw - edgePadX - pw * 0.5,
      );
      slot.cy = THREE.MathUtils.clamp(
        slot.spriteTop - ph * 0.5 - 6,
        safeTopY + ph * 0.5,
        safeBottomY - ph * 0.5,
      );
      activeCount++;
    }

    // Iterative pairwise collision avoidance between enemy plates & sibling sprites
    if (activeCount > 1) {
      // Sort top-to-bottom so higher plates rise cleanly and lower plates yield without covering heads
      for (let a = 0; a < activeCount - 1; a++) {
        for (let b = a + 1; b < activeCount; b++) {
          if (plateLayouts[b].cy < plateLayouts[a].cy) {
            const tmp = plateLayouts[a];
            plateLayouts[a] = plateLayouts[b];
            plateLayouts[b] = tmp;
          }
        }
      }

      const gapX = 6;
      const gapY = 5;
      for (let pass = 0; pass < 4; pass++) {
        // 1. Resolve plate-vs-plate overlaps
        for (let a = 0; a < activeCount; a++) {
          const pa = plateLayouts[a];
          for (let b = a + 1; b < activeCount; b++) {
            const pb = plateLayouts[b];
            const minDx = (pa.w + pb.w) * 0.5 + gapX;
            const minDy = (pa.h + pb.h) * 0.5 + gapY;
            const dx = pb.cx - pa.cx;
            const dy = pb.cy - pa.cy;
            if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
              const pushY = minDy - Math.abs(dy);
              // Prefer lifting the upper plate higher (never pushing a lower plate down onto its sprite!)
              const roomUp = pa.cy - (safeTopY + pa.h * 0.5);
              if (roomUp >= pushY) {
                pa.cy -= pushY;
              } else {
                pa.cy = safeTopY + pa.h * 0.5;
                const rem = pushY - roomUp;
                // Spread horizontally inward if vertical headroom is tight
                const dir = dx >= 0 ? 1 : -1;
                pa.cx -= dir * Math.min(18, rem * 0.8);
                pb.cx += dir * Math.min(14, rem * 0.5);
                pb.cy += rem * 0.45;
              }
            }
          }
        }

        // 2. Ensure no plate drifts down to cover a sibling enemy's upper body/head
        for (let a = 0; a < activeCount; a++) {
          const pa = plateLayouts[a];
          for (let b = 0; b < activeCount; b++) {
            if (a === b) continue;
            const sb = plateLayouts[b];
            const pLeft = pa.cx - pa.w * 0.5;
            const pRight = pa.cx + pa.w * 0.5;
            const pTop = pa.cy - pa.h * 0.5;
            const pBot = pa.cy + pa.h * 0.5;
            const headBot = sb.spriteTop + (sb.spriteBottom - sb.spriteTop) * 0.45;
            if (
              pRight > sb.spriteLeft + 4 &&
              pLeft < sb.spriteRight - 4 &&
              pBot > sb.spriteTop + 2 &&
              pTop < headBot
            ) {
              // Lift plate cleanly above the overlapped sibling head
              pa.cy = Math.min(pa.cy, sb.spriteTop - pa.h * 0.5 - 5);
            }
          }
          // Re-clamp strictly inside viewport safe bounds after each pass
          pa.cx = THREE.MathUtils.clamp(
            pa.cx,
            edgePadX + pa.w * 0.5,
            vw - edgePadX - pa.w * 0.5,
          );
          pa.cy = THREE.MathUtils.clamp(
            pa.cy,
            safeTopY + pa.h * 0.5,
            safeBottomY - pa.h * 0.5,
          );
        }
      }
    }

    // Apply resolved pixel positions directly to DOM nodes (zero React re-renders!)
    for (let k = 0; k < activeCount; k++) {
      const p = plateLayouts[k];
      const el = enemyPlateElsRef.current[p.idx];
      if (!el) continue;
      el.style.transform = `translate3d(${Math.round(p.cx - p.w * 0.5)}px, ${Math.round(p.cy - p.h * 0.5)}px, 0)`;
      el.style.opacity = '1';
      el.style.pointerEvents = isSelectingEnemy ? 'auto' : 'none';
    }

    // Project & viewport-clamp the floating impact / heal number so wide callouts never clip off-screen
    const floatEl = vfxFloatElRef.current;
    if (floatEl) {
      if (showLabels && vfx && floatStage !== 'idle') {
        let fx = ARENA_X;
        let fy = 2.8;
        let fz = 0;
        if (vfx.targetIndex === 'all') {
          fx =
            vfx.targetSide === 'enemy'
              ? ARENA_X + (portraitNow ? 1.65 : 2.8)
              : ARENA_X - (portraitNow ? 2.35 : 3.7);
          fy = 2.95;
          fz = 0;
        } else if (vfx.targetSide === 'enemy') {
          const eGrp = enemyRefs.current[vfx.targetIndex];
          const eObj = battle.enemies[vfx.targetIndex];
          const s = getEnemySlot(
            vfx.targetIndex,
            battle.enemies.length,
            portraitNow,
          );
          fx = eGrp ? eGrp.position.x : s[0];
          fz = eGrp ? eGrp.position.z : s[2];
          fy = eObj
            ? getMonsterDisplayHeight(eObj.templateId, eObj.scale) * 0.72 + 0.5
            : 2.8;
        } else {
          const hGrp = heroRefs.current[vfx.targetIndex];
          const s = getHeroSlot(vfx.targetIndex, portraitNow);
          fx = hGrp ? hGrp.position.x : s[0];
          fz = hGrp ? hGrp.position.z : s[2];
          fy = 2.6;
        }
        projVec.set(fx, fy, fz).project(camera);
        const sx = (projVec.x * 0.5 + 0.5) * vw;
        const sy = (-projVec.y * 0.5 + 0.5) * vh;
        const fw = floatEl.offsetWidth || 110;
        const fh = floatEl.offsetHeight || 36;
        const clampedX = THREE.MathUtils.clamp(
          sx,
          edgePadX + fw * 0.5,
          vw - edgePadX - fw * 0.5,
        );
        const clampedY = THREE.MathUtils.clamp(
          sy,
          safeTopY + fh * 0.5,
          safeBottomY - fh * 0.5,
        );
        const liftY = floatStage === 'fade' ? -14 : 0;
        floatEl.style.transform = `translate3d(${Math.round(clampedX - fw * 0.5)}px, ${Math.round(clampedY - fh * 0.5 + liftY)}px, 0)`;
        floatEl.style.opacity = floatStage === 'fade' ? '0' : '1';
      } else {
        floatEl.style.opacity = '0';
      }
    }
  });

  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const battleRegion = battle.region;
  const isBossBattle = battle.isBoss;
  const isDungeonBattle = Boolean(battle.dungeonId);
  const isOceanBattle = Boolean(battle.isOcean || battle.battleBiome === 'ocean');
  const isFrostBattle = battle.battleBiome === 'frostpeak';
  const isAtollBattle = battle.battleBiome === 'atoll';

  // Proportional low-frequency flagstone repeat (3x3) on the ~20-31m dungeon battle platform
  // (shared base dungeon textures are 1x1 for 6m cells in DungeonEnvironment)
  const dungeonArenaFloor = useMemo(() => {
    if (!battle.dungeonId) return null;
    const baseTex =
      battle.dungeonId === 'mossback_hollow'
        ? worldTex.dungeonMossTex
        : battle.dungeonId === 'sunken_crypt'
          ? worldTex.dungeonCryptTex
          : worldTex.dungeonCalderaTex;
    const baseBump =
      battle.dungeonId === 'mossback_hollow'
        ? worldTex.dungeonMossBump
        : battle.dungeonId === 'sunken_crypt'
          ? worldTex.dungeonCryptBump
          : worldTex.dungeonCalderaBump;
    const tex = baseTex.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
    tex.userData.__transient = true;
    tex.needsUpdate = true;

    const bump = baseBump.clone();
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);
    bump.magFilter = THREE.NearestFilter;
    bump.minFilter = THREE.NearestFilter;
    bump.generateMipmaps = false;
    bump.anisotropy = 1;
    bump.userData.__transient = true;
    bump.needsUpdate = true;

    return {tex, bump};
  }, [battle.dungeonId, worldTex]);

  useEffect(() => {
    return () => {
      dungeonArenaFloor?.tex.dispose();
      dungeonArenaFloor?.bump.dispose();
    };
  }, [dungeonArenaFloor]);
  const arenaTorchLRef = useRef<THREE.PointLight>(null);
  const arenaTorchRRef = useRef<THREE.PointLight>(null);
  const casterSpotRef = useRef<THREE.PointLight>(null);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const dim = computeUltimateDimFactor(battle.vfx);
    const torchMult = 1 - dim * 0.58;
    const fL = 1 + Math.sin(t * 9.5) * 0.16 + Math.cos(t * 15.2) * 0.08;
    const fR = 1 + Math.sin(t * 10.3 + 2.1) * 0.16 + Math.cos(t * 14.1 + 1.1) * 0.08;
    if (arenaTorchLRef.current) {
      arenaTorchLRef.current.intensity = 22 * fL * torchMult;
    }
    if (arenaTorchRRef.current) {
      arenaTorchRRef.current.intensity = 22 * fR * torchMult;
    }

    // Dramatic Caster Spotlight illuminating the hero during Level-4 Signature Cut-Ins
    const spot = casterSpotRef.current;
    if (spot) {
      if (dim > 0.01 && battle.vfx?.actorSide === 'hero') {
        const hGrp = heroRefs.current[battle.vfx.actorIndex];
        const slot = getHeroSlot(battle.vfx.actorIndex, isPortrait);
        const hx = (hGrp ? hGrp.position.x : slot[0]) - ARENA_X;
        const hz = hGrp ? hGrp.position.z : slot[2];
        spot.position.set(hx + 0.6, 3.3, hz + 1.4);
        spot.color.set(battle.vfx.color || '#fde047');
        spot.intensity = dim * 36;
      } else {
        spot.intensity = 0;
      }
    }
  });

  const arenaLightColor =
    battleRegion === 4
      ? '#c978ff'
      : battleRegion === 3 || battle.dungeonId === 'volcanic_caldera'
        ? '#ff7d30'
        : isFrostBattle
          ? '#9ed4ff'
          : '#ffae4d';

  return (
    <group ref={arenaRootRef}>
      {/* Dedicated Region / Ocean / Island / Indoor-Dungeon 3D Battle Diorama Platform */}
      <group position={[ARENA_X, 0, 0]}>
        {/* Region-Matched Layered Pixel-Art Parallax Horizon Backdrop */}
        <BattleParallaxBackdrop battle={battle} paused={paused} />

        {/* Twin Flickering Diorama Rim Lights illuminating battleground floor, heroes & monsters */}
        <pointLight
          ref={arenaTorchLRef}
          position={[-6.8, 2.8, -5.2]}
          color={arenaLightColor}
          intensity={22}
          distance={16}
          decay={1.45}
          castShadow={false}
        />
        <pointLight
          ref={arenaTorchRRef}
          position={[6.8, 2.8, -5.2]}
          color={arenaLightColor}
          intensity={22}
          distance={16}
          decay={1.45}
          castShadow={false}
        />
        {/* Dramatic Hero Spotlight during Level-4 Signature Cut-In while arena ambient dims */}
        <pointLight
          ref={casterSpotRef}
          position={[-3.2, 3.3, 1.2]}
          color="#fde047"
          intensity={0}
          distance={12}
          decay={1.4}
          castShadow={false}
        />

        {/* Staggered Diorama Stone Rim beneath Battle Platform */}
        {!isOceanBattle && (
          <mesh position={[0, -0.78, 0]} receiveShadow>
            <cylinderGeometry args={[17.2, 18.6, 0.72, 16]} />
            <meshStandardMaterial
              map={worldTex.cliffWallTex}
              bumpMap={worldTex.cliffWallBump}
              bumpScale={0.34}
              roughness={0.95}
            />
          </mesh>
        )}
        <mesh position={[0, -0.25, 0]} receiveShadow>
          <cylinderGeometry args={[15.5, 17, 0.5, 16]} />
          {isOceanBattle ? (
            <meshStandardMaterial map={worldTex.lakeWaterTex} roughness={0.45} />
          ) : isFrostBattle ? (
            <meshStandardMaterial
              map={worldTex.frostFloorTex}
              bumpMap={worldTex.grassBump}
              bumpScale={0.26}
              roughness={0.88}
            />
          ) : isAtollBattle ? (
            <meshStandardMaterial
              map={worldTex.atollFloorTex}
              bumpMap={worldTex.ruinsBump}
              bumpScale={0.28}
              roughness={0.9}
            />
          ) : isDungeonBattle && dungeonArenaFloor ? (
            <meshStandardMaterial
              map={dungeonArenaFloor.tex}
              bumpMap={dungeonArenaFloor.bump}
              bumpScale={0.16}
              roughness={0.92}
            />
          ) : battleRegion === 1 ? (
            <meshStandardMaterial
              map={worldTex.grassTex}
              bumpMap={worldTex.grassBump}
              bumpScale={0.32}
              roughness={0.94}
            />
          ) : battleRegion === 2 ? (
            <meshStandardMaterial
              map={worldTex.ruinsFloorTex}
              bumpMap={worldTex.ruinsBump}
              bumpScale={0.34}
              roughness={0.95}
            />
          ) : battleRegion === 4 ? (
            <meshStandardMaterial
              map={worldTex.citadelFloorTex}
              bumpMap={worldTex.citadelBump}
              bumpScale={0.34}
              roughness={0.92}
            />
          ) : (
            <meshStandardMaterial
              map={worldTex.ridgeFloorTex}
              bumpMap={worldTex.ridgeBump}
              bumpScale={0.36}
              roughness={0.94}
            />
          )}
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[9.8, 24]} />
          <meshStandardMaterial
            map={
              isOceanBattle
                ? worldTex.timberTex
                : battleRegion === 1
                  ? worldTex.roadTex
                  : battleRegion === 2
                    ? worldTex.cobbleTex
                    : battleRegion === 4
                      ? worldTex.citadelFloorTex
                      : isDungeonBattle && dungeonArenaFloor
                        ? dungeonArenaFloor.tex
                        : worldTex.ridgeFloorTex
            }
            bumpMap={
              isOceanBattle
                ? worldTex.timberBump
                : battleRegion === 1
                  ? worldTex.roadBump
                  : battleRegion === 2
                    ? worldTex.cobbleBump
                    : battleRegion === 4
                      ? worldTex.citadelBump
                      : isDungeonBattle && dungeonArenaFloor
                        ? dungeonArenaFloor.bump
                        : worldTex.ridgeBump
            }
            bumpScale={isDungeonBattle ? 0.16 : 0.32}
            color={
              isOceanBattle
                ? '#9e7c58'
                : isFrostBattle
                  ? '#b4c4cf'
                  : isAtollBattle
                    ? '#bfa57a'
                    : isDungeonBattle
                      ? '#a8adb5'
                      : battleRegion === 1
                        ? '#b89a74'
                        : battleRegion === 2
                          ? '#919aa1'
                          : battleRegion === 4
                            ? '#9a8eb8'
                            : '#9c8678'
            }
            roughness={0.93}
          />
        </mesh>
        {/* Twin Glowing Perimeter Braziers / Lantern Posts casting warm pools into the battle arena */}
        {!isOceanBattle &&
          [
            [-6.8, -5.2],
            [6.8, -5.2],
          ].map(([lx, lz], idx) => (
            <group key={`al-${idx}`} position={[lx, 0, lz]}>
              <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.16, 0.24, 1.8, 6]} />
                <meshStandardMaterial color="#3c3a38" roughness={0.92} flatShading />
              </mesh>
              <mesh position={[0, 1.98, 0]}>
                <octahedronGeometry args={[0.28, 0]} />
                <meshStandardMaterial
                  color="#fff4c4"
                  emissive={arenaLightColor}
                  emissiveIntensity={2.75}
                  toneMapped={false}
                  flatShading
                />
              </mesh>
            </group>
          ))}

        {(battleRegion >= 2 || isBossBattle || isDungeonBattle || isOceanBattle) && (
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[8.8, 9.6, 28]} />
            <meshBasicMaterial
              color={
                isOceanBattle
                  ? '#38bdf8'
                  : isFrostBattle
                    ? '#7dd3fc'
                    : isAtollBattle
                      ? '#2dd4bf'
                      : battleRegion === 4
                        ? '#e879f9'
                        : battleRegion === 3
                          ? '#f97316'
                          : battleRegion === 2
                            ? '#a855f7'
                            : '#4ade80'
              }
              transparent
              opacity={isBossBattle ? 0.85 : 0.55}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {[
          [-15.5, -10.5],
          [-10, -8],
          [-6, -11],
          [0, -12],
          [6, -11],
          [10, -8],
          [15.5, -10.5],
          [-11, 2],
          [11, 2],
        ].map(([bx, bz], i) => {
          if (isOceanBattle) {
            return (
              <group key={i} position={[bx, 0, bz]}>
                <mesh position={[0, 1.4, 0]} castShadow>
                  <boxGeometry args={[0.7, 2.8, 0.7]} />
                  <meshStandardMaterial color="#5c3a21" roughness={0.9} />
                </mesh>
                <mesh position={[0, 2.9, 0]}>
                  <octahedronGeometry args={[0.36, 0]} />
                  <meshStandardMaterial
                    color="#7dd3fc"
                    emissive="#0284c7"
                    emissiveIntensity={1.4}
                    flatShading
                  />
                </mesh>
              </group>
            );
          }
          if (isFrostBattle) {
            return (
              <mesh key={i} position={[bx, 2.8, bz]} castShadow>
                <planeGeometry args={[4.2, 5.6]} />
                <meshStandardMaterial
                  map={worldTex.snowPineSprite}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.85}
                />
              </mesh>
            );
          }
          if (isAtollBattle) {
            return (
              <mesh key={i} position={[bx, 2.8, bz]} castShadow>
                <planeGeometry args={[4.2, 5.6]} />
                <meshStandardMaterial
                  map={i % 2 === 0 ? worldTex.palmSprite : worldTex.pillarSprite}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.88}
                />
              </mesh>
            );
          }
          if (battleRegion === 4) {
            return (
              <group key={i} position={[bx, 0, bz]}>
                <mesh position={[0, 3.0 + (i % 2) * 0.9, 0]} castShadow>
                  <boxGeometry args={[1.6, 6.0 + (i % 2) * 1.8, 1.6]} />
                  <meshStandardMaterial color="#1b1730" roughness={0.9} flatShading />
                </mesh>
                <mesh position={[0, 6.6 + (i % 2) * 0.9, 0]}>
                  <octahedronGeometry args={[0.62, 0]} />
                  <meshStandardMaterial
                    color="#f43f5e"
                    emissive="#c026d3"
                    emissiveIntensity={2.0}
                    flatShading
                  />
                </mesh>
              </group>
            );
          }
          if (isDungeonBattle) {
            const glow =
              battle.dungeonId === 'mossback_hollow'
                ? '#4ade80'
                : battle.dungeonId === 'sunken_crypt'
                  ? '#c084fc'
                  : '#fb923c';
            return (
              <group key={i} position={[bx, 0, bz]}>
                <mesh position={[0, 2.2 + (i % 2) * 0.6, 0]} castShadow>
                  <boxGeometry args={[1.5, 4.4 + (i % 2) * 1.2, 1.5]} />
                  <meshStandardMaterial
                    map={worldTex.stoneWallTex}
                    color={
                      battle.dungeonId === 'mossback_hollow'
                        ? '#36523e'
                        : battle.dungeonId === 'sunken_crypt'
                          ? '#3e445e'
                          : '#44332f'
                    }
                    roughness={0.92}
                  />
                </mesh>
                <mesh position={[0, 4.8 + (i % 2) * 0.6, 0]}>
                  <octahedronGeometry args={[0.44, 0]} />
                  <meshStandardMaterial
                    color={glow}
                    emissive={glow}
                    emissiveIntensity={1.8}
                    flatShading
                  />
                </mesh>
              </group>
            );
          }
          if (battleRegion === 2) {
            return (
              <group key={i} position={[bx, 0, bz]}>
                <mesh position={[0, 0.35, 0]} castShadow>
                  <boxGeometry args={[1.5, 0.7, 1.5]} />
                  <meshStandardMaterial color="#475569" roughness={0.9} flatShading />
                </mesh>
                <mesh position={[0, 2.0 + (i % 2) * 0.5, 0]} castShadow>
                  <cylinderGeometry args={[0.45, 0.55, 3.0 + (i % 2) * 1.0, 7]} />
                  <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
                </mesh>
                {i % 2 === 0 && (
                  <mesh position={[0, 4.3, 0]}>
                    <octahedronGeometry args={[0.48, 0]} />
                    <meshStandardMaterial
                      color="#c084fc"
                      emissive="#9333ea"
                      emissiveIntensity={1.6}
                      flatShading
                    />
                  </mesh>
                )}
              </group>
            );
          }
          if (battleRegion === 3) {
            return (
              <group key={i} position={[bx, 0, bz]}>
                <mesh position={[0, 2.2 + (i % 2) * 0.7, 0]} castShadow>
                  <coneGeometry args={[1.25, 4.4 + (i % 2) * 1.4, 5]} />
                  <meshStandardMaterial color="#292524" roughness={0.95} flatShading />
                </mesh>
                <mesh position={[0, 1.1, 0.9]}>
                  <octahedronGeometry args={[0.45, 0]} />
                  <meshStandardMaterial
                    color="#fb923c"
                    emissive="#ea580c"
                    emissiveIntensity={1.8}
                    flatShading
                  />
                </mesh>
              </group>
            );
          }
          return (
            <group key={i} position={[bx, 0, bz]}>
              <mesh position={[0, 2.8, 0]} castShadow>
                <planeGeometry args={[4.6, 5.6]} />
                <meshStandardMaterial
                  map={
                    i % 3 === 0
                      ? worldTex.autumnSprite
                      : i % 2 === 0
                        ? worldTex.oakSprite
                        : worldTex.pineSprite
                  }
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.9}
                />
              </mesh>
              {/* Layered miniature diorama foliage depth backdrop */}
              <mesh position={[0.25, 2.65, -0.35]} scale={[0.92, 0.94, 1]}>
                <planeGeometry args={[4.6, 5.6]} />
                <meshStandardMaterial
                  map={
                    i % 3 === 0
                      ? worldTex.autumnSprite
                      : i % 2 === 0
                        ? worldTex.oakSprite
                        : worldTex.pineSprite
                  }
                  color="#969c92"
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.94}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* 4 Heroes standing on left side facing +X */}
      {party.map((hero, i) => {
        const slot = getHeroSlot(i, isPortrait);
        const isActing = Boolean(
          swingActive &&
            battle.vfx?.actorSide === 'hero' &&
            battle.vfx.actorIndex === i,
        );
        const survivedVictory =
          isVictoryPhase &&
          (survivorIds ? survivorIds.includes(hero.id) : hero.hp > 0);
        const visuallyKO =
          hero.hp <= 0 ||
          (isVictoryPhase &&
            Boolean(survivorIds) &&
            !survivorIds!.includes(hero.id));

        return (
          <group
            key={hero.id}
            ref={(el) => {
              heroRefs.current[i] = el;
            }}
            position={slot}>
            <HeroVisual
              classId={hero.classId}
              skinColor={hero.skinColor}
              tunicColor={hero.tunicColor}
              pantsColor={hero.pantsColor}
              weaponId={hero.weaponId}
              armorId={hero.armorId}
              promoted={Boolean(hero.promoted)}
              rotation={[0, 0, 0]}
              billboard={false}
              state={
                survivedVictory
                  ? 'victory'
                  : isActing
                    ? 'action'
                    : 'idle'
              }
              victoryPhase={i * 0.72}
              swingActive={isActing}
              swingStartMs={battle.vfx?.timestamp ?? 0}
              swingKind={battle.vfx?.kind ?? 'melee'}
              swingColor={battle.vfx?.color ?? '#fde047'}
              swingHitStopMs={battle.vfx?.hitStopMs ?? 0}
              swingIsUltimate={Boolean(battle.vfx?.isUltimate)}
              swingCutInMs={
                battle.vfx?.isUltimate ? (battle.vfx.cutInDurationMs ?? 0) : 0
              }
              battleSpeed={battleSpeed}
              isKnockedOut={visuallyKO}
              isActiveTurn={hero.id === activeHeroId}
              isDefending={hero.defending}
              hasAegis={hero.defBuffTurns > 0}
              isLowHp={hero.hp > 0 && hero.hp / Math.max(1, hero.maxHp) < 0.25}
              inBattle
            />
          </group>
        );
      })}

      {/* Enemy creatures standing on right side facing -X (staggered depth & unique columns) */}
      {battle.enemies.map((enemy, i) => {
        if (enemy.hp <= 0) return null;
        const slot = getEnemySlot(i, battle.enemies.length, isPortrait);
        const isHit = Boolean(
          hitFlashOn &&
            battle.vfx &&
            battle.vfx.targetSide === 'enemy' &&
            (battle.vfx.targetIndex === i || battle.vfx.targetIndex === 'all'),
        );
        const isAttacking = Boolean(
          hitFlashOn &&
            battle.vfx &&
            battle.vfx.actorSide === 'enemy' &&
            battle.vfx.actorIndex === i,
        );

        return (
          <group
            key={enemy.uid}
            ref={(el) => {
              enemyRefs.current[i] = el;
            }}
            position={slot}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHoverEnemy?.(i);
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              onHoverEnemy?.(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isSelectingEnemy) onSelectEnemy(i);
            }}>
            {/* Boss Charge Telegraph Crimson/Amber Aura (instantly cancels on Shield Break!) */}
            {enemy.chargingSpecial && enemy.brokenTurns <= 0 && (
              <BossChargeTelegraphAura scale={enemy.scale} paused={paused} />
            )}
            {/* Shield Broken 1.35x Tactical Window Vulnerability Ring */}
            {enemy.brokenTurns > 0 && (
              <BrokenVulnerabilityRing scale={enemy.scale} paused={paused} />
            )}
            <MonsterVisual
              archetype={enemy.templateId}
              primaryColor={enemy.primaryColor}
              accentColor={enemy.accentColor}
              scale={enemy.scale}
              rotation={[0, 0, 0]}
              isHit={isHit}
              isAttacking={isAttacking}
              isTargeted={isSelectingEnemy}
              isHighlighted={highlightedEnemyIdx === i}
              isBroken={enemy.brokenTurns > 0}
            />
          </group>
        );
      })}

      <ElementalSpellVfx
        battle={battle}
        party={party}
        battleSpeed={battleSpeed}
        isPortrait={isPortrait}
        paused={paused}
      />
      <BattleVfxBurst
        battle={battle}
        battleSpeed={battleSpeed}
        isPortrait={isPortrait}
        paused={paused}
      />
      <UltimateSkillParticles
        battle={battle}
        party={party}
        battleSpeed={battleSpeed}
        isPortrait={isPortrait}
        paused={paused}
      />
    </group>
  );
}
