// tslint:disable
/* eslint-disable */
import React from 'react';
import {SETTLEMENTS, THEME, TOWN_AND_WORLD_INTERACTABLES} from './constants';
import {
  DUNGEON_CELL_SIZE,
  DUNGEON_GRID_COLS,
  DUNGEON_GRID_ROWS,
  DUNGEONS,
  getBossSealProgress,
  getDungeonRoomAt,
  gridToWorld,
} from './dungeons';
import {
  PixelAirshipIcon,
  PixelBountyStarIcon,
  PixelCampfireIcon,
  PixelChestIcon,
  PixelHandCursor,
  PixelLoreIcon,
  PixelMapIcon,
  PixelShipIcon,
  PixelShrineIcon,
} from './pixelSprites';
import type {
  DungeonId,
  PlayerMapPos,
  SecretBossId,
  SideQuestId,
  TurnInWaypoint,
  VehicleId,
} from './types';
import {getEndgameProgressionState} from './utils';
import {gameAudio, MenuOverlay} from './utils/helper';
import {
  ALDERBROOK_CREEK,
  CITADEL_GRASS_PAD,
  CITADEL_MOUNTAIN_OUTER,
  CITADEL_PLATEAU_INNER,
  CORSAIR_SHOAL,
  DEFAULT_AIRSHIP_POS,
  DEFAULT_SHIP_POS,
  FROSTPEAK_ISLE,
  inRect,
  LIGHTHOUSE_GRASS,
  LIGHTHOUSE_ISLE,
  MAINLAND_BEACHES,
  MAINLAND_BOUNDS,
  OASIS_POOL_CENTER,
  OVERWORLD_BRIDGES,
  PIRATE_COVE_GRASS,
  PIRATE_COVE_ISLE,
  PIRATE_COVE_PIER,
  PORT_MIRE_CHANNEL,
  SKYCREST_GRASS_INNER,
  SKYCREST_MOUNTAIN_OUTER,
  SUNKEN_ATOLL,
  SUNSCORCHED_WASTES,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from './worldTerrain';

const MAP_MIN_X = WORLD_MIN_X;
const MAP_MAX_X = WORLD_MAX_X;
const MAP_MIN_Z = WORLD_MIN_Z;
const MAP_MAX_Z = WORLD_MAX_Z;

function toPctX(x: number) {
  return ((x - MAP_MIN_X) / (MAP_MAX_X - MAP_MIN_X)) * 100;
}

function toPctY(z: number) {
  return ((z - MAP_MIN_Z) / (MAP_MAX_Z - MAP_MIN_Z)) * 100;
}

function resolveAirshipMooringStatus(opts: {
  airshipUnlocked: boolean;
  canPromote: boolean;
  activeVehicle: VehicleId;
  airshipPos: [number, number];
}): {
  shortLabel: string;
  atAlderbrookGate: boolean;
  needsRecall: boolean;
} {
  const {airshipUnlocked, canPromote, activeVehicle, airshipPos} = opts;
  if (!airshipUnlocked) {
    return {
      shortLabel: canPromote ? 'Promote @ Vance' : 'Locked',
      atAlderbrookGate: false,
      needsRecall: false,
    };
  }
  if (activeVehicle === 'airship') {
    return {
      shortLabel: 'Airborne',
      atAlderbrookGate: false,
      needsRecall: false,
    };
  }
  const distAlderbrook = Math.hypot(
    airshipPos[0] - DEFAULT_AIRSHIP_POS[0],
    airshipPos[1] - DEFAULT_AIRSHIP_POS[1],
  );
  if (distAlderbrook <= 10) {
    return {
      shortLabel: 'Alderbrook Gate',
      atAlderbrookGate: true,
      needsRecall: false,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], CITADEL_MOUNTAIN_OUTER)) {
    return {
      shortLabel: 'Dark Citadel',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], SKYCREST_MOUNTAIN_OUTER)) {
    return {
      shortLabel: 'Skycrest',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], FROSTPEAK_ISLE)) {
    return {
      shortLabel: 'Frostpeak Isle',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], SUNKEN_ATOLL)) {
    return {
      shortLabel: 'Sunken Atoll',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], PIRATE_COVE_ISLE)) {
    return {
      shortLabel: 'Pirate Cove',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  if (inRect(airshipPos[0], airshipPos[1], LIGHTHOUSE_ISLE)) {
    return {
      shortLabel: 'Lighthouse Isle',
      atAlderbrookGate: false,
      needsRecall: true,
    };
  }
  return {
    shortLabel: 'Wilds Meadow',
    atAlderbrookGate: false,
    needsRecall: true,
  };
}

export function WorldMapModal({
  playerPos,
  activeDungeon,
  unlockedDungeonDoors,
  activatedDungeonSwitches,
  solvedDungeonVaults,
  openedSecretWalls,
  usedDungeonSprings,
  defeatedMiniBosses,
  defeatedBosses,
  openedChests,
  usedCampfires,
  claimedShrines,
  sideQuests,
  turnInWaypoints = [],
  inspectedMonoliths,
  defeatedSecretBosses,
  revealedMapSecrets,
  bestiary,
  discoveredCampfires,
  discoveredTowns,
  shipUnlocked,
  airshipUnlocked,
  activeVehicle,
  shipPos,
  airshipPos,
  showTouchControls = false,
  canFastTravel,
  onFastTravel,
  onRecallShip,
  onRecallAirship,
  onLeaveDungeon,
  onClose,
}: {
  playerPos: PlayerMapPos;
  activeDungeon: DungeonId | null;
  unlockedDungeonDoors: string[];
  activatedDungeonSwitches: string[];
  solvedDungeonVaults: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  defeatedMiniBosses: string[];
  defeatedBosses: number[];
  openedChests: string[];
  usedCampfires: string[];
  claimedShrines: string[];
  sideQuests: Record<SideQuestId, number>;
  turnInWaypoints?: TurnInWaypoint[];
  inspectedMonoliths: string[];
  defeatedSecretBosses: SecretBossId[];
  revealedMapSecrets: string[];
  bestiary: Record<string, {seen: number; defeated: number}>;
  discoveredCampfires: string[];
  discoveredTowns: string[];
  shipUnlocked: boolean;
  airshipUnlocked: boolean;
  activeVehicle: VehicleId;
  shipPos: [number, number];
  airshipPos: [number, number];
  showTouchControls?: boolean;
  canFastTravel: boolean;
  onFastTravel: (label: string, x: number, z: number) => void;
  onRecallShip: () => void;
  onRecallAirship: () => void;
  onLeaveDungeon: () => void;
  onClose: () => void;
}) {
  // When exploring an indoor dungeon, render its live 13x13 Labyrinth Floor Blueprint!
  if (activeDungeon) {
    const d = DUNGEONS[activeDungeon];
    const sealState = getBossSealProgress(
      d,
      activatedDungeonSwitches,
      defeatedMiniBosses,
      unlockedDungeonDoors,
    );
    const doorOpen = sealState.isOpen;
    const wingOpen = d.wingSwitchId
      ? activatedDungeonSwitches.includes(d.wingSwitchId)
      : true;
    const vaultOpen = d.vaultDoor
      ? solvedDungeonVaults.includes(d.vaultDoor.vaultId)
      : true;
    const secretOpen = d.secretWallId
      ? openedSecretWalls.includes(d.secretWallId)
      : true;
    const bossDead = defeatedBosses.includes(d.region);
    const dMiniBosses = d.interactables.filter(
      (i) => i.kind === 'dungeon_miniboss',
    );
    const dChests = d.interactables.filter((i) => i.kind === 'chest');
    const dWarps = d.interactables.filter((i) => i.kind === 'dungeon_warp');
    const dSpring = d.interactables.find((i) => i.kind === 'dungeon_spring');
    const openedHere = dChests.filter((c) => openedChests.includes(c.id)).length;

    const halfW = (DUNGEON_GRID_COLS * DUNGEON_CELL_SIZE) / 2;
    const halfH = (DUNGEON_GRID_ROWS * DUNGEON_CELL_SIZE) / 2;
    const dxPct = (x: number) => ((x + halfW) / (halfW * 2)) * 100;
    const dzPct = (z: number) => ((z + halfH) / (halfH * 2)) * 100;
    const cellW = 100 / DUNGEON_GRID_COLS;
    const cellH = 100 / DUNGEON_GRID_ROWS;

    const bossDoorPos = gridToWorld(d.bossDoorCell[0], d.bossDoorCell[1]);
    const wingDoorPos = d.wingDoorCell
      ? gridToWorld(d.wingDoorCell[0], d.wingDoorCell[1])
      : null;
    const secretWallPos = d.secretWallCell
      ? gridToWorld(d.secretWallCell[0], d.secretWallCell[1])
      : null;
    const vaultDoorPos = d.vaultDoor
      ? gridToWorld(d.vaultDoor.cell[0], d.vaultDoor.cell[1])
      : null;
    const curRoom = getDungeonRoomAt(d, playerPos.x, playerPos.z);
    const mainRoomsCount = d.rooms.filter((r) => !r.isOptionalVault).length;

    return (
      <MenuOverlay tone="neutral" zIndex={38} layout="fill">
        <div className="min-h-full w-full flex flex-col items-center justify-center px-2.5 sm:px-4 pt-[calc(50px+env(safe-area-inset-top,0px))] pb-[calc(12px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pt-[calc(8px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pb-[calc(8px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))]">
          <div className="pixel-panel pixel-scroll w-full max-w-3xl max-h-[calc(100dvh-64px)] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] overflow-y-auto p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-2 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/30 pb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <PixelMapIcon size={15} />
                <h2 className="font-pixel-title text-[10px] sm:text-xs text-[#fde047] leading-none truncate">
                  {d.name.toUpperCase()} ·{' '}
                  {curRoom.isOptionalVault
                    ? curRoom.shortName.toUpperCase()
                    : `R${curRoom.index}/${mainRoomsCount}`}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span className="pixel-badge text-[9.5px] text-[#fde047] bg-[#0b1a59] border-[#fde047]/80 inline-flex items-center gap-1">
                  <PixelChestIcon size={10} />
                  <span>
                    Chests {openedHere}/{dChests.length}
                  </span>
                </span>
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    gameAudio.playMenuNav();
                    onClose();
                  }}
                  className={`hidden md:inline-flex min-h-[30px] px-3 text-[11px] items-center gap-1.5 ${THEME.ctaPrimary}`}>
                  <PixelHandCursor size={12} />
                  <span>{showTouchControls ? 'Close' : 'Close [Esc]'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1.15fr_0.95fr] gap-2.5 items-start">
              {/* LEFT: Crisp 13x13 Dynamic Labyrinth Blueprint */}
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="relative w-full aspect-square max-h-[42vh] md:max-h-[54vh] [@media(max-height:450px)]:max-h-[36vh] mx-auto rounded-[4px] overflow-hidden border-2 border-[#fde047]/85 bg-[#070b1f] shadow-[0_0_0_1px_#060a1f]">
                  {d.grid.map((rowStr, r) =>
                    rowStr.split('').map((ch, c) => {
                      if (ch === '#') return null;
                      if (
                        !secretOpen &&
                        d.secretWallCell &&
                        r === d.secretWallCell[1] &&
                        c < d.secretWallCell[0]
                      ) {
                        return null;
                      }
                      const bg =
                        ch === '~'
                          ? d.floorKey === 'caldera'
                            ? 'bg-orange-600/85'
                            : 'bg-sky-700/75'
                          : ch === 'S'
                            ? 'bg-[#3b1c4d] border border-fuchsia-300/35'
                            : ch === 'R'
                              ? 'bg-[#174d69] border border-sky-300/40'
                              : ch === 'E'
                                ? 'bg-[#1b3a6e] border border-white/30'
                                : 'bg-[#17305c] border border-white/15';
                      return (
                        <div
                          key={`cell-${r}-${c}`}
                          className={`absolute ${bg}`}
                          style={{
                            left: `${c * cellW}%`,
                            top: `${r * cellH}%`,
                            width: `${cellW + 0.2}%`,
                            height: `${cellH + 0.2}%`,
                          }}
                        />
                      );
                    }),
                  )}

                  {d.pillars.map((p) => (
                    <div
                      key={p.id}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-slate-400/75 border border-[#070b1f]"
                      style={{
                        left: `${dxPct(p.x)}%`,
                        top: `${dzPct(p.z)}%`,
                      }}
                    />
                  ))}

                  {sealState.total > 0 && (
                    <div
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 text-[7px] font-bold border z-10 ${
                        doorOpen
                          ? 'bg-emerald-700 border-emerald-200 text-white'
                          : 'bg-red-700 border-[#fde047] text-[#fde047]'
                      }`}
                      style={{
                        left: `${dxPct(bossDoorPos[0])}%`,
                        top: `${dzPct(bossDoorPos[1])}%`,
                      }}>
                      {doorOpen
                        ? 'OPEN'
                        : `${sealState.broken}/${sealState.total}`}
                    </div>
                  )}

                  {wingDoorPos && !wingOpen && (
                    <div
                      title={d.wingDoorName ?? 'Locked Wing Gate'}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 text-[7px] font-bold border z-10 ${
                        d.wingDoorStyle === 'vine'
                          ? 'bg-emerald-800 border-[#bbf7d0] text-[#fde047]'
                          : 'bg-amber-800 border-[#fde047] text-[#fde047]'
                      }`}
                      style={{
                        left: `${dxPct(wingDoorPos[0])}%`,
                        top: `${dzPct(wingDoorPos[1])}%`,
                      }}>
                      {d.wingDoorStyle === 'vine' ? 'VINE' : 'GATE'}
                    </div>
                  )}

                  {d.vaultDoor && vaultDoorPos && (
                    <div
                      title={
                        vaultOpen
                          ? `${d.vaultDoor.name} (Unsealed)`
                          : `${d.vaultDoor.name} (Sealed — ${d.orderedPuzzle?.cueHint ?? 'Match Runes'})`
                      }
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 text-[6.5px] font-bold border z-10 ${
                        vaultOpen
                          ? 'bg-emerald-800 border-emerald-200 text-emerald-100'
                          : 'bg-indigo-900 border-[#fde047] text-[#fde047]'
                      }`}
                      style={{
                        left: `${dxPct(vaultDoorPos[0])}%`,
                        top: `${dzPct(vaultDoorPos[1])}%`,
                      }}>
                      {vaultOpen ? 'OPEN' : 'VAULT'}
                    </div>
                  )}

                  {d.hazards.map((hz) => (
                    <div
                      key={hz.id}
                      title={hz.name}
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border z-8 ${
                        hz.kind === 'magma_vent'
                          ? 'bg-orange-600/90 border-[#fde047]'
                          : 'bg-cyan-700/90 border-sky-200'
                      }`}
                      style={{
                        left: `${dxPct(hz.position[0])}%`,
                        top: `${dzPct(hz.position[2])}%`,
                      }}
                    />
                  ))}

                  {secretWallPos && !secretOpen && (
                    <div
                      title="Cracked Wall"
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-amber-700/90 border border-[#fde047] text-[7px] text-[#fde047] font-bold flex items-center justify-center z-10"
                      style={{
                        left: `${dxPct(secretWallPos[0])}%`,
                        top: `${dzPct(secretWallPos[1])}%`,
                      }}>
                      ?
                    </div>
                  )}

                  {d.switches.map((sw) => {
                    const lit =
                      activatedDungeonSwitches.includes(sw.id) ||
                      Boolean(sw.puzzleId && vaultOpen);
                    const isOrdered = Boolean(sw.puzzleId && sw.switchColor);
                    return (
                      <div
                        key={sw.id}
                        title={sw.name}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 border z-10 ${
                          isOrdered
                            ? lit
                              ? 'border-white'
                              : 'border-[#070b1f] animate-pulse'
                            : lit
                              ? 'bg-emerald-400 border-white'
                              : 'bg-[#fde047] border-[#070b1f] animate-pulse'
                        }`}
                        style={{
                          left: `${dxPct(sw.position[0])}%`,
                          top: `${dzPct(sw.position[2])}%`,
                          ...(isOrdered
                            ? {backgroundColor: sw.switchColor}
                            : {}),
                        }}
                      />
                    );
                  })}

                  {dWarps.map((wp) => (
                    <div
                      key={wp.id}
                      title={wp.name}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-fuchsia-600 border border-white text-[7px] font-bold text-white flex items-center justify-center z-10"
                      style={{
                        left: `${dxPct(wp.position[0])}%`,
                        top: `${dzPct(wp.position[2])}%`,
                      }}>
                      W
                    </div>
                  ))}

                  {dSpring && (
                    <div
                      title={dSpring.name}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 border text-[8px] font-bold flex items-center justify-center z-10 ${
                        usedDungeonSprings.includes(dSpring.id)
                          ? 'bg-slate-600 border-slate-300 text-slate-200'
                          : 'bg-sky-400 border-white text-[#070b1f]'
                      }`}
                      style={{
                        left: `${dxPct(dSpring.position[0])}%`,
                        top: `${dzPct(dSpring.position[2])}%`,
                      }}>
                      +
                    </div>
                  )}

                  {dMiniBosses.map((mb) => {
                    const mbId = mb.miniBossId ?? d.miniBossId;
                    if (defeatedMiniBosses.includes(mbId)) return null;
                    const isOptionalVaultGuard = Boolean(mb.requiredVaultId);
                    return (
                      <div
                        key={mb.id}
                        title={`${mb.name} (${mb.roleLabel})`}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 border border-white text-[7px] font-bold text-white flex items-center justify-center z-10 ${
                          isOptionalVaultGuard
                            ? 'bg-fuchsia-600'
                            : 'bg-orange-500'
                        }`}
                        style={{
                          left: `${dxPct(mb.position[0])}%`,
                          top: `${dzPct(mb.position[2])}%`,
                        }}>
                        {isOptionalVaultGuard ? 'E' : 'M'}
                      </div>
                    );
                  })}

                  {dChests.map((ch) => {
                    if (
                      !secretOpen &&
                      d.secretWallCell &&
                      ch.position[0] < (secretWallPos?.[0] ?? -999) &&
                      Math.abs(ch.position[2] - (secretWallPos?.[1] ?? 999)) < 3
                    ) {
                      return null;
                    }
                    const opened = openedChests.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        title={ch.name}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 border z-10 ${
                          opened
                            ? 'bg-slate-600 border-slate-400'
                            : 'bg-[#fde047] border-[#070b1f]'
                        }`}
                        style={{
                          left: `${dxPct(ch.position[0])}%`,
                          top: `${dzPct(ch.position[2])}%`,
                        }}
                      />
                    );
                  })}

                  <div
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 border-2 flex items-center justify-center text-[8px] font-bold z-10 ${
                      bossDead
                        ? 'bg-sky-400 border-white text-slate-950'
                        : 'bg-red-600 border-[#fde047] text-white'
                    }`}
                    style={{
                      left: `${dxPct(
                        bossDead ? d.portalPosition[0] : d.bossPosition[0],
                      )}%`,
                      top: `${dzPct(
                        bossDead ? d.portalPosition[2] : d.bossPosition[2],
                      )}%`,
                    }}>
                    {bossDead ? 'P' : 'B'}
                  </div>

                  <div
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
                    style={{
                      left: `${Math.max(4, Math.min(96, dxPct(playerPos.x)))}%`,
                      top: `${Math.max(4, Math.min(96, dzPct(playerPos.z)))}%`,
                    }}>
                    <div className="w-3 h-3 bg-sky-300 border-2 border-white shadow-[0_0_8px_#38bdf8] animate-pulse" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[9.5px] text-blue-100 px-0.5">
                  <span>
                    <strong className="text-[#fde047]">■</strong> Switch/Chest
                  </span>
                  <span>
                    <strong className="text-fuchsia-300">W</strong> Warp
                  </span>
                  <span>
                    <strong className="text-sky-300">+</strong> Spring
                  </span>
                  <span>
                    <strong className="text-orange-300">M/E</strong> Guardian
                  </span>
                  {d.hazards.length > 0 && (
                    <span>
                      <strong className="text-amber-300">●</strong> Hazard
                    </span>
                  )}
                  <span>
                    <strong className="text-red-300">B</strong> Boss
                  </span>
                </div>
              </div>

              {/* RIGHT: Tactical Dungeon Chamber Inspector */}
              <div className="flex flex-col gap-2 min-w-0">
                <div className="pixel-subpanel p-2.5 border-[#fde047]/60 flex flex-col gap-1.5">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#fde047]">
                    CURRENT CHAMBER
                  </div>
                  <div className="text-xs font-bold text-white leading-tight">
                    {curRoom.isOptionalVault
                      ? curRoom.name
                      : `Room ${curRoom.index}/${mainRoomsCount} · ${curRoom.name}`}
                  </div>
                  <p className="text-[10.5px] text-blue-100/95 leading-snug whitespace-normal break-words">
                    {bossDead
                      ? 'Boss Defeated! Take the North Exit Portal or Exit to Overworld.'
                      : !wingOpen && d.wingDoorStyle === 'vine'
                        ? d.unlockHint
                        : doorOpen
                          ? `Sanctum unsealed — confront ${d.bossName} in the North Boss Chamber.`
                          : `Seals Broken ${sealState.broken}/${sealState.total} — ${d.unlockHint}`}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="pixel-subpanel px-2 py-1.5 flex flex-col gap-0.5">
                    <span className="text-[8.5px] font-bold uppercase text-sky-200">
                      Boss Gate
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        bossDead
                          ? 'text-emerald-300'
                          : doorOpen
                            ? 'text-[#fde047]'
                            : 'text-amber-200'
                      }`}>
                      {bossDead
                        ? 'CLEARED'
                        : doorOpen
                          ? 'UNSEALED'
                          : `${sealState.broken}/${sealState.total} SEALS`}
                    </span>
                  </div>
                  <div className="pixel-subpanel px-2 py-1.5 flex flex-col gap-0.5">
                    <span className="text-[8.5px] font-bold uppercase text-sky-200">
                      Relic Vault
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        vaultOpen ? 'text-emerald-300' : 'text-indigo-200'
                      }`}>
                      {d.vaultDoor
                        ? vaultOpen
                          ? 'OPEN'
                          : 'SEALED'
                        : 'NONE'}
                    </span>
                  </div>
                </div>

                {canFastTravel && (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playMenuNav();
                      onLeaveDungeon();
                    }}
                    className="w-full min-h-[34px] px-3 text-xs pixel-btn-secondary text-[#fde047]">
                    Exit to Overworld
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playMenuNav();
                    onClose();
                  }}
                  className={`md:hidden w-full min-h-[38px] px-3 text-xs flex items-center justify-center gap-1.5 ${THEME.ctaPrimary}`}>
                  <PixelHandCursor size={12} />
                  <span className="font-pixel-title text-[10px]">
                    CLOSE (BACK)
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </MenuOverlay>
    );
  }

  // ============================================================================
  // OVERWORLD RESPONSIVE REALM MAP (Desktop 16:9 Split & Portrait Mobile 9:16)
  // ============================================================================
  const shrines = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) =>
      d.kind === 'boss_shrine' ||
      (d.kind === 'dungeon_entrance' && d.dungeonId !== 'sunken_lighthouse'),
  );
  const regionalShrineFastTravel = shrines
    .filter(
      (d) =>
        d.kind === 'dungeon_entrance' &&
        d.dungeonId &&
        d.dungeonId !== 'sunken_lighthouse',
    )
    .map((d) => {
      const dg = DUNGEONS[d.dungeonId!];
      return {
        id: d.id,
        name: d.name,
        shortName:
          d.dungeonId === 'mossback_hollow'
            ? 'Mossback'
            : d.dungeonId === 'sunken_crypt'
              ? 'Sunken Crypt'
              : 'Caldera',
        bossRegion: d.bossRegion ?? 0,
        unlocked: defeatedBosses.includes(d.bossRegion ?? 0),
        dest: dg.overworldReturn,
      };
    });
  const hiddenShrines = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'hidden_shrine',
  );
  const monoliths = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'lore_monolith',
  );
  const secretBosses = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'secret_boss',
  );
  const questMonster = TOWN_AND_WORLD_INTERACTABLES.find(
    (d) => d.kind === 'quest_monster' && d.questId === 'quest_frost_stalker',
  );
  const chests = TOWN_AND_WORLD_INTERACTABLES.filter((d) => d.kind === 'chest');
  const campfires = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'campfire',
  );
  const endgameProg = getEndgameProgressionState(
    defeatedBosses,
    airshipUnlocked,
  );
  const airshipMooring = resolveAirshipMooringStatus({
    airshipUnlocked,
    canPromote: endgameProg.canPromote,
    activeVehicle,
    airshipPos,
  });
  const shipAwayFromPier =
    shipUnlocked &&
    activeVehicle !== 'ship' &&
    Math.hypot(
      shipPos[0] - DEFAULT_SHIP_POS[0],
      shipPos[1] - DEFAULT_SHIP_POS[1],
    ) > 25;

  // Island & Secret Boss fog-of-war visibility
  const frostpeakRevealed =
    revealedMapSecrets.includes('frostpeak_isle') ||
    (sideQuests.quest_frost_stalker ?? 0) >= 1 ||
    claimedShrines.includes('hidden_shrine_frostpeak') ||
    openedChests.includes('chest_frostpeak') ||
    inspectedMonoliths.includes('monolith_4') ||
    defeatedSecretBosses.includes('secret_boss_frost') ||
    Boolean(bestiary.frost_sovereign_boss);

  const atollRevealed =
    revealedMapSecrets.includes('sunken_atoll') ||
    claimedShrines.includes('hidden_shrine_atoll') ||
    openedChests.includes('chest_atoll') ||
    inspectedMonoliths.includes('monolith_5') ||
    defeatedSecretBosses.includes('secret_boss_atoll') ||
    Boolean(bestiary.abyssal_leviathan_boss);

  const skycrestRevealed =
    revealedMapSecrets.includes('skycrest_shrine') ||
    claimedShrines.includes('hidden_shrine_skycrest') ||
    openedChests.includes('chest_skycrest');

  const frostBossRevealed =
    revealedMapSecrets.includes('secret_boss_frost') ||
    inspectedMonoliths.includes('monolith_4') ||
    defeatedSecretBosses.includes('secret_boss_frost') ||
    Boolean(bestiary.frost_sovereign_boss);

  const atollBossRevealed =
    revealedMapSecrets.includes('secret_boss_atoll') ||
    inspectedMonoliths.includes('monolith_5') ||
    defeatedSecretBosses.includes('secret_boss_atoll') ||
    Boolean(bestiary.abyssal_leviathan_boss);

  const anySecretBossRevealed = frostBossRevealed || atollBossRevealed;

  // Reusable Recall Airship button content (prominent full-width on portrait mobile & top-right on desktop)
  const recallAirshipEnabled =
    canFastTravel && airshipUnlocked && activeVehicle !== 'airship';
  const recallAirshipLabel = !airshipUnlocked
    ? endgameProg.canPromote
      ? 'RECALL AIRSHIP · PROMOTE AT VANCE'
      : `RECALL AIRSHIP · CLEAR ${endgameProg.regionalShrinesCleared}/3 SHRINES`
    : activeVehicle === 'airship'
      ? 'GUILD AIRSHIP · CURRENTLY AIRBORNE'
      : airshipMooring.needsRecall
        ? `RECALL AIRSHIP · FROM ${airshipMooring.shortLabel.toUpperCase()}`
        : 'RECALL AIRSHIP · MOORED AT ALDERBROOK';

  return (
    <MenuOverlay tone="neutral" zIndex={38} layout="fill">
      <div className="min-h-full w-full flex flex-col items-center justify-center px-2 sm:px-4 pt-[calc(48px+env(safe-area-inset-top,0px))] pb-[calc(10px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pt-[calc(8px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pb-[calc(8px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))]">
        <div className="pixel-panel pixel-scroll w-full max-w-5xl max-h-[calc(100dvh-60px)] [@media(max-height:450px)]:max-h-[calc(100dvh-16px)] overflow-y-auto p-2.5 sm:p-3.5 [@media(max-height:450px)]:p-2 flex flex-col gap-2 font-pixel-ui">
          {/* ============================================================== */}
          {/* 1. COMPACT TOP BAR: REALM MAP + TRAVEL INSTRUCTIONS + COUNTERS */}
          {/* ============================================================== */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#fde047]/45 pb-2">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <PixelMapIcon size={16} />
                <h2 className="font-pixel-title text-[10.5px] sm:text-xs text-[#fde047] leading-none">
                  REALM MAP
                </h2>
                <span className="text-[10px] sm:text-[11px] font-semibold text-blue-100/95 leading-tight whitespace-normal break-words">
                  {canFastTravel
                    ? showTouchControls
                      ? 'Tap visited towns, camps, or cleared shrines to fast travel'
                      : 'Click visited towns, camps, or cleared shrines to fast travel'
                    : 'Explore the overworld to unlock fast travel'}
                </span>
              </div>
            </div>

            {/* Compact Header Counters: Lore, Chests, Airship Mooring Status + Desktop Close */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <span className="pixel-badge text-[9.5px] sm:text-[10px] font-bold text-sky-100 bg-[#071547] border-sky-300/80 inline-flex items-center gap-1">
                <PixelLoreIcon size={11} />
                <span>
                  Lore {inspectedMonoliths.length}/{monoliths.length}
                </span>
              </span>
              <span className="pixel-badge text-[9.5px] sm:text-[10px] font-bold text-[#fef08a] bg-[#071547] border-[#fde047]/85 inline-flex items-center gap-1">
                <PixelChestIcon size={11} />
                <span>
                  Chests {openedChests.length}/{chests.length}
                </span>
              </span>
              <span
                className={`pixel-badge text-[9.5px] sm:text-[10px] font-bold inline-flex items-center gap-1 ${
                  airshipUnlocked
                    ? airshipMooring.needsRecall
                      ? 'bg-[#2a2210] border-[#fde047] text-[#fde047]'
                      : 'bg-[#0d2e29] border-emerald-300 text-emerald-200'
                    : endgameProg.canPromote
                      ? 'bg-[#241a5c] border-[#fde047] text-[#fde047]'
                      : 'bg-[#071547] border-slate-400/75 text-blue-100'
                }`}>
                <PixelAirshipIcon size={12} />
                <span>Airship: {airshipMooring.shortLabel}</span>
              </span>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playMenuNav();
                  onClose();
                }}
                className={`hidden md:inline-flex shrink-0 min-h-[30px] px-3 text-[11px] items-center gap-1.5 ${THEME.ctaPrimary}`}>
                <PixelHandCursor size={12} />
                <span>{showTouchControls ? 'Close' : 'Close [Esc]'}</span>
              </button>
            </div>
          </div>

          {/* ============================================================== */}
          {/* 2. TURN-IN BANNER & CLASS PROMOTION STATUS STRIP               */}
          {/* ============================================================== */}
          {turnInWaypoints.length > 0 && (
            <div className="rounded-[4px] px-2.5 py-1.5 border-2 border-[#fde047] bg-gradient-to-r from-[#2c2511]/95 via-[#1d2252]/95 to-[#0d194d]/95 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] leading-snug shadow-[2px_2px_0_#04081c]">
              <span className="font-bold text-[#fde047] inline-flex items-center gap-1 shrink-0">
                <PixelBountyStarIcon size={12} />
                <span>★ READY TO TURN IN:</span>
              </span>
              <span className="text-white font-semibold whitespace-normal break-words flex-1 min-w-[140px]">
                {turnInWaypoints
                  .map((wp) => `${wp.title} -> ${wp.targetName}`)
                  .join(' · ')}
              </span>
            </div>
          )}

          {endgameProg.canPromote && (
            <div className="rounded-[4px] px-2.5 py-1.5 border-2 border-[#fde047] bg-gradient-to-r from-[#261a66]/95 to-[#122266]/95 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] leading-snug">
              <span className="font-bold text-[#fde047] inline-flex items-center gap-1 shrink-0">
                <PixelShrineIcon size={12} />
                <span>★ ALL 3 SHRINES CLEARED:</span>
              </span>
              <span className="text-blue-50 font-semibold whitespace-normal break-words flex-1 min-w-[140px]">
                Visit Guild Master Vance in Alderbrook for Class Promotion &amp;
                the Guild Airship!
              </span>
            </div>
          )}

          {/* ============================================================== */}
          {/* 3. PORTRAIT MOBILE FULL-WIDTH RECALL AIRSHIP ACTION            */}
          {/* ============================================================== */}
          <div className="md:hidden flex flex-col gap-1.5">
            <button
              type="button"
              disabled={!recallAirshipEnabled}
              onClick={() => {
                if (recallAirshipEnabled) {
                  onRecallAirship();
                }
              }}
              className={`w-full min-h-[38px] px-3 py-1.5 text-[11px] font-bold flex items-center justify-center gap-2 ${
                recallAirshipEnabled && airshipMooring.needsRecall
                  ? 'pixel-btn-primary border-[#fde047] text-[#fef08a]'
                  : recallAirshipEnabled
                    ? 'pixel-btn-primary border-emerald-300 text-white'
                    : 'pixel-btn-secondary'
              }`}>
              <PixelAirshipIcon size={15} />
              <span className="truncate">{recallAirshipLabel}</span>
            </button>
            {shipAwayFromPier && canFastTravel && (
              <button
                type="button"
                onClick={onRecallShip}
                className="w-full min-h-[32px] px-3 py-1 pixel-btn-secondary border-sky-300 text-sky-100 text-[10.5px] font-bold flex items-center justify-center gap-1.5">
                <PixelShipIcon size={13} />
                <span>Recall Sailing Ship to Port Mire Pier</span>
              </button>
            )}
          </div>

          {/* ============================================================== */}
          {/* 4. RESPONSIVE BODY: DESKTOP 16:9 SPLIT / PORTRAIT 9:16 STACK   */}
          {/* ============================================================== */}
          <div className="grid grid-cols-1 md:grid-cols-[1.42fr_0.88fr] gap-2.5 items-start">
            {/* LEFT PANE: CRISP 16-BIT SEA CHART & NON-OVERLAPPING DARK-BLUE PILLS */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div
                className="relative w-full aspect-[1.24] max-h-[44vh] md:max-h-[58vh] [@media(max-height:450px)]:max-h-[38vh] rounded-[5px] overflow-hidden border-2 border-[#fde047]/90 bg-[#124573] shadow-[0_0_0_1.5px_#04081c,inset_0_0_18px_rgba(4,12,38,0.45)]"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(186,230,253,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(186,230,253,0.08) 1px, transparent 1px)',
                  backgroundSize: '14px 14px',
                }}>
                {/* OUTER OCEAN & HIGH SEAS DARK-BLUE NAUTICAL PILLS (Clear of all coastlines & islands) */}
                <span
                  className="pointer-events-none absolute rounded-full bg-[#061240]/88 border border-sky-300/60 px-2 py-[1px] text-[7px] sm:text-[8px] font-bold uppercase tracking-wider text-sky-100 leading-tight shadow-[1px_1px_0_#04081c] z-10"
                  style={{left: '2.5%', top: '3.5%'}}>
                  Outer Ocean
                </span>
                <span
                  className="pointer-events-none absolute rounded-full bg-[#061240]/88 border border-sky-300/60 px-2 py-[1px] text-[7px] sm:text-[8px] font-bold uppercase tracking-wider text-sky-100 leading-tight shadow-[1px_1px_0_#04081c] z-10"
                  style={{right: '2.5%', bottom: '3.5%'}}>
                  High Seas
                </span>

                {/* MAINLAND CONTINENT MASS */}
                <div
                  className="absolute bg-[#255436] border-2 border-[#c2b280]/85 overflow-hidden"
                  style={{
                    left: `${toPctX(MAINLAND_BOUNDS.minX)}%`,
                    width: `${toPctX(MAINLAND_BOUNDS.maxX) - toPctX(MAINLAND_BOUNDS.minX)}%`,
                    top: `${toPctY(MAINLAND_BOUNDS.minZ)}%`,
                    height: `${toPctY(MAINLAND_BOUNDS.maxZ) - toPctY(MAINLAND_BOUNDS.minZ)}%`,
                  }}>
                  {/* Cinder Ridge (Northern Volcanic Zone) */}
                  <div
                    className="absolute inset-x-0 top-0 bg-[#47312c]/90 border-b border-orange-400/45"
                    style={{
                      height: `${((-142 - MAINLAND_BOUNDS.minZ) / (MAINLAND_BOUNDS.maxZ - MAINLAND_BOUNDS.minZ)) * 100}%`,
                    }}
                  />
                  {/* Whispering Ruins (Eastern Biome) */}
                  <div
                    className="absolute bg-[#302850]/75"
                    style={{
                      left: `${((24 - MAINLAND_BOUNDS.minX) / (MAINLAND_BOUNDS.maxX - MAINLAND_BOUNDS.minX)) * 100}%`,
                      top: `${((-142 - MAINLAND_BOUNDS.minZ) / (MAINLAND_BOUNDS.maxZ - MAINLAND_BOUNDS.minZ)) * 100}%`,
                      right: 0,
                      bottom: 0,
                    }}
                  />
                </div>

                {/* ALDERBROOK CREEK (WOODLAND RIVER & BRIDGE CROSSINGS) */}
                <div
                  className="pointer-events-none absolute bg-[#1d628a] border-x border-sky-200/45"
                  style={{
                    left: `${toPctX(ALDERBROOK_CREEK.minX)}%`,
                    width: `${Math.max(1.2, toPctX(ALDERBROOK_CREEK.maxX) - toPctX(ALDERBROOK_CREEK.minX))}%`,
                    top: `${toPctY(ALDERBROOK_CREEK.minZ)}%`,
                    height: `${toPctY(ALDERBROOK_CREEK.maxZ) - toPctY(ALDERBROOK_CREEK.minZ)}%`,
                  }}
                />
                {OVERWORLD_BRIDGES.map((br) => (
                  <div
                    key={`map-br-${br.id}`}
                    className="pointer-events-none absolute bg-[#b08657] border-y border-[#fde68a]/80 z-[5]"
                    style={{
                      left: `${toPctX(br.minX)}%`,
                      width: `${Math.max(1.8, toPctX(br.maxX) - toPctX(br.minX))}%`,
                      top: `${toPctY(br.minZ)}%`,
                      height: `${Math.max(1.2, toPctY(br.maxZ) - toPctY(br.minZ))}%`,
                    }}
                  />
                ))}

                {/* PORT MIRE OPEN OCEAN HARBOR CHANNEL */}
                <div
                  className="pointer-events-none absolute bg-[#124573] border-x border-sky-300/60"
                  style={{
                    left: `${toPctX(PORT_MIRE_CHANNEL.minX)}%`,
                    width: `${toPctX(PORT_MIRE_CHANNEL.maxX) - toPctX(PORT_MIRE_CHANNEL.minX)}%`,
                    top: `${toPctY(PORT_MIRE_CHANNEL.minZ)}%`,
                    height: `${toPctY(PORT_MIRE_CHANNEL.maxZ) - toPctY(PORT_MIRE_CHANNEL.minZ)}%`,
                  }}
                />

                {/* GOLDEN MAINLAND BEACH DOCKING STRIPS */}
                {MAINLAND_BEACHES.map((b, idx) => (
                  <div
                    key={`map-b-${idx}`}
                    className="pointer-events-none absolute bg-[#e6c98a]"
                    style={{
                      left: `${toPctX(b.minX)}%`,
                      width: `${Math.max(1.2, toPctX(b.maxX) - toPctX(b.minX))}%`,
                      top: `${toPctY(b.minZ)}%`,
                      height: `${Math.max(1.2, toPctY(b.maxZ) - toPctY(b.minZ))}%`,
                    }}
                  />
                ))}

                {/* SUNSCORCHED WASTES DESERT OASIS FRONTIER WEDGE */}
                <div
                  className="pointer-events-none absolute bg-[#d9b266]/95 border border-[#fef08a]/55"
                  style={{
                    left: `${toPctX(SUNSCORCHED_WASTES.minX)}%`,
                    width: `${toPctX(SUNSCORCHED_WASTES.maxX) - toPctX(SUNSCORCHED_WASTES.minX)}%`,
                    top: `${toPctY(SUNSCORCHED_WASTES.minZ)}%`,
                    height: `${toPctY(SUNSCORCHED_WASTES.maxZ) - toPctY(SUNSCORCHED_WASTES.minZ)}%`,
                  }}
                />
                <div
                  title="Desert Oasis Pool"
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-sky-400 border border-emerald-200 z-[7]"
                  style={{
                    left: `${toPctX(OASIS_POOL_CENTER[0])}%`,
                    top: `${toPctY(OASIS_POOL_CENTER[1])}%`,
                  }}
                />
                <span
                  className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-[#452708]/95 border border-amber-300/85 px-1.5 py-[1px] text-[6px] sm:text-[7px] font-bold text-amber-100 leading-tight shadow-[1px_1px_0_#04081c] z-[12]"
                  style={{
                    left: `${toPctX((SUNSCORCHED_WASTES.minX + SUNSCORCHED_WASTES.maxX) / 2)}%`,
                    top: `${toPctY(SUNSCORCHED_WASTES.maxZ) - 4.5}%`,
                  }}>
                  Sunscorched Wastes
                </span>

                {/* SOUTHERN ARCHIPELAGO 1: PIRATE COVE OUTPOST */}
                <div
                  className="pointer-events-none absolute bg-[#e6c98a] border border-white/75"
                  style={{
                    left: `${toPctX(PIRATE_COVE_ISLE.minX)}%`,
                    width: `${toPctX(PIRATE_COVE_ISLE.maxX) - toPctX(PIRATE_COVE_ISLE.minX)}%`,
                    top: `${toPctY(PIRATE_COVE_ISLE.minZ)}%`,
                    height: `${toPctY(PIRATE_COVE_ISLE.maxZ) - toPctY(PIRATE_COVE_ISLE.minZ)}%`,
                  }}>
                  <div
                    className="absolute bg-[#3f7a4d]"
                    style={{
                      left: `${((PIRATE_COVE_GRASS.minX - PIRATE_COVE_ISLE.minX) / (PIRATE_COVE_ISLE.maxX - PIRATE_COVE_ISLE.minX)) * 100}%`,
                      top: `${((PIRATE_COVE_GRASS.minZ - PIRATE_COVE_ISLE.minZ) / (PIRATE_COVE_ISLE.maxZ - PIRATE_COVE_ISLE.minZ)) * 100}%`,
                      width: `${((PIRATE_COVE_GRASS.maxX - PIRATE_COVE_GRASS.minX) / (PIRATE_COVE_ISLE.maxX - PIRATE_COVE_ISLE.minX)) * 100}%`,
                      height: `${((PIRATE_COVE_GRASS.maxZ - PIRATE_COVE_GRASS.minZ) / (PIRATE_COVE_ISLE.maxZ - PIRATE_COVE_ISLE.minZ)) * 100}%`,
                    }}
                  />
                </div>
                {/* Pirate Cove Northern Pier */}
                <div
                  className="pointer-events-none absolute bg-[#8c643c] border border-[#fde68a]/70"
                  style={{
                    left: `${toPctX(PIRATE_COVE_PIER.minX)}%`,
                    width: `${Math.max(1.0, toPctX(PIRATE_COVE_PIER.maxX) - toPctX(PIRATE_COVE_PIER.minX))}%`,
                    top: `${toPctY(PIRATE_COVE_PIER.minZ)}%`,
                    height: `${Math.max(1.2, toPctY(PIRATE_COVE_PIER.maxZ) - toPctY(PIRATE_COVE_PIER.minZ))}%`,
                  }}
                />

                {/* SOUTHERN ARCHIPELAGO 2: CORSAIR'S SHOAL (Sandy Treasure Cay) */}
                <div
                  className="pointer-events-none absolute bg-[#e6c98a] border border-amber-200/85"
                  style={{
                    left: `${toPctX(CORSAIR_SHOAL.minX)}%`,
                    width: `${toPctX(CORSAIR_SHOAL.maxX) - toPctX(CORSAIR_SHOAL.minX)}%`,
                    top: `${toPctY(CORSAIR_SHOAL.minZ)}%`,
                    height: `${toPctY(CORSAIR_SHOAL.maxZ) - toPctY(CORSAIR_SHOAL.minZ)}%`,
                  }}
                />
                <span
                  className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-[#061240]/92 border border-amber-300/80 px-1.5 py-[1px] text-[6px] sm:text-[7px] font-bold text-amber-100 leading-tight shadow-[1px_1px_0_#04081c] z-[12]"
                  style={{
                    left: `${toPctX((CORSAIR_SHOAL.minX + CORSAIR_SHOAL.maxX) / 2)}%`,
                    top: `${toPctY(CORSAIR_SHOAL.maxZ) + 0.6}%`,
                  }}>
                  Corsair’s Shoal
                </span>

                {/* SOUTHERN ARCHIPELAGO 3: SUNKEN LIGHTHOUSE ISLE */}
                <div
                  className="pointer-events-none absolute bg-[#e6c98a] border border-cyan-200/85"
                  style={{
                    left: `${toPctX(LIGHTHOUSE_ISLE.minX)}%`,
                    width: `${toPctX(LIGHTHOUSE_ISLE.maxX) - toPctX(LIGHTHOUSE_ISLE.minX)}%`,
                    top: `${toPctY(LIGHTHOUSE_ISLE.minZ)}%`,
                    height: `${toPctY(LIGHTHOUSE_ISLE.maxZ) - toPctY(LIGHTHOUSE_ISLE.minZ)}%`,
                  }}>
                  <div
                    className="absolute bg-[#3f7568]"
                    style={{
                      left: `${((LIGHTHOUSE_GRASS.minX - LIGHTHOUSE_ISLE.minX) / (LIGHTHOUSE_ISLE.maxX - LIGHTHOUSE_ISLE.minX)) * 100}%`,
                      top: `${((LIGHTHOUSE_GRASS.minZ - LIGHTHOUSE_ISLE.minZ) / (LIGHTHOUSE_ISLE.maxZ - LIGHTHOUSE_ISLE.minZ)) * 100}%`,
                      width: `${((LIGHTHOUSE_GRASS.maxX - LIGHTHOUSE_GRASS.minX) / (LIGHTHOUSE_ISLE.maxX - LIGHTHOUSE_ISLE.minX)) * 100}%`,
                      height: `${((LIGHTHOUSE_GRASS.maxZ - LIGHTHOUSE_GRASS.minZ) / (LIGHTHOUSE_ISLE.maxZ - LIGHTHOUSE_ISLE.minZ)) * 100}%`,
                    }}
                  />
                </div>
                <div
                  title="Sunken Lighthouse (1-Room Ocean Mini-Dungeon)"
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-[14]"
                  style={{
                    left: `${toPctX(110)}%`,
                    top: `${toPctY(168)}%`,
                  }}>
                  <div className="w-3.5 h-3.5 bg-sky-500 border-2 border-[#fde047] text-[#07113d] text-[7px] font-bold flex items-center justify-center shadow-[0_0_8px_#fde047]">
                    L
                  </div>
                  <span className="mt-0.5 whitespace-nowrap rounded-full bg-[#061240]/95 border border-cyan-300/90 px-1.5 py-[1px] text-[6px] sm:text-[7px] font-bold text-cyan-100 leading-tight shadow-[1px_1px_0_#04081c]">
                    Sunken Lighthouse
                  </span>
                </div>

                {/* UNCHARTED ISLAND 1: FROSTPEAK ISLE (Right-anchored pill so zero right-border clipping on 9:16 mobile) */}
                {frostpeakRevealed ? (
                  <>
                    <div
                      className="pointer-events-none absolute bg-[#cfe8fc] border-2 border-white/90"
                      style={{
                        left: `${toPctX(FROSTPEAK_ISLE.minX)}%`,
                        width: `${toPctX(FROSTPEAK_ISLE.maxX) - toPctX(FROSTPEAK_ISLE.minX)}%`,
                        top: `${toPctY(FROSTPEAK_ISLE.minZ)}%`,
                        height: `${toPctY(FROSTPEAK_ISLE.maxZ) - toPctY(FROSTPEAK_ISLE.minZ)}%`,
                      }}>
                      <div
                        className="absolute left-0 bottom-0 bg-[#e6c98a]"
                        style={{width: '54%', height: '16%'}}
                      />
                      <div
                        className="absolute left-0 bottom-0 bg-[#e6c98a]"
                        style={{width: '16%', height: '52%'}}
                      />
                      <div
                        className="absolute bg-[#5da36a]"
                        style={{
                          left: '22%',
                          top: '38%',
                          width: '56%',
                          height: '42%',
                        }}
                      />
                    </div>
                    <span
                      className="pointer-events-none absolute whitespace-nowrap rounded-full bg-[#061240]/95 border border-cyan-200/90 px-2 py-[1px] text-[7px] sm:text-[8px] font-bold text-cyan-100 leading-tight shadow-[1px_1px_0_#04081c] z-15"
                      style={{
                        right: '2.5%',
                        top: `${Math.max(3.5, toPctY(FROSTPEAK_ISLE.minZ) - 6.5)}%`,
                      }}>
                      Frostpeak Isle
                    </span>
                  </>
                ) : (
                  <div
                    title="Uncharted Northeast Island — Sail the Outer Ocean or talk to Port Mire sailors"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 z-12"
                    style={{
                      left: `${Math.min(90, toPctX((FROSTPEAK_ISLE.minX + FROSTPEAK_ISLE.maxX) / 2))}%`,
                      top: `${toPctY((FROSTPEAK_ISLE.minZ + FROSTPEAK_ISLE.maxZ) / 2)}%`,
                    }}>
                    <div className="w-5 h-5 rounded-[3px] bg-[#061240]/95 border-2 border-dashed border-[#fde047]/90 flex items-center justify-center text-[10px] font-bold text-[#fde047] shadow-[1px_1px_0_#04081c]">
                      ?
                    </div>
                    <span className="whitespace-nowrap rounded-full bg-[#061240]/95 border border-sky-300/80 px-1.5 py-[1px] text-[6.5px] sm:text-[7.5px] font-bold text-sky-100 leading-tight shadow-[1px_1px_0_#04081c]">
                      ? Uncharted
                    </span>
                  </div>
                )}

                {/* UNCHARTED ISLAND 2: SUNKEN ATOLL (Left-anchored pill so zero left/bottom clipping on 9:16 mobile) */}
                {atollRevealed ? (
                  <>
                    <div
                      className="pointer-events-none absolute bg-[#3b8a7a] border-2 border-[#e6c98a]"
                      style={{
                        left: `${toPctX(SUNKEN_ATOLL.minX)}%`,
                        width: `${toPctX(SUNKEN_ATOLL.maxX) - toPctX(SUNKEN_ATOLL.minX)}%`,
                        top: `${toPctY(SUNKEN_ATOLL.minZ)}%`,
                        height: `${toPctY(SUNKEN_ATOLL.maxZ) - toPctY(SUNKEN_ATOLL.minZ)}%`,
                      }}>
                      <div
                        className="absolute right-0 top-0 bg-[#e6c98a]"
                        style={{width: '52%', height: '16%'}}
                      />
                      <div
                        className="absolute right-0 top-0 bg-[#e6c98a]"
                        style={{width: '16%', height: '52%'}}
                      />
                      <div
                        className="absolute bg-[#488c49]"
                        style={{
                          left: '24%',
                          top: '24%',
                          width: '54%',
                          height: '52%',
                        }}
                      />
                    </div>
                    <span
                      className="pointer-events-none absolute whitespace-nowrap rounded-full bg-[#061240]/95 border border-teal-200/90 px-2 py-[1px] text-[7px] sm:text-[8px] font-bold text-teal-100 leading-tight shadow-[1px_1px_0_#04081c] z-15"
                      style={{
                        left: '2.5%',
                        top: `${toPctY(SUNKEN_ATOLL.minZ) - 6.8}%`,
                      }}>
                      Sunken Atoll
                    </span>
                  </>
                ) : (
                  <div
                    title="Uncharted Southwest Island — Sail the Outer Ocean or talk to Port Mire sailors"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 z-12"
                    style={{
                      left: `${Math.max(10.5, toPctX((SUNKEN_ATOLL.minX + SUNKEN_ATOLL.maxX) / 2))}%`,
                      top: `${Math.min(89, toPctY((SUNKEN_ATOLL.minZ + SUNKEN_ATOLL.maxZ) / 2))}%`,
                    }}>
                    <div className="w-5 h-5 rounded-[3px] bg-[#061240]/95 border-2 border-dashed border-[#fde047]/90 flex items-center justify-center text-[10px] font-bold text-[#fde047] shadow-[1px_1px_0_#04081c]">
                      ?
                    </div>
                    <span className="whitespace-nowrap rounded-full bg-[#061240]/95 border border-sky-300/80 px-1.5 py-[1px] text-[6.5px] sm:text-[7.5px] font-bold text-sky-100 leading-tight shadow-[1px_1px_0_#04081c]">
                      ? Uncharted
                    </span>
                  </div>
                )}

                {/* MOUNTAIN-RINGED DARK CITADEL NORTHERN PLATEAU */}
                <div
                  className="pointer-events-none absolute bg-[#475569] border-2 border-slate-200/85"
                  style={{
                    left: `${toPctX(CITADEL_MOUNTAIN_OUTER.minX)}%`,
                    width: `${toPctX(CITADEL_MOUNTAIN_OUTER.maxX) - toPctX(CITADEL_MOUNTAIN_OUTER.minX)}%`,
                    top: `${toPctY(CITADEL_MOUNTAIN_OUTER.minZ)}%`,
                    height: `${toPctY(CITADEL_MOUNTAIN_OUTER.maxZ) - toPctY(CITADEL_MOUNTAIN_OUTER.minZ)}%`,
                  }}
                />
                <div
                  className="pointer-events-none absolute bg-[#2a1945] border border-fuchsia-400/75"
                  style={{
                    left: `${toPctX(CITADEL_PLATEAU_INNER.minX)}%`,
                    width: `${toPctX(CITADEL_PLATEAU_INNER.maxX) - toPctX(CITADEL_PLATEAU_INNER.minX)}%`,
                    top: `${toPctY(CITADEL_PLATEAU_INNER.minZ)}%`,
                    height: `${toPctY(CITADEL_PLATEAU_INNER.maxZ) - toPctY(CITADEL_PLATEAU_INNER.minZ)}%`,
                  }}
                />
                <div
                  className="pointer-events-none absolute bg-[#4b9445]"
                  style={{
                    left: `${toPctX(CITADEL_GRASS_PAD.minX)}%`,
                    width: `${toPctX(CITADEL_GRASS_PAD.maxX) - toPctX(CITADEL_GRASS_PAD.minX)}%`,
                    top: `${toPctY(CITADEL_GRASS_PAD.minZ)}%`,
                    height: `${toPctY(CITADEL_GRASS_PAD.maxZ) - toPctY(CITADEL_GRASS_PAD.minZ)}%`,
                  }}
                />

                {/* MOUNTAIN-RINGED SKYCREST HIDDEN SHRINE */}
                <div
                  className="pointer-events-none absolute bg-[#475569] border border-slate-200/80"
                  style={{
                    left: `${toPctX(SKYCREST_MOUNTAIN_OUTER.minX)}%`,
                    width: `${toPctX(SKYCREST_MOUNTAIN_OUTER.maxX) - toPctX(SKYCREST_MOUNTAIN_OUTER.minX)}%`,
                    top: `${toPctY(SKYCREST_MOUNTAIN_OUTER.minZ)}%`,
                    height: `${toPctY(SKYCREST_MOUNTAIN_OUTER.maxZ) - toPctY(SKYCREST_MOUNTAIN_OUTER.minZ)}%`,
                  }}
                />
                <div
                  className="pointer-events-none absolute bg-[#4b9445]"
                  style={{
                    left: `${toPctX(SKYCREST_GRASS_INNER.minX)}%`,
                    width: `${toPctX(SKYCREST_GRASS_INNER.maxX) - toPctX(SKYCREST_GRASS_INNER.minX)}%`,
                    top: `${toPctY(SKYCREST_GRASS_INNER.minZ)}%`,
                    height: `${toPctY(SKYCREST_GRASS_INNER.maxZ) - toPctY(SKYCREST_GRASS_INNER.minZ)}%`,
                  }}
                />

                {/* CONNECTING DIRT & STONE ROAD NETWORK */}
                <div
                  className="absolute bg-[#9c794c]"
                  style={{
                    left: `${toPctX(-3)}%`,
                    width: `${toPctX(3) - toPctX(-3)}%`,
                    top: `${toPctY(-248)}%`,
                    height: `${toPctY(-23) - toPctY(-248)}%`,
                  }}
                />
                <div
                  className="absolute bg-[#9c794c]"
                  style={{
                    left: `${toPctX(-174)}%`,
                    width: `${toPctX(176) - toPctX(-174)}%`,
                    top: `${toPctY(-2.5)}%`,
                    height: `${toPctY(4.5) - toPctY(-2.5)}%`,
                  }}
                />
                <div
                  className="absolute bg-[#8f714c]/80"
                  style={{
                    left: `${toPctX(-117)}%`,
                    width: `${toPctX(-113) - toPctX(-117)}%`,
                    top: `${toPctY(-182)}%`,
                    height: `${toPctY(-14) - toPctY(-182)}%`,
                  }}
                />
                <div
                  className="absolute bg-[#8f714c]/80"
                  style={{
                    left: `${toPctX(-115)}%`,
                    width: `${toPctX(118) - toPctX(-115)}%`,
                    top: `${toPctY(-184)}%`,
                    height: `${toPctY(-180) - toPctY(-184)}%`,
                  }}
                />
                <div
                  className="absolute bg-[#8f714c]/80"
                  style={{
                    left: `${toPctX(116)}%`,
                    width: `${toPctX(120) - toPctX(116)}%`,
                    top: `${toPctY(-182)}%`,
                    height: `${toPctY(-14) - toPctY(-182)}%`,
                  }}
                />

                {/* ALL 4 SETTLEMENTS (Alderbrook, Briargate, Port Mire, Ashenwatch — dark-blue pills BELOW markers) */}
                {SETTLEMENTS.map((st) => {
                  const isCapital = st.id === 'alderbrook';
                  const discovered =
                    isCapital || discoveredTowns.includes(st.id);
                  const clickable = canFastTravel && discovered;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={!clickable}
                      onClick={() =>
                        onFastTravel(st.name, st.spawn[0], st.spawn[1])
                      }
                      title={
                        discovered
                          ? `Fast Travel to ${st.name} (${st.regionLabel})`
                          : `${st.name} — ${st.regionLabel} (Visit to unlock Fast Travel)`
                      }
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-14 ${
                        clickable ? 'cursor-pointer group' : 'cursor-default'
                      }`}
                      style={{
                        left: `${toPctX(st.center[0])}%`,
                        top: `${toPctY(st.center[1])}%`,
                      }}>
                      <div
                        className={`rounded-[3px] border-2 flex items-center justify-center transition-transform ${
                          clickable ? 'group-hover:scale-115' : ''
                        } ${
                          isCapital
                            ? 'w-5 h-5 border-[#fde047] bg-[#2448b5] shadow-[0_0_8px_rgba(253,224,71,0.55)]'
                            : discovered
                              ? 'w-4 h-4 border-[#fde047] bg-[#1d3c99] shadow-[0_0_6px_rgba(253,224,71,0.45),1px_1px_0_#070b1f]'
                              : 'w-3.5 h-3.5 border-slate-300/75 bg-slate-700/90'
                        }`}>
                        <span className="text-[7px] font-bold text-[#fde047] leading-none">
                          {isCapital ? '★' : 'T'}
                        </span>
                      </div>
                      <span
                        className={`mt-1 whitespace-nowrap rounded-full px-2 py-[1px] text-[7px] sm:text-[8px] font-bold border leading-tight shadow-[1px_1px_0_#04081c] ${
                          discovered
                            ? 'bg-[#061240]/95 border-[#fde047]/95 text-[#fef08a] group-hover:bg-[#2448b5]'
                            : 'bg-[#061240]/95 border-sky-200/70 text-[#dce8ff]'
                        }`}>
                        {st.name}
                        {!discovered ? ' ?' : ''}
                      </span>
                    </button>
                  );
                })}

                {/* FIELD CAMPFIRES */}
                {campfires.map((c) => {
                  const used = usedCampfires.includes(c.id);
                  const discovered = discoveredCampfires.includes(c.id);
                  const clickable = canFastTravel && discovered;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!clickable}
                      onClick={() =>
                        onFastTravel(
                          c.name,
                          c.position[0],
                          c.position[2] + 3.2,
                        )
                      }
                      title={
                        discovered
                          ? `Fast Travel to ${c.name}`
                          : `${c.name} (Walk near to unlock)`
                      }
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-11 ${
                        clickable ? 'cursor-pointer group' : 'cursor-default'
                      }`}
                      style={{
                        left: `${toPctX(c.position[0])}%`,
                        top: `${toPctY(c.position[2])}%`,
                      }}>
                      <div
                        className={`w-2.5 h-2.5 rounded-none border ${
                          clickable ? 'group-hover:scale-125' : ''
                        } ${
                          !discovered
                            ? 'bg-slate-700/75 border-slate-400/70'
                            : used
                              ? 'bg-stone-500 border-[#fde047]'
                              : 'bg-orange-400 border-white shadow-[1px_1px_0_#0b0d1a]'
                        }`}
                      />
                    </button>
                  );
                })}

                {/* OVERWORLD TREASURE CHESTS */}
                {chests.map((ch) => {
                  if (ch.id === 'chest_frostpeak' && !frostpeakRevealed)
                    return null;
                  if (ch.id === 'chest_atoll' && !atollRevealed) return null;
                  if (ch.id === 'chest_skycrest' && !skycrestRevealed)
                    return null;
                  const opened = openedChests.includes(ch.id);
                  return (
                    <div
                      key={ch.id}
                      title={ch.name}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-9"
                      style={{
                        left: `${toPctX(ch.position[0])}%`,
                        top: `${toPctY(ch.position[2])}%`,
                      }}>
                      <div
                        className={`w-2 h-2 rounded-none border ${
                          opened
                            ? 'bg-slate-600/70 border-slate-400/50'
                            : 'bg-[#fde047] border-[#0b0d1a]'
                        }`}
                      />
                    </div>
                  );
                })}

                {/* HIDDEN SHRINES (Frostpeak, Sunken Atoll, Skycrest) */}
                {hiddenShrines.map((hs) => {
                  if (hs.id === 'hidden_shrine_frostpeak' && !frostpeakRevealed)
                    return null;
                  if (hs.id === 'hidden_shrine_atoll' && !atollRevealed)
                    return null;
                  const isSkycrest = hs.id === 'hidden_shrine_skycrest';
                  if (isSkycrest && !skycrestRevealed) {
                    return (
                      <div
                        key={hs.id}
                        title="Uncharted Mountain Glade — Ask Ashenwatch scholars or explore by Airship"
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-12"
                        style={{
                          left: `${toPctX(hs.position[0])}%`,
                          top: `${toPctY(hs.position[2])}%`,
                        }}>
                        <div className="w-4 h-4 rounded-[2px] bg-[#061240]/95 border border-dashed border-[#fde047]/90 text-[8.5px] font-bold text-[#fde047] flex items-center justify-center shadow-[1px_1px_0_#04081c]">
                          ?
                        </div>
                      </div>
                    );
                  }
                  const claimed = claimedShrines.includes(hs.id);
                  return (
                    <div
                      key={hs.id}
                      title={hs.name}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-12"
                      style={{
                        left: `${toPctX(hs.position[0])}%`,
                        top: `${toPctY(hs.position[2])}%`,
                      }}>
                      <div
                        className={`w-2.5 h-2.5 rotate-45 border ${
                          claimed
                            ? 'bg-emerald-400 border-white'
                            : 'bg-cyan-300 border-[#070b1f] shadow-[0_0_6px_#38bdf8]'
                        }`}
                      />
                      {isSkycrest && (
                        <span className="absolute bottom-full mb-1.5 whitespace-nowrap rounded-full bg-[#061240]/95 border border-[#fde047]/90 px-2 py-[1px] text-[6.5px] sm:text-[7.5px] font-bold text-[#fef08a] leading-tight shadow-[1px_1px_0_#04081c]">
                          Skycrest
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* 5 GLOWING LORE MONOLITHS */}
                {monoliths.map((m) => {
                  if (m.id === 'monolith_4' && !frostpeakRevealed) return null;
                  if (m.id === 'monolith_5' && !atollRevealed) return null;
                  const read = inspectedMonoliths.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      title={`${m.name} (${read ? 'Read' : 'Lore Monolith'})`}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-11"
                      style={{
                        left: `${toPctX(m.position[0])}%`,
                        top: `${toPctY(m.position[2])}%`,
                      }}>
                      <div
                        className={`w-2 h-3 border ${
                          read
                            ? 'bg-[#fde047] border-emerald-200'
                            : 'bg-sky-400 border-white shadow-[0_0_6px_#38bdf8]'
                        }`}
                      />
                    </div>
                  );
                })}

                {/* RARE QUEST HUNT MARKER (Glacial Stalker) */}
                {questMonster && (sideQuests.quest_frost_stalker ?? 0) === 1 && (
                  <div
                    title="Rare Quest Hunt: Glacial Stalker"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-16"
                    style={{
                      left: `${toPctX(questMonster.position[0])}%`,
                      top: `${toPctY(questMonster.position[2])}%`,
                    }}>
                    <div className="w-3.5 h-3.5 bg-amber-500 border-2 border-white text-[#070b1f] text-[8px] font-bold flex items-center justify-center animate-bounce">
                      !
                    </div>
                  </div>
                )}

                {/* TURN-IN DESTINATION MARKERS */}
                {turnInWaypoints.map((wp, idx) => {
                  const pctX = Math.max(
                    18,
                    Math.min(82, toPctX(wp.position[0])),
                  );
                  const pctY = Math.max(
                    12,
                    Math.min(88, toPctY(wp.position[1])),
                  );
                  const offsetY = idx % 2 === 1 ? -14 : 0;
                  return (
                    <div
                      key={wp.id}
                      title={`Turn In Ready: ${wp.title} -> ${wp.targetName}`}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-[22]"
                      style={{
                        left: `${pctX}%`,
                        top: `${pctY}%`,
                        marginTop: `${offsetY}px`,
                      }}>
                      <span className="mb-0.5 max-w-[134px] truncate rounded-full bg-[#1a2261]/95 border border-[#fde047] px-2 py-[1px] text-[6.5px] sm:text-[7.5px] font-bold text-[#fde047] leading-tight shadow-[1px_1px_0_#04081c]">
                        ★ TURN IN · {wp.targetName}
                      </span>
                      <div className="w-4 h-4 rounded-[3px] bg-[#fde047] border-2 border-[#07113d] text-[#07113d] text-[9px] font-bold flex items-center justify-center shadow-[0_0_10px_#fde047] animate-bounce">
                        {wp.kind === 'bounty' ? '★' : '?'}
                      </div>
                    </div>
                  );
                })}

                {/* 2 OPTIONAL SECRET BOSSES */}
                {secretBosses.map((sb) => {
                  const isFrost = sb.secretBossId === 'secret_boss_frost';
                  const islandShown = isFrost
                    ? frostpeakRevealed
                    : atollRevealed;
                  if (!islandShown) return null;
                  const bossKnown = isFrost
                    ? frostBossRevealed
                    : atollBossRevealed;
                  const cleared = sb.secretBossId
                    ? defeatedSecretBosses.includes(sb.secretBossId)
                    : false;
                  return (
                    <div
                      key={sb.id}
                      title={
                        bossKnown
                          ? `Secret Boss: ${sb.name}`
                          : 'Mysterious Island Presence — Explore or read local Lore Monolith'
                      }
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-12"
                      style={{
                        left: `${toPctX(sb.position[0])}%`,
                        top: `${toPctY(sb.position[2])}%`,
                      }}>
                      {bossKnown ? (
                        <div
                          className={`w-3.5 h-3.5 border-2 flex items-center justify-center text-[7px] font-bold ${
                            cleared
                              ? 'bg-emerald-500 border-white text-slate-950'
                              : 'bg-[#7f1d1d] border-[#fde047] text-[#fde047] shadow-[0_0_7px_#ef4444]'
                          }`}>
                          ☠
                        </div>
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-[2px] bg-[#061240]/95 border border-[#fde047]/85 text-[#fde047] text-[8px] font-bold flex items-center justify-center shadow-[1px_1px_0_#04081c]">
                          ?
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* BOSS DUNGEONS & DARK CITADEL (Non-colliding dark-blue pills: Mossback & Sunken Crypt ABOVE, Volcanic Caldera RIGHT, Dark Citadel ABOVE) */}
                {shrines.map((s) => {
                  const cleared = defeatedBosses.includes(s.bossRegion ?? 0);
                  const isCitadel = s.bossRegion === 4;
                  const isCaldera = s.bossRegion === 3;
                  const dgDef = s.dungeonId ? DUNGEONS[s.dungeonId] : null;
                  const canTravelShrine = Boolean(
                    canFastTravel && cleared && dgDef,
                  );
                  const needsAirshipHint =
                    isCitadel && !endgameProg.airshipUnlocked && !cleared;

                  // Exact non-overlapping pill anchor per landmark
                  const pillPosCls = isCaldera
                    ? 'left-full ml-1.5 top-1/2 -translate-y-1/2'
                    : isCitadel
                      ? 'bottom-full mb-0.5 left-1/2 -translate-x-1/2'
                      : 'bottom-full mb-1 left-1/2 -translate-x-1/2';

                  const content = (
                    <>
                      <div
                        className={`w-3.5 h-3.5 rounded-none border-2 flex items-center justify-center text-[7px] font-bold transition-transform ${
                          canTravelShrine ? 'group-hover:scale-120' : ''
                        } ${
                          cleared
                            ? 'bg-emerald-500 border-white text-slate-950 shadow-[0_0_6px_rgba(52,211,153,0.65)]'
                            : isCitadel
                              ? 'bg-fuchsia-600 border-[#fde047] text-white shadow-[0_0_8px_#e879f9]'
                              : 'bg-red-600 border-[#fde047] text-white shadow-[1px_1px_0_#0b0d1a]'
                        }`}>
                        {isCitadel ? '★' : s.bossRegion}
                      </div>
                      <span
                        className={`absolute whitespace-nowrap rounded-full bg-[#061240]/95 border px-2 py-[1px] text-[6.5px] sm:text-[7.5px] font-bold leading-tight shadow-[1px_1px_0_#04081c] ${pillPosCls} ${
                          cleared
                            ? 'border-emerald-300/90 text-emerald-200'
                            : isCitadel
                              ? 'border-fuchsia-300/90 text-fuchsia-100'
                              : 'border-sky-200/85 text-white'
                        }`}>
                        {s.name}
                        {needsAirshipHint
                          ? endgameProg.canPromote
                            ? ' · Promote'
                            : ' · Airship'
                          : ''}
                      </span>
                    </>
                  );

                  const tooltip = isCitadel
                    ? cleared
                      ? 'Dark Citadel (Conquered)'
                      : endgameProg.airshipUnlocked
                        ? 'Dark Citadel · Fly over the mountain ring by Guild Airship'
                        : endgameProg.canPromote
                          ? 'Dark Citadel · Visit Guild Master Vance in Alderbrook for Class Promotion & Airship!'
                          : `Dark Citadel · Clear all 3 Shrines (${endgameProg.regionalShrinesCleared}/3) & Promote with Vance for Airship`
                    : canTravelShrine
                      ? `Fast Travel to ${s.name} (Cleared)`
                      : `${s.name}${cleared ? ' (Cleared)' : ''}`;

                  if (canTravelShrine && dgDef) {
                    return (
                      <button
                        key={s.id}
                        type="button"
                        title={tooltip}
                        onClick={() =>
                          onFastTravel(
                            s.name,
                            dgDef.overworldReturn[0],
                            dgDef.overworldReturn[1],
                          )
                        }
                        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-15 cursor-pointer"
                        style={{
                          left: `${toPctX(s.position[0])}%`,
                          top: `${toPctY(s.position[2])}%`,
                        }}>
                        {content}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={s.id}
                      title={tooltip}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-14"
                      style={{
                        left: `${toPctX(s.position[0])}%`,
                        top: `${toPctY(s.position[2])}%`,
                      }}>
                      {content}
                    </div>
                  );
                })}

                {/* PARKED SAILING SHIP ICON */}
                {shipUnlocked && activeVehicle !== 'ship' && (
                  <div
                    title="Parked Sailing Ship"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-15 flex flex-col items-center"
                    style={{
                      left: `${toPctX(shipPos[0])}%`,
                      top: `${toPctY(shipPos[1])}%`,
                    }}>
                    <div className="p-0.5 bg-[#0b1b59]/95 border border-sky-300 shadow-[1px_1px_0_#070b1f]">
                      <PixelShipIcon size={13} />
                    </div>
                  </div>
                )}

                {/* PARKED GUILD AIRSHIP ICON */}
                {airshipUnlocked && activeVehicle !== 'airship' && (
                  <div
                    title={`Parked Guild Airship (${airshipMooring.shortLabel})`}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-16 flex flex-col items-center"
                    style={{
                      left: `${toPctX(airshipPos[0])}%`,
                      top: `${toPctY(airshipPos[1])}%`,
                    }}>
                    <div className="p-0.5 bg-[#0b1b59]/95 border border-[#fde047] shadow-[0_0_6px_rgba(253,224,71,0.55),1px_1px_0_#070b1f]">
                      <PixelAirshipIcon size={13} />
                    </div>
                  </div>
                )}

                {/* LIVE PLAYER PIXEL MARKER */}
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
                  style={{
                    left: `${Math.max(2, Math.min(98, toPctX(playerPos.x)))}%`,
                    top: `${Math.max(2, Math.min(98, toPctY(playerPos.z)))}%`,
                  }}>
                  {activeVehicle === 'ship' ? (
                    <div className="p-0.5 bg-sky-500 border-2 border-white shadow-[0_0_8px_#38bdf8] animate-pulse">
                      <PixelShipIcon size={14} />
                    </div>
                  ) : activeVehicle === 'airship' ? (
                    <div className="p-0.5 bg-amber-500 border-2 border-white shadow-[0_0_8px_#fde047] animate-pulse">
                      <PixelAirshipIcon size={14} />
                    </div>
                  ) : (
                    <div className="w-3 h-3 rounded-none bg-sky-300 border-2 border-white shadow-[0_0_8px_#38bdf8] animate-pulse" />
                  )}
                </div>
              </div>

              {/* CLEAN LEGEND STRIP (You, Town, Boss, Lore, Turn-In, Uncharted + Vehicles/Secret) */}
              <div className="pixel-subpanel px-2.5 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-blue-50">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-sky-300 border border-white inline-block shrink-0" />
                  <span>You</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#1d3c99] border border-[#fde047] inline-block shrink-0" />
                  <span>Town</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-red-600 border border-[#fde047] inline-block shrink-0" />
                  <span>Boss</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-2.5 bg-sky-400 border border-white inline-block shrink-0" />
                  <span>Lore</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#fde047]">
                  <span className="w-3 h-3 rounded-[2px] bg-[#fde047] border border-[#07113d] text-[#07113d] inline-flex items-center justify-center text-[7px] font-bold leading-none [text-shadow:none] shrink-0">
                    ★
                  </span>
                  <span>Turn-In</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded-[2px] bg-[#061240] border border-dashed border-[#fde047] text-[#fde047] inline-flex items-center justify-center text-[7.5px] font-bold leading-none shrink-0">
                    ?
                  </span>
                  <span>Uncharted</span>
                </span>
                {anySecretBossRevealed && (
                  <span className="inline-flex items-center gap-1 text-red-200">
                    <span className="w-3 h-3 bg-[#7f1d1d] border border-[#fde047] text-[#fde047] inline-flex items-center justify-center text-[7px] leading-none shrink-0">
                      ☠
                    </span>
                    <span>Secret</span>
                  </span>
                )}
                {shipUnlocked && (
                  <span className="inline-flex items-center gap-1 text-sky-200">
                    <PixelShipIcon size={11} />
                    <span>Ship</span>
                  </span>
                )}
                {airshipUnlocked && (
                  <span className="inline-flex items-center gap-1 text-[#fef08a]">
                    <PixelAirshipIcon size={11} />
                    <span>Airship</span>
                  </span>
                )}
              </div>
            </div>

            {/* RIGHT PANE (Desktop 16:9) / STACKED FOOTER SECTION (Portrait Mobile 9:16): RECALL AIRSHIP & FAST TRAVEL */}
            <div className="flex flex-col gap-2 min-w-0">
              {/* Desktop Prominent Recall Airship Action Card */}
              <div className="hidden md:flex pixel-subpanel p-2.5 border-[#fde047]/70 flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel-title text-[9px] text-[#fde047] inline-flex items-center gap-1.5">
                    <PixelAirshipIcon size={13} />
                    <span>GUILD AIRSHIP</span>
                  </span>
                  <span
                    className={`text-[9.5px] font-bold ${
                      airshipUnlocked
                        ? airshipMooring.needsRecall
                          ? 'text-[#fde047]'
                          : 'text-emerald-300'
                        : 'text-blue-200'
                    }`}>
                    {airshipMooring.shortLabel}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!recallAirshipEnabled}
                  onClick={() => {
                    if (recallAirshipEnabled) {
                      onRecallAirship();
                    }
                  }}
                  className={`w-full min-h-[34px] px-2.5 py-1 text-[10.5px] font-bold flex items-center justify-center gap-1.5 ${
                    recallAirshipEnabled && airshipMooring.needsRecall
                      ? 'pixel-btn-primary border-[#fde047] text-[#fef08a]'
                      : recallAirshipEnabled
                        ? 'pixel-btn-primary border-emerald-300 text-white'
                        : 'pixel-btn-secondary'
                  }`}>
                  <PixelAirshipIcon size={13} />
                  <span className="truncate">
                    {!airshipUnlocked
                      ? endgameProg.canPromote
                        ? 'Promote at Vance to Unlock'
                        : `Locked (${endgameProg.regionalShrinesCleared}/3 Shrines)`
                      : activeVehicle === 'airship'
                        ? 'Currently Airborne'
                        : airshipMooring.needsRecall
                          ? 'Recall Airship to Alderbrook'
                          : 'Recall Airship (Alderbrook Gate)'}
                  </span>
                </button>
                {shipAwayFromPier && canFastTravel && (
                  <button
                    type="button"
                    onClick={onRecallShip}
                    className="w-full min-h-[30px] px-2.5 py-0.5 pixel-btn-secondary border-sky-300 text-sky-100 text-[10px] font-bold flex items-center justify-center gap-1.5">
                    <PixelShipIcon size={12} />
                    <span>Recall Ship to Port Mire</span>
                  </button>
                )}
              </div>

              {/* STACKED FAST TRAVEL PILLS (Towns · Field Camps · Cleared Shrines) */}
              <div className="pixel-subpanel p-2.5 border-white/65 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 border-b border-white/25 pb-1">
                  <span className="font-pixel-title text-[9.5px] text-[#fde047]">
                    FAST TRAVEL
                  </span>
                  <span className="text-[9.5px] font-bold text-sky-200">
                    {canFastTravel ? 'Instant Warp' : 'Explore Only'}
                  </span>
                </div>

                {/* 1. TOWNS */}
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#fef08a]">
                    Towns
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SETTLEMENTS.map((st) => {
                      const unlocked =
                        st.id === 'alderbrook' ||
                        discoveredTowns.includes(st.id);
                      const enabled = canFastTravel && unlocked;
                      return (
                        <button
                          key={`ft-town-${st.id}`}
                          type="button"
                          disabled={!enabled}
                          title={
                            unlocked
                              ? `Fast Travel to ${st.name}`
                              : `Visit ${st.name} on foot first to unlock Fast Travel`
                          }
                          onClick={() =>
                            onFastTravel(st.name, st.spawn[0], st.spawn[1])
                          }
                          className={`min-h-[32px] px-2 py-1 text-[10.5px] font-bold truncate ${
                            enabled
                              ? 'pixel-btn-primary text-[#fef08a]'
                              : 'pixel-btn-secondary'
                          }`}>
                          {st.name}
                          {!unlocked ? ' (Visit)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. FIELD CAMPFIRES */}
                <div className="flex flex-col gap-1 pt-1 border-t border-white/20">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-sky-200 inline-flex items-center gap-1">
                    <PixelCampfireIcon size={10} />
                    <span>Field Camps</span>
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                    {campfires.map((c) => {
                      const discovered = discoveredCampfires.includes(c.id);
                      const enabled = canFastTravel && discovered;
                      return (
                        <button
                          key={`ft-${c.id}`}
                          type="button"
                          disabled={!enabled}
                          title={
                            discovered
                              ? `Fast Travel to ${c.name}`
                              : `Discover ${c.name} in the wilds to unlock Fast Travel`
                          }
                          onClick={() =>
                            onFastTravel(
                              c.name,
                              c.position[0],
                              c.position[2] + 3.2,
                            )
                          }
                          className={`min-h-[30px] px-1.5 py-0.5 text-[10px] font-bold truncate ${
                            enabled
                              ? 'pixel-btn-primary text-[#fef08a]'
                              : 'pixel-btn-secondary'
                          }`}>
                          {c.name.replace(' Campfire', '')}
                          {!discovered ? ' 🔒' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. CLEARED REGIONAL SHRINES */}
                <div className="flex flex-col gap-1 pt-1 border-t border-white/20">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-200 inline-flex items-center gap-1">
                    <PixelShrineIcon size={10} />
                    <span>
                      Shrines ({endgameProg.regionalShrinesCleared}/3)
                    </span>
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {regionalShrineFastTravel.map((sh) => {
                      const enabled = canFastTravel && sh.unlocked;
                      return (
                        <button
                          key={`ft-shrine-${sh.id}`}
                          type="button"
                          disabled={!enabled}
                          title={
                            sh.unlocked
                              ? `Fast Travel to ${sh.name} Entrance`
                              : `Clear ${sh.name} to unlock Shrine Fast Travel`
                          }
                          onClick={() =>
                            onFastTravel(sh.name, sh.dest[0], sh.dest[1])
                          }
                          className={`min-h-[30px] px-1.5 py-0.5 text-[10px] font-bold truncate ${
                            enabled
                              ? 'pixel-btn-primary border-emerald-300 text-emerald-100'
                              : 'pixel-btn-secondary'
                          }`}>
                          {sh.shortName}
                          {!sh.unlocked ? ' 🔒' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* PORTRAIT MOBILE FULL-WIDTH CLOSE (BACK) FOOTER */}
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  onClose();
                }}
                className={`md:hidden w-full min-h-[40px] px-3 py-1.5 text-xs flex items-center justify-center gap-2 ${THEME.ctaPrimary}`}>
                <PixelHandCursor size={13} />
                <span className="font-pixel-title text-[10.5px] text-[#fef08a]">
                  CLOSE (BACK)
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </MenuOverlay>
  );
}
