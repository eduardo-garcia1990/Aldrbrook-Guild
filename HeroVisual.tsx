// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  getEquippedWeaponSprite,
  getHeroPixelSprites,
  getSoftOvalShadowTexture,
} from './pixelSprites';
import type {HeroClassId} from './types';
import {sampleSpriteWarmth} from './worldLights';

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
  billboard?: boolean;
  flipX?: boolean;
  victoryPhase?: number;
  swingActive?: boolean;
  swingStartMs?: number;
  swingKind?: 'melee' | 'spell' | 'heal' | 'buff';
  swingColor?: string;
  swingHitStopMs?: number;
  swingIsUltimate?: boolean;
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
      billboard = true,
      flipX = false,
      victoryPhase = 0,
      swingActive = false,
      swingStartMs = 0,
      swingKind = 'melee',
      swingColor = '#fde047',
      swingHitStopMs = 0,
      swingIsUltimate = false,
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

    const spriteRootRef = useRef<THREE.Group>(null);
    const bodyBounceRef = useRef<THREE.Group>(null);
    const weaponPivotRef = useRef<THREE.Group>(null);
    const castOrbRef = useRef<THREE.Mesh>(null);
    const castHaloRef = useRef<THREE.Mesh>(null);
    const matRef = useRef<THREE.MeshStandardMaterial>(null);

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

      // Looping 16-bit victory celebration bounce on surviving heroes
      if (bodyBounceRef.current) {
        if (state === 'victory' && !isKnockedOut) {
          const hopWave = Math.abs(Math.sin(t * 5.6 + victoryPhase));
          bodyBounceRef.current.position.y = hopWave * 0.44;
        } else {
          bodyBounceRef.current.position.y = THREE.MathUtils.lerp(
            bodyBounceRef.current.position.y,
            0,
            0.3,
          );
        }
      }

      // Distinct per-class equipped weapon-swing & staff-cast animations in battle
      if (weaponPivotRef.current) {
        if (swingActive && !isKnockedOut) {
          const rawAgeMs = Math.max(0, performance.now() - swingStartMs);
          // Briefly freeze motion during impact hit-stop so Crits, Shield Breaks & Ultimates feel punchy!
          const effectiveAgeMs =
            swingHitStopMs > 0 && rawAgeMs >= 160
              ? rawAgeMs < 160 + swingHitStopMs
                ? 160
                : rawAgeMs - swingHitStopMs
              : rawAgeMs;
          const age = effectiveAgeMs / 1000;
          // Beat 1 (0..0.08s): wind-up; Beat 2 (0.08..0.36s): class weapon swing / cast; Beat 3 (0.36..0.56s): follow-through
          const swingT = THREE.MathUtils.clamp((age - 0.08) / 0.28, 0, 1);
          const visible = age >= 0.03 && age <= 0.58;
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
        let nextTex = sprites.idleA;
        if (isKnockedOut) {
          nextTex = sprites.idleA;
        } else if (state === 'victory') {
          const hopUp = Math.sin(t * 5.6 + victoryPhase) >= 0;
          nextTex = hopUp ? sprites.action : sprites.idleA;
        } else if (state === 'action') {
          nextTex = sprites.action;
        } else if (state === 'walk' || state === 'run') {
          const tick = Math.floor(t * (state === 'run' ? 9 : 6.5)) % 2;
          nextTex = tick === 0 ? sprites.walkA : sprites.walkB;
        } else {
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

    const spriteWidth = 2.36;
    const spriteHeight = 2.7;

    return (
      <group
        ref={ref}
        position={position}
        rotation={rotation}
        scale={[scale, scale, scale]}>
        {/* Soft oval ground contact shadow directly underneath hero's feet */}
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.65, 1.2]} />
          <meshBasicMaterial
            map={ovalShadowTex}
            transparent
            opacity={0.82}
            depthWrite={false}
          />
        </mesh>

        {/* Subtle golden champion aura ring under Promoted heroes */}
        {promoted && !isKnockedOut && (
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

        {/* Active turn golden magic circle */}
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

        {/* Glowing casting circle under hero feet while channeling spells/heals */}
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

        {/* Defending glowing barrier */}
        {isDefending && !isKnockedOut && (
          <mesh position={[0.45, 1.05, 0.25]}>
            <planeGeometry args={[0.7, 1.35]} />
            <meshBasicMaterial
              color="#60a5fa"
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Upright Pixel-Art Sprite Card (Feet anchored strictly at Y = 0) */}
        <group ref={spriteRootRef} position={[0, 0, 0]}>
          <group ref={bodyBounceRef} position={[0, 0, 0]}>
            <group
              scale={[flipX ? -1 : 1, 1, 1]}
              rotation={isKnockedOut ? [0, 0, Math.PI / 2] : [0, 0, 0]}
              position={
                isKnockedOut ? [0, 0.45, 0] : [0, spriteHeight / 2, 0]
              }>
              <mesh castShadow={castShadow} receiveShadow>
                <planeGeometry args={[spriteWidth, spriteHeight]} />
                <meshStandardMaterial
                  ref={matRef}
                  map={sprites.idleA}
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

            {/* Equipped 16-Bit Pixel-Art Weapon Swing Sprite (Pivots cleanly from hero's hand) */}
            <group
              ref={weaponPivotRef}
              visible={false}
              position={[0.78, 1.38, 0.28]}>
              <mesh position={[0.42, 0.34, 0]}>
                <planeGeometry args={[1.55, 1.55]} />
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
