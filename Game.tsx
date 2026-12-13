// tslint:disable
/* eslint-disable */
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer, Vignette} from '@react-three/postprocessing';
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
import {BattleArena3D} from './BattleArena3D';
import {
  getConfig,
  SETTLEMENTS,
  TOWN_AND_WORLD_INTERACTABLES,
} from './constants';
import {DungeonEnvironment} from './DungeonEnvironment';
import {DUNGEONS, getBossSealProgress, isDungeonTileSafe} from './dungeons';
import {HeroVisual} from './HeroVisual';
import {InputSnapshot, useInput} from './input';
import {
  ElementPixelIcon,
  getVehiclePixelSprites,
  PixelShieldIcon,
} from './pixelSprites';
import {approach, shapeStick, type TouchState} from './TouchControls';
import type {
  BattleState,
  DungeonId,
  HeroMember,
  InteractableDef,
  PlayerMapPos,
  RpgMode,
  SecretBossId,
  SideQuestId,
  TeleportRequest,
  VehicleId,
  WorldRegionId,
} from './types';
import {isBodyAlive, toVec3} from './utils';
import {GameState, usePageVisibility} from './utils/helper';
import {WorldEnvironment} from './WorldEnvironment';
import {
  BATTLE_ARENA_X,
  canAirshipLand,
  canSailAt,
  canWalkOnFoot,
  findDockBeachPoint,
  getOverworldRegion,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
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
const BREADCRUMB_SIZE = 72;
const tempColorTarget = new THREE.Color();
const tempVecTarget = new THREE.Vector3();
const DUST_COUNT = 22;
const dustDummy = new THREE.Object3D();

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
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  assistOnRef: MutableRefObject<boolean>;
  sprintToggleRef: MutableRefObject<boolean>;
  mode: RpgMode;
  region: WorldRegionId;
  activeDungeon: DungeonId | null;
  unlockedDungeonDoors: string[];
  activatedDungeonSwitches: string[];
  openedSecretWalls: string[];
  usedDungeonSprings: string[];
  defeatedMiniBosses: string[];
  party: HeroMember[];
  battle: BattleState | null;
  battleSpeed: 1 | 2;
  defeatedBosses: number[];
  isPartyPromoted: boolean;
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
  onDangerChange: (pct: number) => void;
  onInteract: (def: InteractableDef) => void;
  onBoardVehicle: (v: 'ship' | 'airship') => void;
  onVehicleAction: () => void;
  onVehicleStatusChange: (st: {canDockBeach: boolean; canLandGrass: boolean}) => void;
  onStepDungeonSwitch: (dungeonId: DungeonId, switchId: string) => void;
  onDiscoverCampfire: (id: string) => void;
  onDiscoverTown: (id: string) => void;
  onTriggerEncounter: (
    regionNum: 1 | 2 | 3,
    dungeonId?: DungeonId,
    biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  ) => void;
  onSelectBattleEnemy: (enemyIdx: number) => void;
  teleportRequest: TeleportRequest;
}

