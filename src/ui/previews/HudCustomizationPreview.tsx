import { useState } from 'react';
import { Eye, RotateCcw, Sliders } from 'lucide-react';
import {
  DEFAULT_HUD_CUSTOMIZATION,
  getHudPresetDefaults,
  HUD_OPACITY_MAX,
  HUD_OPACITY_MIN,
  HUD_SCALE_MAX,
  HUD_SCALE_MIN,
  type HudCustomizationSettings,
  type HudElementVisibility,
  type HudPreset,
  type SubtitleBackgroundOption,
  type SubtitleSizeOption,
} from '../design-system/HudCustomizationContract';
import { UIActionButton } from '../design-system/UIActionButton';
import { UIPanel } from '../design-system/UIPanel';
import { UIProgressIndicator } from '../design-system/UIProgressIndicator';
import { UISectionHeader } from '../design-system/UISectionHeader';
import { UIStatusIndicator } from '../design-system/UIStatusIndicator';

const ELEMENT_LABELS: ReadonlyArray<{
  key: keyof HudElementVisibility;
  label: string;
}> = [
  { key: 'vitals', label: 'Suit Vitals & O₂' },
  { key: 'compass', label: 'Navigation Compass' },
  { key: 'objectives', label: 'Mission Objectives' },
  { key: 'hotbar', label: 'Equipment Hotbar' },
  { key: 'interactionPrompts', label: 'Interaction Prompts' },
  { key: 'oriComms', label: 'ORI Comms Strip' },
  { key: 'scannerTelemetry', label: 'Scanner Telemetry' },
  { key: 'subtitles', label: 'Dialogue Subtitles' },
];

export interface HudCustomizationPreviewProps {
  value?: HudCustomizationSettings;
  onChange?: (next: HudCustomizationSettings) => void;
}

/**
 * Screen 7: Interactive HUD Customization Settings Preview (UI-5 Contract).
 * Demonstrates live presets, scale/opacity, element toggles, subtitle styling,
 * screen shake, reduced motion, and high contrast without touching SaveGameV8.
 */
