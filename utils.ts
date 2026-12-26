import * as THREE from 'three';
import {
  COMBAT_COMBOS,
  ENEMY_TEMPLATES,
  FORMATION_CONFIG,
  GUILD_BOUNTIES,
  SIDE_QUESTS,
  TOWN_AND_WORLD_INTERACTABLES,
} from './constants';
import type {
  BattleEnemy,
  BattleVfxEvent,
  BossPhase2Spec,
  BountyDef,
  BountyProgress,
  ComboDef,
  ComboSetupTag,
  DungeonHazardSpec,
  DungeonOrderedPuzzleSpec,
  ElementType,
  EnemyArchetype,
  HeroClassId,
  HeroMember,
  SideQuestId,
  SkillDef,
  TurnInWaypoint,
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
  reconcileHeroStats,
  sanitizeSaveData,
  sanitizeSaveDataDetailed,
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
 * Explicitly disposes all transient BufferGeometries, Materials, InstancedMesh
 * GPU buffers, and `__transient`-tagged CanvasTextures under a Three.js subtree
 * on unmount or region/stage transitions, while preserving long-lived shared
 * sprite atlases and `__sharedPooled` geometries/materials/textures so re-mounted
 * stages render cleanly with zero WebGL leaks.
 */
export function disposeTransientObjectTree(
  root: THREE.Object3D | null | undefined,
): void {
  if (!root) return;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const transientTextures = new Set<THREE.Texture>();
  const instancedMeshes = new Set<THREE.InstancedMesh>();

  const collectTransientTex = (val: unknown) => {
    if (val instanceof THREE.Texture) {
      const tex = val as THREE.Texture;
      if (
        tex.userData?.__transient === true &&
        !tex.userData?.__sharedPooled
      ) {
        transientTextures.add(tex);
      }
    }
  };

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      instancedMeshes.add(obj);
    }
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
      if (!mat.userData?.__sharedPooled) {
        materials.add(mat);
      }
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

  instancedMeshes.forEach((inst) => {
    try {
      if (typeof inst.dispose === 'function') {
        inst.dispose();
      }
    } catch {
      // Ignore already-disposed InstancedMesh GPU instance buffers.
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

export const REGIONAL_SHRINE_LIST: ReadonlyArray<{
  region: 1 | 2 | 3;
  name: string;
  bossName: string;
}> = [
  {region: 1, name: 'Mossback Hollow', bossName: 'Mossback Colossus'},
  {region: 2, name: 'Sunken Crypt', bossName: 'Bone Warlord'},
  {region: 3, name: 'Volcanic Caldera', bossName: 'Dread Wyvern'},
] as const;

export interface EndgameProgressionState {
  regionalShrinesCleared: number;
  allRegionalShrinesCleared: boolean;
  remainingShrines: ReadonlyArray<{
    region: 1 | 2 | 3;
    name: string;
    bossName: string;
  }>;
  isPartyPromoted: boolean;
  canPromote: boolean;
  shipUnlocked: boolean;
  airshipUnlocked: boolean;
  citadelCleared: boolean;
}

/**
 * Single authoritative progression evaluator shared across App.tsx, Guild Master Vance,
 * Vehicle boarding/recall, overworld prompts, and WorldMapModal.tsx so shrine clear counts,
 * Class Promotion readiness, Sailing Ship unlock, and Guild Airship unlock never drift.
 */
export function getEndgameProgressionState(
  defeatedBosses: readonly number[],
  partyOrPromoted: ReadonlyArray<{promoted?: boolean}> | boolean,
): EndgameProgressionState {
  const defeated = Array.isArray(defeatedBosses) ? defeatedBosses : [];
  const remainingShrines = REGIONAL_SHRINE_LIST.filter(
    (s) => !defeated.includes(s.region),
  );
  const regionalShrinesCleared =
    REGIONAL_SHRINE_LIST.length - remainingShrines.length;
  const allRegionalShrinesCleared = regionalShrinesCleared >= 3;
  const isPartyPromoted =
    typeof partyOrPromoted === 'boolean'
      ? partyOrPromoted
      : partyOrPromoted.length > 0 &&
        partyOrPromoted.every((h) => Boolean(h?.promoted));
  const canPromote = allRegionalShrinesCleared && !isPartyPromoted;
  const shipUnlocked = defeated.includes(2);
  const airshipUnlocked = isPartyPromoted;
  const citadelCleared = defeated.includes(4);

  return {
    regionalShrinesCleared,
    allRegionalShrinesCleared,
    remainingShrines,
    isPartyPromoted,
    canPromote,
    shipUnlocked,
    airshipUnlocked,
    citadelCleared,
  };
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
    case 'dungeon_vault_door':
      return make('Inspect Gate');
    case 'dungeon_secret_wall':
      return make('Break Wall');
    case 'dungeon_miniboss':
    case 'dungeon_boss':
      return make('Challenge');
    case 'guild_arena':
      return make('Enter Arena');
    default:
      return make('Interact');
  }
}

// ============================================================================
// Cross-Class & Elemental Combat Combo Helpers
// ============================================================================

/** Maps an offensive elemental hit to the setup tag it leaves on surviving targets. */
export function getElementSetupTag(
  element: ElementType | undefined,
): ComboSetupTag | null {
  if (element === 'fire') return 'burn';
  if (element === 'ice') return 'chill';
  if (element === 'holy') return 'sanctified';
  if (element === 'poison') return 'venom';
  return null;
}

/** True if the enemy currently carries the given elemental setup tag (poisonTurns syncs with 'venom'). */
export function hasEnemySetupTag(
  enemy: BattleEnemy,
  tag: ComboSetupTag,
): boolean {
  if (tag === 'venom') {
    return enemy.poisonTurns > 0 || (enemy.setupTags?.venom ?? 0) > 0;
  }
  return (enemy.setupTags?.[tag] ?? 0) > 0;
}

/** Returns all currently active setup tags on a living enemy in consistent display order. */
export function getEnemyActiveSetupTags(enemy: BattleEnemy): ComboSetupTag[] {
  if (enemy.hp <= 0) return [];
  const tags: ComboSetupTag[] = [];
  if (hasEnemySetupTag(enemy, 'burn')) tags.push('burn');
  if (hasEnemySetupTag(enemy, 'chill')) tags.push('chill');
  if (hasEnemySetupTag(enemy, 'sanctified')) tags.push('sanctified');
  if (hasEnemySetupTag(enemy, 'venom')) tags.push('venom');
  return tags;
}

/** Applies or refreshes an elemental setup tag on an enemy (non-destructive to Shield/Break/Charge). */
export function applyEnemySetupTag(
  enemy: BattleEnemy,
  tag: ComboSetupTag,
  turns = 2,
): void {
  if (enemy.hp <= 0) return;
  const nextTags = {...(enemy.setupTags ?? {})};
  nextTags[tag] = Math.max(nextTags[tag] ?? 0, turns);
  enemy.setupTags = nextTags;
  if (tag === 'venom') {
    enemy.poisonTurns = Math.max(enemy.poisonTurns, turns);
  }
}

/** Records the latest offensive element & actor hero ID applied to a living enemy. */
export function recordEnemyElementApplied(
  enemy: BattleEnemy,
  element: ElementType | undefined,
  heroId: string,
): void {
  if (enemy.hp <= 0 || !element) return;
  enemy.lastElementApplied = element;
  enemy.lastElementByHeroId = heroId;
}

/**
 * Consumes a setup tag on an enemy after a combo triggers.
 * When `consumeOneTurn` is true for `'venom'` (e.g. Venom Detonation), decrements
 * poison by 1 turn instead of clearing the entire stack.
 */
export function consumeEnemySetupTag(
  enemy: BattleEnemy,
  tag: ComboSetupTag,
  consumeOneTurn = false,
): void {
  if (tag === 'venom' && consumeOneTurn) {
    const curTurns = Math.max(enemy.poisonTurns, enemy.setupTags?.venom ?? 0);
    const nextTurns = Math.max(0, curTurns - 1);
    enemy.poisonTurns = nextTurns;
    const nextTags = {...(enemy.setupTags ?? {})};
    if (nextTurns > 0) {
      nextTags.venom = nextTurns;
    } else {
      delete nextTags.venom;
    }
    enemy.setupTags = nextTags;
    return;
  }
  if (enemy.setupTags && tag in enemy.setupTags) {
    const nextTags = {...enemy.setupTags};
    delete nextTags[tag];
    enemy.setupTags = nextTags;
  }
  if (tag === 'venom') {
    enemy.poisonTurns = 0;
  }
}

/** Decrements temporary elemental setup tags at the start of each new round. */
export function tickEnemySetupTags(enemy: BattleEnemy): BattleEnemy {
  if (!enemy.setupTags) return enemy;
  const nextTags: Partial<Record<ComboSetupTag, number>> = {};
  let changed = false;
  for (const key of Object.keys(enemy.setupTags) as ComboSetupTag[]) {
    const val = enemy.setupTags[key] ?? 0;
    if (key === 'venom') {
      // Venom stays synced with poisonTurns (which ticks on enemy turn)
      if (enemy.poisonTurns > 0) {
        nextTags.venom = enemy.poisonTurns;
      } else if (val > 1) {
        nextTags.venom = val - 1;
        changed = true;
      } else {
        changed = true;
      }
      continue;
    }
    if (val > 1) {
      nextTags[key] = val - 1;
      changed = true;
    } else {
      changed = true;
    }
  }
  return changed ? {...enemy, setupTags: nextTags} : enemy;
}

/**
 * Evaluates whether an offensive skill or Fire Bomb item triggers a Cross-Class
 * or Elemental Combo against a specific living enemy.
 */
export function matchComboForTarget(
  heroClassId: HeroClassId,
  action:
    | {kind: 'skill'; skill: SkillDef}
    | {kind: 'fire_bomb'},
  enemy: BattleEnemy,
): {combo: ComboDef; consumedTag: ComboSetupTag} | null {
  if (enemy.hp <= 0) return null;
  const isFireBomb = action.kind === 'fire_bomb';
  const skill = action.kind === 'skill' ? action.skill : null;
  if (skill && skill.kind !== 'physical' && skill.kind !== 'magic') {
    return null;
  }
  const elem: ElementType | undefined = isFireBomb ? 'fire' : skill?.element;

  for (const combo of COMBAT_COMBOS) {
    if (isFireBomb && !combo.allowFireBombItem) continue;
    if (
      combo.finisherClasses &&
      !combo.finisherClasses.includes(heroClassId)
    ) {
      continue;
    }
    if (combo.finisherElements) {
      if (!elem || !combo.finisherElements.includes(elem)) continue;
    }
    if (combo.requiresBroken && enemy.brokenTurns <= 0) continue;

    if (combo.id === 'thermal_shock') {
      // Strictly opposing element pair: Burned + Ice OR Chilled + Fire
      if (elem === 'ice' && hasEnemySetupTag(enemy, 'burn')) {
        return {combo, consumedTag: 'burn'};
      }
      if (elem === 'fire' && hasEnemySetupTag(enemy, 'chill')) {
        return {combo, consumedTag: 'chill'};
      }
      continue;
    }

    const matchedTag = combo.requiredTags.find((tag) =>
      hasEnemySetupTag(enemy, tag),
    );
    if (matchedTag) {
      return {combo, consumedTag: matchedTag};
    }
  }
  return null;
}

/**
 * Checks if a skill can trigger a combo against at least one living enemy,
 * returning the highest-priority combo and all matching enemy indices.
 */
export function findSkillComboMatch(
  heroClassId: HeroClassId,
  skill: SkillDef,
  enemies: readonly BattleEnemy[],
): {combo: ComboDef; targetIndices: number[]} | null {
  if (skill.kind !== 'physical' && skill.kind !== 'magic') return null;
  let bestCombo: ComboDef | null = null;
  let bestPriority = Infinity;
  const targetIndices: number[] = [];

  for (let i = 0; i < enemies.length; i++) {
    const res = matchComboForTarget(
      heroClassId,
      {kind: 'skill', skill},
      enemies[i],
    );
    if (!res) continue;
    const prio = COMBAT_COMBOS.findIndex((c) => c.id === res.combo.id);
    if (prio < bestPriority) {
      bestPriority = prio;
      bestCombo = res.combo;
      targetIndices.length = 0;
      targetIndices.push(i);
    } else if (bestCombo && res.combo.id === bestCombo.id) {
      targetIndices.push(i);
    }
  }

  return bestCombo ? {combo: bestCombo, targetIndices} : null;
}

/**
 * Checks if an item (Ember Flask) can trigger a combo against any living enemy.
 */
export function findItemComboMatch(
  heroClassId: HeroClassId,
  itemId: string,
  enemies: readonly BattleEnemy[],
): {combo: ComboDef; targetIndices: number[]} | null {
  if (itemId !== 'fire_bomb') return null;
  let bestCombo: ComboDef | null = null;
  let bestPriority = Infinity;
  const targetIndices: number[] = [];

  for (let i = 0; i < enemies.length; i++) {
    const res = matchComboForTarget(
      heroClassId,
      {kind: 'fire_bomb'},
      enemies[i],
    );
    if (!res) continue;
    const prio = COMBAT_COMBOS.findIndex((c) => c.id === res.combo.id);
    if (prio < bestPriority) {
      bestPriority = prio;
      bestCombo = res.combo;
      targetIndices.length = 0;
      targetIndices.push(i);
    } else if (bestCombo && res.combo.id === bestCombo.id) {
      targetIndices.push(i);
    }
  }

  return bestCombo ? {combo: bestCombo, targetIndices} : null;
}

// ============================================================================
// Dungeon Ordered Switch Sequence & Telegraphed Chamber Hazard Helpers
// ============================================================================

export type DungeonHazardPhase = 'safe' | 'windup' | 'active';

/**
 * Pure deterministic phase evaluator for periodic telegraphed chamber hazards
 * (Volcanic Caldera Magma Vents & Sunken Crypt Collapsing Ancient Tiles).
 * Synchronizes 3D wind-up visuals in DungeonEnvironment.tsx with collision checks in Game.tsx.
 */
export function evaluateDungeonHazardState(
  hazard: DungeonHazardSpec,
  elapsedSec: number,
): {phase: DungeonHazardPhase; phaseProgress: number; cycleTime: number} {
  const cycle = Math.max(1.5, hazard.cycleSec);
  const raw = (elapsedSec + hazard.phaseOffset) % cycle;
  const cycleTime = raw < 0 ? raw + cycle : raw;
  const safeDur = Math.max(0.6, cycle - hazard.windupSec - hazard.activeSec);

  if (cycleTime < safeDur) {
    return {
      phase: 'safe',
      phaseProgress: cycleTime / safeDur,
      cycleTime,
    };
  }
  if (cycleTime < safeDur + hazard.windupSec) {
    return {
      phase: 'windup',
      phaseProgress: (cycleTime - safeDur) / Math.max(0.05, hazard.windupSec),
      cycleTime,
    };
  }
  return {
    phase: 'active',
    phaseProgress:
      (cycleTime - safeDur - hazard.windupSec) / Math.max(0.05, hazard.activeSec),
    cycleTime,
  };
}

/**
 * Evaluates a step onto an ordered colored-brazier dungeon switch puzzle.
 * Preserves unrelated dungeon switches while cleanly resetting only the partial
 * puzzle sequence if triggered out of order.
 */
export function evaluateOrderedSwitchStep(
  puzzle: DungeonOrderedPuzzleSpec,
  activatedSwitches: readonly string[],
  steppedSwitchId: string,
  alreadySolved: boolean,
): {
  outcome: 'already_solved' | 'already_lit' | 'step_ok' | 'completed' | 'reset';
  nextActivatedSwitches: string[];
  stepIndex: number;
  totalSteps: number;
} {
  const totalSteps = puzzle.sequence.length;
  if (alreadySolved) {
    return {
      outcome: 'already_solved',
      nextActivatedSwitches: [...activatedSwitches],
      stepIndex: totalSteps,
      totalSteps,
    };
  }
  if (activatedSwitches.includes(steppedSwitchId)) {
    const litCount = puzzle.sequence.filter((id) =>
      activatedSwitches.includes(id),
    ).length;
    return {
      outcome: 'already_lit',
      nextActivatedSwitches: [...activatedSwitches],
      stepIndex: litCount,
      totalSteps,
    };
  }

  let currentProgress = 0;
  for (let i = 0; i < totalSteps; i++) {
    if (activatedSwitches.includes(puzzle.sequence[i])) {
      currentProgress++;
    } else {
      break;
    }
  }

  if (puzzle.sequence[currentProgress] === steppedSwitchId) {
    const nextActivatedSwitches = [...activatedSwitches, steppedSwitchId];
    const nextStep = currentProgress + 1;
    return {
      outcome: nextStep >= totalSteps ? 'completed' : 'step_ok',
      nextActivatedSwitches,
      stepIndex: nextStep,
      totalSteps,
    };
  }

  // Wrong order: cleanly reset ONLY this puzzle's switches
  const seqSet = new Set(puzzle.sequence);
  return {
    outcome: 'reset',
    nextActivatedSwitches: activatedSwitches.filter((id) => !seqSet.has(id)),
    stepIndex: 0,
    totalSteps,
  };
}

// ============================================================================
// Late-Game Two-Phase Boss Transition Helpers (<= 50% HP)
// Obsidian Overlord · Glacier Sovereign · Abyssal Leviathan
// ============================================================================

/** Returns the Phase 2 configuration for a late-game boss archetype, if defined. */
export function getBossPhase2Spec(
  templateId: EnemyArchetype,
): BossPhase2Spec | null {
  return ENEMY_TEMPLATES[templateId]?.phase2 ?? null;
}

/** True when a living multi-phase boss has crossed the 50% HP threshold while still in Phase 1. */
export function shouldTriggerBossPhase2(enemy: BattleEnemy): boolean {
  if (enemy.hp <= 0 || (enemy.phase ?? 1) >= 2) return false;
  if (enemy.hp / Math.max(1, enemy.maxHp) > 0.5) return false;
  return Boolean(ENEMY_TEMPLATES[enemy.templateId]?.phase2);
}

/**
 * Transitions a late-game boss into Phase 2 at <= 50% HP:
 * - Restores & increases Max Shields (clears current stun/charge cleanly for a fresh Phase 2 tempo)
 * - Shifts elemental weaknesses & resistances
 * - Tunes Phase 2 ATK, DEF, SPD, and Signature Ultimate multiplier around a promoted 4-hero party
 *   (`isPartyPromoted === true`) with Level-4 signature skills.
 */
export function applyBossPhase2Transition(
  enemy: BattleEnemy,
  isPartyPromoted: boolean,
): BossPhase2Spec | null {
  const spec = getBossPhase2Spec(enemy.templateId);
  if (!spec || (enemy.phase ?? 1) >= 2 || enemy.hp <= 0) return null;

  // Promoted parties (with Promotion Stat Bonuses + Lv 4 skills) face full Phase 2 tuning;
  // unpromoted challengers still get a fierce Phase 2 with slightly moderated ultimate scaling.
  const atkGain = isPartyPromoted
    ? spec.atkDelta
    : Math.max(6, Math.round(spec.atkDelta * 0.85));
  const spdGain = isPartyPromoted
    ? spec.spdDelta
    : Math.max(3, spec.spdDelta - 1);
  const aoeMult = isPartyPromoted
    ? spec.aoePowerMult
    : Math.max(1.58, Number((spec.aoePowerMult - 0.1).toFixed(2)));

  enemy.phase = 2;
  enemy.phase2Title = spec.phase2Title;
  enemy.specialName = spec.ultimateName;
  enemy.specialChance = spec.specialChance;
  enemy.maxShields = spec.maxShields;
  enemy.shields = spec.maxShields;
  enemy.brokenTurns = 0;
  enemy.chargingSpecial = false;
  enemy.atk += atkGain;
  enemy.def += spec.defDelta;
  enemy.spd += spdGain;
  enemy.weaknesses = [...spec.weaknesses];
  enemy.resistances = [...spec.resistances];
  enemy.accentColor = spec.accentColor;
  enemy.phase2AuraColor = spec.auraColor;
  enemy.phase2UltimateElement = spec.ultimateElement;
  enemy.phase2AoePowerMult = aoeMult;
  enemy.phase2MpDrain = spec.aoeMpDrain ?? 0;

  return spec;
}

// ============================================================================
// Tiered & Repeatable Guild Bounty + Side-Quest Turn-In Waypoint Helpers
// ============================================================================

/**
 * Safely initializes all Tier 1, Tier 2, and Repeatable Elite bounty counters
 * from current or legacy save data so older saves & ABG1:... codes load cleanly.
 */
export function normalizeBountyProgress(
  raw?: Partial<BountyProgress> | null,
): BountyProgress {
  const src = raw ?? {};
  const repeatableProgress: Record<string, number> = {};
  if (src.repeatableProgress && typeof src.repeatableProgress === 'object') {
    for (const [k, v] of Object.entries(src.repeatableProgress)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        repeatableProgress[k] = Math.floor(v);
      }
    }
  }
  const repeatableCompletions: Record<string, number> = {};
  if (
    src.repeatableCompletions &&
    typeof src.repeatableCompletions === 'object'
  ) {
    for (const [k, v] of Object.entries(src.repeatableCompletions)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        repeatableCompletions[k] = Math.floor(v);
      }
    }
  }
  return {
    killsR1:
      typeof src.killsR1 === 'number' && Number.isFinite(src.killsR1)
        ? Math.max(0, Math.floor(src.killsR1))
        : 0,
    killsR2:
      typeof src.killsR2 === 'number' && Number.isFinite(src.killsR2)
        ? Math.max(0, Math.floor(src.killsR2))
        : 0,
    killsR3:
      typeof src.killsR3 === 'number' && Number.isFinite(src.killsR3)
        ? Math.max(0, Math.floor(src.killsR3))
        : 0,
    killsOcean:
      typeof src.killsOcean === 'number' && Number.isFinite(src.killsOcean)
        ? Math.max(0, Math.floor(src.killsOcean))
        : 0,
    chestsOpened:
      typeof src.chestsOpened === 'number' && Number.isFinite(src.chestsOpened)
        ? Math.max(0, Math.floor(src.chestsOpened))
        : 0,
    claimedIds: Array.isArray(src.claimedIds)
      ? Array.from(
          new Set(
            src.claimedIds.filter(
              (id): id is string => typeof id === 'string' && id.length > 0,
            ),
          ),
        )
      : [],
    repeatableProgress,
    repeatableCompletions,
  };
}

/** True when the player has cleared enough regional shrines to unlock this bounty. */
export function isBountyUnlocked(
  bounty: BountyDef,
  regionalShrinesCleared: number,
): boolean {
  return regionalShrinesCleared >= (bounty.minShrinesCleared ?? 0);
}

/** Returns current progress toward a Tier 1, Tier 2, or Repeatable Elite bounty. */
export function getBountyProgressCount(
  bounty: BountyDef,
  progress: BountyProgress,
  defeatedBosses: readonly number[],
): number {
  if (bounty.repeatable) {
    return progress.repeatableProgress?.[bounty.id] ?? 0;
  }
  switch (bounty.kind) {
    case 'kills_r1':
      return progress.killsR1 ?? 0;
    case 'kills_r2':
      return progress.killsR2 ?? 0;
    case 'kills_r3':
      return progress.killsR3 ?? 0;
    case 'kills_ocean':
      return progress.killsOcean ?? 0;
    case 'chests':
      return progress.chestsOpened ?? 0;
    case 'bosses':
      return defeatedBosses.filter((r) => r === 1 || r === 2).length;
    case 'bosses_all3':
      return defeatedBosses.filter((r) => r === 1 || r === 2 || r === 3).length;
    default:
      return 0;
  }
}

/** True when a bounty is unlocked, not already permanently claimed, and has reached its goal. */
export function isBountyReadyToClaim(
  bounty: BountyDef,
  progress: BountyProgress,
  defeatedBosses: readonly number[],
  regionalShrinesCleared: number,
): boolean {
  if (!isBountyUnlocked(bounty, regionalShrinesCleared)) return false;
  if (!bounty.repeatable && progress.claimedIds.includes(bounty.id)) {
    return false;
  }
  return getBountyProgressCount(bounty, progress, defeatedBosses) >= bounty.goal;
}

/** Returns total completed repeatable elite hunt claims across all repeatable contracts. */
export function getTotalRepeatableBountyCompletions(
  progress: BountyProgress,
): number {
  const rec = progress.repeatableCompletions;
  if (!rec) return 0;
  return Object.values(rec).reduce(
    (sum, n) => sum + (typeof n === 'number' && Number.isFinite(n) ? n : 0),
    0,
  );
}

/**
 * Computes active turn-in destination waypoints for:
 *  1. Pinned Guild Bounty when ready to claim -> nearest Bounty Board (Alderbrook or Briargate)
 *  2. Active Side Quests at `step === 2` (Ready to Turn In) -> quest giver NPC
 */
export function getTurnInWaypoints(opts: {
  pinnedBountyId: string | null;
  bountyProgress: BountyProgress;
  defeatedBosses: readonly number[];
  sideQuests: Record<SideQuestId, number>;
  playerPos: {x: number; z: number};
}): TurnInWaypoint[] {
  const waypoints: TurnInWaypoint[] = [];
  const regionalShrinesCleared = [1, 2, 3].filter((r) =>
    opts.defeatedBosses.includes(r),
  ).length;

  // 1. Ready Pinned Bounty -> Nearest Guild Bounty Board
  if (opts.pinnedBountyId) {
    const pinned = GUILD_BOUNTIES.find((b) => b.id === opts.pinnedBountyId);
    if (
      pinned &&
      isBountyReadyToClaim(
        pinned,
        opts.bountyProgress,
        opts.defeatedBosses,
        regionalShrinesCleared,
      )
    ) {
      const boards = TOWN_AND_WORLD_INTERACTABLES.filter(
        (d) => d.kind === 'bounty_board',
      );
      if (boards.length > 0) {
        const nearestBoard = [...boards].sort((a, b) => {
          const da = Math.hypot(
            a.position[0] - opts.playerPos.x,
            a.position[2] - opts.playerPos.z,
          );
          const db = Math.hypot(
            b.position[0] - opts.playerPos.x,
            b.position[2] - opts.playerPos.z,
          );
          return da - db;
        })[0];
        waypoints.push({
          id: `turnin-bounty-${pinned.id}`,
          kind: 'bounty',
          title: pinned.title,
          targetName: nearestBoard.name,
          shortLabel: 'Claim Bounty',
          position: [nearestBoard.position[0], nearestBoard.position[2]],
        });
      }
    }
  }

  // 2. Active Side Quests in Turn-In State (step === 2) -> Quest Giver NPC
  for (const q of SIDE_QUESTS) {
    if ((opts.sideQuests[q.id] ?? 0) !== 2) continue;
    const npc = TOWN_AND_WORLD_INTERACTABLES.find(
      (d) => d.id === q.giverNpcId,
    );
    if (!npc) continue;
    waypoints.push({
      id: `turnin-quest-${q.id}`,
      kind: 'side_quest',
      title: q.title,
      targetName: npc.name,
      shortLabel: `Turn In: ${npc.name}`,
      position: [npc.position[0], npc.position[2]],
    });
  }

  return waypoints;
}

// ============================================================================
// Turn-Based Combat Resolution Timing & Turn-Order Safety Helpers
// ============================================================================

/**
 * Computes the bounded expected duration (in ms) for a battle `'RESOLVING'` phase
 * given the active VFX (including Lv.4 ultimate cut-ins and hit-stop) and 1x/2x
 * battle speed. Clamped strictly so no malformed or oversized VFX timing can stall.
 */
export function computeBattleResolutionDurationMs(
  vfx: BattleVfxEvent | null | undefined,
  battleSpeed: 1 | 2,
): number {
  const baseMs = battleSpeed === 2 ? 410 : 760;
  const rawHitStop = vfx?.hitStopMs ?? 0;
  const hitStopMs =
    typeof rawHitStop === 'number' && Number.isFinite(rawHitStop)
      ? Math.max(0, Math.min(260, rawHitStop))
      : 0;
  const rawCutIn = vfx?.isUltimate ? (vfx.cutInDurationMs ?? 0) : 0;
  const cutInLeadMs =
    typeof rawCutIn === 'number' && Number.isFinite(rawCutIn) && rawCutIn > 0
      ? Math.round(Math.min(1100, rawCutIn) * 0.82)
      : 0;
  const maxDurationMs = battleSpeed === 2 ? 1350 : 2100;
  return Math.min(maxDurationMs, baseMs + hitStopMs + cutInLeadMs);
}

/**
 * Computes the defensive watchdog ceiling (in ms) after which any still-stuck
 * `'RESOLVING'` phase is forcibly advanced to prevent indefinite combat soft-locks.
 */
export function computeBattleResolutionWatchdogMs(
  vfx: BattleVfxEvent | null | undefined,
  battleSpeed: 1 | 2,
): number {
  const expected = computeBattleResolutionDurationMs(vfx, battleSpeed);
  return expected + (battleSpeed === 2 ? 750 : 950);
}

/**
 * Safely prunes newly defeated enemies (hp <= 0) from upcoming turn-order slots
 * while keeping `turnCursor` anchored on the currently acting combatant. Handles
 * multi-enemy AoE kills (e.g., Meteor Storm), partial kills, full wipes, and
 * out-of-range cursors without ever returning an invalid index.
 */
export function pruneDefeatedFromTurnOrder(
  turnOrder: ReadonlyArray<{side: 'hero' | 'enemy'; id: string}>,
  turnCursor: number,
  enemies: ReadonlyArray<BattleEnemy>,
): {turnOrder: Array<{side: 'hero' | 'enemy'; id: string}>; turnCursor: number} {
  if (!Array.isArray(turnOrder) || turnOrder.length === 0) {
    return {turnOrder: [], turnCursor: 0};
  }
  const safeCursor = Math.max(0, Math.min(turnCursor, turnOrder.length - 1));
  const livingEnemyIds = new Set(
    enemies.filter((e) => e.hp > 0).map((e) => e.uid),
  );
  const nextOrder: Array<{side: 'hero' | 'enemy'; id: string}> = [];
  let nextCursor = 0;

  for (let i = 0; i < turnOrder.length; i++) {
    const entry = turnOrder[i];
    const keep =
      i === safeCursor ||
      entry.side === 'hero' ||
      livingEnemyIds.has(entry.id);
    if (keep) {
      if (i === safeCursor) {
        nextCursor = nextOrder.length;
      }
      nextOrder.push(entry);
    }
  }

  return {
    turnOrder: nextOrder.length > 0 ? nextOrder : [...turnOrder],
    turnCursor: Math.min(nextCursor, Math.max(0, nextOrder.length - 1)),
  };
}

// ============================================================================
// Front/Back Row Formation & Skill Shield-Break Preview Helpers
// ============================================================================

/** Returns 'front' for party slots 0–1 and 'back' for slots 2–3. */
export function getHeroFormationRow(slotIndex: number): 'front' | 'back' {
  return slotIndex <= FORMATION_CONFIG.frontRowMaxSlot ? 'front' : 'back';
}

/**
 * Picks a living hero target index using Front/Back row weights so Front Row
 * heroes (slotIndex 0–1) draw slightly more single-target enemy pressure.
 */
export function pickWeightedEnemyTargetIndex(
  party: ReadonlyArray<HeroMember>,
  livingIndices: readonly number[],
): number {
  if (livingIndices.length <= 0) return 0;
  if (livingIndices.length === 1) return livingIndices[0];
  let totalWeight = 0;
  const weights: number[] = [];
  for (let i = 0; i < livingIndices.length; i++) {
    const hero = party[livingIndices[i]];
    const w =
      hero && getHeroFormationRow(hero.slotIndex) === 'front'
        ? FORMATION_CONFIG.frontRowTargetWeight
        : FORMATION_CONFIG.backRowTargetWeight;
    weights.push(w);
    totalWeight += w;
  }
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < livingIndices.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return livingIndices[i];
  }
  return livingIndices[livingIndices.length - 1];
}

