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

export type ComboSetupTag = 'burn' | 'chill' | 'sanctified' | 'venom';

export type ComboId =
  | 'shatter_strike'
  | 'venom_detonation'
  | 'sanctified_volley'
  | 'thermal_shock'
  | 'radiant_judgment';

export interface ComboDef {
  id: ComboId;
  name: string;
  shortTag: string;
  accentColor: string;
  setupSummary: string;
  effectSummary: string;
  requiresBroken?: boolean;
  requiredTags: readonly ComboSetupTag[];
  finisherClasses?: readonly HeroClassId[];
  finisherElements?: readonly ElementType[];
  allowFireBombItem?: boolean;
}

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
  | 'pirate_cove_market'
  | 'skycrest_market'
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

export type FootstepSurface = 'grass' | 'stone' | 'sand' | 'wood';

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
  | 'briar_wyrm'
  | 'cinder_wyrm'
  | 'frost_wyrm'
  | 'boneworm_green'
  | 'boneworm_black'
  | 'boneworm_blue'
  | 'boneworm_white'
  | 'plague_rat'
  | 'cinder_rat'
  | 'crypt_rat'
  | 'venom_scorpion'
  | 'obsidian_scorpion'
  | 'void_scorpion'
  | 'moss_spider'
  | 'cinder_spider'
  | 'frost_spider'
  | 'void_spider'
  | 'shadow_wolf'
  | 'frost_wolf'
  | 'cerberus_green'
  | 'cerberus_red'
  | 'cerberus_black'
  | 'cerberus_white'
  | 'cinder_slime'
  | 'frost_slime'
  | 'mire_ooze'
  | 'magma_ooze'
  | 'ooze_black'
  | 'mire_wraith'
  | 'cinder_wraith'
  | 'frost_wraith'
  | 'void_wraith'
  | 'mimic'
  | 'crypt_acolyte'
  | 'abyssal_crystal'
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
  dropWeaponIds: string[];
  dropSummary: string;
}

export interface WeaknessShiftSpec {
  label: string;
  weaknesses: ElementType[];
  resistances: ElementType[];
  absorbs?: ElementType[];
}

export interface BossPhase2Spec {
  phase2Title: string;
  ultimateName: string;
  ultimateElement: ElementType;
  /** Phase 2 charged AoE power multiplier tuned for a promoted 4-hero party. */
  aoePowerMult: number;
  /** Optional MP sap on non-defending heroes when the Phase 2 ultimate lands. */
  aoeMpDrain?: number;
  /** New maximum (and immediately restored) Shield count on Phase 2 shift. */
  maxShields: number;
  atkDelta: number;
  defDelta: number;
  spdDelta: number;
  specialChance: number;
  weaknesses: ElementType[];
  resistances: ElementType[];
  absorbs?: ElementType[];
  /** True if Phase 2 summons two floating Abyssal Crystals protecting the boss's Shields. */
  summonCrystals?: boolean;
  auraColor: string;
  accentColor: string;
  bannerText: string;
  bestiaryNotes: string;
}

export interface EnemyTemplate {
  id: EnemyArchetype;
  name: string;
  region: 1 | 2 | 3 | 4;
  isBoss?: boolean;
  isElite?: boolean;
  supportRole?: 'healer' | 'buffer';
  shields?: number;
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
  absorbs?: ElementType[];
  /** Rotating elemental affinities triggered each time a superboss recovers from BROKEN. */
  shiftingWeaknesses?: readonly WeaknessShiftSpec[];
  phase2?: BossPhase2Spec;
}

export interface BattleEnemy {
  uid: string;
  templateId: EnemyArchetype;
  name: string;
  isBoss: boolean;
  supportRole?: 'healer' | 'buffer';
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
  absorbs: ElementType[];
  shields: number;
  maxShields: number;
  brokenTurns: number;
  poisonTurns: number;
  setupTags?: Partial<Record<ComboSetupTag, number>>;
  /** Most recent offensive element applied to this enemy (for Cross-Class Combo tracking). */
  lastElementApplied?: ElementType | null;
  /** ID of the hero who last applied an offensive element/setup tag to this enemy. */
  lastElementByHeroId?: string | null;
  chargingSpecial?: boolean;
  phase?: 1 | 2;
  phase2Title?: string;
  phase2UltimateElement?: ElementType;
  phase2AoePowerMult?: number;
  phase2MpDrain?: number;
  phase2AuraColor?: string;
  /** True while Obsidian Overlord Phase 2 summoned crystals were shattered (enables 1.5x burst!). */
  crystalsBrokenBurst?: boolean;
  /** Current index into `ENEMY_TEMPLATES[id].shiftingWeaknesses`. */
  weaknessShiftIdx?: number;
}

