/**
 * LOST IN ORBIT — HUD CUSTOMIZATION SETTINGS CONTRACT (STAGE UI-1 -> UI-5)
 *
 * Defines presets, ranges, visibility toggles, and accessibility options for the
 * customizable expedition HUD. Strictly isolated from SaveGameV8 so world saves
 * remain untouched.
 */

export type HudPreset = 'minimal' | 'standard' | 'assisted';

export type SubtitleSizeOption = 'sm' | 'md' | 'lg';
export type SubtitleBackgroundOption = 'none' | 'subtle' | 'solid';

export interface HudElementVisibility {
  vitals: boolean;
  compass: boolean;
  objectives: boolean;
  hotbar: boolean;
  interactionPrompts: boolean;
  oriComms: boolean;
  scannerTelemetry: boolean;
  subtitles: boolean;
}

export interface HudCustomizationSettings {
  preset: HudPreset;
  hudScale: number; // 0.8 .. 1.25
  hudOpacity: number; // 0.45 .. 1.0
  hudVisible: boolean;
  elements: HudElementVisibility;
  subtitleSize: SubtitleSizeOption;
  subtitleBackground: SubtitleBackgroundOption;
  screenShakeIntensity: number; // 0.0 .. 1.0
  reducedMotion: boolean;
  highContrastMode: boolean;
}

export const HUD_SCALE_MIN = 0.8;
export const HUD_SCALE_MAX = 1.25;
export const HUD_OPACITY_MIN = 0.45;
export const HUD_OPACITY_MAX = 1.0;

export const HUD_PRESET_ELEMENTS: Readonly<
  Record<HudPreset, HudElementVisibility>
> = {
  minimal: {
    vitals: true,
    compass: true,
    objectives: false,
    hotbar: false,
    interactionPrompts: true,
    oriComms: true,
    scannerTelemetry: false,
    subtitles: true,
  },
  standard: {
    vitals: true,
    compass: true,
    objectives: true,
    hotbar: true,
    interactionPrompts: true,
    oriComms: true,
    scannerTelemetry: true,
    subtitles: true,
  },
  assisted: {
    vitals: true,
    compass: true,
    objectives: true,
    hotbar: true,
    interactionPrompts: true,
    oriComms: true,
    scannerTelemetry: true,
    subtitles: true,
  },
} as const;

export const DEFAULT_HUD_CUSTOMIZATION: Readonly<HudCustomizationSettings> = {
  preset: 'standard',
  hudScale: 1.0,
  hudOpacity: 0.92,
  hudVisible: true,
  elements: { ...HUD_PRESET_ELEMENTS.standard },
  subtitleSize: 'md',
  subtitleBackground: 'subtle',
  screenShakeIntensity: 0.75,
  reducedMotion: false,
  highContrastMode: false,
};

export function getHudPresetDefaults(
  preset: HudPreset
): HudCustomizationSettings {
  return {
    ...DEFAULT_HUD_CUSTOMIZATION,
    preset,
    hudOpacity: preset === 'minimal' ? 0.82 : preset === 'assisted' ? 0.98 : 0.92,
    elements: { ...HUD_PRESET_ELEMENTS[preset] },
  };
}

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizeHudCustomization(
  input: Partial<HudCustomizationSettings> | null | undefined
): HudCustomizationSettings {
  const src = input ?? {};
  const preset: HudPreset =
    src.preset === 'minimal' ||
    src.preset === 'standard' ||
    src.preset === 'assisted'
      ? src.preset
      : DEFAULT_HUD_CUSTOMIZATION.preset;

  const baseElements = HUD_PRESET_ELEMENTS[preset];
  const rawElements = src.elements ?? baseElements;

  return {
    preset,
    hudScale:
      Math.round(
        clamp(
          src.hudScale as number,
          HUD_SCALE_MIN,
          HUD_SCALE_MAX,
          DEFAULT_HUD_CUSTOMIZATION.hudScale
        ) * 100
      ) / 100,
    hudOpacity:
      Math.round(
        clamp(
          src.hudOpacity as number,
          HUD_OPACITY_MIN,
          HUD_OPACITY_MAX,
          DEFAULT_HUD_CUSTOMIZATION.hudOpacity
        ) * 100
      ) / 100,
    hudVisible:
      typeof src.hudVisible === 'boolean'
        ? src.hudVisible
        : DEFAULT_HUD_CUSTOMIZATION.hudVisible,
    elements: {
      vitals:
        typeof rawElements.vitals === 'boolean'
          ? rawElements.vitals
          : baseElements.vitals,
      compass:
        typeof rawElements.compass === 'boolean'
          ? rawElements.compass
          : baseElements.compass,
      objectives:
        typeof rawElements.objectives === 'boolean'
          ? rawElements.objectives
          : baseElements.objectives,
      hotbar:
        typeof rawElements.hotbar === 'boolean'
          ? rawElements.hotbar
          : baseElements.hotbar,
      interactionPrompts:
        typeof rawElements.interactionPrompts === 'boolean'
          ? rawElements.interactionPrompts
          : baseElements.interactionPrompts,
      oriComms:
        typeof rawElements.oriComms === 'boolean'
          ? rawElements.oriComms
          : baseElements.oriComms,
      scannerTelemetry:
        typeof rawElements.scannerTelemetry === 'boolean'
          ? rawElements.scannerTelemetry
          : baseElements.scannerTelemetry,
      subtitles:
        typeof rawElements.subtitles === 'boolean'
          ? rawElements.subtitles
          : baseElements.subtitles,
    },
    subtitleSize:
      src.subtitleSize === 'sm' ||
      src.subtitleSize === 'md' ||
      src.subtitleSize === 'lg'
        ? src.subtitleSize
        : DEFAULT_HUD_CUSTOMIZATION.subtitleSize,
    subtitleBackground:
      src.subtitleBackground === 'none' ||
      src.subtitleBackground === 'subtle' ||
      src.subtitleBackground === 'solid'
        ? src.subtitleBackground
        : DEFAULT_HUD_CUSTOMIZATION.subtitleBackground,
    screenShakeIntensity:
      Math.round(
        clamp(
          src.screenShakeIntensity as number,
          0,
          1,
          DEFAULT_HUD_CUSTOMIZATION.screenShakeIntensity
        ) * 100
      ) / 100,
    reducedMotion:
      typeof src.reducedMotion === 'boolean'
        ? src.reducedMotion
        : DEFAULT_HUD_CUSTOMIZATION.reducedMotion,
    highContrastMode:
      typeof src.highContrastMode === 'boolean'
        ? src.highContrastMode
        : DEFAULT_HUD_CUSTOMIZATION.highContrastMode,
  };
}

export function computeHudCssVars(
  settings: HudCustomizationSettings
): Record<string, string> {
  return {
    '--lio-hud-scale': String(settings.hudScale),
    '--lio-hud-opacity': settings.hudVisible ? String(settings.hudOpacity) : '0',
  };
}
