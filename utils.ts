import * as THREE from 'three';
import type {
  FinalBossGateInput,
  FinalBossGateStatus,
  ShrineBossGateEntry,
} from './types';

export {
  BackgroundMusic,
  createSeamlessLoopBuffer,
  scanAudioBoundaries,
  type AudioBoundaries,
  type BackgroundMusicProps,
  type SeamlessLoopResult,
} from './utils/BackgroundMusic';
export {
  MenuOverlay,
  Overlay,
  clamp,
  createFixedStepper,
  drawAsset,
  drawBackground,
  formatTime,
  gameAudio,
  prepareCanvas,
  shuffle,
  useAssets,
  useAutoFocus,
  useInput,
  useIsMobile,
  useModalDialog,
  useOverlayFocusNavigation,
  usePageVisibility,
  type Entity,
  type GamePhase,
  type GameState,
  type InputAction,
  type InputSnapshot,
  type MenuOverlayProps,
  type MusicTrack,
  type OverlayProps,
  type OverlayTone,
  type PointerState,
  type Position,
  type SpriteConfig,
} from './utils/helper';
export {
  getPlaygroundBootState,
  getPlaygroundLocale,
  syncDocumentLocaleDirection,
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
  type BaseGameState,
  type BooleanConfigEntry,
  type ColorConfigEntry,
  type ConfigEntry,
  type ConfigValues,
  type GameConfig,
  type HostPlaygroundBootState,
  type NumberConfigEntry,
  type PlaygroundBootState,
  type PlaygroundResumeState,
  type SelectConfigEntry,
  type UsePlaygroundResumeOptions,
  type Vector2ConfigEntry,
} from './utils/usePlayground';

export {
  clearSaveMultiTier,
  decodeSaveCode,
  encodeSaveCode,
  hydrateSaveAndProbeStorage,
  probeLocalStorage,
  readSaveSync,
  sanitizeSaveData,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  writeSaveMultiTier,
  type SaveReadResult,
  type SaveWriteResult,
  type StorageBackend,
  type StorageHealth,
} from './saveStorage';

/** Converts degrees to radians. */
export function degToRad(deg: number): number {
  return deg * (Math.PI / 180);
}

/** Converts radians to degrees. */
export function radToDeg(rad: number): number {
  return rad * (180 / Math.PI);
}

/** Random float in [min, max). */
export function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Random integer in [min, max] (inclusive). */
export function randomInt(min: number, max: number): number {
  return Math.floor(randomRange(min, max + 1));
}

/**
 * Seeded pseudo-random number generator (Mulberry32).
 * Produces deterministic sequences — useful for procedural generation
 * that must be identical across clients / runs.
 *
 * Usage:
 *   const rng = createSeededRandom(12345);
 *   const val = rng(); // 0..1, deterministic
 */
export function createSeededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Rapier-safe type conversions
// ============================================================================
// Rapier (WASM) expects plain {x,y,z} / {x,y,z,w} objects. Passing Three.js
// class instances (THREE.Vector3, THREE.Quaternion) directly causes:
//   "recursive use of an object detected which would lead to unsafe aliasing in rust"
// Always use these helpers (or inline object literals) when calling Rapier APIs
// such as setTranslation, setRotation, setLinvel, applyImpulse, etc.
// ============================================================================

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