export type DungeonId =
  | 'mossback_hollow'
  | 'sunken_crypt'
  | 'volcanic_caldera'
  | 'sunken_lighthouse';

export type WorldRegionId =
  | 'town'
  | 'briargate'
  | 'port_mire'
  | 'ashenwatch'
  | 'pirate_cove'
  | 'wilds'
  | 'sunscorched_wastes'
  | 'ruins'
  | 'ridge'
  | 'citadel'
  | 'ocean'
  | 'frostpeak_isle'
  | 'sunken_atoll'
  | 'lighthouse_isle'
  | 'corsair_shoal'
  | 'skypass_shrine'
  | 'mossback_hollow'
  | 'sunken_crypt'
  | 'volcanic_caldera'
  | 'sunken_lighthouse';

export type SettlementId =
  | 'alderbrook'
  | 'briargate'
  | 'port_mire'
  | 'ashenwatch'
  | 'pirate_cove';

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
  | 'dungeon_vault_door'
  | 'dungeon_warp'
  | 'dungeon_secret_wall'
  | 'dungeon_spring'
  | 'dungeon_miniboss'
  | 'dungeon_boss'
  | 'dungeon_portal'
  | 'bounty_board'
  | 'chest'
  | 'campfire'
  | 'signpost'
  | 'guild_arena';

export interface ChestRewardDef {
  gold: number;
  itemId?: string;
  itemCount?: number;
  gearId?: string;
  label: string;
  /** If true, opening this chest triggers a Gilded Mimic ambush battle before awarding loot. */
  isMimic?: boolean;
}

