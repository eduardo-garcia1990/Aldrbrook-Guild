// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  getCombatStateOverlays,
  getEquippedWeaponSprite,
  getHeroPixelSprites,
  getSoftOvalShadowTexture,
  type HeroSpriteFacing,
} from './pixelSprites';
import type {HeroClassId} from './types';
import {
  getSharedAmbientQuadGeometry,
  sampleSpriteWarmth,
} from './worldLights';

// Pre-allocated scratch vectors for zero-GC camera billboarding & reactive lantern lighting
const tempWorldPos = new THREE.Vector3();
const tempLookTarget = new THREE.Vector3();

export interface HeroVisualProps {
  classId: HeroClassId;
  skinColor: string;
  tunicColor: string;
  pantsColor: string;
  weaponId?: string | null;
  armorId?: string | null;
  promoted?: boolean;
  state?: 'idle' | 'walk' | 'run' | 'action' | 'victory';
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
  isKnockedOut?: boolean;
  isActiveTurn?: boolean;
  isDefending?: boolean;
  hasAegis?: boolean;
  isLowHp?: boolean;
  inBattle?: boolean;
  billboard?: boolean;
  flipX?: boolean;
  facingDir?: HeroSpriteFacing;
  victoryPhase?: number;
  swingActive?: boolean;
  swingStartMs?: number;
  swingKind?: 'melee' | 'spell' | 'heal' | 'buff';
  swingColor?: string;
  swingHitStopMs?: number;
  swingIsUltimate?: boolean;
  swingCutInMs?: number;
  battleSpeed?: 1 | 2;
  justLeveledUp?: boolean;
  [key: string]: any;
}

/**
 * Crisp 16-bit pixel-art hero standing upright in 3D space with real 3D lighting,
 * alpha-tested shadows, frame-animated idle/walk/attack/victory sprites,
 * equipped weapon swing overlay in combat, and feet anchored at Y = 0.
 */
