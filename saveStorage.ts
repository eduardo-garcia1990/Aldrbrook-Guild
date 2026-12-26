// tslint:disable
/* eslint-disable */
import {
  APOTHECARY_ITEMS,
  ARMORY_GEAR,
  COMBAT_COMBOS,
  DEFAULT_HERO_NAMES,
  ENEMY_TEMPLATES,
  getConfig,
  GUILD_BOUNTIES,
  HERO_CLASSES,
  SETTLEMENTS,
  SKIN_PALETTE,
  TOTAL_LEVELS,
  TOWN_AND_WORLD_INTERACTABLES,
} from './constants';
import {DUNGEONS, getBossSealProgress, getSafeDungeonSpawn} from './dungeons';
import type {
  BossRushRecord,
  BountyProgress,
  ComboId,
  DungeonId,
  GearDef,
  GearLoadoutPreset,
  HeroClassId,
  HeroMember,
  LocalSaveData,
  PlayerMapPos,
  SaveAudioSettings,
  SaveDecodeResult,
  SaveMigrationSummary,
  SecretBossId,
  SettlementId,
  SideQuestId,
  TutorialTipsState,
  UiAccessibilitySettings,
  VehicleId,
  WorldRegionId,
} from './types';
import {
  canAirshipLand,
  canSailAt,
  CITADEL_MOUNTAIN_OUTER,
  DEFAULT_AIRSHIP_POS,
  DEFAULT_SHIP_POS,
  findNearestDryPoint,
  findNearestSafeDungeonPoint,
  getOverworldRegion,
  inRect,
  SKYCREST_MOUNTAIN_OUTER,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from './worldTerrain';

// ============================================================================
// VERSIONED SAVE STORAGE ENGINE
// Primary: window.localStorage ('alderbrook_guild_save_v1')
// Persistent Fallback: IndexedDB ('alderbrook_guild_db' / 'saves')
// Same-Tab Reload Fallback: sessionStorage & window.name (sandboxed iframes)
// Guaranteed Manual Backup: UTF-8 Base64 Save Code ('ABG1:...')
// ============================================================================

export const SAVE_STORAGE_KEY = 'alderbrook_guild_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

const IDB_NAME = 'alderbrook_guild_db';
const IDB_STORE = 'saves';
const IDB_VERSION = 1;
const WINDOW_NAME_PREFIX = '__ALDERBROOK_GUILD_SAVE_V1__:';
const SAVE_CODE_PREFIX = 'ABG1:';
const MAX_SAVE_CODE_CHARS = 262144; // 256 KiB hard safety ceiling

export type StorageBackend =
  | 'localStorage'
  | 'indexedDB'
  | 'sessionStorage'
  | 'windowName'
  | 'memory';

export interface StorageHealth {
  localStorageAvailable: boolean;
  indexedDbAvailable: boolean;
  sessionStorageAvailable: boolean;
  activeBackend: StorageBackend;
  isEphemeral: boolean;
  warningMessage: string | null;
}

export interface SaveReadResult {
  data: LocalSaveData | null;
  source: StorageBackend | null;
  migration?: SaveMigrationSummary;
}

export interface SaveWriteResult {
  ok: boolean;
  backend: StorageBackend;
  isEphemeral: boolean;
  data: LocalSaveData;
  json: string;
}

const VALID_CLASSES = new Set<HeroClassId>([
  'fighter',
  'mage',
  'cleric',
  'rogue',
  'paladin',
  'ranger',
]);

const VALID_REGIONS = new Set<WorldRegionId>([
  'town',
  'briargate',
  'port_mire',
  'ashenwatch',
  'pirate_cove',
  'wilds',
  'sunscorched_wastes',
  'ruins',
  'ridge',
  'citadel',
  'ocean',
  'frostpeak_isle',
  'sunken_atoll',
  'lighthouse_isle',
  'corsair_shoal',
  'skypass_shrine',
  'mossback_hollow',
  'sunken_crypt',
  'volcanic_caldera',
  'sunken_lighthouse',
]);

const VALID_VEHICLES = new Set<VehicleId>(['none', 'ship', 'airship']);
const VALID_SECRET_BOSSES = new Set<SecretBossId>([
  'secret_boss_frost',
  'secret_boss_atoll',
]);
const VALID_COMBO_IDS = new Set<ComboId>(COMBAT_COMBOS.map((c) => c.id));

const VALID_SETTLEMENTS = new Set<string>(SETTLEMENTS.map((s) => s.id));
const VALID_ITEM_IDS = new Set<string>(APOTHECARY_ITEMS.map((it) => it.id));
const GEAR_BY_ID = new Map<string, GearDef>(ARMORY_GEAR.map((g) => [g.id, g]));
const BOUNTY_IDS = new Set<string>(GUILD_BOUNTIES.map((b) => b.id));
const REPEATABLE_BOUNTY_IDS = new Set<string>(
  GUILD_BOUNTIES.filter((b) => b.repeatable).map((b) => b.id),
);
const HIDDEN_SHRINES_BY_ID = new Map(
  TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'hidden_shrine' && d.shrineReward,
  ).map((d) => [d.id, d.shrineReward!]),
);

const DEFAULT_INVENTORY: Record<string, number> = {
  potion: 3,
  elixir: 2,
  feather: 1,
  fire_bomb: 1,
};

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeNum(
  v: unknown,
  fallback: number,
  min = -Infinity,
  max = Infinity,
): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function safeInt(
  v: unknown,
  fallback: number,
  min = 0,
  max = 999999999,
): number {
  return Math.floor(safeNum(v, fallback, min, max));
}

function safeStr(v: unknown, fallback: string, maxLen = 80): string {
  if (typeof v !== 'string') return fallback;
  const trimmed = v.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function safeNullableStr(v: unknown, maxLen = 64): string | null {
  if (typeof v !== 'string' || v.trim().length === 0) return null;
  return v.trim().slice(0, maxLen);
}

function safeStringArray(v: unknown, maxItems = 256): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < v.length && out.length < maxItems; i++) {
    const item = v[i];
    if (
      typeof item === 'string' &&
      item.length > 0 &&
      item.length <= 64 &&
      !seen.has(item)
    ) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function safeCountRecord(
  v: unknown,
  fallback: Record<string, number> = {},
  allowedKeys?: {has(key: string): boolean},
): Record<string, number> {
  if (!isPlainRecord(v)) return {...fallback};
  const out: Record<string, number> = {};
  for (const [k, rawVal] of Object.entries(v)) {
    if (typeof k !== 'string' || k.length === 0 || k.length > 64) continue;
    if (allowedKeys && !allowedKeys.has(k)) continue;
    if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0) {
      out[k] = Math.floor(rawVal);
    }
  }
  return out;
}

function safeTuple2(
  v: unknown,
  fallback: [number, number],
): [number, number] {
  if (
    Array.isArray(v) &&
    v.length >= 2 &&
    typeof v[0] === 'number' &&
    Number.isFinite(v[0]) &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[1])
  ) {
    return [v[0], v[1]];
  }
  return [fallback[0], fallback[1]];
}

function computeXpThreshold(level: number): number {
  const safeLvl = Math.max(1, Math.floor(level));
  const step = safeLvl - 1;
  return Math.round(75 + step * 55 + step * step * 28);
}