export function HudCustomizationPreview({
  value,
  onChange,
}: HudCustomizationPreviewProps) {
  const [internalSettings, setInternalSettings] =
    useState<HudCustomizationSettings>(() => ({ ...DEFAULT_HUD_CUSTOMIZATION }));

  const settings = value ?? internalSettings;

  const updateSettings = (next: HudCustomizationSettings) => {
    if (!value) setInternalSettings(next);
    onChange?.(next);
  };

  const applyPreset = (preset: HudPreset) => {
    const presetDefaults = getHudPresetDefaults(preset);
    updateSettings({
      ...settings,
      preset,
      hudOpacity: presetDefaults.hudOpacity,
      elements: { ...presetDefaults.elements },
    });
  };

  const toggleElement = (key: keyof HudElementVisibility) => {
    updateSettings({
      ...settings,
      elements: {
        ...settings.elements,
        [key]: !settings.elements[key],
      },
    });
  };

  const subtitleTextClass =
    settings.subtitleSize === 'lg'
      ? 'text-base'
      : settings.subtitleSize === 'sm'
        ? 'text-xs'
        : 'text-sm';

  const subtitleBgClass =
    settings.subtitleBackground === 'solid'
      ? 'bg-[var(--lio-bg-void)] border border-[var(--lio-border-strong)]'
      : settings.subtitleBackground === 'subtle'
        ? 'bg-[var(--lio-surface-hud)] border border-[var(--lio-border-subtle)]'
        : 'bg-transparent border border-transparent';

  return (
    <div
      data-testid="preview-hud-customization"
      data-lio-reduced-motion={settings.reducedMotion ? 'true' : undefined}
      data-lio-high-contrast={settings.highContrastMode ? 'true' : undefined}
      className="flex flex-col gap-5 p-4 sm:p-6 max-w-6xl mx-auto w-full"
    >
      <UISectionHeader
        kicker="UI-5 Customization Contract · Local Preferences Only"
        title="HUD Customization & Accessibility"
        subtitle="Non-gameplay customization options persisted independently from SaveGameV8 world saves."
        action={
          <UIActionButton
            size="sm"
            variant="secondary"
            icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => updateSettings({ ...DEFAULT_HUD_CUSTOMIZATION })}
          >
            Reset Defaults
          </UIActionButton>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Controls Column */}
        <UIPanel
          variant="surface"
          padding="md"
          className="lg:col-span-7 flex flex-col gap-5"
        >
          {/* Presets */}
          <div className="flex flex-col gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-display font-semibold text-[var(--lio-text-primary)]">
              <Sliders className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
              HUD Density Preset
            </span>
            <div className="flex flex-wrap gap-2">
              {(['minimal', 'standard', 'assisted'] as const).map((preset) => (
                <UIActionButton
                  key={preset}
                  size="sm"
                  data-testid={`hud-preset-${preset}`}
                  variant={settings.preset === preset ? 'primary' : 'secondary'}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.charAt(0).toUpperCase() + preset.slice(1)}
                </UIActionButton>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--lio-border-subtle)]">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="flex items-center justify-between text-[var(--lio-text-secondary)]">
                <span>HUD Scale</span>
                <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                  {Math.round(settings.hudScale * 100)}%
                </span>
              </span>
              <input
                type="range"
                data-testid="hud-scale-slider"
                min={Math.round(HUD_SCALE_MIN * 100)}
                max={Math.round(HUD_SCALE_MAX * 100)}
                step={5}
                value={Math.round(settings.hudScale * 100)}
                onChange={(e) =>
                  updateSettings({
                    ...settings,
                    hudScale: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[var(--lio-accent-cyan)] cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="flex items-center justify-between text-[var(--lio-text-secondary)]">
                <span>HUD Opacity</span>
                <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                  {Math.round(settings.hudOpacity * 100)}%
                </span>
              </span>
              <input
                type="range"
                data-testid="hud-opacity-slider"
                min={Math.round(HUD_OPACITY_MIN * 100)}
                max={Math.round(HUD_OPACITY_MAX * 100)}
                step={5}
                value={Math.round(settings.hudOpacity * 100)}
                onChange={(e) =>
                  updateSettings({
                    ...settings,
                    hudOpacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[var(--lio-accent-cyan)] cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="flex items-center justify-between text-[var(--lio-text-secondary)]">
                <span>Screen Shake</span>
                <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                  {Math.round(settings.screenShakeIntensity * 100)}%
                </span>
              </span>
              <input
                type="range"
                data-testid="hud-shake-slider"
                min={0}
                max={100}
                step={5}
                value={Math.round(settings.screenShakeIntensity * 100)}
                onChange={(e) =>
                  updateSettings({
                    ...settings,
                    screenShakeIntensity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[var(--lio-accent-cyan)] cursor-pointer"
              />
            </label>
          </div>

          {/* Element Visibility */}
          <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--lio-border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-semibold text-[var(--lio-text-primary)]">
                Individual HUD Elements
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.hudVisible}
                data-testid="hud-master-visibility"
                onClick={() =>
                  updateSettings({
                    ...settings,
                    hudVisible: !settings.hudVisible,
                  })
                }
                className={`lio-focus-ring min-h-[40px] px-3 rounded-[var(--lio-radius-sm)] border text-xs cursor-pointer ${
                  settings.hudVisible
                    ? 'bg-[var(--lio-accent-cyan-dim)] border-[var(--lio-accent-cyan-border)] text-[var(--lio-accent-cyan)]'
                    : 'bg-[var(--lio-surface-inset)] border-[var(--lio-border-default)] text-[var(--lio-text-muted)]'
                }`}
              >
                Master HUD: {settings.hudVisible ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ELEMENT_LABELS.map((item) => {
                const enabled = settings.elements[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleElement(item.key)}
                    className={`lio-focus-ring min-h-[44px] px-3 py-2 rounded-[var(--lio-radius-sm)] border flex items-center justify-between gap-2 text-xs cursor-pointer text-left ${
                      enabled
                        ? 'bg-[var(--lio-surface-elevated)] border-[var(--lio-border-default)] text-[var(--lio-text-primary)]'
                        : 'bg-[var(--lio-surface-inset)] border-[var(--lio-border-subtle)] text-[var(--lio-text-muted)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subtitles & Accessibility */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--lio-border-subtle)]">
            <div className="flex flex-col gap-2">
              <span className="text-xs text-[var(--lio-text-secondary)]">
                Subtitle Size
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['sm', 'md', 'lg'] as const).map((sz: SubtitleSizeOption) => (
                  <UIActionButton
                    key={sz}
                    size="sm"
                    variant={settings.subtitleSize === sz ? 'primary' : 'secondary'}
                    onClick={() =>
                      updateSettings({ ...settings, subtitleSize: sz })
                    }
                  >
                    {sz.toUpperCase()}
                  </UIActionButton>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs text-[var(--lio-text-secondary)]">
                Subtitle Background
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['none', 'subtle', 'solid'] as const).map(
                  (bg: SubtitleBackgroundOption) => (
                    <UIActionButton
                      key={bg}
                      size="sm"
                      variant={
                        settings.subtitleBackground === bg
                          ? 'primary'
                          : 'secondary'
                      }
                      onClick={() =>
                        updateSettings({ ...settings, subtitleBackground: bg })
                      }
                    >
                      {bg.charAt(0).toUpperCase() + bg.slice(1)}
                    </UIActionButton>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              role="switch"
              aria-checked={settings.reducedMotion}
              data-testid="hud-reduced-motion"
              onClick={() =>
                updateSettings({
                  ...settings,
                  reducedMotion: !settings.reducedMotion,
                })
              }
              className="lio-focus-ring min-h-[44px] px-3 py-2 rounded-[var(--lio-radius-sm)] border border-[var(--lio-border-default)] bg-[var(--lio-surface-elevated)] flex items-center justify-between text-xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                Reduced Motion
              </span>
              <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                {settings.reducedMotion ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.highContrastMode}
              data-testid="hud-high-contrast"
              onClick={() =>
                updateSettings({
                  ...settings,
                  highContrastMode: !settings.highContrastMode,
                })
              }
              className="lio-focus-ring min-h-[44px] px-3 py-2 rounded-[var(--lio-radius-sm)] border border-[var(--lio-border-default)] bg-[var(--lio-surface-elevated)] flex items-center justify-between text-xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 text-[var(--lio-status-caution)]" aria-hidden="true" />
                High-Contrast Mode
              </span>
              <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                {settings.highContrastMode ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </UIPanel>

        {/* Live Responsive Preview Frame */}
        <UIPanel
          variant="inset"
          padding="md"
          className="lg:col-span-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[var(--lio-text-primary)]">
              Live HUD Preview
            </span>
            <span className="lio-tabular text-[11px] text-[var(--lio-text-secondary)]">
              Scale {Math.round(settings.hudScale * 100)}% · Opacity{' '}
              {Math.round(settings.hudOpacity * 100)}%
            </span>
          </div>

          <div
            data-testid="hud-live-mini-preview"
            className="relative min-h-[280px] rounded-[var(--lio-radius-sm)] border border-[var(--lio-border-subtle)] bg-[var(--lio-bg-void)] p-3 flex flex-col justify-between overflow-hidden"
          >
            <div
              className="flex flex-col justify-between gap-4 flex-1 transition-opacity"
              style={{
                opacity: settings.hudVisible ? settings.hudOpacity : 0.08,
                transform: `scale(${Math.min(1.06, settings.hudScale)})`,
                transformOrigin: 'top center',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                {settings.elements.objectives ? (
                  <UIPanel variant="hud" padding="sm" className="max-w-[200px]">
                    <div className="lio-tabular text-[10px] text-[var(--lio-accent-cyan)]">
                      CH 02 · OBJECTIVE
                    </div>
                    <div className="text-xs font-medium text-[var(--lio-text-primary)]">
                      Restore Relay Power
                    </div>
                  </UIPanel>
                ) : (
                  <div />
                )}

                {settings.elements.compass && (
                  <UIPanel variant="hud" padding="sm" className="px-2.5 py-1">
                    <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                      042° NE
                    </span>
                  </UIPanel>
                )}
              </div>

              {settings.elements.subtitles && (
                <div
                  className={`mx-auto px-3 py-1.5 rounded-[var(--lio-radius-sm)] text-center max-w-xs ${subtitleBgClass}`}
                >
                  <p className={`${subtitleTextClass} text-[var(--lio-text-primary)]`}>
                    ORI: Auxiliary power relay detected 48 meters northeast.
                  </p>
                </div>
              )}

              <div className="flex items-end justify-between gap-2">
                {settings.elements.vitals ? (
                  <UIPanel variant="hud" padding="sm" className="w-[180px] flex flex-col gap-1.5">
                    <UIStatusIndicator label="Pressurized" tone="safe" />
                    <UIProgressIndicator
                      label="O₂"
                      value={76}
                      unit="%"
                      tone="accent"
                    />
                  </UIPanel>
                ) : (
                  <div />
                )}

                {settings.elements.hotbar && (
                  <UIPanel variant="hud" padding="sm" className="lio-tabular text-[11px] text-[var(--lio-text-secondary)]">
                    [1] Pulse Cutter
                  </UIPanel>
                )}
              </div>
            </div>
          </div>
        </UIPanel>
      </div>
    </div>
  );
}
