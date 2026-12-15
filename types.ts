// tslint:disable
/* eslint-disable */

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

// ============================================================================
// ALDERBROOK GUILD — RPG TYPES
// ============================================================================

export type HeroClassId =
  | 'fighter'
  | 'mage'
  | 'cleric'
  | 'rogue'
  | 'paladin'
  | 'ranger';

export type SkillTarget =
  | 'single_enemy'
  | 'all_enemies'
  | 'single_ally'
  | 'all_allies';

export type SkillKind = 'physical' | 'magic' | 'heal' | 'buff';

export type ElementType = 'fire' | 'ice' | 'holy' | 'poison' | 'steel';

export interface SkillDef {
  id: string;
  name: string;
  mpCost: number;
  power: number;
  kind: SkillKind;
  target: SkillTarget;
  element?: ElementType;
  unlockLevel?: number;
  vfxColor: string;
  description: string;
}

export interface PromotionBonus {
  hp: number;
  mp: number;
  atk: number;
  def: number;
  mag: number;
  spd: number;
}

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  promotedName: string;
  role: string;
  promotedRole: string;
  summary: string;
  promotionSummary: string;
  promotionBonus: PromotionBonus;
  defaultTunic: string;
  defaultPants: string;
  toolType: 'none' | 'sword' | 'pickaxe';
  accessory: 'helm' | 'wizardHat' | 'hood' | 'circlet' | 'crest' | 'quiver';
  baseHp: number;
  baseMp: number;
  baseAtk: number;
  baseDef: number;
  baseMag: number;
  baseSpd: number;
  growthHp: number;
  growthMp: number;
  growthAtk: number;
  growthDef: number;
  growthMag: number;
  growthSpd: number;
  skills: [SkillDef, SkillDef, SkillDef];
}

export type ShopId =
  | 'alderbrook_armory'
  | 'briargate_fletcher'
  | 'portmire_relics'
  | 'ashenwatch_smithy'
  | 'alderbrook_apothecary'
  | 'ashenwatch_apothecary';

export interface GearDef {
  id: string;
  name: string;
  slot: 'weapon' | 'armor' | 'accessory';
  cost: number;
  atkBonus: number;
  defBonus: number;
  magBonus: number;
  hpBonus: number;
  mpBonus?: number;
  spdBonus?: number;
  shops?: ShopId[];
  /** Optional minimum regional shrines cleared before this gear stocks in Alderbrook Armory. */
  alderbrookUnlockShrines?: number;
  promotedOnly?: boolean;
  recommendedClasses?: HeroClassId[];
  description: string;
}

export interface ConsumableDef {
  id: string;
  name: string;
  cost: number;
  kind: 'heal_hp' | 'heal_mp' | 'revive' | 'bomb';
  power: number;
  shops?: ShopId[];
  description: string;
}

export interface HeroMember {
  id: string;
  slotIndex: number;
  name: string;
  classId: HeroClassId;
  promoted?: boolean;
  skinColor: string;
  tunicColor: string;
  pantsColor: string;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  def: number;
  mag: number;
  spd: number;
  weaponId: string | null;
  armorId: string | null;
  accessoryId: string | null;
  defending: boolean;
  atkBuffTurns: number;
  defBuffTurns: number;
}

export type VehicleId = 'none' | 'ship' | 'airship';

export type EnemyArchetype =
  | 'slime'
  | 'wolf'
  | 'goblin'
  | 'skeleton'
  | 'golem'
  | 'drake'
  | 'sea_serpent'
  | 'kraken_spawn'
  | 'frost_stalker'
  | 'moss_boss'
  | 'warlord_boss'
  | 'wyvern_boss'
  | 'overlord_boss'
  | 'frost_sovereign_boss'
  | 'abyssal_leviathan_boss';

export type SideQuestId =
  | 'quest_ancient_crest'
  | 'quest_ember_draught'
  | 'quest_frost_stalker';

export type SecretBossId = 'secret_boss_frost' | 'secret_boss_atoll';

export interface SideQuestDef {
  id: SideQuestId;
  title: string;
  giverNpcId: string;
  giverName: string;
  targetNpcId?: string;
  targetName?: string;
  huntMonsterId?: string;
  stepObjectives: [string, string, string]; // 0 = available, 1 = in-progress step 1, 2 = ready to turn in
  rewardGearId: string;
  rewardGold: number;
  rewardXp: number;
  rewardScore: number;
  rewardSummary: string;
}

export interface LoreMonolithDef {
  id: string;
  title: string;
  regionName: string;
  xpBonus: number;
  scoreBonus: number;
  inscription: string[];
}

export interface SecretBossDef {
  id: SecretBossId;
  archetype: 'frost_sovereign_boss' | 'abyssal_leviathan_boss';
  name: string;
  title: string;
  biome: 'frostpeak' | 'atoll';
  dropWeaponIds: [string, string];
  dropSummary: string;
}