function computeClaimedShrineBonuses(claimedShrines: readonly string[]): {
  hp: number;
  mp: number;
  atk: number;
  def: number;
  mag: number;
} {
  let hp = 0;
  let mp = 0;
  let atk = 0;
  let def = 0;
  let mag = 0;
  for (const id of claimedShrines) {
    const reward = HIDDEN_SHRINES_BY_ID.get(id);
    if (!reward) continue;
    hp += reward.hpBonus ?? 0;
    mp += reward.mpBonus ?? 0;
    atk += reward.atkBonus ?? 0;
    def += reward.defBonus ?? 0;
    mag += reward.magBonus ?? 0;
  }
  return {hp, mp, atk, def, mag};
}

function resolveEquippedGearId(
  rawId: unknown,
  expectedSlot: 'weapon' | 'armor' | 'accessory',
  isPromoted: boolean,
  gearStash: Record<string, number>,
): {id: string | null; gear: GearDef | null; adjusted: boolean} {
  const id = safeNullableStr(rawId, 64);
  if (!id) return {id: null, gear: null, adjusted: false};
  const gear = GEAR_BY_ID.get(id);
  if (!gear) {
    // Unknown or removed legacy gear ID -> unequip safely
    return {id: null, gear: null, adjusted: true};
  }
  if (gear.slot !== expectedSlot) {
    // Gear in wrong slot -> move safely into stash rather than deleting
    gearStash[gear.id] = (gearStash[gear.id] ?? 0) + 1;
    return {id: null, gear: null, adjusted: true};
  }
  if (gear.promotedOnly && !isPromoted) {
    // Promoted-only weapon on an unpromoted hero -> preserve in stash until promoted
    gearStash[gear.id] = (gearStash[gear.id] ?? 0) + 1;
    return {id: null, gear: null, adjusted: true};
  }
  return {id: gear.id, gear, adjusted: false};
}

/**
 * Reconciles a hero's stats (maxHp, maxMp, atk, def, mag, spd, xpToNext, hp, mp)
 * against current class curves, promotion bonuses, permanent hidden-shrine blessings,
 * and equipped gear bonuses so loading older saves after balance updates always yields
 * accurate max stats and cleanly clamped HP/MP.
 */
export function reconcileHeroStats(
  rawHero: HeroMember,
  opts: {
    claimedShrines?: readonly string[];
    forcePromoted?: boolean;
    gearStash?: Record<string, number>;
  } = {},
): {hero: HeroMember; adjusted: boolean} {
  const classId: HeroClassId = VALID_CLASSES.has(rawHero.classId)
    ? rawHero.classId
    : 'fighter';
  const def = HERO_CLASSES[classId];
  const level = safeInt(rawHero.level, 1, 1, 99);
  const promoted = Boolean(opts.forcePromoted ?? rawHero.promoted);
  const lvlBonus = Math.max(0, level - 1);
  const hpMult = getConfig('partyHpMultiplier');
  const shrineBonus = computeClaimedShrineBonuses(opts.claimedShrines ?? []);
  const stashRef = opts.gearStash ?? {};

  const wpn = resolveEquippedGearId(
    rawHero.weaponId,
    'weapon',
    promoted,
    stashRef,
  );
  const arm = resolveEquippedGearId(
    rawHero.armorId,
    'armor',
    promoted,
    stashRef,
  );
  const acc = resolveEquippedGearId(
    rawHero.accessoryId,
    'accessory',
    promoted,
    stashRef,
  );

  const gearHp =
    (wpn.gear?.hpBonus ?? 0) +
    (arm.gear?.hpBonus ?? 0) +
    (acc.gear?.hpBonus ?? 0);
  const gearMp =
    (wpn.gear?.mpBonus ?? 0) +
    (arm.gear?.mpBonus ?? 0) +
    (acc.gear?.mpBonus ?? 0);

  const baseMaxHp =
    Math.round(def.baseHp * hpMult) +
    lvlBonus * Math.round(def.growthHp * hpMult) +
    (promoted ? Math.round(def.promotionBonus.hp * hpMult) : 0);
  const recalcMaxHp = Math.max(10, baseMaxHp + shrineBonus.hp + gearHp);

  const baseMaxMp =
    def.baseMp +
    lvlBonus * def.growthMp +
    (promoted ? def.promotionBonus.mp : 0);
  const recalcMaxMp = Math.max(5, baseMaxMp + shrineBonus.mp + gearMp);

  const recalcAtk = Math.max(
    1,
    def.baseAtk +
      lvlBonus * def.growthAtk +
      (promoted ? def.promotionBonus.atk : 0) +
      shrineBonus.atk,
  );
  const recalcDef = Math.max(
    1,
    def.baseDef +
      lvlBonus * def.growthDef +
      (promoted ? def.promotionBonus.def : 0) +
      shrineBonus.def,
  );
  const recalcMag = Math.max(
    1,
    def.baseMag +
      lvlBonus * def.growthMag +
      (promoted ? def.promotionBonus.mag : 0) +
      shrineBonus.mag,
  );
  const recalcSpd = Math.max(
    1,
    def.baseSpd +
      lvlBonus * def.growthSpd +
      (promoted ? def.promotionBonus.spd : 0),
  );

  const rawMaxHp =
    typeof rawHero.maxHp === 'number' &&
    Number.isFinite(rawHero.maxHp) &&
    rawHero.maxHp > 0
      ? Math.floor(rawHero.maxHp)
      : recalcMaxHp;
  const rawHp =
    typeof rawHero.hp === 'number' && Number.isFinite(rawHero.hp)
      ? Math.floor(rawHero.hp)
      : recalcMaxHp;

  let clampedHp: number;
  if (rawHp <= 0) {
    clampedHp = 0;
  } else if (rawHp >= rawMaxHp) {
    clampedHp = recalcMaxHp;
  } else {
    clampedHp = Math.min(recalcMaxHp, Math.max(1, rawHp));
  }

  const rawMaxMp =
    typeof rawHero.maxMp === 'number' &&
    Number.isFinite(rawHero.maxMp) &&
    rawHero.maxMp > 0
      ? Math.floor(rawHero.maxMp)
      : recalcMaxMp;
  const rawMp =
    typeof rawHero.mp === 'number' && Number.isFinite(rawHero.mp)
      ? Math.floor(rawHero.mp)
      : recalcMaxMp;

  let clampedMp: number;
  if (rawMp >= rawMaxMp) {
    clampedMp = recalcMaxMp;
  } else {
    clampedMp = Math.min(recalcMaxMp, Math.max(0, rawMp));
  }

  const xpToNext = computeXpThreshold(level);
  const clampedXp = Math.min(
    Math.max(0, safeInt(rawHero.xp, 0, 0, 9999999)),
    Math.max(0, xpToNext - 1),
  );

  const adjusted =
    wpn.adjusted ||
    arm.adjusted ||
    acc.adjusted ||
    recalcMaxHp !== rawHero.maxHp ||
    recalcMaxMp !== rawHero.maxMp ||
    clampedHp !== rawHero.hp ||
    clampedMp !== rawHero.mp ||
    recalcAtk !== rawHero.atk ||
    recalcDef !== rawHero.def ||
    recalcMag !== rawHero.mag ||
    recalcSpd !== rawHero.spd ||
    xpToNext !== rawHero.xpToNext ||
    clampedXp !== rawHero.xp ||
    promoted !== Boolean(rawHero.promoted);

  return {
    adjusted,
    hero: {
      ...rawHero,
      classId,
      promoted,
      level,
      xp: clampedXp,
      xpToNext,
      hp: clampedHp,
      maxHp: recalcMaxHp,
      mp: clampedMp,
      maxMp: recalcMaxMp,
      atk: recalcAtk,
      def: recalcDef,
      mag: recalcMag,
      spd: recalcSpd,
      weaponId: wpn.id,
      armorId: arm.id,
      accessoryId: acc.id,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    },
  };
}