function finite(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/**
 * Converts any {x,y,z} object (including THREE.Vector3) to a plain,
 * NaN/Infinity-safe Rapier object literal. Use when calling
 * body.setTranslation(), body.setLinvel(), body.applyImpulse(), etc.
 *
 * Usage:
 *   body.setTranslation(toVec3(mesh.position), true);
 *   body.setLinvel(toVec3(velocity), true);
 */
export function toVec3(v: Vec3): Vec3 {
  return {
    x: finite(v.x),
    y: finite(v.y),
    z: finite(v.z),
  };
}

/**
 * Converts any {x,y,z,w} object (including THREE.Quaternion) to a plain,
 * NaN/Infinity-safe Rapier object literal, falling back to the identity
 * quaternion {x: 0, y: 0, z: 0, w: 1} when any component is non-finite or
 * the length is near zero. Use when calling body.setRotation(),
 * body.setNextKinematicRotation(), etc.
 *
 * Usage:
 *   body.setRotation(toQuat(mesh.quaternion), true);
 *
 *   // From Euler angles:
 *   const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
 *   body.setRotation(toQuat(q), true);
 */
export function toQuat(q: Quat): Quat {
  const {x, y, z, w} = q;
  const lenSq = x * x + y * y + z * z + w * w;
  if (!Number.isFinite(lenSq) || lenSq <= 1e-12) {
    return {x: 0, y: 0, z: 0, w: 1};
  }
  const len = Math.sqrt(lenSq);
  return {
    x: x / len,
    y: y / len,
    z: z / len,
    w: w / len,
  };
}

/**
 * Returns false if the RigidBody ref is null, removed from the physics world
 * (avoiding "Invalid RigidBody reference" WASM panics from stale refs after
 * unmount), or belongs to a freed physics world.
 */
export function isBodyAlive(
  body: {isValid(): boolean} | null | undefined,
): boolean {
  try {
    return Boolean(body?.isValid());
  } catch {
    return false;
  }
}

/** Hit result returned by `castProjectileRay`. */
export interface ProjectileRayHit {
  toi: number;
  timeOfImpact: number;
  point: Vec3;
  collider: unknown;
}

interface RapierRayHitLike {
  toi?: number;
  timeOfImpact?: number;
  collider?: unknown;
}

interface RapierWorldLike {
  castRay(
    ray: unknown,
    maxToi: number,
    solid: boolean,
    filterFlags?: number,
    filterGroups?: number,
    filterExcludeCollider?: unknown,
    filterExcludeRigidBody?: unknown,
    filterPredicate?: (collider: unknown) => boolean,
  ): RapierRayHitLike | null;
}

/**
 * Casts a swept continuous-collision ray for fast 3D/FPS projectiles while
 * excluding the shooter's own RigidBody (and offsetting the ray origin slightly
 * forward when no `shooterBody` is provided) so projectiles never self-collide
 * at `toi = 0` or tunnel through thin targets.
 *
 * Accepts either `(world, origin, dir, maxToi, shooterBody?, minSelfClearance?)`
 * or `(world, rapier, origin, dir, maxToi, shooterBody?, minSelfClearance?)`,
 * and normalizes Rapier's `toi` / `timeOfImpact` fields across Rapier versions.
 */
export function castProjectileRay(
  world: RapierWorldLike | null | undefined,
  originOrRapier:
    | Vec3
    | {Ray?: new (origin: Vec3, dir: Vec3) => unknown}
    | null
    | undefined,
  dirOrOrigin: Vec3,
  maxToiOrDir: number | Vec3,
  shooterBodyOrMaxToi?: {isValid?(): boolean} | number | null,
  minSelfClearanceOrShooterBody?: number | {isValid?(): boolean} | null,
  maybeMinSelfClearance = 0.6,
): ProjectileRayHit | null {
  if (!world || !originOrRapier) return null;
  const hasRapierArg = typeof (originOrRapier as Vec3).x !== 'number';
  const rapierCtor = hasRapierArg
    ? (originOrRapier as {Ray?: new (origin: Vec3, dir: Vec3) => unknown}).Ray
    : undefined;
  const origin = hasRapierArg ? dirOrOrigin : (originOrRapier as Vec3);
  const dir = hasRapierArg ? (maxToiOrDir as Vec3) : dirOrOrigin;
  const maxToi = hasRapierArg
    ? (shooterBodyOrMaxToi as number)
    : (maxToiOrDir as number);
  const shooterBody = hasRapierArg
    ? (minSelfClearanceOrShooterBody as
        | {isValid?(): boolean}
        | null
        | undefined)
    : (shooterBodyOrMaxToi as {isValid?(): boolean} | null | undefined);
  const minSelfClearance = hasRapierArg
    ? maybeMinSelfClearance
    : typeof minSelfClearanceOrShooterBody === 'number'
      ? minSelfClearanceOrShooterBody
      : 0.6;

  if (!origin || !dir) return null;
  const safeMaxToi = finite(maxToi);
  if (safeMaxToi <= 0) return null;
  const dx = finite(dir.x);
  const dy = finite(dir.y);
  const dz = finite(dir.z);
  const dirLen = Math.hypot(dx, dy, dz);
  if (dirLen <= 1e-8) return null;
  const nx = dx / dirLen;
  const ny = dy / dirLen;
  const nz = dz / dirLen;
  const validShooter =
    shooterBody &&
    (typeof shooterBody.isValid !== 'function' ||
      isBodyAlive(shooterBody as {isValid(): boolean}))
      ? shooterBody
      : undefined;
  const offset = validShooter ? 0 : Math.max(0, finite(minSelfClearance));
  const start = {
    x: finite(origin.x) + nx * offset,
    y: finite(origin.y) + ny * offset,
    z: finite(origin.z) + nz * offset,
  };
  const rayDir = {x: nx, y: ny, z: nz};
  try {
    const ray = rapierCtor
      ? new rapierCtor(start, rayDir)
      : {origin: start, dir: rayDir};
    const hit = world.castRay(
      ray,
      safeMaxToi,
      true,
      undefined,
      undefined,
      undefined,
      validShooter,
    );
    const rawToi =
      hit && typeof hit.toi === 'number' ? hit.toi : hit?.timeOfImpact;
    if (typeof rawToi !== 'number' || !Number.isFinite(rawToi) || rawToi < 0) {
      return null;
    }
    const resolvedToi = rawToi + offset;
    return {
      toi: resolvedToi,
      timeOfImpact: resolvedToi,
      point: {
        x: start.x + nx * rawToi,
        y: start.y + ny * rawToi,
        z: start.z + nz * rawToi,
      },
      collider: hit?.collider,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// Memory GC Safe Temporary Variables
// ============================================================================
// Exporting pre-allocated memory structures so you do not instantiate objects
// inside useFrame. Import these to do Math locally.

/** Memory GC safe temporary Vector3 for local calculations in useFrame. */
export const tempVec3 = new THREE.Vector3();

/** Secondary memory GC safe temporary Vector3 for local calculations. */
export const tempVec3B = new THREE.Vector3();

/** Memory GC safe temporary Quaternion for local calculations. */
export const tempQuat = new THREE.Quaternion();

/** Memory GC safe temporary Matrix4 for local calculations. */
export const tempMatrix = new THREE.Matrix4();

/** Memory GC safe temporary Euler angles for local calculations. */
export const tempEuler = new THREE.Euler();

// ============================================================================
// Three.js WebGL Resource Disposal & Strict NearestFilter Enforcement Helpers
// ============================================================================

const MATERIAL_TEX_KEYS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'lightMap',
] as const;

function enforceNearestOnTexture(tex: THREE.Texture | null | undefined): void {
  if (!tex) return;
  if (tex.userData?.__allowLinear) return;
  let changed = false;
  if (tex.magFilter !== THREE.NearestFilter) {
    tex.magFilter = THREE.NearestFilter;
    changed = true;
  }
  if (tex.minFilter !== THREE.NearestFilter) {
    tex.minFilter = THREE.NearestFilter;
    changed = true;
  }
  if (tex.generateMipmaps) {
    tex.generateMipmaps = false;
    changed = true;
  }
  if (tex.anisotropy !== 1) {
    tex.anisotropy = 1;
    changed = true;
  }
  if (changed) {
    tex.needsUpdate = true;
  }
}

/**
 * Traverses a Three.js scene graph and re-enforces strict NearestFilter, zero
 * mipmaps, and anisotropy = 1 on every pixel-art texture (including ShaderMaterial
 * texture uniforms), skipping intentionally feathered gradient textures marked
 * with `userData.__allowLinear = true`.
 */
export function enforceNearestFilterOnScene(
  root: THREE.Object3D | null | undefined,
): void {
  if (!root) return;
  const visitedTextures = new Set<THREE.Texture>();

  const checkTex = (val: unknown) => {
    if (val instanceof THREE.Texture) {
      const tex = val as THREE.Texture;
      if (!visitedTextures.has(tex)) {
        visitedTextures.add(tex);
        enforceNearestOnTexture(tex);
      }
    }
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const matOrArr = mesh.material;
    if (!matOrArr) return;
    const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as unknown as Record<string, unknown>;
      if (!m) continue;
      for (let k = 0; k < MATERIAL_TEX_KEYS.length; k++) {
        checkTex(m[MATERIAL_TEX_KEYS[k]]);
      }
      if (m.uniforms && typeof m.uniforms === 'object') {
        const uniforms = m.uniforms as Record<string, {value?: unknown}>;
        for (const key of Object.keys(uniforms)) {
          checkTex(uniforms[key]?.value);
        }
      }
    }
  });
}

/**
 * Explicitly disposes all transient BufferGeometries, Materials, and
 * `__transient`-tagged CanvasTextures under a Three.js subtree on unmount or
 * region/stage transitions, while preserving long-lived shared sprite atlases
 * and `__sharedPooled` geometries so re-mounted stages render cleanly.
 */
export function disposeTransientObjectTree(
  root: THREE.Object3D | null | undefined,
): void {
  if (!root) return;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const transientTextures = new Set<THREE.Texture>();

  const collectTransientTex = (val: unknown) => {
    if (val instanceof THREE.Texture) {
      const tex = val as THREE.Texture;
      if (tex.userData?.__transient === true) {
        transientTextures.add(tex);
      }
    }
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (
      mesh.geometry instanceof THREE.BufferGeometry &&
      !mesh.geometry.userData?.__sharedPooled
    ) {
      geometries.add(mesh.geometry);
    }
    const matOrArr = mesh.material;
    if (!matOrArr) return;
    const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat) continue;
      materials.add(mat);
      const rec = mat as unknown as Record<string, unknown>;
      for (let k = 0; k < MATERIAL_TEX_KEYS.length; k++) {
        collectTransientTex(rec[MATERIAL_TEX_KEYS[k]]);
      }
      if (rec.uniforms && typeof rec.uniforms === 'object') {
        const uniforms = rec.uniforms as Record<string, {value?: unknown}>;
        for (const key of Object.keys(uniforms)) {
          collectTransientTex(uniforms[key]?.value);
        }
      }
    }
  });

  transientTextures.forEach((tex) => {
    try {
      tex.dispose();
    } catch {
      // Ignore already-disposed textures.
    }
  });
  materials.forEach((mat) => {
    try {
      mat.dispose();
    } catch {
      // Ignore already-disposed materials.
    }
  });
  geometries.forEach((geo) => {
    try {
      geo.dispose();
    } catch {
      // Ignore already-disposed geometries.
    }
  });
}

