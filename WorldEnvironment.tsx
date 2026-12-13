// tslint:disable
/* eslint-disable */
import {Html} from '@react-three/drei';
import {useFrame} from '@react-three/fiber';
import {
  BallCollider,
  CuboidCollider,
  CylinderCollider,
  RigidBody,
} from '@react-three/rapier';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  ENEMY_TEMPLATES,
  SECRET_BOSSES,
  SIDE_QUESTS,
  TOWN_AND_WORLD_INTERACTABLES,
} from './constants';
import {
  getMonsterPixelSprites,
  getNpcPixelSprites,
  getPixelWorldAssets,
  getSoftOvalShadowTexture,
  getVehiclePixelSprites,
} from './pixelSprites';
import {PixelWater} from './PixelWater';
import {getWorldWarmLights, sampleSpriteWarmth} from './worldLights';
import type {
  InteractableDef,
  SecretBossId,
  SideQuestId,
  VehicleId,
  WorldRegionId,
} from './types';
import {createSeededRandom} from './utils';
import {
  CITADEL_MOUNTAIN_OUTER,
  DEFAULT_AIRSHIP_POS,
  FROSTPEAK_ISLE,
  getTerrainKind,
  inRect,
  MAINLAND_BEACHES,
  PORT_MIRE_CHANNEL,
  SKYCREST_MOUNTAIN_OUTER,
  SUNKEN_ATOLL,
} from './worldTerrain';

// ============================================================================
// PROCEDURAL CANVAS TEXTURES & NOISE (Zero external image files)
// ============================================================================

function makeFbmNoise(seed: number) {
  const rng = createSeededRandom(seed);
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + t * (b - a);
  const grad = (h: number, x: number, y: number) =>
    (h & 1 ? x : -x) + (h & 2 ? y : -y);

  function noise2(x: number, y: number) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const A = p[X] + Y;
    const B = p[X + 1] + Y;
    return lerp(
      lerp(grad(p[A], x, y), grad(p[B], x - 1, y), u),
      lerp(grad(p[A + 1], x, y - 1), grad(p[B + 1], x - 1, y - 1), u),
      v,
    );
  }

  return (x: number, y: number) => {
    let s = 0;
    let a = 0.5;
    let f = 1;
    let n = 0;
    for (let i = 0; i < 3; i++) {
      s += a * noise2(x * f, y * f);
      n += a;
      a *= 0.5;
      f *= 2;
    }
    return (s / n) * 0.5 + 0.5;
  };
}

// ============================================================================
// HAZE WALL (Atmospheric horizon dissolve)
// ============================================================================