function sanitizeHeroRaw(raw: unknown, idx: number): HeroMember | null {
  if (!isPlainRecord(raw)) return null;
  // Require at least one recognizable hero field so random JSON objects aren't accepted
  const hasHeroIdentity =
    typeof raw.classId === 'string' ||
    typeof raw.name === 'string' ||
    typeof raw.level === 'number' ||
    typeof raw.id === 'string';
  if (!hasHeroIdentity) return null;

  const rawClass = raw.classId;
  const classId: HeroClassId =
    typeof rawClass === 'string' && VALID_CLASSES.has(rawClass as HeroClassId)
      ? (rawClass as HeroClassId)
      : 'fighter';
  const def = HERO_CLASSES[classId];
  const level = safeInt(raw.level, 1, 1, 99);
  const maxHp = safeInt(raw.maxHp, def.baseHp, 10, 99999);
  const maxMp = safeInt(raw.maxMp, def.baseMp, 5, 9999);
  const xpToNext = computeXpThreshold(level);

  return {
    id: safeStr(raw.id, `hero-${idx}`, 32),
    slotIndex: idx,
    name: safeStr(raw.name, DEFAULT_HERO_NAMES[classId][idx % 4], 20),
    classId,
    promoted: Boolean(raw.promoted),
    skinColor: safeStr(
      raw.skinColor,
      SKIN_PALETTE[idx % SKIN_PALETTE.length],
      24,
    ),
    tunicColor: safeStr(raw.tunicColor, def.defaultTunic, 24),
    pantsColor: safeStr(raw.pantsColor, def.defaultPants, 24),
    level,
    xp: safeInt(raw.xp, 0, 0, 9999999),
    xpToNext: safeInt(raw.xpToNext, xpToNext, 1, 9999999),
    hp: safeInt(raw.hp, maxHp, 0, 99999),
    maxHp,
    mp: safeInt(raw.mp, maxMp, 0, 9999),
    maxMp,
    atk: safeInt(raw.atk, def.baseAtk, 1, 9999),
    def: safeInt(raw.def, def.baseDef, 1, 9999),
    mag: safeInt(raw.mag, def.baseMag, 1, 9999),
    spd: safeInt(raw.spd, def.baseSpd, 1, 9999),
    weaponId: safeNullableStr(raw.weaponId, 64),
    armorId: safeNullableStr(raw.armorId, 64),
    accessoryId: safeNullableStr(raw.accessoryId, 64),
    defending: false,
    atkBuffTurns: 0,
    defBuffTurns: 0,
  };
}

function clampWorldCoord(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(max, Math.max(min, v));
}

function isWithinSafeAirspace(x: number, z: number): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    x >= WORLD_MIN_X + 8 &&
    x <= WORLD_MAX_X - 8 &&
    z >= WORLD_MIN_Z + 8 &&
    z <= WORLD_MAX_Z - 8
  );
}

/**
 * Detailed validator, migrator, and stat/vehicle reconciler for save payloads
 * from localStorage, IndexedDB, sessionStorage, window.name, or ABG1:... Save Codes.
 * Guarantees safe defaults for any missing/legacy fields, exact stat/HP/MP
 * reconciliation after balance updates, and safe vehicle/position recovery.
 */
