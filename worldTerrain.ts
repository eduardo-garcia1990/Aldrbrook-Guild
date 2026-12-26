// tslint:disable
/* eslint-disable */
import {
  DUNGEON_CELL_SIZE,
  DUNGEONS,
  getBossSealProgress,
  gridToWorld,
  isDungeonCharWalkable,
  isWithinDungeonBounds,
  worldToGrid,
} from './dungeons';
import type {DungeonId, WorldRegionId} from './types';

// ============================================================================
// EXPANDED CONTINENT, OUTER OCEAN, RIVERS, BRIDGES, ISLANDS & MOUNTAIN PLATEAUS
// Single source of truth for WorldEnvironment, Game navigation, and WorldMapModal
// ============================================================================

export const WORLD_MIN_X = -360;
export const WORLD_MAX_X = 360;
export const WORLD_MIN_Z = -380;
export const WORLD_MAX_Z = 250;

// Moved far east so the 3D Battle Diorama never overlaps the expanded outer ocean
export const BATTLE_ARENA_X = 1200;

// Default vehicle spawn points
export const DEFAULT_SHIP_POS: [number, number] = [120, 25.5]; // Port Mire Harbor Pier
export const DEFAULT_AIRSHIP_POS: [number, number] = [16, -34]; // Sunlit meadow outside Alderbrook North Gate

export type TerrainKind =
  | 'ocean'
  | 'river'
  | 'beach'
  | 'grass'
  | 'land'
  | 'mountain'
  | 'town';

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BridgeDef extends RectBounds {
  id: string;
  name: string;
  deckY: number;
  railingThickness: number;
  hasLanterns: boolean;
}

export const MAINLAND_BOUNDS: RectBounds = {
  minX: -220,
  maxX: 220,
  minZ: -346,
  maxZ: 92,
};

// Alderbrook Creek: continuous woodland river flowing from the northern spring (z = -84)
// south into the Outer Ocean (z = 92), recessed below terrain elevation with solid banks.
export const ALDERBROOK_CREEK: RectBounds = {
  minX: -52,
  maxX: -44,
  minZ: -84,
  maxZ: 92,
};

// Walkable bridge decks spanning Alderbrook Creek (strictly bridge-only crossing)
export const OVERWORLD_BRIDGES: readonly BridgeDef[] = [
  {
    id: 'west_highway_bridge',
    name: 'Alderbrook West Bridge',
    minX: -53.2,
    maxX: -42.8,
    minZ: -2.2,
    maxZ: 4.2,
    deckY: 0.08,
    railingThickness: 0.42,
    hasLanterns: true,
  },
  {
    id: 'north_woodland_bridge',
    name: 'North Creek Footbridge',
    minX: -53.2,
    maxX: -42.8,
    minZ: -50.6,
    maxZ: -45.4,
    deckY: 0.08,
    railingThickness: 0.42,
    hasLanterns: false,
  },
];

// Open ocean channel south of Port Mire pier linking Port Mire directly to the outer ocean
export const PORT_MIRE_CHANNEL: RectBounds = {
  minX: 96,
  maxX: 148,
  minZ: 21,
  maxZ: 96,
};

// Port Mire wooden dockside pier (walkable over the edge of the harbor water)
export const PORT_MIRE_PIER: RectBounds = {
  minX: 116.6,
  maxX: 123.4,
  minZ: 13.5,
  maxZ: 23.0,
};

// Uncharted Island 1: Frostpeak Isle (Northeast Ocean)
export const FROSTPEAK_ISLE: RectBounds = {
  minX: 252,
  maxX: 336,
  minZ: -220,
  maxZ: -130,
};

export const FROSTPEAK_GRASS: RectBounds = {
  minX: 270,
  maxX: 318,
  minZ: -184,
  maxZ: -146,
};

// Uncharted Island 2: Sunken Atoll (Southwest Ocean)
export const SUNKEN_ATOLL: RectBounds = {
  minX: -336,
  maxX: -248,
  minZ: 86,
  maxZ: 174,
};

export const SUNKEN_ATOLL_GRASS: RectBounds = {
  minX: -314,
  maxX: -266,
  minZ: 106,
  maxZ: 152,
};

// ============================================================================
// SOUTHERN ARCHIPELAGO (Ship-Accessible Mid-Game Islands, z > 105)
// ============================================================================

// Island 3: Pirate Cove Outpost (South-West Outer Ocean)
export const PIRATE_COVE_ISLE: RectBounds = {
  minX: -146,
  maxX: -62,
  minZ: 132,
  maxZ: 204,
};

export const PIRATE_COVE_GRASS: RectBounds = {
  minX: -130,
  maxX: -78,
  minZ: 150,
  maxZ: 186,
};

// Pirate Cove wooden coastal pier jutting north toward the mainland
export const PIRATE_COVE_PIER: RectBounds = {
  minX: -107.4,
  maxX: -100.6,
  minZ: 124.5,
  maxZ: 134.0,
};

// Island 4: Corsair's Shoal (Small sandy treasure cay in South-Central Ocean)
export const CORSAIR_SHOAL: RectBounds = {
  minX: -16,
  maxX: 34,
  minZ: 152,
  maxZ: 196,
};

// Island 5: Sunken Lighthouse Isle (South-East Outer Ocean)
export const LIGHTHOUSE_ISLE: RectBounds = {
  minX: 74,
  maxX: 146,
  minZ: 138,
  maxZ: 206,
};

export const LIGHTHOUSE_GRASS: RectBounds = {
  minX: 88,
  maxX: 132,
  minZ: 152,
  maxZ: 192,
};

// Optional Western/SW Frontier Wedge: Sunscorched Wastes (Desert & Oasis)
export const SUNSCORCHED_WASTES: RectBounds = {
  minX: -214,
  maxX: -124,
  minZ: 22,
  maxZ: 80,
};

export const OASIS_POOL_CENTER: [number, number] = [-166, 52];
export const OASIS_POOL_RADIUS = 5.4;

