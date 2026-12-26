// tslint:disable
/* eslint-disable */
import {Html} from '@react-three/drei';
import {useFrame} from '@react-three/fiber';
import {CuboidCollider, RigidBody} from '@react-three/rapier';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  DUNGEON_CELL_SIZE,
  DUNGEONS,
  getBossSealProgress,
  getDungeonMiniBossPos,
  gridToWorld,
  type DungeonDef,
} from './dungeons';
import {MonsterVisual} from './MonsterVisual';
import {getPixelWorldAssets} from './pixelSprites';
import {PixelWater} from './PixelWater';
import {
  getPixelMistPuffTexture,
  getSharedAmbientQuadGeometry,
  getSharedUnitBoxGeometry,
  getWarmLightPoolTexture,
} from './worldLights';
import type {
  DungeonGateFocusEvent,
  DungeonHazardSpec,
  DungeonId,
  DungeonOrderedPuzzleSpec,
  InteractableDef,
} from './types';
import {
  disposeTransientObjectTree,
  evaluateDungeonHazardState,
  getInteractContextPrompt,
} from './utils';

function DungeonContextPrompt({
  name,
  prompt,
  variant = 'blue',
}: {
  name: string;
  prompt: {keyTag: string; action: string; full: string; doneTag?: string};
  variant?: 'blue' | 'boss';
}) {
  return (
    <div
      className={`pointer-events-none whitespace-nowrap rounded-[4px] border-2 px-2 py-0.5 text-center font-pixel-ui shadow-[2px_2px_0_#070b1f] flex flex-col items-center leading-tight ${
        variant === 'boss'
          ? 'bg-gradient-to-b from-[#7f1d1d] to-[#3b0a14] border-[#fde047] text-white'
          : 'bg-gradient-to-b from-[#1d3c99] to-[#081242] border-white text-white'
      }`}>
      <span className="text-[9px] font-bold text-sky-100 leading-none">
        {name}
      </span>
      {prompt.doneTag ? (
        <span className="text-[10px] font-bold text-emerald-300 leading-tight">
          [{prompt.doneTag.toUpperCase()}]
        </span>
      ) : (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold leading-none">
          <span className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-[1px] text-[9px] font-bold [text-shadow:none]">
            {prompt.keyTag}
          </span>
          <span className="text-[#fde047]">{prompt.action}</span>
        </span>
      )}
    </div>
  );
}

function isWalkableChar(ch: string | undefined): boolean {
  return ch === '.' || ch === 'E' || ch === 'R' || ch === 'S';
}

const MOSS_CELL_TINTS = ['#ffffff', '#eff6ee', '#e8f1e6', '#f4f7ef'] as const;
const CRYPT_CELL_TINTS = ['#ffffff', '#eff1fa', '#e7eaf5', '#f3f4fb'] as const;
const CALDERA_CELL_TINTS = ['#ffffff', '#f6ede8', '#efe4de', '#faf1ec'] as const;

function getDungeonFloorCellTint(
  floorKey: 'moss' | 'crypt' | 'caldera',
  ch: string,
  x: number,
  z: number,
): string {
  if (ch === 'R') return '#c8dde6';
  const hash = Math.abs(Math.round(x * 7 + z * 13)) % 4;
  if (floorKey === 'moss') return MOSS_CELL_TINTS[hash];
  if (floorKey === 'crypt') return CRYPT_CELL_TINTS[hash];
  return CALDERA_CELL_TINTS[hash];
}

const GATE_DEBRIS_COUNT = 18;
const gatePulseDummy = new THREE.Object3D();

/**
 * Unmistakable visual parting & glowing highlight pulse rendered at an unlocked
 * dungeon gate (Overgrown Vine Gate, Iron Wing Gate, or Boss Sanctum Gate) while
 * the camera briefly pans to show the cause-and-effect of stepping on a switch.
 */
