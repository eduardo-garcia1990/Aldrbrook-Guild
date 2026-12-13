// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  getMonsterPixelSprites,
  getSoftOvalShadowTexture,
} from './pixelSprites';
import type {EnemyArchetype} from './types';
import {sampleSpriteWarmth} from './worldLights';

const tempMonsterPos = new THREE.Vector3();

export function getMonsterDisplayHeight(
  archetype: EnemyArchetype,
  scale = 1,
): number {
  const isBoss =
    archetype === 'moss_boss' ||
    archetype === 'warlord_boss' ||
    archetype === 'wyvern_boss' ||
    archetype === 'overlord_boss' ||
    archetype === 'frost_sovereign_boss' ||
    archetype === 'abyssal_leviathan_boss';
  const isMajor =
    archetype === 'golem' ||
    archetype === 'drake' ||
    archetype === 'sea_serpent' ||
    archetype === 'kraken_spawn' ||
    archetype === 'frost_stalker';
  const baseSize = isBoss ? 4.35 : isMajor ? 2.95 : 2.35;
  return baseSize * scale;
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
  [key: string]: any;
}

/**
 * Crisp 16-bit pixel-art monster billboard sprite illuminated by 3D scene lighting.
 * Shrine Bosses & major monsters render as massive intricately shaded sprites towering
 * over the four heroes, with soft oval ground contact shadows and subtle breathing/idle animations.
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
    },
    ref,
  ) {
    const sprites = useMemo(
      () => getMonsterPixelSprites(archetype, primaryColor, accentColor),
      [archetype, primaryColor, accentColor],
    );
    const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
    const matRef = useRef<THREE.MeshStandardMaterial>(null);
    const breathRootRef = useRef<THREE.Group>(null);
    const spriteGroupRef = useRef<THREE.Group>(null);

    const isFlying =
      archetype === 'drake' ||
      archetype === 'wyvern_boss' ||
      archetype === 'overlord_boss' ||
      archetype === 'frost_sovereign_boss';
    const isBoss =
      archetype === 'moss_boss' ||
      archetype === 'warlord_boss' ||
      archetype === 'wyvern_boss' ||
      archetype === 'overlord_boss' ||
      archetype === 'frost_sovereign_boss' ||
      archetype === 'abyssal_leviathan_boss';
    const isMajor =
      archetype === 'golem' ||
      archetype === 'drake' ||
      archetype === 'sea_serpent' ||
      archetype === 'kraken_spawn' ||
      archetype === 'frost_stalker';

    const baseSize = isBoss ? 4.35 : isMajor ? 2.95 : 2.35;
    const shadowW = isBoss ? 3.55 : isMajor ? 2.35 : 1.75;
    const shadowD = isBoss ? 2.4 : isMajor ? 1.6 : 1.22;

    useFrame(({clock}) => {
      const t = clock.getElapsedTime();

      // Subtle feet-anchored breathing squash/stretch (keeps feet planted on oval shadow!)
      if (breathRootRef.current) {
        const breathFreq = isBoss ? 2.1 : isMajor ? 2.5 : 3.0;
        const breathWave = Math.sin(t * breathFreq);
        const sy = 1.0 + breathWave * (isBoss ? 0.026 : 0.022);
        const sx = 1.0 - breathWave * (isBoss ? 0.013 : 0.011);
        breathRootRef.current.scale.set(sx, sy, 1);
      }

      if (spriteGroupRef.current) {
        const hover = isFlying
          ? 0.34 + Math.sin(t * 3.1) * 0.22
          : archetype === 'slime'
            ? Math.abs(Math.sin(t * 4.2)) * 0.18
            : 0;
        const attackLift = isAttacking ? 0.18 : 0;
        spriteGroupRef.current.position.y = baseSize / 2 + hover + attackLift;
      }

      if (matRef.current) {
        let nextTex = sprites.idleA;
        if (isHit) {
          nextTex = sprites.hit;
        } else {
          // 4-step breathing idle cycle: idleA -> idleB (inhale) -> idleA -> idleC (exhale/flare)
          const cycle = Math.floor(t * (isFlying ? 4.2 : isBoss ? 2.6 : 3.0)) % 4;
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
          matRef.current.emissive.set('#fef08a');
          matRef.current.emissiveIntensity = 0.48;
        } else if (breathRootRef.current) {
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
        {/* Soft feathered oval ground contact shadow */}
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[shadowW, shadowD]} />
          <meshBasicMaterial
            map={ovalShadowTex}
            transparent
            opacity={isBoss ? 0.9 : 0.82}
            depthWrite={false}
          />
        </mesh>

        {/* Target selection ring */}
        {isTargeted && (
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isBoss ? 1.45 : 0.88, isBoss ? 1.78 : 1.15, 20]}
            />
            <meshBasicMaterial color="#f87171" side={THREE.DoubleSide} />
          </mesh>
        )}

        {/* Feet-anchored subtle breathing container */}
        <group ref={breathRootRef} position={[0, 0, 0]}>
          <group ref={spriteGroupRef} position={[0, baseSize / 2, 0]}>
            <mesh castShadow receiveShadow>
              <planeGeometry args={[baseSize, baseSize]} />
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
        </group>
      </group>
    );
  },
);