// Mountain-Ringed Northern Plateau: Dark Citadel (Airship-only access)
export const CITADEL_MOUNTAIN_OUTER: RectBounds = {
  minX: -68,
  maxX: 68,
  minZ: -352,
  maxZ: -264,
};

export const CITADEL_PLATEAU_INNER: RectBounds = {
  minX: -48,
  maxX: 48,
  minZ: -336,
  maxZ: -280,
};

export const CITADEL_GRASS_PAD: RectBounds = {
  minX: -24,
  maxX: 24,
  minZ: -298,
  maxZ: -282,
};

// Mountain-Ringed Hidden Sanctuary: Skycrest Shrine (Airship-only access)
export const SKYCREST_MOUNTAIN_OUTER: RectBounds = {
  minX: -204,
  maxX: -132,
  minZ: -254,
  maxZ: -186,
};

export const SKYCREST_GRASS_INNER: RectBounds = {
  minX: -186,
  maxX: -150,
  minZ: -236,
  maxZ: -204,
};

// Mainland beach strips (valid Sailing Ship docking zones)
export const MAINLAND_BEACHES: readonly RectBounds[] = [
  {minX: 96, maxX: 148, minZ: 14, maxZ: 21}, // Port Mire Harbor Beach
  {minX: -154, maxX: -82, minZ: 80, maxZ: 92}, // Southwest Coast Beach
  {minX: 154, maxX: 210, minZ: 80, maxZ: 92}, // Southeast Coast Beach
  {minX: 208, maxX: 220, minZ: -42, maxZ: 28}, // East Coast Beach
  {minX: 208, maxX: 220, minZ: -170, maxZ: -108}, // Northeast Coast Beach
];

export interface WaterColliderBox {
  id: string;
  center: [number, number, number];
  halfExtents: [number, number, number];
  /** True for solid bridge railings that stay mounted even when sailing (deck height only). */
  isRailing?: boolean;
}

export interface SolidCircleObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * Exact AABB collision descriptors for Alderbrook's stone walls, 4 corner bastions,
 * and town buildings (matching WorldEnvironment.tsx geometry) so on-foot sprinting
 * resolves smooth separate X/Z axis sliding BEFORE Rapier can snag on corners.
 */
export const ALDERBROOK_SOLID_AABBS: readonly RectBounds[] = [
  // 4 Corner Bastion Towers ([-24, -23], [24, -23], [-24, 25], [24, 25], half-extent 2.2)
  {minX: -26.2, maxX: -21.8, minZ: -25.2, maxZ: -20.8},
  {minX: 21.8, maxX: 26.2, minZ: -25.2, maxZ: -20.8},
  {minX: -26.2, maxX: -21.8, minZ: 22.8, maxZ: 27.2},
  {minX: 21.8, maxX: 26.2, minZ: 22.8, maxZ: 27.2},
  // Solid South Stone Wall (z = 25)
  {minX: -24.0, maxX: 24.0, minZ: 24.15, maxZ: 25.85},
  // North Stone Wall Wings (z = -23, wide gate opening between -5.2 and +5.2)
  {minX: -24.0, maxX: -5.2, minZ: -23.85, maxZ: -22.15},
  {minX: 5.2, maxX: 24.0, minZ: -23.85, maxZ: -22.15},
  // West Stone Wall Wings (x = -24, wide gate opening between -4.2 and +6.2)
  {minX: -24.85, maxX: -23.15, minZ: -23.0, maxZ: -4.2},
  {minX: -24.85, maxX: -23.15, minZ: 6.2, maxZ: 25.0},
  // East Stone Wall Wings (x = +24, wide gate opening between -4.2 and +6.2)
  {minX: 23.15, maxX: 24.85, minZ: -23.0, maxZ: -4.2},
  {minX: 23.15, maxX: 24.85, minZ: 6.2, maxZ: 25.0},
  // Alderbrook 4 Town Buildings (rotated +/-PI/2, matching FantasyBuilding CuboidColliders)
  // Iron Anvil Armory [-14.5, -11] (halfX 2.50, halfZ 2.98)
  {minX: -17.0, maxX: -12.0, minZ: -13.98, maxZ: -8.02},
  // Moonleaf Apothecary [14.5, -11] (halfX 2.40, halfZ 2.79)
  {minX: 12.1, maxX: 16.9, minZ: -13.79, maxZ: -8.21},
  // Guild Hall [-14.5, 13] (halfX 2.59, halfZ 3.17)
  {minX: -17.09, maxX: -11.91, minZ: 9.83, maxZ: 16.17},
  // Golden Flagon Inn [14.5, 13] (halfX 2.69, halfZ 3.26)
  {minX: 11.81, maxX: 17.19, minZ: 9.74, maxZ: 16.26},
];

/**
 * Rounded Alderbrook gatehouse pillars (6 total across N, W, E gates) & central Village Fountain.
 * Circular sliding deflects sprinting heroes smoothly around gate jambs with zero corner jitter.
 */
export const ALDERBROOK_SOLID_CIRCLES: readonly SolidCircleObstacle[] = [
  // North Gatehouse Pillars
  {id: 'gate_n_w', x: -5.1, z: -23.0, radius: 0.88},
  {id: 'gate_n_e', x: 5.1, z: -23.0, radius: 0.88},
  // West Gatehouse Pillars
  {id: 'gate_w_n', x: -24.0, z: -4.1, radius: 0.88},
  {id: 'gate_w_s', x: -24.0, z: 6.1, radius: 0.88},
  // East Gatehouse Pillars
  {id: 'gate_e_n', x: 24.0, z: -4.1, radius: 0.88},
  {id: 'gate_e_s', x: 24.0, z: 6.1, radius: 0.88},
  // Alderbrook Central Village Fountain
  {id: 'alderbrook_fountain', x: 0.0, z: 1.0, radius: 2.02},
];

/**
 * Exact AABB collision descriptors for every overworld bridge's north & south stone railings.
 */
