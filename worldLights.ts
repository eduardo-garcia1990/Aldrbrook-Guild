// tslint:disable
/* eslint-disable */
import {TOWN_AND_WORLD_INTERACTABLES} from './constants';

export interface WarmLightPoint {
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  flickerAmp: number;
  flickerSpeed: number;
  phase: number;
  campfireId?: string;
}

let cachedWarmLights: WarmLightPoint[] | null = null;

/**
 * Shared registry of all warm lanterns, glowing hearth windows, outdoor forges,
 * campfires, shrine braziers, and Cinder Ridge lava fissures.
 * Used both by DynamicWarmPointLights and reactive character sprite highlights.
 */
export function getWorldWarmLights(): WarmLightPoint[] {
  if (cachedWarmLights) return cachedWarmLights;
  const list: WarmLightPoint[] = [];
  const add = (
    x: number,
    y: number,
    z: number,
    color: string,
    intensity: number,
    distance: number,
    flickerAmp = 0.14,
    flickerSpeed = 8.5,
    campfireId?: string,
  ) => {
    list.push({
      x,
      y,
      z,
      color,
      intensity,
      distance,
      flickerAmp,
      flickerSpeed,
      phase: x * 0.37 + z * 0.53 + list.length * 1.1,
      campfireId,
    });
  };

  // 1. Alderbrook Town Lanterns & West Bridge Lanterns (Warm flickering golden pools on cobblestones)
  const alderLanterns: Array<[number, number]> = [
    [-5.8, -16],
    [5.8, -16],
    [-16, -4.5],
    [-16, 6.5],
    [16, -4.5],
    [16, 6.5],
    [-6.5, 8.5],
    [6.5, 8.5],
    [-52.8, -2.45],
    [-43.2, 4.45],
  ];
  for (const [lx, lz] of alderLanterns) {
    add(lx, 3.1, lz, '#ffae47', 29, 15.5, 0.17, 9.2);
  }

  // 2. Alderbrook Glowing Building Windows & Armory Forge Coals
  add(-11.4, 2.0, -11, '#ff8e2b', 34, 15.0, 0.24, 11.2);
  add(11.6, 2.0, -11, '#ffb357', 24, 13.0, 0.1, 4.8);
  add(-11.2, 2.1, 13, '#ffb254', 26, 13.5, 0.1, 4.4);
  add(11.1, 2.1, 13, '#ffa43d', 28, 14.0, 0.12, 5.2);

  // 3. Briargate Outpost Lanterns & Windows
  add(-129.2, 3.1, -3.4, '#ffae47', 29, 15.5, 0.17, 9.0);
  add(-100.8, 3.1, -3.4, '#ffae47', 29, 15.5, 0.17, 9.5);
  add(-115, 3.1, 6.2, '#ffae47', 31, 16.0, 0.17, 8.8);
  add(-122.5, 2.0, -4.8, '#ffb357', 24, 13.0, 0.1, 4.5);
  add(-107.5, 2.0, -4.8, '#ffa43d', 26, 13.5, 0.12, 5.2);

  // 4. Port Mire Misty Harbor Lanterns & Warm Windows
  add(104.5, 3.1, -3.4, '#ffb559', 32, 16.5, 0.16, 8.4);
  add(131.5, 3.1, -3.4, '#ffb559', 32, 16.5, 0.16, 8.8);
  add(117.0, 3.1, 15.2, '#ffbd66', 34, 17.0, 0.18, 9.4);
  add(123.0, 3.1, 15.2, '#ffbd66', 34, 17.0, 0.18, 9.1);
  add(110.5, 2.0, -4.8, '#ffaa4a', 25, 13.5, 0.11, 4.8);
  add(125.5, 2.0, -4.8, '#ffaa4a', 26, 14.0, 0.12, 5.0);

  // 5. Ashenwatch Bastion Ember Lanterns & Smithy Forge
  add(-5.2, 3.1, -194.2, '#ff8d36', 32, 16.0, 0.2, 10.2);
  add(5.2, 3.1, -194.2, '#ff8d36', 32, 16.0, 0.2, 10.6);
  add(-5.2, 3.1, -169.8, '#ff8d36', 32, 16.0, 0.2, 9.8);
  add(5.2, 3.1, -169.8, '#ff8d36', 32, 16.0, 0.2, 10.0);
  add(-8.5, 1.9, -182, '#ff641c', 36, 16.0, 0.26, 12.2);
  add(8.6, 2.0, -182, '#ffa84a', 25, 13.5, 0.12, 5.0);

  // 6. Cinder Ridge Glowing Lava Fissure Underlights
  const lavaLights: Array<[number, number]> = [
    [-42, -176],
    [44, -188],
    [-36, -228],
    [38, -234],
    [-78, -214],
    [80, -210],
  ];
  for (const [lx, lz] of lavaLights) {
    add(lx, 1.1, lz, '#ff5417', 34, 24, 0.18, 4.4);
  }

  // 7. Campfires & Shrine / Dungeon Entrance Braziers
  for (const def of TOWN_AND_WORLD_INTERACTABLES) {
    if (def.kind === 'campfire') {
      add(
        def.position[0],
        1.3,
        def.position[2],
        '#ff8129',
        36,
        16.5,
        0.26,
        12.5,
        def.id,
      );
    } else if (
      def.kind === 'dungeon_entrance' ||
      def.kind === 'boss_shrine' ||
      def.kind === 'hidden_shrine'
    ) {
      const col =
        def.bossRegion === 4
          ? '#d178ff'
          : def.kind === 'hidden_shrine'
            ? '#78d4ff'
            : '#ff9433';
      add(
        def.position[0] - 2.9,
        2.0,
        def.position[2] + 1.4,
        col,
        28,
        15.5,
        0.2,
        10.0,
      );
      add(
        def.position[0] + 2.9,
        2.0,
        def.position[2] + 1.4,
        col,
        28,
        15.5,
        0.2,
        10.5,
      );
    }
  }

  cachedWarmLights = list;
  return list;
}

/**
 * Zero-GC reactive lantern/campfire warmth evaluator for character & NPC sprites.
 * Returns normalized warm rim glow intensity [0..1] based on proximity to the nearest
 * active lantern, hearth window, campfire, brazier, or lava fissure.
 */
export function sampleSpriteWarmth(
  wx: number,
  wz: number,
  time: number,
): number {
  const lights = getWorldWarmLights();
  let best = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const dx = wx - l.x;
    const dz = wz - l.z;
    const dSq = dx * dx + dz * dz;
    const maxR = Math.min(10.5, l.distance * 0.78);
    if (dSq >= maxR * maxR) continue;
    const falloff = 1 - Math.sqrt(dSq) / maxR;
    const flick =
      0.92 +
      Math.sin(time * l.flickerSpeed + l.phase) * (l.flickerAmp * 0.85);
    const contrib = falloff * falloff * flick;
    if (contrib > best) best = contrib;
  }
  return Math.min(1, best);
}
