// tslint:disable
/* eslint-disable */
import {Html} from '@react-three/drei';
import {useFrame} from '@react-three/fiber';
import {CuboidCollider, RigidBody} from '@react-three/rapier';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  DUNGEON_CELL_SIZE,
  DUNGEONS,
  getBossSealProgress,
  gridToWorld,
} from './dungeons';
import {MonsterVisual} from './MonsterVisual';
import {getPixelWorldAssets} from './pixelSprites';
import {PixelWater} from './PixelWater';
import type {DungeonId, InteractableDef} from './types';

function isWalkableChar(ch: string | undefined): boolean {
  return ch === '.' || ch === 'E' || ch === 'R' || ch === 'S';
}

const DUNGEON_LIGHT_POOL = 8;
const dLightDist = new Float32Array(64);
const dLightTop = new Int32Array(DUNGEON_LIGHT_POOL);

function DungeonTorchLights({
  torches,
  color,
}: {
  torches: Array<[number, number, number]>;
  color: string;
}) {
  const refs = useRef<Array<THREE.PointLight | null>>(
    Array.from({length: DUNGEON_LIGHT_POOL}, () => null),
  );

  useFrame(({clock, camera}) => {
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
}: {
  position: [number, number, number];
  color: string;
}) {
  const flameRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (flameRef.current) {
      const t = clock.getElapsedTime();
      flameRef.current.scale.setScalar(
        0.92 + Math.sin(t * 9 + position[0] + position[2]) * 0.14,
      );
      flameRef.current.rotation.y = t * 2.2;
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
    </group>
  );
}

const DUNGEON_MOTE_COUNT = 38;
const dMoteDummy = new THREE.Object3D();

function DungeonAmbientParticles({floorKey}: {floorKey: 'moss' | 'crypt' | 'caldera'}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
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
        scale: 0.065 + h3 * 0.055,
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
    if (!meshRef.current) return;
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
      dMoteDummy.position.set(wx, wy, wz);
      dMoteDummy.rotation.set(0, t + s.phase, 0);
      dMoteDummy.scale.setScalar(s.scale * pulse);
      dMoteDummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dMoteDummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, DUNGEON_MOTE_COUNT]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color={hdrColor}
        toneMapped={false}
        transparent
        opacity={0.85}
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
  onSelect,
}: {
  def: InteractableDef;
  opened: boolean;
  isNearby: boolean;
  showLabels: boolean;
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
      {isNearby && !opened && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.2, 18]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.25, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} {opened ? '[LOOTED]' : '· OPEN'}
          </div>
        </Html>
      )}
    </group>
  );
}

function DungeonFloorSwitch({
  def,
  activated,
  accentColor,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  activated: boolean;
  accentColor: string;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const crystalRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (crystalRef.current) {
      const t = clock.getElapsedTime();
      crystalRef.current.rotation.y = t * (activated ? 0.8 : 2.4);
      crystalRef.current.position.y =
        (activated ? 0.55 : 1.15) + Math.sin(t * 3.5) * 0.1;
    }
  });

  const padColor = activated ? '#34d399' : '#fde047';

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
          color={padColor}
          emissive={activated ? '#10b981' : accentColor}
          emissiveIntensity={activated ? 1.4 : 1.9}
          flatShading
        />
      </mesh>
      <mesh ref={crystalRef} position={[0, 1.15, 0]}>
        <octahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial
          color={padColor}
          emissive={padColor}
          emissiveIntensity={1.6}
          flatShading
        />
      </mesh>
      {showLabels && isNearby && (
        <Html position={[0, 2.1, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} {activated ? '[ACTIVATED]' : '· ACTIVATE'}
          </div>
        </Html>
      )}
    </group>
  );
}