export interface RoamingEliteDef {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  region: 1 | 2 | 3 | 4;
  regionLabel: string;
  waypoints: ReadonlyArray<[number, number]>;
  speed: number;
  aggroRadius: number;
  glowColor: string;
  rewardGoldBonus: number;
  rewardGearId: string;
  rewardSummary: string;
  escortArchetype?: EnemyArchetype;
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
  switchColor?: string;
  puzzleId?: string;
  vaultId?: string;
  requiredVaultId?: string;
  miniBossId?: string;
  miniBossArchetype?: EnemyArchetype;
  miniBossPrimaryColor?: string;
  miniBossAccentColor?: string;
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

export type BountyKind =
  | 'kills_r1'
  | 'kills_r2'
  | 'kills_r3'
  | 'kills_ocean'
  | 'chests'
  | 'bosses'
  | 'bosses_all3';

export type BountyTier = 1 | 2 | 'elite';

export interface BountyDef {
  id: string;
  tier: BountyTier;
  /** Minimum regional shrines cleared (0..3) before this contract unlocks. */
  minShrinesCleared?: number;
  /** True for repeatable elite monster hunts that can be claimed indefinitely. */
  repeatable?: boolean;
  title: string;
  description: string;
  goal: number;
  kind: BountyKind;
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
  killsR3?: number;
  killsOcean?: number;
  chestsOpened: number;
  claimedIds: string[];
  /** Per-cycle kill counters for repeatable elite hunts (reset cleanly on claim). */
  repeatableProgress?: Record<string, number>;
  /** Total times each repeatable elite hunt has been completed & claimed. */
  repeatableCompletions?: Record<string, number>;
}

export interface TurnInWaypoint {
  id: string;
  kind: 'bounty' | 'side_quest';
  title: string;
  targetName: string;
  shortLabel: string;
  position: [number, number];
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
  style: 'vine' | 'iron' | 'boss' | 'vault';
  title: string;
  subtitle: string;
  timestamp: number;
  durationMs: number;
}

export type DungeonHazardKind = 'magma_vent' | 'collapsing_tile';

export interface DungeonHazardSpec {
  id: string;
  kind: DungeonHazardKind;
  name: string;
  position: [number, number, number];
  radius: number;
  cycleSec: number;
  windupSec: number;
  activeSec: number;
  phaseOffset: number;
  chipDamage: number;
}

export interface DungeonOrderedPuzzleSpec {
  id: string;
  vaultId: string;
  name: string;
  /** Exact ordered switch IDs to activate (1 -> 2 -> 3). */
  sequence: readonly string[];
  /** Matching hex colors for each step in `sequence`. */
  stepColors: readonly string[];
  /** Matching human-readable color/rune names for cue hints. */
  stepLabels: readonly string[];
  /** World positions [x, z] where ascending 3-brazier cue pedestals stand. */
  cuePositions: ReadonlyArray<[number, number]>;
  cueHint: string;
}

export interface DungeonVaultDoorSpec {
  vaultId: string;
  name: string;
  cell: [number, number];
  hint: string;
  unlockSubtitle: string;
  accentColor: string;
}

export interface SaveAudioSettings {
  sfxMuted: boolean;
  musicMuted: boolean;
  masterVolume: number;
}

export type GearCategoryFilter =
  | 'all'
  | 'weapon'
  | 'armor'
  | 'accessory'
  | 'consumable';

export interface GearLoadoutPreset {
  name: string;
  weaponId: string | null;
  armorId: string | null;
  accessoryId: string | null;
}

export interface UiAccessibilitySettings {
  textScale: 'normal' | 'large';
  highContrastWeakness: boolean;
}

export interface SaveMigrationSummary {
  migrated: boolean;
  reconciledHeroStats: boolean;
  reconciledVehicles: boolean;
  reconciledPosition: boolean;
  notes: string[];
}

export interface SaveDecodeResult {
  data: LocalSaveData | null;
  error?: string;
  migration?: SaveMigrationSummary;
}

export interface TutorialTipsState {
  enabled: boolean;
  seenBattleBreak: boolean;
  seenDungeonEntry: boolean;
  seenLowHpHeal: boolean;
}

export interface BossRushStageDef {
  stage: number;
  id: string;
  archetype: EnemyArchetype;
  name: string;
  region: 1 | 2 | 3 | 4;
  hpMult: number;
  atkMult: number;
  defMult: number;
  spdMult: number;
  extraShields: number;
  scoreBonus: number;
  subtitle: string;
}

export interface BossRushRecord {
  cleared: boolean;
  clearsCount: number;
  bestTimeSec: number | null;
  bestTurns: number | null;
  bestValor: number;
  titleUnlocked: string | null;
}

export interface BossRushRunState {
  active: boolean;
  stageIndex: number; // 0..4
  totalStages: number;
  itemsUsed: number;
  maxItems: number;
  turnsTaken: number;
  startedAtMs: number;
  elapsedSec: number;
  valorEarned: number;
  phase: 'intro' | 'fighting' | 'intermission' | 'victory' | 'defeat';
  lastRoundTurns?: number;
  lastRoundBreather?: string;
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
  solvedDungeonVaults?: string[];
  openedSecretWalls?: string[];
  usedDungeonSprings?: string[];
  defeatedMiniBosses?: string[];
  claimedShrines?: string[];
  sideQuests?: Record<SideQuestId, number>; // 0=unstarted, 1=step1, 2=turn-in, 3=completed
  inspectedMonoliths?: string[];
  discoveredCombos?: ComboId[];
  defeatedSecretBosses?: SecretBossId[];
  revealedMapSecrets?: string[];
  activeDungeon?: DungeonId | null;
  overworldReturnPos?: [number, number] | null;
  activeVehicle?: VehicleId;
  shipPos?: [number, number];
  airshipPos?: [number, number];
  bestiary: Record<
    string,
    {seen: number; defeated: number; phase2Seen?: boolean}
  >;
  bountyProgress: BountyProgress;
  pinnedBountyId?: string | null;
  starterChecklist?: {armory: boolean; bounty: boolean; westGate: boolean};
  tutorialTips?: TutorialTipsState;
  defeatedBosses: number[];
  bossRushRecord?: BossRushRecord;
  partyPromoted?: boolean;
  wellRestedBattles?: number;
  playtimeSec?: number;
  battlesWon?: number;
  victoryCrowned?: boolean;
  audioSettings?: SaveAudioSettings;
  uiSettings?: UiAccessibilitySettings;
  loadoutPresets?: Record<string, Array<GearLoadoutPreset | null>>;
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
  | 'GUILD_ARENA'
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
  impactTag?:
    | 'CRIT'
    | 'BREAK'
    | 'ULTIMATE'
    | 'COMBO'
    | 'PHASE2'
    | 'ABSORB'
    | 'SHIFT';
  hitStopMs?: number;
  comboId?: ComboId;
  comboName?: string;
  comboColor?: string;
  comboSummary?: string;
  phaseShiftTitle?: string;
}

export interface BattleState {
  region: 1 | 2 | 3 | 4;
  isBoss: boolean;
  isBossRush?: boolean;
  bossRushStage?: number;
  bossRushTotalStages?: number;
  isOcean?: boolean;
  battleBiome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll';
  bossRegion?: 1 | 2 | 3 | 4;
  dungeonId?: DungeonId;
  miniBossId?: string;
  miniBossUnlocksDungeon?: DungeonId;
  roamingEliteId?: string;
  mimicChestId?: string;
  mimicChestName?: string;
  mimicRewardGold?: number;
  mimicRewardGearId?: string;
  mimicRewardItemId?: string;
  mimicRewardItemCount?: number;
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
  /** Monotonic token stamped each time combat enters RESOLVING (even when vfx is null, e.g., failed flee). */
  resolvingId?: number;
  /** High-resolution timestamp (performance.now()) when the current RESOLVING phase began. */
  resolvingStartedAt?: number;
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