export function sanitizeSaveDataDetailed(raw: unknown): SaveDecodeResult {
  if (!isPlainRecord(raw)) {
    return {
      data: null,
      error: 'Save data must be a valid Alderbrook Guild JSON object.',
    };
  }

  const notes: string[] = [];
  let migrated = false;

  // Version check: accept missing/legacy (v0) or v1; reject incompatible future versions cleanly
  if (raw.version !== undefined) {
    if (typeof raw.version !== 'number' || !Number.isFinite(raw.version)) {
      return {
        data: null,
        error: 'Save data has an invalid schema version field.',
      };
    }
    if (raw.version > SAVE_SCHEMA_VERSION) {
      return {
        data: null,
        error: `Save Code uses schema v${Math.floor(raw.version)}, which is newer than this game version (v${SAVE_SCHEMA_VERSION}).`,
      };
    }
    if (raw.version < SAVE_SCHEMA_VERSION) {
      migrated = true;
      notes.push(`Migrated legacy schema v${Math.floor(raw.version)} to v${SAVE_SCHEMA_VERSION}.`);
    }
  } else {
    migrated = true;
    notes.push('Migrated pre-versioned legacy save payload.');
  }

  if (!Array.isArray(raw.party) || raw.party.length !== 4) {
    return {
      data: null,
      error: 'Save Code is incomplete or missing a valid 4-hero party.',
    };
  }

  const rawParty: HeroMember[] = [];
  for (let i = 0; i < 4; i++) {
    const h = sanitizeHeroRaw(raw.party[i], i);
    if (!h) {
      return {
        data: null,
        error: `Save Code hero slot #${i + 1} is malformed or unreadable.`,
      };
    }
    rawParty.push(h);
  }

  // Bosses & progression flags (needed before reconciling hero promotion & vehicles)
  const defeatedBosses: number[] = [];
  if (Array.isArray(raw.defeatedBosses)) {
    const seenBoss = new Set<number>();
    for (const b of raw.defeatedBosses) {
      if (typeof b === 'number' && Number.isFinite(b)) {
        const n = Math.floor(b);
        if (n >= 1 && n <= 4 && !seenBoss.has(n)) {
          seenBoss.add(n);
          defeatedBosses.push(n);
        }
      }
    }
  }

  // Keep party-wide Class Promotion strictly consistent across all 4 heroes when loading
  // older or partially-migrated saves where `partyPromoted` or any hero was promoted.
  const anyHeroPromoted = rawParty.some((h) => Boolean(h.promoted));
  const partyPromoted = Boolean(raw.partyPromoted) || anyHeroPromoted;
  if (
    partyPromoted &&
    (!rawParty.every((h) => Boolean(h.promoted)) || !raw.partyPromoted)
  ) {
    migrated = true;
    notes.push('Synchronized party-wide Class Promotion flags.');
  }

  const claimedShrines = safeStringArray(raw.claimedShrines).filter((id) =>
    HIDDEN_SHRINES_BY_ID.has(id),
  );
  const gearStash = safeCountRecord(raw.gearStash, {}, GEAR_BY_ID);
  const inventory = safeCountRecord(
    raw.inventory,
    DEFAULT_INVENTORY,
    VALID_ITEM_IDS,
  );

  // Reconcile all 4 heroes' stats (base + level growth + promotion + shrines + equipped gear)
  // and clamp HP/MP strictly to recalculated maxHp/maxMp.
  let reconciledHeroStats = false;
  const party: HeroMember[] = rawParty.map((h, idx) => {
    const res = reconcileHeroStats(h, {
      claimedShrines,
      forcePromoted: partyPromoted,
      gearStash,
    });
    if (res.adjusted) reconciledHeroStats = true;
    return {...res.hero, slotIndex: idx};
  });

  // Never load into a soft-locked all-KO party
  if (party.every((h) => h.hp <= 0)) {
    party[0].hp = Math.max(1, Math.round(party[0].maxHp * 0.25));
    reconciledHeroStats = true;
    notes.push('Revived party leader from 0 HP state.');
  }
  if (reconciledHeroStats) {
    notes.push('Reconciled hero stats & clamped HP/MP to current balance curves.');
  }

  // Dungeon progress arrays & cross-field consistency guards
  const unlockedDungeonDoors = safeStringArray(raw.unlockedDungeonDoors);
  const activatedDungeonSwitches = safeStringArray(
    raw.activatedDungeonSwitches,
  );
  const solvedDungeonVaults = safeStringArray(raw.solvedDungeonVaults);
  const openedSecretWalls = safeStringArray(raw.openedSecretWalls);
  const usedDungeonSprings = safeStringArray(raw.usedDungeonSprings);
  const defeatedMiniBosses = safeStringArray(raw.defeatedMiniBosses);

  for (const dDef of Object.values(DUNGEONS)) {
    // Reconcile ordered switch puzzle <-> solvedDungeonVaults bidirectionally
    if (dDef.orderedPuzzle) {
      const seq = dDef.orderedPuzzle.sequence;
      const vId = dDef.orderedPuzzle.vaultId;
      const allSeqLit = seq.every((id) =>
        activatedDungeonSwitches.includes(id),
      );
      if (allSeqLit && !solvedDungeonVaults.includes(vId)) {
        solvedDungeonVaults.push(vId);
        migrated = true;
      } else if (solvedDungeonVaults.includes(vId)) {
        for (const swId of seq) {
          if (!activatedDungeonSwitches.includes(swId)) {
            activatedDungeonSwitches.push(swId);
          }
        }
      }
    }
    // If dungeon boss was already defeated or seals are complete, keep boss door unlocked
    const seals = getBossSealProgress(
      dDef,
      activatedDungeonSwitches,
      defeatedMiniBosses,
      unlockedDungeonDoors,
    );
    if (
      (defeatedBosses.includes(dDef.region) || seals.isOpen) &&
      !unlockedDungeonDoors.includes(dDef.id)
    ) {
      unlockedDungeonDoors.push(dDef.id);
    }
  }

  // Active dungeon, vehicles, player position & region reconciliation
  const activeDungeon: DungeonId | null =
    typeof raw.activeDungeon === 'string' && raw.activeDungeon in DUNGEONS
      ? (raw.activeDungeon as DungeonId)
      : null;

  const shipUnlocked = defeatedBosses.includes(2);
  const airshipUnlocked = partyPromoted;

  let activeVehicle: VehicleId =
    typeof raw.activeVehicle === 'string' &&
    VALID_VEHICLES.has(raw.activeVehicle as VehicleId)
      ? (raw.activeVehicle as VehicleId)
      : 'none';

  let reconciledVehicles = false;
  let reconciledPosition = false;

  if (activeDungeon && activeVehicle !== 'none') {
    activeVehicle = 'none';
    reconciledVehicles = true;
  }
  if (activeVehicle === 'ship' && !shipUnlocked) {
    activeVehicle = 'none';
    reconciledVehicles = true;
  }
  if (activeVehicle === 'airship' && !airshipUnlocked) {
    activeVehicle = 'none';
    reconciledVehicles = true;
  }

  const rawPos = isPlainRecord(raw.playerPos) ? raw.playerPos : {};
  let px = safeNum(rawPos.x, 0, WORLD_MIN_X, WORLD_MAX_X);
  let pz = safeNum(rawPos.z, 9.5, WORLD_MIN_Z, WORLD_MAX_Z);
  const protY = safeNum(rawPos.rotY, 0, -100, 100);

  // Reconcile Ship parked/sailing position
  let shipPos = safeTuple2(raw.shipPos, DEFAULT_SHIP_POS);
  if (!shipUnlocked || !canSailAt(shipPos[0], shipPos[1])) {
    if (
      raw.shipPos !== undefined &&
      (shipPos[0] !== DEFAULT_SHIP_POS[0] || shipPos[1] !== DEFAULT_SHIP_POS[1])
    ) {
      reconciledVehicles = true;
    }
    shipPos = [DEFAULT_SHIP_POS[0], DEFAULT_SHIP_POS[1]];
  }

  // Reconcile Airship parked/flying position
  let airshipPos = safeTuple2(raw.airshipPos, DEFAULT_AIRSHIP_POS);
  if (!airshipUnlocked) {
    if (
      raw.airshipPos !== undefined &&
      (airshipPos[0] !== DEFAULT_AIRSHIP_POS[0] ||
        airshipPos[1] !== DEFAULT_AIRSHIP_POS[1])
    ) {
      reconciledVehicles = true;
    }
    airshipPos = [DEFAULT_AIRSHIP_POS[0], DEFAULT_AIRSHIP_POS[1]];
  } else if (activeVehicle === 'airship') {
    if (!isWithinSafeAirspace(airshipPos[0], airshipPos[1])) {
      airshipPos = [DEFAULT_AIRSHIP_POS[0], DEFAULT_AIRSHIP_POS[1]];
      reconciledVehicles = true;
    }
  } else {
    // Parked Airship must sit on a landable grass tile (or Alderbrook North Gate mooring)
    const validParkedAirship =
      isWithinSafeAirspace(airshipPos[0], airshipPos[1]) &&
      (canAirshipLand(airshipPos[0], airshipPos[1]) ||
        Math.hypot(
          airshipPos[0] - DEFAULT_AIRSHIP_POS[0],
          airshipPos[1] - DEFAULT_AIRSHIP_POS[1],
        ) <= 6.5);
    if (!validParkedAirship) {
      // If the player is standing on an Airship-only plateau, keep the Airship parked on that plateau's grass pad
      if (!activeDungeon && inRect(px, pz, CITADEL_MOUNTAIN_OUTER)) {
        airshipPos = [0, -290];
      } else if (!activeDungeon && inRect(px, pz, SKYCREST_MOUNTAIN_OUTER)) {
        airshipPos = [-168, -214];
      } else {
        airshipPos = [DEFAULT_AIRSHIP_POS[0], DEFAULT_AIRSHIP_POS[1]];
      }
      reconciledVehicles = true;
    }
  }

  // Reconcile player position safely against active dungeon, vehicle, or overworld dry terrain
  if (activeDungeon) {
    const dDef = DUNGEONS[activeDungeon];
    const [sx, sz] = getSafeDungeonSpawn(dDef, px, pz);
    const [safeDx, safeDz] = findNearestSafeDungeonPoint(sx, sz, {
      dungeonId: activeDungeon,
      activatedSwitches: activatedDungeonSwitches,
      unlockedDoors: unlockedDungeonDoors,
      solvedVaults: solvedDungeonVaults,
      defeatedMiniBosses,
      openedSecretWalls,
    });
    if (Math.hypot(safeDx - px, safeDz - pz) > 0.05) {
      reconciledPosition = true;
    }
    px = safeDx;
    pz = safeDz;
  } else if (activeVehicle === 'ship') {
    if (!canSailAt(px, pz)) {
      px = shipPos[0];
      pz = shipPos[1];
      reconciledPosition = true;
    } else {
      shipPos = [px, pz];
    }
  } else if (activeVehicle === 'airship') {
    const cx = clampWorldCoord(px, WORLD_MIN_X + 10, WORLD_MAX_X - 10);
    const cz = clampWorldCoord(pz, WORLD_MIN_Z + 10, WORLD_MAX_Z - 10);
    if (cx !== px || cz !== pz) reconciledPosition = true;
    px = cx;
    pz = cz;
    airshipPos = [px, pz];
  } else {
    const [dryX, dryZ] = findNearestDryPoint(px, pz);
    if (Math.hypot(dryX - px, dryZ - pz) > 0.05) {
      reconciledPosition = true;
    }
    px = dryX;
    pz = dryZ;
  }

  const playerPos: PlayerMapPos = {x: px, z: pz, rotY: protY};

  // Reconcile overworldReturnPos when inside a dungeon
  let overworldReturnPos: [number, number] | null = null;
  if (
    Array.isArray(raw.overworldReturnPos) &&
    raw.overworldReturnPos.length >= 2 &&
    typeof raw.overworldReturnPos[0] === 'number' &&
    Number.isFinite(raw.overworldReturnPos[0]) &&
    typeof raw.overworldReturnPos[1] === 'number' &&
    Number.isFinite(raw.overworldReturnPos[1])
  ) {
    const [rx, rz] = findNearestDryPoint(
      clampWorldCoord(raw.overworldReturnPos[0], WORLD_MIN_X, WORLD_MAX_X),
      clampWorldCoord(raw.overworldReturnPos[1], WORLD_MIN_Z, WORLD_MAX_Z),
    );
    overworldReturnPos = [rx, rz];
  } else if (activeDungeon) {
    const ret = DUNGEONS[activeDungeon].overworldReturn;
    overworldReturnPos = [ret[0], ret[1]];
  }

  // Reconcile region cleanly against activeDungeon or overworld coordinates
  let region: WorldRegionId;
  if (activeDungeon) {
    region = activeDungeon;
  } else if (
    typeof raw.region === 'string' &&
    VALID_REGIONS.has(raw.region as WorldRegionId) &&
    !(raw.region in DUNGEONS)
  ) {
    region = raw.region as WorldRegionId;
  } else {
    region = getOverworldRegion(playerPos.x, playerPos.z);
  }

  // Bestiary sanitization (valid templates only, seen >= defeated, phase2Seen guarded)
  const rawBestiary = isPlainRecord(raw.bestiary) ? raw.bestiary : {};
  const bestiary: Record<
    string,
    {seen: number; defeated: number; phase2Seen?: boolean}
  > = {};
  for (const [k, entry] of Object.entries(rawBestiary)) {
    if (!isPlainRecord(entry) || !(k in ENEMY_TEMPLATES)) continue;
    const defeated = safeInt(entry.defeated, 0, 0, 999999);
    const seen = Math.max(defeated, safeInt(entry.seen, 1, 1, 999999));
    const hasPhase2 = Boolean(
      ENEMY_TEMPLATES[k as keyof typeof ENEMY_TEMPLATES]?.phase2,
    );
    bestiary[k] = {
      seen,
      defeated,
      ...(hasPhase2 && (entry.phase2Seen || defeated > 0)
        ? {phase2Seen: true}
        : {}),
    };
  }

  const openedChests = safeStringArray(raw.openedChests);
  const usedCampfires = safeStringArray(raw.usedCampfires);
  const discoveredCampfires = safeStringArray(raw.discoveredCampfires);
  for (const cfId of usedCampfires) {
    if (!discoveredCampfires.includes(cfId)) {
      discoveredCampfires.push(cfId);
    }
  }

  // Bounty progress hydration (backfills Tier II & Repeatable Elite fields cleanly)
  const rawBounty = isPlainRecord(raw.bountyProgress) ? raw.bountyProgress : {};
  const rawClaimedIds = safeStringArray(rawBounty.claimedIds).filter((id) =>
    BOUNTY_IDS.has(id),
  );
  const bountyProgress: BountyProgress = {
    killsR1: safeInt(rawBounty.killsR1, 0, 0, 999999),
    killsR2: safeInt(rawBounty.killsR2, 0, 0, 999999),
    killsR3: safeInt(rawBounty.killsR3, 0, 0, 999999),
    killsOcean: safeInt(rawBounty.killsOcean, 0, 0, 999999),
    chestsOpened: Math.max(
      openedChests.length,
      safeInt(rawBounty.chestsOpened, 0, 0, 999999),
    ),
    claimedIds: rawClaimedIds,
    repeatableProgress: safeCountRecord(
      rawBounty.repeatableProgress,
      {},
      REPEATABLE_BOUNTY_IDS,
    ),
    repeatableCompletions: safeCountRecord(
      rawBounty.repeatableCompletions,
      {},
      REPEATABLE_BOUNTY_IDS,
    ),
  };

  let pinnedBountyId: string | null | undefined;
  if (raw.pinnedBountyId === null) {
    pinnedBountyId = null;
  } else {
    const cand = safeNullableStr(raw.pinnedBountyId, 64);
    pinnedBountyId = cand && BOUNTY_IDS.has(cand) ? cand : undefined;
  }

  // Side quests: ensure all quest IDs hydrate with valid integer step 0..3
  const rawQuests = isPlainRecord(raw.sideQuests) ? raw.sideQuests : {};
  const sideQuests: Record<SideQuestId, number> = {
    quest_ancient_crest: safeInt(rawQuests.quest_ancient_crest, 0, 0, 3),
    quest_ember_draught: safeInt(rawQuests.quest_ember_draught, 0, 0, 3),
    quest_frost_stalker: safeInt(rawQuests.quest_frost_stalker, 0, 0, 3),
  };

  const defeatedSecretBosses: SecretBossId[] = safeStringArray(
    raw.defeatedSecretBosses,
  ).filter((id): id is SecretBossId =>
    VALID_SECRET_BOSSES.has(id as SecretBossId),
  );

  const discoveredCombos: ComboId[] = safeStringArray(
    raw.discoveredCombos,
  ).filter((id): id is ComboId => VALID_COMBO_IDS.has(id as ComboId));

  let bossRushRecord: BossRushRecord | undefined;
  if (isPlainRecord(raw.bossRushRecord)) {
    const rawBr = raw.bossRushRecord;
    bossRushRecord = {
      cleared: Boolean(rawBr.cleared),
      clearsCount: safeInt(rawBr.clearsCount, 0, 0, 99999),
      bestTimeSec:
        typeof rawBr.bestTimeSec === 'number' &&
        Number.isFinite(rawBr.bestTimeSec) &&
        rawBr.bestTimeSec >= 0
          ? Math.round(rawBr.bestTimeSec)
          : null,
      bestTurns:
        typeof rawBr.bestTurns === 'number' &&
        Number.isFinite(rawBr.bestTurns) &&
        rawBr.bestTurns >= 1
          ? Math.floor(rawBr.bestTurns)
          : null,
      bestValor: safeInt(rawBr.bestValor, 0, 0, 99999999),
      titleUnlocked: safeNullableStr(rawBr.titleUnlocked, 48),
    };
  }

  // Settlements: always include alderbrook + current frontier town if standing in one
  const discoveredTowns = safeStringArray(raw.discoveredTowns).filter((id) =>
    VALID_SETTLEMENTS.has(id),
  );
  if (!discoveredTowns.includes('alderbrook')) {
    discoveredTowns.unshift('alderbrook');
  }
  if (
    (region === 'briargate' ||
      region === 'port_mire' ||
      region === 'ashenwatch' ||
      region === 'pirate_cove') &&
    !discoveredTowns.includes(region as SettlementId)
  ) {
    discoveredTowns.push(region as SettlementId);
  }

  let audioSettings: SaveAudioSettings | undefined;
  if (isPlainRecord(raw.audioSettings)) {
    audioSettings = {
      sfxMuted: Boolean(raw.audioSettings.sfxMuted),
      musicMuted: Boolean(raw.audioSettings.musicMuted),
      masterVolume: safeNum(raw.audioSettings.masterVolume, 0.75, 0.1, 1.0),
    };
  }

  let uiSettings: UiAccessibilitySettings | undefined;
  if (isPlainRecord(raw.uiSettings)) {
    uiSettings = {
      textScale: raw.uiSettings.textScale === 'large' ? 'large' : 'normal',
      highContrastWeakness: Boolean(raw.uiSettings.highContrastWeakness),
    };
  }

  let loadoutPresets: Record<string, Array<GearLoadoutPreset | null>> | undefined;
  if (isPlainRecord(raw.loadoutPresets)) {
    const out: Record<string, Array<GearLoadoutPreset | null>> = {};
    for (const [heroId, rawArr] of Object.entries(raw.loadoutPresets)) {
      if (typeof heroId !== 'string' || heroId.length === 0 || heroId.length > 32) {
        continue;
      }
      if (!Array.isArray(rawArr)) continue;
      out[heroId] = [0, 1].map((idx) => {
        const p = rawArr[idx];
        if (!isPlainRecord(p)) return null;
        const wId = safeNullableStr(p.weaponId, 64);
        const aId = safeNullableStr(p.armorId, 64);
        const rId = safeNullableStr(p.accessoryId, 64);
        return {
          name: safeStr(p.name, `Preset ${idx + 1}`, 24),
          weaponId: wId && GEAR_BY_ID.get(wId)?.slot === 'weapon' ? wId : null,
          armorId: aId && GEAR_BY_ID.get(aId)?.slot === 'armor' ? aId : null,
          accessoryId:
            rId && GEAR_BY_ID.get(rId)?.slot === 'accessory' ? rId : null,
        };
      });
    }
    loadoutPresets = out;
  }

  let starterChecklist:
    | {armory: boolean; bounty: boolean; westGate: boolean}
    | undefined;
  if (isPlainRecord(raw.starterChecklist)) {
    starterChecklist = {
      armory: Boolean(raw.starterChecklist.armory),
      bounty: Boolean(raw.starterChecklist.bounty),
      westGate: Boolean(raw.starterChecklist.westGate),
    };
  }

  let tutorialTips: TutorialTipsState | undefined;
  if (isPlainRecord(raw.tutorialTips)) {
    tutorialTips = {
      enabled:
        raw.tutorialTips.enabled === undefined
          ? true
          : Boolean(raw.tutorialTips.enabled),
      seenBattleBreak: Boolean(raw.tutorialTips.seenBattleBreak),
      seenDungeonEntry: Boolean(raw.tutorialTips.seenDungeonEntry),
      seenLowHpHeal: Boolean(raw.tutorialTips.seenLowHpHeal),
    };
  }

  if (reconciledVehicles) {
    notes.push('Reconciled parked vehicle position to safe dock/mooring.');
  }
  if (reconciledPosition) {
    notes.push('Adjusted spawn position to nearest safe walkable terrain.');
  }

  const sanitized: LocalSaveData = {
    version: SAVE_SCHEMA_VERSION,
    savedAt: safeInt(raw.savedAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    locationLabel: safeStr(raw.locationLabel, 'Alderbrook', 64),
    score: safeInt(raw.score, 0, 0, 999999999),
    level: safeInt(raw.level, 1, 1, TOTAL_LEVELS),
    party,
    gold: safeInt(raw.gold, getConfig('startingGold'), 0, 99999999),
    inventory,
    gearStash,
    openedChests,
    usedCampfires,
    discoveredCampfires,
    discoveredTowns,
    unlockedDungeonDoors,
    activatedDungeonSwitches,
    solvedDungeonVaults,
    openedSecretWalls,
    usedDungeonSprings,
    defeatedMiniBosses,
    claimedShrines,
    sideQuests,
    inspectedMonoliths: safeStringArray(raw.inspectedMonoliths),
    discoveredCombos,
    defeatedSecretBosses,
    revealedMapSecrets: safeStringArray(raw.revealedMapSecrets),
    activeDungeon,
    overworldReturnPos,
    activeVehicle,
    shipPos,
    airshipPos,
    bestiary,
    bountyProgress,
    ...(pinnedBountyId !== undefined ? {pinnedBountyId} : {}),
    ...(starterChecklist ? {starterChecklist} : {}),
    ...(tutorialTips ? {tutorialTips} : {}),
    defeatedBosses,
    ...(bossRushRecord ? {bossRushRecord} : {}),
    partyPromoted,
    wellRestedBattles: safeInt(raw.wellRestedBattles, 0, 0, 99),
    playtimeSec: safeInt(raw.playtimeSec, 0, 0, 99999999),
    battlesWon: safeInt(raw.battlesWon, 0, 0, 9999999),
    victoryCrowned: Boolean(raw.victoryCrowned || defeatedBosses.includes(4)),
    ...(audioSettings ? {audioSettings} : {}),
    ...(uiSettings ? {uiSettings} : {}),
    ...(loadoutPresets ? {loadoutPresets} : {}),
    region,
    playerPos,
  };

  return {
    data: sanitized,
    migration: {
      migrated:
        migrated ||
        reconciledHeroStats ||
        reconciledVehicles ||
        reconciledPosition,
      reconciledHeroStats,
      reconciledVehicles,
      reconciledPosition,
      notes,
    },
  };
}

/**
 * Validates and strips any non-JSON-serializable values, circular refs, or NaNs,
 * returning a pure primitive LocalSaveData object with safe fallbacks for missing
 * optional fields so minor schema evolutions never discard a player's save.
 */
export function sanitizeSaveData(raw: unknown): LocalSaveData | null {
  return sanitizeSaveDataDetailed(raw).data;
}

function parseSaveJsonDetailed(
  rawJson: string | null | undefined,
  sourceLabel: string,
): SaveDecodeResult {
  if (!rawJson || typeof rawJson !== 'string') {
    return {data: null};
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const res = sanitizeSaveDataDetailed(parsed);
    if (!res.data) {
      console.warn(
        `[SaveStorage] Save payload in ${sourceLabel} failed schema validation: ${res.error ?? 'unknown error'}`,
      );
      return {data: null, error: res.error};
    }
    return res;
  } catch (err) {
    console.warn(
      `[SaveStorage] Failed to parse save JSON from ${sourceLabel}:`,
      err,
    );
    return {data: null, error: 'Corrupted save JSON.'};
  }
}

// ============================================================================
// STORAGE BACKEND PROBES & LOW-LEVEL DRIVERS
// ============================================================================

export function probeLocalStorage(): boolean {
  if (typeof window === 'undefined') return false;
  const probeKey = '__alderbrook_storage_probe__';
  try {
    window.localStorage.setItem(probeKey, '1');
    const back = window.localStorage.getItem(probeKey);
    window.localStorage.removeItem(probeKey);
    return back === '1';
  } catch (err) {
    console.warn('[SaveStorage] localStorage is unavailable or blocked:', err);
    return false;
  }
}

function probeSessionStorage(): boolean {
  if (typeof window === 'undefined') return false;
  const probeKey = '__alderbrook_session_probe__';
  try {
    window.sessionStorage.setItem(probeKey, '1');
    const back = window.sessionStorage.getItem(probeKey);
    window.sessionStorage.removeItem(probeKey);
    return back === '1';
  } catch (err) {
    console.warn('[SaveStorage] sessionStorage is unavailable or blocked:', err);
    return false;
  }
}

function openSaveDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        } catch (upgradeErr) {
          console.warn('[SaveStorage] IndexedDB upgrade failed:', upgradeErr);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('[SaveStorage] IndexedDB open failed:', req.error);
        resolve(null);
      };
      req.onblocked = () => {
        console.warn('[SaveStorage] IndexedDB open blocked.');
        resolve(null);
      };
    } catch (err) {
      console.warn('[SaveStorage] IndexedDB access threw:', err);
      resolve(null);
    }
  });
}

