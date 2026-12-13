import { useState } from 'react';
import {
  Backpack,
  Compass,
  Crosshair,
  Heart,
  Map as MapIcon,
  Radio,
  ScanLine,
  ShieldCheck,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  DEFAULT_HUD_CUSTOMIZATION,
  type HudCustomizationSettings,
} from '../design-system/HudCustomizationContract';
import { UIActionButton } from '../design-system/UIActionButton';
import { UIContainer } from '../design-system/UIContainer';
import { UIInteractionPrompt } from '../design-system/UIInteractionPrompt';
import { UIPanel } from '../design-system/UIPanel';
import { UIProgressIndicator } from '../design-system/UIProgressIndicator';
import { UIStatusIndicator } from '../design-system/UIStatusIndicator';
import {
  PREVIEW_HOTBAR_ITEMS,
  PREVIEW_INTERACTIONS,
} from './PreviewData';

export interface ExpeditionHudPreviewProps {
  initialCameraMode: 'first-person' | 'third-person';
  customization?: HudCustomizationSettings;
  onCameraModeChange?: (mode: 'first-person' | 'third-person') => void;
}

/**
 * Interactive diegetic HUD prototype demonstrating First-Person Visor vs
 * Third-Person Expedition presentation while preserving live HUD state.
 */
export function ExpeditionHudPreview({
  initialCameraMode,
  customization = DEFAULT_HUD_CUSTOMIZATION,
  onCameraModeChange,
}: ExpeditionHudPreviewProps) {
  const [cameraMode, setCameraMode] = useState<'first-person' | 'third-person'>(
    initialCameraMode
  );
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [oxygenPercent, setOxygenPercent] = useState(68);
  const [healthPercent, setHealthPercent] = useState(92);
  const [scanActive, setScanActive] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);

  const isFirstPerson = cameraMode === 'first-person';
  const activePrompt = PREVIEW_INTERACTIONS[promptIndex];
  const oxygenTone =
    oxygenPercent <= 20
      ? 'critical'
      : oxygenPercent <= 40
        ? 'caution'
        : 'accent';
  const healthTone =
    healthPercent <= 25
      ? 'critical'
      : healthPercent <= 55
        ? 'caution'
        : 'safe';

  const switchCamera = (next: 'first-person' | 'third-person') => {
    setCameraMode(next);
    onCameraModeChange?.(next);
  };

  return (
    <div
      data-testid={`hud-preview-${cameraMode}`}
      className="relative w-full h-full min-h-[540px] overflow-hidden bg-[var(--lio-bg-void)]"
    >
      {/* Simulated NOVA-7 atmospheric terrain backdrop (zero continuous GPU/WebGL cost) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isFirstPerson
            ? 'radial-gradient(circle at 55% 42%, rgba(28, 52, 74, 0.55) 0%, rgba(11, 18, 28, 0.9) 55%, rgba(6, 9, 15, 0.98) 100%)'
            : 'radial-gradient(circle at 50% 38%, rgba(34, 60, 82, 0.45) 0%, rgba(12, 20, 31, 0.92) 58%, rgba(6, 9, 15, 0.98) 100%)',
        }}
      />

      {/* Horizon elevation contour & Third-Person astronaut framing silhouette */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[44%] border-t border-[var(--lio-border-subtle)] opacity-45 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(19, 28, 40, 0.42) 0%, rgba(7, 11, 17, 0.95) 100%)',
        }}
      />

      {!isFirstPerson && (
        <div
          aria-hidden="true"
          data-testid="tp-astronaut-framing"
          className="absolute left-1/2 bottom-[20%] -translate-x-1/2 w-[156px] h-[168px] pointer-events-none flex flex-col items-center justify-between p-2 opacity-60"
        >
          <div className="w-full flex justify-between">
            <span className="w-4 h-4 border-t border-l border-[var(--lio-border-strong)]" />
            <span className="w-4 h-4 border-t border-r border-[var(--lio-border-strong)]" />
          </div>
          <span className="lio-tabular text-[10px] uppercase tracking-[0.12em] text-[var(--lio-text-muted)] text-center leading-relaxed">
            3P Chase Clearance
          </span>
          <div className="w-full flex justify-between">
            <span className="w-4 h-4 border-b border-l border-[var(--lio-border-strong)]" />
            <span className="w-4 h-4 border-b border-r border-[var(--lio-border-strong)]" />
          </div>
        </div>
      )}

      {/* FIRST-PERSON ONLY: Restrained Peripheral Helmet Visor Optics */}
      {isFirstPerson && (
        <div
          data-testid="preview-fp-visor-frame"
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                oxygenPercent <= 25
                  ? 'radial-gradient(ellipse 88% 84% at 50% 50%, rgba(6,9,15,0) 66%, rgba(217,83,79,0.18) 92%, rgba(6,9,15,0.78) 100%)'
                  : 'radial-gradient(ellipse 90% 86% at 50% 50%, rgba(6,9,15,0) 70%, rgba(11,16,23,0.42) 92%, rgba(6,9,15,0.78) 100%)',
            }}
          />
          {/* Corner calibration brackets (hidden on compact mobile to keep panels clear) */}
          <div className="hidden sm:block absolute top-4 left-4 w-8 h-8 border-t border-l border-[var(--lio-accent-cyan-border)] opacity-60" />
          <div className="hidden sm:block absolute top-4 right-4 w-8 h-8 border-t border-r border-[var(--lio-accent-cyan-border)] opacity-60" />
          <div className="hidden sm:block absolute bottom-4 left-4 w-8 h-8 border-b border-l border-[var(--lio-accent-cyan-border)] opacity-60" />
          <div className="hidden sm:block absolute bottom-4 right-4 w-8 h-8 border-b border-r border-[var(--lio-accent-cyan-border)] opacity-60" />
        </div>
      )}

      {/* HUD Layer */}
      <UIContainer
        variant="hud"
        customization={customization}
        className="relative z-10 h-full justify-between"
        style={{ position: 'absolute' }}
      >
        {/* TOP PERIMETER: Compact Objective + Compass + Mode Switcher */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          {customization.elements.objectives ? (
            <UIPanel
              variant="hud"
              padding="sm"
              className="w-full sm:w-[290px] max-w-[320px] flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] lio-tabular text-[var(--lio-accent-cyan)]">
                <span>ACT I · CH 02</span>
                <span className="text-[var(--lio-text-muted)]">
                  OUTPOST-04
                </span>
              </div>
              <div className="font-display text-sm font-semibold text-[var(--lio-text-primary)] leading-snug">
                Restore Auxiliary Solar Array
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--lio-border-subtle)] text-[11px] lio-tabular text-[var(--lio-text-secondary)]">
                <span>X 16 · Y 11 · Z -82</span>
                <span>{isFirstPerson ? '1P VISOR' : '3P CHASE'}</span>
              </div>
            </UIPanel>
          ) : (
            <div />
          )}

          {customization.elements.compass && (
            <UIPanel
              variant="hud"
              padding="sm"
              className="hidden md:flex items-center gap-3 px-4 py-2"
            >
              <span className="lio-tabular text-xs font-semibold text-[var(--lio-accent-cyan)]">
                042° NE
              </span>
              <span className="text-[var(--lio-text-muted)]">|</span>
              <span className="lio-tabular text-xs text-[var(--lio-text-secondary)] flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                142.8 MHz · Outpost Relay · 48m
              </span>
            </UIPanel>
          )}

          {/* Preview Simulation Controls */}
          <UIPanel
            variant="elevated"
            padding="sm"
            interactive
            className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 sm:ml-auto"
          >
            <UIActionButton
              size="sm"
              variant={isFirstPerson ? 'primary' : 'secondary'}
              data-testid="preview-switch-fp"
              onClick={() => switchCamera('first-person')}
            >
              First-Person
            </UIActionButton>
            <UIActionButton
              size="sm"
              variant={!isFirstPerson ? 'primary' : 'secondary'}
              data-testid="preview-switch-tp"
              onClick={() => switchCamera('third-person')}
            >
              Third-Person
            </UIActionButton>
            <UIActionButton
              size="sm"
              variant={scanActive ? 'caution' : 'secondary'}
              icon={<ScanLine className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => setScanActive((v) => !v)}
            >
              {scanActive ? 'Scan Locked' : 'Pulse Scan'}
            </UIActionButton>
            <UIActionButton
              size="sm"
              variant="ghost"
              onClick={() =>
                setOxygenPercent((prev) => (prev <= 20 ? 68 : 18))
              }
            >
              {oxygenPercent <= 20 ? 'Restore O₂' : 'Test Low O₂'}
            </UIActionButton>
          </UIPanel>
        </div>

        {/* CENTER RETICLE & CONTEXTUAL INTERACTION */}
        <div className="relative flex-1 flex flex-col items-center justify-center pointer-events-none my-4">
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-2">
              <Crosshair
                className={`w-6 h-6 ${
                  scanActive
                    ? 'text-[var(--lio-status-caution)]'
                    : 'text-[var(--lio-text-primary)]'
                }`}
                aria-hidden="true"
              />
              {isFirstPerson && customization.elements.scannerTelemetry && (
                <span className="lio-tabular text-[11px] px-2 py-0.5 rounded-[var(--lio-radius-xs)] bg-[var(--lio-surface-hud)] border border-[var(--lio-border-subtle)] text-[var(--lio-accent-cyan)]">
                  {scanActive ? 'CRYSTAL NODE · 2.1m' : 'OPTIC READY'}
                </span>
              )}
            </div>

            {customization.elements.interactionPrompts && (
              <UIInteractionPrompt
                kind={activePrompt.kind}
                actionLabel={activePrompt.actionLabel}
                targetName={activePrompt.targetName}
                distanceMeters={activePrompt.distanceMeters}
                onActivate={() =>
                  setPromptIndex(
                    (idx) => (idx + 1) % PREVIEW_INTERACTIONS.length
                  )
                }
              />
            )}
          </div>
        </div>

        {/* BOTTOM PERIMETER: Vitals + Hotbar + Suit/Mode Readout */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
          {customization.elements.vitals ? (
            <UIPanel
              variant={oxygenPercent <= 20 ? 'critical' : 'hud'}
              padding="sm"
              className="w-full lg:w-[290px] flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--lio-border-subtle)]">
                <UIStatusIndicator
                  label={
                    oxygenPercent <= 20
                      ? 'EVA Low Reserve'
                      : 'EVA Atmospheric Seal'
                  }
                  tone={oxygenPercent <= 20 ? 'critical' : 'safe'}
                />
                <span className="lio-tabular text-[11px] text-[var(--lio-text-secondary)] inline-flex items-center gap-1">
                  <Thermometer className="w-3 h-3" aria-hidden="true" />
                  -118°C
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <UIProgressIndicator
                  label="Suit Hull"
                  value={healthPercent}
                  unit="%"
                  tone={healthTone}
                  segments={isFirstPerson ? 6 : undefined}
                  icon={<Heart className="w-3.5 h-3.5" />}
                />
                <UIProgressIndicator
                  label="O₂ Reserve"
                  value={oxygenPercent}
                  unit="%"
                  tone={oxygenTone}
                  segments={isFirstPerson ? 6 : undefined}
                  icon={<Wind className="w-3.5 h-3.5" />}
                />
              </div>
            </UIPanel>
          ) : (
            <div />
          )}

          {customization.elements.hotbar && (
            <UIPanel
              variant="hud"
              padding="sm"
              interactive
              className="flex flex-col items-center gap-1.5 self-center"
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="font-display font-semibold text-[var(--lio-text-primary)]">
                  {PREVIEW_HOTBAR_ITEMS[selectedSlot].name}
                </span>
                <span aria-hidden="true" className="text-[var(--lio-text-muted)]">
                  ·
                </span>
                <span className="lio-tabular text-[11px] text-[var(--lio-text-secondary)]">
                  {PREVIEW_HOTBAR_ITEMS[selectedSlot].category}
                </span>
              </div>
              <div
                role="toolbar"
                aria-label="Preview Equipment Hotbar"
                className="flex flex-wrap items-center justify-center gap-1.5"
              >
                {PREVIEW_HOTBAR_ITEMS.map((item) => {
                  const active = item.slot === selectedSlot;
                  return (
                    <button
                      key={item.slot}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Slot ${item.slot + 1}: ${item.name}`}
                      onClick={() => setSelectedSlot(item.slot)}
                      className={`lio-focus-ring relative min-w-[44px] h-[44px] sm:min-w-[48px] sm:h-[48px] px-2 rounded-[var(--lio-radius-sm)] border flex flex-col items-center justify-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--lio-accent-cyan-dim)] border-[var(--lio-accent-cyan)] text-[var(--lio-accent-cyan)]'
                          : 'bg-[var(--lio-surface-inset)] border-[var(--lio-border-subtle)] text-[var(--lio-text-secondary)] hover:border-[var(--lio-border-strong)]'
                      }`}
                    >
                      <span className="lio-tabular text-[11px] font-semibold leading-none">
                        {item.shortTag}
                      </span>
                      <span className="lio-tabular text-[10px] text-[var(--lio-text-muted)] mt-0.5 leading-none">
                        ×{item.quantity}
                      </span>
                    </button>
                  );
                })}
              </div>
            </UIPanel>
          )}

          <UIPanel
            variant="hud"
            padding="sm"
            className="hidden lg:flex w-[240px] flex-col gap-1.5"
          >
            <div className="flex items-center justify-between text-[11px] lio-tabular text-[var(--lio-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--lio-status-safe)]" aria-hidden="true" />
                MK-IV EVA
              </span>
              <span>{isFirstPerson ? 'VISOR ACTIVE' : 'HUD COMPACT'}</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--lio-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Backpack className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                [E] Cargo
              </span>
              <span className="inline-flex items-center gap-1">
                <MapIcon className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                [N] Map
              </span>
              <span className="inline-flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                [V] View
              </span>
            </div>
          </UIPanel>
        </div>
      </UIContainer>
    </div>
  );
}
