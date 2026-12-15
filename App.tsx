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
  COMBAT_AI_CONFIG,
  COMBAT_BALANCE_CONFIG,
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
  BountyDef,
  BountyProgress,
  DungeonGateFocusEvent,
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
  SceneSpawn,
  SecretBossId,
  ShopId,
  SideQuestId,
  SkillDef,
  TeleportRequest,
  TutorialTipsState,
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
import {
  checkFinalBossGate,
  ENCOUNTER_GRACE_SEC,
  getInteractContextPrompt,
  getXpToNextLevel,
  randomInt,
  REGIONAL_SHRINE_BOSSES,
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
    (hero.atk + gearAtk) *
      (hero.atkBuffTurns > 0 ? COMBAT_BALANCE_CONFIG.atkBuffMultiplier : 1),
  );
  const def = Math.round(
    (hero.def + gearDef) *
      (hero.defBuffTurns > 0 ? COMBAT_BALANCE_CONFIG.defBuffMultiplier : 1),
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
  return tpl.region === 1 ? 2 : tpl.region === 2 ? 3 : 4;
}

function getEnemyElementMultipliers(
  tpl: (typeof ENEMY_TEMPLATES)[EnemyArchetype],
): Array<{
  element: ElementType;
  label: string;
  mult: number;
  tag: 'WEAK' | 'RESIST' | 'NORMAL';
}> {
  const weaknesses = tpl.weaknesses ?? [];
  const resistances = tpl.resistances ?? [];
  return ALL_ELEMENTS.map((element) => {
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
  if (bounty.kind === 'chests') return 'Chests Opened';
  return 'Dungeons Cleared';
}

const SHORT_ENEMY_NOUN: Record<EnemyArchetype, string> = {
  slime: 'Slime',
  wolf: 'Wolf',
  goblin: 'Goblin',
  skeleton: 'Skeleton',
  golem: 'Golem',
  drake: 'Drake',
  sea_serpent: 'Serpent',
  kraken_spawn: 'Kraken',
  frost_stalker: 'Stalker',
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
): {
  mult: number;
  tag: 'WEAK' | 'RESIST' | null;
  shieldCracked: boolean;
  shieldBroken: boolean;
  bossChargeDisrupted: boolean;
} {
  const {mult, tag} = getElementMultiplier(enemy, element);
  let shieldCracked = false;
  let shieldBroken = false;
  let bossChargeDisrupted = false;

  if (tag === 'WEAK' && enemy.brokenTurns <= 0 && enemy.shields > 0) {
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
 * Immediately prunes newly defeated enemies from upcoming turn-order slots while
 * keeping `turnCursor` anchored on the currently acting combatant so the Turn-Order
 * Bar stays cleanly synchronized on the exact frame of impact.
 */
function pruneDefeatedFromTurnOrder(
  turnOrder: Array<{side: 'hero' | 'enemy'; id: string}>,
  turnCursor: number,
  enemies: BattleEnemy[],
): {turnOrder: Array<{side: 'hero' | 'enemy'; id: string}>; turnCursor: number} {
  const livingEnemyIds = new Set(
    enemies.filter((e) => e.hp > 0).map((e) => e.uid),
  );
  const nextOrder: Array<{side: 'hero' | 'enemy'; id: string}> = [];
  let nextCursor = 0;

  for (let i = 0; i < turnOrder.length; i++) {
    const entry = turnOrder[i];
    const keep =
      i === turnCursor ||
      entry.side === 'hero' ||
      livingEnemyIds.has(entry.id);
    if (keep) {
      if (i === turnCursor) {
        nextCursor = nextOrder.length;
      }
      nextOrder.push(entry);
    }
  }

  return {
    turnOrder: nextOrder.length > 0 ? nextOrder : turnOrder,
    turnCursor: Math.min(nextCursor, Math.max(0, nextOrder.length - 1)),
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
    lead.maxHp = Math.round(lead.maxHp * 2.1);
    lead.hp = lead.maxHp;
    lead.atk = Math.round(lead.atk * 1.22);
    lead.def = Math.round(lead.def * 1.18);
    lead.goldReward = Math.round(lead.goldReward * 1.9);
    lead.xpReward = Math.round(lead.xpReward * 1.65);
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
  const [armoryTab, setArmoryTab] = useState<'buy' | 'sell'>('buy');
  const [apothecaryQty, setApothecaryQty] = useState<1 | 5>(1);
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
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState<number>(0.75);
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
    style: 'vine' | 'iron' | 'boss';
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
  const [nearDarkCitadel, setNearDarkCitadel] = useState(false);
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
    sprintToggleRef.current = false;
    setSprintToggle(false);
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

  // Immediately clear held movement keys, sprint state & thumbstick vectors on modal open,
  // mode/battle transitions, and returning to EXPLORE (with brief background-interact guard)
  useEffect(() => {
    clearAllGameplayInputs(isExploreInputBlocked ? 0 : 220);
  }, [isExploreInputBlocked, mode, activeDungeon, clearAllGameplayInputs]);

  // Immediately clear held movement keys, sprint state & thumbstick vectors on blur/visibilitychange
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
  const battleTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const saveIndicatorTimerRef = useRef<number | null>(null);
  const regionBannerTimerRef = useRef<number | null>(null);
  const heavyFlashTimerRef = useRef<number | null>(null);
  const delayedFlashTimerRef = useRef<number | null>(null);
  const cutInTimerRef = useRef<number | null>(null);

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
          target.blur();
          return;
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
            mode === 'BOUNTY_BOARD')
        ) {
          gameAudio.playMenuNav();
          clearAllGameplayInputs(260);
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
        clearAllGameplayInputs(200);
        setIsHowToPlayOpen((prev) => !prev);
        return;
      }

      if (isHowToPlayOpen) return;

      // C or I = Guild Ledger: Stats & Gear (Heroes)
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
    setBattleWithTransitionLock,
  ]);

  // Track Total Playtime cleanly while actively playing (pauses during menus/title/victory)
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
      setOpenedSecretWalls([]);
      setUsedDungeonSprings([]);
      setDefeatedMiniBosses([]);
      setClaimedShrines([]);
      setSideQuests({...DEFAULT_SIDE_QUESTS});
      setInspectedMonoliths([]);
      setDefeatedSecretBosses([]);
      setRevealedMapSecrets([]);
      setActiveVehicle('none');
      setShipPos(DEFAULT_SHIP_POS);
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setVehicleStatus({canDockBeach: false, canLandGrass: false});
      setBestiary({});
      setSelectedBestiaryId(null);
      setBountyProgress({
        killsR1: 0,
        killsR2: 0,
        chestsOpened: 0,
        claimedIds: [],
      });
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
      setVictoryCrowned(false);
      setRegion('town');
      setRegionBanner(null);
      clearDungeonGateFeedback();
      setSprintToggle(false);
      playerPosRef.current = {x: 0, z: 9.5, rotY: 0};
      setSceneSpawn({sceneKey: 'overworld', x: 0, z: 9.5, rotY: 0});
      setMapPosSnapshot({x: 0, z: 9.5, rotY: 0});
      setNearDarkCitadel(false);
      preBattleInventoryRef.current = null;
      triggerDangerGrace(ENCOUNTER_GRACE_SEC.innReturn);
      setNearbyInteractable(null);
      setBattle(null);
      setUltimateCutIn(null);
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
    if (battleTimerRef.current) {
      window.clearTimeout(battleTimerRef.current);
      battleTimerRef.current = null;
    }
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

    // Cleanly park any active vehicle back at its safe home dock/meadow if needed
    if (activeVehicle === 'ship') {
      setShipPos(DEFAULT_SHIP_POS);
      setActiveVehicle('none');
    } else if (activeVehicle === 'airship') {
      setAirshipPos(DEFAULT_AIRSHIP_POS);
      setActiveVehicle('none');
    }

    const innCourtyard: PlayerMapPos = {x: 6.8, z: 13.0, rotY: 0};
    clearAllGameplayInputs(220);
    setParty(revivedParty);
    setUsedCampfires([]);
    setActiveDungeon(null);
    setCurrentDungeonRoom(null);
    setNearDarkCitadel(false);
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
      'Returned to Alderbrook Inn! Full HP & MP restored — Gold, XP, gear & pre-battle items kept.',
    );
  }, [activeVehicle, clearAllGameplayInputs, triggerDangerGrace, showToast]);

  const handleResetSaveData = useCallback(() => {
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
    setRegion('town');
    setBattle(null);
    setDialogueState(null);
    setGameState((prev) => ({...prev, status: 'START', level: 1, score: 0}));
    gameAudio.playConfirmSelect();
    showToast('Save data cleared.');
  }, [showToast]);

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
        detail: `Existing Save: ${existing.locationLabel} · Lv${existing.party[0]?.level ?? 1} · ${existing.gold}G · Boss ${existing.defeatedBosses.length}/4`,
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
      usedCampfiresOverride?: string[];
      discoveredCampfiresOverride?: string[];
      regionOverride?: WorldRegionId;
      victoryCrownedOverride?: boolean;
      playerPosOverride?: PlayerMapPos;
      defeatedBossesOverride?: number[];
      battlesWonOverride?: number;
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
      return {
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
        revealedMapSecrets: [...revealedMapSecrets],
        activeDungeon,
        overworldReturnPos: overworldReturnPos
          ? [overworldReturnPos[0], overworldReturnPos[1]]
          : null,
        activeVehicle,
        shipPos: [shipPos[0], shipPos[1]],
        airshipPos: [airshipPos[0], airshipPos[1]],
        bestiary: Object.fromEntries(
          Object.entries(bestiary).map(([k, v]) => [
            k,
            {seen: v.seen, defeated: v.defeated},
          ]),
        ),
        bountyProgress: {
          killsR1: bountyProgress.killsR1,
          killsR2: bountyProgress.killsR2,
          chestsOpened: bountyProgress.chestsOpened,
          claimedIds: [...bountyProgress.claimedIds],
        },
        pinnedBountyId,
        starterChecklist: {...starterChecklist},
        tutorialTips: {...tutorialTips},
        defeatedBosses: [...(opts?.defeatedBossesOverride ?? defeatedBosses)],
        partyPromoted: targetParty.every((h) => Boolean(h.promoted)),
        finalBossGateUnlocked: checkFinalBossGate({
          defeatedBosses: opts?.defeatedBossesOverride ?? defeatedBosses,
          party: targetParty,
        }).unlocked,
        playtimeSec,
        battlesWon: opts?.battlesWonOverride ?? battlesWon,
        victoryCrowned: opts?.victoryCrownedOverride ?? victoryCrowned,
        audioSettings: {
          sfxMuted,
          musicMuted,
          masterVolume,
        },
        region: saveRegion,
        playerPos: {x: srcPos.x, z: srcPos.z, rotY: srcPos.rotY},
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
      playtimeSec,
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
      usedCampfiresOverride?: string[];
      discoveredCampfiresOverride?: string[];
      regionOverride?: WorldRegionId;
      victoryCrownedOverride?: boolean;
      playerPosOverride?: PlayerMapPos;
      defeatedBossesOverride?: number[];
      battlesWonOverride?: number;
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
    });
    setMode('EXPLORE');
    setGameState((prev) => ({...prev, status: 'PLAYING'}));
    setGameKey((prev) => prev + 1);
    gameAudio.playPowerupChime();
    showToast(
      'Victory Crown saved! Keep exploring for remaining Side Quests, Lore Monoliths & Island Secret Bosses!',
    );
  }, [defeatedBosses, saveGameToLocal, showToast]);

  const loadSavedGame = useCallback(
    (explicitData?: LocalSaveData) => {
      const data = explicitData ?? readSaveSync().data ?? savedGameRef.current;
      if (!data) {
        gameAudio.playErrorBuzz();
        setSavedGame(null);
        savedGameRef.current = null;
        showToast('No valid save file found.');
        return;
      }
      setSavedGame(data);
      savedGameRef.current = data;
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
    setApothecaryQty(1);

    const safeParty = data.party.map((h, idx) => ({
      ...h,
      slotIndex: idx,
      promoted: Boolean(h.promoted),
      accessoryId: h.accessoryId ?? null,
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
    const loadedBounties = data.bountyProgress ?? {
      killsR1: 0,
      killsR2: 0,
      chestsOpened: 0,
      claimedIds: [],
    };
    setBountyProgress(loadedBounties);
    if (data.pinnedBountyId !== undefined) {
      setPinnedBountyId(data.pinnedBountyId);
    } else {
      const nextOpen = GUILD_BOUNTIES.find(
        (b) => !loadedBounties.claimedIds.includes(b.id),
      );
      setPinnedBountyId(nextOpen?.id ?? null);
    }
    const loadedBosses = Array.isArray(data.defeatedBosses)
      ? data.defeatedBosses
      : [];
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
    setRegion(data.region ?? 'town');
    setRegionBanner(null);
    clearDungeonGateFeedback();
    playerPosRef.current = safePos;
    setMapPosSnapshot(safePos);
    setNearDarkCitadel(false);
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
    showToast(`Loaded Save · ${data.locationLabel}`);

    if (sdk) {
      sdk.startGame();
    }
  }, [sdk, showToast]);

  // Open compact Export / Import Save Code modal from Start Screen or Pause Menu
  const openSaveCodeModal = useCallback(
    (initialTab: 'export' | 'import') => {
      gameAudio.playMenuNav();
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
    const {data, error} = decodeSaveCode(saveCodeModal.importText);
    if (!data) {
      gameAudio.playErrorBuzz();
      setSaveCodeModal((prev) =>
        prev
          ? {
              ...prev,
              statusMsg: error ?? 'Invalid Save Code.',
              statusError: true,
            }
          : null,
      );
      return;
    }
    const writeRes = writeSaveMultiTier(data);
    const hydrated = writeRes?.data ?? data;
    setSaveCodeModal(null);
    loadSavedGame(hydrated);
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
      // Snapshot pre-battle consumables so Game Over -> Return to Alderbrook Inn restores spent supplies
      preBattleInventoryRef.current = {...inventory};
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
      clearAllGameplayInputs(220);
      clearDungeonGateFeedback();
      dismissTipCallout();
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
      setBattleWithTransitionLock(newBattle, 260);
      setMode('BATTLE');
      gameAudio.playSwordSlash();
    },
    [inventory, clearAllGameplayInputs, setBattleWithTransitionLock],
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
      setBattleWithTransitionLock(
        {
          ...curBattle,
          enemies: updatedEnemies,
          turnOrder: order,
          turnCursor: cursor,
          phase: nextActor?.side === 'hero' ? 'PLAYER_MENU' : 'ENEMY_TURN',
          pendingAction: null,
          vfx: null,
        },
        nextActor?.side === 'hero' ? 170 : 0,
      );
    },
    [
      activatedDungeonSwitches,
      defeatedMiniBosses,
      unlockedDungeonDoors,
      clearAllGameplayInputs,
      setBattleWithTransitionLock,
      triggerDangerGrace,
    ],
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
        gameAudio.playBossChargeTelegraph();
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
        const powerMult = isBossAoe
          ? COMBAT_BALANCE_CONFIG.bossAoePowerMultiplier
          : useSpecial
            ? 1.28
            : 1.0;
        const raw =
          activeEnemy.atk * powerMult * dmgScale - stats.def * 0.55;
        const defendFactor = h.defending
          ? COMBAT_BALANCE_CONFIG.defendDamageMultiplier
          : 1.0;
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

  // Unified post-action resolution timer (advances turn cleanly for both heroes & enemies,
  // preserving full 0.8s 1x / 0.45s 2x Level-4 signature cut-in & particle bursts!)
  const battleHitStopMs = battle?.vfx?.hitStopMs ?? 0;
  const battleCutInMs = battle?.vfx?.isUltimate
    ? (battle.vfx.cutInDurationMs ?? 0)
    : 0;

  useEffect(() => {
    if (mode !== 'BATTLE' || battlePhase !== 'RESOLVING') return;
    if (isGameMenuOpen || isHowToPlayOpen || isPartyMenuOpen || isMapOpen) return;

    const cutInLead = battleCutInMs > 0 ? Math.round(battleCutInMs * 0.82) : 0;
    const timerId = window.setTimeout(() => {
      const curBattle = battleRef.current;
      if (!curBattle || curBattle.phase !== 'RESOLVING') return;
      advanceTurn(partyRef.current, curBattle.enemies, curBattle);
    }, (battleSpeed === 2 ? 410 : 760) + battleHitStopMs + cutInLead);

    battleTimerRef.current = timerId;
    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    battleHitStopMs,
    battleCutInMs,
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

  // Reset command cursor cleanly to Attack on each new hero turn & clear stale enemy hovers
  useEffect(() => {
    if (mode !== 'BATTLE' || !battle) {
      setHoveredBattleEnemyIdx(null);
      return;
    }
    if (battlePhase === 'PLAYER_MENU') {
      setFocusedBattleCmd('attack');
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

      const stats = getHeroTotalStats(activeBattleHero);
      let nextParty = curParty.map((h) => ({...h}));
      let nextEnemies = curBattle.enemies.map((e) => ({...e}));
      let log = '';
      let bossChargeDisrupted = false;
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
        const crit =
          Math.random() < (activeBattleHero.classId === 'rogue' ? 0.3 : 0.14);
        const {
          mult,
          tag,
          shieldCracked,
          shieldBroken,
          bossChargeDisrupted: disrupted,
        } = applyEnemyShieldHit(enemy, 'steel', 1);
        if (disrupted) bossChargeDisrupted = true;
        const breakMult =
          enemy.brokenTurns > 0
            ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
            : 1.0;
        const dmg = Math.max(
          5,
          Math.round(
            (stats.atk *
              (crit ? COMBAT_BALANCE_CONFIG.critBasicMultiplier : 1.02) -
              enemy.def * 0.45 +
              randomInt(-2, 3)) *
              mult *
              breakMult,
          ),
        );
        enemy.hp = Math.max(0, enemy.hp - dmg);
        gameAudio.playSwordSlash();
        const isHeavy = crit || tag === 'WEAK' || shieldBroken;
        if (isHeavy) {
          if (shieldBroken) {
            gameAudio.playShieldBreakShatter();
          } else if (shieldCracked) {
            gameAudio.playShieldCrack();
          } else {
            gameAudio.playWeaknessHit();
          }
          triggerHeavyImpactFlash(
            disrupted
              ? 'rgba(251, 146, 60, 0.42)'
              : shieldBroken
                ? 'rgba(251, 146, 60, 0.32)'
                : 'rgba(253, 224, 71, 0.24)',
          );
        }
        const suffix = disrupted
          ? ' (SHIELD BREAK!)'
          : shieldBroken
            ? ' (SHIELD BREAK!)'
            : crit
              ? ' CRIT!'
              : tag === 'WEAK'
                ? ' (WEAK!)'
                : ' dmg!';
        log = `${activeBattleHero.name} strikes ${enemy.name} for ${dmg}${suffix}`;
        vfx = {
          id: vfxId,
          actorSide: 'hero',
          actorIndex: heroIdx,
          targetSide: 'enemy',
          targetIndex: action.enemyIdx,
          color: isHeavy ? '#fde047' : '#f8fafc',
          kind: 'melee',
          element: 'steel',
          text: disrupted
            ? `CHARGE DISRUPTED! -${dmg}`
            : shieldBroken
              ? `SHIELD BREAK! -${dmg}`
              : crit
                ? `CRIT -${dmg}!`
                : tag === 'WEAK'
                  ? `WEAK! -${dmg}`
                  : `-${dmg}`,
          textColor: isHeavy ? '#fde047' : '#ffffff',
          timestamp: performance.now(),
          impactTier: isHeavy ? 'heavy' : 'normal',
          impactTag:
            shieldBroken || tag === 'WEAK'
              ? 'BREAK'
              : crit
                ? 'CRIT'
                : undefined,
          hitStopMs:
            shieldBroken || crit
              ? battleSpeed === 2
                ? 75
                : 120
              : tag === 'WEAK'
                ? battleSpeed === 2
                  ? 65
                  : 100
                : 0,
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
          let hitWeak = false;
          let shieldCracked = false;
          let shieldBroken = false;
          let hitResist = false;
          const shieldBreakAmt = isUltimate ? 2 : 1;
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const hit = applyEnemyShieldHit(en, sk.element, shieldBreakAmt);
            if (hit.tag === 'WEAK') hitWeak = true;
            if (hit.tag === 'RESIST') hitResist = true;
            if (hit.shieldCracked) shieldCracked = true;
            if (hit.shieldBroken) shieldBroken = true;
            if (hit.bossChargeDisrupted) bossChargeDisrupted = true;
            const breakMult =
              en.brokenTurns > 0
                ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                : 1.0;
            const critMult = crit
              ? COMBAT_BALANCE_CONFIG.critAoeMultiplier
              : 1.0;
            const baseDmg = Math.max(
              8,
              baseStat * sk.power * critMult - en.def * 0.32 + randomInt(-2, 3),
            );
            const dmg = Math.max(6, Math.round(baseDmg * hit.mult * breakMult));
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
            const impactDelaySec = ultFlashDelayMs / 1000;
            if (shieldBroken) {
              gameAudio.playShieldBreakShatter(impactDelaySec);
            } else if (shieldCracked) {
              gameAudio.playShieldCrack(impactDelaySec);
            } else {
              gameAudio.playWeaknessHit(impactDelaySec);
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
                  : shieldBroken
                    ? 'rgba(251, 146, 60, 0.32)'
                    : 'rgba(253, 224, 71, 0.24)',
              isUltimate,
              ultFlashDelayMs,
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
            skillId: sk.id,
            skillName: sk.name,
            cutInDurationMs,
            text: bossChargeDisrupted
              ? `CHARGE DISRUPTED! -${totalHits}`
              : shieldBroken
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
          const {
            mult,
            tag,
            shieldCracked,
            shieldBroken,
            bossChargeDisrupted: disrupted,
          } = applyEnemyShieldHit(enemy, sk.element, isUltimate ? 2 : 1);
          if (disrupted) bossChargeDisrupted = true;
          const breakMult =
            enemy.brokenTurns > 0
              ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
              : 1.0;
          const critMult = crit
            ? COMBAT_BALANCE_CONFIG.critSkillMultiplier
            : 1.0;
          const rawDmg = Math.max(
            9,
            baseStat * sk.power * critMult -
              enemy.def * armorPen +
              randomInt(-2, 3),
          );
          const dmg = Math.max(6, Math.round(rawDmg * mult * breakMult));
          enemy.hp = Math.max(0, enemy.hp - dmg);
          if (sk.element === 'poison') {
            enemy.poisonTurns = 3;
          }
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
          const isHeavy = isUltimate || crit || tag === 'WEAK' || shieldBroken;
          if (isHeavy) {
            const impactDelaySec = ultFlashDelayMs / 1000;
            if (shieldBroken) {
              gameAudio.playShieldBreakShatter(impactDelaySec);
            } else if (shieldCracked) {
              gameAudio.playShieldCrack(impactDelaySec);
            } else {
              gameAudio.playWeaknessHit(impactDelaySec);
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
                  : shieldBroken
                    ? 'rgba(251, 146, 60, 0.32)'
                    : 'rgba(253, 224, 71, 0.24)',
              isUltimate,
              ultFlashDelayMs,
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
            skillId: sk.id,
            skillName: sk.name,
            cutInDurationMs,
            text: bossChargeDisrupted
              ? `CHARGE DISRUPTED! -${dmg}`
              : shieldBroken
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
          let shieldCracked = false;
          let shieldBroken = false;
          nextEnemies.forEach((en) => {
            if (en.hp <= 0) return;
            const hit = applyEnemyShieldHit(en, 'fire', 1);
            if (hit.tag === 'WEAK') hitWeak = true;
            if (hit.shieldCracked) shieldCracked = true;
            if (hit.shieldBroken) shieldBroken = true;
            if (hit.bossChargeDisrupted) bossChargeDisrupted = true;
            const breakMult =
              en.brokenTurns > 0
                ? COMBAT_BALANCE_CONFIG.brokenDamageMultiplier
                : 1.0;
            en.hp = Math.max(
              0,
              en.hp - Math.round(item.power * hit.mult * breakMult),
            );
          });
          gameAudio.playSpellCast();
          const isHeavy = hitWeak || shieldBroken;
          if (isHeavy) {
            if (shieldBroken) {
              gameAudio.playShieldBreakShatter();
            } else if (shieldCracked) {
              gameAudio.playShieldCrack();
            } else {
              gameAudio.playWeaknessHit();
            }
            triggerHeavyImpactFlash(
              bossChargeDisrupted
                ? 'rgba(251, 146, 60, 0.44)'
                : shieldBroken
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
            text: bossChargeDisrupted
              ? 'CHARGE DISRUPTED!'
              : shieldBroken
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

      let nextLogHistory = appendBattleLog(curBattle.logHistory, log);
      if (bossChargeDisrupted) {
        nextLogHistory = appendBattleLog(
          nextLogHistory,
          'Boss charge disrupted!',
        );
      }
      const syncedOrder = pruneDefeatedFromTurnOrder(
        curBattle.turnOrder,
        curBattle.turnCursor,
        nextEnemies,
      );
      const animatingBattle: BattleState = {
        ...curBattle,
        enemies: nextEnemies,
        turnOrder: syncedOrder.turnOrder,
        turnCursor: syncedOrder.turnCursor,
        phase: 'RESOLVING',
        pendingAction: null,
        log: bossChargeDisrupted ? `${log} Boss charge disrupted!` : log,
        logHistory: nextLogHistory,
        vfx,
      };
      setParty(nextParty);
      setBattle(animatingBattle);
    },
    [
      activeBattleHero,
      inventory,
      battleSpeed,
      triggerHeavyImpactFlash,
      triggerUltimateCutIn,
      clearAllGameplayInputs,
      triggerDangerGrace,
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

      const offensiveSkills = unlockedSkills.filter(
        (sk) => sk.kind === 'magic' || sk.kind === 'physical',
      );

      for (const {en: targetEn, idx: targetIdx} of shieldedEnemies) {
        const weakSkills = offensiveSkills.filter((sk) => {
          if (!sk.element || !targetEn.weaknesses.includes(sk.element)) {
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
      //    Prefer BROKEN enemies (1.4x damage) first, then lowest-HP foe to eliminate threats.
      const sortedTargets = [...livingEnemies].sort((a, b) => {
        const brokenDiff =
          Number(b.en.brokenTurns > 0) - Number(a.en.brokenTurns > 0);
        if (brokenDiff !== 0) return brokenDiff;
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
        Boolean(heavyFlash) ||
        battle.phase === 'RESOLVING' ||
        battle.phase === 'ENEMY_TURN';
      const isBattleEndOverlayActive =
        battle.phase === 'VICTORY_BANNER' || gameState.status !== 'PLAYING';
      const isTargetTransitionLocked =
        performance.now() < battleInputLockUntilRef.current;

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
    executeHeroAction,
    setBattleWithTransitionLock,
  ]);

  // ============================================================================
  // DUNGEON TRANSITIONS & INTERACTIONS
  // ============================================================================

  const enterDungeon = useCallback(
    (dungeonId: DungeonId) => {
      const d = DUNGEONS[dungeonId];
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
        (d?.region === 1
          ? 'wilds'
          : d?.region === 2
            ? 'ruins'
            : d?.region === 3
              ? 'ridge'
              : 'town');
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
    [activeDungeon, overworldReturnPos, showToast],
  );

  const handleActivateDungeonSwitch = useCallback(
    (dungeonId: DungeonId, switchId: string) => {
      const d = DUNGEONS[dungeonId];
      if (activatedDungeonSwitches.includes(switchId)) return;
      const sw = d.switches.find((s) => s.id === switchId);
      const nextSwitches = [...activatedDungeonSwitches, switchId];
      setActivatedDungeonSwitches(nextSwitches);
      gameAudio.playStoneGrind();

      const eventId = ++gateFocusIdRef.current;
      const panDurationMs = 2150;
      const emitGateFeedback = (
        targetPos: [number, number],
        style: 'vine' | 'iron' | 'boss',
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
      defeatedMiniBosses,
      unlockedDungeonDoors,
      triggerHeavyImpactFlash,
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
        setApothecaryQty(1);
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
        setStarterChecklist((prev) =>
          prev.bounty ? prev : {...prev, bounty: true},
        );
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
        triggerDangerGrace(ENCOUNTER_GRACE_SEC.campfireRest);
        gameAudio.playCampfireRest();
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
      if (def.kind === 'final_boss_gate') {
        const gate = checkFinalBossGate({
          defeatedBosses,
          party: partyRef.current,
        });
        if (!gate.unlocked) {
          gameAudio.playErrorBuzz();
          setDialogueState({
            speaker: gate.headline,
            role: 'Final Boss Gate · Dark Citadel',
            lines: gate.dialogueLines,
            page: 0,
          });
          setMode('DIALOGUE');
          return;
        }
        if (def.id === 'final_boss_gate_pass') {
          gameAudio.playStoneGrind();
          gameAudio.playPowerupChime();
          triggerHeavyImpactFlash('rgba(253, 224, 71, 0.28)');
          setNearbyInteractable(null);
          setTeleportRequest((prev) => ({
            token: prev.token + 1,
            x: 0,
            z: -290,
          }));
          showToast(
            'Passed through the unsealed Obsidian Gate onto the Dark Citadel plateau!',
          );
          return;
        }
        gameAudio.playConfirmSelect();
        setDialogueState({
          speaker: gate.headline,
          role: 'Dark Citadel Sanctum Gate',
          lines: gate.dialogueLines,
          page: 0,
        });
        setMode('DIALOGUE');
        return;
      }
      if (def.kind === 'boss_shrine' && def.bossRegion) {
        if (def.bossRegion === 4) {
          const gate = checkFinalBossGate({
            defeatedBosses,
            party: partyRef.current,
          });
          if (!gate.unlocked) {
            gameAudio.playErrorBuzz();
            setDialogueState({
              speaker: gate.headline,
              role: 'Final Boss Gate · Dark Citadel',
              lines: gate.dialogueLines,
              page: 0,
            });
            setMode('DIALOGUE');
            return;
          }
        }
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
      // 4. MULTI-STEP CROSS-TOWN NPC SIDE QUESTS & ISLAND/SHRINE MAP HINTS
      if (def.kind === 'npc') {
        if (def.id === 'portmire_npc_2') {
          // Ferryman Rook hints at Frostpeak Isle (NE) & Sunken Atoll (SW)
          revealMapSecrets(['frostpeak_isle', 'sunken_atoll']);
        } else if (def.id === 'portmire_npc_3') {
          // Watchwoman Nera hints at Frostpeak Isle (NE)
          revealMapSecrets(['frostpeak_isle']);
        } else if (def.id === 'ashenwatch_npc_3') {
          // Scribe Orlo hints at mountain-ringed hidden shrines (Skycrest)
          revealMapSecrets(['skycrest_shrine']);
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
      isExploreInputBlocked,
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
      revealMapSecrets,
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
      triggerDangerGrace(ENCOUNTER_GRACE_SEC.fastTravel);
      gameAudio.playPowerupChime();
      setIsMapOpen(false);
      setTeleportRequest((prev) => ({token: prev.token + 1, x, z}));
      showToast(`Fast Traveled to ${label}!`);
    },
    [activeDungeon, activeVehicle, exitDungeon, triggerDangerGrace, showToast],
  );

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
          ? `Not enough Gold for ${safeQty}x ${name} (${totalCost}G)!`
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
        ? `Purchased ${safeQty}x ${name} (-${totalCost}G)!`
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
    const unlockedGateNow = checkFinalBossGate({
      defeatedBosses,
      party: promotedParty,
    }).unlocked;
    if (unlockedGateNow) {
      gameAudio.playStoneGrind();
    }
    gameAudio.playLevelUpFanfare();
    triggerHeavyImpactFlash('rgba(253, 224, 71, 0.36)');
    saveGameToLocal({
      kind: 'auto',
      locationLabel: 'Alderbrook Guild Hall',
      partyOverride: promotedParty,
      regionOverride: 'town',
    });
    if (unlockedGateNow) {
      if (gateBannerTimerRef.current) {
        window.clearTimeout(gateBannerTimerRef.current);
      }
      setGateUnlockBanner({
        id: ++gateFocusIdRef.current,
        title: 'FINAL BOSS GATE UNSEALED!',
        subtitle:
          'All 3 Shrines Cleared & Class Promotion Complete — Dark Citadel & Airship Open!',
        style: 'boss',
      });
      gateBannerTimerRef.current = window.setTimeout(() => {
        setGateUnlockBanner(null);
        gateBannerTimerRef.current = null;
      }, 4200);
    }
    showToast(
      'CLASS PROMOTION COMPLETE! Final Boss Gate UNSEALED & Guild Airship unlocked outside Alderbrook North Gate!',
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
        hp = Math.max(1, Math.round(h.maxHp * 0.55));
      }
      while (hp > 0 && hp < h.maxHp && (potions > 0 || hiPotions > 0)) {
        if (h.maxHp - hp >= 75 && hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + 115);
        } else if (potions > 0) {
          potions -= 1;
          usedPotions += 1;
          hp = Math.min(h.maxHp, hp + 50);
        } else if (hiPotions > 0) {
          hiPotions -= 1;
          usedHiPotions += 1;
          hp = Math.min(h.maxHp, hp + 115);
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

    const nextClaimed = [...bountyProgress.claimedIds, bounty.id];
    setBountyProgress((prev) => ({
      ...prev,
      claimedIds: [...prev.claimedIds, bounty.id],
    }));
    if (pinnedBountyId === bounty.id) {
      const nextUnclaimed = GUILD_BOUNTIES.find(
        (other) => !nextClaimed.includes(other.id),
      );
      setPinnedBountyId(nextUnclaimed?.id ?? null);
    }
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
    !isGameMenuOpen &&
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
  const citadelGateStatus = useMemo(
    () =>
      checkFinalBossGate({
        defeatedBosses,
        party,
        partyPromoted: isPartyPromoted,
      }),
    [defeatedBosses, party, isPartyPromoted],
  );
  const shipUnlocked = defeatedBosses.includes(2);
  const airshipUnlocked = isPartyPromoted;

  const claimableBountyCount = GUILD_BOUNTIES.filter(
    (b) =>
      !bountyProgress.claimedIds.includes(b.id) &&
      getBountyCount(b) >= b.goal,
  ).length;

  const pinnedBounty = useMemo(() => {
    if (!pinnedBountyId) return null;
    if (bountyProgress.claimedIds.includes(pinnedBountyId)) return null;
    return GUILD_BOUNTIES.find((b) => b.id === pinnedBountyId) ?? null;
  }, [pinnedBountyId, bountyProgress.claimedIds]);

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
          openedSecretWalls={openedSecretWalls}
          usedDungeonSprings={usedDungeonSprings}
          defeatedMiniBosses={defeatedMiniBosses}
          party={party}
          battle={battle}
          battleSpeed={battleSpeed}
          highlightedBattleEnemyIdx={activeHighlightedEnemyIdx}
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
          onDungeonRoomChange={handleDungeonRoomChange}
          onApproachingCitadelChange={setNearDarkCitadel}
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

        {/* SINGLE CLEAN PIXEL-ART "MENU" BUTTON IN TOP-LEFT CORNER (Clear of top-right fullscreen icon) */}
        {gameState.status === 'PLAYING' && !isGameMenuOpen && (
          <button
            type="button"
            onClick={() => {
              gameAudio.playMenuNav();
              setIsPartyMenuOpen(false);
              setIsMapOpen(false);
              setMainMenuView('main');
              setFocusedMainMenuKey('resume');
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

        {/* MINI DUNGEON-ROOM HUD INDICATOR (Shows live Room 1/2/3 progression & opens Dungeon Floor Map) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          activeDungeon &&
          currentDungeonRoom &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen &&
          (() => {
            const d = DUNGEONS[activeDungeon];
            const bossDead = defeatedBosses.includes(d.region);
            return (
              <div
                style={{
                  top: 'calc(49px + env(safe-area-inset-top, 0px))',
                  left: 'calc(10px + env(safe-area-inset-left, 0px))',
                }}
                className="absolute z-25 max-w-[min(238px,calc(100vw-92px))]">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playMenuNav();
                    setMapPosSnapshot({...playerPosRef.current});
                    setIsMapOpen(true);
                  }}
                  aria-label={`Dungeon Room ${currentDungeonRoom.index} of ${d.rooms.length}: ${currentDungeonRoom.name}. Open Dungeon Map`}
                  className={`pixel-panel w-full px-2 py-1 text-left flex flex-col gap-1 leading-tight hover:brightness-110 transition-all ${
                    currentDungeonRoom.isBossRoom ? 'border-[#fde047]' : ''
                  }`}>
                  {/* 1-Line Room Title + Number */}
                  <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                    <span className="text-[#fde047] truncate">
                      R{currentDungeonRoom.index}/{d.rooms.length} ·{' '}
                      {currentDungeonRoom.shortName}
                    </span>
                    <span className="text-[8px] text-sky-200 uppercase shrink-0">
                      MAP
                    </span>
                  </div>
                  {/* Crisp 3-Node Connected Pixel Room Progress Strip */}
                  <div className="flex items-center gap-1">
                    {d.rooms.map((rm, idx) => {
                      const isHere = rm.id === currentDungeonRoom.id;
                      const isPassed = rm.index < currentDungeonRoom.index;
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
                            {isBossNode ? (bossDead ? '✓' : '★') : rm.index}
                          </span>
                          {idx < d.rooms.length - 1 && (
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

        {/* COLLAPSIBLE CLASSIC BLUE OBJECTIVE PILL UNDER TOP-LEFT MENU (First 5 min: Starter Checklist -> Active Main Quest + Pinned Bounty) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !activeDungeon &&
          (isStarterChecklistActive || compassObjective || pinnedBounty) &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen &&
          (() => {
            if (isStarterChecklistActive) {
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
                <div
                  style={{
                    top: 'calc(49px + env(safe-area-inset-top, 0px))',
                    left: 'calc(10px + env(safe-area-inset-left, 0px))',
                  }}
                  className="absolute z-25 max-w-[min(234px,calc(100vw-92px))]">
                  {showBountyTracker ? (
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playMenuNav();
                        setShowBountyTracker(false);
                      }}
                      title="Click to collapse Starter Checklist"
                      aria-label={`Collapse Starter Checklist (${starterDoneCount} of 3 complete)`}
                      className={`pixel-panel w-full px-2 py-1 text-left flex flex-col gap-0.5 leading-tight hover:brightness-110 transition-all ${
                        starterAllChecked ? 'border-emerald-300' : 'border-[#fde047]/90'
                      }`}>
                      <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                        <span className="flex items-center gap-1 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 shrink-0 border border-[#060a1f] ${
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
                        <span className="text-[9px] text-blue-200/90 shrink-0 leading-none">
                          [–]
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 pt-0.5 border-t border-white/25">
                        {steps.map((st, idx) => {
                          const isCurrent = idx === nextStepIdx;
                          return (
                            <div
                              key={st.id}
                              className={`flex items-center gap-1 text-[9.5px] leading-tight ${
                                !isCurrent && !starterAllChecked
                                  ? '[@media(max-height:450px)]:hidden'
                                  : ''
                              } ${
                                st.done
                                  ? 'text-emerald-300/90 line-through'
                                  : isCurrent
                                    ? 'text-[#fde047] font-bold'
                                    : 'text-blue-100/85'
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
                      aria-label="Expand Starter Checklist"
                      className="pixel-btn-secondary border-[#fde047]/80 px-2 py-0.5 text-[10px] leading-tight flex items-center gap-1 text-[#fde047]">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 shrink-0 bg-[#fde047] animate-pulse"
                      />
                      <span className="tabular-nums">
                        Steps {starterDoneCount}/3
                      </span>
                      <span className="text-[9px] text-blue-200">[+]</span>
                    </button>
                  )}
                </div>
              );
            }

            // Active Main Quest (+ Compact Pinned Bounty progress bar)
            const prog = pinnedBounty
              ? Math.min(pinnedBounty.goal, getBountyCount(pinnedBounty))
              : 0;
            const isBountyReady = Boolean(
              pinnedBounty && prog >= pinnedBounty.goal,
            );
            const shortBountyLabel = pinnedBounty
              ? getBountyShortLabel(pinnedBounty)
              : null;
            const mainQuestTitle = compassObjective
              ? compassObjective.name
              : victoryCrowned
                ? 'Explore Realm'
                : 'Dark Citadel';
            const mainQuestNav = compassObjective
              ? `${compassObjective.dir} ${compassObjective.dist}m`
              : '';

            return (
              <div
                style={{
                  top: 'calc(49px + env(safe-area-inset-top, 0px))',
                  left: 'calc(10px + env(safe-area-inset-left, 0px))',
                }}
                className="absolute z-25 max-w-[min(234px,calc(100vw-92px))]">
                {showBountyTracker ? (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setShowBountyTracker(false);
                    }}
                    title="Click to collapse Objective Tracker"
                    aria-label={`Hide objective tracker: ${mainQuestTitle}`}
                    className={`pixel-panel w-full px-2 py-1 text-left flex flex-col gap-0.5 leading-tight hover:brightness-110 transition-all ${
                      isBountyReady || canPromote ? 'border-[#fde047]' : ''
                    }`}>
                    <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                      <span className="flex items-center gap-1 min-w-0">
                        <span
                          aria-hidden="true"
                          className="text-[#fde047] text-[9px] shrink-0 leading-none">
                          ★
                        </span>
                        <span className="text-[#fde047] truncate">
                          {mainQuestTitle}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0 text-[9px] leading-none">
                        {mainQuestNav && (
                          <span className="text-sky-200 tabular-nums">
                            {mainQuestNav}
                          </span>
                        )}
                        <span className="text-blue-200/90">[–]</span>
                      </span>
                    </div>
                    {pinnedBounty && shortBountyLabel && (
                      <div className="[@media(max-height:450px)]:hidden flex items-center justify-between gap-1.5 text-[9px] text-blue-100 leading-none pt-0.5 border-t border-white/20">
                        <span className="truncate">
                          {isBountyReady
                            ? 'Ready! Claim at Board'
                            : `${shortBountyLabel}: ${prog}/${pinnedBounty.goal}`}
                        </span>
                        <div className="pixel-bar w-10 h-1.5 shrink-0">
                          <div
                            className={`h-full ${
                              isBountyReady ? 'bg-[#fde047]' : 'bg-emerald-400'
                            }`}
                            style={{
                              width: `${Math.round((prog / Math.max(1, pinnedBounty.goal)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      setShowBountyTracker(true);
                    }}
                    aria-label="Show objective tracker"
                    className={`pixel-btn-secondary px-2 py-0.5 text-[10px] leading-tight flex items-center gap-1 ${
                      isBountyReady || canPromote
                        ? 'border-[#fde047] text-[#fde047]'
                        : ''
                    }`}>
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 shrink-0 ${
                        isBountyReady || canPromote
                          ? 'bg-[#fde047] animate-pulse'
                          : 'bg-sky-400'
                      }`}
                    />
                    <span className="truncate max-w-[116px]">
                      Quest{mainQuestNav ? ` · ${mainQuestNav}` : ''}
                    </span>
                    <span className="text-[9px] text-blue-200">[+]</span>
                  </button>
                )}
              </div>
            );
          })()}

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

        {/* UNMISTAKABLE DUNGEON GATE UNLOCK BANNER ("Vine Gate Unlocked!") */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          gateUnlockBanner &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3 sm:top-[calc(10px+env(safe-area-inset-top,0px))] sm:pl-[132px] sm:pr-[84px] ${
                pinnedBounty || activeDungeon
                  ? 'top-[calc(94px+env(safe-area-inset-top,0px))]'
                  : 'top-[calc(58px+env(safe-area-inset-top,0px))]'
              }`}>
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
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3 sm:top-[calc(10px+env(safe-area-inset-top,0px))] sm:pl-[132px] sm:pr-[84px] ${
                !activeDungeon && isStarterChecklistActive && showBountyTracker
                  ? 'top-[calc(132px+env(safe-area-inset-top,0px))]'
                  : activeDungeon ||
                      (showBountyTracker &&
                        (isStarterChecklistActive ||
                          Boolean(compassObjective) ||
                          Boolean(pinnedBounty)))
                    ? 'top-[calc(94px+env(safe-area-inset-top,0px))]'
                    : 'top-[calc(58px+env(safe-area-inset-top,0px))]'
              }`}>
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

        {/* CLASSIC BLUE REGION ARRIVAL BANNER (Strictly below corner buttons & Objective/Room pill on portrait & >=80px top-right margin on sm+) */}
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
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3 sm:top-[calc(10px+env(safe-area-inset-top,0px))] sm:pl-[132px] sm:pr-[84px] ${
                !activeDungeon && isStarterChecklistActive && showBountyTracker
                  ? 'top-[calc(132px+env(safe-area-inset-top,0px))]'
                  : activeDungeon ||
                      (showBountyTracker &&
                        (isStarterChecklistActive ||
                          Boolean(compassObjective) ||
                          Boolean(pinnedBounty)))
                    ? 'top-[calc(94px+env(safe-area-inset-top,0px))]'
                    : 'top-[calc(76px+env(safe-area-inset-top,0px))]'
              }`}>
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

        {/* TRANSIENT EVENT TOAST ONLY (Zero permanent top HUD clutter, strictly below top corner buttons & Objective/Room pill) */}
        {gameState.status === 'PLAYING' &&
          toastMsg &&
          !gateUnlockBanner &&
          !(
            mode === 'EXPLORE' &&
            activeTipCallout &&
            activeTipCallout.id !== 'battle_break'
          ) &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div
              style={{
                top:
                  mode === 'EXPLORE' &&
                  !activeDungeon &&
                  isStarterChecklistActive &&
                  showBountyTracker
                    ? 'calc(132px + env(safe-area-inset-top, 0px))'
                    : mode === 'EXPLORE' &&
                        (activeDungeon ||
                          (showBountyTracker &&
                            (Boolean(compassObjective) ||
                              Boolean(pinnedBounty))))
                      ? 'calc(94px + env(safe-area-inset-top, 0px))'
                      : 'calc(58px + env(safe-area-inset-top, 0px))',
              }}
              className="pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3">
              <div className="pixel-btn-primary max-w-[min(92vw,36rem)] px-2.5 py-1 text-[11px] leading-snug text-center whitespace-normal break-words">
                {toastMsg}
              </div>
            </div>
          )}

        {/* FINAL BOSS GATE TABLETOP RPG STATUS PANEL (Lists both required checks: All 3 Regional Shrines vs. Class Promotion) */}
        {gameState.status === 'PLAYING' &&
          mode === 'EXPLORE' &&
          !activeDungeon &&
          nearDarkCitadel &&
          !citadelGateStatus.unlocked &&
          !isGameMenuOpen &&
          !isHowToPlayOpen &&
          !isPartyMenuOpen &&
          !isMapOpen && (
            <div
              className={`pointer-events-none absolute inset-x-0 flex justify-center z-25 px-3 ${
                showTouchControls
                  ? 'bottom-[274px] [@media(max-height:450px)]:bottom-[226px]'
                  : nearbyInteractable || activeVehicle !== 'none'
                    ? 'bottom-[68px]'
                    : 'bottom-6'
              }`}>
              <div className="pixel-panel w-full max-w-md px-3 py-2 flex flex-col gap-1.5 border-[#fde047] font-pixel-ui">
                <div className="flex items-center justify-between gap-2 border-b border-white/30 pb-1">
                  <span className="font-pixel-title text-[9px] sm:text-[10px] text-[#fde047]">
                    {citadelGateStatus.headline}
                  </span>
                  <span className="pixel-badge bg-[#3b1224] border-[#fde047]/85 text-[9px] text-[#fde047] font-bold shrink-0">
                    LOCKED ·{' '}
                    {(citadelGateStatus.allShrinesCleared ? 1 : 0) +
                      (citadelGateStatus.classPromotionCompleted ? 1 : 0)}
                    /2 SEALS
                  </span>
                </div>
                {/* The Two Required Gate Conditions */}
                <div className="flex flex-col gap-1 text-[10px] leading-tight">
                  {citadelGateStatus.requirements.map((req) => (
                    <div
                      key={`fbg-req-${req.id}`}
                      className={`rounded-[3px] px-2 py-1 border flex flex-col gap-0.5 ${
                        req.met
                          ? 'bg-emerald-950/75 border-emerald-400/75 text-emerald-100'
                          : 'bg-[#3b1224]/85 border-amber-300/85 text-white'
                      }`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {req.met ? '✓' : '✗'} {req.label}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase shrink-0 ${
                            req.met ? 'text-emerald-300' : 'text-[#fde047]'
                          }`}>
                          {req.statusTag}
                        </span>
                      </div>
                      <span className="text-[9px] text-sky-100/90 whitespace-normal break-words">
                        {req.detail}
                      </span>
                    </div>
                  ))}
                </div>
                {/* Individual Shrine Checklist when any Regional Shrine remains */}
                {!citadelGateStatus.allShrinesCleared && (
                  <div className="grid grid-cols-3 gap-1 text-[9px] leading-tight pt-0.5 border-t border-white/20">
                    {REGIONAL_SHRINE_BOSSES.map((entry) => {
                      const cleared = defeatedBosses.includes(entry.region);
                      return (
                        <div
                          key={`cg-${entry.region}`}
                          className={`rounded-[2px] px-1.5 py-0.5 border text-center truncate font-bold ${
                            cleared
                              ? 'bg-emerald-950/70 border-emerald-400/65 text-emerald-200'
                              : 'bg-[#0b1b59]/85 border-white/40 text-blue-100'
                          }`}>
                          {cleared ? '✓' : '•'} {entry.shrineName.split(' ')[0]}
                        </div>
                      );
                    })}
                  </div>
                )}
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
                                      : nearbyInteractable.kind === 'final_boss_gate'
                                        ? citadelGateStatus.unlocked
                                          ? `${nearbyInteractable.name} · Unsealed`
                                          : `${nearbyInteractable.name} · Sealed`
                                        : nearbyInteractable.kind === 'boss_shrine'
                                          ? nearbyInteractable.bossRegion === 4 &&
                                            !citadelGateStatus.unlocked
                                            ? `${nearbyInteractable.name} · Sealed`
                                            : `Challenge ${nearbyInteractable.name}`
                                        : nearbyInteractable.kind === 'guild_master'
                                          ? canPromote
                                            ? 'Promote Guild (Guild Master Vance)'
                                            : 'Guild Master Vance · Class Promotion'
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
                      activated:
                        nearbyInteractable.kind === 'final_boss_gate'
                          ? citadelGateStatus.unlocked
                          : Boolean(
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

            // Top slim royal-blue Action Banner (compact 3-line battle log OR selected skill/item description)
            const recentBattleLog = (
              battle.logHistory.length > 0 ? battle.logHistory : [battle.log]
            ).slice(-3);
            let bannerContent: React.ReactNode = (
              <div className="flex flex-col items-center gap-0.5 leading-tight">
                {recentBattleLog.map((line, idx) => {
                  const isLatest = idx === recentBattleLog.length - 1;
                  const isChargeDisrupt = line === 'Boss charge disrupted!';
                  return (
                    <div
                      key={`${idx}-${line.slice(0, 18)}`}
                      className={
                        isLatest
                          ? isChargeDisrupt
                            ? 'text-[#fde047] font-bold'
                            : 'text-white font-bold'
                          : isChargeDisrupt
                            ? '[@media(max-height:450px)]:hidden text-[10px] text-[#fde047] font-bold'
                            : '[@media(max-height:450px)]:hidden text-[10px] text-sky-200/80 font-medium'
                      }>
                      {isChargeDisrupt ? `★ ${line}` : line}
                    </div>
                  );
                })}
              </div>
            );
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
                    label: 'Skill',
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
                    label: 'Item',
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

                {/* ONE-TIME FIRST BATTLE (TURN 1) SHIELD & WEAKNESS TIP CALLOUT */}
                {activeTipCallout?.id === 'battle_break' &&
                  battle.phase !== 'VICTORY_BANNER' &&
                  !ultimateCutIn && (
                    <div className="pointer-events-none absolute inset-x-0 z-[27] flex justify-center top-[calc(102px+env(safe-area-inset-top,0px))] sm:top-[calc(58px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:top-[calc(48px+env(safe-area-inset-top,0px))] px-2.5 sm:pl-[132px] sm:pr-[84px]">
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
                        onClick={() => {
                          gameAudio.playConfirmSelect();
                          clearAllGameplayInputs(260);
                          triggerDangerGrace(ENCOUNTER_GRACE_SEC.battleWin);
                          setBattle(null);
                          setMode('EXPLORE');
                        }}
                        className={`w-full min-h-[34px] px-2.5 py-1 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                        <PixelHandCursor size={13} />
                        <span>
                          {showTouchControls ? 'Continue' : 'Continue [Esc]'}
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
                  {/* Tiny Unobtrusive Strip: Turn Order (with enemy letter suffixes & hover-to-highlight) + Auto + 1x/2x */}
                  <div
                    className={`pointer-events-auto w-full flex items-center justify-between gap-1.5 px-1 ${
                      isSubmenuOpen ? 'max-w-3xl' : 'max-w-[668px]'
                    }`}>
                    <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                      <span className="text-[9px] font-bold text-blue-100/90 shrink-0">
                        ORDER
                      </span>
                      {upcomingTurnActors.map((act) => {
                        const isEnemyActor = act.enemyIdx !== null;
                        const isHighlighted =
                          isEnemyActor &&
                          activeHighlightedEnemyIdx === act.enemyIdx;
                        const pillCls = `px-1.5 py-0 rounded-[3px] text-[9px] font-bold whitespace-nowrap border leading-tight inline-flex items-center gap-1 transition-colors ${
                          isHighlighted
                            ? 'bg-[#2a59d9] text-[#fde047] border-[#fde047] shadow-[0_0_8px_rgba(253,224,71,0.55)]'
                            : act.isBroken
                              ? 'bg-amber-950/90 text-amber-200 border-amber-300 border-dashed'
                              : act.isCurrent
                                ? 'bg-[#2f65e8] text-[#fde047] border-white'
                                : act.isCharging
                                  ? 'bg-[#7c1d1d]/95 text-[#fde047] border-amber-300'
                                  : act.side === 'hero'
                                    ? 'bg-[#0b1b59]/90 text-white border-white/55'
                                    : 'bg-[#5c1424]/90 text-red-100 border-red-200/65 hover:border-[#fde047]'
                        }`;
                        const pillTitle = act.isBroken
                          ? `${act.fullName} — BROKEN (Turn Skipped)`
                          : act.isCharging
                            ? `${act.fullName} — Charging AoE Attack`
                            : act.fullName;

                        if (isEnemyActor) {
                          const targetIdx = act.enemyIdx!;
                          return (
                            <button
                              key={act.key}
                              type="button"
                              title={pillTitle}
                              onMouseEnter={() =>
                                setHoveredBattleEnemyIdx(targetIdx)
                              }
                              onMouseLeave={() =>
                                setHoveredBattleEnemyIdx(null)
                              }
                              onFocus={() =>
                                setHoveredBattleEnemyIdx(targetIdx)
                              }
                              onBlur={() => setHoveredBattleEnemyIdx(null)}
                              onClick={() => {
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
                                    battle.pendingAction?.type === 'skill' &&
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
                                  act.isBroken ? 'line-through opacity-85' : ''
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
                          );
                        }

                        return (
                          <span
                            key={act.key}
                            title={pillTitle}
                            className={pillCls}>
                            <span>{act.name}</span>
                          </span>
                        );
                      })}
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

                  {/* Two Compact Royal-Blue Windows: Balanced 4-Row Party Status (Left) + Command / List (Right) */}
                  <div
                    className={`pointer-events-auto w-full flex items-stretch gap-1.5 ${
                      isSubmenuOpen ? 'max-w-3xl' : 'max-w-[668px]'
                    }`}>
                    {/* WINDOW A: BALANCED 4-ROW PARTY STATUS GRID (Hero names sit right beside proportional HP & MP bars with zero wide horizontal gaps) */}
                    <div
                      className={`pixel-panel flex-1 min-w-0 px-2 sm:px-2.5 py-1 flex flex-col justify-between gap-0.5 overflow-hidden ${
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
                            className={`grid grid-cols-[minmax(52px,68px)_minmax(0,1.25fr)_minmax(0,1fr)] sm:grid-cols-[minmax(68px,86px)_minmax(0,1.22fr)_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5 px-1.5 py-0.5 rounded-[3px] leading-none min-w-0 ${
                              h.hp <= 0
                                ? 'opacity-55 text-red-200'
                                : isTurn
                                  ? 'bg-[#2c59d6]/80 text-[#fde047]'
                                  : 'text-white'
                            }`}>
                            {/* Col 1: Hero Name (snug against HP column) */}
                            <div className="min-w-0 flex items-center gap-1">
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

                            {/* Col 2: Proportional HP Bar + Exact Numbers */}
                            <div className="min-w-0 flex items-center gap-1 sm:gap-1.5">
                              <span className="text-[8px] sm:text-[9px] font-bold text-[#86efac] shrink-0">
                                HP
                              </span>
                              <div className="pixel-bar flex-1 h-2 min-w-[24px]">
                                <div
                                  className={`h-full ${
                                    hpPct < 30
                                      ? 'bg-red-400'
                                      : 'bg-emerald-400'
                                  }`}
                                  style={{width: `${hpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-white tabular-nums shrink-0 min-w-[38px] sm:min-w-[44px] text-right">
                                {h.hp}/{h.maxHp}
                              </span>
                            </div>

                            {/* Col 3: Proportional MP Bar + Exact Numbers */}
                            <div className="min-w-0 flex items-center gap-1 sm:gap-1.5">
                              <span className="text-[8px] sm:text-[9px] font-bold text-[#7dd3fc] shrink-0">
                                MP
                              </span>
                              <div className="hidden min-[380px]:block pixel-bar flex-1 h-2 min-w-[20px]">
                                <div
                                  className="h-full bg-sky-400"
                                  style={{width: `${mpPct}%`}}
                                />
                              </div>
                              <span className="text-[9px] sm:text-[10px] font-bold text-sky-100 tabular-nums shrink-0 min-w-[30px] sm:min-w-[36px] text-right">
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
                                      setBattleWithTransitionLock({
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[46vh] overflow-y-auto pr-0.5">
                    {ARMORY_GEAR.filter(
                      (g) => !g.shops || g.shops.includes(activeShop.shopId),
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
                          className={`group rounded-[4px] p-2 text-left border transition-colors flex flex-col justify-between gap-1 ${
                            alderbrookLocked
                              ? 'bg-[#0c1638]/80 border-sky-300/35 opacity-70 cursor-not-allowed'
                              : equipped
                                ? 'bg-[#19428a] border-white'
                                : 'bg-[#08154d]/85 hover:bg-[#1b3ca1] border-white/55 hover:border-white'
                          }`}>
                          <div>
                            <div className="flex justify-between items-start text-[11px] font-bold gap-1.5 leading-tight">
                              <span className="flex items-start gap-1 text-white min-w-0">
                                {!alderbrookLocked && (
                                  <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex shrink-0 mt-0.5">
                                    <PixelHandCursor size={11} />
                                  </span>
                                )}
                                <span className="whitespace-normal break-words">
                                  {gear.name}{' '}
                                  <span className="text-[9px] uppercase text-blue-200">
                                    {gear.slot.slice(0, 3)}
                                  </span>
                                </span>
                              </span>
                              <span className="text-[#fde047] shrink-0">
                                {alderbrookLocked
                                  ? `Shrine ${gear.alderbrookUnlockShrines}`
                                  : equipped
                                    ? 'Eq'
                                    : `${gear.cost}G`}
                              </span>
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
                  const isPinned = !claimed && pinnedBountyId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-[4px] px-2.5 py-2 border flex items-center justify-between gap-2 ${
                        claimed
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
                          <span className="text-[10px] text-blue-100 tabular-nums">
                            ({progress}/{b.goal})
                          </span>
                          {isPinned && (
                            <span className="rounded-[2px] bg-[#244ec4] border border-[#fde047] px-1 py-0 text-[8px] font-bold text-[#fde047] uppercase leading-tight">
                              PINNED
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-blue-100/90 mt-0.5">
                          {b.description}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-300 mt-0.5">
                          {b.rewardSummary}
                        </div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        {claimed ? (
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
                        className={`shrink-0 px-2 py-1 text-[11px] leading-none tabular-nums ${
                          canAfford
                            ? 'pixel-btn-primary text-[#fde047]'
                            : 'pixel-btn-secondary text-red-200'
                        }`}>
                        {buyQty > 1 ? `x${buyQty} · ${totalCost}G` : `${totalCost}G`}
                      </span>
                    </button>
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
      {/* SLEEK GUILD LEDGER MODAL (Stats, Gear, Formation & Bestiary)         */}
      {/* ==================================================================== */}
      {gameState.status === 'PLAYING' &&
        isPartyMenuOpen &&
        inspectedHero &&
        inspectedStats &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={38}>
            <div
              className={`pixel-panel pixel-scroll w-full ${
                partyModalTab === 'bestiary' ? 'max-w-2xl' : 'max-w-xl'
              } max-h-[calc(100dvh-64px)] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] overflow-y-auto p-2 sm:p-2.5 [@media(max-height:450px)]:p-1.5 flex flex-col gap-1.5 font-pixel-ui`}>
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
                <div className="pixel-scroll flex flex-col gap-1.5 max-h-[54vh] overflow-y-auto pr-1">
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
                <div className="pixel-scroll flex flex-col gap-1.5 max-h-[54vh] overflow-y-auto pr-1">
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
                <div className="grid grid-cols-1 md:grid-cols-[1.1fr_1fr] gap-2 items-start">
                  {/* LEFT: Scrollable Bestiary Roster (Click any discovered enemy to inspect) */}
                  <div className="pixel-scroll flex flex-col gap-1 max-h-[26vh] md:max-h-[54vh] overflow-y-auto pr-1 order-2 md:order-1">
                    {Object.values(ENEMY_TEMPLATES).map((tpl) => {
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
                                : tpl.isBoss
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
                                  {tpl.isBoss ? ' ★' : ''}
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
                                  HP {tpl.maxHp} · ATK {tpl.atk} · DEF {tpl.def}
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

                  {/* RIGHT: Compact Discovered Enemy Side Card (Exact Elemental Multipliers, Shield Count & Drop Rates) */}
                  <div className="pixel-subpanel p-2.5 flex flex-col gap-2 order-1 md:order-2">
                    {activeBestiaryEntry && bestiary[activeBestiaryEntry.id] ? (
                      (() => {
                        const tpl = activeBestiaryEntry;
                        const rec = bestiary[tpl.id];
                        const maxShields = getEnemyMaxShields(tpl);
                        const elemMults = getEnemyElementMultipliers(tpl);
                        const dropInfo = getEnemyDropInfo(tpl);
                        return (
                          <>
                            {/* Monster Identity & Shield Count */}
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
                                    {tpl.isBoss ? ' · Boss' : ''}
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

                            {/* Compact Core Stats Row */}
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

                            {/* Exact Elemental Multipliers Grid (All 5 Elements) */}
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between text-[9px] font-bold text-blue-100 uppercase tracking-wide">
                                <span>Elemental Multipliers</span>
                                <span className="text-amber-200 normal-case">
                                  Broken: {COMBAT_BALANCE_CONFIG.brokenDamageMultiplier}x DMG
                                </span>
                              </div>
                              <div className="grid grid-cols-5 gap-1">
                                {elemMults.map((em) => (
                                  <div
                                    key={em.element}
                                    className={`rounded-[3px] px-1 py-1 border flex flex-col items-center gap-0.5 leading-none ${
                                      em.tag === 'WEAK'
                                        ? 'bg-amber-950/75 border-[#fde047] text-[#fde047]'
                                        : em.tag === 'RESIST'
                                          ? 'bg-indigo-950/80 border-indigo-400/60 text-indigo-200'
                                          : 'bg-[#060f38] border-white/25 text-blue-100'
                                    }`}>
                                    <ElementPixelIcon
                                      element={em.element}
                                      size={11}
                                    />
                                    <span className="text-[8px] font-bold">
                                      {em.label}
                                    </span>
                                    <span className="text-[10px] font-bold tabular-nums">
                                      {em.mult === 1 ? '1.0x' : `${em.mult}x`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Rewards & Exact Drop Rates */}
                            <div className="flex flex-col gap-1 border-t border-white/25 pt-1.5">
                              <div className="flex items-center justify-between gap-1 text-[9px] font-bold">
                                <span className="text-blue-100 uppercase tracking-wide">
                                  Drop Rates ({dropInfo.overallChancePct}% Loot)
                                </span>
                                <span className="text-[#fde047] tabular-nums">
                                  +{tpl.goldReward}G · +{tpl.xpReward} XP
                                </span>
                              </div>
                              {dropInfo.guaranteedDrops.length > 0 && (
                                <div className="rounded-[3px] bg-amber-950/65 border border-[#fde047]/80 px-2 py-1 text-[10px] flex items-center justify-between gap-1.5">
                                  <span className="font-bold text-[#fde047] truncate">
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
                        Encounter monsters across the frontiers to record their
                        exact elemental multipliers, Shield count, and item drop
                        rates here.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Compact 4-Hero Tabs (Tight vertical rhythm so Heroes tab fits cleanly without scrolling on 16:9 screens) */}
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
                          className={`rounded-[4px] px-1.5 py-0.5 text-left border-2 transition-colors ${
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
                                size={18}
                              />
                            </span>
                            <div className="min-w-0 flex-1 leading-none">
                              <div className="text-[11px] font-bold text-white truncate">
                                {h.name}
                              </div>
                              <div className="text-[9px] text-[#fde047] truncate">
                                L{h.level} {i === 0 ? '★ Lead' : `#${i + 1}`}
                              </div>
                            </div>
                          </div>
                          <div className="pixel-bar mt-0.5 w-full h-1.5">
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {/* LEFT: Identity + Clear Formation Controls + Vitals + High-Contrast Stats + Skills */}
                    <div className="pixel-subpanel p-1.5 sm:p-2 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-bold text-[#fde047] truncate">
                            {inspectedHero.name}{' '}
                            <span className="text-blue-100 font-semibold">
                              Lv{inspectedHero.level}{' '}
                              {getHeroClassName(inspectedHero)}
                            </span>
                            {inspectedHero.promoted && (
                              <span className="ml-1 text-[9px] text-fuchsia-200">
                                ★
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-sky-200 font-semibold leading-none mt-0.5">
                            XP {inspectedHero.xp}/{inspectedHero.xpToNext} · Slot #{partySheetHeroIdx + 1}
                          </div>
                        </div>
                        {mode !== 'BATTLE' && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-pressed={partySheetHeroIdx === 0}
                              title={
                                partySheetHeroIdx === 0
                                  ? 'Current Party Leader (Walks in front during exploration)'
                                  : `Set ${inspectedHero.name} as Party Leader (Slot 1)`
                              }
                              onClick={() => {
                                if (partySheetHeroIdx > 0) {
                                  handleSetPartyLeader(partySheetHeroIdx);
                                }
                              }}
                              className={`px-1.5 py-0.5 text-[10px] leading-tight ${
                                partySheetHeroIdx === 0
                                  ? 'rounded-[4px] bg-[#163b2a] border border-[#fde047] text-[#fde047] font-bold cursor-default'
                                  : 'pixel-btn-primary text-[#fef08a]'
                              }`}>
                              {partySheetHeroIdx === 0
                                ? '★ Leader'
                                : 'Set Leader'}
                            </button>
                            <div className="inline-flex items-center gap-0.5 rounded-[4px] bg-[#060f38] border border-white/45 px-1 py-0.5">
                              <span className="text-[9px] font-bold text-sky-200 px-0.5">
                                Order
                              </span>
                              <button
                                type="button"
                                disabled={partySheetHeroIdx === 0}
                                title={
                                  partySheetHeroIdx === 0
                                    ? 'Already first in party order'
                                    : `Move ${inspectedHero.name} earlier (Slot #${partySheetHeroIdx + 1} -> #${partySheetHeroIdx})`
                                }
                                aria-label="Move hero earlier in party order"
                                onClick={() =>
                                  handleMoveHeroFormation(partySheetHeroIdx, -1)
                                }
                                className="pixel-btn-secondary px-1.5 py-0 text-[10px] leading-tight">
                                &lt;
                              </button>
                              <button
                                type="button"
                                disabled={partySheetHeroIdx === party.length - 1}
                                title={
                                  partySheetHeroIdx === party.length - 1
                                    ? 'Already last in party order'
                                    : `Move ${inspectedHero.name} later (Slot #${partySheetHeroIdx + 1} -> #${partySheetHeroIdx + 2})`
                                }
                                aria-label="Move hero later in party order"
                                onClick={() =>
                                  handleMoveHeroFormation(partySheetHeroIdx, 1)
                                }
                                className="pixel-btn-secondary px-1.5 py-0 text-[10px] leading-tight">
                                &gt;
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Slim HP/MP Bars */}
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <div>
                          <div className="flex justify-between leading-none">
                            <span className="text-[#86efac] font-bold">HP</span>
                            <span className="font-bold text-white tabular-nums">
                              {inspectedHero.hp}/{inspectedHero.maxHp}
                            </span>
                          </div>
                          <div className="pixel-bar mt-0.5 h-1.5">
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
                            <span className="text-[#7dd3fc] font-bold">MP</span>
                            <span className="font-bold text-sky-100 tabular-nums">
                              {inspectedHero.mp}/{inspectedHero.maxMp}
                            </span>
                          </div>
                          <div className="pixel-bar mt-0.5 h-1.5">
                            <div
                              className="h-full bg-sky-400"
                              style={{
                                width: `${Math.round((inspectedHero.mp / Math.max(1, inspectedHero.maxMp)) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 4-Column High-Contrast Stats Row */}
                      <div className="grid grid-cols-4 gap-1 text-center">
                        <div className="rounded-[3px] bg-[#071036] border border-[#ff9b9b]/55 py-0.5">
                          <div className="text-[10px] font-bold tracking-wider text-[#ff9b9b] leading-none">
                            ATK
                          </div>
                          <div className="text-xs font-bold text-white tabular-nums leading-tight">
                            {inspectedStats.atk}
                          </div>
                        </div>
                        <div className="rounded-[3px] bg-[#071036] border border-[#7dd3fc]/55 py-0.5">
                          <div className="text-[10px] font-bold tracking-wider text-[#7dd3fc] leading-none">
                            DEF
                          </div>
                          <div className="text-xs font-bold text-white tabular-nums leading-tight">
                            {inspectedStats.def}
                          </div>
                        </div>
                        <div className="rounded-[3px] bg-[#071036] border border-[#e9b5ff]/55 py-0.5">
                          <div className="text-[10px] font-bold tracking-wider text-[#e9b5ff] leading-none">
                            MAG
                          </div>
                          <div className="text-xs font-bold text-white tabular-nums leading-tight">
                            {inspectedStats.mag}
                          </div>
                        </div>
                        <div className="rounded-[3px] bg-[#071036] border border-[#fef08a]/65 py-0.5">
                          <div className="text-[10px] font-bold tracking-wider text-[#fef08a] leading-none">
                            SPD
                          </div>
                          <div className="text-xs font-bold text-white tabular-nums leading-tight">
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
                              className={`rounded-[3px] border px-2 py-0.5 leading-tight ${
                                unlocked
                                  ? 'bg-[#071036] border-white/40'
                                  : 'bg-[#071036]/75 border-indigo-300/45'
                              }`}>
                              <div className="flex justify-between text-[11px] font-bold text-[#fde047]">
                                <span>{sk.name}</span>
                                <span
                                  className={
                                    unlocked
                                      ? 'text-[#7dd3fc]'
                                      : 'text-[#c7d2fe]'
                                  }>
                                  {unlocked
                                    ? `${sk.mpCost} MP`
                                    : `Lv ${sk.unlockLevel}`}
                                </span>
                              </div>
                              <div className="text-[10px] text-blue-50 leading-snug whitespace-normal break-words">
                                {sk.description}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* RIGHT: High-Contrast 3 Gear Slots + Stash + Compact Supplies */}
                    <div className="pixel-subpanel p-1.5 sm:p-2 flex flex-col justify-between gap-1.5">
                      <div className="flex flex-col gap-1">
                        {[
                          {
                            slot: 'weapon' as const,
                            label: 'WPN',
                            badgeCls:
                              'bg-[#4a1520] border-[#ff9b9b] text-[#ffd4d4]',
                            gear: inspectedStats.weapon,
                            fallback: 'Starter Weapon',
                          },
                          {
                            slot: 'armor' as const,
                            label: 'ARM',
                            badgeCls:
                              'bg-[#103057] border-[#7dd3fc] text-[#d6f2ff]',
                            gear: inspectedStats.armor,
                            fallback: 'Cloth Tunic',
                          },
                          {
                            slot: 'accessory' as const,
                            label: 'RLC',
                            badgeCls:
                              'bg-[#103828] border-[#6ee7b7] text-[#d1fae5]',
                            gear: inspectedStats.accessory,
                            fallback: 'Empty Relic',
                          },
                        ].map((row) => (
                          <div
                            key={row.slot}
                            className="rounded-[3px] bg-[#071036] border border-white/40 px-2 py-1 flex items-center justify-between gap-1.5">
                            <div className="min-w-0 flex items-center gap-1.5 leading-tight">
                              <span
                                className={`shrink-0 rounded-[2px] border px-1 py-0 text-[9px] font-bold tracking-wider ${row.badgeCls}`}>
                                {row.label}
                              </span>
                              <span
                                className={`text-[11px] font-bold truncate ${
                                  row.gear ? 'text-white' : 'text-[#cbd8f7]'
                                }`}>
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
                        <div className="pt-0.5">
                          <div className="text-[10px] font-bold text-[#fde047] mb-1">
                            Stash ({stashedGearList.reduce((s, g) => s + (gearStash[g.id] ?? 0), 0)})
                          </div>
                          {stashedGearList.length === 0 ? (
                            <div className="rounded-[3px] bg-[#071036] border border-white/30 px-2 py-1 text-[10px] text-[#cbd8f7]">
                              No spare gear in stash.
                            </div>
                          ) : (
                            <div className="pixel-scroll flex flex-col gap-1 max-h-24 overflow-y-auto pr-0.5">
                              {stashedGearList.map((gear) => (
                                <div
                                  key={gear.id}
                                  className="rounded-[3px] bg-[#071036] border border-white/35 px-2 py-1 flex items-center justify-between gap-1.5">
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
                                          ? 'pixel-btn-secondary'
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
                        <div className="border-t border-white/30 pt-1.5 flex flex-col gap-1">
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
                              className="min-h-[28px] pixel-btn-secondary bg-[#123328] border-emerald-400 text-[10px]">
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
                              className="min-h-[28px] pixel-btn-secondary bg-[#143757] border-sky-400 text-[10px]">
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
                              className="min-h-[28px] pixel-btn-secondary bg-[#3d2d11] border-[#f5c451] text-[10px]">
                              Rev ({inventory.feather ?? 0})
                            </button>
                            <button
                              type="button"
                              onClick={handleAutoHealParty}
                              className="min-h-[28px] pixel-btn-primary text-[10px]">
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
            party={party}
            isPartyPromoted={isPartyPromoted}
            openedChests={openedChests}
            usedCampfires={usedCampfires}
            claimedShrines={claimedShrines}
            sideQuests={sideQuests}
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
                claimableBountyCount > 0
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
                setFocusedMainMenuKey('audio');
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
              key: 'audio',
              label: 'Audio',
              rightTag: isAllAudioMuted ? 'Off' : 'On',
              autoFocus: true,
              onClick: toggleAllAudioMute,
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
              key: 'assist',
              label: 'Assist Mode',
              rightTag: assistOn ? 'On' : 'Off',
              onClick: () => {
                gameAudio.playMenuNav();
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
                    ? `Current Save: ${savedGame.locationLabel} · Lv${savedGame.party[0]?.level ?? 1} · ${savedGame.gold}G`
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
                        <span className="pixel-badge bg-[#0b1b59] border-[#fde047]/80 text-[#fde047] font-bold text-[11px] tabular-nums leading-tight">
                          {gold}G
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
                          <span className="text-sky-200 text-[9px]">
                            Lv{savedGame.party[0]?.level ?? 1} · {savedGame.gold}
                            G · Bosses {savedGame.defeatedBosses.length}/4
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
                  className="w-full rounded-[4px] bg-[#050b29] border border-white/60 p-2 text-[10px] font-mono text-white placeholder:text-blue-300/50 break-all select-text focus:border-[#fde047] focus:outline-none"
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
                className={`rounded-[4px] px-2.5 py-1.5 text-[10px] font-bold text-center border ${
                  saveCodeModal.statusError
                    ? 'bg-red-950/85 border-red-400 text-red-200'
                    : 'bg-emerald-950/85 border-emerald-400 text-emerald-200'
                }`}>
                {saveCodeModal.statusMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                gameAudio.playMenuNav();
                setSaveCodeModal(null);
              }}
              className={`w-full min-h-[34px] text-xs ${THEME.ctaSecondary}`}>
              Close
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
