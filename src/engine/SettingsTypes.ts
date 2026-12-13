import { CameraMode } from './types';
import {
  DEFAULT_NAVIGATION_MODE,
  NavigationMode,
} from '../navigation/NavigationMode';

export const SETTINGS_STORAGE_KEY = 'lost-in-orbit-settings-v1';

export type VisualQualityPreset = 'high' | 'balanced' | 'performance';

export interface GameSettings {
  masterVolume: number; // 0..1
  voiceVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  musicVolume: number; // 0..1
  subtitlesEnabled: boolean;
  mouseSensitivity: number; // 0.25..2.5
  invertY: boolean;
  preferredCameraMode: CameraMode;
  visualQuality: VisualQualityPreset;
  fov: number; // 60..90
  navigationMode: NavigationMode;
}

export function detectRecommendedVisualQuality(): VisualQualityPreset {
  if (typeof window === 'undefined') return 'balanced';
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  if (coarsePointer || (hasTouch && window.innerWidth < 960) || window.innerWidth < 800) {
    return 'performance';
  }
  return 'balanced';
}

export const DEFAULT_GAME_SETTINGS: Readonly<GameSettings> = {
  masterVolume: 0.85,
  voiceVolume: 0.9,
  sfxVolume: 0.85,
  ambienceVolume: 0.72,
  musicVolume: 0.65,
  subtitlesEnabled: true,
  mouseSensitivity: 1.0,
  invertY: false,
  preferredCameraMode: CameraMode.FIRST_PERSON,
  visualQuality: 'balanced',
  fov: 68,
  navigationMode: DEFAULT_NAVIGATION_MODE,
};
