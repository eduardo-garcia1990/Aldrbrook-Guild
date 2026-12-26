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
  getHeroPixelSprites,
  PixelAirshipIcon,
  PixelArmorSlotIcon,
  PixelAutoBattleIcon,
  PixelBagCmdIcon,
  PixelBountyStarIcon,
  PixelCoinIcon,
  PixelCompassPinIcon,
  PixelGuildCrest,
  PixelHandCursor,
  PixelHealHeartIcon,
  PixelHeroPortrait,
  PixelMapIcon,
  PixelMenuBarsIcon,
  PixelMonsterPortrait,
  PixelNpcPortrait,
  PixelRelicSlotIcon,
  PixelShieldIcon,
  PixelShipIcon,
  PixelShrineIcon,
  PixelSkillCmdIcon,
  PixelSpeedIcon,
  PixelVictoryCrownIcon,
  PixelWeaponSlotIcon,
} from './pixelSprites';
import {
  APOTHECARY_ITEMS,
  ARMORY_GEAR,
  BOSS_RUSH_MAX_ITEMS,
  BOSS_RUSH_STAGES,
  BOSS_RUSH_TITLE,
  CLASS_ORDER,
  COMBAT_AI_CONFIG,
  COMBAT_BALANCE_CONFIG,
  COMBAT_COMBOS,
  COMBO_SETUP_META,
  DEFAULT_HERO_NAMES,
  ENEMY_TEMPLATES,
  FORMATION_CONFIG,
  getConfig,
  getContextualNpcGreeting,
  GUILD_BOUNTIES,
  HERO_CLASSES,
  REGION_LABELS,
  ROAMING_OVERWORLD_ELITES,
  SECRET_BOSSES,
  SETTLEMENTS,
  SIDE_QUESTS,
  SKIN_PALETTE,
  THEME,
  TOTAL_LEVELS,
  TOWN_AND_WORLD_INTERACTABLES,
  TUNIC_PALETTE,
  WELL_RESTED_BUFF,
} from './constants';
import {
  DUNGEONS,
  getBossSealProgress,
  getDungeonRoomAt,
  getSafeDungeonSpawn,
  gridToWorld,
  type DungeonRoomDef,
} from './dungeons';
import {Game} from './Game';
import {
  clearAllInputs,
  createInitialInputSnapshot,
  type InputSnapshot,
} from './input';
import {
  clearTouchState,
  createTouchState,
  ExploreTouchControls,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  BattleEnemy,
  BattleState,
  BossPhase2Spec,
  BossRushRecord,
  BossRushRunState,
  BossRushStageDef,
  BountyDef,
  BountyProgress,
  BountyTier,
  ComboDef,
  ComboId,
  DungeonGateFocusEvent,
  DungeonHazardSpec,
  DungeonId,
  ElementType,
  EnemyArchetype,
  FootstepSurface,
  GearCategoryFilter,
  GearDef,
  GearLoadoutPreset,
  HeroClassId,
  HeroMember,
  InteractableDef,
  LocalSaveData,
  PlayerMapPos,
  RoamingEliteDef,
  RpgMode,
  SaveMigrationSummary,
  SceneSpawn,
  SecretBossId,
  ShopId,
  SideQuestId,
  SkillDef,
  TeleportRequest,
  TutorialTipsState,
  UiAccessibilitySettings,
  VehicleId,
  WorldRegionId,
} from './types';
import {
  playBestiaryUnlockChime,
  playBountyClaimFanfare,
  playEquipFoley,
  playLowHpChime,
  playSurfaceFootstep,
  playUiCursorTick,
  RetroMusicPlayer,
  type RetroThemeId,
} from './RetroMusicPlayer';
import {WorldMapModal} from './WorldMapModal';
import {resolveOverworldBattleBiomeAndRegion} from './battleBackdrops';
import {
  canAirshipLand,
  CITADEL_MOUNTAIN_OUTER,
  DEFAULT_AIRSHIP_POS,
  DEFAULT_SHIP_POS,
  findDockBeachPoint,
  getOverworldRegion,
  inRect,
} from './worldTerrain';
import {
  applyBossPhase2Transition,
  applyEnemySetupTag,
  computeBattleResolutionDurationMs,
  computeBattleResolutionWatchdogMs,
  consumeEnemySetupTag,
  ENCOUNTER_GRACE_SEC,
  evaluateOrderedSwitchStep,
  findItemComboMatch,
  findSkillComboMatch,
  getBountyProgressCount,
  getElementSetupTag,
  getEndgameProgressionState,
  getEnemyActiveSetupTags,
  getHeroFormationRow,
  getInteractContextPrompt,
  getTotalRepeatableBountyCompletions,
  getTurnInWaypoints,
  getXpToNextLevel,
  hasLivingAbyssalCrystals,
  isBountyReadyToClaim,
  isBountyUnlocked,
  matchComboForTarget,
  normalizeBountyProgress,
  pickWeightedEnemyTargetIndex,
  pruneDefeatedFromTurnOrder,
  randomInt,
  recordEnemyElementApplied,
  rotateBossWeaknesses,
  shouldTriggerBossPhase2,
  tickEnemySetupTags,
  type DangerResetRequest,
} from './utils';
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
import {
  clearSaveMultiTier,
  decodeSaveCode,
  encodeSaveCode,
  hydrateSaveAndProbeStorage,
  readSaveSync,
  sanitizeSaveDataDetailed,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  writeSaveMultiTier,
  type StorageHealth,
} from './saveStorage';

// ============================================================================
// PIXEL DISK ICON FOR SAVE UI
// ============================================================================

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

function formatGoldAmount(amount: number): string {
  return `${Math.max(0, Math.floor(amount)).toLocaleString('en-US')} G`;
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
    xpToNext: getXpToNextLevel(level),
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

function getHeroStatBreakdown(hero: HeroMember, wellRested = false) {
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
  const restedMult = wellRested ? WELL_RESTED_BUFF.atkDefMultiplier : 1;
  const atk = Math.round(
    (hero.atk + gearAtk) *
      (hero.atkBuffTurns > 0 ? COMBAT_BALANCE_CONFIG.atkBuffMultiplier : 1) *
      restedMult,
  );
  const def = Math.round(
    (hero.def + gearDef) *
      (hero.defBuffTurns > 0 ? COMBAT_BALANCE_CONFIG.defBuffMultiplier : 1) *
      restedMult,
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

function getHeroTotalStats(hero: HeroMember, wellRested = false) {
  const b = getHeroStatBreakdown(hero, wellRested);
  return {
    atk: b.atk,
    def: b.def,
    mag: b.mag,
    spd: b.spd,
  };
}

const ALL_ELEMENTS: readonly ElementType[] = [
  'fire',
  'ice',
  'holy',
  'poison',
  'steel',
];

const ELEMENT_LABELS: Record<ElementType, string> = {
  fire: 'Fire',
  ice: 'Ice',
  holy: 'Holy',
  poison: 'Poison',
  steel: 'Steel',
};

function getEnemyMaxShields(tpl: (typeof ENEMY_TEMPLATES)[EnemyArchetype]): number {
  if (typeof tpl.shields === 'number' && tpl.shields > 0) {
    return tpl.shields;
  }
  if (tpl.isBoss) {
    return tpl.region === 1
      ? 4
      : tpl.region === 2
        ? 6
        : tpl.region === 3
          ? 7
          : 8;
  }
  if (tpl.id === 'golem') return 4;
  return tpl.region === 1 ? 2 : tpl.region === 2 ? 3 : tpl.region === 3 ? 4 : 5;
}

function getEnemyElementMultipliers(
  tpl: (typeof ENEMY_TEMPLATES)[EnemyArchetype],
): Array<{
  element: ElementType;
  label: string;
  mult: number;
  tag: 'WEAK' | 'RESIST' | 'ABSORB' | 'NORMAL';
}> {
  const weaknesses = tpl.weaknesses ?? [];
  const resistances = tpl.resistances ?? [];
  const absorbs = tpl.absorbs ?? [];
  return ALL_ELEMENTS.map((element) => {
    if (absorbs.includes(element)) {
      return {
        element,
        label: ELEMENT_LABELS[element],
        mult: 0,
        tag: 'ABSORB',
      };
    }
    if (weaknesses.includes(element)) {
      return {
        element,
        label: ELEMENT_LABELS[element],
        mult: COMBAT_BALANCE_CONFIG.weaknessDamageMultiplier,
        tag: 'WEAK',
      };
    }
    if (resistances.includes(element)) {
      return {
        element,
        label: ELEMENT_LABELS[element],
        mult: COMBAT_BALANCE_CONFIG.resistDamageMultiplier,
        tag: 'RESIST',
      };
    }
    return {element, label: ELEMENT_LABELS[element], mult: 1.0, tag: 'NORMAL'};
  });
}

function getEnemyDropInfo(tpl: (typeof ENEMY_TEMPLATES)[EnemyArchetype]): {
  overallChancePct: number;
  guaranteedDrops: string[];
  poolDrops: Array<{id: string; name: string; chancePct: number}>;
} {
  const overallChance = tpl.isBoss ? 1.0 : 0.65;
  const isSea = tpl.id === 'sea_serpent' || tpl.id === 'kraken_spawn';
  const poolIds =
    tpl.region >= 3
      ? ['hi_potion', 'grand_elixir', 'feather', 'fire_bomb']
      : tpl.region === 2 || isSea
        ? ['hi_potion', 'elixir', 'fire_bomb', 'feather']
        : ['potion', 'elixir', 'fire_bomb'];

  const perItemPct = Number(
    ((overallChance / Math.max(1, poolIds.length)) * 100).toFixed(1),
  );
  const poolDrops = poolIds.map((id) => {
    const def = APOTHECARY_ITEMS.find((it) => it.id === id);
    return {id, name: def?.name ?? id, chancePct: perItemPct};
  });

  const guaranteedDrops: string[] = [];
  if (tpl.id === 'frost_sovereign_boss') {
    for (const wId of SECRET_BOSSES.secret_boss_frost.dropWeaponIds) {
      const g = ARMORY_GEAR.find((item) => item.id === wId);
      if (g) guaranteedDrops.push(g.name);
    }
  } else if (tpl.id === 'abyssal_leviathan_boss') {
    for (const wId of SECRET_BOSSES.secret_boss_atoll.dropWeaponIds) {
      const g = ARMORY_GEAR.find((item) => item.id === wId);
      if (g) guaranteedDrops.push(g.name);
    }
  } else if (tpl.id === 'overlord_boss') {
    guaranteedDrops.push('Victory Crown (Citadel Completion)');
  } else if (tpl.id === 'frost_stalker') {
    guaranteedDrops.push('Rimefang Trophy (Quest)');
  }

  return {
    overallChancePct: Math.round(overallChance * 100),
    guaranteedDrops,
    poolDrops,
  };
}

function getBountyShortLabel(bounty: BountyDef): string {
  if (bounty.kind === 'kills_r1') return 'Wilds Foes';
  if (bounty.kind === 'kills_r2') return 'Ruins Foes';
  if (bounty.kind === 'kills_r3') return 'Ridge Foes';
  if (bounty.kind === 'kills_ocean') return 'Sea Foes';
  if (bounty.kind === 'chests') return 'Chests Opened';
  if (bounty.kind === 'bosses_all3') return 'Shrines Cleared';
  return 'Dungeons Cleared';
}

const SHORT_ENEMY_NOUN: Record<EnemyArchetype, string> = {
  slime: 'Slime',
  wolf: 'Timberwolf',
  goblin: 'Goblin',
  skeleton: 'Skeleton',
  golem: 'Golem',
  drake: 'Drake',
  sea_serpent: 'Serpent',
  kraken_spawn: 'Kraken',
  frost_stalker: 'Stalker',
  briar_wyrm: 'Sandwyrm',
  cinder_wyrm: 'Burrower',
  frost_wyrm: 'Rimewyrm',
  boneworm_green: 'Boneworm',
  boneworm_black: 'Bloodmaw',
  boneworm_blue: 'Frostworm',
  boneworm_white: 'Hollowworm',
  plague_rat: 'Dire-Rat',
  cinder_rat: 'Gnawer',
  crypt_rat: 'Skitterer',
  venom_scorpion: 'Stingtail',
  obsidian_scorpion: 'Pincer',
  void_scorpion: 'Ravager',
  moss_spider: 'Recluse',
  cinder_spider: 'Widow',
  frost_spider: 'Frostweb',
  void_spider: 'Spinner',
  shadow_wolf: 'Shadowfang',
  frost_wolf: 'Frostpelt',
  cerberus_green: 'Cerberus',
  cerberus_red: 'Hellhound',
  cerberus_black: 'Dreadhound',
  cerberus_white: 'Icehound',
  cinder_slime: 'Magmaglob',
  frost_slime: 'Frostjelly',
  mire_ooze: 'Mire-Ooze',
  magma_ooze: 'Slag-Ooze',
  ooze_black: 'Void-Ooze',
  mire_wraith: 'Banshee',
  cinder_wraith: 'Wraith',
  frost_wraith: 'Phantasm',
  void_wraith: 'Specter',
  mimic: 'Mimic',
  crypt_acolyte: 'Acolyte',
  abyssal_crystal: 'Crystal',
  moss_boss: 'Mossback',
  warlord_boss: 'Warlord',
  wyvern_boss: 'Wyvern',
  overlord_boss: 'Overlord',
  frost_sovereign_boss: 'Sovereign',
  abyssal_leviathan_boss: 'Leviathan',
};

/**
 * Formats a concise ORDER turn-strip label for an enemy while preserving its
 * distinguishing letter suffix (e.g., "Wolf A", "Goblin B", "Wolf C").
 */
function formatEnemyOrderLabel(enemy: BattleEnemy): string {
  const suffixMatch = enemy.name.match(/\s([A-Z])$/);
  const suffix = suffixMatch ? ` ${suffixMatch[1]}` : '';
  const base =
    SHORT_ENEMY_NOUN[enemy.templateId] ?? enemy.name.split(' ')[0];
  return `${base}${suffix}`;
}

function spawnEnemyInstance(
  archetype: EnemyArchetype,
  uid: string,
  suffix = '',
): BattleEnemy {
  const tpl = ENEMY_TEMPLATES[archetype];
  const maxShields = getEnemyMaxShields(tpl);
  return {
    uid,
    templateId: archetype,
    name: suffix ? `${tpl.name} ${suffix}` : tpl.name,
    isBoss: Boolean(tpl.isBoss),
    supportRole: tpl.supportRole,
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
    absorbs: tpl.absorbs ? [...tpl.absorbs] : [],
    shields: maxShields,
    maxShields,
    brokenTurns: 0,
    poisonTurns: 0,
    setupTags: {},
    lastElementApplied: null,
    lastElementByHeroId: null,
    chargingSpecial: false,
    phase: 1,
    weaknessShiftIdx: 0,
  };
}

function getElementMultiplier(
  enemy: BattleEnemy,
  element?: ElementType,
): {mult: number; tag: 'WEAK' | 'RESIST' | 'ABSORB' | null} {
  if (!element) return {mult: 1, tag: null};
  if (enemy.absorbs?.includes(element)) {
    return {mult: 0, tag: 'ABSORB'};
  }
  if (enemy.weaknesses.includes(element)) {
    return {mult: COMBAT_BALANCE_CONFIG.weaknessDamageMultiplier, tag: 'WEAK'};
  }
  if (enemy.resistances.includes(element)) {
    return {mult: COMBAT_BALANCE_CONFIG.resistDamageMultiplier, tag: 'RESIST'};
  }
  return {mult: 1, tag: null};
}

/**
 * Applies elemental shield chip/break math to a living enemy.
 * If a Shrine Boss is telegraphing a charged party-wide attack and its Shield drops
 * to 0 (BROKEN), explicitly cancels the charged attack and flags `bossChargeDisrupted`.
 */
function applyEnemyShieldHit(
  enemy: BattleEnemy,
  element: ElementType | undefined,
  breakAmt: number,
  shieldsProtected = false,
): {
  mult: number;
  tag: 'WEAK' | 'RESIST' | 'ABSORB' | null;
  shieldCracked: boolean;
  shieldBroken: boolean;
  bossChargeDisrupted: boolean;
} {
  const {mult, tag} = getElementMultiplier(enemy, element);
  let shieldCracked = false;
  let shieldBroken = false;
  let bossChargeDisrupted = false;

  if (
    !shieldsProtected &&
    tag === 'WEAK' &&
    enemy.brokenTurns <= 0 &&
    enemy.shields > 0
  ) {
    enemy.shields = Math.max(0, enemy.shields - breakAmt);
    if (enemy.shields === 0) {
      const wasBossCharging = Boolean(enemy.isBoss && enemy.chargingSpecial);
      enemy.brokenTurns = 1;
      enemy.chargingSpecial = false;
      shieldBroken = true;
      bossChargeDisrupted = wasBossCharging;
    } else {
      shieldCracked = true;
    }
  }

  return {mult, tag, shieldCracked, shieldBroken, bossChargeDisrupted};
}

/**
 * Strips extra Shields directly (used by Cross-Class & Elemental Combos such as
 * Venom Detonation, Sanctified Volley, and Thermal Shock) while preserving exact
 * Shield Break stun and Boss Charge Telegraph disruption semantics.
 */
function stripEnemyShieldDirect(
  enemy: BattleEnemy,
  amount: number,
): {
  shieldCracked: boolean;
  shieldBroken: boolean;
  bossChargeDisrupted: boolean;
} {
  if (amount <= 0 || enemy.hp <= 0 || enemy.brokenTurns > 0 || enemy.shields <= 0) {
    return {
      shieldCracked: false,
      shieldBroken: false,
      bossChargeDisrupted: false,
    };
  }
  enemy.shields = Math.max(0, enemy.shields - amount);
  if (enemy.shields === 0) {
    const wasBossCharging = Boolean(enemy.isBoss && enemy.chargingSpecial);
    enemy.brokenTurns = 1;
    enemy.chargingSpecial = false;
    return {
      shieldCracked: false,
      shieldBroken: true,
      bossChargeDisrupted: wasBossCharging,
    };
  }
  return {
    shieldCracked: true,
    shieldBroken: false,
    bossChargeDisrupted: false,
  };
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

function PixelUpgradeBadgeIcon({size = 10}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0">
      <rect x="3" y="0" width="2" height="1" fill="#060a1f" />
      <rect x="2" y="1" width="4" height="1" fill="#060a1f" />
      <rect x="1" y="2" width="6" height="2" fill="#060a1f" />
      <rect x="2" y="4" width="4" height="4" fill="#060a1f" />
      <rect x="3" y="1" width="2" height="1" fill="#fef08a" />
      <rect x="2" y="2" width="4" height="1" fill="#4ade80" />
      <rect x="3" y="3" width="2" height="4" fill="#4ade80" />
      <rect x="3" y="2" width="1" height="4" fill="#bbf7d0" />
    </svg>
  );
}

/**
 * Evaluates which active party member gains the highest net stat upgrade from a
 * piece of Armory equipment, weighting primary class stats (ATK/SPD for physical,
 * MAG/MP for casters, DEF/ATK/HP for paladins) while scaling HP/MP deltas cleanly.
 */
function scoreGearDeltaForHero(
  hero: HeroMember,
  gear: GearDef,
  cur: GearDef | undefined,
): {weightedScore: number; normalizedNet: number} {
  const dAtk = gear.atkBonus - (cur?.atkBonus ?? 0);
  const dDef = gear.defBonus - (cur?.defBonus ?? 0);
  const dMag = gear.magBonus - (cur?.magBonus ?? 0);
  const dSpd = (gear.spdBonus ?? 0) - (cur?.spdBonus ?? 0);
  const dHp = gear.hpBonus - (cur?.hpBonus ?? 0);
  const dMp = (gear.mpBonus ?? 0) - (cur?.mpBonus ?? 0);

  const isCaster = hero.classId === 'mage' || hero.classId === 'cleric';
  const isPaladin = hero.classId === 'paladin';

  const wAtk = isCaster ? 0.55 : isPaladin ? 1.15 : 1.35;
  const wMag = isCaster ? 1.35 : isPaladin ? 1.0 : 0.55;
  const wDef = isPaladin ? 1.25 : 1.0;
  const wSpd = isCaster ? 0.95 : isPaladin ? 0.9 : 1.15;
  const wHp = isPaladin ? 0.22 : 0.18;
  const wMp = isCaster ? 0.28 : isPaladin ? 0.2 : 0.14;

  const weightedScore =
    dAtk * wAtk +
    dDef * wDef +
    dMag * wMag +
    dSpd * wSpd +
    dHp * wHp +
    dMp * wMp;

  // Integer net stat upgrade summary (normalized HP/MP so +16 HP doesn't drown out +6 ATK)
  const normalizedNet = Math.round(
    dAtk + dDef + dMag + dSpd + dHp / 5 + dMp / 4,
  );
  return {weightedScore, normalizedNet};
}

function findBestUpgradeHero(
  party: HeroMember[],
  gear: GearDef,
): {hero: HeroMember; heroIdx: number; netGain: number} | null {
  let best: {hero: HeroMember; heroIdx: number; score: number; netGain: number} | null =
    null;

  for (let heroIdx = 0; heroIdx < party.length; heroIdx++) {
    const hero = party[heroIdx];
    if (gear.promotedOnly && !hero.promoted) continue;
    const currentId =
      gear.slot === 'weapon'
        ? hero.weaponId
        : gear.slot === 'armor'
          ? hero.armorId
          : hero.accessoryId;
    if (currentId === gear.id) continue;

    const cur = ARMORY_GEAR.find((g) => g.id === currentId);
    const {weightedScore, normalizedNet} = scoreGearDeltaForHero(
      hero,
      gear,
      cur,
    );

    if (weightedScore > 0.25 && normalizedNet > 0) {
      if (!best || weightedScore > best.score + 0.05) {
        best = {
          hero,
          heroIdx,
          score: weightedScore,
          netGain: normalizedNet,
        };
      }
    }
  }

  return best
    ? {hero: best.hero, heroIdx: best.heroIdx, netGain: best.netGain}
    : null;
}

const DEFAULT_SIDE_QUESTS: Record<SideQuestId, number> = {
  quest_ancient_crest: 0,
  quest_ember_draught: 0,
  quest_frost_stalker: 0,
};

const DEFAULT_BOSS_RUSH_RECORD: BossRushRecord = {
  cleared: false,
  clearsCount: 0,
  bestTimeSec: null,
  bestTurns: null,
  bestValor: 0,
  titleUnlocked: null,
};

const UI_SETTINGS_STORAGE_KEY = 'alderbrook_guild_ui_settings_v1';

const GEAR_FILTER_PILLS: ReadonlyArray<{id: GearCategoryFilter; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'weapon', label: 'Weapons'},
  {id: 'armor', label: 'Armor'},
  {id: 'accessory', label: 'Relics'},
  {id: 'consumable', label: 'Items'},
];

function readUiSettingsLocal(): UiAccessibilitySettings {
  if (typeof window === 'undefined') {
    return {textScale: 'normal', highContrastWeakness: false};
  }
  try {
    const raw = window.localStorage.getItem(UI_SETTINGS_STORAGE_KEY);
    if (!raw) return {textScale: 'normal', highContrastWeakness: false};
    const parsed = JSON.parse(raw) as Partial<UiAccessibilitySettings>;
    return {
      textScale: parsed?.textScale === 'large' ? 'large' : 'normal',
      highContrastWeakness: Boolean(parsed?.highContrastWeakness),
    };
  } catch {
    return {textScale: 'normal', highContrastWeakness: false};
  }
}

function writeUiSettingsLocal(settings: UiAccessibilitySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      UI_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore sandboxed storage write errors cleanly.
  }
}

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
      hero.xpToNext = getXpToNextLevel(hero.level);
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
  customMiniBoss?: {
    name: string;
    archetype: EnemyArchetype;
    primaryColor?: string;
    accentColor?: string;
    isVaultGuardian?: boolean;
  },
  roamingElite?: RoamingEliteDef,
  isMimicAmbush = false,
  bossRushStage?: BossRushStageDef,
): BattleEnemy[] {
  if (bossRushStage) {
    const boss = spawnEnemyInstance(bossRushStage.archetype, 'e-0');
    boss.name = bossRushStage.name;
    boss.isBoss = true;
    boss.maxHp = Math.round(boss.maxHp * bossRushStage.hpMult);
    boss.hp = boss.maxHp;
    boss.atk = Math.round(boss.atk * bossRushStage.atkMult);
    boss.def = Math.round(boss.def * bossRushStage.defMult);
    boss.spd = Math.round(boss.spd * bossRushStage.spdMult);
    boss.maxShields += bossRushStage.extraShields;
    boss.shields = boss.maxShields;
    boss.scale = Math.max(boss.scale, 1.82);
    boss.scoreReward = bossRushStage.scoreBonus;
    boss.goldReward = 0;
    boss.xpReward = 0;
    return [boss];
  }
  if (isMimicAmbush) {
    const mimic = spawnEnemyInstance('mimic', 'e-0');
    mimic.isBoss = true;
    if (region >= 3) {
      mimic.maxHp = Math.round(mimic.maxHp * 1.25);
      mimic.hp = mimic.maxHp;
      mimic.atk = Math.round(mimic.atk * 1.12);
    }
    return [mimic];
  }
  if (roamingElite) {
    const elite = spawnEnemyInstance(roamingElite.archetype, 'e-0');
    elite.name = `Elite ${roamingElite.name}`;
    elite.isBoss = true;
    elite.maxHp = Math.round(elite.maxHp * 1.55);
    elite.hp = elite.maxHp;
    elite.atk = Math.round(elite.atk * 1.15);
    elite.scale = Math.max(elite.scale, 1.38);
    elite.goldReward += roamingElite.rewardGoldBonus;
    elite.scoreReward = Math.round(elite.scoreReward * 1.9);
    const list: BattleEnemy[] = [elite];
    if (roamingElite.escortArchetype) {
      list.unshift(spawnEnemyInstance(roamingElite.escortArchetype, 'e-esc'));
    }
    return list;
  }
  if (secretBossId) {
    const sb = SECRET_BOSSES[secretBossId];
    return [spawnEnemyInstance(sb.archetype, 'e-0')];
  }
  if (questHuntId === 'quest_frost_stalker') {
    return [
      spawnEnemyInstance('frost_wolf', 'e-0'),
      spawnEnemyInstance('frost_stalker', 'e-1'),
    ];
  }
  if (isMiniBoss && dungeonId) {
    const d = DUNGEONS[dungeonId];
    const leadArch = customMiniBoss?.archetype ?? d.miniBossArchetype;
    const lead = spawnEnemyInstance(leadArch, 'e-0');
    lead.name = customMiniBoss?.name ?? d.miniBossName;
    if (customMiniBoss?.primaryColor) {
      lead.primaryColor = customMiniBoss.primaryColor;
    }
    if (customMiniBoss?.accentColor) {
      lead.accentColor = customMiniBoss.accentColor;
    }
    lead.isBoss = true;
    const hpBoost = customMiniBoss?.isVaultGuardian ? 2.25 : 2.1;
    lead.maxHp = Math.round(lead.maxHp * hpBoost);
    lead.hp = lead.maxHp;
    lead.atk = Math.round(lead.atk * 1.24);
    lead.def = Math.round(lead.def * 1.18);
    lead.goldReward = Math.round(
      lead.goldReward * (customMiniBoss?.isVaultGuardian ? 2.15 : 1.9),
    );
    lead.xpReward = Math.round(
      lead.xpReward * (customMiniBoss?.isVaultGuardian ? 1.75 : 1.65),
    );
    lead.scoreReward = Math.round(lead.scoreReward * 2.6);
    lead.maxShields = d.region + 3;
    lead.shields = lead.maxShields;
    lead.scale = Math.max(lead.scale, 1.35);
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
      spawnEnemyInstance('crypt_acolyte', 'e-0'),
      spawnEnemyInstance('warlord_boss', 'e-1'),
    ];
  }
  if (bossRegion === 3) {
    return [spawnEnemyInstance('wyvern_boss', 'e-0')];
  }
  if (bossRegion === 4) {
    return [
      spawnEnemyInstance('ooze_black', 'e-0'),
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
      en.maxHp = Math.round(en.maxHp * 1.14);
      en.hp = en.maxHp;
      en.goldReward = Math.round(en.goldReward * 1.1);
      en.xpReward = Math.round(en.xpReward * 1.08);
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
    1: [
      'slime',
      'wolf',
      'goblin',
      'briar_wyrm',
      'plague_rat',
      'venom_scorpion',
      'moss_spider',
    ],
    2: [
      'skeleton',
      'golem',
      'boneworm_green',
      'crypt_rat',
      'shadow_wolf',
      'mire_ooze',
      'mire_wraith',
      'crypt_acolyte',
      'cerberus_green',
    ],
    3: [
      'drake',
      'cinder_wyrm',
      'boneworm_black',
      'cinder_rat',
      'obsidian_scorpion',
      'cinder_spider',
      'cinder_slime',
      'magma_ooze',
      'cinder_wraith',
      'cerberus_red',
    ],
    4: [
      'boneworm_white',
      'void_scorpion',
      'void_spider',
      'cerberus_black',
      'ooze_black',
      'void_wraith',
    ],
  };
  const pool =
    biome === 'frostpeak'
      ? ([
          'frost_wyrm',
          'boneworm_blue',
          'frost_spider',
          'frost_wolf',
          'frost_slime',
          'frost_wraith',
          'cerberus_white',
        ] as EnemyArchetype[])
      : biome === 'atoll'
        ? ([
            'boneworm_blue',
            'mire_ooze',
            'ooze_black',
            'void_wraith',
            'kraken_spawn',
            'sea_serpent',
          ] as EnemyArchetype[])
        : pools[region];
  const count = randomInt(2, 3);
  const letters = ['A', 'B', 'C'];
  return Array.from({length: count}, (_, i) => {
    let pick = pool[randomInt(0, pool.length - 1)];
    // Cap elite spawns to at most 1 per pack so fights stay well-paced and visually clean
    if (i > 0 && ENEMY_TEMPLATES[pick]?.isElite) {
      const nonElites = pool.filter((id) => !ENEMY_TEMPLATES[id]?.isElite);
      if (nonElites.length > 0) {
        pick = nonElites[randomInt(0, nonElites.length - 1)];
      }
    }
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
  const [mobileSkillsOpen, setMobileSkillsOpen] = useState(false);
  const [mobileStashOpen, setMobileStashOpen] = useState(false);
  const [battleSpeed, setBattleSpeed] = useState<1 | 2>(1);
  const [autoBattle, setAutoBattle] = useState(false);
  const [focusedBattleCmd, setFocusedBattleCmd] = useState<
    'attack' | 'skill' | 'item' | 'defend' | 'flee'
  >('attack');
  const [inspectedSkillId, setInspectedSkillId] = useState<string | null>(null);
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [focusedTargetIdx, setFocusedTargetIdx] = useState<number>(0);
  const [hoveredBattleEnemyIdx, setHoveredBattleEnemyIdx] = useState<
    number | null
  >(null);
  const [focusedStartKey, setFocusedStartKey] = useState<
    'continue' | 'quick' | 'custom' | 'savecode' | 'controls'
  >(() => (readSaveSync().data ? 'continue' : 'quick'));
  const [mainMenuView, setMainMenuView] = useState<
    'main' | 'save_load' | 'system'
  >('main');
  const [focusedMainMenuKey, setFocusedMainMenuKey] = useState<string>('resume');
  const [armoryTab, setArmoryTab] = useState<'buy' | 'supplies' | 'sell'>('buy');
  const [apothecaryQty, setApothecaryQty] = useState<1 | 5>(1);
  const [bountyBoardTab, setBountyBoardTab] = useState<BountyTier>(1);
  const [pinnedBountyId, setPinnedBountyId] = useState<string | null>(
    GUILD_BOUNTIES[0]?.id ?? null,
  );
  const [showBountyTracker, setShowBountyTracker] = useState(true);
  const [starterChecklist, setStarterChecklist] = useState<{
    armory: boolean;
    bounty: boolean;
    westGate: boolean;
  }>({armory: false, bounty: false, westGate: false});
  const [starterChecklistTransitioned, setStarterChecklistTransitioned] =
    useState(false);
  const [tutorialTips, setTutorialTips] = useState<TutorialTipsState>({
    enabled: true,
    seenBattleBreak: false,
    seenDungeonEntry: false,
    seenLowHpHeal: false,
  });
  const [activeTipCallout, setActiveTipCallout] = useState<{
    id: 'battle_break' | 'dungeon_entry' | 'low_hp_heal';
    title: string;
    message: string;
    weaknessPreview?: ElementType;
  } | null>(null);
  const tipCalloutTimerRef = useRef<number | null>(null);
  const [selectedBestiaryId, setSelectedBestiaryId] =
    useState<EnemyArchetype | null>(null);
  const [bestiaryFilter, setBestiaryFilter] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [stashCategoryFilter, setStashCategoryFilter] =
    useState<GearCategoryFilter>('all');
  const [shopCategoryFilter, setShopCategoryFilter] =
    useState<GearCategoryFilter>('all');
  const [loadoutPresets, setLoadoutPresets] = useState<
    Record<string, Array<GearLoadoutPreset | null>>
  >({});
  const loadoutPresetsRef = useRef(loadoutPresets);
  loadoutPresetsRef.current = loadoutPresets;
  const [uiSettings, setUiSettings] = useState<UiAccessibilitySettings>(() =>
    readUiSettingsLocal(),
  );
  const uiSettingsRef = useRef(uiSettings);
  uiSettingsRef.current = uiSettings;
  const [irisWipe, setIrisWipe] = useState<{id: number; tint: string} | null>(
    null,
  );
  const irisWipeTimerRef = useRef<number | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState<number>(0.75);
  const sfxMutedRef = useRef(sfxMuted);
  sfxMutedRef.current = sfxMuted;
  const masterVolumeRef = useRef(masterVolume);
  masterVolumeRef.current = masterVolume;
  const playTick = useCallback(() => {
    playUiCursorTick(masterVolumeRef.current, sfxMutedRef.current);
  }, []);
  const triggerIrisWipe = useCallback((tint = '#060a1f') => {
    if (irisWipeTimerRef.current) {
      window.clearTimeout(irisWipeTimerRef.current);
    }
    setIrisWipe({id: ++flashIdRef.current, tint});
    irisWipeTimerRef.current = window.setTimeout(() => {
      setIrisWipe(null);
      irisWipeTimerRef.current = null;
    }, 390);
  }, []);
  const [wellRestedBattles, setWellRestedBattles] = useState<number>(0);
  const wellRestedBattlesRef = useRef<number>(wellRestedBattles);
  wellRestedBattlesRef.current = wellRestedBattles;
  const leaderLowHpRef = useRef<boolean>(false);
  const handleFootstep = useCallback(
    (surface: FootstepSurface, sprinting: boolean) => {
      playSurfaceFootstep(
        surface,
        sprinting,
        masterVolumeRef.current,
        sfxMutedRef.current,
      );
    },
    [],
  );
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const [sprintToggle, setSprintToggle] = useState(false);
  const sprintToggleRef = useRef(sprintToggle);
  sprintToggleRef.current = sprintToggle;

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
  const [currentDungeonRoom, setCurrentDungeonRoom] =
    useState<DungeonRoomDef | null>(null);
  const bossRoomAutoSavedRef = useRef<boolean>(false);
  const [overworldReturnPos, setOverworldReturnPos] = useState<
    [number, number] | null
  >(null);
  const [unlockedDungeonDoors, setUnlockedDungeonDoors] = useState<string[]>(
    [],
  );
  const [activatedDungeonSwitches, setActivatedDungeonSwitches] = useState<
    string[]
  >([]);
  const [solvedDungeonVaults, setSolvedDungeonVaults] = useState<string[]>([]);
  const [puzzleResetPulse, setPuzzleResetPulse] = useState<{
    dungeonId: DungeonId;
    timestamp: number;
  } | null>(null);
  const [openedSecretWalls, setOpenedSecretWalls] = useState<string[]>([]);
  const [usedDungeonSprings, setUsedDungeonSprings] = useState<string[]>([]);
  const [defeatedMiniBosses, setDefeatedMiniBosses] = useState<string[]>([]);
  const [claimedShrines, setClaimedShrines] = useState<string[]>([]);
  const [sideQuests, setSideQuests] =
    useState<Record<SideQuestId, number>>(DEFAULT_SIDE_QUESTS);
  const [inspectedMonoliths, setInspectedMonoliths] = useState<string[]>([]);
  const [discoveredCombos, setDiscoveredCombos] = useState<ComboId[]>([]);
  const discoveredCombosRef = useRef<ComboId[]>(discoveredCombos);
  discoveredCombosRef.current = discoveredCombos;
  const [bossRushRecord, setBossRushRecord] = useState<BossRushRecord>({
    ...DEFAULT_BOSS_RUSH_RECORD,
  });
  const bossRushRecordRef = useRef<BossRushRecord>(bossRushRecord);
  bossRushRecordRef.current = bossRushRecord;
  const [bossRushRun, setBossRushRun] = useState<BossRushRunState | null>(null);
  const bossRushRunRef = useRef<BossRushRunState | null>(bossRushRun);
  bossRushRunRef.current = bossRushRun;
  const preArenaSnapshotRef = useRef<{
    party: HeroMember[];
    inventory: Record<string, number>;
  } | null>(null);
  const [defeatedSecretBosses, setDefeatedSecretBosses] = useState<
    SecretBossId[]
  >([]);
  const [revealedMapSecrets, setRevealedMapSecrets] = useState<string[]>([]);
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
    Record<string, {seen: number; defeated: number; phase2Seen?: boolean}>
  >({});
  const [bountyProgress, setBountyProgress] = useState<BountyProgress>(() =>
    normalizeBountyProgress(null),
  );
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
  const playtimeSecRef = useRef<number>(playtimeSec);
  playtimeSecRef.current = playtimeSec;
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
    readSaveSync().data,
  );
  const savedGameRef = useRef<LocalSaveData | null>(savedGame);
  savedGameRef.current = savedGame;
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(
    null,
  );
  const [saveCodeModal, setSaveCodeModal] = useState<{
    tab: 'export' | 'import';
    exportText: string;
    importText: string;
    statusMsg: string | null;
    statusError: boolean;
  } | null>(null);
  const exportCodeRef = useRef<HTMLTextAreaElement>(null);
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
  const [dungeonGateFocus, setDungeonGateFocus] =
    useState<DungeonGateFocusEvent | null>(null);
  const [gateUnlockBanner, setGateUnlockBanner] = useState<{
    id: number;
    title: string;
    subtitle: string;
    style: 'vine' | 'iron' | 'boss' | 'vault';
  } | null>(null);
  const gateFocusIdRef = useRef(1);
  const gateFocusTimerRef = useRef<number | null>(null);
  const gateBannerTimerRef = useRef<number | null>(null);
  const [heavyFlash, setHeavyFlash] = useState<{
    color: string;
    ultimate?: boolean;
    id: number;
  } | null>(null);
  const [ultimateCutIn, setUltimateCutIn] = useState<{
    id: number;
    hero: HeroMember;
    skillName: string;
    skillId: string;
    element?: ElementType;
    accentColor: string;
    durationMs: number;
  } | null>(null);
  const [comboCallout, setComboCallout] = useState<{
    id: number;
    name: string;
    detail: string;
    accentColor: string;
    actorName: string;
  } | null>(null);
  const [phase2Callout, setPhase2Callout] = useState<{
    id: number;
    bossName: string;
    phase2Title: string;
    ultimateName: string;
    maxShields: number;
    weaknesses: ElementType[];
    accentColor: string;
    bannerText: string;
  } | null>(null);
  const flashIdRef = useRef(1);
  const [sceneSpawn, setSceneSpawn] = useState<SceneSpawn>({
    sceneKey: 'overworld',
    x: 0,
    z: 9.5,
    rotY: 0,
  });
  const [teleportRequest, setTeleportRequest] = useState<TeleportRequest>({
    token: 0,
    x: 0,
    z: 9.5,
  });
  const [dangerResetRequest, setDangerResetRequest] =
    useState<DangerResetRequest>({
      token: 0,
      graceSec: 0,
    });
  const preBattleInventoryRef = useRef<Record<string, number> | null>(null);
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
  const interactBlockedUntilRef = useRef<number>(0);
  const battleInputLockUntilRef = useRef<number>(0);
  const vfxIdRef = useRef(1);

  const isAnyOverlayModalOpen =
    isGameMenuOpen ||
    isHowToPlayOpen ||
    isPartyMenuOpen ||
    isMapOpen ||
    Boolean(confirmDialog) ||
    Boolean(saveCodeModal);
  const isExploreInputBlocked =
    gameState.status !== 'PLAYING' ||
    mode !== 'EXPLORE' ||
    isAnyOverlayModalOpen;

  const clearAllGameplayInputs = useCallback((blockInteractMs = 0) => {
    clearAllInputs(sharedInputRef.current);
    clearTouchState(touchRef);
    if (blockInteractMs > 0) {
      interactBlockedUntilRef.current = Math.max(
        interactBlockedUntilRef.current,
        performance.now() + blockInteractMs,
      );
    }
  }, []);

  const setBattleWithTransitionLock = useCallback(
    (nextBattle: BattleState, lockMs = 160) => {
      battleInputLockUntilRef.current = Math.max(
        battleInputLockUntilRef.current,
        performance.now() + lockMs,
      );
      setBattle(nextBattle);
    },
    [],
  );

  useTouchReset(
    touchRef,
    `${gameState.status}:${mode}:${activeDungeon ?? 'ow'}`,
    showTouchControls,
    isExploreInputBlocked,
  );

  // Immediately clear held movement keys & thumbstick vectors on modal open,
  // mode/battle transitions, and returning to EXPLORE (with brief background-interact guard).
  // Deliberately preserves the user's explicit Run/Sprint toggle across battles & menus.
  useEffect(() => {
    clearAllGameplayInputs(isExploreInputBlocked ? 0 : 220);
  }, [isExploreInputBlocked, mode, activeDungeon, clearAllGameplayInputs]);

  // Immediately clear held movement keys & thumbstick vectors on blur/visibilitychange
  useEffect(() => {
    const onWindowBlur = () => {
      clearAllGameplayInputs(120);
    };
    const onVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        clearAllGameplayInputs(120);
      }
    };
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pagehide', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pagehide', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearAllGameplayInputs]);
  const regionBannerIdRef = useRef(1);
  const enemyTurnTimerRef = useRef<number | null>(null);
  const resolvingTimerRef = useRef<number | null>(null);
  const resolvingWatchdogRef = useRef<number | null>(null);
  const resolvingSeqRef = useRef(1);
  const battleSpeedRef = useRef<1 | 2>(battleSpeed);
  battleSpeedRef.current = battleSpeed;
  const toastTimerRef = useRef<number | null>(null);
  const saveIndicatorTimerRef = useRef<number | null>(null);
  const regionBannerTimerRef = useRef<number | null>(null);
  const heavyFlashTimerRef = useRef<number | null>(null);
  const delayedFlashTimerRef = useRef<number | null>(null);
  const cutInTimerRef = useRef<number | null>(null);
  const comboCalloutTimerRef = useRef<number | null>(null);
  const phase2CalloutTimerRef = useRef<number | null>(null);

  const clearBattleTimers = useCallback(() => {
    if (enemyTurnTimerRef.current !== null) {
      window.clearTimeout(enemyTurnTimerRef.current);
      enemyTurnTimerRef.current = null;
    }
    if (resolvingTimerRef.current !== null) {
      window.clearTimeout(resolvingTimerRef.current);
      resolvingTimerRef.current = null;
    }
    if (resolvingWatchdogRef.current !== null) {
      window.clearInterval(resolvingWatchdogRef.current);
      resolvingWatchdogRef.current = null;
    }
  }, []);

  const clearTransientBattleOverlays = useCallback(() => {
    if (cutInTimerRef.current !== null) {
      window.clearTimeout(cutInTimerRef.current);
      cutInTimerRef.current = null;
    }
    if (heavyFlashTimerRef.current !== null) {
      window.clearTimeout(heavyFlashTimerRef.current);
      heavyFlashTimerRef.current = null;
    }
    if (delayedFlashTimerRef.current !== null) {
      window.clearTimeout(delayedFlashTimerRef.current);
      delayedFlashTimerRef.current = null;
    }
    setUltimateCutIn(null);
    setHeavyFlash(null);
  }, []);

  const enterResolvingPhase = useCallback(
    (
      nextState: Omit<
        BattleState,
        'phase' | 'resolvingId' | 'resolvingStartedAt'
      >,
    ) => {
      const resolvingId = ++resolvingSeqRef.current;
      const resolvingStartedAt = performance.now();
      setBattle({
        ...nextState,
        phase: 'RESOLVING',
        resolvingId,
        resolvingStartedAt,
      });
    },
    [],
  );

  const clearComboCallout = useCallback(() => {
    if (comboCalloutTimerRef.current) {
      window.clearTimeout(comboCalloutTimerRef.current);
      comboCalloutTimerRef.current = null;
    }
    setComboCallout(null);
  }, []);

  const clearPhase2Callout = useCallback(() => {
    if (phase2CalloutTimerRef.current) {
      window.clearTimeout(phase2CalloutTimerRef.current);
      phase2CalloutTimerRef.current = null;
    }
    setPhase2Callout(null);
  }, []);

  const triggerPhase2Callout = useCallback(
    (bossName: string, spec: BossPhase2Spec) => {
      if (phase2CalloutTimerRef.current) {
        window.clearTimeout(phase2CalloutTimerRef.current);
        phase2CalloutTimerRef.current = null;
      }
      setPhase2Callout({
        id: ++flashIdRef.current,
        bossName,
        phase2Title: spec.phase2Title,
        ultimateName: spec.ultimateName,
        maxShields: spec.maxShields,
        weaknesses: [...spec.weaknesses],
        accentColor: spec.auraColor,
        bannerText: spec.bannerText,
      });
      phase2CalloutTimerRef.current = window.setTimeout(() => {
        setPhase2Callout(null);
        phase2CalloutTimerRef.current = null;
      }, battleSpeed === 2 ? 2300 : 3400);
    },
    [battleSpeed],
  );

  const triggerComboCallout = useCallback(
    (combo: ComboDef, detail: string, actorName: string, delayMs = 0) => {
      if (comboCalloutTimerRef.current) {
        window.clearTimeout(comboCalloutTimerRef.current);
        comboCalloutTimerRef.current = null;
      }
      const show = () => {
        setComboCallout({
          id: ++flashIdRef.current,
          name: combo.name,
          detail,
          accentColor: combo.accentColor,
          actorName,
        });
        comboCalloutTimerRef.current = window.setTimeout(() => {
          setComboCallout(null);
          comboCalloutTimerRef.current = null;
        }, battleSpeed === 2 ? 1150 : 1750);
      };
      if (delayMs > 0) {
        comboCalloutTimerRef.current = window.setTimeout(show, delayMs);
      } else {
        show();
      }
    },
    [battleSpeed],
  );

  const dismissTipCallout = useCallback(() => {
    if (tipCalloutTimerRef.current) {
      window.clearTimeout(tipCalloutTimerRef.current);
      tipCalloutTimerRef.current = null;
    }
    setActiveTipCallout(null);
  }, []);

  const showTipCallout = useCallback(
    (
      callout: {
        id: 'battle_break' | 'dungeon_entry' | 'low_hp_heal';
        title: string;
        message: string;
        weaknessPreview?: ElementType;
      },
      autoHideMs?: number,
    ) => {
      if (tipCalloutTimerRef.current) {
        window.clearTimeout(tipCalloutTimerRef.current);
        tipCalloutTimerRef.current = null;
      }
      setActiveTipCallout(callout);
      if (autoHideMs && autoHideMs > 0) {
        tipCalloutTimerRef.current = window.setTimeout(() => {
          setActiveTipCallout((cur) => (cur?.id === callout.id ? null : cur));
          tipCalloutTimerRef.current = null;
        }, autoHideMs);
      }
    },
    [],
  );

  const clearDungeonGateFeedback = useCallback(() => {
    if (gateFocusTimerRef.current) {
      window.clearTimeout(gateFocusTimerRef.current);
      gateFocusTimerRef.current = null;
    }
    if (gateBannerTimerRef.current) {
      window.clearTimeout(gateBannerTimerRef.current);
      gateBannerTimerRef.current = null;
    }
    setDungeonGateFocus(null);
    setGateUnlockBanner(null);
  }, []);

  const triggerDangerGrace = useCallback((graceSec: number) => {
    setDangerPct(0);
    setDangerResetRequest((prev) => ({
      token: prev.token + 1,
      graceSec,
    }));
  }, []);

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

  const revealMapSecrets = useCallback((ids: readonly string[]) => {
    if (ids.length === 0) return;
    setRevealedMapSecrets((prev) => {
      let changed = false;
      const next = [...prev];
      for (const id of ids) {
        if (!next.includes(id)) {
          next.push(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const handleRegionChange = useCallback(
    (nextRegion: WorldRegionId) => {
      if (
        nextRegion === 'wilds' ||
        nextRegion === 'briargate' ||
        nextRegion === 'mossback_hollow'
      ) {
        setStarterChecklist((prev) =>
          prev.westGate ? prev : {...prev, westGate: true},
        );
      }
      if (nextRegion === 'frostpeak_isle') {
        revealMapSecrets(['frostpeak_isle', 'secret_boss_frost']);
      } else if (nextRegion === 'sunken_atoll') {
        revealMapSecrets(['sunken_atoll', 'secret_boss_atoll']);
      } else if (nextRegion === 'skypass_shrine') {
        revealMapSecrets(['skycrest_shrine']);
      } else if (
        nextRegion === 'pirate_cove' ||
        nextRegion === 'lighthouse_isle' ||
        nextRegion === 'corsair_shoal'
      ) {
        revealMapSecrets(['archipelago_revealed']);
      }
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
              : nextRegion === 'ocean' ||
                  nextRegion === 'frostpeak_isle' ||
                  nextRegion === 'pirate_cove' ||
                  nextRegion === 'lighthouse_isle' ||
                  nextRegion === 'sunken_lighthouse'
                ? '#0284c7'
                : nextRegion === 'sunken_atoll'
                  ? '#0d9488'
                  : nextRegion === 'skypass_shrine' ||
                      nextRegion === 'sunscorched_wastes' ||
                      nextRegion === 'corsair_shoal'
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
    },
    [revealMapSecrets],
  );

  const triggerHeavyImpactFlash = useCallback(
    (color: string, ultimate = false, delayMs = 0) => {
      const fire = () => {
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
      };
      if (delayedFlashTimerRef.current) {
        window.clearTimeout(delayedFlashTimerRef.current);
        delayedFlashTimerRef.current = null;
      }
      if (delayMs > 0) {
        delayedFlashTimerRef.current = window.setTimeout(() => {
          delayedFlashTimerRef.current = null;
          fire();
        }, delayMs);
      } else {
        fire();
      }
    },
    [],
  );

  const triggerUltimateCutIn = useCallback(
    (
      hero: HeroMember,
      skill: SkillDef,
      durationMs: number,
      vfxId: number,
    ) => {
      setUltimateCutIn({
        id: vfxId,
        hero,
        skillName: skill.name,
        skillId: skill.id,
        element: skill.element,
        accentColor: skill.vfxColor,
        durationMs,
      });
      if (cutInTimerRef.current) {
        window.clearTimeout(cutInTimerRef.current);
      }
      cutInTimerRef.current = window.setTimeout(() => {
        setUltimateCutIn(null);
        cutInTimerRef.current = null;
      }, durationMs + 60);
    },
    [],
  );

  useEffect(() => {
    return () => {
      clearBattleTimers();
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
      if (delayedFlashTimerRef.current) {
        window.clearTimeout(delayedFlashTimerRef.current);
      }
      if (cutInTimerRef.current) {
        window.clearTimeout(cutInTimerRef.current);
      }
      if (gateFocusTimerRef.current) {
        window.clearTimeout(gateFocusTimerRef.current);
      }
      if (gateBannerTimerRef.current) {
        window.clearTimeout(gateBannerTimerRef.current);
      }
      if (tipCalloutTimerRef.current) {
        window.clearTimeout(tipCalloutTimerRef.current);
      }
      if (comboCalloutTimerRef.current) {
        window.clearTimeout(comboCalloutTimerRef.current);
      }
      if (phase2CalloutTimerRef.current) {
        window.clearTimeout(phase2CalloutTimerRef.current);
      }
      if (irisWipeTimerRef.current) {
        window.clearTimeout(irisWipeTimerRef.current);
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

  // Sync master volume & SFX mute state reactively to SFX engine
  useEffect(() => {
    gameAudio.setVolume(masterVolume * 0.85);
  }, [masterVolume]);

  useEffect(() => {
    gameAudio.setMuted(sfxMuted);
  }, [sfxMuted]);

  const isAllAudioMuted = sfxMuted && musicMuted;

  const toggleMusicMute = useCallback(() => {
    setMusicMuted((prev) => !prev);
    if (!sfxMuted) {
      gameAudio.playMenuNav();
    }
  }, [sfxMuted]);

  const toggleSfxMute = useCallback(() => {
    const nextMuted = !sfxMuted;
    setSfxMuted(nextMuted);
    gameAudio.setMuted(nextMuted);
    if (!nextMuted) {
      gameAudio.playMenuNav();
    }
  }, [sfxMuted]);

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
    if (!sfxMuted || (sfxMuted && musicMuted)) {
      gameAudio.playMenuNav();
    }
  }, [masterVolume, sfxMuted, musicMuted]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
      // Wait 160ms so the Battle/Boss loop finishes its immediate fade-out before the Victory fanfare
      const id = window.setTimeout(() => {
        gameAudio.playVictoryFanfare();
      }, 160);
      return () => window.clearTimeout(id);
    }
    if (gameState.status === 'GAME_OVER') {
      // Wait 150ms so the Battle/Boss loop finishes fading out cleanly before the Game Over motif
      const id = window.setTimeout(() => {
        gameAudio.playDefeatMotif();
      }, 150);
      return () => window.clearTimeout(id);
    }
    return undefined;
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

      // ESC = Strictly closes the single topmost UI layer in exact visual z-order
      // (Editable Input -> Confirm -> Save Code -> Controls -> Pause Menu -> Map -> Stats/Ledger ->
      //  Battle Target Selector -> Battle Sub-Menu -> Battle-End Overlay -> Shop/Dialogue -> Open Pause Menu)
      // without ever triggering background interactions or cascading on key-repeat.
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;

        if (inInput && target instanceof HTMLElement) {
          const isReadOnlyField =
            (target instanceof HTMLTextAreaElement ||
              target instanceof HTMLInputElement) &&
            target.readOnly;
          target.blur();
          if (!isReadOnlyField) {
            // Keep focus inside the current modal rather than dropping to document.body
            const modalHost = target.closest<HTMLElement>(
              '[data-overlay-container]',
            );
            const fallbackBtn = modalHost?.querySelector<HTMLElement>(
              'button:not([disabled])',
            );
            fallbackBtn?.focus();
            return;
          }
        }
        if (confirmDialog) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(200);
          setConfirmDialog(null);
          return;
        }
        if (saveCodeModal) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(200);
          setSaveCodeModal(null);
          return;
        }
        if (isHowToPlayOpen) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(200);
          setIsHowToPlayOpen(false);
          return;
        }
        if (isGameMenuOpen) {
          gameAudio.playMenuNav();
          if (mainMenuView !== 'main') {
            setMainMenuView('main');
            setFocusedMainMenuKey(
              mainMenuView === 'save_load' ? 'save_load' : 'system',
            );
            return;
          }
          clearAllGameplayInputs(240);
          setIsGameMenuOpen(false);
          return;
        }
        if (isMapOpen) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(240);
          setIsMapOpen(false);
          return;
        }
        if (isPartyMenuOpen) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(240);
          setIsPartyMenuOpen(false);
          return;
        }
        if (
          gameStateRef.current.status === 'PLAYING' &&
          mode === 'BATTLE' &&
          battleRef.current
        ) {
          const curB = battleRef.current;
          if (curB.phase === 'SELECT_TARGET') {
            gameAudio.playMenuNav();
            clearAllGameplayInputs(160);
            const backPhase =
              curB.pendingAction?.type === 'skill'
                ? 'SELECT_SKILL'
                : curB.pendingAction?.type === 'item'
                  ? 'SELECT_ITEM'
                  : 'PLAYER_MENU';
            setBattleWithTransitionLock({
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
            clearAllGameplayInputs(160);
            setBattleWithTransitionLock({
              ...curB,
              phase: 'PLAYER_MENU',
              pendingAction: null,
            });
            return;
          }
          if (curB.phase === 'VICTORY_BANNER') {
            gameAudio.playConfirmSelect();
            triggerIrisWipe('#060a1f');
            clearAllGameplayInputs(260);
            triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleWin);
            setBattle(null);
            setMode('EXPLORE');
            return;
          }
        }
        if (
          gameStateRef.current.status === 'PLAYING' &&
          (mode === 'DIALOGUE' ||
            mode === 'SHOP_ARMORY' ||
            mode === 'SHOP_APOTHECARY' ||
            mode === 'INN' ||
            mode === 'GUILD_MASTER' ||
            mode === 'GUILD_ARENA' ||
            mode === 'BOUNTY_BOARD')
        ) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(260);
          setDialogueState(null);
          if (mode === 'GUILD_ARENA' && bossRushRunRef.current?.phase !== 'fighting') {
            if (preArenaSnapshotRef.current) {
              setParty(preArenaSnapshotRef.current.party);
              setInventory(preArenaSnapshotRef.current.inventory);
              preArenaSnapshotRef.current = null;
            }
            setBossRushRun(null);
          }
          setMode('EXPLORE');
          return;
        }
        if (gameStateRef.current.status === 'START') {
          exitChat({}).catch(() => {});
          return;
        }
        if (gameStateRef.current.status === 'PLAYING') {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(200);
          setMainMenuView('main');
          setFocusedMainMenuKey('resume');
          setMapPosSnapshot({...playerPosRef.current});
          setIsGameMenuOpen(true);
        }
        return;
      }

      if (inInput || confirmDialog || saveCodeModal) return;

      // Space / Enter in Dialogue advances page or closes dialogue cleanly (no key-repeat bleed)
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
        e.stopPropagation();
        if (e.repeat) return;
        gameAudio.playMenuNav();
        if (dialogueState.page + 1 < dialogueState.lines.length) {
          setDialogueState({
            ...dialogueState,
            page: dialogueState.page + 1,
          });
        } else {
          clearAllGameplayInputs(260);
          setDialogueState(null);
          setMode('EXPLORE');
        }
        return;
      }

      // 1-4 hotkeys to switch heroes inside Guild Ledger or Party Creator (never during battle UI)
      if (
        gameStateRef.current.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        !e.repeat &&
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
        mode === 'PARTY_CREATE' ||
        e.repeat
      ) {
        return;
      }

      const k = e.key.toLowerCase();

      // H = How to Play / Controls
      if (k === 'h') {
        e.preventDefault();
        gameAudio.playMenuNav();
        clearAllGameplayInputs(240);
        setIsHowToPlayOpen((prev) => !prev);
        return;
      }

      if (isHowToPlayOpen) return;

      // Never trigger exploration menu shortcuts (C/Q/L/B/M/R) while inside shops/bounty/dialogue modals
      if (
        mode === 'BOUNTY_BOARD' ||
        mode === 'SHOP_ARMORY' ||
        mode === 'SHOP_APOTHECARY' ||
        mode === 'INN' ||
        mode === 'GUILD_MASTER' ||
        mode === 'GUILD_ARENA' ||
        mode === 'DIALOGUE'
      ) {
        return;
      }

      // Tab during unobstructed exploration opens the Two-Column Split Inspector
      // (while inside any open modal, Tab / Shift+Tab stays strictly trapped by MenuOverlay)
      if (
        (e.key === 'Tab' || e.code === 'Tab') &&
        mode === 'EXPLORE' &&
        !isGameMenuOpen &&
        !isPartyMenuOpen &&
        !isMapOpen
      ) {
        e.preventDefault();
        gameAudio.playMenuNav();
        clearAllGameplayInputs(200);
        setPartyModalTab('character');
        setIsPartyMenuOpen(true);
        return;
      }

      // C or I = Guild Inspector: Party Overview & Selected Hero Inspector
      if (k === 'c' || k === 'i') {
        e.preventDefault();
        gameAudio.playMenuNav();
        clearAllGameplayInputs(200);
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
        clearAllGameplayInputs(200);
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
        clearAllGameplayInputs(200);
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
        clearAllGameplayInputs(200);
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
        clearAllGameplayInputs(200);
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
    saveCodeModal,
    isHowToPlayOpen,
    isPartyMenuOpen,
    partyModalTab,
    isMapOpen,
    isGameMenuOpen,
    mainMenuView,
    mode,
    dialogueState,
    exitChat,
    clearAllGameplayInputs,
    triggerDangerGrace,
    triggerIrisWipe,
    setBattleWithTransitionLock,
  ]);

  // Track Total Playtime & Active Boss Rush Timer cleanly while playing (pauses during menus/title/victory)
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      Boolean(confirmDialog) ||
      Boolean(saveCodeModal)
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setPlaytimeSec((s) => s + 1);
      setBossRushRun((prev) =>
        prev && prev.active && prev.phase === 'fighting'
          ? {...prev, elapsedSec: prev.elapsedSec + 1}
          : prev,
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    gameState.status,
    isGameMenuOpen,
    isHowToPlayOpen,
    confirmDialog,
    saveCodeModal,
  ]);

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
        'Welcome to Alderbrook, Guild of Four!\nFirst, gear up at Torin’s Armory (NW), stock potions at the Apothecary (NE), and check the Guild Bounty Board.',
        'When your party is ready, march out the West Gate into the Verdant Wilds toward your first shrine: Mossback Hollow.\nProve your valor across the frontiers—Class Promotion and the shadowed Dark Citadel await beyond...',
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
      clearBattleTimers();
      clearTransientBattleOverlays();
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
      setApothecaryQty(1);
      setParty(createDefaultParty(clampedLevel));
      setGold(getConfig('startingGold') + (clampedLevel - 1) * 90);
      setInventory({potion: 3, elixir: 2, feather: 1, fire_bomb: 1});
      setGearStash({});
      setOpenedChests([]);
      setUsedCampfires([]);
      setDiscoveredCampfires([]);
      setDiscoveredTowns(['alderbrook']);
      setActiveDungeon(null);
      setCurrentDungeonRoom(null);
      bossRoomAutoSavedRef.current = false;
      setOverworldReturnPos(null);
      setUnlockedDungeonDoors([]);
      setActivatedDungeonSwitches([]);
      setSolvedDungeonVaults([]);
      setPuzzleResetPulse(null);
      setOpenedSecretWalls([]);
      setUsedDungeonSprings([]);
      setDefeatedMiniBosses([]);
      setClaimedShrines([]);
      setSideQuests({...DEFAULT_SIDE_QUESTS});
      setInspectedMonoliths([]);
      setDiscoveredCombos([]);
      setBossRushRecord({...DEFAULT_BOSS_RUSH_RECORD});
      setBossRushRun(null);
      preArenaSnapshotRef.current = null;
      setDefeatedSecretBosses([]);
      setRevealedMapSecrets([]);
      setActiveVehicle('none');
      setShipPos(DEFAULT_SHIP_POS);
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      setBestiary({});
      setSelectedBestiaryId(null);
      setStashCategoryFilter('all');
      setShopCategoryFilter('all');
      setLoadoutPresets({});
      setBountyProgress(normalizeBountyProgress(null));
      setBountyBoardTab(1);
      setPinnedBountyId(GUILD_BOUNTIES[0]?.id ?? null);
      setShowBountyTracker(true);
      setStarterChecklist({
        armory: false,
        bounty: false,
        westGate: false,
      });
      setStarterChecklistTransitioned(clampedLevel > 1);
      setTutorialTips((prev) => ({
        enabled: prev.enabled,
        seenBattleBreak: false,
        seenDungeonEntry: false,
        seenLowHpHeal: false,
      }));
      dismissTipCallout();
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
      setWellRestedBattles(0);
      leaderLowHpRef.current = false;
      setVictoryCrowned(false);
      setRegion('town');
      setRegionBanner(null);
      clearDungeonGateFeedback();
      setSprintToggle(false);
      playerPosRef.current = {x: 0, z: 9.5, rotY: 0};
      setSceneSpawn({sceneKey: 'overworld', x: 0, z: 9.5, rotY: 0});
      setMapPosSnapshot({x: 0, z: 9.5, rotY: 0});
      preBattleInventoryRef.current = null;
      triggerDangerGrace(ENCOUNTER_GRACE_SEC.innReturn);
      setNearbyInteractable(null);
      setBattle(null);
      setUltimateCutIn(null);
      clearComboCallout();
      clearPhase2Callout();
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

  // Soft-lock-proof Game Over recovery: Return to Alderbrook Inn
  // Restores 100% HP/MP, keeps 100% of Gold, XP, levels, quests & gear, and restores pre-battle consumables
  const handleReviveAtInn = useCallback(() => {
    clearBattleTimers();
    clearTransientBattleOverlays();
    const revivedParty = partyRef.current.map((h) => ({
      ...h,
      hp: h.maxHp,
      mp: h.maxMp,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));

    // Restore any consumables expended during the lost battle without losing any items
    if (preBattleInventoryRef.current) {
      const preInv = preBattleInventoryRef.current;
      setInventory((cur) => {
        const merged: Record<string, number> = {...cur};
        for (const [itemId, preCount] of Object.entries(preInv)) {
          merged[itemId] = Math.max(merged[itemId] ?? 0, preCount);
        }
        return merged;
      });
      preBattleInventoryRef.current = null;
    }

    // Cleanly park any active vehicle (or any Airship parked on the Dark Citadel plateau)
    // back at its safe Alderbrook / Port Mire mooring so it is never stranded after Inn revival
    if (activeVehicle === 'ship') {
      setShipPos(DEFAULT_SHIP_POS);
      setActiveVehicle('none');
    }
    const revivingFromCitadel =
      region === 'citadel' ||
      inRect(
        playerPosRef.current.x,
        playerPosRef.current.z,
        CITADEL_MOUNTAIN_OUTER,
      ) ||
      inRect(airshipPos[0], airshipPos[1], CITADEL_MOUNTAIN_OUTER);
    if (activeVehicle === 'airship' || revivingFromCitadel) {
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setActiveVehicle('none');
    }

    const innCourtyard: PlayerMapPos = {x: 6.8, z: 13.0, rotY: 0};
    clearAllGameplayInputs(220);
    setParty(revivedParty);
    setUsedCampfires([]);
    setActiveDungeon(null);
    setCurrentDungeonRoom(null);
    bossRoomAutoSavedRef.current = false;
    setOverworldReturnPos(null);
    setVehicleStatus({canDockBeach: false, canLandGrass: false});
    setRegion('town');
    setRegionBanner(null);
    clearDungeonGateFeedback();
    dismissTipCallout();
    setBattle(null);
    setDialogueState(null);
    setNearbyInteractable(null);
    triggerDangerGrace(ENCOUNTER_GRACE_SEC.innReturn);
    setIsGameMenuOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    playerPosRef.current = innCourtyard;
    setSceneSpawn({
      sceneKey: 'overworld',
      x: innCourtyard.x,
      z: innCourtyard.z,
      rotY: innCourtyard.rotY,
    });
    setMapPosSnapshot(innCourtyard);
    setTeleportRequest((prev) => ({
      token: prev.token + 1,
      x: innCourtyard.x,
      z: innCourtyard.z,
    }));
    setMode('EXPLORE');
    setGameState((prev) => ({...prev, status: 'PLAYING'}));
    setGameKey((prev) => prev + 1);
    gameAudio.playInnSleepMelody();
    showToast(
      revivingFromCitadel
        ? 'Returned to Alderbrook Inn! Full HP & MP restored and Guild Airship recalled to Alderbrook North Gate.'
        : 'Returned to Alderbrook Inn! Full HP & MP restored — Gold, XP, gear & pre-battle items kept.',
    );
  }, [
    activeVehicle,
    region,
    airshipPos,
    clearAllGameplayInputs,
    clearDungeonGateFeedback,
    dismissTipCallout,
    triggerDangerGrace,
    showToast,
  ]);

  const handleResetSaveData = useCallback(() => {
    clearBattleTimers();
    clearTransientBattleOverlays();
    clearSaveMultiTier();
    setSavedGame(null);
    savedGameRef.current = null;
    setConfirmDialog(null);
    setSaveCodeModal(null);
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsPartyMenuOpen(false);
    setIsMapOpen(false);
    setActiveDungeon(null);
    setActiveVehicle('none');
    setWellRestedBattles(0);
    leaderLowHpRef.current = false;
    setRegion('town');
    setBattle(null);
    setDialogueState(null);
    setGameState((prev) => ({...prev, status: 'START', level: 1, score: 0}));
    gameAudio.playConfirmSelect();
    showToast('Save data cleared.');
  }, [clearBattleTimers, clearTransientBattleOverlays, showToast]);

  const requestStartNewAdventure = useCallback(
    (entryMode: 'EXPLORE' | 'PARTY_CREATE') => {
      const existing = readSaveSync().data ?? savedGameRef.current;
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
        detail: `Existing Save: ${existing.locationLabel} · Lv${existing.party[0]?.level ?? 1} · ${formatGoldAmount(existing.gold)} · Boss ${existing.defeatedBosses.length}/4`,
        confirmLabel:
          entryMode === 'EXPLORE' ? 'Start Quick Game' : 'Create New Party',
        danger: true,
        onConfirm: launch,
      });
    },
    [startRun],
  );

  const buildSavePayload = useCallback(
    (opts?: {
      locationLabel?: string;
      partyOverride?: HeroMember[];
      goldOverride?: number;
      gearStashOverride?: Record<string, number>;
      usedCampfiresOverride?: string[];
      discoveredCampfiresOverride?: string[];
      regionOverride?: WorldRegionId;
      victoryCrownedOverride?: boolean;
      playerPosOverride?: PlayerMapPos;
      defeatedBossesOverride?: number[];
      defeatedSecretBossesOverride?: SecretBossId[];
      claimedShrinesOverride?: string[];
      discoveredCombosOverride?: ComboId[];
      bossRushRecordOverride?: BossRushRecord;
      bestiaryOverride?: Record<
        string,
        {seen: number; defeated: number; phase2Seen?: boolean}
      >;
      scoreOverride?: number;
      levelOverride?: number;
      battlesWonOverride?: number;
      activeVehicleOverride?: VehicleId;
      shipPosOverride?: [number, number];
      airshipPosOverride?: [number, number];
      activatedDungeonSwitchesOverride?: string[];
      solvedDungeonVaultsOverride?: string[];
      bountyProgressOverride?: BountyProgress;
      pinnedBountyIdOverride?: string | null;
      inventoryOverride?: Record<string, number>;
      wellRestedBattlesOverride?: number;
    }): LocalSaveData => {
      const targetParty = (opts?.partyOverride ?? partyRef.current).map(
        (h, idx) => ({
          id: h.id,
          slotIndex: idx,
          name: h.name,
          classId: h.classId,
          promoted: Boolean(h.promoted),
          skinColor: h.skinColor,
          tunicColor: h.tunicColor,
          pantsColor: h.pantsColor,
          level: h.level,
          xp: h.xp,
          xpToNext: h.xpToNext,
          hp: h.hp,
          maxHp: h.maxHp,
          mp: h.mp,
          maxMp: h.maxMp,
          atk: h.atk,
          def: h.def,
          mag: h.mag,
          spd: h.spd,
          weaponId: h.weaponId ?? null,
          armorId: h.armorId ?? null,
          accessoryId: h.accessoryId ?? null,
          defending: false,
          atkBuffTurns: 0,
          defBuffTurns: 0,
        }),
      );
      const saveRegion = opts?.regionOverride ?? region;
      const locLabel =
        opts?.locationLabel ??
        REGION_LABELS[saveRegion]?.name ??
        'Alderbrook';
      const srcPos = opts?.playerPosOverride ?? playerPosRef.current;
      const safePlayerPos: PlayerMapPos = {
        x: Number.isFinite(srcPos?.x) ? srcPos.x : 0,
        z: Number.isFinite(srcPos?.z) ? srcPos.z : 9.5,
        rotY: Number.isFinite(srcPos?.rotY) ? srcPos.rotY : 0,
      };
      const rawShip = opts?.shipPosOverride ?? shipPos;
      const safeShip: [number, number] =
        Array.isArray(rawShip) &&
        Number.isFinite(rawShip[0]) &&
        Number.isFinite(rawShip[1])
          ? [rawShip[0], rawShip[1]]
          : [DEFAULT_SHIP_POS[0], DEFAULT_SHIP_POS[1]];
      const rawAirship = opts?.airshipPosOverride ?? airshipPos;
      const safeAirship: [number, number] =
        Array.isArray(rawAirship) &&
        Number.isFinite(rawAirship[0]) &&
        Number.isFinite(rawAirship[1])
          ? [rawAirship[0], rawAirship[1]]
          : [DEFAULT_AIRSHIP_POS[0], DEFAULT_AIRSHIP_POS[1]];
      const safeTowns = discoveredTowns.includes('alderbrook')
        ? [...discoveredTowns]
        : ['alderbrook', ...discoveredTowns];

      return {
        version: SAVE_SCHEMA_VERSION,
        savedAt: Date.now(),
        locationLabel: locLabel,
        score: opts?.scoreOverride ?? gameStateRef.current.score,
        level: opts?.levelOverride ?? gameStateRef.current.level,
        party: targetParty,
        gold: opts?.goldOverride ?? gold,
        inventory: {...(opts?.inventoryOverride ?? inventory)},
        gearStash: {...(opts?.gearStashOverride ?? gearStash)},
        openedChests: [...openedChests],
        usedCampfires: [...(opts?.usedCampfiresOverride ?? usedCampfires)],
        discoveredCampfires: [
          ...(opts?.discoveredCampfiresOverride ?? discoveredCampfires),
        ],
        discoveredTowns: safeTowns,
        unlockedDungeonDoors: [...unlockedDungeonDoors],
        activatedDungeonSwitches: [
          ...(opts?.activatedDungeonSwitchesOverride ??
            activatedDungeonSwitches),
        ],
        solvedDungeonVaults: [
          ...(opts?.solvedDungeonVaultsOverride ?? solvedDungeonVaults),
        ],
        openedSecretWalls: [...openedSecretWalls],
        usedDungeonSprings: [...usedDungeonSprings],
        defeatedMiniBosses: [...defeatedMiniBosses],
        claimedShrines: [...(opts?.claimedShrinesOverride ?? claimedShrines)],
        sideQuests: {...DEFAULT_SIDE_QUESTS, ...sideQuests},
        inspectedMonoliths: [...inspectedMonoliths],
        discoveredCombos: [
          ...(opts?.discoveredCombosOverride ?? discoveredCombosRef.current),
        ],
        defeatedSecretBosses: [
          ...(opts?.defeatedSecretBossesOverride ?? defeatedSecretBosses),
        ],
        revealedMapSecrets: [...revealedMapSecrets],
        activeDungeon,
        overworldReturnPos:
          overworldReturnPos &&
          Number.isFinite(overworldReturnPos[0]) &&
          Number.isFinite(overworldReturnPos[1])
            ? [overworldReturnPos[0], overworldReturnPos[1]]
            : null,
        activeVehicle: opts?.activeVehicleOverride ?? activeVehicle,
        shipPos: safeShip,
        airshipPos: safeAirship,
        bestiary: Object.fromEntries(
          Object.entries(opts?.bestiaryOverride ?? bestiary).map(([k, v]) => [
            k,
            {
              seen: v.seen,
              defeated: v.defeated,
              ...(v.phase2Seen ? {phase2Seen: true} : {}),
            },
          ]),
        ),
        bountyProgress: normalizeBountyProgress(
          opts?.bountyProgressOverride ?? bountyProgress,
        ),
        pinnedBountyId:
          opts?.pinnedBountyIdOverride !== undefined
            ? opts.pinnedBountyIdOverride
            : pinnedBountyId,
        starterChecklist: {...starterChecklist},
        tutorialTips: {...tutorialTips},
        defeatedBosses: [...(opts?.defeatedBossesOverride ?? defeatedBosses)],
        bossRushRecord: {
          ...(opts?.bossRushRecordOverride ?? bossRushRecordRef.current),
        },
        partyPromoted: targetParty.every((h) => Boolean(h.promoted)),
        wellRestedBattles:
          opts?.wellRestedBattlesOverride ?? wellRestedBattlesRef.current,
        playtimeSec: playtimeSecRef.current,
        battlesWon: opts?.battlesWonOverride ?? battlesWon,
        victoryCrowned: opts?.victoryCrownedOverride ?? victoryCrowned,
        audioSettings: {
          sfxMuted,
          musicMuted,
          masterVolume,
        },
        uiSettings: {...uiSettingsRef.current},
        loadoutPresets: {...loadoutPresetsRef.current},
        region: saveRegion,
        playerPos: safePlayerPos,
      };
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
      solvedDungeonVaults,
      openedSecretWalls,
      usedDungeonSprings,
      defeatedMiniBosses,
      claimedShrines,
      sideQuests,
      inspectedMonoliths,
      defeatedSecretBosses,
      revealedMapSecrets,
      activeDungeon,
      overworldReturnPos,
      activeVehicle,
      shipPos,
      airshipPos,
      bestiary,
      bountyProgress,
      pinnedBountyId,
      starterChecklist,
      tutorialTips,
      defeatedBosses,
      battlesWon,
      victoryCrowned,
      sfxMuted,
      musicMuted,
      masterVolume,
    ],
  );

  const saveGameToLocal = useCallback(
    (opts?: {
      kind?: 'auto' | 'manual';
      locationLabel?: string;
      partyOverride?: HeroMember[];
      goldOverride?: number;
      gearStashOverride?: Record<string, number>;
      usedCampfiresOverride?: string[];
      discoveredCampfiresOverride?: string[];
      regionOverride?: WorldRegionId;
      victoryCrownedOverride?: boolean;
      playerPosOverride?: PlayerMapPos;
      defeatedBossesOverride?: number[];
      defeatedSecretBossesOverride?: SecretBossId[];
      claimedShrinesOverride?: string[];
      discoveredCombosOverride?: ComboId[];
      bossRushRecordOverride?: BossRushRecord;
      bestiaryOverride?: Record<
        string,
        {seen: number; defeated: number; phase2Seen?: boolean}
      >;
      scoreOverride?: number;
      levelOverride?: number;
      battlesWonOverride?: number;
      activeVehicleOverride?: VehicleId;
      shipPosOverride?: [number, number];
      airshipPosOverride?: [number, number];
      activatedDungeonSwitchesOverride?: string[];
      solvedDungeonVaultsOverride?: string[];
      bountyProgressOverride?: BountyProgress;
      pinnedBountyIdOverride?: string | null;
      inventoryOverride?: Record<string, number>;
      wellRestedBattlesOverride?: number;
    }) => {
      const payload = buildSavePayload(opts);
      const res = writeSaveMultiTier(payload);
      if (res) {
        setSavedGame(res.data);
        savedGameRef.current = res.data;
        const locLabel = res.data.locationLabel;
        if (res.ok) {
          triggerSaveBadge(
            opts?.kind === 'auto' ? `AUTO-SAVED · ${locLabel}` : 'GAME SAVED',
            opts?.kind ?? 'manual',
          );
          if (opts?.kind === 'manual' && res.isEphemeral) {
            showToast(
              'Saved to fallback storage — copy your Save Code in the Menu for a permanent backup!',
            );
          }
          return true;
        }
        // Even if sync storage was blocked, IndexedDB mirror & in-memory state succeeded; advise Save Code
        triggerSaveBadge('SAVED (USE SAVE CODE)', opts?.kind ?? 'manual');
        if (opts?.kind === 'manual') {
          showToast(
            'Browser blocked localStorage — open Save Code in the Menu to back up your progress!',
          );
        }
        return true;
      }
      gameAudio.playErrorBuzz();
      showToast('Could not serialize save data.');
      return false;
    },
    [buildSavePayload, triggerSaveBadge, showToast],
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
    setAirshipPos(DEFAULT_AIRSHIP_POS);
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
    setSceneSpawn({
      sceneKey: 'overworld',
      x: townPos.x,
      z: townPos.z,
      rotY: townPos.rotY,
    });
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
      activeVehicleOverride: 'none',
      airshipPosOverride: DEFAULT_AIRSHIP_POS,
    });
    setMode('EXPLORE');
    setGameState((prev) => ({...prev, status: 'PLAYING'}));
    setGameKey((prev) => prev + 1);
    gameAudio.playPowerupChime();
    showToast(
      'Victory Crown saved! The Guild Boss Rush Arena is now open in Alderbrook Plaza, and your Airship awaits outside the North Gate!',
    );
  }, [defeatedBosses, saveGameToLocal, showToast]);

  const loadSavedGame = useCallback(
    (
      explicitData?: LocalSaveData,
      migrationHint?: SaveMigrationSummary,
    ) => {
      const readRes = explicitData ? null : readSaveSync();
      const rawCandidate =
        explicitData ?? readRes?.data ?? savedGameRef.current;
      if (!rawCandidate) {
        gameAudio.playErrorBuzz();
        if (!explicitData) {
          setSavedGame(null);
          savedGameRef.current = null;
        }
        showToast('No valid save file found.');
        return;
      }

      // Always run full schema hydration, party stat/HP/MP reconciliation, and vehicle/spawn safety checks
      const validated = sanitizeSaveDataDetailed(rawCandidate);
      if (!validated.data) {
        gameAudio.playErrorBuzz();
        showToast(
          validated.error ?? 'Save data is corrupted and could not be loaded.',
        );
        return;
      }
      const data = validated.data;
      const migration = migrationHint ?? readRes?.migration ?? validated.migration;

      setSavedGame(data);
      savedGameRef.current = data;
      clearBattleTimers();
      clearTransientBattleOverlays();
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
    setApothecaryQty(1);

    const safeParty = data.party.map((h, idx) => ({
      ...h,
      slotIndex: idx,
      promoted: Boolean(h.promoted),
      weaponId: h.weaponId ?? null,
      armorId: h.armorId ?? null,
      accessoryId: h.accessoryId ?? null,
      hp: Math.min(h.maxHp, Math.max(0, h.hp)),
      mp: Math.min(h.maxMp, Math.max(0, h.mp)),
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));
    const loadedDungeon: DungeonId | null =
      data.activeDungeon && DUNGEONS[data.activeDungeon]
        ? data.activeDungeon
        : null;
    const rawLoadedX = Number.isFinite(data.playerPos?.x) ? data.playerPos.x : 0;
    const rawLoadedZ = Number.isFinite(data.playerPos?.z)
      ? data.playerPos.z
      : 9.5;
    const [validatedX, validatedZ] = loadedDungeon
      ? getSafeDungeonSpawn(DUNGEONS[loadedDungeon], rawLoadedX, rawLoadedZ)
      : [rawLoadedX, rawLoadedZ];
    const safePos: PlayerMapPos = {
      x: validatedX,
      z: validatedZ,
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
    setSolvedDungeonVaults(
      Array.isArray(data.solvedDungeonVaults) ? data.solvedDungeonVaults : [],
    );
    setPuzzleResetPulse(null);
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
    setDiscoveredCombos(
      Array.isArray(data.discoveredCombos) ? data.discoveredCombos : [],
    );
    setBossRushRecord(
      data.bossRushRecord
        ? {
            cleared: Boolean(data.bossRushRecord.cleared),
            clearsCount: data.bossRushRecord.clearsCount ?? 0,
            bestTimeSec: data.bossRushRecord.bestTimeSec ?? null,
            bestTurns: data.bossRushRecord.bestTurns ?? null,
            bestValor: data.bossRushRecord.bestValor ?? 0,
            titleUnlocked: data.bossRushRecord.titleUnlocked ?? null,
          }
        : {...DEFAULT_BOSS_RUSH_RECORD},
    );
    setBossRushRun(null);
    preArenaSnapshotRef.current = null;
    setDefeatedSecretBosses(
      Array.isArray(data.defeatedSecretBosses) ? data.defeatedSecretBosses : [],
    );
    setRevealedMapSecrets(
      Array.isArray(data.revealedMapSecrets) ? data.revealedMapSecrets : [],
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
    setActiveDungeon(loadedDungeon);
    const loadedRoom = loadedDungeon
      ? getDungeonRoomAt(DUNGEONS[loadedDungeon], safePos.x, safePos.z)
      : null;
    setCurrentDungeonRoom(loadedRoom);
    // Avoid re-triggering auto-save immediately if save was already inside the boss chamber
    bossRoomAutoSavedRef.current = Boolean(loadedRoom?.isBossRoom);
    setOverworldReturnPos(data.overworldReturnPos ?? null);
    setSceneSpawn({
      sceneKey: loadedDungeon ?? 'overworld',
      x: safePos.x,
      z: safePos.z,
      rotY: safePos.rotY,
    });
    setBestiary(data.bestiary ?? {});
    setSelectedBestiaryId(null);
    const loadedBosses = Array.isArray(data.defeatedBosses)
      ? data.defeatedBosses
      : [];
    const loadedRegionalShrines = [1, 2, 3].filter((id) =>
      loadedBosses.includes(id),
    ).length;
    const loadedBounties = normalizeBountyProgress(data.bountyProgress);
    setBountyProgress(loadedBounties);
    setBountyBoardTab(1);
    const validPinned =
      typeof data.pinnedBountyId === 'string'
        ? GUILD_BOUNTIES.find(
            (b) =>
              b.id === data.pinnedBountyId &&
              isBountyUnlocked(b, loadedRegionalShrines) &&
              (b.repeatable || !loadedBounties.claimedIds.includes(b.id)),
          )
        : null;
    if (data.pinnedBountyId === null) {
      setPinnedBountyId(null);
    } else if (validPinned) {
      setPinnedBountyId(validPinned.id);
    } else {
      const nextOpen = GUILD_BOUNTIES.find(
        (b) =>
          isBountyUnlocked(b, loadedRegionalShrines) &&
          (b.repeatable || !loadedBounties.claimedIds.includes(b.id)),
      );
      setPinnedBountyId(nextOpen?.id ?? null);
    }
    const loadedPlaytime =
      typeof data.playtimeSec === 'number' && Number.isFinite(data.playtimeSec)
        ? Math.max(0, Math.floor(data.playtimeSec))
        : 0;
    const loadedHasGear = safeParty.some((h) =>
      Boolean(h.weaponId || h.armorId || h.accessoryId),
    );
    const loadedChecklist = data.starterChecklist
      ? {
          armory: Boolean(data.starterChecklist.armory || loadedHasGear),
          bounty: Boolean(
            data.starterChecklist.bounty ||
              loadedBounties.claimedIds.length > 0,
          ),
          westGate: Boolean(
            data.starterChecklist.westGate ||
              loadedBosses.length > 0 ||
              data.region === 'wilds' ||
              data.region === 'briargate',
          ),
        }
      : {
          armory: loadedHasGear,
          bounty: loadedBounties.claimedIds.length > 0,
          westGate:
            loadedBosses.length > 0 ||
            data.region === 'wilds' ||
            data.region === 'briargate',
        };
    setStarterChecklist(loadedChecklist);
    setStarterChecklistTransitioned(
      loadedPlaytime >= 300 ||
        loadedBosses.length > 0 ||
        (loadedChecklist.armory &&
          loadedChecklist.bounty &&
          loadedChecklist.westGate),
    );
    setTutorialTips(
      data.tutorialTips
        ? {
            enabled: Boolean(data.tutorialTips.enabled),
            seenBattleBreak: Boolean(data.tutorialTips.seenBattleBreak),
            seenDungeonEntry: Boolean(data.tutorialTips.seenDungeonEntry),
            seenLowHpHeal: Boolean(data.tutorialTips.seenLowHpHeal),
          }
        : {
            enabled: true,
            seenBattleBreak:
              (typeof data.battlesWon === 'number' && data.battlesWon > 0) ||
              loadedBosses.length > 0,
            seenDungeonEntry: Boolean(loadedDungeon) || loadedBosses.length > 0,
            seenLowHpHeal: false,
          },
    );
    dismissTipCallout();
    setDefeatedBosses(loadedBosses);
    setPlaytimeSec(loadedPlaytime);
    const loadedWellRested =
      typeof data.wellRestedBattles === 'number' &&
      Number.isFinite(data.wellRestedBattles)
        ? Math.max(0, Math.min(99, Math.floor(data.wellRestedBattles)))
        : 0;
    setWellRestedBattles(loadedWellRested);
    setBattlesWon(
      typeof data.battlesWon === 'number' && Number.isFinite(data.battlesWon)
        ? Math.max(0, Math.floor(data.battlesWon))
        : 0,
    );
    setVictoryCrowned(
      Boolean(data.victoryCrowned || data.defeatedBosses?.includes(4)),
    );
    if (data.audioSettings) {
      setSfxMuted(Boolean(data.audioSettings.sfxMuted));
      setMusicMuted(Boolean(data.audioSettings.musicMuted));
      setMasterVolume(data.audioSettings.masterVolume);
      gameAudio.setMuted(Boolean(data.audioSettings.sfxMuted));
      gameAudio.setVolume(data.audioSettings.masterVolume * 0.85);
    }
    if (data.uiSettings) {
      const nextUi: UiAccessibilitySettings = {
        textScale: data.uiSettings.textScale === 'large' ? 'large' : 'normal',
        highContrastWeakness: Boolean(data.uiSettings.highContrastWeakness),
      };
      setUiSettings(nextUi);
      uiSettingsRef.current = nextUi;
      writeUiSettingsLocal(nextUi);
    }
    setLoadoutPresets(data.loadoutPresets ? {...data.loadoutPresets} : {});
    setStashCategoryFilter('all');
    setShopCategoryFilter('all');
    setRegion(data.region ?? 'town');
    setRegionBanner(null);
    clearDungeonGateFeedback();
    playerPosRef.current = safePos;
    setMapPosSnapshot(safePos);
    preBattleInventoryRef.current = null;
    triggerDangerGrace(ENCOUNTER_GRACE_SEC.innReturn);
    setNearbyInteractable(null);
    setDialogueState(null);
    setSaveCodeModal(null);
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
    const syncTags: string[] = [];
    if (migration?.reconciledHeroStats) syncTags.push('stats');
    if (migration?.reconciledVehicles || migration?.reconciledPosition) {
      syncTags.push('vehicles/spawn');
    }
    showToast(
      syncTags.length > 0
        ? `Loaded Save · ${data.locationLabel} (Synced ${syncTags.join(' & ')})`
        : `Loaded Save · ${data.locationLabel}`,
    );

    if (sdk) {
      sdk.startGame();
    }
  }, [sdk, showToast]);

  // Open compact Export / Import Save Code modal from Start Screen or Pause Menu
  const openSaveCodeModal = useCallback(
    (initialTab: 'export' | 'import') => {
      gameAudio.playMenuNav();
      clearAllGameplayInputs(200);
      const sourceData =
        gameStateRef.current.status === 'PLAYING' && mode !== 'PARTY_CREATE'
          ? buildSavePayload()
          : (readSaveSync().data ?? savedGameRef.current);
      const encoded = sourceData ? (encodeSaveCode(sourceData) ?? '') : '';
      const resolvedTab =
        initialTab === 'export' && !encoded ? 'import' : initialTab;
      setSaveCodeModal({
        tab: resolvedTab,
        exportText: encoded,
        importText: '',
        statusMsg: null,
        statusError: false,
      });
    },
    [mode, buildSavePayload],
  );

  const handleCopySaveCode = useCallback(() => {
    if (!saveCodeModal?.exportText) return;
    const text = saveCodeModal.exportText;
    const finishOk = () => {
      gameAudio.playConfirmSelect();
      setSaveCodeModal((prev) =>
        prev
          ? {
              ...prev,
              statusMsg: 'Save Code copied! Store it anywhere to resume later.',
              statusError: false,
            }
          : null,
      );
    };
    const fallbackCopy = () => {
      try {
        const el = exportCodeRef.current;
        if (el) {
          el.focus();
          el.select();
          el.setSelectionRange(0, text.length);
          const ok = document.execCommand('copy');
          if (ok) {
            finishOk();
            return;
          }
        }
      } catch (err) {
        console.warn('[SaveStorage] Fallback clipboard copy failed:', err);
      }
      setSaveCodeModal((prev) =>
        prev
          ? {
              ...prev,
              statusMsg: 'Select the code above and press Ctrl+C / Cmd+C to copy.',
              statusError: false,
            }
          : null,
      );
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(finishOk)
        .catch(() => fallbackCopy());
    } else {
      fallbackCopy();
    }
  }, [saveCodeModal]);

  const handleImportSaveCode = useCallback(() => {
    if (!saveCodeModal) return;
    const {data, error, migration} = decodeSaveCode(saveCodeModal.importText);
    if (!data) {
      gameAudio.playErrorBuzz();
      setSaveCodeModal((prev) =>
        prev
          ? {
              ...prev,
              statusMsg:
                error ??
                'Invalid Save Code. Your current adventure was not modified.',
              statusError: true,
            }
          : null,
      );
      return;
    }
    const writeRes = writeSaveMultiTier(data);
    const hydrated = writeRes?.data ?? data;
    setSaveCodeModal(null);
    loadSavedGame(hydrated, migration);
  }, [saveCodeModal, loadSavedGame]);

  // Multi-tier async hydration (localStorage + IndexedDB + sessionStorage + window.name)
  // Runs on mount and whenever returning to Start; NEVER writes default state or wipes valid saves.
  useEffect(() => {
    let cancelled = false;
    const syncStorage = async () => {
      const {read, health} = await hydrateSaveAndProbeStorage();
      if (cancelled) return;
      setStorageHealth(health);
      const best =
        read.data &&
        (!savedGameRef.current ||
          read.data.savedAt >= savedGameRef.current.savedAt)
          ? read.data
          : savedGameRef.current;
      if (best) {
        setSavedGame(best);
        savedGameRef.current = best;
      }
      if (gameStateRef.current.status === 'START') {
        setFocusedStartKey(best ? 'continue' : 'quick');
      }
    };
    void syncStorage();

    const onStorageEvent = (e: StorageEvent) => {
      if (e.key !== SAVE_STORAGE_KEY && e.key !== null) return;
      const synced = readSaveSync().data;
      setSavedGame(synced);
      savedGameRef.current = synced;
      if (gameStateRef.current.status === 'START') {
        setFocusedStartKey(synced ? 'continue' : 'quick');
      }
    };
    window.addEventListener('storage', onStorageEvent);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorageEvent);
    };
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
        customMiniBoss?: {
          name: string;
          archetype: EnemyArchetype;
          primaryColor?: string;
          accentColor?: string;
          isVaultGuardian?: boolean;
        };
        biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll';
        secretBossId?: SecretBossId;
        questHuntId?: SideQuestId;
        roamingElite?: RoamingEliteDef;
        mimicChest?: {
          chestId: string;
          chestName: string;
          rewardGold: number;
          rewardGearId?: string;
          rewardItemId?: string;
          rewardItemCount?: number;
        };
        bossRushStage?: BossRushStageDef;
      },
    ) => {
      const isMiniBoss = Boolean(opts?.miniBossId);
      const isRoamingElite = Boolean(opts?.roamingElite);
      const isMimic = Boolean(opts?.mimicChest);
      const isBossRush = Boolean(opts?.bossRushStage);
      const isSpecialBoss = Boolean(
        bossRegion ||
          isMiniBoss ||
          isRoamingElite ||
          isMimic ||
          isBossRush ||
          opts?.secretBossId ||
          opts?.questHuntId,
      );
      const effectiveDungeonId = activeDungeon ? opts?.dungeonId : undefined;
      const battleBiome = opts?.biome ?? 'standard';
      const enemies = generateEncounter(
        regionNum,
        bossRegion,
        effectiveDungeonId,
        isMiniBoss,
        battleBiome,
        opts?.secretBossId,
        opts?.questHuntId,
        opts?.customMiniBoss,
        opts?.roamingElite,
        isMimic,
        opts?.bossRushStage,
      );
      // Snapshot pre-battle consumables so Game Over -> Return to Alderbrook Inn restores spent supplies
      preBattleInventoryRef.current = {...inventory};
      const resetParty = partyRef.current.map((h) => ({
        ...h,
        defending: false,
        atkBuffTurns: 0,
        defBuffTurns: 0,
      }));
      setParty(resetParty);
      // Record encountered creatures in the Guild Bestiary (+ play chime on brand-new discoveries!)
      setBestiary((prev) => {
        const next = {...prev};
        let unlockedNewEntry = false;
        enemies.forEach((en) => {
          if (!next[en.templateId]) unlockedNewEntry = true;
          const entry = next[en.templateId] ?? {seen: 0, defeated: 0};
          next[en.templateId] = {...entry, seen: entry.seen + 1};
        });
        if (unlockedNewEntry) {
          window.setTimeout(() => {
            playBestiaryUnlockChime(
              masterVolumeRef.current,
              sfxMutedRef.current,
            );
          }, 260);
        }
        return next;
      });
      if (isSpecialBoss) setAutoBattle(false);

      const order = computeTurnOrder(resetParty, enemies);
      const first = order[0];
      const enemyNames = enemies.map((e) => e.name).join(', ');
      const openingLog = opts?.bossRushStage
        ? `BOSS RUSH ${opts.bossRushStage.stage}/${BOSS_RUSH_STAGES.length}: ${opts.bossRushStage.name} enters the Guild Arena!`
        : isMimic
          ? `AMBUSH! ${opts?.mimicChest?.chestName ?? 'The chest'} snaps open — it's a GILDED MIMIC!`
          : isRoamingElite
            ? `ROAMING ELITE! ${opts?.roamingElite?.name} intercepts your party!`
            : opts?.secretBossId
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
      clearBattleTimers();
      clearTransientBattleOverlays();
      clearAllGameplayInputs(220);
      clearDungeonGateFeedback();
      dismissTipCallout();
      clearComboCallout();
      clearPhase2Callout();
      const newBattle: BattleState = {
        region: regionNum,
        isBoss: isSpecialBoss,
        isBossRush,
        bossRushStage: opts?.bossRushStage?.stage,
        bossRushTotalStages: opts?.bossRushStage
          ? BOSS_RUSH_STAGES.length
          : undefined,
        isOcean: battleBiome === 'ocean',
        battleBiome,
        bossRegion,
        dungeonId: effectiveDungeonId,
        miniBossId: opts?.miniBossId ?? opts?.roamingElite?.id,
        miniBossUnlocksDungeon: opts?.miniBossUnlocksDungeon,
        roamingEliteId: opts?.roamingElite?.id,
        mimicChestId: opts?.mimicChest?.chestId,
        mimicChestName: opts?.mimicChest?.chestName,
        mimicRewardGold: opts?.mimicChest?.rewardGold,
        mimicRewardGearId: opts?.mimicChest?.rewardGearId,
        mimicRewardItemId: opts?.mimicChest?.rewardItemId,
        mimicRewardItemCount: opts?.mimicChest?.rewardItemCount,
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
      triggerIrisWipe(isSpecialBoss ? '#220b2e' : '#060a1f');
      setBattleWithTransitionLock(newBattle, 260);
      setMode('BATTLE');
      gameAudio.playSwordSlash();
    },
    [
      activeDungeon,
      inventory,
      clearAllGameplayInputs,
      setBattleWithTransitionLock,
      triggerIrisWipe,
    ],
  );

  // Advance turn cursor or start next round
  const advanceTurn = useCallback(
    (nextParty: HeroMember[], nextEnemies: BattleEnemy[], curBattle: BattleState) => {
      // Always clear any lingering battle timers, Lv.4 cut-in banners, or flash overlays
      // before transitioning to Victory, Game Over, or the next combatant's turn
      clearBattleTimers();
      clearTransientBattleOverlays();

      // Special Handling for Guild Boss Rush Arena (No overworld side-effects; clean wave transition / record persistence!)
      if (curBattle.isBossRush) {
        if (nextEnemies.every((e) => e.hp <= 0)) {
          const curRun = bossRushRunRef.current;
          const stageIdx = curRun?.stageIndex ?? Math.max(0, (curBattle.bossRushStage ?? 1) - 1);
          const stageDef = BOSS_RUSH_STAGES[stageIdx];
          const totalStages = BOSS_RUSH_STAGES.length;
          const stageValor = stageDef?.scoreBonus ?? 1000;
          const prevValor = curRun?.valorEarned ?? 0;
          const nextValor = prevValor + stageValor;
          const totalTurns = curRun?.turnsTaken ?? 1;
          const totalTimeSec = curRun?.elapsedSec ?? 0;

          if (stageIdx + 1 >= totalStages) {
            // GAUNTLET COMPLETE! Award Arena Sovereign title & persist best time/turns/valor!
            const speedBonus = Math.max(0, 1200 - totalTimeSec * 2);
            const turnBonus = Math.max(0, 1400 - totalTurns * 18);
            const itemBonus = Math.max(
              0,
              ((curRun?.maxItems ?? BOSS_RUSH_MAX_ITEMS) -
                (curRun?.itemsUsed ?? 0)) *
                250,
            );
            const finalValor = nextValor + speedBonus + turnBonus + itemBonus;
            const prevRec = bossRushRecordRef.current;
            const nextRec: BossRushRecord = {
              cleared: true,
              clearsCount: (prevRec.clearsCount ?? 0) + 1,
              bestTimeSec:
                prevRec.bestTimeSec === null
                  ? totalTimeSec
                  : Math.min(prevRec.bestTimeSec, totalTimeSec),
              bestTurns:
                prevRec.bestTurns === null
                  ? totalTurns
                  : Math.min(prevRec.bestTurns, totalTurns),
              bestValor: Math.max(prevRec.bestValor ?? 0, finalValor),
              titleUnlocked: BOSS_RUSH_TITLE,
            };
            const restoredParty = preArenaSnapshotRef.current
              ? preArenaSnapshotRef.current.party.map((h) => ({
                  ...h,
                  hp: h.maxHp,
                  mp: h.maxMp,
                  defending: false,
                  atkBuffTurns: 0,
                  defBuffTurns: 0,
                }))
              : nextParty.map((h) => ({
                  ...h,
                  hp: h.maxHp,
                  mp: h.maxMp,
                  defending: false,
                  atkBuffTurns: 0,
                  defBuffTurns: 0,
                }));
            const restoredInv = preArenaSnapshotRef.current
              ? {...preArenaSnapshotRef.current.inventory}
              : inventory;
            preArenaSnapshotRef.current = null;
            const nextScoreTotal = gameStateRef.current.score + finalValor;
            setBossRushRecord(nextRec);
            bossRushRecordRef.current = nextRec;
            setParty(restoredParty);
            setInventory(restoredInv);
            setGameState((prev) => ({...prev, score: nextScoreTotal}));
            setBossRushRun({
              active: false,
              stageIndex: totalStages - 1,
              totalStages,
              itemsUsed: curRun?.itemsUsed ?? 0,
              maxItems: curRun?.maxItems ?? BOSS_RUSH_MAX_ITEMS,
              turnsTaken: totalTurns,
              startedAtMs: curRun?.startedAtMs ?? Date.now(),
              elapsedSec: totalTimeSec,
              valorEarned: finalValor,
              phase: 'victory',
            });
            saveGameToLocal({
              kind: 'auto',
              locationLabel: 'Alderbrook · Arena Sovereign',
              partyOverride: restoredParty,
              inventoryOverride: restoredInv,
              scoreOverride: nextScoreTotal,
              bossRushRecordOverride: nextRec,
            });
            clearPhase2Callout();
            setBattle(null);
            setMode('GUILD_ARENA');
            window.setTimeout(() => gameAudio.playLevelUpFanfare(), 160);
            showToast(
              `BOSS RUSH CLEARED! Earned title "${BOSS_RUSH_TITLE}" (+${finalValor} Valor)!`,
            );
            return;
          }

          // Intermediate wave cleared -> small Arena breather (35% HP / 30% MP rally + revive at 35%)
          const ralliedParty = nextParty.map((h) => {
            const base = {
              ...h,
              defending: false,
              atkBuffTurns: 0,
              defBuffTurns: 0,
            };
            if (base.hp <= 0) {
              return {
                ...base,
                hp: Math.max(1, Math.round(base.maxHp * 0.35)),
                mp: Math.min(base.maxMp, base.mp + Math.round(base.maxMp * 0.3)),
              };
            }
            return {
              ...base,
              hp: Math.min(base.maxHp, base.hp + Math.round(base.maxHp * 0.35)),
              mp: Math.min(base.maxMp, base.mp + Math.round(base.maxMp * 0.3)),
            };
          });
          setParty(ralliedParty);
          setBossRushRun({
            active: true,
            stageIndex: stageIdx + 1,
            totalStages,
            itemsUsed: curRun?.itemsUsed ?? 0,
            maxItems: curRun?.maxItems ?? BOSS_RUSH_MAX_ITEMS,
            turnsTaken: totalTurns,
            startedAtMs: curRun?.startedAtMs ?? Date.now(),
            elapsedSec: totalTimeSec,
            valorEarned: nextValor,
            phase: 'intermission',
            lastRoundBreather: '+35% HP & +30% MP Arena Rally (fallen allies revived at 35% HP)',
          });
          clearPhase2Callout();
          setBattle(null);
          setMode('GUILD_ARENA');
          window.setTimeout(() => gameAudio.playVictoryFanfare(), 160);
          return;
        }

        if (nextParty.every((h) => h.hp <= 0)) {
          // Arena Defeat: safely restore pre-Arena party & inventory (no Game Over loss!)
          const curRun = bossRushRunRef.current;
          if (preArenaSnapshotRef.current) {
            setParty(preArenaSnapshotRef.current.party);
            setInventory(preArenaSnapshotRef.current.inventory);
            preArenaSnapshotRef.current = null;
          }
          setBossRushRun({
            active: false,
            stageIndex: curRun?.stageIndex ?? 0,
            totalStages: BOSS_RUSH_STAGES.length,
            itemsUsed: curRun?.itemsUsed ?? 0,
            maxItems: curRun?.maxItems ?? BOSS_RUSH_MAX_ITEMS,
            turnsTaken: curRun?.turnsTaken ?? 0,
            startedAtMs: curRun?.startedAtMs ?? Date.now(),
            elapsedSec: curRun?.elapsedSec ?? 0,
            valorEarned: curRun?.valorEarned ?? 0,
            phase: 'defeat',
          });
          clearPhase2Callout();
          clearAllGameplayInputs(220);
          setBattle(null);
          setMode('GUILD_ARENA');
          window.setTimeout(() => gameAudio.playDefeatMotif(), 150);
          return;
        }
      }

      // Check Victory
      if (nextEnemies.every((e) => e.hp <= 0)) {
        const survivorIds = nextParty
          .filter((h) => h.hp > 0)
          .map((h) => h.id);
        const totalGold =
          nextEnemies.reduce((s, e) => s + e.goldReward, 0) +
          (curBattle.mimicRewardGold ?? 0);
        const hadWellRested = wellRestedBattlesRef.current > 0;
        const nextWellRested = Math.max(0, wellRestedBattlesRef.current - 1);
        const totalXp = Math.round(
          nextEnemies.reduce((s, e) => s + e.xpReward, 0) *
            (assistOnRef.current ? 1.2 : 1) *
            (hadWellRested ? WELL_RESTED_BUFF.xpMultiplier : 1),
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
            hero.xpToNext = getXpToNextLevel(hero.level);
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

        const nextGoldTotal = gold + totalGold;
        const nextBattlesWonTotal = battlesWon + 1;
        const nextScoreTotal = gameStateRef.current.score + totalScore;

        // Build updated Bestiary record (unlocks Phase 2 Dossier cleanly once boss is defeated)
        const nextBestiary: Record<
          string,
          {seen: number; defeated: number; phase2Seen?: boolean}
        > = {...bestiary};
        nextEnemies.forEach((en) => {
          const entry = nextBestiary[en.templateId] ?? {seen: 1, defeated: 0};
          const hasPhase2 = Boolean(ENEMY_TEMPLATES[en.templateId]?.phase2);
          nextBestiary[en.templateId] = {
            ...entry,
            defeated: entry.defeated + 1,
            ...(hasPhase2 || entry.phase2Seen ? {phase2Seen: true} : {}),
          };
        });

        setParty(upgradedParty);
        setGold(nextGoldTotal);
        setBattlesWon(nextBattlesWonTotal);
        if (hadWellRested) {
          setWellRestedBattles(nextWellRested);
          wellRestedBattlesRef.current = nextWellRested;
        }
        setBestiary(nextBestiary);
        const defeatedCount = nextEnemies.length;
        const isOceanFight = Boolean(
          curBattle.isOcean ||
            curBattle.battleBiome === 'ocean' ||
            nextEnemies.some(
              (en) =>
                en.templateId === 'sea_serpent' ||
                en.templateId === 'kraken_spawn',
            ),
        );
        const shrinesAfterBattle = [1, 2, 3].filter(
          (id) =>
            defeatedBosses.includes(id) || curBattle.bossRegion === id,
        ).length;
        setBountyProgress((prev) => {
          const norm = normalizeBountyProgress(prev);
          const nextRepProg = {...(norm.repeatableProgress ?? {})};
          const addR1 = !isOceanFight && curBattle.region === 1 ? defeatedCount : 0;
          const addR2 = !isOceanFight && curBattle.region === 2 ? defeatedCount : 0;
          const addR3 = !isOceanFight && curBattle.region === 3 ? defeatedCount : 0;
          const addOcean = isOceanFight ? defeatedCount : 0;

          for (const b of GUILD_BOUNTIES) {
            if (!b.repeatable || !isBountyUnlocked(b, shrinesAfterBattle)) {
              continue;
            }
            const delta =
              b.kind === 'kills_r1'
                ? addR1
                : b.kind === 'kills_r2'
                  ? addR2
                  : b.kind === 'kills_r3'
                    ? addR3
                    : b.kind === 'kills_ocean'
                      ? addOcean
                      : 0;
            if (delta > 0) {
              nextRepProg[b.id] = (nextRepProg[b.id] ?? 0) + delta;
            }
          }

          return {
            ...norm,
            killsR1: norm.killsR1 + addR1,
            killsR2: norm.killsR2 + addR2,
            killsR3: (norm.killsR3 ?? 0) + addR3,
            killsOcean: (norm.killsOcean ?? 0) + addOcean,
            repeatableProgress: nextRepProg,
          };
        });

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
        let nextSecretBosses = defeatedSecretBosses;
        let nextGearStash = gearStash;
        if (curBattle.secretBossId) {
          const sb = SECRET_BOSSES[curBattle.secretBossId];
          clearedSecretBossName = sb.name;
          nextSecretBosses = defeatedSecretBosses.includes(sb.id)
            ? defeatedSecretBosses
            : [...defeatedSecretBosses, sb.id];
          setDefeatedSecretBosses(nextSecretBosses);
          nextGearStash = {...gearStash};
          for (const wId of sb.dropWeaponIds) {
            nextGearStash[wId] = (nextGearStash[wId] ?? 0) + 1;
            const g = ARMORY_GEAR.find((item) => item.id === wId);
            if (g) droppedItems.push(g.name);
          }
          setGearStash(nextGearStash);
        }

        // Guaranteed rare accessory drop for Roaming Overworld Elites
        let clearedRoamingEliteName: string | null = null;
        if (curBattle.roamingEliteId) {
          const rElite = ROAMING_OVERWORLD_ELITES.find(
            (el) => el.id === curBattle.roamingEliteId,
          );
          if (rElite) {
            clearedRoamingEliteName = rElite.name;
            nextGearStash = {...nextGearStash};
            nextGearStash[rElite.rewardGearId] =
              (nextGearStash[rElite.rewardGearId] ?? 0) + 1;
            setGearStash(nextGearStash);
            const gDef = ARMORY_GEAR.find((g) => g.id === rElite.rewardGearId);
            if (gDef) droppedItems.push(gDef.name);
          }
        }

        // Mark Gilded Mimic chest as opened & award unique accessory trophy
        let clearedMimic = false;
        if (curBattle.mimicChestId) {
          clearedMimic = true;
          const cId = curBattle.mimicChestId;
          setOpenedChests((prev) =>
            prev.includes(cId) ? prev : [...prev, cId],
          );
          setBountyProgress((prev) => ({
            ...prev,
            chestsOpened: prev.chestsOpened + 1,
          }));
          if (curBattle.mimicRewardGearId) {
            nextGearStash = {...nextGearStash};
            nextGearStash[curBattle.mimicRewardGearId] =
              (nextGearStash[curBattle.mimicRewardGearId] ?? 0) + 1;
            setGearStash(nextGearStash);
            const gDef = ARMORY_GEAR.find(
              (g) => g.id === curBattle.mimicRewardGearId,
            );
            if (gDef) droppedItems.push(gDef.name);
          }
          if (
            curBattle.mimicRewardItemId &&
            curBattle.mimicRewardItemCount &&
            curBattle.mimicRewardItemCount > 0
          ) {
            const mItemId = curBattle.mimicRewardItemId;
            const mCount = curBattle.mimicRewardItemCount;
            setInventory((prev) => ({
              ...prev,
              [mItemId]: (prev[mItemId] ?? 0) + mCount,
            }));
            const itDef = APOTHECARY_ITEMS.find((it) => it.id === mItemId);
            if (itDef) {
              droppedItems.push(`${mCount}x ${itDef.name}`);
            }
          }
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
        let nextDefeatedBosses = defeatedBosses;
        if (bossCleared) {
          nextDefeatedBosses = defeatedBosses.includes(bossCleared)
            ? defeatedBosses
            : [...defeatedBosses, bossCleared];
          if (
            bossCleared <= 3 &&
            [1, 2, 3].every((id) => nextDefeatedBosses.includes(id)) &&
            !upgradedParty.every((h) => h.promoted)
          ) {
            unlockedPromotionNow = true;
          }
          setDefeatedBosses(nextDefeatedBosses);
          if (bossCleared === 4) {
            isFinalWin = true;
          }
        }

        // Persist Secret Boss rewards (frostbrand_blade, coral_scepter, ultimates) + Bestiary Phase 2 intel immediately!
        if (curBattle.secretBossId) {
          const sb = SECRET_BOSSES[curBattle.secretBossId];
          saveGameToLocal({
            kind: 'auto',
            locationLabel: sb.title,
            partyOverride: upgradedParty,
            goldOverride: nextGoldTotal,
            gearStashOverride: nextGearStash,
            defeatedSecretBossesOverride: nextSecretBosses,
            bestiaryOverride: nextBestiary,
            battlesWonOverride: nextBattlesWonTotal,
            scoreOverride: nextScoreTotal,
            wellRestedBattlesOverride: nextWellRested,
          });
        }

        if (isFinalWin) {
          clearPhase2Callout();
          const townPos: PlayerMapPos = {x: 0, z: 9.5, rotY: 0};
          setVictoryCrowned(true);
          setAirshipPos(DEFAULT_AIRSHIP_POS);
          setActiveVehicle('none');
          setVehicleStatus({canDockBeach: false, canLandGrass: false});
          saveGameToLocal({
            kind: 'auto',
            locationLabel: 'Alderbrook · Crowned',
            partyOverride: upgradedParty,
            goldOverride: nextGoldTotal,
            regionOverride: 'town',
            victoryCrownedOverride: true,
            playerPosOverride: townPos,
            defeatedBossesOverride: nextDefeatedBosses,
            bestiaryOverride: nextBestiary,
            battlesWonOverride: nextBattlesWonTotal,
            scoreOverride: nextScoreTotal,
            wellRestedBattlesOverride: nextWellRested,
            activeVehicleOverride: 'none',
            airshipPosOverride: DEFAULT_AIRSHIP_POS,
          });
          setGameState((prev) => ({
            ...prev,
            score: nextScoreTotal,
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

        // Let the Battle/Boss loop finish its immediate 180ms fade-out before sounding the victory stinger
        const playLevelFanfare = Boolean(
          leveledUpNames.length > 0 ||
            bossCleared ||
            clearedSecretBossName ||
            completedQuestHunt,
        );
        window.setTimeout(() => {
          if (playLevelFanfare) {
            gameAudio.playLevelUpFanfare();
          } else {
            gameAudio.playVictoryFanfare();
          }
        }, 180);

        const winLog = clearedSecretBossName
          ? `SECRET BOSS VANQUISHED! ${clearedSecretBossName} dropped ${droppedItems.join(' & ')} into your Stash!`
          : clearedMimic
            ? `GILDED MIMIC DEFEATED! Looted ${totalGold}g & ${droppedItems.join(' + ')}!`
            : clearedRoamingEliteName
              ? `ELITE DEFEATED! ${clearedRoamingEliteName} dropped ${totalGold}g & ${droppedItems.join(' + ')}!`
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
                            : `Victory! Earned ${totalGold}g, ${totalXp} XP${hadWellRested ? ' (+10% Well Rested)' : ''}, and +${totalScore} Valor!`;
        preBattleInventoryRef.current = null;
        triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleWin);
        battleInputLockUntilRef.current = performance.now() + 260;
        setBattle({
          ...curBattle,
          enemies: nextEnemies,
          phase: 'VICTORY_BANNER',
          pendingAction: null,
          vfx: null,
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
        clearAllGameplayInputs(220);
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
        // New round: decrement buffs, defending flags & temporary elemental combo setup tags
        updatedParty = updatedParty.map((h) => ({
          ...h,
          defending: false,
          atkBuffTurns: Math.max(0, h.atkBuffTurns - 1),
          defBuffTurns: Math.max(0, h.defBuffTurns - 1),
        }));
        updatedEnemies = updatedEnemies.map((en) => tickEnemySetupTags(en));
        order = computeTurnOrder(updatedParty, updatedEnemies);
        cursor = 0;
      }

      const nextActor = order[cursor];
      if (!nextActor) {
        // Defensive fallback if turnOrder ever came back empty
        clearAllGameplayInputs(220);
        setParty(updatedParty);
        setBattle(null);
        setMode('EXPLORE');
        return;
      }
      setParty(updatedParty);
      setBattleWithTransitionLock(
        {
          ...curBattle,
          enemies: updatedEnemies,
          turnOrder: order,
          turnCursor: cursor,
          phase: nextActor.side === 'hero' ? 'PLAYER_MENU' : 'ENEMY_TURN',
          pendingAction: null,
          vfx: null,
          resolvingId: undefined,
          resolvingStartedAt: undefined,
        },
        nextActor.side === 'hero' ? 170 : 0,
      );
    },
    [
      gold,
      battlesWon,
      bestiary,
      gearStash,
      defeatedBosses,
      defeatedSecretBosses,
      activatedDungeonSwitches,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      saveGameToLocal,
      clearBattleTimers,
      clearTransientBattleOverlays,
      clearPhase2Callout,
      clearAllGameplayInputs,
      setBattleWithTransitionLock,
      triggerDangerGrace,
    ],
  );

  // Stable refs for combat callbacks so timers NEVER cancel/restart when unrelated UI state ticks
  const advanceTurnRef = useRef(advanceTurn);
  advanceTurnRef.current = advanceTurn;
  const triggerHeavyImpactFlashRef = useRef(triggerHeavyImpactFlash);
  triggerHeavyImpactFlashRef.current = triggerHeavyImpactFlash;
  const triggerPhase2CalloutRef = useRef(triggerPhase2Callout);
  triggerPhase2CalloutRef.current = triggerPhase2Callout;

  // Automated enemy turn execution (transitions ENEMY_TURN -> RESOLVING once)
  const battlePhase = battle?.phase;
  const battleTurnCursor = battle?.turnCursor;
  const battleVfxId = battle?.vfx?.id;
  const battleResolvingId = battle?.resolvingId ?? 0;

  useEffect(() => {
    if (mode !== 'BATTLE' || battlePhase !== 'ENEMY_TURN') return;
    if (isGameMenuOpen || isHowToPlayOpen || isPartyMenuOpen || isMapOpen) return;

    const timerId = window.setTimeout(() => {
      enemyTurnTimerRef.current = null;
      const curParty = partyRef.current;
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.phase !== 'ENEMY_TURN') return;

      const actor = curBattle.turnOrder[curBattle.turnCursor];
      if (!actor || actor.side !== 'enemy') {
        advanceTurnRef.current(curParty, curBattle.enemies, curBattle);
        return;
      }

      const enemyIdx = curBattle.enemies.findIndex((e) => e.uid === actor.id);
      const enemy = curBattle.enemies[enemyIdx];
      if (!enemy || enemy.hp <= 0) {
        advanceTurnRef.current(curParty, curBattle.enemies, curBattle);
        return;
      }

      const curSpeed = battleSpeedRef.current;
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
          const syncedOrder = pruneDefeatedFromTurnOrder(
            curBattle.turnOrder,
            curBattle.turnCursor,
            workingEnemies,
          );
          enterResolvingPhase({
            ...curBattle,
            enemies: workingEnemies,
            turnOrder: syncedOrder.turnOrder,
            turnCursor: syncedOrder.turnCursor,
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
        // Trigger Phase 2 awakening immediately if poison pushed a late-game boss to <= 50% HP
        if (shouldTriggerBossPhase2(activeEnemy)) {
          const isPromotedNow =
            curParty.length > 0 && curParty.every((h) => Boolean(h.promoted));
          const p2Spec = applyBossPhase2Transition(activeEnemy, isPromotedNow);
          if (p2Spec) {
            gameAudio.playStoneGrind();
            gameAudio.playBossChargeTelegraph();
            triggerHeavyImpactFlashRef.current('rgba(232, 121, 249, 0.42)', true);
            triggerPhase2CalloutRef.current(activeEnemy.name, p2Spec);
            setBestiary((prev) => {
              const cur = prev[activeEnemy.templateId] ?? {seen: 1, defeated: 0};
              return {
                ...prev,
                [activeEnemy.templateId]: {...cur, phase2Seen: true},
              };
            });
            const p2Log = `★ PHASE 2: ${activeEnemy.name} — ${p2Spec.phase2Title}! ${p2Spec.bannerText}`;
            const vfxId = ++vfxIdRef.current;
            enterResolvingPhase({
              ...curBattle,
              enemies: workingEnemies,
              log: p2Log,
              logHistory: appendBattleLog(curBattle.logHistory, p2Log),
              vfx: {
                id: vfxId,
                actorSide: 'enemy',
                actorIndex: enemyIdx,
                targetSide: 'enemy',
                targetIndex: enemyIdx,
                color: p2Spec.auraColor,
                kind: 'buff',
                text: `PHASE 2 · SHIELD ${p2Spec.maxShields}`,
                textColor: '#fde047',
                timestamp: performance.now(),
                impactTier: 'heavy',
                impactTag: 'PHASE2',
                phaseShiftTitle: p2Spec.phase2Title,
                hitStopMs: curSpeed === 2 ? 95 : 150,
              },
            });
            return;
          }
        }
      }

      // Shield Broken enemy skips its turn and restores shields after recovering.
      // Secret Superbosses rotate their elemental weaknesses & resistances on recovery!
      if (activeEnemy.brokenTurns > 0) {
        activeEnemy.brokenTurns -= 1;
        let shifted: {label: string; weaknesses: ElementType[]; resistances: ElementType[]} | null =
          null;
        if (activeEnemy.brokenTurns <= 0) {
          activeEnemy.shields = activeEnemy.maxShields;
          shifted = rotateBossWeaknesses(activeEnemy);
        }
        const stunLog = shifted
          ? `${activeEnemy.name} recovers & SHIFTS to ${shifted.label}! Weak: ${shifted.weaknesses.map((w) => ELEMENT_LABELS[w]).join(', ')} · Resist: ${shifted.resistances.map((r) => ELEMENT_LABELS[r]).join(', ')}!`
          : `${activeEnemy.name} is Shield Broken and loses its turn!`;
        const vfxId = ++vfxIdRef.current;
        if (shifted) {
          gameAudio.playStoneGrind();
          gameAudio.playBossChargeTelegraph();
          triggerHeavyImpactFlashRef.current('rgba(56, 189, 248, 0.3)');
        } else {
          gameAudio.playShieldBlock();
        }
        enterResolvingPhase({
          ...curBattle,
          enemies: workingEnemies,
          log: stunLog,
          logHistory: appendBattleLog(curBattle.logHistory, stunLog),
          vfx: {
            id: vfxId,
            actorSide: 'enemy',
            actorIndex: enemyIdx,
            targetSide: 'enemy',
            targetIndex: enemyIdx,
            color: shifted ? '#38bdf8' : '#fb923c',
            kind: 'buff',
            text: shifted ? `SHIFT: ${shifted.label.toUpperCase()}` : 'STUNNED',
            textColor: shifted ? '#fde047' : '#fb923c',
            timestamp: performance.now(),
            impactTier: shifted ? 'heavy' : 'normal',
            impactTag: shifted ? 'SHIFT' : undefined,
          },
        });
        return;
      }

      // Support Mob AI: Crypt Acolyte (Healer) & Fenshade Banshee (Shield Buffer)
      if (activeEnemy.supportRole === 'healer') {
        const woundedAllies = workingEnemies
          .map((e, i) => ({e, i, pct: e.hp / Math.max(1, e.maxHp)}))
          .filter(({e, pct}) => e.hp > 0 && pct < 0.78)
          .sort((a, b) => a.pct - b.pct);
        if (woundedAllies.length > 0 && Math.random() < 0.75) {
          const target = woundedAllies[0];
          const healAmt = Math.max(22, Math.round(target.e.maxHp * 0.22));
          target.e.hp = Math.min(target.e.maxHp, target.e.hp + healAmt);
          if (target.e.brokenTurns <= 0 && target.e.shields < target.e.maxShields) {
            target.e.shields += 1;
          }
          gameAudio.playPotionGulp();
          const vfxId = ++vfxIdRef.current;
          const healLog = `${activeEnemy.name} casts Grave Mend on ${target.e.name} (+${healAmt} HP & +1 Shield)!`;
          enterResolvingPhase({
            ...curBattle,
            enemies: workingEnemies,
            log: healLog,
            logHistory: appendBattleLog(curBattle.logHistory, healLog),
            vfx: {
              id: vfxId,
              actorSide: 'enemy',
              actorIndex: enemyIdx,
              targetSide: 'enemy',
              targetIndex: target.i,
              color: '#4ade80',
              kind: 'heal',
              text: `+${healAmt} HP`,
              textColor: '#4ade80',
              timestamp: performance.now(),
            },
          });
          return;
        }
      } else if (activeEnemy.supportRole === 'buffer') {
        const crackedAllies = workingEnemies.filter(
          (e) => e.hp > 0 && e.brokenTurns <= 0 && e.shields < e.maxShields,
        );
        if (crackedAllies.length > 0 && Math.random() < 0.65) {
          let totalRegen = 0;
          crackedAllies.forEach((ally) => {
            ally.shields = Math.min(ally.maxShields, ally.shields + 1);
            const regen = Math.max(12, Math.round(ally.maxHp * 0.1));
            ally.hp = Math.min(ally.maxHp, ally.hp + regen);
            totalRegen += regen;
          });
          gameAudio.playPowerupChime();
          const vfxId = ++vfxIdRef.current;
          const buffLog = `${activeEnemy.name} weaves Mire Shroud! Allies recover +1 Shield & Regen (+${totalRegen} HP)!`;
          enterResolvingPhase({
            ...curBattle,
            enemies: workingEnemies,
            log: buffLog,
            logHistory: appendBattleLog(curBattle.logHistory, buffLog),
            vfx: {
              id: vfxId,
              actorSide: 'enemy',
              actorIndex: enemyIdx,
              targetSide: 'enemy',
              targetIndex: 'all',
              color: '#4ade80',
              kind: 'buff',
              text: '+1 SHIELD & REGEN',
              textColor: '#86efac',
              timestamp: performance.now(),
            },
          });
          return;
        }
      }

      const livingIndices = curParty
        .map((h, i) => (h.hp > 0 ? i : -1))
        .filter((i) => i >= 0);
      if (livingIndices.length === 0) {
        advanceTurnRef.current(curParty, workingEnemies, curBattle);
        return;
      }

      // Boss Charge Telegraph: warns 1 turn ahead before heavy party-wide AoE (or Phase 2 Signature Ultimate)!
      const wasCharging = Boolean(activeEnemy.chargingSpecial);
      if (
        activeEnemy.isBoss &&
        !wasCharging &&
        Math.random() < activeEnemy.specialChance
      ) {
        activeEnemy.chargingSpecial = true;
        const isP2Charge = activeEnemy.phase === 2;
        const telegraphLog = isP2Charge
          ? `CRITICAL WARNING! [Phase 2] ${activeEnemy.name} charges ${activeEnemy.specialName}! Break its ${activeEnemy.shields} Shields or brace with Aegis/Defend!`
          : `WARNING! ${activeEnemy.name} is charging ${activeEnemy.specialName}! Brace with Defend or Aegis!`;
        const vfxId = ++vfxIdRef.current;
        gameAudio.playBossChargeTelegraph();
        if (isP2Charge) {
          triggerHeavyImpactFlashRef.current('rgba(232, 121, 249, 0.24)');
        }
        enterResolvingPhase({
          ...curBattle,
          enemies: workingEnemies,
          log: telegraphLog,
          logHistory: appendBattleLog(curBattle.logHistory, telegraphLog),
          vfx: {
            id: vfxId,
            actorSide: 'enemy',
            actorIndex: enemyIdx,
            targetSide: 'enemy',
            targetIndex: enemyIdx,
            color: isP2Charge
              ? (activeEnemy.phase2AuraColor ?? '#e879f9')
              : '#f97316',
            kind: 'buff',
            text: isP2Charge ? 'PHASE 2 CHARGE!' : 'CHARGING!',
            textColor: isP2Charge ? '#fde047' : '#fb923c',
            timestamp: performance.now(),
            impactTier: isP2Charge ? 'heavy' : 'normal',
          },
        });
        return;
      }

      const isBossAoe = activeEnemy.isBoss && wasCharging;
      const isPhase2Ultimate = isBossAoe && activeEnemy.phase === 2;
      if (wasCharging) {
        activeEnemy.chargingSpecial = false;
      }
      const useSpecial =
        isBossAoe ||
        (!activeEnemy.isBoss && Math.random() < activeEnemy.specialChance);
      const dmgScale =
        getConfig('enemyDamageMultiplier') * (assistOnRef.current ? 0.8 : 1.0);
      const mpDrainAmt = isPhase2Ultimate ? (activeEnemy.phase2MpDrain ?? 0) : 0;

      const enemySpecialElement: ElementType | undefined = isPhase2Ultimate
        ? (activeEnemy.phase2UltimateElement ?? 'fire')
        : useSpecial
          ? activeEnemy.templateId === 'drake' ||
            activeEnemy.templateId === 'wyvern_boss' ||
            activeEnemy.templateId === 'overlord_boss' ||
            activeEnemy.templateId === 'cinder_wyrm' ||
            activeEnemy.templateId === 'cinder_rat' ||
            activeEnemy.templateId === 'cinder_spider' ||
            activeEnemy.templateId === 'cinder_slime' ||
            activeEnemy.templateId === 'magma_ooze' ||
            activeEnemy.templateId === 'cinder_wraith' ||
            activeEnemy.templateId === 'cerberus_red'
            ? 'fire'
            : activeEnemy.templateId === 'frost_stalker' ||
                activeEnemy.templateId === 'frost_sovereign_boss' ||
                activeEnemy.templateId === 'frost_wyrm' ||
                activeEnemy.templateId === 'boneworm_blue' ||
                activeEnemy.templateId === 'frost_spider' ||
                activeEnemy.templateId === 'frost_wolf' ||
                activeEnemy.templateId === 'frost_slime' ||
                activeEnemy.templateId === 'frost_wraith' ||
                activeEnemy.templateId === 'cerberus_white'
              ? 'ice'
              : activeEnemy.templateId === 'slime' ||
                  activeEnemy.templateId === 'moss_boss' ||
                  activeEnemy.templateId === 'kraken_spawn' ||
                  activeEnemy.templateId === 'abyssal_leviathan_boss' ||
                  activeEnemy.templateId === 'briar_wyrm' ||
                  activeEnemy.templateId === 'boneworm_green' ||
                  activeEnemy.templateId === 'boneworm_black' ||
                  activeEnemy.templateId === 'boneworm_white' ||
                  activeEnemy.templateId === 'plague_rat' ||
                  activeEnemy.templateId === 'venom_scorpion' ||
                  activeEnemy.templateId === 'moss_spider' ||
                  activeEnemy.templateId === 'mire_ooze' ||
                  activeEnemy.templateId === 'ooze_black' ||
                  activeEnemy.templateId === 'mire_wraith' ||
                  activeEnemy.templateId === 'void_wraith' ||
                  activeEnemy.templateId === 'void_spider' ||
                  activeEnemy.templateId === 'void_scorpion' ||
                  activeEnemy.templateId === 'cerberus_green' ||
                  activeEnemy.templateId === 'cerberus_black'
                ? 'poison'
                : 'steel'
          : 'steel';
      const isPhysicalEnemyAttack = enemySpecialElement === 'steel';
      const wellRestedNow = wellRestedBattlesRef.current > 0;

      let logText = '';
      // Front Row (slotIndex 0–1) draws higher target weight than Back Row (slotIndex 2–3)
      let targetIdx: number | 'all' = pickWeightedEnemyTargetIndex(
        curParty,
        livingIndices,
      );

      const nextParty = curParty.map((h, i) => {
        if (h.hp <= 0) return h;
        if (!isBossAoe && i !== targetIdx) return h;
        const stats = getHeroTotalStats(h, wellRestedNow);
        const powerMult = isPhase2Ultimate
          ? (activeEnemy.phase2AoePowerMult ?? 1.72)
          : isBossAoe
            ? COMBAT_BALANCE_CONFIG.bossAoePowerMultiplier
            : useSpecial
              ? 1.28
              : 1.0;
        const raw =
          activeEnemy.atk * powerMult * dmgScale - stats.def * 0.55;
        const defendFactor = h.defending
          ? COMBAT_BALANCE_CONFIG.defendDamageMultiplier
          : 1.0;
        // Back Row heroes (slotIndex 2–3) take ~15% less physical damage
        const rowPhysFactor =
          isPhysicalEnemyAttack && getHeroFormationRow(h.slotIndex) === 'back'
            ? FORMATION_CONFIG.backRowPhysDamageMultiplier
            : 1.0;
        const dmg = Math.max(
          3,
          Math.round((raw + randomInt(-2, 3)) * defendFactor * rowPhysFactor),
        );
        const nextHp = Math.max(0, h.hp - dmg);
        const nextMp =
          mpDrainAmt > 0 && !h.defending && nextHp > 0
            ? Math.max(0, h.mp - mpDrainAmt)
            : h.mp;
        return {...h, hp: nextHp, mp: nextMp};
      });

      if (isBossAoe) {
        targetIdx = 'all';
        logText = isPhase2Ultimate
          ? `PHASE 2 ULTIMATE! ${activeEnemy.name} unleashes ${activeEnemy.specialName}${mpDrainAmt > 0 ? ` (-${mpDrainAmt} MP to unguarded heroes)` : ''}!`
          : `${activeEnemy.name} unleashes ${activeEnemy.specialName} on the whole party!`;
        gameAudio.playSpellCast();
        if (isPhase2Ultimate) {
          gameAudio.playShieldBreakShatter();
          triggerHeavyImpactFlashRef.current('rgba(244, 63, 94, 0.42)', true);
        }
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

      const vfxId = ++vfxIdRef.current;
      setParty(nextParty);
      enterResolvingPhase({
        ...curBattle,
        enemies: workingEnemies,
        log: logText,
        logHistory: appendBattleLog(curBattle.logHistory, logText),
        vfx: {
          id: vfxId,
          actorSide: 'enemy',
          actorIndex: enemyIdx,
          targetSide: 'hero',
          targetIndex: targetIdx,
          color: isPhase2Ultimate
            ? (activeEnemy.phase2AuraColor ?? activeEnemy.accentColor)
            : activeEnemy.accentColor,
          kind: useSpecial ? 'spell' : 'melee',
          element: enemySpecialElement,
          text: isBossAoe
            ? activeEnemy.specialName
            : `-${curParty[targetIdx as number].hp - nextParty[targetIdx as number].hp}`,
          textColor: isPhase2Ultimate ? '#fde047' : '#f87171',
          timestamp: performance.now(),
          impactTier: isPhase2Ultimate ? 'heavy' : 'normal',
          impactTag: isPhase2Ultimate ? 'ULTIMATE' : undefined,
          hitStopMs: isPhase2Ultimate ? (curSpeed === 2 ? 90 : 140) : 0,
        },
      });
    }, battleSpeed === 2 ? 230 : 480);

    enemyTurnTimerRef.current = timerId;
    return () => {
      window.clearTimeout(timerId);
      if (enemyTurnTimerRef.current === timerId) {
        enemyTurnTimerRef.current = null;
      }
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
    enterResolvingPhase,
  ]);

  // Unified post-action resolution timer + defensive watchdog:
  // - Never depends on `advanceTurn` or `playtimeSec` so 1-second playtime ticks CANNOT reset it!
  // - Computes remaining duration from `resolvingStartedAt` so toggling 1x/2x speed or briefly
  //   opening/closing a modal never restarts the full animation delay.
  // - Runs a lightweight watchdog interval to guarantee `'RESOLVING'` always exits cleanly.
  useEffect(() => {
    if (mode !== 'BATTLE' || battlePhase !== 'RESOLVING') return;
    if (isGameMenuOpen || isHowToPlayOpen || isPartyMenuOpen || isMapOpen) return;

    const initialBattle = battleRef.current;
    if (!initialBattle || initialBattle.phase !== 'RESOLVING') return;

    const expectedResolvingId = initialBattle.resolvingId ?? 0;
    const expectedVfxId = initialBattle.vfx?.id ?? 0;
    const startedAt =
      initialBattle.resolvingStartedAt ??
      initialBattle.vfx?.timestamp ??
      performance.now();
    const targetDurationMs = computeBattleResolutionDurationMs(
      initialBattle.vfx,
      battleSpeed,
    );
    const watchdogCeilingMs = computeBattleResolutionWatchdogMs(
      initialBattle.vfx,
      battleSpeed,
    );

    const elapsedMs = Math.max(0, performance.now() - startedAt);
    const remainingMs = Math.max(40, targetDurationMs - elapsedMs);
    let completed = false;

    const finishResolution = (fromWatchdog: boolean) => {
      if (completed) return;
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.phase !== 'RESOLVING') {
        completed = true;
        return;
      }
      if (
        expectedResolvingId > 0 &&
        (curBattle.resolvingId ?? 0) !== expectedResolvingId
      ) {
        completed = true;
        return;
      }
      if (
        expectedResolvingId === 0 &&
        expectedVfxId > 0 &&
        (curBattle.vfx?.id ?? 0) !== expectedVfxId
      ) {
        completed = true;
        return;
      }
      completed = true;
      if (fromWatchdog) {
        console.warn(
          '[Battle] Defensive watchdog recovered stalled RESOLVING phase:',
          curBattle.log,
        );
      }
      advanceTurnRef.current(partyRef.current, curBattle.enemies, curBattle);
    };

    const timerId = window.setTimeout(() => {
      resolvingTimerRef.current = null;
      finishResolution(false);
    }, remainingMs);
    resolvingTimerRef.current = timerId;

    // Defensive watchdog: guarantees no AoE, ultimate cut-in, or hit-stop can ever hang in RESOLVING
    const resumedAt = performance.now();
    const maxUnpausedWaitMs = Math.max(
      remainingMs + 750,
      watchdogCeilingMs - elapsedMs,
    );
    const watchdogId = window.setInterval(() => {
      if (completed) return;
      if (performance.now() - resumedAt >= maxUnpausedWaitMs) {
        finishResolution(true);
      }
    }, 300);
    resolvingWatchdogRef.current = watchdogId;

    return () => {
      completed = true;
      window.clearTimeout(timerId);
      if (resolvingTimerRef.current === timerId) {
        resolvingTimerRef.current = null;
      }
      window.clearInterval(watchdogId);
      if (resolvingWatchdogRef.current === watchdogId) {
        resolvingWatchdogRef.current = null;
      }
    };
  }, [
    mode,
    battlePhase,
    battleResolvingId,
    battleVfxId,
    battleSpeed,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
  ]);

  const activeBattleHero = useMemo(() => {
    if (!battle) return null;
    const entry = battle.turnOrder[battle.turnCursor];
    if (!entry || entry.side !== 'hero') return null;
    return party.find((h) => h.id === entry.id) ?? null;
  }, [battle, party]);

  // Reset command cursor cleanly to Attack on each new hero turn & clear stale enemy hovers/skill previews
  useEffect(() => {
    if (mode !== 'BATTLE' || !battle) {
      setHoveredBattleEnemyIdx(null);
      setInspectedSkillId(null);
      return;
    }
    if (battlePhase === 'PLAYER_MENU') {
      setFocusedBattleCmd('attack');
      setInspectedSkillId(null);
    }
  }, [mode, battlePhase, battleTurnCursor, battle]);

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
      const isPlayerTurnPhase =
        curBattle.phase === 'PLAYER_MENU' ||
        curBattle.phase === 'SELECT_SKILL' ||
        curBattle.phase === 'SELECT_ITEM' ||
        curBattle.phase === 'SELECT_TARGET';
      if (!isPlayerTurnPhase || curBattle.vfx) return;
      const heroIdx = curParty.findIndex((h) => h.id === activeBattleHero.id);
      if (heroIdx < 0 || curParty[heroIdx].hp <= 0) return;
      battleInputLockUntilRef.current = performance.now() + 260;

      const stats = getHeroTotalStats(
        activeBattleHero,
        wellRestedBattlesRef.current > 0,
      );
      let nextParty = curParty.map((h) => ({...h}));
      let nextEnemies: BattleEnemy[] = curBattle.enemies.map((e) => ({
        ...e,
        setupTags: e.setupTags ? {...e.setupTags} : {},
      }));
      let log = '';
      let bossChargeDisrupted = false;
      const comboResult: {
        combo: ComboDef | null;
        detail: string;
        partyMpGranted: boolean;
        partyHpGranted: boolean;
        venomFlareTriggered: boolean;
      } = {
        combo: null,
        detail: '',
        partyMpGranted: false,
        partyHpGranted: false,
        venomFlareTriggered: false,
      };
      let vfx: BattleState['vfx'] = null;
      const vfxId = ++vfxIdRef.current;

      // Helper to execute a matched Cross-Class / Elemental Combo cleanly on a target enemy
      const applyComboBonus = (
        combo: ComboDef,
        consumedTag: 'burn' | 'chill' | 'sanctified' | 'venom',
        targetEnemy: BattleEnemy,
        primaryDmg: number,
        flags: {
          shieldCracked: boolean;
          shieldBroken: boolean;
        },
      ): number => {
        const isSecondHeroFollowUp = Boolean(
          targetEnemy.lastElementByHeroId &&
            targetEnemy.lastElementByHeroId !== activeBattleHero.id,
        );
        const isVenomDetonation = combo.id === 'venom_detonation';
        consumeEnemySetupTag(targetEnemy, consumedTag, isVenomDetonation);
        // Track discovered combo reaction in Guild Ledger (Lore tab)
        if (!discoveredCombosRef.current.includes(combo.id)) {
          const nextDisc = [...discoveredCombosRef.current, combo.id];
          discoveredCombosRef.current = nextDisc;
          setDiscoveredCombos(nextDisc);
        }
        if (!comboResult.combo) {
          comboResult.combo = combo;
        }
        const chainSuffix = isSecondHeroFollowUp ? ' · Chain!' : '';
        if (combo.id === 'shatter_strike') {
          const bonusDmg = Math.max(12, Math.round(primaryDmg * 0.25));
          targetEnemy.hp = Math.max(0, targetEnemy.hp - bonusDmg);
          comboResult.detail = `+${bonusDmg} Crit Shatter (1.25x)!${chainSuffix}`;
          return bonusDmg;
        }
        if (combo.id === 'venom_detonation') {
          const sh = stripEnemyShieldDirect(targetEnemy, 1);
          if (sh.shieldCracked) flags.shieldCracked = true;
          if (sh.shieldBroken) flags.shieldBroken = true;
          if (sh.bossChargeDisrupted) bossChargeDisrupted = true;
          const selfBurst = Math.max(10, Math.round(primaryDmg * 0.25));
          targetEnemy.hp = Math.max(0, targetEnemy.hp - selfBurst);
          let flareTotal = selfBurst;
          if (!comboResult.venomFlareTriggered) {
            comboResult.venomFlareTriggered = true;
            const flareDmg = Math.max(
              18,
              Math.round(primaryDmg * 0.25 + activeBattleHero.level * 4 + 8),
            );
            nextEnemies.forEach((other) => {
              if (other.hp <= 0) return;
              other.hp = Math.max(0, other.hp - flareDmg);
              flareTotal += flareDmg;
            });
            comboResult.detail = `1 PSN turn used: +${selfBurst} burst, AoE -${flareDmg} & -1 Shield!${chainSuffix}`;
          }
          return flareTotal;
        }
        if (combo.id === 'sanctified_volley') {
          const sh = stripEnemyShieldDirect(targetEnemy, 1);
          if (sh.shieldCracked) flags.shieldCracked = true;
          if (sh.shieldBroken) flags.shieldBroken = true;
          if (sh.bossChargeDisrupted) bossChargeDisrupted = true;
          if (!comboResult.partyMpGranted) {
            comboResult.partyMpGranted = true;
            nextParty = nextParty.map((h) =>
              h.hp > 0 ? {...h, mp: Math.min(h.maxMp, h.mp + 6)} : h,
            );
          }
          comboResult.detail = `-1 Extra Shield & +6 Party MP!${chainSuffix}`;
          return 0;
        }
        if (combo.id === 'thermal_shock') {
          const bonusDmg = Math.max(10, Math.round(primaryDmg * 0.32));
          targetEnemy.hp = Math.max(0, targetEnemy.hp - bonusDmg);
          const sh = stripEnemyShieldDirect(targetEnemy, 1);
          if (sh.shieldCracked) flags.shieldCracked = true;
          if (sh.shieldBroken) flags.shieldBroken = true;
          if (sh.bossChargeDisrupted) bossChargeDisrupted = true;
          comboResult.detail = `+${bonusDmg} Shock DMG & -1 Shield!${chainSuffix}`;
          return bonusDmg;
        }
        // radiant_judgment
        const bonusDmg = Math.max(10, Math.round(primaryDmg * 0.3));
        targetEnemy.hp = Math.max(0, targetEnemy.hp - bonusDmg);
        if (!comboResult.partyHpGranted) {
          comboResult.partyHpGranted = true;
          nextParty = nextParty.map((h) =>
            h.hp > 0 ? {...h, hp: Math.min(h.maxHp, h.hp + 18)} : h,
          );
        }
        comboResult.detail = `+${bonusDmg} Holy Burst & +18 Party HP!${chainSuffix}`;
        return bonusDmg;
      };

      if (action.type === 'flee') {
        if (curBattle.isBoss) {
          gameAudio.playErrorBuzz();
          setBattle({...curBattle, log: 'Cannot flee from a Boss Shrine battle!'});
          return;
        }
        if (Math.random() < 0.72 || assistOnRef.current) {
          clearBattleTimers();
          clearTransientBattleOverlays();
          gameAudio.playConfirmSelect();
          triggerIrisWipe('#060a1f');
          clearAllGameplayInputs(260);
          preBattleInventoryRef.current = null;
          triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleFlee);
          setBattle(null);
          setMode('EXPLORE');
          showToast('Escaped safely from combat!');
          return;
        }
        gameAudio.playErrorBuzz();
        log = `${activeBattleHero.name} tried to flee, but monsters cut off the path!`;
      } else if (action.type === 'defend') {
        const defendMp = COMBAT_BALANCE_CONFIG.defendMpRestore;
        nextParty[heroIdx].defending = true;
        nextParty[heroIdx].mp = Math.min(
          nextParty[heroIdx].maxMp,
          nextParty[heroIdx].mp + defendMp,
        );
        gameAudio.playShieldBlock();
        log = `${activeBattleHero.name} raises guard (+DEF, +${defendMp} MP)!`;
        vfx = {
          id: vfxId,
          actorSide: 'hero',
          actorIndex: heroIdx,
          targetSide: 'hero',
          targetIndex: heroIdx,
          color: '#60a5fa',
          kind: 'buff',
          text: `GUARD +${defendMp} MP`,
          textColor: '#93c5fd',
          timestamp: performance.now(),
        };
      } else if (action.type === 'attack') {
        const enemy = nextEnemies[action.enemyIdx];
        if (!enemy || enemy.hp <= 0) return;
        const crystalWarded =
          enemy.templateId === 'overlord_boss' &&
          enemy.phase === 2 &&
          hasLivingAbyssalCrystals(nextEnemies);
        const attackComboMatch =
          enemy.brokenTurns > 0 &&
          (activeBattleHero.classId === 'fighter' ||
            activeBattleHero.classId === 'paladin')
            ? matchComboForTarget(
                activeBattleHero.classId,
                {
                  kind: 'skill',
                  skill: {
                    id: 'basic_strike',
                    name: 'Strike',
                    mpCost: 0,
                    power: 1.0,
                    kind: 'physical',
                    target: 'single_enemy',
                    element: 'steel',
                    vfxColor: '#fde047',
                    description: '',
                  },
                },
                enemy,
              )
            : null;
        const crit =
          Boolean(attackComboMatch?.combo.id === 'shatter_strike') ||
          Math.random() < (activeBattleHero.classId === 'rogue' ? 0.3 : 0.14);
        const {
          mult,
          tag,
          shieldCracked,
          shieldBroken,
          bossChargeDisrupted: disrupted,
        } = applyEnemyShieldHit(enemy, 'steel', 1, crystalWarded);
        if (disrupted) bossChargeDisrupted = true;
        const breakMult =
          enemy.brokenTurns > 0
            ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
            : 1.0;
        const crystalDmgMult = crystalWarded
          ? 0.6
          : enemy.crystalsBrokenBurst
            ? 1.5
            : 1.0;
        const baseDmg = Math.max(
          5,
          Math.round(
            (stats.atk *
              (crit ? COMBAT_BALANCE_CONFIG.critBasicMultiplier : 1.02) -
              enemy.def * 0.45 +
              randomInt(-2, 3)) *
              mult *
              breakMult *
              crystalDmgMult,
          ),
        );
        enemy.hp = Math.max(0, enemy.hp - baseDmg);
        const shieldFlags = {shieldCracked, shieldBroken};
        let totalDmg = baseDmg;
        if (attackComboMatch) {
          totalDmg += applyComboBonus(
            attackComboMatch.combo,
            attackComboMatch.consumedTag,
            enemy,
            baseDmg,
            shieldFlags,
          );
        }
        recordEnemyElementApplied(enemy, 'steel', activeBattleHero.id);
        const activeCombo = comboResult.combo;
        const hasCombo = Boolean(activeCombo);
        gameAudio.playSwordSlash();
        const isHeavy = crit || tag === 'WEAK' || shieldFlags.shieldBroken || hasCombo;
        if (isHeavy) {
          if (shieldFlags.shieldBroken) {
            gameAudio.playShieldBreakShatter();
          } else if (shieldFlags.shieldCracked) {
            gameAudio.playShieldCrack();
          } else {
            gameAudio.playWeaknessHit();
          }
          if (hasCombo) {
            gameAudio.playPowerupChime();
          }
          triggerHeavyImpactFlash(
            disrupted
              ? 'rgba(251, 146, 60, 0.42)'
              : hasCombo
                ? 'rgba(56, 189, 248, 0.34)'
                : shieldFlags.shieldBroken
                  ? 'rgba(251, 146, 60, 0.32)'
                  : 'rgba(253, 224, 71, 0.24)',
          );
        }
        if (activeCombo) {
          triggerComboCallout(
            activeCombo,
            comboResult.detail,
            activeBattleHero.name,
          );
        }
        const suffix = activeCombo
          ? ` (COMBO: ${activeCombo.name}!)`
          : disrupted
            ? ' (SHIELD BREAK!)'
            : shieldFlags.shieldBroken
              ? ' (SHIELD BREAK!)'
              : crystalWarded
                ? ' (CRYSTAL WARD)'
                : enemy.crystalsBrokenBurst
                  ? ' (1.5x BURST!)'
                  : crit
                    ? ' CRIT!'
                    : tag === 'WEAK'
                      ? ' (WEAK!)'
                      : ' dmg!';
        log = `${activeBattleHero.name} strikes ${enemy.name} for ${totalDmg}${suffix}`;
        vfx = {
          id: vfxId,
          actorSide: 'hero',
          actorIndex: heroIdx,
          targetSide: 'enemy',
          targetIndex: action.enemyIdx,
          color: activeCombo?.accentColor ?? (isHeavy ? '#fde047' : '#f8fafc'),
          kind: 'melee',
          element: 'steel',
          text: activeCombo
            ? `${activeCombo.shortTag}! -${totalDmg}`
            : disrupted
              ? `CHARGE DISRUPTED! -${totalDmg}`
              : shieldFlags.shieldBroken
                ? `SHIELD BREAK! -${totalDmg}`
                : crit
                  ? `CRIT -${totalDmg}!`
                  : tag === 'WEAK'
                    ? `WEAK! -${totalDmg}`
                    : `-${totalDmg}`,
          textColor: isHeavy ? '#fde047' : '#ffffff',
          timestamp: performance.now(),
          impactTier: isHeavy ? 'heavy' : 'normal',
          impactTag: activeCombo
            ? 'COMBO'
            : shieldFlags.shieldBroken || tag === 'WEAK'
              ? 'BREAK'
              : crit
                ? 'CRIT'
                : undefined,
          hitStopMs:
            shieldFlags.shieldBroken || crit || hasCombo
              ? battleSpeed === 2
                ? 75
                : 120
              : tag === 'WEAK'
                ? battleSpeed === 2
                  ? 65
                  : 100
                : 0,
          comboId: activeCombo?.id,
          comboName: activeCombo?.name,
          comboColor: activeCombo?.accentColor,
          comboSummary: comboResult.detail || undefined,
        };
      } else if (action.type === 'skill') {
        const sk = action.skill;
        const isUltimate = (sk.unlockLevel ?? 1) >= 4;
        const cutInDurationMs = isUltimate
          ? battleSpeed === 2
            ? 450
            : 800
          : 0;
        const ultFlashDelayMs = isUltimate
          ? Math.round(cutInDurationMs * 0.48)
          : 0;
        if (nextParty[heroIdx].mp < sk.mpCost) {
          gameAudio.playErrorBuzz();
          setBattle({...curBattle, log: `Not enough MP for ${sk.name}!`});
          return;
        }
        nextParty[heroIdx].mp -= sk.mpCost;
        if (isUltimate) {
          gameAudio.playLevelUpStinger();
          triggerUltimateCutIn(activeBattleHero, sk, cutInDurationMs, vfxId);
        }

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
            triggerHeavyImpactFlash(
              'rgba(253, 224, 71, 0.58)',
              true,
              ultFlashDelayMs,
            );
          }
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'hero',
            targetIndex: 'all',
            color: sk.vfxColor,
            kind: sk.id === 'divine_bastion' ? 'spell' : 'buff',
            element:
              sk.element ?? (sk.id === 'divine_bastion' ? 'holy' : undefined),
            isUltimate,
            skillId: sk.id,
            skillName: sk.name,
            cutInDurationMs,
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
              triggerHeavyImpactFlash(
                'rgba(74, 222, 128, 0.56)',
                true,
                ultFlashDelayMs,
              );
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
              element: sk.element,
              isUltimate,
              skillId: sk.id,
              skillName: sk.name,
              cutInDurationMs,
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
              skillId: sk.id,
              skillName: sk.name,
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
          let totalAbsorbed = 0;
          let hitWeak = false;
          const shieldFlags = {shieldCracked: false, shieldBroken: false};
          let hitResist = false;
          const shieldBreakAmt = isUltimate ? 2 : 1;
          const setupTagToApply = getElementSetupTag(sk.element);
          const crystalWardedNow = hasLivingAbyssalCrystals(nextEnemies);
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const enWarded =
              en.templateId === 'overlord_boss' &&
              en.phase === 2 &&
              crystalWardedNow;
            const comboMatch = matchComboForTarget(
              activeBattleHero.classId,
              {kind: 'skill', skill: sk},
              en,
            );
            const hit = applyEnemyShieldHit(
              en,
              sk.element,
              shieldBreakAmt,
              enWarded,
            );
            if (hit.tag === 'ABSORB') {
              const absorbHeal = Math.max(
                14,
                Math.round(baseStat * sk.power * 0.7),
              );
              en.hp = Math.min(en.maxHp, en.hp + absorbHeal);
              totalAbsorbed += absorbHeal;
              return;
            }
            if (hit.tag === 'WEAK') hitWeak = true;
            if (hit.tag === 'RESIST') hitResist = true;
            if (hit.shieldCracked) shieldFlags.shieldCracked = true;
            if (hit.shieldBroken) shieldFlags.shieldBroken = true;
            if (hit.bossChargeDisrupted) bossChargeDisrupted = true;
            const breakMult =
              en.brokenTurns > 0
                ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                : 1.0;
            const critMult = crit
              ? COMBAT_BALANCE_CONFIG.critAoeMultiplier
              : 1.0;
            const wardMult = enWarded
              ? 0.6
              : en.crystalsBrokenBurst
                ? 1.5
                : 1.0;
            const baseDmg = Math.max(
              8,
              baseStat * sk.power * critMult - en.def * 0.32 + randomInt(-2, 3),
            );
            const dmg = Math.max(
              6,
              Math.round(baseDmg * hit.mult * breakMult * wardMult),
            );
            en.hp = Math.max(0, en.hp - dmg);
            totalHits += dmg;
            if (comboMatch) {
              totalHits += applyComboBonus(
                comboMatch.combo,
                comboMatch.consumedTag,
                en,
                dmg,
                shieldFlags,
              );
            } else if (setupTagToApply && en.hp > 0) {
              applyEnemySetupTag(
                en,
                setupTagToApply,
                sk.element === 'poison' ? 3 : 2,
              );
            }
            recordEnemyElementApplied(en, sk.element, activeBattleHero.id);
          });
          const shieldCracked = shieldFlags.shieldCracked;
          const shieldBroken = shieldFlags.shieldBroken;
          if (totalAbsorbed > 0 && totalHits === 0) {
            gameAudio.playPotionGulp();
          } else if (sk.kind === 'magic') {
            gameAudio.playSpellCast();
          } else {
            gameAudio.playSwordSlash();
          }
          const activeCombo = comboResult.combo;
          const hasCombo = Boolean(activeCombo);
          const isHeavy =
            isUltimate || crit || hitWeak || shieldBroken || hasCombo;
          if (isHeavy) {
            const impactDelaySec = ultFlashDelayMs / 1000;
            if (shieldBroken) {
              gameAudio.playShieldBreakShatter(impactDelaySec);
            } else if (shieldCracked) {
              gameAudio.playShieldCrack(impactDelaySec);
            } else {
              gameAudio.playWeaknessHit(impactDelaySec);
            }
            if (hasCombo) {
              gameAudio.playPowerupChime();
            }
            triggerHeavyImpactFlash(
              isUltimate
                ? sk.element === 'fire'
                  ? 'rgba(251, 146, 60, 0.62)'
                  : sk.element === 'ice'
                    ? 'rgba(52, 211, 153, 0.56)'
                    : sk.element === 'holy'
                      ? 'rgba(253, 224, 71, 0.62)'
                      : 'rgba(248, 250, 252, 0.58)'
                : bossChargeDisrupted
                  ? 'rgba(251, 146, 60, 0.44)'
                  : hasCombo
                    ? 'rgba(56, 189, 248, 0.34)'
                    : shieldBroken
                      ? 'rgba(251, 146, 60, 0.32)'
                      : 'rgba(253, 224, 71, 0.24)',
              isUltimate,
              ultFlashDelayMs,
            );
          }
          if (activeCombo) {
            triggerComboCallout(
              activeCombo,
              comboResult.detail,
              activeBattleHero.name,
              ultFlashDelayMs,
            );
          }
          log = `${activeBattleHero.name} casts ${sk.name} across all foes (${totalHits} total dmg${totalAbsorbed > 0 ? ` · +${totalAbsorbed} HP ABSORBED` : ''}${activeCombo ? ` · COMBO: ${activeCombo.name}!` : shieldBroken ? ' · SHIELD BREAK!' : crit ? ' · CRIT!' : hitWeak ? ' · WEAKNESS!' : ''})!`;
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'enemy',
            targetIndex: 'all',
            color:
              totalAbsorbed > 0 && totalHits === 0
                ? '#4ade80'
                : activeCombo?.accentColor ??
                  (hitWeak || crit ? '#fde047' : sk.vfxColor),
            kind: sk.kind === 'magic' ? 'spell' : 'melee',
            element: sk.element,
            isUltimate,
            skillId: sk.id,
            skillName: sk.name,
            cutInDurationMs,
            text:
              totalAbsorbed > 0 && totalHits === 0
                ? `+${totalAbsorbed} HP ABSORB`
                : bossChargeDisrupted
                  ? `CHARGE DISRUPTED! -${totalHits}`
                  : shieldBroken
                    ? `SHIELD BREAK! -${totalHits}`
                    : activeCombo
                      ? `${activeCombo.shortTag}! -${totalHits}`
                      : crit
                        ? `CRIT! -${totalHits}`
                        : hitWeak
                          ? `WEAK! -${totalHits}`
                          : hitResist
                            ? `RESIST -${totalHits}`
                            : `${sk.name}! -${totalHits}`,
            textColor:
              totalAbsorbed > 0 && totalHits === 0
                ? '#4ade80'
                : activeCombo || hitWeak || crit
                  ? '#fde047'
                  : sk.vfxColor,
            timestamp: performance.now(),
            impactTier: isHeavy ? 'heavy' : 'normal',
            impactTag:
              totalAbsorbed > 0 && totalHits === 0
                ? 'ABSORB'
                : isUltimate
                  ? 'ULTIMATE'
                  : activeCombo
                    ? 'COMBO'
                    : shieldBroken || hitWeak
                      ? 'BREAK'
                      : crit
                        ? 'CRIT'
                        : undefined,
            hitStopMs:
              isUltimate || shieldBroken || crit || hasCombo
                ? battleSpeed === 2
                  ? 85
                  : 135
                : hitWeak
                  ? battleSpeed === 2
                    ? 65
                    : 105
                  : 0,
            comboId: activeCombo?.id,
            comboName: activeCombo?.name,
            comboColor: activeCombo?.accentColor,
            comboSummary: comboResult.detail || undefined,
          };
        } else {
          const eIdx = action.targetIdx ?? 0;
          const enemy = nextEnemies[eIdx];
          if (!enemy || enemy.hp <= 0) return;
          const enWarded =
            enemy.templateId === 'overlord_boss' &&
            enemy.phase === 2 &&
            hasLivingAbyssalCrystals(nextEnemies);
          const comboMatch = matchComboForTarget(
            activeBattleHero.classId,
            {kind: 'skill', skill: sk},
            enemy,
          );
          const baseStat = sk.kind === 'magic' ? stats.mag : stats.atk;
            const crit =
              Boolean(comboMatch?.combo.id === 'shatter_strike') ||
              (sk.kind === 'physical' &&
                Math.random() <
                  (activeBattleHero.classId === 'rogue' ? 0.3 : 0.16));
          const armorPen = sk.id === 'aimed_shot' ? 0.15 : 0.35;
          const shieldHit = applyEnemyShieldHit(
            enemy,
            sk.element,
            isUltimate ? 2 : 1,
            enWarded,
          );
          if (shieldHit.tag === 'ABSORB') {
            const absorbHeal = Math.max(
              18,
              Math.round(baseStat * sk.power * 0.8),
            );
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + absorbHeal);
            gameAudio.playPotionGulp();
            log = `${enemy.name} ABSORBED ${sk.name} (+${absorbHeal} HP)!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'enemy',
              targetIndex: eIdx,
              color: '#4ade80',
              kind: 'heal',
              element: sk.element,
              text: `+${absorbHeal} HP ABSORB`,
              textColor: '#4ade80',
              timestamp: performance.now(),
              impactTag: 'ABSORB',
            };
          } else {
            const shieldFlags = {
              shieldCracked: shieldHit.shieldCracked,
              shieldBroken: shieldHit.shieldBroken,
            };
            if (shieldHit.bossChargeDisrupted) bossChargeDisrupted = true;
            const {mult, tag} = shieldHit;
            const breakMult =
              enemy.brokenTurns > 0
                ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                : 1.0;
            const critMult = crit
              ? COMBAT_BALANCE_CONFIG.critSkillMultiplier
              : 1.0;
            const wardMult = enWarded
              ? 0.6
              : enemy.crystalsBrokenBurst
                ? 1.5
                : 1.0;
            const rawDmg = Math.max(
              9,
              baseStat * sk.power * critMult -
                enemy.def * armorPen +
                randomInt(-2, 3),
            );
            const baseFinalDmg = Math.max(
              6,
              Math.round(rawDmg * mult * breakMult * wardMult),
            );
            enemy.hp = Math.max(0, enemy.hp - baseFinalDmg);
            let totalDmg = baseFinalDmg;
            if (comboMatch) {
              totalDmg += applyComboBonus(
                comboMatch.combo,
                comboMatch.consumedTag,
                enemy,
                baseFinalDmg,
                shieldFlags,
              );
            } else {
              const setupTag = getElementSetupTag(sk.element);
              if (setupTag && enemy.hp > 0) {
                applyEnemySetupTag(
                  enemy,
                  setupTag,
                  sk.element === 'poison' ? 3 : 2,
                );
              }
            }
            recordEnemyElementApplied(enemy, sk.element, activeBattleHero.id);
            const shieldCracked = shieldFlags.shieldCracked;
            const shieldBroken = shieldFlags.shieldBroken;
            if (sk.id === 'holy_strike') {
              const selfHeal = Math.round(nextParty[heroIdx].maxHp * 0.16);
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
            const activeCombo = comboResult.combo;
            const hasCombo = Boolean(activeCombo);
            const isHeavy =
              isUltimate || crit || tag === 'WEAK' || shieldBroken || hasCombo;
            if (isHeavy) {
              const impactDelaySec = ultFlashDelayMs / 1000;
              if (shieldBroken) {
                gameAudio.playShieldBreakShatter(impactDelaySec);
              } else if (shieldCracked) {
                gameAudio.playShieldCrack(impactDelaySec);
              } else {
                gameAudio.playWeaknessHit(impactDelaySec);
              }
              if (hasCombo) {
                gameAudio.playPowerupChime();
              }
              triggerHeavyImpactFlash(
                isUltimate
                  ? sk.element === 'poison'
                    ? 'rgba(192, 132, 252, 0.6)'
                    : sk.element === 'holy'
                      ? 'rgba(253, 224, 71, 0.62)'
                      : 'rgba(232, 121, 249, 0.58)'
                  : bossChargeDisrupted
                    ? 'rgba(251, 146, 60, 0.44)'
                    : hasCombo
                      ? 'rgba(56, 189, 248, 0.34)'
                      : shieldBroken
                        ? 'rgba(251, 146, 60, 0.32)'
                        : 'rgba(253, 224, 71, 0.24)',
                isUltimate,
                ultFlashDelayMs,
              );
            }
            if (activeCombo) {
              triggerComboCallout(
                activeCombo,
                comboResult.detail,
                activeBattleHero.name,
                ultFlashDelayMs,
              );
            }
            const elemNote = activeCombo
              ? ` (COMBO: ${activeCombo.name}!)`
              : shieldBroken
                ? ' (SHIELD BREAK!)'
                : enWarded
                  ? ' (CRYSTAL WARD)'
                  : enemy.crystalsBrokenBurst
                    ? ' (1.5x BURST!)'
                    : crit
                      ? ' (CRIT!)'
                      : tag === 'WEAK'
                        ? ' (WEAK!)'
                        : tag === 'RESIST'
                          ? ' (RESIST)'
                          : '';
            log = `${activeBattleHero.name} uses ${sk.name} on ${enemy.name} for ${totalDmg} dmg${elemNote}!`;
            vfx = {
              id: vfxId,
              actorSide: 'hero',
              actorIndex: heroIdx,
              targetSide: 'enemy',
              targetIndex: eIdx,
              color:
                activeCombo?.accentColor ??
                (tag === 'WEAK' || crit ? '#fde047' : sk.vfxColor),
              kind: sk.kind === 'magic' ? 'spell' : 'melee',
              element: sk.element,
              isUltimate,
              skillId: sk.id,
              skillName: sk.name,
              cutInDurationMs,
              text: bossChargeDisrupted
                ? `CHARGE DISRUPTED! -${totalDmg}`
                : shieldBroken
                  ? `SHIELD BREAK! -${totalDmg}`
                  : activeCombo
                    ? `${activeCombo.shortTag}! -${totalDmg}`
                    : crit
                      ? `CRIT! -${totalDmg}`
                      : tag === 'WEAK'
                        ? `WEAK! -${totalDmg}`
                        : tag === 'RESIST'
                          ? `RESIST -${totalDmg}`
                          : `-${totalDmg}`,
              textColor:
                activeCombo || tag === 'WEAK' || crit
                  ? '#fde047'
                  : tag === 'RESIST'
                    ? '#94a3b8'
                    : sk.vfxColor,
              timestamp: performance.now(),
              impactTier: isHeavy ? 'heavy' : 'normal',
              impactTag: isUltimate
                ? 'ULTIMATE'
                : activeCombo
                  ? 'COMBO'
                  : shieldBroken || tag === 'WEAK'
                    ? 'BREAK'
                    : crit
                      ? 'CRIT'
                      : undefined,
              hitStopMs:
                isUltimate || shieldBroken || crit || hasCombo
                  ? battleSpeed === 2
                    ? 85
                    : 135
                  : tag === 'WEAK'
                    ? battleSpeed === 2
                      ? 65
                      : 105
                    : 0,
              comboId: activeCombo?.id,
              comboName: activeCombo?.name,
              comboColor: activeCombo?.accentColor,
              comboSummary: comboResult.detail || undefined,
            };
          }
        }
      } else if (action.type === 'item') {
        const item = APOTHECARY_ITEMS.find((it) => it.id === action.itemId);
        if (!item || (inventory[item.id] ?? 0) <= 0) {
          gameAudio.playErrorBuzz();
          return;
        }
        if (curBattle.isBossRush && bossRushRunRef.current) {
          if (bossRushRunRef.current.itemsUsed >= bossRushRunRef.current.maxItems) {
            gameAudio.playErrorBuzz();
            setBattle({
              ...curBattle,
              log: `Arena restriction: 0/${bossRushRunRef.current.maxItems} consumables remaining!`,
            });
            return;
          }
          setBossRushRun((prev) =>
            prev ? {...prev, itemsUsed: prev.itemsUsed + 1} : prev,
          );
        }
        setInventory((prev) => ({
          ...prev,
          [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
        }));

        if (item.kind === 'bomb') {
          let hitWeak = false;
          const shieldFlags = {shieldCracked: false, shieldBroken: false};
          let totalBombDmg = 0;
          let totalBombAbsorb = 0;
          const crystalWardedNow = hasLivingAbyssalCrystals(nextEnemies);
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const enWarded =
              en.templateId === 'overlord_boss' &&
              en.phase === 2 &&
              crystalWardedNow;
            const comboMatch = matchComboForTarget(
              activeBattleHero.classId,
              {kind: 'fire_bomb'},
              en,
            );
            const hit = applyEnemyShieldHit(en, 'fire', 1, enWarded);
            if (hit.tag === 'ABSORB') {
              const absorbHeal = Math.max(18, Math.round(item.power * 0.85));
              en.hp = Math.min(en.maxHp, en.hp + absorbHeal);
              totalBombAbsorb += absorbHeal;
              return;
            }
            if (hit.tag === 'WEAK') hitWeak = true;
            if (hit.shieldCracked) shieldFlags.shieldCracked = true;
            if (hit.shieldBroken) shieldFlags.shieldBroken = true;
            if (hit.bossChargeDisrupted) bossChargeDisrupted = true;
            const breakMult =
              en.brokenTurns > 0
                ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                : 1.0;
            const wardMult = enWarded
              ? 0.6
              : en.crystalsBrokenBurst
                ? 1.5
                : 1.0;
            const dmg = Math.round(
              item.power * hit.mult * breakMult * wardMult,
            );
            en.hp = Math.max(0, en.hp - dmg);
            totalBombDmg += dmg;
            if (comboMatch) {
              totalBombDmg += applyComboBonus(
                comboMatch.combo,
                comboMatch.consumedTag,
                en,
                dmg,
                shieldFlags,
              );
            } else if (en.hp > 0) {
              applyEnemySetupTag(en, 'burn', 2);
            }
            recordEnemyElementApplied(en, 'fire', activeBattleHero.id);
          });
          const shieldCracked = shieldFlags.shieldCracked;
          const shieldBroken = shieldFlags.shieldBroken;
          const activeCombo = comboResult.combo;
          const hasCombo = Boolean(activeCombo);
          const allAbsorbed = totalBombAbsorb > 0 && totalBombDmg === 0;
          if (allAbsorbed) {
            gameAudio.playPotionGulp();
          } else {
            gameAudio.playSpellCast();
          }
          const isHeavy = !allAbsorbed && (hitWeak || shieldBroken || hasCombo);
          if (isHeavy) {
            if (shieldBroken) {
              gameAudio.playShieldBreakShatter();
            } else if (shieldCracked) {
              gameAudio.playShieldCrack();
            } else {
              gameAudio.playWeaknessHit();
            }
            if (hasCombo) {
              gameAudio.playPowerupChime();
            }
            triggerHeavyImpactFlash(
              bossChargeDisrupted
                ? 'rgba(251, 146, 60, 0.44)'
                : hasCombo
                  ? 'rgba(163, 230, 53, 0.34)'
                  : shieldBroken
                    ? 'rgba(251, 146, 60, 0.32)'
                    : 'rgba(253, 224, 71, 0.24)',
            );
          }
          if (activeCombo) {
            triggerComboCallout(
              activeCombo,
              comboResult.detail,
              activeBattleHero.name,
            );
          }
          log = allAbsorbed
            ? `${activeBattleHero.name} hurls ${item.name} — foes ABSORBED the flames (+${totalBombAbsorb} HP)!`
            : `${activeBattleHero.name} hurls ${item.name} (${activeCombo ? `COMBO: ${activeCombo.name}!` : shieldBroken ? 'SHIELD BREAK!' : hitWeak ? 'FIRE WEAKNESS!' : `${totalBombDmg} fire dmg`}${totalBombAbsorb > 0 ? ` · +${totalBombAbsorb} HP ABSORBED` : ''}) to all foes!`;
          vfx = {
            id: vfxId,
            actorSide: 'hero',
            actorIndex: heroIdx,
            targetSide: 'enemy',
            targetIndex: 'all',
            color: allAbsorbed
              ? '#4ade80'
              : activeCombo?.accentColor ?? (isHeavy ? '#fde047' : '#f97316'),
            kind: allAbsorbed ? 'heal' : 'spell',
            element: 'fire',
            text: allAbsorbed
              ? `+${totalBombAbsorb} HP ABSORB`
              : bossChargeDisrupted
                ? 'CHARGE DISRUPTED!'
                : shieldBroken
                  ? 'SHIELD BREAK!'
                  : activeCombo
                    ? `${activeCombo.shortTag}! -${totalBombDmg}`
                    : hitWeak
                      ? 'WEAK! FIRE'
                      : `-${totalBombDmg || item.power} ALL`,
            textColor: allAbsorbed
              ? '#4ade80'
              : isHeavy
                ? '#fde047'
                : '#fb923c',
            timestamp: performance.now(),
            impactTier: isHeavy ? 'heavy' : 'normal',
            impactTag: allAbsorbed
              ? 'ABSORB'
              : activeCombo
                ? 'COMBO'
                : isHeavy
                  ? 'BREAK'
                  : undefined,
            hitStopMs: isHeavy ? (battleSpeed === 2 ? 80 : 130) : 0,
            comboId: activeCombo?.id,
            comboName: activeCombo?.name,
            comboColor: activeCombo?.accentColor,
            comboSummary: comboResult.detail || undefined,
          };
        } else {
          const targetIdx = action.targetIdx ?? heroIdx;
          const ally = nextParty[targetIdx];
          if (item.kind === 'revive') {
            ally.hp = Math.max(
              1,
              Math.round(ally.maxHp * (item.power / 100)),
            );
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

      // Check if Obsidian Overlord's summoned Abyssal Crystals were just shattered -> unlock 1.5x burst!
      let crystalsJustShattered = false;
      const hadCrystalsBefore = hasLivingAbyssalCrystals(curBattle.enemies);
      const hasCrystalsNow = hasLivingAbyssalCrystals(nextEnemies);
      if (hadCrystalsBefore && !hasCrystalsNow) {
        const overlord = nextEnemies.find(
          (e) => e.templateId === 'overlord_boss' && e.hp > 0,
        );
        if (overlord && !overlord.crystalsBrokenBurst) {
          overlord.crystalsBrokenBurst = true;
          overlord.brokenTurns = 1;
          overlord.shields = 0;
          crystalsJustShattered = true;
          gameAudio.playShieldBreakShatter();
          triggerHeavyImpactFlash('rgba(253, 224, 71, 0.48)', true);
        }
      }

      // Check for Late-Game Two-Phase Boss Transition (<= 50% HP on Obsidian Overlord, Glacier Sovereign, Abyssal Leviathan)
      const isPromotedNow =
        nextParty.length > 0 && nextParty.every((h) => Boolean(h.promoted));
      let phase2TriggeredInfo: {bossName: string; spec: BossPhase2Spec} | null =
        null;
      const summonedCrystals: BattleEnemy[] = [];
      for (let eI = 0; eI < nextEnemies.length; eI++) {
        const cand = nextEnemies[eI];
        if (!shouldTriggerBossPhase2(cand)) continue;
        const p2Spec = applyBossPhase2Transition(cand, isPromotedNow);
        if (!p2Spec) continue;
        if (p2Spec.summonCrystals && !hasLivingAbyssalCrystals(nextEnemies)) {
          const crysA = spawnEnemyInstance('abyssal_crystal', 'e-crys-a', 'A');
          const crysB = spawnEnemyInstance('abyssal_crystal', 'e-crys-b', 'B');
          summonedCrystals.push(crysA, crysB);
          nextEnemies.push(crysA, crysB);
        }
        phase2TriggeredInfo = {bossName: cand.name, spec: p2Spec};
        gameAudio.playStoneGrind();
        gameAudio.playBossChargeTelegraph();
        triggerHeavyImpactFlash('rgba(232, 121, 249, 0.42)', true);
        triggerPhase2Callout(cand.name, p2Spec);
        setBestiary((prev) => {
          const cur = prev[cand.templateId] ?? {seen: 1, defeated: 0};
          return {
            ...prev,
            [cand.templateId]: {...cur, phase2Seen: true},
          };
        });
        if (vfx) {
          vfx = {
            ...vfx,
            impactTier: 'heavy',
            impactTag: 'PHASE2',
            phaseShiftTitle: p2Spec.phase2Title,
            hitStopMs: Math.max(
              vfx.hitStopMs ?? 0,
              battleSpeed === 2 ? 95 : 150,
            ),
          };
        }
        break;
      }

      let nextLogHistory = appendBattleLog(curBattle.logHistory, log);
      if (comboResult.combo && comboResult.detail) {
        nextLogHistory = appendBattleLog(
          nextLogHistory,
          `★ COMBO: ${comboResult.combo.name} — ${comboResult.detail}`,
        );
      }
      if (bossChargeDisrupted) {
        nextLogHistory = appendBattleLog(
          nextLogHistory,
          'Boss charge disrupted!',
        );
      }
      if (crystalsJustShattered) {
        nextLogHistory = appendBattleLog(
          nextLogHistory,
          '★ CRYSTALS SHATTERED! Obsidian Overlord is stunned & takes 1.5x burst damage!',
        );
      }
      if (phase2TriggeredInfo) {
        nextLogHistory = appendBattleLog(
          nextLogHistory,
          `★ PHASE 2: ${phase2TriggeredInfo.bossName} — ${phase2TriggeredInfo.spec.phase2Title}! ${phase2TriggeredInfo.spec.bannerText}`,
        );
      }
      let baseOrder = curBattle.turnOrder;
      if (summonedCrystals.length > 0) {
        baseOrder = [
          ...baseOrder,
          ...summonedCrystals.map((c) => ({side: 'enemy' as const, id: c.uid})),
        ];
      }
      const syncedOrder = pruneDefeatedFromTurnOrder(
        baseOrder,
        curBattle.turnCursor,
        nextEnemies,
      );
      if (curBattle.isBossRush) {
        setBossRushRun((prev) =>
          prev && prev.active
            ? {...prev, turnsTaken: prev.turnsTaken + 1}
            : prev,
        );
      }
      setParty(nextParty);
      enterResolvingPhase({
        ...curBattle,
        enemies: nextEnemies,
        turnOrder: syncedOrder.turnOrder,
        turnCursor: syncedOrder.turnCursor,
        pendingAction: null,
        log: phase2TriggeredInfo
          ? `${log} PHASE 2: ${phase2TriggeredInfo.spec.phase2Title}!`
          : bossChargeDisrupted
            ? `${log} Boss charge disrupted!`
            : log,
        logHistory: nextLogHistory,
        vfx,
      });
    },
    [
      activeBattleHero,
      inventory,
      battleSpeed,
      enterResolvingPhase,
      triggerHeavyImpactFlash,
      triggerUltimateCutIn,
      triggerComboCallout,
      triggerPhase2Callout,
      clearBattleTimers,
      clearTransientBattleOverlays,
      clearAllGameplayInputs,
      triggerDangerGrace,
      triggerIrisWipe,
      showToast,
    ],
  );

  // Smart Tactical Auto-Battle AI:
  // 1. Cleric & Paladin heals trigger strictly when an ally drops below 60% HP.
  // 2. Prioritizes elemental weaknesses against enemies with remaining Shields (disrupting Boss Charge when possible!).
  // 3. Conserves high-MP / Level-4 skills away from low-HP enemies.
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

      const livingEnemies = curBattle.enemies
        .map((en, idx) => ({en, idx}))
        .filter(({en}) => en.hp > 0);
      if (livingEnemies.length === 0) return;

      const heroStats = getHeroTotalStats(activeBattleHero);
      const unlockedSkills = HERO_CLASSES[activeBattleHero.classId].skills.filter(
        (sk) =>
          (sk.unlockLevel ?? 1) <= activeBattleHero.level &&
          activeBattleHero.mp >= sk.mpCost,
      );

      const estBasicDmg = (en: BattleEnemy) => {
        const {mult} = getElementMultiplier(en, 'steel');
        const breakMult =
          en.brokenTurns > 0
            ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
            : 1.0;
        return Math.max(
          5,
          Math.round((heroStats.atk * 1.02 - en.def * 0.45) * mult * breakMult),
        );
      };

      const isLowHpEnemy = (en: BattleEnemy) =>
        en.hp / Math.max(1, en.maxHp) <= COMBAT_AI_CONFIG.lowHpEnemyRatio ||
        en.hp <= estBasicDmg(en) * 1.15;

      const isHighCostOrUltimate = (sk: SkillDef) =>
        sk.mpCost >= COMBAT_AI_CONFIG.highMpSkillThreshold ||
        (sk.unlockLevel ?? 1) >= 4;

      const isSkillWastedOnLowHp = (
        sk: SkillDef,
        targetEnemy: BattleEnemy,
      ): boolean => {
        if (!isHighCostOrUltimate(sk)) return false;
        if (sk.target === 'all_enemies') {
          const healthyCount = livingEnemies.filter(
            ({en}) => !isLowHpEnemy(en),
          ).length;
          return healthyCount === 0;
        }
        return isLowHpEnemy(targetEnemy);
      };

      // 1. CLERIC / PALADIN HEALS — Strictly gated to allies below 60% HP
      const injuredAllies = curParty
        .map((h, idx) => ({
          h,
          idx,
          ratio: h.hp / Math.max(1, h.maxHp),
        }))
        .filter(
          ({h, ratio}) =>
            h.hp > 0 && ratio < COMBAT_AI_CONFIG.healHpThreshold,
        )
        .sort((a, b) => a.ratio - b.ratio);

      if (injuredAllies.length > 0) {
        if (activeBattleHero.classId === 'cleric') {
          const massHeal = unlockedSkills.find((sk) => sk.id === 'mass_heal');
          const singleHeal = unlockedSkills.find(
            (sk) => sk.kind === 'heal' && sk.target === 'single_ally',
          );
          if (injuredAllies.length >= 2 && massHeal) {
            executeHeroAction({type: 'skill', skill: massHeal});
            return;
          }
          if (singleHeal) {
            executeHeroAction({
              type: 'skill',
              skill: singleHeal,
              targetIdx: injuredAllies[0].idx,
            });
            return;
          }
          if (massHeal) {
            executeHeroAction({type: 'skill', skill: massHeal});
            return;
          }
        } else if (activeBattleHero.classId === 'paladin') {
          const bastion = unlockedSkills.find(
            (sk) => sk.id === 'divine_bastion',
          );
          if (
            bastion &&
            (injuredAllies.length >= 2 || injuredAllies[0].ratio < 0.45)
          ) {
            executeHeroAction({type: 'skill', skill: bastion});
            return;
          }
          const selfInjured = injuredAllies.some(
            ({h}) => h.id === activeBattleHero.id,
          );
          const holyStrike = unlockedSkills.find(
            (sk) => sk.id === 'holy_strike',
          );
          if (selfInjured && holyStrike) {
            const preferredTarget =
              livingEnemies.find(
                ({en}) =>
                  en.shields > 0 &&
                  en.brokenTurns <= 0 &&
                  en.weaknesses.includes('holy'),
              ) ??
              livingEnemies.find(({en}) => !isLowHpEnemy(en)) ??
              livingEnemies[0];
            executeHeroAction({
              type: 'skill',
              skill: holyStrike,
              targetIdx: preferredTarget.idx,
            });
            return;
          }
        }
      }

      const offensiveSkills = unlockedSkills.filter(
        (sk) => sk.kind === 'magic' || sk.kind === 'physical',
      );

      // 1.5. CROSS-CLASS & ELEMENTAL COMBO OPPORTUNITY CHECK
      //      Auto-Battle detects open combos (Shatter Strike, Venom Detonation, Sanctified Volley,
      //      Thermal Shock, Radiant Judgment) and executes them while conserving Lv4/high-MP skills on low-HP foes.
      const openCombos: Array<{
        skill: SkillDef;
        targetIdx: number;
        score: number;
      }> = [];
      for (const sk of offensiveSkills) {
        const match = findSkillComboMatch(
          activeBattleHero.classId,
          sk,
          curBattle.enemies,
        );
        if (!match || match.targetIndices.length === 0) continue;
        // Pick highest-value combo target (charging boss > broken foe > highest HP)
        const bestTargetIdx = [...match.targetIndices].sort((ia, ib) => {
          const ea = curBattle.enemies[ia];
          const eb = curBattle.enemies[ib];
          const cDiff =
            Number(Boolean(eb.chargingSpecial)) -
            Number(Boolean(ea.chargingSpecial));
          if (cDiff !== 0) return cDiff;
          const bDiff = Number(eb.brokenTurns > 0) - Number(ea.brokenTurns > 0);
          if (bDiff !== 0) return bDiff;
          return eb.hp - ea.hp;
        })[0];
        const targetEn = curBattle.enemies[bestTargetIdx];
        if (!targetEn || targetEn.hp <= 0) continue;
        if (sk.element && targetEn.absorbs?.includes(sk.element)) {
          continue;
        }
        if (
          sk.element &&
          sk.target === 'all_enemies' &&
          livingEnemies.some(({en}) => en.absorbs?.includes(sk.element!))
        ) {
          continue;
        }

        const stripsShield =
          match.combo.id === 'venom_detonation' ||
          match.combo.id === 'sanctified_volley' ||
          match.combo.id === 'thermal_shock';
        const isWeak = Boolean(
          sk.element && targetEn.weaknesses.includes(sk.element),
        );
        const totalStrip =
          (isWeak ? ((sk.unlockLevel ?? 1) >= 4 ? 2 : 1) : 0) +
          (stripsShield ? 1 : 0);
        const canInterruptChargeNow =
          Boolean(targetEn.isBoss && targetEn.chargingSpecial) &&
          targetEn.brokenTurns <= 0 &&
          targetEn.shields > 0 &&
          targetEn.shields <= totalStrip;

        if (!canInterruptChargeNow && isSkillWastedOnLowHp(sk, targetEn)) {
          continue;
        }
        // Avoid wasting single-target combos on near-dead normal mobs if basic attack already finishes them
        if (
          !targetEn.isBoss &&
          match.combo.id !== 'venom_detonation' &&
          match.combo.id !== 'sanctified_volley' &&
          isLowHpEnemy(targetEn)
        ) {
          continue;
        }

        const partyNeedsMp = curParty.some(
          (h) => h.hp > 0 && h.mp / Math.max(1, h.maxMp) < 0.65,
        );
        const partyNeedsHp = curParty.some(
          (h) => h.hp > 0 && h.hp / Math.max(1, h.maxHp) < 0.85,
        );
        let score = 25 - sk.mpCost * 0.8;
        if (canInterruptChargeNow) score += 60;
        if (match.combo.id === 'shatter_strike') score += 28;
        if (match.combo.id === 'venom_detonation') {
          score += livingEnemies.length >= 2 ? 32 : 18;
        }
        if (match.combo.id === 'sanctified_volley') {
          score += (targetEn.shields > 0 ? 18 : 6) + (partyNeedsMp ? 14 : 4);
        }
        if (match.combo.id === 'thermal_shock') {
          score += targetEn.shields > 0 ? 22 : 14;
        }
        if (match.combo.id === 'radiant_judgment') {
          score += partyNeedsHp ? 24 : 12;
        }
        if (isWeak && targetEn.shields > 0) score += 14;
        openCombos.push({skill: sk, targetIdx: bestTargetIdx, score});
      }
      if (openCombos.length > 0) {
        openCombos.sort((a, b) => b.score - a.score);
        const pick = openCombos[0];
        executeHeroAction({
          type: 'skill',
          skill: pick.skill,
          targetIdx: pick.targetIdx,
        });
        return;
      }

      // 2. ELEMENTAL WEAKNESS PRIORITY AGAINST ENEMIES WITH REMAINING SHIELDS
      //    (Charging Bosses prioritized first so Auto-Battle actively disrupts Boss Charge!)
      const shieldedEnemies = livingEnemies
        .filter(({en}) => en.shields > 0 && en.brokenTurns <= 0)
        .sort((a, b) => {
          const chargeDiff =
            Number(Boolean(b.en.chargingSpecial)) -
            Number(Boolean(a.en.chargingSpecial));
          if (chargeDiff !== 0) return chargeDiff;
          if (a.en.shields !== b.en.shields) return a.en.shields - b.en.shields;
          return b.en.hp - a.en.hp;
        });

      // 1.8. PRIORITY: Shatter summoned Abyssal Crystals or eliminate Healer/Buffer mobs
      const livingCrystal = livingEnemies.find(
        ({en}) => en.templateId === 'abyssal_crystal',
      );
      if (livingCrystal) {
        const safeCrystalSkill = offensiveSkills
          .filter(
            (sk) =>
              (!sk.element || !livingCrystal.en.absorbs?.includes(sk.element)) &&
              !isSkillWastedOnLowHp(sk, livingCrystal.en),
          )
          .sort((a, b) => {
            const aw =
              a.element && livingCrystal.en.weaknesses.includes(a.element)
                ? 1
                : 0;
            const bw =
              b.element && livingCrystal.en.weaknesses.includes(b.element)
                ? 1
                : 0;
            if (bw !== aw) return bw - aw;
            return b.power - a.power;
          })[0];
        if (safeCrystalSkill) {
          executeHeroAction({
            type: 'skill',
            skill: safeCrystalSkill,
            targetIdx: livingCrystal.idx,
          });
          return;
        }
        executeHeroAction({type: 'attack', enemyIdx: livingCrystal.idx});
        return;
      }

      for (const {en: targetEn, idx: targetIdx} of shieldedEnemies) {
        const weakSkills = offensiveSkills.filter((sk) => {
          if (!sk.element || !targetEn.weaknesses.includes(sk.element)) {
            return false;
          }
          if (targetEn.absorbs?.includes(sk.element)) {
            return false;
          }
          if (
            sk.target === 'all_enemies' &&
            livingEnemies.some(
              ({en}) =>
                en.absorbs?.includes(sk.element!) &&
                en.hp / Math.max(1, en.maxHp) < 0.9,
            )
          ) {
            return false;
          }
          // Allow breaking a charging boss's final shields immediately; otherwise never waste high-MP/Lv4 on low-HP foes
          const canInterruptChargeNow =
            Boolean(targetEn.isBoss && targetEn.chargingSpecial) &&
            targetEn.shields <= ((sk.unlockLevel ?? 1) >= 4 ? 2 : 1);
          if (!canInterruptChargeNow && isSkillWastedOnLowHp(sk, targetEn)) {
            return false;
          }
          return true;
        });

        if (weakSkills.length > 0) {
          // Prefer AoE weakness skill if 2+ shielded enemies share that element and aren't low-HP;
          // otherwise choose the lowest-MP weakness skill to avoid burning Level-4 MP unnecessarily.
          const scored = weakSkills
            .map((sk) => {
              const matchingShieldedCount =
                sk.target === 'all_enemies'
                  ? shieldedEnemies.filter(
                      ({en}) =>
                        sk.element && en.weaknesses.includes(sk.element),
                    ).length
                  : 1;
              const isUlt = (sk.unlockLevel ?? 1) >= 4;
              const breaksNow =
                targetEn.shields <= (isUlt ? 2 : 1) ? 1 : 0;
              const chargeInterruptBonus =
                targetEn.isBoss && targetEn.chargingSpecial && breaksNow
                  ? 40
                  : 0;
              const aoeBonus =
                matchingShieldedCount >= 2 && !isLowHpEnemy(targetEn)
                  ? matchingShieldedCount * 12
                  : 0;
              const score =
                chargeInterruptBonus +
                aoeBonus +
                breaksNow * 8 -
                sk.mpCost * 1.15 -
                (isUlt && !targetEn.isBoss && matchingShieldedCount < 2
                  ? 18
                  : 0);
              return {sk, score};
            })
            .sort((a, b) => b.score - a.score);

          const chosen = scored[0].sk;
          executeHeroAction({
            type: 'skill',
            skill: chosen,
            targetIdx,
          });
          return;
        }

        // Basic steel Attack also cracks shields on steel-weak enemies (free, 0 MP!)
        if (targetEn.weaknesses.includes('steel')) {
          executeHeroAction({type: 'attack', enemyIdx: targetIdx});
          return;
        }
      }

      // 3. IF A BOSS IS CHARGING AND WE COULD NOT BREAK IT, BRACE WITH AEGIS OR DEFEND
      const chargingBoss = livingEnemies.find(
        ({en}) => en.isBoss && en.chargingSpecial && en.brokenTurns <= 0,
      );
      if (chargingBoss) {
        const aegis = unlockedSkills.find((sk) => sk.id === 'party_aegis');
        const needsDefBuff = curParty.some(
          (h) => h.hp > 0 && h.defBuffTurns <= 0,
        );
        if (aegis && needsDefBuff) {
          executeHeroAction({type: 'skill', skill: aegis});
          return;
        }
        executeHeroAction({type: 'defend'});
        return;
      }

      // 4. NON-SHIELDED / BROKEN TARGET SELECTION & MP-CONSCIOUS OFFENSE
      //    Prefer BROKEN enemies (1.35x damage) first, then Support Healers/Buffers, then lowest-HP foe.
      const sortedTargets = [...livingEnemies].sort((a, b) => {
        const brokenDiff =
          Number(b.en.brokenTurns > 0) - Number(a.en.brokenTurns > 0);
        if (brokenDiff !== 0) return brokenDiff;
        const supportDiff =
          Number(Boolean(b.en.supportRole)) -
          Number(Boolean(a.en.supportRole));
        if (supportDiff !== 0) return supportDiff;
        return a.en.hp - b.en.hp;
      });
      const primaryTarget = sortedTargets[0];

      // Never spend high-MP or Level-4 skills on low-HP enemies; finish cleanly with a basic Attack
      if (isLowHpEnemy(primaryTarget.en)) {
        executeHeroAction({type: 'attack', enemyIdx: primaryTarget.idx});
        return;
      }

      const mpRatio =
        activeBattleHero.mp / Math.max(1, activeBattleHero.maxMp);
      if (mpRatio >= COMBAT_AI_CONFIG.offenseMpReserveRatio) {
        const healthyEnemyCount = livingEnemies.filter(
          ({en}) => !isLowHpEnemy(en),
        ).length;
        const viableOffense = offensiveSkills
          .filter((sk) => {
            if (isSkillWastedOnLowHp(sk, primaryTarget.en)) return false;
            if (
              sk.element &&
              primaryTarget.en.absorbs?.includes(sk.element)
            ) {
              return false;
            }
            if (
              sk.element &&
              sk.target === 'all_enemies' &&
              livingEnemies.some(({en}) => en.absorbs?.includes(sk.element!))
            ) {
              return false;
            }
            if (
              sk.element &&
              primaryTarget.en.resistances.includes(sk.element)
            ) {
              return false;
            }
            // Reserve Level-4 ultimates for bosses or packs of 2+ healthy enemies
            if (
              (sk.unlockLevel ?? 1) >= 4 &&
              !primaryTarget.en.isBoss &&
              healthyEnemyCount < 2
            ) {
              return false;
            }
            return true;
          })
          .sort((a, b) => {
            const aWeak =
              a.element && primaryTarget.en.weaknesses.includes(a.element)
                ? 1
                : 0;
            const bWeak =
              b.element && primaryTarget.en.weaknesses.includes(b.element)
                ? 1
                : 0;
            if (bWeak !== aWeak) return bWeak - aWeak;
            return b.power - a.power;
          });

        if (viableOffense.length > 0) {
          executeHeroAction({
            type: 'skill',
            skill: viableOffense[0],
            targetIdx: primaryTarget.idx,
          });
          return;
        }
      }

      executeHeroAction({type: 'attack', enemyIdx: primaryTarget.idx});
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
  // Combat hotkeys (1-5) and Space/Enter are strictly gated to active PLAYER_TURN
  // with zero active animations, target-confirmation transitions, or battle-end overlays.
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      mode !== 'BATTLE' ||
      !battle ||
      isGameMenuOpen ||
      isHowToPlayOpen ||
      isPartyMenuOpen ||
      isMapOpen ||
      Boolean(confirmDialog) ||
      Boolean(saveCodeModal)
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
      const isUp =
        key === 'ArrowUp' || low === 'w' || key === 'ArrowLeft' || low === 'a';
      const isDown =
        key === 'ArrowDown' ||
        low === 's' ||
        key === 'ArrowRight' ||
        low === 'd';
      const isConfirm =
        key === 'Enter' ||
        e.code === 'Enter' ||
        key === ' ' ||
        e.code === 'Space';
      const isCombatHotkey =
        key === '1' || key === '2' || key === '3' || key === '4' || key === '5';
      const isBack = key === 'Backspace';

      // Quick battle utility shortcuts: X toggles 1x/2x speed, F toggles Auto-Battle
      if (low === 'x' && !e.repeat) {
        e.preventDefault();
        gameAudio.playMenuNav();
        setBattleSpeed((s) => (s === 1 ? 2 : 1));
        return;
      }
      if (low === 'f' && !e.repeat) {
        e.preventDefault();
        gameAudio.playMenuNav();
        setAutoBattle((a) => !a);
        return;
      }

      const isPlayerTurnPhase =
        battle.phase === 'PLAYER_MENU' ||
        battle.phase === 'SELECT_SKILL' ||
        battle.phase === 'SELECT_ITEM' ||
        battle.phase === 'SELECT_TARGET';
      const isBattleAnimationActive =
        Boolean(battle.vfx) ||
        Boolean(ultimateCutIn) ||
        battle.phase === 'RESOLVING' ||
        battle.phase === 'ENEMY_TURN';
      const isBattleEndOverlayActive =
        battle.phase === 'VICTORY_BANNER' || gameState.status !== 'PLAYING';
      const isTargetTransitionLocked =
        performance.now() < battleInputLockUntilRef.current;

      // Allow Enter / Space to dismiss the Victory Banner cleanly (ignoring held-key repeats & transition lock)
      if (
        isConfirm &&
        battle.phase === 'VICTORY_BANNER' &&
        gameState.status === 'PLAYING'
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || isTargetTransitionLocked) {
          return;
        }
        gameAudio.playConfirmSelect();
        triggerIrisWipe('#060a1f');
        clearAllGameplayInputs(260);
        triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleWin);
        setBattle(null);
        setMode('EXPLORE');
        return;
      }

      // Strict gate for combat hotkeys (1-5) and Space/Enter:
      // NEVER fire outside PLAYER_TURN or during animations, target transitions, or battle-end overlays!
      if (isCombatHotkey || isConfirm) {
        e.preventDefault();
        e.stopPropagation();
        if (
          e.repeat ||
          !isPlayerTurnPhase ||
          !activeBattleHero ||
          activeBattleHero.hp <= 0 ||
          isBattleAnimationActive ||
          isBattleEndOverlayActive ||
          isTargetTransitionLocked
        ) {
          return;
        }
      }

      // Block navigation / cancel inputs whenever not in an interactive PLAYER_TURN state
      if (
        !isPlayerTurnPhase ||
        !activeBattleHero ||
        activeBattleHero.hp <= 0 ||
        isBattleAnimationActive ||
        isBattleEndOverlayActive
      ) {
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
          setBattleWithTransitionLock({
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
        setBattleWithTransitionLock({...battle, phase: 'SELECT_SKILL'});
      };

      const runItemMenu = () => {
        gameAudio.playMenuNav();
        setInspectedItemId(APOTHECARY_ITEMS[0]?.id ?? null);
        setBattleWithTransitionLock({...battle, phase: 'SELECT_ITEM'});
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
          setBattleWithTransitionLock({
            ...battle,
            phase: 'SELECT_TARGET',
            pendingAction: {type: 'skill', skill: sk},
            log: `Choose target for ${sk.name}`,
          });
        }
      };

      const confirmItem = (
        item: (typeof APOTHECARY_ITEMS)[number] | undefined,
      ) => {
        const arenaCapped = Boolean(
          battle.isBossRush &&
            bossRushRunRef.current &&
            bossRushRunRef.current.itemsUsed >= bossRushRunRef.current.maxItems,
        );
        if (!item || (inventory[item.id] ?? 0) <= 0 || arenaCapped) {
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
          setBattleWithTransitionLock({
            ...battle,
            phase: 'SELECT_TARGET',
            pendingAction: {type: 'item', itemId: item.id},
            log: `Select hero for ${item.name}`,
          });
        }
      };

      // 1. PLAYER COMMAND MENU
      if (battle.phase === 'PLAYER_MENU') {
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
          if (focusedBattleCmd === 'attack') runAttackCommand();
          else if (focusedBattleCmd === 'skill') runSkillMenu();
          else if (focusedBattleCmd === 'item') runItemMenu();
          else if (focusedBattleCmd === 'defend') {
            executeHeroAction({type: 'defend'});
          } else if (focusedBattleCmd === 'flee' && !battle.isBoss) {
            executeHeroAction({type: 'flee'});
          }
          return;
        }
        if (key === '1') {
          runAttackCommand();
        } else if (key === '2') {
          runSkillMenu();
        } else if (key === '3') {
          runItemMenu();
        } else if (key === '4') {
          executeHeroAction({type: 'defend'});
        } else if (key === '5' && !battle.isBoss) {
          executeHeroAction({type: 'flee'});
        }
        return;
      }

      // Backspace cancels out of submenus cleanly (Esc is also handled in global handler)
      if (isBack && !e.repeat) {
        if (battle.phase === 'SELECT_TARGET') {
          e.preventDefault();
          gameAudio.playMenuNav();
          const backPhase =
            battle.pendingAction?.type === 'skill'
              ? 'SELECT_SKILL'
              : battle.pendingAction?.type === 'item'
                ? 'SELECT_ITEM'
                : 'PLAYER_MENU';
          setBattleWithTransitionLock({
            ...battle,
            phase: backPhase,
            pendingAction: null,
          });
          return;
        }
        if (
          battle.phase === 'SELECT_SKILL' ||
          battle.phase === 'SELECT_ITEM'
        ) {
          e.preventDefault();
          gameAudio.playMenuNav();
          setBattleWithTransitionLock({
            ...battle,
            phase: 'PLAYER_MENU',
            pendingAction: null,
          });
        }
        return;
      }

      // 2. SKILL LIST NAVIGATION
      if (battle.phase === 'SELECT_SKILL') {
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
          const chosen =
            skills.find((s) => s.id === inspectedSkillId) ?? skills[0];
          confirmSkill(chosen);
          return;
        }
        if (isCombatHotkey) {
          const num = Number.parseInt(key, 10);
          if (num >= 1 && num <= skills.length) {
            const sk = skills[num - 1];
            setInspectedSkillId(sk.id);
            confirmSkill(sk);
          }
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
          const chosen =
            APOTHECARY_ITEMS.find((it) => it.id === inspectedItemId) ??
            APOTHECARY_ITEMS[0];
          confirmItem(chosen);
          return;
        }
        if (isCombatHotkey) {
          const num = Number.parseInt(key, 10);
          if (num >= 1 && num <= APOTHECARY_ITEMS.length) {
            const item = APOTHECARY_ITEMS[num - 1];
            setInspectedItemId(item.id);
            confirmItem(item);
          }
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
        if (isCombatHotkey) {
          const num = Number.parseInt(key, 10);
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
    ultimateCutIn,
    heavyFlash,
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
    confirmDialog,
    saveCodeModal,
    clearAllGameplayInputs,
    triggerDangerGrace,
    triggerIrisWipe,
    executeHeroAction,
    setBattleWithTransitionLock,
  ]);

  // ============================================================================
  // DUNGEON TRANSITIONS & INTERACTIONS
  // ============================================================================

  const enterDungeon = useCallback(
    (dungeonId: DungeonId) => {
      const d = DUNGEONS[dungeonId];
      triggerIrisWipe(
        dungeonId === 'mossback_hollow'
          ? '#0b2416'
          : dungeonId === 'sunken_crypt'
            ? '#130c29'
            : '#291108',
      );
      gameAudio.playPowerupChime();
      sharedInputRef.current.actions.confirm = false;
      setActiveVehicle('none');
      setOverworldReturnPos(d.overworldReturn);
      const spawnPos: PlayerMapPos = {x: d.spawn[0], z: d.spawn[1], rotY: 0};
      playerPosRef.current = spawnPos;
      setSceneSpawn({
        sceneKey: dungeonId,
        x: d.spawn[0],
        z: d.spawn[1],
        rotY: 0,
      });
      setMapPosSnapshot(spawnPos);
      setNearbyInteractable(null);
      setDangerPct(0);
      bossRoomAutoSavedRef.current = false;
      setCurrentDungeonRoom(getDungeonRoomAt(d, d.spawn[0], d.spawn[1]));
      clearDungeonGateFeedback();
      setActiveDungeon(dungeonId);
      handleRegionChange(dungeonId);
      if (tutorialTips.enabled && !tutorialTips.seenDungeonEntry) {
        setTutorialTips((prev) => ({...prev, seenDungeonEntry: true}));
        showTipCallout(
          {
            id: 'dungeon_entry',
            title:
              dungeonId === 'mossback_hollow'
                ? 'OVERGROWN ENTRY TIP'
                : 'DUNGEON TIP',
            message:
              'Step on glowing floor switches to unlock sealed gates, and check side alcoves for chests.',
          },
          11000,
        );
      } else {
        showToast(
          dungeonId === 'mossback_hollow'
            ? 'Entered Mossback Hollow! Room 1: Overgrown Entry — find the Vine-Gate Switch!'
            : `Entered ${d.name}! Explore the chambers to unlock the Boss Sanctum.`,
        );
      }
    },
    [
      handleRegionChange,
      showToast,
      tutorialTips.enabled,
      tutorialTips.seenDungeonEntry,
      showTipCallout,
      clearDungeonGateFeedback,
      triggerIrisWipe,
    ],
  );

  const handleDungeonRoomChange = useCallback(
    (room: DungeonRoomDef | null) => {
      setCurrentDungeonRoom(room);
      if (!room || !activeDungeon) return;
      const d = DUNGEONS[activeDungeon];
      if (room.isBossRoom && !bossRoomAutoSavedRef.current) {
        bossRoomAutoSavedRef.current = true;
        saveGameToLocal({
          kind: 'auto',
          locationLabel: `${d.name} · ${room.shortName}`,
          regionOverride: activeDungeon,
          playerPosOverride: {...playerPosRef.current},
        });
        gameAudio.playConfirmSelect();
        showToast(`Entered ${room.name} — Progress Auto-Saved!`);
      }
    },
    [activeDungeon, saveGameToLocal, showToast],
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
        (d?.id === 'sunken_lighthouse'
          ? 'lighthouse_isle'
          : d?.region === 1
            ? 'wilds'
            : d?.region === 2
              ? 'ruins'
              : d?.region === 3
                ? 'ridge'
                : 'town');
      triggerIrisWipe('#060a1f');
      gameAudio.playPowerupChime();
      sharedInputRef.current.actions.confirm = false;
      const outPos: PlayerMapPos = {x: destX, z: destZ, rotY: 0};
      playerPosRef.current = outPos;
      setSceneSpawn({
        sceneKey: 'overworld',
        x: destX,
        z: destZ,
        rotY: 0,
      });
      setMapPosSnapshot(outPos);
      setNearbyInteractable(null);
      triggerDangerGrace(
        customDest
          ? ENCOUNTER_GRACE_SEC.fastTravel
          : ENCOUNTER_GRACE_SEC.dungeonExit,
      );
      setIsMapOpen(false);
      clearDungeonGateFeedback();
      if (activeTipCallout?.id === 'dungeon_entry') {
        dismissTipCallout();
      }
      setActiveDungeon(null);
      setCurrentDungeonRoom(null);
      bossRoomAutoSavedRef.current = false;
      setOverworldReturnPos(null);
      setRegion(outRegion);
      showToast(
        customDest
          ? `Warped to ${customDest.label}!`
          : `Returned to the Overworld from ${d?.name ?? 'the dungeon'}!`,
      );
    },
    [activeDungeon, overworldReturnPos, triggerIrisWipe, showToast],
  );

  const handleActivateDungeonSwitch = useCallback(
    (dungeonId: DungeonId, switchId: string) => {
      const d = DUNGEONS[dungeonId];
      const sw = d.switches.find((s) => s.id === switchId);
      const eventId = ++gateFocusIdRef.current;
      const panDurationMs = 2150;
      const emitGateFeedback = (
        targetPos: [number, number],
        style: 'vine' | 'iron' | 'boss' | 'vault',
        title: string,
        subtitle: string,
      ) => {
        if (gateFocusTimerRef.current) {
          window.clearTimeout(gateFocusTimerRef.current);
        }
        if (gateBannerTimerRef.current) {
          window.clearTimeout(gateBannerTimerRef.current);
        }
        setDungeonGateFocus({
          id: eventId,
          dungeonId,
          targetPos,
          style,
          title,
          subtitle,
          timestamp: performance.now(),
          durationMs: panDurationMs,
        });
        setGateUnlockBanner({
          id: eventId,
          title,
          subtitle,
          style,
        });
        gateFocusTimerRef.current = window.setTimeout(() => {
          setDungeonGateFocus(null);
          gateFocusTimerRef.current = null;
        }, panDurationMs + 120);
        gateBannerTimerRef.current = window.setTimeout(() => {
          setGateUnlockBanner(null);
          gateBannerTimerRef.current = null;
        }, 2850);
      };

      // 1. Ordered Colored-Brazier Switch Sequence Puzzle
      if (sw?.puzzleId && d.orderedPuzzle && d.orderedPuzzle.id === sw.puzzleId) {
        const puzzle = d.orderedPuzzle;
        const alreadySolved = solvedDungeonVaults.includes(puzzle.vaultId);
        const res = evaluateOrderedSwitchStep(
          puzzle,
          activatedDungeonSwitches,
          switchId,
          alreadySolved,
        );
        if (res.outcome === 'already_solved' || res.outcome === 'already_lit') {
          return;
        }
        setActivatedDungeonSwitches(res.nextActivatedSwitches);
        if (res.outcome === 'reset') {
          gameAudio.playErrorBuzz();
          triggerHeavyImpactFlash('rgba(239, 68, 68, 0.24)');
          setPuzzleResetPulse({dungeonId, timestamp: performance.now()});
          showToast(
            `Wrong rune order! Sequence reset — match the ascending braziers (${puzzle.cueHint}).`,
          );
          return;
        }
        if (res.outcome === 'step_ok') {
          gameAudio.playConfirmSelect();
          triggerHeavyImpactFlash('rgba(253, 224, 71, 0.16)');
          showToast(
            `${sw.name} lit (${res.stepIndex}/${res.totalSteps})! Follow the ascending braziers (${puzzle.cueHint}).`,
          );
          return;
        }
        // Completed full 3-switch ordered sequence -> Unseal Optional Relic Vault & Auto-Save!
        const nextVaults = solvedDungeonVaults.includes(puzzle.vaultId)
          ? solvedDungeonVaults
          : [...solvedDungeonVaults, puzzle.vaultId];
        setSolvedDungeonVaults(nextVaults);
        gameAudio.playStoneGrind();
        gameAudio.playLevelUpStinger();
        triggerHeavyImpactFlash('rgba(253, 224, 71, 0.3)');
        saveGameToLocal({
          kind: 'auto',
          locationLabel: `${d.name} · Vault`,
          regionOverride: dungeonId,
          activatedDungeonSwitchesOverride: res.nextActivatedSwitches,
          solvedDungeonVaultsOverride: nextVaults,
        });
        const vaultPos: [number, number] = d.vaultDoor
          ? gridToWorld(d.vaultDoor.cell[0], d.vaultDoor.cell[1])
          : [0, 0];
        emitGateFeedback(
          vaultPos,
          'vault',
          `${d.vaultDoor?.name ?? 'Relic Vault'} Unsealed!`,
          d.vaultDoor?.unlockSubtitle ?? 'Optional vault chamber is now open!',
        );
        return;
      }

      if (activatedDungeonSwitches.includes(switchId)) return;
      const nextSwitches = [...activatedDungeonSwitches, switchId];
      setActivatedDungeonSwitches(nextSwitches);
      gameAudio.playStoneGrind();

      if (sw?.opensWingGate) {
        const isVine = d.wingDoorStyle === 'vine';
        const gatePos: [number, number] = d.wingDoorCell
          ? gridToWorld(d.wingDoorCell[0], d.wingDoorCell[1])
          : [0, 0];
        triggerHeavyImpactFlash(
          isVine ? 'rgba(74, 222, 128, 0.22)' : 'rgba(253, 224, 71, 0.22)',
        );
        emitGateFeedback(
          gatePos,
          isVine ? 'vine' : 'iron',
          isVine
            ? 'Vine Gate Unlocked!'
            : `${d.wingDoorName ?? 'Wing Gate'} Unlocked!`,
          isVine
            ? 'Passage to Forked Cavern is now open!'
            : `${sw.name} opened the sealed passage!`,
        );
        return;
      }

      const seals = getBossSealProgress(
        d,
        nextSwitches,
        defeatedMiniBosses,
        unlockedDungeonDoors,
      );
      const bossGatePos = gridToWorld(d.bossDoorCell[0], d.bossDoorCell[1]);
      if (seals.isOpen) {
        setUnlockedDungeonDoors((prev) =>
          prev.includes(dungeonId) ? prev : [...prev, dungeonId],
        );
        triggerHeavyImpactFlash('rgba(52, 211, 153, 0.28)');
        emitGateFeedback(
          bossGatePos,
          'boss',
          'Boss Sanctum Unlocked!',
          `All ${seals.total} seals broken — path to ${d.bossName} is open!`,
        );
      } else {
        triggerHeavyImpactFlash('rgba(253, 224, 71, 0.18)');
        emitGateFeedback(
          bossGatePos,
          'boss',
          `Sanctum Seal Broken (${seals.broken}/${seals.total})!`,
          `${sw?.name ?? 'Floor Switch'} activated — ${seals.total - seals.broken} seal remaining.`,
        );
      }
    },
    [
      activatedDungeonSwitches,
      solvedDungeonVaults,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      triggerHeavyImpactFlash,
      saveGameToLocal,
      showToast,
    ],
  );

  const handleDungeonHazardHit = useCallback(
    (_dungeonId: DungeonId, hazard: DungeonHazardSpec) => {
      if (hazard.kind === 'magma_vent') {
        gameAudio.playMeleePunch();
        gameAudio.playErrorBuzz();
        triggerHeavyImpactFlash('rgba(249, 115, 22, 0.34)');
      } else {
        gameAudio.playStoneGrind();
        gameAudio.playErrorBuzz();
        triggerHeavyImpactFlash('rgba(56, 189, 248, 0.28)');
      }
      const chip = Math.max(
        4,
        Math.round(hazard.chipDamage * (assistOnRef.current ? 0.65 : 1.0)),
      );
      setParty((prev) =>
        prev.map((h) =>
          h.hp > 1 ? {...h, hp: Math.max(1, h.hp - chip)} : h,
        ),
      );
      showToast(
        hazard.kind === 'magma_vent'
          ? `Scorched by ${hazard.name} (-${chip} HP)! Watch the glowing heat ring before crossing.`
          : `${hazard.name} gave way (-${chip} HP)! Step clear when cracked flagstones tremble.`,
      );
    },
    [triggerHeavyImpactFlash, showToast],
  );

  const handleBoardVehicle = useCallback(
    (v: 'ship' | 'airship') => {
      if (activeDungeon) return;
      const prog = getEndgameProgressionState(defeatedBosses, partyRef.current);
      if (v === 'ship' && !prog.shipUnlocked) {
        gameAudio.playErrorBuzz();
        showToast('Defeat the Bone Warlord in Sunken Crypt to unlock the Sailing Ship!');
        return;
      }
      if (v === 'airship' && !prog.airshipUnlocked) {
        gameAudio.playErrorBuzz();
        showToast(
          prog.canPromote
            ? 'All 3 Shrines cleared! Visit Guild Master Vance in Alderbrook for Class Promotion & the Airship!'
            : `Clear all 3 Regional Shrines (${prog.regionalShrinesCleared}/3) and complete Class Promotion with Vance to unlock the Airship!`,
        );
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
    if (
      activeDungeon ||
      activeVehicle === 'none' ||
      isExploreInputBlocked ||
      performance.now() < interactBlockedUntilRef.current
    ) {
      return;
    }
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
  }, [activeDungeon, activeVehicle, isExploreInputBlocked, showToast]);

  const handleInteract = useCallback(
    (def: InteractableDef) => {
      if (
        isExploreInputBlocked ||
        performance.now() < interactBlockedUntilRef.current
      ) {
        return;
      }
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
        if (def.id === 'monolith_4') {
          revealMapSecrets(['frostpeak_isle', 'secret_boss_frost']);
        } else if (def.id === 'monolith_5') {
          revealMapSecrets(['sunken_atoll', 'secret_boss_atoll']);
        }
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
        const nextClaimed = [...claimedShrines, def.id];
        const nextGoldTotal = gold + r.gold;
        const nextGearStash = r.gearId
          ? {
              ...gearStash,
              [r.gearId]: (gearStash[r.gearId] ?? 0) + 1,
            }
          : gearStash;
        const blessedParty = partyRef.current.map((h) => {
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
        });
        const nextScoreTotal = gameStateRef.current.score + r.score;
        setClaimedShrines(nextClaimed);
        setGold(nextGoldTotal);
        if (r.gearId) {
          setGearStash(nextGearStash);
        }
        setParty(blessedParty);
        setGameState((prev) => ({...prev, score: nextScoreTotal}));
        saveGameToLocal({
          kind: 'auto',
          locationLabel: def.name,
          partyOverride: blessedParty,
          goldOverride: nextGoldTotal,
          gearStashOverride: nextGearStash,
          claimedShrinesOverride: nextClaimed,
          scoreOverride: nextScoreTotal,
        });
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
      if (def.id === 'monument_alderbrook') {
        const names: string[] = [];
        if (defeatedBosses.includes(1)) names.push('Mossback Colossus (Verdant Wilds)');
        if (defeatedBosses.includes(2)) names.push('Bone Warlord (Sunken Crypt)');
        if (defeatedBosses.includes(3)) names.push('Dread Wyvern (Volcanic Caldera)');
        if (defeatedBosses.includes(4)) names.push('Obsidian Overlord (Dark Citadel)');
        gameAudio.playPowerupChime();
        setDialogueState({
          speaker: 'Champions Monument',
          role: `Alderbrook Plaza · ${names.length}/4 Vanquished`,
          lines: [
            names.length > 0
              ? `ENGRAVED SHRINE VICTORIES:\n• ${names.join('\n• ')}`
              : 'The golden plaque awaits the Guild’s first great shrine victory.',
            defeatedBosses.includes(4)
              ? 'May the realm never forget the Four Crowned Champions of Alderbrook!'
              : 'Raise your eyes northward—the Guild Airship stands ready beyond the North Gate for the Dark Citadel!',
          ],
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      if (def.kind === 'dungeon_exit' || def.kind === 'dungeon_portal') {
        exitDungeon();
        return;
      }
      if (def.kind === 'dungeon_switch' && def.dungeonId && def.switchId) {
        const d = DUNGEONS[def.dungeonId];
        const vaultSolved = Boolean(
          def.puzzleId &&
            d.vaultDoor &&
            solvedDungeonVaults.includes(d.vaultDoor.vaultId),
        );
        if (vaultSolved || activatedDungeonSwitches.includes(def.switchId)) {
          gameAudio.playMenuNav();
          showToast(`${def.name} is already activated!`);
        } else {
          handleActivateDungeonSwitch(def.dungeonId, def.switchId);
        }
        return;
      }
      if (def.kind === 'dungeon_vault_door' && def.dungeonId) {
        gameAudio.playErrorBuzz();
        const d = DUNGEONS[def.dungeonId];
        const pz = d.orderedPuzzle;
        const litCount = pz
          ? pz.sequence.filter((id) => activatedDungeonSwitches.includes(id))
              .length
          : 0;
        setDialogueState({
          speaker: `${def.name} (${litCount}/${pz?.sequence.length ?? 3} Runes)`,
          role: `${d.name} · Optional Puzzle Vault`,
          lines: [
            d.vaultDoor?.hint ??
              'Activate the colored runes in ascending brazier order to unseal this optional Relic Vault!',
          ],
          page: 0,
        });
        setMode('DIALOGUE');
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
        triggerDangerGrace(ENCOUNTER_GRACE_SEC.campfireRest);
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
            d.wingDoorHint ??
              'Heavy iron bars seal off this passage! Search the chamber for a nearby switch or lever to open it.',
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
        const mbId = def.miniBossId ?? d.miniBossId;
        if (defeatedMiniBosses.includes(mbId)) return;
        const isVaultGuard = Boolean(def.requiredVaultId);
        if (
          isVaultGuard &&
          def.requiredVaultId &&
          !solvedDungeonVaults.includes(def.requiredVaultId)
        ) {
          return;
        }
        gameAudio.playConfirmSelect();
        startBattle(d.region, undefined, {
          dungeonId: def.dungeonId,
          miniBossId: mbId,
          miniBossUnlocksDungeon:
            !isVaultGuard && d.miniBossUnlocksDoor ? def.dungeonId : undefined,
          ...(isVaultGuard
            ? {
                customMiniBoss: {
                  name: def.name,
                  archetype: def.miniBossArchetype ?? d.miniBossArchetype,
                  primaryColor: def.miniBossPrimaryColor,
                  accentColor: def.miniBossAccentColor,
                  isVaultGuardian: true,
                },
              }
            : {}),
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
        setApothecaryQty(1);
        setMode('SHOP_APOTHECARY');
        return;
      }
      if (def.kind === 'guild_master') {
        gameAudio.playConfirmSelect();
        setMode('GUILD_MASTER');
        return;
      }
      if (def.kind === 'guild_arena') {
        if (!defeatedBosses.includes(4) && !victoryCrowned) {
          gameAudio.playErrorBuzz();
          showToast(
            'Defeat the Obsidian Overlord in the Dark Citadel to unlock the Guild Boss Rush Arena!',
          );
          return;
        }
        gameAudio.playConfirmSelect();
        setBossRushRun({
          active: false,
          stageIndex: 0,
          totalStages: BOSS_RUSH_STAGES.length,
          itemsUsed: 0,
          maxItems: BOSS_RUSH_MAX_ITEMS,
          turnsTaken: 0,
          startedAtMs: Date.now(),
          elapsedSec: 0,
          valorEarned: 0,
          phase: 'intro',
        });
        setMode('GUILD_ARENA');
        return;
      }
      if (def.kind === 'bounty_board') {
        gameAudio.playConfirmSelect();
        setStarterChecklist((prev) =>
          prev.bounty ? prev : {...prev, bounty: true},
        );
        const shrinesCleared = [1, 2, 3].filter((id) =>
          defeatedBosses.includes(id),
        ).length;
        const firstReady = GUILD_BOUNTIES.find((b) =>
          isBountyReadyToClaim(b, bountyProgress, defeatedBosses, shrinesCleared),
        );
        if (firstReady) {
          setBountyBoardTab(firstReady.tier);
        }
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
        if (r.isMimic) {
          gameAudio.playBossChargeTelegraph();
          triggerHeavyImpactFlash('rgba(239, 68, 68, 0.36)', true);
          showToast(`AMBUSH! ${def.name} is a GILDED MIMIC!`);
          startBattle(activeDungeon === 'volcanic_caldera' ? 3 : 2, undefined, {
            dungeonId: activeDungeon ?? undefined,
            mimicChest: {
              chestId: def.id,
              chestName: def.name,
              rewardGold: r.gold,
              rewardGearId: r.gearId,
              rewardItemId: r.itemId,
              rewardItemCount: r.itemCount,
            },
          });
          return;
        }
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
        setWellRestedBattles(WELL_RESTED_BUFF.battles);
        wellRestedBattlesRef.current = WELL_RESTED_BUFF.battles;
        triggerDangerGrace(ENCOUNTER_GRACE_SEC.campfireRest);
        gameAudio.playCampfireRest();
        saveGameToLocal({
          kind: 'auto',
          locationLabel: def.name,
          partyOverride: healedParty,
          usedCampfiresOverride: nextUsed,
          discoveredCampfiresOverride: nextDiscovered,
          wellRestedBattlesOverride: WELL_RESTED_BUFF.battles,
        });
        showToast(
          `Rested at ${def.name}! Well Rested (+10% XP, +10% ATK/DEF for ${WELL_RESTED_BUFF.battles} battles) & Auto-Saved!`,
        );
        return;
      }
      if (def.kind === 'boss_shrine' && def.bossRegion) {
        gameAudio.playConfirmSelect();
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
      // 4. MULTI-STEP CROSS-TOWN NPC SIDE QUESTS, AIRSHIP MOORING RECALL & ISLAND/SHRINE MAP HINTS
      if (def.kind === 'npc') {
        // Alderbrook North Gate Warden (Scout Rowan) can recall a parked Guild Airship back to the North Gate meadow
        if (
          def.id === 'npc_scout' &&
          getEndgameProgressionState(defeatedBosses, partyRef.current)
            .airshipUnlocked &&
          activeVehicle !== 'airship' &&
          Math.hypot(
            airshipPos[0] - DEFAULT_AIRSHIP_POS[0],
            airshipPos[1] - DEFAULT_AIRSHIP_POS[1],
          ) > 6
        ) {
          gameAudio.playPowerupChime();
          setAirshipPos(DEFAULT_AIRSHIP_POS);
          saveGameToLocal({
            kind: 'auto',
            locationLabel: 'Alderbrook',
            airshipPosOverride: DEFAULT_AIRSHIP_POS,
          });
          showToast('Guild Airship recalled to Alderbrook North Gate!');
          setDialogueState({
            speaker: def.name,
            role: def.roleLabel,
            lines: [
              'Hail, promoted champions! I signaled the flight crew—your Guild Airship has been recalled and moored right outside Alderbrook North Gate!',
              'Whenever you park the Airship on a distant island or plateau, you can also tap Recall Airship on the Realm Map anytime.',
            ],
            page: 0,
            npcPortrait: {
              role: 'guard',
              skinColor: def.skinColor,
              clothesColor: def.clothesColor,
              pantsColor: def.pantsColor,
            },
          });
          setMode('DIALOGUE');
          return;
        }
        if (def.id === 'portmire_npc_2') {
          // Ferryman Rook hints at Frostpeak Isle (NE) & Sunken Atoll (SW)
          revealMapSecrets(['frostpeak_isle', 'sunken_atoll']);
        } else if (def.id === 'portmire_npc_3') {
          // Watchwoman Nera hints at Frostpeak Isle (NE)
          revealMapSecrets(['frostpeak_isle']);
        } else if (def.id === 'ashenwatch_npc_3') {
          // Scribe Orlo hints at mountain-ringed hidden shrines (Skycrest)
          revealMapSecrets(['skycrest_shrine']);
        } else if (def.id === 'pirate_npc_clue') {
          // Old Pip hints at Pirate Cove & Corsair's Shoal buried coastal chests
          revealMapSecrets(['archipelago_revealed']);
        }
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
        const progNow = getEndgameProgressionState(
          defeatedBosses,
          partyRef.current,
        );
        const contextualLines =
          def.kind === 'npc'
            ? getContextualNpcGreeting(def.id, {
                defeatedBosses,
                isPartyPromoted: progNow.isPartyPromoted,
                victoryCrowned,
              })
            : null;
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
          lines: contextualLines ?? def.dialogue,
          page: 0,
          npcPortrait,
        });
        setMode('DIALOGUE');
      }
    },
    [
      isExploreInputBlocked,
      activeVehicle,
      airshipPos,
      gold,
      gearStash,
      bountyProgress,
      defeatedBosses,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      activatedDungeonSwitches,
      solvedDungeonVaults,
      openedSecretWalls,
      usedDungeonSprings,
      openedChests,
      usedCampfires,
      claimedShrines,
      sideQuests,
      inspectedMonoliths,
      defeatedSecretBosses,
      discoveredCampfires,
      revealMapSecrets,
      handleBoardVehicle,
      triggerHeavyImpactFlash,
      enterDungeon,
      exitDungeon,
      handleActivateDungeonSwitch,
      startBattle,
      saveGameToLocal,
      showToast,
      victoryCrowned,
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
    if (
      activeShop.shopId === 'alderbrook_armory' &&
      gear.alderbrookUnlockShrines &&
      regionalBossesCleared < gear.alderbrookUnlockShrines
    ) {
      gameAudio.playErrorBuzz();
      showToast(
        `${gear.name} unlocks in Alderbrook after Shrine ${gear.alderbrookUnlockShrines}!`,
      );
      return;
    }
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
    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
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
    setStarterChecklist((prev) =>
      prev.armory ? prev : {...prev, armory: true},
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

    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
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
    setStarterChecklist((prev) =>
      prev.armory ? prev : {...prev, armory: true},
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

    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
    setGearStash((prev) => ({
      ...prev,
      [currentId]: (prev[currentId] ?? 0) + 1,
    }));
    setParty((prev) =>
      prev.map((h, i) => (i === heroIdx ? applyGearChange(h, slot, null) : h)),
    );
  };

  const handleSaveLoadoutPreset = (heroIdx: number, slotIdx: 0 | 1) => {
    const hero = party[heroIdx];
    if (!hero) return;
    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
    const preset: GearLoadoutPreset = {
      name: `P${slotIdx + 1}`,
      weaponId: hero.weaponId ?? null,
      armorId: hero.armorId ?? null,
      accessoryId: hero.accessoryId ?? null,
    };
    setLoadoutPresets((prev) => {
      const curArr = prev[hero.id] ? [...prev[hero.id]] : [null, null];
      curArr[slotIdx] = preset;
      return {...prev, [hero.id]: curArr};
    });
    showToast(`Saved ${hero.name}’s current gear to Preset ${slotIdx + 1}!`);
  };

  const handleApplyLoadoutPreset = (heroIdx: number, slotIdx: 0 | 1) => {
    const hero = party[heroIdx];
    if (!hero) return;
    const preset = loadoutPresets[hero.id]?.[slotIdx];
    if (!preset) {
      gameAudio.playErrorBuzz();
      showToast(`No gear saved in Preset ${slotIdx + 1} yet.`);
      return;
    }
    let nextHero = {...hero};
    const nextStash = {...gearStash};
    let swapped = 0;
    let missing = 0;
    const slots: Array<'weapon' | 'armor' | 'accessory'> = [
      'weapon',
      'armor',
      'accessory',
    ];
    for (const slot of slots) {
      const targetId =
        slot === 'weapon'
          ? preset.weaponId
          : slot === 'armor'
            ? preset.armorId
            : preset.accessoryId;
      const curId =
        slot === 'weapon'
          ? nextHero.weaponId
          : slot === 'armor'
            ? nextHero.armorId
            : nextHero.accessoryId;
      if (targetId === curId) continue;
      if (!targetId) {
        if (curId) nextStash[curId] = (nextStash[curId] ?? 0) + 1;
        nextHero = applyGearChange(nextHero, slot, null);
        swapped++;
        continue;
      }
      const gDef = ARMORY_GEAR.find((g) => g.id === targetId);
      if (!gDef || (gDef.promotedOnly && !nextHero.promoted)) {
        missing++;
        continue;
      }
      if ((nextStash[targetId] ?? 0) <= 0) {
        missing++;
        continue;
      }
      nextStash[targetId] = Math.max(0, (nextStash[targetId] ?? 0) - 1);
      if (curId) nextStash[curId] = (nextStash[curId] ?? 0) + 1;
      nextHero = applyGearChange(nextHero, slot, gDef);
      swapped++;
    }
    if (swapped === 0) {
      if (missing > 0) {
        gameAudio.playErrorBuzz();
        showToast(
          `Preset ${slotIdx + 1} items are missing or equipped by another hero.`,
        );
      } else {
        playTick();
        showToast(`${hero.name} already wears Preset ${slotIdx + 1}.`);
      }
      return;
    }
    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
    setGearStash(nextStash);
    setParty((prev) => prev.map((h, i) => (i === heroIdx ? nextHero : h)));
    showToast(
      missing > 0
        ? `Applied Preset ${slotIdx + 1} (${swapped} swapped, ${missing} unavailable).`
        : `Swapped ${hero.name} to Preset ${slotIdx + 1}!`,
    );
  };

  const handleOptimizePartyGear = () => {
    const nextParty = party.map((h) => ({...h}));
    const nextStash: Record<string, number> = {...gearStash};
    let upgradesEquipped = 0;

    // Greedy multi-pass optimizer reusing class-weighted scoring across all heroes & slots
    for (let pass = 0; pass < 16; pass++) {
      let bestMove: {
        heroIdx: number;
        gear: GearDef;
        score: number;
      } | null = null;

      for (const [gearId, count] of Object.entries(nextStash)) {
        if ((count ?? 0) <= 0) continue;
        const gear = ARMORY_GEAR.find((g) => g.id === gearId);
        if (!gear) continue;
        for (let hIdx = 0; hIdx < nextParty.length; hIdx++) {
          const hero = nextParty[hIdx];
          if (gear.promotedOnly && !hero.promoted) continue;
          const currentId =
            gear.slot === 'weapon'
              ? hero.weaponId
              : gear.slot === 'armor'
                ? hero.armorId
                : hero.accessoryId;
          if (currentId === gear.id) continue;
          const curGear = ARMORY_GEAR.find((g) => g.id === currentId);
          const {weightedScore, normalizedNet} = scoreGearDeltaForHero(
            hero,
            gear,
            curGear,
          );
          if (weightedScore > 0.25 && normalizedNet > 0) {
            if (!bestMove || weightedScore > bestMove.score + 0.05) {
              bestMove = {heroIdx: hIdx, gear, score: weightedScore};
            }
          }
        }
      }

      if (!bestMove) break;
      const targetHero = nextParty[bestMove.heroIdx];
      const displacedId =
        bestMove.gear.slot === 'weapon'
          ? targetHero.weaponId
          : bestMove.gear.slot === 'armor'
            ? targetHero.armorId
            : targetHero.accessoryId;
      nextStash[bestMove.gear.id] = Math.max(
        0,
        (nextStash[bestMove.gear.id] ?? 0) - 1,
      );
      if (displacedId) {
        nextStash[displacedId] = (nextStash[displacedId] ?? 0) + 1;
      }
      nextParty[bestMove.heroIdx] = applyGearChange(
        targetHero,
        bestMove.gear.slot,
        bestMove.gear,
      );
      upgradesEquipped += 1;
    }

    if (upgradesEquipped === 0) {
      gameAudio.playCrispClick();
      showToast('Party gear is already optimal!');
      return;
    }

    playEquipFoley(masterVolumeRef.current, sfxMutedRef.current);
    setGearStash(nextStash);
    setParty(nextParty);
    setStarterChecklist((prev) =>
      prev.armory ? prev : {...prev, armory: true},
    );
    showToast(
      `Optimized gear: ${upgradesEquipped} upgrade${upgradesEquipped === 1 ? '' : 's'} equipped from Stash!`,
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
      const cur = playerPosRef.current;
      let airshipRecalledFromCitadel = false;
      // Cleanly park any active vehicle (or recall to home dock/meadow if over inaccessible terrain
      // or departing the mountain-ringed Dark Citadel plateau)
      if (activeVehicle === 'ship') {
        setShipPos(
          findDockBeachPoint(cur.x, cur.z) ? [cur.x, cur.z] : DEFAULT_SHIP_POS,
        );
        setActiveVehicle('none');
      } else if (activeVehicle === 'airship') {
        const onCitadelPlateau = inRect(cur.x, cur.z, CITADEL_MOUNTAIN_OUTER);
        if (onCitadelPlateau || !canAirshipLand(cur.x, cur.z)) {
          setAirshipPos(DEFAULT_AIRSHIP_POS);
          airshipRecalledFromCitadel = onCitadelPlateau;
        } else {
          setAirshipPos([cur.x, cur.z]);
        }
        setActiveVehicle('none');
      } else if (
        getEndgameProgressionState(defeatedBosses, partyRef.current)
          .airshipUnlocked &&
        (region === 'citadel' ||
          inRect(cur.x, cur.z, CITADEL_MOUNTAIN_OUTER)) &&
        inRect(airshipPos[0], airshipPos[1], CITADEL_MOUNTAIN_OUTER)
      ) {
        setAirshipPos(DEFAULT_AIRSHIP_POS);
        airshipRecalledFromCitadel = true;
      }
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      triggerIrisWipe('#07113d');
      triggerDangerGrace(ENCOUNTER_GRACE_SEC.fastTravel);
      gameAudio.playPowerupChime();
      setIsMapOpen(false);
      setTeleportRequest((prev) => ({token: prev.token + 1, x, z}));
      showToast(
        airshipRecalledFromCitadel
          ? `Fast Traveled to ${label}! Guild Airship recalled to Alderbrook North Gate.`
          : `Fast Traveled to ${label}!`,
      );
    },
    [
      activeDungeon,
      activeVehicle,
      region,
      airshipPos,
      exitDungeon,
      triggerDangerGrace,
      triggerIrisWipe,
      showToast,
    ],
  );

  const handleRecallAirship = useCallback(() => {
    const prog = getEndgameProgressionState(defeatedBosses, partyRef.current);
    if (!prog.airshipUnlocked) {
      gameAudio.playErrorBuzz();
      showToast(
        prog.canPromote
          ? 'Visit Guild Master Vance in Alderbrook for Class Promotion to unlock the Guild Airship!'
          : `Clear all 3 Regional Shrines (${prog.regionalShrinesCleared}/3) and promote with Vance to unlock the Guild Airship!`,
      );
      return;
    }
    if (activeVehicle === 'airship') {
      gameAudio.playMenuNav();
      showToast('You are currently piloting the Guild Airship — land on any open grass tile.');
      return;
    }
    const alreadyMoored =
      Math.hypot(
        airshipPos[0] - DEFAULT_AIRSHIP_POS[0],
        airshipPos[1] - DEFAULT_AIRSHIP_POS[1],
      ) <= 6;
    gameAudio.playPowerupChime();
    setAirshipPos(DEFAULT_AIRSHIP_POS);
    if (!alreadyMoored) {
      saveGameToLocal({
        kind: 'auto',
        locationLabel: REGION_LABELS[region]?.name ?? 'Alderbrook',
        airshipPosOverride: DEFAULT_AIRSHIP_POS,
      });
    }
    showToast(
      alreadyMoored
        ? 'Guild Airship is moored and ready outside Alderbrook North Gate!'
        : 'Guild Airship recalled to Alderbrook North Gate!',
    );
  }, [activeVehicle, airshipPos, defeatedBosses, region, saveGameToLocal, showToast]);

  const handleBuyConsumable = (
    itemId: string,
    unitCost: number,
    name: string,
    qty = 1,
  ) => {
    const safeQty = Math.max(1, Math.floor(qty));
    const totalCost = unitCost * safeQty;
    if (gold < totalCost) {
      gameAudio.playErrorBuzz();
      showToast(
        safeQty > 1
          ? `Not enough Gold for ${safeQty}x ${name} (${formatGoldAmount(totalCost)})!`
          : 'Not enough Gold!',
      );
      return;
    }
    gameAudio.playShopBuy();
    setGold((g) => g - totalCost);
    setInventory((prev) => ({
      ...prev,
      [itemId]: (prev[itemId] ?? 0) + safeQty,
    }));
    showToast(
      safeQty > 1
        ? `Purchased ${safeQty}x ${name} (-${formatGoldAmount(totalCost)})!`
        : `Purchased ${name}!`,
    );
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
    triggerDangerGrace(ENCOUNTER_GRACE_SEC.innReturn);
    gameAudio.playInnSleepMelody();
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
    clearAllGameplayInputs(260);
    setMode('EXPLORE');
  };

  const handlePromoteParty = () => {
    const prog = getEndgameProgressionState(defeatedBosses, party);
    if (!prog.allRegionalShrinesCleared) {
      gameAudio.playErrorBuzz();
      showToast(
        `Defeat remaining Shrine${prog.remainingShrines.length === 1 ? '' : 's'} first: ${prog.remainingShrines.map((s) => s.name).join(', ')}!`,
      );
      return;
    }
    if (prog.isPartyPromoted) {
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

    const nextScoreTotal = gameStateRef.current.score + 800;
    setParty(promotedParty);
    setGameState((prev) => ({
      ...prev,
      score: nextScoreTotal,
      level: TOTAL_LEVELS,
    }));
    setAirshipPos(DEFAULT_AIRSHIP_POS);
    gameAudio.playLevelUpFanfare();
    triggerHeavyImpactFlash('rgba(253, 224, 71, 0.36)');
    saveGameToLocal({
      kind: 'auto',
      locationLabel: 'Alderbrook Guild Hall',
      partyOverride: promotedParty,
      regionOverride: 'town',
      scoreOverride: nextScoreTotal,
      levelOverride: TOTAL_LEVELS,
      airshipPosOverride: DEFAULT_AIRSHIP_POS,
    });
    if (gateBannerTimerRef.current) {
      window.clearTimeout(gateBannerTimerRef.current);
    }
    setGateUnlockBanner({
      id: ++gateFocusIdRef.current,
      title: 'GUILD AIRSHIP UNLOCKED!',
      subtitle:
        'Class Promotion Complete — Board outside Alderbrook North Gate to fly to the Dark Citadel!',
      style: 'boss',
    });
    gateBannerTimerRef.current = window.setTimeout(() => {
      setGateUnlockBanner(null);
      gateBannerTimerRef.current = null;
    }, 4000);
    showToast(
      'CLASS PROMOTION COMPLETE! Guild Airship unlocked outside Alderbrook North Gate — fly over the mountains to the Dark Citadel!',
    );
    clearAllGameplayInputs(260);
    setMode('EXPLORE');
  };

  const handleStartBossRush = useCallback(() => {
    preArenaSnapshotRef.current = {
      party: partyRef.current.map((h) => ({...h})),
      inventory: {...inventory},
    };
    const freshParty = partyRef.current.map((h) => ({
      ...h,
      hp: h.maxHp,
      mp: h.maxMp,
      defending: false,
      atkBuffTurns: 0,
      defBuffTurns: 0,
    }));
    setParty(freshParty);
    partyRef.current = freshParty;
    const stage0 = BOSS_RUSH_STAGES[0];
    setBossRushRun({
      active: true,
      stageIndex: 0,
      totalStages: BOSS_RUSH_STAGES.length,
      itemsUsed: 0,
      maxItems: BOSS_RUSH_MAX_ITEMS,
      turnsTaken: 0,
      startedAtMs: Date.now(),
      elapsedSec: 0,
      valorEarned: 0,
      phase: 'fighting',
    });
    startBattle(stage0.region, undefined, {
      bossRushStage: stage0,
    });
  }, [inventory, startBattle]);

  const handleNextBossRushStage = useCallback(() => {
    const curRun = bossRushRunRef.current;
    if (!curRun) return;
    const nextIdx = curRun.stageIndex;
    const nextStage = BOSS_RUSH_STAGES[nextIdx];
    if (!nextStage) return;
    setBossRushRun({
      ...curRun,
      active: true,
      phase: 'fighting',
    });
    startBattle(nextStage.region, undefined, {
      bossRushStage: nextStage,
    });
  }, [startBattle]);

  const handleCloseBossRushArena = useCallback(() => {
    if (preArenaSnapshotRef.current) {
      setParty(preArenaSnapshotRef.current.party);
      setInventory(preArenaSnapshotRef.current.inventory);
      preArenaSnapshotRef.current = null;
    }
    setBossRushRun(null);
    clearAllGameplayInputs(220);
    setMode('EXPLORE');
  }, [clearAllGameplayInputs]);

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
        hp = Math.max(1, Math.round(h.maxHp * 0.55));
      }
      const hiPotionHeal =
        APOTHECARY_ITEMS.find((it) => it.id === 'hi_potion')?.power ?? 125;
      const potionHeal =
        APOTHECARY_ITEMS.find((it) => it.id === 'potion')?.power ?? 50;
      while (hp > 0 && hp < h.maxHp && (potions > 0 || hiPotions > 0)) {
        if (h.maxHp - hp >= 80 && hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + hiPotionHeal);
        } else if (potions > 0) {
          potions -= 1;
          usedPotions += 1;
          hp = Math.min(h.maxHp, hp + potionHeal);
        } else if (hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + hiPotionHeal);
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
    (bounty: BountyDef): number =>
      getBountyProgressCount(bounty, bountyProgress, defeatedBosses),
    [bountyProgress, defeatedBosses],
  );

  const handleClaimBounty = (bounty: BountyDef) => {
    const shrinesCleared = [1, 2, 3].filter((id) =>
      defeatedBosses.includes(id),
    ).length;
    if (
      !isBountyReadyToClaim(
        bounty,
        bountyProgress,
        defeatedBosses,
        shrinesCleared,
      )
    ) {
      gameAudio.playErrorBuzz();
      return;
    }

    const norm = normalizeBountyProgress(bountyProgress);
    let nextBountyProgress: BountyProgress;
    let nextPinnedId = pinnedBountyId;

    if (bounty.repeatable) {
      const prevDone = norm.repeatableCompletions?.[bounty.id] ?? 0;
      nextBountyProgress = {
        ...norm,
        repeatableProgress: {
          ...(norm.repeatableProgress ?? {}),
          [bounty.id]: 0,
        },
        repeatableCompletions: {
          ...(norm.repeatableCompletions ?? {}),
          [bounty.id]: prevDone + 1,
        },
      };
    } else {
      const nextClaimed = norm.claimedIds.includes(bounty.id)
        ? norm.claimedIds
        : [...norm.claimedIds, bounty.id];
      nextBountyProgress = {
        ...norm,
        claimedIds: nextClaimed,
      };
      if (pinnedBountyId === bounty.id) {
        const nextUnclaimed = GUILD_BOUNTIES.find(
          (other) =>
            isBountyUnlocked(other, shrinesCleared) &&
            (other.repeatable || !nextClaimed.includes(other.id)),
        );
        nextPinnedId = nextUnclaimed?.id ?? null;
      }
    }

    const nextGoldTotal = gold + bounty.rewardGold;
    const nextInventory =
      bounty.rewardItemId && bounty.rewardItemCount
        ? {
            ...inventory,
            [bounty.rewardItemId]:
              (inventory[bounty.rewardItemId] ?? 0) + bounty.rewardItemCount,
          }
        : inventory;
    const nextGearStash = bounty.rewardGearId
      ? {
          ...gearStash,
          [bounty.rewardGearId]: (gearStash[bounty.rewardGearId] ?? 0) + 1,
        }
      : gearStash;

    setBountyProgress(nextBountyProgress);
    setPinnedBountyId(nextPinnedId);
    setGold(nextGoldTotal);
    if (bounty.rewardItemId && bounty.rewardItemCount) {
      setInventory(nextInventory);
    }
    if (bounty.rewardGearId) {
      setGearStash(nextGearStash);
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
        hero.xpToNext = getXpToNextLevel(hero.level);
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

    const scoreAward = bounty.repeatable ? 300 : bounty.tier === 2 ? 350 : 250;
    const nextScoreTotal = gameStateRef.current.score + scoreAward;
    setGameState((prev) => ({...prev, score: nextScoreTotal}));
    saveGameToLocal({
      kind: 'auto',
      locationLabel: 'Guild Bounty Board',
      partyOverride: nextParty,
      goldOverride: nextGoldTotal,
      inventoryOverride: nextInventory,
      gearStashOverride: nextGearStash,
      bountyProgressOverride: nextBountyProgress,
      pinnedBountyIdOverride: nextPinnedId,
      scoreOverride: nextScoreTotal,
    });
    if (leveledCallouts.length > 0) {
      gameAudio.playLevelUpFanfare();
    } else {
      playBountyClaimFanfare(masterVolumeRef.current, sfxMutedRef.current);
    }
    const repeatCount = bounty.repeatable
      ? (nextBountyProgress.repeatableCompletions?.[bounty.id] ?? 1)
      : 0;
    showToast(
      leveledCallouts.length > 0
        ? `Bounty Claimed! Level Up: ${leveledCallouts.join(', ')}`
        : bounty.repeatable
          ? `${bounty.title} #${repeatCount} Claimed (${bounty.rewardSummary})!`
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
          return {
            ...h,
            hp: Math.max(1, Math.round(h.maxHp * (item.power / 100))),
          };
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
    (gameState.status === 'START' ||
      gameState.status === 'PLAYING' ||
      gameState.status === 'VICTORY') &&
    !isHowToPlayOpen;
  const activeMusicTheme: RetroThemeId =
    gameState.status === 'START'
      ? 'town'
      : gameState.status === 'VICTORY'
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
                  region === 'ashenwatch' ||
                  region === 'pirate_cove'
                ? 'town'
                : 'overworld';
  const activeRegionMeta = REGION_LABELS[region] ?? REGION_LABELS.town;
  const creatorHero = party[selectedCreatorSlot] ?? party[0];
  const inspectedHero = party[partySheetHeroIdx] ?? party[0];
  const inspectedStats = inspectedHero
    ? getHeroStatBreakdown(inspectedHero, wellRestedBattles > 0)
    : null;
  const stashedGearList = ARMORY_GEAR.filter((g) => (gearStash[g.id] ?? 0) > 0);
  const endgameProg = useMemo(
    () => getEndgameProgressionState(defeatedBosses, party),
    [defeatedBosses, party],
  );
  const regionalBossesCleared = endgameProg.regionalShrinesCleared;
  const isPartyPromoted = endgameProg.isPartyPromoted;
  const canPromote = endgameProg.canPromote;
  const shipUnlocked = endgameProg.shipUnlocked;
  const airshipUnlocked = endgameProg.airshipUnlocked;
  const bossRushUnlocked = endgameProg.citadelCleared || victoryCrowned;

  const claimableBountyCount = GUILD_BOUNTIES.filter((b) =>
    isBountyReadyToClaim(b, bountyProgress, defeatedBosses, regionalBossesCleared),
  ).length;

  const pinnedBounty = useMemo(() => {
    if (!pinnedBountyId) return null;
    const found = GUILD_BOUNTIES.find((b) => b.id === pinnedBountyId);
    if (!found) return null;
    if (!isBountyUnlocked(found, regionalBossesCleared)) return null;
    if (!found.repeatable && bountyProgress.claimedIds.includes(found.id)) {
      return null;
    }
    return found;
  }, [pinnedBountyId, bountyProgress.claimedIds, regionalBossesCleared]);

  const turnInWaypoints = useMemo(
    () =>
      getTurnInWaypoints({
        pinnedBountyId: pinnedBounty?.id ?? null,
        bountyProgress,
        defeatedBosses,
        sideQuests,
        playerPos: mapPosSnapshot,
      }),
    [
      pinnedBounty?.id,
      bountyProgress,
      defeatedBosses,
      sideQuests,
      mapPosSnapshot.x,
      mapPosSnapshot.z,
    ],
  );

  // Auto-detect Starter Checklist Step 3 as soon as the party crosses Alderbrook's West Gate
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      activeDungeon ||
      starterChecklist.westGate
    ) {
      return;
    }
    if (
      region === 'wilds' ||
      region === 'briargate' ||
      (mapPosSnapshot.x <= -24.2 && Math.abs(mapPosSnapshot.z - 1) <= 16)
    ) {
      setStarterChecklist((prev) =>
        prev.westGate ? prev : {...prev, westGate: true},
      );
    }
  }, [
    gameState.status,
    activeDungeon,
    region,
    mapPosSnapshot.x,
    mapPosSnapshot.z,
    starterChecklist.westGate,
  ]);

  // Smoothly transition from Starter Checklist -> Active Main Quest once all 3 steps check off (or after 5 minutes)
  const starterAllChecked =
    starterChecklist.armory &&
    starterChecklist.bounty &&
    starterChecklist.westGate;
  useEffect(() => {
    if (starterChecklistTransitioned) return;
    if (playtimeSec >= 300 || defeatedBosses.length > 0) {
      setStarterChecklistTransitioned(true);
      return;
    }
    if (!starterAllChecked) return;
    const id = window.setTimeout(() => {
      setStarterChecklistTransitioned(true);
    }, 2400);
    return () => window.clearTimeout(id);
  }, [
    starterAllChecked,
    starterChecklistTransitioned,
    playtimeSec,
    defeatedBosses.length,
  ]);

  const isStarterChecklistActive =
    !starterChecklistTransitioned &&
    playtimeSec < 300 &&
    defeatedBosses.length === 0;
  const starterDoneCount =
    (starterChecklist.armory ? 1 : 0) +
    (starterChecklist.bounty ? 1 : 0) +
    (starterChecklist.westGate ? 1 : 0);

  // ONE-TIME CONTEXTUAL TIP 1: First Battle (Turn 1) — Shield & Elemental Weakness BREAK callout
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      mode !== 'BATTLE' ||
      !battle ||
      battle.phase === 'VICTORY_BANNER'
    ) {
      if (activeTipCallout?.id === 'battle_break') {
        dismissTipCallout();
      }
      return;
    }
    if (!tutorialTips.enabled || tutorialTips.seenBattleBreak) return;
    const firstWeakness = battle.enemies.find((e) => e.weaknesses.length > 0)
      ?.weaknesses[0];
    setTutorialTips((prev) => ({...prev, seenBattleBreak: true}));
    showTipCallout({
      id: 'battle_break',
      title: 'SHIELD BREAK TIP',
      message: `Match an enemy's elemental weakness icon to crack their Shield. At 0 Shield, they BREAK—stunned for 1 turn and taking ${COMBAT_BALANCE_CONFIG.brokenDamageMultiplier}x damage.`,
      weaknessPreview: firstWeakness ?? 'fire',
    });
  }, [
    gameState.status,
    mode,
    battle,
    tutorialTips.enabled,
    tutorialTips.seenBattleBreak,
    activeTipCallout?.id,
    showTipCallout,
    dismissTipCallout,
  ]);

  // ONE-TIME CONTEXTUAL TIP 3: First time any hero drops below 35% HP outside battle
  useEffect(() => {
    if (
    gameState.status !== 'PLAYING' ||
    mode !== 'EXPLORE' ||
    battle ||
    isGameMenuOpen ||
    isHowToPlayOpen ||
    isPartyMenuOpen ||
    isMapOpen ||
    !tutorialTips.enabled ||
    tutorialTips.seenLowHpHeal
  ) {
      return;
    }
    const lowHero = party.find((h) => h.hp / Math.max(1, h.maxHp) < 0.35);
    if (!lowHero) return;
    setTutorialTips((prev) => ({...prev, seenLowHpHeal: true}));
    showTipCallout(
      {
        id: 'low_hp_heal',
        title: 'LOW HP WARNING',
        message: `${lowHero.name} is below 35% HP! Tap Heal All inside the Guild Ledger (C) or rest at a Field Campfire.`,
      },
      12000,
    );
  }, [
    gameState.status,
    mode,
    battle,
    party,
    isGameMenuOpen,
    isHowToPlayOpen,
    isPartyMenuOpen,
    isMapOpen,
    tutorialTips.enabled,
    tutorialTips.seenLowHpHeal,
    showTipCallout,
  ]);

  const activeBestiaryEntry = useMemo(() => {
    if (selectedBestiaryId && bestiary[selectedBestiaryId]) {
      return ENEMY_TEMPLATES[selectedBestiaryId];
    }
    const firstDiscovered = Object.values(ENEMY_TEMPLATES).find((tpl) =>
      Boolean(bestiary[tpl.id]),
    );
    return firstDiscovered ?? null;
  }, [selectedBestiaryId, bestiary]);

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
      } else if (
        d.wingSwitchId &&
        !activatedDungeonSwitches.includes(d.wingSwitchId) &&
        d.wingDoorStyle === 'vine'
      ) {
        const vineSw = d.switches.find((sw) => sw.id === d.wingSwitchId);
        if (vineSw) {
          tx = vineSw.position[0];
          tz = vineSw.position[2];
          label = vineSw.name;
        }
      } else if (!seals.isOpen) {
        const nextSw = d.switches.find(
          (sw) => !sw.puzzleId && !activatedDungeonSwitches.includes(sw.id),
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

    // Prioritize ready Pinned Bounty or Step-2 Side Quest Turn-In Waypoints right in the HUD compass!
    if (turnInWaypoints.length > 0) {
      const primary = turnInWaypoints[0];
      const dx = primary.position[0] - mapPosSnapshot.x;
      const dz = primary.position[1] - mapPosSnapshot.z;
      return {
        name: `Turn In: ${primary.targetName}`,
        dir: getCardinalDirection(dx, dz),
        dist: Math.round(Math.hypot(dx, dz)),
        isTurnIn: true as const,
        turnInTitle: primary.title,
        turnInKind: primary.kind,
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
          isTurnIn: false as const,
        };
      }
    }

    // Right after Class Promotion while on foot in Alderbrook, guide directly to the moored Guild Airship!
    if (
      airshipUnlocked &&
      !endgameProg.citadelCleared &&
      activeVehicle === 'none' &&
      region === 'town' &&
      Math.hypot(
        airshipPos[0] - DEFAULT_AIRSHIP_POS[0],
        airshipPos[1] - DEFAULT_AIRSHIP_POS[1],
      ) <= 12
    ) {
      const dx = airshipPos[0] - mapPosSnapshot.x;
      const dz = airshipPos[1] - mapPosSnapshot.z;
      return {
        name: 'Board Guild Airship',
        dir: getCardinalDirection(dx, dz),
        dist: Math.round(Math.hypot(dx, dz)),
        isTurnIn: false as const,
      };
    }

    const shrines = TOWN_AND_WORLD_INTERACTABLES.filter((d) => {
      if (d.kind !== 'boss_shrine' && d.kind !== 'dungeon_entrance') return false;
      if (d.bossRegion === 4 && !airshipUnlocked) return false;
      return !defeatedBosses.includes(d.bossRegion ?? 0);
    });
    if (shrines.length === 0) return null;
    shrines.sort((a, b) => (a.bossRegion ?? 9) - (b.bossRegion ?? 9));
    const target = shrines[0];
    const dx = target.position[0] - mapPosSnapshot.x;
    const dz = target.position[2] - mapPosSnapshot.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const dir = getCardinalDirection(dx, dz);
    return {name: target.name, dir, dist, isTurnIn: false as const};
  }, [
    activeDungeon,
    unlockedDungeonDoors,
    activatedDungeonSwitches,
    defeatedMiniBosses,
    turnInWaypoints,
    canPromote,
    airshipUnlocked,
    endgameProg.citadelCleared,
    activeVehicle,
    region,
    airshipPos,
    defeatedBosses,
    mapPosSnapshot.x,
    mapPosSnapshot.z,
  ]);

  // Resolve which enemy sprite should highlight right now (hovered ORDER badge / arena hover / active target focus)
  const isSelectingSingleEnemy = Boolean(
    mode === 'BATTLE' &&
      battle &&
      battle.phase === 'SELECT_TARGET' &&
      (battle.pendingAction?.type === 'attack' ||
        (battle.pendingAction?.type === 'skill' &&
          battle.pendingAction.skill.target === 'single_enemy')),
  );
  const activeHighlightedEnemyIdx = useMemo(() => {
    if (mode !== 'BATTLE' || !battle || battle.phase === 'VICTORY_BANNER') {
      return null;
    }
    if (
      hoveredBattleEnemyIdx !== null &&
      battle.enemies[hoveredBattleEnemyIdx] &&
      battle.enemies[hoveredBattleEnemyIdx].hp > 0
    ) {
      return hoveredBattleEnemyIdx;
    }
    if (
      isSelectingSingleEnemy &&
      battle.enemies[focusedTargetIdx] &&
      battle.enemies[focusedTargetIdx].hp > 0
    ) {
      return focusedTargetIdx;
    }
    return null;
  }, [
    mode,
    battle,
    hoveredBattleEnemyIdx,
    isSelectingSingleEnemy,
    focusedTargetIdx,
  ]);

  // Active skill preview for elemental weakness flash & Shield-crack badge on enemy plates
  const activePreviewSkill = useMemo<SkillDef | null>(() => {
    if (
      mode !== 'BATTLE' ||
      !battle ||
      !activeBattleHero ||
      battle.phase === 'VICTORY_BANNER'
    ) {
      return null;
    }
    const skills = HERO_CLASSES[activeBattleHero.classId].skills;
    if (battle.phase === 'SELECT_SKILL') {
      return (
        skills.find((s) => s.id === inspectedSkillId) ?? skills[0] ?? null
      );
    }
    if (battle.phase === 'PLAYER_MENU' && inspectedSkillId) {
      return skills.find((s) => s.id === inspectedSkillId) ?? null;
    }
    if (
      battle.phase === 'SELECT_TARGET' &&
      battle.pendingAction?.type === 'skill'
    ) {
      return battle.pendingAction.skill;
    }
    return null;
  }, [mode, battle, activeBattleHero, inspectedSkillId]);

  // Edge-triggered soft low-HP warning chime when the party leader drops below 25% HP
  useEffect(() => {
    const leader = party[0];
    if (!leader || gameState.status !== 'PLAYING') {
      leaderLowHpRef.current = false;
      return;
    }
    const isLow = leader.hp > 0 && leader.hp / Math.max(1, leader.maxHp) < 0.25;
    if (isLow && !leaderLowHpRef.current) {
      playLowHpChime(masterVolumeRef.current, sfxMutedRef.current);
    }
    leaderLowHpRef.current = isLow;
  }, [party, gameState.status]);

  // Compute upcoming 6 actors for Battle Turn-Order Bar — preserves enemy letter suffixes
  // (e.g., Wolf A, Goblin B, Wolf C) and links directly to enemy sprite highlighting.
  const upcomingTurnActors = useMemo(() => {
    if (!battle || battle.phase === 'VICTORY_BANNER') return [];
    const list: Array<{
      key: string;
      name: string;
      fullName: string;
      side: 'hero' | 'enemy';
      enemyIdx: number | null;
      isCurrent: boolean;
      isBroken: boolean;
      isCharging: boolean;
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
            fullName: h.name,
            side: 'hero',
            enemyIdx: null,
            isCurrent: offset === 0,
            isBroken: false,
            isCharging: false,
          });
        }
      } else {
        const enIdx = battle.enemies.findIndex((e) => e.uid === entry.id);
        const en = enIdx >= 0 ? battle.enemies[enIdx] : undefined;
        if (en && en.hp > 0) {
          const isStunResolving =
            offset === 0 &&
            battle.phase === 'RESOLVING' &&
            battle.vfx?.actorSide === 'enemy' &&
            battle.vfx.actorIndex === enIdx &&
            battle.vfx.text === 'STUNNED';
          const isBroken = en.brokenTurns > 0 || isStunResolving;
          list.push({
            key: `${idx}-${en.uid}`,
            name: formatEnemyOrderLabel(en),
            fullName: en.name,
            side: 'enemy',
            enemyIdx: enIdx,
            isCurrent: offset === 0,
            isBroken,
            isCharging: Boolean(en.chargingSpecial && !isBroken),
          });
        }
      }
    }
    return list;
  }, [battle, party]);

  // Compute tactical uppercase Top HUD location title (e.g., "ALDERBROOK • GUILD HALL")
  const tacticalLocationLabel = useMemo(() => {
    if (activeDungeon) {
      const d = DUNGEONS[activeDungeon];
      const mainRoomsCount = d.rooms.filter((r) => !r.isOptionalVault).length;
      const roomTag = currentDungeonRoom
        ? currentDungeonRoom.isOptionalVault
          ? currentDungeonRoom.shortName.toUpperCase()
          : `R${currentDungeonRoom.index}/${mainRoomsCount}`
        : 'ENTRANCE';
      return `${d.name.toUpperCase()} • ${roomTag}`;
    }
    if (region === 'town') {
      const {x, z} = mapPosSnapshot;
      if (x <= -7 && z <= -3) return 'ALDERBROOK • ARMORY';
      if (x >= 7 && z <= -3) return 'ALDERBROOK • APOTHECARY';
      if (x >= 6 && z >= 6) return 'ALDERBROOK • GOLDEN FLAGON';
      if (z <= -16) return 'ALDERBROOK • NORTH GATE';
      return 'ALDERBROOK • GUILD HALL';
    }
    if (region === 'briargate') return 'BRIARGATE • OUTPOST';
    if (region === 'port_mire') return 'PORT MIRE • HARBOR';
    if (region === 'ashenwatch') return 'ASHENWATCH • BASTION';
    if (region === 'pirate_cove') return 'PIRATE COVE • DOCK';
    if (region === 'sunscorched_wastes') return 'SUNSCORCHED WASTES';
    if (region === 'lighthouse_isle') return 'LIGHTHOUSE ISLE';
    if (region === 'corsair_shoal') return "CORSAIR'S SHOAL";
    if (region === 'citadel') return 'DARK CITADEL • PLATEAU';
    if (region === 'ocean') return 'OUTER OCEAN • HIGH SEAS';
    if (region === 'frostpeak_isle') return 'FROSTPEAK ISLE';
    if (region === 'sunken_atoll') return 'SUNKEN ATOLL';
    if (region === 'skypass_shrine') return 'SKYCREST SHRINE';
    return activeRegionMeta.name.toUpperCase();
  }, [
    activeDungeon,
    currentDungeonRoom,
    region,
    mapPosSnapshot.x,
    mapPosSnapshot.z,
    activeRegionMeta.name,
  ]);

  // Unified responsive vertical & horizontal safe-zone classes for exploration banners/toasts/tips:
  // Keeps every transient banner cleanly below the Top HUD Stack (Header + Quest Tracker)
  // on narrow portrait screens and clear of the top-right fullscreen icon on every viewport.
  const hasPortraitQuestCard =
    mode === 'EXPLORE' &&
    !activeDungeon &&
    (isStarterChecklistActive ||
      Boolean(
        pinnedBounty ||
          turnInWaypoints.length > 0 ||
          canPromote ||
          compassObjective,
      ));
  const exploreBannerSafeCls =
    mode === 'BATTLE'
      ? 'top-[calc(144px+env(safe-area-inset-top,0px))] sm:top-[calc(94px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(78px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[16px] sm:pr-[86px]'
      : `px-3 sm:top-[calc(50px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(42px+env(safe-area-inset-top,0px))] sm:pl-[264px] sm:pr-[86px] ${
          !activeDungeon && isStarterChecklistActive && showBountyTracker
            ? 'top-[calc(182px+env(safe-area-inset-top,0px))]'
            : activeDungeon
              ? 'top-[calc(144px+env(safe-area-inset-top,0px))]'
              : hasPortraitQuestCard && showBountyTracker
                ? 'top-[calc(154px+env(safe-area-inset-top,0px))]'
                : hasPortraitQuestCard
                  ? 'top-[calc(118px+env(safe-area-inset-top,0px))]'
                  : 'top-[calc(84px+env(safe-area-inset-top,0px))]'
        }`;

  return (
    <div
      className={`fixed inset-0 overflow-hidden touch-none flex flex-col bg-[#0b0e1d] text-white font-pixel-ui select-none ${
        uiSettings.textScale === 'large' ? 'ui-text-large' : ''
      }`}>
      {/* Classic 16-bit SNES / Pixel Remaster Royal-Blue Window System */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=Press+Start+2P&display=swap');
        .ui-text-large .text-\\[9px\\] { font-size: 10.5px !important; }
        .ui-text-large .text-\\[9\\.5px\\] { font-size: 11px !important; }
        .ui-text-large .text-\\[10px\\] { font-size: 11.5px !important; }
        .ui-text-large .text-\\[10\\.5px\\] { font-size: 12px !important; }
        .ui-text-large .text-\\[11px\\] { font-size: 12.5px !important; }
        .ui-text-large .text-xs { font-size: 13.5px !important; line-height: 1.32 !important; }
        @keyframes pixelIrisWipe {
          0% {
            opacity: 0;
            transform: scale(1.35);
          }
          28% {
            opacity: 1;
            transform: scale(1);
          }
          62% {
            opacity: 1;
            transform: scale(1);
          }
          100% {
            opacity: 0;
            transform: scale(1.35);
          }
        }
        .pixel-iris-wipe {
          animation: pixelIrisWipe 0.39s steps(6, end) forwards;
          background-image:
            radial-gradient(circle at center, transparent 0%, transparent 18%, rgba(6,10,31,0.92) 52%, rgba(6,10,31,0.99) 85%),
            repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 4px, transparent 4px, transparent 8px),
            repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 4px, transparent 4px, transparent 8px);
        }
        .font-pixel-title {
          font-family: 'Press Start 2P', monospace;
          letter-spacing: 0.03em;
          text-shadow: 2px 2px 0 #04081c, 0 1px 0 #04081c;
        }
        .font-pixel-ui {
          font-family: 'Pixelify Sans', 'Courier New', monospace;
          text-shadow: 1.5px 1.5px 0 #04081c;
        }
        .pixel-ledger-card {
          border-radius: 5px;
          background: linear-gradient(180deg, #0b184f 0%, #060e33 100%);
          border: 1.5px solid rgba(235, 242, 255, 0.72);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.12),
            0 2px 0 rgba(4, 8, 28, 0.9);
        }
        .pixel-stat-tile {
          border-radius: 5px;
          background: linear-gradient(180deg, #0a1647 0%, #050b29 100%);
          border-width: 2px;
          border-style: solid;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.14),
            2px 2px 0 rgba(4, 8, 28, 0.92);
        }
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
        .pixel-gold-num {
          font-family: 'Pixelify Sans', 'Courier New', monospace;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.06em;
          white-space: nowrap;
          line-height: 1.15;
          text-shadow: 1px 1px 0 #04081c;
        }
        .pixel-gold-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          border-radius: 5px;
          background: linear-gradient(180deg, #0c1f63 0%, #050d30 100%);
          border: 1.5px solid #fde047;
          padding: 3px 9px;
          color: #fef08a;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.06em;
          white-space: nowrap;
          flex-shrink: 0;
          line-height: 1.15;
          text-shadow: 1px 1px 0 #04081c;
          box-shadow:
            0 0 0 1px #04081c,
            inset 0 1px 0 rgba(255, 255, 255, 0.16),
            1.5px 1.5px 0 rgba(4, 8, 28, 0.85);
        }
        .pixel-price-tag {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          border-radius: 4px;
          padding: 2px 7px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.06em;
          white-space: nowrap;
          flex-shrink: 0;
          line-height: 1.15;
          text-shadow: 1px 1px 0 #04081c;
        }
        .pixel-hud-pill {
          border-radius: 5px;
          background: linear-gradient(180deg, #1b3b96 0%, #0d1f66 60%, #07113d 100%);
          color: #ffffff;
          border: 1.5px solid #fde047;
          box-shadow:
            0 0 0 1.5px #050922,
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            2px 2px 0 rgba(5, 9, 30, 0.85);
          transition: filter 80ms, transform 60ms steps(2);
        }
        .pixel-hud-pill:hover:not(:disabled) {
          filter: brightness(1.12);
        }
        .pixel-hud-pill:active:not(:disabled) {
          transform: translateY(1px);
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
        .pixel-btn-primary:disabled,
        .pixel-btn-secondary:disabled,
        .pixel-btn-danger:disabled {
          opacity: 1;
          background: linear-gradient(180deg, #1a2859 0%, #10193d 100%);
          color: #d6e4ff;
          border-color: rgba(186, 208, 248, 0.72);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.1),
            1px 1px 0 rgba(5, 9, 30, 0.72);
          cursor: not-allowed;
          filter: none;
        }
        .pixel-scroll,
        .pixel-panel,
        .pixel-panel-danger,
        .pixel-panel-victory {
          scrollbar-width: thin;
          scrollbar-color: #d9a441 #07113d;
        }
        .pixel-scroll::-webkit-scrollbar,
        .pixel-panel::-webkit-scrollbar,
        .pixel-panel-danger::-webkit-scrollbar,
        .pixel-panel-victory::-webkit-scrollbar {
          width: 7px;
          height: 7px;
        }
        .pixel-scroll::-webkit-scrollbar-track,
        .pixel-panel::-webkit-scrollbar-track,
        .pixel-panel-danger::-webkit-scrollbar-track,
        .pixel-panel-victory::-webkit-scrollbar-track {
          background: #060e33;
          border: 1px solid rgba(186, 208, 248, 0.35);
          border-radius: 3px;
        }
        .pixel-scroll::-webkit-scrollbar-thumb,
        .pixel-panel::-webkit-scrollbar-thumb,
        .pixel-panel-danger::-webkit-scrollbar-thumb,
        .pixel-panel-victory::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #fde047 0%, #c78b22 100%);
          border: 1px solid #060a1f;
          border-radius: 2px;
        }
        .pixel-scroll::-webkit-scrollbar-thumb:hover,
        .pixel-panel::-webkit-scrollbar-thumb:hover,
        .pixel-panel-danger::-webkit-scrollbar-thumb:hover,
        .pixel-panel-victory::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, #fef08a 0%, #eab308 100%);
        }
        .pixel-scroll::-webkit-scrollbar-corner,
        .pixel-panel::-webkit-scrollbar-corner {
          background: #060e33;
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
        @keyframes ultimateCutInSlide {
          0% { opacity: 0; transform: translate3d(-115%, 0, 0) scaleY(0.82); }
          15% { opacity: 1; transform: translate3d(0%, 0, 0) scaleY(1); }
          80% { opacity: 1; transform: translate3d(0%, 0, 0) scaleY(1); }
          100% { opacity: 0; transform: translate3d(115%, 0, 0) scaleY(0.86); }
        }
        @keyframes ultimateCutInSpeedlines {
          0% { background-position: 0px 0px; }
          100% { background-position: 96px 0px; }
        }
        .ultimate-cutin-strip {
          animation-name: ultimateCutInSlide;
          animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
          animation-fill-mode: forwards;
        }
        .ultimate-cutin-lines {
          background-image: repeating-linear-gradient(
            0deg,
            rgba(255, 255, 255, 0.14) 0px,
            rgba(255, 255, 255, 0.14) 2px,
            transparent 2px,
            transparent 8px
          );
          background-size: 96px 16px;
          animation: ultimateCutInSpeedlines 0.35s linear infinite;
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
        ducked={
          gameState.status === 'PLAYING' &&
          (mode === 'DIALOGUE' ||
            mode === 'INN' ||
            mode === 'SHOP_ARMORY' ||
            mode === 'SHOP_APOTHECARY' ||
            mode === 'GUILD_MASTER' ||
            mode === 'BOUNTY_BOARD' ||
            isGameMenuOpen ||
            isPartyMenuOpen ||
            isMapOpen)
        }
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
          showTouchControls={showTouchControls}
          isGameMenuOpen={
            isGameMenuOpen ||
            isPartyMenuOpen ||
            isMapOpen ||
            Boolean(confirmDialog) ||
            Boolean(saveCodeModal)
          }
          isHowToPlayOpen={isHowToPlayOpen}
          assistOnRef={assistOnRef}
          sprintToggleRef={sprintToggleRef}
          mode={mode}
          region={region}
          activeDungeon={activeDungeon}
          unlockedDungeonDoors={unlockedDungeonDoors}
          activatedDungeonSwitches={activatedDungeonSwitches}
          solvedDungeonVaults={solvedDungeonVaults}
          openedSecretWalls={openedSecretWalls}
          usedDungeonSprings={usedDungeonSprings}
          defeatedMiniBosses={defeatedMiniBosses}
          party={party}
          battle={battle}
          battleSpeed={battleSpeed}
          highlightedBattleEnemyIdx={activeHighlightedEnemyIdx}
          previewSkill={activePreviewSkill}
          highContrastWeakness={uiSettings.highContrastWeakness}
          onFootstep={handleFootstep}
          defeatedBosses={defeatedBosses}
          bossRushUnlocked={bossRushUnlocked}
          bossRushCleared={bossRushRecord.cleared}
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
          onDungeonRoomChange={handleDungeonRoomChange}
          onDangerChange={setDangerPct}
          onInteract={handleInteract}
          onBoardVehicle={handleBoardVehicle}
          onVehicleAction={handleVehicleAction}
          onVehicleStatusChange={setVehicleStatus}
          onStepDungeonSwitch={handleActivateDungeonSwitch}
          onDungeonHazardHit={handleDungeonHazardHit}
          onDiscoverCampfire={handleDiscoverCampfire}
          onDiscoverTown={handleDiscoverTown}
          onTriggerEncounter={(r, dgId, biome) =>
            startBattle(r, undefined, {
              ...(dgId ? {dungeonId: dgId} : {}),
              ...(biome ? {biome} : {}),
            })
          }
          onEngageRoamingElite={(elite) => {
            gameAudio.playBossChargeTelegraph();
            const wp = elite.waypoints[0];
            const worldReg = wp
              ? getOverworldRegion(wp[0], wp[1])
              : getOverworldRegion(
                  playerPosRef.current.x,
                  playerPosRef.current.z,
                );
            const resolved = resolveOverworldBattleBiomeAndRegion(worldReg);
            startBattle(resolved.region, undefined, {
              biome: resolved.biome,
              roamingElite: elite,
            });
          }}
          onSelectBattleEnemy={(enemyIdx) => {
            if (
              !battle ||
              battle.phase !== 'SELECT_TARGET' ||
              battle.vfx ||
              Boolean(ultimateCutIn) ||
              performance.now() < battleInputLockUntilRef.current
            ) {
              return;
            }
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
          onHoverBattleEnemy={setHoveredBattleEnemyIdx}
          sceneSpawn={sceneSpawn}
          teleportRequest={teleportRequest}
          dangerResetRequest={dangerResetRequest}
          dungeonGateFocus={dungeonGateFocus}
          puzzleResetPulse={puzzleResetPulse}
        />

        {/* FAST 16-BIT PIXEL IRIS WIPE TRANSITION (Dungeons, Battles & Fast Travel) */}
        {irisWipe && (
          <div
            key={irisWipe.id}
            aria-hidden="true"
            className="pixel-iris-wipe pointer-events-none fixed inset-0 z-[60]"
            style={{backgroundColor: irisWipe.tint}}
          />
        )}

        {/* BRIEF IMPACT SCREEN FLASH ON CRIT / ELEMENTAL BREAK / LV4 ULTIMATE */}
        {heavyFlash && (
          <div
            key={heavyFlash.id}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[25] ${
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

        {/* DRAMATIC 16-BIT LEVEL-4 SIGNATURE SKILL CUT-IN BANNER (Classic Royal-Blue Gradient Frame, 1x/2x Scaled) */}
        {gameState.status === 'PLAYING' &&
          mode === 'BATTLE' &&
          battle &&
          ultimateCutIn &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          (() => {
            const h = ultimateCutIn.hero;
            const sprites = getHeroPixelSprites(
              h.classId,
              h.skinColor,
              h.tunicColor,
              h.pantsColor,
              h.weaponId,
              h.armorId,
              Boolean(h.promoted),
            );
            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[23%] sm:top-[20%] [@media(max-height:450px)]:top-[18%] z-[28] flex justify-center overflow-hidden px-2">
                <div
                  key={ultimateCutIn.id}
                  style={{
                    animationDuration: `${ultimateCutIn.durationMs}ms`,
                    borderColor: '#f4f7ff',
                    boxShadow: `0 0 0 2px #060a1f, 0 0 24px ${ultimateCutIn.accentColor}, 0 8px 22px rgba(4, 7, 24, 0.85)`,
                  }}
                  className="ultimate-cutin-strip relative w-full max-w-[min(94vw,520px)] rounded-[6px] border-2 overflow-hidden bg-gradient-to-r from-[#07113d] via-[#1d3c99] to-[#0a1954]">
                  {/* Animated 16-bit horizontal pixel speedlines & golden trim bars */}
                  <div className="ultimate-cutin-lines absolute inset-0 opacity-65" />
                  <div
                    className="absolute inset-x-0 top-0 h-[2px]"
                    style={{backgroundColor: ultimateCutIn.accentColor}}
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 h-[2px]"
                    style={{backgroundColor: ultimateCutIn.accentColor}}
                  />

                  <div className="relative flex items-center gap-2.5 sm:gap-3.5 px-2.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:450px)]:py-1">
                    {/* Crisp Nearest-Neighbor Pixel-Art Caster Action Portrait Strip */}
                    <div
                      className="relative shrink-0 w-[64px] h-[50px] sm:w-[82px] sm:h-[62px] [@media(max-height:450px)]:w-[58px] [@media(max-height:450px)]:h-[44px] rounded-[4px] border-2 border-[#fde047] bg-gradient-to-b from-[#254dc4] via-[#132978] to-[#07113d] overflow-hidden flex items-center justify-center shadow-[inset_0_0_12px_rgba(253,224,71,0.35),2px_2px_0_#050922]">
                      <img
                        src={sprites.actionPortraitUrl}
                        alt={h.name}
                        className="w-full h-full object-contain scale-110"
                        style={{imageRendering: 'pixelated'}}
                      />
                    </div>

                    {/* Caster Title + Glowing Level-4 Signature Skill Name */}
                    <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5 sm:gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0 rounded-[3px] bg-[#07113d] border border-[#fde047] text-[9px] sm:text-[10px] font-bold text-[#fde047] tracking-wider uppercase leading-tight">
                          LV.4 SIGNATURE
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold text-sky-100 truncate">
                          {h.name} · {getHeroClassName(h)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        {ultimateCutIn.element && (
                          <ElementPixelIcon
                            element={ultimateCutIn.element}
                            size={15}
                          />
                        )}
                        <span
                          className="font-pixel-title text-xs sm:text-base [@media(max-height:450px)]:text-xs tracking-wide uppercase truncate"
                          style={{
                            color: '#fef08a',
                            textShadow: `2px 2px 0 #050922, 0 0 12px ${ultimateCutIn.accentColor}`,
                          }}>
                          {ultimateCutIn.skillName}!
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* UNIFIED TOP HUD FLOW STACK (Header + Non-Overlapping Quest Tracker / Dungeon Room — strictly clear of >=82px top-right fullscreen control) */}
        {gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          (() => {
            const showFullExploreBar =
              mode === 'EXPLORE' &&
              !isHowToPlayOpen &&
              !isPartyMenuOpen &&
              !isMapOpen &&
              !confirmDialog &&
              !saveCodeModal;

            const pinnedProg = pinnedBounty
              ? Math.min(pinnedBounty.goal, getBountyCount(pinnedBounty))
              : 0;
            const pinnedReady = Boolean(
              pinnedBounty && pinnedProg >= pinnedBounty.goal,
            );
            const activeTurnIn = turnInWaypoints[0] ?? null;

            return (
              <div
                style={{
                  top: 'calc(8px + env(safe-area-inset-top, 0px))',
                  left: 'calc(8px + env(safe-area-inset-left, 0px))',
                  right: 'calc(82px + env(safe-area-inset-right, 0px))',
                }}
                className="pointer-events-none absolute z-[32] max-w-full flex flex-col items-start gap-1.5">
                {/* ROW 1-2: TOP HUD HEADER (Portrait: Row 1 = Menu + Map + Gold, Row 2 = Location; Landscape/Desktop: Single Row) */}
                <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
                  {showFullExploreBar ? (
                    <>
                      {/* ACTIONS CLUSTER: Top-left on Portrait (order-1), Top-right on Desktop/Landscape (sm:order-2) */}
                      <div className="pointer-events-auto order-1 sm:order-2 flex flex-wrap items-center gap-1.5 min-w-0 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsGameMenuOpen(false);
                            setIsMapOpen(false);
                            setPartyModalTab('character');
                            setIsPartyMenuOpen(true);
                          }}
                          aria-label="Open Guild Inspector"
                          className="hidden md:flex touch-manipulation min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 pixel-btn-secondary border-[#fde047]/80 text-[11px] leading-none items-center gap-1.5 shrink-0">
                          <PixelGuildCrest size={13} />
                          <span className="text-[#fef08a]">Party [C]</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsPartyMenuOpen(false);
                            setIsMapOpen(false);
                            setMainMenuView('main');
                            setFocusedMainMenuKey('resume');
                            setMapPosSnapshot({...playerPosRef.current});
                            setIsGameMenuOpen(true);
                          }}
                          aria-label="Game Menu"
                          className="touch-manipulation order-1 sm:order-3 min-h-[34px] sm:min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 pixel-btn-primary text-[11px] leading-none flex items-center gap-1.5 shrink-0">
                          {victoryCrowned ? (
                            <PixelVictoryCrownIcon size={12} />
                          ) : (
                            <PixelMenuBarsIcon size={11} />
                          )}
                          <span>
                            Menu
                            {!showTouchControls && (
                              <span className="hidden sm:inline"> [Esc]</span>
                            )}
                          </span>
                          {(canPromote || claimableBountyCount > 0) && (
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 bg-[#fde047] border border-[#0b0e1d] animate-pulse inline-block"
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsGameMenuOpen(false);
                            setIsPartyMenuOpen(false);
                            setMapPosSnapshot({...playerPosRef.current});
                            setIsMapOpen(true);
                          }}
                          aria-label={
                            activeDungeon ? 'Open Dungeon Map' : 'Open Realm Map'
                          }
                          className="touch-manipulation order-2 sm:order-2 min-h-[34px] sm:min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 pixel-btn-secondary text-[11px] leading-none flex items-center gap-1.5 shrink-0">
                          <PixelMapIcon size={12} />
                          <span>
                            Map
                            {!showTouchControls && (
                              <span className="hidden sm:inline"> [M]</span>
                            )}
                          </span>
                        </button>

                        {/* Portrait-only Gold Pill neatly tucked beside Menu & Map on Row 1 */}
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsGameMenuOpen(false);
                            setIsMapOpen(false);
                            setPartyModalTab('character');
                            setIsPartyMenuOpen(true);
                          }}
                          title="Open Guild Ledger [C]"
                          aria-label={`Current Gold: ${formatGoldAmount(gold)}. Open Guild Ledger`}
                          className="sm:hidden touch-manipulation order-3 pixel-hud-pill pixel-gold-num min-h-[34px] px-2.5 py-0.5 text-xs font-bold text-[#fef08a] flex items-center gap-1.5 shrink-0">
                          <PixelCoinIcon size={12} />
                          <span>{formatGoldAmount(gold)}</span>
                        </button>
                      </div>

                      {/* INFO CLUSTER: Row 2 on Portrait (order-2), Row 1 Left on Desktop/Landscape (sm:order-1) */}
                      <div className="pointer-events-auto order-2 sm:order-1 flex flex-wrap items-center gap-1.5 min-w-0 max-w-full sm:flex-1">
                        {/* Current Location Pill (e.g., ALDERBROOK • GUILD HALL) */}
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsGameMenuOpen(false);
                            setIsPartyMenuOpen(false);
                            setMapPosSnapshot({...playerPosRef.current});
                            setIsMapOpen(true);
                          }}
                          title="Open Realm / Dungeon Map [M]"
                          aria-label={`Current location: ${tacticalLocationLabel}. Open Map`}
                          className="touch-manipulation pixel-hud-pill min-h-[28px] sm:min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wide flex items-center gap-1.5 min-w-0 max-w-full sm:max-w-[270px]">
                          <PixelCompassPinIcon size={12} />
                          <span className="truncate text-[#fef08a]">
                            {tacticalLocationLabel}
                          </span>
                        </button>

                        {/* Desktop / Landscape Gold Pill */}
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setIsGameMenuOpen(false);
                            setIsMapOpen(false);
                            setPartyModalTab('character');
                            setIsPartyMenuOpen(true);
                          }}
                          title="Open Guild Ledger [C]"
                          aria-label={`Current Gold: ${formatGoldAmount(gold)}. Open Guild Ledger`}
                          className="hidden sm:flex touch-manipulation pixel-hud-pill pixel-gold-num min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 text-xs font-bold text-[#fef08a] items-center gap-1.5 shrink-0">
                          <PixelCoinIcon size={12} />
                          <span>{formatGoldAmount(gold)}</span>
                        </button>

                        {/* Well Rested Field Campfire Buff Pill (+10% XP, +10% ATK/DEF) */}
                        {wellRestedBattles > 0 && (
                          <div
                            title={`Well Rested: +10% XP & +10% ATK/DEF for next ${wellRestedBattles} battle${wellRestedBattles === 1 ? '' : 's'}`}
                            className="pixel-hud-pill border-emerald-300 bg-gradient-to-b from-[#134e3a] to-[#08241b] min-h-[28px] sm:min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2 py-0.5 text-[9.5px] sm:text-[10.5px] font-bold text-emerald-200 flex items-center gap-1 shrink-0 tabular-nums">
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse inline-block"
                            />
                            <span>
                              RESTED · {wellRestedBattles}
                            </span>
                          </div>
                        )}

                        {/* Desktop / Landscape Active Bounty / Objective Pill (Portrait uses dedicated collapsible Quest Tracker below) */}
                        {(pinnedBounty ||
                          activeTurnIn ||
                          canPromote ||
                          compassObjective) && (
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playMenuNav();
                              clearAllGameplayInputs(220);
                              setIsGameMenuOpen(false);
                              setIsMapOpen(false);
                              setPartyModalTab(
                                pinnedBounty || activeTurnIn
                                  ? 'quests'
                                  : 'character',
                              );
                              setIsPartyMenuOpen(true);
                            }}
                            title="Inspect Active Quests & Bounties [Q]"
                            className={`hidden sm:flex touch-manipulation pixel-hud-pill min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 text-[11px] font-bold items-center gap-1.5 min-w-0 max-w-[340px] lg:max-w-[400px] ${
                              pinnedReady || activeTurnIn || canPromote
                                ? 'border-[#fde047] bg-gradient-to-b from-[#2b4db8] via-[#172e85] to-[#0b174d]'
                                : 'border-sky-200/80'
                            }`}>
                            <PixelBountyStarIcon size={11} />
                            <span className="truncate">
                              {pinnedBounty ? (
                                pinnedReady ? (
                                  <>
                                    <span className="text-[#fde047]">
                                      ACTIVE BOUNTY: {pinnedBounty.title}
                                    </span>{' '}
                                    <span className="text-emerald-300">
                                      {'->'} Turn In at Board
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-[#fde047]">
                                      ACTIVE BOUNTY: {pinnedBounty.title}
                                    </span>{' '}
                                    <span className="text-sky-200 tabular-nums">
                                      ({pinnedProg}/{pinnedBounty.goal})
                                    </span>
                                  </>
                                )
                              ) : activeTurnIn ? (
                                <>
                                  <span className="text-[#fde047]">
                                    TURN IN: {activeTurnIn.title}
                                  </span>{' '}
                                  <span className="text-emerald-300">
                                    {'->'} {activeTurnIn.targetName}
                                  </span>
                                </>
                              ) : canPromote ? (
                                <span className="text-[#fde047]">
                                  PROMOTION READY {'->'} Guild Master Vance
                                </span>
                              ) : compassObjective ? (
                                <>
                                  <span className="text-[#fde047]">
                                    {compassObjective.name}
                                  </span>{' '}
                                  <span className="text-sky-200 tabular-nums">
                                    ({compassObjective.dir}{' '}
                                    {compassObjective.dist}m)
                                  </span>
                                </>
                              ) : null}
                            </span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    /* Top-Left Menu & Map Controls during Battle (Menu-only in Party Creator) — clear of viewport edges */
                    <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          clearAllGameplayInputs(220);
                          setIsPartyMenuOpen(false);
                          setIsMapOpen(false);
                          setMainMenuView('main');
                          setFocusedMainMenuKey('resume');
                          setMapPosSnapshot({...playerPosRef.current});
                          setIsGameMenuOpen(true);
                        }}
                        aria-label="Game Menu"
                        className="touch-manipulation min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 pixel-btn-primary text-[10.5px] sm:text-[11px] leading-none flex items-center gap-1.5 shrink-0">
                        {victoryCrowned ? (
                          <PixelVictoryCrownIcon size={12} />
                        ) : (
                          <PixelMenuBarsIcon size={11} />
                        )}
                        <span>Menu</span>
                      </button>
                      {mode === 'BATTLE' &&
                        !isHowToPlayOpen &&
                        !isPartyMenuOpen &&
                        !isMapOpen &&
                        !confirmDialog &&
                        !saveCodeModal && (
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playMenuNav();
                              clearAllGameplayInputs(220);
                              setIsGameMenuOpen(false);
                              setIsPartyMenuOpen(false);
                              setMapPosSnapshot({...playerPosRef.current});
                              setIsMapOpen(true);
                            }}
                            aria-label={
                              activeDungeon
                                ? 'View Dungeon Map'
                                : 'View Realm Map'
                            }
                            className="touch-manipulation min-h-[30px] [@media(max-height:450px)]:min-h-[26px] px-2.5 py-0.5 pixel-btn-secondary text-[10.5px] sm:text-[11px] leading-none flex items-center gap-1.5 shrink-0">
                            <PixelMapIcon size={12} />
                            <span>Map</span>
                          </button>
                        )}
                    </div>
                  )}
                </header>

                {/* SUB-ROW BELOW HEADER (Normal flex flow -> mathematically impossible to slide under Map / Menu!) */}
                {showFullExploreBar &&
                  activeDungeon &&
                  currentDungeonRoom &&
                  (() => {
                    const d = DUNGEONS[activeDungeon];
                    const bossDead = defeatedBosses.includes(d.region);
                    const mainRooms = d.rooms.filter((r) => !r.isOptionalVault);
                    return (
                      <div className="pointer-events-auto w-full max-w-[min(246px,100%)]">
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            clearAllGameplayInputs(220);
                            setMapPosSnapshot({...playerPosRef.current});
                            setIsMapOpen(true);
                          }}
                          aria-label={`Dungeon Room ${currentDungeonRoom.index} of ${mainRooms.length}: ${currentDungeonRoom.name}. Open Dungeon Map`}
                          className={`touch-manipulation pixel-panel w-full px-2 py-1 text-left flex flex-col gap-1 leading-tight hover:brightness-110 transition-all ${
                            currentDungeonRoom.isBossRoom ||
                            currentDungeonRoom.isOptionalVault
                              ? 'border-[#fde047]'
                              : ''
                          }`}>
                          <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                            <span className="text-[#fde047] truncate">
                              {currentDungeonRoom.isOptionalVault
                                ? `VAULT · ${currentDungeonRoom.shortName}`
                                : `R${currentDungeonRoom.index}/${mainRooms.length} · ${currentDungeonRoom.shortName}`}
                            </span>
                            <span className="text-[8px] text-sky-200 uppercase shrink-0">
                              MAP
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {mainRooms.map((rm, idx) => {
                              const isHere = rm.id === currentDungeonRoom.id;
                              const isPassed =
                                rm.index < currentDungeonRoom.index;
                              const isBossNode = Boolean(rm.isBossRoom);
                              return (
                                <React.Fragment key={rm.id}>
                                  <span
                                    className={`h-3.5 px-1 rounded-[2px] border text-[8px] font-bold inline-flex items-center justify-center leading-none ${
                                      isHere
                                        ? 'bg-[#2a59d9] border-[#fde047] text-[#fde047] shadow-[0_0_6px_rgba(253,224,71,0.55)]'
                                        : isBossNode && bossDead
                                          ? 'bg-emerald-800 border-emerald-300 text-emerald-100'
                                          : isBossNode
                                            ? 'bg-[#6b1424] border-red-300/80 text-red-100'
                                            : isPassed
                                              ? 'bg-emerald-900/90 border-emerald-300/80 text-emerald-200'
                                              : 'bg-[#07113d] border-white/40 text-blue-200'
                                    }`}>
                                    {isBossNode
                                      ? bossDead
                                        ? '✓'
                                        : '★'
                                      : rm.index}
                                  </span>
                                  {idx < mainRooms.length - 1 && (
                                    <span
                                      aria-hidden="true"
                                      className={`flex-1 h-[2px] ${
                                        rm.index < currentDungeonRoom.index
                                          ? 'bg-emerald-400'
                                          : 'bg-white/35'
                                      }`}
                                    />
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </button>
                      </div>
                    );
                  })()}

                {/* COLLAPSIBLE STARTER CHECKLIST (First 5 min) — Flows cleanly below Header on every viewport */}
                {showFullExploreBar &&
                  !activeDungeon &&
                  isStarterChecklistActive &&
                  (() => {
                    const steps = [
                      {
                        id: 'armory',
                        done: starterChecklist.armory,
                        label: '1. Equip or buy gear at Armory',
                      },
                      {
                        id: 'bounty',
                        done: starterChecklist.bounty,
                        label: '2. Check Bounty Board',
                      },
                      {
                        id: 'westGate',
                        done: starterChecklist.westGate,
                        label: '3. Exit West Gate to Verdant Wilds',
                      },
                    ];
                    const nextStepIdx = steps.findIndex((s) => !s.done);
                    return (
                      <div className="pointer-events-auto max-w-[min(252px,100%)]">
                        {showBountyTracker ? (
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playMenuNav();
                              setShowBountyTracker(false);
                            }}
                            title="Tap to minimize Starter Checklist"
                            aria-expanded={true}
                            aria-label={`Minimize Starter Checklist (${starterDoneCount} of 3 complete)`}
                            className={`touch-manipulation pixel-panel w-full px-2.5 py-1.5 text-left flex flex-col gap-1 leading-tight hover:brightness-110 transition-all ${
                              starterAllChecked
                                ? 'border-emerald-300'
                                : 'border-[#fde047]'
                            }`}>
                            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span
                                  aria-hidden="true"
                                  className={`w-2 h-2 shrink-0 border border-[#060a1f] ${
                                    starterAllChecked
                                      ? 'bg-emerald-400'
                                      : 'bg-[#fde047] animate-pulse'
                                  }`}
                                />
                                <span className="text-[#fde047] truncate">
                                  {starterAllChecked
                                    ? 'Starter Checklist Done!'
                                    : `First Steps (${starterDoneCount}/3)`}
                                </span>
                              </span>
                              <span className="rounded-[3px] bg-[#07113d] border border-white/60 px-1.5 py-0.5 text-[9px] text-sky-200 shrink-0 leading-none">
                                Hide –
                              </span>
                            </div>
                            <div className="flex flex-col gap-0.5 pt-1 border-t border-white/25">
                              {steps.map((st, idx) => {
                                const isCurrent = idx === nextStepIdx;
                                return (
                                  <div
                                    key={st.id}
                                    className={`flex items-center gap-1.5 text-[10px] leading-tight ${
                                      !isCurrent
                                        ? '[@media(max-height:450px)]:hidden'
                                        : ''
                                    } ${
                                      st.done
                                        ? 'text-emerald-300/90 line-through'
                                        : isCurrent
                                          ? 'text-[#fde047] font-bold'
                                          : 'text-blue-100/90'
                                    }`}>
                                    <span
                                      aria-hidden="true"
                                      className={`inline-flex items-center justify-center w-3 h-3 rounded-[2px] border text-[8px] font-bold shrink-0 leading-none ${
                                        st.done
                                          ? 'bg-emerald-800 border-emerald-300 text-emerald-100 no-underline'
                                          : isCurrent
                                            ? 'bg-[#2a59d9] border-[#fde047] text-[#fde047]'
                                            : 'bg-[#07113d] border-white/45 text-transparent'
                                      }`}>
                                      {st.done ? '✓' : isCurrent ? '▸' : ''}
                                    </span>
                                    <span className="truncate">{st.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playMenuNav();
                              setShowBountyTracker(true);
                            }}
                            aria-expanded={false}
                            aria-label={`Expand Starter Checklist (${starterDoneCount} of 3 complete)`}
                            className="touch-manipulation pixel-hud-pill min-h-[34px] sm:min-h-[28px] px-2.5 py-1 text-[10.5px] font-bold leading-none flex items-center gap-1.5 text-[#fde047]">
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 shrink-0 bg-[#fde047] border border-[#060a1f] animate-pulse"
                            />
                            <span className="tabular-nums">
                              Quests {starterDoneCount}/3
                            </span>
                            <span className="rounded-[3px] bg-[#07113d] border border-[#fde047]/80 px-1 py-0.5 text-[9px] text-white leading-none">
                              +
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                {/* PORTRAIT MOBILE COLLAPSIBLE QUEST & BOUNTY TRACKER (Post-Starter; flows below Header so never under Map/Menu!) */}
                {showFullExploreBar &&
                  !activeDungeon &&
                  !isStarterChecklistActive &&
                  (pinnedBounty ||
                    activeTurnIn ||
                    canPromote ||
                    compassObjective) && (
                    <div className="sm:hidden pointer-events-auto max-w-[min(264px,100%)]">
                      {showBountyTracker ? (
                        <div
                          className={`pixel-panel w-full px-2 py-1.5 flex flex-col gap-1 leading-tight ${
                            pinnedReady || activeTurnIn || canPromote
                              ? 'border-[#fde047]'
                              : 'border-sky-200/85'
                          }`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 text-[10px] font-bold text-[#fde047] min-w-0">
                              <PixelBountyStarIcon size={11} />
                              <span className="truncate">
                                {activeTurnIn || pinnedReady
                                  ? 'READY TO TURN IN'
                                  : pinnedBounty
                                    ? 'ACTIVE BOUNTY'
                                    : canPromote
                                      ? 'CLASS PROMOTION'
                                      : 'OBJECTIVE'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setShowBountyTracker(false);
                              }}
                              aria-expanded={true}
                              aria-label="Minimize Quest Tracker"
                              className="touch-manipulation min-h-[26px] px-2 py-0.5 rounded-[3px] bg-[#07113d] border border-white/65 text-[9.5px] font-bold text-sky-200 shrink-0 leading-none">
                              Hide –
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playMenuNav();
                              clearAllGameplayInputs(220);
                              setIsGameMenuOpen(false);
                              setIsMapOpen(false);
                              setPartyModalTab(
                                pinnedBounty || activeTurnIn
                                  ? 'quests'
                                  : 'character',
                              );
                              setIsPartyMenuOpen(true);
                            }}
                            className="touch-manipulation w-full text-left pt-1 border-t border-white/25 flex flex-col gap-0.5">
                            <span className="text-[10.5px] font-bold text-white leading-snug whitespace-normal break-words">
                              {pinnedBounty ? (
                                pinnedReady ? (
                                  <>
                                    <span className="text-[#fde047]">
                                      {pinnedBounty.title}
                                    </span>{' '}
                                    <span className="text-emerald-300">
                                      {'->'} Turn In at Board
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-[#fde047]">
                                      {pinnedBounty.title}
                                    </span>{' '}
                                    <span className="text-sky-200 tabular-nums">
                                      ({pinnedProg}/{pinnedBounty.goal})
                                    </span>
                                  </>
                                )
                              ) : activeTurnIn ? (
                                <>
                                  <span className="text-[#fde047]">
                                    {activeTurnIn.title}
                                  </span>{' '}
                                  <span className="text-emerald-300">
                                    {'->'} {activeTurnIn.targetName}
                                  </span>
                                </>
                              ) : canPromote ? (
                                <span className="text-[#fde047]">
                                  Visit Guild Master Vance in Alderbrook
                                </span>
                              ) : compassObjective ? (
                                <>
                                  <span className="text-[#fde047]">
                                    {compassObjective.name}
                                  </span>{' '}
                                  <span className="text-sky-200 tabular-nums">
                                    ({compassObjective.dir}{' '}
                                    {compassObjective.dist}m)
                                  </span>
                                </>
                              ) : null}
                            </span>
                            {pinnedBounty && !pinnedReady && (
                              <div className="pixel-bar w-full h-1.5 mt-0.5">
                                <div
                                  className="h-full bg-emerald-400"
                                  style={{
                                    width: `${Math.round((pinnedProg / Math.max(1, pinnedBounty.goal)) * 100)}%`,
                                  }}
                                />
                              </div>
                            )}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            setShowBountyTracker(true);
                          }}
                          aria-expanded={false}
                          aria-label="Expand Quest Tracker"
                          className="touch-manipulation pixel-hud-pill min-h-[34px] px-2.5 py-1 text-[10.5px] font-bold leading-none flex items-center gap-1.5 text-[#fde047]">
                          <PixelBountyStarIcon size={11} />
                          <span className="truncate max-w-[160px]">
                            {activeTurnIn || pinnedReady
                              ? 'Turn In Ready!'
                              : pinnedBounty
                                ? `Bounty ${pinnedProg}/${pinnedBounty.goal}`
                                : canPromote
                                  ? 'Promote!'
                                  : 'Quest'}
                          </span>
                          <span className="rounded-[3px] bg-[#07113d] border border-[#fde047]/80 px-1 py-0.5 text-[9px] text-white leading-none">
                            +
                          </span>
                        </button>
                      )}
                    </div>
                  )}
              </div>
            );
          })()}

        {/* COMPACT PIXEL-ART SAVE INDICATOR (Strictly clear of Top-Right Fullscreen Icon & Left Quest Tracker) */}
        {saveIndicator && (
          <div
            className="pointer-events-none fixed z-50 top-[calc(78px+env(safe-area-inset-top,0px))] sm:top-[calc(46px+env(safe-area-inset-top,0px))] right-[calc(8px+env(safe-area-inset-right,0px))] max-w-[116px] sm:max-w-[220px] flex items-center gap-1.5 pixel-panel px-2 py-1 text-[9.5px] sm:text-[10px] font-bold text-[#fde047]">
            <PixelDiskIcon size={11} />
            <span className="w-1.5 h-1.5 bg-emerald-400 animate-pulse inline-block shrink-0" />
            <span className="whitespace-normal break-words leading-tight">
              {saveIndicator.label}
            </span>
          </div>
        )}

        {/* UNMISTAKABLE DUNGEON GATE UNLOCK BANNER ("Vine Gate Unlocked!") */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          gateUnlockBanner &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-[26] ${exploreBannerSafeCls}`}>
              <div
                key={gateUnlockBanner.id}
                className={`pixel-parchment-banner max-w-full flex items-center gap-2.5 px-3.5 py-1.5 ${
                  gateUnlockBanner.style === 'vine'
                    ? 'border-[#4ade80]'
                    : 'border-[#fde047]'
                }`}>
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-5 rounded-[2px] border border-white shrink-0 ${
                    gateUnlockBanner.style === 'vine'
                      ? 'bg-[#22c55e]'
                      : gateUnlockBanner.style === 'vault'
                        ? 'bg-[#fde047]'
                        : gateUnlockBanner.style === 'iron'
                          ? 'bg-[#f59e0b]'
                          : 'bg-[#34d399]'
                  }`}
                />
                <div className="flex flex-col items-center leading-tight min-w-0 text-center">
                  <span className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] tracking-wide whitespace-normal break-words">
                    {gateUnlockBanner.title}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-100 whitespace-normal break-words">
                    {gateUnlockBanner.subtitle}
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-5 rounded-[2px] border border-white shrink-0 ${
                    gateUnlockBanner.style === 'vine'
                      ? 'bg-[#22c55e]'
                      : gateUnlockBanner.style === 'vault'
                        ? 'bg-[#fde047]'
                        : gateUnlockBanner.style === 'iron'
                          ? 'bg-[#f59e0b]'
                          : 'bg-[#34d399]'
                  }`}
                />
              </div>
            </div>
          )}

        {/* ONE-TIME CONTEXTUAL EXPLORATION TUTORIAL CALLOUT (Dungeon Entry / Low HP Recovery) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          activeTipCallout &&
          activeTipCallout.id !== 'battle_break' &&
          !gateUnlockBanner &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-[26] ${exploreBannerSafeCls}`}>
              <div className="pointer-events-auto pixel-panel border-[#fde047] max-w-[min(94vw,540px)] px-2.5 py-1.5 flex items-center gap-2 font-pixel-ui">
                <div className="min-w-0 flex-1 leading-snug">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[8px] font-bold uppercase leading-tight [text-shadow:none] shrink-0">
                      TIP
                    </span>
                    <span className="font-pixel-title text-[8.5px] sm:text-[9px] text-[#fde047] truncate">
                      {activeTipCallout.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-white font-semibold whitespace-normal break-words">
                    {activeTipCallout.message}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {activeTipCallout.id === 'low_hp_heal' && (
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playMenuNav();
                        dismissTipCallout();
                        setPartyModalTab('character');
                        setIsPartyMenuOpen(true);
                      }}
                      className="pixel-btn-primary px-2 py-1 text-[10px] leading-none text-[#fde047]">
                      Ledger
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      dismissTipCallout();
                    }}
                    aria-label="Dismiss tip"
                    className="pixel-btn-secondary px-2 py-1 text-[10px] leading-none">
                    Got it
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* CLASSIC BLUE REGION ARRIVAL BANNER (Strictly below corner buttons & Objective/Room pill on portrait & >=86px top-right margin on sm+) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          regionBanner &&
          !gateUnlockBanner &&
          !(activeTipCallout && activeTipCallout.id !== 'battle_break') &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-[26] ${exploreBannerSafeCls}`}>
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

        {/* TRANSIENT EVENT TOAST ONLY (Zero overlap across 390x844 portrait, 844x390 short landscape & 1280x800 desktop) */}
        {gameState.status === 'PLAYING' &&
          toastMsg &&
          !gateUnlockBanner &&
          !(
            mode === 'EXPLORE' &&
            activeTipCallout &&
            activeTipCallout.id !== 'battle_break'
          ) &&
          !(mode === 'BATTLE' && (phase2Callout || comboCallout)) &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center ${
                mode !== 'EXPLORE' && mode !== 'BATTLE'
                  ? 'z-[42]'
                  : isPartyMenuOpen || isMapOpen
                    ? 'z-[42]'
                    : 'z-[26]'
              } ${exploreBannerSafeCls}`}>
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
              className={`absolute inset-x-0 flex justify-center z-[31] pointer-events-none px-3 ${
                showTouchControls
                  ? 'bottom-[calc(236px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:bottom-[calc(164px+env(safe-area-inset-bottom,0px))]'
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
              className={`absolute inset-x-0 flex justify-center z-[31] pointer-events-none px-3 ${
                showTouchControls
                  ? 'bottom-[calc(236px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:bottom-[calc(164px+env(safe-area-inset-bottom,0px))]'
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
                                        : nearbyInteractable.kind === 'dungeon_vault_door'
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
                                          : nearbyInteractable.kind === 'guild_arena'
                                            ? 'Enter Guild Boss Rush Arena'
                                          : nearbyInteractable.kind === 'chest'
                                            ? `Open ${nearbyInteractable.name}`
                                            : nearbyInteractable.kind === 'campfire'
                                              ? `Rest & Save at ${nearbyInteractable.name}`
                                              : nearbyInteractable.kind === 'bounty_board'
                                                ? nearbyInteractable.name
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
                <span className="text-[10px] rounded-[3px] bg-[#fde047] text-[#07113d] px-1.5 py-0 font-bold [text-shadow:none]">
                  {
                    getInteractContextPrompt(nearbyInteractable, {
                      isTouch: showTouchControls,
                      opened: openedChests.includes(nearbyInteractable.id),
                      used:
                        usedCampfires.includes(nearbyInteractable.id) ||
                        usedDungeonSprings.includes(nearbyInteractable.id),
                      defeated:
                        (nearbyInteractable.bossRegion !== undefined &&
                          defeatedBosses.includes(
                            nearbyInteractable.bossRegion,
                          )) ||
                        (nearbyInteractable.secretBossId !== undefined &&
                          defeatedSecretBosses.includes(
                            nearbyInteractable.secretBossId,
                          )),
                      claimed: claimedShrines.includes(nearbyInteractable.id),
                      inspected: inspectedMonoliths.includes(
                        nearbyInteractable.id,
                      ),
                      activated: Boolean(
                        nearbyInteractable.switchId &&
                          activatedDungeonSwitches.includes(
                            nearbyInteractable.switchId,
                          ),
                      ),
                      canPromote,
                    }).full
                  }
                </span>
              </button>
            </div>
          )}

        {/* AUTO-HIDING DESKTOP CONTROL HINT (Strictly clear of bottom-right Run toggle) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !showTouchControls &&
          !nearbyInteractable &&
          showControlHint &&
          !isGameMenuOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10 px-[104px]">
              <div className="pixel-subpanel max-w-full px-3 py-1 text-[10px] text-slate-200 text-center whitespace-normal break-words">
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
              className="absolute inset-x-0 bottom-0 z-[25] flex justify-center px-1.5 pt-1.5 sm:px-2 pointer-events-none">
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

            // Pre-compute open Cross-Class & Elemental Combos for the active hero so players discover combos organically
            const skillComboMap = new Map<
              string,
              {combo: ComboDef; targetIndices: number[]}
            >();
            if (activeBattleHero && battle.phase !== 'VICTORY_BANNER') {
              for (const sk of heroSkills) {
                const unlocked =
                  (sk.unlockLevel ?? 1) <= activeBattleHero.level;
                if (!unlocked || activeBattleHero.mp < sk.mpCost) continue;
                const match = findSkillComboMatch(
                  activeBattleHero.classId,
                  sk,
                  battle.enemies,
                );
                if (match) skillComboMap.set(sk.id, match);
              }
            }
            const hasAnySkillCombo = skillComboMap.size > 0;
            const fireBombCombo =
              activeBattleHero &&
              battle.phase !== 'VICTORY_BANNER' &&
              (inventory.fire_bomb ?? 0) > 0
                ? findItemComboMatch(
                    activeBattleHero.classId,
                    'fire_bomb',
                    battle.enemies,
                  )
                : null;

            // Top slim royal-blue Action Banner: shows active skill/move name, MP/cost & full description
            // during player decision phases, or live battle log during enemy turns / resolutions
            const recentBattleLog = (
              battle.logHistory.length > 0 ? battle.logHistory : [battle.log]
            ).slice(-2);

            const triggerQuickSkill = (sk: SkillDef) => {
              if (!activeBattleHero) return;
              const unlocked =
                (sk.unlockLevel ?? 1) <= activeBattleHero.level;
              const canAfford = unlocked && activeBattleHero.mp >= sk.mpCost;
              setInspectedSkillId(sk.id);
              if (!canAfford) {
                gameAudio.playErrorBuzz();
                return;
              }
              gameAudio.playConfirmSelect();
              if (sk.target === 'all_enemies' || sk.target === 'all_allies') {
                executeHeroAction({type: 'skill', skill: sk});
              } else {
                const firstIdx =
                  sk.target === 'single_enemy'
                    ? Math.max(
                        0,
                        battle.enemies.findIndex((e) => e.hp > 0),
                      )
                    : Math.max(
                        0,
                        party.findIndex((p) => p.hp > 0),
                      );
                setFocusedTargetIdx(firstIdx);
                setBattleWithTransitionLock({
                  ...battle,
                  phase: 'SELECT_TARGET',
                  pendingAction: {type: 'skill', skill: sk},
                  log: `Choose target for ${sk.name}`,
                });
              }
            };

            const quickSkillPills = activeBattleHero
              ? heroSkills.filter(
                  (sk) => (sk.unlockLevel ?? 1) <= activeBattleHero.level,
                )
              : [];
            const quickItemPills = APOTHECARY_ITEMS.filter(
              (it) => (inventory[it.id] ?? 0) > 0,
            ).slice(0, 2);

            let bannerContent: React.ReactNode = (
              <div className="flex flex-col items-center gap-0.5 leading-tight">
                {recentBattleLog.map((line, idx) => {
                  const isLatest = idx === recentBattleLog.length - 1;
                  const isChargeDisrupt = line === 'Boss charge disrupted!';
                  const isComboLine =
                    line.startsWith('★ COMBO:') ||
                    line.startsWith('★ PHASE 2:');
                  return (
                    <div
                      key={`${idx}-${line.slice(0, 18)}`}
                      className={
                        isLatest
                          ? isChargeDisrupt || isComboLine
                            ? 'text-[#fde047] font-bold'
                            : 'text-white font-bold'
                          : isChargeDisrupt || isComboLine
                            ? '[@media(max-height:450px)]:hidden text-[10px] text-[#fde047] font-bold'
                            : '[@media(max-height:450px)]:hidden text-[10px] text-sky-200/80 font-medium'
                      }>
                      {isChargeDisrupt ? `★ ${line}` : line}
                    </div>
                  );
                })}
              </div>
            );

            if (battle.phase === 'PLAYER_MENU' && activeBattleHero) {
              const hoveredQuickSkill = inspectedSkillId
                ? heroSkills.find((s) => s.id === inspectedSkillId)
                : null;
              if (hoveredQuickSkill) {
                const unlocked =
                  (hoveredQuickSkill.unlockLevel ?? 1) <=
                  activeBattleHero.level;
                const skillCombo = skillComboMap.get(hoveredQuickSkill.id);
                bannerContent = (
                  <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                    {hoveredQuickSkill.element && (
                      <ElementPixelIcon
                        element={hoveredQuickSkill.element}
                        size={11}
                      />
                    )}
                    <span className="text-[#fde047] font-bold">
                      {hoveredQuickSkill.name}
                    </span>
                    <span className="rounded-[3px] bg-[#07113d] border border-sky-300/75 px-1.5 py-0 text-[9.5px] font-bold text-sky-200">
                      {unlocked
                        ? `${hoveredQuickSkill.mpCost} MP`
                        : `Lv ${hoveredQuickSkill.unlockLevel}`}
                    </span>
                    <span className="text-white">
                      — {hoveredQuickSkill.description}
                    </span>
                    {skillCombo && (
                      <span className="rounded-[3px] bg-[#163880] border border-[#fde047] px-1.5 py-0 text-[9.5px] font-bold text-[#fde047]">
                        ★ COMBO: {skillCombo.combo.name}
                      </span>
                    )}
                  </span>
                );
              } else {
                const cmdMeta: Record<
                  'attack' | 'skill' | 'item' | 'defend' | 'flee',
                  {title: string; cost: string; desc: string}
                > = {
                  attack: {
                    title: `${activeBattleHero.name} · Attack`,
                    cost: '0 MP',
                    desc: 'Strike a foe with equipped Steel weapon; cracks Steel-weak Shields.',
                  },
                  skill: {
                    title: `${activeBattleHero.name} · Skills`,
                    cost: `${activeBattleHero.mp}/${activeBattleHero.maxMp} MP`,
                    desc: 'Cast elemental spells, healing arts, buffs & Level-4 signature moves.',
                  },
                  item: {
                    title: `${activeBattleHero.name} · Items`,
                    cost: 'Bag',
                    desc: 'Use Potions, Elixirs, Phoenix Feathers, or AoE Fire Bombs.',
                  },
                  defend: {
                    title: `${activeBattleHero.name} · Defend`,
                    cost: `+${COMBAT_BALANCE_CONFIG.defendMpRestore} MP`,
                    desc: 'Raise Shield guard to halve incoming damage & recover MP.',
                  },
                  flee: {
                    title: 'Flee Battle',
                    cost: '0 MP',
                    desc: battle.isBoss
                      ? 'Cannot flee from a Boss showdown!'
                      : 'Attempt to retreat safely back to exploration.',
                  },
                };
                const m = cmdMeta[focusedBattleCmd];
                bannerContent = (
                  <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                    <span className="text-[#fde047] font-bold">{m.title}</span>
                    <span className="rounded-[3px] bg-[#07113d] border border-sky-300/75 px-1.5 py-0 text-[9.5px] font-bold text-sky-200">
                      {m.cost}
                    </span>
                    <span className="text-white">— {m.desc}</span>
                  </span>
                );
              }
            } else if (
              battle.phase === 'SELECT_SKILL' &&
              focusedSkill &&
              activeBattleHero
            ) {
              const unlocked =
                (focusedSkill.unlockLevel ?? 1) <= activeBattleHero.level;
              const skillCombo = skillComboMap.get(focusedSkill.id);
              bannerContent = (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                  {focusedSkill.element && (
                    <ElementPixelIcon element={focusedSkill.element} size={11} />
                  )}
                  <span className="text-[#fde047] font-bold">
                    {focusedSkill.name}
                  </span>
                  <span className="rounded-[3px] bg-[#07113d] border border-sky-300/75 px-1.5 py-0 text-[9.5px] font-bold text-sky-200">
                    {unlocked
                      ? `${focusedSkill.mpCost} MP`
                      : `Lv ${focusedSkill.unlockLevel}`}
                  </span>
                  <span className="text-white">— {focusedSkill.description}</span>
                  {skillCombo && (
                    <span className="rounded-[3px] bg-[#163880] border border-[#fde047] px-1.5 py-0 text-[9.5px] font-bold text-[#fde047] whitespace-normal break-words max-w-full">
                      ★ COMBO READY: {skillCombo.combo.name} (
                      {skillCombo.combo.effectSummary})
                    </span>
                  )}
                </span>
              );
            } else if (battle.phase === 'SELECT_ITEM' && focusedItem) {
              const itemCombo =
                focusedItem.id === 'fire_bomb' ? fireBombCombo : null;
              bannerContent = (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                  <span className="text-[#fde047] font-bold">
                    {focusedItem.name}
                  </span>
                  <span className="rounded-[3px] bg-[#07113d] border border-emerald-300/75 px-1.5 py-0 text-[9.5px] font-bold text-emerald-200">
                    x{inventory[focusedItem.id] ?? 0}
                  </span>
                  <span className="text-white">— {focusedItem.description}</span>
                  {itemCombo && (
                    <span className="rounded-[3px] bg-[#163880] border border-[#fde047] px-1.5 py-0 text-[9.5px] font-bold text-[#fde047] whitespace-normal break-words max-w-full">
                      ★ COMBO READY: {itemCombo.combo.name} (
                      {itemCombo.combo.effectSummary})
                    </span>
                  )}
                </span>
              );
            } else if (battle.phase === 'SELECT_TARGET') {
              const hoveredOrFocusedTarget =
                targetingEnemy &&
                battle.pendingAction?.type === 'skill' &&
                activeBattleHero
                  ? battle.enemies[hoveredBattleEnemyIdx ?? focusedTargetIdx]
                  : null;
              const targetComboPreview =
                hoveredOrFocusedTarget &&
                battle.pendingAction?.type === 'skill' &&
                activeBattleHero
                  ? matchComboForTarget(
                      activeBattleHero.classId,
                      {kind: 'skill', skill: battle.pendingAction.skill},
                      hoveredOrFocusedTarget,
                    )
                  : null;
              const pendingTitle =
                battle.pendingAction?.type === 'skill'
                  ? battle.pendingAction.skill.name
                  : battle.pendingAction?.type === 'item'
                    ? (APOTHECARY_ITEMS.find(
                        (it) =>
                          battle.pendingAction?.type === 'item' &&
                          it.id === battle.pendingAction.itemId,
                      )?.name ?? 'Item')
                    : 'Attack';
              const pendingCost =
                battle.pendingAction?.type === 'skill'
                  ? `${battle.pendingAction.skill.mpCost} MP`
                  : battle.pendingAction?.type === 'item'
                    ? `x${inventory[battle.pendingAction.itemId] ?? 0}`
                    : '0 MP';
              bannerContent = (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                  <span className="text-[#fde047] font-bold">
                    {pendingTitle}
                  </span>
                  <span className="rounded-[3px] bg-[#07113d] border border-sky-300/75 px-1.5 py-0 text-[9.5px] font-bold text-sky-200">
                    {pendingCost}
                  </span>
                  <span className="text-white">— {battle.log}</span>
                  {targetComboPreview && (
                    <span className="rounded-[3px] bg-[#163880] border border-[#fde047] px-1.5 py-0 text-[9.5px] font-bold text-[#fde047] whitespace-normal break-words max-w-full">
                      ★ {targetComboPreview.combo.name}:{' '}
                      {targetComboPreview.combo.effectSummary}
                    </span>
                  )}
                </span>
              );
            }

            const battleCommands: Array<{
              id: 'attack' | 'skill' | 'item' | 'defend' | 'flee';
              label: string;
              icon: React.ReactNode;
              disabled?: boolean;
              onRun: () => void;
            }> = activeBattleHero
              ? [
                  {
                    id: 'attack',
                    label: 'Attack',
                    icon: <PixelWeaponSlotIcon size={11} />,
                    onRun: () => {
                      gameAudio.playMenuNav();
                      setInspectedSkillId(null);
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
                        setBattleWithTransitionLock({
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
                    label: 'Skills',
                    icon: <PixelSkillCmdIcon size={11} />,
                    onRun: () => {
                      gameAudio.playMenuNav();
                      setInspectedSkillId(heroSkills[0]?.id ?? null);
                      setBattleWithTransitionLock({
                        ...battle,
                        phase: 'SELECT_SKILL',
                      });
                    },
                  },
                  {
                    id: 'item',
                    label: 'Items',
                    icon: <PixelBagCmdIcon size={11} />,
                    onRun: () => {
                      gameAudio.playMenuNav();
                      setInspectedItemId(APOTHECARY_ITEMS[0]?.id ?? null);
                      setBattleWithTransitionLock({
                        ...battle,
                        phase: 'SELECT_ITEM',
                      });
                    },
                  },
                  {
                    id: 'defend',
                    label: 'Defend',
                    icon: <PixelShieldIcon size={11} />,
                    onRun: () => executeHeroAction({type: 'defend'}),
                  },
                  {
                    id: 'flee',
                    label: 'Flee',
                    icon: null,
                    disabled: battle.isBoss,
                    onRun: () => executeHeroAction({type: 'flee'}),
                  },
                ]
              : [];

            return (
              <>
                {/* 1. TOP BATTLE HUD STACK: Slim Action Banner + Compact TURN ORDER Strip with AUTO & SPEED (1x / 2x) cleanly above the arena */}
                <div className="pointer-events-none absolute inset-x-0 z-[25] flex flex-col items-center gap-1 top-[calc(44px+env(safe-area-inset-top,0px))] sm:top-[calc(8px+env(safe-area-inset-top,0px))] px-2 sm:pl-[164px] sm:pr-[84px] md:pl-[174px] md:pr-[92px]">
                  {/* Slim Top Action Banner (Active Skill/Move Name, MP/Cost & Full Description) */}
                  <div className="pixel-panel w-full max-w-2xl px-2.5 sm:px-3 py-1 [@media(max-height:450px)]:py-0.5 text-center text-[10.5px] sm:text-xs font-bold text-white leading-snug whitespace-normal break-words">
                    {bannerContent}
                  </div>

                  {/* Compact TURN ORDER Strip (Actor -> Actor -> ...) + AUTO & SPEED (1x / 2x) Toggles cleanly above the arena */}
                  {battle.phase !== 'VICTORY_BANNER' && (
                    <div className="pointer-events-auto pixel-subpanel bg-[#07113d]/92 border-[#dbe7ff]/75 w-full max-w-3xl px-2 py-1 [@media(max-height:450px)]:py-0.5 flex items-center justify-between gap-2 shadow-[2px_2px_0_#04081c]">
                      <div className="flex items-center gap-1 overflow-x-auto min-w-0 [scrollbar-width:none]">
                        {battle.isBossRush && bossRushRun && (
                          <span className="shrink-0 mr-1 px-1.5 py-[1px] rounded-[3px] bg-gradient-to-b from-[#63192c] to-[#2e0916] border border-[#fde047] text-[8.5px] sm:text-[9px] font-bold text-[#fde047] whitespace-nowrap tabular-nums">
                            ARENA {battle.bossRushStage}/{battle.bossRushTotalStages} · ITEMS {bossRushRun.itemsUsed}/{bossRushRun.maxItems} · T{bossRushRun.turnsTaken} · {formatPlaytime(bossRushRun.elapsedSec)}
                          </span>
                        )}
                        <span className="font-pixel-title text-[7.5px] sm:text-[8px] text-[#fde047] shrink-0 mr-0.5">
                          TURN ORDER
                        </span>
                        {upcomingTurnActors.map((act, actIdx) => {
                          const isEnemyActor = act.enemyIdx !== null;
                          const isHighlighted =
                            isEnemyActor &&
                            activeHighlightedEnemyIdx === act.enemyIdx;
                          const pillCls = `px-1.5 py-[1px] rounded-[3px] text-[9.5px] sm:text-[10px] font-bold whitespace-nowrap border leading-tight inline-flex items-center gap-1 transition-colors ${
                            isHighlighted
                              ? 'bg-[#2a59d9] text-[#fde047] border-[#fde047] shadow-[0_0_8px_rgba(253,224,71,0.55)]'
                              : act.isBroken
                                ? 'bg-amber-950/90 text-amber-200 border-amber-300 border-dashed'
                                : act.isCurrent
                                  ? 'bg-[#2f65e8] text-[#fde047] border-[#fde047]'
                                  : act.isCharging
                                    ? 'bg-[#7c1d1d]/95 text-[#fde047] border-amber-300'
                                    : act.side === 'hero'
                                      ? 'bg-[#0b1b59]/95 text-white border-white/60'
                                      : 'bg-[#5c1424]/95 text-red-100 border-red-300/70 hover:border-[#fde047]'
                          }`;
                          const pillTitle = act.isBroken
                            ? `${act.fullName} — BROKEN (Turn Skipped)`
                            : act.isCharging
                              ? `${act.fullName} — Charging AoE Attack`
                              : act.fullName;

                          return (
                            <React.Fragment key={act.key}>
                              {actIdx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="text-[9px] font-bold text-[#fde047]/80 shrink-0">
                                  {'->'}
                                </span>
                              )}
                              {isEnemyActor ? (
                                <button
                                  type="button"
                                  title={pillTitle}
                                  onMouseEnter={() =>
                                    setHoveredBattleEnemyIdx(act.enemyIdx!)
                                  }
                                  onMouseLeave={() =>
                                    setHoveredBattleEnemyIdx(null)
                                  }
                                  onFocus={() =>
                                    setHoveredBattleEnemyIdx(act.enemyIdx!)
                                  }
                                  onBlur={() => setHoveredBattleEnemyIdx(null)}
                                  onClick={() => {
                                    const targetIdx = act.enemyIdx!;
                                    if (
                                      isSelectingSingleEnemy &&
                                      !battle.vfx &&
                                      !ultimateCutIn &&
                                      performance.now() >=
                                        battleInputLockUntilRef.current
                                    ) {
                                      if (
                                        battle.pendingAction?.type === 'attack'
                                      ) {
                                        executeHeroAction({
                                          type: 'attack',
                                          enemyIdx: targetIdx,
                                        });
                                      } else if (
                                        battle.pendingAction?.type ===
                                          'skill' &&
                                        battle.pendingAction.skill.target ===
                                          'single_enemy'
                                      ) {
                                        executeHeroAction({
                                          type: 'skill',
                                          skill: battle.pendingAction.skill,
                                          targetIdx,
                                        });
                                      }
                                    }
                                  }}
                                  className={`${pillCls} ${
                                    isSelectingSingleEnemy
                                      ? 'cursor-pointer'
                                      : 'cursor-default'
                                  }`}>
                                  {act.isBroken && (
                                    <PixelShieldIcon broken size={8} />
                                  )}
                                  <span
                                    className={
                                      act.isBroken
                                        ? 'line-through opacity-85'
                                        : ''
                                    }>
                                    {act.name}
                                  </span>
                                  {act.isBroken && (
                                    <span className="text-[8px] text-[#fde047] uppercase tracking-tight">
                                      SKIP
                                    </span>
                                  )}
                                  {act.isCharging && !act.isBroken && (
                                    <span className="text-[8px] text-amber-300 animate-pulse">
                                      ⚡
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <span title={pillTitle} className={pillCls}>
                                  {act.isCurrent && (
                                    <span className="text-[8px] text-[#fde047]">
                                      ▸
                                    </span>
                                  )}
                                  <span>{act.name}</span>
                                </span>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      {/* AUTO & SPEED (1x / 2x) Toggles */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-pressed={autoBattle}
                          title="Toggle Auto-Battle [F]"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            setAutoBattle((a) => !a);
                          }}
                          className={`min-h-[24px] px-2 py-0.5 text-[9.5px] sm:text-[10px] font-bold leading-none inline-flex items-center gap-1 ${
                            autoBattle
                              ? 'pixel-btn-primary border-[#fde047] text-[#fde047]'
                              : 'pixel-btn-secondary'
                          }`}>
                          <PixelAutoBattleIcon size={10} />
                          <span>AUTO{autoBattle ? ':ON' : ''}</span>
                        </button>
                        <button
                          type="button"
                          title="Toggle Battle Speed [X]"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            setBattleSpeed((s) => (s === 1 ? 2 : 1));
                          }}
                          className={`min-h-[24px] px-2 py-0.5 text-[9.5px] sm:text-[10px] font-bold leading-none inline-flex items-center gap-1 ${
                            battleSpeed === 2
                              ? 'pixel-btn-primary border-[#fde047] text-[#fde047]'
                              : 'pixel-btn-secondary'
                          }`}>
                          <PixelSpeedIcon size={10} />
                          <span>{battleSpeed}x</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* DRAMATIC PHASE 2 BOSS AWAKENING CALLOUT BANNER (<= 50% HP) */}
                {phase2Callout &&
                  battle.phase !== 'VICTORY_BANNER' &&
                  !ultimateCutIn && (
                    <div
                      aria-live="assertive"
                      className="pointer-events-none absolute inset-x-0 z-[28] flex justify-center top-[calc(144px+env(safe-area-inset-top,0px))] sm:top-[calc(94px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(78px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[16px] sm:pr-[86px]">
                      <div
                        key={phase2Callout.id}
                        style={{
                          borderColor: phase2Callout.accentColor,
                          boxShadow: `0 0 0 2px #060a1f, 0 0 22px ${phase2Callout.accentColor}99`,
                        }}
                        className="pixel-panel-danger px-3 py-1.5 flex flex-col gap-0.5 max-w-[min(94vw,500px)] font-pixel-ui">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className="rounded-[3px] px-1.5 py-0.5 text-[8px] font-pixel-title text-[#07113d] leading-none shrink-0 [text-shadow:none]"
                              style={{backgroundColor: phase2Callout.accentColor}}>
                              PHASE 2!
                            </span>
                            <span className="font-pixel-title text-[9.5px] sm:text-[11px] text-[#fde047] whitespace-normal break-words leading-snug">
                              {phase2Callout.bossName} · {phase2Callout.phase2Title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#07113d] border border-sky-300/80 px-1 py-0 text-[9px] font-bold text-sky-200">
                              <PixelShieldIcon size={9} />
                              <span>{phase2Callout.maxShields}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#07113d] border border-[#fde047]/80 px-1 py-0 text-[9px] font-bold text-[#fde047]">
                              <span>WEAK:</span>
                              {phase2Callout.weaknesses.map((w) => (
                                <ElementPixelIcon
                                  key={`p2w-${w}`}
                                  element={w}
                                  size={9}
                                />
                              ))}
                            </span>
                          </div>
                        </div>
                        <div className="text-[10px] font-bold text-rose-100 whitespace-normal break-words leading-snug">
                          {phase2Callout.bannerText}
                        </div>
                      </div>
                    </div>
                  )}

                {/* FLOATING CROSS-CLASS / ELEMENTAL COMBO CALLOUT BANNER */}
                {comboCallout &&
                  !phase2Callout &&
                  battle.phase !== 'VICTORY_BANNER' &&
                  !ultimateCutIn && (
                    <div
                      aria-live="polite"
                      className="pointer-events-none absolute inset-x-0 z-[27] flex justify-center top-[calc(144px+env(safe-area-inset-top,0px))] sm:top-[calc(94px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(78px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[16px] sm:pr-[86px]">
                      <div
                        key={comboCallout.id}
                        style={{
                          borderColor: comboCallout.accentColor,
                          boxShadow: `0 0 0 2px #060a1f, 0 0 18px ${comboCallout.accentColor}88`,
                        }}
                        className="pixel-panel px-3 py-1 flex items-center gap-2 max-w-[min(94vw,460px)] font-pixel-ui">
                        <span
                          className="rounded-[3px] px-1.5 py-0.5 text-[8.5px] font-pixel-title text-[#07113d] leading-none shrink-0 [text-shadow:none]"
                          style={{backgroundColor: comboCallout.accentColor}}>
                          COMBO!
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="font-pixel-title text-[9.5px] sm:text-[11px] text-[#fde047] whitespace-normal break-words">
                            {comboCallout.name}
                          </div>
                          <div className="text-[10px] font-bold text-sky-100 whitespace-normal break-words">
                            {comboCallout.actorName}: {comboCallout.detail}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                {/* ONE-TIME FIRST BATTLE (TURN 1) SHIELD & WEAKNESS TIP CALLOUT */}
                {activeTipCallout?.id === 'battle_break' &&
                  battle.phase !== 'VICTORY_BANNER' &&
                  !ultimateCutIn &&
                  !comboCallout &&
                  !phase2Callout && (
                    <div className="pointer-events-none absolute inset-x-0 z-[27] flex justify-center top-[calc(144px+env(safe-area-inset-top,0px))] sm:top-[calc(94px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(78px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[16px] sm:pr-[86px]">
                      <div className="pointer-events-auto pixel-panel border-[#fde047] w-full max-w-lg px-2.5 py-1.5 flex items-center gap-2 font-pixel-ui">
                        <div className="min-w-0 flex-1 leading-snug">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[8px] font-bold uppercase leading-tight [text-shadow:none] shrink-0">
                              BATTLE TIP
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#07113d] border border-[#fde047]/80 px-1.5 py-0 text-[9px] font-bold text-[#fde047]">
                              <PixelShieldIcon size={10} />
                              {activeTipCallout.weaknessPreview && (
                                <ElementPixelIcon
                                  element={activeTipCallout.weaknessPreview}
                                  size={10}
                                />
                              )}
                              <span>Shield &amp; Weakness ↘</span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] sm:text-[11px] text-white font-semibold whitespace-normal break-words">
                            {activeTipCallout.message}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            dismissTipCallout();
                          }}
                          aria-label="Dismiss battle shield break tip"
                          className="shrink-0 pixel-btn-primary px-2 py-1 text-[10px] leading-none text-[#fde047]">
                          Got it
                        </button>
                      </div>
                    </div>
                  )}

                {/* COMPACT BLUE BATTLE VICTORY REWARD WINDOW (Shows Gold, XP & Item Drops while surviving heroes bounce; clear of top-right fullscreen & top banner) */}
                {battle.phase === 'VICTORY_BANNER' && battle.rewards && (
                  <div className="pointer-events-none absolute inset-x-0 top-[calc(112px+env(safe-area-inset-top,0px))] sm:top-[calc(70px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(52px+env(safe-area-inset-top,0px))] z-[25] flex justify-center sm:justify-end sm:pr-[86px] px-3">
                    <div className="pointer-events-auto pixel-panel w-full max-w-[272px] sm:max-w-[290px] max-h-[calc(100dvh-250px)] [@media(max-height:450px)]:max-h-[calc(100dvh-164px)] overflow-y-auto p-2.5 [@media(max-height:450px)]:p-1.5 flex flex-col gap-1.5 [@media(max-height:450px)]:gap-1 font-pixel-ui">
                      <div className="flex items-center justify-between gap-2 border-b border-white/40 pb-1">
                        <span className="font-pixel-title text-[10px] sm:text-[11px] text-[#fde047]">
                          VICTORY!
                        </span>
                        <span className="pixel-badge bg-[#0b1b59] border-white/75 text-[9px] text-sky-200 font-bold">
                          +{battle.rewards.score} Valor
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-xs">
                        <div className="pixel-subpanel px-2 py-1 flex items-center justify-between gap-1.5">
                          <span className="text-[10px] text-blue-200">GOLD</span>
                          <span className="pixel-gold-num font-bold text-[#fef08a] text-xs">
                            +{formatGoldAmount(battle.rewards.gold)}
                          </span>
                        </div>
                        <div className="pixel-subpanel px-2 py-1 flex items-center justify-between gap-1.5">
                          <span className="text-[10px] text-blue-200">XP</span>
                          <span className="font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                            +{battle.rewards.xp}
                          </span>
                        </div>
                      </div>
                      <div className="pixel-subpanel px-2 py-1 text-[10px] flex items-start justify-between gap-2">
                        <span className="text-blue-200 shrink-0 font-bold">
                          DROPS
                        </span>
                        <span className="text-right font-bold text-emerald-200 leading-tight whitespace-normal break-words min-w-0">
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
                          triggerIrisWipe('#060a1f');
                          clearAllGameplayInputs(260);
                          triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleWin);
                          setBattle(null);
                          setMode('EXPLORE');
                        }}
                        className={`w-full min-h-[34px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                        <PixelHandCursor size={13} />
                        <span>
                          {showTouchControls
                            ? 'Continue'
                            : 'Continue [Enter / Space / Esc]'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. BOTTOM COMPACT BATTLE DOCK: Command Selector & Active Skill/Item Pills paired with 4-Row Party Status List */}
                <div
                  style={{
                    paddingBottom:
                      'calc(6px + env(safe-area-inset-bottom, 0px))',
                  }}
                  className="absolute inset-x-0 bottom-0 z-[25] flex flex-col items-center px-1.5 sm:px-2.5 pt-1 pointer-events-none font-pixel-ui">
                  <div className="pointer-events-auto w-full max-w-4xl grid grid-cols-1 sm:grid-cols-[minmax(250px,0.96fr)_minmax(310px,1.24fr)] gap-1.5 items-stretch">
                    {/* WINDOW A: COMPACT COMMAND SELECTOR + ACTIVE SKILL/ITEM PILLS */}
                    <div className="pixel-panel px-2 py-1.5 [@media(max-height:450px)]:py-1 flex flex-col justify-between gap-1 min-w-0">
                      {/* VICTORY STATUS IN COMMAND BOX */}
                      {battle.phase === 'VICTORY_BANNER' && battle.rewards && (
                        <div className="flex flex-col justify-center items-center h-full gap-1 text-center py-1">
                          <div className="font-pixel-title text-[9.5px] text-[#fde047]">
                            BATTLE WON!
                          </div>
                          <div className="text-[11px] text-sky-200 leading-tight flex flex-wrap items-center justify-center gap-x-1.5">
                            <span className="pixel-gold-num font-bold text-[#fef08a]">
                              +{formatGoldAmount(battle.rewards.gold)}
                            </span>
                            <span>·</span>
                            <span className="tabular-nums whitespace-nowrap">
                              +{battle.rewards.xp} XP
                            </span>
                          </div>
                        </div>
                      )}

                      {/* PLAYER COMMAND SELECTOR + ACTIVE SKILL/ITEM QUICK PILLS */}
                      {battle.phase === 'PLAYER_MENU' && activeBattleHero && (
                        <div className="flex flex-col justify-between h-full gap-1.5">
                          <div className="grid grid-cols-4 sm:grid-cols-2 gap-1">
                            {battleCommands
                              .filter((cmd) => cmd.id !== 'flee')
                              .map((cmd) => {
                                const active = focusedBattleCmd === cmd.id;
                                const showComboDot =
                                  (cmd.id === 'skill' && hasAnySkillCombo) ||
                                  (cmd.id === 'item' && Boolean(fireBombCombo));
                                return (
                                  <button
                                    key={cmd.id}
                                    type="button"
                                    disabled={cmd.disabled}
                                    onMouseEnter={() => {
                                      setInspectedSkillId(null);
                                      setFocusedBattleCmd(cmd.id);
                                    }}
                                    onFocus={() => {
                                      setInspectedSkillId(null);
                                      setFocusedBattleCmd(cmd.id);
                                    }}
                                    onClick={() => {
                                      setInspectedSkillId(null);
                                      setFocusedBattleCmd(cmd.id);
                                      cmd.onRun();
                                    }}
                                    className={`min-h-[28px] px-1.5 sm:px-2 py-0.5 rounded-[4px] text-left text-[10.5px] sm:text-xs font-bold leading-tight flex items-center justify-between gap-1 border transition-colors ${
                                      active
                                        ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047] shadow-[0_0_6px_rgba(253,224,71,0.35)]'
                                        : 'bg-[#09174f]/90 border-white/45 text-white hover:border-white hover:bg-[#1b3ca1]'
                                    }`}>
                                    <span className="flex items-center gap-1 min-w-0">
                                      <span className="hidden sm:inline-flex w-[11px] items-center justify-center shrink-0">
                                        {active ? (
                                          <PixelHandCursor size={11} />
                                        ) : (
                                          cmd.icon
                                        )}
                                      </span>
                                      <span className="truncate">
                                        {cmd.label}
                                      </span>
                                    </span>
                                    {showComboDot && (
                                      <span
                                        title="Combo Ready!"
                                        className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[7.5px] font-bold leading-tight shrink-0 [text-shadow:none] animate-pulse">
                                        ★
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                          </div>

                          {/* Active Skill & Item Quick Pills Row (+ Flee pill on wild battles) */}
                          <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] pt-0.5 border-t border-white/20">
                            {quickSkillPills.map((sk) => {
                              const canAfford =
                                activeBattleHero.mp >= sk.mpCost;
                              const comboMatch = skillComboMap.get(sk.id);
                              return (
                                <button
                                  key={`qp-sk-${sk.id}`}
                                  type="button"
                                  disabled={!canAfford}
                                  title={`${sk.name} (${sk.mpCost} MP) — ${sk.description}`}
                                  onMouseEnter={() =>
                                    setInspectedSkillId(sk.id)
                                  }
                                  onMouseLeave={() => setInspectedSkillId(null)}
                                  onFocus={() => setInspectedSkillId(sk.id)}
                                  onBlur={() => setInspectedSkillId(null)}
                                  onClick={() => triggerQuickSkill(sk)}
                                  className={`shrink-0 rounded-full border px-2 py-[2px] text-[9.5px] font-bold leading-none inline-flex items-center gap-1 transition-colors ${
                                    !canAfford
                                      ? 'bg-[#081030]/75 border-white/25 text-blue-200/60 cursor-not-allowed'
                                      : comboMatch
                                        ? 'bg-[#1a3f9c] border-[#fde047] text-[#fde047] shadow-[0_0_6px_rgba(253,224,71,0.45)]'
                                        : 'bg-[#0b1f66] border-sky-300/75 text-white hover:border-[#fde047] hover:bg-[#1e43b5]'
                                  }`}>
                                  {sk.element && (
                                    <ElementPixelIcon
                                      element={sk.element}
                                      size={9}
                                    />
                                  )}
                                  <span>{sk.name}</span>
                                  <span className="text-[8.5px] text-sky-200">
                                    {sk.mpCost}M
                                  </span>
                                  {comboMatch && (
                                    <span className="text-[8px] text-[#fde047]">
                                      ★
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                            {quickItemPills.map((it) => (
                              <button
                                key={`qp-it-${it.id}`}
                                type="button"
                                title={`${it.name} (x${inventory[it.id] ?? 0}) — ${it.description}`}
                                onClick={() => {
                                  gameAudio.playMenuNav();
                                  setInspectedItemId(it.id);
                                  setBattleWithTransitionLock({
                                    ...battle,
                                    phase: 'SELECT_ITEM',
                                  });
                                }}
                                className="shrink-0 rounded-full border border-emerald-300/70 bg-[#0d2e29] hover:bg-[#14473e] hover:border-[#fde047] px-2 py-[2px] text-[9.5px] font-bold text-emerald-100 leading-none inline-flex items-center gap-1">
                                <span>{it.name}</span>
                                <span className="text-[8.5px] text-[#fde047]">
                                  x{inventory[it.id] ?? 0}
                                </span>
                              </button>
                            ))}
                            {!battle.isBoss && (
                              <button
                                type="button"
                                onMouseEnter={() => {
                                  setInspectedSkillId(null);
                                  setFocusedBattleCmd('flee');
                                }}
                                onClick={() =>
                                  executeHeroAction({type: 'flee'})
                                }
                                className={`ml-auto shrink-0 rounded-full border px-2 py-[2px] text-[9.5px] font-bold leading-none ${
                                  focusedBattleCmd === 'flee'
                                    ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047]'
                                    : 'bg-[#07113d] border-white/45 text-blue-100 hover:border-white'
                                }`}>
                                Flee
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* SKILL PILL LIST (Full Description strictly in Top Action Banner) */}
                      {battle.phase === 'SELECT_SKILL' && activeBattleHero && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          <div className="max-h-[96px] [@media(max-height:450px)]:max-h-[72px] overflow-y-auto grid grid-cols-1 gap-1 pr-0.5 pixel-scroll">
                            {heroSkills.map((sk) => {
                              const unlocked =
                                (sk.unlockLevel ?? 1) <= activeBattleHero.level;
                              const canAfford =
                                unlocked && activeBattleHero.mp >= sk.mpCost;
                              const isFocused = focusedSkill?.id === sk.id;
                              const comboMatch = skillComboMap.get(sk.id);
                              return (
                                <button
                                  key={sk.id}
                                  type="button"
                                  onMouseEnter={() => setInspectedSkillId(sk.id)}
                                  onFocus={() => setInspectedSkillId(sk.id)}
                                  onClick={() => {
                                    if (showTouchControls && !isFocused) {
                                      gameAudio.playMenuNav();
                                      setInspectedSkillId(sk.id);
                                      return;
                                    }
                                    triggerQuickSkill(sk);
                                  }}
                                  className={`w-full px-2 py-0.5 rounded-[4px] text-left text-[10.5px] sm:text-[11px] font-bold leading-tight flex items-center justify-between gap-1 border transition-colors ${
                                    !canAfford
                                      ? 'opacity-50 border-white/25 bg-[#071036] text-blue-200'
                                      : isFocused
                                        ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047]'
                                        : 'bg-[#08154d]/90 border-white/40 text-white hover:border-white'
                                  }`}>
                                  <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0 flex-1">
                                    <span className="w-[12px] flex items-center justify-center shrink-0">
                                      {isFocused && (
                                        <PixelHandCursor size={11} />
                                      )}
                                    </span>
                                    {sk.element && (
                                      <ElementPixelIcon
                                        element={sk.element}
                                        size={10}
                                      />
                                    )}
                                    <span className="truncate">{sk.name}</span>
                                    {comboMatch && (
                                      <span
                                        title={`Combo Ready: ${comboMatch.combo.name}`}
                                        className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[7.5px] font-bold leading-tight shrink-0 [text-shadow:none]">
                                        ★ {comboMatch.combo.shortTag}
                                      </span>
                                    )}
                                  </span>
                                  <span
                                    className={`text-[9.5px] shrink-0 tabular-nums ${
                                      canAfford
                                        ? 'text-sky-200'
                                        : 'text-red-300'
                                    }`}>
                                    {unlocked
                                      ? `${sk.mpCost} MP`
                                      : `Lv ${sk.unlockLevel}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-1 border-t border-white/25 pt-1">
                            {showTouchControls && (
                              <span className="text-[8.5px] text-blue-100/85">
                                Tap again to cast
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setInspectedSkillId(null);
                                setBattleWithTransitionLock({
                                  ...battle,
                                  phase: 'PLAYER_MENU',
                                  pendingAction: null,
                                });
                              }}
                              className="ml-auto px-2 py-0.5 pixel-btn-secondary text-[10px] leading-none">
                              {showTouchControls ? 'Back' : 'Back [Esc]'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* ITEM PILL LIST (Full Description strictly in Top Action Banner) */}
                      {battle.phase === 'SELECT_ITEM' && (
                        <div className="flex flex-col justify-between h-full gap-1">
                          {battle.isBossRush && bossRushRun && (
                            <div
                              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-[3px] border text-center tabular-nums ${
                                bossRushRun.itemsUsed >= bossRushRun.maxItems
                                  ? 'bg-[#450a0a] border-red-400 text-red-200'
                                  : 'bg-[#2a1f0a] border-[#fde047]/80 text-[#fde047]'
                              }`}>
                              Arena Consumable Cap: {bossRushRun.maxItems - bossRushRun.itemsUsed}/{bossRushRun.maxItems} left
                            </div>
                          )}
                          <div className="max-h-[96px] [@media(max-height:450px)]:max-h-[72px] overflow-y-auto grid grid-cols-1 gap-1 pr-0.5 pixel-scroll">
                            {APOTHECARY_ITEMS.map((item) => {
                              const count = inventory[item.id] ?? 0;
                              const arenaCapped = Boolean(
                                battle.isBossRush &&
                                  bossRushRun &&
                                  bossRushRun.itemsUsed >= bossRushRun.maxItems,
                              );
                              const isFocused = focusedItem?.id === item.id;
                              const itemCombo =
                                item.id === 'fire_bomb' &&
                                count > 0 &&
                                !arenaCapped
                                  ? fireBombCombo
                                  : null;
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
                                    if (count <= 0 || arenaCapped) {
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
                                      setBattleWithTransitionLock({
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
                                  className={`w-full px-2 py-0.5 rounded-[4px] text-left text-[10.5px] sm:text-[11px] font-bold leading-tight flex items-center justify-between gap-1 border transition-colors ${
                                    count <= 0 || arenaCapped
                                      ? 'opacity-50 border-white/25 bg-[#071036] text-blue-200'
                                      : isFocused
                                        ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047]'
                                        : 'bg-[#08154d]/90 border-white/40 text-white hover:border-white'
                                  }`}>
                                  <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0 flex-1">
                                    <span className="w-[12px] flex items-center justify-center shrink-0">
                                      {isFocused && (
                                        <PixelHandCursor size={11} />
                                      )}
                                    </span>
                                    <span className="truncate">{item.name}</span>
                                    {itemCombo && (
                                      <span
                                        title={`Combo Ready: ${itemCombo.combo.name}`}
                                        className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[7.5px] font-bold leading-tight shrink-0 [text-shadow:none]">
                                        ★ {itemCombo.combo.shortTag}
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-[9.5px] text-emerald-200 shrink-0 tabular-nums">
                                    x{count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-1 border-t border-white/25 pt-1">
                            {showTouchControls && (
                              <span className="text-[8.5px] text-blue-100/85">
                                Tap again to use
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setBattleWithTransitionLock({
                                  ...battle,
                                  phase: 'PLAYER_MENU',
                                  pendingAction: null,
                                });
                              }}
                              className="ml-auto px-2 py-0.5 pixel-btn-secondary text-[10px] leading-none">
                              {showTouchControls ? 'Back' : 'Back [Esc]'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* CLEAN TARGET WINDOW */}
                      {battle.phase === 'SELECT_TARGET' &&
                        battle.pendingAction && (
                          <div className="flex flex-col justify-between h-full gap-1">
                            <div className="max-h-[96px] [@media(max-height:450px)]:max-h-[72px] overflow-y-auto flex flex-col gap-0.5 pr-0.5 pixel-scroll">
                              {targetingEnemy
                                ? battle.enemies.map((en, i) => {
                                    if (en.hp <= 0) return null;
                                    const pendingSkill =
                                      battle.pendingAction?.type === 'skill'
                                        ? battle.pendingAction.skill
                                        : null;
                                    const targetCombo =
                                      activeBattleHero && pendingSkill
                                        ? matchComboForTarget(
                                            activeBattleHero.classId,
                                            {
                                              kind: 'skill',
                                              skill: pendingSkill,
                                            },
                                            en,
                                          )
                                        : activeBattleHero &&
                                            battle.pendingAction?.type ===
                                              'attack' &&
                                            en.brokenTurns > 0 &&
                                            (activeBattleHero.classId ===
                                              'fighter' ||
                                              activeBattleHero.classId ===
                                                'paladin')
                                          ? matchComboForTarget(
                                              activeBattleHero.classId,
                                              {
                                                kind: 'skill',
                                                skill: {
                                                  id: 'basic_strike',
                                                  name: 'Strike',
                                                  mpCost: 0,
                                                  power: 1.0,
                                                  kind: 'physical',
                                                  target: 'single_enemy',
                                                  element: 'steel',
                                                  vfxColor: '#fde047',
                                                  description: '',
                                                },
                                              },
                                              en,
                                            )
                                          : null;
                                    const setupTags =
                                      getEnemyActiveSetupTags(en);
                                    return (
                                      <button
                                        key={en.uid}
                                        type="button"
                                        onMouseEnter={() => {
                                          setFocusedTargetIdx(i);
                                          setHoveredBattleEnemyIdx(i);
                                        }}
                                        onMouseLeave={() =>
                                          setHoveredBattleEnemyIdx(null)
                                        }
                                        onFocus={() => {
                                          setFocusedTargetIdx(i);
                                          setHoveredBattleEnemyIdx(i);
                                        }}
                                        onBlur={() =>
                                          setHoveredBattleEnemyIdx(null)
                                        }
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
                                        className={`w-full px-1.5 py-0.5 rounded-[4px] text-left flex items-center justify-between gap-1.5 border transition-colors ${
                                          focusedTargetIdx === i
                                            ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047]'
                                            : 'bg-[#08154d]/90 border-white/35 text-white hover:border-white'
                                        }`}>
                                        <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0 flex-1">
                                          <span className="w-[12px] flex items-center justify-center shrink-0">
                                            {focusedTargetIdx === i && (
                                              <PixelHandCursor size={11} />
                                            )}
                                          </span>
                                          {en.phase === 2 && (
                                            <span className="rounded-[2px] bg-[#ff2e63] text-[#fef08a] border border-[#fde047] px-1 py-0 text-[7px] font-bold leading-tight shrink-0 [text-shadow:none]">
                                              P2
                                            </span>
                                          )}
                                          <span className="text-[10.5px] font-bold truncate leading-tight">
                                            {en.name}
                                          </span>
                                          <span className="inline-flex items-center gap-0.5 text-[9px] text-sky-200 shrink-0 tabular-nums">
                                            <PixelShieldIcon
                                              broken={en.brokenTurns > 0}
                                              size={9}
                                            />
                                            <span>
                                              {en.brokenTurns > 0
                                                ? `BRK ${en.brokenTurns}`
                                                : en.shields}
                                            </span>
                                          </span>
                                          {targetCombo ? (
                                            <span
                                              title={`Triggers ${targetCombo.combo.name}: ${targetCombo.combo.effectSummary}`}
                                              className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[7.5px] font-bold leading-tight shrink-0 [text-shadow:none]">
                                              ★ {targetCombo.combo.shortTag}
                                            </span>
                                          ) : (
                                            setupTags.map((tag) => {
                                              const meta =
                                                COMBO_SETUP_META[tag];
                                              const turns =
                                                tag === 'venom'
                                                  ? Math.max(
                                                      en.poisonTurns,
                                                      en.setupTags?.venom ?? 0,
                                                    )
                                                  : (en.setupTags?.[tag] ?? 0);
                                              return (
                                                <span
                                                  key={`tgt-${tag}`}
                                                  title={`${meta.label}: ${turns} turn${turns === 1 ? '' : 's'} remaining`}
                                                  className={`rounded-[2px] border px-1 py-0 text-[7px] font-bold leading-tight shrink-0 tabular-nums ${meta.bgCls} ${meta.borderCls}`}>
                                                  {meta.short}
                                                  {turns > 0 ? ` ${turns}` : ''}
                                                </span>
                                              );
                                            })
                                          )}
                                        </span>
                                        <span className="flex items-center justify-end gap-1 shrink-0">
                                          {en.weaknesses.length > 0 && (
                                            <span
                                              title={`Weak: ${en.weaknesses.map((w) => ELEMENT_LABELS[w]).join(', ')}`}
                                              className={`inline-flex items-center gap-0.5 rounded-[2px] px-1 py-[1px] ${
                                                uiSettings.highContrastWeakness
                                                  ? 'bg-[#020512] border-2 border-[#fde047] shadow-[0_0_0_1px_#000000]'
                                                  : 'bg-amber-950/75 border border-[#fde047]/65'
                                              }`}>
                                              {en.weaknesses.map((w) => (
                                                <ElementPixelIcon
                                                  key={w}
                                                  element={w}
                                                  size={
                                                    uiSettings.highContrastWeakness
                                                      ? 10
                                                      : 8
                                                  }
                                                />
                                              ))}
                                            </span>
                                          )}
                                          <span className="text-[9.5px] font-bold text-[#fde047] tabular-nums">
                                            {en.hp}/{en.maxHp}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })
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
                                        className={`w-full px-1.5 py-0.5 rounded-[4px] text-left flex items-center justify-between gap-1.5 text-[10.5px] font-bold border disabled:opacity-35 ${
                                          focusedTargetIdx === i && valid
                                            ? 'bg-[#2c59d6] border-[#fde047] text-[#fde047]'
                                            : 'bg-[#08154d]/90 border-white/35 text-white hover:border-white'
                                        }`}>
                                        <span className="flex items-center gap-1 min-w-0">
                                          <span className="w-[12px] flex items-center justify-center shrink-0">
                                            {focusedTargetIdx === i &&
                                              valid && (
                                                <PixelHandCursor size={11} />
                                              )}
                                          </span>
                                          <span className="truncate">
                                            {h.name}
                                          </span>
                                        </span>
                                        <span className="text-[9.5px] text-emerald-200 tabular-nums shrink-0">
                                          HP {h.hp}/{h.maxHp}
                                        </span>
                                      </button>
                                    );
                                  })}
                            </div>
                            <div className="flex justify-end border-t border-white/25 pt-1">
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
                                  setBattleWithTransitionLock({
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
                        <div className="flex-1 flex items-center justify-center text-center text-[11px] font-bold text-blue-100 py-2">
                          {battle.phase === 'ENEMY_TURN'
                            ? 'Enemy turn...'
                            : 'Resolving action...'}
                        </div>
                      )}
                    </div>

                    {/* WINDOW B: 4-ROW PARTY STATUS LIST (Name, Level/Active Tag, HP, MP & SHIELD values across Desktop & Portrait Mobile) */}
                    <div
                      className={`pixel-panel min-w-0 px-2 sm:px-2.5 py-1 flex flex-col justify-between gap-0.5 overflow-hidden ${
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
                        const totalStats = getHeroTotalStats(
                          h,
                          wellRestedBattles > 0,
                        );
                        const effectiveShield = h.defending
                          ? Math.round(totalStats.def * 1.5)
                          : totalStats.def;
                        const hasGuardBoost = h.defending || h.defBuffTurns > 0;
                        return (
                          <div
                            key={h.id}
                            className={`grid grid-cols-[minmax(88px,138px)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto] items-center gap-1.5 sm:gap-2 px-1.5 py-[3px] rounded-[4px] leading-none min-w-0 border transition-colors ${
                              h.hp <= 0
                                ? 'opacity-55 border-red-400/45 bg-[#290d1b]/75 text-red-200'
                                : isTurn
                                  ? 'bg-[#2853cf]/90 border-[#fde047] text-[#fde047] shadow-[inset_0_0_8px_rgba(253,224,71,0.22)]'
                                  : 'bg-[#07113d]/65 border-transparent text-white'
                            }`}>
                            {/* Col 1: Hero Name + Level / Active Turn Tag + Status Effect Turn Counters */}
                            <div className="min-w-0 flex items-center gap-1 overflow-hidden">
                              <span
                                className={`text-[10.5px] sm:text-[11px] font-bold truncate ${
                                  h.hp <= 0
                                    ? 'text-red-300'
                                    : isTurn
                                      ? 'text-[#fde047]'
                                      : 'text-white'
                                }`}>
                                {h.name}
                              </span>
                              {isTurn ? (
                                <span className="shrink-0 rounded-[2px] bg-[#fde047] text-[#050922] px-1 py-0 text-[7.5px] font-bold leading-tight [text-shadow:none]">
                                  ACT
                                </span>
                              ) : (
                                <span className="shrink-0 text-[8.5px] font-bold text-sky-200/90 tabular-nums">
                                  L{h.level}
                                </span>
                              )}
                              {h.atkBuffTurns > 0 && (
                                <span
                                  title={`ATK UP (+25%): ${h.atkBuffTurns} turn${h.atkBuffTurns === 1 ? '' : 's'} remaining`}
                                  className="shrink-0 rounded-[2px] bg-orange-950/95 border border-orange-300 text-orange-200 px-1 py-0 text-[7px] font-bold leading-tight tabular-nums">
                                  ATK↑{h.atkBuffTurns}
                                </span>
                              )}
                              {h.defBuffTurns > 0 && (
                                <span
                                  title={`DEF UP (+30%): ${h.defBuffTurns} turn${h.defBuffTurns === 1 ? '' : 's'} remaining`}
                                  className="shrink-0 rounded-[2px] bg-sky-950/95 border border-sky-300 text-sky-200 px-1 py-0 text-[7px] font-bold leading-tight tabular-nums">
                                  DEF↑{h.defBuffTurns}
                                </span>
                              )}
                              {h.defending && (
                                <span
                                  title="Guarding (56% less DMG this round)"
                                  className="shrink-0 rounded-[2px] bg-indigo-950/95 border border-[#fde047]/80 text-[#fde047] px-1 py-0 text-[7px] font-bold leading-tight">
                                  GRD
                                </span>
                              )}
                            </div>

                            {/* Col 2: Proportional HP Bar + Exact Numeric Readout */}
                            <div className="min-w-0 flex items-center gap-1">
                              <span className="text-[8px] font-bold text-[#86efac] shrink-0">
                                HP
                              </span>
                              <div className="pixel-bar flex-1 h-2 min-w-[22px]">
                                <div
                                  className={`h-full ${
                                    hpPct < 30
                                      ? 'bg-red-400'
                                      : 'bg-emerald-400'
                                  }`}
                                  style={{width: `${hpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-white tabular-nums shrink-0 min-w-[38px] text-right">
                                {h.hp}/{h.maxHp}
                              </span>
                            </div>

                            {/* Col 3: Proportional MP Bar + Exact Numeric Readout */}
                            <div className="min-w-0 flex items-center gap-1">
                              <span className="text-[8px] font-bold text-[#7dd3fc] shrink-0">
                                MP
                              </span>
                              <div className="hidden min-[420px]:block pixel-bar flex-1 h-2 min-w-[18px]">
                                <div
                                  className="h-full bg-sky-400"
                                  style={{width: `${mpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-sky-100 tabular-nums shrink-0 min-w-[28px] text-right">
                                {h.mp}/{h.maxMp}
                              </span>
                            </div>

                            {/* Col 4: SHIELD Value Badge (Highlights when Defending or Aegis Active) */}
                            <span
                              title={
                                h.defending
                                  ? `Guarding! Effective Shield ${effectiveShield} (50% DMG reduction)`
                                  : h.defBuffTurns > 0
                                    ? `Aegis Active! Shield ${effectiveShield}`
                                    : `Shield / DEF ${effectiveShield}`
                              }
                              className={`shrink-0 inline-flex items-center gap-0.5 rounded-[3px] border px-1 py-[1px] text-[8.5px] sm:text-[9px] font-bold tabular-nums leading-none ${
                                hasGuardBoost
                                  ? 'bg-[#12386e] border-[#fde047] text-[#fde047]'
                                  : 'bg-[#060f38] border-sky-300/60 text-sky-100'
                              }`}>
                              <PixelShieldIcon size={9} />
                              <span>{effectiveShield}</span>
                            </span>
                          </div>
                        );
                      })}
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
                        {dialogueState.role} · {dialogueState.page + 1}/
                        {dialogueState.lines.length}
                      </span>
                    </div>
                    <div className="pixel-subpanel px-2.5 py-2 text-xs text-white leading-snug flex flex-col gap-1">
                      {(dialogueState.lines[dialogueState.page] ?? '')
                        .split('\n')
                        .map((line, i) => (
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
                      clearAllGameplayInputs(240);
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
                      if (dialogueState.page + 1 < dialogueState.lines.length) {
                        gameAudio.playMenuNav();
                        setDialogueState({
                          ...dialogueState,
                          page: dialogueState.page + 1,
                        });
                      } else {
                        gameAudio.playConfirmSelect();
                        clearAllGameplayInputs(240);
                        setDialogueState(null);
                        setMode('EXPLORE');
                      }
                    }}
                    className={`min-h-[34px] px-3.5 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                    <PixelHandCursor size={13} />
                    <span>
                      {dialogueState.page + 1 < dialogueState.lines.length
                        ? showTouchControls
                          ? 'Next'
                          : 'Next [Space]'
                        : showTouchControls
                          ? 'Begin'
                          : 'Begin [Space]'}
                    </span>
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
              <p className="pixel-subpanel text-xs text-slate-100 leading-snug p-2.5 whitespace-pre-line">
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
                    clearAllGameplayInputs(260);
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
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
                    {activeInn.keeperName}:{' '}
                    {activeInn.keeperName === 'Innkeeper Mira'
                      ? (getContextualNpcGreeting('npc_inn', {
                          defeatedBosses,
                          isPartyPromoted,
                          victoryCrowned,
                        })?.[0] ??
                        'Full HP & MP restore, rekindles campfires & Auto-Saves.')
                      : 'Full HP & MP restore, rekindles campfires & Auto-Saves.'}
                  </p>
                </div>
              </div>
              <span className="pixel-gold-pill text-xs">
                <PixelCoinIcon size={12} />
                <span>{formatGoldAmount(gold)}</span>
              </span>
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
                <span className="whitespace-nowrap">
                  Rest &amp; Save (
                  {party.some((h) => h.hp < h.maxHp || h.mp < h.maxMp) &&
                  gold >= activeInn.cost ? (
                    <span className="pixel-gold-num text-[#fef08a]">
                      {formatGoldAmount(activeInn.cost)}
                    </span>
                  ) : (
                    'Free'
                  )}
                  )
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  clearAllGameplayInputs(240);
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
            <div className="pixel-panel w-full max-w-lg max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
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
                    <div className="text-[10px] text-blue-100/85 leading-snug">
                      {activeShop.keeperName}
                      {activeShop.keeperName === 'Blacksmith Torin' && (
                        <span className="text-sky-200">
                          {' '}
                          —{' '}
                          {getContextualNpcGreeting('npc_armory', {
                            defeatedBosses,
                            isPartyPromoted,
                            victoryCrowned,
                          })?.[0]}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  aria-label={`Current Gold: ${formatGoldAmount(gold)}`}
                  className="pixel-gold-pill text-xs sm:text-[13px]">
                  <PixelCoinIcon size={13} />
                  <span>{formatGoldAmount(gold)}</span>
                </span>
              </div>

              {(() => {
                const hasSupplies =
                  activeShop.shopId === 'pirate_cove_market' ||
                  activeShop.shopId === 'skycrest_market';
                return (
                  <div
                    className={`grid gap-1 ${
                      hasSupplies ? 'grid-cols-3' : 'grid-cols-2'
                    }`}>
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
                    {hasSupplies && (
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setArmoryTab('supplies');
                        }}
                        className={`min-h-[30px] text-[11px] ${
                          armoryTab === 'supplies'
                            ? 'pixel-btn-primary'
                            : 'pixel-btn-secondary'
                        }`}>
                        Supplies
                      </button>
                    )}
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
                      Sell ({stashedGearList.reduce((s, g) => s + (gearStash[g.id] ?? 0), 0)})
                    </button>
                  </div>
                );
              })()}

              {armoryTab === 'supplies' ? (
                <div className="flex flex-col gap-1.5 max-h-[42vh] overflow-y-auto pr-0.5">
                  {APOTHECARY_ITEMS.filter((it) =>
                    it.shops?.includes(activeShop.shopId),
                  ).map((item) => {
                    const ownedCount = inventory[item.id] ?? 0;
                    const canAfford = gold >= item.cost;
                    return (
                      <button
                        key={`mkt-${item.id}`}
                        type="button"
                        onClick={() =>
                          handleBuyConsumable(item.id, item.cost, item.name, 1)
                        }
                        className={`group pixel-subpanel hover:bg-[#1c3fa8]/80 hover:border-white px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition-colors ${
                          !canAfford ? 'opacity-75' : ''
                        }`}>
                        <div className="min-w-0 leading-tight flex flex-col gap-0.5">
                          <div className="text-xs font-bold text-white">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-blue-100/90 whitespace-normal break-words">
                            {item.description}
                          </div>
                          <div className="text-[10px] font-bold text-sky-200 tabular-nums leading-none">
                            Owned: {ownedCount}
                          </div>
                        </div>
                        <span
                          className={`pixel-price-tag px-2.5 py-1 text-xs ${
                            canAfford
                              ? 'pixel-btn-primary text-[#fef08a]'
                              : 'pixel-btn-secondary text-red-200'
                          }`}>
                          {formatGoldAmount(item.cost)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : armoryTab === 'buy' ? (
                <>
                  <div className="grid grid-cols-4 gap-1">
                    {party.map((h, i) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          playTick();
                          setShopHeroIdx(i);
                        }}
                        className={`min-h-[32px] px-1.5 py-0.5 text-[11px] flex items-center justify-center gap-1 min-w-0 ${
                          shopHeroIdx === i
                            ? 'pixel-btn-primary'
                            : 'pixel-btn-secondary'
                        }`}>
                        <span className="max-[400px]:hidden shrink-0">
                          <PixelHeroPortrait
                            classId={h.classId}
                            skinColor={h.skinColor}
                            tunicColor={h.tunicColor}
                            pantsColor={h.pantsColor}
                            weaponId={h.weaponId}
                            armorId={h.armorId}
                            promoted={Boolean(h.promoted)}
                            size={16}
                          />
                        </span>
                        <span className="truncate">{h.name}</span>
                      </button>
                    ))}
                  </div>

                  {/* Compact Shop Category Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    {GEAR_FILTER_PILLS.map((fp) => {
                      const active = shopCategoryFilter === fp.id;
                      return (
                        <button
                          key={`shop-f-${fp.id}`}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playTick();
                            setShopCategoryFilter(fp.id);
                          }}
                          className={`min-h-[24px] px-2 py-0.5 rounded-[3px] text-[9.5px] font-bold leading-none ${
                            active
                              ? 'pixel-btn-primary text-[#fde047]'
                              : 'pixel-btn-secondary'
                          }`}>
                          {fp.label}
                        </button>
                      );
                    })}
                  </div>

                  {shopCategoryFilter === 'consumable' ? (
                    <div className="flex flex-col gap-1.5 max-h-[42vh] overflow-y-auto pr-0.5">
                      {APOTHECARY_ITEMS.filter((it) =>
                        it.shops?.includes(activeShop.shopId),
                      ).length > 0 ? (
                        APOTHECARY_ITEMS.filter((it) =>
                          it.shops?.includes(activeShop.shopId),
                        ).map((item) => {
                          const ownedCount = inventory[item.id] ?? 0;
                          const canAfford = gold >= item.cost;
                          return (
                            <button
                              key={`sf-it-${item.id}`}
                              type="button"
                              onClick={() =>
                                handleBuyConsumable(item.id, item.cost, item.name, 1)
                              }
                              className={`pixel-subpanel hover:bg-[#1c3fa8]/80 px-2.5 py-1.5 text-left flex items-center justify-between gap-2 ${
                                !canAfford ? 'opacity-75' : ''
                              }`}>
                              <div className="min-w-0 leading-tight">
                                <div className="text-xs font-bold text-white">
                                  {item.name}
                                </div>
                                <div className="text-[10px] text-blue-100/90">
                                  {item.description} · Owned: {ownedCount}
                                </div>
                              </div>
                              <span
                                className={`pixel-price-tag px-2.5 py-1 text-xs ${
                                  canAfford
                                    ? 'pixel-btn-primary text-[#fef08a]'
                                    : 'pixel-btn-secondary text-red-200'
                                }`}>
                                {formatGoldAmount(item.cost)}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="pixel-subpanel p-3 text-center text-[11px] text-sky-200">
                          Visit the Apothecary (Herbalist Fern NE or Alchemist Vael in Ashenwatch) for Potions, Elixirs &amp; Ember Flasks!
                        </div>
                      )}
                    </div>
                  ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[46vh] overflow-y-auto pr-0.5">
                    {ARMORY_GEAR.filter(
                      (g) =>
                        (!g.shops || g.shops.includes(activeShop.shopId)) &&
                        (shopCategoryFilter === 'all' ||
                          g.slot === shopCategoryFilter),
                    ).map((gear) => {
                      const hero = party[shopHeroIdx];
                      const alderbrookLocked =
                        activeShop.shopId === 'alderbrook_armory' &&
                        Boolean(gear.alderbrookUnlockShrines) &&
                        regionalBossesCleared <
                          (gear.alderbrookUnlockShrines ?? 0);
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
                      const bestUpgrade = findBestUpgradeHero(party, gear);
                      const bestIsSelected =
                        bestUpgrade?.heroIdx === shopHeroIdx;
                      const canAffordGear = gold >= gear.cost;

                      return (
                        <button
                          key={gear.id}
                          type="button"
                          disabled={alderbrookLocked}
                          onClick={() => {
                            if (alderbrookLocked) {
                              gameAudio.playErrorBuzz();
                              showToast(
                                `${gear.name} unlocks in Alderbrook after clearing Shrine ${gear.alderbrookUnlockShrines} (or visit frontier towns)!`,
                              );
                              return;
                            }
                            handleBuyGear(gear);
                          }}
                          className={`group rounded-[4px] p-2.5 sm:p-2 text-left border transition-colors flex flex-col justify-between gap-1.5 ${
                            alderbrookLocked
                              ? 'bg-[#0c1638]/80 border-sky-300/35 opacity-70 cursor-not-allowed'
                              : equipped
                                ? 'bg-[#19428a] border-white'
                                : 'bg-[#08154d]/90 hover:bg-[#1b3ca1] border-white/55 hover:border-white'
                          }`}>
                          <div>
                            <div className="flex justify-between items-start gap-2 leading-tight">
                              <span className="flex items-start gap-1 text-xs font-bold text-white min-w-0">
                                {!alderbrookLocked && (
                                  <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex shrink-0 mt-0.5">
                                    <PixelHandCursor size={11} />
                                  </span>
                                )}
                                <span className="whitespace-normal break-words">
                                  {gear.name}{' '}
                                  <span className="text-[9.5px] uppercase text-sky-200/95 tracking-wide">
                                    {gear.slot.slice(0, 3)}
                                  </span>
                                </span>
                              </span>
                              {alderbrookLocked ? (
                                <span className="pixel-price-tag text-[10.5px] bg-[#0b1845] border border-sky-300/60 text-sky-200">
                                  Shrine {gear.alderbrookUnlockShrines}
                                </span>
                              ) : equipped ? (
                                <span className="pixel-price-tag text-[10.5px] bg-[#0f3829] border border-emerald-300 text-emerald-200">
                                  Equipped
                                </span>
                              ) : (
                                <span
                                  className={`pixel-price-tag text-xs border ${
                                    canAffordGear
                                      ? 'bg-[#050d30] border-[#fde047]/85 text-[#fef08a]'
                                      : 'bg-[#290d1a] border-red-300/75 text-red-200'
                                  }`}>
                                  {formatGoldAmount(gear.cost)}
                                </span>
                              )}
                            </div>
                            {alderbrookLocked && (
                              <div className="mt-0.5 text-[9px] text-sky-200/90 leading-tight">
                                Stocked after clearing {gear.alderbrookUnlockShrines} Regional Shrine
                                {gear.alderbrookUnlockShrines === 1 ? '' : 's'} (or visit frontier shops).
                              </div>
                            )}
                            {!alderbrookLocked && !equipped && diffs.length > 0 && (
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
                          </div>

                          {/* Automatic Best-Upgrade Party Member Mini-Portrait + Pixel Badge */}
                          {!alderbrookLocked && bestUpgrade && (
                            <div
                              className={`mt-0.5 pt-1 border-t flex items-center justify-between gap-1.5 ${
                                bestIsSelected
                                  ? 'border-[#fde047]/45'
                                  : 'border-white/20'
                              }`}>
                              <span className="flex items-center gap-1.5 min-w-0">
                                <PixelHeroPortrait
                                  classId={bestUpgrade.hero.classId}
                                  skinColor={bestUpgrade.hero.skinColor}
                                  tunicColor={bestUpgrade.hero.tunicColor}
                                  pantsColor={bestUpgrade.hero.pantsColor}
                                  weaponId={bestUpgrade.hero.weaponId}
                                  armorId={bestUpgrade.hero.armorId}
                                  promoted={Boolean(bestUpgrade.hero.promoted)}
                                  size={18}
                                />
                                <span
                                  className={`inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0 border text-[9px] font-bold leading-tight shrink-0 shadow-[1px_1px_0_#050922] ${
                                    bestIsSelected
                                      ? 'bg-[#10382a] border-[#fde047] text-[#fde047]'
                                      : 'bg-[#0b234d] border-emerald-300/80 text-emerald-200'
                                  }`}>
                                  <PixelUpgradeBadgeIcon size={9} />
                                  <span>BEST +{bestUpgrade.netGain}</span>
                                </span>
                                <span className="text-[9px] font-bold text-blue-100 truncate">
                                  {bestUpgrade.hero.name}
                                </span>
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[42vh] overflow-y-auto">
                  <div className="flex flex-wrap items-center gap-1">
                    {GEAR_FILTER_PILLS.filter((f) => f.id !== 'consumable').map(
                      (fp) => {
                        const active = shopCategoryFilter === fp.id;
                        return (
                          <button
                            key={`sell-f-${fp.id}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              playTick();
                              setShopCategoryFilter(fp.id);
                            }}
                            className={`min-h-[24px] px-2 py-0.5 rounded-[3px] text-[9.5px] font-bold leading-none ${
                              active
                                ? 'pixel-btn-primary text-[#fde047]'
                                : 'pixel-btn-secondary'
                            }`}>
                            {fp.label}
                          </button>
                        );
                      },
                    )}
                  </div>
                  {stashedGearList.filter(
                    (g) =>
                      shopCategoryFilter === 'all' ||
                      shopCategoryFilter === 'consumable' ||
                      g.slot === shopCategoryFilter,
                  ).length === 0 ? (
                    <div className="pixel-subpanel p-3 text-center text-[11px] text-slate-400">
                      {stashedGearList.length === 0
                        ? 'Stash is empty. Spare & chest gear appears here.'
                        : 'No items match this category.'}
                    </div>
                  ) : (
                    stashedGearList
                      .filter(
                        (g) =>
                          shopCategoryFilter === 'all' ||
                          shopCategoryFilter === 'consumable' ||
                          g.slot === shopCategoryFilter,
                      )
                      .map((gear) => {
                        const sellPrice = Math.max(
                          10,
                          Math.round(gear.cost * 0.5),
                        );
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
                              className="shrink-0 px-3 py-1 pixel-btn-primary pixel-gold-num text-xs text-[#fef08a]">
                              Sell +{formatGoldAmount(sellPrice)}
                            </button>
                          </div>
                        );
                      })
                  )}
                </div>
              )}

              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playCrispClick();
                  clearAllGameplayInputs(240);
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
                  ? endgameProg.citadelCleared
                    ? 'Crowned champions of Alderbrook! Your promoted guild has conquered the Dark Citadel — take the Guild Airship across the Outer Ocean and hidden shrines to challenge any remaining Secret Bosses!'
                    : 'Your heroes bear the crowns and mantles of promoted legends! Board the Guild Airship outside Alderbrook North Gate to soar over the mountains into the Dark Citadel and hidden shrines!'
                  : canPromote
                    ? 'All three regional Shrine Bosses have fallen! Perform the Rite of Promotion to permanently elevate your party’s classes, sprites, and stats—and unlock the Guild Airship to reach the mountain-ringed Dark Citadel!'
                    : `Defeat all three regional Dungeon Bosses to unlock Class Promotion and the Guild Airship (${regionalBossesCleared}/3 cleared). Remaining: ${endgameProg.remainingShrines.map((s) => `${s.name} (${s.bossName})`).join(', ')}.`}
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
                  autoFocus={regionalBossesCleared < 3 || isPartyPromoted}
                  onClick={() => {
                    gameAudio.playMenuNav();
                    clearAllGameplayInputs(240);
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
      {/* POST-GAME GUILD BOSS RUSH ARENA MODAL                                */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'GUILD_ARENA' &&
        bossRushRun &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={36}>
            <div
              className={`${
                bossRushRun.phase === 'defeat'
                  ? 'pixel-panel-danger'
                  : 'pixel-panel'
              } w-full max-w-lg max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 sm:p-4 flex flex-col gap-2.5 font-pixel-ui`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/30 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy size={18} className="text-[#fde047] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] truncate">
                      {bossRushRun.phase === 'victory'
                        ? 'ARENA CONQUERED!'
                        : bossRushRun.phase === 'defeat'
                          ? 'ARENA DEFEAT'
                          : bossRushRun.phase === 'intermission'
                            ? `STAGE ${bossRushRun.stageIndex}/${bossRushRun.totalStages} CLEARED!`
                            : 'GUILD BOSS RUSH ARENA'}
                    </h2>
                    <div className="text-[10px] text-sky-200">
                      Alderbrook Championship Wing · {BOSS_RUSH_MAX_ITEMS} Consumables / Run
                    </div>
                  </div>
                </div>
                {bossRushRecord.titleUnlocked && (
                  <span className="pixel-badge bg-amber-950 border-[#fde047] text-[#fde047] text-[9px] font-bold shrink-0">
                    ★ {bossRushRecord.titleUnlocked}
                  </span>
                )}
              </div>

              {bossRushRun.phase === 'intro' && (
                <>
                  <p className="pixel-subpanel px-2.5 py-2 text-[11px] text-blue-50 leading-snug">
                    Face empowered versions of all 3 Shrine Bosses and both Secret Bosses back-to-back with a strict{' '}
                    <span className="text-[#fde047] font-bold">
                      {BOSS_RUSH_MAX_ITEMS}-consumable limit
                    </span>
                    . Your party rallies (+35% HP / +30% MP) between rounds, and spent supplies are restored after the run. Clear all 5 rounds to earn the{' '}
                    <span className="text-[#fde047] font-bold">
                      {BOSS_RUSH_TITLE}
                    </span>{' '}
                    Guild Title!
                  </p>

                  {/* Best Records Strip */}
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                    <div className="pixel-subpanel px-2 py-1">
                      <div className="text-blue-200 uppercase text-[8.5px]">Best Time</div>
                      <div className="font-bold text-[#fde047] tabular-nums">
                        {bossRushRecord.bestTimeSec !== null
                          ? formatPlaytime(bossRushRecord.bestTimeSec)
                          : '--:--'}
                      </div>
                    </div>
                    <div className="pixel-subpanel px-2 py-1">
                      <div className="text-blue-200 uppercase text-[8.5px]">Fewest Turns</div>
                      <div className="font-bold text-emerald-300 tabular-nums">
                        {bossRushRecord.bestTurns !== null
                          ? `${bossRushRecord.bestTurns} T`
                          : '--'}
                      </div>
                    </div>
                    <div className="pixel-subpanel px-2 py-1">
                      <div className="text-blue-200 uppercase text-[8.5px]">Best Valor</div>
                      <div className="font-bold text-sky-200 tabular-nums">
                        {bossRushRecord.bestValor > 0
                          ? bossRushRecord.bestValor
                          : '--'}
                      </div>
                    </div>
                  </div>

                  {/* 5-Stage Gauntlet Preview */}
                  <div className="flex flex-col gap-1 max-h-[30vh] overflow-y-auto pr-0.5 pixel-scroll">
                    {BOSS_RUSH_STAGES.map((st) => (
                      <div
                        key={st.id}
                        className="rounded-[4px] bg-[#07113d]/85 border border-white/35 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px]">
                        <div className="min-w-0 leading-tight">
                          <span className="text-[#fde047] font-bold mr-1.5">
                            #{st.stage}
                          </span>
                          <span className="font-bold text-white">{st.name}</span>
                          <div className="text-[9px] text-sky-200">{st.subtitle}</div>
                        </div>
                        <span className="text-[9.5px] font-bold text-emerald-300 shrink-0 tabular-nums">
                          +{st.scoreBonus} VP
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      autoFocus
                      onClick={handleStartBossRush}
                      className={`min-h-[38px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                      <PixelHandCursor size={13} />
                      <span>Enter Gauntlet</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseBossRushArena}
                      className={`min-h-[38px] text-xs ${THEME.ctaSecondary}`}>
                      Leave Arena
                    </button>
                  </div>
                </>
              )}

              {bossRushRun.phase === 'intermission' && (
                <>
                  <div className="pixel-subpanel px-3 py-2 flex flex-col gap-1 text-[11px]">
                    <div className="text-emerald-300 font-bold">
                      {bossRushRun.lastRoundBreather}
                    </div>
                    <div className="flex flex-wrap gap-3 text-sky-100 tabular-nums text-[10.5px]">
                      <span>Time: {formatPlaytime(bossRushRun.elapsedSec)}</span>
                      <span>Turns: {bossRushRun.turnsTaken}</span>
                      <span>Items: {bossRushRun.itemsUsed}/{bossRushRun.maxItems}</span>
                      <span className="text-[#fde047]">Valor: +{bossRushRun.valorEarned}</span>
                    </div>
                  </div>
                  {BOSS_RUSH_STAGES[bossRushRun.stageIndex] && (
                    <div className="rounded-[4px] bg-[#2a0e29]/85 border border-fuchsia-300/80 px-3 py-2 text-xs">
                      <div className="text-[9.5px] text-fuchsia-200 uppercase font-bold">
                        Next Challenger · Round {bossRushRun.stageIndex + 1}/{bossRushRun.totalStages}
                      </div>
                      <div className="text-[#fde047] font-bold">
                        {BOSS_RUSH_STAGES[bossRushRun.stageIndex].name}
                      </div>
                      <div className="text-[10px] text-blue-100">
                        {BOSS_RUSH_STAGES[bossRushRun.stageIndex].subtitle}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      autoFocus
                      onClick={handleNextBossRushStage}
                      className={`min-h-[38px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                      <PixelHandCursor size={13} />
                      <span>Next Boss</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseBossRushArena}
                      className={`min-h-[38px] text-xs ${THEME.ctaSecondary}`}>
                      Retire Run
                    </button>
                  </div>
                </>
              )}

              {bossRushRun.phase === 'victory' && (
                <>
                  <p className="pixel-subpanel px-3 py-2 text-xs text-blue-50 text-center leading-snug">
                    All 5 empowered guardians have fallen back-to-back! You have unlocked the permanent Guild Title{' '}
                    <span className="text-[#fde047] font-bold">
                      ★ {BOSS_RUSH_TITLE}
                    </span>{' '}
                    and saved your records!
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                    <div className="pixel-subpanel px-2 py-1.5">
                      <div className="text-[8.5px] text-blue-200 uppercase">Clear Time</div>
                      <div className="font-bold text-[#fde047] tabular-nums">
                        {formatPlaytime(bossRushRun.elapsedSec)}
                      </div>
                    </div>
                    <div className="pixel-subpanel px-2 py-1.5">
                      <div className="text-[8.5px] text-blue-200 uppercase">Total Turns</div>
                      <div className="font-bold text-emerald-300 tabular-nums">
                        {bossRushRun.turnsTaken} T
                      </div>
                    </div>
                    <div className="pixel-subpanel px-2 py-1.5">
                      <div className="text-[8.5px] text-blue-200 uppercase">Valor Earned</div>
                      <div className="font-bold text-sky-200 tabular-nums">
                        +{bossRushRun.valorEarned}
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] text-emerald-200 text-center">
                    All pre-Arena supplies &amp; HP/MP restored · Total Clears: {bossRushRecord.clearsCount}
                  </div>
                  <button
                    type="button"
                    autoFocus
                    onClick={handleCloseBossRushArena}
                    className={`w-full min-h-[38px] text-xs ${THEME.ctaPrimary}`}>
                    Return to Alderbrook
                  </button>
                </>
              )}

              {bossRushRun.phase === 'defeat' && (
                <>
                  <p className="pixel-subpanel px-3 py-2 text-xs text-red-100 text-center leading-snug">
                    Your party fell on Round {bossRushRun.stageIndex + 1}/{bossRushRun.totalStages}. All pre-Arena HP, MP, gold, and consumables have been safely restored!
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      autoFocus
                      onClick={handleStartBossRush}
                      className={`min-h-[38px] text-xs ${THEME.ctaPrimary}`}>
                      Retry Gauntlet
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseBossRushArena}
                      className={`min-h-[38px] text-xs ${THEME.ctaSecondary}`}>
                      Return to Town
                    </button>
                  </div>
                </>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* TIERED & REPEATABLE GUILD BOUNTY BOARD MODAL                         */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        mode === 'BOUNTY_BOARD' &&
        !isGameMenuOpen &&
        (() => {
          const oneTimeBounties = GUILD_BOUNTIES.filter((b) => !b.repeatable);
          const eliteClaims = getTotalRepeatableBountyCompletions(bountyProgress);
          const tabs: Array<{id: BountyTier; label: string}> = [
            {id: 1, label: 'Tier I'},
            {id: 2, label: 'Tier II'},
            {id: 'elite', label: 'Elite Hunts'},
          ];
          const tabBounties = GUILD_BOUNTIES.filter(
            (b) => b.tier === bountyBoardTab,
          );
          return (
            <MenuOverlay tone="neutral" zIndex={35}>
              <div className="pixel-panel w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 flex flex-col gap-2 font-pixel-ui">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047]">
                    GUILD BOUNTY BOARD
                  </h2>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="pixel-gold-pill text-[11px]">
                      <PixelCoinIcon size={11} />
                      <span>{formatGoldAmount(gold)}</span>
                    </span>
                    <span className="pixel-badge bg-[#261f0e] border-[#f5c451] text-[#fde047] text-[10px] whitespace-nowrap shrink-0">
                      {bountyProgress.claimedIds.length}/{oneTimeBounties.length}
                      {eliteClaims > 0 ? ` · +${eliteClaims} Elite` : ' Done'}
                    </span>
                  </div>
                </div>

                {/* Tier I · Tier II · Repeatable Elite Hunts Tabs */}
                <div className="grid grid-cols-3 gap-1">
                  {tabs.map((tab) => {
                    const active = bountyBoardTab === tab.id;
                    const tabReadyCount = GUILD_BOUNTIES.filter(
                      (b) =>
                        b.tier === tab.id &&
                        isBountyReadyToClaim(
                          b,
                          bountyProgress,
                          defeatedBosses,
                          regionalBossesCleared,
                        ),
                    ).length;
                    return (
                      <button
                        key={`btab-${tab.id}`}
                        type="button"
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setBountyBoardTab(tab.id);
                        }}
                        className={`min-h-[30px] px-1.5 py-0.5 text-[10px] sm:text-[11px] flex items-center justify-center gap-1 ${
                          active
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        <span>{tab.label}</span>
                        {tabReadyCount > 0 && (
                          <span className="rounded-[2px] bg-[#fde047] text-[#07113d] px-1 py-0 text-[8.5px] font-bold leading-tight [text-shadow:none]">
                            {tabReadyCount}!
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-1.5 max-h-[48vh] overflow-y-auto pr-0.5 pixel-scroll">
                  {tabBounties.map((b) => {
                    const unlocked = isBountyUnlocked(b, regionalBossesCleared);
                    const progress = Math.min(b.goal, getBountyCount(b));
                    const claimed =
                      !b.repeatable && bountyProgress.claimedIds.includes(b.id);
                    const repeatCount = b.repeatable
                      ? (bountyProgress.repeatableCompletions?.[b.id] ?? 0)
                      : 0;
                    const ready = unlocked && !claimed && progress >= b.goal;
                    const isPinned =
                      unlocked && !claimed && pinnedBountyId === b.id;
                    return (
                      <div
                        key={b.id}
                        className={`rounded-[4px] px-2.5 py-2 border flex items-center justify-between gap-2 ${
                          !unlocked
                            ? 'bg-[#091233]/75 border-sky-300/30 opacity-75'
                            : claimed
                              ? 'bg-[#112a26] border-emerald-500/60 opacity-80'
                              : ready
                                ? 'bg-[#2a2714] border-[#fde047]'
                                : isPinned
                                  ? 'bg-[#13296e] border-[#fde047]/85'
                                  : 'bg-[#08154d]/85 border-white/45'
                        }`}>
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-bold text-[#fde047] flex items-center gap-1.5 flex-wrap">
                            <span>{b.title}</span>
                            {unlocked && (
                              <span className="text-[10px] text-blue-100 tabular-nums">
                                ({progress}/{b.goal})
                              </span>
                            )}
                            {b.repeatable && (
                              <span className="rounded-[2px] bg-fuchsia-950 border border-fuchsia-300/80 px-1 py-0 text-[8px] font-bold text-fuchsia-200 uppercase leading-tight">
                                {repeatCount > 0
                                  ? `REPEAT ×${repeatCount}`
                                  : 'REPEATABLE'}
                              </span>
                            )}
                            {isPinned && (
                              <span className="rounded-[2px] bg-[#244ec4] border border-[#fde047] px-1 py-0 text-[8px] font-bold text-[#fde047] uppercase leading-tight">
                                PINNED
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-blue-100/90 mt-0.5">
                            {unlocked
                              ? b.description
                              : `Unlocks after clearing ${b.minShrinesCleared} Regional Shrine${b.minShrinesCleared === 1 ? '' : 's'} (${regionalBossesCleared}/${b.minShrinesCleared}).`}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-300 mt-0.5 tracking-[0.03em] tabular-nums">
                            {b.rewardSummary}
                          </div>
                        </div>
                        <div className="shrink-0 flex flex-col items-end gap-1">
                          {!unlocked ? (
                            <span className="pixel-badge bg-[#0b1845] border-sky-300/55 text-sky-200 text-[9px]">
                              Shrine {b.minShrinesCleared}
                            </span>
                          ) : claimed ? (
                            <span className="pixel-badge bg-emerald-950 border-emerald-400 text-emerald-200 text-[10px]">
                              Done
                            </span>
                          ) : (
                            <>
                              {ready && (
                                <button
                                  type="button"
                                  onClick={() => handleClaimBounty(b)}
                                  className={`px-2.5 py-1 text-[11px] ${THEME.ctaPrimary}`}>
                                  Claim
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  gameAudio.playMenuNav();
                                  if (isPinned) {
                                    setPinnedBountyId(null);
                                  } else {
                                    setPinnedBountyId(b.id);
                                    setShowBountyTracker(true);
                                  }
                                }}
                                className={`px-2 py-0.5 text-[10px] leading-tight ${
                                  isPinned
                                    ? 'pixel-btn-primary text-[#fde047]'
                                    : 'pixel-btn-secondary'
                                }`}>
                                {isPinned ? 'Unpin' : 'Pin'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    gameAudio.playCrispClick();
                    clearAllGameplayInputs(240);
                    setMode('EXPLORE');
                  }}
                  className={`w-full min-h-[36px] text-xs ${THEME.ctaSecondary}`}>
                  {showTouchControls ? 'Close' : 'Close [Esc]'}
                </button>
              </div>
            </MenuOverlay>
          );
        })()}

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
                <span
                  aria-label={`Current Gold: ${formatGoldAmount(gold)}`}
                  className="pixel-gold-pill text-xs sm:text-[13px]">
                  <PixelCoinIcon size={13} />
                  <span>{formatGoldAmount(gold)}</span>
                </span>
              </div>

              {/* Quantity Toggle Bar (x1 / x5 for Potions & MP Restoratives) */}
              <div className="pixel-subpanel px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-sky-100 leading-tight">
                  Potions &amp; MP Qty
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {([1, 5] as const).map((q) => {
                    const active = apothecaryQty === q;
                    return (
                      <button
                        key={`qty-${q}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          gameAudio.playMenuNav();
                          setApothecaryQty(q);
                        }}
                        className={`min-h-[26px] px-2.5 py-0.5 text-[11px] leading-none flex items-center gap-1 ${
                          active
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        {active && <PixelHandCursor size={10} />}
                        <span>x{q}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {APOTHECARY_ITEMS.filter(
                  (it) => !it.shops || it.shops.includes(activeShop.shopId),
                ).map((item) => {
                  const isBulkEligible =
                    item.kind === 'heal_hp' || item.kind === 'heal_mp';
                  const buyQty = isBulkEligible ? apothecaryQty : 1;
                  const totalCost = item.cost * buyQty;
                  const ownedCount = inventory[item.id] ?? 0;
                  const canAfford = gold >= totalCost;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        handleBuyConsumable(
                          item.id,
                          item.cost,
                          item.name,
                          buyQty,
                        )
                      }
                      className={`group pixel-subpanel hover:bg-[#1c3fa8]/80 hover:border-white px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition-colors ${
                        !canAfford ? 'opacity-75' : ''
                      }`}>
                      <div className="min-w-0 leading-tight flex flex-col gap-0.5">
                        <div className="text-xs font-bold text-white flex items-center gap-1 flex-wrap">
                          <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex">
                            <PixelHandCursor size={11} />
                          </span>
                          <span>{item.name}</span>
                          {isBulkEligible && buyQty > 1 && (
                            <span className="rounded-[2px] bg-[#244ec4] border border-[#fde047]/80 px-1 py-0 text-[9px] font-bold text-[#fde047]">
                              x{buyQty}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-blue-100/90 whitespace-normal break-words">
                          {item.description}
                        </div>
                        <div className="text-[10px] font-bold text-sky-200 tabular-nums leading-none">
                          Owned: {ownedCount}
                        </div>
                      </div>
                      <span
                        className={`pixel-price-tag px-2.5 py-1 text-xs ${
                          canAfford
                            ? 'pixel-btn-primary text-[#fef08a]'
                            : 'pixel-btn-secondary text-red-200'
                        }`}>
                        {buyQty > 1
                          ? `x${buyQty} · ${formatGoldAmount(totalCost)}`
                          : formatGoldAmount(totalCost)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playCrispClick();
                  clearAllGameplayInputs(240);
                  setMode('EXPLORE');
                }}
                className={`w-full min-h-[36px] text-xs ${THEME.ctaSecondary}`}>
                {showTouchControls ? 'Close' : 'Close [Esc]'}
              </button>
            </div>
          </MenuOverlay>
        )}

      {/* ==================================================================== */}
      {/* HIGH-CONTRAST GUILD LEDGER (Desktop Two-Column & Mobile Stacked)     */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        isPartyMenuOpen &&
        inspectedHero &&
        inspectedStats &&
        !isGameMenuOpen &&
        (() => {
          const oneTimeBounties = GUILD_BOUNTIES.filter((b) => !b.repeatable);
          const eliteCompletions =
            getTotalRepeatableBountyCompletions(bountyProgress);
          const totalPartyHp = party.reduce((sum, h) => sum + Math.max(0, h.hp), 0);
          const totalPartyMaxHp = party.reduce(
            (sum, h) => sum + Math.max(1, h.maxHp),
            0,
          );
          const partyHpPct = Math.round(
            (totalPartyHp / Math.max(1, totalPartyMaxHp)) * 100,
          );
          const partyNeedsHeal = party.some((h) => h.hp < h.maxHp);
          const totalStashCount = stashedGearList.reduce(
            (s, g) => s + (gearStash[g.id] ?? 0),
            0,
          );
          const heroSkills = HERO_CLASSES[inspectedHero.classId].skills;
          const xpPct = Math.round(
            (inspectedHero.xp / Math.max(1, inspectedHero.xpToNext)) * 100,
          );

          const gearSlotRows: Array<{
            slot: 'weapon' | 'armor' | 'accessory';
            label: string;
            badgeCls: string;
            icon: React.ReactNode;
            gear: GearDef | null;
            fallback: string;
          }> = [
            {
              slot: 'weapon',
              label: 'WPN',
              badgeCls: 'bg-[#5c1624] border-[#ff9b9b] text-[#ffe2e2]',
              icon: <PixelWeaponSlotIcon size={13} />,
              gear: inspectedStats.weapon,
              fallback: 'Starter Weapon',
            },
            {
              slot: 'armor',
              label: 'ARM',
              badgeCls: 'bg-[#103461] border-[#7dd3fc] text-[#e0f5ff]',
              icon: <PixelArmorSlotIcon size={13} />,
              gear: inspectedStats.armor,
              fallback: 'Cloth Tunic',
            },
            {
              slot: 'accessory',
              label: 'RLC',
              badgeCls: 'bg-[#0f3d2b] border-[#6ee7b7] text-[#dcffef]',
              icon: <PixelRelicSlotIcon size={13} />,
              gear: inspectedStats.accessory,
              fallback: 'Empty Relic',
            },
          ];

          const formatGearTag = (g: GearDef): string => {
            const parts: string[] = [];
            if (g.atkBonus) parts.push(`+${g.atkBonus} ATK`);
            if (g.defBonus) parts.push(`+${g.defBonus} DEF`);
            if (g.magBonus) parts.push(`+${g.magBonus} MAG`);
            if (g.spdBonus) parts.push(`+${g.spdBonus} SPD`);
            if (g.hpBonus) parts.push(`+${g.hpBonus} HP`);
            if (g.mpBonus) parts.push(`+${g.mpBonus} MP`);
            return parts.slice(0, 2).join(' · ');
          };

          const statTiles = [
            {
              label: 'ATK',
              val: inspectedStats.atk,
              bonus: inspectedStats.gearAtk,
              borderCls: 'border-[#ff7b89]',
              labelCls: 'text-[#ffb3ba]',
              glowCls: 'bg-[#36101f]/70',
            },
            {
              label: 'DEF',
              val: inspectedStats.def,
              bonus: inspectedStats.gearDef,
              borderCls: 'border-[#5cc8ff]',
              labelCls: 'text-[#bae6fd]',
              glowCls: 'bg-[#0d274f]/70',
            },
            {
              label: 'MAG',
              val: inspectedStats.mag,
              bonus: inspectedStats.gearMag,
              borderCls: 'border-[#d69eff]',
              labelCls: 'text-[#f0d4ff]',
              glowCls: 'bg-[#26124d]/70',
            },
            {
              label: 'SPD',
              val: inspectedStats.spd,
              bonus: inspectedStats.gearSpd,
              borderCls: 'border-[#fde047]',
              labelCls: 'text-[#fef08a]',
              glowCls: 'bg-[#36280d]/70',
            },
          ];

          return (
            <MenuOverlay tone="neutral" zIndex={38} layout="fill">
              <div className="min-h-full w-full flex flex-col items-center justify-center px-2 sm:px-4 pt-[calc(50px+env(safe-area-inset-top,0px))] pb-[calc(12px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pt-[calc(8px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pb-[calc(8px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))]">
                <div className="pixel-panel pixel-scroll w-full max-w-4xl max-h-[calc(100dvh-62px)] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] overflow-y-auto p-2.5 sm:p-3.5 [@media(max-height:450px)]:p-2 flex flex-col gap-2.5 font-pixel-ui">
                  {/* High-Contrast Guild Ledger Header + Gold Pill + Hotkey Tabs + Close */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#fde047]/45 pb-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <PixelGuildCrest size={22} />
                      <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] leading-none">
                        GUILD LEDGER
                      </h2>
                      <span className="pixel-gold-pill text-xs">
                        <PixelCoinIcon size={12} />
                        <span>{formatGoldAmount(gold)}</span>
                      </span>
                      {wellRestedBattles > 0 && (
                        <span
                          title={`Well Rested: +10% XP & +10% ATK/DEF for next ${wellRestedBattles} battle${wellRestedBattles === 1 ? '' : 's'}`}
                          className="pixel-badge bg-emerald-950/95 border-emerald-300 text-emerald-200 text-[9.5px] font-bold tabular-nums">
                          RESTED · {wellRestedBattles}
                        </span>
                      )}
                      {bossRushRecord.titleUnlocked && (
                        <span
                          title={`Guild Arena Title · Clears: ${bossRushRecord.clearsCount} · Best: ${bossRushRecord.bestTimeSec !== null ? formatPlaytime(bossRushRecord.bestTimeSec) : '--'} / ${bossRushRecord.bestTurns ?? '--'} T / ${bossRushRecord.bestValor} VP`}
                          className="pixel-badge bg-amber-950/95 border-[#fde047] text-[#fde047] text-[9.5px] font-bold">
                          ★ {bossRushRecord.titleUnlocked}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          playTick();
                          setPartyModalTab('character');
                        }}
                        className={`min-h-[30px] px-2.5 py-0.5 text-[10.5px] sm:text-[11px] font-bold ${
                          partyModalTab === 'character'
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary text-white'
                        }`}>
                        {showTouchControls ? 'Heroes' : '[C] Heroes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTick();
                          setPartyModalTab('quests');
                        }}
                        className={`min-h-[28px] px-2 py-0.5 text-[10px] sm:text-[11px] ${
                          partyModalTab === 'quests'
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        {showTouchControls ? 'Quests' : '[Q] Quests'} (
                        {
                          SIDE_QUESTS.filter(
                            (q) => (sideQuests[q.id] ?? 0) >= 3,
                          ).length
                        }
                        /{SIDE_QUESTS.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTick();
                          setPartyModalTab('lore');
                        }}
                        className={`min-h-[28px] px-2 py-0.5 text-[10px] sm:text-[11px] ${
                          partyModalTab === 'lore'
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        {showTouchControls ? 'Lore' : '[L] Lore'} (
                        {inspectedMonoliths.length + discoveredCombos.length}/
                        {5 + COMBAT_COMBOS.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTick();
                          setPartyModalTab('bestiary');
                        }}
                        className={`min-h-[28px] px-2 py-0.5 text-[10px] sm:text-[11px] ${
                          partyModalTab === 'bestiary'
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary'
                        }`}>
                        {showTouchControls ? 'Bestiary' : '[B] Bestiary'} (
                        {Object.keys(bestiary).length}/
                        {Object.keys(ENEMY_TEMPLATES).length})
                      </button>
                      <button
                        type="button"
                        autoFocus
                        onClick={() => {
                          gameAudio.playCrispClick();
                          clearAllGameplayInputs(240);
                          setIsPartyMenuOpen(false);
                        }}
                        className="min-h-[28px] px-2.5 py-0.5 pixel-btn-secondary text-[10px] sm:text-[11px]">
                        {showTouchControls ? 'Close' : 'Close [Esc]'}
                      </button>
                    </div>
                  </div>

                  {partyModalTab === 'quests' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-start">
                      {/* LEFT: Guild Bounties Status List */}
                      <div className="pixel-subpanel p-2.5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                          <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                            GUILD BOUNTIES
                          </span>
                          <span className="text-[10px] text-sky-200 font-bold tabular-nums">
                            {bountyProgress.claimedIds.length}/
                            {oneTimeBounties.length}
                            {eliteCompletions > 0
                              ? ` · +${eliteCompletions} Elite`
                              : ''}
                          </span>
                        </div>
                        <div className="pixel-scroll flex flex-col gap-1.5 max-h-[50vh] overflow-y-auto pr-0.5">
                          {GUILD_BOUNTIES.map((b) => {
                            const unlocked = isBountyUnlocked(
                              b,
                              regionalBossesCleared,
                            );
                            const prog = Math.min(b.goal, getBountyCount(b));
                            const claimed =
                              !b.repeatable &&
                              bountyProgress.claimedIds.includes(b.id);
                            const ready = unlocked && !claimed && prog >= b.goal;
                            const isPinned =
                              unlocked && !claimed && pinnedBountyId === b.id;
                            const badgeText = !unlocked
                              ? 'LOCKED'
                              : claimed
                                ? 'DONE'
                                : ready
                                  ? 'READY TO TURN IN'
                                  : 'PROGRESS';
                            const badgeCls = !unlocked
                              ? 'bg-[#0b1845] border-slate-400/70 text-slate-200'
                              : claimed
                                ? 'bg-emerald-950 border-emerald-300 text-emerald-200'
                                : ready
                                  ? 'bg-amber-900 border-[#fde047] text-[#fde047]'
                                  : 'bg-sky-950 border-sky-300 text-sky-200';
                            return (
                              <div
                                key={`qtab-b-${b.id}`}
                                className={`rounded-[4px] p-2 border flex flex-col gap-1 ${
                                  ready
                                    ? 'bg-[#2a2514]/85 border-[#fde047]'
                                    : claimed
                                      ? 'bg-[#102b28]/70 border-emerald-400/60 opacity-85'
                                      : isPinned
                                        ? 'bg-[#13296e]/90 border-[#fde047]/80'
                                        : 'bg-[#07113d]/80 border-white/35'
                                }`}>
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-xs font-bold text-[#fde047] flex items-center gap-1 min-w-0">
                                    {isPinned && <span>★</span>}
                                    <span className="truncate">{b.title}</span>
                                    {unlocked && !claimed && (
                                      <span className="text-[10px] text-sky-200 tabular-nums shrink-0">
                                        ({prog}/{b.goal})
                                      </span>
                                    )}
                                  </span>
                                  <span
                                    className={`pixel-badge text-[8.5px] font-bold shrink-0 ${badgeCls}`}>
                                    {badgeText}
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-blue-50 leading-snug">
                                  {unlocked
                                    ? b.description
                                    : `Unlocks after clearing ${b.minShrinesCleared} Regional Shrine${b.minShrinesCleared === 1 ? '' : 's'}.`}
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[10px]">
                                  <span className="text-emerald-300 font-semibold truncate">
                                    {b.rewardSummary}
                                  </span>
                                  {unlocked && !claimed && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        gameAudio.playMenuNav();
                                        setPinnedBountyId(
                                          isPinned ? null : b.id,
                                        );
                                      }}
                                      className={`shrink-0 px-2 py-0 text-[9.5px] ${
                                        isPinned
                                          ? 'pixel-btn-primary text-[#fde047]'
                                          : 'pixel-btn-secondary'
                                      }`}>
                                      {isPinned ? 'Pinned' : 'Pin'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* RIGHT: NPC Side Quests & Optional Secret Bosses */}
                      <div className="pixel-scroll flex flex-col gap-2 max-h-[54vh] overflow-y-auto pr-0.5">
                        {SIDE_QUESTS.map((q) => {
                          const st = sideQuests[q.id] ?? 0;
                          const done = st >= 3;
                          const statusLabel = done
                            ? 'DONE'
                            : st === 0
                              ? 'AVAILABLE'
                              : st === 1
                                ? 'PROGRESS'
                                : 'READY TO TURN IN';
                          const objText = done
                            ? 'Quest complete! Unique relic claimed.'
                            : q.stepObjectives[Math.min(2, st)];
                          return (
                            <div
                              key={q.id}
                              className={`pixel-subpanel p-2.5 flex flex-col gap-1 border ${
                                done
                                  ? 'border-emerald-400/75 bg-[#102b28]/70'
                                  : st === 2
                                    ? 'border-[#fde047] bg-[#2a2514]/80'
                                    : st === 1
                                      ? 'border-sky-300/80'
                                      : 'border-white/40'
                              }`}>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#fde047]">
                                  {q.title}
                                </span>
                                <span
                                  className={`pixel-badge text-[8.5px] font-bold shrink-0 ${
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
                        <div className="pixel-subpanel p-2.5 border border-red-400/55 bg-[#2a111a]/70">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#fde047]">
                              ★ Optional Secret Bosses (
                              {defeatedSecretBosses.length}/2)
                            </span>
                            <span className="text-[9px] text-red-200">
                              Promoted Ultimate Drops
                            </span>
                          </div>
                          <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                            {Object.values(SECRET_BOSSES).map((sb) => {
                              const dead = defeatedSecretBosses.includes(sb.id);
                              return (
                                <div
                                  key={sb.id}
                                  className="rounded-[3px] bg-[#090c1a]/80 border border-white/30 px-2 py-1 leading-tight">
                                  <div className="font-bold text-white flex items-center justify-between">
                                    <span>{sb.name}</span>
                                    <span
                                      className={
                                        dead
                                          ? 'text-emerald-300'
                                          : 'text-red-300'
                                      }>
                                      {dead
                                        ? 'CLEARED'
                                        : sb.biome === 'frostpeak'
                                          ? 'Frostpeak NE'
                                          : 'Atoll SW'}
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
                    </div>
                  ) : partyModalTab === 'lore' ? (
                    <div className="pixel-scroll flex flex-col gap-3 max-h-[54vh] overflow-y-auto pr-1">
                      {/* CROSS-CLASS ELEMENTAL COMBO CODEX */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                          <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                            CROSS-CLASS COMBOS ({discoveredCombos.length}/
                            {COMBAT_COMBOS.length})
                          </span>
                          <span className="text-[9.5px] text-sky-200">
                            Chain hero skills &amp; elements to unlock
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {COMBAT_COMBOS.map((cb) => {
                            const found = discoveredCombos.includes(cb.id);
                            return (
                              <div
                                key={cb.id}
                                className={`pixel-subpanel p-2 border ${
                                  found
                                    ? 'border-[#fde047]/80 bg-[#0d1f5c]/80'
                                    : 'border-white/25 opacity-75'
                                }`}
                                style={
                                  found ? {borderColor: cb.accentColor} : undefined
                                }>
                                <div className="flex items-center justify-between gap-1.5">
                                  <span
                                    className="text-xs font-bold"
                                    style={{
                                      color: found ? cb.accentColor : '#cbd5e1',
                                    }}>
                                    {found ? `★ ${cb.name}` : '??? Undiscovered Combo'}
                                  </span>
                                  <span
                                    className={`pixel-badge text-[8px] font-bold shrink-0 ${
                                      found
                                        ? 'bg-emerald-950 border-emerald-300 text-emerald-200'
                                        : 'bg-[#07113d] border-white/30 text-slate-300'
                                    }`}>
                                    {found ? 'MASTERED' : 'LOCKED'}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[10px] text-sky-100 leading-snug">
                                  <span className="text-[#fde047] font-bold">
                                    Trigger:{' '}
                                  </span>
                                  {cb.setupSummary}
                                </div>
                                <div className="text-[10px] text-emerald-200/95 leading-snug">
                                  {found
                                    ? cb.effectSummary
                                    : 'Trigger this reaction in combat to record its full effect.'}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* LORE MONOLITHS */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                          <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                            LORE MONOLITHS ({inspectedMonoliths.length}/5)
                          </span>
                          <span className="text-[9.5px] text-sky-200">
                            Ancient world inscriptions
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {TOWN_AND_WORLD_INTERACTABLES.filter(
                            (d) => d.kind === 'lore_monolith' && d.loreDef,
                          ).map((m) => {
                            const lore = m.loreDef!;
                            const found = inspectedMonoliths.includes(m.id);
                            return (
                              <div
                                key={m.id}
                                className={`pixel-subpanel p-2.5 border ${
                                  found
                                    ? 'border-[#fde047]/80'
                                    : 'border-white/30 opacity-70'
                                }`}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-[#fde047]">
                                    {found
                                      ? lore.title
                                      : '??? Undiscovered Monolith'}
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
                                    Seek this glowing pixel monolith in{' '}
                                    {lore.regionName} for ancient realm history and
                                    +{lore.xpBonus} party XP.
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : partyModalTab === 'bestiary' ? (
                    <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1.15fr] gap-2.5 items-start">
                      {/* LEFT: Frontier Filter + Scrollable Bestiary Roster */}
                      <div className="flex flex-col gap-1.5 order-2 md:order-1 min-w-0">
                        <div className="grid grid-cols-5 gap-1">
                          {([0, 1, 2, 3, 4] as const).map((fNum) => {
                            const active = bestiaryFilter === fNum;
                            const countInFilter = Object.values(
                              ENEMY_TEMPLATES,
                            ).filter((t) => fNum === 0 || t.region === fNum);
                            const foundInFilter = countInFilter.filter((t) =>
                              Boolean(bestiary[t.id]),
                            ).length;
                            return (
                              <button
                                key={`bf-${fNum}`}
                                type="button"
                                onClick={() => {
                                  playTick();
                                  setBestiaryFilter(fNum);
                                }}
                                className={`min-h-[24px] px-1 py-0.5 text-[9.5px] font-bold leading-none ${
                                  active
                                    ? 'pixel-btn-primary text-[#fde047]'
                                    : 'pixel-btn-secondary'
                                }`}>
                                {fNum === 0
                                  ? `All (${foundInFilter})`
                                  : `F${fNum} (${foundInFilter})`}
                              </button>
                            );
                          })}
                        </div>
                      <div className="pixel-scroll flex flex-col gap-1 max-h-[24vh] md:max-h-[51vh] overflow-y-auto pr-1">
                        {Object.values(ENEMY_TEMPLATES)
                          .filter(
                            (tpl) =>
                              bestiaryFilter === 0 ||
                              tpl.region === bestiaryFilter,
                          )
                          .map((tpl) => {
                          const rec = bestiary[tpl.id];
                          const discovered = Boolean(rec);
                          const isSelected =
                            discovered && activeBestiaryEntry?.id === tpl.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              disabled={!discovered}
                              onClick={() => {
                                if (!discovered) return;
                                gameAudio.playMenuNav();
                                setSelectedBestiaryId(tpl.id);
                              }}
                              className={`w-full rounded-[4px] p-1.5 border text-left flex gap-2 items-center transition-colors ${
                                discovered
                                  ? isSelected
                                    ? 'bg-[#254dc4] border-[#fde047]'
                                    : tpl.isBoss || tpl.isElite
                                      ? 'bg-[#2a1324]/90 border-[#f5c451]/75 hover:border-white'
                                      : 'bg-[#08154d]/85 border-white/40 hover:bg-[#193896] hover:border-white'
                                  : 'bg-[#070f30]/65 border-white/15 opacity-55 cursor-default'
                              }`}>
                              {discovered ? (
                                <PixelMonsterPortrait
                                  archetype={tpl.id}
                                  primaryColor={tpl.primaryColor}
                                  accentColor={tpl.accentColor}
                                  size={30}
                                />
                              ) : (
                                <div className="w-[30px] h-[30px] shrink-0 rounded-[3px] border border-white/20 bg-[#050b29] flex items-center justify-center text-xs text-blue-300/60">
                                  ?
                                </div>
                              )}
                              <div className="min-w-0 flex-1 leading-tight">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-bold text-[#fde047] flex items-center gap-1 min-w-0">
                                    {isSelected && (
                                      <span className="shrink-0">
                                        <PixelHandCursor size={11} />
                                      </span>
                                    )}
                                    <span className="truncate">
                                      {discovered ? tpl.name : '??? Uncharted'}
                                      {tpl.isBoss ? ' ★' : tpl.isElite ? ' ◆' : ''}
                                    </span>
                                  </span>
                                  <span className="text-[9px] text-sky-200 shrink-0 tabular-nums">
                                    F{tpl.region}
                                    {discovered ? ` · KO ${rec.defeated}` : ''}
                                  </span>
                                </div>
                                {discovered ? (
                                  <div className="mt-0.5 text-[9px] text-blue-100/90 flex items-center justify-between gap-1.5">
                                    <span className="tabular-nums">
                                      HP {tpl.maxHp} · ATK {tpl.atk} · DEF{' '}
                                      {tpl.def}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5 text-sky-200 shrink-0 font-bold">
                                      <PixelShieldIcon size={9} />
                                      <span>{getEnemyMaxShields(tpl)}</span>
                                    </span>
                                  </div>
                                ) : (
                                  <div className="text-[9px] text-blue-200/65 mt-0.5">
                                    Encounter in Frontier {tpl.region}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      </div>

                      {/* RIGHT: Discovered Enemy Dossier Card */}
                      <div className="pixel-subpanel p-2.5 flex flex-col gap-2 order-1 md:order-2">
                        {activeBestiaryEntry &&
                        bestiary[activeBestiaryEntry.id] ? (
                          (() => {
                            const tpl = activeBestiaryEntry;
                            const rec = bestiary[tpl.id];
                            const maxShields = getEnemyMaxShields(tpl);
                            const elemMults = getEnemyElementMultipliers(tpl);
                            const dropInfo = getEnemyDropInfo(tpl);
                            return (
                              <>
                                <div className="flex items-center gap-2 border-b border-white/25 pb-2">
                                  <PixelMonsterPortrait
                                    archetype={tpl.id}
                                    primaryColor={tpl.primaryColor}
                                    accentColor={tpl.accentColor}
                                    size={42}
                                  />
                                  <div className="min-w-0 flex-1 leading-tight">
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-bold text-[#fde047] truncate">
                                        {tpl.name}
                                      </span>
                                      <span className="pixel-badge bg-[#0b1b59] border-sky-300 text-sky-100 text-[9px] font-bold inline-flex items-center gap-1 shrink-0">
                                        <PixelShieldIcon size={10} />
                                        <span>Shield {maxShields}</span>
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-blue-100 mt-0.5 flex flex-wrap items-center gap-x-2">
                                      <span>
                                        Frontier {tpl.region}
                                        {tpl.isBoss
                                          ? ' · Boss'
                                          : tpl.isElite
                                            ? ' · Elite'
                                            : ''}
                                        {tpl.supportRole
                                          ? tpl.supportRole === 'healer'
                                            ? ' · Healer'
                                            : ' · Buffer'
                                          : ''}
                                      </span>
                                      <span className="text-emerald-300">
                                        Seen {rec.seen} · KO {rec.defeated}
                                      </span>
                                    </div>
                                    <div className="text-[9px] text-amber-200/95 mt-0.5 truncate">
                                      Signature: {tpl.specialName}
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-4 gap-1 text-center">
                                  <div className="rounded-[3px] bg-[#060f38] border border-white/25 py-0.5">
                                    <div className="text-[8px] text-emerald-300 leading-none">
                                      HP
                                    </div>
                                    <div className="text-[11px] font-bold text-white tabular-nums leading-tight">
                                      {tpl.maxHp}
                                    </div>
                                  </div>
                                  <div className="rounded-[3px] bg-[#060f38] border border-white/25 py-0.5">
                                    <div className="text-[8px] text-red-300 leading-none">
                                      ATK
                                    </div>
                                    <div className="text-[11px] font-bold text-white tabular-nums leading-tight">
                                      {tpl.atk}
                                    </div>
                                  </div>
                                  <div className="rounded-[3px] bg-[#060f38] border border-white/25 py-0.5">
                                    <div className="text-[8px] text-sky-300 leading-none">
                                      DEF
                                    </div>
                                    <div className="text-[11px] font-bold text-white tabular-nums leading-tight">
                                      {tpl.def}
                                    </div>
                                  </div>
                                  <div className="rounded-[3px] bg-[#060f38] border border-white/25 py-0.5">
                                    <div className="text-[8px] text-[#fde047] leading-none">
                                      SPD
                                    </div>
                                    <div className="text-[11px] font-bold text-white tabular-nums leading-tight">
                                      {tpl.spd}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center justify-between text-[9px] font-bold text-blue-100 uppercase tracking-wide">
                                    <span>Elemental Multipliers</span>
                                    <span className="text-amber-200 normal-case">
                                      Broken:{' '}
                                      {
                                        COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                                      }
                                      x DMG
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-5 gap-1">
                                    {elemMults.map((em) => (
                                      <div
                                        key={em.element}
                                        className={`rounded-[3px] px-1 py-1 border flex flex-col items-center gap-0.5 leading-none ${
                                          em.tag === 'ABSORB'
                                            ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                                            : em.tag === 'WEAK'
                                              ? 'bg-amber-950/75 border-[#fde047] text-[#fde047]'
                                              : em.tag === 'RESIST'
                                                ? 'bg-indigo-950/80 border-indigo-400/60 text-indigo-200'
                                                : 'bg-[#060f38] border-white/25 text-blue-100'
                                        }`}>
                                        <span
                                          className={
                                            uiSettings.highContrastWeakness
                                              ? 'inline-flex rounded-[3px] bg-[#020512] border border-white ring-1 ring-black p-[2px]'
                                              : 'inline-flex'
                                          }>
                                          <ElementPixelIcon
                                            element={em.element}
                                            size={
                                              uiSettings.highContrastWeakness
                                                ? 13
                                                : 11
                                            }
                                          />
                                        </span>
                                        <span className="text-[8px] font-bold">
                                          {em.label}
                                        </span>
                                        <span className="text-[9.5px] font-bold tabular-nums">
                                          {em.tag === 'ABSORB'
                                            ? 'ABSORB'
                                            : em.mult === 1
                                              ? '1.0x'
                                              : `${em.mult}x`}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {tpl.phase2 && (
                                  <div className="flex flex-col gap-1 border-t border-fuchsia-300/35 pt-1.5">
                                    <div className="flex items-center justify-between gap-1 text-[9px] font-bold">
                                      <span className="text-fuchsia-200 uppercase tracking-wide">
                                        Phase 2 Shift (&lt;=50% HP)
                                      </span>
                                      <span className="text-[#fde047]">
                                        {rec.defeated > 0
                                          ? tpl.phase2.phase2Title
                                          : 'Defeat to Unlock'}
                                      </span>
                                    </div>
                                    {rec.defeated > 0 ? (
                                      <div className="rounded-[4px] bg-[#2a0e29]/85 border border-fuchsia-300/65 p-1.5 flex flex-col gap-1 text-[9.5px] leading-snug">
                                        <div className="flex flex-wrap items-center justify-between gap-1">
                                          <span className="inline-flex items-center gap-1 font-bold text-[#fde047]">
                                            <ElementPixelIcon
                                              element={
                                                tpl.phase2.ultimateElement
                                              }
                                              size={10}
                                            />
                                            <span>
                                              Ultimate:{' '}
                                              {tpl.phase2.ultimateName}
                                            </span>
                                          </span>
                                          <span className="text-sky-200 font-bold tabular-nums">
                                            Shield {tpl.phase2.maxShields} · +
                                            {tpl.phase2.atkDelta} ATK · +
                                            {tpl.phase2.spdDelta} SPD
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[9px]">
                                          <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-amber-950/85 border border-[#fde047]/80 px-1.5 py-0 font-bold text-[#fde047]">
                                            <span>
                                              WEAK (
                                              {
                                                COMBAT_BALANCE_CONFIG.weaknessDamageMultiplier
                                              }
                                              x):
                                            </span>
                                            {tpl.phase2.weaknesses.map((w) => (
                                              <span
                                                key={`b-p2w-${w}`}
                                                className="inline-flex items-center gap-0.5 ml-0.5">
                                                <ElementPixelIcon
                                                  element={w}
                                                  size={9}
                                                />
                                                <span>{ELEMENT_LABELS[w]}</span>
                                              </span>
                                            ))}
                                          </span>
                                          <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-indigo-950/85 border border-indigo-400/70 px-1.5 py-0 font-bold text-indigo-200">
                                            <span>
                                              RESIST (
                                              {
                                                COMBAT_BALANCE_CONFIG.resistDamageMultiplier
                                              }
                                              x):
                                            </span>
                                            {tpl.phase2.resistances.map((r) => (
                                              <span
                                                key={`b-p2r-${r}`}
                                                className="inline-flex items-center gap-0.5 ml-0.5">
                                                <ElementPixelIcon
                                                  element={r}
                                                  size={9}
                                                />
                                                <span>{ELEMENT_LABELS[r]}</span>
                                              </span>
                                            ))}
                                          </span>
                                        </div>
                                        <p className="text-[9px] text-rose-100/95">
                                          {tpl.phase2.bestiaryNotes}
                                        </p>
                                      </div>
                                    ) : (
                                      <div className="rounded-[4px] bg-[#1a0d26]/75 border border-fuchsia-300/35 px-2 py-1 text-[9px] text-fuchsia-200/85">
                                        Awakens a second phase at 50% HP with
                                        shifted elemental affinities and a
                                        lethal ultimate. Defeat {tpl.name} to
                                        record full Phase 2 intel here.
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="flex flex-col gap-1 border-t border-white/25 pt-1.5">
                                  <div className="flex items-center justify-between gap-1 text-[9px] font-bold">
                                    <span className="text-blue-100 uppercase tracking-wide">
                                      Drop Rates ({dropInfo.overallChancePct}%
                                      Loot)
                                    </span>
                                    <span className="pixel-gold-num text-[#fef08a] text-[10px]">
                                      +{formatGoldAmount(tpl.goldReward)} · +{tpl.xpReward} XP
                                    </span>
                                  </div>
                                  {dropInfo.guaranteedDrops.length > 0 && (
                                    <div className="rounded-[3px] bg-amber-950/65 border border-[#fde047]/80 px-2 py-1 text-[10px] flex items-start justify-between gap-1.5">
                                      <span className="font-bold text-[#fde047] whitespace-normal break-words leading-snug min-w-0">
                                        ★ {dropInfo.guaranteedDrops.join(', ')}
                                      </span>
                                      <span className="text-emerald-300 font-bold shrink-0 tabular-nums">
                                        100%
                                      </span>
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 gap-1">
                                    {dropInfo.poolDrops.map((d) => (
                                      <div
                                        key={d.id}
                                        className="rounded-[3px] bg-[#060f38] border border-white/25 px-1.5 py-0.5 text-[9px] flex items-center justify-between gap-1">
                                        <span className="text-white truncate">
                                          {d.name}
                                        </span>
                                        <span className="text-emerald-300 font-bold tabular-nums shrink-0">
                                          {d.chancePct}%
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </>
                            );
                          })()
                        ) : (
                          <div className="py-8 px-3 text-center text-[11px] text-blue-100/85 leading-snug">
                            Encounter monsters across the frontiers to record
                            their exact elemental multipliers, Shield count, and
                            item drop rates here.
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* HIGH-CONTRAST GUILD LEDGER: Top 4-Hero Selector Bar + Responsive Two-Column (Desktop) / Single-Column Stacked (Mobile) */
                    <div className="flex flex-col gap-2.5">
                      {/* 1. FOUR-HERO SELECTOR BAR (Portrait, Name, Class/Level, Lead Badge & HP Bar) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {party.map((h, i) => {
                          const active = i === partySheetHeroIdx;
                          const hpPct = Math.round(
                            (h.hp / Math.max(1, h.maxHp)) * 100,
                          );
                          const isKO = h.hp <= 0;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setPartySheetHeroIdx(i);
                              }}
                              className={`rounded-[5px] px-2 py-1.5 text-left border-2 transition-colors flex flex-col gap-1.5 min-w-0 ${
                                active
                                  ? 'bg-gradient-to-b from-[#2c5ce0] to-[#173694] border-[#fde047] shadow-[0_0_0_1px_#04081c,0_0_12px_rgba(253,224,71,0.42)]'
                                  : isKO
                                    ? 'bg-[#2c1020]/90 border-red-400/80 hover:border-white'
                                    : 'bg-[#07113d]/95 border-white/50 hover:border-[#fde047]/80 hover:bg-[#112673]'
                              }`}>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="hidden sm:flex w-[11px] items-center justify-center shrink-0">
                                  {active && <PixelHandCursor size={11} />}
                                </span>
                                <PixelHeroPortrait
                                  classId={h.classId}
                                  skinColor={h.skinColor}
                                  tunicColor={h.tunicColor}
                                  pantsColor={h.pantsColor}
                                  weaponId={h.weaponId}
                                  armorId={h.armorId}
                                  promoted={Boolean(h.promoted)}
                                  size={28}
                                />
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-bold text-white truncate">
                                      {h.name}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5 shrink-0">
                                      <span
                                        title={
                                          getHeroFormationRow(i) === 'front'
                                            ? 'Front Row (Slots 1–2): Higher enemy target priority'
                                            : 'Back Row (Slots 3–4): ~15% less physical damage taken'
                                        }
                                        className={`rounded-[2px] px-1 py-0 text-[7px] font-bold leading-tight border ${
                                          getHeroFormationRow(i) === 'front'
                                            ? 'bg-amber-950/95 border-amber-300/80 text-amber-200'
                                            : 'bg-sky-950/95 border-sky-300/80 text-sky-200'
                                        }`}>
                                        {getHeroFormationRow(i) === 'front'
                                          ? 'FRONT'
                                          : 'BACK'}
                                      </span>
                                      {i === 0 && (
                                        <span className="rounded-[2px] bg-[#fde047] text-[#050922] px-1 py-0 text-[7.5px] font-bold leading-tight [text-shadow:none]">
                                          LEAD
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-bold text-[#fde047] truncate">
                                    Lv {h.level}{' '}
                                    <span className="text-sky-100 font-semibold">
                                      {getHeroClassName(h)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 leading-none">
                                <div className="pixel-bar flex-1 h-2">
                                  <div
                                    className={`h-full ${
                                      hpPct < 30
                                        ? 'bg-red-400'
                                        : 'bg-emerald-400'
                                    }`}
                                    style={{width: `${hpPct}%`}}
                                  />
                                </div>
                                <span className="text-[9.5px] font-bold text-white tabular-nums shrink-0">
                                  {h.hp}/{h.maxHp}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* 2. DESKTOP TWO-COLUMN / PORTRAIT MOBILE SINGLE-COLUMN STACK */}
                      <div className="grid grid-cols-1 md:grid-cols-[1.06fr_0.94fr] gap-2.5 items-start">
                        {/* LEFT COLUMN (Desktop) / UPPER STACK (Mobile): Active Hero Summary, Leader/Formation, Vitals, Color-Accented Stat Tiles & Skills List */}
                        <div className="flex flex-col gap-2 min-w-0">
                          {/* Active Hero Summary + Explicit Set Leader & Order < > Controls */}
                          <div className="pixel-ledger-card p-2.5 sm:p-3 flex flex-col gap-2.5 border-[#fde047]/80">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/25 pb-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <PixelHeroPortrait
                                  classId={inspectedHero.classId}
                                  skinColor={inspectedHero.skinColor}
                                  tunicColor={inspectedHero.tunicColor}
                                  pantsColor={inspectedHero.pantsColor}
                                  weaponId={inspectedHero.weaponId}
                                  armorId={inspectedHero.armorId}
                                  promoted={Boolean(inspectedHero.promoted)}
                                  size={46}
                                />
                                <div className="min-w-0 leading-tight">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-pixel-title text-xs sm:text-[13px] text-[#fde047] truncate">
                                      {inspectedHero.name}
                                    </span>
                                    <span
                                      title={
                                        getHeroFormationRow(partySheetHeroIdx) ===
                                        'front'
                                          ? 'Front Row (Slots 1–2): Higher enemy target priority'
                                          : 'Back Row (Slots 3–4): ~15% less physical damage taken'
                                      }
                                      className={`rounded-[3px] border px-1.5 py-0.5 text-[8px] font-bold leading-none ${
                                        getHeroFormationRow(partySheetHeroIdx) ===
                                        'front'
                                          ? 'bg-amber-950/95 border-amber-300 text-amber-200'
                                          : 'bg-sky-950/95 border-sky-300 text-sky-200'
                                      }`}>
                                      {getHeroFormationRow(partySheetHeroIdx) ===
                                      'front'
                                        ? 'FRONT ROW'
                                        : 'BACK ROW (-15% PHYS)'}
                                    </span>
                                    {partySheetHeroIdx === 0 && (
                                      <span className="rounded-[3px] bg-[#fde047] text-[#050922] px-1.5 py-0.5 text-[8.5px] font-bold leading-none [text-shadow:none]">
                                        ★ LEADER
                                      </span>
                                    )}
                                    {inspectedHero.promoted && (
                                      <span className="rounded-[3px] bg-fuchsia-950 border border-fuchsia-300 text-fuchsia-100 px-1.5 py-0.5 text-[8.5px] font-bold leading-none">
                                        PROMOTED
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-bold text-white mt-1">
                                    Lv {inspectedHero.level}{' '}
                                    <span className="text-[#fef08a]">
                                      {getHeroClassName(inspectedHero)}
                                    </span>{' '}
                                    <span className="text-sky-200 font-semibold">
                                      · Slot #{partySheetHeroIdx + 1}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Explicit Set Leader & Order < > Formation Controls */}
                              {mode !== 'BATTLE' && (
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    aria-pressed={partySheetHeroIdx === 0}
                                    disabled={partySheetHeroIdx === 0}
                                    onClick={() => {
                                      if (partySheetHeroIdx > 0) {
                                        handleSetPartyLeader(partySheetHeroIdx);
                                      }
                                    }}
                                    className={`min-h-[30px] px-2.5 py-0.5 text-[10.5px] font-bold leading-tight ${
                                      partySheetHeroIdx === 0
                                        ? 'rounded-[4px] bg-[#133b2c] border-2 border-[#fde047] text-[#fde047] cursor-default'
                                        : 'pixel-btn-primary text-[#fef08a]'
                                    }`}>
                                    {partySheetHeroIdx === 0
                                      ? '★ Leader'
                                      : 'Set Leader'}
                                  </button>
                                  <div className="inline-flex items-center gap-1 rounded-[4px] bg-[#050b29] border-2 border-white/60 px-1.5 py-0.5">
                                    <span className="text-[9.5px] font-bold uppercase tracking-wide text-[#fde047] pr-0.5">
                                      Order
                                    </span>
                                    <button
                                      type="button"
                                      disabled={partySheetHeroIdx === 0}
                                      aria-label="Move hero earlier in party order"
                                      onClick={() =>
                                        handleMoveHeroFormation(
                                          partySheetHeroIdx,
                                          -1,
                                        )
                                      }
                                      className="pixel-btn-secondary min-w-[24px] min-h-[24px] px-1.5 py-0 text-xs font-bold leading-none">
                                      &lt;
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        partySheetHeroIdx === party.length - 1
                                      }
                                      aria-label="Move hero later in party order"
                                      onClick={() =>
                                        handleMoveHeroFormation(
                                          partySheetHeroIdx,
                                          1,
                                        )
                                      }
                                      className="pixel-btn-secondary min-w-[24px] min-h-[24px] px-1.5 py-0 text-xs font-bold leading-none">
                                      &gt;
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* High-Contrast HP / MP / XP Vitals Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                              <div className="rounded-[4px] bg-[#050b29] border border-emerald-400/55 px-2 py-1.5">
                                <div className="flex justify-between leading-none">
                                  <span className="text-[#86efac] font-bold">
                                    HP
                                  </span>
                                  <span className="font-bold text-white tabular-nums">
                                    {inspectedHero.hp}/{inspectedHero.maxHp}
                                  </span>
                                </div>
                                <div className="pixel-bar mt-1.5 h-2">
                                  <div
                                    className={`h-full ${
                                      inspectedHero.hp /
                                        Math.max(1, inspectedHero.maxHp) <
                                      0.3
                                        ? 'bg-red-400'
                                        : 'bg-emerald-400'
                                    }`}
                                    style={{
                                      width: `${Math.round((inspectedHero.hp / Math.max(1, inspectedHero.maxHp)) * 100)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="rounded-[4px] bg-[#050b29] border border-sky-400/55 px-2 py-1.5">
                                <div className="flex justify-between leading-none">
                                  <span className="text-[#7dd3fc] font-bold">
                                    MP
                                  </span>
                                  <span className="font-bold text-white tabular-nums">
                                    {inspectedHero.mp}/{inspectedHero.maxMp}
                                  </span>
                                </div>
                                <div className="pixel-bar mt-1.5 h-2">
                                  <div
                                    className="h-full bg-sky-400"
                                    style={{
                                      width: `${Math.round((inspectedHero.mp / Math.max(1, inspectedHero.maxMp)) * 100)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="rounded-[4px] bg-[#050b29] border border-[#fde047]/60 px-2 py-1.5">
                                <div className="flex justify-between leading-none">
                                  <span className="text-[#fde047] font-bold">
                                    XP
                                  </span>
                                  <span className="font-bold text-[#fef08a] tabular-nums">
                                    {inspectedHero.xp}/{inspectedHero.xpToNext}
                                  </span>
                                </div>
                                <div className="pixel-bar mt-1.5 h-2">
                                  <div
                                    className="h-full bg-[#fde047]"
                                    style={{width: `${xpPct}%`}}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Color-Accented ATK, DEF, MAG & SPD Stat Tiles */}
                            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center">
                              {statTiles.map((st) => (
                                <div
                                  key={st.label}
                                  className={`pixel-stat-tile ${st.borderCls} py-1.5 px-1 flex flex-col items-center justify-center`}>
                                  <div
                                    className={`w-full rounded-[2px] ${st.glowCls} py-0.5 font-pixel-title text-[8.5px] sm:text-[9px] tracking-wider leading-none ${st.labelCls}`}>
                                    {st.label}
                                  </div>
                                  <div className="font-pixel-title text-sm sm:text-base text-white tabular-nums leading-none mt-1.5">
                                    {st.val}
                                  </div>
                                  <div className="text-[9.5px] font-bold leading-none mt-1 min-h-[10px]">
                                    {st.bonus > 0 ? (
                                      <span className="text-emerald-300">
                                        +{st.bonus} Gear
                                      </span>
                                    ) : (
                                      <span className="text-blue-200/75">
                                        Base
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Skills List: Always Expanded on Desktop (md:), Expandable Accordion on Portrait Mobile */}
                          <div className="pixel-ledger-card p-2.5 flex flex-col gap-1.5">
                            <button
                              type="button"
                              aria-expanded={mobileSkillsOpen}
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setMobileSkillsOpen((v) => !v);
                              }}
                              className="md:hidden w-full flex items-center justify-between gap-2 text-left py-0.5">
                              <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                                SKILLS LIST ({heroSkills.length})
                              </span>
                              <span className="pixel-badge bg-[#0e216b] border-[#fde047]/80 text-[#fde047] text-[10px] font-bold leading-none">
                                {mobileSkillsOpen ? 'Hide ▾' : 'Expand ▸'}
                              </span>
                            </button>
                            <div className="hidden md:flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                              <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                                SKILLS LIST ({heroSkills.length})
                              </span>
                              <span className="text-[10px] font-bold text-sky-200">
                                {HERO_CLASSES[inspectedHero.classId].role}
                              </span>
                            </div>

                            <div
                              className={`${
                                mobileSkillsOpen ? 'flex' : 'hidden'
                              } md:flex flex-col gap-1.5`}>
                              {heroSkills.map((sk) => {
                                const unlocked =
                                  (sk.unlockLevel ?? 1) <= inspectedHero.level;
                                return (
                                  <div
                                    key={sk.id}
                                    className={`rounded-[4px] border-2 px-2.5 py-1.5 leading-snug ${
                                      unlocked
                                        ? 'bg-[#050b29] border-white/55'
                                        : 'bg-[#060d30]/80 border-indigo-300/50'
                                    }`}>
                                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                      <span className="flex items-center gap-1.5 min-w-0 text-[#fde047]">
                                        {sk.element && (
                                          <ElementPixelIcon
                                            element={sk.element}
                                            size={11}
                                          />
                                        )}
                                        <span className="truncate">
                                          {sk.name}
                                        </span>
                                      </span>
                                      <span
                                        className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${
                                          unlocked
                                            ? 'bg-[#0c2d5e] border-[#7dd3fc] text-[#e0f2fe]'
                                            : 'bg-[#1e1b4b] border-indigo-300/75 text-indigo-100'
                                        }`}>
                                        {unlocked
                                          ? `${sk.mpCost} MP`
                                          : `Unlocks Lv ${sk.unlockLevel}`}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-white/95 mt-0.5 whitespace-normal break-words">
                                      {sk.description}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* RIGHT COLUMN (Desktop) / LOWER STACK (Mobile): Equipped Gear (WPN/ARM/RLC), Expandable Stash & Quick Supply + HEAL ALL */}
                        <div className="flex flex-col gap-2 min-w-0">
                          {/* Equipped Gear Slots (WPN, ARM, RLC) */}
                          <div className="pixel-ledger-card p-2.5 sm:p-3 flex flex-col gap-1.5 border-white/75">
                            <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                              <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                                EQUIPPED GEAR
                              </span>
                              {mode !== 'BATTLE' ? (
                                <button
                                  type="button"
                                  disabled={stashedGearList.length === 0}
                                  onClick={handleOptimizePartyGear}
                                  title="Auto-equip unused Stash upgrades across all 4 heroes using class-weighted stat scoring"
                                  className="min-h-[24px] px-2 py-0.5 pixel-btn-primary border-[#fde047] text-[9.5px] font-bold text-[#fef08a] leading-none disabled:opacity-45">
                                  Optimize Gear
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-sky-200">
                                  WPN · ARM · RLC
                                </span>
                              )}
                            </div>

                            <div className="flex flex-col gap-1.5">
                              {gearSlotRows.map((row) => (
                                <div
                                  key={row.slot}
                                  className="rounded-[4px] bg-[#050b29] border-2 border-white/50 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                                  <div className="min-w-0 flex items-center gap-2">
                                    <span
                                      className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider inline-flex items-center gap-1 leading-none ${row.badgeCls}`}>
                                      {row.icon}
                                      <span>{row.label}</span>
                                    </span>
                                    <div className="min-w-0 leading-tight">
                                      <div
                                        className={`text-xs font-bold truncate ${
                                          row.gear
                                            ? 'text-white'
                                            : 'text-blue-200/85'
                                        }`}>
                                        {row.gear
                                          ? row.gear.name
                                          : row.fallback}
                                      </div>
                                      {row.gear && (
                                        <div className="text-[9.5px] font-bold text-emerald-300 truncate">
                                          {formatGearTag(row.gear)}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {row.gear && mode !== 'BATTLE' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUnequipGear(
                                          partySheetHeroIdx,
                                          row.slot,
                                        )
                                      }
                                      className="shrink-0 pixel-btn-secondary min-h-[26px] px-2 py-0.5 text-[10px] font-bold">
                                      Remove
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Quick-Swap Loadout Presets (P1 & P2 per hero, persisted in saves) */}
                            {mode !== 'BATTLE' && (
                              <div className="pt-1 border-t border-white/20 flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-[9px] font-bold text-sky-200 uppercase">
                                  Presets
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                  {([0, 1] as const).map((pSlot) => {
                                    const savedPreset =
                                      loadoutPresets[inspectedHero.id]?.[pSlot];
                                    const countSaved = savedPreset
                                      ? [
                                          savedPreset.weaponId,
                                          savedPreset.armorId,
                                          savedPreset.accessoryId,
                                        ].filter(Boolean).length
                                      : 0;
                                    return (
                                      <div
                                        key={`lp-${pSlot}`}
                                        className="inline-flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          disabled={!savedPreset}
                                          title={
                                            savedPreset
                                              ? `Swap to Preset ${pSlot + 1} (${countSaved} gear)`
                                              : `Save current gear into Preset ${pSlot + 1} first`
                                          }
                                          onClick={() =>
                                            handleApplyLoadoutPreset(
                                              partySheetHeroIdx,
                                              pSlot,
                                            )
                                          }
                                          className="min-h-[24px] px-1.5 py-0.5 pixel-btn-secondary text-[9px] font-bold text-[#fde047] leading-none disabled:opacity-45">
                                          P{pSlot + 1}
                                          {savedPreset ? ` (${countSaved})` : ''}
                                        </button>
                                        <button
                                          type="button"
                                          title={`Save current gear to Preset ${pSlot + 1}`}
                                          onClick={() =>
                                            handleSaveLoadoutPreset(
                                              partySheetHeroIdx,
                                              pSlot,
                                            )
                                          }
                                          className="min-h-[24px] px-1.5 py-0.5 pixel-btn-primary text-[8.5px] font-bold leading-none">
                                          Save
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Stash Section: Always Expanded on Desktop (md:), Expandable Accordion on Portrait Mobile */}
                          <div className="pixel-ledger-card p-2.5 flex flex-col gap-1.5">
                            <button
                              type="button"
                              aria-expanded={mobileStashOpen}
                              onClick={() => {
                                playTick();
                                setMobileStashOpen((v) => !v);
                              }}
                              className="md:hidden w-full flex items-center justify-between gap-2 text-left py-0.5">
                              <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                                STASH ({totalStashCount})
                              </span>
                              <span className="pixel-badge bg-[#0e216b] border-[#fde047]/80 text-[#fde047] text-[10px] font-bold leading-none">
                                {mobileStashOpen ? 'Hide ▾' : 'Expand ▸'}
                              </span>
                            </button>
                            <div className="hidden md:flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                              <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                                STASH ({totalStashCount})
                              </span>
                              <span className="text-[10px] font-bold text-sky-200">
                                {stashCategoryFilter === 'consumable'
                                  ? 'Consumables'
                                  : stashedGearList.length === 0
                                    ? 'Empty'
                                    : 'Click to Equip'}
                              </span>
                            </div>

                            <div
                              className={`${
                                mobileStashOpen ? 'flex' : 'hidden'
                              } md:flex flex-col gap-1.5`}>
                              {/* Compact Category Filter Pills */}
                              <div className="flex flex-wrap items-center gap-1">
                                {GEAR_FILTER_PILLS.map((fp) => {
                                  const active = stashCategoryFilter === fp.id;
                                  return (
                                    <button
                                      key={`stash-f-${fp.id}`}
                                      type="button"
                                      aria-pressed={active}
                                      onClick={() => {
                                        playTick();
                                        setStashCategoryFilter(fp.id);
                                      }}
                                      className={`min-h-[22px] px-1.5 py-0.5 rounded-[3px] text-[8.5px] font-bold leading-none ${
                                        active
                                          ? 'pixel-btn-primary text-[#fde047]'
                                          : 'pixel-btn-secondary'
                                      }`}>
                                      {fp.label}
                                    </button>
                                  );
                                })}
                              </div>

                              {stashCategoryFilter === 'consumable' ? (
                                <div className="pixel-scroll flex flex-col gap-1 max-h-36 overflow-y-auto pr-0.5">
                                  {APOTHECARY_ITEMS.map((item) => {
                                    const cnt = inventory[item.id] ?? 0;
                                    const isUsableField =
                                      mode !== 'BATTLE' && item.kind !== 'bomb';
                                    return (
                                      <div
                                        key={`sc-${item.id}`}
                                        className="rounded-[4px] bg-[#050b29] border border-white/40 px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px]">
                                        <div className="min-w-0 leading-tight">
                                          <div className="font-bold text-white truncate">
                                            {item.name}{' '}
                                            <span className="text-[#fde047] tabular-nums">
                                              x{cnt}
                                            </span>
                                          </div>
                                          <div className="text-[9px] text-sky-200/90 truncate">
                                            {item.description}
                                          </div>
                                        </div>
                                        {isUsableField && (
                                          <button
                                            type="button"
                                            disabled={cnt <= 0}
                                            onClick={() =>
                                              handleUseFieldItem(
                                                item.id,
                                                partySheetHeroIdx,
                                              )
                                            }
                                            className="shrink-0 min-h-[24px] px-2 py-0.5 pixel-btn-primary text-[9.5px] font-bold disabled:opacity-40">
                                            Use
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : stashedGearList.filter(
                                  (g) =>
                                    stashCategoryFilter === 'all' ||
                                    g.slot === stashCategoryFilter,
                                ).length === 0 ? (
                                <div className="rounded-[4px] bg-[#050b29] border border-white/35 px-2.5 py-2 text-[11px] text-blue-100 text-center">
                                  {stashedGearList.length === 0
                                    ? 'No spare gear in Stash. Loot chests or visit the Armory!'
                                    : 'No gear matches this filter.'}
                                </div>
                              ) : (
                                <div className="pixel-scroll flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                                  {stashedGearList
                                    .filter(
                                      (g) =>
                                        stashCategoryFilter === 'all' ||
                                        g.slot === stashCategoryFilter,
                                    )
                                    .map((gear) => (
                                      <div
                                        key={gear.id}
                                        className="rounded-[4px] bg-[#050b29] border-2 border-white/45 px-2.5 py-1.5 flex items-center justify-between gap-2">
                                        <div className="min-w-0 leading-tight">
                                          <div className="text-xs font-bold text-[#fde047] whitespace-normal break-words">
                                            {gear.promotedOnly ? '★ ' : ''}
                                            {gear.name}{' '}
                                            <span className="text-white">
                                              x{gearStash[gear.id]}
                                            </span>
                                          </div>
                                          <div className="text-[9.5px] font-bold text-emerald-300 truncate">
                                            {gear.slot.slice(0, 3).toUpperCase()}{' '}
                                            · {formatGearTag(gear)}
                                          </div>
                                        </div>
                                        {mode !== 'BATTLE' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleEquipFromStash(
                                                partySheetHeroIdx,
                                                gear,
                                              )
                                            }
                                            className={`shrink-0 min-h-[28px] px-2.5 py-0.5 text-[10.5px] font-bold ${
                                              gear.promotedOnly &&
                                              !inspectedHero.promoted
                                                ? 'pixel-btn-secondary'
                                                : 'pixel-btn-primary text-[#fde047]'
                                            }`}>
                                            {gear.promotedOnly &&
                                            !inspectedHero.promoted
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

                          {/* Quick Supplies (+HP / +MP / Rev) + Full-Width High-Contrast HEAL ALL (XX%) CTA */}
                          {mode !== 'BATTLE' && (
                            <div className="pixel-ledger-card p-2.5 flex flex-col gap-2 border-[#fde047]/65">
                              <div className="grid grid-cols-3 gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    (inventory.potion ?? 0) <= 0 ||
                                    inspectedHero.hp >= inspectedHero.maxHp ||
                                    inspectedHero.hp <= 0
                                  }
                                  onClick={() =>
                                    handleUseFieldItem(
                                      'potion',
                                      partySheetHeroIdx,
                                    )
                                  }
                                  className="min-h-[34px] pixel-btn-secondary bg-[#103828] border-emerald-400 text-xs font-bold text-white">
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
                                    handleUseFieldItem(
                                      'elixir',
                                      partySheetHeroIdx,
                                    )
                                  }
                                  className="min-h-[34px] pixel-btn-secondary bg-[#11365c] border-sky-400 text-xs font-bold text-white">
                                  +MP ({inventory.elixir ?? 0})
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    (inventory.feather ?? 0) <= 0 ||
                                    inspectedHero.hp > 0
                                  }
                                  onClick={() =>
                                    handleUseFieldItem(
                                      'feather',
                                      partySheetHeroIdx,
                                    )
                                  }
                                  className="min-h-[34px] pixel-btn-secondary bg-[#422f10] border-[#f5c451] text-xs font-bold text-[#fef08a]">
                                  Rev ({inventory.feather ?? 0})
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={handleAutoHealParty}
                                className={`w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 ${
                                  partyNeedsHeal
                                    ? 'pixel-btn-primary border-[#fde047] text-[#fef08a]'
                                    : 'pixel-btn-primary border-emerald-300 text-white'
                                }`}>
                                <PixelHealHeartIcon size={14} />
                                <span className="font-pixel-title text-[10px] sm:text-[11px] tracking-wide">
                                  HEAL ALL ({partyHpPct}%)
                                </span>
                              </button>
                            </div>
                          )}

                          {/* Compact Realm Progress Strip (Shrines · Airship · Bounties) */}
                          <div className="pixel-ledger-card px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                            <span className="inline-flex items-center gap-1 font-bold text-white">
                              <PixelShrineIcon size={12} />
                              <span className="text-sky-200">Shrines</span>
                              <span className="text-[#fde047] tabular-nums">
                                {regionalBossesCleared}/3
                                {endgameProg.citadelCleared ? ' ★' : ''}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold">
                              <PixelAirshipIcon size={12} />
                              <span
                                className={
                                  airshipUnlocked
                                    ? 'text-emerald-300'
                                    : canPromote
                                      ? 'text-[#fde047]'
                                      : 'text-blue-200'
                                }>
                                {airshipUnlocked
                                  ? 'Airship Ready'
                                  : canPromote
                                    ? 'Promote!'
                                    : 'Airship Locked'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playMenuNav();
                                setPartyModalTab('quests');
                              }}
                              className="inline-flex items-center gap-1 font-bold text-emerald-300 hover:text-[#fde047] transition-colors">
                              <PixelBountyStarIcon size={11} />
                              <span className="tabular-nums">
                                Bounties {bountyProgress.claimedIds.length}/
                                {oneTimeBounties.length}
                                {eliteCompletions > 0
                                  ? ` +${eliteCompletions}E`
                                  : ''}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </MenuOverlay>
          );
        })()}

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
            solvedDungeonVaults={solvedDungeonVaults}
            openedSecretWalls={openedSecretWalls}
            usedDungeonSprings={usedDungeonSprings}
            defeatedMiniBosses={defeatedMiniBosses}
            defeatedBosses={defeatedBosses}
            openedChests={openedChests}
            usedCampfires={usedCampfires}
            claimedShrines={claimedShrines}
            sideQuests={sideQuests}
            turnInWaypoints={turnInWaypoints}
            inspectedMonoliths={inspectedMonoliths}
            defeatedSecretBosses={defeatedSecretBosses}
            revealedMapSecrets={revealedMapSecrets}
            bestiary={bestiary}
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
            onRecallAirship={handleRecallAirship}
            onLeaveDungeon={() => exitDungeon()}
            onClose={() => {
              clearAllGameplayInputs(240);
              setIsMapOpen(false);
            }}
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
                  <span className="text-blue-100 shrink-0 whitespace-nowrap tabular-nums">
                    Lv{savedGame.party[0]?.level ?? 1} ·{' '}
                    <span className="pixel-gold-num text-[#fef08a] font-bold">
                      {formatGoldAmount(savedGame.gold)}
                    </span>{' '}
                    · {savedGame.defeatedBosses.length}/4
                    {savedGame.bossRushRecord?.titleUnlocked ? ' · ★' : ''}
                  </span>
                </div>
              )}

              {storageHealth?.isEphemeral && storageHealth.warningMessage && (
                <div className="[@media(max-height:450px)]:hidden rounded-[4px] bg-amber-950/85 border border-[#fde047]/80 px-2 py-1 text-[9px] text-amber-100 leading-snug text-center">
                  {storageHealth.warningMessage}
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

                <div className="grid grid-cols-2 gap-1 [@media(max-height:450px)]:contents">
                  <button
                    type="button"
                    onMouseEnter={() => setFocusedStartKey('savecode')}
                    onFocus={() => setFocusedStartKey('savecode')}
                    onClick={() => openSaveCodeModal('import')}
                    className={`w-full min-h-[36px] px-2 py-1 rounded-[4px] text-left flex items-center justify-between gap-1 border-2 transition-colors ${
                      focusedStartKey === 'savecode'
                        ? 'bg-[#2a59d9] border-white text-[#fde047]'
                        : 'bg-[#0a1954]/85 border-white/40 text-blue-100 hover:border-white'
                    }`}>
                    <span className="flex items-center gap-1 font-bold text-[11px] sm:text-xs min-w-0">
                      <span className="w-[13px] flex items-center justify-center shrink-0">
                        {focusedStartKey === 'savecode' ? (
                          <PixelHandCursor size={12} />
                        ) : (
                          <PixelDiskIcon size={10} />
                        )}
                      </span>
                      <span className="truncate">Save Code</span>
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
                    className={`w-full min-h-[36px] px-2 py-1 rounded-[4px] text-left flex items-center justify-between gap-1 border-2 transition-colors ${
                      focusedStartKey === 'controls'
                        ? 'bg-[#2a59d9] border-white text-[#fde047]'
                        : 'bg-[#0a1954]/85 border-white/40 text-blue-100 hover:border-white'
                    }`}>
                    <span className="flex items-center gap-1 font-bold text-[11px] sm:text-xs min-w-0">
                      <span className="w-[13px] flex items-center justify-center shrink-0">
                        {focusedStartKey === 'controls' && (
                          <PixelHandCursor size={12} />
                        )}
                      </span>
                      <span className="truncate">Controls</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================================================================== */}
      {/* CLASSIC TWO-COLUMN 16-BIT ROYAL-BLUE ALDERBROOK MENU                 */}
      {/* Left: 4-Hero Party Summary + Region, Gold & Main Objective           */}
      {/* Right: Vertical Command List (Main / Save & Load / System & Options) */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        isGameMenuOpen &&
        (() => {
          const objectiveSummary = compassObjective
            ? `${compassObjective.name} (${compassObjective.dir} ${compassObjective.dist}m)`
            : victoryCrowned
              ? 'Realm Saved! Explore Side Quests & Secret Bosses'
              : 'Confront the Obsidian Overlord at Dark Citadel';
          const canReturnToTown = mode === 'EXPLORE' && region !== 'town';
          const hasPersistedSave = Boolean(savedGame);

          const mainCommandItems: Array<{
            key: string;
            label: string;
            rightTag?: string;
            highlighted?: boolean;
            disabled?: boolean;
            autoFocus?: boolean;
            onClick: () => void;
          }> = [
            {
              key: 'resume',
              label: 'Resume',
              rightTag: showTouchControls ? undefined : 'Esc',
              autoFocus: true,
              onClick: () => {
                gameAudio.playMenuNav();
                clearAllGameplayInputs(240);
                setIsGameMenuOpen(false);
              },
            },
            {
              key: 'gear',
              label: showTouchControls ? 'Party & Gear' : 'Party & Gear (C)',
              disabled: mode === 'PARTY_CREATE',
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
              label: showTouchControls ? 'Realm Map' : 'Realm Map (M)',
              rightTag: activeDungeon ? 'Dungeon' : undefined,
              disabled: mode === 'PARTY_CREATE',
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
              label: showTouchControls
                ? 'Quests & Bestiary'
                : 'Quests & Bestiary (Q)',
              rightTag:
                turnInWaypoints.length > 0
                  ? `${turnInWaypoints.length} Turn-In!`
                  : claimableBountyCount > 0
                    ? `${claimableBountyCount}!`
                    : undefined,
              disabled: mode === 'PARTY_CREATE',
              onClick: () => {
                gameAudio.playMenuNav();
                setIsGameMenuOpen(false);
                setIsMapOpen(false);
                setPartyModalTab('quests');
                setIsPartyMenuOpen(true);
              },
            },
            {
              key: 'promote',
              label: isPartyPromoted ? 'Promote ★' : 'Promote',
              rightTag: canPromote
                ? 'READY!'
                : isPartyPromoted
                  ? 'Done'
                  : `${regionalBossesCleared}/3`,
              highlighted: canPromote,
              disabled:
                mode === 'PARTY_CREATE' ||
                mode === 'BATTLE' ||
                Boolean(activeDungeon),
              onClick: () => {
                gameAudio.playConfirmSelect();
                setIsGameMenuOpen(false);
                setMode('GUILD_MASTER');
              },
            },
            {
              key: 'save_load',
              label: 'Save / Load',
              rightTag: '>',
              disabled: mode === 'PARTY_CREATE',
              onClick: () => {
                gameAudio.playMenuNav();
                setMainMenuView('save_load');
                setFocusedMainMenuKey('save_game');
              },
            },
            {
              key: 'system',
              label: 'System / Options',
              rightTag: '>',
              onClick: () => {
                gameAudio.playMenuNav();
                setMainMenuView('system');
                setFocusedMainMenuKey('music');
              },
            },
          ];

          const saveLoadItems: Array<{
            key: string;
            label: string;
            rightTag?: string;
            disabled?: boolean;
            autoFocus?: boolean;
            onClick: () => void;
          }> = [
            {
              key: 'save_game',
              label: 'Save Game',
              rightTag: 'Slot 1',
              autoFocus: true,
              disabled: mode === 'PARTY_CREATE',
              onClick: () => {
                const existing = readSaveSync().data ?? savedGameRef.current;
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
                  detail: `Previous Save: ${existing.locationLabel} · Lv${existing.party[0]?.level ?? 1} · ${formatGoldAmount(existing.gold)} · Boss ${existing.defeatedBosses.length}/4`,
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
              key: 'load_save',
              label: 'Load Save',
              rightTag: hasPersistedSave
                ? savedGame?.locationLabel
                : 'No Save',
              disabled: !hasPersistedSave,
              onClick: () => loadSavedGame(),
            },
            {
              key: 'to_town',
              label: 'To Town',
              rightTag: canReturnToTown
                ? 'Alderbrook'
                : region === 'town'
                  ? 'In Town'
                  : 'Explore',
              disabled: !canReturnToTown,
              onClick: () => {
                setIsGameMenuOpen(false);
                handleFastTravel('Alderbrook Town', 0, 9.5);
              },
            },
            {
              key: 'back_save',
              label: showTouchControls ? 'Back' : 'Back (Esc)',
              onClick: () => {
                gameAudio.playMenuNav();
                setMainMenuView('main');
                setFocusedMainMenuKey('save_load');
              },
            },
          ];

          const systemOptionItems: Array<{
            key: string;
            label: string;
            rightTag?: string;
            danger?: boolean;
            disabled?: boolean;
            autoFocus?: boolean;
            onClick: () => void;
          }> = [
            {
              key: 'music',
              label: 'Music',
              rightTag: musicMuted ? 'Off' : 'On',
              autoFocus: true,
              onClick: toggleMusicMute,
            },
            {
              key: 'sfx',
              label: 'Sound FX',
              rightTag: sfxMuted ? 'Off' : 'On',
              onClick: toggleSfxMute,
            },
            {
              key: 'volume',
              label: 'Volume',
              rightTag: isAllAudioMuted
                ? '0%'
                : `${Math.round(masterVolume * 100)}%`,
              onClick: cycleMasterVolume,
            },
            {
              key: 'text_scale',
              label: 'UI / Text Scale',
              rightTag: uiSettings.textScale === 'large' ? 'Large' : 'Normal',
              onClick: () => {
                playTick();
                setUiSettings((prev) => {
                  const next: UiAccessibilitySettings = {
                    ...prev,
                    textScale: prev.textScale === 'large' ? 'normal' : 'large',
                  };
                  uiSettingsRef.current = next;
                  writeUiSettingsLocal(next);
                  return next;
                });
              },
            },
            {
              key: 'hc_weakness',
              label: 'High-Contrast Icons',
              rightTag: uiSettings.highContrastWeakness ? 'On' : 'Off',
              onClick: () => {
                playTick();
                setUiSettings((prev) => {
                  const next: UiAccessibilitySettings = {
                    ...prev,
                    highContrastWeakness: !prev.highContrastWeakness,
                  };
                  uiSettingsRef.current = next;
                  writeUiSettingsLocal(next);
                  return next;
                });
              },
            },
            {
              key: 'assist',
              label: 'Assist Mode',
              rightTag: assistOn ? 'On' : 'Off',
              onClick: () => {
                playTick();
                setAssistOn((a) => !a);
              },
            },
            {
              key: 'tips',
              label: 'Tutorial Tips',
              rightTag: tutorialTips.enabled ? 'On' : 'Off',
              onClick: () => {
                gameAudio.playMenuNav();
                setTutorialTips((prev) => {
                  const nextEnabled = !prev.enabled;
                  if (!nextEnabled) {
                    dismissTipCallout();
                  }
                  return {...prev, enabled: nextEnabled};
                });
              },
            },
            {
              key: 'controls',
              label: showTouchControls ? 'Controls' : 'Controls (H)',
              onClick: () => {
                gameAudio.playMenuNav();
                setIsHowToPlayOpen(true);
              },
            },
            {
              key: 'save_code',
              label: 'Save Code',
              rightTag: 'Backup',
              onClick: () => openSaveCodeModal('export'),
            },
            {
              key: 'new_run',
              label: 'New Run',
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
              key: 'reset_save',
              label: 'Reset Save',
              rightTag: hasPersistedSave ? 'Erase' : 'Empty',
              danger: true,
              disabled: !hasPersistedSave,
              onClick: () => {
                gameAudio.playMenuNav();
                setConfirmDialog({
                  title: 'RESET SAVE DATA?',
                  message:
                    'Permanently erase your saved adventure from this browser and return to the Start Screen? This cannot be undone.',
                  detail: savedGame
                    ? `Current Save: ${savedGame.locationLabel} · Lv${savedGame.party[0]?.level ?? 1} · ${formatGoldAmount(savedGame.gold)}`
                    : undefined,
                  confirmLabel: 'Reset Save Data',
                  danger: true,
                  onConfirm: handleResetSaveData,
                });
              },
            },
            {
              key: 'quit_title',
              label: 'Quit to Title',
              danger: true,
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
            {
              key: 'back_system',
              label: showTouchControls ? 'Back' : 'Back (Esc)',
              onClick: () => {
                gameAudio.playMenuNav();
                setMainMenuView('main');
                setFocusedMainMenuKey('system');
              },
            },
          ];

          const activeCommandItems =
            mainMenuView === 'save_load'
              ? saveLoadItems
              : mainMenuView === 'system'
                ? systemOptionItems
                : mainCommandItems;

          return (
            <MenuOverlay
              tone="neutral"
              zIndex={40}
              backdropClassName="bg-[#050922]/85">
              <div className="w-full max-w-2xl max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] overflow-y-auto grid grid-cols-1 sm:grid-cols-[1.28fr_0.92fr] [@media(max-height:450px)]:grid-cols-[1.22fr_1fr] gap-2 font-pixel-ui">
                {/* LEFT PANEL: 4-HERO PARTY SUMMARY + REGION, GOLD & ACTIVE MAIN OBJECTIVE */}
                <div className="pixel-panel p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col justify-between gap-2 [@media(max-height:450px)]:gap-1.5 min-w-0">
                  <div className="flex flex-col gap-1.5 [@media(max-height:450px)]:gap-1">
                    {/* Header Title */}
                    <div className="flex items-center justify-between gap-2 border-b border-white/35 pb-1.5 [@media(max-height:450px)]:pb-1">
                      <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] flex items-center gap-1.5 truncate">
                        {victoryCrowned && <PixelVictoryCrownIcon size={14} />}
                        <span>ALDERBROOK MENU</span>
                      </h2>
                      <span className="text-[10px] text-sky-200 font-bold shrink-0 tabular-nums">
                        Boss {defeatedBosses.length}/4 · VP {gameState.score}
                      </span>
                    </div>

                    {/* Compact 4-Hero Party Summary Rows */}
                    <div className="flex flex-col gap-1">
                      {party.map((h, idx) => {
                        const hpPct = Math.round(
                          (h.hp / Math.max(1, h.maxHp)) * 100,
                        );
                        const mpPct = Math.round(
                          (h.mp / Math.max(1, h.maxMp)) * 100,
                        );
                        const isKO = h.hp <= 0;
                        return (
                          <div
                            key={`mm-${h.id}`}
                            className={`pixel-subpanel px-2 py-1.5 [@media(max-height:450px)]:py-1 flex items-center gap-2 min-w-0 ${
                              isKO ? 'border-red-400/75 bg-[#301020]/75' : ''
                            }`}>
                            <div className="shrink-0">
                              <PixelHeroPortrait
                                classId={h.classId}
                                skinColor={h.skinColor}
                                tunicColor={h.tunicColor}
                                pantsColor={h.pantsColor}
                                weaponId={h.weaponId}
                                armorId={h.armorId}
                                promoted={Boolean(h.promoted)}
                                size={28}
                              />
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-1.5 leading-none">
                                <span className="text-xs font-bold text-white truncate flex items-center gap-1">
                                  <span>{h.name}</span>
                                  {idx === 0 && (
                                    <span className="text-[9px] text-[#fde047]">
                                      ★
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] font-bold text-[#fde047] shrink-0 tabular-nums">
                                  Lv {h.level}{' '}
                                  <span className="text-blue-200 font-normal hidden sm:inline">
                                    {getHeroClassName(h)}
                                  </span>
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 leading-none">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-[8px] font-bold text-emerald-300 shrink-0">
                                    HP
                                  </span>
                                  <div className="pixel-bar flex-1 h-1.5 min-w-[18px]">
                                    <div
                                      className={`h-full ${
                                        hpPct < 30
                                          ? 'bg-red-400'
                                          : 'bg-emerald-400'
                                      }`}
                                      style={{width: `${hpPct}%`}}
                                    />
                                  </div>
                                  <span className="text-[9px] font-bold text-white tabular-nums shrink-0">
                                    {h.hp}/{h.maxHp}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-[8px] font-bold text-sky-300 shrink-0">
                                    MP
                                  </span>
                                  <div className="pixel-bar flex-1 h-1.5 min-w-[18px]">
                                    <div
                                      className="h-full bg-sky-400"
                                      style={{width: `${mpPct}%`}}
                                    />
                                  </div>
                                  <span className="text-[9px] font-bold text-sky-100 tabular-nums shrink-0">
                                    {h.mp}/{h.maxMp}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Left Panel Footer: Current Region, Gold & Active Main Objective */}
                  <div className="pixel-subpanel px-2.5 py-2 [@media(max-height:450px)]:py-1.5 flex flex-col gap-1.5 border-white/65">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] leading-tight">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-sky-200 shrink-0">
                          Region
                        </span>
                        <span className="font-bold text-white truncate">
                          {activeRegionMeta.name}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {region !== 'town' && (
                          <span className="[@media(max-height:450px)]:hidden inline-flex items-center gap-1 text-[9px] text-amber-200">
                            <span>Danger</span>
                            <span className="pixel-bar w-9 h-1.5 inline-block align-middle">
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
                        <span className="pixel-gold-pill text-xs">
                          <PixelCoinIcon size={12} />
                          <span>{formatGoldAmount(gold)}</span>
                        </span>
                      </span>
                    </div>
                    <div className="border-t border-white/25 pt-1 text-[10px] leading-snug flex items-start gap-1.5">
                      <span className="text-[9px] uppercase font-bold text-[#fde047] shrink-0 mt-[1px]">
                        Goal
                      </span>
                      <span className="text-blue-50 whitespace-normal break-words">
                        {objectiveSummary}
                      </span>
                    </div>
                  </div>
                </div>

                {/* RIGHT PANEL: CLASSIC VERTICAL COMMAND LIST WITH GLOVED HAND CURSOR */}
                <div className="pixel-panel p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col justify-between gap-1.5 min-w-0">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 border-b border-white/35 pb-1.5 [@media(max-height:450px)]:pb-1">
                      <span className="font-pixel-title text-[9px] sm:text-[10px] text-[#fde047]">
                        {mainMenuView === 'save_load'
                          ? 'SAVE / LOAD'
                          : mainMenuView === 'system'
                            ? 'SYSTEM / OPTIONS'
                            : 'COMMANDS'}
                      </span>
                      {mainMenuView !== 'main' && (
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playMenuNav();
                            setMainMenuView('main');
                            setFocusedMainMenuKey(
                              mainMenuView === 'save_load'
                                ? 'save_load'
                                : 'system',
                            );
                          }}
                          className="pixel-btn-secondary px-1.5 py-0.5 text-[9px] leading-none">
                          Back
                        </button>
                      )}
                    </div>

                    {storageHealth?.isEphemeral &&
                      storageHealth.warningMessage && (
                        <div className="rounded-[4px] bg-amber-950/85 border border-[#fde047]/80 px-2 py-1 text-[9px] text-amber-100 leading-snug">
                          {storageHealth.warningMessage}
                        </div>
                      )}

                    <div className="flex flex-col gap-1">
                      {activeCommandItems.map((item) => {
                        const isFocused =
                          focusedMainMenuKey === item.key && !item.disabled;
                        const isPromotedHighlight = Boolean(
                          'highlighted' in item && item.highlighted,
                        );
                        const isDanger = Boolean(
                          'danger' in item && item.danger,
                        );

                        return (
                          <button
                            key={item.key}
                            type="button"
                            autoFocus={Boolean(item.autoFocus)}
                            disabled={item.disabled}
                            onMouseEnter={() => {
                              if (!item.disabled) {
                                setFocusedMainMenuKey(item.key);
                              }
                            }}
                            onFocus={() => {
                              if (!item.disabled) {
                                setFocusedMainMenuKey(item.key);
                              }
                            }}
                            onClick={item.onClick}
                            className={`w-full min-h-[34px] [@media(max-height:450px)]:min-h-[29px] px-2 py-1 text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                              item.disabled
                                ? 'pixel-btn-secondary'
                                : isPromotedHighlight
                                  ? 'pixel-btn-primary border-[#fde047] text-[#fde047]'
                                  : isDanger
                                    ? isFocused
                                      ? 'pixel-btn-danger border-[#fde047] text-[#fde047]'
                                      : 'pixel-btn-danger'
                                    : isFocused
                                      ? 'pixel-btn-primary text-[#fde047]'
                                      : 'pixel-btn-secondary text-white'
                            }`}>
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="w-[14px] flex items-center justify-center shrink-0">
                                {isFocused && <PixelHandCursor size={13} />}
                              </span>
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.rightTag && (
                              <span
                                className={`text-[10px] shrink-0 max-w-[92px] truncate ${
                                  item.disabled
                                    ? 'text-[#dce6ff] font-semibold'
                                    : isPromotedHighlight
                                      ? 'text-[#fef08a] font-bold'
                                      : isFocused
                                        ? 'text-[#fef08a]'
                                        : 'text-sky-200'
                                }`}>
                                {item.rightTag}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Subtle Save-Slot Footnote inside Save / Load sub-menu */}
                  {mainMenuView === 'save_load' && (
                    <div className="pixel-subpanel px-2 py-1.5 text-[10px] text-blue-100 leading-snug">
                      {savedGame ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-bold text-[#fde047] flex items-center gap-1">
                            <PixelDiskIcon size={10} />
                            <span className="truncate">
                              Saved: {savedGame.locationLabel}
                            </span>
                          </span>
                          <span className="text-sky-200 text-[10px] tabular-nums whitespace-nowrap">
                            Lv{savedGame.party[0]?.level ?? 1} ·{' '}
                            <span className="pixel-gold-num text-[#fef08a] font-bold">
                              {formatGoldAmount(savedGame.gold)}
                            </span>{' '}
                            · Bosses {savedGame.defeatedBosses.length}/4
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#dce6ff]">
                          No saved file yet. Choose Save Game or rest at any Inn
                          or Campfire to save.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </MenuOverlay>
          );
        })()}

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
                clearAllGameplayInputs(200);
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
      {/* CLASSIC GAME OVER OVERLAY (Load Last Save OR Return to Alderbrook Inn) */}
      {/* ==================================================================== */}
      {gameState.status === 'GAME_OVER' && (() => {
        const persistedSave = savedGame ?? readSaveSync().data;
        const hasSave = Boolean(persistedSave);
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
                  onClick={() => loadSavedGame(persistedSave ?? undefined)}
                  className={`w-full min-h-[42px] px-3 py-1.5 text-xs sm:text-sm flex items-center justify-between gap-2 ${
                    hasSave ? THEME.ctaPrimary : THEME.ctaSecondary
                  }`}>
                  <span className="flex items-center gap-1.5 font-bold">
                    {hasSave && <PixelHandCursor size={13} />}
                    <PixelDiskIcon size={12} />
                    <span>Load Last Save</span>
                  </span>
                  <span className="text-[10px] text-sky-200 truncate max-w-[125px]">
                    {persistedSave ? persistedSave.locationLabel : 'No Save'}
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
                    <span>Return to Alderbrook Inn</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 font-bold shrink-0">
                    Keep Gold &amp; XP
                  </span>
                </button>
              </div>

              <p className="[@media(max-height:450px)]:hidden text-[10px] text-red-100/85 text-center leading-snug">
                Returning to Alderbrook Inn restores 100% HP &amp; MP and keeps all Gold, XP, gear, and pre-battle supplies.
              </p>
            </div>
          </MenuOverlay>
        );
      })()}

      {/* ==================================================================== */}
      {/* EXPORT / IMPORT BASE64 SAVE CODE BACKUP MODAL                        */}
      {/* ==================================================================== */}
      {saveCodeModal && (
        <MenuOverlay
          tone="neutral"
          zIndex={54}
          backdropClassName="bg-[#050922]/88">
          <div className="pixel-panel w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-3 sm:p-4 flex flex-col gap-2 font-pixel-ui">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] flex items-center gap-1.5">
                <PixelDiskIcon size={12} />
                <span>SAVE CODE BACKUP</span>
              </h2>
              {storageHealth && (
                <span
                  className={`pixel-badge text-[9px] font-bold shrink-0 ${
                    storageHealth.isEphemeral
                      ? 'bg-amber-950 border-[#fde047] text-[#fde047]'
                      : 'bg-emerald-950 border-emerald-400 text-emerald-200'
                  }`}>
                  {storageHealth.activeBackend === 'localStorage'
                    ? 'LocalStorage OK'
                    : storageHealth.activeBackend === 'indexedDB'
                      ? 'IndexedDB OK'
                      : 'Session Fallback'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  setSaveCodeModal((prev) =>
                    prev
                      ? {...prev, tab: 'export', statusMsg: null}
                      : null,
                  );
                }}
                className={`min-h-[30px] text-[11px] ${
                  saveCodeModal.tab === 'export'
                    ? 'pixel-btn-primary text-[#fde047]'
                    : 'pixel-btn-secondary'
                }`}>
                Export Code
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  setSaveCodeModal((prev) =>
                    prev
                      ? {...prev, tab: 'import', statusMsg: null}
                      : null,
                  );
                }}
                className={`min-h-[30px] text-[11px] ${
                  saveCodeModal.tab === 'import'
                    ? 'pixel-btn-primary text-[#fde047]'
                    : 'pixel-btn-secondary'
                }`}>
                Import Code
              </button>
            </div>

            {saveCodeModal.tab === 'export' ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] text-blue-100 leading-snug">
                  Copy this compact Base64 code to back up your party, gear,
                  location, and progress across browsers or sandboxed reloads.
                </p>
                {saveCodeModal.exportText ? (
                  <>
                    <textarea
                      ref={exportCodeRef}
                      readOnly
                      rows={4}
                      value={saveCodeModal.exportText}
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full rounded-[4px] bg-[#050b29] border border-white/60 p-2 text-[10px] font-mono text-sky-100 break-all select-all focus:border-[#fde047] focus:outline-none"
                    />
                    <button
                      type="button"
                      autoFocus
                      onClick={handleCopySaveCode}
                      className={`w-full min-h-[36px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                      <PixelHandCursor size={12} />
                      <span>Copy Save Code</span>
                    </button>
                  </>
                ) : (
                  <div className="pixel-subpanel p-3 text-center text-[11px] text-blue-100/80">
                    No active save yet. Start an adventure or switch to Import
                    Code to paste an existing backup.
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] text-blue-100 leading-snug">
                  Paste an exported Alderbrook Guild Save Code (ABG1:...) below
                  to restore and resume your adventure immediately.
                </p>
                <textarea
                  rows={4}
                  autoFocus
                  aria-invalid={saveCodeModal.statusError}
                  placeholder="Paste ABG1:... save code here"
                  value={saveCodeModal.importText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSaveCodeModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            importText: val,
                            statusMsg: null,
                            statusError: false,
                          }
                        : null,
                    );
                  }}
                  className={`w-full rounded-[4px] bg-[#050b29] border p-2 text-[10px] font-mono text-white placeholder:text-blue-300/50 break-all select-text focus:outline-none ${
                    saveCodeModal.statusError
                      ? 'border-red-400 focus:border-red-300'
                      : 'border-white/60 focus:border-[#fde047]'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleImportSaveCode}
                  className={`w-full min-h-[36px] text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                  <PixelHandCursor size={12} />
                  <span>Import &amp; Load Adventure</span>
                </button>
              </div>
            )}

            {saveCodeModal.statusMsg && (
              <div
                role={saveCodeModal.statusError ? 'alert' : 'status'}
                aria-live={saveCodeModal.statusError ? 'assertive' : 'polite'}
                className={`rounded-[4px] px-2.5 py-1.5 text-[10px] font-bold text-center border leading-snug whitespace-normal break-words ${
                  saveCodeModal.statusError
                    ? 'bg-red-950/90 border-red-400 text-red-100'
                    : 'bg-emerald-950/90 border-emerald-400 text-emerald-100'
                }`}>
                {saveCodeModal.statusMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                gameAudio.playMenuNav();
                clearAllGameplayInputs(200);
                setSaveCodeModal(null);
              }}
              className={`w-full min-h-[34px] text-xs ${THEME.ctaSecondary}`}>
              {showTouchControls ? 'Close' : 'Close [Esc]'}
            </button>
          </div>
        </MenuOverlay>
      )}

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
                  clearAllGameplayInputs(200);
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
                  — the Four Crowned Champions! The{' '}
                  <span className="text-[#fde047] font-bold">
                    Guild Boss Rush Arena
                  </span>{' '}
                  is now open in Alderbrook Plaza!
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
                      {bountyProgress.claimedIds.length}/
                      {GUILD_BOUNTIES.filter((b) => !b.repeatable).length}
                      {getTotalRepeatableBountyCompletions(bountyProgress) > 0
                        ? ` (+${getTotalRepeatableBountyCompletions(bountyProgress)}E)`
                        : ''}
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