function isSafeRegion(r: WorldRegionId): boolean {
  return (
    r === 'town' ||
    r === 'briargate' ||
    r === 'port_mire' ||
    r === 'ashenwatch' ||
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
  openedSecretWalls: string[];
  defeatedMiniBosses: string[];
  party: HeroMember[];
  battle: BattleState | null;
  defeatedBosses: number[];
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
  onDangerChange: (pct: number) => void;
  onInteract: (def: InteractableDef) => void;
  onVehicleAction: () => void;
  onVehicleStatusChange: (st: {canDockBeach: boolean; canLandGrass: boolean}) => void;
  onStepDungeonSwitch: (dungeonId: DungeonId, switchId: string) => void;
  onDiscoverCampfire: (id: string) => void;
  onDiscoverTown: (id: string) => void;
  onTriggerEncounter: (
    regionNum: 1 | 2 | 3,
    dungeonId?: DungeonId,
    biome?: 'standard' | 'ocean' | 'frostpeak' | 'atoll',
  ) => void;
  teleportRequest: TeleportRequest;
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
  openedSecretWalls,
  defeatedMiniBosses,
  party,
  battle,
  defeatedBosses,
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
  onDangerChange,
  onInteract,
  onVehicleAction,
  onVehicleStatusChange,
  onStepDungeonSwitch,
  onDiscoverCampfire,
  onDiscoverTown,
  onTriggerEncounter,
  teleportRequest,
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

  const initialSpawn = useRef<[number, number, number]>([
    Number.isFinite(playerPosRef.current.x)
      ? playerPosRef.current.x
      : PLAYER_SPAWN_POS[0],
    0,
    Number.isFinite(playerPosRef.current.z)
      ? playerPosRef.current.z
      : PLAYER_SPAWN_POS[2],
  ]);

  const player = useRef({
    pos: new THREE.Vector3(
      initialSpawn.current[0],
      0,
      initialSpawn.current[2],
    ),
    rotY: playerPosRef.current.rotY ?? 0,
    vx: 0,
    vz: 0,
  });

  // Trail buffer for the 3 party companions walking smoothly behind the leader
  const trailRef = useRef(
    Array.from({length: BREADCRUMB_SIZE}, (_, i) => ({
      x: initialSpawn.current[0],
      z: initialSpawn.current[2] + i * 0.08,
      rotY: playerPosRef.current.rotY ?? 0,
    })),
  );
  const trailHeadRef = useRef(0);
  const lastTrailPosRef = useRef(
    new THREE.Vector3(initialSpawn.current[0], 0, initialSpawn.current[2]),
  );

  const nearbyIdRef = useRef<string | null>(null);
  const nearbyDefRef = useRef<InteractableDef | null>(null);
  const regionRef = useRef<WorldRegionId>(
    activeDungeon ??
      getOverworldRegion(initialSpawn.current[0], initialSpawn.current[2]),
  );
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
  const prevTeleportRef = useRef(teleportRequest.token);
  const prevModeRef = useRef<RpgMode>(mode);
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
    const destX = teleportRequest.x;
    const destZ = teleportRequest.z;
    const body = bodyRef.current;
    if (body && isBodyAlive(body)) {
      body.setTranslation(
        {x: destX, y: activeVehicle === 'airship' ? 22 : 0.1, z: destZ},
        true,
      );
      body.setLinvel({x: 0, y: 0, z: 0}, true);
    }
    player.current.pos.set(destX, 0, destZ);
    player.current.rotY = 0;
    player.current.vx = 0;
    player.current.vz = 0;
    playerPosRef.current = {x: destX, z: destZ, rotY: 0};
    lastTrailPosRef.current.set(destX, 0, destZ);
    encounterCooldownRef.current = 2.0;
    dangerRef.current = 0;
    lastReportedDangerRef.current = 0;
    onDangerChange(0);
    for (let i = 0; i < BREADCRUMB_SIZE; i++) {
      trailRef.current[i] = {x: destX, z: destZ + i * 0.08, rotY: 0};
    }
    for (let i = 0; i < 3; i++) {
      const fGrp = followerRefs.current[i];
      if (fGrp) fGrp.position.set(destX, 0, destZ + (i + 1) * 1.1);
    }
  }, [teleportRequest, activeVehicle, onDangerChange, playerPosRef]);

  // Clear residual momentum whenever switching between Overworld & Indoor Dungeons
  useEffect(() => {
    player.current.vx = 0;
    player.current.vz = 0;
    nearbyIdRef.current = null;
    nearbyDefRef.current = null;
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

  // Brief encounter grace period when returning from battle
  useEffect(() => {
    if (prevModeRef.current === 'BATTLE' && mode === 'EXPLORE') {
      encounterCooldownRef.current = 2.6;
      dangerRef.current = 0;
      lastReportedDangerRef.current = 0;
      onDangerChange(0);
    }
    prevModeRef.current = mode;
  }, [mode, onDangerChange]);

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

    // 2. BATTLE CAMERA: Dramatic 3D diorama framing with heavy screen shake & hit-stop
    if (mode === 'BATTLE') {
      let shakeX = 0;
      let shakeY = 0;
      let punchZ = 0;
      if (battle?.vfx) {
        const vfx = battle.vfx;
        const ageMs = performance.now() - vfx.timestamp;
        const hitStopMs = vfx.hitStopMs ?? 0;
        const isHeavy = vfx.impactTier === 'heavy';

        // Trigger brief hit-stop & screen shake on all attacks and ALL heavy hits (Crits, Shield Breaks & Level-4 Ultimates including Mass Heal / Divine Bastion)
        if ((vfx.kind !== 'heal' && vfx.kind !== 'buff') || isHeavy) {
          if (hitStopMs > 0 && ageMs < hitStopMs) {
            // Crisp freeze-frame micro-jolt & dramatic punch-in on Crits / Shield Breaks / Level-4 Ultimates
            shakeX = ((Math.floor(ageMs / 18) % 2) * 2 - 1) * 0.18;
            shakeY = 0.08;
            punchZ = -0.58;
          } else {
            const postAge = Math.max(0, ageMs - hitStopMs) / 1000;
            const dur = isHeavy ? 0.38 : 0.24;
            if (postAge < dur) {
              const decay = 1 - postAge / dur;
              const amp = decay * decay * (isHeavy ? 0.54 : 0.2);
              shakeX = Math.sin(postAge * (isHeavy ? 118 : 90)) * amp;
              shakeY = Math.cos(postAge * (isHeavy ? 138 : 110)) * amp * 0.65;
              if (isHeavy) punchZ = -0.48 * decay;
            }
          }
        }
      }
      const bossFrameBoost = battle?.isBoss ? 1.16 : 1.0;
      const isPortrait = aspect < 1;
      // Lower heroic diorama camera angle so portrait screens frame heroes/monsters tightly
      // above the bottom battle UI while filling the upper vista with layered pixel-art parallax scenery
      const camY = isPortrait
        ? (battle?.isBoss ? 4.35 : 3.9) * bossFrameBoost
        : (battle?.isBoss ? 4.05 : 3.65) * bossFrameBoost;
      const camZ = isPortrait
        ? (aspect < 0.6 ? 15.6 : 13.4) * bossFrameBoost
        : 10.6 * bossFrameBoost;
      const lookY = isPortrait
        ? battle?.isBoss
          ? 2.45
          : 1.95
        : battle?.isBoss
          ? 2.15
          : 1.5;

      camDesired.set(
        BATTLE_ARENA_X + shakeX,
        camY + shakeY,
        camZ + punchZ,
      );
      if (Math.abs(camera.position.x - BATTLE_ARENA_X) > 40) {
        camera.position.copy(camDesired);
      } else {
        camera.position.lerp(
          camDesired,
          Math.min(1, (shakeX !== 0 ? 22 : 7) * dt),
        );
      }
      camLookAt.set(
        BATTLE_ARENA_X +
          (!isPortrait && battle?.isBoss ? 0.35 : 0) +
          shakeX * 0.3,
        lookY + shakeY * 0.25,
        -0.5,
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

    const wantsSprint =
      Boolean(actions?.sprint) || sprintToggleRef.current;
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
    const targetVx = lenSq > 0.002 ? moveDir.x * maxSpeed : 0;
    const targetVz = lenSq > 0.002 ? moveDir.z * maxSpeed : 0;
    const accelRate =
      lenSq > 0.002 ? getConfig('steerRate') : getConfig('steerReturnRate');

    p.vx = approach(p.vx, targetVx, accelRate, dt);
    p.vz = approach(p.vz, targetVz, accelRate, dt);

    const speedSq = p.vx * p.vx + p.vz * p.vz;
    const isMovingNow = enabled && mode === 'EXPLORE' && speedSq > 0.25;
    const isSprintingNow = isMovingNow && wantsSprint;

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
      // ON FOOT (Overworld + Indoor Dungeons) with Ocean & Mountain Ring boundary guard
      const curVel = body.linvel();
      let vxOut = enabled && mode === 'EXPLORE' ? p.vx : 0;
      let vzOut = enabled && mode === 'EXPLORE' ? p.vz : 0;

      if (!activeDungeon) {
        const curT = body.translation();
        const lookAhead = 0.62;
        const predX = curT.x + Math.sign(vxOut) * Math.min(lookAhead, Math.abs(vxOut * dt) + 0.38);
        const predZ = curT.z + Math.sign(vzOut) * Math.min(lookAhead, Math.abs(vzOut * dt) + 0.38);
        if (vxOut !== 0 && !canWalkOnFoot(predX, curT.z)) {
          vxOut = 0;
          p.vx = 0;
        }
        if (vzOut !== 0 && !canWalkOnFoot(curT.x, predZ)) {
          vzOut = 0;
          p.vz = 0;
        }
        if (vxOut !== 0 && vzOut !== 0 && !canWalkOnFoot(predX, predZ)) {
          // Slide cleanly along whichever axis remains valid instead of freezing diagonally
          if (Math.abs(vxOut) >= Math.abs(vzOut)) {
            vzOut = 0;
          } else {
            vxOut = 0;
          }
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
      if (t.y > 0.35 || t.y < -0.5) {
        body.setTranslation({x: t.x, y: 0.05, z: t.z}, true);
      }
      if (!activeDungeon && !canWalkOnFoot(t.x, t.z)) {
        body.setTranslation({x: p.pos.x, y: 0.08, z: p.pos.z}, true);
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      } else {
        movedDist = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
        p.pos.set(t.x, 0, t.z);
      }
    }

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

    // Record breadcrumb every 0.14m so 3 companions trail gracefully behind leader
    if (
      activeVehicle === 'none' &&
      Math.hypot(
        p.pos.x - lastTrailPosRef.current.x,
        p.pos.z - lastTrailPosRef.current.z,
      ) >= 0.14
    ) {
      trailHeadRef.current = (trailHeadRef.current + 1) % BREADCRUMB_SIZE;
      trailRef.current[trailHeadRef.current] = {
        x: p.pos.x,
        z: p.pos.z,
        rotY: p.rotY,
      };
      lastTrailPosRef.current.set(p.pos.x, 0, p.pos.z);
    }

    // Position trailing companions (slots 1, 2, 3) imperatively via refs
    if (activeVehicle === 'none') {
      const offsets = [11, 22, 33];
      for (let i = 0; i < 3; i++) {
        const fGrp = followerRefs.current[i];
        if (!fGrp) continue;
        const idx =
          (trailHeadRef.current - offsets[i] + BREADCRUMB_SIZE * 2) %
          BREADCRUMB_SIZE;
        const sample = trailRef.current[idx];
        fGrp.position.x = THREE.MathUtils.lerp(fGrp.position.x, sample.x, 0.22);
        fGrp.position.y = 0;
        fGrp.position.z = THREE.MathUtils.lerp(fGrp.position.z, sample.z, 0.22);
        fGrp.rotation.y = sample.rotY;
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

        // Auto-activate any floor switch / gate lever when stepping directly onto its plate
        for (const sw of dDef.switches) {
          if (!activatedDungeonSwitches.includes(sw.id)) {
            const swDist = Math.hypot(
              p.pos.x - sw.position[0],
              p.pos.z - sw.position[2],
            );
            if (swDist <= 1.85) {
              onStepDungeonSwitch(activeDungeon, sw.id);
            }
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
            inter.kind === 'dungeon_secret_wall' &&
            inter.secretWallId &&
            openedSecretWalls.includes(inter.secretWallId)
          ) {
            continue;
          }
          if (
            inter.kind === 'dungeon_miniboss' &&
            defeatedMiniBosses.includes(dDef.miniBossId)
          ) {
            continue;
          }
          if (inter.kind === 'dungeon_boss' && bossCleared) continue;
          if (inter.kind === 'dungeon_portal' && !bossCleared) continue;

          const d = Math.hypot(
            p.pos.x - inter.position[0],
            p.pos.z - inter.position[2],
          );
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

        if (isSafeRegion(nextRegion)) {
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
                : nextRegion === 'ruins' || nextRegion === 'sunken_atoll'
                  ? 2
                  : 3;
            onTriggerEncounter(regionNum, undefined, biome);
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
      wasConfirmRef.current = Boolean(actions?.confirm);
    }

    // Smooth third-person angled follow camera (zooms out gracefully for Ship & Airship!)
    const camZoom =
      activeDungeon
        ? 1.0
        : activeVehicle === 'airship'
          ? 1.65
          : activeVehicle === 'ship'
            ? 1.28
            : 1.0;
    const lookY = activeVehicle === 'airship' && !activeDungeon ? 3.2 : 1.3;
    camDesired.set(
      p.pos.x + getConfig('cameraX'),
      getConfig('cameraY') * pullback * camZoom,
      p.pos.z + getConfig('cameraZ') * pullback * camZoom,
    );
    camera.position.lerp(camDesired, Math.min(1, CAMERA_LERP_RATE * dt));
    camLookAt.set(p.pos.x, lookY, p.pos.z - 0.8);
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
                  initialSpawn.current[0],
                  0,
                  initialSpawn.current[2] + (idx + 1) * 1.15,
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
function RegionalLightingRig({atmosphere}: {atmosphere: RegionAtmosphereSpec}) {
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
    const blend = Math.min(1, dt * 3.2);

    // Smooth sky background blend
    tempColorTarget.set(atmosphere.sky);
    bgColorRef.current.lerp(tempColorTarget, blend);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(bgColorRef.current);
    } else {
      scene.background = bgColorRef.current.clone();
    }

    // Smooth ambient & hemisphere mood blend
    const amb = ambientRef.current;
    if (amb) {
      tempColorTarget.set(atmosphere.ambient);
      amb.color.lerp(tempColorTarget, blend);
      const targetAmb = getConfig('ambientIntensity') * atmosphere.ambientMult;
      amb.intensity = THREE.MathUtils.lerp(amb.intensity, targetAmb, blend);
    }

    const hemi = hemiRef.current;
    if (hemi) {
      tempColorTarget.set(atmosphere.hemiSky);
      hemi.color.lerp(tempColorTarget, blend);
      tempColorTarget.set(atmosphere.hemiGround);
      hemi.groundColor.lerp(tempColorTarget, blend);
      const targetHemi = getConfig('hemiIntensity') * atmosphere.hemiMult;
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, targetHemi, blend);
    }

    // Low-angle real-time shadow-casting directional sun tracking the diorama camera
    const sun = sunRef.current;
    if (sun) {
      tempColorTarget.set(atmosphere.sun);
      sun.color.lerp(tempColorTarget, blend);
      const targetSun = getConfig('sunIntensity') * atmosphere.sunMult;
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
        {/* Selective HDR Bloom: triggers strictly on torches, glowing windows, magic spells, embers, wisps & water glints (never lit character sprites) */}
        <Bloom
          luminanceThreshold={1.38}
          luminanceSmoothing={0.22}
          intensity={0.42}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.22} darkness={0.44} />
      </EffectComposer>
    </PostProcessingErrorBoundary>
  );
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
  isGameMenuOpen,
  isHowToPlayOpen,
  assistOnRef,
  sprintToggleRef,
  mode,
  region,
  activeDungeon,
  unlockedDungeonDoors,
  activatedDungeonSwitches,
  openedSecretWalls,
  usedDungeonSprings,
  defeatedMiniBosses,
  party,
  battle,
  battleSpeed,
  defeatedBosses,
  isPartyPromoted,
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
  onDangerChange,
  onInteract,
  onBoardVehicle,
  onVehicleAction,
  onVehicleStatusChange,
  onStepDungeonSwitch,
  onDiscoverCampfire,
  onDiscoverTown,
  onTriggerEncounter,
  onSelectBattleEnemy,
  teleportRequest,
}: GameProps) {
  const atmosphere =
    REGION_ATMOSPHERE[activeDungeon ?? region] ?? REGION_ATMOSPHERE.town;
  const containerRef = useRef<HTMLDivElement>(null);
  const enemyPlateElsRef = useRef<Array<HTMLButtonElement | null>>([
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
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.94;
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
    <div ref={containerRef} className="relative w-full h-full canvas-wrapper">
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
            dpr={[1, 1.5]}
            style={{imageRendering: 'pixelated'}}
            camera={STATIC_CAMERA_CONFIG}
            gl={createGlRenderer}
            scene={STATIC_SCENE_CONFIG}>
            <CanvasSleepInvalidator
              paused={isMenuPaused}
              visible={isPageVisible}
            />
            <Suspense fallback={null}>
              {/* Low-Angle Real-Time Shadow Sun + Per-Region Lighting Mood & Lava Underlight */}
              <RegionalLightingRig atmosphere={atmosphere} />

              <Physics
                key={activeDungeon ?? 'overworld'}
                gravity={[0, getConfig('gravity'), 0]}
                paused={!isPlaying || mode !== 'EXPLORE'}
                timeStep={1 / 60}
                interpolate={false}>
                {activeDungeon ? (
                  <DungeonEnvironment
                    dungeonId={activeDungeon}
                    unlockedDungeonDoors={unlockedDungeonDoors}
                    activatedSwitches={activatedDungeonSwitches}
                    openedSecretWalls={openedSecretWalls}
                    usedDungeonSprings={usedDungeonSprings}
                    bossDefeated={defeatedBosses.includes(
                      DUNGEONS[activeDungeon].region,
                    )}
                    defeatedMiniBosses={defeatedMiniBosses}
                    openedChests={openedChests}
                    nearbyId={nearbyInteractable?.id ?? null}
                    showLabels={showWorldLabels && mode === 'EXPLORE'}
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
                    isPartyPromoted={isPartyPromoted}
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
                    paused={isMenuPaused}
                    onSelectInteractable={(def) => {
                      if (isPlaying && mode === 'EXPLORE') {
                        onInteract(def);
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
                  openedSecretWalls={openedSecretWalls}
                  defeatedMiniBosses={defeatedMiniBosses}
                  party={party}
                  battle={battle}
                  defeatedBosses={defeatedBosses}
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
                  onDangerChange={onDangerChange}
                  onInteract={onInteract}
                  onVehicleAction={onVehicleAction}
                  onVehicleStatusChange={onVehicleStatusChange}
                  onStepDungeonSwitch={onStepDungeonSwitch}
                  onDiscoverCampfire={onDiscoverCampfire}
                  onDiscoverTown={onDiscoverTown}
                  onTriggerEncounter={onTriggerEncounter}
                  teleportRequest={teleportRequest}
                />
              </Physics>

              {mode === 'BATTLE' && battle && (
                <BattleArena3D
                  party={party}
                  battle={battle}
                  battleSpeed={battleSpeed}
                  showLabels={showWorldLabels}
                  paused={!isPlaying}
                  enemyPlateElsRef={enemyPlateElsRef}
                  vfxFloatElRef={vfxFloatElRef}
                  onSelectEnemy={onSelectBattleEnemy}
                />
              )}

              <SafePostProcessing />
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
      {/* Screen-Clamped & Collision-Avoided Enemy Battle Overhead Plates + Floating Damage Callout */}
      {mode === 'BATTLE' && battle && showWorldLabels && (
        <div className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
          {battle.enemies.map((enemy, i) => {
            if (enemy.hp <= 0) return null;
            const hpPct = Math.max(
              0,
              Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100),
            );
            return (
              <button
                key={enemy.uid}
                type="button"
                ref={(el) => {
                  enemyPlateElsRef.current[i] = el;
                }}
                onClick={() => {
                  if (isSelectingBattleEnemy) onSelectBattleEnemy(i);
                }}
                style={{opacity: 0, willChange: 'transform'}}
                className={`absolute top-0 left-0 flex items-center gap-1 rounded-[3px] bg-gradient-to-b from-[#17368f]/95 to-[#081242]/95 px-1.5 py-0.5 border font-pixel-ui shadow-[2px_2px_0_#070b1f] transition-opacity duration-100 ${
                  enemy.brokenTurns > 0
                    ? 'border-red-300'
                    : enemy.chargingSpecial
                      ? 'border-amber-300'
                      : isSelectingBattleEnemy
                        ? 'border-[#fde047] cursor-pointer'
                        : 'border-[#dbe7ff]'
                }`}>
                {/* Shield Pip Count */}
                <span
                  className={`flex items-center gap-0.5 text-[8px] font-bold leading-none shrink-0 ${
                    enemy.brokenTurns > 0 ? 'text-red-300' : 'text-sky-200'
                  }`}>
                  <PixelShieldIcon broken={enemy.brokenTurns > 0} size={9} />
                  <span>{enemy.brokenTurns > 0 ? '!' : enemy.shields}</span>
                </span>

                {/* Compact Overhead HP Bar */}
                <div className="w-10 sm:w-12 h-1.5 rounded-none bg-[#060b24] border border-[#3c4d82] overflow-hidden shrink-0">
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

                {/* Weakness Pixel Icons */}
                {enemy.weaknesses.length > 0 && (
                  <span className="flex items-center gap-0.5 shrink-0">
                    {enemy.weaknesses.map((w) => (
                      <ElementPixelIcon key={w} element={w} size={9} />
                    ))}
                  </span>
                )}

                {/* Subtle Status Pips (Charging / Poison) */}
                {enemy.chargingSpecial && (
                  <span className="w-1.5 h-1.5 bg-orange-400 animate-pulse shrink-0" />
                )}
                {enemy.poisonTurns > 0 && (
                  <span className="w-1.5 h-1.5 bg-purple-400 shrink-0" />
                )}
              </button>
            );
          })}

          {/* Viewport-Clamped Floating Impact / Heal Number */}
          <div
            ref={vfxFloatElRef}
            style={{opacity: 0, willChange: 'transform, opacity'}}
            className="pointer-events-none absolute top-0 left-0 flex flex-col items-center whitespace-nowrap transition-opacity duration-200">
            {battle.vfx?.impactTag && (
              <span className="mb-0.5 px-1.5 py-0.5 rounded-[3px] bg-[#1d3c99] text-[#fde047] border border-white font-pixel-title text-[8px] shadow-[2px_2px_0_#070b1f]">
                {battle.vfx.impactTag === 'ULTIMATE'
                  ? 'ULTIMATE!'
                  : battle.vfx.impactTag === 'BREAK'
                    ? battle.vfx.text.includes('SHIELD BREAK')
                      ? 'SHIELD BREAK!'
                      : 'WEAKNESS!'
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
