// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  getCombatStateOverlays,
  getMonsterPixelSprites,
  getSoftOvalShadowTexture,
} from './pixelSprites';
import type {EnemyArchetype} from './types';
import {
  getSharedAmbientQuadGeometry,
  sampleSpriteWarmth,
} from './worldLights';

const tempMonsterPos = new THREE.Vector3();

function isBossArchetype(archetype: EnemyArchetype): boolean {
  return (
    archetype === 'moss_boss' ||
    archetype === 'warlord_boss' ||
    archetype === 'wyvern_boss' ||
    archetype === 'overlord_boss' ||
    archetype === 'frost_sovereign_boss' ||
    archetype === 'abyssal_leviathan_boss'
  );
}

function isMajorArchetype(archetype: EnemyArchetype): boolean {
  return (
    archetype === 'golem' ||
    archetype === 'drake' ||
    archetype === 'sea_serpent' ||
    archetype === 'kraken_spawn' ||
    archetype === 'frost_stalker' ||
    archetype === 'cerberus_green' ||
    archetype === 'cerberus_red' ||
    archetype === 'cerberus_black' ||
    archetype === 'cerberus_white' ||
    archetype === 'ooze_black' ||
    archetype === 'magma_ooze' ||
    archetype === 'mire_ooze' ||
    archetype === 'boneworm_black' ||
    archetype === 'boneworm_white'
  );
}

function isFloatingArchetype(archetype: EnemyArchetype): boolean {
  return (
    archetype === 'drake' ||
    archetype === 'wyvern_boss' ||
    archetype === 'overlord_boss' ||
    archetype === 'frost_sovereign_boss' ||
    archetype === 'mire_wraith' ||
    archetype === 'cinder_wraith' ||
    archetype === 'frost_wraith' ||
    archetype === 'void_wraith' ||
    archetype === 'crypt_acolyte' ||
    archetype === 'abyssal_crystal'
  );
}

function isBouncingSlimeArchetype(archetype: EnemyArchetype): boolean {
  return (
    archetype === 'slime' ||
    archetype === 'cinder_slime' ||
    archetype === 'frost_slime'
  );
}

export function getMonsterDisplayHeight(
  archetype: EnemyArchetype,
  scale = 1,
): number {
  const isBoss = isBossArchetype(archetype);
  const isMajor = isMajorArchetype(archetype);
  const baseSize = isBoss ? 4.35 : isMajor ? 2.95 : 2.35;
  const hoverHeadroom = isFloatingArchetype(archetype) ? 0.34 : 0;
  return (baseSize + hoverHeadroom) * scale;
}

export interface MonsterVisualProps {
  archetype: EnemyArchetype;
  primaryColor: string;
  accentColor: string;
  scale?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  isHit?: boolean;
  isAttacking?: boolean;
  isTargeted?: boolean;
  isHighlighted?: boolean;
  isBroken?: boolean;
  [key: string]: any;
}

/**
 * Crisp 16-bit pixel-art monster billboard sprite illuminated by 3D scene lighting.
 * Supports 64x64 sprite-sheet-64x64.png monsters & individual variants as well as
 * towering 48x48 Shrine/Endgame Bosses with strict NearestFilter rendering, soft oval
 * ground contact shadows, hit-flash feedback, breathing idle animation, and BROKEN overlays.
 */
