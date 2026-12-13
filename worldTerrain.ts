// tslint:disable
/* eslint-disable */
import type {WorldRegionId} from './types';

// ============================================================================
// EXPANDED CONTINENT, OUTER OCEAN, UNCHARTED ISLANDS & MOUNTAIN PLATEAUS
// Single source of truth for WorldEnvironment, Game navigation, and WorldMapModal
// ============================================================================

export const WORLD_MIN_X = -360;
export const WORLD_MAX_X = 360;
export const WORLD_MIN_Z = -380;
export const WORLD_MAX_Z = 200;

// Moved far east so the 3D Battle Diorama never overlaps the expanded outer ocean
export const BATTLE_ARENA_X = 1200;

// Default vehicle spawn points
export const DEFAULT_SHIP_POS: [number, number] = [120, 25.5]; // Port Mire Harbor Pier
export const DEFAULT_AIRSHIP_POS: [number, number] = [16, -34]; // Sunlit meadow outside Alderbrook North Gate

export type TerrainKind =
  | 'ocean'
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

export const MAINLAND_BOUNDS: RectBounds = {
  minX: -220,
  maxX: 220,
  minZ: -346,
  maxZ: 92,
};

// Open ocean channel south of Port Mire pier linking Port Mire directly to the outer ocean
export const PORT_MIRE_CHANNEL: RectBounds = {
  minX: 96,
  maxX: 148,
  minZ: 21,
  maxZ: 96,
};

// Port Mire wooden dockside pier (walkable over the edge of the harbor water)
export const PORT_MIRE_PIER: RectBounds = {
  minX: 116.4,
  maxX: 123.6,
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

export function inRect(x: number, z: number, r: RectBounds): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export function isOnPortMirePier(x: number, z: number): boolean {
  return inRect(x, z, PORT_MIRE_PIER);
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

    // Settlements (cannot land Airship on top of town roofs/walls)
    if (x >= -26 && x <= 26 && z >= -25 && z <= 27) return 'town';
    if (x >= -134 && x <= -96 && z >= -17 && z <= 19) return 'town';
    if (x >= 100 && x <= 136 && z >= -16 && z <= 14) return 'town';
    if (x >= -20 && x <= 20 && z >= -199 && z <= -165) return 'town';

    // Coastal beaches for Sailing Ship docking
    for (const b of MAINLAND_BEACHES) {
      if (inRect(x, z, b)) return 'beach';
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

export function canWalkOnFoot(x: number, z: number): boolean {
  if (isOnPortMirePier(x, z)) return true;
  const k = getTerrainKind(x, z);
  return k !== 'ocean' && k !== 'mountain';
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
      if (isOnPortMirePier(tx, tz) || getTerrainKind(tx, tz) === 'beach') {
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
  // Uncharted Islands
  if (inRect(x, z, FROSTPEAK_ISLE)) return 'frostpeak_isle';
  if (inRect(x, z, SUNKEN_ATOLL)) return 'sunken_atoll';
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

  // Mainland Frontiers
  if (z < -142) return 'ridge';
  if (x > 24 || z < -86) return 'ruins';
  return 'wilds';
}