export const BRIDGE_RAILING_AABBS: readonly RectBounds[] = OVERWORLD_BRIDGES.flatMap(
  (br) => [
    {
      minX: br.minX,
      maxX: br.maxX,
      minZ: br.minZ - br.railingThickness,
      maxZ: br.minZ,
    },
    {
      minX: br.minX,
      maxX: br.maxX,
      minZ: br.maxZ,
      maxZ: br.maxZ + br.railingThickness,
    },
  ],
);

// Recessed stone embankment margin outside Alderbrook Creek & Port Mire Harbor water edges
// so neither the party leader nor trailing followers ever clip onto recessed PixelWater riverbanks.
const RIVERBANK_CURB_PAD = 0.36;

/**
 * Solid AABB collision blockers for every river channel segment (carved cleanly
 * around walkable bridge decks), bridge side-railings, and Port Mire harbor water
 * (carved around the wooden dockside pier).
 */
export const OVERWORLD_WATER_COLLIDERS: readonly WaterColliderBox[] = (() => {
  const boxes: WaterColliderBox[] = [];
  const addBox = (
    id: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    height = 2.6,
    isRailing = false,
  ) => {
    const hw = (maxX - minX) * 0.5;
    const hd = (maxZ - minZ) * 0.5;
    if (hw <= 0.02 || hd <= 0.02) return;
    boxes.push({
      id,
      center: [(minX + maxX) * 0.5, height * 0.5, (minZ + maxZ) * 0.5],
      halfExtents: [hw, height * 0.5, hd],
      isRailing,
    });
  };

  // 1. Alderbrook Creek river channel segments carved strictly around bridge decks
  const sortedBridges = [...OVERWORLD_BRIDGES].sort((a, b) => a.minZ - b.minZ);
  let cursorZ = ALDERBROOK_CREEK.minZ;
  sortedBridges.forEach((br, idx) => {
    const segEnd = br.minZ - br.railingThickness;
    if (segEnd > cursorZ) {
      addBox(
        `creek_seg_${idx}`,
        ALDERBROOK_CREEK.minX,
        ALDERBROOK_CREEK.maxX,
        cursorZ,
        segEnd,
      );
    }
    // Solid north & south bridge side-railing colliders so characters cannot step off bridge edges
    addBox(
      `${br.id}_rail_n`,
      br.minX,
      br.maxX,
      br.minZ - br.railingThickness,
      br.minZ,
      1.6,
      true,
    );
    addBox(
      `${br.id}_rail_s`,
      br.minX,
      br.maxX,
      br.maxZ,
      br.maxZ + br.railingThickness,
      1.6,
      true,
    );
    cursorZ = br.maxZ + br.railingThickness;
  });
  if (ALDERBROOK_CREEK.maxZ > cursorZ) {
    addBox(
      'creek_seg_south',
      ALDERBROOK_CREEK.minX,
      ALDERBROOK_CREEK.maxX,
      cursorZ,
      ALDERBROOK_CREEK.maxZ,
    );
  }

  // 2. Port Mire Harbor Channel solid water blockers carved cleanly around Port Mire Pier
  addBox(
    'port_mire_water_w',
    PORT_MIRE_CHANNEL.minX,
    PORT_MIRE_PIER.minX,
    PORT_MIRE_CHANNEL.minZ,
    PORT_MIRE_CHANNEL.maxZ,
  );
  addBox(
    'port_mire_water_e',
    PORT_MIRE_PIER.maxX,
    PORT_MIRE_CHANNEL.maxX,
    PORT_MIRE_CHANNEL.minZ,
    PORT_MIRE_CHANNEL.maxZ,
  );
  addBox(
    'port_mire_water_s',
    PORT_MIRE_PIER.minX,
    PORT_MIRE_PIER.maxX,
    PORT_MIRE_PIER.maxZ,
    PORT_MIRE_CHANNEL.maxZ,
  );

  return boxes;
})();

export function inRect(x: number, z: number, r: RectBounds): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export function isOnPortMirePier(x: number, z: number, edgeMargin = 0): boolean {
  return (
    x >= PORT_MIRE_PIER.minX + edgeMargin &&
    x <= PORT_MIRE_PIER.maxX - edgeMargin &&
    z >= PORT_MIRE_PIER.minZ &&
    z <= PORT_MIRE_PIER.maxZ - edgeMargin
  );
}

export function isOnPirateCovePier(x: number, z: number, edgeMargin = 0): boolean {
  return (
    x >= PIRATE_COVE_PIER.minX + edgeMargin &&
    x <= PIRATE_COVE_PIER.maxX - edgeMargin &&
    z >= PIRATE_COVE_PIER.minZ + edgeMargin &&
    z <= PIRATE_COVE_PIER.maxZ
  );
}

/**
 * True when (x, z) is strictly on a walkable bridge deck inside its side railings.
 */
export function isOnBridgeDeck(x: number, z: number, zMargin = 0): boolean {
  for (const br of OVERWORLD_BRIDGES) {
    if (
      x >= br.minX &&
      x <= br.maxX &&
      z >= br.minZ + zMargin &&
      z <= br.maxZ - zMargin
    ) {
      return true;
    }
  }
  return false;
}

/**
 * True when (x, z) lies inside the Alderbrook Creek river channel footprint
 * (ignoring bridge decks).
 */
export function isInRiverChannel(x: number, z: number, pad = 0): boolean {
  return (
    x >= ALDERBROOK_CREEK.minX - pad &&
    x <= ALDERBROOK_CREEK.maxX + pad &&
    z >= ALDERBROOK_CREEK.minZ - pad &&
    z <= ALDERBROOK_CREEK.maxZ + pad
  );
}

/**
 * Returns the visual walking height (Y) for heroes & followers so characters
 * step smoothly onto bridge timber decks and Port Mire's wooden pier.
 */