async function readFromIndexedDb(): Promise<SaveDecodeResult> {
  const db = await openSaveDb();
  if (!db) return {data: null};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(SAVE_STORAGE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        if (typeof val === 'string') {
          resolve(parseSaveJsonDetailed(val, 'IndexedDB'));
        } else if (val && typeof val === 'object') {
          resolve(sanitizeSaveDataDetailed(val));
        } else {
          resolve({data: null});
        }
      };
      req.onerror = () => {
        console.warn('[SaveStorage] IndexedDB read failed:', req.error);
        db.close();
        resolve({data: null});
      };
    } catch (err) {
      console.warn('[SaveStorage] IndexedDB read threw:', err);
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
      resolve({data: null});
    }
  });
}

async function writeToIndexedDb(json: string): Promise<boolean> {
  const db = await openSaveDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(json, SAVE_STORAGE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        console.warn('[SaveStorage] IndexedDB write failed:', tx.error);
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        console.warn('[SaveStorage] IndexedDB write aborted:', tx.error);
        db.close();
        resolve(false);
      };
    } catch (err) {
      console.warn('[SaveStorage] IndexedDB write threw:', err);
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
      resolve(false);
    }
  });
}

async function clearFromIndexedDb(): Promise<void> {
  const db = await openSaveDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(SAVE_STORAGE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        console.warn('[SaveStorage] IndexedDB delete failed:', tx.error);
        db.close();
        resolve();
      };
    } catch (err) {
      console.warn('[SaveStorage] IndexedDB delete threw:', err);
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
      resolve();
    }
  });
}

