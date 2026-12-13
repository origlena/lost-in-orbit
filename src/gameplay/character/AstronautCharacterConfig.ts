import { AstronautSocketName } from './AstronautGlbBuilder';

export const ASTRONAUT_MODEL_ASSET_ID = 'astronaut_nova7';
export const ASTRONAUT_MODEL_URL = '/assets/characters/astronaut_nova7.glb';

export type AstronautAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'interact'
  | 'scanner'
  | 'harvest'
  | 'build'
  | 'injured_idle'
  | 'oxygen_warning'
  | 'dead';

export type AstronautActionTrigger = 'interact' | 'scanner' | 'harvest' | 'build';

export interface AstronautDimensionsConfig {
  readonly targetHeightMeters: number;
  readonly minValidHeightMeters: number;
  readonly maxValidHeightMeters: number;
  readonly playerHalfWidthMeters: number;
  readonly playerEyeHeightMeters: number;
  readonly groundPivotToleranceMeters: number;
}

export const ASTRONAUT_DIMENSIONS: Readonly<AstronautDimensionsConfig> = {
  targetHeightMeters: 1.76,
  minValidHeightMeters: 1.35,
  maxValidHeightMeters: 2.25,
  playerHalfWidthMeters: 0.32,
  playerEyeHeightMeters: 1.54,
  groundPivotToleranceMeters: 0.08,
};

export interface AstronautLocomotionThresholds {
  readonly walkEnterSpeed: number;
  readonly walkExitSpeed: number;
  readonly runEnterSpeed: number;
  readonly runExitSpeed: number;
  readonly airborneFallDelaySeconds: number;
  readonly minLocomotionHoldSeconds: number;
  readonly landRecoveryDurationSeconds: number;
  readonly interactDurationSeconds: number;
  readonly scannerDurationSeconds: number;
  readonly harvestDurationSeconds: number;
  readonly buildDurationSeconds: number;
  readonly defaultFadeSeconds: number;
}

export const ASTRONAUT_LOCOMOTION_THRESHOLDS: Readonly<AstronautLocomotionThresholds> = {
  walkEnterSpeed: 0.32,
  walkExitSpeed: 0.16,
  runEnterSpeed: 6.1,
  runExitSpeed: 5.55,
  airborneFallDelaySeconds: 0.14,
  minLocomotionHoldSeconds: 0.08,
  landRecoveryDurationSeconds: 0.32,
  interactDurationSeconds: 0.55,
  scannerDurationSeconds: 0.78,
  harvestDurationSeconds: 0.5,
  buildDurationSeconds: 0.48,
  defaultFadeSeconds: 0.16,
};

/**
 * Ordered clip preference chains per logical astronaut state.
 * Exact matches are attempted first; fallback entries guarantee graceful behavior
 * without fabricating missing AnimationClips.
 */
export const ASTRONAUT_CLIP_MAP: Readonly<
  Record<AstronautAnimState, readonly string[]>
> = {
  idle: ['Idle', 'idle', 'BreathingIdle', 'InjuredIdle'],
  walk: ['Walk', 'walk', 'WalkForward', 'Run', 'Idle'],
  run: ['Run', 'run', 'Sprint', 'Walk', 'Idle'],
  jump: ['Jump', 'jump', 'Fall', 'Idle'],
  fall: ['Fall', 'fall', 'Jump', 'Idle'],
  land: ['Land', 'land', 'Idle'],
  interact: ['Interact', 'interact', 'Idle'],
  scanner: ['Scanner', 'scanner', 'Interact', 'Idle'],
  harvest: ['Interact', 'harvest', 'Scanner', 'Idle'],
  build: ['Interact', 'build', 'Idle'],
  injured_idle: ['InjuredIdle', 'injured_idle', 'Idle'],
  oxygen_warning: ['InjuredIdle', 'oxygen_warning', 'Idle'],
  dead: ['InjuredIdle', 'Idle'],
};

export interface AstronautAttachmentSocketConfig {
  readonly socketName: AstronautSocketName;
  readonly fallbackBoneNames: readonly string[];
}

export const ASTRONAUT_ATTACHMENT_SOCKETS: readonly AstronautAttachmentSocketConfig[] = [
  { socketName: 'socket_head', fallbackBoneNames: ['Head', 'Neck'] },
  { socketName: 'socket_helmet', fallbackBoneNames: ['Head'] },
  { socketName: 'socket_chest', fallbackBoneNames: ['Chest', 'Spine'] },
  { socketName: 'socket_backpack', fallbackBoneNames: ['Backpack', 'Chest'] },
  { socketName: 'socket_leftHand', fallbackBoneNames: ['Hand_L', 'Forearm_L'] },
  { socketName: 'socket_rightHand', fallbackBoneNames: ['Hand_R', 'Forearm_R'] },
  { socketName: 'socket_scannerMount', fallbackBoneNames: ['Forearm_L', 'Hand_L'] },
  { socketName: 'socket_toolMount', fallbackBoneNames: ['Hand_R', 'Forearm_R'] },
];

export const ASTRONAUT_REQUIRED_BONE_HINTS: readonly string[] = [
  'Hips',
  'Spine',
  'Chest',
  'Head',
  'UpperArm_L',
  'UpperArm_R',
  'Thigh_L',
  'Thigh_R',
];