export function getWalkSurfaceY(x: number, z: number): number {
  for (const br of OVERWORLD_BRIDGES) {
    if (z >= br.minZ - 0.1 && z <= br.maxZ + 0.1) {
      if (x >= br.minX + 0.7 && x <= br.maxX - 0.7) {
        return br.deckY;
      }
      if (x >= br.minX - 0.5 && x < br.minX + 0.7) {
        const t = (x - (br.minX - 0.5)) / 1.2;
        return br.deckY * Math.max(0, Math.min(1, t));
      }
      if (x > br.maxX - 0.7 && x <= br.maxX + 0.5) {
        const t = (br.maxX + 0.5 - x) / 1.2;
        return br.deckY * Math.max(0, Math.min(1, t));
      }
    }
  }
  if (isOnPortMirePier(x, z)) {
    if (z <= PORT_MIRE_PIER.minZ + 1.0) {
      const t = (z - PORT_MIRE_PIER.minZ) / 1.0;
      return 0.12 * Math.max(0, Math.min(1, t));
    }
    return 0.12;
  }
  if (isOnPirateCovePier(x, z)) {
    if (z >= PIRATE_COVE_PIER.maxZ - 1.0) {
      const t = (PIRATE_COVE_PIER.maxZ - z) / 1.0;
      return 0.12 * Math.max(0, Math.min(1, t));
    }
    return 0.12;
  }
  return 0;
}

/**
 * Deterministic terrain classifier shared by 3D movement, vehicle rules,
 * procedural prop placement, and the Realm Map.
 */
export function getTerrainKind(x: number, z: number): TerrainKind {
  if (
    x < WORLD_MIN_X ||
    x > WORLD_MAX_X ||
    z < WORLD_MIN_Z ||
    z > WORLD_MAX_Z
  ) {
    return 'ocean';
  }

  // 1. Uncharted Island 1: Frostpeak Isle (Northeast)
  if (inRect(x, z, FROSTPEAK_ISLE)) {
    if ((x <= 296 && z >= -142) || (x <= 264 && z >= -176)) {
      return 'beach';
    }
    if (inRect(x, z, FROSTPEAK_GRASS)) {
      return 'grass';
    }
    return 'land';
  }

  // 2. Uncharted Island 2: Sunken Atoll (Southwest)
  if (inRect(x, z, SUNKEN_ATOLL)) {
    if ((x >= -292 && z <= 98) || (x >= -260 && z <= 134)) {
      return 'beach';
    }
    if (inRect(x, z, SUNKEN_ATOLL_GRASS)) {
      return 'grass';
    }
    return 'land';
  }

  // 2b. Southern Archipelago — Pirate Cove Outpost
  if (inRect(x, z, PIRATE_COVE_ISLE)) {
    // North docking beach + SE buried treasure sandy cove
    if (z <= 148 || (x >= -78 && z >= 184)) {
      return 'beach';
    }
    // Town plaza center around Barnaby & Pip (no airship landing inside camp)
    if (x >= -122 && x <= -86 && z >= 152 && z <= 178) {
      return 'town';
    }
    if (inRect(x, z, PIRATE_COVE_GRASS)) {
      return 'grass';
    }
    return 'land';
  }

  // 2c. Southern Archipelago — Corsair's Shoal (pure sandy treasure cay)
  if (inRect(x, z, CORSAIR_SHOAL)) {
    return 'beach';
  }

  // 2d. Southern Archipelago — Sunken Lighthouse Isle
  if (inRect(x, z, LIGHTHOUSE_ISLE)) {
    if (z <= 150 || x <= 86) {
      return 'beach';
    }
    if (inRect(x, z, LIGHTHOUSE_GRASS)) {
      return 'grass';
    }
    return 'land';
  }

  // 3. Mountain-Ringed Dark Citadel Northern Plateau
  if (inRect(x, z, CITADEL_MOUNTAIN_OUTER)) {
    if (inRect(x, z, CITADEL_PLATEAU_INNER)) {
      if (inRect(x, z, CITADEL_GRASS_PAD)) {
        return 'grass';
      }
      return 'land';
    }
    return 'mountain';
  }

  // 4. Mountain-Ringed Skycrest Hidden Shrine Plateau
  if (inRect(x, z, SKYCREST_MOUNTAIN_OUTER)) {
    if (inRect(x, z, SKYCREST_GRASS_INNER)) {
      return 'grass';
    }
    return 'mountain';
  }

  // 5. Mainland Continent
  if (inRect(x, z, MAINLAND_BOUNDS)) {
    // Open ocean harbor channel south of Port Mire
    if (inRect(x, z, PORT_MIRE_CHANNEL)) {
      return 'ocean';
    }

    // Alderbrook Creek woodland river channel (impassable on foot except on bridges!)
    if (inRect(x, z, ALDERBROOK_CREEK)) {
      return 'river';
    }

    // Settlements (cannot land Airship on top of town roofs/walls)
    if (x >= -26 && x <= 26 && z >= -25 && z <= 27) return 'town';
    if (x >= -134 && x <= -96 && z >= -17 && z <= 19) return 'town';
    if (x >= 100 && x <= 136 && z >= -16 && z <= 14) return 'town';
    if (x >= -20 && x <= 20 && z >= -199 && z <= -165) return 'town';

    // Coastal beaches for Sailing Ship docking
    for (const b of MAINLAND_BEACHES) {
      if (inRect(x, z, b)) return 'beach';
    }

    // Optional Western/SW Frontier Wedge: Sunscorched Wastes desert sands
    if (inRect(x, z, SUNSCORCHED_WASTES)) {
      if (Math.hypot(x - OASIS_POOL_CENTER[0], z - OASIS_POOL_CENTER[1]) < OASIS_POOL_RADIUS) {
        return 'river';
      }
      return 'beach';
    }

    // Rocky volcanic Cinder Ridge (cannot land Airship on jagged crags)
    if (z < -142) {
      return 'land';
    }

    // Lush Verdant Wilds & Whispering Ruins grassy plains (valid Airship landing)
    return 'grass';
  }

  // 6. Outer Ocean surrounding the entire continent & islands
  return 'ocean';
}

/**
 * Single-point walkability check for on-foot characters:
 * allows bridge decks & Port Mire pier, blocks all river, ocean, and mountain tiles.
 */
export function canWalkOnFoot(x: number, z: number): boolean {
  if (isOnBridgeDeck(x, z, 0.25)) return true;
  if (isOnPortMirePier(x, z, 0.25)) return true;
  if (isOnPirateCovePier(x, z, 0.25)) return true;
  const k = getTerrainKind(x, z);
  return k !== 'ocean' && k !== 'river' && k !== 'mountain';
}