function readFromWindowName(): SaveDecodeResult {
  if (typeof window === 'undefined') return {data: null};
  try {
    const nm = window.name;
    if (typeof nm === 'string' && nm.startsWith(WINDOW_NAME_PREFIX)) {
      return parseSaveJsonDetailed(
        nm.slice(WINDOW_NAME_PREFIX.length),
        'window.name',
      );
    }
  } catch (err) {
    console.warn('[SaveStorage] window.name read failed:', err);
  }
  return {data: null};
}

function writeToWindowName(json: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const cur = window.name;
    // Never clobber unrelated host iframe names; only use if empty or already ours
    if (!cur || cur.startsWith(WINDOW_NAME_PREFIX)) {
      window.name = `${WINDOW_NAME_PREFIX}${json}`;
      return true;
    }
  } catch (err) {
    console.warn('[SaveStorage] window.name write failed:', err);
  }
  return false;
}

function clearWindowName(): void {
  if (typeof window === 'undefined') return;
  try {
    if (
      typeof window.name === 'string' &&
      window.name.startsWith(WINDOW_NAME_PREFIX)
    ) {
      window.name = '';
    }
  } catch (err) {
    console.warn('[SaveStorage] window.name clear failed:', err);
  }
}

// ============================================================================
// PUBLIC PERSISTENCE API (Sync Mount Read + Async Multi-Tier Hydration & Save)
// ============================================================================

