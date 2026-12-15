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
  PixelHandCursor,
  PixelShipIcon,
} from './pixelSprites';
import type {
  DungeonId,
  HeroMember,
  PlayerMapPos,
  SecretBossId,
  SideQuestId,
  VehicleId,
} from './types';
import {checkFinalBossGate} from './utils';
import {gameAudio, MenuOverlay} from './utils/helper';
import {
  ALDERBROOK_CREEK,
  CITADEL_GRASS_PAD,
  CITADEL_MOUNTAIN_OUTER,
  CITADEL_PLATEAU_INNER,
  FROSTPEAK_ISLE,
  MAINLAND_BEACHES,
  MAINLAND_BOUNDS,
  OVERWORLD_BRIDGES,
  PORT_MIRE_CHANNEL,
  SKYCREST_GRASS_INNER,
  SKYCREST_MOUNTAIN_OUTER,
  SUNKEN_ATOLL,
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

export function WorldMapModal({
  playerPos,
  activeDungeon,
  unlockedDungeonDoors,
  activatedDungeonSwitches,
  openedSecretWalls,
  usedDungeonSprings,
  defeatedMiniBosses,
  defeatedBosses,
  party,
  isPartyPromoted,
  openedChests,
  usedCampfires,
  claimedShrines,
  sideQuests,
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
  onLeaveDungeon,
  onClose,
}: {
  playerPos: PlayerMapPos;
  activeDungeon: DungeonId | null;
  unlockedDungeonDoors: string[];
  activatedDungeonSwitches: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  defeatedMiniBosses: string[];
  defeatedBosses: number[];
  party?: HeroMember[];
  isPartyPromoted: boolean;
  openedChests: string[];
  usedCampfires: string[];
  claimedShrines: string[];
  sideQuests: Record<SideQuestId, number>;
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
    const secretOpen = d.secretWallId
      ? openedSecretWalls.includes(d.secretWallId)
      : true;
    const bossDead = defeatedBosses.includes(d.region);
    const miniDead = defeatedMiniBosses.includes(d.miniBossId);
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
    const curRoom = getDungeonRoomAt(d, playerPos.x, playerPos.z);

    return (
      <MenuOverlay tone="neutral" zIndex={38}>
        <div className="pixel-panel pixel-scroll w-full max-w-md max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-2 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
          <div className="flex flex-wrap items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <h2 className="font-pixel-title text-[11px] sm:text-xs text-[#fde047] leading-none">
                {d.name.toUpperCase()} · R{curRoom.index}/{d.rooms.length}
              </h2>
              <p className="text-[10px] text-blue-100/90 mt-1 leading-snug whitespace-normal break-words">
                {bossDead
                  ? 'Boss Defeated! Take the North Exit Portal or Leave Dungeon.'
                  : !wingOpen && d.wingDoorStyle === 'vine'
                    ? d.unlockHint
                    : doorOpen
                      ? `Room ${curRoom.index}: ${curRoom.name} — Confront ${d.bossName} in the North Boss Chamber.`
                      : `Seals Broken ${sealState.broken}/${sealState.total} — ${d.unlockHint}`}
              </p>
            </div>
            <span className="pixel-badge text-[9px] text-[#fde047] bg-[#0b1a59] border-white/75 shrink-0">
              Chests {openedHere}/{dChests.length}
            </span>
          </div>

          {/* Crisp 13x13 Dynamic Labyrinth Blueprint */}
          <div className="relative w-full aspect-square max-h-[42vh] [@media(max-height:450px)]:max-h-[36vh] mx-auto rounded-[4px] overflow-hidden border-2 border-white/85 bg-[#070b1f]">
            {d.grid.map((rowStr, r) =>
              rowStr.split('').map((ch, c) => {
                if (ch === '#') return null;
                // Keep the secret vault tile hidden behind the unbroken secret wall until discovered!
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

            {/* Dungeon Stone Pillars */}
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

            {/* Locked / Open Multi-Seal Boss Door (only when dungeon uses multi-seals) */}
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
                {doorOpen ? 'OPEN' : `${sealState.broken}/${sealState.total}`}
              </div>
            )}

            {/* Locked Vine Gate / Wing Gate */}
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

            {/* Unbroken Secret Wall hint */}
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

            {/* All Switches & Gate Levers */}
            {d.switches.map((sw) => {
              const lit = activatedDungeonSwitches.includes(sw.id);
              return (
                <div
                  key={sw.id}
                  title={sw.name}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 border z-10 ${
                    lit
                      ? 'bg-emerald-400 border-white'
                      : 'bg-[#fde047] border-[#070b1f] animate-pulse'
                  }`}
                  style={{
                    left: `${dxPct(sw.position[0])}%`,
                    top: `${dzPct(sw.position[2])}%`,
                  }}
                />
              );
            })}

            {/* Arcane Warp Pads */}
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

            {/* Dungeon Healing Spring */}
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

            {/* Mini-Boss marker */}
            {!miniDead && (
              <div
                title={d.miniBossName}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-orange-500 border border-white text-[7px] font-bold text-white flex items-center justify-center z-10"
                style={{
                  left: `${dxPct(d.miniBossPosition[0])}%`,
                  top: `${dzPct(d.miniBossPosition[2])}%`,
                }}>
                M
              </div>
            )}

            {/* Treasure Chests */}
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

            {/* Shrine Boss or Exit Portal */}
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

            {/* Live Player Marker */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
              style={{
                left: `${Math.max(4, Math.min(96, dxPct(playerPos.x)))}%`,
                top: `${Math.max(4, Math.min(96, dzPct(playerPos.z)))}%`,
              }}>
              <div className="w-3 h-3 bg-sky-300 border-2 border-white shadow-[0_0_8px_#38bdf8] animate-pulse" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-blue-100">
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
              <strong className="text-orange-300">M</strong> Mini-Boss
            </span>
            <span>
              <strong className="text-red-300">B</strong> Boss
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            {canFastTravel && (
              <button
                type="button"
                onClick={() => {
                  gameAudio.playMenuNav();
                  onLeaveDungeon();
                }}
                className="min-h-[34px] px-3 text-xs pixel-btn-secondary">
                Exit to Overworld
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playMenuNav();
                onClose();
              }}
              className={`ml-auto min-h-[34px] px-3.5 text-xs flex items-center gap-1.5 ${THEME.ctaPrimary}`}>
              <PixelHandCursor size={13} />
              <span>{showTouchControls ? 'Close' : 'Close [Esc]'}</span>
            </button>
          </div>
        </div>
      </MenuOverlay>
    );
  }

  const shrines = TOWN_AND_WORLD_INTERACTABLES.filter(
    (d) => d.kind === 'boss_shrine' || d.kind === 'dungeon_entrance',
  );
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
  const citadelGate = checkFinalBossGate({
    defeatedBosses,
    party,
    partyPromoted: isPartyPromoted,
  });

  // Island & Secret Boss fog-of-war visibility: hidden behind '?' markers until
  // physically discovered, hinted by NPCs/quests, or revealed by Lore Monoliths.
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
  const anyUnchartedMarkerVisible =
    !frostpeakRevealed ||
    !atollRevealed ||
    !skycrestRevealed ||
    !frostBossRevealed ||
    !atollBossRevealed;

  return (
    <MenuOverlay tone="neutral" zIndex={38}>
      <div className="pixel-panel pixel-scroll w-full max-w-lg max-h-[calc(100dvh-76px)] [@media(max-height:450px)]:max-h-[calc(100dvh-20px)] overflow-y-auto p-2.5 sm:p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-2 [@media(max-height:450px)]:gap-1.5 font-pixel-ui">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <h2 className="font-pixel-title text-[11px] sm:text-xs text-white leading-none">
              REALM MAP
            </h2>
            <span className="text-[10px] text-blue-100/85 whitespace-normal break-words">
              {canFastTravel
                ? showTouchControls
                  ? 'Tap visited towns/camps to travel'
                  : 'Click visited towns/camps to travel'
                : 'Explore to fast travel'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="pixel-badge text-[9px] text-sky-200 bg-[#0b1a59] border-sky-300/70">
              Lore {inspectedMonoliths.length}/{monoliths.length}
            </span>
            <span className="pixel-badge text-[9px] text-[#fde047] bg-[#0b1a59] border-white/75">
              Chests {openedChests.length}/{chests.length}
            </span>
          </div>
        </div>

        {/* Crisp 16-bit Pixel-Art World Sea Chart & Continent Map */}
        <div
          className="relative w-full aspect-[1.24] max-h-[42vh] [@media(max-height:450px)]:max-h-[34vh] rounded-[4px] overflow-hidden border-2 border-white/85 bg-[#124573]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(186,230,253,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(186,230,253,0.08) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}>
          {/* OUTER OCEAN WATERMARK */}
          <span
            className="pointer-events-none absolute text-[7px] font-bold uppercase tracking-widest text-sky-200/75"
            style={{left: '4%', top: '5%'}}>
            OUTER OCEAN
          </span>
          <span
            className="pointer-events-none absolute text-[7px] font-bold uppercase tracking-widest text-sky-200/75"
            style={{right: '5%', bottom: '5%'}}>
            HIGH SEAS
          </span>

          {/* MAINLAND CONTINENT MASS */}
          <div
            className="absolute bg-[#255436] border-2 border-[#c2b280]/80 overflow-hidden"
            style={{
              left: `${toPctX(MAINLAND_BOUNDS.minX)}%`,
              width: `${toPctX(MAINLAND_BOUNDS.maxX) - toPctX(MAINLAND_BOUNDS.minX)}%`,
              top: `${toPctY(MAINLAND_BOUNDS.minZ)}%`,
              height: `${toPctY(MAINLAND_BOUNDS.maxZ) - toPctY(MAINLAND_BOUNDS.minZ)}%`,
            }}>
            {/* Cinder Ridge (Northern Volcanic Zone) */}
            <div
              className="absolute inset-x-0 top-0 bg-[#47312c]/90 border-b border-orange-400/40"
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

          {/* UNCHARTED ISLAND 1: FROSTPEAK ISLE (Hidden behind '?' until discovered or hinted by NPCs) */}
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
                {/* SW Docking Beach */}
                <div
                  className="absolute left-0 bottom-0 bg-[#e6c98a]"
                  style={{width: '54%', height: '16%'}}
                />
                <div
                  className="absolute left-0 bottom-0 bg-[#e6c98a]"
                  style={{width: '16%', height: '52%'}}
                />
                {/* Alpine Grass Landing Pad */}
                <div
                  className="absolute bg-[#5da36a]"
                  style={{left: '22%', top: '38%', width: '56%', height: '42%'}}
                />
              </div>
              <span
                className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-[#071547]/95 border border-cyan-200/85 px-2 py-[1px] text-[6.5px] font-bold text-cyan-100 leading-tight shadow-[1px_1px_0_#04081a] z-15"
                style={{
                  left: `${Math.min(89, toPctX((FROSTPEAK_ISLE.minX + FROSTPEAK_ISLE.maxX) / 2))}%`,
                  top: `${Math.max(4, toPctY(FROSTPEAK_ISLE.minZ) - 5.5)}%`,
                }}>
                Frostpeak Isle
              </span>
            </>
          ) : (
            <div
              title="Uncharted Northeast Waters — Speak with harbor NPCs or explore by sea"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 z-10"
              style={{
                left: `${toPctX((FROSTPEAK_ISLE.minX + FROSTPEAK_ISLE.maxX) / 2)}%`,
                top: `${toPctY((FROSTPEAK_ISLE.minZ + FROSTPEAK_ISLE.maxZ) / 2)}%`,
              }}>
              <div className="w-5 h-5 rounded-[3px] bg-[#071547]/90 border-2 border-dashed border-sky-200/85 flex items-center justify-center text-[10px] font-bold text-[#fde047] shadow-[1px_1px_0_#04081a]">
                ?
              </div>
              <span className="whitespace-nowrap rounded-full bg-[#071547]/95 border border-sky-300/75 px-1.5 py-[1px] text-[6.5px] font-bold text-sky-100 leading-tight shadow-[1px_1px_0_#04081a]">
                Uncharted
              </span>
            </div>
          )}

          {/* UNCHARTED ISLAND 2: SUNKEN ATOLL (Hidden behind '?' until discovered or hinted by NPCs) */}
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
                {/* NE Docking Beach */}
                <div
                  className="absolute right-0 top-0 bg-[#e6c98a]"
                  style={{width: '52%', height: '16%'}}
                />
                <div
                  className="absolute right-0 top-0 bg-[#e6c98a]"
                  style={{width: '16%', height: '52%'}}
                />
                {/* Palm Grass Landing Pad */}
                <div
                  className="absolute bg-[#488c49]"
                  style={{left: '24%', top: '24%', width: '54%', height: '52%'}}
                />
              </div>
              <span
                className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-[#071547]/95 border border-teal-200/85 px-2 py-[1px] text-[6.5px] font-bold text-teal-100 leading-tight shadow-[1px_1px_0_#04081a] z-15"
                style={{
                  left: `${Math.max(11, toPctX((SUNKEN_ATOLL.minX + SUNKEN_ATOLL.maxX) / 2))}%`,
                  top: `${toPctY(SUNKEN_ATOLL.minZ) - 5.5}%`,
                }}>
                Sunken Atoll
              </span>
            </>
          ) : (
            <div
              title="Uncharted Southwest Waters — Speak with harbor NPCs or explore by sea"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 z-10"
              style={{
                left: `${toPctX((SUNKEN_ATOLL.minX + SUNKEN_ATOLL.maxX) / 2)}%`,
                top: `${toPctY((SUNKEN_ATOLL.minZ + SUNKEN_ATOLL.maxZ) / 2)}%`,
              }}>
              <div className="w-5 h-5 rounded-[3px] bg-[#071547]/90 border-2 border-dashed border-sky-200/85 flex items-center justify-center text-[10px] font-bold text-[#fde047] shadow-[1px_1px_0_#04081a]">
                ?
              </div>
              <span className="whitespace-nowrap rounded-full bg-[#071547]/95 border border-sky-300/75 px-1.5 py-[1px] text-[6.5px] font-bold text-sky-100 leading-tight shadow-[1px_1px_0_#04081a]">
                Uncharted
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
            className="pointer-events-none absolute bg-[#2a1945] border border-fuchsia-400/70"
            style={{
              left: `${toPctX(CITADEL_PLATEAU_INNER.minX)}%`,
              width: `${toPctX(CITADEL_PLATEAU_INNER.maxX) - toPctX(CITADEL_PLATEAU_INNER.minX)}%`,
              top: `${toPctY(CITADEL_PLATEAU_INNER.minZ)}%`,
              height: `${toPctY(CITADEL_PLATEAU_INNER.maxZ) - toPctY(CITADEL_PLATEAU_INNER.minZ)}%`,
            }}
          />
          {/* Grass Airship Landing Pad inside Dark Citadel Mountain Ring */}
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

          {/* Connecting Dirt & Stone Road Network */}
          {/* North-South Highway (Alderbrook -> Ashenwatch -> Volcanic Caldera) */}
          <div
            className="absolute bg-[#9c794c]"
            style={{
              left: `${toPctX(-3)}%`,
              width: `${toPctX(3) - toPctX(-3)}%`,
              top: `${toPctY(-248)}%`,
              height: `${toPctY(-23) - toPctY(-248)}%`,
            }}
          />
          {/* West-East Frontier Highway */}
          <div
            className="absolute bg-[#9c794c]"
            style={{
              left: `${toPctX(-174)}%`,
              width: `${toPctX(176) - toPctX(-174)}%`,
              top: `${toPctY(-2.5)}%`,
              height: `${toPctY(4.5) - toPctY(-2.5)}%`,
            }}
          />
          {/* Northern Cross-Frontier Trails */}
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

          {/* All 4 Settlements (Alderbrook + Briargate + Port Mire + Ashenwatch) */}
          {SETTLEMENTS.map((st) => {
            const isCapital = st.id === 'alderbrook';
            const discovered = isCapital || discoveredTowns.includes(st.id);
            const clickable = canFastTravel && discovered;
            return (
              <button
                key={st.id}
                type="button"
                disabled={!clickable}
                onClick={() => onFastTravel(st.name, st.spawn[0], st.spawn[1])}
                title={
                  discovered
                    ? `Fast Travel to ${st.name} (${st.regionLabel})`
                    : `${st.name} — ${st.regionLabel} (Visit to unlock Fast Travel)`
                }
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 ${
                  clickable ? 'cursor-pointer group' : 'cursor-default'
                }`}
                style={{
                  left: `${toPctX(st.center[0])}%`,
                  top: `${toPctY(st.center[1])}%`,
                }}>
                <div
                  className={`rounded-[2px] border-2 flex items-center justify-center transition-transform ${
                    clickable ? 'group-hover:scale-115' : ''
                  } ${
                    isCapital
                      ? 'w-5 h-5 border-[#fde047] bg-[#2448b5] shadow-[0_0_8px_rgba(253,224,71,0.55)]'
                      : discovered
                        ? 'w-4.5 h-4.5 border-[#fde047] bg-[#1d3c99] shadow-[0_0_6px_rgba(253,224,71,0.45),2px_2px_0_#070b1f]'
                        : 'w-3.5 h-3.5 border-slate-400/70 bg-slate-700/80 opacity-75'
                  }`}>
                  <span className="text-[7px] font-bold text-[#fde047] leading-none">
                    {isCapital ? '★' : 'T'}
                  </span>
                </div>
                <span
                  className={`mt-1 whitespace-nowrap rounded-full px-2 py-[1px] text-[7px] font-bold border leading-tight shadow-[1px_1px_0_#04081a] ${
                    discovered
                      ? 'bg-[#071547]/95 border-[#fde047]/90 text-[#fde047] group-hover:bg-[#2448b5]'
                      : 'bg-[#071547]/95 border-sky-200/65 text-[#dce8ff]'
                  }`}>
                  {st.name}
                  {!discovered ? ' ?' : ''}
                </span>
              </button>
            );
          })}

          {/* Field Campfires */}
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
                  onFastTravel(c.name, c.position[0], c.position[2] + 3.2)
                }
                title={
                  discovered
                    ? `Fast Travel to ${c.name}`
                    : `${c.name} (Walk near to unlock)`
                }
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center ${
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
                      ? 'bg-slate-700/70 border-slate-500/70 opacity-65'
                      : used
                        ? 'bg-stone-500 border-[#fde047]'
                        : 'bg-orange-400 border-white shadow-[1px_1px_0_#0b0d1a]'
                  }`}
                />
              </button>
            );
          })}

          {/* Overworld Treasure Chests (Hide chests on unvisited/unhinted islands & hidden Skycrest) */}
          {chests.map((ch) => {
            if (ch.id === 'chest_frostpeak' && !frostpeakRevealed) return null;
            if (ch.id === 'chest_atoll' && !atollRevealed) return null;
            if (ch.id === 'chest_skycrest' && !skycrestRevealed) return null;
            const opened = openedChests.includes(ch.id);
            return (
              <div
                key={ch.id}
                title={ch.name}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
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

          {/* Hidden Shrines (Frostpeak, Sunken Atoll, Skycrest — masked behind '?' until discovered/hinted) */}
          {hiddenShrines.map((hs) => {
            if (hs.id === 'hidden_shrine_frostpeak' && !frostpeakRevealed) {
              return null;
            }
            if (hs.id === 'hidden_shrine_atoll' && !atollRevealed) {
              return null;
            }
            const isSkycrest = hs.id === 'hidden_shrine_skycrest';
            if (isSkycrest && !skycrestRevealed) {
              return (
                <div
                  key={hs.id}
                  title="Uncharted Mountain Glade — Ask Ashenwatch scholars or explore by Airship"
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10"
                  style={{
                    left: `${toPctX(hs.position[0])}%`,
                    top: `${toPctY(hs.position[2])}%`,
                  }}>
                  <div className="w-3.5 h-3.5 rounded-[2px] bg-[#071547]/95 border border-sky-200/85 text-[8px] font-bold text-[#fde047] flex items-center justify-center shadow-[1px_1px_0_#04081a]">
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
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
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
                  <span className="absolute bottom-full mb-1.5 whitespace-nowrap rounded-full bg-[#071547]/95 border border-amber-200/85 px-1.5 py-[1px] text-[6.5px] font-bold text-[#fde047] leading-tight shadow-[1px_1px_0_#04081a]">
                    Skycrest
                  </span>
                )}
              </div>
            );
          })}

          {/* 5 Glowing Lore Monoliths (Island monoliths stay hidden until their island is revealed) */}
          {monoliths.map((m) => {
            if (m.id === 'monolith_4' && !frostpeakRevealed) return null;
            if (m.id === 'monolith_5' && !atollRevealed) return null;
            const read = inspectedMonoliths.includes(m.id);
            return (
              <div
                key={m.id}
                title={`${m.name} (${read ? 'Read' : 'Lore Monolith'})`}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10"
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

          {/* Active Rare Quest Hunt Marker (Glacial Stalker on Frostpeak Isle) */}
          {questMonster && (sideQuests.quest_frost_stalker ?? 0) === 1 && (
            <div
              title="Rare Quest Hunt: Glacial Stalker"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-15"
              style={{
                left: `${toPctX(questMonster.position[0])}%`,
                top: `${toPctY(questMonster.position[2])}%`,
              }}>
              <div className="w-3.5 h-3.5 bg-amber-500 border-2 border-white text-[#070b1f] text-[8px] font-bold flex items-center justify-center animate-bounce">
                !
              </div>
            </div>
          )}

          {/* 2 Optional Secret Endgame Bosses (Hidden behind '?' until island/boss is discovered or hinted) */}
          {secretBosses.map((sb) => {
            const isFrost = sb.secretBossId === 'secret_boss_frost';
            const islandShown = isFrost ? frostpeakRevealed : atollRevealed;
            if (!islandShown) return null;
            const bossKnown = isFrost ? frostBossRevealed : atollBossRevealed;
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
                  <div className="w-3.5 h-3.5 rounded-[2px] bg-[#071547]/95 border border-[#fde047]/85 text-[#fde047] text-[8px] font-bold flex items-center justify-center shadow-[1px_1px_0_#04081a]">
                    ?
                  </div>
                )}
              </div>
            );
          })}

          {/* Boss Shrines + Dark Citadel (Non-colliding dark-blue location pills positioned clear of icons & borders) */}
          {shrines.map((s) => {
            const cleared = defeatedBosses.includes(s.bossRegion ?? 0);
            const isCitadel = s.bossRegion === 4;
            const locked = isCitadel && !citadelGate.unlocked;
            // Place Mossback, Sunken Crypt & Dark Citadel pills ABOVE their icon; Volcanic Caldera BELOW (clear of Citadel ring)
            const labelAbove = s.bossRegion !== 3;
            return (
              <div
                key={s.id}
                title={
                  isCitadel
                    ? citadelGate.summaryText
                    : `${s.name}${cleared ? ' (Cleared)' : ''}`
                }
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-14"
                style={{
                  left: `${toPctX(s.position[0])}%`,
                  top: `${toPctY(s.position[2])}%`,
                }}>
                <div
                  className={`w-3.5 h-3.5 rounded-none border-2 flex items-center justify-center text-[7px] font-bold ${
                    cleared
                      ? 'bg-emerald-500 border-white text-slate-950'
                      : locked
                        ? 'bg-[#1a2859] border-fuchsia-300 text-fuchsia-100'
                        : isCitadel
                          ? 'bg-fuchsia-600 border-[#fde047] text-white shadow-[0_0_8px_#e879f9]'
                          : 'bg-red-600 border-[#fde047] text-white shadow-[1px_1px_0_#0b0d1a]'
                  }`}>
                  {isCitadel ? '★' : s.bossRegion}
                </div>
                <span
                  className={`absolute whitespace-nowrap rounded-full bg-[#071547]/95 border px-2 py-[1px] text-[6.5px] font-bold leading-tight shadow-[1px_1px_0_#04081a] ${
                    labelAbove ? 'bottom-full mb-1' : 'top-full mt-1'
                  } ${
                    cleared
                      ? 'border-emerald-300/85 text-emerald-200'
                      : isCitadel
                        ? 'border-fuchsia-300/85 text-fuchsia-100'
                        : 'border-sky-200/80 text-white'
                  }`}>
                  {s.name}
                  {locked ? ' · Airship' : ''}
                </span>
              </div>
            );
          })}

          {/* Parked Sailing Ship Pixel Icon */}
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

          {/* Parked Airship Pixel Icon */}
          {airshipUnlocked && activeVehicle !== 'airship' && (
            <div
              title="Parked Guild Airship"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-15 flex flex-col items-center"
              style={{
                left: `${toPctX(airshipPos[0])}%`,
                top: `${toPctY(airshipPos[1])}%`,
              }}>
              <div className="p-0.5 bg-[#0b1b59]/95 border border-[#fde047] shadow-[1px_1px_0_#070b1f]">
                <PixelAirshipIcon size={13} />
              </div>
            </div>
          )}

          {/* Live Player Pixel Marker (shows active Ship / Airship icon when aboard!) */}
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

        {/* Compact Tabletop RPG Final Boss Gate Status Strip (Shows both required checks clearly!) */}
        <div
          className={`[@media(max-height:450px)]:hidden pixel-subpanel px-2 py-1.5 text-[10px] leading-snug flex flex-col gap-1 ${
            citadelGate.unlocked
              ? 'border-emerald-300/80 bg-emerald-950/45'
              : 'border-[#fde047]/70'
          }`}>
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={`font-pixel-title text-[8.5px] ${
                citadelGate.unlocked ? 'text-emerald-300' : 'text-[#fde047]'
              }`}>
              {citadelGate.headline}
            </span>
            <span
              className={`rounded-[2px] border px-1.5 py-0 text-[8.5px] font-bold uppercase leading-tight ${
                citadelGate.unlocked
                  ? 'bg-emerald-900 border-emerald-300 text-emerald-100'
                  : 'bg-[#3b1224] border-amber-300 text-[#fde047]'
              }`}>
              {citadelGate.unlocked ? 'OPEN' : 'SEALED'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {citadelGate.requirements.map((req) => (
              <div
                key={`map-req-${req.id}`}
                className={`rounded-[3px] px-1.5 py-0.5 border flex items-center justify-between gap-1.5 ${
                  req.met
                    ? 'bg-emerald-950/75 border-emerald-400/70 text-emerald-200'
                    : 'bg-[#2a1228]/85 border-amber-300/75 text-white'
                }`}>
                <span className="truncate font-bold">
                  {req.met ? '✓' : '✗'} {req.label}
                </span>
                <span
                  className={`text-[8.5px] font-bold shrink-0 ${
                    req.met ? 'text-emerald-300' : 'text-[#fde047]'
                  }`}>
                  {req.statusTag}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Sleek Fast Travel Town & Campfire Strip (High-contrast locked/unvisited buttons) */}
        {canFastTravel && (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[9px] font-bold text-[#fde047] uppercase mr-0.5">
                Towns:
              </span>
              {SETTLEMENTS.map((st) => {
                const unlocked =
                  st.id === 'alderbrook' || discoveredTowns.includes(st.id);
                return (
                  <button
                    key={`ft-town-${st.id}`}
                    type="button"
                    disabled={!unlocked}
                    title={
                      unlocked
                        ? `Fast Travel to ${st.name}`
                        : `Visit ${st.name} on foot first to unlock Fast Travel`
                    }
                    onClick={() =>
                      onFastTravel(st.name, st.spawn[0], st.spawn[1])
                    }
                    className={`px-2 py-0.5 text-[10px] ${
                      unlocked
                        ? 'pixel-btn-primary text-[#fde047]'
                        : 'pixel-btn-secondary'
                    }`}>
                    {st.name}
                    {!unlocked ? ' (Visit)' : ''}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[9px] font-bold text-[#fde047] uppercase mr-0.5">
                Camps:
              </span>
              {campfires.map((c) => {
                const discovered = discoveredCampfires.includes(c.id);
                return (
                  <button
                    key={`ft-${c.id}`}
                    type="button"
                    disabled={!discovered}
                    title={
                      discovered
                        ? `Fast Travel to ${c.name}`
                        : `Discover ${c.name} in the wilds to unlock Fast Travel`
                    }
                    onClick={() =>
                      onFastTravel(c.name, c.position[0], c.position[2] + 3.2)
                    }
                    className={`px-2 py-0.5 text-[10px] ${
                      discovered
                        ? 'pixel-btn-primary text-[#fde047]'
                        : 'pixel-btn-secondary'
                    }`}>
                    {c.name.replace(' Campfire', '')}
                    {!discovered ? ' (Locked)' : ''}
                  </button>
                );
              })}
              {shipUnlocked &&
                activeVehicle === 'none' &&
                Math.hypot(shipPos[0] - 120, shipPos[1] - 25.5) > 25 && (
                  <button
                    type="button"
                    onClick={onRecallShip}
                    className="pixel-btn-primary px-2 py-0.5 text-[10px] flex items-center gap-1">
                    <PixelShipIcon size={10} />
                    <span>Recall Ship</span>
                  </button>
                )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-blue-100">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-sky-300 border border-white inline-block" />
              You
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#1d3c99] border border-white inline-block" />
              Town
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-red-600 border border-[#fde047] inline-block" />
              Boss
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-2.5 bg-sky-400 border border-white inline-block" />
              Lore
            </span>
            {anyUnchartedMarkerVisible && (
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#071547] border border-sky-200 inline-block text-[7px] text-[#fde047] font-bold text-center leading-[8px]">
                  ?
                </span>
                Uncharted
              </span>
            )}
            {anySecretBossRevealed && (
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#7f1d1d] border border-[#fde047] inline-block text-[6px] text-[#fde047] text-center leading-[8px]">
                  ☠
                </span>
                Secret
              </span>
            )}
            {shipUnlocked && (
              <span className="flex items-center gap-0.5">
                <PixelShipIcon size={11} />
                Ship
              </span>
            )}
            {airshipUnlocked && (
              <span className="flex items-center gap-0.5">
                <PixelAirshipIcon size={11} />
                Airship
              </span>
            )}
          </div>

          <button
            type="button"
            autoFocus
            onClick={() => {
              gameAudio.playMenuNav();
              onClose();
            }}
            className={`group shrink-0 min-h-[34px] px-3.5 text-xs flex items-center gap-1.5 ${THEME.ctaPrimary}`}>
            <PixelHandCursor size={13} />
            <span>{showTouchControls ? 'Close' : 'Close [Esc]'}</span>
          </button>
        </div>
      </div>
    </MenuOverlay>
  );
}
