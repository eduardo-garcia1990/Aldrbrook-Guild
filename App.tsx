// tslint:disable
/* eslint-disable */
import {
  Activity,
  Gamepad,
  Home,
  Info,
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ElementPixelIcon,
  PixelAirshipIcon,
  PixelGuildCrest,
  PixelHandCursor,
  PixelHeroPortrait,
  PixelMonsterPortrait,
  PixelNpcPortrait,
  PixelShieldIcon,
  PixelShipIcon,
  PixelVictoryCrownIcon,
} from './pixelSprites';
import {
  APOTHECARY_ITEMS,
  ARMORY_GEAR,
  CLASS_ORDER,
  DEFAULT_HERO_NAMES,
  ENEMY_TEMPLATES,
  getConfig,
  GUILD_BOUNTIES,
  HERO_CLASSES,
  REGION_LABELS,
  SECRET_BOSSES,
  SETTLEMENTS,
  SIDE_QUESTS,
  SKIN_PALETTE,
  THEME,
  TOTAL_LEVELS,
  TOWN_AND_WORLD_INTERACTABLES,
  TUNIC_PALETTE,
} from './constants';
import {DUNGEONS, getBossSealProgress} from './dungeons';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  createTouchState,
  ExploreTouchControls,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  BattleEnemy,
  BattleState,
  BountyDef,
  BountyProgress,
  DungeonId,
  ElementType,
  EnemyArchetype,
  GearDef,
  HeroClassId,
  HeroMember,
  InteractableDef,
  LocalSaveData,
  PlayerMapPos,
  RpgMode,
  SecretBossId,
  ShopId,
  SideQuestId,
  SkillDef,
  TeleportRequest,
  VehicleId,
  WorldRegionId,
} from './types';
import {RetroMusicPlayer, type RetroThemeId} from './RetroMusicPlayer';
import {WorldMapModal} from './WorldMapModal';
import {
  canAirshipLand,
  DEFAULT_AIRSHIP_POS,
  DEFAULT_SHIP_POS,
  findDockBeachPoint,
} from './worldTerrain';
import {randomInt} from './utils';
import {
  gameAudio,
  GameState,
  MenuOverlay,
  useIsMobile,
  useOverlayFocusNavigation,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

// ============================================================================
// LOCAL STORAGE SAVE / LOAD HELPERS & PIXEL DISK ICON
// ============================================================================

const LOCAL_SAVE_KEY = 'alderbrook_guild_save_v1';

function readLocalSave(): LocalSaveData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSaveData>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.party) ||
      parsed.party.length !== 4 ||
      typeof parsed.gold !== 'number'
    ) {
      return null;
    }
    return parsed as LocalSaveData;
  } catch {
    return null;
  }
}

function writeLocalSave(data: LocalSaveData): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function clearLocalSave(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_SAVE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

function PixelDiskIcon({size = 12}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="0" y="0" width="9" height="10" fill="#0b0e1d" />
      <rect x="1" y="1" width="7" height="8" fill="#60a5fa" />
      <rect x="8" y="2" width="1" height="7" fill="#3b82f6" />
      <rect x="2" y="1" width="5" height="3" fill="#f8fafc" />
      <rect x="5" y="1" width="1" height="2" fill="#0b0e1d" />
      <rect x="2" y="5" width="6" height="4" fill="#fef3c7" />
      <rect x="3" y="6" width="4" height="1" fill="#94a3b8" />
      <rect x="3" y="8" width="3" height="1" fill="#94a3b8" />
    </svg>
  );
}

// ============================================================================
// RPG HELPERS (Party creation, stats, encounters)
// ============================================================================

function getHeroClassName(hero: HeroMember): string {
  const def = HERO_CLASSES[hero.classId];
  return hero.promoted ? def.promotedName : def.name;
}

function formatPlaytime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

const TOTAL_REALM_CHESTS =
  TOWN_AND_WORLD_INTERACTABLES.filter((d) => d.kind === 'chest').length +
  Object.values(DUNGEONS).reduce(
    (sum, d) =>
      sum + d.interactables.filter((inter) => inter.kind === 'chest').length,
    0,
  );

function buildHero(
  slotIndex: number,
  classId: HeroClassId,
  name: string,
  skinColor: string,
  tunicColor: string,
  pantsColor: string,
  level = 1,
  promoted = false,
): HeroMember {
  const def = HERO_CLASSES[classId];
  const hpMult = getConfig('partyHpMultiplier');
  const lvlBonus = Math.max(0, level - 1);
  const p = promoted ? def.promotionBonus : null;
  const maxHp = Math.round(
    (def.baseHp + def.growthHp * lvlBonus + (p?.hp ?? 0)) * hpMult,
  );
  const maxMp = def.baseMp + def.growthMp * lvlBonus + (p?.mp ?? 0);
  return {
    id: `hero-${slotIndex}`,
    slotIndex,
    name: name.trim() || DEFAULT_HERO_NAMES[classId][slotIndex % 4],
    classId,
    promoted,
    skinColor,
    tunicColor,
    pantsColor,
    level,
    xp: 0,
    xpToNext: 45 + lvlBonus * 35,
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    atk: def.baseAtk + def.growthAtk * lvlBonus + (p?.atk ?? 0),
    def: def.baseDef + def.growthDef * lvlBonus + (p?.def ?? 0),
    mag: def.baseMag + def.growthMag * lvlBonus + (p?.mag ?? 0),
    spd: def.baseSpd + def.growthSpd * lvlBonus + (p?.spd ?? 0),
    weaponId: null,
    armorId: null,
    accessoryId: null,
    defending: false,
    atkBuffTurns: 0,
    defBuffTurns: 0,
  };
}

function createDefaultParty(startLevel = 1): HeroMember[] {
  const heroLvl =
    startLevel === 1 ? 1 : startLevel === 2 ? 3 : startLevel === 3 ? 5 : 6;
  const preset: HeroClassId[] = ['fighter', 'mage', 'cleric', 'rogue'];
  return preset.map((cls, i) => {
    const def = HERO_CLASSES[cls];
    return buildHero(
      i,
      cls,
      DEFAULT_HERO_NAMES[cls][0],
      SKIN_PALETTE[i % SKIN_PALETTE.length],
      def.defaultTunic,
      def.defaultPants,
      heroLvl,
      false,
    );
  });
}

function getHeroStatBreakdown(hero: HeroMember) {
  const weapon = ARMORY_GEAR.find((g) => g.id === hero.weaponId) ?? null;
  const armor = ARMORY_GEAR.find((g) => g.id === hero.armorId) ?? null;
  const accessory =
    ARMORY_GEAR.find((g) => g.id === hero.accessoryId) ?? null;
  const gearAtk =
    (weapon?.atkBonus ?? 0) +
    (armor?.atkBonus ?? 0) +
    (accessory?.atkBonus ?? 0);
  const gearDef =
    (weapon?.defBonus ?? 0) +
    (armor?.defBonus ?? 0) +
    (accessory?.defBonus ?? 0);
  const gearMag =
    (weapon?.magBonus ?? 0) +
    (armor?.magBonus ?? 0) +
    (accessory?.magBonus ?? 0);
  const gearSpd =
    (weapon?.spdBonus ?? 0) +
    (armor?.spdBonus ?? 0) +
    (accessory?.spdBonus ?? 0);
  const gearHp =
    (weapon?.hpBonus ?? 0) +
    (armor?.hpBonus ?? 0) +
    (accessory?.hpBonus ?? 0);
  const gearMp =
    (weapon?.mpBonus ?? 0) +
    (armor?.mpBonus ?? 0) +
    (accessory?.mpBonus ?? 0);
  const baseMaxHp = Math.max(10, hero.maxHp - gearHp);
  const atk = Math.round(
    (hero.atk + gearAtk) * (hero.atkBuffTurns > 0 ? 1.35 : 1),
  );
  const def = Math.round(
    (hero.def + gearDef) * (hero.defBuffTurns > 0 ? 1.4 : 1),
  );
  const mag = hero.mag + gearMag;
  const spd = hero.spd + gearSpd;
  return {
    weapon,
    armor,
    accessory,
    baseMaxHp,
    gearHp,
    gearMp,
    gearAtk,
    gearDef,
    gearMag,
    gearSpd,
    atk,
    def,
    mag,
    spd,
  };
}

function appendBattleLog(prev: string[], nextLine: string): string[] {
  return [...prev, nextLine].slice(-3);
}

function getHeroTotalStats(hero: HeroMember) {
  const b = getHeroStatBreakdown(hero);
  return {
    atk: b.atk,
    def: b.def,
    mag: b.mag,
    spd: b.spd,
  };
}

function spawnEnemyInstance(
  archetype: EnemyArchetype,
  uid: string,
  suffix = '',
): BattleEnemy {
  const tpl = ENEMY_TEMPLATES[archetype];
  const maxShields = tpl.isBoss
    ? tpl.region === 1
      ? 4
      : tpl.region === 2
        ? 5
        : tpl.region === 3
          ? 6
          : 7
    : tpl.region === 1
      ? 2
      : tpl.region === 2
        ? 3
        : 4;
  return {
    uid,
    templateId: archetype,
    name: suffix ? `${tpl.name} ${suffix}` : tpl.name,
    isBoss: Boolean(tpl.isBoss),
    hp: tpl.maxHp,
    maxHp: tpl.maxHp,
    atk: tpl.atk,
    def: tpl.def,
    spd: tpl.spd,
    xpReward: tpl.xpReward,
    goldReward: tpl.goldReward,
    scoreReward: tpl.scoreReward,
    primaryColor: tpl.primaryColor,
    accentColor: tpl.accentColor,
    scale: tpl.scale,
    specialName: tpl.specialName,
    specialChance: tpl.specialChance,
    weaknesses: tpl.weaknesses ? [...tpl.weaknesses] : [],
    resistances: tpl.resistances ? [...tpl.resistances] : [],
    shields: maxShields,
    maxShields,
    brokenTurns: 0,
    poisonTurns: 0,
    chargingSpecial: false,
  };
}

function getElementMultiplier(
  enemy: BattleEnemy,
  element?: ElementType,
): {mult: number; tag: 'WEAK' | 'RESIST' | null} {
  if (!element) return {mult: 1, tag: null};
  if (enemy.weaknesses.includes(element)) return {mult: 1.5, tag: 'WEAK'};
  if (enemy.resistances.includes(element)) return {mult: 0.65, tag: 'RESIST'};
  return {mult: 1, tag: null};
}

function getCardinalDirection(dx: number, dz: number): string {
  const angle = Math.atan2(dx, -dz); // 0 = North (-Z), PI/2 = East (+X), -PI/2 = West (-X)
  const deg = (angle * 180) / Math.PI;
  if (deg >= -22.5 && deg < 22.5) return 'N';
  if (deg >= 22.5 && deg < 67.5) return 'NE';
  if (deg >= 67.5 && deg < 112.5) return 'E';
  if (deg >= 112.5 && deg < 157.5) return 'SE';
  if (deg >= 157.5 || deg < -157.5) return 'S';
  if (deg >= -157.5 && deg < -112.5) return 'SW';
  if (deg >= -112.5 && deg < -67.5) return 'W';
  return 'NW';
}

function formatStatDelta(label: string, delta: number) {
  if (delta === 0) return null;
  const sign = delta > 0 ? '+' : '';
  return {
    text: `${sign}${delta} ${label}`,
    positive: delta > 0,
  };
}

const DEFAULT_SIDE_QUESTS: Record<SideQuestId, number> = {
  quest_ancient_crest: 0,
  quest_ember_draught: 0,
  quest_frost_stalker: 0,
};

function applyXpToParty(
  curParty: HeroMember[],
  xpAmt: number,
): {nextParty: HeroMember[]; leveledCallouts: string[]} {
  const leveledCallouts: string[] = [];
  const hpMult = getConfig('partyHpMultiplier');
  const nextParty = curParty.map((h) => {
    const hero = {...h, xp: h.xp + xpAmt};
    const def = HERO_CLASSES[hero.classId];
    while (hero.xp >= hero.xpToNext) {
      hero.xp -= hero.xpToNext;
      hero.level += 1;
      hero.xpToNext = 45 + (hero.level - 1) * 35;
      const addHp = Math.round(def.growthHp * hpMult);
      hero.maxHp += addHp;
      hero.hp = hero.maxHp;
      hero.maxMp += def.growthMp;
      hero.mp = hero.maxMp;
      hero.atk += def.growthAtk;
      hero.def += def.growthDef;
      hero.mag += def.growthMag;
      hero.spd += def.growthSpd;
      const unlockedSkill = def.skills.find(
        (sk) => sk.unlockLevel === hero.level,
      );
      leveledCallouts.push(
        unlockedSkill
          ? `${hero.name} Lv${hero.level} (+${unlockedSkill.name}!)`
          : `${hero.name} Lv${hero.level}`,
      );
    }
    return hero;
  });
  return {nextParty, leveledCallouts};
}

function generateEncounter(
  region: 1 | 2 | 3 | 4,
  bossRegion?: 1 | 2 | 3 | 4,
  dungeonId?: DungeonId,
  isMiniBoss = false,
  biome: 'standard' | 'ocean' | 'frostpeak' | 'atoll' = 'standard',
  secretBossId?: SecretBossId,
  questHuntId?: SideQuestId,
): BattleEnemy[] {
  if (secretBossId) {
    const sb = SECRET_BOSSES[secretBossId];
    return [spawnEnemyInstance(sb.archetype, 'e-0')];
  }
  if (questHuntId === 'quest_frost_stalker') {
    return [
      spawnEnemyInstance('wolf', 'e-0'),
      spawnEnemyInstance('frost_stalker', 'e-1'),
    ];
  }
  if (isMiniBoss && dungeonId) {
    const d = DUNGEONS[dungeonId];
    const lead = spawnEnemyInstance(d.miniBossArchetype, 'e-0');
    lead.name = d.miniBossName;
    lead.isBoss = true;
    lead.maxHp = Math.round(lead.maxHp * 1.95);
    lead.hp = lead.maxHp;
    lead.atk = Math.round(lead.atk * 1.22);
    lead.def = Math.round(lead.def * 1.15);
    lead.goldReward = Math.round(lead.goldReward * 2.4);
    lead.xpReward = Math.round(lead.xpReward * 2.2);
    lead.scoreReward = Math.round(lead.scoreReward * 2.5);
    lead.maxShields = d.region + 3;
    lead.shields = lead.maxShields;
    lead.scale = Math.max(lead.scale, 1.32);
    const escortArch = d.encounterPool[0] ?? 'slime';
    const escort = spawnEnemyInstance(escortArch, 'e-1');
    escort.name = `${d.encounterPrefix} ${escort.name}`;
    return [escort, lead];
  }

  if (bossRegion === 1) {
    return [
      spawnEnemyInstance('slime', 'e-0'),
      spawnEnemyInstance('moss_boss', 'e-1'),
    ];
  }
  if (bossRegion === 2) {
    return [
      spawnEnemyInstance('skeleton', 'e-0'),
      spawnEnemyInstance('warlord_boss', 'e-1'),
    ];
  }
  if (bossRegion === 3) {
    return [spawnEnemyInstance('wyvern_boss', 'e-0')];
  }
  if (bossRegion === 4) {
    return [
      spawnEnemyInstance('drake', 'e-0'),
      spawnEnemyInstance('overlord_boss', 'e-1'),
    ];
  }

  if (dungeonId) {
    const d = DUNGEONS[dungeonId];
    const count = randomInt(2, 3);
    const letters = ['A', 'B', 'C'];
    return Array.from({length: count}, (_, i) => {
      const pick =
        d.encounterPool[randomInt(0, d.encounterPool.length - 1)];
      const en = spawnEnemyInstance(pick, `e-${i}`, count > 1 ? letters[i] : '');
      en.name = `${d.encounterPrefix} ${en.name}`;
      en.maxHp = Math.round(en.maxHp * 1.12);
      en.hp = en.maxHp;
      en.goldReward = Math.round(en.goldReward * 1.2);
      en.xpReward = Math.round(en.xpReward * 1.2);
      return en;
    });
  }

  if (biome === 'ocean') {
    const seaPool: EnemyArchetype[] = ['sea_serpent', 'kraken_spawn'];
    const count = randomInt(2, 3);
    const letters = ['A', 'B', 'C'];
    return Array.from({length: count}, (_, i) => {
      const pick = seaPool[randomInt(0, seaPool.length - 1)];
      return spawnEnemyInstance(pick, `e-${i}`, count > 1 ? letters[i] : '');
    });
  }

  const pools: Record<1 | 2 | 3 | 4, EnemyArchetype[]> = {
    1: ['slime', 'wolf', 'goblin'],
    2: ['goblin', 'skeleton', 'golem'],
    3: ['skeleton', 'golem', 'drake'],
    4: ['golem', 'drake'],
  };
  const pool =
    biome === 'frostpeak'
      ? (['golem', 'drake', 'sea_serpent'] as EnemyArchetype[])
      : biome === 'atoll'
        ? (['skeleton', 'golem', 'kraken_spawn'] as EnemyArchetype[])
        : pools[region];
  const count = randomInt(2, 3);
  const letters = ['A', 'B', 'C'];
  return Array.from({length: count}, (_, i) => {
    const pick = pool[randomInt(0, pool.length - 1)];
    return spawnEnemyInstance(pick, `e-${i}`, count > 1 ? letters[i] : '');
  });
}

function computeTurnOrder(party: HeroMember[], enemies: BattleEnemy[]) {
  const entries: Array<{side: 'hero' | 'enemy'; id: string; spd: number}> = [];
  for (const h of party) {
    if (h.hp > 0) {
      const spd = getHeroTotalStats(h).spd;
      entries.push({side: 'hero', id: h.id, spd: spd + Math.random() * 2});
    }
  }
  for (const e of enemies) {
    if (e.hp > 0) entries.push({side: 'enemy', id: e.uid, spd: e.spd + Math.random() * 2});
  }
  entries.sort((a, b) => b.spd - a.spd);
  return entries.map(({side, id}) => ({side, id}));
}