/**
 * Circle-footprint walkability test checking:
 * 1. Bridge side railings (exact circle-vs-AABB)
 * 2. Alderbrook stone walls, 4 corner bastions, town buildings & rounded gatehouse pillars
 * 3. Recessed riverbanks, harbor quay edges, ocean coastlines, and mountain rings
 */
export function canWalkOnFootWithRadius(
  x: number,
  z: number,
  radius = 0.42,
): boolean {
  // 1. Exact circle-vs-AABB check for all bridge side railings
  for (let i = 0; i < BRIDGE_RAILING_AABBS.length; i++) {
    const r = BRIDGE_RAILING_AABBS[i];
    if (circleIntersectsAabb(x, z, radius, r.minX, r.maxX, r.minZ, r.maxZ)) {
      return false;
    }
  }

  // 2. Fast neighborhood check for Alderbrook stone walls, corner bastions, buildings & gatehouse pillars
  if (x >= -29 && x <= 29 && z >= -28 && z <= 30) {
    for (let i = 0; i < ALDERBROOK_SOLID_AABBS.length; i++) {
      const b = ALDERBROOK_SOLID_AABBS[i];
      if (circleIntersectsAabb(x, z, radius, b.minX, b.maxX, b.minZ, b.maxZ)) {
        return false;
      }
    }
    for (let i = 0; i < ALDERBROOK_SOLID_CIRCLES.length; i++) {
      const c = ALDERBROOK_SOLID_CIRCLES[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.radius + radius;
      if (dx * dx + dz * dz < minD * minD) {
        return false;
      }
    }
  }

  // 3. Inside a walkable bridge deck safely away from railings -> always walkable!
  if (isOnBridgeDeck(x, z, radius)) {
    return true;
  }

  // 4. Inside Port Mire or Pirate Cove wooden pier safely away from pier drop-off edges -> walkable!
  if (isOnPortMirePier(x, z, radius)) {
    return true;
  }
  if (isOnPirateCovePier(x, z, radius)) {
    return true;
  }

  // 5. Keep character feet strictly off the recessed Alderbrook Creek stone embankment curb
  if (
    circleIntersectsAabb(
      x,
      z,
      radius + RIVERBANK_CURB_PAD,
      ALDERBROOK_CREEK.minX,
      ALDERBROOK_CREEK.maxX,
      ALDERBROOK_CREEK.minZ,
      ALDERBROOK_CREEK.maxZ,
    )
  ) {
    return false;
  }

  // 6. Keep character feet strictly off the recessed Port Mire Harbor quay drop-off
  if (
    circleIntersectsAabb(
      x,
      z,
      radius + 0.25,
      PORT_MIRE_CHANNEL.minX,
      PORT_MIRE_CHANNEL.maxX,
      PORT_MIRE_CHANNEL.minZ,
      PORT_MIRE_CHANNEL.maxZ,
    )
  ) {
    return false;
  }

  if (!canWalkOnFoot(x, z)) return false;

  // 7. Check 4 cardinal & 4 diagonal perimeter samples so feet never dip into ocean or mountain edges
  const d = radius * 0.7071;
  return (
    canWalkOnFoot(x + radius, z) &&
    canWalkOnFoot(x - radius, z) &&
    canWalkOnFoot(x, z + radius) &&
    canWalkOnFoot(x, z - radius) &&
    canWalkOnFoot(x + d, z + d) &&
    canWalkOnFoot(x - d, z + d) &&
    canWalkOnFoot(x + d, z - d) &&
    canWalkOnFoot(x - d, z - d)
  );
}

/**
 * Smooth separate X/Z axis sliding collision resolver against Alderbrook's stone walls,
 * corner bastions, gatehouse pillars, town buildings, bridge side railings, riverbanks,
 * ocean coastlines, and mountain rings. Prevents snagging or corner jitter while sprinting.
 */
export function resolveOnFootWaterSlide(
  prevX: number,
  prevZ: number,
  desiredX: number,
  desiredZ: number,
  radius = 0.42,
): {x: number; z: number; blockedX: boolean; blockedZ: boolean} {
  if (canWalkOnFootWithRadius(desiredX, desiredZ, radius)) {
    return {x: desiredX, z: desiredZ, blockedX: false, blockedZ: false};
  }

  // 1. Tangential circular deflection around Alderbrook gatehouse pillars & Village Fountain
  if (desiredX >= -29 && desiredX <= 29 && desiredZ >= -28 && desiredZ <= 30) {
    let slideX = desiredX;
    let slideZ = desiredZ;
    let pushed = false;
    for (let i = 0; i < ALDERBROOK_SOLID_CIRCLES.length; i++) {
      const c = ALDERBROOK_SOLID_CIRCLES[i];
      const dx = slideX - c.x;
      const dz = slideZ - c.z;
      const minD = c.radius + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        slideX = c.x + nx * (minD + 0.008);
        slideZ = c.z + nz * (minD + 0.008);
        pushed = true;
      }
    }
    if (pushed && canWalkOnFootWithRadius(slideX, slideZ, radius)) {
      return {
        x: slideX,
        z: slideZ,
        blockedX: Math.abs(slideX - desiredX) > 1e-4,
        blockedZ: Math.abs(slideZ - desiredZ) > 1e-4,
      };
    }
  }

  // 2. Separate X and Z axis checks so sprinting diagonally against walls, corner bastions,
  //    bridge railings, or riverbanks slides smoothly along the unblocked tangent axis.
  let outX = prevX;
  let outZ = prevZ;
  const canFullX = canWalkOnFootWithRadius(desiredX, prevZ, radius);
  const canFullZ = canWalkOnFootWithRadius(prevX, desiredZ, radius);

  if (canFullX && !canFullZ) {
    outX = desiredX;
    // Binary-search Z flush to the blocking surface while keeping full X slide
    if (desiredZ !== prevZ) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 5; i++) {
        const mid = (lo + hi) * 0.5;
        const tz = prevZ + (desiredZ - prevZ) * mid;
        if (canWalkOnFootWithRadius(outX, tz, radius)) lo = mid;
        else hi = mid;
      }
      outZ = prevZ + (desiredZ - prevZ) * lo;
    }
    return {
      x: outX,
      z: outZ,
      blockedX: false,
      blockedZ: Math.abs(outZ - desiredZ) > 1e-4,
    };
  }

  if (canFullZ && !canFullX) {
    outZ = desiredZ;
    // Binary-search X flush to the blocking surface while keeping full Z slide
    if (desiredX !== prevX) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 5; i++) {
        const mid = (lo + hi) * 0.5;
        const tx = prevX + (desiredX - prevX) * mid;
        if (canWalkOnFootWithRadius(tx, outZ, radius)) lo = mid;
        else hi = mid;
      }
      outX = prevX + (desiredX - prevX) * lo;
    }
    return {
      x: outX,
      z: outZ,
      blockedX: Math.abs(outX - desiredX) > 1e-4,
      blockedZ: false,
    };
  }

  if (canFullX && canFullZ) {
    // Sharp outer corner (e.g. bastion or bridge railing corner): commit the stronger axis cleanly
    if (Math.abs(desiredX - prevX) >= Math.abs(desiredZ - prevZ)) {
      return {x: desiredX, z: prevZ, blockedX: false, blockedZ: true};
    }
    return {x: prevX, z: desiredZ, blockedX: true, blockedZ: false};
  }

  // 3. Both full steps hit a boundary: sequential separate X then Z flush binary search
  if (desiredX !== prevX) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) * 0.5;
      const tx = prevX + (desiredX - prevX) * mid;
      if (canWalkOnFootWithRadius(tx, outZ, radius)) lo = mid;
      else hi = mid;
    }
    outX = prevX + (desiredX - prevX) * lo;
  }
  if (desiredZ !== prevZ) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) * 0.5;
      const tz = prevZ + (desiredZ - prevZ) * mid;
      if (canWalkOnFootWithRadius(outX, tz, radius)) lo = mid;
      else hi = mid;
    }
    outZ = prevZ + (desiredZ - prevZ) * lo;
  }

  return {
    x: outX,
    z: outZ,
    blockedX: Math.abs(outX - desiredX) > 1e-4,
    blockedZ: Math.abs(outZ - desiredZ) > 1e-4,
  };
}