function DungeonWarpPad({
  def,
  color,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  color: string;
  isNearby: boolean;
  showLabels: boolean;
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
        <Html position={[0, 2.0, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
            {def.name} · WARP
          </div>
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
  onSelect,
}: {
  def: InteractableDef;
  used: boolean;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const lotusRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (lotusRef.current) {
      const t = clock.getElapsedTime();
      lotusRef.current.position.y = 0.85 + Math.sin(t * 3.0) * 0.14;
      lotusRef.current.rotation.y = t * 1.4;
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
        />
      )}
      {!used && (
        <mesh ref={lotusRef} position={[0, 0.85, 0]}>
          <octahedronGeometry args={[0.32, 0]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#38bdf8"
            emissiveIntensity={2.0}
            flatShading
          />
        </mesh>
      )}
      {isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.95, 2.25, 20]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.15, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} {used ? '[DEPLETED]' : '· RESTORE HP & MP'}
          </div>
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
  onSelect,
}: {
  def: InteractableDef;
  color: string;
  isNearby: boolean;
  showLabels: boolean;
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
        <Html position={[0, 3.25, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
            {def.name} · WARP OUT
          </div>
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
  openedSecretWalls,
  usedDungeonSprings,
  bossDefeated,
  defeatedMiniBosses,
  openedChests,
  nearbyId,
  showLabels,
  onSelectInteractable,
}: {
  dungeonId: DungeonId;
  unlockedDungeonDoors: string[];
  activatedSwitches: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  bossDefeated: boolean;
  defeatedMiniBosses: string[];
  openedChests: string[];
  nearbyId: string | null;
  showLabels: boolean;
  onSelectInteractable: (def: InteractableDef) => void;
}) {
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

  const miniBossDefeated = defeatedMiniBosses.includes(def.miniBossId);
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
  const secretWallOpen = def.secretWallId
    ? openedSecretWalls.includes(def.secretWallId)
    : true;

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
    <group>
      {/* Indoor atmospheric depth fog */}
      <fog attach="fog" args={[def.fogColor, 32, 92]} />

      {/* Solid Indoor Physics Floor Slab covering the entire 13x13 labyrinth */}
      <RigidBody type="fixed" name="dungeon_floor" friction={1}>
        <CuboidCollider args={[44, 0.5, 44]} position={[0, -0.5, 0]} />
      </RigidBody>

      {/* Walkable Pixel-Art Room & Corridor Floor Tiles with Pixel Bump Depth */}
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
            bumpScale={0.22}
            color={f.ch === 'R' ? '#c8dde6' : '#ffffff'}
            roughness={0.92}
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
      <DungeonAmbientParticles floorKey={def.floorKey} />
      <DungeonTorchLights
        torches={layout.torches}
        color={def.floorKey === 'caldera' ? '#ff9442' : '#ffbb66'}
      />
      {layout.torches.map((pos, idx) => (
        <DungeonTorch key={`dt-${idx}`} position={pos} color={def.accentGlow} />
      ))}

      {/* ==================================================================== */}
      {/* MULTI-SEAL BOSS SANCTUM GATE (Shows 2 or 3 glowing seal crystals!)   */}
      {/* ==================================================================== */}
      {!bossDoorOpen ? (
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
            <Html position={[0, 4.5, 0.5]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
                SEALED ({sealState.broken}/{sealState.total}) · PRESS SPACE FOR HINT
              </div>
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
      {/* LOCKED WING GATE (e.g. Sunken Crypt East Ossuary Gate)               */}
      {/* ==================================================================== */}
      {wingDoorPos && !wingDoorOpen && (
        <RigidBody
          type="fixed"
          position={[wingDoorPos[0], 0, wingDoorPos[1]]}
          colliders={false}>
          <CuboidCollider
            args={[S / 2 - 0.12, 2.4, 0.48]}
            position={[0, 2.4, 0]}
            friction={0}
            restitution={0}
          />
          <mesh position={[0, 1.9, 0]} castShadow>
            <boxGeometry args={[S - 0.15, 3.8, 0.75]} />
            <meshStandardMaterial color="#334155" roughness={0.85} flatShading />
          </mesh>
          {[-1.8, -0.6, 0.6, 1.8].map((bx, i) => (
            <mesh key={`wb-${i}`} position={[bx, 1.9, 0.42]}>
              <boxGeometry args={[0.24, 3.6, 0.16]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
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
          {showLabels && nearbyId?.includes('wing_door') && (
            <Html position={[0, 4.2, 0.4]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
                {def.wingDoorName ?? 'LOCKED WING GATE'} · FIND LEVER
              </div>
            </Html>
          )}
        </RigidBody>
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
          {showLabels && nearbyId?.includes('secret') && (
            <Html position={[0, 4.3, 0]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
                CRACKED WALL · PRESS SPACE TO BREAK
              </div>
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
                <Html position={[0, 1.9, 0]} center zIndexRange={[10, 0]}>
                  <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
                    {inter.name} · {inter.roleLabel}
                  </div>
                </Html>
              )}
            </group>
          );
        }

        if (inter.kind === 'dungeon_switch' && inter.switchId) {
          const isLit = activatedSwitches.includes(inter.switchId);
          return (
            <DungeonFloorSwitch
              key={inter.id}
              def={inter}
              activated={isLit}
              accentColor={def.accentGlow}
              isNearby={isNearby}
              showLabels={showLabels}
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
              onSelect={onSelectInteractable}
            />
          );
        }

        if (inter.kind === 'chest') {
          return (
            <DungeonChest
              key={inter.id}
              def={inter}
              opened={openedChests.includes(inter.id)}
              isNearby={isNearby}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }

        if (inter.kind === 'dungeon_miniboss') {
          if (miniBossDefeated) return null;
          return (
            <group
              key={inter.id}
              position={inter.position}
              onClick={(e) => {
                e.stopPropagation();
                onSelectInteractable(inter);
              }}>
              <MonsterVisual
                archetype={def.miniBossArchetype}
                primaryColor={def.miniBossPrimaryColor}
                accentColor={def.miniBossAccentColor}
                scale={1.32}
                isTargeted={isNearby}
              />
              {showLabels && isNearby && (
                <Html position={[0, 3.6, 0]} center zIndexRange={[10, 0]}>
                  <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
                    {inter.name} · {inter.roleLabel}
                  </div>
                </Html>
              )}
            </group>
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
                <Html position={[0, 5.8, 0]} center zIndexRange={[10, 0]}>
                  <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#7f1d1d] to-[#3b0a14] border-2 border-white px-2.5 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
                    BOSS: {inter.name} · CHALLENGE!
                  </div>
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
              onSelect={onSelectInteractable}
            />
          );
        }

        return null;
      })}
    </group>
  );
}