/**
 * Evaluates how many Shields an offensive skill will crack on a living enemy
 * (1 for standard matching weakness, 2 for Lv.4+ signature ultimate).
 */
export function getSkillShieldBreakPreview(
  skill: SkillDef | null | undefined,
  enemy: BattleEnemy,
): {cracks: number; willBreak: boolean; matchesWeakness: boolean} {
  if (
    !skill ||
    enemy.hp <= 0 ||
    (skill.kind !== 'physical' && skill.kind !== 'magic') ||
    !skill.element
  ) {
    return {cracks: 0, willBreak: false, matchesWeakness: false};
  }
  const matchesWeakness = enemy.weaknesses.includes(skill.element);
  if (!matchesWeakness || enemy.brokenTurns > 0 || enemy.shields <= 0) {
    return {cracks: 0, willBreak: false, matchesWeakness};
  }
  const isUltimate = (skill.unlockLevel ?? 1) >= 4;
  const rawCracks = isUltimate ? 2 : 1;
  const cracks = Math.min(enemy.shields, rawCracks);
  return {
    cracks,
    willBreak: enemy.shields <= rawCracks,
    matchesWeakness: true,
  };
}

// ============================================================================
// Roaming Overworld Elites, Abyssal Crystals & Shifting-Weakness Helpers
// ============================================================================