export interface EnemyTemplate {
  id: EnemyArchetype;
  name: string;
  region: 1 | 2 | 3 | 4;
  isBoss?: boolean;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  xpReward: number;
  goldReward: number;
  scoreReward: number;
  primaryColor: string;
  accentColor: string;
  scale: number;
  specialName: string;
  specialChance: number;
  weaknesses?: ElementType[];
  resistances?: ElementType[];
}

export interface BattleEnemy {
  uid: string;
  templateId: EnemyArchetype;
  name: string;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  xpReward: number;
  goldReward: number;
  scoreReward: number;
  primaryColor: string;
  accentColor: string;
  scale: number;
  specialName: string;
  specialChance: number;
  weaknesses: ElementType[];
  resistances: ElementType[];
  shields: number;
  maxShields: number;
  brokenTurns: number;
  poisonTurns: number;
  chargingSpecial?: boolean;
}

export type DungeonId = 'mossback_hollow' | 'sunken_crypt' | 'volcanic_caldera';

export type WorldRegionId =
  | 'town'
  | 'briargate'
  | 'port_mire'
  | 'ashenwatch'
  | 'wilds'
  | 'ruins'
  | 'ridge'
  | 'citadel'
  | 'ocean'
  | 'frostpeak_isle'
  | 'sunken_atoll'
  | 'skypass_shrine'
  | 'mossback_hollow'
  | 'sunken_crypt'
  | 'volcanic_caldera';

export type SettlementId = 'alderbrook' | 'briargate' | 'port_mire' | 'ashenwatch';

export interface SettlementDef {
  id: SettlementId;
  name: string;
  regionLabel: string;
  center: [number, number];
  spawn: [number, number];
  bounds: {minX: number; maxX: number; minZ: number; maxZ: number};
  accentColor: string;
}

export type InteractableKind =
  | 'npc'
  | 'inn'
  | 'armory'
  | 'apothecary'
  | 'guild_master'
  | 'gate'
  | 'final_boss_gate'
  | 'boss_shrine'
  | 'hidden_shrine'
  | 'lore_monolith'
  | 'secret_boss'
  | 'quest_monster'
  | 'board_ship'
  | 'board_airship'
  | 'dungeon_entrance'
  | 'dungeon_exit'
  | 'dungeon_switch'
  | 'dungeon_door'
  | 'dungeon_wing_door'
  | 'dungeon_warp'
  | 'dungeon_secret_wall'
  | 'dungeon_spring'
  | 'dungeon_miniboss'
  | 'dungeon_boss'
  | 'dungeon_portal'
  | 'bounty_board'
  | 'chest'
  | 'campfire'
  | 'signpost';

export interface ChestRewardDef {
  gold: number;
  itemId?: string;
  itemCount?: number;
  gearId?: string;
  label: string;
}

export interface HiddenShrineRewardDef {
  gold: number;
  score: number;
  gearId?: string;
  statBlessing: string;
  atkBonus?: number;
  defBonus?: number;
  magBonus?: number;
  hpBonus?: number;
  mpBonus?: number;
  lore: string;
}

export interface InteractableDef {
  id: string;
  kind: InteractableKind;
  name: string;
  roleLabel: string;
  position: Position3D;
  radius: number;
  bossRegion?: 1 | 2 | 3 | 4;
  dungeonId?: DungeonId;
  unlocksDoor?: boolean;
  switchId?: string;
  warpTarget?: [number, number];
  warpLabel?: string;
  secretWallId?: string;
  wingSwitchId?: string;
  shopId?: ShopId;
  shopTitle?: string;
  innCost?: number;
  skinColor?: string;
  clothesColor?: string;
  pantsColor?: string;
  facingY?: number;
  dialogue?: string[];
  chestReward?: ChestRewardDef;
  shrineReward?: HiddenShrineRewardDef;
  loreDef?: LoreMonolithDef;
  secretBossId?: SecretBossId;
  questId?: SideQuestId;
}

export interface BountyDef {
  id: string;
  title: string;
  description: string;
  goal: number;
  kind: 'kills_r1' | 'kills_r2' | 'chests' | 'bosses';
  rewardGold: number;
  rewardXp: number;
  rewardItemId?: string;
  rewardItemCount?: number;
  rewardGearId?: string;
  rewardSummary: string;
}

export interface BountyProgress {
  killsR1: number;
  killsR2: number;
  chestsOpened: number;
  claimedIds: string[];
}

export interface PlayerMapPos {
  x: number;
  z: number;
  rotY: number;
}

export interface TeleportRequest {
  token: number;
  x: number;
  z: number;
}

export interface SceneSpawn {
  sceneKey: 'overworld' | DungeonId;
  x: number;
  z: number;
  rotY: number;
}

export interface DungeonGateFocusEvent {
  id: number;
  dungeonId: DungeonId;
  targetPos: [number, number];
  style: 'vine' | 'iron' | 'boss';
  title: string;
  subtitle: string;
  timestamp: number;
  durationMs: number;
}

export interface SaveAudioSettings {
  sfxMuted: boolean;
  musicMuted: boolean;
  masterVolume: number;
}

export interface TutorialTipsState {
  enabled: boolean;
  seenBattleBreak: boolean;
  seenDungeonEntry: boolean;
  seenLowHpHeal: boolean;
}

