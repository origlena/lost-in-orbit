import {
  Compass,
  Eye,
  Gamepad2,
  Monitor,
  RotateCcw,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { GameSettings, VisualQualityPreset } from '../engine/SettingsTypes';
import { CameraMode } from '../engine/types';
import {
  ALL_NAVIGATION_MODES,
  NAVIGATION_MODE_CAPABILITIES,
} from '../navigation/NavigationMode';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

interface VolumeSliderRowProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}

function VolumeSliderRow({ id, label, value, onChange }: VolumeSliderRowProps) {
  const percent = Math.round(value * 100);
  return (
    <label
      htmlFor={id}
      className="flex flex-col gap-1.5 text-xs text-slate-200"
    >
      <div className="flex items-center justify-between font-mono-hud">
        <span>{label}</span>
        <span data-testid={`${id}-value`} className="text-sky-300">
          {percent}%
        </span>
      </div>
      <input
        id={id}
        data-testid={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="w-full accent-[#f59e0b] cursor-pointer h-2 rounded-sm bg-slate-800"
      />
    </label>
  );
}

const QUALITY_OPTIONS: ReadonlyArray<{
  id: VisualQualityPreset;
  label: string;
  desc: string;
}> = [
  { id: 'high', label: 'Quality', desc: 'Full DPR, soft shadows & max cryo effects' },
  { id: 'balanced', label: 'Balanced', desc: '1.5x DPR, shadows & balanced view distance' },
  { id: 'performance', label: 'Mobile', desc: '1.0x DPR, fast lighting & reduced particles' },
];

export function SettingsModal({
  settings,
  onUpdateSettings,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-heading"
      data-testid="settings-modal"
      className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center bg-[#050814]/86 px-4 py-6"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-sm p-5 sm:p-6 flex flex-col gap-4 border border-sky-400/50">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-700/60">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#f59e0b]" aria-hidden="true" />
            <div>
              <h2
                id="settings-modal-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-[0.08em] uppercase text-slate-50"
              >
                System Settings &amp; Calibration
              </h2>
              <p className="font-mono-hud text-[11px] text-slate-400">
                Audio mixer · Display quality · Controls · Accessibility
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="settings-close"
            aria-label="Close settings"
            onClick={onClose}
            className="hud-button w-9 h-9 rounded-sm flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Category 1: Audio Channels */}
        <section data-testid="settings-section-audio" className="flex flex-col gap-2.5">
          <h3 className="font-display text-xs font-bold tracking-[0.14em] uppercase text-sky-300 flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
            <span>1. Audio Channels</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[#070d1d]/90 border border-slate-700/55 rounded-sm p-3.5">
            <VolumeSliderRow
              id="setting-master-volume"
              label="Master Volume"
              value={settings.masterVolume}
              onChange={(v) => onUpdateSettings({ masterVolume: v })}
            />
            <VolumeSliderRow
              id="setting-voice-volume"
              label="Voice Volume (ORI & Pilot)"
              value={settings.voiceVolume}
              onChange={(v) => onUpdateSettings({ voiceVolume: v })}
            />
            <VolumeSliderRow
              id="setting-sfx-volume"
              label="SFX Volume"
              value={settings.sfxVolume}
              onChange={(v) => onUpdateSettings({ sfxVolume: v })}
            />
            <VolumeSliderRow
              id="setting-ambience-volume"
              label="Ambient Volume"
              value={settings.ambienceVolume}
              onChange={(v) => onUpdateSettings({ ambienceVolume: v })}
            />
            <VolumeSliderRow
              id="setting-music-volume"
              label="Music Volume"
              value={settings.musicVolume}
              onChange={(v) => onUpdateSettings({ musicVolume: v })}
            />
          </div>
        </section>

        {/* Category 2: Display & Graphics */}
        <section data-testid="settings-section-display" className="flex flex-col gap-2.5">
          <h3 className="font-display text-xs font-bold tracking-[0.14em] uppercase text-sky-300 flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
            <span>2. Display &amp; Graphics</span>
          </h3>

          <div className="bg-[#070d1d]/90 border border-slate-700/55 rounded-sm p-3.5 flex flex-col gap-3.5">
            {/* Visual Quality Preset */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Visual Quality Preset
                </div>
                <div className="font-mono-hud text-[11px] text-slate-400">
                  Adjusts render resolution scaling and dynamic shadow filtering
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = settings.visualQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`setting-quality-${opt.id}`}
                      title={opt.desc}
                      onClick={() =>
                        onUpdateSettings({ visualQuality: opt.id })
                      }
                      className={`min-h-[34px] px-3 rounded-sm font-mono-hud text-[11px] uppercase cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#f59e0b] text-[#050814] font-bold'
                          : 'hud-button text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Field of View (FOV) */}
            <label
              htmlFor="setting-fov"
              className="flex flex-col gap-1.5 text-xs text-slate-200 pt-2.5 border-t border-slate-800"
            >
              <div className="flex items-center justify-between font-mono-hud">
                <span>Camera Field of View (FOV)</span>
                <span data-testid="setting-fov-value" className="text-sky-300">
                  {settings.fov}°
                </span>
              </div>
              <input
                id="setting-fov"
                data-testid="setting-fov"
                type="range"
                min={60}
                max={90}
                step={1}
                value={settings.fov}
                onChange={(e) =>
                  onUpdateSettings({ fov: Number(e.target.value) })
                }
                className="w-full accent-[#f59e0b] cursor-pointer h-2 rounded-sm bg-slate-800"
              />
            </label>

            {/* Preferred Camera Mode */}
            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-800">
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Default Camera Perspective
                </div>
                <div className="font-mono-hud text-[11px] text-slate-400">
                  Switch anytime in-game with [V] or [C]
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="setting-camera-fp"
                  onClick={() =>
                    onUpdateSettings({
                      preferredCameraMode: CameraMode.FIRST_PERSON,
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-sm font-mono-hud text-[11px] uppercase cursor-pointer ${
                    settings.preferredCameraMode === CameraMode.FIRST_PERSON
                      ? 'bg-[#f59e0b] text-[#050814] font-bold'
                      : 'hud-button text-slate-300'
                  }`}
                >
                  1st Person
                </button>
                <button
                  type="button"
                  data-testid="setting-camera-tp"
                  onClick={() =>
                    onUpdateSettings({
                      preferredCameraMode: CameraMode.THIRD_PERSON,
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-sm font-mono-hud text-[11px] uppercase cursor-pointer ${
                    settings.preferredCameraMode === CameraMode.THIRD_PERSON
                      ? 'bg-[#f59e0b] text-[#050814] font-bold'
                      : 'hud-button text-slate-300'
                  }`}
                >
                  3rd Person
                </button>
              </div>
            </div>
            {/* Navigation Mode (Immersive / Hybrid / Assisted) */}
            <div className="flex flex-col gap-2 pt-2.5 border-t border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>Navigation Assistance Mode</span>
                  </div>
                  <div className="font-mono-hud text-[11px] text-slate-400">
                    {NAVIGATION_MODE_CAPABILITIES[settings.navigationMode].description}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {ALL_NAVIGATION_MODES.map((mode) => {
                    const caps = NAVIGATION_MODE_CAPABILITIES[mode];
                    const active = settings.navigationMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`setting-nav-mode-${mode}`}
                        title={caps.description}
                        onClick={() =>
                          onUpdateSettings({ navigationMode: mode })
                        }
                        className={`min-h-[34px] px-2.5 rounded-sm font-mono-hud text-[11px] uppercase cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#f59e0b] text-[#050814] font-bold'
                            : 'hud-button text-slate-300'
                        }`}
                      >
                        {caps.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Category 3 & 4: Controls & Accessibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Category 3: Controls */}
          <section data-testid="settings-section-controls" className="flex flex-col gap-2.5">
            <h3 className="font-display text-xs font-bold tracking-[0.14em] uppercase text-sky-300 flex items-center gap-1.5">
              <Gamepad2 className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
              <span>3. Controls</span>
            </h3>

            <div className="bg-[#070d1d]/90 border border-slate-700/55 rounded-sm p-3.5 flex flex-col gap-3.5 h-full">
              <label
                htmlFor="setting-mouse-sensitivity"
                className="flex flex-col gap-1.5 text-xs text-slate-200"
              >
                <div className="flex items-center justify-between font-mono-hud">
                  <span>Mouse-Look Sensitivity</span>
                  <span
                    data-testid="setting-mouse-sensitivity-value"
                    className="text-sky-300"
                  >
                    {settings.mouseSensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="setting-mouse-sensitivity"
                  data-testid="setting-mouse-sensitivity"
                  type="range"
                  min={25}
                  max={250}
                  step={5}
                  value={Math.round(settings.mouseSensitivity * 100)}
                  onChange={(e) =>
                    onUpdateSettings({
                      mouseSensitivity: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full accent-[#f59e0b] cursor-pointer h-2 rounded-sm bg-slate-800"
                />
              </label>

              <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    Invert Mouse Y-Axis
                  </div>
                  <div className="font-mono-hud text-[11px] text-slate-400">
                    Reverse vertical look pitch
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.invertY}
                  data-testid="setting-invert-y-toggle"
                  onClick={() =>
                    onUpdateSettings({ invertY: !settings.invertY })
                  }
                  className={`min-w-[64px] min-h-[34px] px-3 rounded-sm font-mono-hud text-xs font-bold uppercase cursor-pointer transition-colors ${
                    settings.invertY
                      ? 'bg-amber-500/25 border border-amber-400 text-amber-200'
                      : 'bg-slate-800 border border-slate-600 text-slate-400'
                  }`}
                >
                  {settings.invertY ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </section>

          {/* Category 4: Accessibility */}
          <section data-testid="settings-section-accessibility" className="flex flex-col gap-2.5">
            <h3 className="font-display text-xs font-bold tracking-[0.14em] uppercase text-sky-300 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
              <span>4. Accessibility</span>
            </h3>

            <div className="bg-[#070d1d]/90 border border-slate-700/55 rounded-sm p-3.5 flex flex-col justify-between gap-3.5 h-full">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    Dialogue Subtitles
                  </div>
                  <div className="font-mono-hud text-[11px] text-slate-400">
                    Synchronized ORI &amp; astronaut captions during prologue &amp; campaign
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.subtitlesEnabled}
                  data-testid="setting-subtitles-toggle"
                  onClick={() =>
                    onUpdateSettings({
                      subtitlesEnabled: !settings.subtitlesEnabled,
                    })
                  }
                  className={`min-w-[64px] min-h-[34px] px-3 rounded-sm font-mono-hud text-xs font-bold uppercase cursor-pointer transition-colors ${
                    settings.subtitlesEnabled
                      ? 'bg-sky-500/25 border border-sky-400 text-sky-200'
                      : 'bg-slate-800 border border-slate-600 text-slate-400'
                  }`}
                >
                  {settings.subtitlesEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className="rounded-sm px-2.5 py-2 bg-sky-950/50 border border-sky-500/30 font-mono-hud text-[10px] text-sky-200 leading-relaxed">
                Desktop Pointer Mode: Normal cursor is active by default. Press{' '}
                <strong className="text-amber-300">Middle Mouse Button</strong> on
                the viewport to toggle Mouse-Look, or{' '}
                <strong className="text-amber-300">ESC</strong> to release.
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 pt-3 pb-1 border-t border-slate-700/60 shrink-0">
          <button
            type="button"
            data-testid="settings-reset"
            onClick={onResetDefaults}
            className="hud-button min-h-[42px] px-3.5 py-2 rounded-sm flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.06em] uppercase text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            data-testid="settings-done"
            onClick={onClose}
            className="min-h-[42px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-xs tracking-[0.1em] uppercase cursor-pointer"
          >
            Apply &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
}