// ============================================================================
// Progression, Danger Meter Grace Period & Dark Citadel Endgame Gating Helpers
// ============================================================================

export const ENCOUNTER_GRACE_SEC = {
  battleWin: 3.2,
  battleFlee: 3.5,
  campfireRest: 3.8,
  campfireArrive: 2.0,
  fastTravel: 3.2,
  innReturn: 3.5,
  dungeonExit: 2.8,
} as const;

export interface DangerResetRequest {
  token: number;
  graceSec: number;
}

/**
 * Smooth quadratic RPG level-up XP threshold curve preventing early over-leveling
 * before Shrine 2 (Sunken Crypt):
 *   Lv 1->2: 75 XP · Lv 2->3: 158 XP · Lv 3->4: 297 XP
 *   Lv 4->5: 492 XP · Lv 5->6: 743 XP · Lv 6->7: 1050 XP
 */
export function getXpToNextLevel(level: number): number {
  const safeLvl = Math.max(1, Math.floor(level));
  const step = safeLvl - 1;
  return Math.round(75 + step * 55 + step * step * 28);
}

export const REGIONAL_SHRINE_BOSSES: readonly ShrineBossGateEntry[] = [
  {
    region: 1,
    bossName: 'Mossback Colossus',
    shrineName: 'Mossback Hollow',
    directionHint: 'West · Verdant Wilds',
  },
  {
    region: 2,
    bossName: 'Bone Warlord',
    shrineName: 'Sunken Crypt',
    directionHint: 'East · Whispering Ruins',
  },
  {
    region: 3,
    bossName: 'Dread Wyvern',
    shrineName: 'Volcanic Caldera',
    directionHint: 'North · Cinder Ridge',
  },
] as const;

