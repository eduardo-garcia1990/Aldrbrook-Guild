// tslint:disable
/* eslint-disable */
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {
  CapsuleCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  BattleArena3D,
  computeUltimateDimFactor,
  getBattleHeroSlot,
} from './BattleArena3D';
import {
  COMBO_SETUP_META,
  getConfig,
  ROAMING_OVERWORLD_ELITES,
  SETTLEMENTS,
  TOWN_AND_WORLD_INTERACTABLES,
} from './constants';
import {DungeonEnvironment} from './DungeonEnvironment';
import {
  DUNGEONS,
  getBossSealProgress,
  getDungeonMiniBossPos,
  getDungeonRoomAt,
  getSafeDungeonSpawn,
  isDungeonTileSafe,
  isDungeonTileWalkable,
  isWithinDungeonBounds,
  type DungeonRoomDef,
} from './dungeons';
import {HeroVisual} from './HeroVisual';
import {InputSnapshot, useInput} from './input';
import {
  ElementPixelIcon,
  getVehiclePixelSprites,
  type HeroSpriteFacing,
  PixelShieldIcon,
} from './pixelSprites';
import {approach, shapeStick, type TouchState} from './TouchControls';
import type {
  BattleState,
  DungeonGateFocusEvent,
  DungeonHazardSpec,
  DungeonId,
  FootstepSurface,
  HeroMember,
  InteractableDef,
  PlayerMapPos,
  RoamingEliteDef,
  RpgMode,
  SceneSpawn,
  SecretBossId,
  SideQuestId,
  SkillDef,
  TeleportRequest,
  VehicleId,
  WorldRegionId,
} from './types';
import {disposeAllBattleBackdrops} from './battleBackdrops';
import {
  disposeTransientObjectTree,
  ENCOUNTER_GRACE_SEC,
  enforceNearestFilterOnScene,
  evaluateDungeonHazardState,
  getEnemyActiveSetupTags,
  getPatrolWaypointPos,
  getSkillShieldBreakPreview,
  hasLivingAbyssalCrystals,
  isBodyAlive,
  toVec3,
  type DangerResetRequest,
} from './utils';
import {GameState, usePageVisibility} from './utils/helper';
import {WorldEnvironment} from './WorldEnvironment';
import {
  BATTLE_ARENA_X,
  canAirshipLand,
  canSailAt,
  canWalkInDungeonWithRadius,
  canWalkOnFootWithRadius,
  clampFollowerToWalkableTerrain,
  findDockBeachPoint,
  findNearestDryPoint,
  findNearestSafeDungeonPoint,
  getOverworldRegion,
  getTerrainKind,
  getWalkSurfaceY,
  isOnBridgeDeck,
  isOnPirateCovePier,
  isOnPortMirePier,
  resolveDungeonWallPillarSlide,
  resolveOnFootWaterSlide,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  type DungeonCollisionContext,
} from './worldTerrain';

declare interface PlaygroundWindow extends Window {
  __PLAYGROUND_RENDER_ON_CAPTURE__?: boolean;
  __PLAYGROUND_WRAP_WEBGL_RENDERER__?: unknown;
}

// Pre-allocated scratch vectors (zero per-frame GC)
const moveDir = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLookAt = new THREE.Vector3();
const sunFocus = new THREE.Vector3();
const sunForward = new THREE.Vector3();

const PLAYER_SPAWN_POS: [number, number, number] = [0, 0, 9.5];
const CAMERA_LERP_RATE = 5.5;
const SUN_FOCUS_DISTANCE = 9;
const SUN_SHADOW_EXTENT = 30;
const BREADCRUMB_SIZE = 180;
const BREADCRUMB_STEP = 0.12;
const FOLLOWER_SPACING = [1.15, 2.3, 3.45] as const;
const tempColorTarget = new THREE.Color();
const tempVecTarget = new THREE.Vector3();
const tempTrailSample = {x: 0, y: 0, z: 0, rotY: 0};
const tempClampedFollower = {x: 0, z: 0};
const tempMiniBossPos = {x: 0, z: 0, vx: 0, vz: 0};
const DUST_COUNT = 22;
const dustDummy = new THREE.Object3D();

interface TrailPoint {
  x: number;
  y: number;
  z: number;
  rotY: number;
  dist: number;
}

interface DustPuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface GameProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  showTouchControls: boolean;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  assistOnRef: MutableRefObject<boolean>;
  sprintToggleRef: MutableRefObject<boolean>;
  mode: RpgMode;
  region: WorldRegionId;
  activeDungeon: DungeonId | null;
  unlockedDungeonDoors: string[];
  activatedDungeonSwitches: string[];
  solvedDungeonVaults: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  defeatedMiniBosses: string[];
  party: HeroMember[];
  battle: BattleState | null;
  battleSpeed: 1 | 2;
  highlightedBattleEnemyIdx: number | null;
  previewSkill?: SkillDef | null;
  highContrastWeakness?: boolean;
  onFootstep?: (surface: FootstepSurface, sprinting: boolean) => void;
  defeatedBosses: number[];
  bossRushUnlocked?: boolean;
  bossRushCleared?: boolean;
  canPromote: boolean;
  openedChests: string[];
  usedCampfires: string[];
  claimedShrines: string[];
  sideQuests: Record<SideQuestId, number>;
  inspectedMonoliths: string[];
  defeatedSecretBosses: SecretBossId[];
  discoveredCampfires: string[];
  discoveredTowns: string[];
  shipUnlocked: boolean;
  airshipUnlocked: boolean;
  activeVehicle: VehicleId;
  shipPos: [number, number];
  airshipPos: [number, number];
  playerPosRef: MutableRefObject<PlayerMapPos>;
  nearbyInteractable: InteractableDef | null;
  onNearbyChange: (def: InteractableDef | null) => void;
  onRegionChange: (region: WorldRegionId) => void;
  onDungeonRoomChange: (room: DungeonRoomDef | null) => void;
  onDangerChange: (pct: number) => void;
  onInteract: (def: InteractableDef) => void;
  onBoardVehicle: (v: 'ship' | 'airship') => void;
  onVehicleAction: () => void;
  onVehicleStatusChange: (st: {canDockBeach: boolean; canLandGrass: boolean}) => void;
  onStepDungeonSwitch: (dungeonId: DungeonId, switchId: string) => void;
  onDungeonHazardHit: (dungeonId: DungeonId, hazard: DungeonHazardSpec) => void;
  onDiscoverCampfire: (id: string) => void;
  onDiscoverTown: (id: string) => void;
  onTriggerEncounter: (
    regionNum: 1 | 2 | 3,
    dungeonId?: DungeonId,
    biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  ) => void;
  onEngageRoamingElite?: (elite: RoamingEliteDef) => void;
  onSelectBattleEnemy: (enemyIdx: number) => void;
  onHoverBattleEnemy: (enemyIdx: number | null) => void;
  sceneSpawn: SceneSpawn;
  teleportRequest: TeleportRequest;
  dangerResetRequest: DangerResetRequest;
  dungeonGateFocus: DungeonGateFocusEvent | null;
  puzzleResetPulse: {dungeonId: DungeonId; timestamp: number} | null;
}

function isSafeRegion(r: WorldRegionId): boolean {
  return (
    r === 'town' ||
    r === 'briargate' ||
    r === 'port_mire' ||
    r === 'ashenwatch' ||
    r === 'pirate_cove' ||
    r === 'citadel' ||
    r === 'skypass_shrine'
  );
}

interface PartyExplorerRigProps {
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  assistOnRef: MutableRefObject<boolean>;
  sprintToggleRef: MutableRefObject<boolean>;
  playerPosRef: MutableRefObject<PlayerMapPos>;
  enabled: boolean;
  isStartScreen: boolean;
  mode: RpgMode;
  activeDungeon: DungeonId | null;
  unlockedDungeonDoors: string[];
  activatedDungeonSwitches: string[];
  solvedDungeonVaults: string[];
  openedSecretWalls: string[];
  defeatedMiniBosses: string[];
  party: HeroMember[];
  battle: BattleState | null;
  defeatedBosses: number[];
  bossRushUnlocked?: boolean;
  sideQuests: Record<SideQuestId, number>;
  discoveredCampfires: string[];
  discoveredTowns: string[];
  shipUnlocked: boolean;
  airshipUnlocked: boolean;
  activeVehicle: VehicleId;
  shipPos: [number, number];
  airshipPos: [number, number];
  onNearbyChange: (def: InteractableDef | null) => void;
  onRegionChange: (region: WorldRegionId) => void;
  onDungeonRoomChange: (room: DungeonRoomDef | null) => void;
  onDangerChange: (pct: number) => void;
  onInteract: (def: InteractableDef) => void;
  onVehicleAction: () => void;
  onVehicleStatusChange: (st: {canDockBeach: boolean; canLandGrass: boolean}) => void;
  onStepDungeonSwitch: (dungeonId: DungeonId, switchId: string) => void;
  onDungeonHazardHit: (dungeonId: DungeonId, hazard: DungeonHazardSpec) => void;
  onDiscoverCampfire: (id: string) => void;
  onDiscoverTown: (id: string) => void;
  onTriggerEncounter: (
    regionNum: 1 | 2 | 3,
    dungeonId?: DungeonId,
    biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  ) => void;
  onEngageRoamingElite?: (elite: RoamingEliteDef) => void;
  onFootstep?: (surface: FootstepSurface, sprinting: boolean) => void;
  sceneSpawn: SceneSpawn;
  teleportRequest: TeleportRequest;
  dangerResetRequest: DangerResetRequest;
  dungeonGateFocus: DungeonGateFocusEvent | null;
}

