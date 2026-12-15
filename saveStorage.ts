// tslint:disable
/* eslint-disable */
import {
  DEFAULT_HERO_NAMES,
  getConfig,
  HERO_CLASSES,
  SKIN_PALETTE,
  TOTAL_LEVELS,
} from './constants';
import {DUNGEONS} from './dungeons';
import type {
  BountyProgress,
  DungeonId,
  HeroClassId,
  HeroMember,
  LocalSaveData,
  PlayerMapPos,
  SaveAudioSettings,
  SecretBossId,
  SideQuestId,
  TutorialTipsState,
  VehicleId,
  WorldRegionId,
} from './types';
import {DEFAULT_AIRSHIP_POS, DEFAULT_SHIP_POS} from './worldTerrain';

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
  'wilds',
  'ruins',
  'ridge',
  'citadel',
  'ocean',
  'frostpeak_isle',
  'sunken_atoll',
  'skypass_shrine',
  'mossback_hollow',
  'sunken_crypt',
  'volcanic_caldera',
]);

const VALID_VEHICLES = new Set<VehicleId>(['none', 'ship', 'airship']);
const VALID_SECRET_BOSSES = new Set<SecretBossId>([
  'secret_boss_frost',
  'secret_boss_atoll',
]);

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeNum(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function safeInt(v: unknown, fallback: number, min = 0, max = 999999999): number {
  return Math.floor(safeNum(v, fallback, min, max));
}

function safeStr(v: unknown, fallback: string, maxLen = 80): string {
  if (typeof v !== 'string') return fallback;
  const trimmed = v.slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function safeNullableStr(v: unknown, maxLen = 64): string | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  return v.slice(0, maxLen);
}

function safeStringArray(v: unknown, maxItems = 256): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < v.length && out.length < maxItems; i++) {
    const item = v[i];
    if (typeof item === 'string' && item.length > 0 && item.length <= 64 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function safeCountRecord(
  v: unknown,
  fallback: Record<string, number> = {},
): Record<string, number> {
  if (!isPlainRecord(v)) return {...fallback};
  const out: Record<string, number> = {};
  for (const [k, rawVal] of Object.entries(v)) {
    if (typeof k !== 'string' || k.length === 0 || k.length > 64) continue;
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

function sanitizeHero(raw: unknown, idx: number): HeroMember | null {
  if (!isPlainRecord(raw)) return null;
  const rawClass = raw.classId;
  const classId: HeroClassId =
    typeof rawClass === 'string' && VALID_CLASSES.has(rawClass as HeroClassId)
      ? (rawClass as HeroClassId)
      : 'fighter';
  const def = HERO_CLASSES[classId];
  const level = safeInt(raw.level, 1, 1, 99);
  const maxHp = safeInt(raw.maxHp, def.baseHp, 10, 99999);
  const maxMp = safeInt(raw.maxMp, def.baseMp, 5, 9999);
  const step = level - 1;
  const curvedXpToNext = Math.round(75 + step * 55 + step * step * 28);

  return {
    id: safeStr(raw.id, `hero-${idx}`, 32),
    slotIndex: idx,
    name: safeStr(raw.name, DEFAULT_HERO_NAMES[classId][idx % 4], 20),
    classId,
    promoted: Boolean(raw.promoted),
    skinColor: safeStr(raw.skinColor, SKIN_PALETTE[idx % SKIN_PALETTE.length], 24),
    tunicColor: safeStr(raw.tunicColor, def.defaultTunic, 24),
    pantsColor: safeStr(raw.pantsColor, def.defaultPants, 24),
    level,
    xp: safeInt(raw.xp, 0, 0, 9999999),
    xpToNext: Math.max(
      curvedXpToNext,
      safeInt(raw.xpToNext, curvedXpToNext, 1, 9999999),
    ),
    hp: safeInt(raw.hp, maxHp, 0, maxHp),
    maxHp,
    mp: safeInt(raw.mp, maxMp, 0, maxMp),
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

/**
 * Validates and strips any non-JSON-serializable values, circular refs, or NaNs,
 * returning a pure primitive LocalSaveData object with safe fallbacks for missing
 * optional fields so minor schema evolutions never discard a player's save.
 */
export function sanitizeSaveData(raw: unknown): LocalSaveData | null {
  if (!isPlainRecord(raw)) return null;

  // Accept version 1 or missing/numeric minor versions if core party structure is valid
  if (raw.version !== undefined && typeof raw.version !== 'number') {
    return null;
  }

  if (!Array.isArray(raw.party) || raw.party.length !== 4) {
    return null;
  }

  const party: HeroMember[] = [];
  for (let i = 0; i < 4; i++) {
    const h = sanitizeHero(raw.party[i], i);
    if (!h) return null;
    party.push(h);
  }
  const allHeroesPromoted =
    party.length > 0 && party.every((h) => Boolean(h.promoted));
  // If legacy save had partyPromoted=true while heroes missed the flag, sync consistently;
  // otherwise hero promotion flags are authoritative.
  if (Boolean(raw.partyPromoted) && !allHeroesPromoted && party.some((h) => h.promoted)) {
    for (const h of party) h.promoted = true;
  }

  const rawPos = isPlainRecord(raw.playerPos) ? raw.playerPos : {};
  const playerPos: PlayerMapPos = {
    x: safeNum(rawPos.x, 0, -500, 500),
    z: safeNum(rawPos.z, 9.5, -500, 500),
    rotY: safeNum(rawPos.rotY, 0, -100, 100),
  };

  const region: WorldRegionId =
    typeof raw.region === 'string' && VALID_REGIONS.has(raw.region as WorldRegionId)
      ? (raw.region as WorldRegionId)
      : 'town';

  const activeDungeon: DungeonId | null =
    typeof raw.activeDungeon === 'string' && raw.activeDungeon in DUNGEONS
      ? (raw.activeDungeon as DungeonId)
      : null;

  const activeVehicle: VehicleId =
    typeof raw.activeVehicle === 'string' &&
    VALID_VEHICLES.has(raw.activeVehicle as VehicleId)
      ? (raw.activeVehicle as VehicleId)
      : 'none';

  const rawBestiary = isPlainRecord(raw.bestiary) ? raw.bestiary : {};
  const bestiary: Record<string, {seen: number; defeated: number}> = {};
  for (const [k, entry] of Object.entries(rawBestiary)) {
    if (!isPlainRecord(entry) || k.length === 0 || k.length > 64) continue;
    bestiary[k] = {
      seen: safeInt(entry.seen, 1, 0, 999999),
      defeated: safeInt(entry.defeated, 0, 0, 999999),
    };
  }

  const rawBounty = isPlainRecord(raw.bountyProgress) ? raw.bountyProgress : {};
  const bountyProgress: BountyProgress = {
    killsR1: safeInt(rawBounty.killsR1, 0, 0, 999999),
    killsR2: safeInt(rawBounty.killsR2, 0, 0, 999999),
    chestsOpened: safeInt(rawBounty.chestsOpened, 0, 0, 999999),
    claimedIds: safeStringArray(rawBounty.claimedIds),
  };

  const rawQuests = isPlainRecord(raw.sideQuests) ? raw.sideQuests : {};
  const sideQuests: Record<SideQuestId, number> = {
    quest_ancient_crest: safeInt(rawQuests.quest_ancient_crest, 0, 0, 3),
    quest_ember_draught: safeInt(rawQuests.quest_ember_draught, 0, 0, 3),
    quest_frost_stalker: safeInt(rawQuests.quest_frost_stalker, 0, 0, 3),
  };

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

  const defeatedSecretBosses: SecretBossId[] = safeStringArray(
    raw.defeatedSecretBosses,
  ).filter((id): id is SecretBossId =>
    VALID_SECRET_BOSSES.has(id as SecretBossId),
  );

  const discoveredTowns = safeStringArray(raw.discoveredTowns);
  if (!discoveredTowns.includes('alderbrook')) {
    discoveredTowns.unshift('alderbrook');
  }

  let audioSettings: SaveAudioSettings | undefined;
  if (isPlainRecord(raw.audioSettings)) {
    audioSettings = {
      sfxMuted: Boolean(raw.audioSettings.sfxMuted),
      musicMuted: Boolean(raw.audioSettings.musicMuted),
      masterVolume: safeNum(raw.audioSettings.masterVolume, 0.75, 0.1, 1.0),
    };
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

  const overworldReturnPos =
    Array.isArray(raw.overworldReturnPos) &&
    raw.overworldReturnPos.length >= 2 &&
    typeof raw.overworldReturnPos[0] === 'number' &&
    Number.isFinite(raw.overworldReturnPos[0]) &&
    typeof raw.overworldReturnPos[1] === 'number' &&
    Number.isFinite(raw.overworldReturnPos[1])
      ? ([raw.overworldReturnPos[0], raw.overworldReturnPos[1]] as [
          number,
          number,
        ])
      : null;

  return {
    version: SAVE_SCHEMA_VERSION,
    savedAt: safeInt(raw.savedAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    locationLabel: safeStr(raw.locationLabel, 'Alderbrook', 64),
    score: safeInt(raw.score, 0, 0, 999999999),
    level: safeInt(raw.level, 1, 1, TOTAL_LEVELS),
    party,
    gold: safeInt(raw.gold, getConfig('startingGold'), 0, 99999999),
    inventory: safeCountRecord(raw.inventory, {
      potion: 3,
      elixir: 2,
      feather: 1,
      fire_bomb: 1,
    }),
    gearStash: safeCountRecord(raw.gearStash, {}),
    openedChests: safeStringArray(raw.openedChests),
    usedCampfires: safeStringArray(raw.usedCampfires),
    discoveredCampfires: safeStringArray(raw.discoveredCampfires),
    discoveredTowns,
    unlockedDungeonDoors: safeStringArray(raw.unlockedDungeonDoors),
    activatedDungeonSwitches: safeStringArray(raw.activatedDungeonSwitches),
    openedSecretWalls: safeStringArray(raw.openedSecretWalls),
    usedDungeonSprings: safeStringArray(raw.usedDungeonSprings),
    defeatedMiniBosses: safeStringArray(raw.defeatedMiniBosses),
    claimedShrines: safeStringArray(raw.claimedShrines),
    sideQuests,
    inspectedMonoliths: safeStringArray(raw.inspectedMonoliths),
    defeatedSecretBosses,
    revealedMapSecrets: safeStringArray(raw.revealedMapSecrets),
    activeDungeon,
    overworldReturnPos,
    activeVehicle,
    shipPos: safeTuple2(raw.shipPos, DEFAULT_SHIP_POS),
    airshipPos: safeTuple2(raw.airshipPos, DEFAULT_AIRSHIP_POS),
    bestiary,
    bountyProgress,
    pinnedBountyId:
      raw.pinnedBountyId === null
        ? null
        : safeNullableStr(raw.pinnedBountyId, 64) ?? undefined,
    ...(starterChecklist ? {starterChecklist} : {}),
    ...(tutorialTips ? {tutorialTips} : {}),
    defeatedBosses,
    partyPromoted: party.every((h) => Boolean(h.promoted)),
    finalBossGateUnlocked:
      [1, 2, 3].every((r) => defeatedBosses.includes(r)) &&
      party.every((h) => Boolean(h.promoted)),
    playtimeSec: safeInt(raw.playtimeSec, 0, 0, 99999999),
    battlesWon: safeInt(raw.battlesWon, 0, 0, 9999999),
    victoryCrowned: Boolean(raw.victoryCrowned || defeatedBosses.includes(4)),
    ...(audioSettings ? {audioSettings} : {}),
    region,
    playerPos,
  };
}

function parseSaveJson(rawJson: string | null | undefined, sourceLabel: string): LocalSaveData | null {
  if (!rawJson || typeof rawJson !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const sanitized = sanitizeSaveData(parsed);
    if (!sanitized) {
      console.warn(
        `[SaveStorage] Save payload in ${sourceLabel} failed schema validation.`,
      );
      return null;
    }
    return sanitized;
  } catch (err) {
    console.warn(`[SaveStorage] Failed to parse save JSON from ${sourceLabel}:`, err);
    return null;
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

async function readFromIndexedDb(): Promise<LocalSaveData | null> {
  const db = await openSaveDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(SAVE_STORAGE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        if (typeof val === 'string') {
          resolve(parseSaveJson(val, 'IndexedDB'));
        } else if (val && typeof val === 'object') {
          resolve(sanitizeSaveData(val));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        console.warn('[SaveStorage] IndexedDB read failed:', req.error);
        db.close();
        resolve(null);
      };
    } catch (err) {
      console.warn('[SaveStorage] IndexedDB read threw:', err);
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
      resolve(null);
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

function readFromWindowName(): LocalSaveData | null {
  if (typeof window === 'undefined') return null;
  try {
    const nm = window.name;
    if (typeof nm === 'string' && nm.startsWith(WINDOW_NAME_PREFIX)) {
      return parseSaveJson(nm.slice(WINDOW_NAME_PREFIX.length), 'window.name');
    }
  } catch (err) {
    console.warn('[SaveStorage] window.name read failed:', err);
  }
  return null;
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
    if (typeof window.name === 'string' && window.name.startsWith(WINDOW_NAME_PREFIX)) {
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
 * shows "Continue" immediately without waiting for async effects.
 */
export function readSaveSync(): SaveReadResult {
  if (typeof window === 'undefined') return {data: null, source: null};

  let best: SaveReadResult = {data: null, source: null};
  const consider = (candidate: LocalSaveData | null, source: StorageBackend) => {
    if (!candidate) return;
    if (!best.data || candidate.savedAt > best.data.savedAt) {
      best = {data: candidate, source};
    }
  };

  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) consider(parseSaveJson(raw, 'localStorage'), 'localStorage');
  } catch (err) {
    console.warn('[SaveStorage] localStorage.getItem failed:', err);
  }

  try {
    const raw = window.sessionStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) consider(parseSaveJson(raw, 'sessionStorage'), 'sessionStorage');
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
    const idbData = await readFromIndexedDb();
    if (idbData && (!best.data || idbData.savedAt > best.data.savedAt)) {
      best = {data: idbData, source: 'indexedDB'};
      // Mirror back into localStorage/sessionStorage if available
      const json = JSON.stringify(idbData);
      if (localOk) {
        try {
          window.localStorage.setItem(SAVE_STORAGE_KEY, json);
        } catch (err) {
          console.warn('[SaveStorage] Failed to mirror IndexedDB save to localStorage:', err);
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
 * Sanitizes and writes the save payload to localStorage (verified by readback),
 * mirrors to IndexedDB + sessionStorage (+ window.name if localStorage is blocked),
 * and logs explicit warnings on any storage error.
 */
export function writeSaveMultiTier(
  rawData: LocalSaveData,
): SaveWriteResult | null {
  const sanitized = sanitizeSaveData(rawData);
  if (!sanitized) {
    console.warn('[SaveStorage] Refused to save invalid/corrupted payload.');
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
        console.warn('[SaveStorage] localStorage write did not verify on readback.');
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
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }
  return window.btoa(unescape(encodeURIComponent(str)));
}

function base64ToUtf8(b64: string): string {
  const binary = window.atob(b64);
  if (typeof TextDecoder !== 'undefined') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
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

export function decodeSaveCode(
  rawInput: string,
): {data: LocalSaveData | null; error?: string} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {data: null, error: 'Paste a Save Code first.'};
  }

  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    const stripped = trimmed.startsWith(SAVE_CODE_PREFIX)
      ? trimmed.slice(SAVE_CODE_PREFIX.length)
      : trimmed;
    const compact = stripped.replace(/\s+/g, '');
    try {
      jsonText = base64ToUtf8(compact);
    } catch (err) {
      console.warn('[SaveStorage] Invalid Base64 save code:', err);
      return {
        data: null,
        error: 'Invalid Save Code format (could not decode Base64).',
      };
    }
  }

  try {
    const parsed: unknown = JSON.parse(jsonText);
    const sanitized = sanitizeSaveData(parsed);
    if (!sanitized) {
      return {
        data: null,
        error: 'Save Code is incomplete or not a valid Alderbrook Guild save.',
      };
    }
    return {data: sanitized};
  } catch (err) {
    console.warn('[SaveStorage] Save Code JSON parse failed:', err);
    return {
      data: null,
      error: 'Save Code is corrupted (invalid JSON data).',
    };
  }
}