/**
 * Zero-GC follower clamp keeping all 3 trailing heroes strictly on valid walkable
 * terrain so they NEVER clip onto recessed PixelWater riverbanks, harbor quays,
 * bridge railings, or Alderbrook walls/bastions.
 */
export function clampFollowerToWalkableTerrain(
  x: number,
  z: number,
  leaderX: number,
  leaderZ: number,
  out: {x: number; z: number},
  radius = 0.44,
): void {
  // Fast path: already strictly valid and clear of recessed riverbanks & walls
  if (canWalkOnFootWithRadius(x, z, radius)) {
    out.x = x;
    out.z = z;
    return;
  }

  // 1. If straddling the recessed Alderbrook Creek riverbank outside a bridge deck,
  //    push cleanly back onto the nearer dry bank edge.
  if (
    !isOnBridgeDeck(x, z, radius) &&
    circleIntersectsAabb(
      x,
      z,
      radius + RIVERBANK_CURB_PAD,
      ALDERBROOK_CREEK.minX,
      ALDERBROOK_CREEK.maxX,
      ALDERBROOK_CREEK.minZ,
      ALDERBROOK_CREEK.maxZ,
    )
  ) {
    const midX = (ALDERBROOK_CREEK.minX + ALDERBROOK_CREEK.maxX) * 0.5;
    const safeBankX =
      (leaderX <= midX ? ALDERBROOK_CREEK.minX - (radius + RIVERBANK_CURB_PAD + 0.04) : ALDERBROOK_CREEK.maxX + (radius + RIVERBANK_CURB_PAD + 0.04));
    if (canWalkOnFootWithRadius(safeBankX, z, radius)) {
      out.x = safeBankX;
      out.z = z;
      return;
    }
  }

  // 2. Otherwise binary-search back along the chord toward the valid Party Leader
  let lo = 0; // at follower (invalid)
  let hi = 1; // at leader (valid)
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) * 0.5;
    const tx = x + (leaderX - x) * mid;
    const tz = z + (leaderZ - z) * mid;
    if (canWalkOnFootWithRadius(tx, tz, radius)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  const candX = x + (leaderX - x) * hi;
  const candZ = z + (leaderZ - z) * hi;
  if (canWalkOnFootWithRadius(candX, candZ, radius)) {
    out.x = candX;
    out.z = candZ;
    return;
  }

  // 3. Final fallback: nearest dry point around the leader
  const [dryX, dryZ] = findNearestDryPoint(leaderX, leaderZ, radius);
  out.x = dryX;
  out.z = dryZ;
}

/**
 * Safety rescue helper: if a loaded save or spawned follower ever lands inside
 * water or on a railing, returns the nearest valid walkable dry/bridge point.
 */
export function findNearestDryPoint(
  x: number,
  z: number,
  radius = 0.42,
): [number, number] {
  if (canWalkOnFootWithRadius(x, z, radius)) return [x, z];
  const radii = [0.6, 1.2, 2.2, 3.6, 5.2, 7.5];
  const steps = 16;
  for (const r of radii) {
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const tx = x + Math.cos(ang) * r;
      const tz = z + Math.sin(ang) * r;
      if (canWalkOnFootWithRadius(tx, tz, radius)) {
        return [tx, tz];
      }
    }
  }
  return [0, 9.5];
}

export function canSailAt(x: number, z: number): boolean {
  if (
    x < WORLD_MIN_X + 10 ||
    x > WORLD_MAX_X - 10 ||
    z < WORLD_MIN_Z + 10 ||
    z > WORLD_MAX_Z - 10
  ) {
    return false;
  }
  return getTerrainKind(x, z) === 'ocean';
}

/**
 * Finds the nearest reachable beach or Port Mire pier tile adjacent to the Sailing Ship.
 */