export type DarkCitadelGateStatus = FinalBossGateStatus;

/**
 * Authoritative Final Boss Gate validator shared across exploration, 3D gate
 * visuals/colliders, Realm Map, save/load hydration, and boss interaction.
 * Requires BOTH:
 *   1. All 3 Regional Shrine Bosses defeated (regions 1, 2, and 3)
 *   2. Class Promotion completed for all active party heroes
 */
export function checkFinalBossGate(
  state: FinalBossGateInput,
): FinalBossGateStatus {
  const defeated = Array.isArray(state.defeatedBosses)
    ? state.defeatedBosses
    : [];
  const remainingBosses = REGIONAL_SHRINE_BOSSES.filter(
    (entry) => !defeated.includes(entry.region),
  );
  const totalShrines = REGIONAL_SHRINE_BOSSES.length;
  const clearedShrinesCount = totalShrines - remainingBosses.length;
  const allShrinesCleared = remainingBosses.length === 0;

  // Verify Class Promotion consistently from the active hero roster when provided,
  // falling back to the persisted partyPromoted flag only when no roster is passed.
  const hasRoster = Array.isArray(state.party) && state.party.length > 0;
  const classPromotionCompleted = hasRoster
    ? state.party!.every((hero) => Boolean(hero?.promoted))
    : Boolean(state.partyPromoted);

  const needsPromotion = !classPromotionCompleted;
  const unlocked = allShrinesCleared && classPromotionCompleted;

  const missingNames = remainingBosses
    .map((b) => `${b.bossName} (${b.shrineName})`)
    .join(', ');

  const requirements: readonly [
    FinalBossGateStatus['requirements'][0],
    FinalBossGateStatus['requirements'][1],
  ] = [
    {
      id: 'shrines',
      label: 'All 3 Regional Shrines Cleared',
      met: allShrinesCleared,
      statusTag: allShrinesCleared ? 'COMPLETE' : `${clearedShrinesCount}/3`,
      detail: allShrinesCleared
        ? 'Mossback Hollow, Sunken Crypt & Volcanic Caldera conquered.'
        : `Missing: ${missingNames}`,
    },
    {
      id: 'promotion',
      label: 'Guild Class Promotion Completed',
      met: classPromotionCompleted,
      statusTag: classPromotionCompleted ? 'COMPLETE' : 'MISSING',
      detail: classPromotionCompleted
        ? 'All 4 heroes promoted by Guild Master Vance.'
        : 'Promote your party with Guild Master Vance in Alderbrook.',
    },
  ];

  if (unlocked) {
    return {
      unlocked: true,
      allShrinesCleared: true,
      classPromotionCompleted: true,
      clearedShrinesCount,
      totalShrines,
      remainingBosses: [],
      needsPromotion: false,
      requirements,
      headline: 'FINAL BOSS GATE UNSEALED',
      summaryText:
        'Both seals shattered! Fly over the northern ridge or enter the Dark Citadel Gate to face the Obsidian Overlord.',
      dialogueLines: [
        'Both Ancient Seals have shattered — All 3 Regional Shrines Cleared and Guild Class Promotion Completed!',
        'The Dark Citadel Gate stands open. Confront the Obsidian Overlord atop the northern plateau!',
      ],
    };
  }

  const shrinesLine = allShrinesCleared
    ? '✓ Requirement 1 (All 3 Regional Shrines): COMPLETE (3/3 Cleared)'
    : `✗ Requirement 1 (All 3 Regional Shrines): ${clearedShrinesCount}/3 — Remaining: ${missingNames}`;
  const promoLine = classPromotionCompleted
    ? '✓ Requirement 2 (Class Promotion): COMPLETE (Promoted Guild)'
    : '✗ Requirement 2 (Class Promotion): MISSING — Visit Guild Master Vance in Alderbrook Guild Hall';

  const headline = !allShrinesCleared
    ? 'FINAL BOSS GATE SEALED'
    : 'CLASS PROMOTION REQUIRED';

  const summaryText = !allShrinesCleared
    ? `Gate Locked — Shrines ${clearedShrinesCount}/3 (${missingNames}) · Class Promotion: ${classPromotionCompleted ? 'Complete' : 'Missing'}.`
    : 'Gate Locked — All 3 Shrines Cleared (3/3), but Class Promotion is still missing! Visit Guild Master Vance in Alderbrook.';

  return {
    unlocked: false,
    allShrinesCleared,
    classPromotionCompleted,
    clearedShrinesCount,
    totalShrines,
    remainingBosses,
    needsPromotion,
    requirements,
    headline,
    summaryText,
    dialogueLines: [
      `Twin obsidian seals bar the Dark Citadel!\n${shrinesLine}\n${promoLine}`,
      allShrinesCleared
        ? 'Return to Guild Master Vance at Alderbrook Guild Hall to complete Class Promotion, unlock the Guild Airship, and shatter the final seal!'
        : 'Conquer all three regional Shrine Bosses, then complete Class Promotion with Guild Master Vance in Alderbrook to unseal the Final Boss Gate!',
    ],
  };
}