export interface ShrineBossGateEntry {
  region: 1 | 2 | 3;
  bossName: string;
  shrineName: string;
  directionHint: string;
}

export interface FinalBossGateRequirement {
  id: 'shrines' | 'promotion';
  label: string;
  met: boolean;
  statusTag: string;
  detail: string;
}

export interface FinalBossGateInput {
  defeatedBosses: readonly number[];
  party?: ReadonlyArray<{promoted?: boolean}>;
  partyPromoted?: boolean;
}

export interface FinalBossGateStatus {
  unlocked: boolean;
  allShrinesCleared: boolean;
  classPromotionCompleted: boolean;
  clearedShrinesCount: number;
  totalShrines: number;
  remainingBosses: readonly ShrineBossGateEntry[];
  needsPromotion: boolean;
  requirements: readonly [FinalBossGateRequirement, FinalBossGateRequirement];
  headline: string;
  summaryText: string;
  dialogueLines: string[];
}

export interface LocalSaveData {
  version: number;
  savedAt: number;
  locationLabel: string;
  score: number;
  level: number;
  party: HeroMember[];
  gold: number;
  inventory: Record<string, number>;
  gearStash: Record<string, number>;
  openedChests: string[];
  usedCampfires: string[];
  discoveredCampfires: string[];
  discoveredTowns?: string[];
  unlockedDungeonDoors?: string[];
  activatedDungeonSwitches?: string[];
  openedSecretWalls?: string[];
  usedDungeonSprings?: string[];
  defeatedMiniBosses?: string[];
  claimedShrines?: string[];
  sideQuests?: Record<SideQuestId, number>; // 0=unstarted, 1=step1, 2=turn-in, 3=completed
  inspectedMonoliths?: string[];
  defeatedSecretBosses?: SecretBossId[];
  revealedMapSecrets?: string[];
  activeDungeon?: DungeonId | null;
  overworldReturnPos?: [number, number] | null;
  activeVehicle?: VehicleId;
  shipPos?: [number, number];
  airshipPos?: [number, number];
  bestiary: Record<string, {seen: number; defeated: number}>;
  bountyProgress: BountyProgress;
  pinnedBountyId?: string | null;
  starterChecklist?: {armory: boolean; bounty: boolean; westGate: boolean};
  tutorialTips?: TutorialTipsState;
  defeatedBosses: number[];
  partyPromoted?: boolean;
  finalBossGateUnlocked?: boolean;
  playtimeSec?: number;
  battlesWon?: number;
  victoryCrowned?: boolean;
  audioSettings?: SaveAudioSettings;
  region: WorldRegionId;
  playerPos: PlayerMapPos;
}

export type RpgMode =
  | 'PARTY_CREATE'
  | 'EXPLORE'
  | 'DIALOGUE'
  | 'SHOP_ARMORY'
  | 'SHOP_APOTHECARY'
  | 'INN'
  | 'GUILD_MASTER'
  | 'BOUNTY_BOARD'
  | 'BATTLE'
  | 'PARTY_SHEET';

export interface BattleVfxEvent {
  id: number;
  actorSide: 'hero' | 'enemy';
  actorIndex: number;
  targetSide: 'hero' | 'enemy';
  targetIndex: number | 'all';
  color: string;
  kind: 'melee' | 'spell' | 'heal' | 'buff';
  element?: ElementType;
  isUltimate?: boolean;
  skillId?: string;
  skillName?: string;
  cutInDurationMs?: number;
  text: string;
  textColor: string;
  timestamp: number;
  impactTier?: 'normal' | 'heavy';
  impactTag?: 'CRIT' | 'BREAK' | 'ULTIMATE';
  hitStopMs?: number;
}

export interface BattleState {
  region: 1 | 2 | 3 | 4;
  isBoss: boolean;
  isOcean?: boolean;
  battleBiome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll';
  bossRegion?: 1 | 2 | 3 | 4;
  dungeonId?: DungeonId;
  miniBossId?: string;
  miniBossUnlocksDungeon?: DungeonId;
  secretBossId?: SecretBossId;
  questHuntId?: SideQuestId;
  enemies: BattleEnemy[];
  turnOrder: Array<{side: 'hero' | 'enemy'; id: string}>;
  turnCursor: number;
  phase:
    | 'PLAYER_MENU'
    | 'SELECT_SKILL'
    | 'SELECT_ITEM'
    | 'SELECT_TARGET'
    | 'ENEMY_TURN'
    | 'RESOLVING'
    | 'VICTORY_BANNER';
  pendingAction:
    | {type: 'attack'}
    | {type: 'skill'; skill: SkillDef}
    | {type: 'item'; itemId: string}
    | null;
  log: string;
  logHistory: string[];
  vfx: BattleVfxEvent | null;
  rewards?: {
    gold: number;
    xp: number;
    score: number;
    leveledUpNames: string[];
    bossCleared?: 1 | 2 | 3 | 4;
    droppedItems?: string[];
    survivorIds?: string[];
  };
}