function DungeonGateUnlockPulse({
  event,
  paused,
}: {
  event: DungeonGateFocusEvent;
  paused: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const beamMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const leftLeafRef = useRef<THREE.Group>(null);
  const rightLeafRef = useRef<THREE.Group>(null);
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const sharedUnitBoxGeo = useMemo(() => getSharedUnitBoxGeometry(), []);

  useEffect(() => {
    const root = rootRef.current;
    return () => {
      disposeTransientObjectTree(root);
    };
  }, []);

  const debrisSeeds = useMemo(() => {
    const arr: Array<{
      x0: number;
      y0: number;
      z0: number;
      vx: number;
      vy: number;
      vz: number;
      scale: number;
      spin: number;
    }> = [];
    for (let i = 0; i < GATE_DEBRIS_COUNT; i++) {
      const h1 = Math.abs(Math.sin(i * 19.37 + 1.1) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(i * 41.73 + 2.7) * 24634.6345) % 1;
      const h3 = Math.abs(Math.sin(i * 73.19 + 4.3) * 19384.2134) % 1;
      const side = i % 2 === 0 ? -1 : 1;
      arr.push({
        x0: (h1 - 0.5) * 4.4,
        y0: 0.5 + h2 * 2.8,
        z0: (h3 - 0.5) * 0.7,
        vx: side * (1.2 + h1 * 2.6),
        vy: 1.8 + h2 * 2.8,
        vz: (h3 - 0.5) * 2.2,
        scale: 0.16 + h2 * 0.16,
        spin: 3 + h3 * 6,
      });
    }
    return arr;
  }, []);

  const primaryGlow =
    event.style === 'vine'
      ? '#4ade80'
      : event.style === 'vault'
        ? '#fde047'
        : event.style === 'iron'
          ? '#fde047'
          : '#34d399';
  const beamGlow =
    event.style === 'vine'
      ? '#bbf7d0'
      : event.style === 'vault'
        ? '#fef08a'
        : event.style === 'iron'
          ? '#fef08a'
          : '#a7f3d0';
  const leafColorA =
    event.style === 'vine'
      ? '#15803d'
      : event.style === 'vault'
        ? '#3b2459'
        : event.style === 'iron'
          ? '#475569'
          : '#334155';
  const leafColorB =
    event.style === 'vine'
      ? '#3f6212'
      : event.style === 'vault'
        ? '#fde047'
        : event.style === 'iron'
          ? '#94a3b8'
          : '#64748b';

  useFrame(() => {
    if (paused) return;
    const elapsedMs = performance.now() - event.timestamp;
    const u = THREE.MathUtils.clamp(
      elapsedMs / Math.max(1, event.durationMs),
      0,
      1,
    );
    const active = elapsedMs >= 0 && elapsedMs <= event.durationMs;

    // 1. Expanding luminous floor shockwave ring (two rhythmic pulses across the pan hold)
    if (ringRef.current && ringMatRef.current) {
      if (active) {
        ringRef.current.visible = true;
        const wave = (u * 2.15) % 1;
        const sc = 0.65 + wave * 2.85;
        ringRef.current.scale.set(sc, sc, 1);
        ringRef.current.rotation.z = u * 2.6;
        const env = (1 - wave) * Math.sin(Math.min(1, u * 1.15) * Math.PI);
        ringMatRef.current.opacity = THREE.MathUtils.clamp(env * 0.92, 0, 0.92);
      } else {
        ringRef.current.visible = false;
      }
    }

    // 2. Vertical glowing archway highlight column framing the opened passage
    if (beamRef.current && beamMatRef.current) {
      if (active) {
        beamRef.current.visible = true;
        const pulse = 0.78 + 0.22 * Math.sin(u * Math.PI * 8);
        const fade = Math.sin(u * Math.PI);
        beamRef.current.scale.set(1 + (1 - fade) * 0.18, 1, 1);
        beamMatRef.current.opacity = THREE.MathUtils.clamp(
          fade * 0.42 * pulse,
          0,
          0.48,
        );
      } else {
        beamRef.current.visible = false;
      }
    }

    // 3. Pulsing pointLight highlighting the opened doorway & overhead vine arch
    if (lightRef.current) {
      lightRef.current.intensity = active
        ? Math.sin(u * Math.PI) * (36 + 12 * Math.sin(u * Math.PI * 10))
        : 0;
    }

    // 4. Visual-only parting barricade halves (retract cleanly outward + downward right as camera arrives)
    const partT = THREE.MathUtils.clamp((elapsedMs - 220) / 860, 0, 1);
    const easePart = partT * partT * (3 - 2 * partT);
    const showLeaves = active && partT < 0.99;
    if (leftLeafRef.current) {
      leftLeafRef.current.visible = showLeaves;
      leftLeafRef.current.position.set(
        -1.45 - easePart * 2.1,
        -easePart * 2.2,
        0,
      );
      leftLeafRef.current.scale.set(
        Math.max(0.05, 1 - easePart * 0.45),
        Math.max(0.05, 1 - easePart * 0.85),
        1,
      );
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.visible = showLeaves;
      rightLeafRef.current.position.set(
        1.45 + easePart * 2.1,
        -easePart * 2.2,
        0,
      );
      rightLeafRef.current.scale.set(
        Math.max(0.05, 1 - easePart * 0.45),
        Math.max(0.05, 1 - easePart * 0.85),
        1,
      );
    }

    // 5. Parting pixel stone/vine/sparkle debris cubes bursting outward
    const inst = debrisRef.current;
    if (inst) {
      const burstSec = Math.max(0, (elapsedMs - 180) / 1000);
      const showBurst = active && burstSec > 0 && burstSec < 1.35;
      for (let i = 0; i < GATE_DEBRIS_COUNT; i++) {
        if (!showBurst) {
          gatePulseDummy.position.set(0, -30, 0);
          gatePulseDummy.scale.setScalar(0.001);
        } else {
          const s = debrisSeeds[i];
          const lifeFrac = 1 - burstSec / 1.35;
          const px = s.x0 + s.vx * burstSec;
          const py = Math.max(
            0.12,
            s.y0 + s.vy * burstSec - 3.9 * burstSec * burstSec,
          );
          const pz = s.z0 + s.vz * burstSec;
          gatePulseDummy.position.set(px, py, pz);
          gatePulseDummy.rotation.set(
            burstSec * s.spin,
            burstSec * s.spin * 0.8,
            0,
          );
          gatePulseDummy.scale.setScalar(Math.max(0.001, s.scale * lifeFrac));
        }
        gatePulseDummy.updateMatrix();
        inst.setMatrixAt(i, gatePulseDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={rootRef} position={[event.targetPos[0], 0, event.targetPos[1]]}>
      <pointLight
        ref={lightRef}
        position={[0, 2.4, 0.8]}
        color={primaryGlow}
        intensity={0}
        distance={16}
        decay={1.4}
        castShadow={false}
      />
      <mesh
        ref={ringRef}
        visible={false}
        position={[0, 0.08, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.35, 1.95, 24]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color={primaryGlow}
          toneMapped={false}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={beamRef} visible={false} position={[0, 2.2, 0]}>
        <boxGeometry args={[5.4, 4.4, 1.05]} />
        <meshBasicMaterial
          ref={beamMatRef}
          color={beamGlow}
          toneMapped={false}
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>

      {/* Pure-visual parting barricade halves (zero collider so passage opens immediately) */}
      <group ref={leftLeafRef} position={[-1.45, 0, 0]}>
        <mesh position={[0, 1.85, 0]}>
          <boxGeometry args={[2.7, 3.6, 0.56]} />
          <meshStandardMaterial
            color={leafColorA}
            emissive={primaryGlow}
            emissiveIntensity={0.45}
            roughness={0.9}
            flatShading
          />
        </mesh>
        <mesh position={[0.45, 1.9, 0.34]} rotation={[0, 0, 0.14]}>
          <boxGeometry args={[0.42, 3.5, 0.24]} />
          <meshStandardMaterial color={leafColorB} roughness={0.9} flatShading />
        </mesh>
      </group>
      <group ref={rightLeafRef} position={[1.45, 0, 0]}>
        <mesh position={[0, 1.85, 0]}>
          <boxGeometry args={[2.7, 3.6, 0.56]} />
          <meshStandardMaterial
            color={leafColorA}
            emissive={primaryGlow}
            emissiveIntensity={0.45}
            roughness={0.9}
            flatShading
          />
        </mesh>
        <mesh position={[-0.45, 1.9, 0.34]} rotation={[0, 0, -0.14]}>
          <boxGeometry args={[0.42, 3.5, 0.24]} />
          <meshStandardMaterial color={leafColorB} roughness={0.9} flatShading />
        </mesh>
      </group>

      {/* Bursting pixel leaves / stone dust / emerald-gold sparkles (pooled unit box geometry) */}
      <instancedMesh
        ref={debrisRef}
        args={[sharedUnitBoxGeo, undefined, GATE_DEBRIS_COUNT]}>
        <meshBasicMaterial color={beamGlow} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

const DUNGEON_LIGHT_POOL = 8;
const dLightDist = new Float32Array(64);
const dLightTop = new Int32Array(DUNGEON_LIGHT_POOL);

function DungeonTorchLights({
  torches,
  color,
  paused = false,
}: {
  torches: Array<[number, number, number]>;
  color: string;
  paused?: boolean;
}) {
  const refs = useRef<Array<THREE.PointLight | null>>(
    Array.from({length: DUNGEON_LIGHT_POOL}, () => null),
  );

  useFrame(({clock, camera}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const fx = camera.position.x;
    const fz = camera.position.z - 8;
    const n = Math.min(torches.length, dLightDist.length);

    for (let i = 0; i < n; i++) {
      const dx = torches[i][0] - fx;
      const dz = torches[i][2] - fz;
      dLightDist[i] = dx * dx + dz * dz;
    }

    for (let slot = 0; slot < DUNGEON_LIGHT_POOL; slot++) {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        if (dLightDist[i] < bestD) {
          bestD = dLightDist[i];
          best = i;
        }
      }
      dLightTop[slot] = best;
      if (best >= 0) dLightDist[best] = Infinity;
    }

    for (let slot = 0; slot < DUNGEON_LIGHT_POOL; slot++) {
      const pl = refs.current[slot];
      if (!pl) continue;
      const idx = dLightTop[slot];
      if (idx < 0 || idx >= torches.length) {
        pl.intensity = 0;
        continue;
      }
      const pos = torches[idx];
      const phase = pos[0] * 0.4 + pos[2] * 0.7;
      const flick =
        1.0 +
        Math.sin(t * 10.2 + phase) * 0.16 +
        Math.cos(t * 16.5 + phase * 1.8) * 0.08;
      pl.position.set(pos[0], 2.3, pos[2]);
      pl.intensity = 18 * flick;
    }
  });

  return (
    <group>
      {Array.from({length: DUNGEON_LIGHT_POOL}, (_, i) => (
        <pointLight
          key={`dtl-${i}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          position={[0, -20, 0]}
          color={color}
          intensity={0}
          distance={14}
          decay={1.45}
          castShadow={false}
        />
      ))}
    </group>
  );
}

function DungeonTorch({
  position,
  color,
  paused = false,
}: {
  position: [number, number, number];
  color: string;
  paused?: boolean;
}) {
  const flameRef = useRef<THREE.Mesh>(null);
  const poolMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
  const warmPoolTex = useMemo(() => getWarmLightPoolTexture(), []);
  const seed = position[0] * 0.43 + position[2] * 0.61;

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const flick = 0.92 + Math.sin(t * 9 + seed) * 0.14;
    if (flameRef.current) {
      flameRef.current.scale.setScalar(flick);
      flameRef.current.rotation.y = t * 2.2;
    }
    if (poolMatRef.current) {
      poolMatRef.current.opacity = 0.38 * flick;
    }
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 1.7, 6]} />
        <meshStandardMaterial color="#334155" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 1.78, 0]}>
        <cylinderGeometry args={[0.36, 0.22, 0.24, 6]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} flatShading />
      </mesh>
      <mesh ref={flameRef} position={[0, 2.15, 0]}>
        <octahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial
          color="#fff4c4"
          emissive={color}
          emissiveIntensity={2.75}
          toneMapped={false}
          flatShading
        />
      </mesh>
      {/* Pooled ground light pool beneath each dungeon brazier */}
      <mesh
        geometry={sharedQuadGeo}
        position={[0, 0.035, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[4.8, 4.8, 1]}>
        <meshBasicMaterial
          ref={poolMatRef}
          map={warmPoolTex}
          color={color}
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

const DUNGEON_MOTE_COUNT = 38;
const dMoteDummy = new THREE.Object3D();

/**
 * Faint drifting dust/glint pixel motes highlighting unbroken secret walls and
 * unactivated dungeon floor switches without cluttering the floor plane.
 */
function GlintCueParticles({
  color = '#fde047',
  count = 6,
  spread = 1.4,
  baseY = 0.25,
  height = 1.85,
  offsetX = 0,
  paused = false,
}: {
  color?: string;
  count?: number;
  spread?: number;
  baseY?: number;
  height?: number;
  offsetX?: number;
  paused?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
  const seeds = useMemo(
    () =>
      Array.from({length: count}, (_, i) => ({
        ang: (i / count) * Math.PI * 2,
        rad: spread * (0.42 + ((i * 37) % 10) * 0.06),
        phase: i * 1.13,
        spd: 0.42 + (i % 3) * 0.14,
      })),
    [count, spread],
  );

  useFrame(({clock, camera}) => {
    const inst = meshRef.current;
    if (paused || !inst) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const u = (t * s.spd + s.phase) % 1;
      const wx = offsetX + Math.cos(s.ang + t * 0.55) * s.rad;
      const wz = Math.sin(s.ang + t * 0.55) * s.rad;
      const wy = baseY + u * height;
      const env = Math.sin(u * Math.PI);
      const sz = Math.max(0.01, (0.1 + (i % 2) * 0.04) * env);
      dMoteDummy.position.set(wx, wy, wz);
      dMoteDummy.quaternion.copy(camera.quaternion);
      dMoteDummy.scale.set(sz, sz, 1);
      dMoteDummy.updateMatrix();
      inst.setMatrixAt(i, dMoteDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[sharedQuadGeo, undefined, count]}
      frustumCulled={false}>
      <meshBasicMaterial
        color={color}
        toneMapped={false}
        transparent
        opacity={0.72}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

function DungeonAmbientParticles({
  floorKey,
  paused = false,
}: {
  floorKey: 'moss' | 'crypt' | 'caldera';
  paused?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
  const seeds = useMemo(() => {
    const arr: Array<{ox: number; oy: number; oz: number; phase: number; speed: number; scale: number}> = [];
    for (let i = 0; i < DUNGEON_MOTE_COUNT; i++) {
      const h1 = Math.abs(Math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(i * 78.233 + 1.618) * 28461.1234) % 1;
      const h3 = Math.abs(Math.sin(i * 39.425 + 7.77) * 19532.987) % 1;
      arr.push({
        ox: (h1 - 0.5) * 32,
        oy: 0.4 + h2 * 4.2,
        oz: (h3 - 0.5) * 32,
        phase: h1 * Math.PI * 2,
        speed: 0.55 + h2 * 0.85,
        scale: 0.1 + h3 * 0.075,
      });
    }
    return arr;
  }, []);

  const hdrColor = useMemo(() => {
    if (floorKey === 'caldera') return new THREE.Color(2.2, 1.0, 0.25);
    if (floorKey === 'crypt') return new THREE.Color(1.05, 1.35, 2.15);
    return new THREE.Color(0.85, 1.85, 1.15);
  }, [floorKey]);

  useFrame(({clock, camera}) => {
    if (paused || !meshRef.current) return;
    const t = clock.getElapsedTime();
    const cx = camera.position.x;
    const cz = camera.position.z - 8;
    for (let i = 0; i < DUNGEON_MOTE_COUNT; i++) {
      const s = seeds[i];
      const wx = cx + ((((s.ox + Math.sin(t * 0.8 + s.phase) * 1.6) % 32) + 48) % 32) - 16;
      const wz = cz + ((((s.oz + Math.cos(t * 0.7 + s.phase) * 1.6) % 32) + 48) % 32) - 16;
      const wy =
        floorKey === 'caldera'
          ? 0.3 + ((((s.oy + t * 1.35 * s.speed) % 4.6) + 4.6) % 4.6)
          : 0.5 + (s.oy % 3.6) + Math.sin(t * 1.3 + s.phase) * 0.32;
      const pulse = 0.7 + 0.35 * Math.sin(t * 4.5 + s.phase);
      const sz = s.scale * pulse;
      dMoteDummy.position.set(wx, wy, wz);
      dMoteDummy.quaternion.copy(camera.quaternion);
      dMoteDummy.scale.set(sz, sz, 1);
      dMoteDummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dMoteDummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[sharedQuadGeo, undefined, DUNGEON_MOTE_COUNT]}
      frustumCulled={false}>
      <meshBasicMaterial
        color={hdrColor}
        toneMapped={false}
        transparent
        opacity={0.85}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

function DungeonChest({
  def,
  opened,
  isNearby,
  showLabels,
  isTouch,
  onSelect,
}: {
  def: InteractableDef;
  opened: boolean;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const glintRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (glintRef.current && !opened) {
      const t = clock.getElapsedTime();
      glintRef.current.position.y = 1.65 + Math.sin(t * 3.8) * 0.14;
      glintRef.current.rotation.y = t * 2.0;
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.72, 0.8]} />
        <meshStandardMaterial color="#78350f" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <boxGeometry args={[1.2, 0.14, 0.84]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.25} />
      </mesh>
      <group
        position={[0, 0.72, 0.36]}
        rotation={[opened ? -1.15 : 0, 0, 0]}>
        <mesh position={[0, 0.14, -0.36]} castShadow>
          <boxGeometry args={[1.18, 0.28, 0.82]} />
          <meshStandardMaterial color="#92400e" roughness={0.85} flatShading />
        </mesh>
      </group>
      {!opened && (
        <mesh ref={glintRef} position={[0, 1.65, 0]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={1.8}
            flatShading
          />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.35, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={def.name}
            prompt={getInteractContextPrompt(def, {isTouch, opened})}
          />
        </Html>
      )}
    </group>
  );
}

function DungeonFloorSwitch({
  def,
  activated,
  accentColor,
  resetFlashTimestamp = 0,
  isNearby,
  showLabels,
  isTouch,
  onSelect,
}: {
  def: InteractableDef;
  activated: boolean;
  accentColor: string;
  resetFlashTimestamp?: number;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const crystalRef = useRef<THREE.Mesh>(null);
  const padMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const crystalMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const runeColor = def.switchColor;
  const isPuzzleSwitch = Boolean(def.puzzleId && runeColor);

  const padColor = isPuzzleSwitch
    ? runeColor!
    : activated
      ? '#34d399'
      : '#fde047';
  const emissiveBase = isPuzzleSwitch
    ? runeColor!
    : activated
      ? '#10b981'
      : accentColor;

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const resetAge =
      isPuzzleSwitch && resetFlashTimestamp > 0
        ? performance.now() - resetFlashTimestamp
        : 9999;
    const isFlashingError = resetAge >= 0 && resetAge < 650;

    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * (activated ? 1.2 : 2.5);
      crystalRef.current.position.y =
        (activated ? 0.62 : 1.18) + Math.sin(t * 3.8) * 0.1;
      crystalRef.current.position.x = isFlashingError
        ? Math.sin(resetAge * 0.08) * 0.14
        : 0;
    }
    if (padMatRef.current) {
      if (isFlashingError) {
        padMatRef.current.color.set('#ef4444');
        padMatRef.current.emissive.set('#ef4444');
        padMatRef.current.emissiveIntensity = 2.6;
      } else {
        padMatRef.current.color.set(padColor);
        padMatRef.current.emissive.set(emissiveBase);
        padMatRef.current.emissiveIntensity = isPuzzleSwitch
          ? activated
            ? 2.25
            : 1.05
          : activated
            ? 1.4
            : 1.9;
      }
    }
    if (crystalMatRef.current) {
      if (isFlashingError) {
        crystalMatRef.current.color.set('#fca5a5');
        crystalMatRef.current.emissive.set('#ef4444');
        crystalMatRef.current.emissiveIntensity = 2.8;
      } else {
        crystalMatRef.current.color.set(
          activated && isPuzzleSwitch ? '#ffffff' : padColor,
        );
        crystalMatRef.current.emissive.set(padColor);
        crystalMatRef.current.emissiveIntensity = activated ? 2.3 : 1.55;
      }
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[2.5, 0.16, 2.5]} />
        <meshStandardMaterial color="#334155" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, activated ? 0.12 : 0.24, 0]}>
        <boxGeometry args={[1.9, 0.16, 1.9]} />
        <meshStandardMaterial
          ref={padMatRef}
          color={padColor}
          emissive={emissiveBase}
          emissiveIntensity={activated ? 1.8 : 1.4}
          toneMapped={!isPuzzleSwitch}
          flatShading
        />
      </mesh>
      {isPuzzleSwitch && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.38, 1.66, 16]} />
          <meshBasicMaterial
            color={activated ? '#ffffff' : runeColor!}
            toneMapped={false}
            transparent
            opacity={activated ? 0.92 : 0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      <mesh ref={crystalRef} position={[0, 1.15, 0]}>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial
          ref={crystalMatRef}
          color={padColor}
          emissive={padColor}
          emissiveIntensity={1.6}
          toneMapped={!isPuzzleSwitch}
          flatShading
        />
      </mesh>
      {!activated && (
        <GlintCueParticles
          color={padColor}
          count={6}
          spread={1.35}
          baseY={0.28}
          height={1.45}
        />
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.25, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={def.name}
            prompt={getInteractContextPrompt(def, {isTouch, activated})}
          />
        </Html>
      )}
    </group>
  );
}

/**
 * Ascending 3-Brazier Cue Pedestal (1st -> 2nd -> 3rd height + left-to-right color order)
 * that unmistakably telegraphs the ordered floor-switch sequence to unlock a dungeon's
 * optional Relic Vault and flashes crimson on an out-of-order reset.
 */
function OrderedCueBrazierGroup({
  puzzle,
  position,
  activatedSwitches,
  solved,
  resetFlashTimestamp,
  paused,
}: {
  puzzle: DungeonOrderedPuzzleSpec;
  position: [number, number];
  activatedSwitches: string[];
  solved: boolean;
  resetFlashTimestamp: number;
  paused: boolean;
}) {
  const flameRefs = useRef<Array<THREE.Mesh | null>>([null, null, null]);
  const flameMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([
    null,
    null,
    null,
  ]);
  const heights = [1.05, 1.5, 1.95] as const;

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const resetAge =
      resetFlashTimestamp > 0 ? performance.now() - resetFlashTimestamp : 9999;
    const isResetting = resetAge >= 0 && resetAge < 650;

    for (let i = 0; i < puzzle.sequence.length; i++) {
      const mesh = flameRefs.current[i];
      const mat = flameMatRefs.current[i];
      const stepLit = solved || activatedSwitches.includes(puzzle.sequence[i]);
      const baseColor = puzzle.stepColors[i] ?? '#fde047';
      if (mesh) {
        const sc =
          (stepLit ? 1.24 : 0.86) + Math.sin(t * 7.2 + i * 1.4) * 0.1;
        mesh.scale.setScalar(sc);
        mesh.rotation.y = t * (stepLit ? 3.2 : 1.5) + i;
      }
      if (mat) {
        if (isResetting) {
          mat.color.set('#fca5a5');
          mat.emissive.set('#ef4444');
          mat.emissiveIntensity = 3.0;
        } else {
          mat.color.set(stepLit ? '#ffffff' : baseColor);
          mat.emissive.set(baseColor);
          mat.emissiveIntensity = stepLit ? 2.8 : 1.35;
        }
      }
    }
  });

  return (
    <group position={[position[0], 0, position[1]]}>
      {/* Carved stone cue plinth holding all 3 ascending braziers */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.95, 0.32, 0.92]} />
        <meshStandardMaterial color="#1e293b" roughness={0.9} flatShading />
      </mesh>
      {puzzle.sequence.map((swId, idx) => {
        const bx = (idx - 1) * 0.95;
        const h = heights[idx] ?? 1.4;
        const col = puzzle.stepColors[idx] ?? '#fde047';
        const lit = solved || activatedSwitches.includes(swId);
        return (
          <group key={`cue-${swId}`} position={[bx, 0, 0]}>
            {/* Ascending stone pedestal column (1st short -> 2nd mid -> 3rd tall) */}
            <mesh position={[0, 0.32 + h * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.22, h, 6]} />
              <meshStandardMaterial
                color={lit ? '#475569' : '#334155'}
                roughness={0.88}
                flatShading
              />
            </mesh>
            {/* Iron brazier bowl */}
            <mesh position={[0, 0.36 + h, 0]}>
              <cylinderGeometry args={[0.3, 0.18, 0.2, 6]} />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.85}
                flatShading
              />
            </mesh>
            {/* Glowing colored rune crystal flame */}
            <mesh
              ref={(el) => {
                flameRefs.current[idx] = el;
              }}
              position={[0, 0.66 + h, 0]}>
              <octahedronGeometry args={[0.28, 0]} />
              <meshStandardMaterial
                ref={(el) => {
                  flameMatRefs.current[idx] = el;
                }}
                color={lit ? '#ffffff' : col}
                emissive={col}
                emissiveIntensity={lit ? 2.8 : 1.35}
                toneMapped={false}
                flatShading
              />
            </mesh>
            {/* 1, 2, or 3 tiny luminous order pips embedded on front of each brazier plinth */}
            {Array.from({length: idx + 1}, (_, pipIdx) => (
              <mesh
                key={`pip-${pipIdx}`}
                position={[
                  (pipIdx - idx * 0.5) * 0.18,
                  0.17,
                  0.48,
                ]}>
                <boxGeometry args={[0.1, 0.1, 0.04]} />
                <meshBasicMaterial
                  color={lit ? '#ffffff' : col}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Telegraphed Chamber Floor Hazard:
 * - Volcanic Caldera 'magma_vent': dormant grate -> expanding pulsing orange-gold heat ring -> active magma geyser.
 * - Sunken Crypt 'collapsing_tile': cracked slab -> trembling tile with glowing cyan-amber cracks -> sunken dark abyss pit.
 */
function DungeonHazardTile({
  hazard,
  paused,
}: {
  hazard: DungeonHazardSpec;
  paused: boolean;
}) {
  const warnRingRef = useRef<THREE.Mesh>(null);
  const warnMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const geyserRef = useRef<THREE.Group>(null);
  const coreMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const slabRef = useRef<THREE.Group>(null);
  const pitRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const st = evaluateDungeonHazardState(hazard, t);

    if (hazard.kind === 'magma_vent') {
      if (warnRingRef.current && warnMatRef.current) {
        if (st.phase === 'safe') {
          warnRingRef.current.visible = false;
        } else if (st.phase === 'windup') {
          warnRingRef.current.visible = true;
          const sc = 0.62 + st.phaseProgress * 0.58;
          warnRingRef.current.scale.set(sc, sc, 1);
          warnRingRef.current.rotation.z = t * 3.5;
          warnMatRef.current.color.set('#fde047');
          warnMatRef.current.opacity =
            0.45 + 0.45 * Math.abs(Math.sin(t * 14));
        } else {
          warnRingRef.current.visible = true;
          const sc = 1.05 + Math.sin(t * 18) * 0.1;
          warnRingRef.current.scale.set(sc, sc, 1);
          warnMatRef.current.color.set('#ff5722');
          warnMatRef.current.opacity = 0.92;
        }
      }
      if (coreMatRef.current) {
        coreMatRef.current.emissiveIntensity =
          st.phase === 'active'
            ? 3.1
            : st.phase === 'windup'
              ? 1.1 + st.phaseProgress * 1.4
              : 0.3;
      }
      if (geyserRef.current) {
        if (st.phase === 'active') {
          geyserRef.current.visible = true;
          const env = Math.sin(st.phaseProgress * Math.PI);
          const hScale = Math.max(0.25, env * 1.15);
          const wScale = 0.88 + Math.sin(t * 24) * 0.14;
          geyserRef.current.scale.set(wScale, hScale, wScale);
          geyserRef.current.rotation.y = t * 5.2;
        } else {
          geyserRef.current.visible = false;
        }
      }
    } else {
      // Sunken Crypt 'collapsing_tile'
      if (slabRef.current) {
        if (st.phase === 'safe') {
          slabRef.current.position.set(0, 0.05, 0);
          slabRef.current.rotation.set(0, 0, 0);
          slabRef.current.visible = true;
        } else if (st.phase === 'windup') {
          const jitter = (0.04 + st.phaseProgress * 0.08) * Math.sin(t * 52);
          const jitterZ = (0.04 + st.phaseProgress * 0.07) * Math.cos(t * 46);
          slabRef.current.position.set(
            jitter,
            0.05 - st.phaseProgress * 0.05,
            jitterZ,
          );
          slabRef.current.rotation.set(
            Math.sin(t * 36) * 0.05 * st.phaseProgress,
            0,
            Math.cos(t * 42) * 0.05 * st.phaseProgress,
          );
          slabRef.current.visible = true;
        } else {
          // Slab dropped away into the dark crypt pit during active window
          slabRef.current.position.set(0, -0.75, 0);
          slabRef.current.visible = false;
        }
      }
      if (pitRef.current) {
        pitRef.current.visible = st.phase === 'active';
      }
      if (warnRingRef.current && warnMatRef.current) {
        if (st.phase === 'safe') {
          warnRingRef.current.visible = false;
        } else if (st.phase === 'windup') {
          warnRingRef.current.visible = true;
          warnRingRef.current.scale.setScalar(
            0.94 + Math.sin(t * 16) * 0.05,
          );
          warnMatRef.current.color.set('#38bdf8');
          warnMatRef.current.opacity =
            0.4 + 0.5 * Math.abs(Math.sin(t * 14));
        } else {
          warnRingRef.current.visible = true;
          warnRingRef.current.scale.setScalar(1.0);
          warnMatRef.current.color.set('#f43f5e');
          warnMatRef.current.opacity = 0.9;
        }
      }
    }
  });

  if (hazard.kind === 'magma_vent') {
    return (
      <group position={hazard.position}>
        {/* Iron lava vent rim embedded cleanly in dungeon floor */}
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <cylinderGeometry args={[1.65, 1.85, 0.1, 8]} />
          <meshStandardMaterial color="#292524" roughness={0.9} flatShading />
        </mesh>
        {/* Glowing magma pit core */}
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.28, 12]} />
          <meshStandardMaterial
            ref={coreMatRef}
            color="#ea580c"
            emissive="#ff5722"
            emissiveIntensity={0.4}
            toneMapped={false}
          />
        </mesh>
        {/* Crossed dark iron vent grate bars */}
        <mesh position={[0, 0.11, 0]}>
          <boxGeometry args={[2.4, 0.06, 0.16]} />
          <meshStandardMaterial color="#1c1917" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.11, 0]}>
          <boxGeometry args={[0.16, 0.06, 2.4]} />
          <meshStandardMaterial color="#1c1917" roughness={0.85} />
        </mesh>
        {/* Expanding pulsing telegraph warning ring */}
        <mesh
          ref={warnRingRef}
          visible={false}
          position={[0, 0.13, 0]}
          rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.55, 2.05, 20]} />
          <meshBasicMaterial
            ref={warnMatRef}
            color="#fde047"
            toneMapped={false}
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Blazing vertical magma geyser column during active eruption */}
        <group ref={geyserRef} visible={false} position={[0, 0.1, 0]}>
          <mesh position={[0, 1.65, 0]}>
            <cylinderGeometry args={[0.92, 1.32, 3.3, 8]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#ff4500"
              emissiveIntensity={2.6}
              toneMapped={false}
              transparent
              opacity={0.82}
              flatShading
            />
          </mesh>
          <mesh position={[0, 1.85, 0]}>
            <cylinderGeometry args={[0.45, 0.72, 3.6, 6]} />
            <meshBasicMaterial color="#fef08a" toneMapped={false} />
          </mesh>
        </group>
      </group>
    );
  }

  // Sunken Crypt Collapsing Ancient Floor Tile
  return (
    <group position={hazard.position}>
      {/* Recessed stone pit frame */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[4.2, 0.04, 4.2]} />
        <meshStandardMaterial color="#1e1b2e" roughness={0.95} />
      </mesh>
      {/* Swirling dark abyssal recess revealed during active collapse */}
      <mesh
        ref={pitRef}
        visible={false}
        position={[0, 0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.7, 3.7]} />
        <meshBasicMaterial color="#05030f" />
      </mesh>
      {/* Movable cracked ancient stone slab */}
      <group ref={slabRef} position={[0, 0.05, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[3.65, 0.12, 3.65]} />
          <meshStandardMaterial
            color="#4b5270"
            roughness={0.92}
            flatShading
          />
        </mesh>
        {/* Crisp dark X fracture fissures signaling unstable masonry */}
        <mesh position={[0, 0.07, 0]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[3.4, 0.02, 0.14]} />
          <meshBasicMaterial color="#111322" />
        </mesh>
        <mesh position={[0, 0.07, 0]} rotation={[0, -Math.PI / 4, 0]}>
          <boxGeometry args={[3.4, 0.02, 0.14]} />
          <meshBasicMaterial color="#111322" />
        </mesh>
      </group>
      {/* Glowing warning perimeter border during wind-up tremor & active collapse */}
      <mesh
        ref={warnRingRef}
        visible={false}
        position={[0, 0.14, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.75, 2.15, 4]} />
        <meshBasicMaterial
          ref={warnMatRef}
          color="#38bdf8"
          toneMapped={false}
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function DungeonWarpPad({
  def,
  color,
  isNearby,
  showLabels,
  isTouch,
  onSelect,
}: {
  def: InteractableDef;
  color: string;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (ringRef.current) ringRef.current.rotation.z = t * 1.6;
    if (innerRef.current) {
      innerRef.current.rotation.z = -t * 2.3;
      innerRef.current.position.y = 0.22 + Math.sin(t * 3.5) * 0.08;
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[1.65, 1.85, 0.16, 8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} flatShading />
      </mesh>
      <mesh
        ref={ringRef}
        position={[0, 0.18, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.48, 12]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      <mesh
        ref={innerRef}
        position={[0, 0.22, 0]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.72, 6]} />
        <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
      </mesh>
      {showLabels && isNearby && (
        <Html position={[0, 2.1, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={def.name}
            prompt={getInteractContextPrompt(def, {isTouch})}
          />
        </Html>
      )}
    </group>
  );
}

function DungeonHealingSpring({
  def,
  used,
  isNearby,
  showLabels,
  isTouch,
  paused = false,
  onSelect,
}: {
  def: InteractableDef;
  used: boolean;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  paused?: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const lotusRef = useRef<THREE.Mesh>(null);
  const mistRef = useRef<THREE.Mesh>(null);
  const sharedQuadGeo = useMemo(() => getSharedAmbientQuadGeometry(), []);
  const mistTex = useMemo(() => getPixelMistPuffTexture(), []);
  useFrame(({clock, camera}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    if (lotusRef.current) {
      lotusRef.current.position.y = 0.85 + Math.sin(t * 3.0) * 0.14;
      lotusRef.current.rotation.y = t * 1.4;
    }
    if (mistRef.current && !used) {
      const u = (t * 0.35) % 1;
      mistRef.current.position.set(
        Math.sin(t * 0.9) * 0.45,
        0.65 + u * 1.15,
        Math.cos(t * 0.8) * 0.35,
      );
      mistRef.current.quaternion.copy(camera.quaternion);
      const sc = 0.65 + Math.sin(u * Math.PI) * 0.65;
      mistRef.current.scale.set(sc * 1.3, sc * 0.9, 1);
    }
  });
  const waterCol = used ? '#475569' : '#38bdf8';

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.65, 1.9, 0.5, 8]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} flatShading />
      </mesh>
      {used ? (
        <mesh position={[0, 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.32, 16]} />
          <meshStandardMaterial
            color={waterCol}
            emissive="#1e293b"
            emissiveIntensity={0.2}
            roughness={0.35}
          />
        </mesh>
      ) : (
        <PixelWater
          position={[0, 0.53, 0]}
          radius={1.34}
          mode="fountain"
          deepColor="#134e6f"
          midColor="#2889b8"
          foamColor="#a3e3ff"
          reflectColor="#e8f9ff"
          fogColor="#132820"
          fogNear={32}
          fogFar={92}
          pixelScale={20}
          speed={1.2}
          paused={paused}
        />
      )}
      {!used && (
        <>
          <mesh ref={lotusRef} position={[0, 0.85, 0]}>
            <octahedronGeometry args={[0.32, 0]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#38bdf8"
              emissiveIntensity={2.0}
              flatShading
            />
          </mesh>
          <mesh ref={mistRef} geometry={sharedQuadGeo} position={[0, 0.9, 0]}>
            <meshBasicMaterial
              map={mistTex}
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.25, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={def.name}
            prompt={getInteractContextPrompt(def, {isTouch, used})}
          />
        </Html>
      )}
    </group>
  );
}

function DungeonPortalProp({
  def,
  color,
  isNearby,
  showLabels,
  isTouch,
  onSelect,
}: {
  def: InteractableDef;
  color: string;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (ringRef.current) ringRef.current.rotation.z = t * 1.8;
    if (coreRef.current) {
      coreRef.current.position.y = 1.6 + Math.sin(t * 3.2) * 0.18;
      coreRef.current.rotation.y = -t * 1.4;
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.1, 1.75, 20]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ringRef} position={[0, 1.6, 0]}>
        <torusGeometry args={[1.15, 0.14, 8, 20]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.0}
          flatShading
        />
      </mesh>
      <mesh ref={coreRef} position={[0, 1.6, 0]}>
        <octahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive={color}
          emissiveIntensity={2.2}
          flatShading
        />
      </mesh>
      {showLabels && isNearby && (
        <Html position={[0, 3.35, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={def.name}
            prompt={getInteractContextPrompt(def, {isTouch})}
          />
        </Html>
      )}
    </group>
  );
}

const miniBossPatrolScratch = {x: 0, z: 0, vx: 0, vz: 0};

function RoamingMiniBossProp({
  dungeonDef,
  inter,
  canPatrol = true,
  isNearby,
  showLabels,
  isTouch,
  paused,
  onSelect,
}: {
  dungeonDef: DungeonDef;
  inter: InteractableDef;
  canPatrol?: boolean;
  isNearby: boolean;
  showLabels: boolean;
  isTouch: boolean;
  paused: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const grpRef = useRef<THREE.Group>(null);
  const spriteFlipRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    if (paused || !grpRef.current) return;
    if (canPatrol && dungeonDef.miniBossPatrol) {
      getDungeonMiniBossPos(
        dungeonDef,
        clock.getElapsedTime(),
        miniBossPatrolScratch,
      );
      const bob =
        Math.abs(miniBossPatrolScratch.vx) > 0.05 ||
        Math.abs(miniBossPatrolScratch.vz) > 0.05
          ? Math.abs(Math.sin(clock.getElapsedTime() * 8.0)) * 0.14
          : 0;
      grpRef.current.position.set(
        miniBossPatrolScratch.x,
        bob,
        miniBossPatrolScratch.z,
      );
      if (spriteFlipRef.current && Math.abs(miniBossPatrolScratch.vx) > 0.1) {
        // MonsterVisual natively faces left (-X); mirror cleanly when patrolling right (+X)
        spriteFlipRef.current.scale.x = miniBossPatrolScratch.vx > 0 ? -1 : 1;
      }
    }
  });

  const archetype = inter.miniBossArchetype ?? dungeonDef.miniBossArchetype;
  const primaryColor =
    inter.miniBossPrimaryColor ?? dungeonDef.miniBossPrimaryColor;
  const accentColor =
    inter.miniBossAccentColor ?? dungeonDef.miniBossAccentColor;

  return (
    <group
      ref={grpRef}
      position={inter.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(inter);
      }}>
      <group ref={spriteFlipRef}>
        <MonsterVisual
          archetype={archetype}
          primaryColor={primaryColor}
          accentColor={accentColor}
          scale={inter.requiredVaultId ? 1.38 : 1.32}
          isTargeted={isNearby}
        />
      </group>
      {showLabels && isNearby && (
        <Html position={[0, 3.7, 0]} center zIndexRange={[10, 0]}>
          <DungeonContextPrompt
            name={inter.name}
            variant="boss"
            prompt={getInteractContextPrompt(inter, {isTouch})}
          />
        </Html>
      )}
    </group>
  );
}

/**
 * Grid-Driven Sprawling Indoor Pixel-Art Dungeon Environment.
 * Dynamically builds distinct 9-to-11-chamber labyrinths for Mossback Hollow,
 * Sunken Crypt, and Volcanic Caldera with south-cutaway walls, water/lava chasms,
 * multi-seal boss doors, locked wing gates, secret cracked walls, warp pads, and healing springs.
 */
export function DungeonEnvironment({
  dungeonId,
  unlockedDungeonDoors,
  activatedSwitches,
  solvedDungeonVaults,
  openedSecretWalls,
  usedDungeonSprings,
  bossDefeated,
  defeatedMiniBosses,
  openedChests,
  nearbyId,
  showLabels,
  showTouchControls = false,
  paused = false,
  gateUnlockEvent = null,
  puzzleResetPulse = null,
  onSelectInteractable,
}: {
  dungeonId: DungeonId;
  unlockedDungeonDoors: string[];
  activatedSwitches: string[];
  solvedDungeonVaults: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  bossDefeated: boolean;
  defeatedMiniBosses: string[];
  openedChests: string[];
  nearbyId: string | null;
  showLabels: boolean;
  showTouchControls?: boolean;
  paused?: boolean;
  gateUnlockEvent?: DungeonGateFocusEvent | null;
  puzzleResetPulse?: {dungeonId: DungeonId; timestamp: number} | null;
  onSelectInteractable: (def: InteractableDef) => void;
}) {
  const dungeonRootRef = useRef<THREE.Group>(null);
  useEffect(() => {
    const root = dungeonRootRef.current;
    return () => {
      disposeTransientObjectTree(root);
    };
  }, [dungeonId]);

  const def = DUNGEONS[dungeonId];
  const worldTex = useMemo(() => getPixelWorldAssets(), []);

  const floorTex =
    def.floorKey === 'moss'
      ? worldTex.dungeonMossTex
      : def.floorKey === 'crypt'
        ? worldTex.dungeonCryptTex
        : worldTex.dungeonCalderaTex;
  const floorBump =
    def.floorKey === 'moss'
      ? worldTex.dungeonMossBump
      : def.floorKey === 'crypt'
        ? worldTex.dungeonCryptBump
        : worldTex.dungeonCalderaBump;

  const sealState = getBossSealProgress(
    def,
    activatedSwitches,
    defeatedMiniBosses,
    unlockedDungeonDoors,
  );
  const bossDoorOpen = sealState.isOpen;
  const wingDoorOpen = def.wingSwitchId
    ? activatedSwitches.includes(def.wingSwitchId)
    : true;
  const vaultDoorOpen = def.vaultDoor
    ? solvedDungeonVaults.includes(def.vaultDoor.vaultId)
    : true;
  const secretWallOpen = def.secretWallId
    ? openedSecretWalls.includes(def.secretWallId)
    : true;
  const resetFlashTs =
    puzzleResetPulse?.dungeonId === dungeonId ? puzzleResetPulse.timestamp : 0;

  // Precompute all wall blocks, floor tiles, chasm tiles & torch locations from def.grid
  const layout = useMemo(() => {
    const walls: Array<{x: number; z: number; cutaway: boolean}> = [];
    const floors: Array<{x: number; z: number; ch: string}> = [];
    const chasms: Array<{x: number; z: number}> = [];
    const torches: Array<[number, number, number]> = [];

    const rows = def.grid.length;
    const cols = def.grid[0].length;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = def.grid[r][c];
        const [wx, wz] = gridToWorld(c, r);
        if (ch === '#') {
          // Only render wall cells adjacent to at least one floor or chasm tile (keeps mesh count super lean!)
          let nearPlayable = false;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                const nch = def.grid[nr][nc];
                if (nch !== '#') nearPlayable = true;
              }
            }
          }
          if (!nearPlayable) continue;
          // If the cell immediately north (r - 1) is walkable, render this south wall low so the angled camera sees clearly!
          const northWalkable = r > 0 && isWalkableChar(def.grid[r - 1][c]);
          walls.push({x: wx, z: wz, cutaway: northWalkable});
        } else if (ch === '~') {
          chasms.push({x: wx, z: wz});
        } else {
          floors.push({x: wx, z: wz, ch});
        }
      }
    }

    // Place atmospheric braziers neatly on room corners without obstructing corridors
    const torchCells: Array<[number, number]> = [
      [5, 11],
      [7, 11],
      [5, 4],
      [7, 4],
      [4, 2],
      [8, 2],
      [4, 1],
      [8, 1],
      [3, 9],
      [9, 9],
      [2, 5],
      [10, 5],
    ];
    for (const [tc, tr] of torchCells) {
      if (isWalkableChar(def.grid[tr]?.[tc])) {
        const [tx, tz] = gridToWorld(tc, tr);
        torches.push([tx + (tc < 6 ? -2.2 : 2.2), 0, tz - 2.1]);
      }
    }

    return {walls, floors, chasms, torches};
  }, [def.grid]);

  const bossDoorPos = useMemo(
    () => gridToWorld(def.bossDoorCell[0], def.bossDoorCell[1]),
    [def.bossDoorCell],
  );
  const wingDoorPos = useMemo(
    () =>
      def.wingDoorCell
        ? gridToWorld(def.wingDoorCell[0], def.wingDoorCell[1])
        : null,
    [def.wingDoorCell],
  );
  const secretWallPos = useMemo(
    () =>
      def.secretWallCell
        ? gridToWorld(def.secretWallCell[0], def.secretWallCell[1])
        : null,
    [def.secretWallCell],
  );
  const vaultDoorPos = useMemo(
    () =>
      def.vaultDoor
        ? gridToWorld(def.vaultDoor.cell[0], def.vaultDoor.cell[1])
        : null,
    [def.vaultDoor],
  );

  // Per-seal visual crystal colors on the Boss Sanctum Gate
  const sealCrystals = useMemo(() => {
    const list: boolean[] = [];
    for (const swId of def.requiredSwitchIds) {
      list.push(
        unlockedDungeonDoors.includes(def.id) ||
          activatedSwitches.includes(swId),
      );
    }
    if (def.requiresMiniBoss) {
      list.push(
        unlockedDungeonDoors.includes(def.id) ||
          defeatedMiniBosses.includes(def.miniBossId),
      );
    }
    return list;
  }, [
    def.id,
    def.requiredSwitchIds,
    def.requiresMiniBoss,
    def.miniBossId,
    unlockedDungeonDoors,
    activatedSwitches,
    defeatedMiniBosses,
  ]);

  const S = DUNGEON_CELL_SIZE;

  return (
    <group ref={dungeonRootRef}>
      {/* Indoor atmospheric depth fog */}
      <fog attach="fog" args={[def.fogColor, 32, 92]} />

      {/* Solid Indoor Physics Floor Slab covering the entire 13x13 labyrinth */}
      <RigidBody type="fixed" name="dungeon_floor" friction={1}>
        <CuboidCollider args={[44, 0.5, 44]} position={[0, -0.5, 0]} />
      </RigidBody>

      {/* Walkable Low-Frequency 16-Bit Stone Flagstone Floor Tiles (Zero Moiré) */}
      {layout.floors.map((f, idx) => (
        <mesh
          key={`df-${idx}`}
          position={[f.x, 0, f.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow>
          <planeGeometry args={[S + 0.04, S + 0.04]} />
          <meshStandardMaterial
            map={floorTex}
            bumpMap={floorBump}
            bumpScale={0.14}
            color={getDungeonFloorCellTint(def.floorKey, f.ch, f.x, f.z)}
            roughness={0.94}
          />
        </mesh>
      ))}

      {/* Recessed Glowing Water / Flood / Molten Lava Chasms (~) with Smooth Frictionless Guardrails */}
      <RigidBody type="fixed" colliders={false}>
        {layout.chasms.map((ch, idx) => (
          <React.Fragment key={`dc-${idx}`}>
            <CuboidCollider
              args={[S / 2 - 0.22, 2.2, S / 2 - 0.22]}
              position={[ch.x, 1.5, ch.z]}
              friction={0}
              restitution={0}
            />
            <PixelWater
              position={[ch.x, -0.14, ch.z]}
              size={[S + 0.08, S + 0.08]}
              mode={def.floorKey === 'caldera' ? 'lava' : 'water'}
              deepColor={
                def.floorKey === 'caldera'
                  ? '#5c1708'
                  : def.floorKey === 'crypt'
                    ? '#16284a'
                    : '#123d38'
              }
              midColor={
                def.floorKey === 'caldera'
                  ? '#d94c14'
                  : def.floorKey === 'crypt'
                    ? '#274c7d'
                    : '#1f6b5e'
              }
              foamColor={
                def.floorKey === 'caldera'
                  ? '#ff9033'
                  : def.floorKey === 'crypt'
                    ? '#7da3d4'
                    : '#6bb8a4'
              }
              reflectColor={
                def.floorKey === 'caldera'
                  ? '#ffe382'
                  : def.accentGlow
              }
              fogColor={def.fogColor}
              fogNear={32}
              fogFar={92}
              pixelScale={2.8}
              speed={0.95}
              paused={paused}
            />
            {/* Subtle stone lip frame around chasm */}
            <mesh position={[ch.x, -0.02, ch.z]} receiveShadow>
              <boxGeometry args={[S, 0.06, S]} />
              <meshStandardMaterial
                color="#0f172a"
                transparent
                opacity={0.18}
              />
            </mesh>
          </React.Fragment>
        ))}
      </RigidBody>

      {/* Solid Grid Walls (#) with Inset Frictionless Hitboxes & Smart South-Cutaway */}
      <RigidBody type="fixed" colliders={false}>
        {layout.walls.map((w, idx) => {
          const visH = w.cutaway ? 1.15 : 3.9;
          return (
            <React.Fragment key={`dw-${idx}`}>
              <CuboidCollider
                args={[S / 2 - 0.18, 2.2, S / 2 - 0.18]}
                position={[w.x, 2.2, w.z]}
                friction={0}
                restitution={0}
              />
              <mesh
                position={[w.x, visH / 2, w.z]}
                castShadow={!w.cutaway}
                receiveShadow>
                <boxGeometry args={[S, visH, S]} />
                <meshStandardMaterial
                  map={worldTex.stoneWallTex}
                  bumpMap={worldTex.stoneWallBump}
                  bumpScale={0.28}
                  color={def.wallColor}
                  roughness={0.93}
                />
              </mesh>
              <mesh position={[w.x, visH + 0.08, w.z]}>
                <boxGeometry args={[S + 0.04, 0.16, S + 0.04]} />
                <meshStandardMaterial color={def.trimColor} roughness={0.85} />
              </mesh>
            </React.Fragment>
          );
        })}
      </RigidBody>

      {/* Sculpted Dungeon Stone Pillars with Solid Frictionless Colliders (enforced in worldTerrain.ts + Rapier) */}
      {def.pillars.length > 0 && (
        <RigidBody type="fixed" name="dungeon_pillars" colliders={false}>
          {def.pillars.map((p) => {
            const h = p.height ?? 3.8;
            const shaftW = p.radius * 1.48;
            const baseW = p.radius * 1.9;
            return (
              <React.Fragment key={p.id}>
                <CuboidCollider
                  args={[p.radius * 0.92, h * 0.5, p.radius * 0.92]}
                  position={[p.x, h * 0.5, p.z]}
                  friction={0}
                  restitution={0}
                />
                <group position={[p.x, 0, p.z]}>
                  {/* Grounded stone plinth */}
                  <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
                    <boxGeometry args={[baseW, 0.44, baseW]} />
                    <meshStandardMaterial
                      map={worldTex.stoneWallTex}
                      bumpMap={worldTex.stoneWallBump}
                      bumpScale={0.26}
                      color={def.wallColor}
                      roughness={0.94}
                    />
                  </mesh>
                  {/* Carved pixel-stone pillar shaft */}
                  <mesh position={[0, h * 0.5 + 0.1, 0]} castShadow receiveShadow>
                    <boxGeometry args={[shaftW, h - 0.55, shaftW]} />
                    <meshStandardMaterial
                      map={worldTex.stoneWallTex}
                      bumpMap={worldTex.stoneWallBump}
                      bumpScale={0.28}
                      color={def.floorKey === 'moss' ? '#4a614e' : def.wallColor}
                      roughness={0.92}
                    />
                  </mesh>
                  {/* Mossy/trimmed pillar capital */}
                  <mesh position={[0, h - 0.16, 0]} castShadow receiveShadow>
                    <boxGeometry args={[baseW * 1.04, 0.34, baseW * 1.04]} />
                    <meshStandardMaterial
                      color={def.trimColor}
                      roughness={0.88}
                    />
                  </mesh>
                </group>
              </React.Fragment>
            );
          })}
        </RigidBody>
      )}

      {/* Boss Sanctum Rune Circle */}
      <mesh
        position={[def.bossPosition[0], 0.02, def.bossPosition[2]]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.4, 4.4, 24]} />
        <meshBasicMaterial
          color={bossDefeated ? '#34d399' : def.accentGlow}
          transparent
          opacity={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Flickering Pooled Point Lights + Visual Dungeon Braziers / Torches + Ambient Spores/Wisps/Embers */}
      <DungeonAmbientParticles floorKey={def.floorKey} paused={paused} />
      <DungeonTorchLights
        torches={layout.torches}
        color={def.floorKey === 'caldera' ? '#ff9442' : '#ffbb66'}
        paused={paused}
      />
      {layout.torches.map((pos, idx) => (
        <DungeonTorch
          key={`dt-${idx}`}
          position={pos}
          color={def.accentGlow}
          paused={paused}
        />
      ))}

      {/* ==================================================================== */}
      {/* MULTI-SEAL BOSS SANCTUM GATE (Shows 2 or 3 glowing seal crystals!)   */}
      {/* ==================================================================== */}
      {def.isMiniDungeon ? null : !bossDoorOpen ? (
        <RigidBody
          type="fixed"
          position={[bossDoorPos[0], 0, bossDoorPos[1]]}
          colliders={false}>
          <CuboidCollider
            args={[S / 2 - 0.12, 2.4, 0.5]}
            position={[0, 2.4, 0]}
            friction={0}
            restitution={0}
          />
          <mesh position={[0, 2.05, 0]} castShadow>
            <boxGeometry args={[S - 0.1, 4.1, 1.0]} />
            <meshStandardMaterial
              color="#1e293b"
              roughness={0.85}
              flatShading
            />
          </mesh>
          {/* Diegetic Seal Crystals (Crimson/Accent = Locked, Emerald = Broken!) */}
          {sealCrystals.map((lit, idx) => {
            const offset =
              (idx - (sealCrystals.length - 1) / 2) * 1.55;
            const c = lit ? '#34d399' : def.doorColor;
            return (
              <mesh key={`sc-${idx}`} position={[offset, 2.15, 0.58]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial
                  color={c}
                  emissive={c}
                  emissiveIntensity={2.0}
                  flatShading
                />
              </mesh>
            );
          })}
          {showLabels && nearbyId?.endsWith('_door') && (
            <Html position={[0, 4.55, 0.5]} center zIndexRange={[10, 0]}>
              <DungeonContextPrompt
                name={`Sealed Gate (${sealState.broken}/${sealState.total})`}
                prompt={getInteractContextPrompt(
                  {kind: 'dungeon_door'},
                  {isTouch: showTouchControls},
                )}
              />
            </Html>
          )}
        </RigidBody>
      ) : (
        <group position={[bossDoorPos[0], 0, bossDoorPos[1]]}>
          <mesh position={[0, 4.0, 0]}>
            <boxGeometry args={[S + 0.1, 0.55, 1.1]} />
            <meshStandardMaterial
              color={def.trimColor}
              emissive="#34d399"
              emissiveIntensity={0.65}
            />
          </mesh>
        </group>
      )}

      {/* ==================================================================== */}
      {/* LOCKED WING / OVERGROWN VINE GATE                                    */}
      {/* ==================================================================== */}
      {wingDoorPos && !wingDoorOpen && (
        <RigidBody
          type="fixed"
          position={[wingDoorPos[0], 0, wingDoorPos[1]]}
          colliders={false}>
          <CuboidCollider
            args={[S / 2 - 0.12, 2.4, 0.5]}
            position={[0, 2.4, 0]}
            friction={0}
            restitution={0}
          />
          {def.wingDoorStyle === 'vine' ? (
            <>
              {/* Tangled mossy timber & gnarled emerald vine barricade */}
              <mesh position={[0, 1.85, 0]} castShadow receiveShadow>
                <boxGeometry args={[S - 0.15, 3.7, 0.72]} />
                <meshStandardMaterial
                  map={worldTex.stoneWallTex}
                  color="#26402a"
                  roughness={0.94}
                />
              </mesh>
              {[-2.1, -1.0, 0.1, 1.2, 2.2].map((vx, i) => (
                <mesh
                  key={`vg-v-${i}`}
                  position={[vx, 1.85, 0.42]}
                  rotation={[0, 0, i % 2 === 0 ? 0.18 : -0.18]}
                  castShadow>
                  <boxGeometry args={[0.38, 3.85, 0.28]} />
                  <meshStandardMaterial
                    color={i % 2 === 0 ? '#15803d' : '#3f6212'}
                    roughness={0.9}
                    flatShading
                  />
                </mesh>
              ))}
              {[-0.9, 0.4, 1.7].map((vy, i) => (
                <mesh
                  key={`vg-h-${i}`}
                  position={[0, 1.75 + vy * 0.72, 0.48]}
                  rotation={[0, 0, i % 2 === 0 ? 0.08 : -0.09]}>
                  <boxGeometry args={[S - 0.2, 0.34, 0.22]} />
                  <meshStandardMaterial
                    color={i === 1 ? '#4d7c0f' : '#166534'}
                    roughness={0.9}
                    flatShading
                  />
                </mesh>
              ))}
              <mesh position={[0, 2.05, 0.62]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial
                  color="#bbf7d0"
                  emissive="#22c55e"
                  emissiveIntensity={2.0}
                  toneMapped={false}
                  flatShading
                />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 1.9, 0]} castShadow>
                <boxGeometry args={[S - 0.15, 3.8, 0.75]} />
                <meshStandardMaterial
                  color="#334155"
                  roughness={0.85}
                  flatShading
                />
              </mesh>
              {[-1.8, -0.6, 0.6, 1.8].map((bx, i) => (
                <mesh key={`wb-${i}`} position={[bx, 1.9, 0.42]}>
                  <boxGeometry args={[0.24, 3.6, 0.16]} />
                  <meshStandardMaterial
                    color="#94a3b8"
                    metalness={0.5}
                    roughness={0.4}
                  />
                </mesh>
              ))}
              <mesh position={[0, 2.0, 0.52]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#f59e0b"
                  emissiveIntensity={1.8}
                  flatShading
                />
              </mesh>
            </>
          )}
          {showLabels &&
            (nearbyId?.includes('wing_door') ||
              nearbyId?.includes('vine_door')) && (
              <Html position={[0, 4.3, 0.4]} center zIndexRange={[10, 0]}>
                <DungeonContextPrompt
                  name={def.wingDoorName ?? 'Locked Wing Gate'}
                  prompt={getInteractContextPrompt(
                    {kind: 'dungeon_wing_door'},
                    {isTouch: showTouchControls},
                  )}
                />
              </Html>
            )}
        </RigidBody>
      )}
      {wingDoorPos && wingDoorOpen && def.wingDoorStyle === 'vine' && (
        <group position={[wingDoorPos[0], 0, wingDoorPos[1]]}>
          {/* Parted vine arch overhead showing the gate is now open */}
          <mesh position={[0, 3.9, 0]}>
            <boxGeometry args={[S + 0.1, 0.5, 0.95]} />
            <meshStandardMaterial
              color="#365314"
              emissive="#22c55e"
              emissiveIntensity={
                gateUnlockEvent?.dungeonId === dungeonId &&
                gateUnlockEvent.style === 'vine'
                  ? 1.85
                  : 0.55
              }
            />
          </mesh>
        </group>
      )}

      {/* ==================================================================== */}
      {/* ORDERED-SWITCH PUZZLE CUE BRAZIERS & SEALED OPTIONAL RELIC VAULT GATE */}
      {/* ==================================================================== */}
      {def.orderedPuzzle &&
        def.orderedPuzzle.cuePositions.map((pos, cIdx) => (
          <OrderedCueBrazierGroup
            key={`cue-grp-${def.orderedPuzzle!.id}-${cIdx}`}
            puzzle={def.orderedPuzzle!}
            position={pos}
            activatedSwitches={activatedSwitches}
            solved={vaultDoorOpen}
            resetFlashTimestamp={resetFlashTs}
            paused={paused}
          />
        ))}

      {def.vaultDoor && vaultDoorPos && !vaultDoorOpen && (
        <RigidBody
          type="fixed"
          position={[vaultDoorPos[0], 0, vaultDoorPos[1]]}
          colliders={false}>
          <CuboidCollider
            args={[S / 2 - 0.12, 2.4, 0.5]}
            position={[0, 2.4, 0]}
            friction={0}
            restitution={0}
          />
          {/* Ornate barred Optional Relic Vault gate */}
          <mesh position={[0, 3.65, 0]} castShadow>
            <boxGeometry args={[S - 0.08, 0.75, 0.95]} />
            <meshStandardMaterial
              color="#251d3d"
              roughness={0.85}
              flatShading
            />
          </mesh>
          {[-2.2, -1.1, 0, 1.1, 2.2].map((bx, i) => (
            <mesh key={`vbar-${i}`} position={[bx, 1.85, 0]} castShadow>
              <boxGeometry args={[0.24, 3.6, 0.24]} />
              <meshStandardMaterial
                color="#475569"
                metalness={0.6}
                roughness={0.35}
              />
            </mesh>
          ))}
          <mesh position={[0, 1.85, 0]}>
            <boxGeometry args={[S - 0.25, 0.26, 0.28]} />
            <meshStandardMaterial
              color="#334155"
              metalness={0.5}
              roughness={0.4}
            />
          </mesh>
          {/* 3 Colored Sequence Lock Crystals reflecting live progress (1->2->3) */}
          {def.orderedPuzzle?.sequence.map((swId, idx) => {
            const offset = (idx - 1) * 1.35;
            const col = def.orderedPuzzle!.stepColors[idx] ?? '#fde047';
            const lit = activatedSwitches.includes(swId);
            return (
              <mesh key={`vc-${swId}`} position={[offset, 2.25, 0.36]}>
                <octahedronGeometry args={[0.36, 0]} />
                <meshStandardMaterial
                  color={lit ? '#ffffff' : col}
                  emissive={col}
                  emissiveIntensity={lit ? 2.8 : 0.75}
                  toneMapped={false}
                  flatShading
                />
              </mesh>
            );
          })}
          {showLabels && nearbyId?.includes('vault_door') && (
            <Html position={[0, 4.35, 0.4]} center zIndexRange={[10, 0]}>
              <DungeonContextPrompt
                name={def.vaultDoor.name}
                prompt={getInteractContextPrompt(
                  {kind: 'dungeon_vault_door'},
                  {isTouch: showTouchControls},
                )}
              />
            </Html>
          )}
        </RigidBody>
      )}
      {def.vaultDoor && vaultDoorPos && vaultDoorOpen && (
        <group position={[vaultDoorPos[0], 0, vaultDoorPos[1]]}>
          <mesh position={[0, 3.95, 0]}>
            <boxGeometry args={[S + 0.1, 0.5, 1.0]} />
            <meshStandardMaterial
              color="#251d3d"
              emissive={def.vaultDoor.accentColor}
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      )}

      {/* ==================================================================== */}
      {/* TELEGRAPHED CHAMBER HAZARDS (Magma Vents & Collapsing Ancient Tiles) */}
      {/* ==================================================================== */}
      {def.hazards.map((hz) => (
        <DungeonHazardTile key={hz.id} hazard={hz} paused={paused} />
      ))}

      {/* Gate Unlock Highlight Pulse & Parting Effect when a Floor Switch activates */}
      {gateUnlockEvent && gateUnlockEvent.dungeonId === dungeonId && (
        <DungeonGateUnlockPulse
          key={gateUnlockEvent.id}
          event={gateUnlockEvent}
          paused={paused}
        />
      )}

      {/* ==================================================================== */}
      {/* SECRET CRACKED WALL (Inspect to shatter & reveal hidden vault!)      */}
      {/* ==================================================================== */}
      {secretWallPos && !secretWallOpen && (
        <RigidBody
          type="fixed"
          position={[secretWallPos[0], 0, secretWallPos[1]]}
          colliders={false}>
          <CuboidCollider
            args={[S / 2 - 0.18, 2.2, S / 2 - 0.18]}
            position={[0, 2.2, 0]}
            friction={0}
            restitution={0}
          />
          <mesh position={[0, 1.95, 0]} castShadow receiveShadow>
            <boxGeometry args={[S - 0.1, 3.9, S - 0.1]} />
            <meshStandardMaterial
              map={worldTex.stoneWallTex}
              bumpMap={worldTex.stoneWallBump}
              bumpScale={0.32}
              color="#695c4e"
              roughness={0.95}
            />
          </mesh>
          {/* Glowing golden fracture lines hinting at a breakable secret wall */}
          <mesh position={[S / 2 - 0.02, 1.85, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.1, 2.4]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[S / 2 + 0.08, 1.8, 0]}>
            <octahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={1.6}
              flatShading
            />
          </mesh>
          {/* Faint drifting golden dust/glint motes telegraphing unbroken secret wall */}
          <GlintCueParticles
            color="#fef08a"
            count={8}
            spread={1.15}
            baseY={0.5}
            height={2.6}
            offsetX={S / 2 + 0.35}
            paused={paused}
          />
          {showLabels && nearbyId?.includes('secret') && (
            <Html position={[0, 4.35, 0]} center zIndexRange={[10, 0]}>
              <DungeonContextPrompt
                name="Cracked Wall"
                prompt={getInteractContextPrompt(
                  {kind: 'dungeon_secret_wall'},
                  {isTouch: showTouchControls},
                )}
              />
            </Html>
          )}
        </RigidBody>
      )}

      {/* ==================================================================== */}
      {/* INTERACTABLES: Exit, Switches, Warps, Spring, Chests, Mini-Boss, Boss */}
      {/* ==================================================================== */}
      {def.interactables.map((inter) => {
        const isNearby = nearbyId === inter.id;

        if (inter.kind === 'dungeon_exit') {
          return (
            <group
              key={inter.id}
              position={inter.position}
              onClick={(e) => {
                e.stopPropagation();
                onSelectInteractable(inter);
              }}>
              <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[5.0, 2.4]} />
                <meshBasicMaterial color="#60a5fa" transparent opacity={0.45} />
              </mesh>
              <mesh position={[0, 0.14, 0.4]}>
                <boxGeometry args={[4.4, 0.28, 1.4]} />
                <meshStandardMaterial color="#64748b" roughness={0.9} />
              </mesh>
              {showLabels && isNearby && (
                <Html position={[0, 2.0, 0]} center zIndexRange={[10, 0]}>
                  <DungeonContextPrompt
                    name={inter.name}
                    prompt={getInteractContextPrompt(inter, {
                      isTouch: showTouchControls,
                    })}
                  />
                </Html>
              )}
            </group>
          );
        }

        if (inter.kind === 'dungeon_switch' && inter.switchId) {
          const isLit =
            activatedSwitches.includes(inter.switchId) ||
            Boolean(inter.puzzleId && vaultDoorOpen);
          return (
            <DungeonFloorSwitch
              key={inter.id}
              def={inter}
              activated={isLit}
              accentColor={def.accentGlow}
              resetFlashTimestamp={inter.puzzleId ? resetFlashTs : 0}
              isNearby={isNearby}
              showLabels={showLabels}
              isTouch={showTouchControls}
              onSelect={onSelectInteractable}
            />
          );
        }

        if (inter.kind === 'dungeon_warp') {
          return (
            <DungeonWarpPad
              key={inter.id}
              def={inter}
              color={def.accentGlow}
              isNearby={isNearby}
              showLabels={showLabels}
              isTouch={showTouchControls}
              onSelect={onSelectInteractable}
            />
          );
        }

        if (inter.kind === 'dungeon_spring') {
          return (
            <DungeonHealingSpring
              key={inter.id}
              def={inter}
              used={usedDungeonSprings.includes(inter.id)}
              isNearby={isNearby}
              showLabels={showLabels}
              isTouch={showTouchControls}
              paused={paused}
              onSelect={onSelectInteractable}
            />
          );
        }

        if (inter.kind === 'chest') {
          const lockedBehindVault = Boolean(
            inter.requiredVaultId &&
              !solvedDungeonVaults.includes(inter.requiredVaultId),
          );
          return (
            <DungeonChest
              key={inter.id}
              def={inter}
              opened={openedChests.includes(inter.id)}
              isNearby={!lockedBehindVault && isNearby}
              showLabels={!lockedBehindVault && showLabels}
              isTouch={showTouchControls}
              onSelect={(dInter) => {
                if (!lockedBehindVault) onSelectInteractable(dInter);
              }}
            />
          );
        }

        if (inter.kind === 'dungeon_miniboss') {
          const mbId = inter.miniBossId ?? def.miniBossId;
          if (defeatedMiniBosses.includes(mbId)) return null;
          const lockedBehindVault = Boolean(
            inter.requiredVaultId &&
              !solvedDungeonVaults.includes(inter.requiredVaultId),
          );
          return (
            <RoamingMiniBossProp
              key={inter.id}
              dungeonDef={def}
              inter={inter}
              canPatrol={mbId === def.miniBossId}
              isNearby={!lockedBehindVault && isNearby}
              showLabels={!lockedBehindVault && showLabels}
              isTouch={showTouchControls}
              paused={paused}
              onSelect={(dInter) => {
                if (!lockedBehindVault) onSelectInteractable(dInter);
              }}
            />
          );
        }

        if (inter.kind === 'dungeon_boss') {
          if (bossDefeated) return null;
          return (
            <group
              key={inter.id}
              position={inter.position}
              onClick={(e) => {
                e.stopPropagation();
                onSelectInteractable(inter);
              }}>
              <MonsterVisual
                archetype={def.bossArchetype}
                primaryColor={def.bossPrimaryColor}
                accentColor={def.bossAccentColor}
                scale={Math.min(1.25, def.bossScale * 0.78)}
                isTargeted={isNearby}
              />
              {showLabels && isNearby && (
                <Html position={[0, 5.85, 0]} center zIndexRange={[10, 0]}>
                  <DungeonContextPrompt
                    name={`BOSS: ${inter.name}`}
                    variant="boss"
                    prompt={getInteractContextPrompt(inter, {
                      isTouch: showTouchControls,
                    })}
                  />
                </Html>
              )}
            </group>
          );
        }

        if (inter.kind === 'dungeon_portal') {
          if (!bossDefeated) return null;
          return (
            <DungeonPortalProp
              key={inter.id}
              def={inter}
              color="#38bdf8"
              isNearby={isNearby}
              showLabels={showLabels}
              isTouch={showTouchControls}
              onSelect={onSelectInteractable}
            />
          );
        }

        return null;
      })}
    </group>
  );
}