export function findDockBeachPoint(
  shipX: number,
  shipZ: number,
): [number, number] | null {
  const radii = [3.2, 4.8, 6.4, 8.2, 10.2];
  const steps = 16;
  for (const r of radii) {
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const tx = shipX + Math.cos(ang) * r;
      const tz = shipZ + Math.sin(ang) * r;
      if (
        (isOnPortMirePier(tx, tz, 0.42) ||
          isOnPirateCovePier(tx, tz, 0.42) ||
          getTerrainKind(tx, tz) === 'beach') &&
        canWalkOnFootWithRadius(tx, tz, 0.42)
      ) {
        return [tx, tz];
      }
    }
  }
  return null;
}

/**
 * Airship may land cleanly on any open grass tile (mainland meadows, island grass,
 * Dark Citadel grass landing pad, or Skycrest Hidden Shrine glade).
 */
export function canAirshipLand(x: number, z: number): boolean {
  return getTerrainKind(x, z) === 'grass';
}

/**
 * Classifies the overworld region for banners, music, lighting, and encounters.
 */
export function getOverworldRegion(x: number, z: number): WorldRegionId {
  // Uncharted & Southern Archipelago Islands
  if (inRect(x, z, FROSTPEAK_ISLE)) return 'frostpeak_isle';
  if (inRect(x, z, SUNKEN_ATOLL)) return 'sunken_atoll';
  if (inRect(x, z, PIRATE_COVE_ISLE)) return 'pirate_cove';
  if (inRect(x, z, LIGHTHOUSE_ISLE)) return 'lighthouse_isle';
  if (inRect(x, z, CORSAIR_SHOAL)) return 'corsair_shoal';
  // Hidden Mountain Shrine Plateau
  if (inRect(x, z, SKYCREST_MOUNTAIN_OUTER)) return 'skypass_shrine';
  // Dark Citadel Mountain Plateau
  if (inRect(x, z, CITADEL_MOUNTAIN_OUTER) || z < -274) return 'citadel';

  // Safe settlements
  if (x >= -24 && x <= 24 && z >= -23 && z <= 25) return 'town';
  if (x >= -132 && x <= -98 && z >= -15 && z <= 17) return 'briargate';
  if (x >= 101 && x <= 135 && z >= -15 && z <= 23) return 'port_mire';
  if (x >= -18 && x <= 18 && z >= -197 && z <= -167) return 'ashenwatch';

  // Outer Ocean & Harbor Channel
  if (getTerrainKind(x, z) === 'ocean') return 'ocean';

  // Optional Desert Oasis Frontier Wedge
  if (inRect(x, z, SUNSCORCHED_WASTES)) return 'sunscorched_wastes';

  // Mainland Frontiers
  if (z < -142) return 'ridge';
  if (x > 24 || z < -86) return 'ruins';
  return 'wilds';
}

// ============================================================================
// INDOOR DUNGEON WALL, CHASM, GATE & PILLAR COLLISION ENFORCEMENT
// Deterministic circle-vs-AABB & circle-vs-pillar resolver with smooth sliding
// ============================================================================

export interface DungeonCollisionContext {
  dungeonId: DungeonId;
  activatedSwitches: string[];
  unlockedDoors: string[];
  solvedVaults: string[];
  defeatedMiniBosses: string[];
  openedSecretWalls: string[];
}

function circleIntersectsAabb(
  cx: number,
  cz: number,
  r: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const nearestX = Math.max(minX, Math.min(cx, maxX));
  const nearestZ = Math.max(minZ, Math.min(cz, maxZ));
  const dx = cx - nearestX;
  const dz = cz - nearestZ;
  return dx * dx + dz * dz < r * r;
}

/**
 * Checks whether a character with footprint `radius` at `(x, z)` is strictly clear
 * of all dungeon walls (`#`), water/lava chasms (`~`), sealed doors/vine gates,
 * unbroken secret walls, and carved stone pillars.
 */
export function canWalkInDungeonWithRadius(
  x: number,
  z: number,
  ctx: DungeonCollisionContext,
  radius = 0.44,
): boolean {
  const def = DUNGEONS[ctx.dungeonId];
  if (!isWithinDungeonBounds(def, x, z)) return false;

  const rows = def.grid.length;
  const cols = def.grid[0].length;
  const halfCell = DUNGEON_CELL_SIZE * 0.5;
  const wallInset = 0.16;
  const [centerCol, centerRow] = worldToGrid(x, z);

  // 1. Check solid wall ('#') & chasm ('~') cells in a 3x3 neighborhood around the character
  for (let dr = -1; dr <= 1; dr++) {
    const r = centerRow + dr;
    for (let dc = -1; dc <= 1; dc++) {
      const c = centerCol + dc;
      const outOfRange = r < 0 || r >= rows || c < 0 || c >= cols;
      const ch = outOfRange ? '#' : def.grid[r][c];
      if (!isDungeonCharWalkable(ch)) {
        const [wx, wz] = gridToWorld(c, r);
        const h = halfCell - wallInset;
        if (
          circleIntersectsAabb(x, z, radius, wx - h, wx + h, wz - h, wz + h)
        ) {
          return false;
        }
      }
    }
  }

  // 2. Check sealed Boss Sanctum Gate (when seals remain locked)
  const sealState = getBossSealProgress(
    def,
    ctx.activatedSwitches,
    ctx.defeatedMiniBosses,
    ctx.unlockedDoors,
  );
  if (!sealState.isOpen) {
    const [bx, bz] = gridToWorld(def.bossDoorCell[0], def.bossDoorCell[1]);
    if (
      circleIntersectsAabb(
        x,
        z,
        radius,
        bx - (halfCell - 0.12),
        bx + (halfCell - 0.12),
        bz - 0.55,
        bz + 0.55,
      )
    ) {
      return false;
    }
  }

  // 3. Check locked Vine Gate / Wing Gate (e.g. Mossback Hollow Room 1 Vine Gate)
  if (
    def.wingDoorCell &&
    def.wingSwitchId &&
    !ctx.activatedSwitches.includes(def.wingSwitchId)
  ) {
    const [gx, gz] = gridToWorld(def.wingDoorCell[0], def.wingDoorCell[1]);
    if (
      circleIntersectsAabb(
        x,
        z,
        radius,
        gx - (halfCell - 0.12),
        gx + (halfCell - 0.12),
        gz - 0.55,
        gz + 0.55,
      )
    ) {
      return false;
    }
  }

  // 4. Check unbroken Secret Cracked Wall
  if (
    def.secretWallCell &&
    def.secretWallId &&
    !ctx.openedSecretWalls.includes(def.secretWallId)
  ) {
    const [sx, sz] = gridToWorld(def.secretWallCell[0], def.secretWallCell[1]);
    const h = halfCell - wallInset;
    if (circleIntersectsAabb(x, z, radius, sx - h, sx + h, sz - h, sz + h)) {
      return false;
    }
  }

  // 4b. Check sealed Optional Puzzle Vault Gate
  if (
    def.vaultDoor &&
    !ctx.solvedVaults.includes(def.vaultDoor.vaultId)
  ) {
    const [vx, vz] = gridToWorld(def.vaultDoor.cell[0], def.vaultDoor.cell[1]);
    if (
      circleIntersectsAabb(
        x,
        z,
        radius,
        vx - (halfCell - 0.12),
        vx + (halfCell - 0.12),
        vz - 0.55,
        vz + 0.55,
      )
    ) {
      return false;
    }
  }

  // 5. Enforce solid Dungeon Stone Pillar collision (circle-vs-pillar)
  for (let i = 0; i < def.pillars.length; i++) {
    const p = def.pillars[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const minDist = p.radius + radius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return false;
    }
  }

  return true;
}