// ============================================================================
// MAIN APPLICATION
// ============================================================================

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, TOTAL_LEVELS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);

  // Pause / Menu overlays (separate from gameState.status so 3D canvas stays live)
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isPartyMenuOpen, setIsPartyMenuOpen] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [partySheetHeroIdx, setPartySheetHeroIdx] = useState(0);
  const [partyModalTab, setPartyModalTab] = useState<
    'character' | 'quests' | 'lore' | 'bestiary'
  >('character');
  const [battleSpeed, setBattleSpeed] = useState<1 | 2>(1);
  const [autoBattle, setAutoBattle] = useState(false);
  const [focusedBattleCmd, setFocusedBattleCmd] = useState<
    'attack' | 'skill' | 'item' | 'defend' | 'flee'
  >('attack');
  const [inspectedSkillId, setInspectedSkillId] = useState<string | null>(null);
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [focusedTargetIdx, setFocusedTargetIdx] = useState<number>(0);
  const [focusedStartKey, setFocusedStartKey] = useState<
    'continue' | 'quick' | 'custom' | 'controls'
  >('quick');
  const [focusedMainMenuKey, setFocusedMainMenuKey] = useState<string>('resume');
  const [armoryTab, setArmoryTab] = useState<'buy' | 'sell'>('buy');
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState<number>(0.75);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const [sprintToggle, setSprintToggle] = useState(false);
  const sprintToggleRef = useRef(sprintToggle);
  sprintToggleRef.current = sprintToggle;

  useTouchReset(
    touchRef,
    gameState.status,
    showTouchControls,
    isGameMenuOpen || isPartyMenuOpen || isMapOpen,
  );

  // --- RPG STATE ---
  const [mode, setMode] = useState<RpgMode>('PARTY_CREATE');
  const [party, setParty] = useState<HeroMember[]>(() =>
    createDefaultParty(startLevel),
  );
  const [gold, setGold] = useState<number>(() => getConfig('startingGold'));
  const [inventory, setInventory] = useState<Record<string, number>>({
    potion: 3,
    elixir: 2,
    feather: 1,
    fire_bomb: 1,
  });
  const [gearStash, setGearStash] = useState<Record<string, number>>({});
  const [openedChests, setOpenedChests] = useState<string[]>([]);
  const [usedCampfires, setUsedCampfires] = useState<string[]>([]);
  const [discoveredCampfires, setDiscoveredCampfires] = useState<string[]>([]);
  const [discoveredTowns, setDiscoveredTowns] = useState<string[]>([
    'alderbrook',
  ]);
  const [activeDungeon, setActiveDungeon] = useState<DungeonId | null>(null);
  const [overworldReturnPos, setOverworldReturnPos] = useState<
    [number, number] | null
  >(null);
  const [unlockedDungeonDoors, setUnlockedDungeonDoors] = useState<string[]>(
    [],
  );
  const [activatedDungeonSwitches, setActivatedDungeonSwitches] = useState<
    string[]
  >([]);
  const [openedSecretWalls, setOpenedSecretWalls] = useState<string[]>([]);
  const [usedDungeonSprings, setUsedDungeonSprings] = useState<string[]>([]);
  const [defeatedMiniBosses, setDefeatedMiniBosses] = useState<string[]>([]);
  const [claimedShrines, setClaimedShrines] = useState<string[]>([]);
  const [sideQuests, setSideQuests] =
    useState<Record<SideQuestId, number>>(DEFAULT_SIDE_QUESTS);
  const [inspectedMonoliths, setInspectedMonoliths] = useState<string[]>([]);
  const [defeatedSecretBosses, setDefeatedSecretBosses] = useState<
    SecretBossId[]
  >([]);
  const [activeVehicle, setActiveVehicle] = useState<VehicleId>('none');
  const [shipPos, setShipPos] = useState<[number, number]>(DEFAULT_SHIP_POS);
  const [airshipPos, setAirshipPos] = useState<[number, number]>(
    DEFAULT_AIRSHIP_POS,
  );
  const [vehicleStatus, setVehicleStatus] = useState<{
    canDockBeach: boolean;
    canLandGrass: boolean;
  }>({canDockBeach: false, canLandGrass: false});
  const [activeShop, setActiveShop] = useState<{
    shopId: ShopId;
    title: string;
    keeperName: string;
    skinColor?: string;
    clothesColor?: string;
    pantsColor?: string;
  }>({
    shopId: 'alderbrook_armory',
    title: 'IRON ANVIL ARMORY',
    keeperName: 'Blacksmith Torin',
    skinColor: '#c98e63',
    clothesColor: '#7f1d1d',
    pantsColor: '#27272a',
  });
  const [activeInn, setActiveInn] = useState<{
    name: string;
    keeperName: string;
    cost: number;
    skinColor?: string;
    clothesColor?: string;
    pantsColor?: string;
  }>({
    name: 'Golden Flagon Inn',
    keeperName: 'Innkeeper Mira',
    cost: getConfig('innCost'),
    skinColor: '#f6d2b5',
    clothesColor: '#b45309',
    pantsColor: '#451a03',
  });
  const [bestiary, setBestiary] = useState<
    Record<string, {seen: number; defeated: number}>
  >({});
  const [bountyProgress, setBountyProgress] = useState<BountyProgress>({
    killsR1: 0,
    killsR2: 0,
    chestsOpened: 0,
    claimedIds: [],
  });
  const [defeatedBosses, setDefeatedBosses] = useState<number[]>(() =>
    startLevel === 2
      ? [1]
      : startLevel === 3
        ? [1, 2]
        : startLevel >= 4
          ? [1, 2, 3]
          : [],
  );
  const [playtimeSec, setPlaytimeSec] = useState<number>(0);
  const [battlesWon, setBattlesWon] = useState<number>(0);
  const [victoryCrowned, setVictoryCrowned] = useState<boolean>(false);
  const [region, setRegion] = useState<WorldRegionId>('town');
  const playerPosRef = useRef<PlayerMapPos>({x: 0, z: 9.5, rotY: 0});
  const [mapPosSnapshot, setMapPosSnapshot] = useState<PlayerMapPos>({
    x: 0,
    z: 9.5,
    rotY: 0,
  });
  const [dangerPct, setDangerPct] = useState(0);
  const [nearbyInteractable, setNearbyInteractable] =
    useState<InteractableDef | null>(null);
  const [dialogueState, setDialogueState] = useState<{
    speaker: string;
    role: string;
    lines: string[];
    page: number;
    isIntro?: boolean;
    npcPortrait?: {
      role:
        | 'mayor'
        | 'inn'
        | 'armory'
        | 'apothecary'
        | 'guard'
        | 'guild_master'
        | 'villager';
      skinColor?: string;
      clothesColor?: string;
      pantsColor?: string;
    };
  } | null>(null);
  const [shopHeroIdx, setShopHeroIdx] = useState(0);
  const [selectedCreatorSlot, setSelectedCreatorSlot] = useState(0);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedGame, setSavedGame] = useState<LocalSaveData | null>(() =>
    readLocalSave(),
  );
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    detail?: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [saveIndicator, setSaveIndicator] = useState<{
    label: string;
    kind: 'auto' | 'manual';
  } | null>(null);
  const [regionBanner, setRegionBanner] = useState<{
    id: number;
    name: string;
    subtitle: string;
    accent: string;
  } | null>(null);
  const [heavyFlash, setHeavyFlash] = useState<{
    color: string;
    ultimate?: boolean;
    id: number;
  } | null>(null);
  const flashIdRef = useRef(1);
  const [teleportRequest, setTeleportRequest] = useState<TeleportRequest>({
    token: 0,
    x: 0,
    z: 9.5,
  });
  const [showControlHint, setShowControlHint] = useState(true);

  const partyCreatorRef = useRef<HTMLDivElement>(null);
  useOverlayFocusNavigation(
    partyCreatorRef,
    gameState.status === 'PLAYING' &&
      mode === 'PARTY_CREATE' &&
      !isGameMenuOpen &&
      !isHowToPlayOpen,
  );

  const partyRef = useRef(party);
  partyRef.current = party;
  const battleRef = useRef(battle);
  battleRef.current = battle;
  const vfxIdRef = useRef(1);
  const regionBannerIdRef = useRef(1);
  const battleTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const saveIndicatorTimerRef = useRef<number | null>(null);
  const regionBannerTimerRef = useRef<number | null>(null);
  const heavyFlashTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const triggerSaveBadge = useCallback(
    (label: string, kind: 'auto' | 'manual') => {
      setSaveIndicator({label, kind});
      if (saveIndicatorTimerRef.current) {
        window.clearTimeout(saveIndicatorTimerRef.current);
      }
      saveIndicatorTimerRef.current = window.setTimeout(() => {
        setSaveIndicator(null);
        saveIndicatorTimerRef.current = null;
      }, 2500);
    },
    [],
  );

  const handleRegionChange = useCallback((nextRegion: WorldRegionId) => {
    setRegion((prev) => {
      if (prev === nextRegion) return prev;
      if (nextRegion !== 'town') {
        const meta = REGION_LABELS[nextRegion];
        if (meta) {
          const accent =
            nextRegion === 'wilds' ||
            nextRegion === 'briargate' ||
            nextRegion === 'mossback_hollow'
              ? '#15803d'
              : nextRegion === 'ocean' || nextRegion === 'frostpeak_isle'
                ? '#0284c7'
                : nextRegion === 'sunken_atoll'
                  ? '#0d9488'
                  : nextRegion === 'skypass_shrine'
                    ? '#d97706'
                    : nextRegion === 'ruins' ||
                        nextRegion === 'port_mire' ||
                        nextRegion === 'sunken_crypt'
                      ? '#6d28d9'
                      : nextRegion === 'citadel'
                        ? '#a21caf'
                        : '#c2410c';
          setRegionBanner({
            id: ++regionBannerIdRef.current,
            name: meta.name,
            subtitle: meta.subtitle,
            accent,
          });
          if (regionBannerTimerRef.current) {
            window.clearTimeout(regionBannerTimerRef.current);
          }
          regionBannerTimerRef.current = window.setTimeout(() => {
            setRegionBanner(null);
            regionBannerTimerRef.current = null;
          }, 2900);
        }
      }
      return nextRegion;
    });
  }, []);

  const triggerHeavyImpactFlash = useCallback(
    (color: string, ultimate = false) => {
      setHeavyFlash({color, ultimate, id: ++flashIdRef.current});
      if (heavyFlashTimerRef.current) {
        window.clearTimeout(heavyFlashTimerRef.current);
      }
      heavyFlashTimerRef.current = window.setTimeout(
        () => {
          setHeavyFlash(null);
          heavyFlashTimerRef.current = null;
        },
        ultimate ? 420 : 160,
      );
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (battleTimerRef.current) window.clearTimeout(battleTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (saveIndicatorTimerRef.current) {
        window.clearTimeout(saveIndicatorTimerRef.current);
      }
      if (regionBannerTimerRef.current) {
        window.clearTimeout(regionBannerTimerRef.current);
      }
      if (heavyFlashTimerRef.current) {
        window.clearTimeout(heavyFlashTimerRef.current);
      }
    };
  }, []);

  // Auto-hide exploration control hint after 5 seconds
  useEffect(() => {
    if (mode !== 'EXPLORE' || gameState.status !== 'PLAYING') return;
    setShowControlHint(true);
    const id = window.setTimeout(() => setShowControlHint(false), 5000);
    return () => window.clearTimeout(id);
  }, [mode, gameState.status]);

  // Sync level start score for save/resume
  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  // Sync master volume to SFX engine (respecting mute state)
  useEffect(() => {
    gameAudio.setVolume(masterVolume * 0.85);
  }, [masterVolume]);

  const isAllAudioMuted = sfxMuted && musicMuted;

  const toggleAllAudioMute = useCallback(() => {
    const nextMuted = !(sfxMuted && musicMuted);
    setSfxMuted(nextMuted);
    setMusicMuted(nextMuted);
    gameAudio.setMuted(nextMuted);
    if (!nextMuted) {
      gameAudio.playMenuNav();
    }
  }, [sfxMuted, musicMuted]);

  const cycleMasterVolume = useCallback(() => {
    const steps = [0.25, 0.5, 0.75, 1.0];
    const next =
      steps.find((s) => s > masterVolume + 0.01) ?? steps[0];
    setMasterVolume(next);
    if (sfxMuted && musicMuted) {
      setSfxMuted(false);
      setMusicMuted(false);
      gameAudio.setMuted(false);
    }
    gameAudio.setVolume(next * 0.85);
    gameAudio.playMenuNav();
  }, [masterVolume, sfxMuted, musicMuted]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
      gameAudio.playVictoryFanfare();
    } else if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    }
  }, [gameState.status]);

  // Android TV / Host Back-Key Handshake
  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as unknown as Record<string, unknown>).canHandleBackKey =
      canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY', value: canHandleBackKey},
        '*',
      );
    }
  }, [gameState.status]);

  // Unified Escape (Back/Cancel) + Global Keyboard Shortcuts to All Menus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.isContentEditable ||
        Boolean(target?.closest?.('input, textarea, select'));

      // ESC = Universal Back / Cancel across every screen, submenu, and modal
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        if (inInput && target instanceof HTMLElement) {
          target.blur();
          return;
        }
        if (confirmDialog) {
          gameAudio.playMenuNav();
          setConfirmDialog(null);
          return;
        }
        if (isHowToPlayOpen) {
          gameAudio.playMenuNav();
          setIsHowToPlayOpen(false);
          return;
        }
        if (isMapOpen) {
          gameAudio.playMenuNav();
          setIsMapOpen(false);
          return;
        }
        if (isPartyMenuOpen) {
          gameAudio.playMenuNav();
          setIsPartyMenuOpen(false);
          return;
        }
        if (
          gameStateRef.current.status === 'PLAYING' &&
          !isGameMenuOpen &&
          mode === 'BATTLE' &&
          battleRef.current
        ) {
          const curB = battleRef.current;
          if (curB.phase === 'SELECT_TARGET') {
            gameAudio.playMenuNav();
            const backPhase =
              curB.pendingAction?.type === 'skill'
                ? 'SELECT_SKILL'
                : curB.pendingAction?.type === 'item'
                  ? 'SELECT_ITEM'
                  : 'PLAYER_MENU';
            setBattle({
              ...curB,
              phase: backPhase,
              pendingAction: null,
            });
            return;
          }
          if (
            curB.phase === 'SELECT_SKILL' ||
            curB.phase === 'SELECT_ITEM'
          ) {
            gameAudio.playMenuNav();
            setBattle({
              ...curB,
              phase: 'PLAYER_MENU',
              pendingAction: null,
            });
            return;
          }
          if (curB.phase === 'VICTORY_BANNER') {
            gameAudio.playConfirmSelect();
            sharedInputRef.current.actions.confirm = false;
            setBattle(null);
            setMode('EXPLORE');
            return;
          }
        }
        if (
          gameStateRef.current.status === 'PLAYING' &&
          !isGameMenuOpen &&
          (mode === 'DIALOGUE' ||
            mode === 'SHOP_ARMORY' ||
            mode === 'SHOP_APOTHECARY' ||
            mode === 'INN' ||
            mode === 'GUILD_MASTER' ||
            mode === 'BOUNTY_BOARD')
        ) {
          gameAudio.playMenuNav();
          sharedInputRef.current.actions.confirm = false;
          setDialogueState(null);
          setMode('EXPLORE');
          return;
        }
        if (gameStateRef.current.status === 'START') {
          exitChat({}).catch(() => {});
          return;
        }
        if (gameStateRef.current.status === 'PLAYING') {
          gameAudio.playMenuNav();
          Object.assign(sharedInputRef.current, createInitialInputSnapshot());
          setIsGameMenuOpen((prev) => !prev);
        }
        return;
      }

      if (inInput || confirmDialog) return;

      // Space / Enter in Dialogue advances page or closes dialogue cleanly
      if (
        gameStateRef.current.status === 'PLAYING' &&
        mode === 'DIALOGUE' &&
        dialogueState &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        (e.key === 'Enter' ||
          e.code === 'Enter' ||
          e.key === ' ' ||
          e.code === 'Space')
      ) {
        e.preventDefault();
        gameAudio.playMenuNav();
        if (dialogueState.page + 1 < dialogueState.lines.length) {
          setDialogueState({
            ...dialogueState,
            page: dialogueState.page + 1,
          });
        } else {
          sharedInputRef.current.actions.confirm = false;
          setDialogueState(null);
          setMode('EXPLORE');
        }
        return;
      }

      // 1-4 hotkeys to switch heroes inside Guild Ledger or Party Creator
      if (
        gameStateRef.current.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        const slot = Number.parseInt(e.key, 10) - 1;
        if (isPartyMenuOpen && partyModalTab === 'character') {
          e.preventDefault();
          gameAudio.playMenuNav();
          setPartySheetHeroIdx(slot);
          return;
        }
        if (mode === 'PARTY_CREATE') {
          e.preventDefault();
          gameAudio.playMenuNav();
          setSelectedCreatorSlot(slot);
          return;
        }
      }

      // Shortcuts to Menus (active during PLAYING when outside Party Creation)
      if (
        gameStateRef.current.status !== 'PLAYING' ||
        mode === 'PARTY_CREATE'
      ) {
        return;
      }

      const k = e.key.toLowerCase();

      // H = How to Play / Controls
      if (k === 'h') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsHowToPlayOpen((prev) => !prev);
        return;
      }

      if (isHowToPlayOpen) return;

      // C or I = Guild Ledger: Stats & Gear (Heroes)
      if (k === 'c' || k === 'i') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsGameMenuOpen(false);
        setIsMapOpen(false);
        if (isPartyMenuOpen && partyModalTab === 'character') {
          setIsPartyMenuOpen(false);
        } else {
          setPartyModalTab('character');
          setIsPartyMenuOpen(true);
        }
        return;
      }

      // Q or J = Guild Ledger: Quests & Secret Bosses
      if (k === 'q' || k === 'j') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsGameMenuOpen(false);
        setIsMapOpen(false);
        if (isPartyMenuOpen && partyModalTab === 'quests') {
          setIsPartyMenuOpen(false);
        } else {
          setPartyModalTab('quests');
          setIsPartyMenuOpen(true);
        }
        return;
      }

      // L = Guild Ledger: Lore Monoliths
      if (k === 'l') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsGameMenuOpen(false);
        setIsMapOpen(false);
        if (isPartyMenuOpen && partyModalTab === 'lore') {
          setIsPartyMenuOpen(false);
        } else {
          setPartyModalTab('lore');
          setIsPartyMenuOpen(true);
        }
        return;
      }

      // B = Guild Ledger: Bestiary
      if (k === 'b') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsGameMenuOpen(false);
        setIsMapOpen(false);
        if (isPartyMenuOpen && partyModalTab === 'bestiary') {
          setIsPartyMenuOpen(false);
        } else {
          setPartyModalTab('bestiary');
          setIsPartyMenuOpen(true);
        }
        return;
      }

      // M = Realm Map / Dungeon Floor Map
      if (k === 'm') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setIsGameMenuOpen(false);
        setIsPartyMenuOpen(false);
        setMapPosSnapshot({...playerPosRef.current});
        setIsMapOpen((prev) => !prev);
        return;
      }

      // R = Toggle Run/Sprint during Exploration
      if (
        k === 'r' &&
        mode === 'EXPLORE' &&
        !isGameMenuOpen &&
        !isPartyMenuOpen &&
        !isMapOpen
      ) {
        e.preventDefault();
        gameAudio.playMenuNav();
        setSprintToggle((s) => !s);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    confirmDialog,
    isHowToPlayOpen,
    isPartyMenuOpen,
    partyModalTab,
    isMapOpen,
    isGameMenuOpen,
    mode,
    dialogueState,
    exitChat,
  ]);

  // Track Total Playtime cleanly while actively playing (pauses during menus/title/victory)
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      Boolean(confirmDialog)
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setPlaytimeSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameState.status, isGameMenuOpen, isHowToPlayOpen, confirmDialog]);

  // Periodically sync compass / map snapshot without touching useFrame setState
  useEffect(() => {
    if (gameState.status !== 'PLAYING' || mode !== 'EXPLORE') return;
    if (isGameMenuOpen || isHowToPlayOpen) return;
    const id = window.setInterval(() => {
      const cur = playerPosRef.current;
      setMapPosSnapshot((prev) =>
        Math.hypot(prev.x - cur.x, prev.z - cur.z) > 1.2 || isMapOpen
          ? {x: cur.x, z: cur.z, rotY: cur.rotY}
          : prev,
      );
    }, 240);
    return () => window.clearInterval(id);
  }, [gameState.status, mode, isGameMenuOpen, isHowToPlayOpen, isMapOpen]);

  const openGuildMasterIntro = useCallback(() => {
    setDialogueState({
      speaker: 'Guild Master Vance',
      role: 'Alderbrook Guild Hall',
      isIntro: true,
      lines: [
        'Welcome to Alderbrook! Gear up at the Armory and Apothecary, then conquer the three regional shrines: Mossback Hollow, Sunken Crypt, and Volcanic Caldera.\nReturn to me after clearing all three shrines to unlock Class Promotion and soar into the northern Dark Citadel!',
      ],
      page: 0,
      npcPortrait: {
        role: 'guild_master',
        skinColor: '#e0ac84',
        clothesColor: '#4c1d95',
        pantsColor: '#1e1b4b',
      },
    });
    setMode('DIALOGUE');
  }, []);

  // --- GAME INIT / RUN CONTROL ---
  const startRun = useCallback(
    (
      level: number,
      score: number,
      opts?: {entryMode?: 'EXPLORE' | 'PARTY_CREATE'; showIntro?: boolean},
    ) => {
      if (battleTimerRef.current) {
        window.clearTimeout(battleTimerRef.current);
        battleTimerRef.current = null;
      }
      const clampedLevel = Math.min(Math.max(1, level), TOTAL_LEVELS);
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsPartyMenuOpen(false);
      setIsMapOpen(false);
      setPartySheetHeroIdx(0);
      setPartyModalTab('character');
      setAutoBattle(false);
      setArmoryTab('buy');
      setParty(createDefaultParty(clampedLevel));
      setGold(getConfig('startingGold') + (clampedLevel - 1) * 90);
      setInventory({potion: 3, elixir: 2, feather: 1, fire_bomb: 1});
      setGearStash({});
      setOpenedChests([]);
      setUsedCampfires([]);
      setDiscoveredCampfires([]);
      setDiscoveredTowns(['alderbrook']);
      setActiveDungeon(null);
      setOverworldReturnPos(null);
      setUnlockedDungeonDoors([]);
      setActivatedDungeonSwitches([]);
      setOpenedSecretWalls([]);
      setUsedDungeonSprings([]);
      setDefeatedMiniBosses([]);
      setClaimedShrines([]);
      setSideQuests({...DEFAULT_SIDE_QUESTS});
      setInspectedMonoliths([]);
      setDefeatedSecretBosses([]);
      setActiveVehicle('none');
      setShipPos(DEFAULT_SHIP_POS);
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      setBestiary({});
      setBountyProgress({
        killsR1: 0,
        killsR2: 0,
        chestsOpened: 0,
        claimedIds: [],
      });
      setDefeatedBosses(
        clampedLevel === 2
          ? [1]
          : clampedLevel === 3
            ? [1, 2]
            : clampedLevel >= 4
              ? [1, 2, 3]
              : [],
      );
      setPlaytimeSec(0);
      setBattlesWon(0);
      setVictoryCrowned(false);
      setRegion('town');
      setRegionBanner(null);
      setSprintToggle(false);
      playerPosRef.current = {x: 0, z: 9.5, rotY: 0};
      setMapPosSnapshot({x: 0, z: 9.5, rotY: 0});
      setDangerPct(0);
      setNearbyInteractable(null);
      setBattle(null);
      setSelectedCreatorSlot(0);
      if (opts?.showIntro) {
        openGuildMasterIntro();
      } else {
        setDialogueState(null);
        setMode(opts?.entryMode ?? 'PARTY_CREATE');
      }
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
      }));
      setGameKey((prev) => prev + 1);

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk, openGuildMasterIntro],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  // Clean Game Over recovery: Revive at Alderbrook Inn (100% HP/MP, keeps all XP/gear/progress, -20% Gold)
  const handleReviveAtInn = useCallback(() => {
    if (battleTimerRef.current) {
      window.clearTimeout(battleTimerRef.current);
      battleTimerRef.current = null;
    }
    const penalty = Math.floor(gold * 0.2);
    const nextGold = Math.max(0, gold - penalty);
    const revivedParty = partyRef.current.map((h) => ({
      ...h,
      hp: h.maxHp,
      mp: h.maxMp,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));

    // Cleanly park any active vehicle back at its safe home dock/meadow if needed
    if (activeVehicle === 'ship') {
      setShipPos(DEFAULT_SHIP_POS);
      setActiveVehicle('none');
    } else if (activeVehicle === 'airship') {
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setActiveVehicle('none');
    }

    const innCourtyard: PlayerMapPos = {x: 6.8, z: 13.0, rotY: 0};
    Object.assign(sharedInputRef.current, createInitialInputSnapshot());
    setParty(revivedParty);
    setGold(nextGold);
    setUsedCampfires([]);
    setActiveDungeon(null);
    setOverworldReturnPos(null);
    setVehicleStatus({canDockBeach: false, canLandGrass: false});
    setRegion('town');
    setRegionBanner(null);
    setBattle(null);
    setDialogueState(null);
    setNearbyInteractable(null);
    setDangerPct(0);
    setIsGameMenuOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    playerPosRef.current = innCourtyard;
    setMapPosSnapshot(innCourtyard);
    setTeleportRequest((prev) => ({
      token: prev.token + 1,
      x: innCourtyard.x,
      z: innCourtyard.z,
    }));
    setMode('EXPLORE');
    setGameState((prev) => ({...prev, status: 'PLAYING'}));
    setGameKey((prev) => prev + 1);
    gameAudio.playPowerupChime();
    showToast(
      penalty > 0
        ? `Revived at Alderbrook Inn! Full HP & MP restored (-${penalty}G, XP & gear kept).`
        : 'Revived at Alderbrook Inn! Full HP & MP restored (XP & gear kept).',
    );
  }, [gold, activeVehicle, showToast]);

  const handleResetSaveData = useCallback(() => {
    clearLocalSave();
    setSavedGame(null);
    setConfirmDialog(null);
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    setActiveDungeon(null);
    setActiveVehicle('none');
    setRegion('town');
    setBattle(null);
    setDialogueState(null);
    setGameState((prev) => ({...prev, status: 'START', level: 1, score: 0}));
    gameAudio.playConfirmSelect();
    showToast('Save data cleared.');
  }, [showToast]);

  const requestStartNewAdventure = useCallback(
    (entryMode: 'EXPLORE' | 'PARTY_CREATE') => {
      const existing = readLocalSave();
      const launch = () => {
        setConfirmDialog(null);
        gameAudio.playConfirmSelect();
        startRun(1, 0, {
          entryMode,
          showIntro: entryMode === 'EXPLORE',
        });
      };
      if (!existing) {
        launch();
        return;
      }
      gameAudio.playMenuNav();
      setConfirmDialog({
        title: 'START NEW GAME?',
        message:
          'You already have a saved adventure. Starting a new game will replace your save the next time you rest or save.',
        detail: `Existing Save: ${existing.locationLabel} · Lv${existing.party[0]?.level ?? 1} · ${existing.gold}G · Boss ${existing.defeatedBosses.length}/4`,
        confirmLabel:
          entryMode === 'EXPLORE' ? 'Start Quick Game' : 'Create New Party',
        danger: true,
        onConfirm: launch,
      });
    },
    [startRun],
  );

  const saveGameToLocal = useCallback(
    (opts?: {
      kind?: 'auto' | 'manual';
      locationLabel?: string;
      partyOverride?: HeroMember[];
      goldOverride?: number;
      usedCampfiresOverride?: string[];
      discoveredCampfiresOverride?: string[];
      regionOverride?: WorldRegionId;
      victoryCrownedOverride?: boolean;
      playerPosOverride?: PlayerMapPos;
      defeatedBossesOverride?: number[];
      battlesWonOverride?: number;
    }) => {
      const targetParty = (opts?.partyOverride ?? partyRef.current).map((h) => ({
        ...h,
        defending: false,
        atkBuffTurns: 0,
        defBuffTurns: 0,
      }));
      const saveRegion = opts?.regionOverride ?? region;
      const locLabel =
        opts?.locationLabel ??
        REGION_LABELS[saveRegion]?.name ??
        'Alderbrook';
      const payload: LocalSaveData = {
        version: 1,
        savedAt: Date.now(),
        locationLabel: locLabel,
        score: gameStateRef.current.score,
        level: gameStateRef.current.level,
        party: targetParty,
        gold: opts?.goldOverride ?? gold,
        inventory: {...inventory},
        gearStash: {...gearStash},
        openedChests: [...openedChests],
        usedCampfires: [...(opts?.usedCampfiresOverride ?? usedCampfires)],
        discoveredCampfires: [
          ...(opts?.discoveredCampfiresOverride ?? discoveredCampfires),
        ],
        discoveredTowns: [...discoveredTowns],
        unlockedDungeonDoors: [...unlockedDungeonDoors],
        activatedDungeonSwitches: [...activatedDungeonSwitches],
        openedSecretWalls: [...openedSecretWalls],
        usedDungeonSprings: [...usedDungeonSprings],
        defeatedMiniBosses: [...defeatedMiniBosses],
        claimedShrines: [...claimedShrines],
        sideQuests: {...sideQuests},
        inspectedMonoliths: [...inspectedMonoliths],
        defeatedSecretBosses: [...defeatedSecretBosses],
        activeDungeon,
        overworldReturnPos,
        activeVehicle,
        shipPos: [shipPos[0], shipPos[1]],
        airshipPos: [airshipPos[0], airshipPos[1]],
        bestiary: {...bestiary},
        bountyProgress: {
          ...bountyProgress,
          claimedIds: [...bountyProgress.claimedIds],
        },
        defeatedBosses: [...(opts?.defeatedBossesOverride ?? defeatedBosses)],
        playtimeSec,
        battlesWon: opts?.battlesWonOverride ?? battlesWon,
        victoryCrowned: opts?.victoryCrownedOverride ?? victoryCrowned,
        region: saveRegion,
        playerPos: {...(opts?.playerPosOverride ?? playerPosRef.current)},
      };
      const ok = writeLocalSave(payload);
      if (ok) {
        setSavedGame(payload);
        triggerSaveBadge(
          opts?.kind === 'auto' ? `AUTO-SAVED · ${locLabel}` : 'GAME SAVED',
          opts?.kind ?? 'manual',
        );
      } else {
        gameAudio.playErrorBuzz();
        showToast('Could not write save to browser storage.');
      }
      return ok;
    },
    [
      region,
      gold,
      inventory,
      gearStash,
      openedChests,
      usedCampfires,
      discoveredCampfires,
      discoveredTowns,
      unlockedDungeonDoors,
      activatedDungeonSwitches,
      openedSecretWalls,
      usedDungeonSprings,
      defeatedMiniBosses,
      claimedShrines,
      sideQuests,
      inspectedMonoliths,
      defeatedSecretBosses,
      activeDungeon,
      overworldReturnPos,
      activeVehicle,
      shipPos,
      airshipPos,
      bestiary,
      bountyProgress,
      defeatedBosses,
      playtimeSec,
      battlesWon,
      victoryCrowned,
      triggerSaveBadge,
      showToast,
    ],
  );

  // Post-game return: Save the Victory Crown icon onto the file and let players keep exploring!
  const handleKeepExploring = useCallback(() => {
    const crownedParty = partyRef.current.map((h) => ({
      ...h,
      hp: h.maxHp,
      mp: h.maxMp,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));
    const townPos: PlayerMapPos = {x: 0, z: 9.5, rotY: 0};
    const nextBosses = defeatedBosses.includes(4)
      ? defeatedBosses
      : [...defeatedBosses, 4];
    Object.assign(sharedInputRef.current, createInitialInputSnapshot());
    setVictoryCrowned(true);
    setDefeatedBosses(nextBosses);
    setParty(crownedParty);
    setUsedCampfires([]);
    setActiveDungeon(null);
    setOverworldReturnPos(null);
    setActiveVehicle('none');
    setVehicleStatus({canDockBeach: false, canLandGrass: false});
    setRegion('town');
    setRegionBanner(null);
    setBattle(null);
    setDialogueState(null);
    setNearbyInteractable(null);
    setDangerPct(0);
    setIsGameMenuOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    playerPosRef.current = townPos;
    setMapPosSnapshot(townPos);
    setTeleportRequest((prev) => ({
      token: prev.token + 1,
      x: townPos.x,
      z: townPos.z,
    }));
    saveGameToLocal({
      kind: 'auto',
      locationLabel: 'Alderbrook · Crowned',
      partyOverride: crownedParty,
      usedCampfiresOverride: [],
      regionOverride: 'town',
      victoryCrownedOverride: true,
      playerPosOverride: townPos,
      defeatedBossesOverride: nextBosses,
    });
    setMode('EXPLORE');
    setGameState((prev) => ({...prev, status: 'PLAYING'}));
    setGameKey((prev) => prev + 1);
    gameAudio.playPowerupChime();
    showToast(
      'Victory Crown saved! Keep exploring for remaining Side Quests, Lore Monoliths & Island Secret Bosses!',
    );
  }, [defeatedBosses, saveGameToLocal, showToast]);

  const loadSavedGame = useCallback(() => {
    const data = readLocalSave();
    if (!data) {
      gameAudio.playErrorBuzz();
      setSavedGame(null);
      showToast('No valid save file found.');
      return;
    }
    if (battleTimerRef.current) {
      window.clearTimeout(battleTimerRef.current);
      battleTimerRef.current = null;
    }
    const clampedLevel = Math.min(
      Math.max(1, data.level ?? 1),
      TOTAL_LEVELS,
    );
    const loadedScore = Number.isFinite(data.score) ? data.score : 0;
    levelStartScoreRef.current = loadedScore;
    prevLevelRef.current = clampedLevel;
    runWonRef.current = false;
    Object.assign(sharedInputRef.current, createInitialInputSnapshot());
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    setPartySheetHeroIdx(0);
    setPartyModalTab('character');
    setAutoBattle(false);
    setArmoryTab('buy');

    const safeParty = data.party.map((h, idx) => ({
      ...h,
      slotIndex: idx,
      promoted: Boolean(h.promoted),
      accessoryId: h.accessoryId ?? null,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));
    const safePos: PlayerMapPos = {
      x: Number.isFinite(data.playerPos?.x) ? data.playerPos.x : 0,
      z: Number.isFinite(data.playerPos?.z) ? data.playerPos.z : 9.5,
      rotY: Number.isFinite(data.playerPos?.rotY) ? data.playerPos.rotY : 0,
    };

    setParty(safeParty);
    setGold(data.gold ?? getConfig('startingGold'));
    setInventory(
      data.inventory ?? {potion: 3, elixir: 2, feather: 1, fire_bomb: 1},
    );
    setGearStash(data.gearStash ?? {});
    setOpenedChests(Array.isArray(data.openedChests) ? data.openedChests : []);
    setUsedCampfires(
      Array.isArray(data.usedCampfires) ? data.usedCampfires : [],
    );
    setDiscoveredCampfires(
      Array.isArray(data.discoveredCampfires) ? data.discoveredCampfires : [],
    );
    setDiscoveredTowns(
      Array.isArray(data.discoveredTowns) && data.discoveredTowns.length > 0
        ? data.discoveredTowns
        : ['alderbrook'],
    );
    setUnlockedDungeonDoors(
      Array.isArray(data.unlockedDungeonDoors) ? data.unlockedDungeonDoors : [],
    );
    setActivatedDungeonSwitches(
      Array.isArray(data.activatedDungeonSwitches)
        ? data.activatedDungeonSwitches
        : [],
    );
    setOpenedSecretWalls(
      Array.isArray(data.openedSecretWalls) ? data.openedSecretWalls : [],
    );
    setUsedDungeonSprings(
      Array.isArray(data.usedDungeonSprings) ? data.usedDungeonSprings : [],
    );
    setDefeatedMiniBosses(
      Array.isArray(data.defeatedMiniBosses) ? data.defeatedMiniBosses : [],
    );
    setClaimedShrines(
      Array.isArray(data.claimedShrines) ? data.claimedShrines : [],
    );
    setSideQuests({
      ...DEFAULT_SIDE_QUESTS,
      ...(data.sideQuests ?? {}),
    });
    setInspectedMonoliths(
      Array.isArray(data.inspectedMonoliths) ? data.inspectedMonoliths : [],
    );
    setDefeatedSecretBosses(
      Array.isArray(data.defeatedSecretBosses) ? data.defeatedSecretBosses : [],
    );
    setActiveVehicle(data.activeVehicle ?? 'none');
    setShipPos(
      Array.isArray(data.shipPos) && data.shipPos.length === 2
        ? [data.shipPos[0], data.shipPos[1]]
        : DEFAULT_SHIP_POS,
    );
    setAirshipPos(
      Array.isArray(data.airshipPos) && data.airshipPos.length === 2
        ? [data.airshipPos[0], data.airshipPos[1]]
        : DEFAULT_AIRSHIP_POS,
    );
    setVehicleStatus({canDockBeach: false, canLandGrass: false});
    setActiveDungeon(data.activeDungeon ?? null);
    setOverworldReturnPos(data.overworldReturnPos ?? null);
    setBestiary(data.bestiary ?? {});
    setBountyProgress(
      data.bountyProgress ?? {
        killsR1: 0,
        killsR2: 0,
        chestsOpened: 0,
        claimedIds: [],
      },
    );
    setDefeatedBosses(
      Array.isArray(data.defeatedBosses) ? data.defeatedBosses : [],
    );
    setPlaytimeSec(
      typeof data.playtimeSec === 'number' && Number.isFinite(data.playtimeSec)
        ? Math.max(0, Math.floor(data.playtimeSec))
        : 0,
    );
    setBattlesWon(
      typeof data.battlesWon === 'number' && Number.isFinite(data.battlesWon)
        ? Math.max(0, Math.floor(data.battlesWon))
        : 0,
    );
    setVictoryCrowned(
      Boolean(data.victoryCrowned || data.defeatedBosses?.includes(4)),
    );
    setRegion(data.region ?? 'town');
    setRegionBanner(null);
    playerPosRef.current = safePos;
    setMapPosSnapshot(safePos);
    setDangerPct(0);
    setNearbyInteractable(null);
    setDialogueState(null);
    setBattle(null);
    setMode('EXPLORE');
    setGameState((prev) => ({
      ...prev,
      status: 'PLAYING',
      level: clampedLevel,
      score: loadedScore,
    }));
    setGameKey((prev) => prev + 1);
    gameAudio.playPowerupChime();
    showToast(`Loaded Save · ${data.locationLabel}`);

    if (sdk) {
      sdk.startGame();
    }
  }, [sdk, showToast]);

  // Keep Start Screen save preview & cursor focus synced when returning to Start
  useEffect(() => {
    if (gameState.status === 'START') {
      const found = readLocalSave();
      setSavedGame(found);
      setFocusedStartKey(found ? 'continue' : 'quick');
    }
  }, [gameState.status]);

  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in the URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  // ============================================================================
  // PARTY CREATION ACTIONS
  // ============================================================================

  const updateCreatorHero = (
    slotIdx: number,
    patch: Partial<{
      name: string;
      classId: HeroClassId;
      skinColor: string;
      tunicColor: string;
      pantsColor: string;
    }>,
  ) => {
    setParty((prev) =>
      prev.map((h, i) => {
        if (i !== slotIdx) return h;
        const nextClass = patch.classId ?? h.classId;
        const clsDef = HERO_CLASSES[nextClass];
        const nextTunic =
          patch.tunicColor ??
          (patch.classId ? clsDef.defaultTunic : h.tunicColor);
        const nextPants =
          patch.pantsColor ??
          (patch.classId ? clsDef.defaultPants : h.pantsColor);
        const nextName =
          patch.name !== undefined
            ? patch.name
            : patch.classId
              ? DEFAULT_HERO_NAMES[nextClass][i % 4]
              : h.name;
        return buildHero(
          i,
          nextClass,
          nextName,
          patch.skinColor ?? h.skinColor,
          nextTunic,
          nextPants,
          h.level,
        );
      }),
    );
  };

  const applyPartyPreset = (preset: HeroClassId[]) => {
    gameAudio.playMenuNav();
    const lvl = party[0]?.level ?? 1;
    setParty(
      preset.map((cls, i) => {
        const def = HERO_CLASSES[cls];
        return buildHero(
          i,
          cls,
          DEFAULT_HERO_NAMES[cls][i % 4],
          SKIN_PALETTE[i % SKIN_PALETTE.length],
          def.defaultTunic,
          def.defaultPants,
          lvl,
        );
      }),
    );
  };

  // ============================================================================
  // TURN-BASED COMBAT ENGINE
  // ============================================================================

  const startBattle = useCallback(
    (
      regionNum: 1 | 2 | 3 | 4,
      bossRegion?: 1 | 2 | 3 | 4,
      opts?: {
        dungeonId?: DungeonId;
        miniBossId?: string;
        miniBossUnlocksDungeon?: DungeonId;
        biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll';
        secretBossId?: SecretBossId;
        questHuntId?: SideQuestId;
      },
    ) => {
      const isMiniBoss = Boolean(opts?.miniBossId);
      const isSpecialBoss = Boolean(
        bossRegion || isMiniBoss || opts?.secretBossId || opts?.questHuntId,
      );
      const battleBiome = opts?.biome ?? 'standard';
      const enemies = generateEncounter(
        regionNum,
        bossRegion,
        opts?.dungeonId,
        isMiniBoss,
        battleBiome,
        opts?.secretBossId,
        opts?.questHuntId,
      );
      const resetParty = partyRef.current.map((h) => ({
        ...h,
        defending: false,
        atkBuffTurns: 0,
        defBuffTurns: 0,
      }));
      setParty(resetParty);
      // Record encountered creatures in the Guild Bestiary
      setBestiary((prev) => {
        const next = {...prev};
        enemies.forEach((en) => {
          const entry = next[en.templateId] ?? {seen: 0, defeated: 0};
          next[en.templateId] = {...entry, seen: entry.seen + 1};
        });
        return next;
      });
      if (isSpecialBoss) setAutoBattle(false);

      const order = computeTurnOrder(resetParty, enemies);
      const first = order[0];
      const enemyNames = enemies.map((e) => e.name).join(', ');
      const openingLog = opts?.secretBossId
        ? `SECRET BOSS! ${SECRET_BOSSES[opts.secretBossId].name} awakens with crushing power!`
        : opts?.questHuntId
          ? `RARE HUNT! ${enemyNames} lunges across Frostpeak’s snowfields!`
          : bossRegion === 4
            ? `ENDGAME SHOWDOWN! ${enemyNames} rises atop the Dark Citadel!`
            : bossRegion
              ? `DUNGEON BOSS! ${enemyNames} guards the inner sanctum!`
              : isMiniBoss
                ? `MINI-BOSS! ${enemyNames} bars your path!`
                : battleBiome === 'ocean'
                  ? `HIGH SEAS AMBUSH! ${enemyNames} surges beside your ship!`
                  : opts?.dungeonId
                    ? `${DUNGEONS[opts.dungeonId].name} ambush! ${enemyNames} attacks!`
                    : `Wild ambush! ${enemyNames} blocks your path!`;
      const newBattle: BattleState = {
        region: regionNum,
        isBoss: isSpecialBoss,
        isOcean: battleBiome === 'ocean',
        battleBiome,
        bossRegion,
        dungeonId: opts?.dungeonId,
        miniBossId: opts?.miniBossId,
        miniBossUnlocksDungeon: opts?.miniBossUnlocksDungeon,
        secretBossId: opts?.secretBossId,
        questHuntId: opts?.questHuntId,
        enemies,
        turnOrder: order,
        turnCursor: 0,
        phase: first?.side === 'hero' ? 'PLAYER_MENU' : 'ENEMY_TURN',
        pendingAction: null,
        log: openingLog,
        logHistory: [openingLog],
        vfx: null,
      };
      setBattle(newBattle);
      setMode('BATTLE');
      gameAudio.playSwordSlash();
    },
    [],
  );

  // Advance turn cursor or start next round
  const advanceTurn = useCallback(
    (nextParty: HeroMember[], nextEnemies: BattleEnemy[], curBattle: BattleState) => {
      // Check Victory
      if (nextEnemies.every((e) => e.hp <= 0)) {
        const survivorIds = nextParty
          .filter((h) => h.hp > 0)
          .map((h) => h.id);
        const totalGold = nextEnemies.reduce((s, e) => s + e.goldReward, 0);
        const totalXp = Math.round(
          nextEnemies.reduce((s, e) => s + e.xpReward, 0) *
            (assistOnRef.current ? 1.2 : 1),
        );
        const totalScore = nextEnemies.reduce((s, e) => s + e.scoreReward, 0);
        const leveledUpNames: string[] = [];

        const upgradedParty = nextParty.map((h) => {
          const hero = {
            ...h,
            defending: false,
            atkBuffTurns: 0,
            defBuffTurns: 0,
          };
          if (hero.hp <= 0) {
            hero.hp = Math.max(1, Math.round(hero.maxHp * 0.25));
          }
          hero.xp += totalXp;
          const def = HERO_CLASSES[hero.classId];
          const hpMult = getConfig('partyHpMultiplier');
          while (hero.xp >= hero.xpToNext) {
            hero.xp -= hero.xpToNext;
            hero.level += 1;
            hero.xpToNext = 45 + (hero.level - 1) * 35;
            const addHp = Math.round(def.growthHp * hpMult);
            hero.maxHp += addHp;
            hero.hp = hero.maxHp;
            hero.maxMp += def.growthMp;
            hero.mp = hero.maxMp;
            hero.atk += def.growthAtk;
            hero.def += def.growthDef;
            hero.mag += def.growthMag;
            hero.spd += def.growthSpd;
            const unlockedSkill = def.skills.find(
              (sk) => sk.unlockLevel === hero.level,
            );
            leveledUpNames.push(
              unlockedSkill
                ? `${hero.name} Lv${hero.level} (+${unlockedSkill.name}!)`
                : `${hero.name} (Lv ${hero.level})`,
            );
          }
          return hero;
        });

        setParty(upgradedParty);
        setGold((g) => g + totalGold);
        setBattlesWon((b) => b + 1);

        // Update Bestiary defeated counts & Guild Bounty kill progress
        setBestiary((prev) => {
          const next = {...prev};
          nextEnemies.forEach((en) => {
            const entry = next[en.templateId] ?? {seen: 1, defeated: 0};
            next[en.templateId] = {...entry, defeated: entry.defeated + 1};
          });
          return next;
        });
        const defeatedCount = nextEnemies.length;
        if (curBattle.region === 1 || curBattle.region === 2) {
          setBountyProgress((prev) => ({
            ...prev,
            killsR1:
              curBattle.region === 1
                ? prev.killsR1 + defeatedCount
                : prev.killsR1,
            killsR2:
              curBattle.region === 2
                ? prev.killsR2 + defeatedCount
                : prev.killsR2,
          }));
        }

        let unlockedDoorViaMiniBoss = false;
        let shatteredSealViaMiniBoss = false;
        if (curBattle.miniBossId) {
          const mbId = curBattle.miniBossId;
          const nextMiniBosses = defeatedMiniBosses.includes(mbId)
            ? defeatedMiniBosses
            : [...defeatedMiniBosses, mbId];
          setDefeatedMiniBosses(nextMiniBosses);
          if (curBattle.miniBossUnlocksDungeon) {
            const dId = curBattle.miniBossUnlocksDungeon;
            const dDef = DUNGEONS[dId];
            const seals = getBossSealProgress(
              dDef,
              activatedDungeonSwitches,
              nextMiniBosses,
              unlockedDungeonDoors,
            );
            shatteredSealViaMiniBoss = true;
            if (seals.isOpen) {
              setUnlockedDungeonDoors((prev) =>
                prev.includes(dId) ? prev : [...prev, dId],
              );
              unlockedDoorViaMiniBoss = true;
            }
          }
        }

        const droppedItems: string[] = [];
        let clearedSecretBossName: string | null = null;
        if (curBattle.secretBossId) {
          const sb = SECRET_BOSSES[curBattle.secretBossId];
          clearedSecretBossName = sb.name;
          setDefeatedSecretBosses((prev) =>
            prev.includes(sb.id) ? prev : [...prev, sb.id],
          );
          setGearStash((prev) => {
            const next = {...prev};
            for (const wId of sb.dropWeaponIds) {
              next[wId] = (next[wId] ?? 0) + 1;
              const g = ARMORY_GEAR.find((item) => item.id === wId);
              if (g) droppedItems.push(g.name);
            }
            return next;
          });
        }

        // Classic RPG consumable item drops (guaranteed on bosses/mini-bosses, frequent on wild/sea battles)
        const dropChance = curBattle.isBoss ? 1.0 : 0.65;
        if (Math.random() < dropChance) {
          const dropPool =
            curBattle.region >= 3
              ? ['hi_potion', 'grand_elixir', 'feather', 'fire_bomb']
              : curBattle.region === 2 || curBattle.isOcean
                ? ['hi_potion', 'elixir', 'fire_bomb', 'feather']
                : ['potion', 'elixir', 'fire_bomb'];
          const pickedId = dropPool[randomInt(0, dropPool.length - 1)];
          const itemDef = APOTHECARY_ITEMS.find((it) => it.id === pickedId);
          if (itemDef) {
            setInventory((prev) => ({
              ...prev,
              [pickedId]: (prev[pickedId] ?? 0) + 1,
            }));
            droppedItems.push(itemDef.name);
          }
        }

        let completedQuestHunt = false;
        if (curBattle.questHuntId === 'quest_frost_stalker') {
          completedQuestHunt = true;
          setSideQuests((prev) => ({
            ...prev,
            quest_frost_stalker: Math.max(prev.quest_frost_stalker ?? 0, 2),
          }));
        }

        const bossCleared = curBattle.bossRegion;
        let isFinalWin = false;
        let unlockedPromotionNow = false;
        if (bossCleared) {
          setDefeatedBosses((prev) => {
            const next = prev.includes(bossCleared)
              ? prev
              : [...prev, bossCleared];
            if (
              bossCleared <= 3 &&
              [1, 2, 3].every((id) => next.includes(id)) &&
              !upgradedParty.every((h) => h.promoted)
            ) {
              unlockedPromotionNow = true;
            }
            return next;
          });
          if (bossCleared === 4) {
            isFinalWin = true;
          }
        }

        if (isFinalWin) {
          setVictoryCrowned(true);
          setGameState((prev) => ({
            ...prev,
            score: prev.score + totalScore,
            status: 'VICTORY',
          }));
          setBattle(null);
          setMode('EXPLORE');
          return;
        }

        setGameState((prev) => ({
          ...prev,
          score: prev.score + totalScore,
          level:
            bossCleared && bossCleared < TOTAL_LEVELS
              ? Math.max(prev.level, bossCleared + 1)
              : prev.level,
        }));

        if (
          leveledUpNames.length > 0 ||
          bossCleared ||
          clearedSecretBossName ||
          completedQuestHunt
        ) {
          gameAudio.playLevelUpFanfare();
        } else {
          gameAudio.playVictoryFanfare();
        }

        const winLog = clearedSecretBossName
          ? `SECRET BOSS VANQUISHED! ${clearedSecretBossName} dropped ${droppedItems.join(' & ')} into your Stash!`
          : completedQuestHunt
            ? 'Glacial Stalker defeated! Obtained Rimefang Trophy — return to Watchwoman Nera in Port Mire!'
            : unlockedPromotionNow
              ? 'All 3 Dungeons Cleared! Visit Guild Master Vance in Alderbrook for Class Promotion & the Guild Airship!'
              : bossCleared === 2
                ? 'Bone Warlord Defeated! The Sailing Ship is now unlocked at Port Mire Pier!'
                : bossCleared && curBattle.dungeonId
                  ? `${DUNGEONS[curBattle.dungeonId].name} Cleared! An Exit Portal has appeared in the north sanctum!`
                  : bossCleared
                    ? `Boss Shrine ${bossCleared} Cleared! Earned ${totalGold}g & ${totalXp} XP!`
                    : unlockedDoorViaMiniBoss
                      ? `Mini-Boss Defeated! All seals shattered — the Boss Sanctum Gate is now OPEN!`
                      : shatteredSealViaMiniBoss
                        ? `Mini-Boss Defeated! One Sanctum Seal shattered — check the Dungeon Map for remaining seals!`
                        : `Victory! Earned ${totalGold}g, ${totalXp} XP, and +${totalScore} Valor!`;
        setBattle({
          ...curBattle,
          enemies: nextEnemies,
          phase: 'VICTORY_BANNER',
          pendingAction: null,
          log: winLog,
          logHistory: appendBattleLog(curBattle.logHistory, winLog),
          rewards: {
            gold: totalGold,
            xp: totalXp,
            score: totalScore,
            leveledUpNames,
            bossCleared,
            droppedItems: droppedItems.length > 0 ? droppedItems : undefined,
            survivorIds,
          },
        });
        return;
      }

      // Check Defeat
      if (nextParty.every((h) => h.hp <= 0)) {
        setParty(nextParty);
        setBattle(null);
        setMode('EXPLORE');
        setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
        return;
      }

      // Find next living actor in current turn order or recompute new round
      let cursor = curBattle.turnCursor + 1;
      let order = curBattle.turnOrder;
      let updatedParty = nextParty;
      let updatedEnemies = nextEnemies;

      const isAlive = (entry: {side: 'hero' | 'enemy'; id: string}) =>
        entry.side === 'hero'
          ? (updatedParty.find((h) => h.id === entry.id)?.hp ?? 0) > 0
          : (updatedEnemies.find((e) => e.uid === entry.id)?.hp ?? 0) > 0;

      while (cursor < order.length && !isAlive(order[cursor])) {
        cursor++;
      }

      if (cursor >= order.length) {
        // New round: decrement buffs & defending flags
        updatedParty = updatedParty.map((h) => ({
          ...h,
          defending: false,
          atkBuffTurns: Math.max(0, h.atkBuffTurns - 1),
          defBuffTurns: Math.max(0, h.defBuffTurns - 1),
        }));
        order = computeTurnOrder(updatedParty, updatedEnemies);
        cursor = 0;
      }

      const nextActor = order[cursor];
      setParty(updatedParty);
      setBattle({
        ...curBattle,
        enemies: updatedEnemies,
        turnOrder: order,
        turnCursor: cursor,
        phase: nextActor?.side === 'hero' ? 'PLAYER_MENU' : 'ENEMY_TURN',
        pendingAction: null,
      });
    },
    [activatedDungeonSwitches, defeatedMiniBosses, unlockedDungeonDoors],
  );

  // Automated enemy turn execution (transitions ENEMY_TURN -> RESOLVING once)
  const battlePhase = battle?.phase;
  const battleTurnCursor = battle?.turnCursor;
  const battleVfxId = battle?.vfx?.id;

  useEffect(() => {
    if (mode !== 'BATTLE' || battlePhase !== 'ENEMY_TURN') return;
    if (isGameMenuOpen || isHowToPlayOpen || isPartyMenuOpen || isMapOpen) return;

    const timerId = window.setTimeout(() => {
      const curParty = partyRef.current;
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.phase !== 'ENEMY_TURN') return;

      const actor = curBattle.turnOrder[curBattle.turnCursor];
      if (!actor || actor.side !== 'enemy') {
        advanceTurn(curParty, curBattle.enemies, curBattle);
        return;
      }

      const enemyIdx = curBattle.enemies.findIndex((e) => e.uid === actor.id);
      const enemy = curBattle.enemies[enemyIdx];
      if (!enemy || enemy.hp <= 0) {
        advanceTurn(curParty, curBattle.enemies, curBattle);
        return;
      }

      // Handle poison damage first
      const workingEnemies = curBattle.enemies.map((e) => ({...e}));
      const activeEnemy = workingEnemies[enemyIdx];
      if (activeEnemy.poisonTurns > 0) {
        const psnDmg = Math.max(6, Math.round(activeEnemy.maxHp * 0.08));
        activeEnemy.hp = Math.max(0, activeEnemy.hp - psnDmg);
        activeEnemy.poisonTurns -= 1;
        if (activeEnemy.hp <= 0) {
          gameAudio.playMeleePunch();
          const vfxId = ++vfxIdRef.current;
          const psnLog = `${activeEnemy.name} succumbed to venom!`;
          setBattle({
            ...curBattle,
            enemies: workingEnemies,
            phase: 'RESOLVING',
            log: psnLog,
            logHistory: appendBattleLog(curBattle.logHistory, psnLog),
            vfx: {
              id: vfxId,
              actorSide: 'enemy',
              actorIndex: enemyIdx,
              targetSide: 'enemy',
              targetIndex: enemyIdx,
              color: '#a855f7',
              kind: 'spell',
              element: 'poison',
              text: `-${psnDmg} PSN`,
              textColor: '#e879f9',
              timestamp: performance.now(),
            },
          });
          return;
        }
      }

      // Shield Broken enemy skips its turn and restores shields after recovering
      if (activeEnemy.brokenTurns > 0) {
        activeEnemy.brokenTurns -= 1;
        if (activeEnemy.brokenTurns <= 0) {
          activeEnemy.shields = activeEnemy.maxShields;
        }
        const stunLog = `${activeEnemy.name} is Shield Broken and loses its turn!`;
        const vfxId = ++vfxIdRef.current;
        gameAudio.playShieldBlock();
        setBattle({
          ...curBattle,
          enemies: workingEnemies,
          phase: 'RESOLVING',
          log: stunLog,
          logHistory: appendBattleLog(curBattle.logHistory, stunLog),
          vfx: {
            id: vfxId,
            actorSide: 'enemy',
            actorIndex: enemyIdx,
            targetSide: 'enemy',
            targetIndex: enemyIdx,
            color: '#fb923c',
            kind: 'buff',
            text: 'STUNNED',
            textColor: '#fb923c',
            timestamp: performance.now(),
          },
        });
        return;
      }

      const livingIndices = curParty
        .map((h, i) => (h.hp > 0 ? i : -1))
        .filter((i) => i >= 0);
      if (livingIndices.length === 0) {
        advanceTurn(curParty, workingEnemies, curBattle);
        return;
      }

      // Boss Charge Telegraph: warns 1 turn ahead before heavy party-wide AoE!
      const wasCharging = Boolean(activeEnemy.chargingSpecial);
      if (
        activeEnemy.isBoss &&
        !wasCharging &&
        Math.random() < activeEnemy.specialChance
      ) {
        activeEnemy.chargingSpecial = true;
        const telegraphLog = `WARNING! ${activeEnemy.name} is charging ${activeEnemy.specialName}! Brace with Defend or Aegis!`;
        const vfxId = ++vfxIdRef.current;
        gameAudio.playErrorBuzz();
        setBattle({
          ...curBattle,
          enemies: workingEnemies,
          phase: 'RESOLVING',
          log: telegraphLog,
          logHistory: appendBattleLog(curBattle.logHistory, telegraphLog),
          vfx: {
            id: vfxId,
            actorSide: 'enemy',
            actorIndex: enemyIdx,
            targetSide: 'enemy',
            targetIndex: enemyIdx,
            color: '#f97316',
            kind: 'buff',
            text: 'CHARGING!',
            textColor: '#fb923c',
            timestamp: performance.now(),
          },
        });
        return;
      }

      const isBossAoe = activeEnemy.isBoss && wasCharging;
      if (wasCharging) {
        activeEnemy.chargingSpecial = false;
      }
      const useSpecial =
        isBossAoe ||
        (!activeEnemy.isBoss && Math.random() < activeEnemy.specialChance);
      const dmgScale =
        getConfig('enemyDamageMultiplier') * (assistOnRef.current ? 0.8 : 1.0);

      let logText = '';
      let targetIdx: number | 'all' =
        livingIndices[randomInt(0, livingIndices.length - 1)];

      const nextParty = curParty.map((h, i) => {
        if (h.hp <= 0) return h;
        if (!isBossAoe && i !== targetIdx) return h;
        const stats = getHeroTotalStats(h);
        const powerMult = isBossAoe ? 1.48 : useSpecial ? 1.28 : 1.0;
        const raw =
          activeEnemy.atk * powerMult * dmgScale - stats.def * 0.55;
        const defendFactor = h.defending ? 0.42 : 1.0;
        const dmg = Math.max(
          3,
          Math.round((raw + randomInt(-2, 3)) * defendFactor),
        );
        return {...h, hp: Math.max(0, h.hp - dmg)};
      });

      if (isBossAoe) {
        targetIdx = 'all';
        logText = `${activeEnemy.name} unleashes ${activeEnemy.specialName} on the whole party!`;
        gameAudio.playSpellCast();
      } else {
        const targetHero = curParty[targetIdx as number];
        const dealt = targetHero.hp - nextParty[targetIdx as number].hp;
        logText = `${activeEnemy.name} uses ${
          useSpecial ? activeEnemy.specialName : 'Strike'
        } on ${targetHero.name} for ${dealt} dmg!`;
        if (targetHero.defending) {
          gameAudio.playShieldBlock();
        } else {
          gameAudio.playMeleePunch();
        }
      }

      const enemySpecialElement: ElementType | undefined = useSpecial
        ? activeEnemy.templateId === 'drake' ||
          activeEnemy.templateId === 'wyvern_boss' ||
          activeEnemy.templateId === 'overlord_boss'
          ? 'fire'
          : activeEnemy.templateId === 'frost_stalker' ||
              activeEnemy.templateId === 'frost_sovereign_boss'
            ? 'ice'
            : activeEnemy.templateId === 'slime' ||
                activeEnemy.templateId === 'moss_boss' ||
                activeEnemy.templateId === 'kraken_spawn' ||
                activeEnemy.templateId === 'abyssal_leviathan_boss'
              ? 'poison'
              : 'steel'
        : 'steel';

      const vfxId = ++vfxIdRef.current;
      const hitBattle: BattleState = {
        ...curBattle,
        enemies: workingEnemies,
        phase: 'RESOLVING',
        log: logText,
        logHistory: appendBattleLog(curBattle.logHistory, logText),
        vfx: {
          id: vfxId,
          actorSide: 'enemy',
          actorIndex: enemyIdx,
          targetSide: 'hero',
          targetIndex: targetIdx,
          color: activeEnemy.accentColor,
          kind: useSpecial ? 'spell' : 'melee',
          element: enemySpecialElement,
          text: isBossAoe
            ? activeEnemy.specialName
            : `-${curParty[targetIdx as number].hp - nextParty[targetIdx as number].hp}`,
          textColor: '#f87171',
          timestamp: performance.now(),
        },
      };

      setParty(nextParty);
      setBattle(hitBattle);
    }, battleSpeed === 2 ? 230 : 480);

    battleTimerRef.current = timerId;
    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    mode,
    battlePhase,
    battleTurnCursor,
    battleSpeed,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
    advanceTurn,
  ]);

  // Unified post-action resolution timer (advances turn cleanly for both heroes & enemies)
  const battleHitStopMs = battle?.vfx?.hitStopMs ?? 0;

  useEffect(() => {
    if (mode !== 'BATTLE' || battlePhase !== 'RESOLVING') return;
    if (isGameMenuOpen || isHowToPlayOpen || isPartyMenuOpen || isMapOpen) return;

    const timerId = window.setTimeout(() => {
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.phase !== 'RESOLVING') return;
      advanceTurn(partyRef.current, curBattle.enemies, curBattle);
    }, (battleSpeed === 2 ? 410 : 760) + battleHitStopMs);

    battleTimerRef.current = timerId;
    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    battleHitStopMs,
    mode,
    battlePhase,
    battleTurnCursor,
    battleVfxId,
    battleSpeed,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
    advanceTurn,
  ]);

  const activeBattleHero = useMemo(() => {
    if (!battle) return null;
    const entry = battle.turnOrder[battle.turnCursor];
    if (!entry || entry.side !== 'hero') return null;
    return party.find((h) => h.id === entry.id) ?? null;
  }, [battle, party]);

  // Reset command cursor cleanly to Attack on each new hero turn
  useEffect(() => {
    if (mode === 'BATTLE' && battlePhase === 'PLAYER_MENU') {
      setFocusedBattleCmd('attack');
    }
  }, [mode, battlePhase, battleTurnCursor]);

  const executeHeroAction = useCallback(
    (
      action:
        | {type: 'attack'; enemyIdx: number}
        | {type: 'skill'; skill: SkillDef; targetIdx?: number}
        | {type: 'item'; itemId: string; targetIdx?: number}
        | {type: 'defend'}
        | {type: 'flee'},
    ) => {
      const curBattle = battleRef.current;
      const curParty = partyRef.current;
      if (!curBattle || !activeBattleHero) return;
      const heroIdx = curParty.findIndex((h) => h.id === activeBattleHero.id);
      if (heroIdx < 0) return;

      const stats = getHeroTotalStats(activeBattleHero);
      let nextParty = curParty.map((h) => ({...h}));
      let nextEnemies = curBattle.enemies.map((e) => ({...e}));
      let log = '';
      let vfx: BattleState['vfx'] = null;
      const vfxId = ++vfxIdRef.current;

      if (action.type === 'flee') {
        if (curBattle.isBoss) {
          gameAudio.playErrorBuzz();
          setBattle({...curBattle, log: 'Cannot flee from a Boss Shrine battle!'});
          return;
        }
        if (Math.random() < 0.72 || assistOnRef.current) {
          gameAudio.playConfirmSelect();
          setBattle(null);
          setMode('EXPLORE');
          showToast('Escaped safely from combat!');
          return;
        }
        gameAudio.playErrorBuzz();
        log = `${activeBattleHero.name} tried to flee, but monsters cut off the path!`;
      } else if (action.type === 'defend') {
        nextParty[heroIdx].defending = true;
        nextParty[heroIdx].mp = Math.min(
          nextParty[heroIdx].maxMp,
          nextParty[heroIdx].mp + 4,
        );
        gameAudio.playShieldBlock();
        log = `${activeBattleHero.name} raises guard (+DEF, +4 MP)!`;
        vfx = {
          id: vfxId,
          actorSide: 'hero',
          actorIndex: heroIdx,
          targetSide: 'hero',
          targetIndex: heroIdx,
          color: '#60a5fa',
          kind: 'buff',
          text: 'GUARD +4 MP',
          textColor: '#93c5fd',
          timestamp: performance.now(),
        };
      } else if (action.type === 'attack') {
        const enemy = nextEnemies[action.enemyIdx];
        if (!enemy || enemy.hp <= 0) return;
        const crit = Math.random() < (activeBattleHero.classId === 'rogue' ? 0.3 : 0.14);
        const breakMult = enemy.brokenTurns > 0 ? 1.4 : 1.0;
        const dmg = Math.max(
          5,
          Math.round(
            (stats.atk * (crit ? 1.55 : 1.05) - enemy.def * 0.45 + randomInt(-2, 3)) *
              breakMult,
          ),
        );
        enemy.hp = Math.max(0, enemy.hp - dmg);
        gameAudio.playSwordSlash();
        if (crit) {
          gameAudio.playWeaknessHit();
          triggerHeavyImpactFlash('rgba(253, 224, 71, 0.24)');
        }
        log = `${activeBattleHero.name} strikes ${enemy.name} for ${dmg}${crit ? ' CRIT!' : ' dmg!'}`;
        vfx = {
          id: vfxId,
          actorSide: 'hero',
          actorIndex: heroIdx,
          targetSide: 'enemy',
          targetIndex: action.enemyIdx,
          color: crit ? '#fde047' : '#f8fafc',
          kind: 'melee',
          element: 'steel',
          text: crit ? `CRIT -${dmg}!` : `-${dmg}`,
          textColor: crit ? '#fde047' : '#ffffff',
          timestamp: performance.now(),
          impactTier: crit ? 'heavy' : 'normal',
          impactTag: crit ? 'CRIT' : undefined,
          hitStopMs: crit ? (battleSpeed === 2 ? 70 : 115) : 0,
        };
      } else if (action.type === 'skill') {
        const sk = action.skill;
        const isUltimate = (sk.unlockLevel ?? 1) >= 4;
        if (nextParty[heroIdx].mp < sk.mpCost) {
          gameAudio.playErrorBuzz();
          setBattle({...curBattle, log: `Not enough MP for ${sk.name}!`});
          return;
        }
        nextParty[heroIdx].mp -= sk.mpCost;

        if (sk.kind === 'buff') {
          if (sk.id === 'battle_cry') {
            nextParty = nextParty.map((h) =>
              h.hp > 0 ? {...h, atkBuffTurns: 3} : h,
            );
            log = `${activeBattleHero.name} roars Battle Cry! Party ATK surged!`;
          } else if (sk.id === 'divine_bastion') {
            const healAmt = Math.round(
              (stats.mag * sk.power + 16) * (assistOnRef.current ? 1.2 : 1),
            );
            nextParty = nextParty.map((h) =>
              h.hp > 0
                ? {
                    ...h,
                    hp: Math.min(h.maxHp, h.hp + healAmt),
                    defBuffTurns: 3,
                  }
                : h,
            );
            log = `${activeBattleHero.name} raises Divine Bastion (+${healAmt} HP & Party DEF)!`;
          } else {
            nextParty = nextParty.map((h) =>
              h.hp > 0 ? {...h, defBuffTurns: 3} : h,
            );
            log = `${activeBattleHero.name} invokes Party Aegis! Party DEF raised!`;
          }
          gameAudio.playPowerupChime();
          if (isUltimate) {
            triggerHeavyImpactFlash('rgba(253, 224, 71, 0.58)', true);
          }
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'hero',
            targetIndex: 'all',
            color: sk.vfxColor,
            kind: sk.id === 'divine_bastion' ? 'spell' : 'buff',
            element: sk.element ?? (sk.id === 'divine_bastion' ? 'holy' : undefined),
            isUltimate,
            text: sk.name.toUpperCase(),
            textColor: '#fde047',
            timestamp: performance.now(),
            impactTier: isUltimate ? 'heavy' : 'normal',
            impactTag: isUltimate ? 'ULTIMATE' : undefined,
            hitStopMs: isUltimate ? (battleSpeed === 2 ? 75 : 120) : 0,
          };
        } else if (sk.kind === 'heal') {
          const healAmt = Math.round(
            (stats.mag * sk.power + 14) * (assistOnRef.current ? 1.2 : 1),
          );
          if (sk.target === 'all_allies') {
            nextParty = nextParty.map((h) =>
              h.hp > 0 ? {...h, hp: Math.min(h.maxHp, h.hp + healAmt)} : h,
            );
            gameAudio.playPowerupChime();
            if (isUltimate) {
              triggerHeavyImpactFlash('rgba(74, 222, 128, 0.56)', true);
            }
            log = `${activeBattleHero.name} casts ${sk.name} on the whole party (+${healAmt} HP)!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'hero',
              targetIndex: 'all',
              color: '#4ade80',
              kind: 'heal',
              isUltimate,
              text: `+${healAmt} ALL`,
              textColor: '#4ade80',
              timestamp: performance.now(),
              impactTier: isUltimate ? 'heavy' : 'normal',
              impactTag: isUltimate ? 'ULTIMATE' : undefined,
              hitStopMs: isUltimate ? (battleSpeed === 2 ? 70 : 110) : 0,
            };
          } else {
            const targetIdx = action.targetIdx ?? heroIdx;
            const ally = nextParty[targetIdx];
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            gameAudio.playPowerupChime();
            log = `${activeBattleHero.name} casts ${sk.name} on ${ally.name} (+${healAmt} HP)!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'hero',
              targetIndex: targetIdx,
              color: '#4ade80',
              kind: 'heal',
              text: `+${healAmt} HP`,
              textColor: '#4ade80',
              timestamp: performance.now(),
            };
          }
        } else if (sk.target === 'all_enemies') {
          const baseStat = sk.kind === 'magic' ? stats.mag : stats.atk;
          const crit =
            sk.kind === 'physical' &&
            Math.random() < (activeBattleHero.classId === 'rogue' ? 0.26 : 0.14);
          let totalHits = 0;
          let hitWeak = false;
          let shieldBroken = false;
          let hitResist = false;
          const shieldBreakAmt = isUltimate ? 2 : 1;
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const {mult, tag} = getElementMultiplier(en, sk.element);
            if (tag === 'WEAK') {
              hitWeak = true;
              if (en.brokenTurns <= 0 && en.shields > 0) {
                en.shields = Math.max(0, en.shields - shieldBreakAmt);
                if (en.shields === 0) {
                  en.brokenTurns = 1;
                  en.chargingSpecial = false;
                  shieldBroken = true;
                }
              }
            }
            if (tag === 'RESIST') hitResist = true;
            const breakMult = en.brokenTurns > 0 ? 1.4 : 1.0;
            const critMult = crit ? 1.35 : 1.0;
            const baseDmg = Math.max(
              8,
              baseStat * sk.power * critMult - en.def * 0.3 + randomInt(-2, 4),
            );
            const dmg = Math.max(6, Math.round(baseDmg * mult * breakMult));
            en.hp = Math.max(0, en.hp - dmg);
            totalHits += dmg;
          });
          if (sk.kind === 'magic') {
            gameAudio.playSpellCast();
          } else {
            gameAudio.playSwordSlash();
          }
          const isHeavy = isUltimate || crit || hitWeak || shieldBroken;
          if (isHeavy) {
            gameAudio.playWeaknessHit();
            triggerHeavyImpactFlash(
              isUltimate
                ? sk.element === 'fire'
                  ? 'rgba(251, 146, 60, 0.62)'
                  : sk.element === 'ice'
                    ? 'rgba(56, 189, 248, 0.58)'
                    : sk.element === 'holy'
                      ? 'rgba(253, 224, 71, 0.62)'
                      : 'rgba(248, 250, 252, 0.58)'
                : shieldBroken
                  ? 'rgba(251, 146, 60, 0.32)'
                  : 'rgba(253, 224, 71, 0.24)',
              isUltimate,
            );
          }
          log = `${activeBattleHero.name} casts ${sk.name} across all foes (${totalHits} total dmg${shieldBroken ? ' · SHIELD BREAK!' : crit ? ' · CRIT!' : hitWeak ? ' · WEAKNESS!' : ''})!`;
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'enemy',
            targetIndex: 'all',
            color: hitWeak || crit ? '#fde047' : sk.vfxColor,
            kind: sk.kind === 'magic' ? 'spell' : 'melee',
            element: sk.element,
            isUltimate,
            text: shieldBroken
              ? `SHIELD BREAK! -${totalHits}`
              : crit
                ? `CRIT! -${totalHits}`
                : hitWeak
                  ? `WEAK! -${totalHits}`
                  : hitResist
                    ? `RESIST -${totalHits}`
                    : `${sk.name}! -${totalHits}`,
            textColor: hitWeak || crit ? '#fde047' : sk.vfxColor,
            timestamp: performance.now(),
            impactTier: isHeavy ? 'heavy' : 'normal',
            impactTag: isUltimate
              ? 'ULTIMATE'
              : shieldBroken || hitWeak
                ? 'BREAK'
                : crit
                  ? 'CRIT'
                  : undefined,
            hitStopMs:
              isUltimate || shieldBroken || crit
                ? battleSpeed === 2
                  ? 80
                  : 130
                : hitWeak
                  ? battleSpeed === 2
                    ? 65
                    : 105
                  : 0,
          };
        } else {
          const eIdx = action.targetIdx ?? 0;
          const enemy = nextEnemies[eIdx];
          if (!enemy || enemy.hp <= 0) return;
          const baseStat = sk.kind === 'magic' ? stats.mag : stats.atk;
          const crit =
            sk.kind === 'physical' &&
            Math.random() < (activeBattleHero.classId === 'rogue' ? 0.3 : 0.16);
          const armorPen = sk.id === 'aimed_shot' ? 0.15 : 0.35;
          const {mult, tag} = getElementMultiplier(enemy, sk.element);
          let shieldBroken = false;
          if (tag === 'WEAK' && enemy.brokenTurns <= 0 && enemy.shields > 0) {
            enemy.shields = Math.max(0, enemy.shields - (isUltimate ? 2 : 1));
            if (enemy.shields === 0) {
              enemy.brokenTurns = 1;
              enemy.chargingSpecial = false;
              shieldBroken = true;
            }
          }
          const breakMult = enemy.brokenTurns > 0 ? 1.4 : 1.0;
          const critMult = crit ? 1.42 : 1.0;
          const rawDmg = Math.max(
            9,
            baseStat * sk.power * critMult - enemy.def * armorPen + randomInt(-2, 4),
          );
          const dmg = Math.max(6, Math.round(rawDmg * mult * breakMult));
          enemy.hp = Math.max(0, enemy.hp - dmg);
          if (sk.element === 'poison') {
            enemy.poisonTurns = 3;
          }
          if (sk.id === 'holy_strike') {
            const selfHeal = Math.round(nextParty[heroIdx].maxHp * 0.18);
            nextParty[heroIdx].hp = Math.min(
              nextParty[heroIdx].maxHp,
              nextParty[heroIdx].hp + selfHeal,
            );
          } else if (sk.id === 'radiant_smite') {
            nextParty = nextParty.map((h) =>
              h.hp > 0 ? {...h, hp: Math.min(h.maxHp, h.hp + 12)} : h,
            );
          }
          if (sk.kind === 'magic') {
            gameAudio.playSpellCast();
          } else {
            gameAudio.playSwordSlash();
          }
          const isHeavy = isUltimate || crit || tag === 'WEAK' || shieldBroken;
          if (isHeavy) {
            gameAudio.playWeaknessHit();
            triggerHeavyImpactFlash(
              isUltimate
                ? sk.element === 'poison'
                  ? 'rgba(192, 132, 252, 0.6)'
                  : sk.element === 'holy'
                    ? 'rgba(253, 224, 71, 0.62)'
                    : 'rgba(232, 121, 249, 0.58)'
                : shieldBroken
                  ? 'rgba(251, 146, 60, 0.32)'
                  : 'rgba(253, 224, 71, 0.24)',
              isUltimate,
            );
          }
          const elemNote = shieldBroken
            ? ' (SHIELD BREAK!)'
            : crit
              ? ' (CRIT!)'
              : tag === 'WEAK'
                ? ' (WEAK!)'
                : tag === 'RESIST'
                  ? ' (RESIST)'
                  : '';
          log = `${activeBattleHero.name} uses ${sk.name} on ${enemy.name} for ${dmg} dmg${elemNote}!`;
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'enemy',
            targetIndex: eIdx,
            color: tag === 'WEAK' || crit ? '#fde047' : sk.vfxColor,
            kind: sk.kind === 'magic' ? 'spell' : 'melee',
            element: sk.element,
            isUltimate,
            text: shieldBroken
              ? `SHIELD BREAK! -${dmg}`
              : crit
                ? `CRIT! -${dmg}`
                : tag === 'WEAK'
                  ? `WEAK! -${dmg}`
                  : tag === 'RESIST'
                    ? `RESIST -${dmg}`
                    : `-${dmg}`,
            textColor:
              tag === 'WEAK' || crit
                ? '#fde047'
                : tag === 'RESIST'
                  ? '#94a3b8'
                  : sk.vfxColor,
            timestamp: performance.now(),
            impactTier: isHeavy ? 'heavy' : 'normal',
            impactTag: isUltimate
              ? 'ULTIMATE'
              : shieldBroken || tag === 'WEAK'
                ? 'BREAK'
                : crit
                  ? 'CRIT'
                  : undefined,
            hitStopMs:
              isUltimate || shieldBroken || crit
                ? battleSpeed === 2
                  ? 80
                  : 125
                : tag === 'WEAK'
                  ? battleSpeed === 2
                    ? 65
                    : 105
                  : 0,
          };
        }
      } else if (action.type === 'item') {
        const item = APOTHECARY_ITEMS.find((it) => it.id === action.itemId);
        if (!item || (inventory[item.id] ?? 0) <= 0) {
          gameAudio.playErrorBuzz();
          return;
        }
        setInventory((prev) => ({
          ...prev,
          [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
        }));

        if (item.kind === 'bomb') {
          let hitWeak = false;
          let shieldBroken = false;
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const {mult, tag} = getElementMultiplier(en, 'fire');
            if (tag === 'WEAK') {
              hitWeak = true;
              if (en.brokenTurns <= 0 && en.shields > 0) {
                en.shields = Math.max(0, en.shields - 1);
                if (en.shields === 0) {
                  en.brokenTurns = 1;
                  en.chargingSpecial = false;
                  shieldBroken = true;
                }
              }
            }
            const breakMult = en.brokenTurns > 0 ? 1.4 : 1.0;
            en.hp = Math.max(0, en.hp - Math.round(item.power * mult * breakMult));
          });
          gameAudio.playSpellCast();
          const isHeavy = hitWeak || shieldBroken;
          if (isHeavy) {
            gameAudio.playWeaknessHit();
            triggerHeavyImpactFlash(
              shieldBroken
                ? 'rgba(251, 146, 60, 0.32)'
                : 'rgba(253, 224, 71, 0.24)',
            );
          }
          log = `${activeBattleHero.name} hurls ${item.name} (${shieldBroken ? 'SHIELD BREAK!' : hitWeak ? 'FIRE WEAKNESS!' : `${item.power} fire dmg`}) to all foes!`;
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'enemy',
            targetIndex: 'all',
            color: isHeavy ? '#fde047' : '#f97316',
            kind: 'spell',
            element: 'fire',
            text: shieldBroken
              ? 'SHIELD BREAK!'
              : hitWeak
                ? 'WEAK! FIRE'
                : `-${item.power} ALL`,
            textColor: isHeavy ? '#fde047' : '#fb923c',
            timestamp: performance.now(),
            impactTier: isHeavy ? 'heavy' : 'normal',
            impactTag: isHeavy ? 'BREAK' : undefined,
            hitStopMs: isHeavy ? (battleSpeed === 2 ? 75 : 120) : 0,
          };
        } else {
          const targetIdx = action.targetIdx ?? heroIdx;
          const ally = nextParty[targetIdx];
          if (item.kind === 'revive') {
            ally.hp = Math.max(1, Math.round(ally.maxHp * 0.6));
            gameAudio.playPowerupChime();
            log = `${activeBattleHero.name} revives ${ally.name} with ${item.name}!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'hero',
              targetIndex: targetIdx,
              color: '#fde047',
              kind: 'heal',
              text: 'REVIVED!',
              textColor: '#fde047',
              timestamp: performance.now(),
            };
          } else if (item.kind === 'heal_hp') {
            ally.hp = Math.min(ally.maxHp, ally.hp + item.power);
            gameAudio.playPotionGulp();
            log = `${activeBattleHero.name} gives ${item.name} to ${ally.name} (+${item.power} HP)!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'hero',
              targetIndex: targetIdx,
              color: '#4ade80',
              kind: 'heal',
              text: `+${item.power} HP`,
              textColor: '#4ade80',
              timestamp: performance.now(),
            };
          } else {
            ally.mp = Math.min(ally.maxMp, ally.mp + item.power);
            gameAudio.playPotionGulp();
            log = `${activeBattleHero.name} restores ${item.power} MP to ${ally.name}!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'hero',
              targetIndex: targetIdx,
              color: '#38bdf8',
              kind: 'heal',
              text: `+${item.power} MP`,
              textColor: '#38bdf8',
              timestamp: performance.now(),
            };
          }
        }
      }

      const animatingBattle: BattleState = {
        ...curBattle,
        enemies: nextEnemies,
        phase: 'RESOLVING',
        pendingAction: null,
        log,
        logHistory: appendBattleLog(curBattle.logHistory, log),
        vfx,
      };
      setParty(nextParty);
      setBattle(animatingBattle);
    },
    [activeBattleHero, inventory, battleSpeed, triggerHeavyImpactFlash, showToast],
  );

  // Smart Auto-Battle helper when toggled ON during combat
  useEffect(() => {
    if (
      !autoBattle ||
      mode !== 'BATTLE' ||
      battlePhase !== 'PLAYER_MENU' ||
      !activeBattleHero ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isPartyMenuOpen ||
      isMapOpen
    ) {
      return;
    }

    const timerId = window.setTimeout(() => {
      const curBattle = battleRef.current;
      const curParty = partyRef.current;
      if (!curBattle || curBattle.phase !== 'PLAYER_MENU') return;

      // If a boss is charging its AoE, auto-defend!
      if (curBattle.enemies.some((e) => e.hp > 0 && e.chargingSpecial)) {
        executeHeroAction({type: 'defend'});
        return;
      }

      const unlockedSkills = HERO_CLASSES[activeBattleHero.classId].skills.filter(
        (sk) =>
          (sk.unlockLevel ?? 1) <= activeBattleHero.level &&
          activeBattleHero.mp >= sk.mpCost,
      );

      // Heal low-HP ally if this hero has a heal skill
      const injuredIdx = curParty.findIndex(
        (h) => h.hp > 0 && h.hp / Math.max(1, h.maxHp) < 0.52,
      );
      const healSkill = unlockedSkills.find((sk) => sk.kind === 'heal');
      if (injuredIdx >= 0 && healSkill) {
        executeHeroAction({
          type: 'skill',
          skill: healSkill,
          targetIdx: injuredIdx,
        });
        return;
      }

      const livingEnemyIdx = curBattle.enemies.findIndex((e) => e.hp > 0);
      if (livingEnemyIdx < 0) return;

      // Use weakness-matching offensive skill if MP > 40%
      if (activeBattleHero.mp / Math.max(1, activeBattleHero.maxMp) > 0.35) {
        const targetEnemy = curBattle.enemies[livingEnemyIdx];
        const weakSkill = unlockedSkills.find(
          (sk) =>
            (sk.kind === 'magic' || sk.kind === 'physical') &&
            sk.element &&
            targetEnemy.weaknesses.includes(sk.element),
        );
        if (weakSkill) {
          executeHeroAction({
            type: 'skill',
            skill: weakSkill,
            targetIdx: livingEnemyIdx,
          });
          return;
        }
      }

      executeHeroAction({type: 'attack', enemyIdx: livingEnemyIdx});
    }, battleSpeed === 2 ? 220 : 420);

    return () => window.clearTimeout(timerId);
  }, [
    autoBattle,
    mode,
    battlePhase,
    battleTurnCursor,
    activeBattleHero,
    battleSpeed,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
    executeHeroAction,
  ]);

  // Full 16-bit SNES Combat Keyboard Control:
  // Arrows / WASD navigate Commands, Skills, Items & Targets; Space / Enter confirms; Esc / Backspace cancels; 1-5 shortcuts!
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      mode !== 'BATTLE' ||
      !battle ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isPartyMenuOpen ||
      isMapOpen
    ) {
      return;
    }

    const onBattleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest?.('input, textarea, select')
      ) {
        return;
      }

      const key = e.key;
      const low = key.toLowerCase();
      const isUp = key === 'ArrowUp' || low === 'w' || key === 'ArrowLeft' || low === 'a';
      const isDown = key === 'ArrowDown' || low === 's' || key === 'ArrowRight' || low === 'd';
      const isConfirm = key === 'Enter' || key === ' ' || e.code === 'Space';
      const isBack = key === 'Backspace';

      // Quick battle utility shortcuts: X toggles 1x/2x speed, F toggles Auto-Battle
      if (low === 'x') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setBattleSpeed((s) => (s === 1 ? 2 : 1));
        return;
      }
      if (low === 'f') {
        e.preventDefault();
        gameAudio.playMenuNav();
        setAutoBattle((a) => !a);
        return;
      }

      if (battle.phase === 'VICTORY_BANNER') {
        if (isConfirm) {
          e.preventDefault();
          gameAudio.playConfirmSelect();
          sharedInputRef.current.actions.confirm = false;
          setBattle(null);
          setMode('EXPLORE');
        }
        return;
      }

      const runAttackCommand = () => {
        if (!activeBattleHero) return;
        gameAudio.playMenuNav();
        const living = battle.enemies
          .map((en, i) => (en.hp > 0 ? i : -1))
          .filter((i) => i >= 0);
        if (living.length === 1) {
          executeHeroAction({type: 'attack', enemyIdx: living[0]});
        } else {
          setFocusedTargetIdx(living[0] ?? 0);
          setBattle({
            ...battle,
            phase: 'SELECT_TARGET',
            pendingAction: {type: 'attack'},
            log: `Choose target for ${activeBattleHero.name}'s Attack`,
          });
        }
      };

      const runSkillMenu = () => {
        if (!activeBattleHero) return;
        gameAudio.playMenuNav();
        const firstSkill = HERO_CLASSES[activeBattleHero.classId].skills[0];
        setInspectedSkillId(firstSkill?.id ?? null);
        setBattle({...battle, phase: 'SELECT_SKILL'});
      };

      const runItemMenu = () => {
        gameAudio.playMenuNav();
        setInspectedItemId(APOTHECARY_ITEMS[0]?.id ?? null);
        setBattle({...battle, phase: 'SELECT_ITEM'});
      };

      const confirmSkill = (sk: SkillDef | undefined) => {
        if (!sk || !activeBattleHero) return;
        const unlocked = (sk.unlockLevel ?? 1) <= activeBattleHero.level;
        if (!unlocked || activeBattleHero.mp < sk.mpCost) {
          gameAudio.playErrorBuzz();
          return;
        }
        gameAudio.playConfirmSelect();
        if (sk.target === 'all_enemies' || sk.target === 'all_allies') {
          executeHeroAction({type: 'skill', skill: sk});
        } else {
          const firstIdx =
            sk.target === 'single_enemy'
              ? Math.max(0, battle.enemies.findIndex((en) => en.hp > 0))
              : Math.max(0, party.findIndex((p) => p.hp > 0));
          setFocusedTargetIdx(firstIdx);
          setBattle({
            ...battle,
            phase: 'SELECT_TARGET',
            pendingAction: {type: 'skill', skill: sk},
            log: `Choose target for ${sk.name}`,
          });
        }
      };

      const confirmItem = (item: (typeof APOTHECARY_ITEMS)[number] | undefined) => {
        if (!item || (inventory[item.id] ?? 0) <= 0) {
          gameAudio.playErrorBuzz();
          return;
        }
        gameAudio.playConfirmSelect();
        if (item.kind === 'bomb') {
          executeHeroAction({type: 'item', itemId: item.id});
        } else {
          const firstAlly =
            item.id === 'feather'
              ? Math.max(0, party.findIndex((p) => p.hp <= 0))
              : Math.max(0, party.findIndex((p) => p.hp > 0));
          setFocusedTargetIdx(firstAlly);
          setBattle({
            ...battle,
            phase: 'SELECT_TARGET',
            pendingAction: {type: 'item', itemId: item.id},
            log: `Select hero for ${item.name}`,
          });
        }
      };

      // 1. PLAYER COMMAND MENU
      if (battle.phase === 'PLAYER_MENU' && activeBattleHero) {
        const cmds: Array<'attack' | 'skill' | 'item' | 'defend' | 'flee'> =
          battle.isBoss
            ? ['attack', 'skill', 'item', 'defend']
            : ['attack', 'skill', 'item', 'defend', 'flee'];

        if (isUp || isDown) {
          e.preventDefault();
          const curIdx = Math.max(0, cmds.indexOf(focusedBattleCmd));
          const nextIdx =
            (curIdx + (isDown ? 1 : -1) + cmds.length) % cmds.length;
          setFocusedBattleCmd(cmds[nextIdx]);
          gameAudio.playMenuNav();
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          if (focusedBattleCmd === 'attack') runAttackCommand();
          else if (focusedBattleCmd === 'skill') runSkillMenu();
          else if (focusedBattleCmd === 'item') runItemMenu();
          else if (focusedBattleCmd === 'defend') executeHeroAction({type: 'defend'});
          else if (focusedBattleCmd === 'flee' && !battle.isBoss) {
            executeHeroAction({type: 'flee'});
          }
          return;
        }
        if (key === '1') {
          e.preventDefault();
          runAttackCommand();
        } else if (key === '2') {
          e.preventDefault();
          runSkillMenu();
        } else if (key === '3') {
          e.preventDefault();
          runItemMenu();
        } else if (key === '4') {
          e.preventDefault();
          executeHeroAction({type: 'defend'});
        } else if (key === '5' && !battle.isBoss) {
          e.preventDefault();
          executeHeroAction({type: 'flee'});
        }
        return;
      }

      // Backspace cancels out of submenus cleanly (Esc is also handled in global handler)
      if (isBack) {
        if (battle.phase === 'SELECT_TARGET') {
          e.preventDefault();
          gameAudio.playMenuNav();
          const backPhase =
            battle.pendingAction?.type === 'skill'
              ? 'SELECT_SKILL'
              : battle.pendingAction?.type === 'item'
                ? 'SELECT_ITEM'
                : 'PLAYER_MENU';
          setBattle({...battle, phase: backPhase, pendingAction: null});
          return;
        }
        if (
          battle.phase === 'SELECT_SKILL' ||
          battle.phase === 'SELECT_ITEM'
        ) {
          e.preventDefault();
          gameAudio.playMenuNav();
          setBattle({...battle, phase: 'PLAYER_MENU', pendingAction: null});
        }
        return;
      }

      // 2. SKILL LIST NAVIGATION
      if (battle.phase === 'SELECT_SKILL' && activeBattleHero) {
        const skills = HERO_CLASSES[activeBattleHero.classId].skills;
        if (isUp || isDown) {
          e.preventDefault();
          const curIdx = Math.max(
            0,
            skills.findIndex((s) => s.id === inspectedSkillId),
          );
          const nextIdx =
            (curIdx + (isDown ? 1 : -1) + skills.length) % skills.length;
          setInspectedSkillId(skills[nextIdx]?.id ?? null);
          gameAudio.playMenuNav();
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          const chosen =
            skills.find((s) => s.id === inspectedSkillId) ?? skills[0];
          confirmSkill(chosen);
          return;
        }
        const num = Number.parseInt(key, 10);
        if (Number.isFinite(num) && num >= 1 && num <= skills.length) {
          e.preventDefault();
          const sk = skills[num - 1];
          setInspectedSkillId(sk.id);
          confirmSkill(sk);
        }
        return;
      }

      // 3. ITEM LIST NAVIGATION
      if (battle.phase === 'SELECT_ITEM') {
        if (isUp || isDown) {
          e.preventDefault();
          const curIdx = Math.max(
            0,
            APOTHECARY_ITEMS.findIndex((it) => it.id === inspectedItemId),
          );
          const nextIdx =
            (curIdx + (isDown ? 1 : -1) + APOTHECARY_ITEMS.length) %
            APOTHECARY_ITEMS.length;
          setInspectedItemId(APOTHECARY_ITEMS[nextIdx]?.id ?? null);
          gameAudio.playMenuNav();
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          const chosen =
            APOTHECARY_ITEMS.find((it) => it.id === inspectedItemId) ??
            APOTHECARY_ITEMS[0];
          confirmItem(chosen);
          return;
        }
        const num = Number.parseInt(key, 10);
        if (Number.isFinite(num) && num >= 1 && num <= APOTHECARY_ITEMS.length) {
          e.preventDefault();
          const item = APOTHECARY_ITEMS[num - 1];
          setInspectedItemId(item.id);
          confirmItem(item);
        }
        return;
      }

      // 4. TARGET SELECTION NAVIGATION
      if (battle.phase === 'SELECT_TARGET' && battle.pendingAction) {
        const targetingEnemy =
          battle.pendingAction.type === 'attack' ||
          (battle.pendingAction.type === 'skill' &&
            battle.pendingAction.skill.target === 'single_enemy');
        const isRevive =
          battle.pendingAction.type === 'item' &&
          battle.pendingAction.itemId === 'feather';
        const validIndices = targetingEnemy
          ? battle.enemies
              .map((en, i) => (en.hp > 0 ? i : -1))
              .filter((i) => i >= 0)
          : party
              .map((h, i) => ((isRevive ? h.hp <= 0 : h.hp > 0) ? i : -1))
              .filter((i) => i >= 0);

        const executeOnTarget = (targetIndex: number) => {
          if (!battle.pendingAction) return;
          if (battle.pendingAction.type === 'attack') {
            executeHeroAction({type: 'attack', enemyIdx: targetIndex});
          } else if (battle.pendingAction.type === 'skill') {
            executeHeroAction({
              type: 'skill',
              skill: battle.pendingAction.skill,
              targetIdx: targetIndex,
            });
          } else if (battle.pendingAction.type === 'item') {
            executeHeroAction({
              type: 'item',
              itemId: battle.pendingAction.itemId,
              targetIdx: targetIndex,
            });
          }
        };

        if (isUp || isDown) {
          e.preventDefault();
          if (validIndices.length === 0) return;
          const pos = validIndices.indexOf(focusedTargetIdx);
          const nextPos =
            pos < 0
              ? 0
              : (pos + (isDown ? 1 : -1) + validIndices.length) %
                validIndices.length;
          setFocusedTargetIdx(validIndices[nextPos]);
          gameAudio.playMenuNav();
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          if (validIndices.length === 0) {
            gameAudio.playErrorBuzz();
            return;
          }
          const chosenIdx = validIndices.includes(focusedTargetIdx)
            ? focusedTargetIdx
            : validIndices[0];
          executeOnTarget(chosenIdx);
          return;
        }
        const num = Number.parseInt(key, 10);
        if (Number.isFinite(num) && num >= 1 && num <= 6) {
          e.preventDefault();
          const picked = targetingEnemy ? validIndices[num - 1] : num - 1;
          if (picked === undefined || !validIndices.includes(picked)) return;
          executeOnTarget(picked);
        }
      }
    };

    window.addEventListener('keydown', onBattleKey);
    return () => window.removeEventListener('keydown', onBattleKey);
  }, [
    gameState.status,
    mode,
    battle,
    activeBattleHero,
    focusedBattleCmd,
    inspectedSkillId,
    inspectedItemId,
    focusedTargetIdx,
    inventory,
    party,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
    executeHeroAction,
  ]);

  // ============================================================================
  // DUNGEON TRANSITIONS & INTERACTIONS
  // ============================================================================

  const enterDungeon = useCallback(
    (dungeonId: DungeonId) => {
      const d = DUNGEONS[dungeonId];
      gameAudio.playPowerupChime();
      setOverworldReturnPos(d.overworldReturn);
      const spawnPos: PlayerMapPos = {x: d.spawn[0], z: d.spawn[1], rotY: 0};
      playerPosRef.current = spawnPos;
      setMapPosSnapshot(spawnPos);
      setNearbyInteractable(null);
      setDangerPct(0);
      setActiveDungeon(dungeonId);
      handleRegionChange(dungeonId);
      showToast(`Entered ${d.name}! Explore the chambers to unlock the Boss Sanctum.`);
    },
    [handleRegionChange, showToast],
  );

  const exitDungeon = useCallback(
    (customDest?: {label: string; x: number; z: number; nextRegion?: WorldRegionId}) => {
      const d = activeDungeon ? DUNGEONS[activeDungeon] : null;
      const destX =
        customDest?.x ??
        overworldReturnPos?.[0] ??
        d?.overworldReturn[0] ??
        0;
      const destZ =
        customDest?.z ??
        overworldReturnPos?.[1] ??
        d?.overworldReturn[1] ??
        9.5;
      const outRegion: WorldRegionId =
        customDest?.nextRegion ??
        (d?.region === 1
          ? 'wilds'
          : d?.region === 2
            ? 'ruins'
            : d?.region === 3
              ? 'ridge'
              : 'town');
      gameAudio.playPowerupChime();
      const outPos: PlayerMapPos = {x: destX, z: destZ, rotY: 0};
      playerPosRef.current = outPos;
      setMapPosSnapshot(outPos);
      setNearbyInteractable(null);
      setDangerPct(0);
      setIsMapOpen(false);
      setActiveDungeon(null);
      setOverworldReturnPos(null);
      setRegion(outRegion);
      showToast(
        customDest
          ? `Warped to ${customDest.label}!`
          : `Returned to the Overworld from ${d?.name ?? 'the dungeon'}!`,
      );
    },
    [activeDungeon, overworldReturnPos, showToast],
  );

  const handleActivateDungeonSwitch = useCallback(
    (dungeonId: DungeonId, switchId: string) => {
      const d = DUNGEONS[dungeonId];
      if (activatedDungeonSwitches.includes(switchId)) return;
      const sw = d.switches.find((s) => s.id === switchId);
      const nextSwitches = [...activatedDungeonSwitches, switchId];
      setActivatedDungeonSwitches(nextSwitches);
      gameAudio.playEquipGear();
      gameAudio.playPowerupChime();

      if (sw?.opensWingGate) {
        triggerHeavyImpactFlash('rgba(253, 224, 71, 0.22)');
        showToast(
          `${sw.name} pulled! ${d.wingDoorName ?? 'The locked wing gate'} is now OPEN!`,
        );
        return;
      }

      const seals = getBossSealProgress(
        d,
        nextSwitches,
        defeatedMiniBosses,
        unlockedDungeonDoors,
      );
      if (seals.isOpen) {
        setUnlockedDungeonDoors((prev) =>
          prev.includes(dungeonId) ? prev : [...prev, dungeonId],
        );
        triggerHeavyImpactFlash('rgba(52, 211, 153, 0.28)');
        showToast(
          `${sw?.name ?? 'Floor Switch'} activated! All ${seals.total} seals broken — Boss Sanctum Gate OPEN!`,
        );
      } else {
        triggerHeavyImpactFlash('rgba(253, 224, 71, 0.18)');
        showToast(
          `${sw?.name ?? 'Floor Switch'} activated! Sanctum Seals: ${seals.broken}/${seals.total}.`,
        );
      }
    },
    [
      activatedDungeonSwitches,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      triggerHeavyImpactFlash,
      showToast,
    ],
  );

  const handleBoardVehicle = useCallback(
    (v: 'ship' | 'airship') => {
      if (activeDungeon) return;
      if (v === 'ship' && !defeatedBosses.includes(2)) {
        gameAudio.playErrorBuzz();
        showToast('Defeat the Bone Warlord in Sunken Crypt to unlock the Sailing Ship!');
        return;
      }
      if (v === 'airship' && !partyRef.current.every((h) => Boolean(h.promoted))) {
        gameAudio.playErrorBuzz();
        showToast('Complete Class Promotion with Guild Master Vance to unlock the Airship!');
        return;
      }
      const target = v === 'ship' ? shipPos : airshipPos;
      gameAudio.playPowerupChime();
      setActiveVehicle(v);
      setNearbyInteractable(null);
      setTeleportRequest((prev) => ({
        token: prev.token + 1,
        x: target[0],
        z: target[1],
      }));
      showToast(
        v === 'ship'
          ? 'Set sail! Explore the Outer Ocean & dock on golden beaches at Frostpeak Isle (NE) or Sunken Atoll (SW).'
          : 'Guild Airship airborne! Fly freely over oceans & mountains with zero encounters; land on open grass!',
      );
    },
    [activeDungeon, defeatedBosses, shipPos, airshipPos, showToast],
  );

  const handleVehicleAction = useCallback(() => {
    if (activeDungeon || activeVehicle === 'none') return;
    const cur = playerPosRef.current;
    if (activeVehicle === 'ship') {
      const dockPt = findDockBeachPoint(cur.x, cur.z);
      if (!dockPt) {
        gameAudio.playErrorBuzz();
        showToast('Sail next to a golden beach or Port Mire Pier to dock!');
        return;
      }
      gameAudio.playConfirmSelect();
      setShipPos([cur.x, cur.z]);
      setActiveVehicle('none');
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      setTeleportRequest((prev) => ({
        token: prev.token + 1,
        x: dockPt[0],
        z: dockPt[1],
      }));
      showToast('Docked the Sailing Ship on the beach!');
      return;
    }
    if (activeVehicle === 'airship') {
      if (!canAirshipLand(cur.x, cur.z)) {
        gameAudio.playErrorBuzz();
        showToast('Airship can only land on open grass tiles!');
        return;
      }
      gameAudio.playConfirmSelect();
      setAirshipPos([cur.x, cur.z]);
      setActiveVehicle('none');
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      setTeleportRequest((prev) => ({
        token: prev.token + 1,
        x: cur.x,
        z: cur.z,
      }));
      showToast('Landed the Guild Airship!');
    }
  }, [activeDungeon, activeVehicle, showToast]);

  const handleInteract = useCallback(
    (def: InteractableDef) => {
      if (def.kind === 'board_ship') {
        handleBoardVehicle('ship');
        return;
      }
      if (def.kind === 'board_airship') {
        handleBoardVehicle('airship');
        return;
      }
      // 1. GLOWING LORE MONOLITHS (5 scattered history monoliths + party XP bonus)
      if (def.kind === 'lore_monolith' && def.loreDef) {
        const lore = def.loreDef;
        const alreadyRead = inspectedMonoliths.includes(def.id);
        if (!alreadyRead) {
          setInspectedMonoliths((prev) => [...prev, def.id]);
          const {nextParty, leveledCallouts} = applyXpToParty(
            partyRef.current,
            lore.xpBonus,
          );
          setParty(nextParty);
          setGameState((prev) => ({
            ...prev,
            score: prev.score + lore.scoreBonus,
          }));
          if (leveledCallouts.length > 0) {
            gameAudio.playLevelUpFanfare();
          } else {
            gameAudio.playPowerupChime();
          }
          triggerHeavyImpactFlash('rgba(56, 189, 248, 0.22)');
          showToast(
            leveledCallouts.length > 0
              ? `Lore Monolith Discovered! +${lore.xpBonus} Party XP · Level Up: ${leveledCallouts.join(', ')}`
              : `Lore Monolith Discovered! +${lore.xpBonus} XP to all heroes & +${lore.scoreBonus} Valor!`,
          );
        } else {
          gameAudio.playMenuNav();
        }
        setDialogueState({
          speaker: lore.title,
          role: `${lore.regionName} · Lore Monolith (${alreadyRead ? 'Recorded' : `+${lore.xpBonus} XP`})`,
          lines: lore.inscription,
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      // 2. RARE SIDE-QUEST MONSTER (Glacial Stalker on Frostpeak Isle)
      if (def.kind === 'quest_monster' && def.questId === 'quest_frost_stalker') {
        if ((sideQuests.quest_frost_stalker ?? 0) !== 1) return;
        gameAudio.playConfirmSelect();
        startBattle(3, undefined, {
          biome: 'frostpeak',
          questHuntId: 'quest_frost_stalker',
        });
        return;
      }
      // 3. OPTIONAL HIGH-LEVEL SECRET BOSSES (Frostpeak Isle & Sunken Atoll)
      if (def.kind === 'secret_boss' && def.secretBossId) {
        const sb = SECRET_BOSSES[def.secretBossId];
        if (defeatedSecretBosses.includes(def.secretBossId)) {
          gameAudio.playMenuNav();
          setDialogueState({
            speaker: sb.name,
            role: 'Vanquished Secret Boss',
            lines: [
              `The ${sb.name} has already fallen to your guild.`,
              `Its ultimate promoted weapons (${sb.dropSummary}) rest in your Stash or equipped on your heroes!`,
            ],
            page: 0,
          });
          setMode('DIALOGUE');
          return;
        }
        gameAudio.playConfirmSelect();
        startBattle(4, undefined, {
          biome: sb.biome,
          secretBossId: sb.id,
        });
        return;
      }
      if (def.kind === 'hidden_shrine' && def.shrineReward) {
        const r = def.shrineReward;
        if (claimedShrines.includes(def.id)) {
          gameAudio.playMenuNav();
          setDialogueState({
            speaker: def.name,
            role: 'Blessed Hidden Shrine',
            lines: [
              r.lore,
              'Your guild already carries this sanctuary’s permanent blessing.',
            ],
            page: 0,
          });
          setMode('DIALOGUE');
          return;
        }
        setClaimedShrines((prev) => [...prev, def.id]);
        setGold((g) => g + r.gold);
        if (r.gearId) {
          setGearStash((prev) => ({
            ...prev,
            [r.gearId!]: (prev[r.gearId!] ?? 0) + 1,
          }));
        }
        setParty((prev) =>
          prev.map((h) => {
            const nextMaxHp = h.maxHp + (r.hpBonus ?? 0);
            const nextMaxMp = h.maxMp + (r.mpBonus ?? 0);
            return {
              ...h,
              maxHp: nextMaxHp,
              hp: nextMaxHp,
              maxMp: nextMaxMp,
              mp: nextMaxMp,
              atk: h.atk + (r.atkBonus ?? 0),
              def: h.def + (r.defBonus ?? 0),
              mag: h.mag + (r.magBonus ?? 0),
            };
          }),
        );
        setGameState((prev) => ({...prev, score: prev.score + r.score}));
        gameAudio.playLevelUpFanfare();
        triggerHeavyImpactFlash('rgba(56, 189, 248, 0.28)');
        setDialogueState({
          speaker: def.name,
          role: 'Hidden Shrine Claimed!',
          lines: [
            r.lore,
            `Rewards: +${r.gold}G, +${r.score} Valor, ${r.statBlessing}, and legendary gear added to your Stash!`,
          ],
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      if (def.kind === 'dungeon_entrance' && def.dungeonId) {
        enterDungeon(def.dungeonId);
        return;
      }
      if (def.kind === 'dungeon_exit' || def.kind === 'dungeon_portal') {
        exitDungeon();
        return;
      }
      if (def.kind === 'dungeon_switch' && def.dungeonId && def.switchId) {
        if (activatedDungeonSwitches.includes(def.switchId)) {
          gameAudio.playMenuNav();
          showToast(`${def.name} is already activated!`);
        } else {
          handleActivateDungeonSwitch(def.dungeonId, def.switchId);
        }
        return;
      }
      if (def.kind === 'dungeon_warp' && def.warpTarget) {
        gameAudio.playPowerupChime();
        triggerHeavyImpactFlash('rgba(192, 132, 252, 0.28)');
        setNearbyInteractable(null);
        setTeleportRequest((prev) => ({
          token: prev.token + 1,
          x: def.warpTarget![0],
          z: def.warpTarget![1],
        }));
        showToast(`Warped to ${def.warpLabel ?? 'distant chamber'}!`);
        return;
      }
      if (def.kind === 'dungeon_secret_wall' && def.secretWallId) {
        if (openedSecretWalls.includes(def.secretWallId)) return;
        setOpenedSecretWalls((prev) => [...prev, def.secretWallId!]);
        gameAudio.playLevelUpStinger();
        triggerHeavyImpactFlash('rgba(253, 224, 71, 0.25)');
        setNearbyInteractable(null);
        showToast('Cracked masonry collapses—revealing a hidden treasure vault!');
        return;
      }
      if (def.kind === 'dungeon_spring' && def.dungeonId) {
        if (usedDungeonSprings.includes(def.id)) {
          gameAudio.playMenuNav();
          showToast(`${def.name} waters have dimmed for this delve.`);
          return;
        }
        const healedParty = partyRef.current.map((h) => ({
          ...h,
          hp: h.maxHp,
          mp: h.maxMp,
        }));
        setUsedDungeonSprings((prev) => [...prev, def.id]);
        setParty(healedParty);
        gameAudio.playPowerupChime();
        triggerHeavyImpactFlash('rgba(56, 189, 248, 0.24)');
        saveGameToLocal({
          kind: 'auto',
          locationLabel: DUNGEONS[def.dungeonId].name,
          partyOverride: healedParty,
        });
        showToast(`Drank from ${def.name}! Party HP & MP fully restored & Auto-Saved!`);
        return;
      }
      if (def.kind === 'dungeon_wing_door' && def.dungeonId) {
        gameAudio.playErrorBuzz();
        const d = DUNGEONS[def.dungeonId];
        setDialogueState({
          speaker: def.name,
          role: d.name,
          lines: [
            'Heavy iron bars seal off the North-East Ossuary! Search the South-East Crypt for the Ossuary Gate Lever to raise this portcullis.',
          ],
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      if (def.kind === 'dungeon_door' && def.dungeonId) {
        gameAudio.playErrorBuzz();
        const d = DUNGEONS[def.dungeonId];
        const seals = getBossSealProgress(
          d,
          activatedDungeonSwitches,
          defeatedMiniBosses,
          unlockedDungeonDoors,
        );
        setDialogueState({
          speaker: `${def.name} (${seals.broken}/${seals.total} Seals)`,
          role: d.name,
          lines: [d.unlockHint],
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      if (def.kind === 'dungeon_miniboss' && def.dungeonId) {
        const d = DUNGEONS[def.dungeonId];
        if (defeatedMiniBosses.includes(d.miniBossId)) return;
        gameAudio.playConfirmSelect();
        startBattle(d.region, undefined, {
          dungeonId: def.dungeonId,
          miniBossId: d.miniBossId,
          miniBossUnlocksDungeon: d.miniBossUnlocksDoor
            ? def.dungeonId
            : undefined,
        });
        return;
      }
      if (def.kind === 'dungeon_boss' && def.dungeonId && def.bossRegion) {
        if (defeatedBosses.includes(def.bossRegion)) {
          showToast('Boss defeated! Step into the northern Exit Portal.');
          return;
        }
        gameAudio.playConfirmSelect();
        startBattle(def.bossRegion, def.bossRegion, {
          dungeonId: def.dungeonId,
        });
        return;
      }
      if (def.kind === 'inn') {
        gameAudio.playConfirmSelect();
        setActiveInn({
          name: def.roleLabel,
          keeperName: def.name,
          cost: def.innCost ?? getConfig('innCost'),
          skinColor: def.skinColor,
          clothesColor: def.clothesColor,
          pantsColor: def.pantsColor,
        });
        setMode('INN');
        return;
      }
      if (def.kind === 'armory') {
        gameAudio.playConfirmSelect();
        setActiveShop({
          shopId: def.shopId ?? 'alderbrook_armory',
          title: def.shopTitle ?? def.roleLabel.toUpperCase(),
          keeperName: def.name,
          skinColor: def.skinColor,
          clothesColor: def.clothesColor,
          pantsColor: def.pantsColor,
        });
        setShopHeroIdx(0);
        setArmoryTab('buy');
        setMode('SHOP_ARMORY');
        return;
      }
      if (def.kind === 'apothecary') {
        gameAudio.playConfirmSelect();
        setActiveShop({
          shopId: def.shopId ?? 'alderbrook_apothecary',
          title: def.shopTitle ?? def.roleLabel.toUpperCase(),
          keeperName: def.name,
          skinColor: def.skinColor,
          clothesColor: def.clothesColor,
          pantsColor: def.pantsColor,
        });
        setMode('SHOP_APOTHECARY');
        return;
      }
      if (def.kind === 'guild_master') {
        gameAudio.playConfirmSelect();
        setMode('GUILD_MASTER');
        return;
      }
      if (def.kind === 'bounty_board') {
        gameAudio.playConfirmSelect();
        setMode('BOUNTY_BOARD');
        return;
      }
      if (def.kind === 'chest' && def.chestReward) {
        if (openedChests.includes(def.id)) {
          gameAudio.playCrispClick();
          showToast(`${def.name} has already been looted.`);
          return;
        }
        const r = def.chestReward;
        setOpenedChests((prev) => [...prev, def.id]);
        setGold((g) => g + r.gold);
        if (r.itemId && r.itemCount) {
          setInventory((prev) => ({
            ...prev,
            [r.itemId!]: (prev[r.itemId!] ?? 0) + r.itemCount!,
          }));
        }
        if (r.gearId) {
          setGearStash((prev) => ({
            ...prev,
            [r.gearId!]: (prev[r.gearId!] ?? 0) + 1,
          }));
        }
        setBountyProgress((prev) => ({
          ...prev,
          chestsOpened: prev.chestsOpened + 1,
        }));
        setGameState((prev) => ({...prev, score: prev.score + 120}));
        gameAudio.playLevelUpStinger();
        showToast(`Opened ${def.name}: ${r.label}!`);
        return;
      }
      if (def.kind === 'campfire') {
        const nextDiscovered = discoveredCampfires.includes(def.id)
          ? discoveredCampfires
          : [...discoveredCampfires, def.id];
        setDiscoveredCampfires(nextDiscovered);
        if (usedCampfires.includes(def.id)) {
          gameAudio.playErrorBuzz();
          showToast(
            `${def.name} embers are cold. Rest at Alderbrook's Inn to rekindle campfires.`,
          );
          return;
        }
        const nextUsed = [...usedCampfires, def.id];
        const healedParty = partyRef.current.map((h) => ({
          ...h,
          hp: h.maxHp,
          mp: h.maxMp,
        }));
        setUsedCampfires(nextUsed);
        setParty(healedParty);
        gameAudio.playPowerupChime();
        saveGameToLocal({
          kind: 'auto',
          locationLabel: def.name,
          partyOverride: healedParty,
          usedCampfiresOverride: nextUsed,
          discoveredCampfiresOverride: nextDiscovered,
        });
        showToast(`Rested at ${def.name}! Restored, Fast Travel unlocked & Auto-Saved!`);
        return;
      }
      if (def.kind === 'boss_shrine' && def.bossRegion) {
        gameAudio.playConfirmSelect();
        if (def.bossRegion === 4 && !partyRef.current.every((h) => h.promoted)) {
          gameAudio.playErrorBuzz();
          showToast(
            'Dark Citadel is sealed! Defeat all 3 Shrine Bosses and promote with Guild Master Vance.',
          );
          return;
        }
        if (defeatedBosses.includes(def.bossRegion)) {
          setDialogueState({
            speaker: def.name,
            role: 'Cleansed Shrine',
            lines: [
              'The crimson corruption has faded from this shrine. Venture onward to confront the remaining guardians!',
            ],
            page: 0,
          });
          setMode('DIALOGUE');
          return;
        }
        startBattle(def.bossRegion, def.bossRegion);
        return;
      }
      // 4. MULTI-STEP CROSS-TOWN NPC SIDE QUESTS
      if (def.kind === 'npc') {
        const npcPortrait = {
          role: (def.id === 'npc_mayor' ? 'mayor' : 'guard') as
            | 'mayor'
            | 'guard',
          skinColor: def.skinColor,
          clothesColor: def.clothesColor,
          pantsColor: def.pantsColor,
        };

        const completeSideQuest = (
          qId: SideQuestId,
          speaker: string,
          lines: string[],
        ) => {
          const qDef = SIDE_QUESTS.find((q) => q.id === qId)!;
          setSideQuests((prev) => ({...prev, [qId]: 3}));
          setGold((g) => g + qDef.rewardGold);
          setGearStash((prev) => ({
            ...prev,
            [qDef.rewardGearId]: (prev[qDef.rewardGearId] ?? 0) + 1,
          }));
          const {nextParty, leveledCallouts} = applyXpToParty(
            partyRef.current,
            qDef.rewardXp,
          );
          setParty(nextParty);
          setGameState((prev) => ({
            ...prev,
            score: prev.score + qDef.rewardScore,
          }));
          gameAudio.playLevelUpFanfare();
          triggerHeavyImpactFlash('rgba(253, 224, 71, 0.26)');
          showToast(
            leveledCallouts.length > 0
              ? `Quest Complete! ${qDef.rewardSummary} · Level Up: ${leveledCallouts.join(', ')}`
              : `Quest Complete: ${qDef.title}! Received ${qDef.rewardSummary}!`,
          );
          setDialogueState({
            speaker,
            role: `Side Quest Completed · ${qDef.title}`,
            lines: [
              ...lines,
              `Relic Reward: ${qDef.rewardSummary} (Unique relic added to Gear Stash!)`,
            ],
            page: 0,
            npcPortrait,
          });
          setMode('DIALOGUE');
        };

        // --- SIDE QUEST 1: Crest of the Sunken Abbey (Briargate -> Port Mire -> Briargate) ---
        if (def.id === 'briargate_npc_1') {
          const st = sideQuests.quest_ancient_crest ?? 0;
          if (st === 0) {
            gameAudio.playPowerupChime();
            setSideQuests((prev) => ({...prev, quest_ancient_crest: 1}));
            showToast('Side Quest Started: Crest of the Sunken Abbey!');
            setDialogueState({
              speaker: def.name,
              role: 'Side Quest · Crest of the Sunken Abbey',
              lines: [
                'Guild of Four! My scouts unearthed an ancient Stag Crest buried beneath Briargate’s roots, etched with the mark of a sunken abbey.',
                'Please carry this Briargate Stag Crest east to Scholar Isolde in Port Mire—she is the only lorekeeper who can read its seal, then bring word back to me!',
              ],
              page: 0,
              npcPortrait,
            });
            setMode('DIALOGUE');
            return;
          }
          if (st === 2) {
            completeSideQuest('quest_ancient_crest', def.name, [
              'So the crest truly belonged to the first Border Wardens of Briargate and Port Mire! With Isolde’s cipher, we can restore our outer watch-beacons.',
              'Take this restored Abbey Ward Crest—may its ward shield your party against every storm!',
            ]);
            return;
          }
        }
        if (
          def.id === 'portmire_npc_1' &&
          (sideQuests.quest_ancient_crest ?? 0) === 1
        ) {
          gameAudio.playPowerupChime();
          setSideQuests((prev) => ({...prev, quest_ancient_crest: 2}));
          showToast('Quest Updated: Return the Abbey Cipher Scroll to Captain Hale in Briargate!');
          setDialogueState({
            speaker: def.name,
            role: 'Side Quest · Crest of the Sunken Abbey',
            lines: [
              'Wait—is that the Briargate Stag Crest?! These runes prove our sunken abbey once stood linked by oath with Briargate’s rangers!',
              'I have transcribed the Abbey Cipher Scroll for Captain Hale. Carry it back west to Briargate—he will know how to reawaken the relic’s power!',
            ],
            page: 0,
            npcPortrait,
          });
          setMode('DIALOGUE');
          return;
        }

        // --- SIDE QUEST 2: Embers of the Forge (Ashenwatch -> Alderbrook -> Ashenwatch) ---
        if (def.id === 'ashenwatch_npc_1') {
          const st = sideQuests.quest_ember_draught ?? 0;
          if (st === 0) {
            gameAudio.playPowerupChime();
            setSideQuests((prev) => ({...prev, quest_ember_draught: 1}));
            showToast('Side Quest Started: Embers of the Forge!');
            setDialogueState({
              speaker: def.name,
              role: 'Side Quest · Embers of the Forge',
              lines: [
                'Sulfur clouds from Volcanic Caldera have been wearing down our stonewatch garrison, and our supply runners can’t break through the ridge alone.',
                'Take my sealed Garrison Charter south to Mayor Aldric in Alderbrook so he can pack Frostleaf Relief Tonics, then bring the satchel back up to Ashenwatch!',
              ],
              page: 0,
              npcPortrait,
            });
            setMode('DIALOGUE');
            return;
          }
          if (st === 2) {
            completeSideQuest('quest_ember_draught', def.name, [
              'The Frostleaf Relief Satchel from Alderbrook! My smiths and sentries will breathe easy again along Cinder Ridge.',
              'Master Dain tempered this Ashenfire Talisman in gratitude—its flame will supercharge your guild’s strikes and magic!',
            ]);
            return;
          }
        }
        if (
          def.id === 'npc_mayor' &&
          (sideQuests.quest_ember_draught ?? 0) === 1
        ) {
          gameAudio.playPowerupChime();
          setSideQuests((prev) => ({...prev, quest_ember_draught: 2}));
          showToast('Quest Updated: Deliver the Frostleaf Relief Satchel to Commander Korr in Ashenwatch!');
          setDialogueState({
            speaker: def.name,
            role: 'Side Quest · Embers of the Forge',
            lines: [
              'Commander Korr’s Garrison Charter from Ashenwatch! Herbalist Fern and I already have crates of Frostleaf Tonic ready for the northern bastion.',
              'Take this Frostleaf Relief Satchel back north to Commander Korr in Ashenwatch—Alderbrook never abandons its frontier!',
            ],
            page: 0,
            npcPortrait,
          });
          setMode('DIALOGUE');
          return;
        }

        // --- SIDE QUEST 3: Hunt of the Glacial Stalker (Port Mire -> Frostpeak Isle -> Port Mire) ---
        if (def.id === 'portmire_npc_3') {
          const st = sideQuests.quest_frost_stalker ?? 0;
          if (st === 0) {
            gameAudio.playPowerupChime();
            setSideQuests((prev) => ({...prev, quest_frost_stalker: 1}));
            showToast('Side Quest Started: Hunt the Glacial Stalker on Frostpeak Isle (NE)!');
            setDialogueState({
              speaker: def.name,
              role: 'Side Quest · Hunt of the Glacial Stalker',
              lines: [
                'Mariners charting the northeast ocean have spotted a ferocious white-furred apex beast prowling Frostpeak Isle—the rare Glacial Stalker!',
                'Once you unlock the Sailing Ship (or Airship), travel to Frostpeak Isle in the northeast, hunt down the Glacial Stalker, and return its Rimefang Trophy to me!',
              ],
              page: 0,
              npcPortrait,
            });
            setMode('DIALOGUE');
            return;
          }
          if (st === 2) {
            completeSideQuest('quest_frost_stalker', def.name, [
              'By the harbor lanterns—the Rimefang Trophy! You truly tracked and bested the Glacial Stalker across the frozen sea!',
              'We bound its frost-crystal core into this Glacial Heart Relic. Wear it with pride, champions of Alderbrook!',
            ]);
            return;
          }
        }
      }

      if (def.dialogue && def.dialogue.length > 0) {
        gameAudio.playConfirmSelect();
        const npcPortrait =
          def.kind === 'npc'
            ? {
                role: (def.id === 'npc_mayor' ? 'mayor' : 'guard') as
                  | 'mayor'
                  | 'guard',
                skinColor: def.skinColor,
                clothesColor: def.clothesColor,
                pantsColor: def.pantsColor,
              }
            : undefined;
        setDialogueState({
          speaker: def.name,
          role: def.roleLabel,
          lines: def.dialogue,
          page: 0,
          npcPortrait,
        });
        setMode('DIALOGUE');
      }
    },
    [
      defeatedBosses,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      activatedDungeonSwitches,
      openedSecretWalls,
      usedDungeonSprings,
      openedChests,
      usedCampfires,
      claimedShrines,
      sideQuests,
      inspectedMonoliths,
      defeatedSecretBosses,
      discoveredCampfires,
      handleBoardVehicle,
      triggerHeavyImpactFlash,
      enterDungeon,
      exitDungeon,
      handleActivateDungeonSwitch,
      startBattle,
      saveGameToLocal,
      showToast,
    ],
  );

  const applyGearChange = (
    hero: HeroMember,
    slot: 'weapon' | 'armor' | 'accessory',
    nextGear: GearDef | null,
  ): HeroMember => {
    const prevId =
      slot === 'weapon'
        ? hero.weaponId
        : slot === 'armor'
          ? hero.armorId
          : hero.accessoryId;
    const prevGear = ARMORY_GEAR.find((g) => g.id === prevId);
    const hpDelta = (nextGear?.hpBonus ?? 0) - (prevGear?.hpBonus ?? 0);
    const mpDelta = (nextGear?.mpBonus ?? 0) - (prevGear?.mpBonus ?? 0);
    const nextMaxHp = Math.max(10, hero.maxHp + hpDelta);
    const nextMaxMp = Math.max(5, hero.maxMp + mpDelta);
    return {
      ...hero,
      weaponId: slot === 'weapon' ? (nextGear?.id ?? null) : hero.weaponId,
      armorId: slot === 'armor' ? (nextGear?.id ?? null) : hero.armorId,
      accessoryId:
        slot === 'accessory' ? (nextGear?.id ?? null) : hero.accessoryId,
      maxHp: nextMaxHp,
      hp: Math.min(nextMaxHp, hero.hp + Math.max(0, hpDelta)),
      maxMp: nextMaxMp,
      mp: Math.min(nextMaxMp, hero.mp + Math.max(0, mpDelta)),
    };
  };

  const handleBuyGear = (gear: GearDef) => {
    const hero = party[shopHeroIdx];
    if (!hero) return;
    const currentId =
      gear.slot === 'weapon'
        ? hero.weaponId
        : gear.slot === 'armor'
          ? hero.armorId
          : hero.accessoryId;
    if (currentId === gear.id) {
      gameAudio.playErrorBuzz();
      showToast(`${hero.name} already equips ${gear.name}.`);
      return;
    }
    if (gold < gear.cost) {
      gameAudio.playErrorBuzz();
      showToast('Not enough Gold!');
      return;
    }
    gameAudio.playShopBuy();
    gameAudio.playEquipGear();
    setGold((g) => g - gear.cost);
    if (currentId) {
      setGearStash((prev) => ({
        ...prev,
        [currentId]: (prev[currentId] ?? 0) + 1,
      }));
    }
    setParty((prev) =>
      prev.map((h, i) =>
        i === shopHeroIdx ? applyGearChange(h, gear.slot, gear) : h,
      ),
    );
    showToast(`Equipped ${gear.name} on ${hero.name}!`);
  };

  const handleEquipFromStash = (heroIdx: number, gear: GearDef) => {
    const hero = party[heroIdx];
    if (!hero || (gearStash[gear.id] ?? 0) <= 0) return;
    if (gear.promotedOnly && !hero.promoted) {
      gameAudio.playErrorBuzz();
      showToast(
        `${gear.name} is a Promoted-Class Ultimate Weapon! Promote ${hero.name} with Guild Master Vance first.`,
      );
      return;
    }
    const displacedId =
      gear.slot === 'weapon'
        ? hero.weaponId
        : gear.slot === 'armor'
          ? hero.armorId
          : hero.accessoryId;
    if (displacedId === gear.id) return;

    gameAudio.playEquipGear();
    setGearStash((prev) => {
      const next = {...prev};
      next[gear.id] = Math.max(0, (next[gear.id] ?? 0) - 1);
      if (displacedId) {
        next[displacedId] = (next[displacedId] ?? 0) + 1;
      }
      return next;
    });
    setParty((prev) =>
      prev.map((h, i) =>
        i === heroIdx ? applyGearChange(h, gear.slot, gear) : h,
      ),
    );
  };

  const handleUnequipGear = (
    heroIdx: number,
    slot: 'weapon' | 'armor' | 'accessory',
  ) => {
    const hero = party[heroIdx];
    if (!hero) return;
    const currentId =
      slot === 'weapon'
        ? hero.weaponId
        : slot === 'armor'
          ? hero.armorId
          : hero.accessoryId;
    if (!currentId) return;

    gameAudio.playEquipGear();
    setGearStash((prev) => ({
      ...prev,
      [currentId]: (prev[currentId] ?? 0) + 1,
    }));
    setParty((prev) =>
      prev.map((h, i) => (i === heroIdx ? applyGearChange(h, slot, null) : h)),
    );
  };

  const handleSetPartyLeader = (heroIdx: number) => {
    if (heroIdx <= 0 || heroIdx >= party.length) return;
    gameAudio.playConfirmSelect();
    const chosenName = party[heroIdx].name;
    setParty((prev) => {
      const next = [...prev];
      const [picked] = next.splice(heroIdx, 1);
      next.unshift(picked);
      return next.map((h, idx) => ({...h, slotIndex: idx}));
    });
    setPartySheetHeroIdx(0);
    showToast(`${chosenName} now leads the party!`);
  };

  const handleMoveHeroFormation = (heroIdx: number, delta: -1 | 1) => {
    const targetIdx = heroIdx + delta;
    if (targetIdx < 0 || targetIdx >= party.length) return;
    gameAudio.playCrispClick();
    setParty((prev) => {
      const next = [...prev];
      const temp = next[heroIdx];
      next[heroIdx] = next[targetIdx];
      next[targetIdx] = temp;
      return next.map((h, idx) => ({...h, slotIndex: idx}));
    });
    setPartySheetHeroIdx(targetIdx);
  };

  const handleDiscoverCampfire = useCallback(
    (id: string) => {
      setDiscoveredCampfires((prev) => {
        if (prev.includes(id)) return prev;
        const found = TOWN_AND_WORLD_INTERACTABLES.find((d) => d.id === id);
        if (found) {
          showToast(`Discovered ${found.name}! Fast Travel unlocked on Map.`);
        }
        return [...prev, id];
      });
    },
    [showToast],
  );

  const handleDiscoverTown = useCallback(
    (id: string) => {
      setDiscoveredTowns((prev) => {
        if (prev.includes(id)) return prev;
        const found = SETTLEMENTS.find((s) => s.id === id);
        if (found) {
          gameAudio.playPowerupChime();
          showToast(`Discovered ${found.name}! Fast Travel unlocked on Realm Map.`);
        }
        return [...prev, id];
      });
    },
    [showToast],
  );

  const handleFastTravel = useCallback(
    (label: string, x: number, z: number) => {
      if (activeDungeon) {
        exitDungeon({label, x, z, nextRegion: 'town'});
        return;
      }
      // Cleanly park any active vehicle (or recall to home dock/meadow if over inaccessible terrain)
      if (activeVehicle === 'ship') {
        const cur = playerPosRef.current;
        setShipPos(
          findDockBeachPoint(cur.x, cur.z) ? [cur.x, cur.z] : DEFAULT_SHIP_POS,
        );
        setActiveVehicle('none');
      } else if (activeVehicle === 'airship') {
        const cur = playerPosRef.current;
        setAirshipPos(
          canAirshipLand(cur.x, cur.z) ? [cur.x, cur.z] : DEFAULT_AIRSHIP_POS,
        );
        setActiveVehicle('none');
      }
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      gameAudio.playPowerupChime();
      setIsMapOpen(false);
      setTeleportRequest((prev) => ({token: prev.token + 1, x, z}));
      showToast(`Fast Traveled to ${label}!`);
    },
    [activeDungeon, activeVehicle, exitDungeon, showToast],
  );

  const handleBuyConsumable = (itemId: string, cost: number, name: string) => {
    if (gold < cost) {
      gameAudio.playErrorBuzz();
      showToast('Not enough Gold!');
      return;
    }
    gameAudio.playShopBuy();
    setGold((g) => g - cost);
    setInventory((prev) => ({...prev, [itemId]: (prev[itemId] ?? 0) + 1}));
    showToast(`Purchased ${name}!`);
  };

  const handleInnRest = () => {
    const cost = activeInn.cost;
    const needsHeal = party.some((h) => h.hp < h.maxHp || h.mp < h.maxMp);
    const charge = needsHeal && gold >= cost ? cost : 0;
    const nextGold = gold - charge;
    const healedParty = party.map((h) => ({...h, hp: h.maxHp, mp: h.maxMp}));
    if (charge > 0) setGold(nextGold);
    setParty(healedParty);
    setUsedCampfires([]);
    gameAudio.playPowerupChime();
    saveGameToLocal({
      kind: 'auto',
      locationLabel: activeInn.name,
      partyOverride: healedParty,
      goldOverride: nextGold,
      usedCampfiresOverride: [],
      regionOverride: region,
    });
    showToast(
      !needsHeal
        ? `Rested & Auto-Saved at ${activeInn.name} (Free)!`
        : charge > 0
          ? `Rested at ${activeInn.name} (-${charge}g). Restored, campfires rekindled & Auto-Saved!`
          : `${activeInn.keeperName} offered a free bed! Restored & Auto-Saved!`,
    );
    setMode('EXPLORE');
  };

  const handlePromoteParty = () => {
    const allRegionalCleared = [1, 2, 3].every((id) =>
      defeatedBosses.includes(id),
    );
    if (!allRegionalCleared) {
      gameAudio.playErrorBuzz();
      showToast('Defeat all 3 regional Shrine Bosses first!');
      return;
    }
    if (party.every((h) => h.promoted)) {
      gameAudio.playCrispClick();
      return;
    }

    const hpMult = getConfig('partyHpMultiplier');
    const promotedParty = party.map((h) => {
      if (h.promoted) return h;
      const bonus = HERO_CLASSES[h.classId].promotionBonus;
      const nextMaxHp = h.maxHp + Math.round(bonus.hp * hpMult);
      const nextMaxMp = h.maxMp + bonus.mp;
      return {
        ...h,
        promoted: true,
        maxHp: nextMaxHp,
        hp: nextMaxHp,
        maxMp: nextMaxMp,
        mp: nextMaxMp,
        atk: h.atk + bonus.atk,
        def: h.def + bonus.def,
        mag: h.mag + bonus.mag,
        spd: h.spd + bonus.spd,
      };
    });

    setParty(promotedParty);
    setGameState((prev) => ({
      ...prev,
      score: prev.score + 800,
      level: TOTAL_LEVELS,
    }));
    gameAudio.playLevelUpFanfare();
    triggerHeavyImpactFlash('rgba(253, 224, 71, 0.32)');
    saveGameToLocal({
      kind: 'auto',
      locationLabel: 'Alderbrook Guild Hall',
      partyOverride: promotedParty,
      regionOverride: 'town',
    });
    showToast(
      'CLASS PROMOTION COMPLETE! Guild Airship unlocked outside Alderbrook North Gate — fly over the mountains to the Dark Citadel!',
    );
    setMode('EXPLORE');
  };

  const handleSellStashedGear = (gear: GearDef) => {
    if ((gearStash[gear.id] ?? 0) <= 0) return;
    const sellPrice = Math.max(10, Math.round(gear.cost * 0.5));
    gameAudio.playShopBuy();
    setGearStash((prev) => ({
      ...prev,
      [gear.id]: Math.max(0, (prev[gear.id] ?? 0) - 1),
    }));
    setGold((g) => g + sellPrice);
    showToast(`Sold ${gear.name} for +${sellPrice}g!`);
  };

  const handleAutoHealParty = () => {
    let potions = inventory.potion ?? 0;
    let hiPotions = inventory.hi_potion ?? 0;
    let feathers = inventory.feather ?? 0;
    let usedPotions = 0;
    let usedHiPotions = 0;
    let usedFeathers = 0;

    const nextParty = party.map((h) => {
      let hp = h.hp;
      if (hp <= 0 && feathers > 0) {
        feathers -= 1;
        usedFeathers += 1;
        hp = Math.max(1, Math.round(h.maxHp * 0.6));
      }
      while (hp > 0 && hp < h.maxHp && (potions > 0 || hiPotions > 0)) {
        if (h.maxHp - hp >= 85 && hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + 130);
        } else if (potions > 0) {
          potions -= 1;
          usedPotions += 1;
          hp = Math.min(h.maxHp, hp + 55);
        } else if (hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + 130);
        }
      }
      return {...h, hp};
    });

    if (usedPotions === 0 && usedHiPotions === 0 && usedFeathers === 0) {
      gameAudio.playErrorBuzz();
      showToast(
        party.every((h) => h.hp >= h.maxHp)
          ? 'Every hero is already at full HP!'
          : 'No healing Potions or Phoenix Feathers left!',
      );
      return;
    }

    setParty(nextParty);
    setInventory((prev) => ({
      ...prev,
      potion: potions,
      hi_potion: hiPotions,
      feather: feathers,
    }));
    gameAudio.playPotionGulp();
    const totalPots = usedPotions + usedHiPotions;
    showToast(
      `Auto-healed party (used ${totalPots} Potion${totalPots === 1 ? '' : 's'}${
        usedFeathers > 0 ? `, ${usedFeathers} Feather${usedFeathers === 1 ? '' : 's'}` : ''
      })!`,
    );
  };

  const getBountyCount = useCallback(
    (bounty: BountyDef): number => {
      if (bounty.kind === 'kills_r1') return bountyProgress.killsR1;
      if (bounty.kind === 'kills_r2') return bountyProgress.killsR2;
      if (bounty.kind === 'chests') return bountyProgress.chestsOpened;
      return defeatedBosses.filter((r) => r === 1 || r === 2).length;
    },
    [bountyProgress, defeatedBosses],
  );

  const handleClaimBounty = (bounty: BountyDef) => {
    if (bountyProgress.claimedIds.includes(bounty.id)) return;
    if (getBountyCount(bounty) < bounty.goal) {
      gameAudio.playErrorBuzz();
      return;
    }

    setBountyProgress((prev) => ({
      ...prev,
      claimedIds: [...prev.claimedIds, bounty.id],
    }));
    setGold((g) => g + bounty.rewardGold);
    if (bounty.rewardItemId && bounty.rewardItemCount) {
      setInventory((prev) => ({
        ...prev,
        [bounty.rewardItemId!]:
          (prev[bounty.rewardItemId!] ?? 0) + bounty.rewardItemCount!,
      }));
    }
    if (bounty.rewardGearId) {
      setGearStash((prev) => ({
        ...prev,
        [bounty.rewardGearId!]: (prev[bounty.rewardGearId!] ?? 0) + 1,
      }));
    }

    // Grant party XP and detect all hero level-ups + Lv 4 skill unlocks
    const leveledCallouts: string[] = [];
    const nextParty = party.map((h) => {
      const hero = {...h, xp: h.xp + bounty.rewardXp};
      const def = HERO_CLASSES[hero.classId];
      const hpMult = getConfig('partyHpMultiplier');
      while (hero.xp >= hero.xpToNext) {
        hero.xp -= hero.xpToNext;
        hero.level += 1;
        hero.xpToNext = 45 + (hero.level - 1) * 35;
        const addHp = Math.round(def.growthHp * hpMult);
        hero.maxHp += addHp;
        hero.hp = hero.maxHp;
        hero.maxMp += def.growthMp;
        hero.mp = hero.maxMp;
        hero.atk += def.growthAtk;
        hero.def += def.growthDef;
        hero.mag += def.growthMag;
        hero.spd += def.growthSpd;
        const unlockedSkill = def.skills.find(
          (sk) => sk.unlockLevel === hero.level,
        );
        leveledCallouts.push(
          unlockedSkill
            ? `${hero.name} Lv${hero.level} (+${unlockedSkill.name}!)`
            : `${hero.name} Lv${hero.level}`,
        );
      }
      return hero;
    });
    setParty(nextParty);

    setGameState((prev) => ({...prev, score: prev.score + 250}));
    if (leveledCallouts.length > 0) {
      gameAudio.playLevelUpFanfare();
    } else {
      gameAudio.playShopBuy();
    }
    showToast(
      leveledCallouts.length > 0
        ? `Bounty Claimed! Level Up: ${leveledCallouts.join(', ')}`
        : `Bounty Claimed: ${bounty.title} (${bounty.rewardSummary})!`,
    );
  };

  const handleUseFieldItem = (itemId: string, heroIdx: number) => {
    const item = APOTHECARY_ITEMS.find((it) => it.id === itemId);
    const hero = party[heroIdx];
    if (!item || !hero || (inventory[itemId] ?? 0) <= 0) return;
    if (item.kind === 'bomb') return;
    if (item.kind === 'heal_hp' && (hero.hp <= 0 || hero.hp >= hero.maxHp)) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (item.kind === 'heal_mp' && (hero.hp <= 0 || hero.mp >= hero.maxMp)) {
      gameAudio.playErrorBuzz();
      return;
    }
    if (item.kind === 'revive' && hero.hp > 0) {
      gameAudio.playErrorBuzz();
      return;
    }
    setInventory((prev) => ({...prev, [itemId]: Math.max(0, (prev[itemId] ?? 0) - 1)}));
    setParty((prev) =>
      prev.map((h, i) => {
        if (i !== heroIdx) return h;
        if (item.kind === 'revive') {
          return {...h, hp: Math.max(1, Math.round(h.maxHp * 0.6))};
        }
        if (item.kind === 'heal_hp') {
          return {...h, hp: Math.min(h.maxHp, h.hp + item.power)};
        }
        return {...h, mp: Math.min(h.maxMp, h.mp + item.power)};
      }),
    );
    gameAudio.playPotionGulp();
  };

  const isMusicPlaying =
    (gameState.status === 'PLAYING' || gameState.status === 'VICTORY') &&
    !isGameMenuOpen &&
    !isHowToPlayOpen;
  const activeMusicTheme: RetroThemeId =
    gameState.status === 'VICTORY'
      ? 'ending'
      : mode === 'BATTLE' && battle
        ? battle.phase === 'VICTORY_BANNER'
          ? 'victory'
          : battle.isBoss
            ? 'boss'
            : 'battle'
        : activeDungeon
          ? 'dungeon'
          : activeVehicle !== 'none'
            ? 'voyage'
            : mode === 'PARTY_CREATE' ||
                region === 'town' ||
                region === 'briargate' ||
                region === 'port_mire' ||
                region === 'ashenwatch'
              ? 'town'
              : 'overworld';
  const activeRegionMeta = REGION_LABELS[region] ?? REGION_LABELS.town;
  const creatorHero = party[selectedCreatorSlot] ?? party[0];
  const inspectedHero = party[partySheetHeroIdx] ?? party[0];
  const inspectedStats = inspectedHero
    ? getHeroStatBreakdown(inspectedHero)
    : null;
  const stashedGearList = ARMORY_GEAR.filter((g) => (gearStash[g.id] ?? 0) > 0);
  const regionalBossesCleared = [1, 2, 3].filter((id) =>
    defeatedBosses.includes(id),
  ).length;
  const isPartyPromoted = party.length > 0 && party.every((h) => Boolean(h.promoted));
  const canPromote = regionalBossesCleared >= 3 && !isPartyPromoted;
  const shipUnlocked = defeatedBosses.includes(2);
  const airshipUnlocked = isPartyPromoted;

  const claimableBountyCount = GUILD_BOUNTIES.filter(
    (b) =>
      !bountyProgress.claimedIds.includes(b.id) &&
      getBountyCount(b) >= b.goal,
  ).length;

  // Compute current primary objective direction & distance (supports both Indoor Dungeons & Overworld)
  const compassObjective = useMemo(() => {
    if (activeDungeon) {
      const d = DUNGEONS[activeDungeon];
      const seals = getBossSealProgress(
        d,
        activatedDungeonSwitches,
        defeatedMiniBosses,
        unlockedDungeonDoors,
      );
      const bossDead = defeatedBosses.includes(d.region);
      let tx = d.bossPosition[0];
      let tz = d.bossPosition[2];
      let label = `Boss: ${d.bossName}`;
      if (bossDead) {
        tx = d.portalPosition[0];
        tz = d.portalPosition[2];
        label = 'Overworld Exit Portal';
      } else if (!seals.isOpen) {
        const nextSw = d.switches.find(
          (sw) => !activatedDungeonSwitches.includes(sw.id),
        );
        if (nextSw) {
          tx = nextSw.position[0];
          tz = nextSw.position[2];
          label = `${nextSw.name} (${seals.broken}/${seals.total})`;
        } else if (
          d.requiresMiniBoss &&
          !defeatedMiniBosses.includes(d.miniBossId)
        ) {
          tx = d.miniBossPosition[0];
          tz = d.miniBossPosition[2];
          label = `${d.miniBossName} (${seals.broken}/${seals.total})`;
        }
      }
      const dx = tx - mapPosSnapshot.x;
      const dz = tz - mapPosSnapshot.z;
      return {
        name: label,
        dir: getCardinalDirection(dx, dz),
        dist: Math.round(Math.hypot(dx, dz)),
      };
    }

    if (canPromote) {
      const gm = TOWN_AND_WORLD_INTERACTABLES.find(
        (d) => d.kind === 'guild_master',
      );
      if (gm) {
        const dx = gm.position[0] - mapPosSnapshot.x;
        const dz = gm.position[2] - mapPosSnapshot.z;
        return {
          name: 'Promote: Guild Master',
          dir: getCardinalDirection(dx, dz),
          dist: Math.round(Math.hypot(dx, dz)),
        };
      }
    }

    const shrines = TOWN_AND_WORLD_INTERACTABLES.filter((d) => {
      if (d.kind !== 'boss_shrine' && d.kind !== 'dungeon_entrance') return false;
      if (d.bossRegion === 4 && !isPartyPromoted) return false;
      return !defeatedBosses.includes(d.bossRegion ?? 0);
    });
    if (shrines.length === 0) return null;
    shrines.sort((a, b) => (a.bossRegion ?? 9) - (b.bossRegion ?? 9));
    const target = shrines[0];
    const dx = target.position[0] - mapPosSnapshot.x;
    const dz = target.position[2] - mapPosSnapshot.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const dir = getCardinalDirection(dx, dz);
    return {name: target.name, dir, dist};
  }, [
    activeDungeon,
    unlockedDungeonDoors,
    activatedDungeonSwitches,
    defeatedMiniBosses,
    canPromote,
    isPartyPromoted,
    defeatedBosses,
    mapPosSnapshot.x,
    mapPosSnapshot.z,
  ]);

  // Compute upcoming 6 actors for Battle Turn-Order Bar
  const upcomingTurnActors = useMemo(() => {
    if (!battle || battle.phase === 'VICTORY_BANNER') return [];
    const list: Array<{
      key: string;
      name: string;
      side: 'hero' | 'enemy';
      isCurrent: boolean;
    }> = [];
    const len = battle.turnOrder.length;
    if (len === 0) return list;
    for (let offset = 0; offset < len && list.length < 6; offset++) {
      const idx = (battle.turnCursor + offset) % len;
      const entry = battle.turnOrder[idx];
      if (!entry) continue;
      if (entry.side === 'hero') {
        const h = party.find((p) => p.id === entry.id);
        if (h && h.hp > 0) {
          list.push({
            key: `${idx}-${h.id}`,
            name: h.name,
            side: 'hero',
            isCurrent: offset === 0,
          });
        }
      } else {
        const en = battle.enemies.find((e) => e.uid === entry.id);
        if (en && en.hp > 0) {
          list.push({
            key: `${idx}-${en.uid}`,
            name: en.name.split(' ')[0],
            side: 'enemy',
            isCurrent: offset === 0,
          });
        }
      }
    }
    return list;
  }, [battle, party]);

  return (
    <div className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-[#0b0e1d] text-white font-pixel-ui select-none">
      {/* Classic 16-bit SNES / Pixel Remaster Royal-Blue Window System */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=Press+Start+2P&display=swap');
        .font-pixel-title { font-family: 'Press Start 2P', monospace; letter-spacing: 0.02em; text-shadow: 1.5px 1.5px 0 #050922; }
        .font-pixel-ui { font-family: 'Pixelify Sans', 'Courier New', monospace; text-shadow: 1px 1px 0 #050922; }
        .canvas-wrapper canvas { image-rendering: pixelated; image-rendering: crisp-edges; }
        .pixel-panel {
          border-radius: 6px;
          background: linear-gradient(180deg, #1d3c99 0%, #0e216b 55%, #07113d 100%);
          color: #ffffff;
          border: 2px solid #f4f7ff;
          box-shadow:
            0 0 0 2px #060a1f,
            inset 0 0 0 1.5px rgba(10, 20, 74, 0.9),
            0 4px 12px rgba(4, 7, 24, 0.72);
        }
        .pixel-panel-danger {
          border-radius: 6px;
          background: linear-gradient(180deg, #63192c 0%, #380d1b 55%, #1d060f 100%);
          color: #ffffff;
          border: 2px solid #f4f7ff;
          box-shadow:
            0 0 0 2px #060a1f,
            inset 0 0 0 1.5px rgba(90, 16, 36, 0.85),
            0 4px 12px rgba(4, 7, 24, 0.75);
        }
        .pixel-panel-victory {
          border-radius: 6px;
          background: linear-gradient(180deg, #175285 0%, #0c2b66 55%, #07153d 100%);
          color: #ffffff;
          border: 2px solid #f4f7ff;
          box-shadow:
            0 0 0 2px #060a1f,
            inset 0 0 0 1.5px rgba(14, 46, 102, 0.85),
            0 4px 12px rgba(4, 7, 24, 0.75);
        }
        .pixel-subpanel {
          border-radius: 4px;
          background: rgba(6, 15, 56, 0.65);
          border: 1.5px solid rgba(226, 236, 255, 0.6);
        }
        .pixel-badge {
          border-radius: 4px;
          border-width: 1.5px;
          border-style: solid;
          padding: 1px 6px;
          box-shadow: 1px 1px 0 0 rgba(5, 9, 30, 0.75);
        }
        .pixel-btn-primary {
          border-radius: 4px;
          background: linear-gradient(180deg, #3266e6 0%, #193ba6 100%);
          color: #ffffff;
          font-weight: 700;
          border: 2px solid #ffffff;
          box-shadow:
            0 0 0 1px #060a1f,
            inset 0 1px 0 rgba(255, 255, 255, 0.35),
            2px 2px 0 rgba(5, 9, 30, 0.75);
          transition: transform 60ms steps(2), filter 80ms;
        }
        .pixel-btn-primary:hover:not(:disabled) {
          filter: brightness(1.16);
        }
        .pixel-btn-primary:active:not(:disabled) {
          transform: translateY(1px);
        }
        .pixel-btn-secondary {
          border-radius: 4px;
          background: linear-gradient(180deg, #163082 0%, #0b1952 100%);
          color: #f4f7ff;
          font-weight: 600;
          border: 1.5px solid rgba(230, 238, 255, 0.75);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.14),
            1.5px 1.5px 0 rgba(5, 9, 30, 0.75);
          transition: transform 60ms steps(2), background-color 80ms, border-color 80ms;
        }
        .pixel-btn-secondary:hover:not(:disabled) {
          background: linear-gradient(180deg, #254cc2 0%, #13287d 100%);
          border-color: #ffffff;
        }
        .pixel-btn-secondary:active:not(:disabled) {
          transform: translateY(1px);
        }
        .pixel-btn-danger {
          border-radius: 4px;
          background: linear-gradient(180deg, #991b2b 0%, #5c0d18 100%);
          color: #ffffff;
          font-weight: 700;
          border: 1.5px solid #ffd5dc;
          box-shadow: 1.5px 1.5px 0 rgba(5, 9, 30, 0.75);
          transition: transform 60ms steps(2), filter 80ms;
        }
        .pixel-btn-danger:hover:not(:disabled) {
          filter: brightness(1.15);
          border-color: #ffffff;
        }
        .pixel-btn-danger:active:not(:disabled) {
          transform: translateY(1px);
        }
        .pixel-bar {
          border-radius: 2px;
          background: #050b29;
          border: 1px solid rgba(226, 236, 255, 0.65);
          overflow: hidden;
        }
        [data-overlay-container] button:focus-visible,
        [data-overlay-container] button:focus {
          outline: 2px solid #fde047;
          outline-offset: 1px;
          border-color: #fde047 !important;
          box-shadow: 0 0 0 2px #060a1f, 0 0 10px rgba(253, 224, 71, 0.55);
        }
        @keyframes rpgCursorBob {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(2px); }
        }
        .rpg-cursor-bob {
          animation: rpgCursorBob 0.7s steps(2) infinite;
        }
        @keyframes ultimateScreenFlash {
          0% { opacity: 0.95; filter: brightness(2.2); }
          28% { opacity: 0.22; filter: brightness(1.3); }
          52% { opacity: 0.82; filter: brightness(1.8); }
          100% { opacity: 0; filter: brightness(1); }
        }
        .ultimate-flash-anim {
          animation: ultimateScreenFlash 0.42s ease-out forwards;
        }
        @keyframes parchmentBannerIn {
          0% { opacity: 0; transform: translateY(-10px) scaleX(0.92); }
          14% { opacity: 1; transform: translateY(0) scaleX(1); }
          84% { opacity: 1; transform: translateY(0) scaleX(1); }
          100% { opacity: 0; transform: translateY(-6px) scaleX(0.96); }
        }
        .pixel-parchment-banner {
          border-radius: 6px;
          background: linear-gradient(180deg, #1d3c99 0%, #0b1b59 100%);
          color: #ffffff;
          border: 2px solid #f4f7ff;
          box-shadow:
            0 0 0 2px #060a1f,
            0 3px 10px rgba(4, 7, 24, 0.72);
          animation: parchmentBannerIn 2.9s ease-out forwards;
        }
      `}</style>

      <RetroMusicPlayer
        theme={activeMusicTheme}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume') * 1.45 * masterVolume}
      />

      {/* MAIN UNOBSTRUCTED FULL-SCREEN 3D VIEWPORT CONTAINER */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden bg-sky-200">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          isGameMenuOpen={isGameMenuOpen || isPartyMenuOpen || isMapOpen}
          isHowToPlayOpen={isHowToPlayOpen}
          assistOnRef={assistOnRef}
          sprintToggleRef={sprintToggleRef}
          mode={mode}
          region={region}
          activeDungeon={activeDungeon}
          unlockedDungeonDoors={unlockedDungeonDoors}
          activatedDungeonSwitches={activatedDungeonSwitches}
          openedSecretWalls={openedSecretWalls}
          usedDungeonSprings={usedDungeonSprings}
          defeatedMiniBosses={defeatedMiniBosses}
          party={party}
          battle={battle}
          battleSpeed={battleSpeed}
          defeatedBosses={defeatedBosses}
          isPartyPromoted={isPartyPromoted}
          canPromote={canPromote}
          openedChests={openedChests}
          usedCampfires={usedCampfires}
          claimedShrines={claimedShrines}
          sideQuests={sideQuests}
          inspectedMonoliths={inspectedMonoliths}
          defeatedSecretBosses={defeatedSecretBosses}
          discoveredCampfires={discoveredCampfires}
          discoveredTowns={discoveredTowns}
          shipUnlocked={shipUnlocked}
          airshipUnlocked={airshipUnlocked}
          activeVehicle={activeVehicle}
          shipPos={shipPos}
          airshipPos={airshipPos}
          playerPosRef={playerPosRef}
          nearbyInteractable={nearbyInteractable}
          onNearbyChange={setNearbyInteractable}
          onRegionChange={handleRegionChange}
          onDangerChange={setDangerPct}
          onInteract={handleInteract}
          onBoardVehicle={handleBoardVehicle}
          onVehicleAction={handleVehicleAction}
          onVehicleStatusChange={setVehicleStatus}
          onStepDungeonSwitch={handleActivateDungeonSwitch}
          onDiscoverCampfire={handleDiscoverCampfire}
          onDiscoverTown={handleDiscoverTown}
          onTriggerEncounter={(r, dgId, biome) =>
            startBattle(r, undefined, {
              ...(dgId ? {dungeonId: dgId} : {}),
              ...(biome ? {biome} : {}),
            })
          }
          onSelectBattleEnemy={(enemyIdx) => {
            if (!battle) return;
            if (battle.pendingAction?.type === 'attack') {
              executeHeroAction({type: 'attack', enemyIdx});
            } else if (
              battle.pendingAction?.type === 'skill' &&
              battle.pendingAction.skill.target === 'single_enemy'
            ) {
              executeHeroAction({
                type: 'skill',
                skill: battle.pendingAction.skill,
                targetIdx: enemyIdx,
              });
            }
          }}
          teleportRequest={teleportRequest}
        />

        {/* BRIEF IMPACT SCREEN FLASH ON CRIT / ELEMENTAL BREAK / LV4 ULTIMATE */}
        {heavyFlash && (
          <div
            key={heavyFlash.id}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-25 ${
              heavyFlash.ultimate
                ? 'ultimate-flash-anim'
                : 'transition-opacity duration-150'
            }`}
            style={{
              backgroundColor: heavyFlash.color,
              boxShadow: heavyFlash.ultimate
                ? 'inset 0 0 90px rgba(255,255,255,0.85)'
                : undefined,
            }}
          />
        )}

        {/* SINGLE CLEAN PIXEL-ART "MENU" BUTTON IN TOP-LEFT CORNER (Clear of top-right fullscreen icon) */}
        {gameState.status === 'PLAYING' && !isGameMenuOpen && (
          <button
            type="button"
            onClick={() => {
              gameAudio.playMenuNav();
              setIsPartyMenuOpen(false);
              setIsMapOpen(false);
              setMapPosSnapshot({...playerPosRef.current});
              setIsGameMenuOpen(true);
            }}
            aria-label="Game Menu"
            style={{
              top: 'calc(10px + env(safe-area-inset-top, 0px))',
              left: 'calc(10px + env(safe-area-inset-left, 0px))',
            }}
            className="absolute z-30 min-h-[34px] px-3 py-1 pixel-btn-primary text-xs leading-none flex items-center gap-1.5">
            {victoryCrowned && <PixelVictoryCrownIcon size={13} />}
            <span>{showTouchControls ? 'Menu' : 'Menu [Esc]'}</span>
            {(canPromote || claimableBountyCount > 0) && (
              <span
                aria-hidden="true"
                className="w-2 h-2 bg-red-600 border border-[#0b0e1d] animate-pulse inline-block"
              />
            )}
          </button>
        )}

        {/* COMPACT PIXEL-ART SAVE INDICATOR (Strictly clear of top-left Menu & >=76px top-right fullscreen margin) */}
        {saveIndicator && (
          <div
            style={{
              top: 'calc(10px + env(safe-area-inset-top, 0px))',
              left: showTouchControls
                ? 'calc(84px + env(safe-area-inset-left, 0px))'
                : 'calc(124px + env(safe-area-inset-left, 0px))',
              maxWidth: showTouchControls
                ? 'calc(100vw - 168px)'
                : 'calc(100vw - 208px)',
            }}
            className="pointer-events-none fixed z-50 flex items-center gap-1.5 pixel-panel px-2 py-1 text-[10px] font-bold text-[#fde047]">
            <PixelDiskIcon size={11} />
            <span className="w-1.5 h-1.5 bg-emerald-400 animate-pulse inline-block shrink-0" />
            <span className="whitespace-normal break-words leading-tight">
              {saveIndicator.label}
            </span>
          </div>
        )}

        {/* CLASSIC BLUE REGION ARRIVAL BANNER (Strictly below corner buttons on portrait & >=80px top-right margin on sm+) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          regionBanner &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center z-25 top-[calc(58px+env(safe-area-inset-top,0px))] sm:top-[calc(10px+env(safe-area-inset-top,0px))] px-3 sm:pl-[132px] sm:pr-[84px]">
              <div
                key={regionBanner.id}
                className="pixel-parchment-banner max-w-full flex items-center gap-2 px-3 py-1">
                <span
                  className="w-2 h-4 rounded-[2px] border border-white shrink-0"
                  style={{backgroundColor: regionBanner.accent}}
                />
                <div className="flex flex-col items-center leading-tight min-w-0 text-center">
                  <span className="font-pixel-title text-[10px] sm:text-xs text-white tracking-wide whitespace-normal break-words">
                    {regionBanner.name}
                  </span>
                  <span className="text-[10px] font-bold text-blue-100 whitespace-normal break-words">
                    {regionBanner.subtitle}
                  </span>
                </div>
                <span
                  className="w-2 h-4 rounded-[2px] border border-white shrink-0"
                  style={{backgroundColor: regionBanner.accent}}
                />
              </div>
            </div>
          )}

        {/* TRANSIENT EVENT TOAST ONLY (Zero permanent top HUD clutter, strictly below top corner buttons) */}
        {gameState.status === 'PLAYING' &&
          toastMsg &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div
              style={{top: 'calc(58px + env(safe-area-inset-top, 0px))'}}
              className="pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3">
              <div className="pixel-btn-primary max-w-[min(92vw,36rem)] px-2.5 py-1 text-[11px] leading-snug text-center whitespace-normal break-words">
                {toastMsg}
              </div>
            </div>
          )}

        {/* ACTIVE VEHICLE DOCK / LAND ACTION PILL (Strictly clear of touch controls on portrait & short landscape) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !activeDungeon &&
          activeVehicle !== 'none' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`absolute inset-x-0 flex justify-center z-20 pointer-events-none px-3 ${
                showTouchControls
                  ? 'bottom-[224px] [@media(max-height:450px)]:bottom-[186px]'
                  : 'bottom-6'
              }`}>
              <button
                type="button"
                onClick={handleVehicleAction}
                className={`pointer-events-auto pixel-panel max-w-[calc(100vw-24px)] min-h-[38px] px-3 py-1.5 text-xs font-bold flex flex-wrap items-center justify-center gap-1.5 transition-opacity ${
                  (activeVehicle === 'ship' && vehicleStatus.canDockBeach) ||
                  (activeVehicle === 'airship' && vehicleStatus.canLandGrass)
                    ? 'text-[#fde047] hover:brightness-110'
                    : 'text-blue-100/85 opacity-85'
                }`}>
                {activeVehicle === 'ship' ? (
                  <PixelShipIcon size={15} />
                ) : (
                  <PixelAirshipIcon size={15} />
                )}
                <span className="whitespace-normal break-words text-center">
                  {activeVehicle === 'ship'
                    ? vehicleStatus.canDockBeach
                      ? 'Dock Sailing Ship on Beach'
                      : 'Sailing Ship · Approach Beach to Dock'
                    : vehicleStatus.canLandGrass
                      ? 'Land Airship on Grass'
                      : 'Guild Airship · Fly Over Grass to Land'}
                </span>
                {!showTouchControls &&
                  ((activeVehicle === 'ship' && vehicleStatus.canDockBeach) ||
                    (activeVehicle === 'airship' &&
                      vehicleStatus.canLandGrass)) && (
                    <span className="text-[10px] rounded-[3px] bg-white text-[#0b1b59] px-1.5 py-0 font-bold [text-shadow:none] shrink-0">
                      SPACE / ENTER
                    </span>
                  )}
              </button>
            </div>
          )}

        {/* SLEEK INTERACT ACTION PILL (Docked cleanly above touch zone so 0px overlap on portrait & short landscape) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          activeVehicle === 'none' &&
          nearbyInteractable &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`absolute inset-x-0 flex justify-center z-20 pointer-events-none px-3 ${
                showTouchControls
                  ? 'bottom-[224px] [@media(max-height:450px)]:bottom-[186px]'
                  : 'bottom-6'
              }`}>
              <button
                type="button"
                onClick={() => handleInteract(nearbyInteractable)}
                className="pointer-events-auto pixel-panel hover:brightness-110 max-w-[calc(100vw-24px)] min-h-[38px] px-3 py-1.5 text-white text-xs font-bold flex flex-wrap items-center justify-center gap-1.5 text-center">
                {nearbyInteractable.kind === 'board_ship' ? (
                  <PixelShipIcon size={15} />
                ) : nearbyInteractable.kind === 'board_airship' ? (
                  <PixelAirshipIcon size={15} />
                ) : (
                  <PixelHandCursor size={14} />
                )}
                <span>
                  {nearbyInteractable.kind === 'board_ship'
                    ? 'Board Sailing Ship'
                    : nearbyInteractable.kind === 'board_airship'
                      ? 'Board Guild Airship'
                      : nearbyInteractable.kind === 'lore_monolith'
                        ? `Inspect ${nearbyInteractable.name}`
                        : nearbyInteractable.kind === 'secret_boss'
                          ? `Challenge Secret Boss: ${nearbyInteractable.name}`
                          : nearbyInteractable.kind === 'quest_monster'
                            ? `Engage Rare Hunt: ${nearbyInteractable.name}`
                            : nearbyInteractable.kind === 'hidden_shrine'
                              ? `Inspect ${nearbyInteractable.name}`
                              : nearbyInteractable.kind === 'dungeon_entrance'
                          ? `Enter ${nearbyInteractable.name}`
                          : nearbyInteractable.kind === 'dungeon_exit'
                            ? `Exit to Overworld (${nearbyInteractable.name})`
                            : nearbyInteractable.kind === 'dungeon_portal'
                              ? 'Use Overworld Exit Portal'
                              : nearbyInteractable.kind === 'dungeon_switch'
                                ? `Activate ${nearbyInteractable.name}`
                                : nearbyInteractable.kind === 'dungeon_warp'
                                  ? `Warp: ${nearbyInteractable.warpLabel ?? nearbyInteractable.name}`
                                  : nearbyInteractable.kind === 'dungeon_secret_wall'
                                    ? `Break ${nearbyInteractable.name}`
                                    : nearbyInteractable.kind === 'dungeon_spring'
                                      ? `Drink: ${nearbyInteractable.name}`
                                      : nearbyInteractable.kind === 'dungeon_wing_door'
                                        ? `Inspect ${nearbyInteractable.name}`
                                        : nearbyInteractable.kind === 'dungeon_door'
                                          ? `Inspect ${nearbyInteractable.name}`
                                  : nearbyInteractable.kind === 'dungeon_miniboss'
                                    ? `Fight ${nearbyInteractable.name} (${nearbyInteractable.roleLabel})`
                                    : nearbyInteractable.kind === 'dungeon_boss'
                                      ? `Challenge Boss: ${nearbyInteractable.name}`
                                      : nearbyInteractable.kind === 'boss_shrine'
                                        ? `Challenge ${nearbyInteractable.name}`
                                        : nearbyInteractable.kind === 'guild_master'
                                          ? canPromote
                                            ? 'Promote Guild (Guild Master Vance)'
                                            : 'Guild Master Vance · Class Promotion'
                                          : nearbyInteractable.kind === 'chest'
                                            ? `Open ${nearbyInteractable.name}`
                                            : nearbyInteractable.kind === 'campfire'
                                              ? `Rest & Save at ${nearbyInteractable.name}`
                                              : nearbyInteractable.kind === 'bounty_board'
                                                ? 'Guild Bounty Board'
                                                : nearbyInteractable.kind === 'signpost'
                                                  ? 'Read Signpost'
                                                  : (() => {
                                                      const activeQ = SIDE_QUESTS.find(
                                                        (q) =>
                                                          (q.giverNpcId ===
                                                            nearbyInteractable.id &&
                                                            ((sideQuests[q.id] ?? 0) === 0 ||
                                                              (sideQuests[q.id] ?? 0) === 2)) ||
                                                          (q.targetNpcId ===
                                                            nearbyInteractable.id &&
                                                            (sideQuests[q.id] ?? 0) === 1),
                                                      );
                                                      if (activeQ) {
                                                        const st = sideQuests[activeQ.id] ?? 0;
                                                        return `[${st === 1 ? '?' : '!'}] ${nearbyInteractable.name} · ${activeQ.title}`;
                                                      }
                                                      return `${nearbyInteractable.name} · ${nearbyInteractable.roleLabel}`;
                                                    })()}
                </span>
                {!showTouchControls && (
                  <span className="text-[10px] rounded-[3px] bg-white text-[#0b1b59] px-1.5 py-0 font-bold [text-shadow:none]">
                    SPACE / ENTER
                  </span>
                )}
              </button>
            </div>
          )}

        {/* AUTO-HIDING DESKTOP CONTROL HINT */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !showTouchControls &&
          !nearbyInteractable &&
          showControlHint &&
          !isGameMenuOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10 px-3">
              <div className="pixel-subpanel px-3 py-1 text-[10px] text-slate-200 text-center">
                ARROWS/WASD: MOVE · SPACE/ENTER: ACT · C: GEAR · Q: QUESTS · L: LORE · B: BESTIARY · M: MAP · ESC: MENU
              </div>
            </div>
          )}

        {/* COMPACT DESKTOP BOTTOM-RIGHT SPRINT/RUN TOGGLE (Hidden on touch where ExploreTouchControls owns bottom-right) */}
        {!showTouchControls &&
          gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <button
              type="button"
              onClick={() => {
                gameAudio.playMenuNav();
                setSprintToggle((s) => !s);
              }}
              aria-label="Toggle Sprint"
              aria-pressed={sprintToggle}
              style={{
                bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
                right: 'calc(14px + env(safe-area-inset-right, 0px))',
              }}
              className={`absolute z-20 min-h-[34px] px-2.5 py-1 text-xs flex items-center gap-1 leading-none ${
                sprintToggle ? 'pixel-btn-primary' : 'pixel-btn-secondary'
              }`}>
              <Zap size={12} />
              <span>{sprintToggle ? 'Run: On' : 'Run'}</span>
            </button>
          )}

        {/* TWO-THUMB TOUCH CONTROLS (Sibling of <Game />, active ONLY in Explore) */}
        {showTouchControls &&
          gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <ExploreTouchControls
              touchRef={touchRef}
              interactLabel={
                activeVehicle === 'ship'
                  ? vehicleStatus.canDockBeach
                    ? 'Dock'
                    : null
                  : activeVehicle === 'airship'
                    ? vehicleStatus.canLandGrass
                      ? 'Land'
                      : null
                    : (nearbyInteractable?.name ?? null)
              }
              sprintOn={sprintToggle}
              onToggleSprint={() => {
                gameAudio.playMenuNav();
                setSprintToggle((s) => !s);
              }}
            />
          )}

        {/* ==================================================================== */}
        {/* CLASSIC 16-BIT ROYAL-BLUE 4-HERO PARTY CREATOR                       */}
        {/* ==================================================================== */}
        {gameState.status === 'PLAYING' &&
          mode === 'PARTY_CREATE' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div
              style={{
                paddingBottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
              }}
              className="absolute inset-x-0 bottom-0 z-25 flex justify-center px-1.5 pt-1.5 sm:px-2 pointer-events-none">
              <div
                ref={partyCreatorRef}
                data-overlay-container=""
                className="pointer-events-auto pixel-panel w-full max-w-2xl max-h-[56dvh] [@media(max-height:450px)]:max-h-[64dvh] overflow-y-auto touch-auto p-2 sm:p-2.5 font-pixel-ui flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h2 className="font-pixel-title text-[10px] sm:text-xs text-white">
                    FORGE 4 HEROES
                  </h2>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        applyPartyPreset(['fighter', 'mage', 'cleric', 'rogue'])
                      }
                      className="pixel-btn-secondary px-2 py-0.5 text-[10px]">
                      Classic
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyPartyPreset(['paladin', 'ranger', 'mage', 'cleric'])
                      }
                      className="pixel-btn-secondary px-2 py-0.5 text-[10px]">
                      Vanguard
                    </button>
                    <button
                      type="button"
                      autoFocus
                      data-testid="start-button"
                      onClick={() => {
                        gameAudio.playConfirmSelect();
                        sharedInputRef.current.actions.confirm = false;
                        openGuildMasterIntro();
                      }}
                      className={`min-h-[30px] px-3 py-0.5 text-xs ${THEME.ctaPrimary} flex items-center gap-1.5`}>
                      <PixelHandCursor size={13} />
                      <span>Enter Town</span>
                    </button>
                  </div>
                </div>

                {/* Slim 4-Hero Slot Tabs with Gloved Cursor on Selected Slot */}
                <div className="grid grid-cols-4 gap-1">
                  {party.map((h, i) => {
                    const isSelected = selectedCreatorSlot === i;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setSelectedCreatorSlot(i);
                        }}
                        className={`min-h-[34px] rounded-[4px] px-1.5 py-1 text-left border-2 transition-colors ${
                          isSelected
                            ? 'bg-[#2850c4] border-white text-white'
                            : 'bg-[#09164a]/80 border-white/40 text-blue-100 hover:border-white'
                        }`}>
                        <div className="flex items-center gap-1">
                          {isSelected && (
                            <span className="hidden sm:inline-flex shrink-0">
                              <PixelHandCursor size={11} />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold truncate leading-none">
                              {h.name}
                            </div>
                            <div className="text-[9px] text-[#fde047] truncate leading-tight">
                              {HERO_CLASSES[h.classId].name}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Active Hero Editor */}
                {creatorHero && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pixel-subpanel p-2">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="hero-name-input"
                          className="text-[10px] font-bold text-[#fde047] shrink-0">
                          #{selectedCreatorSlot + 1}
                        </label>
                        <input
                          id="hero-name-input"
                          type="text"
                          maxLength={14}
                          value={creatorHero.name}
                          onChange={(e) =>
                            updateCreatorHero(selectedCreatorSlot, {
                              name: e.target.value,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              e.currentTarget.blur();
                            }
                          }}
                          className="flex-1 min-w-0 rounded-[4px] bg-[#060f38] border border-white/70 px-2 py-0.5 text-xs font-bold text-white focus:border-[#fde047] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {CLASS_ORDER.map((clsId) => {
                          const def = HERO_CLASSES[clsId];
                          const active = creatorHero.classId === clsId;
                          return (
                            <button
                              key={clsId}
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                updateCreatorHero(selectedCreatorSlot, {
                                  classId: clsId,
                                });
                              }}
                              className={`min-h-[28px] px-1.5 py-0.5 text-[11px] flex items-center justify-center gap-1 ${
                                active
                                  ? 'pixel-btn-primary'
                                  : 'pixel-btn-secondary'
                              }`}>
                              {active && <PixelHandCursor size={10} />}
                              <span>{def.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-blue-100">Tunic</span>
                          {TUNIC_PALETTE.map((swatch) => (
                            <button
                              key={swatch.name}
                              type="button"
                              aria-label={swatch.name}
                              onClick={() => {
                                gameAudio.playCrispClick();
                                updateCreatorHero(selectedCreatorSlot, {
                                  tunicColor: swatch.color,
                                  pantsColor: swatch.pants,
                                });
                              }}
                              className={`w-4 h-4 rounded-[3px] border ${
                                creatorHero.tunicColor === swatch.color
                                  ? 'border-white scale-110'
                                  : 'border-[#070b1f]'
                              }`}
                              style={{backgroundColor: swatch.color}}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-blue-100">Skin</span>
                          {SKIN_PALETTE.map((sk) => (
                            <button
                              key={sk}
                              type="button"
                              aria-label="Skin tone"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                updateCreatorHero(selectedCreatorSlot, {
                                  skinColor: sk,
                                });
                              }}
                              className={`w-4 h-4 rounded-[3px] border ${
                                creatorHero.skinColor === sk
                                  ? 'border-white scale-110'
                                  : 'border-[#070b1f]'
                              }`}
                              style={{backgroundColor: sk}}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between gap-1 text-[11px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#fde047] truncate">
                          {HERO_CLASSES[creatorHero.classId].role}
                        </span>
                        <span className="text-[10px] text-blue-100 truncate">
                          HP {creatorHero.maxHp} · MP {creatorHero.maxMp} · SPD {creatorHero.spd}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px] rounded-[3px] bg-[#060f38] px-2 py-1 border border-white/40">
                        <span className="text-red-200">ATK {creatorHero.atk}</span>
                        <span className="text-white">DEF {creatorHero.def}</span>
                        <span className="text-sky-200">MAG {creatorHero.mag}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {HERO_CLASSES[creatorHero.classId].skills.map((sk) => (
                          <span
                            key={sk.id}
                            className={`rounded-[3px] px-1.5 py-0.5 text-[10px] border ${
                              sk.unlockLevel && sk.unlockLevel > 1
                                ? 'bg-[#1a2f82] border-sky-200/70 text-sky-100'
                                : 'bg-[#060f38] border-white/50 text-white'
                            }`}>
                            {sk.name}{' '}
                            <span className="text-[#fde047]">
                              {sk.unlockLevel ? `Lv${sk.unlockLevel}` : `${sk.mpCost}M`}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

        {/* ==================================================================== */}
        {/* CLASSIC 16-BIT SNES / PIXEL REMASTER BATTLE UI                       */}
        {/* Top Action Banner + Tiny Utility Strip + 2 Clean Bottom Blue Windows */}
        {/* ==================================================================== */}
        {gameState.status === 'PLAYING' &&
          mode === 'BATTLE' &&
          battle &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          (() => {
            const heroSkills = activeBattleHero
              ? HERO_CLASSES[activeBattleHero.classId].skills
              : [];
            const focusedSkill =
              heroSkills.find((s) => s.id === inspectedSkillId) ??
              heroSkills[0] ??
              null;
            const focusedItem =
              APOTHECARY_ITEMS.find((it) => it.id === inspectedItemId) ??
              APOTHECARY_ITEMS[0] ??
              null;
            const isSubmenuOpen =
              battle.phase === 'SELECT_SKILL' ||
              battle.phase === 'SELECT_ITEM' ||
              battle.phase === 'SELECT_TARGET';

            const targetingEnemy =
              battle.pendingAction?.type === 'attack' ||
              (battle.pendingAction?.type === 'skill' &&
                battle.pendingAction.skill.target === 'single_enemy');

            // Top slim royal-blue Action Banner text (single place for current move OR selected skill/item effect)
            let bannerContent: React.ReactNode = battle.log;
            if (battle.phase === 'SELECT_SKILL' && focusedSkill && activeBattleHero) {
              const unlocked =
                (focusedSkill.unlockLevel ?? 1) <= activeBattleHero.level;
              bannerContent = (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                  {focusedSkill.element && (
                    <ElementPixelIcon element={focusedSkill.element} size={11} />
                  )}
                  <span className="text-[#fde047] font-bold">
                    {focusedSkill.name}
                  </span>
                  <span className="text-sky-200">
                    ({unlocked ? `${focusedSkill.mpCost} MP` : `Lv ${focusedSkill.unlockLevel}`})
                  </span>
                  <span className="text-white">— {focusedSkill.description}</span>
                </span>
              );
            } else if (battle.phase === 'SELECT_ITEM' && focusedItem) {
              bannerContent = (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                  <span className="text-[#fde047] font-bold">
                    {focusedItem.name}
                  </span>
                  <span className="text-sky-200">
                    (x{inventory[focusedItem.id] ?? 0})
                  </span>
                  <span className="text-white">— {focusedItem.description}</span>
                </span>
              );
            } else if (battle.phase === 'SELECT_TARGET') {
              bannerContent = (
                <span className="text-[#fde047] font-bold">
                  {battle.log}
                </span>
              );
            }

            const battleCommands: Array<{
              id: 'attack' | 'skill' | 'item' | 'defend' | 'flee';
              label: string;
              disabled?: boolean;
              onRun: () => void;
            }> = activeBattleHero
              ? [
                  {
                    id: 'attack',
                    label: 'Attack',
                    onRun: () => {
                      gameAudio.playMenuNav();
                      const living = battle.enemies
                        .map((e, i) => (e.hp > 0 ? i : -1))
                        .filter((i) => i >= 0);
                      if (living.length === 1) {
                        executeHeroAction({
                          type: 'attack',
                          enemyIdx: living[0],
                        });
                      } else {
                        setFocusedTargetIdx(living[0] ?? 0);
                        setBattle({
                          ...battle,
                          phase: 'SELECT_TARGET',
                          pendingAction: {type: 'attack'},
                          log: `Choose target for ${activeBattleHero.name}'s Attack`,
                        });
                      }
                    },
                  },
                  {
                    id: 'skill',
                    label: 'Skill',
                    onRun: () => {
                      gameAudio.playMenuNav();
                      setInspectedSkillId(heroSkills[0]?.id ?? null);
                      setBattle({...battle, phase: 'SELECT_SKILL'});
                    },
                  },
                  {
                    id: 'item',
                    label: 'Item',
                    onRun: () => {
                      gameAudio.playMenuNav();
                      setInspectedItemId(APOTHECARY_ITEMS[0]?.id ?? null);
                      setBattle({...battle, phase: 'SELECT_ITEM'});
                    },
                  },
                  {
                    id: 'defend',
                    label: 'Defend',
                    onRun: () => executeHeroAction({type: 'defend'}),
                  },
                  {
                    id: 'flee',
                    label: 'Flee',
                    disabled: battle.isBoss,
                    onRun: () => executeHeroAction({type: 'flee'}),
                  },
                ]
              : [];

            return (
              <>
                {/* 1. TOP SLIM ROYAL-BLUE ACTION BANNER (Single home for full wrapped skill/item descriptions; strictly clear of top-left Menu & >=84px top-right fullscreen safe margin) */}
                <div className="pointer-events-none absolute inset-x-0 z-25 flex justify-center top-[calc(58px+env(safe-area-inset-top,0px))] sm:top-[calc(10px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[132px] sm:pr-[84px] md:pl-[144px] md:pr-[92px]">
                  <div className="pixel-panel w-fit max-w-full sm:max-w-2xl px-2.5 sm:px-3 py-1 text-center text-[11px] sm:text-xs font-bold text-white leading-snug whitespace-normal break-words">
                    {bannerContent}
                  </div>
                </div>

                {/* COMPACT BLUE BATTLE VICTORY REWARD WINDOW (Shows Gold, XP & Item Drops while surviving heroes bounce; clear of top-right fullscreen & top banner) */}
                {battle.phase === 'VICTORY_BANNER' && battle.rewards && (
                  <div className="pointer-events-none absolute inset-x-0 top-[calc(104px+env(safe-area-inset-top,0px))] sm:top-[calc(64px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(50px+env(safe-area-inset-top,0px))] z-25 flex justify-center sm:justify-end sm:pr-[84px] px-3">
                    <div className="pointer-events-auto pixel-panel w-full max-w-[272px] sm:max-w-[290px] max-h-[calc(100dvh-220px)] [@media(max-height:450px)]:max-h-[calc(100dvh-164px)] overflow-y-auto p-2.5 [@media(max-height:450px)]:p-1.5 flex flex-col gap-1.5 [@media(max-height:450px)]:gap-1 font-pixel-ui">
                      <div className="flex items-center justify-between gap-2 border-b border-white/40 pb-1">
                        <span className="font-pixel-title text-[10px] sm:text-[11px] text-[#fde047]">
                          VICTORY!
                        </span>
                        <span className="pixel-badge bg-[#0b1b59] border-white/75 text-[9px] text-sky-200 font-bold">
                          +{battle.rewards.score} Valor
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-xs">
                        <div className="pixel-subpanel px-2 py-1 flex items-center justify-between">
                          <span className="text-[10px] text-blue-200">GOLD</span>
                          <span className="font-bold text-[#fde047] tabular-nums">
                            +{battle.rewards.gold}G
                          </span>
                        </div>
                        <div className="pixel-subpanel px-2 py-1 flex items-center justify-between">
                          <span className="text-[10px] text-blue-200">XP</span>
                          <span className="font-bold text-emerald-300 tabular-nums">
                            +{battle.rewards.xp}
                          </span>
                        </div>
                      </div>
                      <div className="pixel-subpanel px-2 py-1 text-[10px] flex items-start justify-between gap-2">
                        <span className="text-blue-200 shrink-0 font-bold">
                          DROPS
                        </span>
                        <span className="text-right font-bold text-emerald-200 leading-tight">
                          {battle.rewards.droppedItems &&
                          battle.rewards.droppedItems.length > 0
                            ? battle.rewards.droppedItems.join(', ')
                            : 'None'}
                        </span>
                      </div>
                      {battle.rewards.leveledUpNames.length > 0 && (
                        <div className="rounded-[3px] bg-[#24409c]/85 border border-[#fde047] px-2 py-1 text-[10px] font-bold text-[#fde047] leading-tight">
                          ★ LVL UP: {battle.rewards.leveledUpNames.join(', ')}
                        </div>
                      )}
                      <button
                        type="button"
                        autoFocus
                        onClick={() => {
                          gameAudio.playConfirmSelect();
                          sharedInputRef.current.actions.confirm = false;
                          setBattle(null);
                          setMode('EXPLORE');
                        }}
                        className={`w-full min-h-[34px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                        <PixelHandCursor size={13} />
                        <span>
                          {showTouchControls
                            ? 'Continue'
                            : 'Continue [Space / Enter]'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. BOTTOM COMPACT DOCK: Tiny Utility Strip + 2 Clean Royal-Blue Windows */}
                <div
                  style={{
                    paddingBottom:
                      'calc(6px + env(safe-area-inset-bottom, 0px))',
                  }}
                  className="absolute inset-x-0 bottom-0 z-25 flex flex-col items-center px-1.5 pt-1.5 gap-1 pointer-events-none font-pixel-ui">
                  {/* Tiny Unobtrusive Strip: Turn Order + Auto + 1x/2x */}
                  <div className="pointer-events-auto w-full max-w-3xl flex items-center justify-between gap-1.5 px-1">
                    <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                      <span className="text-[9px] font-bold text-blue-100/90 shrink-0">
                        ORDER
                      </span>
                      {upcomingTurnActors.map((act) => (
                        <span
                          key={act.key}
                          className={`px-1.5 py-0 rounded-[3px] text-[9px] font-bold whitespace-nowrap border leading-tight ${
                            act.isCurrent
                              ? 'bg-[#2f65e8] text-[#fde047] border-white'
                              : act.side === 'hero'
                                ? 'bg-[#0b1b59]/90 text-white border-white/55'
                                : 'bg-[#5c1424]/90 text-red-100 border-red-200/60'
                          }`}>
                          {act.name}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setAutoBattle((a) => !a);
                        }}
                        className={`px-1.5 py-0.5 text-[10px] leading-none ${
                          autoBattle
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        Auto:{autoBattle ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setBattleSpeed((s) => (s === 1 ? 2 : 1));
                        }}
                        className={`px-1.5 py-0.5 text-[10px] leading-none ${
                          battleSpeed === 2
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        {battleSpeed}x
                      </button>
                    </div>
                  </div>

                  {/* Two Compact Royal-Blue Windows: 4-Row Party Status (Left) + Command / List (Right) */}
                  <div className="pointer-events-auto w-full max-w-3xl flex items-stretch gap-1.5">
                    {/* WINDOW A: COMPACT 4-ROW PARTY STATUS WINDOW (Yields full width to submenus on narrow portrait so arena stays unobstructed) */}
                    <div
                      className={`pixel-panel flex-1 min-w-0 px-1.5 sm:px-2 py-1 flex flex-col justify-between gap-0.5 overflow-hidden ${
                        isSubmenuOpen ? 'max-sm:hidden' : ''
                      }`}>
                      {party.map((h) => {
                        const isTurn =
                          activeBattleHero?.id === h.id &&
                          battle.phase !== 'VICTORY_BANNER';
                        const hpPct = Math.round(
                          (h.hp / Math.max(1, h.maxHp)) * 100,
                        );
                        const mpPct = Math.round(
                          (h.mp / Math.max(1, h.maxMp)) * 100,
                        );
                        return (
                          <div
                            key={h.id}
                            className={`flex items-center gap-1 sm:gap-1.5 px-1 py-0.5 rounded-[3px] leading-none min-w-0 ${
                              h.hp <= 0
                                ? 'opacity-55 text-red-200'
                                : isTurn
                                  ? 'bg-[#2c59d6]/75 text-[#fde047]'
                                  : 'text-white'
                            }`}>
                            {/* Hero Name */}
                            <div className="w-[48px] sm:w-[78px] shrink-0 flex items-center gap-1 min-w-0">
                              <span
                                className={`text-[10px] sm:text-[11px] font-bold truncate ${
                                  h.hp <= 0
                                    ? 'text-red-300'
                                    : isTurn
                                      ? 'text-[#fde047]'
                                      : 'text-white'
                                }`}>
                                {h.name}
                              </span>
                            </div>

                            {/* HP Number + Thin Bar */}
                            <div className="flex-1 min-w-0 flex items-center gap-1">
                              <span className="text-[8px] font-bold text-emerald-300 shrink-0">
                                HP
                              </span>
                              <div className="pixel-bar flex-1 h-1.5 min-w-[14px]">
                                <div
                                  className={`h-full ${
                                    hpPct < 30
                                      ? 'bg-red-400'
                                      : 'bg-emerald-400'
                                  }`}
                                  style={{width: `${hpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-white tabular-nums shrink-0 min-w-[38px] sm:min-w-[46px] text-right">
                                {h.hp}/{h.maxHp}
                              </span>
                            </div>

                            {/* MP Number + Thin Bar */}
                            <div className="w-[50px] sm:w-[92px] shrink-0 flex items-center gap-0.5 sm:gap-1 justify-end">
                              <span className="text-[8px] font-bold text-sky-300 shrink-0">
                                MP
                              </span>
                              <div className="hidden sm:block pixel-bar flex-1 h-1.5">
                                <div
                                  className="h-full bg-sky-300"
                                  style={{width: `${mpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-sky-100 tabular-nums shrink-0 min-w-[30px] sm:min-w-[38px] text-right">
                                {h.mp}/{h.maxMp}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* WINDOW B: COMPACT COMMAND WINDOW (Name + Cost/Qty only — descriptions strictly in Top Action Banner) */}
                    <div
                      className={`pixel-panel px-2 py-1 flex flex-col justify-between shrink-0 ${
                        battle.phase === 'SELECT_TARGET'
                          ? 'flex-1 sm:w-[276px] sm:flex-none'
                          : isSubmenuOpen
                            ? 'flex-1 sm:w-[244px] sm:flex-none'
                            : 'w-[100px] sm:w-[144px]'
                      }`}>
                      {/* VICTORY STATUS IN COMMAND BOX */}
                      {battle.phase === 'VICTORY_BANNER' && battle.rewards && (
                        <div className="flex flex-col justify-center items-center h-full gap-1 text-center">
                          <div className="font-pixel-title text-[9px] text-[#fde047]">
                            BATTLE WON!
                          </div>
                          <div className="text-[10px] text-sky-200 leading-tight">
                            +{battle.rewards.gold}G · +{battle.rewards.xp} XP
                          </div>
                        </div>
                      )}

                      {/* CLASSIC VERTICAL COMMAND LIST */}
                      {battle.phase === 'PLAYER_MENU' && activeBattleHero && (
                        <div className="flex flex-col justify-between h-full gap-0.5">
                          {battleCommands.map((cmd) => {
                            const active = focusedBattleCmd === cmd.id;
                            return (
                              <button
                                key={cmd.id}
                                type="button"
                                disabled={cmd.disabled}
                                onMouseEnter={() => setFocusedBattleCmd(cmd.id)}
                                onFocus={() => setFocusedBattleCmd(cmd.id)}
                                onClick={() => {
                                  setFocusedBattleCmd(cmd.id);
                                  cmd.onRun();
                                }}
                                className={`w-full px-1.5 py-0.5 rounded-[3px] text-left text-[11px] sm:text-xs font-bold leading-tight flex items-center gap-1.5 disabled:opacity-40 transition-colors ${
                                  active
                                    ? 'bg-[#2c59d6]/80 text-[#fde047]'
                                    : 'text-white hover:bg-[#1e3fa8]/60'
                                }`}>
                                <span className="w-[14px] flex items-center justify-center shrink-0">
                                  {active && <PixelHandCursor size={13} />}
                                </span>
                                <span>{cmd.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* SKILL LIST (ONLY Skill Name & MP Cost — Full Wrapped Description appears ONLY in Top Banner!) */}
                      {battle.phase === 'SELECT_SKILL' && activeBattleHero && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          <div className="max-h-[92px] overflow-y-auto flex flex-col gap-0.5 pr-0.5">
                            {heroSkills.map((sk) => {
                              const unlocked =
                                (sk.unlockLevel ?? 1) <= activeBattleHero.level;
                              const canAfford =
                                unlocked && activeBattleHero.mp >= sk.mpCost;
                              const isFocused = focusedSkill?.id === sk.id;
                              return (
                                <button
                                  key={sk.id}
                                  type="button"
                                  onMouseEnter={() => setInspectedSkillId(sk.id)}
                                  onFocus={() => setInspectedSkillId(sk.id)}
                                  onClick={() => {
                                    // On touch, first tap previews in top banner; tapping focused skill casts it
                                    if (showTouchControls && !isFocused) {
                                      gameAudio.playMenuNav();
                                      setInspectedSkillId(sk.id);
                                      return;
                                    }
                                    setInspectedSkillId(sk.id);
                                    if (!canAfford) {
                                      gameAudio.playErrorBuzz();
                                      return;
                                    }
                                    gameAudio.playMenuNav();
                                    if (
                                      sk.target === 'all_enemies' ||
                                      sk.target === 'all_allies'
                                    ) {
                                      executeHeroAction({
                                        type: 'skill',
                                        skill: sk,
                                      });
                                    } else {
                                      const firstIdx =
                                        sk.target === 'single_enemy'
                                          ? Math.max(
                                              0,
                                              battle.enemies.findIndex(
                                                (e) => e.hp > 0,
                                              ),
                                            )
                                          : Math.max(
                                              0,
                                              party.findIndex((p) => p.hp > 0),
                                            );
                                      setFocusedTargetIdx(firstIdx);
                                      setBattle({
                                        ...battle,
                                        phase: 'SELECT_TARGET',
                                        pendingAction: {
                                          type: 'skill',
                                          skill: sk,
                                        },
                                        log: `Choose target for ${sk.name}`,
                                      });
                                    }
                                  }}
                                  className={`w-full px-1 py-0.5 rounded-[3px] text-left text-[11px] font-bold leading-tight flex items-center justify-between gap-1 transition-colors ${
                                    !canAfford
                                      ? 'opacity-45 text-blue-200'
                                      : isFocused
                                        ? 'bg-[#2c59d6]/85 text-[#fde047]'
                                        : 'text-white hover:bg-[#1e3fa8]/60'
                                  }`}>
                                  <span className="flex items-center gap-1 min-w-0">
                                    <span className="w-[13px] flex items-center justify-center shrink-0">
                                      {isFocused && (
                                        <PixelHandCursor size={12} />
                                      )}
                                    </span>
                                    {sk.element && (
                                      <ElementPixelIcon
                                        element={sk.element}
                                        size={10}
                                      />
                                    )}
                                    <span className="whitespace-normal break-words leading-tight">
                                      {sk.name}
                                    </span>
                                  </span>
                                  <span
                                    className={`text-[10px] shrink-0 ${
                                      canAfford
                                        ? 'text-sky-200'
                                        : 'text-red-300'
                                    }`}>
                                    {unlocked
                                      ? `${sk.mpCost}MP`
                                      : `Lv${sk.unlockLevel}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-1 border-t border-white/30 pt-1">
                            {showTouchControls && (
                              <span className="text-[8px] text-blue-100/80">
                                Tap again to cast
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setBattle({...battle, phase: 'PLAYER_MENU'});
                              }}
                              className="ml-auto px-2 py-0.5 pixel-btn-secondary text-[10px] leading-none">
                              {showTouchControls ? 'Back' : 'Back [Esc]'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* ITEM LIST (ONLY Item Name & Quantity — Full Wrapped Description appears ONLY in Top Banner!) */}
                      {battle.phase === 'SELECT_ITEM' && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          <div className="max-h-[92px] overflow-y-auto flex flex-col gap-0.5 pr-0.5">
                            {APOTHECARY_ITEMS.map((item) => {
                              const count = inventory[item.id] ?? 0;
                              const isFocused = focusedItem?.id === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onMouseEnter={() =>
                                    setInspectedItemId(item.id)
                                  }
                                  onFocus={() => setInspectedItemId(item.id)}
                                  onClick={() => {
                                    if (showTouchControls && !isFocused) {
                                      gameAudio.playMenuNav();
                                      setInspectedItemId(item.id);
                                      return;
                                    }
                                    setInspectedItemId(item.id);
                                    if (count <= 0) {
                                      gameAudio.playErrorBuzz();
                                      return;
                                    }
                                    gameAudio.playMenuNav();
                                    if (item.kind === 'bomb') {
                                      executeHeroAction({
                                        type: 'item',
                                        itemId: item.id,
                                      });
                                    } else {
                                      const firstAlly =
                                        item.id === 'feather'
                                          ? Math.max(
                                              0,
                                              party.findIndex((p) => p.hp <= 0),
                                            )
                                          : Math.max(
                                              0,
                                              party.findIndex((p) => p.hp > 0),
                                            );
                                      setFocusedTargetIdx(firstAlly);
                                      setBattle({
                                        ...battle,
                                        phase: 'SELECT_TARGET',
                                        pendingAction: {
                                          type: 'item',
                                          itemId: item.id,
                                        },
                                        log: `Select hero for ${item.name}`,
                                      });
                                    }
                                  }}
                                  className={`w-full px-1 py-0.5 rounded-[3px] text-left text-[11px] font-bold leading-tight flex items-center justify-between gap-1 transition-colors ${
                                    count <= 0
                                      ? 'opacity-45 text-blue-200'
                                      : isFocused
                                        ? 'bg-[#2c59d6]/85 text-[#fde047]'
                                        : 'text-white hover:bg-[#1e3fa8]/60'
                                  }`}>
                                  <span className="flex items-center gap-1 min-w-0">
                                    <span className="w-[13px] flex items-center justify-center shrink-0">
                                      {isFocused && (
                                        <PixelHandCursor size={12} />
                                      )}
                                    </span>
                                    <span className="whitespace-normal break-words leading-tight">
                                      {item.name}
                                    </span>
                                  </span>
                                  <span className="text-[10px] text-sky-200 shrink-0">
                                    x{count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-1 border-t border-white/30 pt-1">
                            {showTouchControls && (
                              <span className="text-[8px] text-blue-100/80">
                                Tap again to use
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setBattle({...battle, phase: 'PLAYER_MENU'});
                              }}
                              className="ml-auto px-2 py-0.5 pixel-btn-secondary text-[10px] leading-none">
                              {showTouchControls ? 'Back' : 'Back [Esc]'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* CLEAN TARGET WINDOW (Full Enemy Name, Exact HP, Shield & Weaknesses) */}
                      {battle.phase === 'SELECT_TARGET' &&
                        battle.pendingAction && (
                          <div className="flex flex-col justify-between h-full gap-1">
                            <div className="max-h-[92px] overflow-y-auto flex flex-col gap-0.5 pr-0.5">
                              {targetingEnemy
                                ? battle.enemies.map((en, i) =>
                                    en.hp > 0 ? (
                                      <button
                                        key={en.uid}
                                        type="button"
                                        onMouseEnter={() =>
                                          setFocusedTargetIdx(i)
                                        }
                                        onFocus={() => setFocusedTargetIdx(i)}
                                        onClick={() => {
                                          if (
                                            battle.pendingAction?.type ===
                                            'attack'
                                          ) {
                                            executeHeroAction({
                                              type: 'attack',
                                              enemyIdx: i,
                                            });
                                          } else if (
                                            battle.pendingAction?.type ===
                                            'skill'
                                          ) {
                                            executeHeroAction({
                                              type: 'skill',
                                              skill:
                                                battle.pendingAction.skill,
                                              targetIdx: i,
                                            });
                                          }
                                        }}
                                        className={`w-full px-1.5 py-1 rounded-[3px] text-left flex items-center justify-between gap-1.5 transition-colors ${
                                          focusedTargetIdx === i
                                            ? 'bg-[#2c59d6]/90 text-[#fde047]'
                                            : 'text-white hover:bg-[#1e3fa8]/60'
                                        }`}>
                                        <span className="flex items-center gap-1 min-w-0">
                                          <span className="w-[13px] flex items-center justify-center shrink-0">
                                            {focusedTargetIdx === i && (
                                              <PixelHandCursor size={12} />
                                            )}
                                          </span>
                                          <span className="text-[11px] font-bold whitespace-normal break-words leading-tight">
                                            {en.name}
                                          </span>
                                          <span className="inline-flex items-center gap-0.5 text-[9px] text-sky-200 shrink-0">
                                            <PixelShieldIcon
                                              broken={en.brokenTurns > 0}
                                              size={9}
                                            />
                                            <span>
                                              {en.brokenTurns > 0
                                                ? '!'
                                                : en.shields}
                                            </span>
                                          </span>
                                        </span>
                                        <span className="flex items-center gap-1.5 shrink-0">
                                          {en.weaknesses.length > 0 && (
                                            <span className="flex items-center gap-0.5">
                                              {en.weaknesses.map((w) => (
                                                <ElementPixelIcon
                                                  key={w}
                                                  element={w}
                                                  size={10}
                                                />
                                              ))}
                                            </span>
                                          )}
                                          <span className="text-[10px] font-bold text-[#fde047] tabular-nums">
                                            {en.hp}/{en.maxHp}
                                          </span>
                                        </span>
                                      </button>
                                    ) : null,
                                  )
                                : party.map((h, i) => {
                                    const isRevive =
                                      battle.pendingAction?.type === 'item' &&
                                      battle.pendingAction.itemId === 'feather';
                                    const valid = isRevive
                                      ? h.hp <= 0
                                      : h.hp > 0;
                                    return (
                                      <button
                                        key={h.id}
                                        type="button"
                                        disabled={!valid}
                                        onMouseEnter={() =>
                                          setFocusedTargetIdx(i)
                                        }
                                        onFocus={() => setFocusedTargetIdx(i)}
                                        onClick={() => {
                                          if (
                                            battle.pendingAction?.type ===
                                            'skill'
                                          ) {
                                            executeHeroAction({
                                              type: 'skill',
                                              skill:
                                                battle.pendingAction.skill,
                                              targetIdx: i,
                                            });
                                          } else if (
                                            battle.pendingAction?.type ===
                                            'item'
                                          ) {
                                            executeHeroAction({
                                              type: 'item',
                                              itemId:
                                                battle.pendingAction.itemId,
                                              targetIdx: i,
                                            });
                                          }
                                        }}
                                        className={`w-full px-1.5 py-0.5 rounded-[3px] text-left flex items-center justify-between gap-1.5 text-[11px] font-bold disabled:opacity-35 ${
                                          focusedTargetIdx === i && valid
                                            ? 'bg-[#2c59d6]/90 text-[#fde047]'
                                            : 'text-white hover:bg-[#1e3fa8]/60'
                                        }`}>
                                        <span className="flex items-center gap-1 min-w-0">
                                          <span className="w-[13px] flex items-center justify-center shrink-0">
                                            {focusedTargetIdx === i &&
                                              valid && (
                                                <PixelHandCursor size={12} />
                                              )}
                                          </span>
                                          <span className="whitespace-normal break-words leading-tight">
                                            {h.name}
                                          </span>
                                        </span>
                                        <span className="text-[10px] text-emerald-200 tabular-nums shrink-0">
                                          HP {h.hp}/{h.maxHp}
                                        </span>
                                      </button>
                                    );
                                  })}
                            </div>
                            <div className="flex justify-end border-t border-white/30 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  gameAudio.playMenuNav();
                                  const backPhase =
                                    battle.pendingAction?.type === 'skill'
                                      ? 'SELECT_SKILL'
                                      : battle.pendingAction?.type === 'item'
                                        ? 'SELECT_ITEM'
                                        : 'PLAYER_MENU';
                                  setBattle({
                                    ...battle,
                                    phase: backPhase,
                                    pendingAction: null,
                                  });
                                }}
                                className="px-2 py-0.5 pixel-btn-secondary text-[10px] leading-none">
                                {showTouchControls ? 'Cancel' : 'Back [Esc]'}
                              </button>
                            </div>
                          </div>
                        )}

                      {/* ENEMY TURN / RESOLVING */}
                      {(battle.phase === 'ENEMY_TURN' ||
                        battle.phase === 'RESOLVING') && (
                        <div className="flex-1 flex items-center justify-center text-center text-[11px] font-bold text-blue-100">
                          {battle.phase === 'ENEMY_TURN'
                            ? 'Enemy turn...'
                            : 'Acting...'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
      </div>

      {/* ==================================================================== */}
      {/* SLEEK NPC PIXEL DIALOGUE BOX (+ Brief Skippable 2-Line Opening Box)  */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'DIALOGUE' &&
        dialogueState &&
        !isGameMenuOpen &&
        (dialogueState.isIntro ? (
          <MenuOverlay
            tone="neutral"
            zIndex={35}
            layout="fill"
            backdropClassName="bg-gradient-to-t from-[#050922]/65 via-transparent to-transparent">
            <div className="mt-auto w-full flex justify-center px-2.5 sm:px-4 pt-[calc(60px+env(safe-area-inset-top,0px))] pb-[calc(12px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pt-[calc(10px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))]">
              <div className="pixel-panel w-full max-w-xl max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
                <div className="flex items-start gap-2.5">
                  {dialogueState.npcPortrait && (
                    <PixelNpcPortrait
                      role={dialogueState.npcPortrait.role}
                      skinColor={dialogueState.npcPortrait.skinColor}
                      clothesColor={dialogueState.npcPortrait.clothesColor}
                      pantsColor={dialogueState.npcPortrait.pantsColor}
                      size={44}
                    />
                  )}
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] whitespace-normal break-words leading-snug">
                        {dialogueState.speaker}
                      </h2>
                      <span className="text-[10px] text-blue-200 shrink-0">
                        {dialogueState.role}
                      </span>
                    </div>
                    <div className="pixel-subpanel px-2.5 py-2 text-xs text-white leading-snug flex flex-col gap-1">
                      {dialogueState.lines[0].split('\n').map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      sharedInputRef.current.actions.confirm = false;
                      setDialogueState(null);
                      setMode('EXPLORE');
                    }}
                    className={`min-h-[34px] px-3 text-xs ${THEME.ctaSecondary}`}>
                    {showTouchControls ? 'Skip' : 'Skip [Esc]'}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      sharedInputRef.current.actions.confirm = false;
                      setDialogueState(null);
                      setMode('EXPLORE');
                    }}
                    className={`min-h-[34px] px-3.5 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                    <PixelHandCursor size={13} />
                    <span>{showTouchControls ? 'Begin' : 'Begin [Space]'}</span>
                  </button>
                </div>
              </div>
            </div>
          </MenuOverlay>
        ) : (
          <MenuOverlay tone="neutral" zIndex={35}>
            <div className="pixel-panel w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {dialogueState.npcPortrait && (
                    <PixelNpcPortrait
                      role={dialogueState.npcPortrait.role}
                      skinColor={dialogueState.npcPortrait.skinColor}
                      clothesColor={dialogueState.npcPortrait.clothesColor}
                      pantsColor={dialogueState.npcPortrait.pantsColor}
                      size={34}
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] whitespace-normal break-words leading-snug">
                      {dialogueState.speaker}
                    </h2>
                    <div className="text-[10px] text-blue-200 leading-tight whitespace-normal break-words">
                      {dialogueState.role}
                    </div>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {dialogueState.page + 1}/{dialogueState.lines.length}
                </span>
              </div>
              <p className="pixel-subpanel text-xs text-slate-100 leading-snug p-2.5">
                {dialogueState.lines[dialogueState.page]}
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playMenuNav();
                  if (dialogueState.page + 1 < dialogueState.lines.length) {
                    setDialogueState({
                      ...dialogueState,
                      page: dialogueState.page + 1,
                    });
                  } else {
                    sharedInputRef.current.actions.confirm = false;
                    setDialogueState(null);
                    setMode('EXPLORE');
                  }
                }}
                className={`w-full min-h-[38px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                <PixelHandCursor size={13} />
                <span>
                  {dialogueState.page + 1 < dialogueState.lines.length
                    ? 'Next'
                    : 'Close'}
                </span>
              </button>
            </div>
          </MenuOverlay>
        ))}

      {/* ==================================================================== */}
      {/* CLASSIC ROYAL-BLUE INN MODAL (Alderbrook, Briargate, Port Mire)      */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' && mode === 'INN' && !isGameMenuOpen && (
        <MenuOverlay tone="neutral" zIndex={35}>
          <div className="pixel-panel w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
            <div className="flex items-center gap-2">
              <PixelNpcPortrait
                role="inn"
                skinColor={activeInn.skinColor ?? '#f6d2b5'}
                clothesColor={activeInn.clothesColor ?? '#b45309'}
                pantsColor={activeInn.pantsColor ?? '#451a03'}
                size={34}
              />
              <div className="min-w-0">
                <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] truncate">
                  {activeInn.name.toUpperCase()}
                </h2>
                <p className="text-[10px] text-blue-100 leading-tight mt-0.5">
                  {activeInn.keeperName}: Full HP &amp; MP restore, rekindles campfires &amp; Auto-Saves.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {party.map((h) => (
                <div
                  key={h.id}
                  className="pixel-subpanel px-2 py-1 text-[10px] flex items-center gap-1.5">
                  <PixelHeroPortrait
                    classId={h.classId}
                    skinColor={h.skinColor}
                    tunicColor={h.tunicColor}
                    pantsColor={h.pantsColor}
                    weaponId={h.weaponId}
                    armorId={h.armorId}
                    promoted={Boolean(h.promoted)}
                    size={22}
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="font-bold text-white truncate">{h.name}</div>
                    <div className="text-emerald-300 text-[9px]">
                      HP {h.hp}/{h.maxHp} · <span className="text-sky-300">MP {h.mp}/{h.maxMp}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                autoFocus
                onClick={handleInnRest}
                className={`min-h-[38px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                <PixelHandCursor size={13} />
                <span>
                  Rest &amp; Save (
                  {party.some((h) => h.hp < h.maxHp || h.mp < h.maxMp) &&
                  gold >= activeInn.cost
                    ? `${activeInn.cost}G`
                    : 'Free'}
                  )
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  setMode('EXPLORE');
                }}
                className={`min-h-[38px] text-xs ${THEME.ctaSecondary}`}>
                Leave
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* CLASSIC ROYAL-BLUE EQUIPMENT SHOP (Alderbrook / Briargate / Port Mire / Ashenwatch) */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'SHOP_ARMORY' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={35}>
            <div className="pixel-panel w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PixelNpcPortrait
                    role="armory"
                    skinColor={activeShop.skinColor ?? '#c98e63'}
                    clothesColor={activeShop.clothesColor ?? '#7f1d1d'}
                    pantsColor={activeShop.pantsColor ?? '#27272a'}
                    size={32}
                  />
                  <div className="min-w-0 leading-tight">
                    <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] whitespace-normal break-words leading-snug">
                      {activeShop.title}
                    </h2>
                    <div className="text-[10px] text-blue-100/85 truncate">
                      {activeShop.keeperName}
                    </div>
                  </div>
                </div>
                <span className="pixel-badge bg-[#0b1a59] border-white/80 text-[#fde047] font-bold text-xs shrink-0">
                  {gold}G
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setArmoryTab('buy');
                  }}
                  className={`min-h-[30px] text-[11px] ${
                    armoryTab === 'buy'
                      ? 'pixel-btn-primary'
                      : 'pixel-btn-secondary'
                  }`}>
                  Buy &amp; Equip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setArmoryTab('sell');
                  }}
                  className={`min-h-[30px] text-[11px] ${
                    armoryTab === 'sell'
                      ? 'pixel-btn-primary'
                      : 'pixel-btn-secondary'
                  }`}>
                  Sell Stash ({stashedGearList.reduce((s, g) => s + (gearStash[g.id] ?? 0), 0)})
                </button>
              </div>

              {armoryTab === 'buy' ? (
                <>
                  <div className="grid grid-cols-4 gap-1">
                    {party.map((h, i) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setShopHeroIdx(i);
                        }}
                        className={`min-h-[30px] px-1.5 text-[11px] truncate ${
                          shopHeroIdx === i
                            ? 'pixel-btn-primary'
                            : 'pixel-btn-secondary'
                        }`}>
                        {h.name}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[46vh] overflow-y-auto pr-0.5">
                    {ARMORY_GEAR.filter(
                      (g) => !g.shops || g.shops.includes(activeShop.shopId),
                    ).map((gear) => {
                      const hero = party[shopHeroIdx];
                      const equipped =
                        hero?.weaponId === gear.id ||
                        hero?.armorId === gear.id ||
                        hero?.accessoryId === gear.id;
                      const currentSlotGear = ARMORY_GEAR.find(
                        (g) =>
                          g.id ===
                          (gear.slot === 'weapon'
                            ? hero?.weaponId
                            : gear.slot === 'armor'
                              ? hero?.armorId
                              : hero?.accessoryId),
                      );
                      const diffs = [
                        formatStatDelta(
                          'ATK',
                          gear.atkBonus - (currentSlotGear?.atkBonus ?? 0),
                        ),
                        formatStatDelta(
                          'DEF',
                          gear.defBonus - (currentSlotGear?.defBonus ?? 0),
                        ),
                        formatStatDelta(
                          'MAG',
                          gear.magBonus - (currentSlotGear?.magBonus ?? 0),
                        ),
                        formatStatDelta(
                          'SPD',
                          (gear.spdBonus ?? 0) -
                            (currentSlotGear?.spdBonus ?? 0),
                        ),
                        formatStatDelta(
                          'HP',
                          gear.hpBonus - (currentSlotGear?.hpBonus ?? 0),
                        ),
                        formatStatDelta(
                          'MP',
                          (gear.mpBonus ?? 0) -
                            (currentSlotGear?.mpBonus ?? 0),
                        ),
                      ].filter(Boolean) as Array<{
                        text: string;
                        positive: boolean;
                      }>;

                      return (
                        <button
                          key={gear.id}
                          type="button"
                          onClick={() => handleBuyGear(gear)}
                          className={`group rounded-[4px] p-2 text-left border transition-colors ${
                            equipped
                              ? 'bg-[#19428a] border-white'
                              : 'bg-[#08154d]/85 hover:bg-[#1b3ca1] border-white/55 hover:border-white'
                          }`}>
                          <div className="flex justify-between items-start text-[11px] font-bold gap-1.5 leading-tight">
                            <span className="flex items-start gap-1 text-white min-w-0">
                              <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex shrink-0 mt-0.5">
                                <PixelHandCursor size={11} />
                              </span>
                              <span className="whitespace-normal break-words">
                                {gear.name}{' '}
                                <span className="text-[9px] uppercase text-blue-200">
                                  {gear.slot.slice(0, 3)}
                                </span>
                              </span>
                            </span>
                            <span className="text-[#fde047] shrink-0">
                              {equipped ? 'Eq' : `${gear.cost}G`}
                            </span>
                          </div>
                          {!equipped && diffs.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {diffs.map((d) => (
                                <span
                                  key={d.text}
                                  className={`rounded-[2px] px-1 py-0 text-[9px] font-bold ${
                                    d.positive
                                      ? 'bg-emerald-900/80 text-emerald-200 border border-emerald-300/60'
                                      : 'bg-red-900/80 text-red-200 border border-red-300/60'
                                  }`}>
                                  {d.text}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[42vh] overflow-y-auto">
                  {stashedGearList.length === 0 ? (
                    <div className="pixel-subpanel p-3 text-center text-[11px] text-slate-400">
                      Stash is empty. Spare &amp; chest gear appears here.
                    </div>
                  ) : (
                    stashedGearList.map((gear) => {
                      const sellPrice = Math.max(10, Math.round(gear.cost * 0.5));
                      return (
                        <div
                          key={gear.id}
                          className="pixel-subpanel px-2 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#fde047] whitespace-normal break-words leading-tight">
                              {gear.name}{' '}
                              <span className="text-blue-200">
                                x{gearStash[gear.id]}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSellStashedGear(gear)}
                            className="shrink-0 px-2.5 py-1 pixel-btn-primary text-[11px]">
                            Sell +{sellPrice}G
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMode('EXPLORE');
                }}
                className={`w-full min-h-[36px] text-xs ${THEME.ctaSecondary}`}>
                Close Armory
              </button>
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* SLEEK GUILD MASTER VANCE — CLASS PROMOTION MODAL                     */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'GUILD_MASTER' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={35}>
            <div className="pixel-panel w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PixelNpcPortrait
                    role="guild_master"
                    skinColor="#e0ac84"
                    clothesColor="#4c1d95"
                    pantsColor="#1e1b4b"
                    size={34}
                  />
                  <div className="min-w-0 leading-tight">
                    <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] truncate">
                      CLASS PROMOTION
                    </h2>
                    <div className="text-[10px] text-slate-300">
                      Guild Master Vance · Hall of Champions
                    </div>
                  </div>
                </div>
                <span
                  className={`pixel-badge text-[10px] font-bold shrink-0 ${
                    regionalBossesCleared >= 3
                      ? 'bg-[#112a26] border-emerald-400 text-emerald-200'
                      : 'bg-[#261117] border-red-400/70 text-red-200'
                  }`}>
                  Shrines {regionalBossesCleared}/3
                </span>
              </div>

              <p className="pixel-subpanel px-2.5 py-1.5 text-[11px] text-slate-200 leading-snug">
                {isPartyPromoted
                  ? 'Your heroes bear the crowns and mantles of promoted legends! Board the Guild Airship outside Alderbrook North Gate to soar over the mountains into the Dark Citadel and hidden shrines!'
                  : regionalBossesCleared >= 3
                    ? 'All three regional Shrine Bosses have fallen! Perform the Rite of Promotion to permanently elevate your party’s classes, sprites, and stats—and unlock the Guild Airship to reach the mountain-ringed Dark Citadel!'
                    : `Defeat all three regional Dungeon Bosses (Mossback Hollow, Sunken Crypt, and Volcanic Caldera) to unlock Class Promotion and the Guild Airship! (${regionalBossesCleared}/3 cleared)`}
              </p>

              {/* 4-Hero Before -> After Promotion Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {party.map((h) => {
                  const def = HERO_CLASSES[h.classId];
                  const b = def.promotionBonus;
                  return (
                    <div
                      key={`promo-${h.id}`}
                      className={`pixel-subpanel p-2 flex flex-col gap-1 border ${
                        h.promoted ? 'border-[#fde047]' : 'border-[#3c4775]'
                      }`}>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <PixelHeroPortrait
                            classId={h.classId}
                            skinColor={h.skinColor}
                            tunicColor={h.tunicColor}
                            pantsColor={h.pantsColor}
                            weaponId={h.weaponId}
                            armorId={h.armorId}
                            promoted={false}
                            size={24}
                          />
                          <span className="text-[#fde047] text-[10px] font-bold">
                            &gt;
                          </span>
                          <PixelHeroPortrait
                            classId={h.classId}
                            skinColor={h.skinColor}
                            tunicColor={h.tunicColor}
                            pantsColor={h.pantsColor}
                            weaponId={h.weaponId}
                            armorId={h.armorId}
                            promoted
                            size={28}
                          />
                          <div className="min-w-0 leading-tight ml-0.5">
                            <div className="text-[11px] font-bold text-white truncate">
                              {h.name}
                            </div>
                            <div className="text-[9px] text-[#fde047] truncate">
                              {def.name} &gt; {def.promotedName}
                            </div>
                          </div>
                        </div>
                        {h.promoted && (
                          <span className="text-[9px] font-bold text-emerald-300 shrink-0">
                            ★
                          </span>
                        )}
                      </div>
                      <div className="text-[9px] text-emerald-300 leading-tight">
                        +{b.hp}HP +{b.mp}MP +{b.atk}ATK +{b.def}DEF +{b.mag}MAG +{b.spd}SPD
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {!isPartyPromoted ? (
                  <button
                    type="button"
                    autoFocus={regionalBossesCleared >= 3}
                    disabled={regionalBossesCleared < 3}
                    onClick={handlePromoteParty}
                    className={`min-h-[38px] text-xs disabled:opacity-40 ${THEME.ctaPrimary}`}>
                    {regionalBossesCleared >= 3
                      ? 'Promote Guild!'
                      : `Need ${3 - regionalBossesCleared} Shrine${3 - regionalBossesCleared === 1 ? '' : 's'}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setMode('EXPLORE');
                      setMapPosSnapshot({...playerPosRef.current});
                      setIsMapOpen(true);
                    }}
                    className={`min-h-[38px] text-xs ${THEME.ctaPrimary}`}>
                    View Citadel Map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setMode('EXPLORE');
                  }}
                  className={`min-h-[38px] text-xs ${THEME.ctaSecondary}`}>
                  Close
                </button>
              </div>
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* SLEEK GUILD BOUNTY BOARD MODAL                                       */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'BOUNTY_BOARD' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={35}>
            <div className="pixel-panel w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047]">
                  GUILD BOUNTY BOARD
                </h2>
                <span className="pixel-badge bg-[#261f0e] border-[#f5c451] text-[#fde047] text-[10px] shrink-0">
                  {bountyProgress.claimedIds.length}/{GUILD_BOUNTIES.length} Done
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {GUILD_BOUNTIES.map((b) => {
                  const progress = Math.min(b.goal, getBountyCount(b));
                  const claimed = bountyProgress.claimedIds.includes(b.id);
                  const ready = !claimed && progress >= b.goal;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-none px-2.5 py-2 border flex items-center justify-between gap-2 ${
                        claimed
                          ? 'bg-[#112a26] border-emerald-500/60 opacity-80'
                          : ready
                            ? 'bg-[#2a2714] border-[#fde047]'
                            : 'bg-[#0f1428] border-[#3d4875]'
                      }`}>
                      <div className="min-w-0 leading-tight">
                        <div className="text-xs font-bold text-[#fde047]">
                          {b.title}{' '}
                          <span className="text-[10px] text-slate-300">
                            ({progress}/{b.goal})
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-300 mt-0.5">
                          {b.description}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-300 mt-0.5">
                          {b.rewardSummary}
                        </div>
                      </div>
                      {claimed ? (
                        <span className="shrink-0 pixel-badge bg-emerald-950 border-emerald-400 text-emerald-200 text-[10px]">
                          Done
                        </span>
                      ) : ready ? (
                        <button
                          type="button"
                          onClick={() => handleClaimBounty(b)}
                          className={`shrink-0 px-2.5 py-1 text-[11px] ${THEME.ctaPrimary}`}>
                          Claim
                        </button>
                      ) : (
                        <span className="shrink-0 pixel-badge bg-[#181e3b] border-[#525f91] text-slate-300 text-[10px]">
                          Active
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMode('EXPLORE');
                }}
                className={`w-full min-h-[36px] text-xs ${THEME.ctaSecondary}`}>
                Close
              </button>
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* CLASSIC ROYAL-BLUE APOTHECARY MODAL (Alderbrook & Ashenwatch)        */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'SHOP_APOTHECARY' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={35}>
            <div className="pixel-panel w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PixelNpcPortrait
                    role="apothecary"
                    skinColor={activeShop.skinColor ?? '#e0ac84'}
                    clothesColor={activeShop.clothesColor ?? '#15803d'}
                    pantsColor={activeShop.pantsColor ?? '#14532d'}
                    size={32}
                  />
                  <div className="min-w-0 leading-tight">
                    <h2 className="font-pixel-title text-[10px] sm:text-xs text-white whitespace-normal break-words leading-snug">
                      {activeShop.title}
                    </h2>
                    <div className="text-[10px] text-blue-100/85 truncate">
                      {activeShop.keeperName}
                    </div>
                  </div>
                </div>
                <span className="pixel-badge bg-[#0b1a59] border-white/80 text-[#fde047] font-bold text-xs shrink-0">
                  {gold}G
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {APOTHECARY_ITEMS.filter(
                  (it) => !it.shops || it.shops.includes(activeShop.shopId),
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      handleBuyConsumable(item.id, item.cost, item.name)
                    }
                    className="group pixel-subpanel hover:bg-[#1c3fa8]/80 hover:border-white px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition-colors">
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs font-bold text-white flex items-center gap-1">
                        <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex">
                          <PixelHandCursor size={11} />
                        </span>
                        <span>{item.name}</span>
                        <span className="text-blue-200">
                          x{inventory[item.id] ?? 0}
                        </span>
                      </div>
                      <div className="text-[10px] text-blue-100/90 whitespace-normal break-words">
                        {item.description}
                      </div>
                    </div>
                    <span className="shrink-0 pixel-btn-primary px-2 py-0.5 text-[11px] text-[#fde047]">
                      {item.cost}G
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMode('EXPLORE');
                }}
                className={`w-full min-h-[36px] text-xs ${THEME.ctaSecondary}`}>
                Close
              </button>
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* SLEEK GUILD LEDGER MODAL (Stats, Gear, Formation & Bestiary)         */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        isPartyMenuOpen &&
        inspectedHero &&
        inspectedStats &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={38}>
            <div className="pixel-panel w-full max-w-xl max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-2 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
              {/* Sleek Header + Tabs + Close */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047]">
                  GUILD LEDGER
                </h2>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setPartyModalTab('character');
                    }}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] ${
                      partyModalTab === 'character'
                        ? 'pixel-btn-primary'
                        : 'pixel-btn-secondary'
                    }`}>
                    {showTouchControls ? 'Heroes' : '[C] Heroes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setPartyModalTab('quests');
                    }}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] ${
                      partyModalTab === 'quests'
                        ? 'pixel-btn-primary'
                        : 'pixel-btn-secondary'
                    }`}>
                    {showTouchControls ? 'Quests' : '[Q] Quests'} (
                    {
                      SIDE_QUESTS.filter((q) => (sideQuests[q.id] ?? 0) >= 3)
                        .length
                    }
                    /{SIDE_QUESTS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setPartyModalTab('lore');
                    }}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] ${
                      partyModalTab === 'lore'
                        ? 'pixel-btn-primary'
                        : 'pixel-btn-secondary'
                    }`}>
                    {showTouchControls ? 'Lore' : '[L] Lore'} ({inspectedMonoliths.length}/5)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setPartyModalTab('bestiary');
                    }}
                    className={`px-2 py-0.5 text-[10px] sm:text-[11px] ${
                      partyModalTab === 'bestiary'
                        ? 'pixel-btn-primary'
                        : 'pixel-btn-secondary'
                    }`}>
                    {showTouchControls ? 'Bestiary' : '[B] Bestiary'} ({Object.keys(bestiary).length}/
                    {Object.keys(ENEMY_TEMPLATES).length})
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setIsPartyMenuOpen(false);
                    }}
                    className="px-2 py-0.5 pixel-btn-secondary text-[10px] sm:text-[11px]">
                    {showTouchControls ? 'Close' : 'Close [Esc]'}
                  </button>
                </div>
              </div>

              {partyModalTab === 'quests' ? (
                <div className="flex flex-col gap-1.5 max-h-[54vh] overflow-y-auto pr-0.5">
                  {SIDE_QUESTS.map((q) => {
                    const st = sideQuests[q.id] ?? 0;
                    const done = st >= 3;
                    const statusLabel = done
                      ? 'Completed'
                      : st === 0
                        ? 'Available'
                        : st === 1
                          ? 'In Progress'
                          : 'Ready to Turn In';
                    const objText = done
                      ? 'Quest complete! Unique relic claimed.'
                      : q.stepObjectives[Math.min(2, st)];
                    return (
                      <div
                        key={q.id}
                        className={`pixel-subpanel p-2 flex flex-col gap-1 border ${
                          done
                            ? 'border-emerald-400/75 bg-[#102b28]/70'
                            : st === 2
                              ? 'border-[#fde047] bg-[#2a2514]/80'
                              : st === 1
                                ? 'border-sky-300/80'
                                : 'border-white/40'
                        }`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#fde047]">
                            {q.title}
                          </span>
                          <span
                            className={`pixel-badge text-[9px] font-bold shrink-0 ${
                              done
                                ? 'bg-emerald-950 border-emerald-300 text-emerald-200'
                                : st === 2
                                  ? 'bg-amber-900 border-[#fde047] text-[#fde047]'
                                  : st === 1
                                    ? 'bg-sky-950 border-sky-300 text-sky-200'
                                    : 'bg-[#0b1b59] border-white/60 text-blue-100'
                            }`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-white leading-snug">
                          {objText}
                        </p>
                        <div className="text-[10px] text-emerald-300">
                          Reward: {q.rewardSummary}
                        </div>
                      </div>
                    );
                  })}
                  {/* Secret Boss Tracker summary */}
                  <div className="pixel-subpanel p-2 border border-red-400/55 bg-[#2a111a]/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#fde047]">
                        ★ Optional Secret Bosses ({defeatedSecretBosses.length}/2)
                      </span>
                      <span className="text-[9px] text-red-200">
                        Promoted Ultimate Drops
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                      {Object.values(SECRET_BOSSES).map((sb) => {
                        const dead = defeatedSecretBosses.includes(sb.id);
                        return (
                          <div
                            key={sb.id}
                            className="bg-[#090c1a]/80 border border-white/30 px-2 py-1 leading-tight">
                            <div className="font-bold text-white flex items-center justify-between">
                              <span>{sb.name}</span>
                              <span
                                className={
                                  dead ? 'text-emerald-300' : 'text-red-300'
                                }>
                                {dead ? 'CLEARED' : sb.biome === 'frostpeak' ? 'Frostpeak NE' : 'Atoll SW'}
                              </span>
                            </div>
                            <div className="text-[9px] text-sky-200 mt-0.5">
                              {sb.dropSummary}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : partyModalTab === 'lore' ? (
                <div className="flex flex-col gap-1.5 max-h-[54vh] overflow-y-auto pr-0.5">
                  {TOWN_AND_WORLD_INTERACTABLES.filter(
                    (d) => d.kind === 'lore_monolith' && d.loreDef,
                  ).map((m) => {
                    const lore = m.loreDef!;
                    const found = inspectedMonoliths.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className={`pixel-subpanel p-2 border ${
                          found
                            ? 'border-[#fde047]/80'
                            : 'border-white/30 opacity-70'
                        }`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#fde047]">
                            {found ? lore.title : '??? Undiscovered Monolith'}
                          </span>
                          <span className="text-[10px] text-sky-200 shrink-0">
                            {lore.regionName} {found ? '· ★' : ''}
                          </span>
                        </div>
                        {found ? (
                          <div className="mt-1 flex flex-col gap-1 text-[11px] text-blue-50 leading-snug">
                            {lore.inscription.map((line, i) => (
                              <p key={i}>{line}</p>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-0.5 text-[10px] text-slate-300">
                            Seek this glowing pixel monolith in {lore.regionName} for ancient realm history and +{lore.xpBonus} party XP.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : partyModalTab === 'bestiary' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[54vh] overflow-y-auto pr-0.5">
                  {Object.values(ENEMY_TEMPLATES).map((tpl) => {
                    const rec = bestiary[tpl.id];
                    const discovered = Boolean(rec);
                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-none p-2 border flex gap-2 items-center ${
                          discovered
                            ? tpl.isBoss
                              ? 'bg-[#2a131c] border-[#f5c451]'
                              : 'bg-[#0f1428] border-[#404b7a]'
                            : 'bg-[#0d1020] border-[#262e4d] opacity-60'
                        }`}>
                        {discovered ? (
                          <PixelMonsterPortrait
                            archetype={tpl.id}
                            primaryColor={tpl.primaryColor}
                            accentColor={tpl.accentColor}
                            size={34}
                          />
                        ) : (
                          <div className="w-[34px] h-[34px] shrink-0 border border-[#36416b] bg-[#090c1a] flex items-center justify-center text-xs text-slate-500">
                            ?
                          </div>
                        )}
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-[#fde047] whitespace-normal break-words leading-tight">
                              {discovered ? tpl.name : '??? Uncharted'}
                              {tpl.isBoss ? ' (Boss)' : ''}
                            </span>
                            <span className="text-[9px] text-slate-400 shrink-0">
                              F{tpl.region}
                            </span>
                          </div>
                          {discovered ? (
                            <div className="mt-0.5 text-[10px] text-slate-300 flex flex-wrap items-center gap-x-2">
                              <span>
                                HP {tpl.maxHp} · ATK {tpl.atk} · DEF {tpl.def}
                              </span>
                              {tpl.weaknesses && tpl.weaknesses.length > 0 && (
                                <span className="text-[#fde047] uppercase">
                                  Weak: {tpl.weaknesses.join('/')}
                                </span>
                              )}
                              <span className="text-emerald-300">
                                KO {rec.defeated}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Frontier {tpl.region}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Compact 4-Hero Tabs */}
                  <div className="grid grid-cols-4 gap-1">
                    {party.map((h, i) => {
                      const active = i === partySheetHeroIdx;
                      const hpPct = Math.round(
                        (h.hp / Math.max(1, h.maxHp)) * 100,
                      );
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            setPartySheetHeroIdx(i);
                          }}
                          className={`rounded-[4px] px-1.5 py-1 text-left border-2 transition-colors ${
                            active
                              ? 'bg-[#2850c4] border-white'
                              : 'bg-[#09164a]/80 border-white/45 hover:border-white'
                          }`}>
                          <div className="flex items-center gap-1">
                            {active && (
                              <span className="hidden sm:inline-flex shrink-0">
                                <PixelHandCursor size={11} />
                              </span>
                            )}
                            <span className="max-[400px]:hidden shrink-0">
                              <PixelHeroPortrait
                                classId={h.classId}
                                skinColor={h.skinColor}
                                tunicColor={h.tunicColor}
                                pantsColor={h.pantsColor}
                                weaponId={h.weaponId}
                                armorId={h.armorId}
                                promoted={Boolean(h.promoted)}
                                size={20}
                              />
                            </span>
                            <div className="min-w-0 flex-1 leading-none">
                              <div className="text-[11px] font-bold text-white truncate">
                                {h.name}
                              </div>
                              <div className="text-[9px] text-[#fde047] truncate">
                                L{h.level} {i === 0 ? '★' : ''}
                              </div>
                            </div>
                          </div>
                          <div className="pixel-bar mt-1 w-full h-1.5">
                            <div
                              className={`h-full ${
                                hpPct < 30 ? 'bg-red-400' : 'bg-emerald-400'
                              }`}
                              style={{width: `${hpPct}%`}}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sleek 2-Column Character Sheet */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {/* LEFT: Identity + Inline Formation + Vitals + 4-Col Stats + Skills */}
                    <div className="pixel-subpanel p-2 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-bold text-[#fde047] truncate">
                            {inspectedHero.name}{' '}
                            <span className="text-slate-300 font-normal">
                              Lv{inspectedHero.level}{' '}
                              {getHeroClassName(inspectedHero)}
                            </span>
                            {inspectedHero.promoted && (
                              <span className="ml-1 text-[9px] text-fuchsia-300">
                                ★
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            XP {inspectedHero.xp}/{inspectedHero.xpToNext}
                          </div>
                        </div>
                        {mode !== 'BATTLE' && (
                          <div className="flex items-center gap-1 shrink-0">
                            {partySheetHeroIdx > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetPartyLeader(partySheetHeroIdx)
                                }
                                className="pixel-btn-primary px-1.5 py-0.5 text-[10px]">
                                Lead
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={partySheetHeroIdx === 0}
                              onClick={() =>
                                handleMoveHeroFormation(partySheetHeroIdx, -1)
                              }
                              className="pixel-btn-secondary disabled:opacity-35 px-1.5 py-0.5 text-[10px]">
                              &lt;
                            </button>
                            <button
                              type="button"
                              disabled={partySheetHeroIdx === party.length - 1}
                              onClick={() =>
                                handleMoveHeroFormation(partySheetHeroIdx, 1)
                              }
                              className="pixel-btn-secondary disabled:opacity-35 px-1.5 py-0.5 text-[10px]">
                              &gt;
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Slim HP/MP Bars */}
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <div>
                          <div className="flex justify-between leading-none">
                            <span className="text-emerald-300 font-bold">HP</span>
                            <span>
                              {inspectedHero.hp}/{inspectedHero.maxHp}
                            </span>
                          </div>
                          <div className="pixel-bar mt-0.5 h-2">
                            <div
                              className="h-full bg-emerald-400"
                              style={{
                                width: `${Math.round((inspectedHero.hp / Math.max(1, inspectedHero.maxHp)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between leading-none">
                            <span className="text-sky-300 font-bold">MP</span>
                            <span>
                              {inspectedHero.mp}/{inspectedHero.maxMp}
                            </span>
                          </div>
                          <div className="pixel-bar mt-0.5 h-2">
                            <div
                              className="h-full bg-sky-400"
                              style={{
                                width: `${Math.round((inspectedHero.mp / Math.max(1, inspectedHero.maxMp)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 4-Column Compact Stats Row */}
                      <div className="grid grid-cols-4 gap-1 text-center">
                        <div className="bg-[#090c1a] border border-[#36416b] py-1">
                          <div className="text-[9px] text-red-300 leading-none">ATK</div>
                          <div className="text-xs font-bold text-white leading-tight">
                            {inspectedStats.atk}
                          </div>
                        </div>
                        <div className="bg-[#090c1a] border border-[#36416b] py-1">
                          <div className="text-[9px] text-sky-300 leading-none">DEF</div>
                          <div className="text-xs font-bold text-white leading-tight">
                            {inspectedStats.def}
                          </div>
                        </div>
                        <div className="bg-[#090c1a] border border-[#36416b] py-1">
                          <div className="text-[9px] text-purple-300 leading-none">MAG</div>
                          <div className="text-xs font-bold text-white leading-tight">
                            {inspectedStats.mag}
                          </div>
                        </div>
                        <div className="bg-[#090c1a] border border-[#36416b] py-1">
                          <div className="text-[9px] text-[#fde047] leading-none">SPD</div>
                          <div className="text-xs font-bold text-white leading-tight">
                            {inspectedStats.spd}
                          </div>
                        </div>
                      </div>

                      {/* Compact Skills List */}
                      <div className="flex flex-col gap-1">
                        {HERO_CLASSES[inspectedHero.classId].skills.map((sk) => {
                          const unlocked =
                            (sk.unlockLevel ?? 1) <= inspectedHero.level;
                          return (
                            <div
                              key={sk.id}
                              className={`border px-2 py-1 leading-tight ${
                                unlocked
                                  ? 'bg-[#090c1a] border-[#36416b]'
                                  : 'bg-[#090c1a]/60 border-indigo-500/40 opacity-70'
                              }`}>
                              <div className="flex justify-between text-[11px] font-bold text-[#fde047]">
                                <span>{sk.name}</span>
                                <span
                                  className={
                                    unlocked
                                      ? 'text-sky-300'
                                      : 'text-indigo-300'
                                  }>
                                  {unlocked
                                    ? `${sk.mpCost} MP`
                                    : `Lv ${sk.unlockLevel}`}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-300 leading-snug whitespace-normal break-words mt-0.5">
                                {sk.description}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* RIGHT: Slim 3 Gear Slots + Stash + Compact Supplies */}
                    <div className="pixel-subpanel p-2 flex flex-col justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        {[
                          {
                            slot: 'weapon' as const,
                            label: 'WPN',
                            color: 'text-red-300',
                            gear: inspectedStats.weapon,
                            fallback: 'Starter Weapon',
                          },
                          {
                            slot: 'armor' as const,
                            label: 'ARM',
                            color: 'text-sky-300',
                            gear: inspectedStats.armor,
                            fallback: 'Cloth Tunic',
                          },
                          {
                            slot: 'accessory' as const,
                            label: 'RLC',
                            color: 'text-emerald-300',
                            gear: inspectedStats.accessory,
                            fallback: 'Empty Relic',
                          },
                        ].map((row) => (
                          <div
                            key={row.slot}
                            className="bg-[#090c1a] border border-[#3c4775] px-2 py-1 flex items-center justify-between gap-1.5">
                            <div className="min-w-0 leading-tight">
                              <span
                                className={`text-[9px] font-bold mr-1.5 ${row.color}`}>
                                {row.label}
                              </span>
                              <span className="text-[11px] font-bold text-white">
                                {row.gear ? row.gear.name : row.fallback}
                              </span>
                            </div>
                            {row.gear && mode !== 'BATTLE' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUnequipGear(partySheetHeroIdx, row.slot)
                                }
                                className="shrink-0 pixel-btn-secondary px-1.5 py-0 text-[9px]">
                                Remove
                              </button>
                            )}
                          </div>
                        ))}

                        {/* Compact Gear Stash */}
                        <div className="pt-1">
                          <div className="text-[10px] font-bold text-slate-400 mb-1">
                            Stash ({stashedGearList.reduce((s, g) => s + (gearStash[g.id] ?? 0), 0)})
                          </div>
                          {stashedGearList.length === 0 ? (
                            <div className="bg-[#090c1a] border border-[#2a3254] px-2 py-1 text-[10px] text-slate-400">
                              No spare gear in stash.
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                              {stashedGearList.map((gear) => (
                                <div
                                  key={gear.id}
                                  className="bg-[#090c1a] border border-[#36416b] px-2 py-1 flex items-center justify-between gap-1.5">
                                  <span className="text-[11px] font-bold text-[#fde047] whitespace-normal break-words leading-tight">
                                    {gear.promotedOnly ? '★ ' : ''}
                                    {gear.name} x{gearStash[gear.id]}
                                  </span>
                                  {mode !== 'BATTLE' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleEquipFromStash(
                                          partySheetHeroIdx,
                                          gear,
                                        )
                                      }
                                      className={`shrink-0 px-2 py-0 text-[10px] ${
                                        gear.promotedOnly && !inspectedHero.promoted
                                          ? 'pixel-btn-secondary opacity-65'
                                          : 'pixel-btn-primary'
                                      }`}>
                                      {gear.promotedOnly && !inspectedHero.promoted
                                        ? 'Promo'
                                        : 'Equip'}
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Sleek 1-Row Supplies & Auto-Heal */}
                      {mode !== 'BATTLE' && (
                        <div className="border-t border-[#2e385e] pt-1.5 flex flex-col gap-1">
                          <div className="grid grid-cols-4 gap-1">
                            <button
                              type="button"
                              disabled={
                                (inventory.potion ?? 0) <= 0 ||
                                inspectedHero.hp >= inspectedHero.maxHp ||
                                inspectedHero.hp <= 0
                              }
                              onClick={() =>
                                handleUseFieldItem('potion', partySheetHeroIdx)
                              }
                              className="min-h-[28px] pixel-btn-secondary bg-[#123328] border-emerald-400 disabled:opacity-35 text-[10px]">
                              +HP ({inventory.potion ?? 0})
                            </button>
                            <button
                              type="button"
                              disabled={
                                (inventory.elixir ?? 0) <= 0 ||
                                inspectedHero.mp >= inspectedHero.maxMp ||
                                inspectedHero.hp <= 0
                              }
                              onClick={() =>
                                handleUseFieldItem('elixir', partySheetHeroIdx)
                              }
                              className="min-h-[28px] pixel-btn-secondary bg-[#143757] border-sky-400 disabled:opacity-35 text-[10px]">
                              +MP ({inventory.elixir ?? 0})
                            </button>
                            <button
                              type="button"
                              disabled={
                                (inventory.feather ?? 0) <= 0 ||
                                inspectedHero.hp > 0
                              }
                              onClick={() =>
                                handleUseFieldItem('feather', partySheetHeroIdx)
                              }
                              className="min-h-[28px] pixel-btn-secondary bg-[#3d2d11] border-[#f5c451] disabled:opacity-35 text-[10px]">
                              Rev ({inventory.feather ?? 0})
                            </button>
                            <button
                              type="button"
                              onClick={handleAutoHealParty}
                              className="min-h-[28px] pixel-btn-primary bg-emerald-400 text-[10px]">
                              Heal All
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* WORLD MAP MODAL (M Key or Top HUD Map Button)                        */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        isMapOpen &&
        !isGameMenuOpen && (
          <WorldMapModal
            playerPos={mapPosSnapshot}
            activeDungeon={activeDungeon}
            unlockedDungeonDoors={unlockedDungeonDoors}
            activatedDungeonSwitches={activatedDungeonSwitches}
            openedSecretWalls={openedSecretWalls}
            usedDungeonSprings={usedDungeonSprings}
            defeatedMiniBosses={defeatedMiniBosses}
            defeatedBosses={defeatedBosses}
            isPartyPromoted={isPartyPromoted}
            openedChests={openedChests}
            usedCampfires={usedCampfires}
            claimedShrines={claimedShrines}
            sideQuests={sideQuests}
            inspectedMonoliths={inspectedMonoliths}
            defeatedSecretBosses={defeatedSecretBosses}
            discoveredCampfires={discoveredCampfires}
            discoveredTowns={discoveredTowns}
            shipUnlocked={shipUnlocked}
            airshipUnlocked={airshipUnlocked}
            activeVehicle={activeVehicle}
            shipPos={shipPos}
            airshipPos={airshipPos}
            showTouchControls={showTouchControls}
            canFastTravel={mode === 'EXPLORE'}
            onFastTravel={handleFastTravel}
            onRecallShip={() => {
              gameAudio.playPowerupChime();
              setShipPos(DEFAULT_SHIP_POS);
              showToast('Sailing Ship recalled to Port Mire Pier!');
            }}
            onLeaveDungeon={() => exitDungeon()}
            onClose={() => setIsMapOpen(false)}
          />
        )}

      {/* ==================================================================== */}
      {/* PUBLIC RELEASE START SCREEN                                          */}
      {/* 16-bit Pixel Logo over Slow-Panning Live Alderbrook Diorama + Menu   */}
      {/* ==================================================================== */}
      {gameState.status === 'START' && !autoStartPending && (
        <MenuOverlay
          tone="neutral"
          zIndex={40}
          layout="fill"
          backdropClassName="bg-gradient-to-b from-[#060b24]/45 via-transparent to-[#060b24]/60">
          <div className="min-h-full w-full flex flex-col items-center justify-between pt-[calc(60px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] px-3 sm:pt-[calc(62px+env(safe-area-inset-top,0px))] sm:pb-7 [@media(max-height:450px)]:pt-[calc(10px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pb-[calc(8px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))] gap-3 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
            {/* TOP: CRISP 16-BIT PIXEL-ART ALDERBROOK GUILD TITLE LOGO */}
            <div className="flex flex-col items-center gap-1.5 max-w-full">
              <div className="[@media(max-height:450px)]:hidden">
                <PixelGuildCrest size={48} />
              </div>
              <div className="relative max-w-full px-3.5 sm:px-6 py-2 [@media(max-height:450px)]:py-1 rounded-[6px] bg-gradient-to-b from-[#173287]/92 via-[#0c1d5e]/92 to-[#060d33]/95 border-2 border-[#fde047] shadow-[0_0_0_2px_#050922,0_6px_18px_rgba(4,7,24,0.75)] flex flex-col items-center">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block w-2 h-2 bg-[#fde047] rotate-45 border border-[#050922]"
                  />
                  <h1
                    className="font-pixel-title text-base sm:text-2xl md:text-3xl [@media(max-height:450px)]:text-sm text-center leading-tight tracking-wider text-[#fef08a]"
                    style={{
                      textShadow:
                        '0 2px 0 #b45309, 2px 2px 0 #050922, -2px 2px 0 #050922, 0 -2px 0 #050922, 2px -2px 0 #050922, -2px -2px 0 #050922, 0 4px 0 #050922',
                    }}>
                    {getConfig('title').toUpperCase()}
                  </h1>
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block w-2 h-2 bg-[#fde047] rotate-45 border border-[#050922]"
                  />
                </div>
                <div className="[@media(max-height:450px)]:hidden mt-1 flex items-center gap-1.5 sm:gap-2 text-[9px] sm:text-[11px] font-bold tracking-[0.14em] sm:tracking-[0.18em] text-sky-200 uppercase text-center">
                  <span className="h-[2px] w-3 sm:w-5 bg-[#fde047]/80 inline-block shrink-0" />
                  <span>16-Bit Fantasy Diorama RPG</span>
                  <span className="h-[2px] w-3 sm:w-5 bg-[#fde047]/80 inline-block shrink-0" />
                </div>
              </div>
            </div>

            {/* BOTTOM: CLASSIC ROYAL-BLUE RETRO FANTASY RPG COMMAND MENU */}
            <div className="pixel-panel w-full max-w-[336px] sm:max-w-[380px] [@media(max-height:450px)]:max-w-[500px] max-h-[calc(100dvh-16px)] overflow-y-auto p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-1.5 [@media(max-height:450px)]:gap-1">
              {savedGame && (
                <div className="[@media(max-height:450px)]:hidden pixel-subpanel px-2.5 py-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="flex items-center gap-1.5 text-[#fde047] font-bold truncate">
                    {savedGame.victoryCrowned ? (
                      <PixelVictoryCrownIcon size={13} />
                    ) : (
                      <PixelDiskIcon size={11} />
                    )}
                    <span className="truncate">{savedGame.locationLabel}</span>
                  </span>
                  <span className="text-blue-100 shrink-0">
                    Lv{savedGame.party[0]?.level ?? 1} · {savedGame.gold}G ·{' '}
                    {savedGame.defeatedBosses.length}/4
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-1">
                {savedGame && (
                  <button
                    type="button"
                    autoFocus
                    data-testid="start-button"
                    onMouseEnter={() => setFocusedStartKey('continue')}
                    onFocus={() => setFocusedStartKey('continue')}
                    onClick={() => loadSavedGame()}
                    className={`w-full min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-[4px] text-left flex items-center justify-between gap-2 border-2 transition-colors ${
                      focusedStartKey === 'continue'
                        ? 'bg-[#2a59d9] border-white text-[#fde047]'
                        : 'bg-[#0a1954]/85 border-white/45 text-white hover:border-white'
                    }`}>
                    <span className="flex items-center gap-1.5 font-bold text-xs sm:text-sm shrink-0">
                      <span className="w-[15px] flex items-center justify-center shrink-0">
                        {focusedStartKey === 'continue' && (
                          <PixelHandCursor size={14} />
                        )}
                      </span>
                      <span>Continue</span>
                    </span>
                    <span className="text-[10px] text-sky-200 flex items-center gap-1 shrink-0">
                      {savedGame.victoryCrowned ? (
                        <PixelVictoryCrownIcon size={12} />
                      ) : (
                        <PixelDiskIcon size={10} />
                      )}
                      <span>{savedGame.victoryCrowned ? 'Crowned' : 'Resume'}</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  autoFocus={!savedGame}
                  data-testid={savedGame ? undefined : 'start-button'}
                  onMouseEnter={() => setFocusedStartKey('quick')}
                  onFocus={() => setFocusedStartKey('quick')}
                  onClick={() => requestStartNewAdventure('EXPLORE')}
                  className={`w-full min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-[4px] text-left flex items-center justify-between gap-2 border-2 transition-colors ${
                    !savedGame ? '[@media(max-height:450px)]:col-span-2' : ''
                  } ${
                    focusedStartKey === 'quick'
                      ? 'bg-[#2a59d9] border-white text-[#fde047]'
                      : 'bg-[#0a1954]/85 border-white/45 text-white hover:border-white'
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold text-xs sm:text-sm shrink-0">
                    <span className="w-[15px] flex items-center justify-center shrink-0">
                      {focusedStartKey === 'quick' && (
                        <PixelHandCursor size={14} />
                      )}
                    </span>
                    <span>Quick Start</span>
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-blue-200 shrink-0">
                    <span className="hidden sm:inline">
                      Fighter·Mage·Cleric·Rogue
                    </span>
                    <span className="sm:hidden">4-Hero Party</span>
                  </span>
                </button>

                <button
                  type="button"
                  onMouseEnter={() => setFocusedStartKey('custom')}
                  onFocus={() => setFocusedStartKey('custom')}
                  onClick={() => requestStartNewAdventure('PARTY_CREATE')}
                  className={`w-full min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-[4px] text-left flex items-center justify-between gap-2 border-2 transition-colors ${
                    focusedStartKey === 'custom'
                      ? 'bg-[#2a59d9] border-white text-[#fde047]'
                      : 'bg-[#0a1954]/85 border-white/45 text-white hover:border-white'
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold text-xs sm:text-sm shrink-0">
                    <span className="w-[15px] flex items-center justify-center shrink-0">
                      {focusedStartKey === 'custom' && (
                        <PixelHandCursor size={14} />
                      )}
                    </span>
                    <span>Custom Party</span>
                  </span>
                  <span className="text-[10px] text-blue-200 shrink-0">
                    Hero Creator
                  </span>
                </button>

                <button
                  type="button"
                  onMouseEnter={() => setFocusedStartKey('controls')}
                  onFocus={() => setFocusedStartKey('controls')}
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setIsHowToPlayOpen(true);
                  }}
                  className={`w-full min-h-[36px] px-2.5 sm:px-3 py-1 rounded-[4px] text-left flex items-center justify-between gap-2 border-2 transition-colors ${
                    focusedStartKey === 'controls'
                      ? 'bg-[#2a59d9] border-white text-[#fde047]'
                      : 'bg-[#0a1954]/85 border-white/40 text-blue-100 hover:border-white'
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold text-xs shrink-0">
                    <span className="w-[15px] flex items-center justify-center shrink-0">
                      {focusedStartKey === 'controls' && (
                        <PixelHandCursor size={13} />
                      )}
                    </span>
                    <span>Controls &amp; Guide</span>
                  </span>
                  <span className="text-[10px] text-blue-200 shrink-0">
                    {isMobile ? 'Tap' : 'Keys · Mouse'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* CLASSIC 16-BIT ROYAL-BLUE MAIN MENU OVERLAY (Top-left Menu button)   */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' && isGameMenuOpen && (
        <MenuOverlay
          tone="neutral"
          zIndex={40}
          backdropClassName="bg-[#050922]/85">
          <div className="pixel-panel w-full max-w-lg max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto flex flex-col p-3 sm:p-4 [@media(max-height:450px)]:p-2.5 gap-2 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
            {/* Menu Title + Current Region, Gold, Valor & Bosses Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-pixel-title text-xs sm:text-sm text-white flex items-center gap-1.5">
                {victoryCrowned && <PixelVictoryCrownIcon size={15} />}
                <span>ALDERBROOK MENU</span>
              </h2>
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="pixel-badge bg-[#0b1b59] border-white/80 text-white font-bold leading-tight">
                  {activeRegionMeta.name}
                </span>
                <span className="pixel-badge bg-[#0b1b59] border-white/80 text-[#fde047] font-bold leading-tight">
                  {gold}G
                </span>
                <span className="pixel-badge bg-[#0b1b59] border-white/70 text-sky-100 font-bold leading-tight">
                  VP {gameState.score}
                </span>
                <span className="pixel-badge bg-[#0b1b59] border-white/70 text-red-200 font-bold leading-tight">
                  Boss {defeatedBosses.length}/4
                </span>
              </div>
            </div>

            {/* Compact World Info & Settings Strip (Vol & Reset Save always accessible; Compass/Danger compacts on short landscape) */}
            <div className="pixel-subpanel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <div className="[@media(max-height:450px)]:hidden flex flex-wrap items-center gap-2 min-w-0">
                {region !== 'town' && (
                  <span className="flex items-center gap-1.5 text-amber-200">
                    <span className="text-[10px]">Danger</span>
                    <span className="pixel-bar w-14 h-2 inline-block align-middle">
                      <span
                        className={`block h-full ${
                          dangerPct > 75
                            ? 'bg-red-400'
                            : dangerPct > 45
                              ? 'bg-amber-300'
                              : 'bg-emerald-400'
                        }`}
                        style={{width: `${dangerPct}%`}}
                      />
                    </span>
                  </span>
                )}
                {compassObjective && (
                  <span className="text-sky-100 whitespace-normal break-words leading-tight">
                    Next: {compassObjective.name} ({compassObjective.dir}{' '}
                    {compassObjective.dist}m)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={cycleMasterVolume}
                  className="pixel-btn-secondary px-2 py-0.5 text-[10px] leading-none shrink-0">
                  Vol: {isAllAudioMuted ? '0%' : `${Math.round(masterVolume * 100)}%`}
                </button>
                <button
                  type="button"
                  disabled={!savedGame}
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setConfirmDialog({
                      title: 'RESET SAVE DATA?',
                      message:
                        'Permanently erase your saved adventure from this browser and return to the Start Screen? This cannot be undone.',
                      detail: savedGame
                        ? `Current Save: ${savedGame.locationLabel} · Lv${savedGame.party[0]?.level ?? 1} · ${savedGame.gold}G`
                        : undefined,
                      confirmLabel: 'Reset Save Data',
                      danger: true,
                      onConfirm: handleResetSaveData,
                    });
                  }}
                  className="pixel-btn-danger disabled:opacity-40 px-2 py-0.5 text-[10px] leading-none shrink-0">
                  Reset Save Data
                </button>
              </div>
            </div>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onMouseEnter={() => setFocusedMainMenuKey('resume')}
              onFocus={() => setFocusedMainMenuKey('resume')}
              onClick={() => {
                gameAudio.playMenuNav();
                setIsGameMenuOpen(false);
              }}
              className={`w-full min-h-[42px] px-3 py-1.5 text-sm flex items-center justify-center gap-2 ${THEME.ctaPrimary}`}>
              {focusedMainMenuKey === 'resume' && <PixelHandCursor size={15} />}
              <Play size={15} />
              <span>Resume Adventure</span>
            </button>

            {/* All Menu Commands in a responsive 2-col portrait / 4-col desktop & short-landscape grid */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 [@media(max-height:450px)]:grid-cols-4 gap-1.5">
              {[
                {
                  key: 'gear',
                  label: showTouchControls ? 'Stats & Gear' : 'Gear [C]',
                  icon: <Activity size={12} />,
                  disabled: mode === 'PARTY_CREATE',
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setIsGameMenuOpen(false);
                    setIsMapOpen(false);
                    setPartyModalTab('character');
                    setIsPartyMenuOpen(true);
                  },
                },
                {
                  key: 'map',
                  label: showTouchControls
                    ? activeDungeon
                      ? 'Dungeon Map'
                      : 'Realm Map'
                    : 'Map [M]',
                  icon: null,
                  disabled: mode === 'PARTY_CREATE',
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setIsGameMenuOpen(false);
                    setIsPartyMenuOpen(false);
                    setMapPosSnapshot({...playerPosRef.current});
                    setIsMapOpen(true);
                  },
                },
                {
                  key: 'quests',
                  label: showTouchControls ? 'Quests & Lore' : 'Quests [Q]',
                  icon: null,
                  disabled: mode === 'PARTY_CREATE',
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setIsGameMenuOpen(false);
                    setIsMapOpen(false);
                    setPartyModalTab('quests');
                    setIsPartyMenuOpen(true);
                  },
                },
                {
                  key: 'town',
                  label: 'To Town',
                  icon: <Home size={12} />,
                  disabled: mode !== 'EXPLORE' || region === 'town',
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    setIsGameMenuOpen(false);
                    handleFastTravel('Alderbrook Town', 0, 9.5);
                  },
                },
                {
                  key: 'promote',
                  label: isPartyPromoted ? 'Promoted ★' : 'Promote',
                  icon: <Trophy size={12} />,
                  disabled:
                    mode === 'PARTY_CREATE' ||
                    mode === 'BATTLE' ||
                    Boolean(activeDungeon),
                  cls: canPromote
                    ? `${THEME.ctaPrimary} text-[#fde047]`
                    : THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playConfirmSelect();
                    setIsGameMenuOpen(false);
                    setMode('GUILD_MASTER');
                  },
                },
                {
                  key: 'save',
                  label: 'Save Game',
                  icon: <PixelDiskIcon size={11} />,
                  disabled: mode === 'PARTY_CREATE',
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    const existing = readLocalSave();
                    if (!existing) {
                      const ok = saveGameToLocal({kind: 'manual'});
                      if (ok) gameAudio.playConfirmSelect();
                      return;
                    }
                    gameAudio.playMenuNav();
                    setConfirmDialog({
                      title: 'OVERWRITE SAVE?',
                      message:
                        'Replace your existing saved adventure with your current party, location, and progress?',
                      detail: `Previous Save: ${existing.locationLabel} · Lv${existing.party[0]?.level ?? 1} · ${existing.gold}G · Boss ${existing.defeatedBosses.length}/4`,
                      confirmLabel: 'Overwrite Save',
                      onConfirm: () => {
                        setConfirmDialog(null);
                        const ok = saveGameToLocal({kind: 'manual'});
                        if (ok) gameAudio.playConfirmSelect();
                      },
                    });
                  },
                },
                {
                  key: 'load',
                  label: 'Load Save',
                  icon: <PixelDiskIcon size={11} />,
                  disabled: !savedGame,
                  cls: THEME.ctaSecondary,
                  onClick: () => loadSavedGame(),
                },
                {
                  key: 'audio',
                  label: `Audio: ${isAllAudioMuted ? 'Off' : 'On'}`,
                  icon: isAllAudioMuted ? (
                    <VolumeX size={12} />
                  ) : (
                    <Volume2 size={12} />
                  ),
                  disabled: false,
                  cls: THEME.ctaSecondary,
                  onClick: toggleAllAudioMute,
                },
                {
                  key: 'help',
                  label: showTouchControls ? 'Controls' : 'Controls [H]',
                  icon: <Info size={12} />,
                  disabled: false,
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setIsHowToPlayOpen(true);
                  },
                },
                {
                  key: 'retry',
                  label: 'New Run',
                  icon: <RotateCw size={12} />,
                  disabled: false,
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setConfirmDialog({
                      title: 'RESTART ADVENTURE?',
                      message:
                        'Start a fresh run from the beginning? Any unsaved progress from your current session will be lost.',
                      detail: savedGame
                        ? `Saved File: ${savedGame.locationLabel} (kept until you save again)`
                        : undefined,
                      confirmLabel: 'Restart Now',
                      danger: true,
                      onConfirm: () => {
                        setConfirmDialog(null);
                        setIsGameMenuOpen(false);
                        gameAudio.playConfirmSelect();
                        startRun(
                          gameStateRef.current.level,
                          levelStartScoreRef.current,
                        );
                      },
                    });
                  },
                },
                {
                  key: 'assist',
                  label: `Assist: ${assistOn ? 'On' : 'Off'}`,
                  icon: <Settings size={12} />,
                  disabled: false,
                  cls: THEME.ctaSecondary,
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setAssistOn((a) => !a);
                  },
                },
                {
                  key: 'quit',
                  label: 'Quit',
                  icon: <Home size={12} />,
                  disabled: false,
                  cls: 'pixel-btn-danger',
                  onClick: () => {
                    gameAudio.playMenuNav();
                    setIsGameMenuOpen(false);
                    setIsHowToPlayOpen(false);
                    setIsPartyMenuOpen(false);
                    setIsMapOpen(false);
                    setActiveDungeon(null);
                    setActiveVehicle('none');
                    setRegion('town');
                    setBattle(null);
                    setDialogueState(null);
                    setGameState((prev) => ({...prev, status: 'START'}));
                  },
                },
              ].map((btn) => {
                const isFocused = focusedMainMenuKey === btn.key && !btn.disabled;
                return (
                  <button
                    key={btn.key}
                    type="button"
                    disabled={btn.disabled}
                    onMouseEnter={() => setFocusedMainMenuKey(btn.key)}
                    onFocus={() => setFocusedMainMenuKey(btn.key)}
                    onClick={btn.onClick}
                    className={`min-h-[38px] px-1.5 py-1 text-[11px] flex items-center justify-center gap-1 disabled:opacity-40 ${btn.cls} ${
                      isFocused ? 'border-white text-[#fde047]' : ''
                    }`}>
                    {isFocused ? <PixelHandCursor size={12} /> : btn.icon}
                    <span className="truncate">{btn.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* SLEEK HOW TO PLAY OVERLAY                                            */}
      {/* ==================================================================== */}
      {isHowToPlayOpen && (
        <MenuOverlay
          tone="neutral"
          zIndex={50}
          backdropClassName="bg-black/90">
          <div className="pixel-panel w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto flex flex-col p-3.5 [@media(max-height:450px)]:p-2.5 gap-2 font-pixel-ui">
            <h2 className="font-pixel-title text-xs text-[#fde047] text-center">
              HOW TO PLAY
            </h2>
            <div className="flex flex-col gap-1.5 text-xs text-slate-200">
              <div className="pixel-subpanel p-2">
                <div className="font-bold text-[#fde047] text-[11px] flex items-center gap-1">
                  <Gamepad size={13} /> 1. Build Your Guild
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  Pick Fighter, Mage, Cleric, Rogue, Paladin &amp; Ranger with custom names and colors.
                </p>
              </div>
              <div className="pixel-subpanel p-2">
                <div className="font-bold text-emerald-300 text-[11px] flex items-center gap-1">
                  <Home size={13} /> 2. Explore Alderbrook
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {isMobile
                    ? 'Use the left thumb stick, tap RUN or ACT at bottom-right, and tap Menu at top-left for Gear, Map, Quests, Lore, Bestiary, Promote & Save.'
                    : 'Arrows or WASD to move & navigate all menus and battles · Space or Enter to confirm/interact · Esc to go back/cancel or open Menu · Shortcuts: C/I (Gear), Q (Quests), L (Lore), B (Bestiary), M (Map), H (Controls), Shift/R (Run), X (1x/2x), F (Auto).'}
                </p>
              </div>
              <div className="pixel-subpanel p-2">
                <div className="font-bold text-red-300 text-[11px] flex items-center gap-1">
                  <Activity size={13} /> 3. Dungeons, Ship &amp; Airship
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  Defeat the Bone Warlord to unlock the Sailing Ship at Port Mire Pier (sail to Frostpeak Isle NE &amp; Sunken Atoll SW). Clear all 3 dungeons and promote with Vance to unlock the Airship and fly over the mountain-ringed Dark Citadel &amp; Skycrest Shrine!
                </p>
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playMenuNav();
                setIsHowToPlayOpen(false);
              }}
              className={`w-full min-h-[38px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
              <PixelHandCursor size={13} />
              <span>Close</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* CLASSIC GAME OVER OVERLAY (Load Last Save OR Revive at Alderbrook Inn) */}
      {/* ==================================================================== */}
      {gameState.status === 'GAME_OVER' && (() => {
        const reviveFee = Math.floor(gold * 0.2);
        const hasSave = Boolean(savedGame);
        return (
          <MenuOverlay tone="danger" zIndex={45}>
            <div className="pixel-panel-danger w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto flex flex-col items-center p-4 [@media(max-height:450px)]:p-2.5 gap-2.5 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
              <h1 className="font-pixel-title text-sm sm:text-base text-[#fde047] text-center">
                GAME OVER
              </h1>
              <p className="text-red-100 text-xs text-center leading-snug">
                All four heroes have fallen in battle.
                <br />
                Valor:{' '}
                <span className="font-bold text-[#fde047]">
                  {gameState.score}
                </span>{' '}
                · Bosses: {defeatedBosses.length}/4
              </p>

              <div className="w-full flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={!hasSave}
                  autoFocus={hasSave}
                  onClick={() => loadSavedGame()}
                  className={`w-full min-h-[42px] px-3 py-1.5 text-xs sm:text-sm flex items-center justify-between gap-2 disabled:opacity-45 ${
                    hasSave ? THEME.ctaPrimary : THEME.ctaSecondary
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold">
                    {hasSave && <PixelHandCursor size={13} />}
                    <PixelDiskIcon size={12} />
                    <span>Load Last Save</span>
                  </span>
                  <span className="text-[10px] text-sky-200 truncate max-w-[125px]">
                    {savedGame ? savedGame.locationLabel : 'No Save'}
                  </span>
                </button>

                <button
                  type="button"
                  autoFocus={!hasSave}
                  onClick={handleReviveAtInn}
                  className={`w-full min-h-[44px] px-3 py-1.5 text-xs sm:text-sm flex items-center justify-between gap-2 ${
                    !hasSave ? THEME.ctaPrimary : THEME.ctaSecondary
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold text-left">
                    {!hasSave && <PixelHandCursor size={13} />}
                    <Home size={14} />
                    <span>Revive at Alderbrook Inn</span>
                  </span>
                  <span className="text-[10px] text-[#fde047] font-bold shrink-0">
                    -{reviveFee}G (20%)
                  </span>
                </button>
              </div>

              <p className="[@media(max-height:450px)]:hidden text-[10px] text-red-100/85 text-center leading-snug">
                Inn revival restores 100% HP &amp; MP and keeps all XP, levels, quests, and equipment.
              </p>
            </div>
          </MenuOverlay>
        );
      })()}

      {/* ==================================================================== */}
      {/* SAFE SAVE / NEW GAME / RESET SAVE CONFIRMATION PROMPT                */}
      {/* ==================================================================== */}
      {confirmDialog && (
        <MenuOverlay
          tone={confirmDialog.danger ? 'danger' : 'neutral'}
          zIndex={55}
          backdropClassName="bg-[#050922]/85">
          <div
            className={`${
              confirmDialog.danger ? 'pixel-panel-danger' : 'pixel-panel'
            } w-full max-w-sm max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-2.5 font-pixel-ui`}>
            <h2 className="font-pixel-title text-xs sm:text-sm text-[#fde047] text-center">
              {confirmDialog.title}
            </h2>
            <p className="text-xs text-white text-center leading-snug">
              {confirmDialog.message}
            </p>
            {confirmDialog.detail && (
              <div className="pixel-subpanel px-2.5 py-1.5 text-[10px] text-sky-200 text-center leading-snug">
                {confirmDialog.detail}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                autoFocus={Boolean(confirmDialog.danger)}
                onClick={() => {
                  gameAudio.playMenuNav();
                  setConfirmDialog(null);
                }}
                className={`min-h-[38px] px-2.5 py-1 text-xs ${THEME.ctaSecondary}`}>
                Cancel
              </button>
              <button
                type="button"
                autoFocus={!confirmDialog.danger}
                onClick={() => confirmDialog.onConfirm()}
                className={`min-h-[38px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${
                  confirmDialog.danger ? 'pixel-btn-danger' : THEME.ctaPrimary
                }`}>
                <PixelHandCursor size={12} />
                <span>{confirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* COMPLETE 16-BIT VICTORY EPILOGUE & RUN SUMMARY SEQUENCE              */}
      {/* ==================================================================== */}
      {gameState.status === 'VICTORY' && (() => {
        const totalEnemies = Object.keys(ENEMY_TEMPLATES).length;
        const bestiarySeen = Object.keys(bestiary).length;
        const bestiaryPct = Math.round(
          (bestiarySeen / Math.max(1, totalEnemies)) * 100,
        );
        const sideQuestsDone = SIDE_QUESTS.filter(
          (q) => (sideQuests[q.id] ?? 0) >= 3,
        ).length;
        const heroRosterText = party
          .map((h) => `${h.name} the ${getHeroClassName(h)}`)
          .join(', ')
          .replace(/, ([^,]+)$/, ', and $1');

        return (
          <MenuOverlay
            tone="victory"
            zIndex={45}
            backdropClassName="bg-[#050922]/88">
            <div className="pixel-panel w-full max-w-xl max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto flex flex-col p-3.5 sm:p-4 [@media(max-height:450px)]:p-2.5 gap-2.5 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
              {/* Crowned Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/40 pb-2 [@media(max-height:450px)]:pb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <PixelVictoryCrownIcon size={24} />
                  <div className="min-w-0 leading-tight">
                    <h1 className="font-pixel-title text-xs sm:text-sm text-[#fde047]">
                      REALM SAVED!
                    </h1>
                    <div className="text-[10px] text-sky-200">
                      Champions of Alderbrook · Dark Citadel Conquered
                    </div>
                  </div>
                </div>
                <span className="pixel-badge bg-[#0b1b59] border-[#fde047] text-[#fde047] text-[10px] sm:text-xs font-bold shrink-0">
                  Valor {gameState.score}
                </span>
              </div>

              {/* Promoted 4-Hero Epilogue Showcase (Custom Names & Promoted Classes) */}
              <div className="pixel-subpanel p-2.5 [@media(max-height:450px)]:p-1.5 flex flex-col gap-2 [@media(max-height:450px)]:gap-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {party.map((h) => (
                    <div
                      key={`ep-${h.id}`}
                      className="rounded-[4px] bg-[#09164a]/90 border border-[#fde047]/70 px-2 py-1.5 flex items-center gap-1.5 min-w-0">
                      <PixelHeroPortrait
                        classId={h.classId}
                        skinColor={h.skinColor}
                        tunicColor={h.tunicColor}
                        pantsColor={h.pantsColor}
                        weaponId={h.weaponId}
                        armorId={h.armorId}
                        promoted={Boolean(h.promoted)}
                        size={30}
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[11px] font-bold text-white truncate">
                          {h.name}
                        </div>
                        <div className="text-[9px] font-bold text-[#fde047] truncate">
                          {getHeroClassName(h)}
                        </div>
                        <div className="text-[9px] text-sky-200">
                          Lv {h.level}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-blue-50 leading-snug">
                  With the Obsidian Overlord vanquished atop the mountain-ringed
                  Dark Citadel, sunlight returns across Alderbrook, the frontier
                  towns, and the Outer Ocean. Chroniclers forever honor{' '}
                  <span className="text-[#fde047] font-bold">
                    {heroRosterText}
                  </span>{' '}
                  — the Four Crowned Champions!
                </p>
              </div>

              {/* Classic Blue Retro RPG Run Summary Box */}
              <div className="pixel-subpanel p-2.5 [@media(max-height:450px)]:p-1.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel-title text-[9px] sm:text-[10px] text-[#fde047]">
                    RUN SUMMARY
                  </span>
                  <span className="text-[10px] text-sky-200">
                    Side Quests {sideQuestsDone}/{SIDE_QUESTS.length} · Secret
                    Bosses {defeatedSecretBosses.length}/2
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                  <div className="rounded-[4px] bg-[#060f38] border border-white/40 px-2 py-1 flex flex-col">
                    <span className="text-[9px] text-blue-200 uppercase">
                      Total Playtime
                    </span>
                    <span className="font-bold text-white tabular-nums">
                      {formatPlaytime(playtimeSec)}
                    </span>
                  </div>
                  <div className="rounded-[4px] bg-[#060f38] border border-white/40 px-2 py-1 flex flex-col">
                    <span className="text-[9px] text-blue-200 uppercase">
                      Battles Won
                    </span>
                    <span className="font-bold text-[#fde047] tabular-nums">
                      {battlesWon}
                    </span>
                  </div>
                  <div className="rounded-[4px] bg-[#060f38] border border-white/40 px-2 py-1 flex flex-col">
                    <span className="text-[9px] text-blue-200 uppercase">
                      Treasure Chests
                    </span>
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {openedChests.length}/{TOTAL_REALM_CHESTS}
                    </span>
                  </div>
                  <div className="rounded-[4px] bg-[#060f38] border border-white/40 px-2 py-1 flex flex-col">
                    <span className="text-[9px] text-blue-200 uppercase">
                      Bounties Done
                    </span>
                    <span className="font-bold text-amber-200 tabular-nums">
                      {bountyProgress.claimedIds.length}/{GUILD_BOUNTIES.length}
                    </span>
                  </div>
                  <div className="rounded-[4px] bg-[#060f38] border border-white/40 px-2 py-1 flex flex-col col-span-2 sm:col-span-2">
                    <span className="text-[9px] text-blue-200 uppercase">
                      Bestiary Completion
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-bold text-sky-200 tabular-nums shrink-0">
                        {bestiaryPct}% ({bestiarySeen}/{totalEnemies})
                      </span>
                      <div className="pixel-bar flex-1 h-2">
                        <div
                          className="h-full bg-[#fde047]"
                          style={{width: `${bestiaryPct}%`}}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Post-Game Actions: Keep Exploring (Saves Victory Crown!) · Play Again · Main Menu */}
              <div className="w-full flex flex-col gap-1.5">
                <button
                  type="button"
                  autoFocus
                  onClick={handleKeepExploring}
                  className={`w-full min-h-[42px] px-3 py-1.5 text-xs sm:text-sm flex items-center justify-center gap-2 ${THEME.ctaPrimary}`}>
                  <PixelHandCursor size={14} />
                  <PixelVictoryCrownIcon size={15} />
                  <span>Keep Exploring (Save Crown)</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      resetGame();
                    }}
                    className={`w-full min-h-[38px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaSecondary}`}>
                    <RotateCw size={13} />
                    <span>Play Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setActiveDungeon(null);
                      setActiveVehicle('none');
                      setRegion('town');
                      setGameState((prev) => ({...prev, status: 'START'}));
                    }}
                    className={`w-full min-h-[38px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaSecondary}`}>
                    <Home size={13} />
                    <span>Main Menu</span>
                  </button>
                </div>
              </div>
            </div>
          </MenuOverlay>
        );
      })()}
    </div>
  );
}