/**
 * Deterministic zero-GC patrol position evaluator for visible roaming overworld
 * elite mini-bosses (keeps WorldEnvironment rendering & PartyExplorerRig aggro synced).
 */
export function getPatrolWaypointPos(
  waypoints: ReadonlyArray<[number, number]>,
  speed: number,
  timeSec: number,
  out: {x: number; z: number; vx: number; vz: number},
): void {
  if (!waypoints || waypoints.length < 2) {
    out.x = waypoints?.[0]?.[0] ?? 0;
    out.z = waypoints?.[0]?.[1] ?? 0;
    out.vx = 0;
    out.vz = 0;
    return;
  }
  const n = waypoints.length;
  let totalLen = 0;
  for (let i = 0; i < n; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % n];
    totalLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  if (totalLen <= 0.001) {
    out.x = waypoints[0][0];
    out.z = waypoints[0][1];
    out.vx = 0;
    out.vz = 0;
    return;
  }
  let dist = (Math.max(0, timeSec) * speed) % totalLen;
  for (let i = 0; i < n; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz);
    if (dist <= segLen || i === n - 1) {
      const t = segLen > 0.001 ? dist / segLen : 0;
      out.x = a[0] + dx * t;
      out.z = a[1] + dz * t;
      out.vx = segLen > 0.001 ? (dx / segLen) * speed : 0;
      out.vz = segLen > 0.001 ? (dz / segLen) * speed : 0;
      return;
    }
    dist -= segLen;
  }
}

/** True if at least one summoned floating Abyssal Crystal is still alive in battle. */
export function hasLivingAbyssalCrystals(
  enemies: ReadonlyArray<BattleEnemy>,
): boolean {
  return enemies.some((e) => e.templateId === 'abyssal_crystal' && e.hp > 0);
}

/** Rotates a superboss's elemental affinities after it recovers from BROKEN. */
export function rotateBossWeaknesses(
  enemy: BattleEnemy,
): {label: string; weaknesses: ElementType[]; resistances: ElementType[]} | null {
  const table = ENEMY_TEMPLATES[enemy.templateId]?.shiftingWeaknesses;
  if (!table || table.length < 2) return null;
  const nextIdx = ((enemy.weaknessShiftIdx ?? 0) + 1) % table.length;
  const spec = table[nextIdx];
  enemy.weaknessShiftIdx = nextIdx;
  enemy.weaknesses = [...spec.weaknesses];
  enemy.resistances = [...spec.resistances];
  enemy.absorbs = spec.absorbs ? [...spec.absorbs] : [];
  return {
    label: spec.label,
    weaknesses: [...spec.weaknesses],
    resistances: [...spec.resistances],
  };
}
// ============================================================================