/**
 * Backward-compatible wrapper around `checkFinalBossGate`.
 */
export function getDarkCitadelGateStatus(
  defeatedBosses: readonly number[],
  isPartyPromoted: boolean,
): DarkCitadelGateStatus {
  return checkFinalBossGate({
    defeatedBosses,
    partyPromoted: isPartyPromoted,
  });
}

/**
 * True when the player in the overworld approaches the northern Dark Citadel
 * mountain pass, Obsidian Seal Gate, or Citadel plateau (clear of Volcanic Caldera entrance at z = -248).
 */
export function isApproachingDarkCitadel(x: number, z: number): boolean {
  return x >= -76 && x <= 76 && z <= -255 && z >= -362;
}

/**
 * Formats a compact, consistent context interaction prompt above in-range 3D
 * interactables (e.g., "[Space] Talk", "[Space] Open Chest", "[Space] Enter Armory"),
 * automatically adapting to "Tap Act" on touch / mobile devices.
 */
export function getInteractContextPrompt(
  def: {
    id?: string;
    kind: string;
    name?: string;
    shopId?: string;
    warpLabel?: string;
  },
  opts: {
    isTouch: boolean;
    opened?: boolean;
    used?: boolean;
    defeated?: boolean;
    claimed?: boolean;
    inspected?: boolean;
    activated?: boolean;
    canPromote?: boolean;
  },
): {keyTag: string; action: string; full: string; doneTag?: string} {
  const keyTag = opts.isTouch ? 'Tap Act' : '[Space]';
  const make = (action: string, doneTag?: string) => ({
    keyTag,
    action,
    full: doneTag ? doneTag : `${keyTag} ${action}`,
    doneTag,
  });

  switch (def.kind) {
    case 'armory':
      if (
        def.shopId === 'briargate_fletcher' ||
        def.shopId === 'portmire_relics'
      ) {
        return make('Enter Shop');
      }
      return make('Enter Armory');
    case 'apothecary':
      return make('Enter Apothecary');
    case 'inn':
      return make('Enter Inn');
    case 'bounty_board':
      return make('Check Board');
    case 'guild_master':
      return make(opts.canPromote ? 'Promote Guild' : 'Talk');
    case 'npc':
      return make('Talk');
    case 'signpost':
      return make('Read Sign');
    case 'chest':
      return opts.opened ? make('Looted', 'Looted') : make('Open Chest');
    case 'campfire':
      return opts.used ? make('Rested', 'Rested') : make('Rest & Save');
    case 'dungeon_entrance':
      return make('Enter Dungeon');
    case 'final_boss_gate':
      return opts.activated ? make('Enter Citadel') : make('Inspect Gate');
    case 'boss_shrine':
      return opts.defeated ? make('Cleared', 'Cleared') : make('Challenge');
    case 'hidden_shrine':
      return opts.claimed ? make('Blessed', 'Blessed') : make('Claim Shrine');
    case 'lore_monolith':
      return make(opts.inspected ? 'Read Lore' : 'Inspect Lore');
    case 'secret_boss':
      return opts.defeated ? make('Vanquished', 'Vanquished') : make('Challenge');
    case 'quest_monster':
      return make('Engage Hunt');
    case 'board_ship':
      return make('Board Ship');
    case 'board_airship':
      return make('Board Airship');
    case 'dungeon_exit':
      return make('Exit Dungeon');
    case 'dungeon_portal':
      return make('Warp Out');
    case 'dungeon_switch':
      return opts.activated ? make('Activated', 'Activated') : make('Activate');
    case 'dungeon_warp':
      return make('Warp');
    case 'dungeon_spring':
      return opts.used ? make('Depleted', 'Depleted') : make('Restore HP/MP');
    case 'dungeon_door':
    case 'dungeon_wing_door':
      return make('Inspect Gate');
    case 'dungeon_secret_wall':
      return make('Break Wall');
    case 'dungeon_miniboss':
    case 'dungeon_boss':
      return make('Challenge');
    default:
      return make('Interact');
  }
}
// ============================================================================
