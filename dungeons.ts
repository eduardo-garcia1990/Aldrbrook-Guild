// tslint:disable
/* eslint-disable */
import type {
  DungeonHazardSpec,
  DungeonId,
  DungeonOrderedPuzzleSpec,
  DungeonVaultDoorSpec,
  EnemyArchetype,
  InteractableDef,
} from './types';

export const DUNGEON_CELL_SIZE = 6.0;
export const DUNGEON_GRID_COLS = 13;
export const DUNGEON_GRID_ROWS = 13;

export function gridToWorld(col: number, row: number): [number, number] {
  return [
    (col - Math.floor(DUNGEON_GRID_COLS / 2)) * DUNGEON_CELL_SIZE,
    (row - Math.floor(DUNGEON_GRID_ROWS / 2)) * DUNGEON_CELL_SIZE,
  ];
}

export function gridToWorld3(
  col: number,
  row: number,
  y = 0,
): [number, number, number] {
  const [x, z] = gridToWorld(col, row);
  return [x, y, z];
}

export function worldToGrid(x: number, z: number): [number, number] {
  const col =
    Math.round(x / DUNGEON_CELL_SIZE) + Math.floor(DUNGEON_GRID_COLS / 2);
  const row =
    Math.round(z / DUNGEON_CELL_SIZE) + Math.floor(DUNGEON_GRID_ROWS / 2);
  return [col, row];
}

export interface DungeonSwitchSpec {
  id: string;
  name: string;
  position: [number, number, number];
  opensWingGate?: boolean;
  puzzleId?: string;
  switchColor?: string;
}

export interface DungeonRoomDef {
  id: string;
  index: number; // 1-based room index
  name: string;
  shortName: string;
  isBossRoom?: boolean;
  isOptionalVault?: boolean;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface DungeonPillarSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  height?: number;
}

export interface DungeonPatrolSpec {
  waypoints: ReadonlyArray<[number, number]>;
  speed: number; // world units / second
  aggroRadius?: number;
}

export interface DungeonDef {
  id: DungeonId;
  name: string;
  subtitle: string;
  region: 1 | 2 | 3;
  /** True for compact 1-room side mini-dungeons (no regional Shrine boss seal). */
  isMiniDungeon?: boolean;
  // 13x13 ASCII blueprint:
  // '#' = Solid Wall, '.' = Corridor/Room Floor, '~' = Water/Flood/Lava Chasm (impassable)
  // 'E' = Entrance Hall (safe), 'R' = Healing Spring Hall (safe), 'S' = Boss Sanctum (safe)
  grid: string[];
  rooms: DungeonRoomDef[];
  pillars: DungeonPillarSpec[];
  overworldReturn: [number, number];
  spawn: [number, number];
  bossDoorCell: [number, number];
  wingDoorCell?: [number, number];
  wingSwitchId?: string;
  wingDoorName?: string;
  wingDoorHint?: string;
  wingDoorStyle?: 'vine' | 'iron';
  secretWallCell?: [number, number];
  secretWallId?: string;
  orderedPuzzle?: DungeonOrderedPuzzleSpec;
  vaultDoor?: DungeonVaultDoorSpec;
  hazards: DungeonHazardSpec[];
  requiredSwitchIds: string[];
  requiresMiniBoss: boolean;
  switches: DungeonSwitchSpec[];
  unlockHint: string;
  bossName: string;
  bossArchetype: EnemyArchetype;
  bossPrimaryColor: string;
  bossAccentColor: string;
  bossScale: number;
  bossPosition: [number, number, number];
  portalPosition: [number, number, number];
  miniBossId: string;
  miniBossName: string;
  miniBossArchetype: EnemyArchetype;
  miniBossPrimaryColor: string;
  miniBossAccentColor: string;
  miniBossPosition: [number, number, number];
  miniBossPatrol?: DungeonPatrolSpec;
  miniBossUnlocksDoor: boolean;
  encounterPool: EnemyArchetype[];
  encounterPrefix: string;
  skyColor: string;
  fogColor: string;
  ambientColor: string;
  sunColor: string;
  hemiSky: string;
  hemiGround: string;
  wallColor: string;
  trimColor: string;
  doorColor: string;
  accentGlow: string;
  hazardColor: string;
  floorKey: 'moss' | 'crypt' | 'caldera';
  interactables: InteractableDef[];
}

export function isDungeonCharWalkable(ch: string | undefined): boolean {
  return ch === '.' || ch === 'E' || ch === 'R' || ch === 'S';
}

export function isWithinDungeonBounds(
  def: DungeonDef,
  x: number,
  z: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const halfW = (def.grid[0].length * DUNGEON_CELL_SIZE) * 0.5;
  const halfH = (def.grid.length * DUNGEON_CELL_SIZE) * 0.5;
  return Math.abs(x) <= halfW && Math.abs(z) <= halfH;
}

export function isDungeonTileWalkable(
  def: DungeonDef,
  x: number,
  z: number,
): boolean {
  if (!isWithinDungeonBounds(def, x, z)) return false;
  const [col, row] = worldToGrid(x, z);
  if (
    row < 0 ||
    row >= def.grid.length ||
    col < 0 ||
    col >= def.grid[row].length
  ) {
    return false;
  }
  if (!isDungeonCharWalkable(def.grid[row][col])) return false;
  for (let i = 0; i < def.pillars.length; i++) {
    const p = def.pillars[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const minD = p.radius + 0.35;
    if (dx * dx + dz * dz < minD * minD) return false;
  }
  return true;
}

/**
 * Guarantees a spawn or loaded dungeon coordinate always lies strictly on a
 * walkable floor cell clear of pillars inside the active dungeon.
 */
export function getSafeDungeonSpawn(
  def: DungeonDef,
  x: number,
  z: number,
): [number, number] {
  if (isDungeonTileWalkable(def, x, z)) {
    return [x, z];
  }
  return [def.spawn[0], def.spawn[1]];
}

export function isDungeonTileSafe(
  def: DungeonDef,
  x: number,
  z: number,
): boolean {
  const [col, row] = worldToGrid(x, z);
  if (
    row < 0 ||
    row >= def.grid.length ||
    col < 0 ||
    col >= def.grid[row].length
  ) {
    return true;
  }
  const ch = def.grid[row][col];
  return ch === 'E' || ch === 'R' || ch === 'S';
}

/**
 * Resolves which named dungeon room the player currently occupies for the
 * mini dungeon-room HUD indicator and Boss Chamber auto-save trigger.
 */
export function getDungeonRoomAt(
  def: DungeonDef,
  x: number,
  z: number,
): DungeonRoomDef {
  const [col, row] = worldToGrid(x, z);
  for (let i = 0; i < def.rooms.length; i++) {
    const rm = def.rooms[i];
    if (
      col >= rm.minCol &&
      col <= rm.maxCol &&
      row >= rm.minRow &&
      row <= rm.maxRow
    ) {
      return rm;
    }
  }
  return def.rooms[0];
}

/**
 * Deterministic zero-GC position & heading evaluator for a roaming dungeon mini-boss.
 * Keeps 3D rendering, aggro/interaction proximity, and the Dungeon Map synced.
 */
export function getDungeonMiniBossPos(
  def: DungeonDef,
  timeSec: number,
  out: {x: number; z: number; vx: number; vz: number},
): void {
  const patrol = def.miniBossPatrol;
  if (!patrol || patrol.waypoints.length < 2) {
    out.x = def.miniBossPosition[0];
    out.z = def.miniBossPosition[2];
    out.vx = 0;
    out.vz = 0;
    return;
  }
  const pts = patrol.waypoints;
  const n = pts.length;
  let totalLen = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    totalLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  if (totalLen <= 0.001) {
    out.x = pts[0][0];
    out.z = pts[0][1];
    out.vx = 0;
    out.vz = 0;
    return;
  }
  let dist = (Math.max(0, timeSec) * patrol.speed) % totalLen;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz);
    if (dist <= segLen || i === n - 1) {
      const t = segLen > 0.001 ? dist / segLen : 0;
      out.x = a[0] + dx * t;
      out.z = a[1] + dz * t;
      out.vx = segLen > 0.001 ? (dx / segLen) * patrol.speed : 0;
      out.vz = segLen > 0.001 ? (dz / segLen) * patrol.speed : 0;
      return;
    }
    dist -= segLen;
  }
}