const PartyExplorerRig = React.memo(function PartyExplorerRig({
  inputRef,
  touchRef,
  assistOnRef,
  sprintToggleRef,
  playerPosRef,
  enabled,
  isStartScreen,
  mode,
  activeDungeon,
  unlockedDungeonDoors,
  activatedDungeonSwitches,
  solvedDungeonVaults,
  openedSecretWalls,
  defeatedMiniBosses,
  party,
  battle,
  defeatedBosses,
  bossRushUnlocked = false,
  sideQuests,
  discoveredCampfires,
  discoveredTowns,
  shipUnlocked,
  airshipUnlocked,
  activeVehicle,
  shipPos,
  airshipPos,
  onNearbyChange,
  onRegionChange,
  onDungeonRoomChange,
  onDangerChange,
  onInteract,
  onVehicleAction,
  onVehicleStatusChange,
  onStepDungeonSwitch,
  onDungeonHazardHit,
  onDiscoverCampfire,
  onDiscoverTown,
  onTriggerEncounter,
  onEngageRoamingElite,
  onFootstep,
  sceneSpawn,
  teleportRequest,
  dangerResetRequest,
  dungeonGateFocus,
}: PartyExplorerRigProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const leaderGroupRef = useRef<THREE.Group>(null);
  const followerRefs = useRef<Array<THREE.Group | null>>([null, null, null]);
  const activeVehicleGroupRef = useRef<THREE.Group>(null);
  const activeVehicleMeshRef = useRef<THREE.Mesh>(null);
  const activeVehicleMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const airshipLandRingRef = useRef<THREE.Mesh>(null);
  const vehicleSprites = useRef(getVehiclePixelSprites());
  const {camera, size} = useThree();

  // Authoritative scene-matched initial spawn: reads immutable `sceneSpawn` React state
  // (immune to overworld/dungeon `useFrame` race conditions on `playerPosRef`) and validates
  // every dungeon spawn against the dungeon's walkable 13x13 grid so the party can NEVER
  // spawn outside the dungeon in an empty void.
  const initialSpawn = useRef<[number, number, number]>(
    (() => {
      const expectedSceneKey = activeDungeon ?? 'overworld';
      const matchesScene = sceneSpawn.sceneKey === expectedSceneKey;
      const candX = matchesScene
        ? sceneSpawn.x
        : Number.isFinite(playerPosRef.current.x)
          ? playerPosRef.current.x
          : PLAYER_SPAWN_POS[0];
      const candZ = matchesScene
        ? sceneSpawn.z
        : Number.isFinite(playerPosRef.current.z)
          ? playerPosRef.current.z
          : PLAYER_SPAWN_POS[2];
      if (activeDungeon) {
        const [safeX, safeZ] = getSafeDungeonSpawn(
          DUNGEONS[activeDungeon],
          candX,
          candZ,
        );
        return [safeX, 0, safeZ];
      }
      return [
        Number.isFinite(candX) ? candX : PLAYER_SPAWN_POS[0],
        0,
        Number.isFinite(candZ) ? candZ : PLAYER_SPAWN_POS[2],
      ];
    })(),
  );

  const initialRotY = useRef<number>(
    sceneSpawn.sceneKey === (activeDungeon ?? 'overworld')
      ? sceneSpawn.rotY
      : (playerPosRef.current.rotY ?? 0),
  );

  const lastValidDungeonPosRef = useRef<[number, number]>([
    initialSpawn.current[0],
    initialSpawn.current[2],
  ]);

  const player = useRef({
    pos: new THREE.Vector3(
      initialSpawn.current[0],
      0,
      initialSpawn.current[2],
    ),
    rotY: initialRotY.current,
    vx: 0,
    vz: 0,
  });

  // Arc-length-parameterized valid breadcrumb polyline so trailing party companions
  // trace the leader's exact valid footsteps single-file across bridges & along riverbanks
  // without ever cutting corners into water!
  const trailRef = useRef<TrailPoint[]>(
    Array.from({length: BREADCRUMB_SIZE}, () => ({
      x: initialSpawn.current[0],
      y: 0,
      z: initialSpawn.current[2],
      rotY: playerPosRef.current.rotY ?? 0,
      dist: 0,
    })),
  );
  const trailHeadRef = useRef(0);
  const trailCountRef = useRef(1);
  const totalTrailDistRef = useRef(0);
  const followerDistRef = useRef<[number, number, number]>([0, 0, 0]);
  const lastTrailPosRef = useRef(
    new THREE.Vector3(initialSpawn.current[0], 0, initialSpawn.current[2]),
  );

  // Reset the follower breadcrumb queue and snap all 3 trailing heroes cleanly behind
  // the Party Leader on validated walkable ground (never clipping riverbanks or walls).
  const seedValidTrail = useCallback(
    (originX: number, originZ: number, rotY: number, dungeonId: DungeonId | null) => {
      const isDungeon = Boolean(dungeonId);
      const dDef = dungeonId ? DUNGEONS[dungeonId] : null;
      const [safeX, safeZ] = dDef
        ? getSafeDungeonSpawn(dDef, originX, originZ)
        : findNearestDryPoint(originX, originZ, 0.44);
      const safeY = isDungeon ? 0 : getWalkSurfaceY(safeX, safeZ);

      // Prefer directly behind the leader's current heading (+sin(rotY), +cos(rotY)),
      // then fall back to cardinal & diagonal directions that stay 100% on valid ground.
      const backX = Math.sin(rotY);
      const backZ = Math.cos(rotY);
      const diag = 0.7071;
      const dirs: Array<[number, number]> = [
        [backX, backZ],
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
        [diag, diag],
        [-diag, diag],
        [diag, -diag],
        [-diag, -diag],
      ];

      let chosenDx = 0;
      let chosenDz = 0;
      let bestReachSteps = 0;
      for (const [dx, dz] of dirs) {
        let validSteps = 0;
        for (let step = 1; step <= 32; step++) {
          const tx = safeX + dx * step * BREADCRUMB_STEP;
          const tz = safeZ + dz * step * BREADCRUMB_STEP;
          const ok = dDef
            ? isDungeonTileWalkable(dDef, tx, tz)
            : canWalkOnFootWithRadius(tx, tz, 0.44);
          if (!ok) break;
          validSteps = step;
        }
        if (validSteps > bestReachSteps) {
          bestReachSteps = validSteps;
          chosenDx = dx;
          chosenDz = dz;
          if (validSteps >= 32) break;
        }
      }

      const seedCount = 34; // ~4.08m of validated behind-leader breadcrumbs
      const maxValidDist = bestReachSteps * BREADCRUMB_STEP;
      const buf = trailRef.current;
      for (let i = 0; i < seedCount; i++) {
        const stepsBack = seedCount - 1 - i;
        const backDist = Math.min(maxValidDist, stepsBack * BREADCRUMB_STEP);
        let px = safeX + chosenDx * backDist;
        let pz = safeZ + chosenDz * backDist;
        if (!isDungeon) {
          clampFollowerToWalkableTerrain(
            px,
            pz,
            safeX,
            safeZ,
            tempClampedFollower,
            0.44,
          );
          px = tempClampedFollower.x;
          pz = tempClampedFollower.z;
        }
        const py = isDungeon ? 0 : getWalkSurfaceY(px, pz);
        buf[i] = {
          x: px,
          y: py,
          z: pz,
          rotY,
          dist: i * BREADCRUMB_STEP,
        };
      }
      trailHeadRef.current = seedCount - 1;
      trailCountRef.current = seedCount;
      totalTrailDistRef.current = (seedCount - 1) * BREADCRUMB_STEP;
      lastTrailPosRef.current.set(safeX, safeY, safeZ);

      for (let i = 0; i < 3; i++) {
        const d = Math.max(0, totalTrailDistRef.current - FOLLOWER_SPACING[i]);
        followerDistRef.current[i] = d;
        const fGrp = followerRefs.current[i];
        if (fGrp) {
          const back = Math.min(maxValidDist, FOLLOWER_SPACING[i]);
          let fx = safeX + chosenDx * back;
          let fz = safeZ + chosenDz * back;
          if (!isDungeon) {
            clampFollowerToWalkableTerrain(
              fx,
              fz,
              safeX,
              safeZ,
              tempClampedFollower,
              0.44,
            );
            fx = tempClampedFollower.x;
            fz = tempClampedFollower.z;
          }
          const fy = isDungeon ? 0 : getWalkSurfaceY(fx, fz);
          fGrp.position.set(fx, fy, fz);
          fGrp.rotation.y = rotY;
        }
      }
    },
    [],
  );

  // Initialize validated follower breadcrumbs & sync playerPosRef once on mount
  useEffect(() => {
    playerPosRef.current = {
      x: initialSpawn.current[0],
      z: initialSpawn.current[2],
      rotY: initialRotY.current,
    };
    seedValidTrail(
      initialSpawn.current[0],
      initialSpawn.current[2],
      initialRotY.current,
      activeDungeon,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nearbyIdRef = useRef<string | null>(null);
  const nearbyDefRef = useRef<InteractableDef | null>(null);
  const regionRef = useRef<WorldRegionId>(
    activeDungeon ??
      getOverworldRegion(initialSpawn.current[0], initialSpawn.current[2]),
  );
  const dungeonRoomIdRef = useRef<string | null>(null);
  const dungeonColCtxRef = useRef<DungeonCollisionContext>({
    dungeonId: activeDungeon ?? 'mossback_hollow',
    activatedSwitches: activatedDungeonSwitches,
    unlockedDoors: unlockedDungeonDoors,
    solvedVaults: solvedDungeonVaults,
    defeatedMiniBosses,
    openedSecretWalls,
  });
  dungeonColCtxRef.current.dungeonId = activeDungeon ?? 'mossback_hollow';
  dungeonColCtxRef.current.activatedSwitches = activatedDungeonSwitches;
  dungeonColCtxRef.current.unlockedDoors = unlockedDungeonDoors;
  dungeonColCtxRef.current.solvedVaults = solvedDungeonVaults;
  dungeonColCtxRef.current.defeatedMiniBosses = defeatedMiniBosses;
  dungeonColCtxRef.current.openedSecretWalls = openedSecretWalls;
  const overlappingSwitchesRef = useRef<Set<string>>(new Set());
  const hazardInvulnRef = useRef(0);

  // Report initial dungeon room immediately on mount / dungeon switch
  useEffect(() => {
    if (!activeDungeon) {
      if (dungeonRoomIdRef.current !== null) {
        dungeonRoomIdRef.current = null;
        onDungeonRoomChange(null);
      }
      return;
    }
    const rm = getDungeonRoomAt(
      DUNGEONS[activeDungeon],
      initialSpawn.current[0],
      initialSpawn.current[2],
    );
    dungeonRoomIdRef.current = rm.id;
    onDungeonRoomChange(rm);
  }, [activeDungeon, onDungeonRoomChange]);
  const lastVehicleStatusRef = useRef<{canDockBeach: boolean; canLandGrass: boolean}>({
    canDockBeach: false,
    canLandGrass: false,
  });

  // Snap camera immediately to loaded spawn location on mount so loading a save has zero pan jump
  useEffect(() => {
    const [sx, , sz] = initialSpawn.current;
    camera.position.set(
      sx + getConfig('cameraX'),
      getConfig('cameraY'),
      sz + getConfig('cameraZ'),
    );
    camera.lookAt(sx, 1.3, sz - 0.8);
  }, [camera]);
  const dangerRef = useRef(0);
  const lastReportedDangerRef = useRef(0);
  const wasConfirmRef = useRef(false);
  const encounterCooldownRef = useRef(1.5);
  const footstepTimerRef = useRef(0.14);
  const battleReturnSnapRef = useRef(false);
  const onFootstepRef = useRef(onFootstep);
  onFootstepRef.current = onFootstep;
  const prevTeleportRef = useRef(teleportRequest.token);
  const prevDangerResetRef = useRef(dangerResetRequest.token);
  const prevModeRef = useRef<RpgMode>(mode);
  const partyOrderKey = party.map((h) => h.id).join('|');
  const prevPartyOrderRef = useRef<string>(partyOrderKey);
  const discoveredRef = useRef<Set<string>>(new Set(discoveredCampfires));
  const discoveredTownsRef = useRef<Set<string>>(new Set(discoveredTowns));

  useEffect(() => {
    discoveredRef.current = new Set(discoveredCampfires);
  }, [discoveredCampfires]);

  useEffect(() => {
    discoveredTownsRef.current = new Set(discoveredTowns);
  }, [discoveredTowns]);

  const [moving, setMoving] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);
  const [facingDir, setFacingDir] = useState<HeroSpriteFacing>('down');

  // Pre-allocated pixel-art sprint dust puff pool (zero per-frame GC)
  const dustMeshRef = useRef<THREE.InstancedMesh>(null);
  const dustCursorRef = useRef(0);
  const dustTimerRef = useRef(0);
  const dustPoolRef = useRef<DustPuff[]>(
    Array.from({length: DUST_COUNT}, () => ({
      x: 0,
      y: -20,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.4,
    })),
  );

  // Fast Travel / Teleport / Vehicle Board & Disembark sync
  useEffect(() => {
    if (teleportRequest.token === prevTeleportRef.current) return;
    prevTeleportRef.current = teleportRequest.token;
    const rawDestX = teleportRequest.x;
    const rawDestZ = teleportRequest.z;
    const [destX, destZ] = activeDungeon
      ? getSafeDungeonSpawn(DUNGEONS[activeDungeon], rawDestX, rawDestZ)
      : activeVehicle === 'none'
        ? findNearestDryPoint(rawDestX, rawDestZ, 0.42)
        : [rawDestX, rawDestZ];
    const body = bodyRef.current;
    if (body && isBodyAlive(body)) {
      body.setTranslation(
        {x: destX, y: activeVehicle === 'airship' ? 22 : 0.1, z: destZ},
        true,
      );
      body.setLinvel({x: 0, y: 0, z: 0}, true);
    }
    if (activeDungeon) {
      lastValidDungeonPosRef.current = [destX, destZ];
    }
    player.current.pos.set(destX, 0, destZ);
    player.current.rotY = 0;
    player.current.vx = 0;
    player.current.vz = 0;
    playerPosRef.current = {x: destX, z: destZ, rotY: 0};
    encounterCooldownRef.current = Math.max(
      encounterCooldownRef.current,
      ENCOUNTER_GRACE_SEC.fastTravel,
    );
    dangerRef.current = 0;
    lastReportedDangerRef.current = 0;
    onDangerChange(0);
    seedValidTrail(destX, destZ, 0, activeDungeon);
  }, [
    teleportRequest,
    activeVehicle,
    activeDungeon,
    onDangerChange,
    playerPosRef,
    seedValidTrail,
  ]);

  // Explicit Danger Meter Grace Period reset (Battle Win/Flee, Field Campfire Rest, Inn, Fast Travel)
  useEffect(() => {
    if (dangerResetRequest.token === prevDangerResetRef.current) return;
    prevDangerResetRef.current = dangerResetRequest.token;
    dangerRef.current = 0;
    lastReportedDangerRef.current = 0;
    encounterCooldownRef.current = Math.max(
      encounterCooldownRef.current,
      dangerResetRequest.graceSec,
    );
    onDangerChange(0);
  }, [dangerResetRequest, onDangerChange]);

  // Clear residual momentum whenever switching between Overworld & Indoor Dungeons
  useEffect(() => {
    player.current.vx = 0;
    player.current.vz = 0;
    nearbyIdRef.current = null;
    nearbyDefRef.current = null;
    overlappingSwitchesRef.current.clear();
    hazardInvulnRef.current = 0.6;
    onNearbyChange(null);
  }, [activeDungeon, onNearbyChange]);

  // Keep vehicle proximity / landing indicators clean on vehicle mode switch
  useEffect(() => {
    nearbyIdRef.current = null;
    nearbyDefRef.current = null;
    onNearbyChange(null);
    if (activeVehicle === 'airship') {
      dangerRef.current = 0;
      lastReportedDangerRef.current = 0;
      onDangerChange(0);
    }
  }, [activeVehicle, onNearbyChange, onDangerChange]);

  // Reset follower breadcrumb queue & snap all 3 trailing heroes cleanly behind the Party Leader
  // whenever switching the Party Leader or reordering formation in Stats & Gear
  useEffect(() => {
    if (partyOrderKey === prevPartyOrderRef.current) return;
    prevPartyOrderRef.current = partyOrderKey;
    if (activeVehicle === 'none' || Boolean(activeDungeon)) {
      seedValidTrail(
        player.current.pos.x,
        player.current.pos.z,
        player.current.rotY,
        activeDungeon,
      );
    }
  }, [partyOrderKey, activeVehicle, activeDungeon, seedValidTrail]);

  // Immediately kill residual momentum, sprint visuals & pending taps whenever paused or leaving EXPLORE,
  // and reset/snap all 3 trailing heroes cleanly behind the Party Leader when exiting buildings, shrines, or battles!
  useEffect(() => {
    const prevMode = prevModeRef.current;
    if (!enabled || mode !== 'EXPLORE') {
      player.current.vx = 0;
      player.current.vz = 0;
      wasConfirmRef.current = true;
      if (touchRef.current.taps.interact) {
        touchRef.current.taps.interact = 0;
      }
      const body = bodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }
      setMoving(false);
      setSprinting(false);
    }
    if (prevMode !== 'EXPLORE' && mode === 'EXPLORE') {
      if (prevMode === 'BATTLE') {
        encounterCooldownRef.current = Math.max(
          encounterCooldownRef.current,
          ENCOUNTER_GRACE_SEC.battleWin,
        );
        dangerRef.current = 0;
        lastReportedDangerRef.current = 0;
        onDangerChange(0);
        // Flag immediate directional camera snap behind the party leader on Battle return
        battleReturnSnapRef.current = true;
      }
      // Snap all 3 trailing heroes cleanly behind leader after exiting Inn, Shops, Guild Hall, Shrines, Dialogue, or Battle
      if (activeVehicle === 'none' || Boolean(activeDungeon)) {
        seedValidTrail(
          player.current.pos.x,
          player.current.pos.z,
          player.current.rotY,
          activeDungeon,
        );
      }
    }
    prevModeRef.current = mode;
  }, [
    enabled,
    mode,
    activeVehicle,
    activeDungeon,
    touchRef,
    onDangerChange,
    seedValidTrail,
  ]);

  // Responsive portrait FOV adjustment
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const baseFov = getConfig('fov');
      camera.fov =
        aspect < 1
          ? Math.min(80, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45))
          : baseFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useFrame(({clock}, delta) => {
    const dt = Math.min(delta, 0.1);
    const aspect = size.width / Math.max(1, size.height);
    const pullback =
      aspect < 1 ? Math.min(1.55, 1 / Math.sqrt(Math.max(aspect, 0.45))) : 1;

    // 0. START SCREEN CAMERA: Slow-panning sunlit live diorama sweep across Alderbrook Town
    if (isStartScreen) {
      const t = clock.getElapsedTime();
      const panAngle = t * 0.13;
      camDesired.set(
        Math.sin(panAngle) * 14.5,
        (11.4 + Math.sin(t * 0.21) * 1.1) * pullback,
        (16.8 + Math.cos(panAngle) * 4.8) * pullback,
      );
      camera.position.lerp(camDesired, Math.min(1, 2.2 * dt));
      camLookAt.set(Math.sin(panAngle) * 3.4, 1.7, -1.2);
      camera.lookAt(camLookAt);
      return;
    }

    // 1. PARTY CREATION CAMERA: Showcase all 4 heroes in Alderbrook plaza
    if (mode === 'PARTY_CREATE') {
      camDesired.set(0, 3.0 * pullback, (PLAYER_SPAWN_POS[2] + 6.0) * pullback);
      camera.position.lerp(camDesired, Math.min(1, 5 * dt));
      camLookAt.set(0, 1.35, PLAYER_SPAWN_POS[2]);
      camera.lookAt(camLookAt);
      return;
    }

    // 2. BATTLE CAMERA: Elevated heroic diorama framing so staggered front/back hero & enemy rows
    // separate cleanly in both portrait mobile and desktop/landscape viewports + Level-4 Dynamic Zoom!
    if (mode === 'BATTLE') {
      const bossFrameBoost = battle?.isBoss ? 1.14 : 1.0;
      const isPortrait = aspect < 1;
      // ~16-18 deg pitch lifts back rows clearly above front rows while keeping full parallax vista
      // and framing all 4 heroes & 1-3 enemies cleanly between Top Turn Order and Bottom Battle Dock.
      const baseCamY = isPortrait
        ? (battle?.isBoss ? 7.35 : 6.6) * bossFrameBoost
        : (battle?.isBoss ? 5.65 : 5.0) * bossFrameBoost;
      const baseCamZ = isPortrait
        ? (aspect < 0.6 ? 18.2 : 15.8) * bossFrameBoost
        : 12.6 * bossFrameBoost;
      const baseLookY = isPortrait
        ? battle?.isBoss
          ? 1.55
          : 0.95
        : battle?.isBoss
          ? 1.8
          : 1.3;
      const baseLookZ = isPortrait ? 0.35 : -0.3;

      let shakeX = 0;
      let shakeY = 0;
      let punchZ = 0;
      let zoomEnv = 0;
      let zoomCamX = BATTLE_ARENA_X;
      let zoomCamY = baseCamY;
      let zoomCamZ = baseCamZ;
      let zoomLookX = BATTLE_ARENA_X + (!isPortrait && battle?.isBoss ? 0.35 : 0);
      let zoomLookY = baseLookY;
      let zoomLookZ = baseLookZ;

      if (battle?.vfx) {
        const vfx = battle.vfx;
        const ageMs = performance.now() - vfx.timestamp;
        const hitStopMs = vfx.hitStopMs ?? 0;
        const isHeavy = vfx.impactTier === 'heavy';
        const cutInMs = vfx.isUltimate ? (vfx.cutInDurationMs ?? 0) : 0;

        // Dynamic camera zoom-in toward the casting hero during Level-4 Signature Cut-In (0.8s at 1x / 0.45s at 2x)
        if (cutInMs > 0 && vfx.actorSide === 'hero') {
          const zoomEndMs = cutInMs * 1.12;
          if (ageMs >= 0 && ageMs < zoomEndMs) {
            const rampIn = cutInMs * 0.22;
            const holdEnd = cutInMs * 0.68;
            if (ageMs < rampIn) {
              const u = ageMs / Math.max(1, rampIn);
              zoomEnv = 1 - Math.pow(1 - u, 3);
            } else if (ageMs <= holdEnd) {
              zoomEnv = 1;
            } else {
              const u = (ageMs - holdEnd) / Math.max(1, zoomEndMs - holdEnd);
              zoomEnv = 1 - u * u;
            }
            const slot = getBattleHeroSlot(vfx.actorIndex, isPortrait);
            const casterX = slot[0] + (isPortrait ? 0.9 : 1.45);
            const casterZ = slot[2];
            zoomCamX = casterX + (isPortrait ? 0.65 : 1.15);
            zoomCamY = isPortrait ? 2.85 : 2.55;
            zoomCamZ = casterZ + (isPortrait ? 8.6 : 6.4);
            zoomLookX = casterX + 0.55;
            zoomLookY = 1.68;
            zoomLookZ = casterZ;
          }
        }

        // Trigger brief hit-stop & screen shake on all attacks and ALL heavy hits (synced to cut-in impact beat!)
        const impactStartMs = cutInMs > 0 ? cutInMs * 0.48 : 0;
        const impactAgeMs = ageMs - impactStartMs;
        if (
          impactAgeMs >= 0 &&
          ((vfx.kind !== 'heal' && vfx.kind !== 'buff') || isHeavy)
        ) {
          if (hitStopMs > 0 && impactAgeMs < hitStopMs) {
            // Crisp freeze-frame micro-jolt & dramatic punch-in on Crits / Shield Breaks / Level-4 Ultimates
            shakeX = ((Math.floor(impactAgeMs / 16) % 2) * 2 - 1) * 0.22;
            shakeY = ((Math.floor(impactAgeMs / 24) % 2) * 2 - 1) * 0.09;
            punchZ = -0.62;
          } else {
            const postAge = Math.max(0, impactAgeMs - hitStopMs) / 1000;
            const dur = isHeavy ? 0.38 : 0.18;
            if (postAge < dur) {
              const decay = 1 - postAge / dur;
              // Crisp 2–3 frame initial micro-snap on every floating damage hit, punchier on Crits/Breaks/Ults
              const snapBoost = postAge < 0.05 ? 1.45 : 1.0;
              const amp = decay * decay * (isHeavy ? 0.56 : 0.24) * snapBoost;
              shakeX = Math.sin(postAge * (isHeavy ? 126 : 108)) * amp;
              shakeY = Math.cos(postAge * (isHeavy ? 142 : 120)) * amp * 0.68;
              if (isHeavy) punchZ = -0.48 * decay;
            }
          }
        }
      }

      const targetX = THREE.MathUtils.lerp(BATTLE_ARENA_X, zoomCamX, zoomEnv);
      const targetY = THREE.MathUtils.lerp(baseCamY, zoomCamY, zoomEnv);
      const targetZ = THREE.MathUtils.lerp(baseCamZ, zoomCamZ, zoomEnv);

      camDesired.set(
        targetX + shakeX,
        targetY + shakeY,
        targetZ + punchZ,
      );
      if (Math.abs(camera.position.x - BATTLE_ARENA_X) > 40) {
        camera.position.copy(camDesired);
      } else {
        const camLerpSpeed = shakeX !== 0 ? 22 : zoomEnv > 0.01 ? 13 : 8;
        camera.position.lerp(camDesired, Math.min(1, camLerpSpeed * dt));
      }
      camLookAt.set(
        THREE.MathUtils.lerp(
          BATTLE_ARENA_X + (!isPortrait && battle?.isBoss ? 0.35 : 0),
          zoomLookX,
          zoomEnv,
        ) +
          shakeX * 0.3,
        THREE.MathUtils.lerp(baseLookY, zoomLookY, zoomEnv) + shakeY * 0.25,
        THREE.MathUtils.lerp(baseLookZ, zoomLookZ, zoomEnv),
      );
      camera.lookAt(camLookAt);
      return;
    }

    // 3. EXPLORATION LOCOMOTION & COMPANION FOLLOW
    const body = bodyRef.current;
    const leaderGroup = leaderGroupRef.current;
    if (!body || !leaderGroup || !isBodyAlive(body)) return;

    const p = player.current;
    const actions = inputRef.current?.actions;
    const touch = touchRef.current;

    let rawX = 0;
    let rawZ = 0;
    if (enabled && mode === 'EXPLORE') {
      if (actions) {
        if (actions.left) rawX -= 1;
        if (actions.right) rawX += 1;
        if (actions.up) rawZ -= 1; // -Z is forward
        if (actions.down) rawZ += 1;
      }
      if (touch.stickActive) {
        const shaped = shapeStick(
          touch.stickX,
          touch.stickY,
          getConfig('touchDeadZone'),
          getConfig('touchSteerExpo'),
        );
        rawX += shaped.x;
        rawZ += shaped.y;
      }
    }

    moveDir.set(rawX, 0, rawZ);
    const lenSq = moveDir.lengthSq();
    if (lenSq > 1) moveDir.normalize();

    const isExploringActive = enabled && mode === 'EXPLORE';
    const wantsSprint =
      isExploringActive && (Boolean(actions?.sprint) || sprintToggleRef.current);
    const vehicleSpeedMult =
      activeVehicle === 'airship'
        ? wantsSprint
          ? 3.35
          : 2.65
        : activeVehicle === 'ship'
          ? wantsSprint
            ? 2.25
            : 1.85
          : wantsSprint
            ? 1.52
            : 1.0;
    const maxSpeed = getConfig('playerSpeed') * vehicleSpeedMult;
    const targetVx =
      isExploringActive && lenSq > 0.002 ? moveDir.x * maxSpeed : 0;
    const targetVz =
      isExploringActive && lenSq > 0.002 ? moveDir.z * maxSpeed : 0;
    const accelRate =
      lenSq > 0.002 ? getConfig('steerRate') : getConfig('steerReturnRate');

    if (isExploringActive) {
      p.vx = approach(p.vx, targetVx, accelRate, dt);
      p.vz = approach(p.vz, targetVz, accelRate, dt);
    } else {
      p.vx = 0;
      p.vz = 0;
    }

    const speedSq = p.vx * p.vx + p.vz * p.vz;
    const isMovingNow = enabled && mode === 'EXPLORE' && speedSq > 0.25;
    const isSprintingNow = isMovingNow && wantsSprint;

    // Subtle surface-aware retro footstep foley during on-foot exploration
    if (isMovingNow && activeVehicle === 'none' && onFootstepRef.current) {
      footstepTimerRef.current -= dt;
      if (footstepTimerRef.current <= 0) {
        footstepTimerRef.current = isSprintingNow ? 0.26 : 0.39;
        let surf: FootstepSurface = 'grass';
        if (activeDungeon) {
          surf = 'stone';
        } else if (
          isOnBridgeDeck(p.pos.x, p.pos.z) ||
          isOnPortMirePier(p.pos.x, p.pos.z) ||
          isOnPirateCovePier(p.pos.x, p.pos.z)
        ) {
          surf = 'wood';
        } else {
          const tk = getTerrainKind(p.pos.x, p.pos.z);
          if (tk === 'beach') {
            surf = 'sand';
          } else if (tk === 'town') {
            surf = 'stone';
          } else {
            surf = 'grass';
          }
        }
        onFootstepRef.current(surf, isSprintingNow);
      }
    } else if (!isMovingNow) {
      footstepTimerRef.current = 0.08;
    }

    if (lenSq > 0.002) {
      const targetRotY = Math.atan2(moveDir.x, moveDir.z) + Math.PI;
      const turn =
        THREE.MathUtils.euclideanModulo(
          targetRotY - p.rotY + Math.PI,
          Math.PI * 2,
        ) - Math.PI;
      const maxTurn = getConfig('playerTurnRate') * dt;
      p.rotY += THREE.MathUtils.clamp(turn, -maxTurn, maxTurn);
    }

    if (isMovingNow !== moving) setMoving(isMovingNow);
    if (isSprintingNow !== sprinting) setSprinting(isSprintingNow);
    if (moveDir.x < -0.15 && !facingLeft) setFacingLeft(true);
    else if (moveDir.x > 0.15 && facingLeft) setFacingLeft(false);
    if (lenSq > 0.04) {
      const absX = Math.abs(moveDir.x);
      const absZ = Math.abs(moveDir.z);
      const nextDir: HeroSpriteFacing =
        absX >= absZ * 0.85 ? 'side' : moveDir.z < 0 ? 'up' : 'down';
      if (nextDir !== facingDir) setFacingDir(nextDir);
    }

    let movedDist = 0;

    if (!activeDungeon && activeVehicle === 'airship') {
      // AIRSHIP: Free elevated flight across ALL water, mountains & walls!
      const prevX = p.pos.x;
      const prevZ = p.pos.z;
      const nx = THREE.MathUtils.clamp(
        prevX + (enabled && mode === 'EXPLORE' ? p.vx * dt : 0),
        WORLD_MIN_X + 12,
        WORLD_MAX_X - 12,
      );
      const nz = THREE.MathUtils.clamp(
        prevZ + (enabled && mode === 'EXPLORE' ? p.vz * dt : 0),
        WORLD_MIN_Z + 12,
        WORLD_MAX_Z - 12,
      );
      movedDist = Math.hypot(nx - prevX, nz - prevZ);
      p.pos.set(nx, 0, nz);
      body.setTranslation({x: nx, y: 22, z: nz}, true);
      body.setLinvel({x: 0, y: 0, z: 0}, true);
    } else if (!activeDungeon && activeVehicle === 'ship') {
      // SAILING SHIP: Smooth ocean navigation gliding cleanly along coastlines!
      const prevX = p.pos.x;
      const prevZ = p.pos.z;
      const stepX = enabled && mode === 'EXPLORE' ? p.vx * dt : 0;
      const stepZ = enabled && mode === 'EXPLORE' ? p.vz * dt : 0;
      let nx = prevX;
      let nz = prevZ;
      if (canSailAt(prevX + stepX, prevZ)) {
        nx = prevX + stepX;
      }
      if (canSailAt(nx, prevZ + stepZ)) {
        nz = prevZ + stepZ;
      }
      movedDist = Math.hypot(nx - prevX, nz - prevZ);
      p.pos.set(nx, 0, nz);
      body.setTranslation({x: nx, y: 0.1, z: nz}, true);
      body.setLinvel({x: 0, y: 0, z: 0}, true);
    } else {
      // ON FOOT (Overworld Water Sliding + Indoor Dungeon Wall/Gate/Pillar Sliding from worldTerrain.ts)
      const curVel = body.linvel();
      let vxOut = enabled && mode === 'EXPLORE' ? p.vx : 0;
      let vzOut = enabled && mode === 'EXPLORE' ? p.vz : 0;

      const curT = body.translation();
      const stepDt = Math.max(dt, 1 / 60);
      const desiredX = curT.x + vxOut * stepDt;
      const desiredZ = curT.z + vzOut * stepDt;

      if (activeDungeon) {
        const dSlide = resolveDungeonWallPillarSlide(
          curT.x,
          curT.z,
          desiredX,
          desiredZ,
          dungeonColCtxRef.current,
          0.44,
        );
        if (dSlide.blockedX) {
          vxOut = (dSlide.x - curT.x) / stepDt;
          if (Math.abs(vxOut) < 0.08) {
            vxOut = 0;
            p.vx = 0;
          }
        }
        if (dSlide.blockedZ) {
          vzOut = (dSlide.z - curT.z) / stepDt;
          if (Math.abs(vzOut) < 0.08) {
            vzOut = 0;
            p.vz = 0;
          }
        }
      } else {
        // Smooth separate X/Z axis sliding against Alderbrook walls, corner bastions,
        // gatehouse pillars, bridge railings, and recessed PixelWater riverbanks!
        const slide = resolveOnFootWaterSlide(
          curT.x,
          curT.z,
          desiredX,
          desiredZ,
          0.43,
        );
        if (slide.blockedX) {
          const adjVx = (slide.x - curT.x) / stepDt;
          vxOut = Math.abs(adjVx) < 0.06 ? 0 : adjVx;
          if (vxOut === 0) p.vx = 0;
        }
        if (slide.blockedZ) {
          const adjVz = (slide.z - curT.z) / stepDt;
          vzOut = Math.abs(adjVz) < 0.06 ? 0 : adjVz;
          if (vzOut === 0) p.vz = 0;
        }
      }

      body.setLinvel(
        toVec3({
          x: vxOut,
          y: Math.min(0, curVel.y),
          z: vzOut,
        }),
        true,
      );

      const t = body.translation();
      if (activeDungeon) {
        const dDef = DUNGEONS[activeDungeon];
        const dCtx = dungeonColCtxRef.current;
        if (!isWithinDungeonBounds(dDef, t.x, t.z) || !Number.isFinite(t.y)) {
          // Hard safety rescue: never allow physics body to escape into the dungeon void
          const [safeX, safeZ] = findNearestSafeDungeonPoint(
            lastValidDungeonPosRef.current[0],
            lastValidDungeonPosRef.current[1],
            dCtx,
            0.44,
          );
          body.setTranslation({x: safeX, y: 0.06, z: safeZ}, true);
          body.setLinvel({x: 0, y: 0, z: 0}, true);
          p.pos.set(safeX, 0, safeZ);
          movedDist = 0;
        } else if (!canWalkInDungeonWithRadius(t.x, t.z, dCtx, 0.4)) {
          // Enforce worldTerrain.ts wall/gate/pillar boundary cleanly with smooth slide rescue
          const rescued = resolveDungeonWallPillarSlide(
            p.pos.x,
            p.pos.z,
            t.x,
            t.z,
            dCtx,
            0.42,
          );
          const [finalX, finalZ] = canWalkInDungeonWithRadius(
            rescued.x,
            rescued.z,
            dCtx,
            0.4,
          )
            ? [rescued.x, rescued.z]
            : findNearestSafeDungeonPoint(p.pos.x, p.pos.z, dCtx, 0.44);
          body.setTranslation({x: finalX, y: 0.06, z: finalZ}, true);
          body.setLinvel(
            {
              x: rescued.blockedX ? 0 : vxOut,
              y: 0,
              z: rescued.blockedZ ? 0 : vzOut,
            },
            true,
          );
          movedDist = Math.hypot(finalX - p.pos.x, finalZ - p.pos.z);
          p.pos.set(finalX, 0, finalZ);
        } else {
          if (t.y > 0.35 || t.y < -0.5) {
            body.setTranslation({x: t.x, y: 0.05, z: t.z}, true);
          }
          if (isDungeonTileWalkable(dDef, t.x, t.z)) {
            lastValidDungeonPosRef.current[0] = t.x;
            lastValidDungeonPosRef.current[1] = t.z;
          }
          movedDist = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
          p.pos.set(t.x, 0, t.z);
        }
      } else {
        if (t.y > 0.35 || t.y < -0.5) {
          body.setTranslation({x: t.x, y: 0.05, z: t.z}, true);
        }
        if (!canWalkOnFootWithRadius(t.x, t.z, 0.4)) {
          // Resolve smoothly onto dry bank, bridge deck, or clear of Alderbrook walls/pillars
          const rescued = resolveOnFootWaterSlide(
            p.pos.x,
            p.pos.z,
            t.x,
            t.z,
            0.42,
          );
          const [finalX, finalZ] = canWalkOnFootWithRadius(
            rescued.x,
            rescued.z,
            0.4,
          )
            ? [rescued.x, rescued.z]
            : findNearestDryPoint(p.pos.x, p.pos.z, 0.44);
          body.setTranslation({x: finalX, y: 0.06, z: finalZ}, true);
          body.setLinvel(
            {
              x: rescued.blockedX ? 0 : vxOut,
              y: 0,
              z: rescued.blockedZ ? 0 : vzOut,
            },
            true,
          );
          movedDist = Math.hypot(finalX - p.pos.x, finalZ - p.pos.z);
          p.pos.set(finalX, 0, finalZ);
        } else {
          movedDist = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
          p.pos.set(t.x, 0, t.z);
        }
      }
    }

    leaderGroup.position.y =
      !activeDungeon && activeVehicle === 'none'
        ? getWalkSurfaceY(p.pos.x, p.pos.z)
        : 0;
    leaderGroup.rotation.y = p.rotY;
    playerPosRef.current.x = p.pos.x;
    playerPosRef.current.z = p.pos.z;
    playerPosRef.current.rotY = p.rotY;

    // Animate active Sailing Ship or Airship pixel sprite + landing indicator
    const vehGrp = activeVehicleGroupRef.current;
    if (vehGrp && activeVehicle !== 'none' && !activeDungeon) {
      vehGrp.position.set(p.pos.x, 0, p.pos.z);
      const nowSec = performance.now() * 0.001;
      const frame =
        Math.floor(nowSec * (activeVehicle === 'airship' ? 8 : 3.5)) % 2;
      const mat = activeVehicleMatRef.current;
      if (mat) {
        const nextTex =
          activeVehicle === 'ship'
            ? frame === 0
              ? vehicleSprites.current.shipA
              : vehicleSprites.current.shipB
            : frame === 0
              ? vehicleSprites.current.airshipA
              : vehicleSprites.current.airshipB;
        if (mat.map !== nextTex) {
          mat.map = nextTex;
          mat.needsUpdate = true;
        }
      }
      const mesh = activeVehicleMeshRef.current;
      if (mesh) {
        const baseY = activeVehicle === 'airship' ? 5.25 : 1.85;
        mesh.position.y =
          baseY + Math.sin(nowSec * (activeVehicle === 'airship' ? 3.5 : 2.8)) * 0.18;
      }
      const ring = airshipLandRingRef.current;
      if (ring && activeVehicle === 'airship') {
        const ok = canAirshipLand(p.pos.x, p.pos.z);
        (ring.material as THREE.MeshBasicMaterial).color.set(
          ok ? '#4ade80' : '#f87171',
        );
      }
    }

    // Update & emit crisp pixel-art sprint dust puffs (or ocean foam wake on Ship!)
    const dustMesh = dustMeshRef.current;
    if (dustMesh) {
      const pool = dustPoolRef.current;
      const emitTrail =
        (activeVehicle === 'none' && isSprintingNow) ||
        (activeVehicle === 'ship' && isMovingNow);
      if (emitTrail) {
        dustTimerRef.current -= dt;
        if (dustTimerRef.current <= 0) {
          dustTimerRef.current = activeVehicle === 'ship' ? 0.055 : 0.068;
          const idx = dustCursorRef.current;
          dustCursorRef.current = (idx + 1) % DUST_COUNT;
          const puff = pool[idx];
          const spd = Math.max(0.1, Math.hypot(p.vx, p.vz));
          const bx = -p.vx / spd;
          const bz = -p.vz / spd;
          puff.x = p.pos.x + bx * (activeVehicle === 'ship' ? 1.2 : 0.42) + (Math.random() - 0.5) * 0.45;
          puff.y = activeVehicle === 'ship' ? 0.08 : 0.14 + Math.random() * 0.08;
          puff.z = p.pos.z + bz * (activeVehicle === 'ship' ? 1.2 : 0.42) + (Math.random() - 0.5) * 0.45;
          puff.vx = bx * (0.8 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5;
          puff.vy = activeVehicle === 'ship' ? 0.25 : 0.85 + Math.random() * 0.55;
          puff.vz = bz * (0.8 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5;
          puff.maxLife = activeVehicle === 'ship' ? 0.42 : 0.32 + Math.random() * 0.14;
          puff.life = puff.maxLife;
        }
      } else {
        dustTimerRef.current = 0;
      }

      for (let i = 0; i < DUST_COUNT; i++) {
        const puff = pool[i];
        if (puff.life > 0) {
          puff.life = Math.max(0, puff.life - dt);
          puff.x += puff.vx * dt;
          puff.y += puff.vy * dt;
          puff.z += puff.vz * dt;
          puff.vy *= 0.94;
          const ratio = puff.life / puff.maxLife;
          const s = Math.max(0.001, (0.24 + (1 - ratio) * 0.18) * ratio);
          dustDummy.position.set(puff.x, puff.y, puff.z);
          dustDummy.rotation.set(0, 0, 0);
          dustDummy.scale.set(s, s, s);
        } else {
          dustDummy.position.set(0, -30, 0);
          dustDummy.scale.setScalar(0.001);
        }
        dustDummy.updateMatrix();
        dustMesh.setMatrixAt(i, dustDummy.matrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;
    }

    // Record validated arc-length breadcrumb every 0.12m along leader's walkable path
    if (activeVehicle === 'none') {
      const stepD = Math.hypot(
        p.pos.x - lastTrailPosRef.current.x,
        p.pos.z - lastTrailPosRef.current.z,
      );
      const leaderIsValid = activeDungeon
        ? canWalkInDungeonWithRadius(
            p.pos.x,
            p.pos.z,
            dungeonColCtxRef.current,
            0.38,
          )
        : canWalkOnFootWithRadius(p.pos.x, p.pos.z, 0.42);
      if (leaderIsValid && stepD >= BREADCRUMB_STEP) {
        totalTrailDistRef.current += stepD;
        trailHeadRef.current = (trailHeadRef.current + 1) % BREADCRUMB_SIZE;
        const surfY = activeDungeon ? 0 : getWalkSurfaceY(p.pos.x, p.pos.z);
        const slot = trailRef.current[trailHeadRef.current];
        slot.x = p.pos.x;
        slot.y = surfY;
        slot.z = p.pos.z;
        slot.rotY = p.rotY;
        slot.dist = totalTrailDistRef.current;
        if (trailCountRef.current < BREADCRUMB_SIZE) {
          trailCountRef.current += 1;
        }
        lastTrailPosRef.current.set(p.pos.x, surfY, p.pos.z);
      }

      // Constrain trailing companions STRICTLY to the leader's recorded valid breadcrumb polyline
      // (smoothing only 1D arc-length cursor so followers cross bridges single-file with ZERO corner-cutting into water!)
      const head = trailHeadRef.current;
      const count = trailCountRef.current;
      const buf = trailRef.current;
      const oldestIdx = (head - (count - 1) + BREADCRUMB_SIZE) % BREADCRUMB_SIZE;
      const minDist = buf[oldestIdx].dist;
      const maxDist = buf[head].dist;
      const distAlpha = 1 - Math.exp(-15 * dt);

      for (let i = 0; i < 3; i++) {
        const fGrp = followerRefs.current[i];
        if (!fGrp) continue;
        const targetDist = Math.max(minDist, maxDist - FOLLOWER_SPACING[i]);
        followerDistRef.current[i] = THREE.MathUtils.lerp(
          Math.max(minDist, followerDistRef.current[i]),
          targetDist,
          distAlpha,
        );
        const queryDist = THREE.MathUtils.clamp(
          followerDistRef.current[i],
          minDist,
          maxDist,
        );

        // Walk backward from head to bracket queryDist between two adjacent valid breadcrumbs (A -> B)
        let bIdx = head;
        let aIdx = head;
        for (let step = 0; step < count - 1; step++) {
          const curIdx = (head - step + BREADCRUMB_SIZE) % BREADCRUMB_SIZE;
          const prevIdx = (head - step - 1 + BREADCRUMB_SIZE) % BREADCRUMB_SIZE;
          if (buf[prevIdx].dist <= queryDist) {
            aIdx = prevIdx;
            bIdx = curIdx;
            break;
          }
          aIdx = prevIdx;
          bIdx = prevIdx;
        }

        const ptA = buf[aIdx];
        const ptB = buf[bIdx];
        const segSpan = ptB.dist - ptA.dist;
        const frac =
          segSpan > 1e-5
            ? THREE.MathUtils.clamp((queryDist - ptA.dist) / segSpan, 0, 1)
            : 1;
        tempTrailSample.x = ptA.x + (ptB.x - ptA.x) * frac;
        tempTrailSample.y = ptA.y + (ptB.y - ptA.y) * frac;
        tempTrailSample.z = ptA.z + (ptB.z - ptA.z) * frac;
        tempTrailSample.rotY = ptB.rotY;

        // Strictly clamp each trailing follower onto valid walkable terrain so companions
        // never clip onto recessed PixelWater riverbanks, harbor quays, or stone walls!
        if (!activeDungeon) {
          clampFollowerToWalkableTerrain(
            tempTrailSample.x,
            tempTrailSample.z,
            p.pos.x,
            p.pos.z,
            tempClampedFollower,
            0.44,
          );
          tempTrailSample.x = tempClampedFollower.x;
          tempTrailSample.z = tempClampedFollower.z;
          tempTrailSample.y = getWalkSurfaceY(
            tempTrailSample.x,
            tempTrailSample.z,
          );
        }

        fGrp.position.set(
          tempTrailSample.x,
          tempTrailSample.y,
          tempTrailSample.z,
        );
        fGrp.rotation.y = tempTrailSample.rotY;
      }
    }

    // Region & Random Encounter Danger Sense (Overworld, Ocean OR Indoor Dungeon)
    const nextRegion: WorldRegionId = activeDungeon
      ? activeDungeon
      : getOverworldRegion(p.pos.x, p.pos.z);
    if (nextRegion !== regionRef.current) {
      regionRef.current = nextRegion;
      onRegionChange(nextRegion);
    }

    if (enabled && mode === 'EXPLORE') {
      if (encounterCooldownRef.current > 0) {
        encounterCooldownRef.current = Math.max(
          0,
          encounterCooldownRef.current - dt,
        );
      }

      if (activeDungeon) {
        const dDef = DUNGEONS[activeDungeon];
        const sealState = getBossSealProgress(
          dDef,
          activatedDungeonSwitches,
          defeatedMiniBosses,
          unlockedDungeonDoors,
        );
        const doorOpen = sealState.isOpen;
        const bossCleared = defeatedBosses.includes(dDef.region);

        // Track live dungeon room transitions for HUD indicator & Boss Chamber auto-save
        const curRoom = getDungeonRoomAt(dDef, p.pos.x, p.pos.z);
        if (curRoom.id !== dungeonRoomIdRef.current) {
          dungeonRoomIdRef.current = curRoom.id;
          onDungeonRoomChange(curRoom);
        }

        // Auto-activate floor switches cleanly on step-entry (requires stepping off after a wrong-order reset)
        for (const sw of dDef.switches) {
          const swDist = Math.hypot(
            p.pos.x - sw.position[0],
            p.pos.z - sw.position[2],
          );
          const alreadyOver = overlappingSwitchesRef.current.has(sw.id);
          if (swDist <= 1.75) {
            if (!alreadyOver) {
              overlappingSwitchesRef.current.add(sw.id);
              const isPuzzleSolved = Boolean(
                sw.puzzleId &&
                  dDef.vaultDoor &&
                  solvedDungeonVaults.includes(dDef.vaultDoor.vaultId),
              );
              if (!activatedDungeonSwitches.includes(sw.id) && !isPuzzleSolved) {
                onStepDungeonSwitch(activeDungeon, sw.id);
              }
            }
          } else if (alreadyOver && swDist > 2.25) {
            overlappingSwitchesRef.current.delete(sw.id);
          }
        }

        // Evaluate telegraphed periodic dungeon floor hazards (Magma Vents & Collapsing Tiles)
        if (hazardInvulnRef.current > 0) {
          hazardInvulnRef.current = Math.max(0, hazardInvulnRef.current - dt);
        }
        const nowHazSec = clock.getElapsedTime();
        if (dDef.hazards.length > 0 && hazardInvulnRef.current <= 0) {
          for (let hIdx = 0; hIdx < dDef.hazards.length; hIdx++) {
            const hz = dDef.hazards[hIdx];
            const hDist = Math.hypot(
              p.pos.x - hz.position[0],
              p.pos.z - hz.position[2],
            );
            if (hDist > hz.radius) continue;
            const hzState = evaluateDungeonHazardState(hz, nowHazSec);
            if (hzState.phase !== 'active') continue;

            // Safe, wall-validated outward pushback so hazards never soft-lock movement
            let nx = p.pos.x - hz.position[0];
            let nz = p.pos.z - hz.position[2];
            const nLen = Math.hypot(nx, nz);
            if (nLen > 0.05) {
              nx /= nLen;
              nz /= nLen;
            } else {
              nx = 0;
              nz = 1;
            }
            const pushDist = hz.radius + 0.85;
            const rawTargetX = hz.position[0] + nx * pushDist;
            const rawTargetZ = hz.position[2] + nz * pushDist;
            const slidePush = resolveDungeonWallPillarSlide(
              p.pos.x,
              p.pos.z,
              rawTargetX,
              rawTargetZ,
              dungeonColCtxRef.current,
              0.44,
            );
            const [safePushX, safePushZ] = canWalkInDungeonWithRadius(
              slidePush.x,
              slidePush.z,
              dungeonColCtxRef.current,
              0.42,
            )
              ? [slidePush.x, slidePush.z]
              : findNearestSafeDungeonPoint(
                  p.pos.x,
                  p.pos.z,
                  dungeonColCtxRef.current,
                  0.44,
                );
            body.setTranslation({x: safePushX, y: 0.06, z: safePushZ}, true);
            body.setLinvel({x: 0, y: 0, z: 0}, true);
            p.pos.set(safePushX, 0, safePushZ);
            p.vx = 0;
            p.vz = 0;
            hazardInvulnRef.current = 1.35;
            onDungeonHazardHit(activeDungeon, hz);
            break;
          }
        }

        const inSafeDungeonRoom = isDungeonTileSafe(dDef, p.pos.x, p.pos.z);
        if (inSafeDungeonRoom) {
          if (dangerRef.current > 0) {
            dangerRef.current = Math.max(0, dangerRef.current - dt * 24);
            const rounded = Math.round(dangerRef.current);
            if (Math.abs(rounded - lastReportedDangerRef.current) >= 4 || rounded === 0) {
              lastReportedDangerRef.current = rounded;
              onDangerChange(rounded);
            }
          }
        } else if (movedDist > 0.002 && encounterCooldownRef.current <= 0) {
          const assistFactor = assistOnRef.current ? 0.72 : 1.0;
          const rate = getConfig('encounterRate') * assistFactor;
          dangerRef.current = Math.min(
            100,
            dangerRef.current + movedDist * 3.8 * rate,
          );
          const rounded = Math.round(dangerRef.current);
          if (Math.abs(rounded - lastReportedDangerRef.current) >= 4) {
            lastReportedDangerRef.current = rounded;
            onDangerChange(rounded);
          }
          if (dangerRef.current >= 100) {
            dangerRef.current = 0;
            lastReportedDangerRef.current = 0;
            onDangerChange(0);
            onTriggerEncounter(dDef.region, activeDungeon, 'standard');
          }
        }

        let closest: InteractableDef | null = null;
        let bestDist = Infinity;
        const touchBonus = touch.usingTouch ? 0.8 : 0;
        const nowElapsed = clock.getElapsedTime();
        for (const inter of dDef.interactables) {
          if (inter.kind === 'dungeon_door' && doorOpen) continue;
          if (
            inter.kind === 'dungeon_wing_door' &&
            inter.wingSwitchId &&
            activatedDungeonSwitches.includes(inter.wingSwitchId)
          ) {
            continue;
          }
          if (
            inter.kind === 'dungeon_vault_door' &&
            inter.vaultId &&
            solvedDungeonVaults.includes(inter.vaultId)
          ) {
            continue;
          }
          if (
            inter.requiredVaultId &&
            !solvedDungeonVaults.includes(inter.requiredVaultId)
          ) {
            continue;
          }
          if (
            inter.kind === 'dungeon_secret_wall' &&
            inter.secretWallId &&
            openedSecretWalls.includes(inter.secretWallId)
          ) {
            continue;
          }
          const resolvedMbId = inter.miniBossId ?? dDef.miniBossId;
          if (
            inter.kind === 'dungeon_miniboss' &&
            defeatedMiniBosses.includes(resolvedMbId)
          ) {
            continue;
          }
          if (inter.kind === 'dungeon_boss' && bossCleared) continue;
          if (inter.kind === 'dungeon_portal' && !bossCleared) continue;

          let ix = inter.position[0];
          let iz = inter.position[2];
          const isPrimaryPatrolMiniBoss =
            inter.kind === 'dungeon_miniboss' &&
            resolvedMbId === dDef.miniBossId &&
            Boolean(dDef.miniBossPatrol);
          if (isPrimaryPatrolMiniBoss) {
            getDungeonMiniBossPos(dDef, nowElapsed, tempMiniBossPos);
            ix = tempMiniBossPos.x;
            iz = tempMiniBossPos.z;
          }

          const d = Math.hypot(p.pos.x - ix, p.pos.z - iz);

          // Roaming mini-boss actively ambushes the party if they walk right into its patrol!
          if (
            isPrimaryPatrolMiniBoss &&
            dDef.miniBossPatrol?.aggroRadius &&
            encounterCooldownRef.current <= 0 &&
            d <= dDef.miniBossPatrol.aggroRadius
          ) {
            encounterCooldownRef.current = 3.0;
            onInteract(inter);
            break;
          }

          if (d <= inter.radius + touchBonus && d < bestDist) {
            bestDist = d;
            closest = inter;
          }
        }
        const nextId = closest?.id ?? null;
        if (nextId !== nearbyIdRef.current) {
          nearbyIdRef.current = nextId;
          nearbyDefRef.current = closest;
          onNearbyChange(closest);
        }
      } else if (activeVehicle === 'airship') {
        // Flying in the Airship: ZERO random encounters! Report grass landing readiness.
        if (dangerRef.current > 0) {
          dangerRef.current = 0;
          lastReportedDangerRef.current = 0;
          onDangerChange(0);
        }
        const landOk = canAirshipLand(p.pos.x, p.pos.z);
        if (
          lastVehicleStatusRef.current.canLandGrass !== landOk ||
          lastVehicleStatusRef.current.canDockBeach
        ) {
          lastVehicleStatusRef.current = {
            canDockBeach: false,
            canLandGrass: landOk,
          };
          onVehicleStatusChange(lastVehicleStatusRef.current);
        }
      } else if (activeVehicle === 'ship') {
        // Sailing Ship: Sea-monster encounters on ocean + beach docking readiness!
        const dockPt = findDockBeachPoint(p.pos.x, p.pos.z);
        const dockOk = Boolean(dockPt);
        if (
          lastVehicleStatusRef.current.canDockBeach !== dockOk ||
          lastVehicleStatusRef.current.canLandGrass
        ) {
          lastVehicleStatusRef.current = {
            canDockBeach: dockOk,
            canLandGrass: false,
          };
          onVehicleStatusChange(lastVehicleStatusRef.current);
        }
        if (movedDist > 0.002 && encounterCooldownRef.current <= 0 && !dockOk) {
          const assistFactor = assistOnRef.current ? 0.72 : 1.0;
          const rate = getConfig('encounterRate') * assistFactor;
          dangerRef.current = Math.min(
            100,
            dangerRef.current + movedDist * 2.1 * rate,
          );
          const rounded = Math.round(dangerRef.current);
          if (Math.abs(rounded - lastReportedDangerRef.current) >= 4) {
            lastReportedDangerRef.current = rounded;
            onDangerChange(rounded);
          }
          if (dangerRef.current >= 100) {
            dangerRef.current = 0;
            lastReportedDangerRef.current = 0;
            onDangerChange(0);
            onTriggerEncounter(2, undefined, 'ocean');
          }
        }
      } else {
        // On Foot Overworld Exploration
        if (
          lastVehicleStatusRef.current.canDockBeach ||
          lastVehicleStatusRef.current.canLandGrass
        ) {
          lastVehicleStatusRef.current = {
            canDockBeach: false,
            canLandGrass: false,
          };
          onVehicleStatusChange(lastVehicleStatusRef.current);
        }

        for (const s of SETTLEMENTS) {
          if (s.id === 'alderbrook' || discoveredTownsRef.current.has(s.id)) {
            continue;
          }
          if (
            Math.hypot(p.pos.x - s.center[0], p.pos.z - s.center[1]) <= 24
          ) {
            discoveredTownsRef.current.add(s.id);
            onDiscoverTown(s.id);
          }
        }

        // Campfire Sanctuary Aura: arriving within 7.5m of any Field Campfire clears danger
        // and grants a brief grace window so players are never ambushed on arrival at a campfire.
        let nearCampfireSanctuary = false;
        for (const def of TOWN_AND_WORLD_INTERACTABLES) {
          if (def.kind !== 'campfire') continue;
          const dCamp = Math.hypot(
            p.pos.x - def.position[0],
            p.pos.z - def.position[2],
          );
          if (dCamp <= 7.5) {
            nearCampfireSanctuary = true;
            break;
          }
        }

        if (nearCampfireSanctuary) {
          encounterCooldownRef.current = Math.max(
            encounterCooldownRef.current,
            ENCOUNTER_GRACE_SEC.campfireArrive,
          );
          if (dangerRef.current > 0 || lastReportedDangerRef.current > 0) {
            dangerRef.current = 0;
            lastReportedDangerRef.current = 0;
            onDangerChange(0);
          }
        } else if (isSafeRegion(nextRegion)) {
          if (dangerRef.current > 0) {
            dangerRef.current = Math.max(0, dangerRef.current - dt * 28);
            const rounded = Math.round(dangerRef.current);
            if (Math.abs(rounded - lastReportedDangerRef.current) >= 4 || rounded === 0) {
              lastReportedDangerRef.current = rounded;
              onDangerChange(rounded);
            }
          }
        } else if (movedDist > 0.002 && encounterCooldownRef.current <= 0) {
          const assistFactor = assistOnRef.current ? 0.72 : 1.0;
          const rate = getConfig('encounterRate') * assistFactor;
          dangerRef.current = Math.min(
            100,
            dangerRef.current + movedDist * 3.4 * rate,
          );
          const rounded = Math.round(dangerRef.current);
          if (Math.abs(rounded - lastReportedDangerRef.current) >= 4) {
            lastReportedDangerRef.current = rounded;
            onDangerChange(rounded);
          }
          if (dangerRef.current >= 100) {
            dangerRef.current = 0;
            lastReportedDangerRef.current = 0;
            onDangerChange(0);
            const biome =
              nextRegion === 'frostpeak_isle'
                ? 'frostpeak'
                : nextRegion === 'sunken_atoll'
                  ? 'atoll'
                  : 'standard';
            const regionNum: 1 | 2 | 3 =
              nextRegion === 'wilds'
                ? 1
                : nextRegion === 'ruins' ||
                    nextRegion === 'sunken_atoll' ||
                    nextRegion === 'sunscorched_wastes' ||
                    nextRegion === 'lighthouse_isle' ||
                    nextRegion === 'corsair_shoal'
                  ? 2
                  : 3;
            onTriggerEncounter(regionNum, undefined, biome);
          }
        }

        // Roaming Overworld Elite mini-boss collision check (dodgeable or engage on contact!)
        if (onEngageRoamingElite && encounterCooldownRef.current <= 0) {
          const nowEliteSec = clock.getElapsedTime();
          for (const elite of ROAMING_OVERWORLD_ELITES) {
            if (defeatedMiniBosses.includes(elite.id)) continue;
            getPatrolWaypointPos(
              elite.waypoints,
              elite.speed,
              nowEliteSec,
              tempMiniBossPos,
            );
            const dEl = Math.hypot(
              p.pos.x - tempMiniBossPos.x,
              p.pos.z - tempMiniBossPos.z,
            );
            if (dEl <= elite.aggroRadius) {
              encounterCooldownRef.current = 3.2;
              onEngageRoamingElite(elite);
              break;
            }
          }
        }

        // Proximity check for NPCs, Shops, Inn, Chests, Campfires, Shrines & Parked Vehicles
        let closest: InteractableDef | null = null;
        let bestDist = Infinity;
        const touchBonus = touch.usingTouch ? 0.9 : 0;

        if (shipUnlocked) {
          const dShip = Math.hypot(p.pos.x - shipPos[0], p.pos.z - shipPos[1]);
          if (dShip <= 6.2 + touchBonus && dShip < bestDist) {
            bestDist = dShip;
            closest = {
              id: 'vehicle_ship',
              kind: 'board_ship',
              name: 'Sailing Ship',
              roleLabel: 'Set Sail',
              position: [shipPos[0], 0, shipPos[1]],
              radius: 6.2,
            };
          }
        }
        if (airshipUnlocked) {
          const dAir = Math.hypot(
            p.pos.x - airshipPos[0],
            p.pos.z - airshipPos[1],
          );
          if (dAir <= 5.8 + touchBonus && dAir < bestDist) {
            bestDist = dAir;
            closest = {
              id: 'vehicle_airship',
              kind: 'board_airship',
              name: 'Guild Airship',
              roleLabel: 'Take Flight',
              position: [airshipPos[0], 0, airshipPos[1]],
              radius: 5.8,
            };
          }
        }

        for (const def of TOWN_AND_WORLD_INTERACTABLES) {
          if (def.kind === 'quest_monster' && def.questId) {
            if ((sideQuests[def.questId] ?? 0) !== 1) continue;
          }
          const shrinesClearedNow = [1, 2, 3].filter((id) =>
            defeatedBosses.includes(id),
          ).length;
          if (def.id === 'npc_celebrating_patron' && shrinesClearedNow < 2) {
            continue;
          }
          if (def.id === 'monument_alderbrook' && shrinesClearedNow < 3) {
            continue;
          }
          if (def.kind === 'guild_arena' && !bossRushUnlocked) {
            continue;
          }
          const d = Math.hypot(
            p.pos.x - def.position[0],
            p.pos.z - def.position[2],
          );
          if (
            def.kind === 'campfire' &&
            d <= 14 &&
            !discoveredRef.current.has(def.id)
          ) {
            discoveredRef.current.add(def.id);
            onDiscoverCampfire(def.id);
          }
          if (d <= def.radius + touchBonus && d < bestDist) {
            bestDist = d;
            closest = def;
          }
        }
        const nextId = closest?.id ?? null;
        if (nextId !== nearbyIdRef.current) {
          nearbyIdRef.current = nextId;
          nearbyDefRef.current = closest;
          onNearbyChange(closest);
        }
      }

      // Edge-triggered Interact (Space/Enter OR Touch ACT tap)
      const confirmPressed = Boolean(actions?.confirm);
      const touchTap = (touch.taps.interact ?? 0) > 0;
      if (touchTap) touch.taps.interact = 0;

      if ((confirmPressed && !wasConfirmRef.current) || touchTap) {
        if (!activeDungeon && activeVehicle !== 'none') {
          onVehicleAction();
        } else if (nearbyDefRef.current) {
          onInteract(nearbyDefRef.current);
        }
      }
      wasConfirmRef.current = confirmPressed;
    } else {
      // Discard any stray interact taps and require a fresh press after closing modals/dialogue/battle
      if (touch.taps.interact) touch.taps.interact = 0;
      wasConfirmRef.current = true;
    }

    // Smooth third-person angled follow camera (zooms out gracefully for Ship & Airship,
    // and briefly pans to highlight an unlocked dungeon gate when stepping on a glowing floor switch!)
    const camZoom =
      activeDungeon
        ? 1.0
        : activeVehicle === 'airship'
          ? 1.65
          : activeVehicle === 'ship'
            ? 1.28
            : 1.0;
    const lookY = activeVehicle === 'airship' && !activeDungeon ? 3.2 : 1.3;

    let focusX = p.pos.x;
    let focusZ = p.pos.z;
    let focusLookY = lookY;
    let panShakeX = 0;
    let panShakeY = 0;
    let isGatePanActive = false;

    if (
      activeDungeon &&
      dungeonGateFocus &&
      dungeonGateFocus.dungeonId === activeDungeon
    ) {
      const elapsedMs = performance.now() - dungeonGateFocus.timestamp;
      if (elapsedMs >= 0 && elapsedMs < dungeonGateFocus.durationMs) {
        isGatePanActive = true;
        encounterCooldownRef.current = Math.max(
          encounterCooldownRef.current,
          0.6,
        );
        const u = elapsedMs / Math.max(1, dungeonGateFocus.durationMs);
        let panWeight = 0;
        if (u < 0.22) {
          const t = u / 0.22;
          panWeight = 1 - Math.pow(1 - t, 3);
        } else if (u <= 0.72) {
          panWeight = 1;
        } else {
          const t = (u - 0.72) / 0.28;
          panWeight = 1 - t * t * (3 - 2 * t);
        }
        focusX = THREE.MathUtils.lerp(
          p.pos.x,
          dungeonGateFocus.targetPos[0],
          panWeight,
        );
        focusZ = THREE.MathUtils.lerp(
          p.pos.z,
          dungeonGateFocus.targetPos[1],
          panWeight,
        );
        focusLookY = THREE.MathUtils.lerp(lookY, 1.85, panWeight);

        // Subtle stone-grinding camera tremor synced with the stone-grinding SFX
        if (elapsedMs < 720) {
          const decay = 1 - elapsedMs / 720;
          const amp = decay * 0.12;
          const sec = elapsedMs * 0.001;
          panShakeX = Math.sin(sec * 64) * amp;
          panShakeY = Math.cos(sec * 78) * amp * 0.75;
        }
      }
    }

    camDesired.set(
      focusX + getConfig('cameraX') + panShakeX,
      getConfig('cameraY') * pullback * camZoom + panShakeY,
      focusZ + getConfig('cameraZ') * pullback * camZoom,
    );
    // Snap immediately after returning from Battle Arena (keeps directional bearings crisp
    // in dungeons & open sea) or after long-distance transitions (dungeon entry/exit, fast travel)
    const snapForBattleReturn = battleReturnSnapRef.current && !isGatePanActive;
    if (
      snapForBattleReturn ||
      (!isGatePanActive && camera.position.distanceToSquared(camDesired) > 1600)
    ) {
      camera.position.copy(camDesired);
      battleReturnSnapRef.current = false;
    } else {
      const lerpRate = isGatePanActive ? 11.5 : CAMERA_LERP_RATE;
      camera.position.lerp(camDesired, Math.min(1, lerpRate * dt));
    }
    camLookAt.set(
      focusX + panShakeX * 0.35,
      focusLookY + panShakeY * 0.25,
      focusZ - 0.8,
    );
    camera.lookAt(camLookAt);
  });

  const leader = party[0];

  return (
    <>
      {/* Party creation showcase line in Alderbrook Plaza (hidden during live Start Screen diorama pan) */}
      {mode === 'PARTY_CREATE' && !isStartScreen ? (
        <group position={[0, 0, PLAYER_SPAWN_POS[2]]}>
          {party.map((hero, idx) => (
            <HeroVisual
              key={hero.id}
              classId={hero.classId}
              skinColor={hero.skinColor}
              tunicColor={hero.tunicColor}
              pantsColor={hero.pantsColor}
              weaponId={hero.weaponId}
              armorId={hero.armorId}
              promoted={Boolean(hero.promoted)}
              position={[(idx - 1.5) * 1.75, 0, 0]}
              rotation={[0, 0, 0]}
              billboard={false}
              facingDir="down"
              state="idle"
            />
          ))}
        </group>
      ) : (
        <>
          {/* Dynamic Physics Leader */}
          <RigidBody
            ref={bodyRef}
            colliders={false}
            mass={1}
            type="dynamic"
            position={initialSpawn.current}
            linearDamping={0}
            lockRotations>
            <CapsuleCollider
              args={[0.42, 0.34]}
              position={[0, 0.76, 0]}
              friction={0}
              restitution={0}
            />
            {/* Subtle Player Rim Fill (low intensity so crisp angled shadows & warm lantern pools pop!) */}
            <pointLight
              position={[0, 2.1, 0.6]}
              color="#ffdca8"
              intensity={3.5}
              distance={7.5}
              decay={1.7}
              castShadow={false}
            />
            <group ref={leaderGroupRef}>
              {leader && (activeVehicle === 'none' || Boolean(activeDungeon)) && (
                <HeroVisual
                  classId={leader.classId}
                  skinColor={leader.skinColor}
                  tunicColor={leader.tunicColor}
                  pantsColor={leader.pantsColor}
                  weaponId={leader.weaponId}
                  armorId={leader.armorId}
                  promoted={Boolean(leader.promoted)}
                  billboard
                  facingDir={facingDir}
                  flipX={facingLeft}
                  state={moving ? (sprinting ? 'run' : 'walk') : 'idle'}
                />
              )}
            </group>
          </RigidBody>

          {/* Active Sailing Ship or Airship Crisp 16-bit Pixel-Art Sprite */}
          {!activeDungeon && activeVehicle !== 'none' && (
            <group
              ref={activeVehicleGroupRef}
              position={[player.current.pos.x, 0, player.current.pos.z]}>
              {/* Ground Shadow / Ocean Wake Ring */}
              <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry
                  args={[activeVehicle === 'airship' ? 2.1 : 1.9, 18]}
                />
                <meshBasicMaterial
                  color={activeVehicle === 'ship' ? '#bae6fd' : '#0b1024'}
                  transparent
                  opacity={activeVehicle === 'ship' ? 0.52 : 0.45}
                  depthWrite={false}
                />
              </mesh>
              {/* Airship Grass Landing Zone Indicator Ring directly beneath hull */}
              {activeVehicle === 'airship' && (
                <mesh
                  ref={airshipLandRingRef}
                  position={[0, 0.12, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[2.25, 2.75, 22]} />
                  <meshBasicMaterial
                    color="#4ade80"
                    transparent
                    opacity={0.78}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              )}
              <mesh
                ref={activeVehicleMeshRef}
                position={[0, activeVehicle === 'airship' ? 5.25 : 1.85, 0]}
                scale={[facingLeft ? -1 : 1, 1, 1]}
                castShadow>
                <planeGeometry
                  args={
                    activeVehicle === 'airship' ? [5.0, 4.5] : [4.2, 4.2]
                  }
                />
                <meshStandardMaterial
                  ref={activeVehicleMatRef}
                  map={
                    activeVehicle === 'airship'
                      ? vehicleSprites.current.airshipA
                      : vehicleSprites.current.shipA
                  }
                  alphaTest={0.5}
                  transparent
                  side={THREE.DoubleSide}
                  roughness={0.85}
                />
              </mesh>
            </group>
          )}

          {/* Pixel-Art Sprint Dust Puffs / Sailing Ship Ocean Foam Wake */}
          <instancedMesh
            ref={dustMeshRef}
            args={[undefined, undefined, DUST_COUNT]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial
              color={activeVehicle === 'ship' ? '#e0f2fe' : '#f5e6c8'}
              transparent
              opacity={0.84}
            />
          </instancedMesh>

          {/* 3 Following Guild Companions (hidden when aboard Ship or Airship) */}
          {(activeVehicle === 'none' || Boolean(activeDungeon)) &&
            party.slice(1).map((hero, idx) => (
              <group
                key={hero.id}
                ref={(el) => {
                  followerRefs.current[idx] = el;
                }}
                position={[
                  player.current.pos.x,
                  0,
                  player.current.pos.z,
                ]}>
                <HeroVisual
                  classId={hero.classId}
                  skinColor={hero.skinColor}
                  tunicColor={hero.tunicColor}
                  pantsColor={hero.pantsColor}
                  weaponId={hero.weaponId}
                  armorId={hero.armorId}
                  promoted={Boolean(hero.promoted)}
                  billboard
                  facingDir={facingDir}
                  flipX={facingLeft}
                  state={moving ? (sprinting ? 'run' : 'walk') : 'idle'}
                  scale={0.94}
                />
              </group>
            ))}
        </>
      )}

      {/* Bosses defeated count kept reactive through props */}
      {defeatedBosses.length < 0 && null}
    </>
  );
});

interface RegionAtmosphereSpec {
  sky: string;
  sun: string;
  ambient: string;
  hemiSky: string;
  hemiGround: string;
  sunOffset: [number, number, number];
  sunMult: number;
  ambientMult: number;
  hemiMult: number;
  underlightColor: string;
  underlightIntensity: number;
  fogNear: number;
  fogFar: number;
}

const REGION_ATMOSPHERE: Record<WorldRegionId, RegionAtmosphereSpec> = {
  town: {
    // Rich tabletop golden-hour contrast: deep cool-slate shadow fill + crisp warm raking sun
    sky: '#c9ad87',
    sun: '#ffd082',
    ambient: '#8b95ab',
    hemiSky: '#8fa3b8',
    hemiGround: '#2b2d1f',
    sunOffset: [28, 13.5, 11],
    sunMult: 1.24,
    ambientMult: 0.48,
    hemiMult: 0.58,
    underlightColor: '#ffa84d',
    underlightIntensity: 0.14,
    fogNear: 90,
    fogFar: 255,
  },
  briargate: {
    // Deep dappled woodland contrast through mossy pine canopies
    sky: '#b3b59e',
    sun: '#ffd48c',
    ambient: '#7e8c84',
    hemiSky: '#889e96',
    hemiGround: '#222b1b',
    sunOffset: [27, 13.8, 12],
    sunMult: 1.18,
    ambientMult: 0.46,
    hemiMult: 0.56,
    underlightColor: '#d9a45b',
    underlightIntensity: 0.1,
    fogNear: 86,
    fogFar: 245,
  },
  wilds: {
    // Warm low-angle golden sunlight carving crisp shadows across mossy meadows
    sky: '#c4b18e',
    sun: '#ffd185',
    ambient: '#8793a6',
    hemiSky: '#90a3b0',
    hemiGround: '#28301e',
    sunOffset: [28, 13.6, 11],
    sunMult: 1.22,
    ambientMult: 0.48,
    hemiMult: 0.58,
    underlightColor: '#ebae63',
    underlightIntensity: 0.12,
    fogNear: 90,
    fogFar: 255,
  },
  port_mire: {
    // Deep misty moonlit harbor blues with high-contrast lantern pools along the pier
    sky: '#5a6e8a',
    sun: '#b0cdff',
    ambient: '#637694',
    hemiSky: '#6885ad',
    hemiGround: '#1a2533',
    sunOffset: [-25, 14.5, 13],
    sunMult: 1.08,
    ambientMult: 0.44,
    hemiMult: 0.54,
    underlightColor: '#5c96c4',
    underlightIntensity: 0.18,
    fogNear: 68,
    fogFar: 215,
  },
  ruins: {
    // Moody moonlit slate-blue twilight across Whispering Ruins
    sky: '#4e607d',
    sun: '#a6c6ff',
    ambient: '#5c6e8c',
    hemiSky: '#617da6',
    hemiGround: '#18212e',
    sunOffset: [-26, 14, 12],
    sunMult: 1.06,
    ambientMult: 0.42,
    hemiMult: 0.52,
    underlightColor: '#5886ba',
    underlightIntensity: 0.2,
    fogNear: 64,
    fogFar: 205,
  },
  ashenwatch: {
    // Dim smoky amber bastion carved by forge glow & molten volcanic underlight
    sky: '#5e4234',
    sun: '#ff9e52',
    ambient: '#785a4c',
    hemiSky: '#875b45',
    hemiGround: '#3d1a0f',
    sunOffset: [26, 12.5, -11],
    sunMult: 1.06,
    ambientMult: 0.42,
    hemiMult: 0.5,
    underlightColor: '#ff5517',
    underlightIntensity: 1.35,
    fogNear: 60,
    fogFar: 195,
  },
  ridge: {
    // High-contrast volcanic dusk with pulsing lava underlighting
    sky: '#52382c',
    sun: '#ff9445',
    ambient: '#6e5042',
    hemiSky: '#7d523d',
    hemiGround: '#40180c',
    sunOffset: [26, 12.2, -12],
    sunMult: 1.02,
    ambientMult: 0.4,
    hemiMult: 0.48,
    underlightColor: '#ff4c10',
    underlightIntensity: 1.55,
    fogNear: 56,
    fogFar: 185,
  },
  citadel: {
    // Dramatic moonlit obsidian indigo & violet eclipse shadows
    sky: '#262038',
    sun: '#b8a6de',
    ambient: '#5c5078',
    hemiSky: '#5a4b7d',
    hemiGround: '#1b1326',
    sunOffset: [-25, 14.5, 11],
    sunMult: 1.02,
    ambientMult: 0.4,
    hemiMult: 0.48,
    underlightColor: '#9142d9',
    underlightIntensity: 0.72,
    fogNear: 64,
    fogFar: 205,
  },
  ocean: {
    // Crisp maritime golden-hour sea contrast
    sky: '#8ea6b3',
    sun: '#ffdba3',
    ambient: '#8ca1b0',
    hemiSky: '#7e9cad',
    hemiGround: '#152b38',
    sunOffset: [28, 14.5, 13],
    sunMult: 1.15,
    ambientMult: 0.54,
    hemiMult: 0.64,
    underlightColor: '#4c829c',
    underlightIntensity: 0.16,
    fogNear: 105,
    fogFar: 300,
  },
  frostpeak_isle: {
    // Crisp alpine winter twilight with cool blue shadows
    sky: '#92a6b5',
    sun: '#d4e7f7',
    ambient: '#7d92a6',
    hemiSky: '#7e97ad',
    hemiGround: '#2f3c47',
    sunOffset: [24, 15, 14],
    sunMult: 1.12,
    ambientMult: 0.5,
    hemiMult: 0.6,
    underlightColor: '#6da5c9',
    underlightIntensity: 0.22,
    fogNear: 78,
    fogFar: 235,
  },
  sunken_atoll: {
    // Warm golden coastal dusk with deep palm shadows
    sky: '#9fb5ab',
    sun: '#ffd89e',
    ambient: '#849994',
    hemiSky: '#7da196',
    hemiGround: '#223832',
    sunOffset: [26, 14, 13],
    sunMult: 1.16,
    ambientMult: 0.5,
    hemiMult: 0.6,
    underlightColor: '#3f9684',
    underlightIntensity: 0.22,
    fogNear: 88,
    fogFar: 250,
  },
  skypass_shrine: {
    // Gilded alpine mist with deep mountain shadows
    sky: '#b5ae9c',
    sun: '#ffdc94',
    ambient: '#8d8c99',
    hemiSky: '#9894ab',
    hemiGround: '#2c3624',
    sunOffset: [26, 14, 12],
    sunMult: 1.2,
    ambientMult: 0.5,
    hemiMult: 0.6,
    underlightColor: '#ebb95c',
    underlightIntensity: 0.26,
    fogNear: 84,
    fogFar: 240,
  },
  pirate_cove: {
    sky: '#8faebe',
    sun: '#ffe0a3',
    ambient: '#8ea2b0',
    hemiSky: '#87acc2',
    hemiGround: '#2d3b2b',
    sunOffset: [26, 14, 13],
    sunMult: 1.2,
    ambientMult: 0.52,
    hemiMult: 0.62,
    underlightColor: '#4c94b0',
    underlightIntensity: 0.18,
    fogNear: 96,
    fogFar: 275,
  },
  lighthouse_isle: {
    sky: '#6d8aa3',
    sun: '#ffe4a8',
    ambient: '#748da3',
    hemiSky: '#7596b3',
    hemiGround: '#1e3038',
    sunOffset: [-24, 14, 12],
    sunMult: 1.12,
    ambientMult: 0.46,
    hemiMult: 0.56,
    underlightColor: '#56a3c7',
    underlightIntensity: 0.22,
    fogNear: 78,
    fogFar: 235,
  },
  corsair_shoal: {
    sky: '#99b8c4',
    sun: '#ffe2a6',
    ambient: '#94aab5',
    hemiSky: '#8cb3c7',
    hemiGround: '#3d3624',
    sunOffset: [28, 14.5, 13],
    sunMult: 1.22,
    ambientMult: 0.52,
    hemiMult: 0.62,
    underlightColor: '#d9b56c',
    underlightIntensity: 0.16,
    fogNear: 98,
    fogFar: 275,
  },
  sunscorched_wastes: {
    sky: '#d9be8b',
    sun: '#ffcf7d',
    ambient: '#a38d6d',
    hemiSky: '#cca874',
    hemiGround: '#4a351e',
    sunOffset: [30, 15, 10],
    sunMult: 1.26,
    ambientMult: 0.5,
    hemiMult: 0.58,
    underlightColor: '#e8a24a',
    underlightIntensity: 0.22,
    fogNear: 88,
    fogFar: 245,
  },
  sunken_lighthouse: {
    sky: DUNGEONS.sunken_lighthouse.skyColor,
    sun: DUNGEONS.sunken_lighthouse.sunColor,
    ambient: '#5c7894',
    hemiSky: DUNGEONS.sunken_lighthouse.hemiSky,
    hemiGround: '#142636',
    sunOffset: [16, 18, 12],
    sunMult: 0.72,
    ambientMult: 0.46,
    hemiMult: 0.52,
    underlightColor: '#38bdf8',
    underlightIntensity: 0.42,
    fogNear: 30,
    fogFar: 88,
  },
  mossback_hollow: {
    sky: DUNGEONS.mossback_hollow.skyColor,
    sun: DUNGEONS.mossback_hollow.sunColor,
    ambient: '#5c7863',
    hemiSky: DUNGEONS.mossback_hollow.hemiSky,
    hemiGround: '#16241b',
    sunOffset: [16, 18, 12],
    sunMult: 0.68,
    ambientMult: 0.44,
    hemiMult: 0.48,
    underlightColor: '#327a4f',
    underlightIntensity: 0.34,
    fogNear: 30,
    fogFar: 88,
  },
  sunken_crypt: {
    sky: DUNGEONS.sunken_crypt.skyColor,
    sun: DUNGEONS.sunken_crypt.sunColor,
    ambient: '#5d5c82',
    hemiSky: DUNGEONS.sunken_crypt.hemiSky,
    hemiGround: '#161429',
    sunOffset: [-16, 18, 12],
    sunMult: 0.66,
    ambientMult: 0.42,
    hemiMult: 0.46,
    underlightColor: '#664ba1',
    underlightIntensity: 0.42,
    fogNear: 30,
    fogFar: 88,
  },
  volcanic_caldera: {
    sky: DUNGEONS.volcanic_caldera.skyColor,
    sun: DUNGEONS.volcanic_caldera.sunColor,
    ambient: '#785143',
    hemiSky: DUNGEONS.volcanic_caldera.hemiSky,
    hemiGround: '#2e140e',
    sunOffset: [18, 15, -12],
    sunMult: 0.7,
    ambientMult: 0.42,
    hemiMult: 0.46,
    underlightColor: '#ff5417',
    underlightIntensity: 1.45,
    fogNear: 30,
    fogFar: 88,
  },
};

/**
 * Smoothly transitions regional sky, low-angle directional sun (with soft real-time shadows),
 * ambient/hemisphere fill, and volcanic lava underlighting as the party crosses frontiers.
 */
const ultDimBgColor = new THREE.Color('#071133');

function RegionalLightingRig({
  atmosphere,
  mode,
  battle,
}: {
  atmosphere: RegionAtmosphereSpec;
  mode: RpgMode;
  battle: BattleState | null;
}) {
  const {scene, camera} = useThree();
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const underRef = useRef<THREE.DirectionalLight>(null);
  const curOffsetRef = useRef(new THREE.Vector3(...atmosphere.sunOffset));
  const bgColorRef = useRef(new THREE.Color(atmosphere.sky));

  useEffect(() => {
    if (!scene.background) {
      scene.background = bgColorRef.current.clone();
    }
  }, [scene]);

  useFrame(({clock}, delta) => {
    const dt = Math.min(delta, 0.08);
    const ultDim =
      mode === 'BATTLE' ? computeUltimateDimFactor(battle?.vfx) : 0;
    const blend = Math.min(1, dt * (ultDim > 0.01 ? 14 : 5.2));

    // Smooth sky background blend (dramatically dims to midnight royal blue during Level-4 Signature Cast)
    tempColorTarget.set(atmosphere.sky);
    if (ultDim > 0.001) {
      tempColorTarget.lerp(ultDimBgColor, ultDim * 0.78);
    }
    bgColorRef.current.lerp(tempColorTarget, blend);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(bgColorRef.current);
    } else {
      scene.background = bgColorRef.current.clone();
    }

    // Smooth ambient & hemisphere mood blend (dims arena ambient dramatically during Level-4 Cut-In!)
    const ambDimMult = 1 - ultDim * 0.74;
    const hemiDimMult = 1 - ultDim * 0.72;
    const sunDimMult = 1 - ultDim * 0.62;

    const amb = ambientRef.current;
    if (amb) {
      tempColorTarget.set(atmosphere.ambient);
      amb.color.lerp(tempColorTarget, blend);
      const targetAmb =
        getConfig('ambientIntensity') * atmosphere.ambientMult * ambDimMult;
      amb.intensity = THREE.MathUtils.lerp(amb.intensity, targetAmb, blend);
    }

    const hemi = hemiRef.current;
    if (hemi) {
      tempColorTarget.set(atmosphere.hemiSky);
      hemi.color.lerp(tempColorTarget, blend);
      tempColorTarget.set(atmosphere.hemiGround);
      hemi.groundColor.lerp(tempColorTarget, blend);
      const targetHemi =
        getConfig('hemiIntensity') * atmosphere.hemiMult * hemiDimMult;
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, targetHemi, blend);
    }

    // Low-angle real-time shadow-casting directional sun tracking the diorama camera
    const sun = sunRef.current;
    if (sun) {
      tempColorTarget.set(atmosphere.sun);
      sun.color.lerp(tempColorTarget, blend);
      const targetSun =
        getConfig('sunIntensity') * atmosphere.sunMult * sunDimMult;
      sun.intensity = THREE.MathUtils.lerp(sun.intensity, targetSun, blend);

      tempVecTarget.set(
        atmosphere.sunOffset[0],
        atmosphere.sunOffset[1],
        atmosphere.sunOffset[2],
      );
      curOffsetRef.current.lerp(tempVecTarget, blend);

      camera.getWorldDirection(sunForward);
      sunFocus
        .copy(camera.position)
        .addScaledVector(sunForward, SUN_FOCUS_DISTANCE);
      sunFocus.y = 0;

      sun.position.set(
        sunFocus.x + curOffsetRef.current.x,
        sunFocus.y + curOffsetRef.current.y,
        sunFocus.z + curOffsetRef.current.z,
      );
      sun.target.position.copy(sunFocus);
      sun.target.updateMatrixWorld();
    }

    // Glowing molten lava / ground bounce underlight (pulses gently in Cinder Ridge & Caldera)
    const under = underRef.current;
    if (under) {
      tempColorTarget.set(atmosphere.underlightColor);
      under.color.lerp(tempColorTarget, blend);
      const pulse =
        atmosphere.underlightIntensity > 0.5
          ? 0.9 + 0.1 * Math.sin(clock.getElapsedTime() * 3.1)
          : 1.0;
      const targetUnder = atmosphere.underlightIntensity * pulse;
      under.intensity = THREE.MathUtils.lerp(under.intensity, targetUnder, blend);
    }
  });

  return (
    <>
      <ambientLight
        ref={ambientRef}
        color={atmosphere.ambient}
        intensity={getConfig('ambientIntensity') * atmosphere.ambientMult}
      />
      <directionalLight
        ref={sunRef}
        intensity={getConfig('sunIntensity') * atmosphere.sunMult}
        color={atmosphere.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={0.5}
        shadow-camera-far={110}
        shadow-camera-left={-SUN_SHADOW_EXTENT}
        shadow-camera-right={SUN_SHADOW_EXTENT}
        shadow-camera-top={SUN_SHADOW_EXTENT}
        shadow-camera-bottom={-SUN_SHADOW_EXTENT}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-radius={1.8}
      />
      <hemisphereLight
        ref={hemiRef}
        color={atmosphere.hemiSky}
        groundColor={atmosphere.hemiGround}
        intensity={getConfig('hemiIntensity') * atmosphere.hemiMult}
      />
      {/* Upward ground-bounce / molten lava underlight (strongest in Cinder Ridge & Volcanic Caldera) */}
      <directionalLight
        ref={underRef}
        position={[0, -14, 4]}
        color={atmosphere.underlightColor}
        intensity={atmosphere.underlightIntensity}
      />
    </>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-zinc-950 text-zinc-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly error: Error | null}
> {
  state: {readonly error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.error(error);
    }
  }

  render() {
    if (this.state.error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(this.state.error.message ?? '')) {
        throw this.state.error;
      }
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

class PostProcessingErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly failed: boolean}
> {
  state: {readonly failed: boolean} = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch(error: Error): void {
    console.warn('Post-processing disabled due to WebGL context state:', error);
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function hasValidContextAttributes(gl: THREE.WebGLRenderer | null | undefined): boolean {
  try {
    const ctx = gl?.getContext?.();
    if (!ctx) return false;
    if (typeof ctx.isContextLost === 'function' && ctx.isContextLost()) {
      return false;
    }
    const attrs =
      typeof ctx.getContextAttributes === 'function'
        ? ctx.getContextAttributes()
        : null;
    return attrs != null && typeof attrs.alpha === 'boolean';
  } catch {
    return false;
  }
}

function SafePostProcessing() {
  const gl = useThree((state) => state.gl);
  const [canMount, setCanMount] = useState(() => hasValidContextAttributes(gl));

  useEffect(() => {
    setCanMount(hasValidContextAttributes(gl));
    const canvas = gl?.domElement;
    if (!canvas) return;
    const onLost = () => setCanMount(false);
    const onRestored = () => setCanMount(hasValidContextAttributes(gl));
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [gl]);

  if (!canMount) return null;

  return (
    <PostProcessingErrorBoundary>
      <EffectComposer multisampling={0}>
        {/* Selective HDR Bloom only (redundant Vignette pass removed — CSS storybook vignette frames the viewport with zero shader cost) */}
        <Bloom
          luminanceThreshold={1.38}
          luminanceSmoothing={0.22}
          intensity={0.42}
          mipmapBlur
        />
      </EffectComposer>
    </PostProcessingErrorBoundary>
  );
}

/**
 * Debounced viewport resize / orientationchange handler & WebGL cleanup controller:
 * 1. Updates camera aspect ratio, portrait-aware FOV, renderer size, and capped DPR (<= 2).
 * 2. Re-enforces strict `image-rendering: pixelated` on the WebGL canvas and
 *    `NearestFilter` (zero mipmaps, anisotropy 1) on every pixel-art texture in the scene.
 * 3. Flushes `gl.renderLists` whenever unmounting battle stages or switching regions/dungeons,
 *    and disposes transient scene resources on full teardown.
 */
function PixelViewportManager({
  mode,
  region,
  activeDungeon,
}: {
  readonly mode: RpgMode;
  readonly region: WorldRegionId;
  readonly activeDungeon: DungeonId | null;
}) {
  const {gl, camera, scene, setSize, setDpr, invalidate} = useThree();
  const prevTransitionKeyRef = useRef(
    `${mode}:${region}:${activeDungeon ?? 'ow'}`,
  );

  useEffect(() => {
    let timerId: number | null = null;

    const applyViewportAndPixelCrispness = () => {
      const canvas = gl?.domElement;
      if (!canvas) return;
      const parent = canvas.parentElement;
      const rect = parent?.getBoundingClientRect();
      const width = Math.max(
        1,
        Math.round(rect?.width || window.innerWidth || 1),
      );
      const height = Math.max(
        1,
        Math.round(rect?.height || window.innerHeight || 1),
      );
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      gl.setPixelRatio(dpr);
      gl.setSize(width, height, false);
      setDpr(dpr);
      setSize(width, height);

      if (camera instanceof THREE.PerspectiveCamera) {
        const aspect = width / Math.max(1, height);
        const baseFov = getConfig('fov');
        camera.aspect = aspect;
        camera.fov =
          aspect < 1
            ? Math.min(80, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45))
            : baseFov;
        camera.updateProjectionMatrix();
      }

      // Re-enforce strict pixelated CSS rendering & NearestFilter on every pixel texture
      canvas.style.imageRendering = 'pixelated';
      enforceNearestFilterOnScene(scene);
      invalidate();
    };

    const scheduleResize = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        applyViewportAndPixelCrispness();
      }, 120);
    };

    // Enforce immediately on mount
    applyViewportAndPixelCrispness();

    window.addEventListener('resize', scheduleResize, {passive: true});
    window.addEventListener('orientationchange', scheduleResize, {
      passive: true,
    });
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleResize, {passive: true});

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('resize', scheduleResize);
      window.removeEventListener('orientationchange', scheduleResize);
      vv?.removeEventListener('resize', scheduleResize);
    };
  }, [gl, camera, scene, setSize, setDpr, invalidate]);

  // Flush cached WebGLRenderLists & re-verify NearestFilter when unmounting battles or switching regions/dungeons
  useEffect(() => {
    const nextKey = `${mode}:${region}:${activeDungeon ?? 'ow'}`;
    if (nextKey !== prevTransitionKeyRef.current) {
      prevTransitionKeyRef.current = nextKey;
      try {
        gl.renderLists.dispose();
      } catch {
        // Ignore if WebGL context is already lost.
      }
      if (gl?.domElement) {
        gl.domElement.style.imageRendering = 'pixelated';
      }
      enforceNearestFilterOnScene(scene);
    }
  }, [gl, scene, mode, region, activeDungeon]);

  // Full scene teardown cleanup (e.g. when remounting <Game key={gameKey} />)
  useEffect(() => {
    return () => {
      disposeAllBattleBackdrops();
      disposeTransientObjectTree(scene);
      try {
        gl.renderLists.dispose();
      } catch {
        // Ignore if renderer already disposed.
      }
    };
  }, [gl, scene]);

  return null;
}

function CanvasSleepInvalidator({
  paused,
  visible,
}: {
  readonly paused: boolean;
  readonly visible: boolean;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const clock = useThree((state) => state.clock);
  const frameloop = useThree((state) => state.frameloop);
  const maxElapsedRef = useRef(0);
  const prevFrameloopRef = useRef(frameloop);

  useFrame((state, delta) => {
    const frameClock = state?.clock;
    if (typeof frameClock?.elapsedTime !== 'number') return;
    if (frameClock.elapsedTime < maxElapsedRef.current) {
      const safeDelta = Number.isFinite(delta)
        ? Math.min(Math.max(delta, 0), 0.1)
        : 0;
      frameClock.elapsedTime = maxElapsedRef.current + safeDelta;
    }
    maxElapsedRef.current = frameClock.elapsedTime;
  }, -100);

  useEffect(() => {
    if (
      typeof clock?.elapsedTime === 'number' &&
      clock.elapsedTime < maxElapsedRef.current
    ) {
      clock.elapsedTime = maxElapsedRef.current;
    }
    const prevFrameloop = prevFrameloopRef.current;
    prevFrameloopRef.current = frameloop;
    if (!visible || frameloop === 'never' || typeof invalidate !== 'function') {
      return;
    }
    if (paused || prevFrameloop !== 'always') {
      invalidate();
    }
    if (!paused) return;
    const canvas = gl?.domElement;
    if (!canvas) return;
    const handleContextRestored = () => invalidate();
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [clock, frameloop, gl, invalidate, paused, visible]);

  return null;
}

const STATIC_CAMERA_CONFIG = {
  fov: getConfig('fov'),
  near: 0.1,
  far: 920,
  position: [
    getConfig('cameraX'),
    getConfig('cameraY'),
    getConfig('cameraZ') + PLAYER_SPAWN_POS[2],
  ] as [number, number, number],
};

const STATIC_SCENE_CONFIG = {
  background: new THREE.Color(getConfig('backgroundColor')),
};

export function Game({
  gameState,
  externalInputRef,
  touchRef,
  showTouchControls,
  isGameMenuOpen,
  isHowToPlayOpen,
  assistOnRef,
  sprintToggleRef,
  mode,
  region,
  activeDungeon,
  unlockedDungeonDoors,
  activatedDungeonSwitches,
  solvedDungeonVaults,
  openedSecretWalls,
  usedDungeonSprings,
  defeatedMiniBosses,
  party,
  battle,
  battleSpeed,
  highlightedBattleEnemyIdx,
  previewSkill = null,
  highContrastWeakness = false,
  onFootstep,
  defeatedBosses,
  bossRushUnlocked = false,
  bossRushCleared = false,
  canPromote,
  openedChests,
  usedCampfires,
  claimedShrines,
  sideQuests,
  inspectedMonoliths,
  defeatedSecretBosses,
  discoveredCampfires,
  discoveredTowns,
  shipUnlocked,
  airshipUnlocked,
  activeVehicle,
  shipPos,
  airshipPos,
  playerPosRef,
  nearbyInteractable,
  onNearbyChange,
  onRegionChange,
  onDungeonRoomChange,
  onDangerChange,
  onInteract,
  onBoardVehicle,
  onVehicleAction,
  onVehicleStatusChange,
  onStepDungeonSwitch,
  onDungeonHazardHit,
  onDiscoverCampfire,
  onDiscoverTown,
  onTriggerEncounter,
  onEngageRoamingElite,
  onSelectBattleEnemy,
  onHoverBattleEnemy,
  sceneSpawn,
  teleportRequest,
  dangerResetRequest,
  dungeonGateFocus,
  puzzleResetPulse,
}: GameProps) {
  const atmosphere =
    REGION_ATMOSPHERE[activeDungeon ?? region] ?? REGION_ATMOSPHERE.town;
  const containerRef = useRef<HTMLDivElement>(null);
  const enemyPlateElsRef = useRef<Array<HTMLButtonElement | null>>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const vfxFloatElRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const isPageVisible = usePageVisibility();

  const pgWindow =
    typeof window !== 'undefined' ? (window as PlaygroundWindow) : undefined;
  const isHeadlessRenderThrottled =
    pgWindow?.__PLAYGROUND_RENDER_ON_CAPTURE__ === true ||
    typeof pgWindow?.__PLAYGROUND_WRAP_WEBGL_RENDERER__ === 'function';

  const isMenuPaused = isGameMenuOpen || isHowToPlayOpen;
  const isPlaying = gameState.status === 'PLAYING' && !isMenuPaused;
  const showWorldLabels =
    gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen;
  const isSelectingBattleEnemy = Boolean(
    battle &&
      battle.phase === 'SELECT_TARGET' &&
      (battle.pendingAction?.type === 'attack' ||
        (battle.pendingAction?.type === 'skill' &&
          battle.pendingAction.skill.target === 'single_enemy')),
  );

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const context =
          !defaultProps.context &&
          defaultProps.canvas instanceof HTMLCanvasElement
            ? (defaultProps.canvas.getContext('webgl2', {
                alpha: false,
                antialias: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }) ?? undefined)
            : undefined;
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          ...(context ? {context} : {}),
          alpha: false,
          antialias: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.94;
        renderer.domElement.style.imageRendering = 'pixelated';
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [],
  );

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      data-game-viewport="true"
      className="relative w-full h-full canvas-wrapper outline-none">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            frameloop={
              !isPageVisible
                ? 'never'
                : isMenuPaused && !isHeadlessRenderThrottled
                  ? 'demand'
                  : 'always'
            }
            shadows
            dpr={[1, 2]}
            style={{imageRendering: 'pixelated'}}
            camera={STATIC_CAMERA_CONFIG}
            gl={createGlRenderer}
            scene={STATIC_SCENE_CONFIG}>
            <CanvasSleepInvalidator
              paused={isMenuPaused}
              visible={isPageVisible}
            />
            <PixelViewportManager
              mode={mode}
              region={region}
              activeDungeon={activeDungeon}
            />
            <Suspense fallback={null}>
              {/* Low-Angle Real-Time Shadow Sun + Per-Region Lighting Mood & Lava Underlight */}
              <RegionalLightingRig
                atmosphere={atmosphere}
                mode={mode}
                battle={battle}
              />

              <Physics
                key={activeDungeon ?? 'overworld'}
                gravity={[0, getConfig('gravity'), 0]}
                paused={!isPlaying || mode !== 'EXPLORE'}
                timeStep={1 / 60}
                interpolate={false}>
                {activeDungeon ? (
                  <DungeonEnvironment
                    key={activeDungeon}
                    dungeonId={activeDungeon}
                    unlockedDungeonDoors={unlockedDungeonDoors}
                    activatedSwitches={activatedDungeonSwitches}
                    solvedDungeonVaults={solvedDungeonVaults}
                    openedSecretWalls={openedSecretWalls}
                    usedDungeonSprings={usedDungeonSprings}
                    bossDefeated={defeatedBosses.includes(
                      DUNGEONS[activeDungeon].region,
                    )}
                    defeatedMiniBosses={defeatedMiniBosses}
                    openedChests={openedChests}
                    nearbyId={nearbyInteractable?.id ?? null}
                    showLabels={showWorldLabels && mode === 'EXPLORE'}
                    showTouchControls={showTouchControls}
                    paused={!isPlaying || mode !== 'EXPLORE'}
                    gateUnlockEvent={dungeonGateFocus}
                    puzzleResetPulse={puzzleResetPulse}
                    onSelectInteractable={(def) => {
                      if (isPlaying && mode === 'EXPLORE') {
                        onInteract(def);
                      }
                    }}
                  />
                ) : (
                  <WorldEnvironment
                    nearbyId={nearbyInteractable?.id ?? null}
                    defeatedBosses={defeatedBosses}
                    defeatedMiniBosses={defeatedMiniBosses}
                    bossRushUnlocked={bossRushUnlocked}
                    bossRushCleared={bossRushCleared}
                    canPromote={canPromote}
                    openedChests={openedChests}
                    usedCampfires={usedCampfires}
                    claimedShrines={claimedShrines}
                    sideQuests={sideQuests}
                    inspectedMonoliths={inspectedMonoliths}
                    defeatedSecretBosses={defeatedSecretBosses}
                    shipUnlocked={shipUnlocked}
                    airshipUnlocked={airshipUnlocked}
                    activeVehicle={activeVehicle}
                    shipPos={shipPos}
                    airshipPos={airshipPos}
                    region={region}
                    fogColor={atmosphere.sky}
                    fogNear={atmosphere.fogNear}
                    fogFar={atmosphere.fogFar}
                    sunColor={atmosphere.sun}
                    showLabels={showWorldLabels && mode === 'EXPLORE'}
                    showTouchControls={showTouchControls}
                    paused={isMenuPaused}
                    onSelectInteractable={(def) => {
                      if (isPlaying && mode === 'EXPLORE') {
                        onInteract(def);
                      }
                    }}
                    onEngageRoamingElite={(elite) => {
                      if (isPlaying && mode === 'EXPLORE') {
                        onEngageRoamingElite?.(elite);
                      }
                    }}
                    onBoardVehicle={(v) => {
                      if (isPlaying && mode === 'EXPLORE') {
                        onBoardVehicle(v);
                      }
                    }}
                  />
                )}
                <PartyExplorerRig
                  inputRef={inputRef}
                  touchRef={touchRef}
                  assistOnRef={assistOnRef}
                  sprintToggleRef={sprintToggleRef}
                  playerPosRef={playerPosRef}
                  enabled={isPlaying}
                  isStartScreen={gameState.status === 'START'}
                  mode={mode}
                  activeDungeon={activeDungeon}
                  unlockedDungeonDoors={unlockedDungeonDoors}
                  activatedDungeonSwitches={activatedDungeonSwitches}
                  solvedDungeonVaults={solvedDungeonVaults}
                  openedSecretWalls={openedSecretWalls}
                  defeatedMiniBosses={defeatedMiniBosses}
                  party={party}
                  battle={battle}
                  defeatedBosses={defeatedBosses}
                  bossRushUnlocked={bossRushUnlocked}
                  sideQuests={sideQuests}
                  discoveredCampfires={discoveredCampfires}
                  discoveredTowns={discoveredTowns}
                  shipUnlocked={shipUnlocked}
                  airshipUnlocked={airshipUnlocked}
                  activeVehicle={activeVehicle}
                  shipPos={shipPos}
                  airshipPos={airshipPos}
                  onNearbyChange={onNearbyChange}
                  onRegionChange={onRegionChange}
                  onDungeonRoomChange={onDungeonRoomChange}
                  onDangerChange={onDangerChange}
                  onInteract={onInteract}
                  onVehicleAction={onVehicleAction}
                  onVehicleStatusChange={onVehicleStatusChange}
                  onStepDungeonSwitch={onStepDungeonSwitch}
                  onDungeonHazardHit={onDungeonHazardHit}
                  onDiscoverCampfire={onDiscoverCampfire}
                  onDiscoverTown={onDiscoverTown}
                  onTriggerEncounter={onTriggerEncounter}
                  onEngageRoamingElite={onEngageRoamingElite}
                  onFootstep={onFootstep}
                  sceneSpawn={sceneSpawn}
                  teleportRequest={teleportRequest}
                  dangerResetRequest={dangerResetRequest}
                  dungeonGateFocus={dungeonGateFocus}
                />
              </Physics>

              {mode === 'BATTLE' && battle && (
                <BattleArena3D
                  party={party}
                  battle={battle}
                  activeDungeon={activeDungeon}
                  battleSpeed={battleSpeed}
                  highlightedEnemyIdx={highlightedBattleEnemyIdx}
                  previewSkill={previewSkill}
                  showLabels={showWorldLabels}
                  paused={!isPlaying}
                  enemyPlateElsRef={enemyPlateElsRef}
                  vfxFloatElRef={vfxFloatElRef}
                  onSelectEnemy={onSelectBattleEnemy}
                  onHoverEnemy={onHoverBattleEnemy}
                />
              )}

              <SafePostProcessing />
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
      {/* Screen-Clamped & Collision-Avoided Spaced Overhead Enemy Status Cards + Floating Damage Callout */}
      {mode === 'BATTLE' && battle && showWorldLabels && (
        <div className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
          {battle.enemies.map((enemy, i) => {
            if (enemy.hp <= 0) return null;
            const hpPct = Math.max(
              0,
              Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100),
            );
            const isHighlighted = highlightedBattleEnemyIdx === i;
            const setupTags = getEnemyActiveSetupTags(enemy);
            const shieldPreview = getSkillShieldBreakPreview(
              previewSkill,
              enemy,
            );
            const willAbsorb = Boolean(
              previewSkill &&
                (previewSkill.kind === 'magic' ||
                  previewSkill.kind === 'physical') &&
                previewSkill.element &&
                enemy.absorbs?.includes(previewSkill.element),
            );
            const crystalWarded =
              enemy.templateId === 'overlord_boss' &&
              enemy.phase === 2 &&
              hasLivingAbyssalCrystals(battle.enemies);
            return (
              <button
                key={enemy.uid}
                type="button"
                ref={(el) => {
                  enemyPlateElsRef.current[i] = el;
                }}
                onMouseEnter={() => onHoverBattleEnemy(i)}
                onMouseLeave={() => onHoverBattleEnemy(null)}
                onClick={() => {
                  if (isSelectingBattleEnemy) onSelectBattleEnemy(i);
                }}
                style={{opacity: 0, willChange: 'transform'}}
                className={`absolute top-0 left-0 flex flex-col gap-0.5 min-w-[104px] max-w-[144px] sm:min-w-[138px] sm:max-w-[196px] rounded-[4px] bg-gradient-to-b px-1.5 sm:px-2 py-1 border-2 font-pixel-ui text-left shadow-[2px_2px_0_#04081c] transition-opacity duration-100 ${
                  enemy.phase === 2
                    ? 'from-[#5e1446]/95 to-[#1c0621]/95'
                    : 'from-[#183894]/95 to-[#07113d]/95'
                } ${
                  isHighlighted
                    ? 'border-[#fde047] ring-1 ring-[#fde047] cursor-pointer'
                    : shieldPreview.cracks > 0
                      ? 'border-[#fde047] ring-1 ring-[#38bdf8]'
                      : enemy.brokenTurns > 0
                        ? 'border-red-300'
                        : enemy.chargingSpecial
                          ? enemy.phase === 2
                            ? 'border-[#ff2e63] ring-1 ring-[#fde047]'
                            : 'border-amber-300'
                          : enemy.phase === 2
                            ? 'border-fuchsia-300'
                            : isSelectingBattleEnemy
                              ? 'border-[#fde047] cursor-pointer'
                              : 'border-[#dbe7ff]/90'
                }`}>
                {/* Row 1: Enemy Name + Phase/Charge Badge + SHIELD Count & Turn Counter */}
                <div className="flex items-center justify-between gap-1.5 leading-none min-w-0">
                  <span className="flex items-center gap-1 min-w-0">
                    {enemy.phase === 2 && (
                      <span
                        title={`Phase 2: ${enemy.phase2Title ?? 'Awakened'}`}
                        className="px-1 py-0 rounded-[2px] bg-[#ff2e63] text-[#fef08a] border border-[#fde047] text-[7.5px] font-bold leading-tight shrink-0 [text-shadow:none]">
                        P2
                      </span>
                    )}
                    {enemy.supportRole && (
                      <span
                        title={
                          enemy.supportRole === 'healer'
                            ? 'Support Healer: heals wounded allies'
                            : 'Support Buffer: restores ally Shields'
                        }
                        className="px-1 py-0 rounded-[2px] bg-emerald-950 text-emerald-200 border border-emerald-400 text-[6.5px] font-bold leading-tight shrink-0">
                        {enemy.supportRole === 'healer' ? 'HEAL' : 'BUFF'}
                      </span>
                    )}
                    <span
                      className={`text-[9.5px] sm:text-[10.5px] font-bold truncate ${
                        isHighlighted ? 'text-[#fde047]' : 'text-white'
                      }`}>
                      {enemy.name}
                    </span>
                  </span>
                  <span
                    title={
                      crystalWarded
                        ? 'Shields protected by floating Abyssal Crystals!'
                        : enemy.brokenTurns > 0
                          ? `SHIELD BROKEN (${enemy.brokenTurns} turn${enemy.brokenTurns === 1 ? '' : 's'} remaining · 1.35x DMG)`
                          : `Shields: ${enemy.shields}/${enemy.maxShields}`
                    }
                    className={`inline-flex items-center gap-0.5 rounded-[2px] px-1 py-[1px] text-[8.5px] sm:text-[9px] font-bold leading-none shrink-0 tabular-nums ${
                      highContrastWeakness
                        ? 'border-2 shadow-[0_0_0_1px_#000000] '
                        : 'border '
                    }${
                      crystalWarded
                        ? 'bg-fuchsia-950/95 border-fuchsia-300 text-fuchsia-200'
                        : enemy.brokenTurns > 0
                          ? 'bg-red-950/90 border-red-300 text-red-200'
                          : shieldPreview.willBreak
                            ? 'bg-amber-900/95 border-[#fde047] text-[#fde047] animate-pulse'
                            : highContrastWeakness
                              ? 'bg-[#020512] border-[#fde047] text-white'
                              : 'bg-[#060f38] border-sky-300/80 text-sky-100'
                    }`}>
                    <PixelShieldIcon broken={enemy.brokenTurns > 0} size={highContrastWeakness ? 11 : 9} />
                    <span>
                      {crystalWarded
                        ? 'WARD'
                        : enemy.brokenTurns > 0
                          ? `BRK ${enemy.brokenTurns}`
                          : enemy.shields}
                    </span>
                  </span>
                </div>

                {/* Row 2: Crisp HP Bar + Numeric HP Readout */}
                <div className="flex items-center gap-1.5 leading-none">
                  <div className="flex-1 h-1.5 sm:h-2 rounded-[2px] bg-[#050a22] border border-[#546ba6] overflow-hidden min-w-[44px]">
                    <div
                      className={`h-full transition-all duration-200 ${
                        enemy.brokenTurns > 0
                          ? 'bg-orange-400'
                          : enemy.isBoss
                            ? 'bg-amber-400'
                            : 'bg-red-500'
                      }`}
                      style={{width: `${hpPct}%`}}
                    />
                  </div>
                  <span className="text-[8.5px] sm:text-[9.5px] font-bold text-[#fef08a] tabular-nums shrink-0">
                    {enemy.hp}/{enemy.maxHp}
                  </span>
                </div>

                {/* Row 3 (When Applicable): Elemental Weakness Icons (flashing on skill preview) + Shield Crack Badge + Turn-Counted Status Pips */}
                {(enemy.weaknesses.length > 0 ||
                  enemy.chargingSpecial ||
                  setupTags.length > 0 ||
                  shieldPreview.cracks > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5 border-t border-white/15 leading-none">
                    {enemy.weaknesses.length > 0 ? (
                      <span
                        title="Elemental Weaknesses"
                        className="inline-flex items-center gap-0.5">
                        <span className="text-[7px] font-bold text-amber-200/90 uppercase mr-0.5">
                          WK
                        </span>
                        {enemy.weaknesses.map((w) => {
                          const matchPreview =
                            previewSkill?.element === w &&
                            shieldPreview.matchesWeakness;
                          return (
                            <span
                              key={w}
                              className={
                                matchPreview
                                  ? 'inline-flex rounded-[2px] ring-2 ring-[#fde047] bg-[#000000] scale-125 animate-pulse p-[1px]'
                                  : highContrastWeakness
                                    ? 'inline-flex rounded-[2px] bg-[#020512] border border-white ring-1 ring-black p-[1.5px]'
                                    : 'inline-flex'
                              }>
                              <ElementPixelIcon
                                element={w}
                                size={highContrastWeakness ? 11 : 9}
                              />
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="inline-flex flex-wrap items-center gap-0.5">
                      {willAbsorb && (
                        <span
                          title="This element heals the enemy!"
                          className="px-1 py-0 rounded-[2px] border bg-emerald-950 border-emerald-300 text-emerald-200 text-[7px] font-bold leading-tight shrink-0 animate-pulse">
                          +ABSORB!
                        </span>
                      )}
                      {enemy.crystalsBrokenBurst && (
                        <span
                          title="Abyssal Crystals shattered — taking 1.5x burst damage!"
                          className="px-1 py-0 rounded-[2px] border bg-amber-900 border-[#fde047] text-[#fde047] text-[7px] font-bold leading-tight shrink-0">
                          1.5x BURST
                        </span>
                      )}
                      {!crystalWarded && shieldPreview.cracks > 0 && (
                        <span
                          className={`px-1 py-0 rounded-[2px] border text-[7px] font-bold leading-tight shrink-0 tabular-nums animate-pulse ${
                            shieldPreview.willBreak
                              ? 'bg-[#b45309] border-[#fde047] text-[#fef08a]'
                              : 'bg-[#0c4a6e] border-[#7dd3fc] text-[#e0f2fe]'
                          }`}>
                          {shieldPreview.willBreak
                            ? 'BREAK!'
                            : `-${shieldPreview.cracks} Shield${shieldPreview.cracks > 1 ? 's' : ''}`}
                        </span>
                      )}
                      {enemy.chargingSpecial && (
                        <span
                          title="Charging Boss AoE"
                          className="rounded-[2px] bg-amber-900 border border-[#fde047] px-1 py-0 text-[7px] font-bold text-[#fde047] animate-pulse">
                          ⚡CHG
                        </span>
                      )}
                      {setupTags.map((tag) => {
                        const meta = COMBO_SETUP_META[tag];
                        const turns =
                          tag === 'venom'
                            ? Math.max(
                                enemy.poisonTurns,
                                enemy.setupTags?.venom ?? 0,
                              )
                            : (enemy.setupTags?.[tag] ?? 0);
                        return (
                          <span
                            key={`pip-${tag}`}
                            title={`${meta.label}: ${turns} turn${turns === 1 ? '' : 's'} remaining`}
                            className={`px-1 py-0 rounded-[2px] border text-[7px] font-bold leading-tight shrink-0 tabular-nums ${meta.bgCls} ${meta.borderCls}`}>
                            {meta.short}
                            {turns > 0 ? ` ${turns}` : ''}
                          </span>
                        );
                      })}
                    </span>
                  </div>
                )}
              </button>
            );
          })}

          {/* Viewport-Clamped Floating Impact / Heal Number */}
          <div
            ref={vfxFloatElRef}
            style={{opacity: 0, willChange: 'transform, opacity'}}
            className="pointer-events-none absolute top-0 left-0 flex flex-col items-center text-center max-w-[min(86vw,260px)] transition-opacity duration-200">
            {battle.vfx?.impactTag && (
              <span
                className={`mb-0.5 px-1.5 py-0.5 rounded-[3px] border font-pixel-title text-[8px] leading-tight whitespace-normal break-words shadow-[2px_2px_0_#070b1f] ${
                  battle.vfx.impactTag === 'PHASE2'
                    ? 'bg-[#701a4e] text-[#fde047] border-[#fde047]'
                    : battle.vfx.impactTag === 'ABSORB'
                      ? 'bg-emerald-950 text-[#4ade80] border-[#4ade80]'
                      : battle.vfx.impactTag === 'SHIFT'
                        ? 'bg-sky-950 text-[#fde047] border-[#38bdf8]'
                        : battle.vfx.text.includes('CHARGE DISRUPTED')
                          ? 'bg-[#7c1d1d] text-[#fde047] border-[#fde047]'
                          : battle.vfx.comboName
                            ? 'bg-[#1a3d8f] text-[#fde047] border-[#fde047]'
                            : 'bg-[#1d3c99] text-[#fde047] border-white'
                }`}>
                {battle.vfx.impactTag === 'PHASE2'
                  ? `PHASE 2: ${(battle.vfx.phaseShiftTitle ?? 'AWAKENED').toUpperCase()}!`
                  : battle.vfx.impactTag === 'ABSORB'
                    ? '+HP ABSORB!'
                    : battle.vfx.impactTag === 'SHIFT'
                      ? 'AFFINITY SHIFT!'
                      : battle.vfx.text.includes('CHARGE DISRUPTED')
                        ? 'CHARGE DISRUPTED!'
                        : battle.vfx.comboName
                          ? `★ ${battle.vfx.comboName.toUpperCase()}!`
                          : battle.vfx.impactTag === 'ULTIMATE'
                            ? 'ULTIMATE!'
                            : battle.vfx.impactTag === 'BREAK'
                              ? battle.vfx.text.includes('SHIELD BREAK')
                                ? 'SHIELD BREAK!'
                                : 'WEAKNESS!'
                              : battle.vfx.impactTag === 'COMBO'
                                ? 'COMBO!'
                                : 'CRITICAL!'}
              </span>
            )}
            {battle.vfx && (
              <div
                className={`font-pixel-title drop-shadow-[2px_2px_0_#090b16] ${
                  battle.vfx.impactTier === 'heavy'
                    ? 'text-sm sm:text-base'
                    : 'text-xs sm:text-sm'
                }`}
                style={{color: battle.vfx.textColor}}>
                {battle.vfx.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Soft dark storybook vignette framing the outer viewport edges (center playable band stays 100% bright & clear) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(ellipse 76% 74% at 50% 50%, rgba(8, 10, 18, 0) 64%, rgba(8, 10, 18, 0.24) 84%, rgba(6, 7, 14, 0.56) 100%)',
        }}
      />

      {/* Subtle miniature diorama tilt-shift blur restricted strictly to the far top horizon & very bottom edge — center 84% playable band stays 100% razor-sharp! */}
      {(mode === 'EXPLORE' || gameState.status === 'START') && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[8.5%] z-10"
            style={{
              backdropFilter: 'blur(1.8px)',
              WebkitBackdropFilter: 'blur(1.8px)',
              maskImage:
                'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.45) 48%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.45) 48%, transparent 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[7.5%] z-10"
            style={{
              backdropFilter: 'blur(1.6px)',
              WebkitBackdropFilter: 'blur(1.6px)',
              maskImage:
                'linear-gradient(to top, black 0%, rgba(0,0,0,0.4) 45%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to top, black 0%, rgba(0,0,0,0.4) 45%, transparent 100%)',
            }}
          />
        </>
      )}
    </div>
  );
}