export const HeroVisual = forwardRef<THREE.Group, HeroVisualProps>(
  function HeroVisual(
    {
      classId,
      skinColor,
      tunicColor,
      pantsColor,
      weaponId = null,
      armorId = null,
      promoted = false,
      state = 'idle',
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      scale = 1,
      castShadow = true,
      isKnockedOut = false,
      isActiveTurn = false,
      isDefending = false,
      hasAegis = false,
      isLowHp = false,
      inBattle = false,
      billboard = true,
      flipX = false,
      facingDir = 'side',
      victoryPhase = 0,
      swingActive = false,
      swingStartMs = 0,
      swingKind = 'melee',
      swingColor = '#fde047',
      swingHitStopMs = 0,
      swingIsUltimate = false,
      swingCutInMs = 0,
      battleSpeed = 1,
      justLeveledUp = false,
    },
    ref,
  ) {
    const sprites = useMemo(
      () =>
        getHeroPixelSprites(
          classId,
          skinColor,
          tunicColor,
          pantsColor,
          weaponId,
          armorId,
          promoted,
        ),
      [classId, skinColor, tunicColor, pantsColor, weaponId, armorId, promoted],
    );

    const equippedWeapon = useMemo(
      () => getEquippedWeaponSprite(classId, weaponId, promoted),
      [classId, weaponId, promoted],
    );

    const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
    const stateOverlays = useMemo(() => getCombatStateOverlays(), []);
    const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);

    const spriteRootRef = useRef<THREE.Group>(null);
    const bodyBounceRef = useRef<THREE.Group>(null);
    const guardShieldRef = useRef<THREE.Group>(null);
    const guardBarrierMatRef = useRef<THREE.MeshBasicMaterial>(null);
    const sweatDropRef = useRef<THREE.Mesh>(null);
    const weaponPivotRef = useRef<THREE.Group>(null);
    const castOrbRef = useRef<THREE.Mesh>(null);
    const castHaloRef = useRef<THREE.Mesh>(null);
    const matRef = useRef<THREE.MeshStandardMaterial>(null);

    const isGuardingPose = Boolean(
      inBattle && (isDefending || hasAegis) && !isKnockedOut,
    );
    const isKneelingPose = Boolean(
      inBattle &&
        isLowHp &&
        !isKnockedOut &&
        !isDefending &&
        !swingActive &&
        state !== 'victory',
    );

    useFrame(({clock, camera}) => {
      const t = clock.getElapsedTime();

      if (spriteRootRef.current) {
        spriteRootRef.current.getWorldPosition(tempWorldPos);
        if (billboard) {
          tempLookTarget.set(
            camera.position.x,
            tempWorldPos.y,
            camera.position.z,
          );
          spriteRootRef.current.lookAt(tempLookTarget);
        }
      }

      // Compute battle physical attack lunge & combat stance body transforms (zero-GC)
      const speedScale = battleSpeed === 2 ? 1.65 : 1.0;
      const rawAgeMs = swingActive
        ? Math.max(0, performance.now() - swingStartMs)
        : 99000;
      const castDelayMs =
        swingIsUltimate && swingCutInMs > 0 ? swingCutInMs * 0.48 : 0;
      const postCastMs = Math.max(0, rawAgeMs - castDelayMs);
      const hitStopAnchor = 160 / speedScale;
      const effectivePostMs =
        swingHitStopMs > 0 && postCastMs >= hitStopAnchor
          ? postCastMs < hitStopAnchor + swingHitStopMs
            ? hitStopAnchor
            : postCastMs - swingHitStopMs
          : postCastMs;
      const inChargePose =
        swingActive &&
        swingIsUltimate &&
        swingCutInMs > 0 &&
        rawAgeMs < castDelayMs;
      const swingAge = inChargePose
        ? 0.06
        : (effectivePostMs / 1000) * speedScale;

      if (bodyBounceRef.current) {
        if (state === 'victory' && !isKnockedOut) {
          // Looping 16-bit victory celebration bounce (extra springy for newly leveled-up heroes!)
          const hopAmp = justLeveledUp ? 0.62 : 0.44;
          const hopWave = Math.abs(Math.sin(t * (justLeveledUp ? 6.8 : 5.6) + victoryPhase));
          bodyBounceRef.current.position.set(0, hopWave * hopAmp, 0);
          bodyBounceRef.current.rotation.set(0, 0, 0);
          const stretch = 1 + (hopWave > 0.72 ? 0.06 : 0) * (justLeveledUp ? 1.4 : 1);
          bodyBounceRef.current.scale.set(1 / Math.sqrt(stretch), stretch, 1);
        } else if (
          inBattle &&
          swingActive &&
          swingKind === 'melee' &&
          !isKnockedOut
        ) {
          // Crisp 3-beat physical attack step-forward lunge: coil -> explosive forward lunge -> settle
          let lungeX = 0;
          let lungeY = 0;
          let leanZ = 0;
          let sx = 1;
          let sy = 1;
          if (inChargePose) {
            // Coiled anticipation crouch during Level-4 cut-in before exploding forward
            lungeX = -0.14;
            leanZ = 0.1;
            sx = 1.05;
            sy = 0.94;
          } else if (swingAge < 0.08) {
            const u = swingAge / 0.08;
            lungeX = -0.15 * u;
            leanZ = 0.1 * u;
            sx = 1 + 0.05 * u;
            sy = 1 - 0.06 * u;
          } else if (swingAge < 0.28) {
            const u = (swingAge - 0.08) / 0.2;
            const punch = 1 - Math.pow(1 - u, 3);
            lungeX = THREE.MathUtils.lerp(-0.15, 0.56, punch);
            lungeY = Math.sin(u * Math.PI) * 0.18;
            leanZ = THREE.MathUtils.lerp(0.1, -0.18, punch);
            sx = 1 + Math.sin(u * Math.PI) * 0.09;
            sy = 1 - Math.sin(u * Math.PI) * 0.05;
          } else if (swingAge < 0.54) {
            const u = (swingAge - 0.28) / 0.26;
            const ease = u * u;
            lungeX = THREE.MathUtils.lerp(0.56, 0, ease);
            leanZ = THREE.MathUtils.lerp(-0.18, 0, ease);
          }
          bodyBounceRef.current.position.set(lungeX, lungeY, 0);
          bodyBounceRef.current.rotation.set(0, 0, leanZ);
          bodyBounceRef.current.scale.set(sx, sy, 1);
        } else if (isKneelingPose) {
          // Low-HP (<25%) kneeling & panting idle rhythm (feet stay firmly planted at Y = 0)
          const pant = Math.sin(t * 6.8 + victoryPhase);
          const sy = 0.96 + pant * 0.032;
          const sx = 1.03 - pant * 0.02;
          const hunch = -0.055 - Math.max(0, pant) * 0.025;
          bodyBounceRef.current.position.set(0, 0, 0);
          bodyBounceRef.current.rotation.set(0, 0, hunch);
          bodyBounceRef.current.scale.set(sx, sy, 1);
        } else if (isGuardingPose && !swingActive) {
          // Braced raised-shield guard stance (steady low center of gravity)
          const brace = Math.sin(t * 3.8 + victoryPhase);
          bodyBounceRef.current.position.set(-0.08, 0, 0);
          bodyBounceRef.current.rotation.set(0, 0, 0.045);
          bodyBounceRef.current.scale.set(1.02, 0.98 + brace * 0.012, 1);
        } else {
          bodyBounceRef.current.position.x = THREE.MathUtils.lerp(
            bodyBounceRef.current.position.x,
            0,
            0.26,
          );
          bodyBounceRef.current.position.y = THREE.MathUtils.lerp(
            bodyBounceRef.current.position.y,
            0,
            0.3,
          );
          bodyBounceRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyBounceRef.current.rotation.z,
            0,
            0.26,
          );
          bodyBounceRef.current.scale.x = THREE.MathUtils.lerp(
            bodyBounceRef.current.scale.x,
            1,
            0.26,
          );
          bodyBounceRef.current.scale.y = THREE.MathUtils.lerp(
            bodyBounceRef.current.scale.y,
            1,
            0.26,
          );
        }
      }

      // Raised 16-bit Pixel Shield animation when Defend or Party Aegis/Divine Bastion is active
      if (guardShieldRef.current) {
        const showGuard = isGuardingPose && !swingActive && state !== 'victory';
        guardShieldRef.current.visible = showGuard;
        if (showGuard) {
          const lift = Math.sin(t * 4.2 + victoryPhase) * 0.05;
          guardShieldRef.current.position.set(
            0.66,
            (isKneelingPose ? 0.92 : 1.18) + lift,
            0.3,
          );
          guardShieldRef.current.rotation.set(0, 0, -0.06 + lift * 0.5);
          if (guardBarrierMatRef.current) {
            guardBarrierMatRef.current.opacity =
              (isDefending ? 0.42 : 0.3) + Math.sin(t * 6.0 + victoryPhase) * 0.08;
          }
        }
      }

      // Animated pixel sweat-drop beside a low-HP kneeling/panting hero
      if (sweatDropRef.current) {
        sweatDropRef.current.visible = isKneelingPose;
        if (isKneelingPose) {
          const dropPhase = (t * 1.45 + victoryPhase * 0.3) % 1;
          sweatDropRef.current.position.set(
            -0.54,
            1.78 - dropPhase * 0.26,
            0.28,
          );
          const sc =
            dropPhase < 0.15
              ? dropPhase / 0.15
              : dropPhase > 0.8
                ? (1 - dropPhase) / 0.2
                : 1;
          const clampedSc = Math.max(0.01, sc);
          sweatDropRef.current.scale.set(0.36 * clampedSc, 0.45 * clampedSc, 1);
        }
      }

      // Distinct per-class equipped weapon-swing & staff-cast animations in battle
      if (weaponPivotRef.current) {
        if (swingActive && !isKnockedOut) {
          const age = swingAge;
          // Beat 1 (0..0.08s): wind-up; Beat 2 (0.08..0.36s): class weapon swing / cast; Beat 3 (0.36..0.56s): follow-through
          const swingT = inChargePose
            ? 0.0
            : THREE.MathUtils.clamp((age - 0.08) / 0.28, 0, 1);
          const visible = inChargePose || (age >= 0.03 && age <= 0.62);
          weaponPivotRef.current.visible = visible;

          const promoBoost = promoted ? 1.12 : 1.0;
          const ultBoost = swingIsUltimate ? 1.16 : 1.0;
          const isChanneling =
            swingKind === 'spell' ||
            swingKind === 'heal' ||
            swingKind === 'buff';

          if (classId === 'cleric' || swingKind === 'heal') {
            // CLERIC / HIGH PRIEST: Serene skyward staff uplift with rhythmic holy blessing pulse
            const lift = Math.sin(Math.min(1, age / 0.48) * Math.PI);
            const pulse = Math.sin(age * 24) * 0.08;
            weaponPivotRef.current.position.set(
              0.72,
              1.44 + lift * 0.58,
              0.28,
            );
            weaponPivotRef.current.rotation.set(0, 0, 0.42 + pulse);
            weaponPivotRef.current.scale.setScalar(
              (1.02 + lift * 0.18) * promoBoost * ultBoost,
            );
          } else if (
            classId === 'mage' ||
            (equippedWeapon.isStaff && isChanneling) ||
            equippedWeapon.isStaff
          ) {
            // MAGE / ARCHMAGE: Pull staff back to gather mana, then thrust forward-high to unleash elemental spell!
            const castArc =
              age < 0.14
                ? THREE.MathUtils.lerp(0.55, 0.95, age / 0.14)
                : THREE.MathUtils.lerp(
                    0.95,
                    -0.22,
                    1 - Math.pow(1 - THREE.MathUtils.clamp((age - 0.14) / 0.26, 0, 1), 3),
                  );
            const thrustX =
              age < 0.14
                ? 0.56
                : 0.56 + Math.sin(Math.min(1, (age - 0.14) / 0.34) * Math.PI) * 0.52;
            const liftY = 1.4 + Math.sin(Math.min(1, age / 0.46) * Math.PI) * 0.42;
            weaponPivotRef.current.position.set(thrustX, liftY, 0.3);
            weaponPivotRef.current.rotation.set(0, 0, castArc);
            weaponPivotRef.current.scale.setScalar(
              (1.04 + Math.sin(swingT * Math.PI) * 0.16) * promoBoost * ultBoost,
            );
          } else if (equippedWeapon.isRanged || classId === 'ranger') {
            // RANGER / MARKSMAN: Draw bowstring taut, lock steady, then snap with crisp bow recoil on arrow release!
            const drawPhase = THREE.MathUtils.clamp(age / 0.15, 0, 1);
            const releasePhase = THREE.MathUtils.clamp((age - 0.17) / 0.18, 0, 1);
            const recoil =
              age >= 0.17 ? Math.sin(releasePhase * Math.PI) * 0.26 : -drawPhase * 0.12;
            weaponPivotRef.current.position.set(0.92 - recoil, 1.34, 0.3);
            weaponPivotRef.current.rotation.set(0, 0, recoil * 0.65);
            weaponPivotRef.current.scale.setScalar(
              (1.08 + (age < 0.17 ? drawPhase * 0.08 : 0)) * promoBoost * ultBoost,
            );
          } else if (equippedWeapon.isDagger || classId === 'rogue') {
            // ROGUE / ASSASSIN: Lightning-fast twin-flick cross-slash (downward jab + reverse upward flash!)
            const secondBeat = swingT >= 0.5;
            const subT = secondBeat ? (swingT - 0.5) * 2 : swingT * 2;
            const eased = 1 - Math.pow(1 - subT, 2);
            const rotZ = secondBeat
              ? THREE.MathUtils.lerp(-1.2, 1.15, eased)
              : THREE.MathUtils.lerp(1.15, -1.35, eased);
            const lungeX = 0.86 + Math.sin(subT * Math.PI) * (promoted ? 0.56 : 0.44);
            const lungeY = 1.3 + (secondBeat ? 0.22 : -0.08) * Math.sin(subT * Math.PI);
            weaponPivotRef.current.position.set(lungeX, lungeY, 0.3);
            weaponPivotRef.current.rotation.set(0, 0, rotZ);
            weaponPivotRef.current.scale.setScalar(
              (1.02 + Math.sin(subT * Math.PI) * 0.24) * promoBoost * ultBoost,
            );
          } else if (equippedWeapon.isHolyBlade || classId === 'paladin') {
            // PALADIN / TEMPLAR: Radiant skyward salute into noble sweeping holy blade arc (or high beacon on Aegis/Bastion)
            if (isChanneling && swingKind === 'buff') {
              const lift = Math.sin(Math.min(1, age / 0.48) * Math.PI);
              weaponPivotRef.current.position.set(0.74, 1.48 + lift * 0.52, 0.3);
              weaponPivotRef.current.rotation.set(0, 0, 0.72);
              weaponPivotRef.current.scale.setScalar(
                (1.12 + lift * 0.18) * promoBoost * ultBoost,
              );
            } else {
              const holdSalute = age < 0.12;
              const cleaveT = THREE.MathUtils.clamp((age - 0.12) / 0.26, 0, 1);
              const eased = 1 - Math.pow(1 - cleaveT, 3);
              const rotZ = holdSalute
                ? THREE.MathUtils.lerp(0.85, 1.25, age / 0.12)
                : THREE.MathUtils.lerp(1.25, -1.25, eased);
              weaponPivotRef.current.position.set(
                0.8 + Math.sin(cleaveT * Math.PI) * 0.4,
                1.44 + (holdSalute ? 0.24 : Math.sin(cleaveT * Math.PI) * 0.22),
                0.3,
              );
              weaponPivotRef.current.rotation.set(0, 0, rotZ);
              weaponPivotRef.current.scale.setScalar(
                (1.12 + Math.sin(cleaveT * Math.PI) * 0.22) * promoBoost * ultBoost,
              );
            }
          } else {
            // FIGHTER / KNIGHT: Heavy heroic overhead-to-downward broadsword cleave arc!
            const eased = 1 - Math.pow(1 - swingT, 3);
            const rotZ = THREE.MathUtils.lerp(1.55, -1.55, eased);
            weaponPivotRef.current.position.set(
              0.78 + Math.sin(swingT * Math.PI) * (promoted ? 0.46 : 0.36),
              1.4 + Math.sin(swingT * Math.PI) * 0.26,
              0.3,
            );
            weaponPivotRef.current.rotation.set(0, 0, rotZ);
            weaponPivotRef.current.scale.setScalar(
              (1.12 + Math.sin(swingT * Math.PI) * 0.25) * promoBoost * ultBoost,
            );
          }

          // Luminous pixel orb flare at the tip of the staff/holy blade during spells, heals & ultimates
          if (castOrbRef.current) {
            const showTipGlow =
              visible &&
              (isChanneling || swingIsUltimate || equippedWeapon.isStaff || equippedWeapon.isHolyBlade);
            castOrbRef.current.visible = showTipGlow;
            if (showTipGlow) {
              const flare = 0.72 + Math.sin(age * 28) * 0.28 + (swingIsUltimate ? 0.35 : 0);
              castOrbRef.current.scale.setScalar(flare);
              castOrbRef.current.rotation.z = age * 9;
            }
          }
        } else if (state === 'victory' && !isKnockedOut) {
          // Proud celebratory victory weapon raise + quick gleaming glint highlight!
          const hopWave = Math.abs(Math.sin(t * (justLeveledUp ? 6.8 : 5.6) + victoryPhase));
          weaponPivotRef.current.visible = true;
          weaponPivotRef.current.position.set(
            0.72,
            1.42 + hopWave * 0.36,
            0.3,
          );
          weaponPivotRef.current.rotation.set(
            0,
            0,
            0.95 + Math.sin(t * 5.2 + victoryPhase) * 0.14,
          );
          weaponPivotRef.current.scale.setScalar(justLeveledUp ? 1.18 : 1.05);
          if (castOrbRef.current) {
            const glintCycle = (t * (justLeveledUp ? 3.2 : 1.8) + victoryPhase * 0.4) % 1;
            const showGlint = glintCycle < (justLeveledUp ? 0.45 : 0.25);
            castOrbRef.current.visible = showGlint;
            if (showGlint) {
              const gScale =
                Math.sin((glintCycle / (justLeveledUp ? 0.45 : 0.25)) * Math.PI) *
                (justLeveledUp ? 1.35 : 0.92);
              castOrbRef.current.scale.setScalar(Math.max(0.05, gScale));
              castOrbRef.current.rotation.z = t * 7.5;
            }
          }
        } else {
          weaponPivotRef.current.visible = false;
          if (castOrbRef.current) castOrbRef.current.visible = false;
        }
      }

      if (castHaloRef.current) {
        if (
          swingActive &&
          !isKnockedOut &&
          (swingKind === 'spell' ||
            swingKind === 'heal' ||
            swingKind === 'buff' ||
            swingIsUltimate)
        ) {
          castHaloRef.current.visible = true;
          castHaloRef.current.rotation.z = t * (swingIsUltimate ? 8.0 : 5.0);
          const pulse =
            (swingIsUltimate ? 1.15 : 0.92) + Math.sin(t * 16) * 0.14;
          castHaloRef.current.scale.setScalar(pulse);
        } else {
          castHaloRef.current.visible = false;
        }
      }

      if (matRef.current) {
        let nextTex = inBattle ? sprites.idleA : sprites.downIdle;
        if (isKnockedOut) {
          nextTex = sprites.idleA;
        } else if (state === 'victory') {
          const hopUp = Math.sin(t * 5.6 + victoryPhase) >= 0;
          nextTex = hopUp ? sprites.action : sprites.idleA;
        } else if (state === 'action') {
          nextTex = sprites.action;
        } else if (isKneelingPose) {
          // Low-HP (<25%) kneeling & panting 2-frame idle cycle derived from base.png
          const pantTick = Math.floor(t * 3.4 + victoryPhase) % 2;
          nextTex = pantTick === 0 ? sprites.kneelA : sprites.kneelB;
        } else if (isGuardingPose) {
          // Braced guard stance when Defend or Party Aegis / Divine Bastion is active
          nextTex = sprites.guard;
        } else if (!inBattle) {
          // Overworld & Party Creator: directional walk/idle frames sliced from `base.png` Rows 0-5
          if (state === 'walk' || state === 'run') {
            const stepPhase = Math.floor(t * (state === 'run' ? 10 : 7)) % 4;
            if (facingDir === 'up') {
              nextTex =
                stepPhase === 0
                  ? sprites.upWalkA
                  : stepPhase === 2
                    ? sprites.upWalkB
                    : sprites.upIdle;
            } else if (facingDir === 'down') {
              nextTex =
                stepPhase === 0
                  ? sprites.downWalkA
                  : stepPhase === 2
                    ? sprites.downWalkB
                    : sprites.downIdle;
            } else {
              nextTex =
                stepPhase === 0
                  ? sprites.sideWalkA
                  : stepPhase === 2
                    ? sprites.sideWalkB
                    : sprites.sideIdle;
            }
          } else {
            nextTex =
              facingDir === 'up'
                ? sprites.upIdle
                : facingDir === 'down'
                  ? sprites.downIdle
                  : sprites.sideIdle;
          }
        } else {
          // Combat side-view breathing idle derived from `base.png` Rows 6-7
          const tick = Math.floor(t * 2.4) % 2;
          nextTex = tick === 0 ? sprites.idleA : sprites.idleB;
        }
        if (matRef.current.map !== nextTex) {
          matRef.current.map = nextTex;
          matRef.current.needsUpdate = true;
        }
        // Reactive warm highlight when walking near lanterns, hearth windows, campfires & braziers
        if (billboard && spriteRootRef.current && !isKnockedOut) {
          const warmth = sampleSpriteWarmth(tempWorldPos.x, tempWorldPos.z, t);
          matRef.current.emissiveIntensity = THREE.MathUtils.lerp(
            matRef.current.emissiveIntensity,
            warmth * 0.34,
            0.18,
          );
        } else {
          matRef.current.emissiveIntensity = 0;
        }
      }
    });

    // 1:1 square pixel aspect matching overworld (24x28 -> 2.15x2.52) and battle (32x32 -> 2.74x2.74)
    const spriteWidth = inBattle ? 2.74 : 2.15;
    const spriteHeight = inBattle ? 2.74 : 2.52;
    const effectiveFlipX = !inBattle && facingDir !== 'side' ? false : flipX;
    const initialMap = inBattle
      ? sprites.idleA
      : facingDir === 'up'
        ? sprites.upIdle
        : facingDir === 'down'
          ? sprites.downIdle
          : sprites.sideIdle;

    return (
      <group
        ref={ref}
        position={position}
        rotation={rotation}
        scale={[scale, scale, scale]}>
        {/* Soft oval ground contact shadow directly underneath hero's feet (pooled quad) */}
        <mesh
          geometry={sharedQuadGeo}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[1.65, 1.2, 1]}>
          <meshBasicMaterial
            map={ovalShadowTex}
            transparent
            opacity={0.82}
            depthWrite={false}
          />
        </mesh>

        {/* Subtle golden champion aura ring under Promoted heroes (combat only — never on overworld map) */}
        {inBattle && promoted && !isKnockedOut && (
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.54, 0.66, 16]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.55}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Active turn golden magic circle (combat only) */}
        {isActiveTurn && !isKnockedOut && (
          <group position={[0, 0.05, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.62, 0.84, 16]} />
              <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
              <ringGeometry args={[0.38, 0.45, 6]} />
              <meshBasicMaterial color="#fffbeb" side={THREE.DoubleSide} />
            </mesh>
          </group>
        )}

        {/* Glowing casting circle under hero feet while channeling spells/heals in combat */}
        {inBattle && (
          <mesh
            ref={castHaloRef}
            visible={false}
            position={[0, 0.07, 0]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.72, 1.02, 12]} />
            <meshBasicMaterial
              color={swingColor}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Upright Pixel-Art Sprite Card (Feet anchored strictly at Y = 0) */}
        <group ref={spriteRootRef} position={[0, 0, 0]}>
          <group ref={bodyBounceRef} position={[0, 0, 0]}>
            <group
              scale={[effectiveFlipX ? -1 : 1, 1, 1]}
              rotation={isKnockedOut ? [0, 0, Math.PI / 2] : [0, 0, 0]}
              position={
                isKnockedOut ? [0, 0.45, 0] : [0, spriteHeight / 2, 0]
              }>
              <mesh
                geometry={sharedQuadGeo}
                scale={[spriteWidth, spriteHeight, 1]}
                castShadow={castShadow}
                receiveShadow>
                <meshStandardMaterial
                  ref={matRef}
                  map={initialMap}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.82}
                  metalness={0}
                  emissive="#ffaa4d"
                  emissiveIntensity={0}
                />
              </mesh>
            </group>

            {/* Raised 16-Bit Guard Shield & Shimmering Aura when Defend or Party Aegis/Divine Bastion is active (pooled quads) */}
            {inBattle && (
              <group
                ref={guardShieldRef}
                visible={false}
                position={[0.68, 1.16, 0.32]}>
                <mesh
                  geometry={sharedQuadGeo}
                  position={[0.08, 0, -0.04]}
                  scale={[1.1, 1.5, 1]}>
                  <meshBasicMaterial
                    ref={guardBarrierMatRef}
                    color={hasAegis && !isDefending ? '#fde047' : '#60a5fa'}
                    transparent
                    opacity={0.36}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
                <mesh
                  geometry={sharedQuadGeo}
                  scale={[1.05, 1.18, 1]}
                  renderOrder={2}>
                  <meshBasicMaterial
                    map={
                      hasAegis
                        ? stateOverlays.aegisShield
                        : stateOverlays.guardShield
                    }
                    alphaTest={0.5}
                    transparent
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            )}

            {/* Low-HP (<25%) Panting Pixel Sweat Drop (pooled quad) */}
            {inBattle && (
              <mesh
                ref={sweatDropRef}
                geometry={sharedQuadGeo}
                visible={false}
                position={[-0.54, 1.72, 0.3]}
                scale={[0.36, 0.45, 1]}
                renderOrder={2}>
                <meshBasicMaterial
                  map={stateOverlays.sweatDrop}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                />
              </mesh>
            )}

            {/* Equipped 16-Bit Pixel-Art Weapon Swing Sprite (pooled quad pivoting cleanly from hero's hand) */}
            <group
              ref={weaponPivotRef}
              visible={false}
              position={[0.78, 1.32, 0.3]}>
              <mesh
                geometry={sharedQuadGeo}
                position={[0.42, 0.34, 0]}
                scale={[1.55, 1.55, 1]}
                renderOrder={2}>
                <meshBasicMaterial
                  map={equippedWeapon.texture}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* Crisp glowing elemental crystal flare at the tip of staffs / holy blades / ultimates */}
              <mesh
                ref={castOrbRef}
                visible={false}
                position={[0.92, 0.86, 0.04]}>
                <octahedronGeometry args={[0.22, 0]} />
                <meshBasicMaterial
                  color={swingColor}
                  toneMapped={false}
                  transparent
                  opacity={0.92}
                />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    );
  },
);