/**
 * Synchronous read for lazy React state initialization on first render.
 * Checks localStorage -> sessionStorage -> window.name so the Start Screen
 * shows "Continue" immediately without waiting for async effects, safely
 * hydrating any legacy or partial save schema without throwing.
 */
export function readSaveSync(): SaveReadResult {
  if (typeof window === 'undefined') return {data: null, source: null};

  let best: SaveReadResult = {data: null, source: null};
  const consider = (res: SaveDecodeResult, source: StorageBackend) => {
    if (!res.data) return;
    if (!best.data || res.data.savedAt > best.data.savedAt) {
      best = {data: res.data, source, migration: res.migration};
    }
  };

  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      consider(parseSaveJsonDetailed(raw, 'localStorage'), 'localStorage');
    }
  } catch (err) {
    console.warn('[SaveStorage] localStorage.getItem failed:', err);
  }

  try {
    const raw = window.sessionStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      consider(parseSaveJsonDetailed(raw, 'sessionStorage'), 'sessionStorage');
    }
  } catch (err) {
    console.warn('[SaveStorage] sessionStorage.getItem failed:', err);
  }

  consider(readFromWindowName(), 'windowName');

  // Backfill localStorage if we recovered a valid save from sessionStorage/window.name
  if (best.data && best.source !== 'localStorage') {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(best.data));
    } catch {
      // Ignore if localStorage is sandbox-blocked.
    }
  }

  return best;
}

/**
 * Asynchronous multi-tier hydration & storage capability probe.
 * Reads localStorage, IndexedDB, sessionStorage, and window.name, chooses the
 * newest valid save across all tiers, and reports whether storage is ephemeral.
 */
export async function hydrateSaveAndProbeStorage(): Promise<{
  read: SaveReadResult;
  health: StorageHealth;
}> {
  const localOk = probeLocalStorage();
  const sessionOk = probeSessionStorage();

  let best = readSaveSync();
  let idbOk = false;

  const db = await openSaveDb();
  if (db) {
    idbOk = true;
    db.close();
    const idbRes = await readFromIndexedDb();
    if (
      idbRes.data &&
      (!best.data || idbRes.data.savedAt > best.data.savedAt)
    ) {
      best = {
        data: idbRes.data,
        source: 'indexedDB',
        migration: idbRes.migration,
      };
      // Mirror back into localStorage/sessionStorage if available
      const json = JSON.stringify(idbRes.data);
      if (localOk) {
        try {
          window.localStorage.setItem(SAVE_STORAGE_KEY, json);
        } catch (err) {
          console.warn(
            '[SaveStorage] Failed to mirror IndexedDB save to localStorage:',
            err,
          );
        }
      }
      if (sessionOk) {
        try {
          window.sessionStorage.setItem(SAVE_STORAGE_KEY, json);
        } catch {
          // Ignore mirror failure.
        }
      }
    } else if (best.data && best.source === 'localStorage') {
      // Ensure IndexedDB backup stays up to date with localStorage
      void writeToIndexedDb(JSON.stringify(best.data));
    }
  }

  const activeBackend: StorageBackend = localOk
    ? 'localStorage'
    : idbOk
      ? 'indexedDB'
      : sessionOk
        ? 'sessionStorage'
        : 'memory';

  const isEphemeral = !localOk && !idbOk;
  const warningMessage = isEphemeral
    ? sessionOk
      ? 'Browser blocked localStorage — save lasts this tab only. Copy Save Code to keep permanently.'
      : 'Browser storage is blocked in this sandbox. Copy your Save Code to keep progress.'
    : !localOk && idbOk
      ? 'localStorage blocked — auto-using IndexedDB backup (Save Code also available).'
      : null;

  return {
    read: best,
    health: {
      localStorageAvailable: localOk,
      indexedDbAvailable: idbOk,
      sessionStorageAvailable: sessionOk,
      activeBackend,
      isEphemeral,
      warningMessage,
    },
  };
}

/**
 * Sanitizes, reconciles, and writes the save payload to localStorage (verified by readback),
 * mirrors to IndexedDB + sessionStorage (+ window.name if localStorage is blocked),
 * and logs explicit warnings on any storage error.
 */
