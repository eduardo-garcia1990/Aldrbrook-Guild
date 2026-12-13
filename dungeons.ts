// tslint:disable
/* eslint-disable */
import type {DungeonId, EnemyArchetype, InteractableDef} from './types';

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
  const col = Math.round(x / DUNGEON_CELL_SIZE) + Math.floor(DUNGEON_GRID_COLS / 2);
  const row = Math.round(z / DUNGEON_CELL_SIZE) + Math.floor(DUNGEON_GRID_ROWS / 2);
  return [col, row];
}

export interface DungeonSwitchSpec {
  id: string;
  name: string;
  position: [number, number, number];
  opensWingGate?: boolean;
}

export interface DungeonDef {
  id: DungeonId;
  name: string;
  subtitle: string;
  region: 1 | 2 | 3;
  // 13x13 ASCII blueprint:
  // '#' = Solid Wall, '.' = Corridor/Room Floor, '~' = Water/Flood/Lava Chasm (impassable)
  // 'E' = Entrance Hall (safe), 'R' = Healing Spring Hall (safe), 'S' = Boss Sanctum (safe)
  grid: string[];
  overworldReturn: [number, number];
  spawn: [number, number];
  bossDoorCell: [number, number];
  wingDoorCell?: [number, number];
  wingSwitchId?: string;
  wingDoorName?: string;
  secretWallCell?: [number, number];
  secretWallId?: string;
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

export function getBossSealProgress(
  def: DungeonDef,
  activatedSwitches: string[],
  defeatedMiniBosses: string[],
  legacyUnlockedDoors: string[],
): {broken: number; total: number; isOpen: boolean} {
  const total = def.requiredSwitchIds.length + (def.requiresMiniBoss ? 1 : 0);
  if (legacyUnlockedDoors.includes(def.id)) {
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
  // DUNGEON 1: MOSSBACK HOLLOW
  // 9-chamber verdant cavern labyrinth · Dual Rune Switches · Secret Cracked Wall · Healing Spring
  // ==========================================================================
  mossback_hollow: {
    id: 'mossback_hollow',
    name: 'Mossback Hollow',
    subtitle: 'Verdant Cavern Labyrinth · Frontier I',
    region: 1,
    grid: [
      '#############',
      '####SSSSS####',
      '####SSSSS####',
      '######.######',
      '#...#RRR#...#',
      '#...~...~...#',
      '#.##.....##.#',
      '#....~.~....#',
      '###..#.#..###',
      '###.......###',
      '#...#EEE#...#',
      '#####EEE#####',
      '#############',
    ],
    overworldReturn: [-172, -26.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 3],
    secretWallCell: [2, 10],
    secretWallId: 'swall_moss_west',
    requiredSwitchIds: ['sw_moss_nw', 'sw_moss_ne'],
    requiresMiniBoss: false,
    switches: [
      {
        id: 'sw_moss_nw',
        name: 'West Moss Rune',
        position: gridToWorld3(2, 4),
      },
      {
        id: 'sw_moss_ne',
        name: 'East Spore Rune',
        position: gridToWorld3(10, 4),
      },
    ],
    unlockHint:
      '2 Ancient Root Seals lock the Sanctum! Activate both the West Moss Rune (NW Cavern) and East Spore Rune (NE Gallery).',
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
    miniBossPosition: gridToWorld3(10, 5),
    miniBossUnlocksDoor: false,
    encounterPool: ['slime', 'wolf', 'goblin'],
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
        id: 'dg_moss_sw_nw',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_nw',
        name: 'West Moss Rune',
        roleLabel: 'Breaks Sanctum Seal 1/2',
        position: gridToWorld3(2, 4),
        radius: 2.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_sw_ne',
        kind: 'dungeon_switch',
        switchId: 'sw_moss_ne',
        name: 'East Spore Rune',
        roleLabel: 'Breaks Sanctum Seal 2/2',
        position: gridToWorld3(10, 4),
        radius: 2.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_secret',
        kind: 'dungeon_secret_wall',
        secretWallId: 'swall_moss_west',
        name: 'Cracked Root Wall',
        roleLabel: 'Weak Masonry · Break Open',
        position: gridToWorld3(2, 10),
        radius: 4.7,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_spring',
        kind: 'dungeon_spring',
        name: 'Emerald Healing Spring',
        roleLabel: 'Full HP/MP Restore (1x)',
        position: gridToWorld3(5, 4),
        radius: 3.3,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_door',
        kind: 'dungeon_door',
        name: 'Root-Sealed Sanctum Gate',
        roleLabel: 'Requires 2 Moss Runes',
        position: gridToWorld3(6, 3),
        radius: 4.2,
        dungeonId: 'mossback_hollow',
      },
      {
        id: 'dg_moss_miniboss',
        kind: 'dungeon_miniboss',
        name: 'Hollow Chief',
        roleLabel: 'East Gallery Guardian',
        position: gridToWorld3(10, 5),
        radius: 3.4,
        dungeonId: 'mossback_hollow',
        unlocksDoor: false,
      },
      {
        id: 'dg_moss_chest_1',
        kind: 'chest',
        name: 'Hidden Spore Chest',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(1, 4),
        radius: 3.0,
        chestReward: {
          gold: 95,
          itemId: 'potion',
          itemCount: 2,
          gearId: 'windrunner_cloak',
          label: '95g + 2 Red Potions + Windrunner Cloak',
        },
      },
      {
        id: 'dg_moss_chest_2',
        kind: 'chest',
        name: 'Rootbound Strongbox',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(11, 4),
        radius: 3.0,
        chestReward: {
          gold: 115,
          itemId: 'elixir',
          itemCount: 2,
          gearId: 'ashwood_bow',
          label: '115g + 2 Moon Elixirs + Ashwood Longbow',
        },
      },
      {
        id: 'dg_moss_chest_3',
        kind: 'chest',
        name: 'Secret Hollow Coffer',
        roleLabel: 'Secret Wall Vault',
        position: gridToWorld3(1, 10),
        radius: 3.0,
        chestReward: {
          gold: 140,
          itemId: 'hi_potion',
          itemCount: 2,
          gearId: 'oak_staff',
          label: '140g + 2 Hi-Potions + Runed Oak Staff',
        },
      },
      {
        id: 'dg_moss_chest_4',
        kind: 'chest',
        name: 'East Alcove Satchel',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(11, 10),
        radius: 3.0,
        chestReward: {
          gold: 85,
          itemId: 'feather',
          itemCount: 1,
          label: '85g + 1 Phoenix Feather',
        },
      },
      {
        id: 'dg_moss_boss',
        kind: 'dungeon_boss',
        name: 'Mossback Colossus',
        roleLabel: 'Frontier I Shrine Boss',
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
  // 10-chamber flooded catacombs · Warp Pad Island · Locked East Wing Gate · Phantom Switch + Crypt Warden
  // ==========================================================================
  sunken_crypt: {
    id: 'sunken_crypt',
    name: 'Sunken Crypt',
    subtitle: 'Flooded Catacombs · Frontier II',
    region: 2,
    grid: [
      '#############',
      '####SSSSS####',
      '####SSSSS####',
      '######.######',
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
    overworldReturn: [174, -30.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 3],
    wingDoorCell: [10, 7],
    wingSwitchId: 'sw_crypt_wing',
    wingDoorName: 'Iron Ossuary Gate',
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
    encounterPool: ['skeleton', 'golem'],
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
        id: 'dg_crypt_chest_4',
        kind: 'chest',
        name: 'Catacomb Tribute Box',
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(11, 10),
        radius: 3.0,
        chestReward: {
          gold: 155,
          itemId: 'fire_bomb',
          itemCount: 2,
          label: '155g + 2 Ember Flasks',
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
  // 11-chamber molten fortress · 3-Seal Boss Door · Lava Warp Conduit · Secret Basalt Wall · Ember Spring
  // ==========================================================================
  volcanic_caldera: {
    id: 'volcanic_caldera',
    name: 'Volcanic Caldera',
    subtitle: 'Molten Fortress · Frontier III',
    region: 3,
    grid: [
      '#############',
      '####SSSSS####',
      '####SSSSS####',
      '######.######',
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
    overworldReturn: [0, -240.5],
    spawn: gridToWorld(6, 10),
    bossDoorCell: [6, 3],
    secretWallCell: [2, 10],
    secretWallId: 'swall_caldera_west',
    requiredSwitchIds: ['sw_caldera_nw', 'sw_caldera_ne'],
    requiresMiniBoss: true,
    switches: [
      {
        id: 'sw_caldera_nw',
        name: 'West Magma Valve',
        position: gridToWorld3(2, 4),
      },
      {
        id: 'sw_caldera_ne',
        name: 'East Molten Seal',
        position: gridToWorld3(10, 4),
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
    encounterPool: ['golem', 'drake'],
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
        position: gridToWorld3(2, 4),
        radius: 2.7,
        dungeonId: 'volcanic_caldera',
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
        roleLabel: 'Dungeon Treasure',
        position: gridToWorld3(11, 10),
        radius: 3.0,
        chestReward: {
          gold: 220,
          itemId: 'feather',
          itemCount: 2,
          label: '220g + 2 Phoenix Feathers',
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
};
