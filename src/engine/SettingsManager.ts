import {
  DEFAULT_GAME_SETTINGS,
  detectRecommendedVisualQuality,
  GameSettings,
  SETTINGS_STORAGE_KEY,
} from './SettingsTypes';
import { CameraMode } from './types';
import { normalizeNavigationMode } from '../navigation/NavigationMode';

type SettingsListener = (settings: GameSettings) => void;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeSettings(
  input: Partial<GameSettings> | null | undefined
): GameSettings {
  const src = input ?? {};
  return {
    masterVolume: clamp(
      src.masterVolume as number,
      0,
      1,
      DEFAULT_GAME_SETTINGS.masterVolume
    ),
    voiceVolume: clamp(
      src.voiceVolume as number,
      0,
      1,
      DEFAULT_GAME_SETTINGS.voiceVolume
    ),
    sfxVolume: clamp(
      src.sfxVolume as number,
      0,
      1,
      DEFAULT_GAME_SETTINGS.sfxVolume
    ),
    ambienceVolume: clamp(
      src.ambienceVolume as number,
      0,
      1,
      DEFAULT_GAME_SETTINGS.ambienceVolume
    ),
    musicVolume: clamp(
      src.musicVolume as number,
      0,
      1,
      DEFAULT_GAME_SETTINGS.musicVolume
    ),
    subtitlesEnabled:
      typeof src.subtitlesEnabled === 'boolean'
        ? src.subtitlesEnabled
        : DEFAULT_GAME_SETTINGS.subtitlesEnabled,
    mouseSensitivity:
      Math.round(
        clamp(
          src.mouseSensitivity as number,
          0.25,
          2.5,
          DEFAULT_GAME_SETTINGS.mouseSensitivity
        ) * 100
      ) / 100,
    invertY:
      typeof src.invertY === 'boolean'
        ? src.invertY
        : DEFAULT_GAME_SETTINGS.invertY,
    preferredCameraMode:
      src.preferredCameraMode === CameraMode.FIRST_PERSON ||
      src.preferredCameraMode === CameraMode.THIRD_PERSON
        ? src.preferredCameraMode
        : DEFAULT_GAME_SETTINGS.preferredCameraMode,
    visualQuality:
      src.visualQuality === 'high' ||
      src.visualQuality === 'balanced' ||
      src.visualQuality === 'performance'
        ? src.visualQuality
        : DEFAULT_GAME_SETTINGS.visualQuality,
    fov: Math.round(
      clamp(src.fov as number, 60, 90, DEFAULT_GAME_SETTINGS.fov)
    ),
    navigationMode: normalizeNavigationMode(src.navigationMode),
  };
}

/**
 * Local preference persistence manager isolated from IndexedDB world saves.
 */
export class SettingsManager {
  private readonly storage: KeyValueStorage | null;
  private readonly storageKey: string;
  private settings: GameSettings;
  private readonly listeners = new Set<SettingsListener>();

  constructor(
    storage?: KeyValueStorage | null,
    storageKey: string = SETTINGS_STORAGE_KEY
  ) {
    this.storageKey = storageKey;
    if (storage !== undefined) {
      this.storage = storage;
    } else if (typeof window !== 'undefined') {
      try {
        this.storage = window.localStorage;
      } catch {
        this.storage = null;
      }
    } else {
      this.storage = null;
    }

    this.settings = this.loadFromStorage();
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<GameSettings>): GameSettings {
    const next = sanitizeSettings({ ...this.settings, ...partial });
    this.settings = next;
    this.saveToStorage(next);
    this.emit();
    return this.getSettings();
  }

  public resetDefaults(): GameSettings {
    this.settings = { ...DEFAULT_GAME_SETTINGS };
    this.saveToStorage(this.settings);
    this.emit();
    return this.getSettings();
  }

  public subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const copy = this.getSettings();
    for (const listener of this.listeners) {
      listener(copy);
    }
  }

  private loadFromStorage(): GameSettings {
    const base: GameSettings = {
      ...DEFAULT_GAME_SETTINGS,
      visualQuality: detectRecommendedVisualQuality(),
    };
    if (!this.storage) return base;
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return sanitizeSettings(parsed);
    } catch {
      return base;
    }
  }

  private saveToStorage(settings: GameSettings): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(settings));
    } catch {
      // Ignore quota / private browsing errors
    }
  }
}