export function writeSaveMultiTier(
  rawData: LocalSaveData,
): SaveWriteResult | null {
  const {data: sanitized, error} = sanitizeSaveDataDetailed(rawData);
  if (!sanitized) {
    console.warn(
      `[SaveStorage] Refused to save invalid/corrupted payload: ${error ?? 'unknown'}`,
    );
    return null;
  }

  let json = '';
  try {
    json = JSON.stringify(sanitized);
  } catch (err) {
    console.warn('[SaveStorage] JSON.stringify failed on save payload:', err);
    return null;
  }

  let localSaved = false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, json);
      const verify = window.localStorage.getItem(SAVE_STORAGE_KEY);
      localSaved = verify === json;
      if (!localSaved) {
        console.warn(
          '[SaveStorage] localStorage write did not verify on readback.',
        );
      }
    } catch (err) {
      console.warn('[SaveStorage] localStorage.setItem failed:', err);
    }
  }

  let sessionSaved = false;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SAVE_STORAGE_KEY, json);
      sessionSaved = true;
    } catch (err) {
      console.warn('[SaveStorage] sessionStorage.setItem failed:', err);
    }
  }

  let windowNameSaved = false;
  if (!localSaved) {
    windowNameSaved = writeToWindowName(json);
  }

  // Always mirror asynchronously to IndexedDB as a durable fallback
  void writeToIndexedDb(json);

  const backend: StorageBackend = localSaved
    ? 'localStorage'
    : sessionSaved
      ? 'sessionStorage'
      : windowNameSaved
        ? 'windowName'
        : 'memory';

  return {
    ok: localSaved || sessionSaved || windowNameSaved,
    backend,
    isEphemeral: !localSaved,
    data: sanitized,
    json,
  };
}

/**
 * Clears the saved adventure from every storage tier cleanly.
 */
export function clearSaveMultiTier(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch (err) {
      console.warn('[SaveStorage] localStorage.removeItem failed:', err);
    }
    try {
      window.sessionStorage.removeItem(SAVE_STORAGE_KEY);
    } catch (err) {
      console.warn('[SaveStorage] sessionStorage.removeItem failed:', err);
    }
  }
  clearWindowName();
  void clearFromIndexedDb();
}

// ============================================================================
// BASE64 JSON SAVE CODE EXPORT / IMPORT (GUARANTEED PORTABLE BACKUP)
// ============================================================================

function utf8ToBase64(str: string): string {
  if (typeof window === 'undefined' || typeof window.btoa !== 'function') {
    throw new Error('Base64 encoder unavailable.');
  }
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(str);
    const chunks: string[] = [];
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      let part = '';
      const end = Math.min(bytes.length, i + chunkSize);
      for (let j = i; j < end; j++) {
        part += String.fromCharCode(bytes[j]);
      }
      chunks.push(part);
    }
    return window.btoa(chunks.join(''));
  }
  return window.btoa(unescape(encodeURIComponent(str)));
}

function base64ToUtf8(b64: string): string {
  if (typeof window === 'undefined' || typeof window.atob !== 'function') {
    throw new Error('Base64 decoder unavailable.');
  }
  const binary = window.atob(b64);
  if (typeof TextDecoder !== 'undefined') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  }
  return decodeURIComponent(escape(binary));
}

export function encodeSaveCode(data: LocalSaveData): string | null {
  const sanitized = sanitizeSaveData(data);
  if (!sanitized) return null;
  try {
    const json = JSON.stringify(sanitized);
    return `${SAVE_CODE_PREFIX}${utf8ToBase64(json)}`;
  } catch (err) {
    console.warn('[SaveStorage] Failed to encode Base64 save code:', err);
    return null;
  }
}

export function decodeSaveCode(rawInput: string): SaveDecodeResult {
  if (typeof rawInput !== 'string') {
    return {
      data: null,
      error: 'Paste an Alderbrook Guild Save Code (ABG1:...) first.',
    };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      data: null,
      error: 'Paste an Alderbrook Guild Save Code (ABG1:...) first.',
    };
  }
  if (trimmed.length > MAX_SAVE_CODE_CHARS) {
    return {
      data: null,
      error:
        'Save Code is too large to be a valid Alderbrook Guild backup. Check that you pasted only one code.',
    };
  }

  let jsonText = trimmed;
  let usedAbgPrefix = false;

  if (!trimmed.startsWith('{')) {
    const versionPrefixMatch = trimmed.match(/^ABG(\d+):/i);
    let body = trimmed;

    if (versionPrefixMatch) {
      const codeVersion = Number.parseInt(versionPrefixMatch[1], 10);
      if (Number.isFinite(codeVersion) && codeVersion > SAVE_SCHEMA_VERSION) {
        return {
          data: null,
          error: `Unsupported Save Code version (ABG${codeVersion}:). This build supports ABG1:... Save Codes.`,
        };
      }
      usedAbgPrefix = true;
      body = trimmed.slice(versionPrefixMatch[0].length);
    } else if (/^[A-Za-z0-9_-]{2,8}:/.test(trimmed)) {
      return {
        data: null,
        error:
          'Unrecognized Save Code prefix. Alderbrook Guild Save Codes must start with ABG1:...',
      };
    }

    // Strip whitespace/line breaks inserted by chat apps or notes
    const compact = body.replace(/\s+/g, '');
    if (!compact) {
      return {
        data: null,
        error:
          'Save Code is empty after ABG1: — copy the entire code and paste it again.',
      };
    }

    // Normalize URL-safe Base64 characters and validate strict Base64 alphabet
    const normalizedB64 = compact.replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]+=*$/.test(normalizedB64)) {
      return {
        data: null,
        error: usedAbgPrefix
          ? 'Save Code contains invalid characters — make sure no extra text was copied with your ABG1:... code.'
          : 'Unrecognized Save Code format. Paste a full ABG1:... code copied from Export Code.',
      };
    }

    const unpadded = normalizedB64.replace(/=+$/, '');
    if (unpadded.length < 12 || unpadded.length % 4 === 1) {
      return {
        data: null,
        error:
          'Save Code appears truncated or incomplete — make sure you copied the entire ABG1:... string from start to finish.',
      };
    }
    const paddedB64 =
      unpadded.length % 4 === 0
        ? unpadded
        : unpadded + '='.repeat(4 - (unpadded.length % 4));

    try {
      jsonText = base64ToUtf8(paddedB64);
    } catch (err) {
      console.warn('[SaveStorage] Invalid or truncated Base64 save code:', err);
      return {
        data: null,
        error:
          'Save Code appears truncated or corrupted (Base64/UTF-8 decode failed). Copy the entire ABG1:... code again.',
      };
    }
  }

  const cleanJson = jsonText.trim();
  if (!cleanJson.startsWith('{')) {
    return {
      data: null,
      error:
        'Not a valid Alderbrook Guild Save Code. Paste a full ABG1:... backup string.',
    };
  }
  if (!cleanJson.endsWith('}')) {
    return {
      data: null,
      error:
        'Save Code appears truncated before the end of the file — copy the full ABG1:... code without cutting off the end.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanJson);
  } catch (err) {
    console.warn('[SaveStorage] Save Code JSON parse failed:', err);
    return {
      data: null,
      error:
        'Save Code is corrupted or truncated (invalid JSON payload). Your active game was not modified.',
    };
  }

  const res = sanitizeSaveDataDetailed(parsed);
  if (!res.data) {
    return {
      data: null,
      error:
        res.error ??
        'Save Code is incomplete or not a valid Alderbrook Guild save.',
    };
  }
  return res;
}