function HazeWall({
  radius = 540,
  height = 68,
  color = '#d9c5a7',
}: {
  radius?: number;
  height?: number;
  color?: string;
}) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const col = new THREE.Color(color);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const gr = ctx.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    gr.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0)`);
    gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 16, 128);
    return new THREE.CanvasTexture(c);
  }, [color]);

  return (
    <mesh position={[0, height * 0.38, -90]}>
      <cylinderGeometry args={[radius, radius, height, 44, 1, true]} />
      <meshBasicMaterial
        map={texture}
        transparent
        side={THREE.DoubleSide}
        fog={false}
        depthWrite={false}
      />
    </mesh>
  );
}

// ============================================================================
// SUBTLE DIAGONAL SUNBEAMS (GOD RAYS) FILTERING THROUGH TREES & TOWN WALLS
// ============================================================================

let cachedWarmPoolTex: THREE.CanvasTexture | null = null;

/**
 * Soft warm radial light-pool texture placed on cobblestones and earth beneath lanterns,
 * hearth windows, forges, campfires, and shrine braziers to deepen tabletop lighting contrast.
 */
function getWarmLightPoolTexture(): THREE.CanvasTexture {
  if (cachedWarmPoolTex) return cachedWarmPoolTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0.0, 'rgba(255, 224, 152, 0.95)');
  gr.addColorStop(0.28, 'rgba(255, 174, 72, 0.62)');
  gr.addColorStop(0.62, 'rgba(235, 128, 38, 0.22)');
  gr.addColorStop(1.0, 'rgba(200, 95, 20, 0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedWarmPoolTex = tex;
  return tex;
}

function WarmGroundLightPool({
  position,
  radius = 3.2,
  color = '#ffbe66',
  opacity = 0.42,
  speed = 8.5,
  paused = false,
}: {
  position: [number, number, number];
  radius?: number;
  color?: string;
  opacity?: number;
  speed?: number;
  paused?: boolean;
}) {
  const tex = useMemo(() => getWarmLightPoolTexture(), []);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const seed = position[0] * 0.41 + position[2] * 0.67;

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const flick =
      0.92 +
      Math.sin(t * speed + seed) * 0.08 +
      Math.cos(t * (speed * 1.65) + seed * 1.9) * 0.05;
    if (matRef.current) {
      matRef.current.opacity = opacity * flick;
    }
    if (meshRef.current) {
      const s = 0.96 + flick * 0.06;
      meshRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial
        ref={matRef}
        map={tex}
        color={color}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

let cachedGroundPatchTex: THREE.CanvasTexture | null = null;

/**
 * Crisp pixel-dithered organic ground variation decal texture (NearestFilter)
 * for mossy hollows, worn ochre earth pockets, and weathered plaza flagstones.
 */
function getGroundPatchTexture(): THREE.CanvasTexture {
  if (cachedGroundPatchTex) return cachedGroundPatchTex;
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 24, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = (x - 11.5) / 11;
      const dy = (y - 11.5) / 11;
      const d = dx * dx + dy * dy;
      if (d < 0.42) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(x, y, 1, 1);
      } else if (d < 0.78 && ((x + y) & 1) === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.fillRect(x, y, 1, 1);
      } else if (d < 0.96 && (x % 2 === 0 && y % 2 === 0)) {
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  cachedGroundPatchTex = tex;
  return tex;
}

/**
 * World-space macro surface variation patches across Alderbrook & the overworld
 * so large lawns, cobblestones, and dirt plains show painterly tonal depth & weathering.
 */
function TerrainVariationPatches() {
  const patchTex = useMemo(() => getGroundPatchTexture(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const patches = useMemo(() => {
    const rng = createSeededRandom(5192);
    const list: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sz: number;
      rot: number;
      col: string;
    }> = [];

    // 1. Subtle weathered moss & worn ochre puddles inside Alderbrook cobblestone square
    for (let i = 0; i < 28; i++) {
      const x = (rng() - 0.5) * 40;
      const z = 1 + (rng() - 0.5) * 40;
      list.push({
        x,
        y: 0.026,
        z,
        sx: 3.4 + rng() * 4.4,
        sz: 3.0 + rng() * 4.2,
        rot: rng() * Math.PI,
        col:
          i % 3 === 0
            ? '#334227' // mossy stone crevice patch
            : i % 3 === 1
              ? '#5c4d3a' // worn ochre dust patch
              : '#36383a', // damp weathered slate shadow
      });
    }

    // 2. Broad organic painterly meadow, mossy shade & warm soil patches across Overworld
    for (let i = 0; i < 190; i++) {
      const x = (rng() - 0.5) * 415;
      const z = -255 + rng() * 336;
      // Skip Port Mire open ocean channel
      if (x > 94 && x < 150 && z > 18 && z < 96) continue;
      // Skip inside Alderbrook walls (handled above)
      if (x > -24 && x < 24 && z > -23 && z < 25) continue;

      let col = '#2a3b20';
      if (z < -142) {
        // Cinder Ridge basalt & ochre ash patches
        col = i % 3 === 0 ? '#241b18' : i % 3 === 1 ? '#573f31' : '#3d2d26';
      } else if (x > 24 || z < -86) {
        // Whispering Ruins damp slate & moss pockets
        col = i % 3 === 0 ? '#222d2a' : i % 3 === 1 ? '#3b4a43' : '#4a5257';
      } else {
        // Verdant Wilds deep mossy pockets, sunlit olive turf & warm ochre dirt peeks
        const r = rng();
        col =
          r < 0.42
            ? '#293a1f'
            : r < 0.74
              ? '#4e6137'
              : '#6e5739';
      }

      list.push({
        x,
        y: 0.016,
        z,
        sx: 6.5 + rng() * 11.0,
        sz: 5.5 + rng() * 10.5,
        rot: rng() * Math.PI,
        col,
      });
    }

    return list;
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    patches.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(-Math.PI / 2, 0, p.rot);
      dummy.scale.set(p.sx, p.sz, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      c.set(p.col);
      mesh.setColorAt(i, c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [patches]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, patches.length]}
      receiveShadow>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial
        map={patchTex}
        transparent
        opacity={0.34}
        roughness={0.96}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

let cachedGodRayTex: THREE.CanvasTexture | null = null;

function getGodRayTexture(): THREE.CanvasTexture {
  if (cachedGodRayTex) return cachedGodRayTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 128);

  // Softly feathered diagonal light shafts (brightest near upper canopy/walls, smooth fade at bottom)
  const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
  vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  vGrad.addColorStop(0.16, 'rgba(255, 255, 255, 0.65)');
  vGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.32)');
  vGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.08)');
  vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  // Multi-stripe soft canopy breakup so rays look filtered through leaves & battlements
  const stripes = [
    {cx: 18, w: 14, a: 0.55},
    {cx: 33, w: 18, a: 0.9},
    {cx: 48, w: 12, a: 0.48},
  ];
  for (const s of stripes) {
    ctx.save();
    ctx.globalAlpha = s.a;
    const hGrad = ctx.createLinearGradient(s.cx - s.w, 0, s.cx + s.w, 0);
    hGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
    hGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(s.cx - s.w, 0, s.w * 2, 128);
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedGodRayTex = tex;
  return tex;
}

const RAY_OFFSETS: ReadonlyArray<{
  dx: number;
  dz: number;
  w: number;
  h: number;
  phase: number;
}> = [
  {dx: -13.5, dz: -11.5, w: 6.2, h: 20, phase: 0.2},
  {dx: -5.2, dz: -14.2, w: 5.4, h: 19, phase: 1.5},
  {dx: 6.8, dz: -12.8, w: 6.8, h: 21, phase: 2.7},
  {dx: 14.5, dz: -9.5, w: 5.8, h: 19.5, phase: 4.1},
  {dx: -11.0, dz: -3.2, w: 5.0, h: 18, phase: 5.2},
  {dx: 11.8, dz: -2.4, w: 5.4, h: 18.5, phase: 0.9},
];

function DiagonalSunbeams({
  region,
  paused,
}: {
  region: WorldRegionId;
  paused: boolean;
}) {
  const rayTex = useMemo(() => getGodRayTexture(), []);
  const groupRef = useRef<THREE.Group>(null);
  const matRefs = useRef<Array<THREE.MeshBasicMaterial | null>>(
    Array.from({length: RAY_OFFSETS.length}, () => null),
  );

  const isMoonlit =
    region === 'ruins' ||
    region === 'port_mire' ||
    region === 'citadel' ||
    region === 'frostpeak_isle';
  const isCinder = region === 'ridge' || region === 'ashenwatch';
  const beamColor = isMoonlit
    ? '#b5d2ff'
    : isCinder
      ? '#ffb36b'
      : '#ffe6b0';
  const baseOpacity = isMoonlit ? 0.085 : isCinder ? 0.075 : 0.125;
  const tiltZ = isMoonlit ? 0.42 : -0.44;

  useFrame(({clock, camera}) => {
    if (paused || !groupRef.current) return;
    const t = clock.getElapsedTime();
    // Snap softly to a subtle world-anchored grid around the camera so rays feel fixed among trees & walls
    const anchorX = Math.round(camera.position.x / 18) * 18;
    const anchorZ = Math.round((camera.position.z - 10) / 18) * 18;
    groupRef.current.position.x = THREE.MathUtils.lerp(
      groupRef.current.position.x,
      anchorX,
      0.04,
    );
    groupRef.current.position.z = THREE.MathUtils.lerp(
      groupRef.current.position.z,
      anchorZ,
      0.04,
    );

    for (let i = 0; i < RAY_OFFSETS.length; i++) {
      const mat = matRefs.current[i];
      if (!mat) continue;
      const pulse = 0.72 + 0.28 * Math.sin(t * 0.42 + RAY_OFFSETS[i].phase);
      mat.opacity = baseOpacity * pulse;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, -4]}>
      {RAY_OFFSETS.map((r, idx) => (
        <mesh
          key={`ray-${idx}`}
          position={[r.dx, r.h * 0.42, r.dz]}
          rotation={[0.08, idx % 2 === 0 ? 0.14 : -0.14, tiltZ]}>
          <planeGeometry args={[r.w, r.h]} />
          <meshBasicMaterial
            ref={(el) => {
              matRefs.current[idx] = el;
            }}
            map={rayTex}
            color={beamColor}
            transparent
            opacity={baseOpacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}

// ============================================================================
// REGION-SPECIFIC FLOATING PIXEL PARTICLES (2 Distinct Instanced Layers)
// Town/Forests: Drifting sunlit dust motes + tumbling petals/leaves
// Ruins/Port Mire: Faint drifting ground mist + glowing moonlit wisps
// Cinder Ridge/Ashenwatch: Rising dark volcanic ash + glowing HDR embers
// ============================================================================

const AMBIENT_COUNT_A = 72; // Primary layer: petals / mist / ash
const AMBIENT_COUNT_B = 46; // Accent layer: sunlit dust motes / glowing wisps / glowing embers
const moteDummy = new THREE.Object3D();

function RegionalAtmosphericParticles({
  region,
  paused,
}: {
  region: WorldRegionId;
  paused: boolean;
}) {
  const layerARef = useRef<THREE.InstancedMesh>(null);
  const layerBRef = useRef<THREE.InstancedMesh>(null);
  const matARef = useRef<THREE.MeshBasicMaterial>(null);
  const matBRef = useRef<THREE.MeshBasicMaterial>(null);

  const seedsA = useMemo(() => {
    const rng = createSeededRandom(9012);
    return Array.from({length: AMBIENT_COUNT_A}, () => ({
      ox: (rng() - 0.5) * 44,
      oy: 0.4 + rng() * 6.4,
      oz: (rng() - 0.5) * 44,
      phase: rng() * Math.PI * 2,
      speed: 0.5 + rng() * 0.85,
      scale: 0.08 + rng() * 0.09,
    }));
  }, []);

  const seedsB = useMemo(() => {
    const rng = createSeededRandom(9551);
    return Array.from({length: AMBIENT_COUNT_B}, () => ({
      ox: (rng() - 0.5) * 40,
      oy: 0.5 + rng() * 5.6,
      oz: (rng() - 0.5) * 40,
      phase: rng() * Math.PI * 2,
      speed: 0.45 + rng() * 0.9,
      scale: 0.065 + rng() * 0.075,
    }));
  }, []);

  const mode: 'pastoral' | 'ruins' | 'cinder' | 'frost' =
    region === 'ridge' || region === 'ashenwatch'
      ? 'cinder'
      : region === 'ruins' || region === 'port_mire' || region === 'citadel'
        ? 'ruins'
        : region === 'frostpeak_isle'
          ? 'frost'
          : 'pastoral';

  // Sync per-region colors & selective HDR bloom glow (only embers & wisps cross bloom threshold!)
  useEffect(() => {
    const mA = matARef.current;
    const mB = matBRef.current;
    if (mA) {
      if (mode === 'cinder') {
        mA.color.set('#38312e'); // rising dark charcoal volcanic ash
        mA.opacity = 0.72;
      } else if (mode === 'ruins') {
        mA.color.set('#b8cde0'); // faint moonlit mist puffs
        mA.opacity = 0.24;
      } else if (mode === 'frost') {
        mA.color.set('#e2eef5'); // drifting snow flecks
        mA.opacity = 0.78;
      } else {
        mA.color.set('#e6d2b3'); // warm tumbling town/forest petals
        mA.opacity = 0.8;
      }
      mA.needsUpdate = true;
    }
    if (mB) {
      if (mode === 'cinder') {
        // HDR glowing orange-gold embers (triggers selective bloom!)
        mB.color.setRGB(2.35, 1.05, 0.24);
        mB.opacity = 0.95;
      } else if (mode === 'ruins') {
        // HDR pale moonlit wisps (triggers subtle selective bloom!)
        mB.color.setRGB(0.85, 1.65, 2.25);
        mB.opacity = 0.88;
      } else if (mode === 'frost') {
        mB.color.setRGB(1.35, 1.75, 2.1);
        mB.opacity = 0.82;
      } else {
        // Soft sunlit dust motes (below heavy bloom, gentle sparkle)
        mB.color.setRGB(1.25, 1.12, 0.78);
        mB.opacity = 0.72;
      }
      mB.needsUpdate = true;
    }
  }, [mode]);

  useFrame(({clock, camera}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const cx = camera.position.x;
    const cz = camera.position.z - 8;

    const meshA = layerARef.current;
    if (meshA) {
      for (let i = 0; i < AMBIENT_COUNT_A; i++) {
        const s = seedsA[i];
        let wx = cx + ((((s.ox + t * 0.75 * s.speed) % 44) + 66) % 44) - 22;
        let wz =
          cz +
          ((((s.oz + Math.sin(t * 0.8 + s.phase) * 2.0) % 44) + 66) % 44) -
          22;
        let wy = 0.5 + ((((s.oy - t * 0.34 * s.speed) % 6.2) + 6.2) % 6.2);

        if (mode === 'cinder') {
          // Volcanic ash rises upward on thermal drafts
          wy = 0.3 + ((((s.oy + t * 0.85 * s.speed) % 6.8) + 6.8) % 6.8);
          moteDummy.scale.set(s.scale * 1.15, s.scale * 0.45, s.scale * 1.15);
          moteDummy.rotation.set(t * 1.8 + s.phase, t * 2.2, s.phase);
        } else if (mode === 'ruins') {
          // Faint low-lying drifting mist wisps gliding slowly near the ground
          wx = cx + ((((s.ox + t * 0.42 * s.speed) % 44) + 66) % 44) - 22;
          wy = 0.38 + (s.oy % 1.4) + Math.sin(t * 0.7 + s.phase) * 0.25;
          moteDummy.scale.set(s.scale * 7.5, s.scale * 1.4, s.scale * 7.5);
          moteDummy.rotation.set(0, t * 0.25 + s.phase, 0);
        } else {
          // Tumbling petals & snow flecks
          moteDummy.scale.set(s.scale * 1.35, s.scale * 0.26, s.scale * 1.05);
          moteDummy.rotation.set(t * 1.5 + s.phase, t * 2.0, s.phase);
        }
        moteDummy.position.set(wx, wy, wz);
        moteDummy.updateMatrix();
        meshA.setMatrixAt(i, moteDummy.matrix);
      }
      meshA.instanceMatrix.needsUpdate = true;
    }

    const meshB = layerBRef.current;
    if (meshB) {
      for (let i = 0; i < AMBIENT_COUNT_B; i++) {
        const s = seedsB[i];
        let wx =
          cx +
          ((((s.ox + Math.sin(t * 0.55 + s.phase) * 2.4) % 40) + 60) % 40) -
          20;
        let wz =
          cz +
          ((((s.oz + Math.cos(t * 0.48 + s.phase) * 2.2) % 40) + 60) % 40) -
          20;
        let wy = 0.8 + (s.oy % 4.8) + Math.sin(t * 1.1 + s.phase) * 0.35;

        if (mode === 'cinder') {
          // Glowing embers spiral briskly upward and flicker
          wx =
            cx +
            ((((s.ox + Math.sin(t * 2.2 + s.phase) * 1.4 + t * 0.4) % 40) + 60) %
              40) -
            20;
          wy = 0.25 + ((((s.oy + t * 1.65 * s.speed) % 6.4) + 6.4) % 6.4);
          const flick = 0.65 + 0.55 * Math.sin(t * 9.5 + s.phase);
          moteDummy.scale.setScalar(s.scale * 1.15 * flick);
        } else if (mode === 'ruins') {
          // Faint moonlit spirit wisps bobbing gently among ruins
          wy = 0.9 + (s.oy % 3.2) + Math.sin(t * 1.6 + s.phase) * 0.45;
          const pulse = 0.72 + 0.35 * Math.sin(t * 3.8 + s.phase);
          moteDummy.scale.setScalar(s.scale * 1.35 * pulse);
        } else {
          // Sunlit floating pixel dust motes suspended in golden rays
          const twinkle = 0.6 + 0.45 * Math.sin(t * 2.6 + s.phase);
          moteDummy.scale.setScalar(s.scale * 0.95 * twinkle);
        }
        moteDummy.position.set(wx, wy, wz);
        moteDummy.rotation.set(0, t * 1.2 + s.phase, 0);
        moteDummy.updateMatrix();
        meshB.setMatrixAt(i, moteDummy.matrix);
      }
      meshB.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Layer A: Non-blooming petals / faint ruins mist / rising dark ash */}
      <instancedMesh
        ref={layerARef}
        args={[undefined, undefined, AMBIENT_COUNT_A]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial
          ref={matARef}
          color="#e6d2b3"
          transparent
          opacity={0.8}
          depthWrite={false}
        />
      </instancedMesh>
      {/* Layer B: Selective-bloom sunlit dust motes / moonlit wisps / glowing embers */}
      <instancedMesh
        ref={layerBRef}
        args={[undefined, undefined, AMBIENT_COUNT_B]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial
          ref={matBRef}
          color="#ffe3a8"
          toneMapped={false}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}

// ============================================================================
// TOWN BUILDINGS (Timber-framed RPG Inn, Armory, Apothecary, Guild Hall)
// ============================================================================

function FantasyBuilding({
  position,
  rotationY = 0,
  width,
  height,
  depth,
  wallColor,
  roofColor,
  trimColor = '#5c3a21',
  signColor,
  hasChimney = false,
  hasForge = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  depth: number;
  wallColor: string;
  roofColor: string;
  trimColor?: string;
  signColor: string;
  hasChimney?: boolean;
  hasForge?: boolean;
}) {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  return (
    <RigidBody
      type="fixed"
      position={position}
      rotation={[0, rotationY, 0]}
      colliders={false}>
      <CuboidCollider
        args={[width * 0.48, height * 0.6, depth * 0.48]}
        position={[0, height * 0.6, 0]}
        friction={0}
        restitution={0}
      />
      {/* Weathered pixel stone foundation with bump relief */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.3, 0.6, depth + 0.3]} />
        <meshStandardMaterial
          map={worldTex.stoneWallTex}
          bumpMap={worldTex.stoneWallBump}
          bumpScale={0.28}
          color="#b8b5ad"
          roughness={0.94}
        />
      </mesh>
      {/* Crisp aged timber-framed plaster wall with bump relief */}
      <mesh position={[0, 0.6 + height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          map={worldTex.plasterWallTex}
          bumpMap={worldTex.plasterWallBump}
          bumpScale={0.24}
          color={wallColor}
          roughness={0.91}
        />
      </mesh>
      {/* Aged oak timber corner beams */}
      {[
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [-width / 2, depth / 2],
        [width / 2, depth / 2],
      ].map(([bx, bz], idx) => (
        <mesh key={idx} position={[bx, 0.6 + height / 2, bz]} castShadow>
          <boxGeometry args={[0.36, height + 0.12, 0.36]} />
          <meshStandardMaterial
            map={worldTex.timberTex}
            bumpMap={worldTex.timberBump}
            bumpScale={0.18}
            color={trimColor}
            roughness={0.94}
          />
        </mesh>
      ))}
      {/* Horizontal aged timber trim */}
      <mesh position={[0, 0.6 + height * 0.55, 0]} castShadow>
        <boxGeometry args={[width + 0.16, 0.24, depth + 0.16]} />
        <meshStandardMaterial
          map={worldTex.timberTex}
          bumpMap={worldTex.timberBump}
          bumpScale={0.16}
          color={trimColor}
          roughness={0.94}
        />
      </mesh>
      {/* Weathered pixel-shingled pitched diorama roof with shingle bump depth */}
      <mesh
        position={[0, 0.6 + height + 1.45, 0]}
        rotation={[0, Math.PI / 4, 0]}
        castShadow
        receiveShadow>
        <coneGeometry args={[Math.max(width, depth) * 0.78, 3.1, 4]} />
        <meshStandardMaterial
          map={worldTex.roofTileTex}
          bumpMap={worldTex.roofTileBump}
          bumpScale={0.26}
          color={roofColor}
          roughness={0.89}
        />
      </mesh>
      {/* Aged plank Wooden Door (-Z front face) */}
      <mesh position={[0, 1.5, -depth / 2 - 0.06]}>
        <boxGeometry args={[1.35, 2.2, 0.12]} />
        <meshStandardMaterial
          map={worldTex.timberTex}
          bumpMap={worldTex.timberBump}
          bumpScale={0.2}
          color="#61422a"
          roughness={0.9}
        />
      </mesh>
      {/* Warm glowing hearth-lit windows + soft amber window-light spills onto cobblestones */}
      {[-width * 0.28, width * 0.28].map((wx, idx) => (
        <group key={idx} position={[wx, 2.1, -depth / 2 - 0.06]}>
          <mesh>
            <boxGeometry args={[0.96, 0.96, 0.08]} />
            <meshStandardMaterial color={trimColor} roughness={0.92} />
          </mesh>
          <mesh position={[0, 0, -0.02]}>
            <boxGeometry args={[0.78, 0.78, 0.09]} />
            <meshStandardMaterial
              color="#fff4c2"
              emissive="#ff9c2e"
              emissiveIntensity={2.25}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      {/* Warm hearth window spill pool on ground directly in front of the facade */}
      <WarmGroundLightPool
        position={[0, 0.045, -depth / 2 - 1.65]}
        radius={Math.max(2.8, width * 0.48)}
        color="#ffb559"
        opacity={0.34}
        speed={4.6}
      />
      {/* Hanging Shop Sign */}
      <group position={[0, 3.1, -depth / 2 - 0.55]}>
        <mesh>
          <boxGeometry args={[0.14, 0.14, 1.0]} />
          <meshStandardMaterial color="#334155" metalness={0.6} />
        </mesh>
        <mesh position={[0, -0.45, -0.35]} castShadow>
          <boxGeometry args={[1.6, 0.75, 0.14]} />
          <meshStandardMaterial
            color={signColor}
            emissive={signColor}
            emissiveIntensity={0.3}
            roughness={0.6}
          />
        </mesh>
      </group>
      {/* Chimney */}
      {hasChimney && (
        <mesh position={[width * 0.3, 0.6 + height + 1.8, depth * 0.2]} castShadow>
          <boxGeometry args={[0.9, 2.6, 0.9]} />
          <meshStandardMaterial
            map={worldTex.stoneWallTex}
            bumpMap={worldTex.stoneWallBump}
            bumpScale={0.22}
            color="#857f78"
            roughness={0.95}
          />
        </mesh>
      )}
      {/* Outdoor Forge Anvil + Glowing Coals */}
      {hasForge && (
        <group position={[0, 0, -depth / 2 - 1.7]}>
          <mesh position={[-1.4, 0.45, 0]} castShadow>
            <boxGeometry args={[1.2, 0.9, 1.2]} />
            <meshStandardMaterial color="#44403c" flatShading />
          </mesh>
          <mesh position={[-1.4, 0.96, 0]}>
            <dodecahedronGeometry args={[0.42, 0]} />
            <meshStandardMaterial
              color="#ffb057"
              emissive="#ff5a14"
              emissiveIntensity={2.6}
              toneMapped={false}
              flatShading
            />
          </mesh>
          <mesh position={[1.4, 0.35, 0]} castShadow>
            <boxGeometry args={[0.7, 0.7, 0.45]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )}
    </RigidBody>
  );
}

// ============================================================================
// VILLAGE FOUNTAIN, PIXEL-WATER RIVER BRIDGE, LANTERNS & SHRINE BRAZIERS
// ============================================================================

function VillageFountain({
  sunColor,
  fogColor,
  paused,
}: {
  sunColor: string;
  fogColor: string;
  paused: boolean;
}) {
  const waterRef = useRef<THREE.Mesh>(null);
  const dropARef = useRef<THREE.Mesh>(null);
  const dropBRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    if (waterRef.current) {
      waterRef.current.rotation.y = t * 0.9;
      waterRef.current.scale.y = 1 + Math.sin(t * 4.5) * 0.1;
    }
    if (dropARef.current) {
      const u = (t * 1.4) % 1;
      dropARef.current.position.set(
        Math.cos(t * 2.1) * (0.2 + u * 0.75),
        2.1 - u * u * 1.28,
        Math.sin(t * 2.1) * (0.2 + u * 0.75),
      );
    }
    if (dropBRef.current) {
      const u = ((t * 1.4) + 0.5) % 1;
      dropBRef.current.position.set(
        Math.cos(t * 2.1 + Math.PI) * (0.2 + u * 0.75),
        2.1 - u * u * 1.28,
        Math.sin(t * 2.1 + Math.PI) * (0.2 + u * 0.75),
      );
    }
  });

  return (
    <RigidBody type="fixed" position={[0, 0, 1.0]} colliders={false}>
      <CylinderCollider
        args={[0.8, 2.0]}
        position={[0, 0.8, 0]}
        friction={0}
        restitution={0}
      />
      {/* Weathered mossy stone basin */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.1, 2.3, 0.8, 10]} />
        <meshStandardMaterial color="#7d7c76" roughness={0.9} flatShading />
      </mesh>
      {/* Animated Pixel-Art Rippling Fountain Water with Sun Reflections */}
      <PixelWater
        position={[0, 0.83, 0]}
        radius={1.82}
        mode="fountain"
        deepColor="#1e495e"
        midColor="#33728a"
        foamColor="#9ecbd9"
        reflectColor={sunColor}
        fogColor={fogColor}
        pixelScale={24}
        speed={1.15}
        paused={paused}
      />
      {/* Center spire */}
      <mesh position={[0, 1.45, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.5, 1.5, 8]} />
        <meshStandardMaterial color="#919089" roughness={0.88} flatShading />
      </mesh>
      <mesh ref={waterRef} position={[0, 2.35, 0]}>
        <octahedronGeometry args={[0.35, 0]} />
        <meshStandardMaterial
          color="#a8d8e6"
          emissive="#58a3bd"
          emissiveIntensity={1.1}
          flatShading
        />
      </mesh>
      {/* Sparkling pixel fountain water arc droplets */}
      <mesh ref={dropARef} position={[0.4, 1.6, 0]}>
        <boxGeometry args={[0.14, 0.14, 0.14]} />
        <meshBasicMaterial color="#e0f4fa" />
      </mesh>
      <mesh ref={dropBRef} position={[-0.4, 1.6, 0]}>
        <boxGeometry args={[0.14, 0.14, 0.14]} />
        <meshBasicMaterial color="#e0f4fa" />
      </mesh>
    </RigidBody>
  );
}

function LanternPost({
  position,
  paused = false,
}: {
  position: [number, number, number];
  paused?: boolean;
}) {
  const flameRef = useRef<THREE.Mesh>(null);
  const seed = position[0] * 0.37 + position[2] * 0.61;
  useFrame(({clock}) => {
    if (paused || !flameRef.current) return;
    const t = clock.getElapsedTime();
    const flick = 0.92 + Math.sin(t * 10.5 + seed) * 0.08 + Math.cos(t * 17.3 + seed) * 0.05;
    flameRef.current.scale.setScalar(flick);
    flameRef.current.rotation.y = t * 1.4 + seed;
  });

  return (
    <group position={position}>
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 3.2, 6]} />
        <meshStandardMaterial color="#3c2616" roughness={0.92} />
      </mesh>
      {/* Iron lantern cap */}
      <mesh position={[0, 3.55, 0]} castShadow>
        <coneGeometry args={[0.32, 0.28, 4]} />
        <meshStandardMaterial color="#272b30" roughness={0.85} flatShading />
      </mesh>
      <mesh ref={flameRef} position={[0, 3.22, 0]}>
        <octahedronGeometry args={[0.26, 0]} />
        <meshStandardMaterial
          color="#fff4bf"
          emissive="#ff9924"
          emissiveIntensity={2.8}
          toneMapped={false}
          flatShading
        />
      </mesh>
      {/* Warm flickering golden lantern light pool on the cobblestones beneath */}
      <WarmGroundLightPool
        position={[0, 0.045, 0]}
        radius={3.4}
        color="#ffbb5c"
        opacity={0.48}
        speed={9.2}
        paused={paused}
      />
    </group>
  );
}

function ShrineBrazier({
  position,
  color = '#ff9938',
  paused = false,
}: {
  position: [number, number, number];
  color?: string;
  paused?: boolean;
}) {
  const flameRef = useRef<THREE.Mesh>(null);
  const seed = position[0] * 0.5 + position[2] * 0.3;
  useFrame(({clock}) => {
    if (paused || !flameRef.current) return;
    const t = clock.getElapsedTime();
    flameRef.current.scale.set(
      0.92 + Math.sin(t * 11 + seed) * 0.12,
      1.0 + Math.cos(t * 14 + seed) * 0.2,
      0.92 + Math.sin(t * 9 + seed) * 0.12,
    );
    flameRef.current.rotation.y = t * 2.1;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.34, 1.3, 6]} />
        <meshStandardMaterial color="#4a4d52" roughness={0.92} flatShading />
      </mesh>
      <mesh position={[0, 1.36, 0]} castShadow>
        <cylinderGeometry args={[0.46, 0.28, 0.28, 6]} />
        <meshStandardMaterial color="#2b2e33" roughness={0.88} flatShading />
      </mesh>
      <mesh ref={flameRef} position={[0, 1.78, 0]}>
        <coneGeometry args={[0.28, 0.68, 5]} />
        <meshStandardMaterial
          color="#ffebad"
          emissive={color}
          emissiveIntensity={2.85}
          toneMapped={false}
          flatShading
        />
      </mesh>
      <WarmGroundLightPool
        position={[0, 0.045, 0]}
        radius={2.8}
        color={color}
        opacity={0.44}
        speed={10.5}
        paused={paused}
      />
    </group>
  );
}

/**
 * Winding Woodland Brook ("Alderbrook Creek") flowing along Verdant Wilds
 * with a raised stone-and-timber bridge across the West Highway.
 */
function AlderbrookRiver({
  sunColor,
  fogColor,
  fogNear,
  fogFar,
  paused,
}: {
  sunColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  paused: boolean;
}) {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  return (
    <group>
      {/* Winding woodland stream channels with pixel-art ripples & sunlight reflection */}
      <PixelWater
        position={[-48, 0.018, 44]}
        size={[8.2, 82]}
        deepColor="#1d4457"
        midColor="#2f667d"
        foamColor="#90bdcc"
        reflectColor={sunColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        pixelScale={3.4}
        speed={1.25}
        flowDir={[0.15, 1.0]}
        paused={paused}
      />
      <PixelWater
        position={[-48, 0.018, -36]}
        size={[7.4, 78]}
        deepColor="#1d4457"
        midColor="#2f667d"
        foamColor="#90bdcc"
        reflectColor={sunColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        pixelScale={3.4}
        speed={1.25}
        flowDir={[0.15, 1.0]}
        paused={paused}
      />
      {/* Aged Timber & Weathered Stone Footbridge spanning the river along West Highway (z = 1) */}
      <group position={[-48, 0, 1]}>
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[10.4, 0.22, 7.2]} />
          <meshStandardMaterial
            map={worldTex.timberTex}
            bumpMap={worldTex.timberBump}
            bumpScale={0.22}
            color="#806145"
            roughness={0.92}
          />
        </mesh>
        {/* Low weathered stone bridge railings along north & south edges */}
        {[-3.45, 3.45].map((rz, idx) => (
          <group key={`br-${idx}`} position={[0, 0, rz]}>
            <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
              <boxGeometry args={[10.4, 0.65, 0.36]} />
              <meshStandardMaterial
                map={worldTex.stoneWallTex}
                bumpMap={worldTex.stoneWallBump}
                bumpScale={0.24}
                color="#8c8a83"
                roughness={0.93}
              />
            </mesh>
            {[-4.8, 0, 4.8].map((px, j) => (
              <mesh key={`bp-${j}`} position={[px, 0.72, 0]} castShadow>
                <boxGeometry args={[0.58, 1.05, 0.58]} />
                <meshStandardMaterial color="#6e6d68" roughness={0.92} />
              </mesh>
            ))}
          </group>
        ))}
        <LanternPost position={[-4.8, 0, -3.45]} paused={paused} />
        <LanternPost position={[4.8, 0, 3.45]} paused={paused} />
      </group>
    </group>
  );
}

/**
 * Glowing molten lava fissures & lava pools across Cinder Ridge that cast
 * vivid volcanic underlighting onto nearby cliffs, rocks, and passing heroes.
 */
function CinderLavaFissures({
  fogColor,
  fogNear,
  fogFar,
  paused,
}: {
  fogColor: string;
  fogNear: number;
  fogFar: number;
  paused: boolean;
}) {
  const fissures: Array<{pos: [number, number, number]; size: [number, number]}> = [
    {pos: [-42, 0.024, -176], size: [26, 4.8]},
    {pos: [44, 0.024, -188], size: [28, 5.2]},
    {pos: [-36, 0.024, -228], size: [24, 4.6]},
    {pos: [38, 0.024, -234], size: [26, 4.8]},
    {pos: [-78, 0.024, -214], size: [22, 4.4]},
    {pos: [80, 0.024, -210], size: [22, 4.4]},
  ];

  return (
    <group>
      {fissures.map((f, idx) => (
        <group key={`lav-${idx}`}>
          {/* Scorched basalt fissure lip */}
          <mesh
            position={[f.pos[0], 0.019, f.pos[2]]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[f.size[0] + 2.2, f.size[1] + 2.2]} />
            <meshStandardMaterial color="#1f1715" roughness={0.96} />
          </mesh>
          <PixelWater
            position={f.pos}
            size={f.size}
            mode="lava"
            deepColor="#541608"
            midColor="#d44511"
            foamColor="#ff8b2b"
            reflectColor="#ffe27a"
            fogColor={fogColor}
            fogNear={fogNear}
            fogFar={fogFar}
            pixelScale={2.4}
            speed={0.9}
            flowDir={[0.7, 0.25]}
            paused={paused}
          />
        </group>
      ))}
    </group>
  );
}

// ============================================================================
// POOLED WARM FLICKERING POINT LIGHT RIG (10 Zero-GC Proximity Real-Time Lights)
// Illuminates cobblestones, timber walls & pixel-art sprites around lanterns,
// glowing building windows, outdoor forges, campfires, shrine braziers & lava!
// ============================================================================

const POOL_LIGHT_COUNT = 12;
const tempLightDist = new Float32Array(256);
const tempTopIndices = new Int32Array(POOL_LIGHT_COUNT);

function DynamicWarmPointLights({
  usedCampfires,
  paused,
}: {
  usedCampfires: string[];
  paused: boolean;
}) {
  const lightRefs = useRef<Array<THREE.PointLight | null>>(
    Array.from({length: POOL_LIGHT_COUNT}, () => null),
  );
  const focusPos = useRef(new THREE.Vector3());

  const emitters = useMemo(
    () =>
      getWorldWarmLights().filter(
        (l) => !l.campfireId || !usedCampfires.includes(l.campfireId),
      ),
    [usedCampfires],
  );

  useFrame(({clock, camera}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    // Focus slightly ahead of camera where the party & immediate plaza stand
    focusPos.current.set(camera.position.x, 0, camera.position.z - 9);
    const fx = focusPos.current.x;
    const fz = focusPos.current.z;

    const n = Math.min(emitters.length, tempLightDist.length);
    for (let i = 0; i < n; i++) {
      const e = emitters[i];
      const dx = e.x - fx;
      const dz = e.z - fz;
      tempLightDist[i] = dx * dx + dz * dz;
    }

    // Partial selection of top POOL_LIGHT_COUNT nearest light sources (zero allocations)
    for (let slot = 0; slot < POOL_LIGHT_COUNT; slot++) {
      let bestIdx = -1;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        const d = tempLightDist[i];
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      tempTopIndices[slot] = bestIdx;
      if (bestIdx >= 0) {
        tempLightDist[bestIdx] = Infinity;
      }
    }

    for (let slot = 0; slot < POOL_LIGHT_COUNT; slot++) {
      const pl = lightRefs.current[slot];
      if (!pl) continue;
      const idx = tempTopIndices[slot];
      if (idx < 0 || idx >= emitters.length) {
        pl.intensity = 0;
        continue;
      }
      const e = emitters[idx];
      const distSq = (e.x - fx) * (e.x - fx) + (e.z - fz) * (e.z - fz);
      if (distSq > 58 * 58) {
        pl.intensity = 0;
        continue;
      }
      const flick =
        1.0 +
        Math.sin(t * e.flickerSpeed + e.phase) * e.flickerAmp +
        Math.cos(t * (e.flickerSpeed * 1.73) + e.phase * 2.1) *
          (e.flickerAmp * 0.45);
      pl.position.set(e.x, e.y, e.z);
      pl.color.set(e.color);
      pl.distance = e.distance;
      pl.intensity = Math.max(0, e.intensity * flick);
    }
  });

  return (
    <group>
      {Array.from({length: POOL_LIGHT_COUNT}, (_, i) => (
        <pointLight
          key={`wpl-${i}`}
          ref={(el) => {
            lightRefs.current[i] = el;
          }}
          position={[0, -30, 0]}
          color="#ffb454"
          intensity={0}
          distance={14}
          decay={1.45}
          castShadow={false}
        />
      ))}
    </group>
  );
}

// ============================================================================
// INTERACTABLE NPC & BOSS SHRINE VISUALS
// ============================================================================

function NpcFigure({
  def,
  isNearby,
  highlightPromotion = false,
  questBadge = null,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  isNearby: boolean;
  highlightPromotion?: boolean;
  questBadge?: '!' | '?' | null;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const beaconRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);

  const npcRole:
    | 'mayor'
    | 'inn'
    | 'armory'
    | 'apothecary'
    | 'guard'
    | 'guild_master'
    | 'villager' =
    def.kind === 'inn'
      ? 'inn'
      : def.kind === 'armory'
        ? 'armory'
        : def.kind === 'apothecary'
          ? 'apothecary'
          : def.kind === 'guild_master'
            ? 'guild_master'
            : def.id === 'npc_mayor'
              ? 'mayor'
              : 'guard';

  const sprites = useMemo(
    () =>
      getNpcPixelSprites(
        def.skinColor ?? '#f6d2b5',
        def.clothesColor ?? '#2563eb',
        def.pantsColor ?? '#1e293b',
        npcRole,
      ),
    [def.skinColor, def.clothesColor, def.pantsColor, npcRole],
  );

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (beaconRef.current) {
      beaconRef.current.position.y = 2.75 + Math.sin(t * 3.5) * 0.14;
      beaconRef.current.rotation.y = t * 1.8;
    }
    if (spriteRef.current) {
      spriteRef.current.position.y = 1.18 + Math.sin(t * 2.5) * 0.03;
    }
    if (matRef.current) {
      const warmth = sampleSpriteWarmth(def.position[0], def.position[2], t);
      matRef.current.emissiveIntensity = warmth * 0.34;
    }
  });

  const beaconColor =
    questBadge === '!'
      ? '#fde047'
      : questBadge === '?'
        ? '#38bdf8'
        : def.kind === 'guild_master'
          ? highlightPromotion
            ? '#fde047'
            : '#c084fc'
          : def.kind === 'inn'
            ? '#f59e0b'
            : def.kind === 'armory'
              ? '#ef4444'
              : def.kind === 'apothecary'
                ? '#22c55e'
                : '#38bdf8';

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      {/* Soft oval ground contact shadow directly beneath NPC's feet */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.55, 1.12]} />
        <meshBasicMaterial
          map={ovalShadowTex}
          transparent
          opacity={0.8}
          depthWrite={false}
        />
      </mesh>
      {/* Crisp pixel-art NPC upright sprite card with reactive warm lantern highlight */}
      <mesh ref={spriteRef} position={[0, 1.18, 0]} castShadow receiveShadow>
        <planeGeometry args={[2.0, 2.36]} />
        <meshStandardMaterial
          ref={matRef}
          map={sprites.idleA}
          alphaTest={0.5}
          transparent
          side={THREE.DoubleSide}
          roughness={0.82}
          emissive="#ffaa4d"
          emissiveIntensity={0}
        />
      </mesh>
      {/* Floating pixel diamond beacon */}
      <mesh ref={beaconRef} position={[0, 2.75, 0]}>
        <octahedronGeometry
          args={[
            isNearby || highlightPromotion || Boolean(questBadge) ? 0.28 : 0.18,
            0,
          ]}
        />
        <meshStandardMaterial
          color={beaconColor}
          emissive={beaconColor}
          emissiveIntensity={
            isNearby || highlightPromotion || Boolean(questBadge) ? 2.1 : 0.9
          }
          flatShading
        />
      </mesh>
      {(highlightPromotion || Boolean(questBadge)) && !isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.75, 1.0, 20]} />
          <meshBasicMaterial
            color={questBadge === '?' ? '#38bdf8' : '#fde047'}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.7, 0.92, 20]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showLabels && (isNearby || Boolean(questBadge)) && (
        <Html position={[0, 3.35, 0]} center zIndexRange={[10, 0]}>
          {isNearby ? (
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
              {questBadge ? `[${questBadge}] ` : ''}
              {def.name} · {def.roleLabel}
            </div>
          ) : (
            <div
              className={`pointer-events-none rounded-[4px] border-2 border-white px-1.5 py-0 text-[11px] font-pixel-title leading-tight shadow-[2px_2px_0_#070b1f] ${
                questBadge === '!'
                  ? 'bg-[#b45309] text-[#fde047]'
                  : 'bg-[#0369a1] text-white'
              }`}>
              {questBadge}
            </div>
          )}
        </Html>
      )}
    </group>
  );
}

function BossShrine({
  def,
  defeated,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  defeated: boolean;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const crystalRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (crystalRef.current) {
      const t = clock.getElapsedTime();
      crystalRef.current.position.y = 3.2 + Math.sin(t * 2.6) * 0.28;
      crystalRef.current.rotation.y = t * 1.1;
    }
  });

  const crystalColor = defeated ? '#34d399' : '#ef4444';

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CylinderCollider
        args={[1.6, 1.2]}
        position={[0, 1.6, 0]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
        {/* Stepped altar base */}
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.5, 2.9, 0.5, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.9} flatShading />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.5, 1.8, 0.55, 8]} />
          <meshStandardMaterial color="#334155" roughness={0.9} flatShading />
        </mesh>
        {/* Glowing rune ring */}
        <mesh position={[0, 0.53, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.9, 2.35, 16]} />
          <meshBasicMaterial color={crystalColor} side={THREE.DoubleSide} />
        </mesh>
        {/* Twin flickering Shrine Braziers flanking the altar */}
        <ShrineBrazier
          position={[-2.9, 0, 1.4]}
          color={def.bossRegion === 4 ? '#c084fc' : '#ff9938'}
        />
        <ShrineBrazier
          position={[2.9, 0, 1.4]}
          color={def.bossRegion === 4 ? '#c084fc' : '#ff9938'}
        />
        {/* Hovering obelisk crystal */}
        <mesh ref={crystalRef} position={[0, 3.2, 0]} castShadow>
          <octahedronGeometry args={[0.95, 0]} />
          <meshStandardMaterial
            color={crystalColor}
            emissive={crystalColor}
            emissiveIntensity={defeated ? 1.0 : 1.9}
            roughness={0.25}
            flatShading
          />
        </mesh>
        {showLabels && isNearby && (
          <Html position={[0, 4.9, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
              {def.name} {defeated ? '[CLEARED]' : `· ${def.roleLabel}`}
            </div>
          </Html>
        )}
      </group>
    </RigidBody>
  );
}

function DungeonEntranceArch({
  def,
  defeated,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  defeated: boolean;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const runeRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (runeRef.current) {
      const t = clock.getElapsedTime();
      runeRef.current.position.y = 4.65 + Math.sin(t * 2.8) * 0.2;
      runeRef.current.rotation.y = t * 1.4;
    }
  });

  const accent =
    def.bossRegion === 1
      ? '#4ade80'
      : def.bossRegion === 2
        ? '#c084fc'
        : '#fb923c';
  const stoneTint =
    def.bossRegion === 1
      ? '#4a6b52'
      : def.bossRegion === 2
        ? '#525b7a'
        : '#573c35';
  const beaconColor = defeated ? '#34d399' : accent;

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CuboidCollider
        args={[2.4, 2.5, 1.05]}
        position={[0, 2.5, -0.95]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
        {/* Stone entrance facade */}
        <mesh position={[-2.2, 2.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.5, 4.2, 2.2]} />
          <meshStandardMaterial
            map={worldTex.stoneWallTex}
            color={stoneTint}
            roughness={0.92}
          />
        </mesh>
        <mesh position={[2.2, 2.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.5, 4.2, 2.2]} />
          <meshStandardMaterial
            map={worldTex.stoneWallTex}
            color={stoneTint}
            roughness={0.92}
          />
        </mesh>
        <mesh position={[0, 3.85, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.2, 1.2, 2.4]} />
          <meshStandardMaterial
            map={worldTex.stoneWallTex}
            color={stoneTint}
            roughness={0.9}
          />
        </mesh>
        {/* Dark shadowy dungeon interior portal */}
        <mesh position={[0, 1.65, 0.2]}>
          <planeGeometry args={[2.9, 3.3]} />
          <meshBasicMaterial color="#070a14" />
        </mesh>
        {/* Glowing threshold ring */}
        <mesh position={[0, 0.05, 1.7]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.25, 1.65, 20]} />
          <meshBasicMaterial color={beaconColor} side={THREE.DoubleSide} />
        </mesh>
        {/* Twin flickering Shrine Braziers flanking the Dungeon Entrance */}
        <ShrineBrazier position={[-2.9, 0, 1.4]} color={accent} />
        <ShrineBrazier position={[2.9, 0, 1.4]} color={accent} />
        {/* Hovering Dungeon Rune Crystal */}
        <mesh ref={runeRef} position={[0, 4.65, 0.4]}>
          <octahedronGeometry args={[0.58, 0]} />
          <meshStandardMaterial
            color={beaconColor}
            emissive={beaconColor}
            emissiveIntensity={1.9}
            flatShading
          />
        </mesh>
        {showLabels && isNearby && (
          <Html position={[0, 5.65, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2.5 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
              {def.name} {defeated ? '[CLEARED] · ENTER' : '· ENTER DUNGEON'}
            </div>
          </Html>
        )}
      </group>
    </RigidBody>
  );
}

// ============================================================================
// TOWN BOUNTY BOARD, CROSSROADS SIGNPOST, TREASURE CHESTS & CAMPFIRES
// ============================================================================

function BountyBoardProp({
  def,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const beaconRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (beaconRef.current) {
      const t = clock.getElapsedTime();
      beaconRef.current.position.y = 2.95 + Math.sin(t * 3.2) * 0.14;
      beaconRef.current.rotation.y = t * 1.6;
    }
  });

  return (
    <group
      position={def.position}
      rotation={[0, Math.PI / 2, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      {/* Posts */}
      <mesh position={[-0.85, 1.1, 0]} castShadow>
        <boxGeometry args={[0.18, 2.2, 0.18]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
      </mesh>
      <mesh position={[0.85, 1.1, 0]} castShadow>
        <boxGeometry args={[0.18, 2.2, 0.18]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
      </mesh>
      {/* Corkboard */}
      <mesh position={[0, 1.45, 0]} castShadow>
        <boxGeometry args={[1.75, 1.15, 0.12]} />
        <meshStandardMaterial color="#92400e" roughness={0.9} />
      </mesh>
      {/* Pinned Quest Parchments */}
      {[-0.48, 0.02, 0.48].map((px, i) => (
        <mesh key={i} position={[px, 1.5 - (i % 2) * 0.12, 0.08]}>
          <boxGeometry args={[0.36, 0.46, 0.03]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.8} />
        </mesh>
      ))}
      {/* Slanted shingle roof */}
      <mesh position={[0, 2.2, 0]} rotation={[0.15, 0, 0]} castShadow>
        <boxGeometry args={[2.15, 0.18, 0.72]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.8} flatShading />
      </mesh>
      <mesh ref={beaconRef} position={[0, 2.95, 0]}>
        <octahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={1.5}
          flatShading
        />
      </mesh>
      {isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.1, 1.35, 20]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 3.45, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} · {def.roleLabel}
          </div>
        </Html>
      )}
    </group>
  );
}

function CrossroadsSignpost({
  def,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 2.6, 6]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.95} />
      </mesh>
      {/* North pointer (-Z) */}
      <mesh position={[0, 2.25, -0.45]} castShadow>
        <boxGeometry args={[0.2, 0.3, 1.05]} />
        <meshStandardMaterial color="#b45309" roughness={0.85} />
      </mesh>
      {/* West pointer (-X) */}
      <mesh position={[-0.45, 1.85, 0]} castShadow>
        <boxGeometry args={[1.05, 0.28, 0.18]} />
        <meshStandardMaterial color="#15803d" roughness={0.85} />
      </mesh>
      {/* East pointer (+X) */}
      <mesh position={[0.45, 1.48, 0]} castShadow>
        <boxGeometry args={[1.05, 0.28, 0.18]} />
        <meshStandardMaterial color="#7e22ce" roughness={0.85} />
      </mesh>
      {isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.8, 1.02, 20]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 3.0, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} · N:RIDGE W:WILDS E:RUINS
          </div>
        </Html>
      )}
    </group>
  );
}

function TreasureChestProp({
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
      glintRef.current.position.y = 1.65 + Math.sin(t * 3.8) * 0.16;
      glintRef.current.rotation.y = t * 2.1;
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(def);
      }}>
      {/* Chest Base */}
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.72, 0.8]} />
        <meshStandardMaterial color="#78350f" roughness={0.85} flatShading />
      </mesh>
      {/* Gold Trim Band */}
      <mesh position={[0, 0.38, 0]}>
        <boxGeometry args={[1.2, 0.14, 0.84]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Hinged Lid */}
      <group
        position={[0, 0.72, 0.36]}
        rotation={[opened ? -1.15 : 0, 0, 0]}>
        <mesh position={[0, 0.14, -0.36]} castShadow>
          <boxGeometry args={[1.18, 0.28, 0.82]} />
          <meshStandardMaterial color="#92400e" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 0.14, -0.78]}>
          <boxGeometry args={[0.2, 0.24, 0.08]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
      {/* Glowing golden beacon while unopened */}
      {!opened && (
        <mesh ref={glintRef} position={[0, 1.65, 0]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={1.7}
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
            {def.name} {opened ? '[LOOTED]' : '· OPEN CHEST'}
          </div>
        </Html>
      )}
    </group>
  );
}

function FieldCampfireProp({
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
  const flameRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (flameRef.current && !used) {
      const t = clock.getElapsedTime();
      flameRef.current.scale.set(
        1 + Math.sin(t * 9) * 0.12,
        1 + Math.cos(t * 11) * 0.22,
        1 + Math.sin(t * 8) * 0.12,
      );
      flameRef.current.rotation.y = t * 2.5;
    }
  });

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      {/* Smooth compact rounded collider inside the stone ring so the party glides past without snagging */}
      <CylinderCollider
        args={[0.55, 0.56]}
        position={[0, 0.55, 0]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
      {/* Stone fire ring */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.78, 0.18, Math.sin(a) * 0.78]}
            castShadow>
            <dodecahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial color="#64748b" roughness={0.95} flatShading />
          </mesh>
        );
      })}
      {/* Crossed logs */}
      <mesh position={[0, 0.2, 0]} rotation={[0.2, 0.4, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 1.2, 5]} />
        <meshStandardMaterial color="#451a03" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.2, 0]} rotation={[0.2, -0.7, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 1.2, 5]} />
        <meshStandardMaterial color="#451a03" roughness={0.95} />
      </mesh>
      {/* Animated Flame + Warm Flickering Campfire Light Pool on Ground */}
      {!used ? (
        <>
          <mesh ref={flameRef} position={[0, 0.68, 0]}>
            <coneGeometry args={[0.38, 0.95, 5]} />
            <meshStandardMaterial
              color="#ffeaab"
              emissive="#ff6e1a"
              emissiveIntensity={2.9}
              toneMapped={false}
              flatShading
            />
          </mesh>
          <WarmGroundLightPool
            position={[0, 0.045, 0]}
            radius={4.2}
            color="#ff993b"
            opacity={0.56}
            speed={12.0}
          />
        </>
      ) : (
        <mesh position={[0, 0.25, 0]}>
          <dodecahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color="#7c2d12"
            emissive="#9a3412"
            emissiveIntensity={0.6}
            flatShading
          />
        </mesh>
      )}
      {isNearby && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.1, 1.35, 18]} />
          <meshBasicMaterial
            color={used ? '#94a3b8' : '#fb923c'}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {showLabels && isNearby && (
        <Html position={[0, 2.0, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-white shadow-[2px_2px_0_#070b1f]">
            {def.name} {used ? '[RESTED]' : '· REST & RESTORE'}
          </div>
        </Html>
      )}
      </group>
    </RigidBody>
  );
}

// ============================================================================
// WANDERING ALDERBROOK TOWNSFOLK (Animated imperatively via refs in useFrame)
// ============================================================================

const VILLAGER_ROUTES = [
  {
    id: 'villager-1',
    skin: '#f6d2b5',
    clothes: '#0369a1',
    pants: '#1e293b',
    waypoints: [
      [-6.5, -5.5],
      [6.5, -5.5],
      [6.5, 7.5],
      [-6.5, 7.5],
    ] as Array<[number, number]>,
    speed: 1.4,
    phase: 0,
  },
  {
    id: 'villager-2',
    skin: '#c98e63',
    clothes: '#a16207',
    pants: '#451a03',
    waypoints: [
      [8.5, -16],
      [-8.5, -16],
      [-8.5, -6],
      [8.5, -6],
    ] as Array<[number, number]>,
    speed: 1.15,
    phase: 1.8,
  },
  {
    id: 'villager-3',
    skin: '#e0ac84',
    clothes: '#be185d',
    pants: '#3f3f46',
    waypoints: [
      [-7.5, 17],
      [7.5, 17],
      [7.5, 10],
      [-7.5, 10],
    ] as Array<[number, number]>,
    speed: 1.25,
    phase: 3.1,
  },
];

function WanderingTownsfolk({paused}: {paused: boolean}) {
  const refs = useRef<Array<THREE.Group | null>>([null, null, null]);
  const matRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([
    null,
    null,
    null,
  ]);
  const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
  const villagerSprites = useMemo(
    () =>
      VILLAGER_ROUTES.map((v) =>
        getNpcPixelSprites(v.skin, v.clothes, v.pants, 'villager'),
      ),
    [],
  );

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const walkFrame = Math.floor(t * 5.2) % 2;
    VILLAGER_ROUTES.forEach((v, i) => {
      const grp = refs.current[i];
      if (!grp) return;
      const pts = v.waypoints;
      const segLen = 9.0;
      const total = pts.length * segLen;
      const d = (((t * v.speed + v.phase * 4) % total) + total) % total;
      const segIdx = Math.floor(d / segLen);
      const frac = (d - segIdx * segLen) / segLen;
      const a = pts[segIdx];
      const b = pts[(segIdx + 1) % pts.length];
      const x = a[0] + (b[0] - a[0]) * frac;
      const z = a[1] + (b[1] - a[1]) * frac;
      grp.position.set(x, 0, z);
      const dx = b[0] - a[0];
      if (Math.abs(dx) > 0.05) {
        grp.scale.x = dx < 0 ? -1 : 1;
      }
      const mat = matRefs.current[i];
      if (mat) {
        const nextTex =
          walkFrame === 0
            ? villagerSprites[i].walkA
            : villagerSprites[i].walkB;
        if (mat.map !== nextTex) {
          mat.map = nextTex;
          mat.needsUpdate = true;
        }
        // Reactive golden rim highlight as villagers stroll past Alderbrook lanterns & windows
        mat.emissiveIntensity = sampleSpriteWarmth(x, z, t) * 0.34;
      }
    });
  });

  return (
    <group>
      {VILLAGER_ROUTES.map((v, i) => (
        <group
          key={v.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          position={[v.waypoints[0][0], 0, v.waypoints[0][1]]}>
          {/* Soft oval ground contact shadow */}
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.45, 1.05]} />
            <meshBasicMaterial
              map={ovalShadowTex}
              transparent
              opacity={0.78}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
            <planeGeometry args={[1.9, 2.24]} />
            <meshStandardMaterial
              ref={(m) => {
                matRefs.current[i] = m;
              }}
              map={villagerSprites[i].walkA}
              alphaTest={0.5}
              transparent
              side={THREE.DoubleSide}
              roughness={0.82}
              emissive="#ffaa4d"
              emissiveIntensity={0}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ============================================================================
// SCATTERED LOW-POLY TREES, ROCKS, RUINS & WILDFLOWERS (65+ props)
// ============================================================================

interface PropItem {
  type: 'pine' | 'oak' | 'boulder' | 'pillar' | 'shrub';
  pos: [number, number, number];
  scale: number;
  rotY: number;
  tint: string;
}

function LoreMonolithProp({
  def,
  inspected,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  inspected: boolean;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const orbRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (orbRef.current) {
      const t = clock.getElapsedTime();
      orbRef.current.position.y = 4.95 + Math.sin(t * 3.1) * 0.18;
      orbRef.current.rotation.y = t * 1.8;
    }
  });
  const glowColor = inspected ? '#fde047' : '#38bdf8';

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CylinderCollider
        args={[1.8, 0.85]}
        position={[0, 1.8, 0]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
        {/* Glowing rune circle beneath the obelisk */}
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.25, 1.65, 20]} />
          <meshBasicMaterial
            color={isNearby ? '#fde047' : glowColor}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Crisp 16-bit pixel-art glowing Lore Monolith sprite */}
        <mesh position={[0, 2.35, 0]} castShadow receiveShadow>
          <planeGeometry args={[2.75, 4.7]} />
          <meshStandardMaterial
            map={inspected ? worldTex.monolithReadSprite : worldTex.monolithSprite}
            emissive={glowColor}
            emissiveIntensity={inspected ? 0.18 : 0.35}
            alphaTest={0.5}
            transparent
            side={THREE.DoubleSide}
            roughness={0.85}
          />
        </mesh>
        {/* Floating rune spark above pyramidion */}
        <mesh ref={orbRef} position={[0, 4.95, 0]}>
          <octahedronGeometry args={[0.26, 0]} />
          <meshStandardMaterial
            color={glowColor}
            emissive={glowColor}
            emissiveIntensity={2.0}
            flatShading
          />
        </mesh>
        <pointLight
          position={[0, 2.6, 0.8]}
          color={glowColor}
          intensity={10}
          distance={12}
          decay={1.4}
        />
        {showLabels && isNearby && (
          <Html position={[0, 5.65, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
              {def.name} {inspected ? '[READ]' : '· INSPECT LORE'}
            </div>
          </Html>
        )}
      </group>
    </RigidBody>
  );
}

function SecretBossAltarProp({
  def,
  defeated,
  isNearby,
  showLabels,
  paused,
  onSelect,
}: {
  def: InteractableDef;
  defeated: boolean;
  isNearby: boolean;
  showLabels: boolean;
  paused: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const sbDef = def.secretBossId ? SECRET_BOSSES[def.secretBossId] : null;
  const tpl = sbDef ? ENEMY_TEMPLATES[sbDef.archetype] : null;
  const sprites = useMemo(
    () =>
      tpl
        ? getMonsterPixelSprites(tpl.id, tpl.primaryColor, tpl.accentColor)
        : null,
    [tpl],
  );
  const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
  const spriteRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({clock}) => {
    if (paused || defeated || !sprites) return;
    const t = clock.getElapsedTime();
    if (spriteRef.current) {
      spriteRef.current.position.y = 2.85 + Math.sin(t * 2.6) * 0.22;
    }
    if (matRef.current) {
      const cyc = Math.floor(t * 2.6) % 4;
      const next =
        cyc === 1 ? sprites.idleB : cyc === 3 ? sprites.idleC : sprites.idleA;
      if (matRef.current.map !== next) {
        matRef.current.map = next;
        matRef.current.needsUpdate = true;
      }
    }
  });

  const accent =
    def.secretBossId === 'secret_boss_frost' ? '#7dd3fc' : '#2dd4bf';

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CylinderCollider
        args={[2.0, 1.6]}
        position={[0, 2.0, 0]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
        {/* Stepped ancient sanctuary dais */}
        <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.2, 3.7, 0.6, 8]} />
          <meshStandardMaterial
            color={def.secretBossId === 'secret_boss_frost' ? '#475569' : '#312e81'}
            roughness={0.85}
            flatShading
          />
        </mesh>
        <mesh position={[0, 0.65, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.4, 3.05, 24]} />
          <meshBasicMaterial
            color={defeated ? '#34d399' : isNearby ? '#fde047' : accent}
            side={THREE.DoubleSide}
          />
        </mesh>
        {!defeated && sprites ? (
          <>
            {/* Soft grounded oval contact shadow beneath Secret Boss feet */}
            <mesh position={[0, 0.63, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[3.9, 2.6]} />
              <meshBasicMaterial
                map={ovalShadowTex}
                transparent
                opacity={0.88}
                depthWrite={false}
              />
            </mesh>
            <mesh ref={spriteRef} position={[0, 2.85, 0]} castShadow>
              <planeGeometry args={[4.8, 4.8]} />
              <meshStandardMaterial
                ref={matRef}
                map={sprites.idleA}
                alphaTest={0.5}
                transparent
                side={THREE.DoubleSide}
                roughness={0.85}
              />
            </mesh>
            <pointLight
              position={[0, 3.4, 1.2]}
              color={accent}
              intensity={16}
              distance={16}
              decay={1.4}
            />
          </>
        ) : (
          <mesh position={[0, 1.75, 0]} castShadow>
            <octahedronGeometry args={[0.75, 0]} />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={1.2}
              flatShading
            />
          </mesh>
        )}
        {showLabels && isNearby && (
          <Html position={[0, 5.5, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#63192c] to-[#1d060f] border-2 border-[#fde047] px-2.5 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
              ★ {def.name} {defeated ? '[VANQUISHED]' : '· SECRET BOSS'}
            </div>
          </Html>
        )}
      </group>
    </RigidBody>
  );
}

function QuestMonsterProp({
  def,
  isNearby,
  showLabels,
  paused,
  onSelect,
}: {
  def: InteractableDef;
  isNearby: boolean;
  showLabels: boolean;
  paused: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const tpl = ENEMY_TEMPLATES.frost_stalker;
  const sprites = useMemo(
    () => getMonsterPixelSprites(tpl.id, tpl.primaryColor, tpl.accentColor),
    [tpl.id, tpl.primaryColor, tpl.accentColor],
  );
  const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    if (meshRef.current) {
      meshRef.current.position.y = 1.9 + Math.sin(t * 4.0) * 0.14;
    }
    if (matRef.current) {
      const next = Math.floor(t * 3.4) % 2 === 0 ? sprites.idleA : sprites.idleB;
      if (matRef.current.map !== next) {
        matRef.current.map = next;
        matRef.current.needsUpdate = true;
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
      {/* Soft grounded oval contact shadow beneath Rare Hunt Monster */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.9, 2.0]} />
        <meshBasicMaterial
          map={ovalShadowTex}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.5, 2.0, 20]} />
        <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={meshRef} position={[0, 1.9, 0]} castShadow>
        <planeGeometry args={[3.6, 3.6]} />
        <meshStandardMaterial
          ref={matRef}
          map={sprites.idleA}
          alphaTest={0.5}
          transparent
          side={THREE.DoubleSide}
          roughness={0.85}
        />
      </mesh>
      {showLabels && (
        <Html position={[0, 4.1, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-[#fde047] px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
            [!] {def.name} {isNearby ? '· ENGAGE HUNT' : '· RARE TARGET'}
          </div>
        </Html>
      )}
    </group>
  );
}

function HiddenShrineProp({
  def,
  claimed,
  isNearby,
  showLabels,
  onSelect,
}: {
  def: InteractableDef;
  claimed: boolean;
  isNearby: boolean;
  showLabels: boolean;
  onSelect: (def: InteractableDef) => void;
}) {
  const crystalRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (crystalRef.current) {
      const t = clock.getElapsedTime();
      crystalRef.current.position.y = 3.0 + Math.sin(t * 3.0) * 0.25;
      crystalRef.current.rotation.y = t * 1.4;
    }
  });
  const col = claimed ? '#34d399' : '#38bdf8';

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CylinderCollider
        args={[1.5, 1.2]}
        position={[0, 1.5, 0]}
        friction={0}
        restitution={0}
      />
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(def);
        }}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.4, 2.8, 0.56, 8]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.35, 1.65, 0.5, 8]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 0.58, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.8, 2.25, 18]} />
          <meshBasicMaterial color={col} side={THREE.DoubleSide} />
        </mesh>
        <ShrineBrazier position={[-2.9, 0, 1.4]} color={col} />
        <ShrineBrazier position={[2.9, 0, 1.4]} color={col} />
        <mesh ref={crystalRef} position={[0, 3.0, 0]} castShadow>
          <octahedronGeometry args={[0.85, 0]} />
          <meshStandardMaterial
            color={col}
            emissive={col}
            emissiveIntensity={claimed ? 0.9 : 2.0}
            roughness={0.2}
            flatShading
          />
        </mesh>
        {showLabels && isNearby && (
          <Html position={[0, 4.6, 0]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
              {def.name} {claimed ? '[BLESSED]' : '· CLAIM SHRINE'}
            </div>
          </Html>
        )}
      </group>
    </RigidBody>
  );
}

function ParkedVehicleSprite({
  kind,
  position,
  isNearby,
  showLabels,
  paused,
  onBoard,
}: {
  kind: 'ship' | 'airship';
  position: [number, number];
  isNearby: boolean;
  showLabels: boolean;
  paused: boolean;
  onBoard: () => void;
}) {
  const vehicles = useMemo(() => getVehiclePixelSprites(), []);
  const ovalShadowTex = useMemo(() => getSoftOvalShadowTexture(), []);
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({clock}) => {
    if (paused) return;
    const t = clock.getElapsedTime();
    const frame = Math.floor(t * (kind === 'airship' ? 7 : 3)) % 2;
    if (matRef.current) {
      const next =
        kind === 'ship'
          ? frame === 0
            ? vehicles.shipA
            : vehicles.shipB
          : frame === 0
            ? vehicles.airshipA
            : vehicles.airshipB;
      if (matRef.current.map !== next) {
        matRef.current.map = next;
        matRef.current.needsUpdate = true;
      }
    }
    if (meshRef.current) {
      const baseY = kind === 'airship' ? 2.55 : 1.75;
      meshRef.current.position.y =
        baseY + Math.sin(t * (kind === 'airship' ? 3.2 : 2.4)) * 0.14;
    }
  });

  const w = kind === 'airship' ? 4.4 : 3.9;
  const h = kind === 'airship' ? 3.95 : 3.9;

  return (
    <group
      position={[position[0], 0, position[1]]}
      onClick={(e) => {
        e.stopPropagation();
        onBoard();
      }}>
      {/* Soft oval contact shadow / ocean wake ring */}
      {kind === 'airship' ? (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.1, 2.8]} />
          <meshBasicMaterial
            map={ovalShadowTex}
            transparent
            opacity={0.78}
            depthWrite={false}
          />
        </mesh>
      ) : (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.75, 16]} />
          <meshBasicMaterial
            color="#bae6fd"
            transparent
            opacity={0.5}
            depthWrite={false}
          />
        </mesh>
      )}
      {isNearby && (
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.0, 2.35, 22]} />
          <meshBasicMaterial color="#fde047" side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh
        ref={meshRef}
        position={[0, kind === 'airship' ? 2.55 : 1.75, 0]}
        castShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          ref={matRef}
          map={kind === 'ship' ? vehicles.shipA : vehicles.airshipA}
          alphaTest={0.5}
          transparent
          side={THREE.DoubleSide}
          roughness={0.85}
        />
      </mesh>
      {showLabels && isNearby && (
        <Html position={[0, kind === 'airship' ? 4.9 : 4.1, 0]} center zIndexRange={[10, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-[4px] bg-gradient-to-b from-[#1d3c99] to-[#081242] border-2 border-white px-2 py-0.5 text-[10px] font-pixel-ui text-[#fde047] shadow-[2px_2px_0_#070b1f]">
            {kind === 'ship' ? 'Sailing Ship · Board' : 'Guild Airship · Board'}
          </div>
        </Html>
      )}
    </group>
  );
}

function MountainRingWall({
  outer,
  inner,
  tint = '#b8bab5',
  capColor = '#4c5c3d',
}: {
  outer: {minX: number; maxX: number; minZ: number; maxZ: number};
  inner: {minX: number; maxX: number; minZ: number; maxZ: number};
  tint?: string;
  capColor?: string;
}) {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const peaks = useMemo(() => {
    const list: Array<{x: number; z: number; s: number}> = [];
    const step = 11.5;
    for (let x = outer.minX + 5; x <= outer.maxX - 5; x += step) {
      for (let z = outer.minZ + 5; z <= outer.maxZ - 5; z += step) {
        if (
          x > inner.minX - 2 &&
          x < inner.maxX + 2 &&
          z > inner.minZ - 2 &&
          z < inner.maxZ + 2
        ) {
          continue;
        }
        const hash = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        list.push({
          x: x + (hash - 0.5) * 3.0,
          z: z + (((hash * 7) % 1) - 0.5) * 3.0,
          s: 0.92 + (hash % 0.42),
        });
      }
    }
    return list;
  }, [outer, inner]);

  return (
    <group>
      {peaks.map((pk, idx) => {
        const tier1H = 2.4 * pk.s;
        const tier2H = 2.6 * pk.s;
        return (
          <group key={idx} position={[pk.x, 0, pk.z]}>
            {/* Staggered 3D Diorama Cliff Tier 1 (Lower Escarpment) */}
            <mesh position={[0, tier1H / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[10.8 * pk.s, tier1H, 10.2 * pk.s]} />
              <meshStandardMaterial
                map={worldTex.cliffWallTex}
                bumpMap={worldTex.cliffWallBump}
                bumpScale={0.34}
                color={tint}
                roughness={0.95}
              />
            </mesh>
            {/* Staggered 3D Diorama Cliff Tier 2 (Upper Terrace) */}
            <mesh
              position={[0.4 * pk.s, tier1H + tier2H / 2, -0.4 * pk.s]}
              castShadow
              receiveShadow>
              <boxGeometry args={[7.6 * pk.s, tier2H, 7.2 * pk.s]} />
              <meshStandardMaterial
                map={worldTex.cliffWallTex}
                bumpMap={worldTex.cliffWallBump}
                bumpScale={0.34}
                color={tint}
                roughness={0.95}
              />
            </mesh>
            {/* Subtle mossy/slate ledge cap between tiers */}
            <mesh
              position={[0, tier1H + 0.04, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow>
              <planeGeometry args={[10.8 * pk.s, 10.2 * pk.s]} />
              <meshStandardMaterial color={capColor} roughness={0.96} />
            </mesh>
            {/* Crisp layered 16-bit pixel-art mountain peak rising above the cliff tiers */}
            <mesh position={[0, tier1H + tier2H + 4.4 * pk.s, 0.25]} castShadow>
              <planeGeometry args={[13.6 * pk.s, 11.8 * pk.s]} />
              <meshStandardMaterial
                map={worldTex.mountainSprite}
                color={tint}
                alphaTest={0.5}
                transparent
                side={THREE.DoubleSide}
                roughness={0.92}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Handcrafted Staggered 3D Cliff Tiers framing the continent bluffs, Cinder Ridge,
 * and uncharted islands so the realm reads as a layered miniature diorama.
 * Placed strictly along outer visual borders / bluffs so zero roads, towns, shrines,
 * or beach docking zones are obstructed.
 */
interface CliffTerraceDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  biome: 'moss' | 'ridge' | 'frost' | 'atoll';
  tiers?: 1 | 2;
}

const DIORAMA_CLIFF_TERRACES: CliffTerraceDef[] = [
  // Far-West Verdant Wilds coastal & woodland bluff steps
  {x: -214, z: -120, w: 16, d: 44, h: 3.2, biome: 'moss', tiers: 2},
  {x: -214, z: -60, w: 14, d: 38, h: 2.8, biome: 'moss', tiers: 2},
  {x: -214, z: 24, w: 14, d: 34, h: 2.5, biome: 'moss', tiers: 2},
  // Far-South mainland bluffs (strictly clear of SW beach [-154..-82] & SE beach [154..210] & Port Mire channel [96..148])
  {x: -188, z: 87, w: 46, d: 10, h: 2.6, biome: 'moss', tiers: 2},
  {x: -34, z: 87, w: 72, d: 10, h: 2.8, biome: 'moss', tiers: 2},
  {x: 48, z: 87, w: 70, d: 10, h: 2.6, biome: 'moss', tiers: 2},
  // Far-East Whispering Ruins coastal headlands (clear of East Beaches [-42..28] & [-170..-108])
  {x: 214, z: -76, w: 14, d: 42, h: 3.0, biome: 'moss', tiers: 2},
  {x: 214, z: 54, w: 14, d: 28, h: 2.6, biome: 'moss', tiers: 1},
  // Northern Cinder Ridge volcanic terraced cliffs framing the approach to Ashenwatch & Caldera
  {x: -210, z: -292, w: 22, d: 68, h: 4.0, biome: 'ridge', tiers: 2},
  {x: -116, z: -316, w: 68, d: 26, h: 3.8, biome: 'ridge', tiers: 2},
  {x: 122, z: -316, w: 72, d: 26, h: 3.8, biome: 'ridge', tiers: 2},
  {x: 208, z: -252, w: 22, d: 78, h: 4.0, biome: 'ridge', tiers: 2},
  // Frostpeak Isle stepped glacial back-cliff backdrop (NE island northern edge)
  {x: 294, z: -216, w: 68, d: 10, h: 3.6, biome: 'frost', tiers: 2},
  {x: 332, z: -178, w: 9, d: 48, h: 3.0, biome: 'frost', tiers: 1},
  // Sunken Atoll stepped weathered coastal reef cliffs (SW island outer edge, clear of NE beach)
  {x: -332, z: 134, w: 9, d: 52, h: 2.8, biome: 'atoll', tiers: 2},
  {x: -294, z: 170, w: 56, d: 9, h: 2.6, biome: 'atoll', tiers: 1},
];

function DioramaCliffTiers() {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);

  return (
    <group>
      {DIORAMA_CLIFF_TERRACES.map((ct, idx) => {
        const wallTint =
          ct.biome === 'ridge'
            ? '#8c766b'
            : ct.biome === 'frost'
              ? '#b9c6cf'
              : ct.biome === 'atoll'
                ? '#a39982'
                : '#b5b0a4';
        const capTex =
          ct.biome === 'ridge'
            ? worldTex.ridgeFloorTex
            : ct.biome === 'frost'
              ? worldTex.frostFloorTex
              : ct.biome === 'atoll'
                ? worldTex.atollFloorTex
                : worldTex.grassTex;
        const capBump =
          ct.biome === 'ridge' ? worldTex.ridgeBump : worldTex.grassBump;

        const hasUpper = ct.tiers === 2;
        const upperH = ct.h * 0.85;

        return (
          <group key={`ct-${idx}`} position={[ct.x, 0, ct.z]}>
            {/* Lower Stepped 3D Cliff Tier */}
            <mesh position={[0, ct.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[ct.w, ct.h, ct.d]} />
              <meshStandardMaterial
                map={worldTex.cliffWallTex}
                bumpMap={worldTex.cliffWallBump}
                bumpScale={0.34}
                color={wallTint}
                roughness={0.95}
              />
            </mesh>
            {/* Slightly overhanging mossy / snow / volcanic turf shelf on Tier 1 */}
            <mesh
              position={[0, ct.h + 0.04, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow>
              <planeGeometry args={[ct.w + 0.5, ct.d + 0.5]} />
              <meshStandardMaterial
                map={capTex}
                bumpMap={capBump}
                bumpScale={0.16}
                roughness={0.94}
              />
            </mesh>

            {/* Staggered Upper 3D Cliff Tier */}
            {hasUpper && (
              <group position={[0, ct.h, 0]}>
                <mesh
                  position={[0, upperH / 2, 0]}
                  castShadow
                  receiveShadow>
                  <boxGeometry args={[ct.w * 0.68, upperH, ct.d * 0.68]} />
                  <meshStandardMaterial
                    map={worldTex.cliffWallTex}
                    bumpMap={worldTex.cliffWallBump}
                    bumpScale={0.34}
                    color={wallTint}
                    roughness={0.95}
                  />
                </mesh>
                <mesh
                  position={[0, upperH + 0.04, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  receiveShadow>
                  <planeGeometry args={[ct.w * 0.68 + 0.4, ct.d * 0.68 + 0.4]} />
                  <meshStandardMaterial
                    map={capTex}
                    bumpMap={capBump}
                    bumpScale={0.16}
                    roughness={0.94}
                  />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

function WildEnvironmentProps() {
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const {props, flowerPositions, islandProps} = useMemo(() => {
    const rng = createSeededRandom(4421);
    const list: PropItem[] = [];

    const isClear = (x: number, z: number) => {
      // Keep Alderbrook walled town open
      if (x > -29 && x < 29 && z > -28 && z < 30) return false;
      // Keep Alderbrook Airship Meadow open
      if (Math.hypot(x - DEFAULT_AIRSHIP_POS[0], z - DEFAULT_AIRSHIP_POS[1]) < 10.5) {
        return false;
      }
      // Keep Briargate ranger outpost open
      if (x > -137 && x < -93 && z > -20 && z < 22) return false;
      // Keep Port Mire lakeside settlement + Ocean Harbor Channel open
      if (x > 92 && x < 152 && z > -20 && z < 96) return false;
      // Keep Ashenwatch stone mountain bastion open
      if (x > -24 && x < 24 && z > -202 && z < -162) return false;
      // Keep Dark Citadel mountain ring & plateau open
      if (inRect(x, z, CITADEL_MOUNTAIN_OUTER) || z < -262) return false;
      // Keep Skycrest mountain ring & hidden shrine open
      if (inRect(x, z, SKYCREST_MOUNTAIN_OUTER)) return false;
      // Keep all coastal beaches clear for easy docking
      for (const b of MAINLAND_BEACHES) {
        if (x >= b.minX - 4 && x <= b.maxX + 4 && z >= b.minZ - 4 && z <= b.maxZ + 4) {
          return false;
        }
      }
      // Keep North-South Grand Highway open
      if (Math.abs(x) < 5.6 && z > -262 && z < 25) return false;
      // Keep West-East Frontier Highway open
      if (Math.abs(z - 1) < 5.6 && Math.abs(x) < 180) return false;
      // Keep Alderbrook Creek woodland river channel open
      if (x > -56 && x < -40 && z > -78 && z < 88) return false;
      // Keep Cinder Ridge lava fissures clear of trees/rocks
      if (z < -166 && z > -246 && Math.abs(x) > 22 && Math.abs(x) < 96) {
        return false;
      }
      // Keep Boss Shrine spurs open
      if (Math.abs(x + 172) < 5.0 && z > -40 && z < 5) return false;
      if (Math.abs(x - 174) < 5.0 && z > -44 && z < 5) return false;
      // Keep Northern cross-frontier trails connecting Briargate & Port Mire to Ashenwatch open
      if (Math.abs(x + 115) < 4.5 && z > -186 && z < -14) return false;
      if (Math.abs(x - 118) < 4.5 && z > -186 && z < -14) return false;
      if (Math.abs(z + 182) < 4.5 && x > -119 && x < 122) return false;
      // Keep all NPCs, Boss Shrines, Chests, Campfires open
      for (const inter of TOWN_AND_WORLD_INTERACTABLES) {
        if (Math.hypot(x - inter.position[0], z - inter.position[2]) < 7.8) {
          return false;
        }
      }
      return true;
    };

    // Place ~240 varied pixel-art props across the mainland continent
    let tries = 0;
    while (list.length < 240 && tries < 2200) {
      tries++;
      const x = (rng() - 0.5) * 424;
      const z = -260 + rng() * 344;
      if (!isClear(x, z)) continue;
      if (list.some((p) => Math.hypot(p.pos[0] - x, p.pos[2] - z) < 6.8)) {
        continue;
      }

      const scale = 0.88 + rng() * 0.62;
      const rotY = rng() * Math.PI * 2;
      const r = rng();

      if (z < -142) {
        // Cinder Ridge: volcanic boulders & ancient obsidian pillars
        const type = r < 0.65 ? 'boulder' : 'pillar';
        list.push({
          type,
          pos: [x, 0, z],
          scale: scale * 1.25,
          rotY,
          tint: r < 0.35 ? '#44403c' : '#57534e',
        });
      } else if (x > 24 || z < -86) {
        // Whispering Ruins (East & Mid-North): ruin columns, dark pines, mossy boulders
        const type = r < 0.35 ? 'pillar' : r < 0.72 ? 'pine' : 'boulder';
        list.push({
          type,
          pos: [x, 0, z],
          scale,
          rotY,
          tint: type === 'pine' ? '#1e4d35' : '#64748b',
        });
      } else {
        // Verdant Wilds (West, South & Near-North): oaks, pines, shrubs, rocks
        const type =
          r < 0.4 ? 'pine' : r < 0.7 ? 'oak' : r < 0.86 ? 'shrub' : 'boulder';
        list.push({
          type,
          pos: [x, 0, z],
          scale,
          rotY,
          tint:
            type === 'pine'
              ? '#1e5631'
              : type === 'oak'
                ? '#3b7a2a'
                : type === 'shrub'
                  ? '#4d8b31'
                  : '#78716c',
        });
      }
    }

    // Wildflower scatter across the expanded meadows (instanced)
    const flowers: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 380; i++) {
      const fx = (rng() - 0.5) * 420;
      const fz = -140 + rng() * 226;
      if (!isClear(fx, fz)) continue;
      flowers.push([fx, 0.18, fz, rng()]);
    }

    // Island decorative props (Frostpeak snowy pines & Sunken Atoll palms/ruin columns)
    const isl: Array<{kind: 'snowPine' | 'palm' | 'pillar'; pos: [number, number, number]; scale: number}> = [];
    const frostCoords: Array<[number, number]> = [
      [258, -212],
      [284, -212],
      [310, -210],
      [328, -188],
      [258, -184],
      [324, -144],
      [304, -138],
      [326, -174],
      [284, -190],
    ];
    for (const [fx, fz] of frostCoords) {
      isl.push({kind: 'snowPine', pos: [fx, 0, fz], scale: 1.05 + rng() * 0.35});
    }
    const atollCoords: Array<[number, number, 'palm' | 'pillar']> = [
      [-324, 98, 'palm'],
      [-304, 96, 'palm'],
      [-328, 134, 'palm'],
      [-260, 158, 'palm'],
      [-288, 164, 'palm'],
      [-302, 164, 'pillar'],
      [-326, 146, 'pillar'],
      [-264, 134, 'palm'],
    ];
    for (const [ax, az, k] of atollCoords) {
      isl.push({kind: k, pos: [ax, 0, az], scale: 1.0 + rng() * 0.3});
    }

    return {props: list, flowerPositions: flowers, islandProps: isl};
  }, []);

  const flowerRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!flowerRef.current) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    // Muted painterly meadow wildflowers (ochre gold, dusty rose, parchment white, slate blue)
    const palette = ['#d4b45c', '#c78478', '#ba8b4a', '#dfd4bc', '#869fb3'];
    flowerPositions.forEach(([x, y, z, r], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.16 + r * 0.14);
      dummy.rotation.y = r * Math.PI * 2;
      dummy.updateMatrix();
      flowerRef.current!.setMatrixAt(i, dummy.matrix);
      col.set(palette[i % palette.length]);
      flowerRef.current!.setColorAt(i, col);
    });
    flowerRef.current.instanceMatrix.needsUpdate = true;
    if (flowerRef.current.instanceColor) {
      flowerRef.current.instanceColor.needsUpdate = true;
    }
  }, [flowerPositions]);

  return (
    <group>
      {props.map((p, idx) => {
        if (p.type === 'pine') {
          const w = 4.6 * p.scale;
          const h = 5.9 * p.scale;
          return (
            <RigidBody
              key={idx}
              type="fixed"
              position={p.pos}
              colliders={false}>
              <CylinderCollider
                args={[2.2 * p.scale, 0.4 * p.scale]}
                position={[0, 2.2 * p.scale, 0]}
                friction={0}
                restitution={0}
              />
              <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[1.5 * p.scale, 10]} />
                <meshBasicMaterial color="#171f18" transparent opacity={0.38} depthWrite={false} />
              </mesh>
              {/* Layered multi-plane diorama pine foliage (front + offset shadowed rear silhouette) */}
              <mesh position={[0, h / 2, 0.08]} castShadow receiveShadow>
                <planeGeometry args={[w, h]} />
                <meshStandardMaterial
                  map={worldTex.pineSprite}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.92}
                />
              </mesh>
              <mesh position={[0.24 * p.scale, h * 0.48, -0.36 * p.scale]}>
                <planeGeometry args={[w * 0.94, h * 0.95]} />
                <meshStandardMaterial
                  map={worldTex.pineSprite}
                  color="#8c9489"
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.95}
                />
              </mesh>
            </RigidBody>
          );
        }

        if (p.type === 'oak') {
          const canopyTex =
            idx % 5 === 0
              ? worldTex.autumnSprite
              : idx % 7 === 0
                ? worldTex.blossomSprite
                : worldTex.oakSprite;
          const w = 5.1 * p.scale;
          const h = 5.6 * p.scale;
          return (
            <RigidBody
              key={idx}
              type="fixed"
              position={p.pos}
              colliders={false}>
              <CylinderCollider
                args={[2.0 * p.scale, 0.45 * p.scale]}
                position={[0, 2.0 * p.scale, 0]}
                friction={0}
                restitution={0}
              />
              <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[1.65 * p.scale, 10]} />
                <meshBasicMaterial color="#171f18" transparent opacity={0.38} depthWrite={false} />
              </mesh>
              {/* Layered multi-plane broadleaf canopy for miniature diorama volume */}
              <mesh position={[0, h / 2, 0.1]} castShadow receiveShadow>
                <planeGeometry args={[w, h]} />
                <meshStandardMaterial
                  map={canopyTex}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.92}
                />
              </mesh>
              <mesh position={[-0.26 * p.scale, h * 0.48, -0.38 * p.scale]}>
                <planeGeometry args={[w * 0.94, h * 0.94]} />
                <meshStandardMaterial
                  map={canopyTex}
                  color="#8d9186"
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.95}
                />
              </mesh>
            </RigidBody>
          );
        }

        if (p.type === 'boulder') {
          const w = 2.4 * p.scale;
          const h = 2.0 * p.scale;
          return (
            <RigidBody
              key={idx}
              type="fixed"
              position={p.pos}
              colliders={false}>
              <BallCollider
                args={[0.9 * p.scale]}
                position={[0, 0.65 * p.scale, 0]}
              />
              <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
                <planeGeometry args={[w, h]} />
                <meshStandardMaterial
                  map={worldTex.boulderSprite}
                  color={p.pos[2] < -142 ? '#a8a29e' : '#ffffff'}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.9}
                />
              </mesh>
            </RigidBody>
          );
        }

        if (p.type === 'pillar') {
          const w = 2.4 * p.scale;
          const h = 4.1 * p.scale;
          return (
            <RigidBody
              key={idx}
              type="fixed"
              position={p.pos}
              colliders={false}>
              <CylinderCollider
                args={[1.8 * p.scale, 0.5 * p.scale]}
                position={[0, 1.8 * p.scale, 0]}
              />
              <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
                <planeGeometry args={[w, h]} />
                <meshStandardMaterial
                  map={worldTex.pillarSprite}
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.9}
                />
              </mesh>
            </RigidBody>
          );
        }

        const sw = 2.1 * p.scale;
        const sh = 1.6 * p.scale;
        return (
          <group key={idx} position={[p.pos[0], 0, p.pos[2]]}>
            <mesh position={[0, sh / 2, 0.06]} castShadow>
              <planeGeometry args={[sw, sh]} />
              <meshStandardMaterial
                map={worldTex.shrubSprite}
                alphaTest={0.5}
                transparent
                side={THREE.DoubleSide}
                roughness={0.92}
              />
            </mesh>
            <mesh position={[0.2 * p.scale, sh * 0.46, -0.24 * p.scale]}>
              <planeGeometry args={[sw * 0.9, sh * 0.9]} />
              <meshStandardMaterial
                map={worldTex.shrubSprite}
                color="#8a9184"
                alphaTest={0.5}
                transparent
                side={THREE.DoubleSide}
                roughness={0.95}
              />
            </mesh>
          </group>
        );
      })}

      {/* Uncharted Island Layered Pixel-Art Pines, Coastal Palms & Coral Ruin Columns */}
      {islandProps.map((ip, idx) => {
        const tex =
          ip.kind === 'snowPine'
            ? worldTex.snowPineSprite
            : ip.kind === 'palm'
              ? worldTex.palmSprite
              : worldTex.pillarSprite;
        const w = (ip.kind === 'pillar' ? 2.5 : 4.7) * ip.scale;
        const h = (ip.kind === 'pillar' ? 4.2 : 5.8) * ip.scale;
        return (
          <RigidBody
            key={`isl-${idx}`}
            type="fixed"
            position={ip.pos}
            colliders={false}>
            <CylinderCollider
              args={[2.0 * ip.scale, 0.45 * ip.scale]}
              position={[0, 2.0 * ip.scale, 0]}
              friction={0}
              restitution={0}
            />
            <mesh position={[0, h / 2, 0.08]} castShadow receiveShadow>
              <planeGeometry args={[w, h]} />
              <meshStandardMaterial
                map={tex}
                alphaTest={0.5}
                transparent
                side={THREE.DoubleSide}
                roughness={0.9}
              />
            </mesh>
            {ip.kind !== 'pillar' && (
              <mesh position={[0.22 * ip.scale, h * 0.48, -0.34 * ip.scale]}>
                <planeGeometry args={[w * 0.92, h * 0.94]} />
                <meshStandardMaterial
                  map={tex}
                  color="#91999c"
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.95}
                />
              </mesh>
            )}
          </RigidBody>
        );
      })}

      {/* Instanced Wildflowers */}
      <instancedMesh
        ref={flowerRef}
        args={[undefined, undefined, flowerPositions.length]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.7} flatShading />
      </instancedMesh>
    </group>
  );
}

// ============================================================================
// MAIN WORLD ENVIRONMENT (Town + Continuous Overworld + Battle Clearing)
// ============================================================================

export function WorldEnvironment({
  nearbyId,
  defeatedBosses,
  isPartyPromoted,
  canPromote,
  openedChests,
  usedCampfires,
  claimedShrines,
  sideQuests,
  inspectedMonoliths,
  defeatedSecretBosses,
  shipUnlocked,
  airshipUnlocked,
  activeVehicle,
  shipPos,
  airshipPos,
  region = 'town',
  fogColor,
  fogNear = 96,
  fogFar = 265,
  sunColor = '#ffd48f',
  showLabels,
  paused,
  onSelectInteractable,
  onBoardVehicle,
}: {
  nearbyId: string | null;
  defeatedBosses: number[];
  isPartyPromoted: boolean;
  canPromote: boolean;
  openedChests: string[];
  usedCampfires: string[];
  claimedShrines: string[];
  sideQuests: Record<SideQuestId, number>;
  inspectedMonoliths: string[];
  defeatedSecretBosses: SecretBossId[];
  shipUnlocked: boolean;
  airshipUnlocked: boolean;
  activeVehicle: VehicleId;
  shipPos: [number, number];
  airshipPos: [number, number];
  region?: WorldRegionId;
  fogColor: string;
  fogNear?: number;
  fogFar?: number;
  sunColor?: string;
  showLabels: boolean;
  paused: boolean;
  onSelectInteractable: (def: InteractableDef) => void;
  onBoardVehicle: (v: 'ship' | 'airship') => void;
}) {
  // Crisp NearestFilter painterly pixel-art textures & matching bump relief maps
  const worldTex = useMemo(() => getPixelWorldAssets(), []);
  const {
    grassTex,
    grassBump,
    cobbleTex,
    cobbleBump,
    roadTex,
    roadBump,
    ruinsFloorTex,
    ruinsBump,
    ridgeFloorTex,
    ridgeBump,
    citadelFloorTex,
    citadelBump,
    oceanWaterTex,
    beachSandTex,
    frostFloorTex,
    atollFloorTex,
    stoneWallTex,
    stoneWallBump,
    cliffWallTex,
    cliffWallBump,
    timberTex,
    timberBump,
  } = worldTex;

  // Ensure unused helpers stay cleanly referenced
  void makeFbmNoise;
  void getTerrainKind;
  void oceanWaterTex;

  return (
    <group>
      {/* Horizon Fog & Atmospheric Haze Wall (shifts cleanly by regional mood) */}
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <HazeWall color={fogColor} />
      <DiagonalSunbeams region={region} paused={paused} />
      <RegionalAtmosphericParticles region={region} paused={paused} />
      {/* Proximity-Pooled Warm Flickering Point Lights (Lanterns, Windows, Campfires, Braziers & Lava) */}
      <DynamicWarmPointLights usedCampfires={usedCampfires} paused={paused} />
      <WanderingTownsfolk paused={paused} />

      {/* EXPANSIVE PIXEL-ART WATER SHADER OUTER OCEAN (Gentle ripples & sun/moon reflections) */}
      <PixelWater
        position={[0, -0.06, -90]}
        size={[1020, 860]}
        deepColor="#15374d"
        midColor="#24536e"
        foamColor="#7fa8ba"
        reflectColor={sunColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        pixelScale={1.55}
        speed={0.95}
        flowDir={[0.85, 0.32]}
        opacity={1}
        paused={paused}
      />

      {/* MAINLAND CONTINENT BASE (Deep Mossy Greens with 64x64 Painterly Variation & Bump Relief) */}
      <mesh
        position={[0, -0.01, -127]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow>
        <planeGeometry args={[440, 438]} />
        <meshStandardMaterial
          map={grassTex}
          bumpMap={grassBump}
          bumpScale={0.32}
          roughness={0.95}
        />
      </mesh>
      {/* World-Space Macro Painterly Terrain Variation Patches (Moss Hollows, Ochre Earth & Worn Plaza) */}
      <TerrainVariationPatches />
      {/* Weathered cliff-skirt coastline rim beneath mainland */}
      <mesh position={[0, -0.22, -127]} receiveShadow>
        <boxGeometry args={[444, 0.36, 442]} />
        <meshStandardMaterial
          map={cliffWallTex}
          bumpMap={cliffWallBump}
          bumpScale={0.28}
          color="#8c8374"
          roughness={0.95}
        />
      </mesh>

      {/* Solid Flat Physics Ground Slab covering Outer Ocean + Islands + Mainland */}
      <RigidBody type="fixed" name="world_floor" friction={1}>
        <CuboidCollider args={[380, 0.5, 310]} position={[0, -0.5, -90]} />
        {/* Outer Ocean World Margin Colliders */}
        <CuboidCollider args={[380, 12, 1]} position={[0, 6, -382]} />
        <CuboidCollider args={[380, 12, 1]} position={[0, 6, 202]} />
        <CuboidCollider args={[1, 12, 310]} position={[-362, 6, -90]} />
        <CuboidCollider args={[1, 12, 310]} position={[362, 6, -90]} />
      </RigidBody>

      {/* Biome Ground Pads with crisp NearestFilter 64x64 painterly tiles & deep bump relief */}
      {/* Eastern Whispering Ruins */}
      <mesh position={[122, 0.008, -24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[196, 232]} />
        <meshStandardMaterial
          map={ruinsFloorTex}
          bumpMap={ruinsBump}
          bumpScale={0.32}
          roughness={0.95}
        />
      </mesh>
      {/* Mid-North Whispering Ruins Corridor */}
      <mesh position={[0, 0.008, -114]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[440, 58]} />
        <meshStandardMaterial
          map={ruinsFloorTex}
          bumpMap={ruinsBump}
          bumpScale={0.32}
          roughness={0.95}
        />
      </mesh>
      {/* Northern Cinder Ridge */}
      <mesh position={[0, 0.012, -206]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[440, 128]} />
        <meshStandardMaterial
          map={ridgeFloorTex}
          bumpMap={ridgeBump}
          bumpScale={0.34}
          roughness={0.95}
        />
      </mesh>

      {/* PORT MIRE HARBOR & MIRE LAKE PIXEL-ART WATER SHADER (Moonlit ripples & reflections) */}
      <PixelWater
        position={[
          (PORT_MIRE_CHANNEL.minX + PORT_MIRE_CHANNEL.maxX) / 2,
          0.028,
          (PORT_MIRE_CHANNEL.minZ + PORT_MIRE_CHANNEL.maxZ) / 2,
        ]}
        size={[
          PORT_MIRE_CHANNEL.maxX - PORT_MIRE_CHANNEL.minX,
          PORT_MIRE_CHANNEL.maxZ - PORT_MIRE_CHANNEL.minZ,
        ]}
        deepColor="#16364d"
        midColor="#275573"
        foamColor="#8ab3c9"
        reflectColor={sunColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        pixelScale={2.4}
        speed={1.0}
        flowDir={[0.6, 0.45]}
        opacity={0.98}
        paused={paused}
      />

      {/* WINDING WOODLAND BROOK & BRIDGE (Alderbrook Creek) */}
      <AlderbrookRiver
        sunColor={sunColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        paused={paused}
      />

      {/* GLOWING LAVA FISSURES ACROSS CINDER RIDGE */}
      <CinderLavaFissures
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        paused={paused}
      />

      {/* GOLDEN MAINLAND BEACH DOCKING STRIPS */}
      {MAINLAND_BEACHES.map((b, idx) => (
        <mesh
          key={`mb-${idx}`}
          position={[(b.minX + b.maxX) / 2, 0.022, (b.minZ + b.maxZ) / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow>
          <planeGeometry args={[b.maxX - b.minX, b.maxZ - b.minZ]} />
          <meshStandardMaterial map={beachSandTex} roughness={0.92} />
        </mesh>
      ))}

      {/* ==================================================================== */}
      {/* UNCHARTED ISLAND 1: FROSTPEAK ISLE (Northeast Ocean)                 */}
      {/* ==================================================================== */}
      <group>
        {/* Glacial island rock base */}
        <mesh position={[294, -0.14, -175]} receiveShadow>
          <boxGeometry args={[86, 0.28, 92]} />
          <meshStandardMaterial color="#64748b" roughness={0.92} />
        </mesh>
        {/* Crisp snow/glacier surface */}
        <mesh
          position={[
            (FROSTPEAK_ISLE.minX + FROSTPEAK_ISLE.maxX) / 2,
            0.015,
            (FROSTPEAK_ISLE.minZ + FROSTPEAK_ISLE.maxZ) / 2,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow>
          <planeGeometry
            args={[
              FROSTPEAK_ISLE.maxX - FROSTPEAK_ISLE.minX,
              FROSTPEAK_ISLE.maxZ - FROSTPEAK_ISLE.minZ,
            ]}
          />
          <meshStandardMaterial map={frostFloorTex} roughness={0.85} />
        </mesh>
        {/* SW/South Docking Beach */}
        <mesh position={[274, 0.026, -136]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[44, 12]} />
          <meshStandardMaterial map={beachSandTex} roughness={0.92} />
        </mesh>
        <mesh position={[258, 0.026, -153]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 46]} />
          <meshStandardMaterial map={beachSandTex} roughness={0.92} />
        </mesh>
        {/* Central Alpine Moss Meadow (Airship Landing Pad) */}
        <mesh position={[294, 0.024, -165]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[48, 38]} />
          <meshStandardMaterial
            map={grassTex}
            bumpMap={grassBump}
            bumpScale={0.16}
            color="#a2b5a8"
            roughness={0.94}
          />
        </mesh>
        {/* Frostpeak Northern Crag Backdrop */}
        {[272, 294, 316].map((mx, idx) => (
          <mesh key={`fp-pk-${idx}`} position={[mx, 7.6, -216]} castShadow>
            <planeGeometry args={[13, 11.5]} />
            <meshStandardMaterial
              map={worldTex.mountainSprite}
              color="#c8d6de"
              alphaTest={0.5}
              transparent
              side={THREE.DoubleSide}
              roughness={0.9}
            />
          </mesh>
        ))}
      </group>

      {/* ==================================================================== */}
      {/* UNCHARTED ISLAND 2: SUNKEN ATOLL (Southwest Ocean)                   */}
      {/* ==================================================================== */}
      <group>
        {/* Coral limestone reef base */}
        <mesh position={[-292, -0.14, 130]} receiveShadow>
          <boxGeometry args={[90, 0.28, 90]} />
          <meshStandardMaterial color="#b8924d" roughness={0.92} />
        </mesh>
        {/* Teal coral ruins surface */}
        <mesh
          position={[
            (SUNKEN_ATOLL.minX + SUNKEN_ATOLL.maxX) / 2,
            0.015,
            (SUNKEN_ATOLL.minZ + SUNKEN_ATOLL.maxZ) / 2,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow>
          <planeGeometry
            args={[
              SUNKEN_ATOLL.maxX - SUNKEN_ATOLL.minX,
              SUNKEN_ATOLL.maxZ - SUNKEN_ATOLL.minZ,
            ]}
          />
          <meshStandardMaterial map={atollFloorTex} roughness={0.92} />
        </mesh>
        {/* NE/North Docking Beach */}
        <mesh position={[-270, 0.026, 92]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[44, 12]} />
          <meshStandardMaterial map={beachSandTex} roughness={0.92} />
        </mesh>
        <mesh position={[-254, 0.026, 110]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 48]} />
          <meshStandardMaterial map={beachSandTex} roughness={0.92} />
        </mesh>
        {/* Central Lush Grass Meadow (Airship Landing Pad) */}
        <mesh position={[-290, 0.024, 129]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[48, 46]} />
          <meshStandardMaterial map={grassTex} roughness={0.94} />
        </mesh>
      </group>

      {/* ==================================================================== */}
      {/* SKYCREST HIDDEN SHRINE — MOUNTAIN-RINGED SANCTUARY (Airship Only)    */}
      {/* ==================================================================== */}
      <group>
        <mesh position={[-168, 0.024, -220]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[38, 34]} />
          <meshStandardMaterial map={grassTex} roughness={0.92} />
        </mesh>
        <MountainRingWall
          outer={SKYCREST_MOUNTAIN_OUTER}
          inner={{minX: -186, maxX: -150, minZ: -236, maxZ: -204}}
          tint="#cbd5e1"
        />
      </group>

      {/* ==================================================================== */}
      {/* MOUNTAIN-RINGED NORTHERN PLATEAU: DARK CITADEL (Airship Access Only) */}
      {/* ==================================================================== */}
      <mesh position={[0, 0.02, -308]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[102, 62]} />
        <meshStandardMaterial
          map={citadelFloorTex}
          bumpMap={citadelBump}
          bumpScale={0.24}
          roughness={0.93}
        />
      </mesh>
      {/* Mossy Grass Airship Landing Field inside the Mountain Ring */}
      <mesh position={[0, 0.028, -290]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 16]} />
        <meshStandardMaterial
          map={grassTex}
          bumpMap={grassBump}
          bumpScale={0.18}
          color="#9aa88c"
          roughness={0.94}
        />
      </mesh>
      {/* Impassable Staggered-Cliff Mountain Ring encircling the Dark Citadel Plateau */}
      <MountainRingWall
        outer={CITADEL_MOUNTAIN_OUTER}
        inner={{minX: -48, maxX: 48, minZ: -336, maxZ: -280}}
        tint="#958fa6"
        capColor="#383247"
      />

      {/* Rear Citadel Obsidian Cathedral Backdrop behind the Overlord Shrine */}
      <RigidBody type="fixed" colliders={false}>
        {[-16, -8, 0, 8, 16].map((sx, idx) => (
          <group key={`cit-spire-${idx}`} position={[sx, 0, -326]}>
            <mesh position={[0, idx === 2 ? 7.5 : 4.5, 0]} castShadow>
              <boxGeometry
                args={[idx === 2 ? 5.2 : 3.2, idx === 2 ? 15 : 9, 3.6]}
              />
              <meshStandardMaterial color="#1b1730" roughness={0.9} flatShading />
            </mesh>
            <mesh
              position={[0, idx === 2 ? 17.5 : 10.6, 0]}
              rotation={[0, Math.PI / 4, 0]}
              castShadow>
              <coneGeometry
                args={[idx === 2 ? 3.8 : 2.3, idx === 2 ? 5.5 : 3.4, 4]}
              />
              <meshStandardMaterial color="#581c87" roughness={0.8} flatShading />
            </mesh>
          </group>
        ))}
      </RigidBody>

      {/* Wild Encounter Danger Runes across West Wilds, East Ruins & North Cinder Ridge */}
      {[
        [-52, -16, '#f59e0b'],
        [-84, 24, '#f59e0b'],
        [-154, -14, '#f59e0b'],
        [-18, -54, '#f59e0b'],
        [56, -18, '#a855f7'],
        [84, 24, '#a855f7'],
        [156, -16, '#a855f7'],
        [-36, -110, '#a855f7'],
        [36, -114, '#a855f7'],
        [-34, -158, '#ef4444'],
        [34, -160, '#ef4444'],
        [-22, -226, '#ef4444'],
        [22, -230, '#ef4444'],
      ].map(([rx, rz, col], idx) => (
        <mesh
          key={idx}
          position={[rx as number, 0.03, rz as number]}
          rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.8, 3.3, 18]} />
          <meshBasicMaterial
            color={col as string}
            transparent
            opacity={0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* ==================================================================== */}
      {/* CONTINENTAL ROAD NETWORK (Connecting All 4 Towns & Regional Shrines) */}
      {/* ==================================================================== */}

      {/* Weathered Slate Cobblestone Town Interior Ground (Alderbrook) with Deep Carved Bump Relief */}
      <mesh position={[0, 0.02, 1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[46, 46]} />
        <meshStandardMaterial
          map={cobbleTex}
          bumpMap={cobbleBump}
          bumpScale={0.38}
          roughness={0.92}
        />
      </mesh>

      {/* Warm Ochre Dirt Roads with Wheel-Rut & Pebble Bump Relief */}
      {/* North Highway: Alderbrook North Gate -> Ashenwatch -> Volcanic Caldera */}
      <mesh position={[0, 0.025, -135]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.4, 224]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.3}
          roughness={0.95}
        />
      </mesh>

      {/* West Highway: Alderbrook West Gate -> Briargate -> Mossback Spur */}
      <mesh
        position={[-100, 0.025, 1]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        receiveShadow>
        <planeGeometry args={[6.4, 152]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.3}
          roughness={0.95}
        />
      </mesh>
      {/* West Spur north to Mossback Shrine */}
      <mesh position={[-172, 0.024, -17]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.0, 38]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.3}
          roughness={0.95}
        />
      </mesh>

      {/* East Highway: Alderbrook East Gate -> Port Mire -> Warlord Cairn Spur */}
      <mesh
        position={[100, 0.025, 1]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        receiveShadow>
        <planeGeometry args={[6.4, 154]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.3}
          roughness={0.95}
        />
      </mesh>
      {/* East Spur north to Warlord Cairn */}
      <mesh position={[174, 0.024, -19]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.0, 42]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.3}
          roughness={0.95}
        />
      </mesh>

      {/* Frontier Trail: Briargate North -> Ashenwatch West */}
      <mesh position={[-115, 0.023, -98]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 170]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.2}
          roughness={0.95}
        />
      </mesh>
      <mesh
        position={[-66, 0.023, -182]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        receiveShadow>
        <planeGeometry args={[4.4, 100]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.2}
          roughness={0.95}
        />
      </mesh>

      {/* Frontier Trail: Port Mire North -> Ashenwatch East */}
      <mesh position={[118, 0.023, -98]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 170]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.2}
          roughness={0.95}
        />
      </mesh>
      <mesh
        position={[68, 0.023, -182]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        receiveShadow>
        <planeGeometry args={[4.4, 102]} />
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBump}
          bumpScale={0.2}
          roughness={0.95}
        />
      </mesh>

      {/* ==================================================================== */}
      {/* FRONTIER TOWN 1: BRIARGATE (Verdant Wilds Ranger Outpost, [-115, 1]) */}
      {/* ==================================================================== */}
      <group position={[-115, 0, 1]}>
        {/* Woodland Packed Ochre Plaza */}
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[32, 30]} />
          <meshStandardMaterial
            map={roadTex}
            bumpMap={roadBump}
            bumpScale={0.2}
            color="#b59870"
            roughness={0.95}
          />
        </mesh>

        {/* Briar Fletching Shop (North-West of Outpost, facing South +Z) */}
        <FantasyBuilding
          position={[-7.5, 0, -8.5]}
          rotationY={Math.PI}
          width={6.0}
          height={3.2}
          depth={4.8}
          wallColor="#d9ccb3"
          roofColor="#38543c"
          trimColor="#47311f"
          signColor="#527d4a"
        />

        {/* Pinecone Camp Inn (North-East of Outpost, facing South +Z) */}
        <FantasyBuilding
          position={[7.5, 0, -8.5]}
          rotationY={Math.PI}
          width={6.2}
          height={3.4}
          depth={4.8}
          wallColor="#e0d3bc"
          roofColor="#7a4c2a"
          trimColor="#47311f"
          signColor="#b88437"
          hasChimney
        />

        {/* Ranger Archery Target Range (South-West corner) */}
        {[-11.5, -9.2].map((tx, idx) => (
          <group key={`tgt-${idx}`} position={[tx, 0, 11.2]}>
            <mesh position={[0, 0.75, 0]} castShadow>
              <cylinderGeometry args={[0.08, 0.1, 1.5, 6]} />
              <meshStandardMaterial color="#5c3a21" />
            </mesh>
            <mesh position={[0, 1.15, -0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.52, 0.52, 0.14, 10]} />
              <meshStandardMaterial color="#fef3c7" />
            </mesh>
            <mesh position={[0, 1.15, -0.13]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.04, 10]} />
              <meshStandardMaterial color="#dc2626" />
            </mesh>
          </group>
        ))}

        {/* Wooden Ranger Palisade Fence (Smoothed frictionless gate openings) */}
        <RigidBody type="fixed" colliders={false}>
          {/* South fence */}
          <CuboidCollider
            args={[16, 1.5, 0.55]}
            position={[0, 1.5, 15.5]}
            friction={0}
            restitution={0}
          />
          <mesh position={[0, 1.2, 15.5]} castShadow>
            <boxGeometry args={[32, 2.4, 0.8]} />
            <meshStandardMaterial
              map={timberTex}
              bumpMap={timberBump}
              bumpScale={0.22}
              color="#7a5b3e"
              roughness={0.95}
            />
          </mesh>
          {/* North fence segments with rounded gatepost bumpers */}
          <CuboidCollider
            args={[5.1, 1.5, 0.55]}
            position={[-10.9, 1.5, -15.5]}
            friction={0}
            restitution={0}
          />
          <CuboidCollider
            args={[5.1, 1.5, 0.55]}
            position={[10.9, 1.5, -15.5]}
            friction={0}
            restitution={0}
          />
          <CylinderCollider
            args={[1.5, 0.55]}
            position={[-5.6, 1.5, -15.5]}
            friction={0}
            restitution={0}
          />
          <CylinderCollider
            args={[1.5, 0.55]}
            position={[5.6, 1.5, -15.5]}
            friction={0}
            restitution={0}
          />
          <mesh position={[-10.5, 1.2, -15.5]} castShadow>
            <boxGeometry args={[11, 2.4, 0.8]} />
            <meshStandardMaterial color="#6b4423" roughness={0.95} />
          </mesh>
          <mesh position={[10.5, 1.2, -15.5]} castShadow>
            <boxGeometry args={[11, 2.4, 0.8]} />
            <meshStandardMaterial color="#6b4423" roughness={0.95} />
          </mesh>
          {/* West & East timber gateposts with rounded snag-free jambs */}
          {[-16.2, 16.2].map((gx, i) => (
            <React.Fragment key={`bg-gate-${i}`}>
              <CuboidCollider
                args={[0.55, 1.5, 4.8]}
                position={[gx, 1.5, -10.6]}
                friction={0}
                restitution={0}
              />
              <CuboidCollider
                args={[0.55, 1.5, 4.8]}
                position={[gx, 1.5, 10.6]}
                friction={0}
                restitution={0}
              />
              <CylinderCollider
                args={[1.5, 0.55]}
                position={[gx, 1.5, -5.5]}
                friction={0}
                restitution={0}
              />
              <CylinderCollider
                args={[1.5, 0.55]}
                position={[gx, 1.5, 5.5]}
                friction={0}
                restitution={0}
              />
              <mesh position={[gx, 1.2, -10.2]} castShadow>
                <boxGeometry args={[0.8, 2.4, 10.4]} />
                <meshStandardMaterial color="#6b4423" roughness={0.95} />
              </mesh>
              <mesh position={[gx, 1.2, 10.2]} castShadow>
                <boxGeometry args={[0.8, 2.4, 10.4]} />
                <meshStandardMaterial color="#6b4423" roughness={0.95} />
              </mesh>
              <mesh position={[gx, 2.2, -4.6]} castShadow>
                <cylinderGeometry args={[0.45, 0.5, 4.4, 6]} />
                <meshStandardMaterial color="#5c3a21" />
              </mesh>
              <mesh position={[gx, 2.2, 4.6]} castShadow>
                <cylinderGeometry args={[0.45, 0.5, 4.4, 6]} />
                <meshStandardMaterial color="#5c3a21" />
              </mesh>
            </React.Fragment>
          ))}
        </RigidBody>

        {/* Warm Outpost Lanterns */}
        <LanternPost position={[-14.2, 0, -4.4]} />
        <LanternPost position={[14.2, 0, -4.4]} />
        <LanternPost position={[0, 0, 5.2]} />
      </group>

      {/* ==================================================================== */}
      {/* FRONTIER TOWN 2: PORT MIRE (Misty Lakeside Ruin Haven, [118, 1])     */}
      {/* ==================================================================== */}
      <group position={[118, 0, 1]}>
        {/* Mossy Weathered Slate Cobblestone Plaza */}
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[32, 28]} />
          <meshStandardMaterial
            map={cobbleTex}
            bumpMap={cobbleBump}
            bumpScale={0.26}
            color="#8f9aa1"
            roughness={0.92}
          />
        </mesh>

        {/* Aged Timber Dockside Pier jutting directly into Port Mire Ocean Harbor Channel */}
        <mesh position={[2, 0.16, 17.5]} castShadow receiveShadow>
          <boxGeometry args={[6.8, 0.26, 9.8]} />
          <meshStandardMaterial
            map={timberTex}
            bumpMap={timberBump}
            bumpScale={0.22}
            color="#7d6248"
            roughness={0.93}
          />
        </mesh>
        {[-0.8, 4.8].map((px, i) => (
          <mesh key={`dock-p-${i}`} position={[px, 0.65, 20.8]} castShadow>
            <cylinderGeometry args={[0.18, 0.2, 1.3, 6]} />
            <meshStandardMaterial color="#3d2a1c" roughness={0.94} />
          </mesh>
        ))}

        {/* Mire Relic Emporium (North-West, facing South +Z) */}
        <FantasyBuilding
          position={[-7.5, 0, -8.5]}
          rotationY={Math.PI}
          width={6.0}
          height={3.5}
          depth={4.8}
          wallColor="#c9d0d6"
          roofColor="#4e3d61"
          trimColor="#39404a"
          signColor="#8a6bb3"
        />

        {/* Lantern Pier Inn (North-East, facing South +Z) */}
        <FantasyBuilding
          position={[7.5, 0, -8.5]}
          rotationY={Math.PI}
          width={6.2}
          height={3.6}
          depth={4.8}
          wallColor="#d1d6db"
          roofColor="#345669"
          trimColor="#39404a"
          signColor="#5c91ab"
          hasChimney
        />

        {/* Decorative Ruin Columns Framing Port Mire */}
        {[
          [-15.5, -13.5],
          [15.5, -13.5],
          [-15.5, 12.0],
          [15.5, 12.0],
        ].map(([cx, cz], idx) => (
          <group key={`pm-col-${idx}`} position={[cx, 0, cz]}>
            <mesh position={[0, 2.2, 0]} castShadow>
              <cylinderGeometry args={[0.55, 0.68, 4.4, 7]} />
              <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
            </mesh>
            <mesh position={[0, 4.8, 0]}>
              <octahedronGeometry args={[0.38, 0]} />
              <meshStandardMaterial
                color="#7dd3fc"
                emissive="#38bdf8"
                emissiveIntensity={1.5}
                flatShading
              />
            </mesh>
          </group>
        ))}

        {/* Glowing Dockside Lanterns */}
        <LanternPost position={[-13.5, 0, -4.4]} />
        <LanternPost position={[13.5, 0, -4.4]} />
        <LanternPost position={[-1.0, 0, 14.2]} />
        <LanternPost position={[5.0, 0, 14.2]} />
      </group>

      {/* ==================================================================== */}
      {/* FRONTIER TOWN 3: ASHENWATCH (Cinder Ridge Stone Bastion, [0, -182])  */}
      {/* ==================================================================== */}
      <group position={[0, 0, -182]}>
        {/* Fortified Dark Weathered Stone Courtyard */}
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[34, 28]} />
          <meshStandardMaterial
            map={cobbleTex}
            bumpMap={cobbleBump}
            bumpScale={0.28}
            color="#7a736d"
            roughness={0.93}
          />
        </mesh>

        {/* Cinderforge High-Tier Smithy (West side, facing East +X) */}
        <FantasyBuilding
          position={[-11.8, 0, 0]}
          rotationY={Math.PI / 2}
          width={6.2}
          height={3.6}
          depth={5.0}
          wallColor="#c2beb8"
          roofColor="#753429"
          trimColor="#302824"
          signColor="#c96b34"
          hasChimney
          hasForge
        />

        {/* Ashen Apothecary (East side, facing West -X) */}
        <FantasyBuilding
          position={[11.8, 0, 0]}
          rotationY={-Math.PI / 2}
          width={6.0}
          height={3.5}
          depth={5.0}
          wallColor="#cfc9c0"
          roofColor="#33544e"
          trimColor="#302824"
          signColor="#5694a3"
          hasChimney
        />

        {/* Fortified Low Mountain Battlements (Open N, S, E, W gateways) */}
        <RigidBody type="fixed" colliders={false}>
          {/* Corner Stone Bastion Pillars */}
          {[
            [-17.2, -14.2],
            [17.2, -14.2],
            [-17.2, 14.2],
            [17.2, 14.2],
          ].map(([bx, bz], i) => (
            <React.Fragment key={`aw-c-${i}`}>
              <CuboidCollider args={[1.6, 3.2, 1.6]} position={[bx, 3.2, bz]} />
              <mesh position={[bx, 2.7, bz]} castShadow receiveShadow>
                <boxGeometry args={[3.2, 5.4, 3.2]} />
                <meshStandardMaterial
                  map={stoneWallTex}
                  color="#57534e"
                  roughness={0.92}
                />
              </mesh>
              <mesh position={[bx, 5.8, bz]}>
                <octahedronGeometry args={[0.48, 0]} />
                <meshStandardMaterial
                  color="#fb923c"
                  emissive="#ea580c"
                  emissiveIntensity={1.8}
                  flatShading
                />
              </mesh>
            </React.Fragment>
          ))}
          {/* North & South Wall Wings (Smoothed frictionless gateways with rounded jambs) */}
          {[-10.8, 10.8].map((wx, i) => {
            const sign = wx < 0 ? -1 : 1;
            return (
            <React.Fragment key={`aw-ns-${i}`}>
              <CuboidCollider
                args={[5.3, 2.0, 0.72]}
                position={[wx + sign * 0.5, 2.0, -14.2]}
                friction={0}
                restitution={0}
              />
              <CuboidCollider
                args={[5.3, 2.0, 0.72]}
                position={[wx + sign * 0.5, 2.0, 14.2]}
                friction={0}
                restitution={0}
              />
              <CylinderCollider
                args={[2.0, 0.72]}
                position={[sign * 5.7, 2.0, -14.2]}
                friction={0}
                restitution={0}
              />
              <CylinderCollider
                args={[2.0, 0.72]}
                position={[sign * 5.7, 2.0, 14.2]}
                friction={0}
                restitution={0}
              />
              <mesh position={[wx, 1.5, -14.2]} castShadow>
                <boxGeometry args={[11.6, 3.0, 1.4]} />
                <meshStandardMaterial map={stoneWallTex} color="#57534e" roughness={0.92} />
              </mesh>
              <mesh position={[wx, 1.5, 14.2]} castShadow>
                <boxGeometry args={[11.6, 3.0, 1.4]} />
                <meshStandardMaterial map={stoneWallTex} color="#57534e" roughness={0.92} />
              </mesh>
            </React.Fragment>
            );
          })}
        </RigidBody>

        {/* Warm Ember Lanterns */}
        <LanternPost position={[-5.2, 0, -12.2]} />
        <LanternPost position={[5.2, 0, -12.2]} />
        <LanternPost position={[-5.2, 0, 12.2]} />
        <LanternPost position={[5.2, 0, 12.2]} />
      </group>

      <VillageFountain
        sunColor={sunColor}
        fogColor={fogColor}
        paused={paused}
      />

      {/* Iron Anvil Armory (North-West Quadrant — aged parchment & weathered terracotta) */}
      <FantasyBuilding
        position={[-14.5, 0, -11]}
        rotationY={Math.PI / 2}
        width={6.2}
        height={3.6}
        depth={5.2}
        wallColor="#d4cfc4"
        roofColor="#78392c"
        trimColor="#422c1d"
        signColor="#a84638"
        hasChimney
        hasForge
      />

      {/* Moonleaf Apothecary (North-East Quadrant — sage timber & mossy teal slate) */}
      <FantasyBuilding
        position={[14.5, 0, -11]}
        rotationY={-Math.PI / 2}
        width={5.8}
        height={3.5}
        depth={5.0}
        wallColor="#d6d9cc"
        roofColor="#35574a"
        trimColor="#422c1d"
        signColor="#4c8559"
      />

      {/* Guild Hall (South-West Quadrant — warm ash plaster & weathered slate-blue shingle) */}
      <FantasyBuilding
        position={[-14.5, 0, 13]}
        rotationY={Math.PI / 2}
        width={6.6}
        height={4.1}
        depth={5.4}
        wallColor="#dcd7cc"
        roofColor="#364c69"
        trimColor="#3b281c"
        signColor="#5682a6"
        hasChimney
      />

      {/* Golden Flagon Inn (South-East Quadrant — warm ochre plaster & aged cedar shingle) */}
      <FantasyBuilding
        position={[14.5, 0, 13]}
        rotationY={-Math.PI / 2}
        width={6.8}
        height={4.2}
        depth={5.6}
        wallColor="#e0d3bc"
        roofColor="#85562c"
        trimColor="#422c1d"
        signColor="#c28b36"
        hasChimney
      />

      {/* FULL PROTECTIVE TOWN WALL (North, South, East, West) WITH 3 GATES (N, E, W) */}
      <RigidBody type="fixed" colliders={false}>
        {/* ---- 4 CORNER BASTION TOWERS ---- */}
        {[
          [-24, -23],
          [24, -23],
          [-24, 25],
          [24, 25],
        ].map(([cx, cz], idx) => (
          <React.Fragment key={`corner-${idx}`}>
            <CuboidCollider args={[2.2, 4.2, 2.2]} position={[cx, 4.2, cz]} />
            <group position={[cx, 0, cz]}>
              <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
                <boxGeometry args={[4.2, 7.2, 4.2]} />
                <meshStandardMaterial
                  map={stoneWallTex}
                  bumpMap={stoneWallBump}
                  bumpScale={0.28}
                  color="#9e9c96"
                  roughness={0.93}
                />
              </mesh>
              <mesh position={[0, 7.5, 0]} castShadow>
                <boxGeometry args={[4.8, 0.7, 4.8]} />
                <meshStandardMaterial color="#4c4f52" roughness={0.9} flatShading />
              </mesh>
              <mesh position={[0, 8.7, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
                <coneGeometry args={[3.1, 2.2, 4]} />
                <meshStandardMaterial
                  map={worldTex.roofTileTex}
                  bumpMap={worldTex.roofTileBump}
                  bumpScale={0.22}
                  color="#364a63"
                  roughness={0.88}
                />
              </mesh>
            </group>
          </React.Fragment>
        ))}

        {/* ---- SOLID SOUTH WALL (z = 25, x from -24 to +24, NO EXIT) ---- */}
        <CuboidCollider
          args={[24, 3.5, 0.85]}
          position={[0, 3.5, 25]}
          friction={0}
          restitution={0}
        />
        <mesh position={[0, 1.9, 25]} castShadow receiveShadow>
          <boxGeometry args={[48, 3.8, 1.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        {[-18, -12, -6, 0, 6, 12, 18].map((mx) => (
          <mesh key={`sm-${mx}`} position={[mx, 4.15, 25]} castShadow>
            <boxGeometry args={[2.2, 0.85, 1.7]} />
            <meshStandardMaterial map={stoneWallTex} color="#cbd5e1" roughness={0.9} />
          </mesh>
        ))}

        {/* ---- NORTH WALL WITH SMOOTH ROUNDED NORTH GATE (z = -23, wide snag-free opening) ---- */}
        <CuboidCollider
          args={[9.4, 3.5, 0.85]}
          position={[-14.6, 3.5, -23]}
          friction={0}
          restitution={0}
        />
        <CuboidCollider
          args={[9.4, 3.5, 0.85]}
          position={[14.6, 3.5, -23]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[-5.1, 3.5, -23]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[5.1, 3.5, -23]}
          friction={0}
          restitution={0}
        />
        <mesh position={[-14.5, 1.9, -23]} castShadow receiveShadow>
          <boxGeometry args={[19, 3.8, 1.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        <mesh position={[14.5, 1.9, -23]} castShadow receiveShadow>
          <boxGeometry args={[19, 3.8, 1.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        {[-18, -12, 12, 18].map((mx) => (
          <mesh key={`nm-${mx}`} position={[mx, 4.15, -23]} castShadow>
            <boxGeometry args={[2.2, 0.85, 1.7]} />
            <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
          </mesh>
        ))}
        {/* North Gatehouse Towers & Arch (Weathered Slate Stone with Bump Relief) */}
        <mesh position={[-5.1, 3.2, -23]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 6.4, 2.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[5.1, 3.2, -23]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 6.4, 2.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[0, 5.5, -23]} castShadow>
          <boxGeometry args={[12.6, 1.3, 2.0]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.24}
            color="#7d7c77"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[-5.1, 3.6, -21.6]}>
          <boxGeometry args={[0.9, 2.0, 0.08]} />
          <meshStandardMaterial color="#b58335" roughness={0.88} />
        </mesh>
        <mesh position={[5.1, 3.6, -21.6]}>
          <boxGeometry args={[0.9, 2.0, 0.08]} />
          <meshStandardMaterial color="#b58335" roughness={0.88} />
        </mesh>

        {/* ---- WEST WALL WITH SMOOTH ROUNDED WEST GATE (x = -24, wide snag-free opening) ---- */}
        <CuboidCollider
          args={[0.85, 3.5, 9.4]}
          position={[-24, 3.5, -13.6]}
          friction={0}
          restitution={0}
        />
        <CuboidCollider
          args={[0.85, 3.5, 9.4]}
          position={[-24, 3.5, 15.6]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[-24, 3.5, -4.1]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[-24, 3.5, 6.1]}
          friction={0}
          restitution={0}
        />
        <mesh position={[-24, 1.9, -13.5]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 3.8, 19]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        <mesh position={[-24, 1.9, 15.5]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 3.8, 19]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        {[-17, -11, 13, 19].map((mz) => (
          <mesh key={`wm-${mz}`} position={[-24, 4.15, mz]} castShadow>
            <boxGeometry args={[1.7, 0.85, 2.2]} />
            <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
          </mesh>
        ))}
        {/* West Gatehouse Towers & Arch */}
        <mesh position={[-24, 3.2, -4.1]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 6.4, 2.2]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[-24, 3.2, 6.1]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 6.4, 2.2]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[-24, 5.5, 1.0]} castShadow>
          <boxGeometry args={[2.0, 1.3, 12.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.24}
            color="#7d7c77"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[-22.6, 3.6, -4.1]}>
          <boxGeometry args={[0.08, 2.0, 0.9]} />
          <meshStandardMaterial color="#456e3f" roughness={0.88} />
        </mesh>
        <mesh position={[-22.6, 3.6, 6.1]}>
          <boxGeometry args={[0.08, 2.0, 0.9]} />
          <meshStandardMaterial color="#456e3f" roughness={0.88} />
        </mesh>

        {/* ---- EAST WALL WITH SMOOTH ROUNDED EAST GATE (x = +24, wide snag-free opening) ---- */}
        <CuboidCollider
          args={[0.85, 3.5, 9.4]}
          position={[24, 3.5, -13.6]}
          friction={0}
          restitution={0}
        />
        <CuboidCollider
          args={[0.85, 3.5, 9.4]}
          position={[24, 3.5, 15.6]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[24, 3.5, -4.1]}
          friction={0}
          restitution={0}
        />
        <CylinderCollider
          args={[3.5, 0.85]}
          position={[24, 3.5, 6.1]}
          friction={0}
          restitution={0}
        />
        <mesh position={[24, 1.9, -13.5]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 3.8, 19]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        <mesh position={[24, 1.9, 15.5]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 3.8, 19]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            roughness={0.93}
          />
        </mesh>
        {[-17, -11, 13, 19].map((mz) => (
          <mesh key={`em-${mz}`} position={[24, 4.15, mz]} castShadow>
            <boxGeometry args={[1.7, 0.85, 2.2]} />
            <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
          </mesh>
        ))}
        {/* East Gatehouse Towers & Arch */}
        <mesh position={[24, 3.2, -4.1]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 6.4, 2.2]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[24, 3.2, 6.1]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 6.4, 2.2]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.28}
            color="#a3a098"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[24, 5.5, 1.0]} castShadow>
          <boxGeometry args={[2.0, 1.3, 12.6]} />
          <meshStandardMaterial
            map={stoneWallTex}
            bumpMap={stoneWallBump}
            bumpScale={0.24}
            color="#7d7c77"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[22.6, 3.6, -4.1]}>
          <boxGeometry args={[0.08, 2.0, 0.9]} />
          <meshStandardMaterial color="#6e538f" roughness={0.88} />
        </mesh>
        <mesh position={[22.6, 3.6, 6.1]}>
          <boxGeometry args={[0.08, 2.0, 0.9]} />
          <meshStandardMaterial color="#6e538f" roughness={0.88} />
        </mesh>
      </RigidBody>

      {/* Warm Town Lantern Posts (along crossroads & all 3 gates) */}
      {[
        [-5.8, 0, -16],
        [5.8, 0, -16],
        [-16, 0, -4.5],
        [-16, 0, 6.5],
        [16, 0, -4.5],
        [16, 0, 6.5],
        [-6.5, 0, 8.5],
        [6.5, 0, 8.5],
      ].map((pos, idx) => (
        <LanternPost key={idx} position={pos as [number, number, number]} />
      ))}

      {/* Interactive Town NPCs, Bounty Board, Signpost, Chests, Campfires, Dungeons & Citadel */}
      {TOWN_AND_WORLD_INTERACTABLES.map((def) => {
        if (def.kind === 'dungeon_entrance') {
          return (
            <DungeonEntranceArch
              key={def.id}
              def={def}
              defeated={defeatedBosses.includes(def.bossRegion ?? 0)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'boss_shrine') {
          return (
            <BossShrine
              key={def.id}
              def={def}
              defeated={defeatedBosses.includes(def.bossRegion ?? 0)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'hidden_shrine') {
          return (
            <HiddenShrineProp
              key={def.id}
              def={def}
              claimed={claimedShrines.includes(def.id)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'lore_monolith') {
          return (
            <LoreMonolithProp
              key={def.id}
              def={def}
              inspected={inspectedMonoliths.includes(def.id)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'secret_boss' && def.secretBossId) {
          return (
            <SecretBossAltarProp
              key={def.id}
              def={def}
              defeated={defeatedSecretBosses.includes(def.secretBossId)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              paused={paused}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'quest_monster' && def.questId) {
          if ((sideQuests[def.questId] ?? 0) !== 1) return null;
          return (
            <QuestMonsterProp
              key={def.id}
              def={def}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              paused={paused}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'bounty_board') {
          return (
            <BountyBoardProp
              key={def.id}
              def={def}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'signpost') {
          return (
            <CrossroadsSignpost
              key={def.id}
              def={def}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'chest') {
          return (
            <TreasureChestProp
              key={def.id}
              def={def}
              opened={openedChests.includes(def.id)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        if (def.kind === 'campfire') {
          return (
            <FieldCampfireProp
              key={def.id}
              def={def}
              used={usedCampfires.includes(def.id)}
              isNearby={nearbyId === def.id}
              showLabels={showLabels}
              onSelect={onSelectInteractable}
            />
          );
        }
        // Determine whether this town NPC has an active Side Quest step ('!' = start/turn-in, '?' = mid-step)
        let questBadge: '!' | '?' | null = null;
        for (const q of SIDE_QUESTS) {
          const st = sideQuests[q.id] ?? 0;
          if (q.giverNpcId === def.id && (st === 0 || st === 2)) {
            questBadge = '!';
            break;
          }
          if (q.targetNpcId === def.id && st === 1) {
            questBadge = '?';
            break;
          }
        }
        return (
          <NpcFigure
            key={def.id}
            def={def}
            isNearby={nearbyId === def.id}
            highlightPromotion={def.kind === 'guild_master' && canPromote}
            questBadge={questBadge}
            showLabels={showLabels}
            onSelect={onSelectInteractable}
          />
        );
      })}

      {/* Parked Overworld Vehicles (Crisp 16-bit Pixel-Art Sprites) */}
      {shipUnlocked && activeVehicle !== 'ship' && (
        <ParkedVehicleSprite
          kind="ship"
          position={shipPos}
          isNearby={nearbyId === 'vehicle_ship'}
          showLabels={showLabels}
          paused={paused}
          onBoard={() => onBoardVehicle('ship')}
        />
      )}
      {airshipUnlocked && activeVehicle !== 'airship' && (
        <ParkedVehicleSprite
          kind="airship"
          position={airshipPos}
          isNearby={nearbyId === 'vehicle_airship'}
          showLabels={showLabels}
          paused={paused}
          onBoard={() => onBoardVehicle('airship')}
        />
      )}

      {/* Staggered 3D Diorama Cliff Tiers framing bluffs, Cinder Ridge & uncharted islands */}
      <DioramaCliffTiers />

      {/* Layered Multi-Toned Pixel-Art Trees, Shrubs, Boulders, Ruins & Wildflowers */}
      <WildEnvironmentProps />
    </group>
  );
}