export const MonsterVisual = forwardRef<THREE.Group, MonsterVisualProps>(
  function MonsterVisual(
    {
      archetype,
      primaryColor,
      accentColor,
      scale = 1,
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      isHit = false,
      isAttacking = false,
      isTargeted = false,
      isHighlighted = false,
      isBroken = false,
    },
    ref,
  ) {
    const sprites = useMemo(
      () => getMonsterPixelSprites(archetype, primaryColor, accentColor),
      [archetype, primaryColor, accentColor],
    );
    const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
    const stateOverlays = useMemo(() => getCombatStateOverlays(), []);
    const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
    const matRef = useRef<THREE.MeshStandardMaterial>(null);
    const breathRootRef = useRef<THREE.Group>(null);
    const spriteGroupRef = useRef<THREE.Group>(null);
    const brokenShieldRef = useRef<THREE.Mesh>(null);
    const dizzyStarsRef = useRef<THREE.Mesh>(null);
    const dizzyStarsMatRef = useRef<THREE.MeshBasicMaterial>(null);
    const highlightRingRef = useRef<THREE.Mesh>(null);
    const highlightArrowRef = useRef<THREE.Mesh>(null);

    const isFlying = isFloatingArchetype(archetype);
    const isBouncer = isBouncingSlimeArchetype(archetype);
    const isBoss = isBossArchetype(archetype);
    const isMajor = isMajorArchetype(archetype);

    const baseSize = isBoss ? 4.35 : isMajor ? 2.95 : 2.35;
    const shadowW = isBoss ? 3.55 : isMajor ? 2.35 : 1.75;
    const shadowD = isBoss ? 2.4 : isMajor ? 1.6 : 1.22;

    useFrame(({clock}) => {
      const t = clock.getElapsedTime();

      // Feet-anchored breathing squash/stretch OR stunned dizzy wobble when BROKEN!
      if (breathRootRef.current) {
        if (isBroken) {
          const wobble = Math.sin(t * 6.4);
          const swayX = Math.sin(t * 3.2) * (isBoss ? 0.16 : 0.13);
          const slumpWave = Math.sin(t * 5.0);
          breathRootRef.current.position.set(swayX, 0, 0);
          breathRootRef.current.rotation.set(
            0,
            0,
            wobble * (isBoss ? 0.08 : 0.11),
          );
          breathRootRef.current.scale.set(
            1.04 - slumpWave * 0.015,
            0.93 + slumpWave * 0.025,
            1,
          );
        } else {
          const breathFreq = isBoss ? 2.1 : isMajor ? 2.5 : 3.0;
          const breathWave = Math.sin(t * breathFreq);
          const focusBoost = isHighlighted ? 1.045 : 1.0;
          const sy =
            (1.0 + breathWave * (isBoss ? 0.026 : 0.022)) * focusBoost;
          const sx =
            (1.0 - breathWave * (isBoss ? 0.013 : 0.011)) * focusBoost;
          breathRootRef.current.position.x = THREE.MathUtils.lerp(
            breathRootRef.current.position.x,
            0,
            0.25,
          );
          breathRootRef.current.position.y = 0;
          breathRootRef.current.rotation.z = THREE.MathUtils.lerp(
            breathRootRef.current.rotation.z,
            0,
            0.25,
          );
          breathRootRef.current.scale.set(sx, sy, 1);
        }
      }

      // Pulsing golden selection ring & overhead bobbing chevron when hovered or targeted
      if (highlightRingRef.current) {
        highlightRingRef.current.visible = isHighlighted;
        if (isHighlighted) {
          const pulse = 1.0 + Math.sin(t * 7.5) * 0.08;
          highlightRingRef.current.scale.set(pulse, pulse, 1);
          highlightRingRef.current.rotation.z = t * 1.4;
        }
      }
      if (highlightArrowRef.current) {
        highlightArrowRef.current.visible = isHighlighted;
        if (isHighlighted) {
          highlightArrowRef.current.position.set(
            0,
            baseSize + 0.42 + Math.sin(t * 8.2) * 0.12,
            0.3,
          );
          highlightArrowRef.current.rotation.y = t * 3.2;
        }
      }

      if (spriteGroupRef.current) {
        const hover = isBroken
          ? isFlying
            ? 0.16 + Math.sin(t * 4.5) * 0.08
            : 0
          : isFlying
            ? 0.34 + Math.sin(t * 3.1) * 0.22
            : isBouncer
              ? Math.abs(Math.sin(t * 4.2)) * 0.18
              : 0;
        const attackLift = isAttacking ? 0.18 : 0;
        spriteGroupRef.current.position.y = baseSize / 2 + hover + attackLift;
      }

      // Cracked-shield pixel overlay & orbiting dizzy stars when enemy is BROKEN
      if (brokenShieldRef.current) {
        brokenShieldRef.current.visible = isBroken;
        if (isBroken) {
          const jitterX = Math.sin(t * 16) * 0.04;
          const bobY = Math.sin(t * 4.8) * 0.06;
          brokenShieldRef.current.position.set(
            jitterX,
            baseSize * 0.5 + bobY,
            0.26,
          );
          brokenShieldRef.current.rotation.z = Math.sin(t * 6.4) * 0.09;
          const pulse = (0.94 + Math.sin(t * 7.5) * 0.08) * (baseSize * 0.52);
          brokenShieldRef.current.scale.set(pulse, pulse, 1);
        }
      }

      if (dizzyStarsRef.current && dizzyStarsMatRef.current) {
        dizzyStarsRef.current.visible = isBroken;
        if (isBroken) {
          dizzyStarsRef.current.position.set(
            Math.sin(t * 5.0) * 0.14,
            baseSize * 0.96 + Math.sin(t * 6.2) * 0.06,
            0.28,
          );
          const starTex =
            Math.floor(t * 6.5) % 2 === 0
              ? stateOverlays.dizzyStarsA
              : stateOverlays.dizzyStarsB;
          if (dizzyStarsMatRef.current.map !== starTex) {
            dizzyStarsMatRef.current.map = starTex;
            dizzyStarsMatRef.current.needsUpdate = true;
          }
        }
      }

      if (matRef.current) {
        let nextTex = sprites.idleA;
        if (isHit) {
          nextTex = sprites.hit;
        } else {
          // 4-step breathing idle cycle (slowed/dazed when BROKEN)
          const cycle =
            Math.floor(
              t * (isBroken ? 1.8 : isFlying ? 4.2 : isBoss ? 2.6 : 3.0),
            ) % 4;
          nextTex =
            cycle === 1
              ? sprites.idleB
              : cycle === 3
                ? sprites.idleC
                : sprites.idleA;
        }
        if (matRef.current.map !== nextTex) {
          matRef.current.map = nextTex;
          matRef.current.needsUpdate = true;
        }

        if (isHit) {
          matRef.current.color.set('#ffffff');
          matRef.current.emissive.set('#fef08a');
          matRef.current.emissiveIntensity = 0.48;
        } else if (isHighlighted) {
          matRef.current.color.set('#ffffff');
          matRef.current.emissive.set('#fde047');
          matRef.current.emissiveIntensity = 0.28 + Math.sin(t * 8.5) * 0.09;
        } else if (isBroken) {
          matRef.current.color.set('#d6d3e6');
          matRef.current.emissive.set('#fb923c');
          matRef.current.emissiveIntensity = 0.12 + Math.sin(t * 7) * 0.06;
        } else if (breathRootRef.current) {
          matRef.current.color.set('#ffffff');
          breathRootRef.current.getWorldPosition(tempMonsterPos);
          const warmth = sampleSpriteWarmth(
            tempMonsterPos.x,
            tempMonsterPos.z,
            t,
          );
          matRef.current.emissive.set('#ffaa4d');
          matRef.current.emissiveIntensity = warmth * 0.3;
        }
      }
    });

    return (
      <group
        ref={ref}
        position={position}
        rotation={rotation}
        scale={[scale, scale, scale]}>
        {/* Soft feathered oval ground contact shadow (pooled quad) */}
        <mesh
          geometry={sharedQuadGeo}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[shadowW, shadowD, 1]}>
          <meshBasicMaterial
            map={ovalShadowTex}
            transparent
            opacity={isBoss ? 0.9 : 0.82}
            depthWrite={false}
          />
        </mesh>

        {/* Subtle selectable enemy ring while choosing a target */}
        {isTargeted && !isHighlighted && (
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isBoss ? 1.45 : 0.88, isBoss ? 1.72 : 1.1, 20]}
            />
            <meshBasicMaterial
              color="#f87171"
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Active hover / focused target golden reticle ring & bobbing marker */}
        <mesh
          ref={highlightRingRef}
          visible={false}
          position={[0, 0.075, 0]}
          rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[isBoss ? 1.52 : 0.94, isBoss ? 1.94 : 1.28, 24]}
          />
          <meshBasicMaterial
            color="#fde047"
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh
          ref={highlightArrowRef}
          visible={false}
          position={[0, baseSize + 0.42, 0.3]}
          rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.24, 0.42, 4]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>

        {/* Feet-anchored subtle breathing & BROKEN dizzy-wobble container */}
        <group ref={breathRootRef} position={[0, 0, 0]}>
          <group ref={spriteGroupRef} position={[0, baseSize / 2, 0]}>
            <mesh
              geometry={sharedQuadGeo}
              scale={[baseSize, baseSize, 1]}
              castShadow
              receiveShadow>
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

          {/* Cracked-Shield Pixel Overlay displayed over BROKEN enemies */}
          <mesh
            ref={brokenShieldRef}
            geometry={sharedQuadGeo}
            visible={false}
            position={[0, baseSize * 0.5, 0.26]}
            scale={[baseSize * 0.52, baseSize * 0.52, 1]}
            renderOrder={3}>
            <meshBasicMaterial
              map={stateOverlays.crackedShield}
              alphaTest={0.45}
              transparent
              side={THREE.DoubleSide}
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>

          {/* Orbiting 16-Bit Dizzy/Stunned Pixel Stars above BROKEN enemy's head */}
          <mesh
            ref={dizzyStarsRef}
            geometry={sharedQuadGeo}
            visible={false}
            position={[0, baseSize * 0.96, 0.28]}
            scale={[baseSize * 0.72, baseSize * 0.29, 1]}
            renderOrder={3}>
            <meshBasicMaterial
              map={stateOverlays.dizzyStarsA}
              alphaTest={0.25}
              transparent
              side={THREE.DoubleSide}
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>
    );
  },
);