export function getBossSealProgress(
  def: DungeonDef,
  activatedSwitches: string[],
  defeatedMiniBosses: string[],
  legacyUnlockedDoors: string[],
): {broken: number; total: number; isOpen: boolean} {
  const total = def.requiredSwitchIds.length + (def.requiresMiniBoss ? 1 : 0);
  if (total === 0 || legacyUnlockedDoors.includes(def.id)) {
    return {broken: total, total, isOpen: true};
  }
  let broken = 0;
  for (const swId of def.requiredSwitchIds) {
    if (activatedSwitches.includes(swId)) broken++;
  }
  if (def.requiresMiniBoss && defeatedMiniBosses.includes(def.miniBossId)) {
    broken++;
  }
  return {broken, total, isOpen: broken >= total};
}

export const DUNGEONS: Record<DungeonId, DungeonDef> = {
  // ==========================================================================
  // DUNGEON 1: MOSSBACK HOLLOW (3-Room Explorable Pixel-Art Dungeon)
  // Room 1: Overgrown Entry (1 Chest + Vine-Gate Switch)
  // Room 2: Forked Cavern (Roaming Mini-Boss guarding Relic Chest + West Fork Spring)
  // Room 3: Mossback Colossus Boss Chamber (Auto-Save on entry + Exit Portal)
  // ==========================================================================
  mossback_hollow: {
    id: 'mossback_hollow',
    name: 'Mossback Hollow',
    subtitle: '3-Room Verdant Cavern · Frontier I',
    region: 1,
    grid: [
      '#############',
      '###SSSSSSS###',
      '###SSSSSSS###',
      '#..#SSSSS####',
      '##.###.######',
      '##.........##',
      '##...~~~...##',
      '##...~~~...##',
      '##.........##',
      '######.######',
      '###EEEEEEE###',
      '####EEEEE####',
      '#############',
    ],
    rooms: [
      {
        id: 'moss_r1',
        index: 1,
        name: 'Overgrown Entry',
        shortName: 'Overgrown Entry',
        minCol: 0,
        maxCol: 12,
        minRow: 9,
        maxRow: 12,
      },
      {
        id: 'moss_vault',
        index: 2,
        name: 'Druid Rune Vault',
        shortName: 'Druid Vault',
        isOptionalVault: true,
        minCol: 0,
        maxCol: 2,
        minRow: 0,
        maxRow: 4,
      },
      {
        id: 'moss_r2',
        index: 2,
        name: 'Forked Cavern',
        shortName: 'Forked Cavern',
        minCol: 0,
        maxCol: 12,
        minRow: 4,
        maxRow: 8,
      },
      {
        id: 'moss_r3',
        index: 3,
        name: 'Mossback Colossus Boss Chamber',
        shortName: 'Boss Chamber',
        isBossRoom: true,
        minCol: 3,
        maxCol: 12,
        minRow: 0,
        maxRow: 3,
      },
    ],
    pillars: [
      // Room 1: Overgrown Entry mossy pillars
      {id: 'moss_p1', x: -10.5, z: 22.2, radius: 0.85, height: 3.8},
      {id: 'moss_p2', x: 10.5, z: 22.2, radius: 0.85, height: 3.8},
      {id: 'moss_p3', x: -10.5, z: 29.6, radius: 0.85, height: 3.4},
      {id: 'moss_p4', x: 10.5, z: 29.6, radius: 0.85, height: 3.4},
      // Room 2: Forked Cavern stone columns framing West & East forks
      {id: 'moss_p5', x: -22.5, z: 12.2, radius: 0.88, height: 4.0},
      {id: 'moss_p6', x: 22.5, z: 12.2, radius: 0.88, height: 4.0},
      {id: 'moss_p7', x: -19.6, z: -5.8, radius: 0.82, height: 4.0},
      {id: 'moss_p8', x: 22.5, z: -6.2, radius: 0.88, height: 4.0},
      {id: 'moss_p9', x: -14.2, z: 3.2, radius: 0.82, height: 3.8},
      // Room 3: Mossback Colossus Boss Chamber sanctum pillars
      {id: 'moss_p10', x: -13.5, z: -28.0, radius: 0.92, height: 4.2},
      {id: 'moss_p11', x: 13.5, z: -28.0, radius: 0.92, height: 4.2},
      {id: 'moss_p12', x: -10.8, z: -18.6, radius: 0.9, height: 4.0},
      {id: 'moss_p13', x: 10.8, z: -18.6, radius: 0.9, height: 4.0},
    ],
    overworldReturn: [-172, -26.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 4],
    wingDoorCell: [6, 9],
    wingSwitchId: 'sw_moss_vine',
    wingDoorName: 'Overgrown Vine Gate',
    wingDoorHint:
      'Thick emerald vines seal the passage to the Forked Cavern! Step on the Vine-Gate Switch on the east side of Overgrown Entry to part the vines.',
    wingDoorStyle: 'vine',
    orderedPuzzle: {
      id: 'pz_moss_druid',
      vaultId: 'vault_moss_druid',
      name: 'Druid Trio Rune Sequence',
      sequence: ['sw_moss_ord_1', 'sw_moss_ord_2', 'sw_moss_ord_3'],
      stepColors: ['#22c55e', '#facc15', '#38bdf8'],
      stepLabels: ['Emerald', 'Gold', 'Sapphire'],
      cuePositions: [
        [0, 9.35],
        [-20.6, -9.2],
      ],
      cueHint: 'Emerald -> Gold -> Sapphire',
    },
    vaultDoor: {
      vaultId: 'vault_moss_druid',
      name: 'Druid Rune Vault',
      cell: [2, 4],
      hint: 'Three ancient druid runes seal this optional vault! Activate the colored floor switches in Forked Cavern matching the ascending braziers: Emerald -> Gold -> Sapphire.',
      unlockSubtitle: 'Optional Druid Vault & Elder Bramble Guardian revealed!',
      accentColor: '#4ade80',
    },
    hazards: [],
    requiredSwitchIds: [],
    requiresMiniBoss: false,
    switches: [
      {
        id: 'sw_moss_vine',
        name: 'Vine-Gate Switch',
        position: gridToWorld3(9, 10),
        opensWingGate: true,
      },
      {
        id: 'sw_moss_ord_1',
        name: 'Emerald Druid Rune',
        position: gridToWorld3(4, 5),
        puzzleId: 'pz_moss_druid',
        switchColor: '#22c55e',
      },
      {
        id: 'sw_moss_ord_2',
        name: 'Gold Sunstone Rune',
        position: gridToWorld3(8, 8),
        puzzleId: 'pz_moss_druid',
        switchColor: '#facc15',
      },
      {
        id: 'sw_moss_ord_3',
        name: 'Sapphire Dew Rune',
        position: gridToWorld3(3, 8),
        puzzleId: 'pz_moss_druid',
        switchColor: '#38bdf8',
      },
    ],
    unlockHint:
      'Activate the Vine-Gate Switch in Room 1 (Overgrown Entry) to open the path through the Forked Cavern to the Boss Chamber!',
    bossName: 'Mossback Colossus',
    bossArchetype: 'moss_boss',
    bossPrimaryColor: '#4d7c0f',
    bossAccentColor: '#bef264',
    bossScale: 1.55,
    bossPosition: gridToWorld3(6, 2),
    portalPosition: gridToWorld3(6, 1),
    miniBossId: 'mb_hollow_goblin',
    miniBossName: 'Hollow Chief',
    miniBossArchetype: 'goblin',
    miniBossPrimaryColor: '#65a30d',
    miniBossAccentColor: '#facc15',
    miniBossPosition: [18.5, 0, 1.5],
    miniBossPatrol: {
      waypoints: [
        [14.5, -4.5],
        [20.2, -4.5],
        [20.2, 6.5],
        [14.5, 6.5],
      ],
      speed: 3.1,
      aggroRadius: 2.25,
    },
    miniBossUnlocksDoor: false,
    encounterPool: [
      'slime',
      'wolf',
      'goblin',
      'plague_rat',
      'moss_spider',
      'briar_wyrm',
      'venom_scorpion',
    ],
    encounterPrefix: 'Hollow',
    skyColor: '#132820',
    fogColor: '#132820',
    ambientColor: '#d9f5df',
    sunColor: '#e8ffe0',
    hemiSky: '#86efac',
    hemiGround: '#244732',
    wallColor: '#36523e',
    trimColor: '#4d7c0f',
    doorColor: '#22c55e',
    accentGlow: '#4ade80',
    hazardColor: '#0d9488',
    floorKey: 'moss',
    interactables: [
      {
        id: 'dg_moss_exit',
        kind: 'dungeon_exit',
        name: 'Cavern Exit',
        roleLabel: 'Return to Verdant Wilds',
        position: gridToWorld3(6, 11),
        radius: 3.1,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_chest_1',
        kind: 'chest',
        name: 'Overgrown Entry Chest',
        roleLabel: 'Room 1 Treasure',
        position: gridToWorld3(3, 10),
        radius: 3.0,
        chestReward: {
          gold: 75,
          itemId: 'potion',
          itemCount: 2,
          gearId: 'moss_ward_charm',
          label: '75g + 2 Red Potions + Mossguard Talisman',
        },
      },
      {
        id: 'dg_moss_sw_vine',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_vine',
        name: 'Vine-Gate Switch',
        roleLabel: 'Opens Overgrown Vine Gate',
        position: gridToWorld3(9, 10),
        radius: 2.8,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_vine_door',
        kind: 'dungeon_wing_door',
        wingSwitchId: 'sw_moss_vine',
        name: 'Overgrown Vine Gate',
        roleLabel: 'Hit Vine-Gate Switch in Room 1',
        position: gridToWorld3(6, 9),
        radius: 4.2,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_spring',
        kind: 'dungeon_spring',
        name: 'Emerald Healing Spring',
        roleLabel: 'Full HP/MP Restore (1x)',
        position: gridToWorld3(2, 6),
        radius: 3.3,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_miniboss',
        kind: 'dungeon_miniboss',
        name: 'Hollow Chief',
        roleLabel: 'Roaming Guardian · Relic Chest',
        position: [18.5, 0, 1.5],
        radius: 3.5,
        dungeonId: 'mossback_hollow',
        unlocksDoor: false,
      },
      {
        id: 'dg_moss_sw_ord_1',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_ord_1',
        puzzleId: 'pz_moss_druid',
        switchColor: '#22c55e',
        name: 'Emerald Druid Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(4, 5),
        radius: 2.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_sw_ord_2',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_ord_2',
        puzzleId: 'pz_moss_druid',
        switchColor: '#facc15',
        name: 'Gold Sunstone Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(8, 8),
        radius: 2.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_sw_ord_3',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_ord_3',
        puzzleId: 'pz_moss_druid',
        switchColor: '#38bdf8',
        name: 'Sapphire Dew Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(3, 8),
        radius: 2.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_vault_door',
        kind: 'dungeon_vault_door',
        vaultId: 'vault_moss_druid',
        name: 'Druid Rune Vault',
        roleLabel: 'Match Brazier Order (1->2->3)',
        position: gridToWorld3(2, 4),
        radius: 4.0,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_vault_guardian',
        kind: 'dungeon_miniboss',
        miniBossId: 'mb_moss_bramble_guard',
        miniBossArchetype: 'cerberus_green',
        miniBossPrimaryColor: '#68783e',
        miniBossAccentColor: '#84cc16',
        requiredVaultId: 'vault_moss_druid',
        name: 'Bramble Cerberus',
        roleLabel: 'Optional Relic Guardian',
        position: gridToWorld3(2, 3),
        radius: 3.4,
        dungeonId: 'mossback_hollow',
        unlocksDoor: false,
      },
      {
        id: 'dg_moss_chest_vault',
        kind: 'chest',
        requiredVaultId: 'vault_moss_druid',
        name: 'Verdant Signet Vault',
        roleLabel: 'Optional Puzzle Relic',
        position: gridToWorld3(1, 3),
        radius: 3.0,
        chestReward: {
          gold: 115,
          itemId: 'hi_potion',
          itemCount: 2,
          gearId: 'verdant_signet',
          label: '115g + 2 Hi-Potions + Verdant Signet',
        },
      },
      {
        id: 'dg_moss_chest_relic',
        kind: 'chest',
        name: 'Mossheart Relic Chest',
        roleLabel: 'Room 2 Relic Treasure',
        position: [24.2, 0, 0],
        radius: 3.0,
        chestReward: {
          gold: 105,
          itemId: 'hi_potion',
          itemCount: 1,
          gearId: 'mossheart_relic',
          label: '105g + 1 Hi-Potion + Mossheart Relic',
        },
      },
      {
        id: 'dg_moss_boss',
        kind: 'dungeon_boss',
        name: 'Mossback Colossus',
        roleLabel: 'Room 3 Shrine Boss',
        position: gridToWorld3(6, 2),
        radius: 4.4,
        bossRegion: 1,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_portal',
        kind: 'dungeon_portal',
        name: 'Overworld Exit Portal',
        roleLabel: 'Warp to Verdant Wilds',
        position: gridToWorld3(6, 1),
        radius: 3.4,
        dungeonId: 'mossback_hollow',
      },
    ],
  },

  // ==========================================================================
  // DUNGEON 2: SUNKEN CRYPT
  // Flooded catacombs · Warp Pad Island · Locked East Wing Gate · Phantom Switch + Crypt Warden
  // ==========================================================================
  sunken_crypt: {
    id: 'sunken_crypt',
    name: 'Sunken Crypt',
    subtitle: 'Flooded Catacombs · Frontier II',
    region: 2,
    grid: [
      '#############',
      '####SSSSS####',
      '####SSSSS#..#',
      '######.###.##',
      '#...~RRR~...#',
      '#...~...~...#',
      '#...~...~...#',
      '#~~~#...##.##',
      '#~~##.#.##.##',
      '#...........#',
      '#...#EEE#...#',
      '#####EEE#####',
      '#############',
    ],
    rooms: [
      {
        id: 'crypt_r1',
        index: 1,
        name: 'Catacomb Entry',
        shortName: 'Catacomb Entry',
        minCol: 0,
        maxCol: 12,
        minRow: 9,
        maxRow: 12,
      },
      {
        id: 'crypt_vault',
        index: 2,
        name: 'Phantasm Relic Vault',
        shortName: 'Phantasm Vault',
        isOptionalVault: true,
        minCol: 9,
        maxCol: 12,
        minRow: 0,
        maxRow: 3,
      },
      {
        id: 'crypt_r2',
        index: 2,
        name: 'Flooded Galleries',
        shortName: 'Flooded Galleries',
        minCol: 0,
        maxCol: 12,
        minRow: 4,
        maxRow: 8,
      },
      {
        id: 'crypt_r3',
        index: 3,
        name: 'Bone Warlord Throne',
        shortName: 'Boss Chamber',
        isBossRoom: true,
        minCol: 3,
        maxCol: 9,
        minRow: 0,
        maxRow: 3,
      },
    ],
    pillars: [
      {id: 'crypt_p1', x: -9.5, z: -28.0, radius: 0.85, height: 4.0},
      {id: 'crypt_p2', x: 9.5, z: -28.0, radius: 0.85, height: 4.0},
    ],
    overworldReturn: [174, -30.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 3],
    wingDoorCell: [10, 7],
    wingSwitchId: 'sw_crypt_wing',
    wingDoorName: 'Iron Ossuary Gate',
    wingDoorHint:
      'Heavy iron bars seal off the North-East Ossuary! Search the South-East Crypt for the Ossuary Gate Lever to raise this portcullis.',
    wingDoorStyle: 'iron',
    orderedPuzzle: {
      id: 'pz_crypt_soul',
      vaultId: 'vault_crypt_phantasm',
      name: 'Soul Brazier Sequence',
      sequence: ['sw_crypt_ord_1', 'sw_crypt_ord_2', 'sw_crypt_ord_3'],
      stepColors: ['#38bdf8', '#c084fc', '#fde047'],
      stepLabels: ['Cyan', 'Violet', 'Gold'],
      cuePositions: [
        [-6, 15.1],
        [20.8, -15.3],
      ],
      cueHint: 'Cyan -> Violet -> Gold',
    },
    vaultDoor: {
      vaultId: 'vault_crypt_phantasm',
      name: 'Phantasm Relic Vault',
      cell: [10, 3],
      hint: 'Spectral seals lock this optional Ossuary Vault! Step on the three Soul Runes in the South Gallery matching the ascending braziers: Cyan -> Violet -> Gold.',
      unlockSubtitle: 'Phantasm Vault open in NE Ossuary — Dread Ossuary Knight awaits!',
      accentColor: '#c084fc',
    },
    hazards: [
      {
        id: 'cr_haz_1',
        kind: 'collapsing_tile',
        name: 'Collapsing Flagstone',
        position: gridToWorld3(6, 7),
        radius: 2.15,
        cycleSec: 4.8,
        windupSec: 1.3,
        activeSec: 1.05,
        phaseOffset: 0.0,
        chipDamage: 10,
      },
      {
        id: 'cr_haz_2',
        kind: 'collapsing_tile',
        name: 'Collapsing Flagstone',
        position: gridToWorld3(6, 6),
        radius: 2.15,
        cycleSec: 4.8,
        windupSec: 1.3,
        activeSec: 1.05,
        phaseOffset: 1.85,
        chipDamage: 10,
      },
      {
        id: 'cr_haz_3',
        kind: 'collapsing_tile',
        name: 'Collapsing Flagstone',
        position: gridToWorld3(5, 5),
        radius: 2.05,
        cycleSec: 4.8,
        windupSec: 1.3,
        activeSec: 1.05,
        phaseOffset: 0.9,
        chipDamage: 10,
      },
      {
        id: 'cr_haz_4',
        kind: 'collapsing_tile',
        name: 'Collapsing Flagstone',
        position: gridToWorld3(2, 5),
        radius: 2.05,
        cycleSec: 4.6,
        windupSec: 1.3,
        activeSec: 1.0,
        phaseOffset: 1.2,
        chipDamage: 10,
      },
    ],
    requiredSwitchIds: ['sw_crypt_phantom'],
    requiresMiniBoss: true,
    switches: [
      {
        id: 'sw_crypt_wing',
        name: 'Ossuary Gate Lever',
        position: gridToWorld3(10, 10),
        opensWingGate: true,
      },
      {
        id: 'sw_crypt_phantom',
        name: 'Phantom Chain Switch',
        position: gridToWorld3(2, 4),
      },
      {
        id: 'sw_crypt_ord_1',
        name: 'Cyan Soul Rune',
        position: gridToWorld3(3, 9),
        puzzleId: 'pz_crypt_soul',
        switchColor: '#38bdf8',
      },
      {
        id: 'sw_crypt_ord_2',
        name: 'Violet Soul Rune',
        position: gridToWorld3(6, 9),
        puzzleId: 'pz_crypt_soul',
        switchColor: '#c084fc',
      },
      {
        id: 'sw_crypt_ord_3',
        name: 'Gilded Soul Rune',
        position: gridToWorld3(9, 9),
        puzzleId: 'pz_crypt_soul',
        switchColor: '#fde047',
      },
    ],
    unlockHint:
      '2 Phantom Chains seal the Throne! Warp from SW to the NW Island for the Phantom Switch, & pull the SE Lever to fight the Crypt Warden in the NE Ossuary.',
    bossName: 'Bone Warlord',
    bossArchetype: 'warlord_boss',
    bossPrimaryColor: '#f1f5f9',
    bossAccentColor: '#9333ea',
    bossScale: 1.55,
    bossPosition: gridToWorld3(6, 2),
    portalPosition: gridToWorld3(6, 1),
    miniBossId: 'mb_crypt_warden',
    miniBossName: 'Crypt Warden',
    miniBossArchetype: 'skeleton',
    miniBossPrimaryColor: '#e2e8f0',
    miniBossAccentColor: '#a855f7',
    miniBossPosition: gridToWorld3(10, 5),
    miniBossUnlocksDoor: true,
    encounterPool: [
      'skeleton',
      'golem',
      'boneworm_green',
      'crypt_rat',
      'mire_ooze',
      'mire_wraith',
      'crypt_acolyte',
      'shadow_wolf',
    ],
    encounterPrefix: 'Crypt',
    skyColor: '#16132b',
    fogColor: '#16132b',
    ambientColor: '#e0dafc',
    sunColor: '#ede9fe',
    hemiSky: '#a78bfa',
    hemiGround: '#282545',
    wallColor: '#3e445e',
    trimColor: '#6d28d9',
    doorColor: '#a855f7',
    accentGlow: '#c084fc',
    hazardColor: '#1d4ed8',
    floorKey: 'crypt',
    interactables: [
      {
        id: 'dg_crypt_exit',
        kind: 'dungeon_exit',
        name: 'Crypt Stairs',
        roleLabel: 'Return to Whispering Ruins',
        position: gridToWorld3(6, 11),
        radius: 3.1,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_sw_wing',
        kind: 'dungeon_switch',
        switchId: 'sw_crypt_wing',
        name: 'Ossuary Gate Lever',
        roleLabel: 'Opens NE Ossuary Wing Gate',
        position: gridToWorld3(10, 10),
        radius: 2.7,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_wing_door',
        kind: 'dungeon_wing_door',
        wingSwitchId: 'sw_crypt_wing',
        name: 'Iron Ossuary Gate',
        roleLabel: 'Pull Lever in SE Crypt',
        position: gridToWorld3(10, 7),
        radius: 4.2,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_warp_a',
        kind: 'dungeon_warp',
        name: 'Crypt Warp Sigil (SW)',
        roleLabel: 'Warp to NW Reliquary Island',
        warpTarget: gridToWorld(2, 6),
        warpLabel: 'NW Reliquary Island',
        position: gridToWorld3(2, 10),
        radius: 2.8,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_warp_b',
        kind: 'dungeon_warp',
        name: 'Crypt Warp Sigil (NW)',
        roleLabel: 'Warp Back to SW Catacomb',
        warpTarget: gridToWorld(2, 10),
        warpLabel: 'SW Catacomb',
        position: gridToWorld3(2, 6),
        radius: 2.8,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_sw_phantom',
        kind: 'dungeon_switch',
        switchId: 'sw_crypt_phantom',
        name: 'Phantom Chain Switch',
        roleLabel: 'Breaks Throne Seal (1/2)',
        position: gridToWorld3(2, 4),
        radius: 2.7,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_spring',
        kind: 'dungeon_spring',
        name: 'Soulfire Rest Font',
        roleLabel: 'Full HP/MP Restore (1x)',
        position: gridToWorld3(7, 4),
        radius: 3.1,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_door',
        kind: 'dungeon_door',
        name: 'Phantom-Sealed Throne Gate',
        roleLabel: 'Requires Switch + Crypt Warden',
        position: gridToWorld3(6, 3),
        radius: 4.2,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_miniboss',
        kind: 'dungeon_miniboss',
        name: 'Crypt Warden',
        roleLabel: 'Gatekeeper · Breaks Throne Seal',
        position: gridToWorld3(10, 5),
        radius: 3.6,
        dungeonId: 'sunken_crypt',
        unlocksDoor: true,
      },
      {
        id: 'dg_crypt_chest_1',
        kind: 'chest',
        name: 'Sunken Reliquary',
        roleLabel: 'NW Island Treasure',
        position: gridToWorld3(1, 4),
        radius: 3.0,
        chestReward: {
          gold: 145,
          itemId: 'feather',
          itemCount: 2,
          gearId: 'tidewarden_mantle',
          label: '145g + 2 Phoenix Feathers + Tidewarden Mantle',
        },
      },
      {
        id: 'dg_crypt_chest_2',
        kind: 'chest',
        name: 'Ossuary Coffer',
        roleLabel: 'NE Ossuary Treasure',
        position: gridToWorld3(11, 4),
        radius: 3.0,
        chestReward: {
          gold: 170,
          itemId: 'hi_potion',
          itemCount: 2,
          gearId: 'moonstone_ring',
          label: '170g + 2 Hi-Potions + Moonstone Band',
        },
      },
      {
        id: 'dg_crypt_chest_3',
        kind: 'chest',
        name: 'Flooded Vault Chest',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(1, 10),
        radius: 3.0,
        chestReward: {
          gold: 130,
          itemId: 'elixir',
          itemCount: 2,
          label: '130g + 2 Moon Elixirs',
        },
      },
      {
        id: 'dg_crypt_sw_ord_1',
        kind: 'dungeon_switch',
        switchId: 'sw_crypt_ord_1',
        puzzleId: 'pz_crypt_soul',
        switchColor: '#38bdf8',
        name: 'Cyan Soul Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(3, 9),
        radius: 2.7,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_sw_ord_2',
        kind: 'dungeon_switch',
        switchId: 'sw_crypt_ord_2',
        puzzleId: 'pz_crypt_soul',
        switchColor: '#c084fc',
        name: 'Violet Soul Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(6, 9),
        radius: 2.7,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_sw_ord_3',
        kind: 'dungeon_switch',
        switchId: 'sw_crypt_ord_3',
        puzzleId: 'pz_crypt_soul',
        switchColor: '#fde047',
        name: 'Gilded Soul Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(9, 9),
        radius: 2.7,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_vault_door',
        kind: 'dungeon_vault_door',
        vaultId: 'vault_crypt_phantasm',
        name: 'Phantasm Relic Vault',
        roleLabel: 'Match Brazier Order (1->2->3)',
        position: gridToWorld3(10, 3),
        radius: 4.0,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_vault_guardian',
        kind: 'dungeon_miniboss',
        miniBossId: 'mb_crypt_dreadknight',
        miniBossArchetype: 'cerberus_black',
        miniBossPrimaryColor: '#373e57',
        miniBossAccentColor: '#ef4444',
        requiredVaultId: 'vault_crypt_phantasm',
        name: 'Dreadhound Cerberus',
        roleLabel: 'Optional Relic Guardian',
        position: gridToWorld3(10, 2),
        radius: 3.4,
        dungeonId: 'sunken_crypt',
        unlocksDoor: false,
      },
      {
        id: 'dg_crypt_chest_vault',
        kind: 'chest',
        requiredVaultId: 'vault_crypt_phantasm',
        name: 'Soulglass Vault Coffer',
        roleLabel: 'Optional Puzzle Relic',
        position: gridToWorld3(11, 2),
        radius: 3.0,
        chestReward: {
          gold: 185,
          itemId: 'elixir',
          itemCount: 2,
          gearId: 'soulglass_brooch',
          label: '185g + 2 Moon Elixirs + Soulglass Brooch',
        },
      },
      {
        id: 'dg_crypt_chest_4',
        kind: 'chest',
        name: 'Catacomb Tribute Box',
        roleLabel: 'Suspicious Gilded Chest',
        position: gridToWorld3(11, 10),
        radius: 3.0,
        chestReward: {
          gold: 320,
          itemId: 'fire_bomb',
          itemCount: 2,
          gearId: 'mimic_gold_fang',
          isMimic: true,
          label: '320g + 2 Ember Flasks + Avarice Fang Charm',
        },
      },
      {
        id: 'dg_crypt_boss',
        kind: 'dungeon_boss',
        name: 'Bone Warlord',
        roleLabel: 'Frontier II Shrine Boss',
        position: gridToWorld3(6, 2),
        radius: 4.4,
        bossRegion: 2,
        dungeonId: 'sunken_crypt',
      },
      {
        id: 'dg_crypt_portal',
        kind: 'dungeon_portal',
        name: 'Overworld Exit Portal',
        roleLabel: 'Warp to Whispering Ruins',
        position: gridToWorld3(6, 1),
        radius: 3.4,
        dungeonId: 'sunken_crypt',
      },
    ],
  },

  // ==========================================================================
  // DUNGEON 3: VOLCANIC CALDERA
  // Molten fortress · 3-Seal Boss Door · Lava Warp Conduit · Secret Basalt Wall · Ember Spring
  // ==========================================================================
  volcanic_caldera: {
    id: 'volcanic_caldera',
    name: 'Volcanic Caldera',
    subtitle: 'Molten Fortress · Frontier III',
    region: 3,
    grid: [
      '#############',
      '####SSSSS####',
      '#..#SSSSS####',
      '##.###.######',
      '#...~RRR~...#',
      '#...~...~...#',
      '#.##~...~...#',
      '#...~...~~~~#',
      '##..#...#...#',
      '#...........#',
      '#...#EEE#...#',
      '#####EEE#####',
      '#############',
    ],
    rooms: [
      {
        id: 'caldera_r1',
        index: 1,
        name: 'Caldera Entry',
        shortName: 'Caldera Entry',
        minCol: 0,
        maxCol: 12,
        minRow: 9,
        maxRow: 12,
      },
      {
        id: 'caldera_vault',
        index: 2,
        name: 'Cinder Relic Vault',
        shortName: 'Cinder Vault',
        isOptionalVault: true,
        minCol: 0,
        maxCol: 3,
        minRow: 0,
        maxRow: 3,
      },
      {
        id: 'caldera_r2',
        index: 2,
        name: 'Magma Galleries',
        shortName: 'Magma Galleries',
        minCol: 0,
        maxCol: 12,
        minRow: 4,
        maxRow: 8,
      },
      {
        id: 'caldera_r3',
        index: 3,
        name: 'Dread Wyvern Roost',
        shortName: 'Boss Chamber',
        isBossRoom: true,
        minCol: 3,
        maxCol: 9,
        minRow: 0,
        maxRow: 3,
      },
    ],
    pillars: [
      {id: 'caldera_p1', x: -9.5, z: -28.0, radius: 0.9, height: 4.2},
      {id: 'caldera_p2', x: 9.5, z: -28.0, radius: 0.9, height: 4.2},
    ],
    overworldReturn: [0, -240.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 3],
    secretWallCell: [2, 10],
    secretWallId: 'swall_caldera_west',
    orderedPuzzle: {
      id: 'pz_caldera_forge',
      vaultId: 'vault_caldera_cinder',
      name: 'Magma Forge Rune Sequence',
      sequence: ['sw_caldera_ord_1', 'sw_caldera_ord_2', 'sw_caldera_ord_3'],
      stepColors: ['#f59e0b', '#ef4444', '#38bdf8'],
      stepLabels: ['Amber', 'Crimson', 'Azure'],
      cuePositions: [
        [-12, 15.1],
        [-20.8, -15.3],
      ],
      cueHint: 'Amber -> Crimson -> Azure',
    },
    vaultDoor: {
      vaultId: 'vault_caldera_cinder',
      name: 'Cinder Relic Vault',
      cell: [2, 3],
      hint: 'Volcanic forge runes seal this optional NW Vault! Weave past the magma vents in the Central Gallery and trigger the runes in ascending brazier order: Amber -> Crimson -> Azure.',
      unlockSubtitle: 'Cinder Vault open in NW Chamber — Obsidian Pyrelord awaits!',
      accentColor: '#fb923c',
    },
    hazards: [
      {
        id: 'cal_haz_1',
        kind: 'magma_vent',
        name: 'Magma Vent',
        position: gridToWorld3(6, 8),
        radius: 2.0,
        cycleSec: 4.4,
        windupSec: 1.25,
        activeSec: 1.0,
        phaseOffset: 0.0,
        chipDamage: 12,
      },
      {
        id: 'cal_haz_2',
        kind: 'magma_vent',
        name: 'Magma Vent',
        position: gridToWorld3(6, 6),
        radius: 2.0,
        cycleSec: 4.4,
        windupSec: 1.25,
        activeSec: 1.0,
        phaseOffset: 1.65,
        chipDamage: 12,
      },
      {
        id: 'cal_haz_3',
        kind: 'magma_vent',
        name: 'Magma Vent',
        position: gridToWorld3(7, 5),
        radius: 2.0,
        cycleSec: 4.4,
        windupSec: 1.25,
        activeSec: 1.0,
        phaseOffset: 2.8,
        chipDamage: 12,
      },
      {
        id: 'cal_haz_4',
        kind: 'magma_vent',
        name: 'Magma Vent',
        position: gridToWorld3(2, 7),
        radius: 2.0,
        cycleSec: 4.6,
        windupSec: 1.25,
        activeSec: 1.0,
        phaseOffset: 0.85,
        chipDamage: 12,
      },
      {
        id: 'cal_haz_5',
        kind: 'magma_vent',
        name: 'Magma Vent',
        position: gridToWorld3(10, 5),
        radius: 2.0,
        cycleSec: 4.6,
        windupSec: 1.25,
        activeSec: 1.0,
        phaseOffset: 2.1,
        chipDamage: 12,
      },
    ],
    requiredSwitchIds: ['sw_caldera_nw', 'sw_caldera_ne'],
    requiresMiniBoss: true,
    switches: [
      {
        id: 'sw_caldera_nw',
        name: 'West Magma Valve',
        position: gridToWorld3(3, 4),
      },
      {
        id: 'sw_caldera_ne',
        name: 'East Molten Seal',
        position: gridToWorld3(10, 4),
      },
      {
        id: 'sw_caldera_ord_1',
        name: 'Amber Forge Rune',
        position: gridToWorld3(5, 8),
        puzzleId: 'pz_caldera_forge',
        switchColor: '#f59e0b',
      },
      {
        id: 'sw_caldera_ord_2',
        name: 'Crimson Forge Rune',
        position: gridToWorld3(7, 7),
        puzzleId: 'pz_caldera_forge',
        switchColor: '#ef4444',
      },
      {
        id: 'sw_caldera_ord_3',
        name: 'Azure Quench Rune',
        position: gridToWorld3(5, 6),
        puzzleId: 'pz_caldera_forge',
        switchColor: '#38bdf8',
      },
    ],
    unlockHint:
      '3 Obsidian Seals bar the Wyvern Roost! Activate the West Magma Valve, slay the Caldera Sentinel in the SE Forge, and warp to the NE Lava Island for the 3rd seal!',
    bossName: 'Dread Wyvern',
    bossArchetype: 'wyvern_boss',
    bossPrimaryColor: '#7f1d1d',
    bossAccentColor: '#f59e0b',
    bossScale: 1.7,
    bossPosition: gridToWorld3(6, 2),
    portalPosition: gridToWorld3(6, 1),
    miniBossId: 'mb_caldera_sentinel',
    miniBossName: 'Caldera Sentinel',
    miniBossArchetype: 'drake',
    miniBossPrimaryColor: '#dc2626',
    miniBossAccentColor: '#fb923c',
    miniBossPosition: gridToWorld3(10, 9),
    miniBossUnlocksDoor: true,
    encounterPool: [
      'golem',
      'drake',
      'cinder_wyrm',
      'boneworm_black',
      'obsidian_scorpion',
      'cinder_spider',
      'cinder_slime',
      'magma_ooze',
      'cinder_wraith',
    ],
    encounterPrefix: 'Caldera',
    skyColor: '#291512',
    fogColor: '#291512',
    ambientColor: '#fad7c0',
    sunColor: '#ffd4a3',
    hemiSky: '#fb923c',
    hemiGround: '#4a241b',
    wallColor: '#44332f',
    trimColor: '#ea580c',
    doorColor: '#f97316',
    accentGlow: '#fb923c',
    hazardColor: '#ea580c',
    floorKey: 'caldera',
    interactables: [
      {
        id: 'dg_caldera_exit',
        kind: 'dungeon_exit',
        name: 'Caldera Tunnel',
        roleLabel: 'Return to Cinder Ridge',
        position: gridToWorld3(6, 11),
        radius: 3.1,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_sw_nw',
        kind: 'dungeon_switch',
        switchId: 'sw_caldera_nw',
        name: 'West Magma Valve',
        roleLabel: 'Breaks Wyvern Seal (1/3)',
        position: gridToWorld3(3, 4),
        radius: 2.7,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_sw_ord_1',
        kind: 'dungeon_switch',
        switchId: 'sw_caldera_ord_1',
        puzzleId: 'pz_caldera_forge',
        switchColor: '#f59e0b',
        name: 'Amber Forge Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(5, 8),
        radius: 2.6,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_sw_ord_2',
        kind: 'dungeon_switch',
        switchId: 'sw_caldera_ord_2',
        puzzleId: 'pz_caldera_forge',
        switchColor: '#ef4444',
        name: 'Crimson Forge Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(7, 7),
        radius: 2.6,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_sw_ord_3',
        kind: 'dungeon_switch',
        switchId: 'sw_caldera_ord_3',
        puzzleId: 'pz_caldera_forge',
        switchColor: '#38bdf8',
        name: 'Azure Quench Rune',
        roleLabel: 'Ordered Vault Rune',
        position: gridToWorld3(5, 6),
        radius: 2.6,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_vault_door',
        kind: 'dungeon_vault_door',
        vaultId: 'vault_caldera_cinder',
        name: 'Cinder Relic Vault',
        roleLabel: 'Match Brazier Order (1->2->3)',
        position: gridToWorld3(2, 3),
        radius: 4.0,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_vault_guardian',
        kind: 'dungeon_miniboss',
        miniBossId: 'mb_caldera_pyrelord',
        miniBossArchetype: 'cerberus_red',
        miniBossPrimaryColor: '#dc2626',
        miniBossAccentColor: '#facc15',
        requiredVaultId: 'vault_caldera_cinder',
        name: 'Hellfire Cerberus',
        roleLabel: 'Optional Relic Guardian',
        position: gridToWorld3(2, 2),
        radius: 3.4,
        dungeonId: 'volcanic_caldera',
        unlocksDoor: false,
      },
      {
        id: 'dg_caldera_chest_vault',
        kind: 'chest',
        requiredVaultId: 'vault_caldera_cinder',
        name: 'Pyreheart Vault Coffer',
        roleLabel: 'Optional Puzzle Relic',
        position: gridToWorld3(1, 2),
        radius: 3.0,
        chestReward: {
          gold: 260,
          itemId: 'grand_elixir',
          itemCount: 2,
          gearId: 'pyreheart_medallion',
          label: '260g + 2 Starlight Elixirs + Pyreheart Medallion',
        },
      },
      {
        id: 'dg_caldera_sw_ne',
        kind: 'dungeon_switch',
        switchId: 'sw_caldera_ne',
        name: 'East Molten Seal',
        roleLabel: 'Breaks Wyvern Seal (3/3)',
        position: gridToWorld3(10, 4),
        radius: 2.7,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_warp_a',
        kind: 'dungeon_warp',
        name: 'Lava Warp Conduit (SE)',
        roleLabel: 'Warp Across Lava to NE Island',
        warpTarget: gridToWorld(10, 6),
        warpLabel: 'NE Molten Island',
        position: gridToWorld3(11, 8),
        radius: 2.8,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_warp_b',
        kind: 'dungeon_warp',
        name: 'Lava Warp Conduit (NE)',
        roleLabel: 'Warp Back to SE Forge Hall',
        warpTarget: gridToWorld(11, 8),
        warpLabel: 'SE Forge Hall',
        position: gridToWorld3(10, 6),
        radius: 2.8,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_secret',
        kind: 'dungeon_secret_wall',
        secretWallId: 'swall_caldera_west',
        name: 'Fractured Basalt Wall',
        roleLabel: 'Hidden Vault · Break Open',
        position: gridToWorld3(2, 10),
        radius: 4.7,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_spring',
        kind: 'dungeon_spring',
        name: 'Ember Recovery Spring',
        roleLabel: 'Full HP/MP Restore (1x)',
        position: gridToWorld3(5, 4),
        radius: 3.3,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_door',
        kind: 'dungeon_door',
        name: 'Obsidian Blast Door',
        roleLabel: 'Requires 2 Valves + Sentinel',
        position: gridToWorld3(6, 3),
        radius: 4.2,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_miniboss',
        kind: 'dungeon_miniboss',
        name: 'Caldera Sentinel',
        roleLabel: 'Gatekeeper · Breaks Seal (2/3)',
        position: gridToWorld3(10, 9),
        radius: 3.6,
        dungeonId: 'volcanic_caldera',
        unlocksDoor: true,
      },
      {
        id: 'dg_caldera_chest_1',
        kind: 'chest',
        name: 'Magma Forge Vault',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(1, 4),
        radius: 3.0,
        chestReward: {
          gold: 210,
          itemId: 'grand_elixir',
          itemCount: 2,
          gearId: 'cinderplate_mail',
          label: '210g + 2 Starlight Elixirs + Cinderplate Armor',
        },
      },
      {
        id: 'dg_caldera_chest_2',
        kind: 'chest',
        name: 'Wyvern Clutch Chest',
        roleLabel: 'NE Lava Island Treasure',
        position: gridToWorld3(11, 4),
        radius: 3.0,
        chestReward: {
          gold: 250,
          itemId: 'fire_bomb',
          itemCount: 2,
          gearId: 'obsidian_crest',
          label: '250g + 2 Ember Flasks + Obsidian Crest',
        },
      },
      {
        id: 'dg_caldera_chest_3',
        kind: 'chest',
        name: 'Basalt Secret Vault',
        roleLabel: 'Secret Wall Treasure',
        position: gridToWorld3(1, 10),
        radius: 3.0,
        chestReward: {
          gold: 280,
          itemId: 'grand_elixir',
          itemCount: 2,
          gearId: 'solar_aegis',
          label: '280g + 2 Starlight Elixirs + Solar Aegis Plate',
        },
      },
      {
        id: 'dg_caldera_chest_4',
        kind: 'chest',
        name: 'Forge Guard Chest',
        roleLabel: 'Suspicious Gilded Chest',
        position: gridToWorld3(11, 10),
        radius: 3.0,
        chestReward: {
          gold: 440,
          itemId: 'feather',
          itemCount: 2,
          gearId: 'mimic_crown_sigil',
          isMimic: true,
          label: '440g + 2 Phoenix Feathers + Gilded Maw Signet',
        },
      },
      {
        id: 'dg_caldera_boss',
        kind: 'dungeon_boss',
        name: 'Dread Wyvern',
        roleLabel: 'Frontier III Shrine Boss',
        position: gridToWorld3(6, 2),
        radius: 4.8,
        bossRegion: 3,
        dungeonId: 'volcanic_caldera',
      },
      {
        id: 'dg_caldera_portal',
        kind: 'dungeon_portal',
        name: 'Overworld Exit Portal',
        roleLabel: 'Warp to Cinder Ridge',
        position: gridToWorld3(6, 1),
        radius: 3.4,
        dungeonId: 'volcanic_caldera',
      },
    ],
  },

  // ==========================================================================
  // MINI-DUNGEON: SUNKEN LIGHTHOUSE (Southern Archipelago · 1-Room Ocean Elite)
  // Guarded by Tidal Beaconkeeper protecting the rare Lighthouse Lantern relic.
  // ==========================================================================
  sunken_lighthouse: {
    id: 'sunken_lighthouse',
    name: 'Sunken Lighthouse',
    subtitle: '1-Room Ocean Watchtower · Mid-Game',
    region: 2,
    isMiniDungeon: true,
    grid: [
      '#############',
      '#############',
      '#############',
      '####.....####',
      '###..~~~..###',
      '###..~~~..###',
      '###.......###',
      '###..~~~..###',
      '###.......###',
      '####..E..####',
      '####..E..####',
      '#############',
      '#############',
    ],
    rooms: [
      {
        id: 'lh_r1',
        index: 1,
        name: 'Flooded Beacon Chamber',
        shortName: 'Beacon Chamber',
        minCol: 0,
        maxCol: 12,
        minRow: 0,
        maxRow: 12,
      },
    ],
    pillars: [
      {id: 'lh_p1', x: -12.0, z: -12.0, radius: 0.85, height: 4.2},
      {id: 'lh_p2', x: 12.0, z: -12.0, radius: 0.85, height: 4.2},
      {id: 'lh_p3', x: -12.0, z: 6.0, radius: 0.85, height: 4.0},
      {id: 'lh_p4', x: 12.0, z: 6.0, radius: 0.85, height: 4.0},
    ],
    overworldReturn: [110, 156],
    spawn: gridToWorld(6, 9),
    bossDoorCell: [6, 0],
    hazards: [],
    requiredSwitchIds: [],
    requiresMiniBoss: false,
    switches: [],
    unlockHint:
      'Defeat the Tidal Beaconkeeper guarding the northern lantern dais to claim the rare Lighthouse Lantern relic!',
    bossName: 'Tidal Beaconkeeper',
    bossArchetype: 'kraken_spawn',
    bossPrimaryColor: '#0284c7',
    bossAccentColor: '#fde047',
    bossScale: 1.55,
    bossPosition: gridToWorld3(6, 3),
    portalPosition: gridToWorld3(6, 10),
    miniBossId: 'mb_lighthouse_guardian',
    miniBossName: 'Tidal Beaconkeeper',
    miniBossArchetype: 'kraken_spawn',
    miniBossPrimaryColor: '#0284c7',
    miniBossAccentColor: '#fde047',
    miniBossPosition: gridToWorld3(6, 3),
    miniBossUnlocksDoor: false,
    encounterPool: ['sea_serpent', 'kraken_spawn', 'mire_ooze', 'mire_wraith'],
    encounterPrefix: 'Abyssal',
    skyColor: '#102238',
    fogColor: '#102238',
    ambientColor: '#cde4f7',
    sunColor: '#e0f2fe',
    hemiSky: '#38bdf8',
    hemiGround: '#1a2f45',
    wallColor: '#3e536b',
    trimColor: '#0ea5e9',
    doorColor: '#38bdf8',
    accentGlow: '#fde047',
    hazardColor: '#0369a1',
    floorKey: 'crypt',
    interactables: [
      {
        id: 'dg_lh_exit',
        kind: 'dungeon_exit',
        name: 'Lighthouse Stairs',
        roleLabel: 'Return to Lighthouse Isle',
        position: gridToWorld3(6, 10),
        radius: 3.1,
        dungeonId: 'sunken_lighthouse',
      },
      {
        id: 'dg_lh_guardian',
        kind: 'dungeon_miniboss',
        miniBossId: 'mb_lighthouse_guardian',
        miniBossArchetype: 'kraken_spawn',
        miniBossPrimaryColor: '#0284c7',
        miniBossAccentColor: '#fde047',
        name: 'Tidal Beaconkeeper',
        roleLabel: 'Ocean Elite Guardian',
        position: gridToWorld3(6, 3),
        radius: 3.9,
        dungeonId: 'sunken_lighthouse',
        unlocksDoor: false,
      },
      {
        id: 'dg_lh_chest_relic',
        kind: 'chest',
        name: 'Beacon Relic Vault',
        roleLabel: 'Rare Lighthouse Relic',
        position: gridToWorld3(5, 3),
        radius: 3.0,
        chestReward: {
          gold: 260,
          itemId: 'grand_elixir',
          itemCount: 2,
          gearId: 'lighthouse_lantern',
          label: '260g + 2 Starlight Elixirs + Lighthouse Lantern',
        },
      },
      {
        id: 'dg_lh_chest_side',
        kind: 'chest',
        name: 'Keeper’s Supply Box',
        roleLabel: 'Tower Treasure',
        position: gridToWorld3(8, 3),
        radius: 3.0,
        chestReward: {
          gold: 165,
          itemId: 'feather',
          itemCount: 2,
          label: '165g + 2 Phoenix Feathers',
        },
      },
    ],
  },
};