/**
 * Smooth sliding collision resolver for indoor dungeon walls, chasms, gates, and
 * stone pillars so heroes glide cleanly around pillars and walls without snagging.
 */
export function resolveDungeonWallPillarSlide(
  prevX: number,
  prevZ: number,
  desiredX: number,
  desiredZ: number,
  ctx: DungeonCollisionContext,
  radius = 0.44,
): {x: number; z: number; blockedX: boolean; blockedZ: boolean} {
  if (canWalkInDungeonWithRadius(desiredX, desiredZ, ctx, radius)) {
    return {x: desiredX, z: desiredZ, blockedX: false, blockedZ: false};
  }

  // Try smooth tangential slide around any overlapped pillar first
  const def = DUNGEONS[ctx.dungeonId];
  let slideX = desiredX;
  let slideZ = desiredZ;
  for (let i = 0; i < def.pillars.length; i++) {
    const p = def.pillars[i];
    const dx = slideX - p.x;
    const dz = slideZ - p.z;
    const minDist = p.radius + radius;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq);
      const nx = d > 1e-4 ? dx / d : 1;
      const nz = d > 1e-4 ? dz / d : 0;
      slideX = p.x + nx * (minDist + 0.008);
      slideZ = p.z + nz * (minDist + 0.008);
    }
  }
  if (
    (slideX !== desiredX || slideZ !== desiredZ) &&
    canWalkInDungeonWithRadius(slideX, slideZ, ctx, radius)
  ) {
    return {
      x: slideX,
      z: slideZ,
      blockedX: Math.abs(slideX - desiredX) > 1e-4,
      blockedZ: Math.abs(slideZ - desiredZ) > 1e-4,
    };
  }

  // Axis-separated wall & gate sliding
  const canX = canWalkInDungeonWithRadius(desiredX, prevZ, ctx, radius);
  const canZ = canWalkInDungeonWithRadius(prevX, desiredZ, ctx, radius);

  if (canX && !canZ) {
    return {x: desiredX, z: prevZ, blockedX: false, blockedZ: true};
  }
  if (canZ && !canX) {
    return {x: prevX, z: desiredZ, blockedX: true, blockedZ: false};
  }
  if (canX && canZ) {
    if (Math.abs(desiredX - prevX) >= Math.abs(desiredZ - prevZ)) {
      return {x: desiredX, z: prevZ, blockedX: false, blockedZ: true};
    }
    return {x: prevX, z: desiredZ, blockedX: true, blockedZ: false};
  }

  // Binary-search flush to the nearest wall/pillar boundary along each axis
  let outX = prevX;
  let outZ = prevZ;
  if (desiredX !== prevX) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) * 0.5;
      const tx = prevX + (desiredX - prevX) * mid;
      if (canWalkInDungeonWithRadius(tx, outZ, ctx, radius)) lo = mid;
      else hi = mid;
    }
    outX = prevX + (desiredX - prevX) * lo;
  }
  if (desiredZ !== prevZ) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) * 0.5;
      const tz = prevZ + (desiredZ - prevZ) * mid;
      if (canWalkInDungeonWithRadius(outX, tz, ctx, radius)) lo = mid;
      else hi = mid;
    }
    outZ = prevZ + (desiredZ - prevZ) * lo;
  }

  return {
    x: outX,
    z: outZ,
    blockedX: Math.abs(outX - desiredX) > 1e-4,
    blockedZ: Math.abs(outZ - desiredZ) > 1e-4,
  };
}

/**
 * Safety rescue helper inside dungeons: finds the closest valid floor point
 * strictly clear of walls, chasms, closed gates, and pillars.
 */
export function findNearestSafeDungeonPoint(
  x: number,
  z: number,
  ctx: DungeonCollisionContext,
  radius = 0.44,
): [number, number] {
  if (canWalkInDungeonWithRadius(x, z, ctx, radius)) return [x, z];
  const radii = [0.55, 1.1, 1.9, 3.0, 4.5];
  const steps = 16;
  for (const r of radii) {
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const tx = x + Math.cos(ang) * r;
      const tz = z + Math.sin(ang) * r;
      if (canWalkInDungeonWithRadius(tx, tz, ctx, radius)) {
        return [tx, tz];
      }
    }
  }
  const def = DUNGEONS[ctx.dungeonId];
  return [def.spawn[0], def.spawn[1]];
}
