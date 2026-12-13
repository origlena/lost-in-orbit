import { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  FileSearch,
  MapPin,
  Pickaxe,
  Plus,
  Radio,
  RotateCcw,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import type {
  DiscoveryKind,
  OriOperationalState,
} from '../design-system/ImmersionVisualSpecs';
import {
  NOTIFICATION_REGION_POLICIES,
  type NotificationItem,
} from '../design-system/NotificationArchitecture';
import { UIActionButton } from '../design-system/UIActionButton';
import { UICommunicationIndicator } from '../design-system/UICommunicationIndicator';
import { UINotificationPreview } from '../design-system/UINotificationPreview';
import { UIPanel } from '../design-system/UIPanel';
import { UIProgressIndicator } from '../design-system/UIProgressIndicator';
import { UISectionHeader } from '../design-system/UISectionHeader';
import { UIStatusIndicator } from '../design-system/UIStatusIndicator';
import {
  INITIAL_PREVIEW_MISSIONS,
  INITIAL_PREVIEW_TOASTS,
  PREVIEW_CRITICAL_ALERTS,
  PREVIEW_DISCOVERY_CARDS,
  PREVIEW_ORI_SAMPLES,
} from './PreviewData';

/**
 * Screen 3: Compact & Mission Notifications inside reserved edge regions.
 */
export function CompactNotificationPreview() {
  const [toasts, setToasts] = useState<NotificationItem[]>(() => [
    ...INITIAL_PREVIEW_TOASTS,
  ]);
  const [missions, setMissions] = useState<NotificationItem[]>(() => [
    ...INITIAL_PREVIEW_MISSIONS,
  ]);

  const simulateDuplicatePickup = () => {
    setToasts((prev) => {
      const existing = prev.find((t) => t.dedupeKey === 'pickup_cryo_quartz');
      if (existing) {
        return prev.map((t) =>
          t.id === existing.id
            ? { ...t, repeatCount: t.repeatCount + 1 }
            : t
        );
      }
      return [INITIAL_PREVIEW_TOASTS[0], ...prev].slice(
        0,
        NOTIFICATION_REGION_POLICIES.toast.maxVisible
      );
    });
  };

  const resetSamples = () => {
    setToasts([...INITIAL_PREVIEW_TOASTS]);
    setMissions([...INITIAL_PREVIEW_MISSIONS]);
  };

  return (
    <div
      data-testid="preview-compact-notifications"
      className="flex flex-col gap-5 p-4 sm:p-6 max-w-6xl mx-auto w-full"
    >
      <UISectionHeader
        kicker="UI-3 Notification Architecture · Reserved Edge Regions"
        title="Compact Toasts & Mission Updates"
        subtitle="Routine notifications anchor cleanly to perimeter corners with full multi-line text wrapping and duplicate suppression—never blocking the center gameplay viewport."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <UIActionButton
              size="sm"
              variant="secondary"
              icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={simulateDuplicatePickup}
            >
              Stack Item Toast
            </UIActionButton>
            <UIActionButton
              size="sm"
              variant="ghost"
              icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={resetSamples}
            >
              Reset
            </UIActionButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <UIPanel variant="surface" padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--lio-text-secondary)]">
            <span className="font-display font-semibold text-[var(--lio-text-primary)]">
              Region: Top-Left Mission Rail
            </span>
            <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
              Max {NOTIFICATION_REGION_POLICIES.mission.maxVisible} · 4800ms
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            {missions.map((item) => (
              <UINotificationPreview
                key={item.id}
                category="mission"
                title={item.title}
                body={item.body}
                metadata={item.metadata}
                onAcknowledge={() =>
                  setMissions((prev) => prev.filter((m) => m.id !== item.id))
                }
              />
            ))}
            {missions.length === 0 && (
              <div className="p-4 text-xs text-[var(--lio-text-muted)] border border-dashed border-[var(--lio-border-subtle)] rounded-[var(--lio-radius-sm)]">
                Mission rail clear. Use Reset to restore sample.
              </div>
            )}
          </div>
        </UIPanel>

        <UIPanel variant="surface" padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--lio-text-secondary)]">
            <span className="font-display font-semibold text-[var(--lio-text-primary)]">
              Region: Bottom-Left Toast Rail
            </span>
            <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
              Max {NOTIFICATION_REGION_POLICIES.toast.maxVisible} · 3200ms
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            {toasts.map((item) => (
              <UINotificationPreview
                key={item.id}
                category="toast"
                title={item.title}
                body={item.body}
                metadata={item.metadata}
                repeatCount={item.repeatCount}
                onAcknowledge={() =>
                  setToasts((prev) => prev.filter((t) => t.id !== item.id))
                }
              />
            ))}
            {toasts.length === 0 && (
              <div className="p-4 text-xs text-[var(--lio-text-muted)] border border-dashed border-[var(--lio-border-subtle)] rounded-[var(--lio-radius-sm)]">
                Toast rail clear. Use Stack Item Toast or Reset.
              </div>
            )}
          </div>
        </UIPanel>
      </div>
    </div>
  );
}

/**
 * Screen 4: Critical Notifications requiring explicit acknowledgment or condition resolution.
 */
export function CriticalNotificationPreview() {
  const [acknowledgedKinds, setAcknowledgedKinds] = useState<string[]>([]);

  const visibleAlerts = PREVIEW_CRITICAL_ALERTS.filter(
    (a) => !acknowledgedKinds.includes(a.kind)
  );

  return (
    <div
      data-testid="preview-critical-notifications"
      className="flex flex-col gap-5 p-4 sm:p-6 max-w-5xl mx-auto w-full"
    >
      <UISectionHeader
        kicker="Priority Tier 4 · Top-Center Alert Band"
        title="Critical Survival & Hazard Warnings"
        subtitle="Critical warnings never auto-fade while active. They remain pinned with assertive ARIA alerts until acknowledged or until the survival condition resolves."
        action={
          <UIActionButton
            size="sm"
            variant="secondary"
            icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => setAcknowledgedKinds([])}
          >
            Restore All Hazards
          </UIActionButton>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleAlerts.map((alert) => (
          <UINotificationPreview
            key={alert.kind}
            category="critical"
            title={alert.title}
            body={alert.body}
            metadata={alert.metadata}
            onAcknowledge={() =>
              setAcknowledgedKinds((prev) => [...prev, alert.kind])
            }
          />
        ))}
      </div>

      {visibleAlerts.length === 0 && (
        <UIPanel variant="safe" padding="md" className="flex items-center justify-between gap-3">
          <UIStatusIndicator
            label="All critical hazards acknowledged"
            tone="safe"
            detail="Suit pressure and thermal seals stabilized"
          />
          <UIActionButton
            size="sm"
            variant="secondary"
            onClick={() => setAcknowledgedKinds([])}
          >
            Re-trigger Alerts
          </UIActionButton>
        </UIPanel>
      )}
    </div>
  );
}

/**
 * Screen 5: ORI Communication states, waveform indicator, dialogue panel, and subtitles.
 */
export function OriCommunicationPreview() {
  const [oriState, setOriState] = useState<OriOperationalState>('speaking');
  const sample = PREVIEW_ORI_SAMPLES[oriState];

  const states: readonly OriOperationalState[] = [
    'online',
    'listening',
    'processing',
    'speaking',
  ];

  return (
    <div
      data-testid="preview-ori-comms"
      className="flex flex-col gap-5 p-4 sm:p-6 max-w-5xl mx-auto w-full"
    >
      <UISectionHeader
        kicker="Immersion Foundation · ORI Suit AI Telemetry"
        title="ORI Communication States & Subtitles"
        subtitle="Dedicated communication channel separating compact standby/listening status from expanded story transmissions and accessible voice captions."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {states.map((st) => (
              <UIActionButton
                key={st}
                size="sm"
                variant={oriState === st ? 'primary' : 'secondary'}
                data-testid={`preview-ori-state-${st}`}
                onClick={() => setOriState(st)}
              >
                {st.charAt(0).toUpperCase() + st.slice(1)}
              </UIActionButton>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <UIPanel variant="surface" padding="md" className="flex flex-col gap-3">
          <div className="text-xs font-display font-semibold text-[var(--lio-text-primary)]">
            Compact Edge Indicator
          </div>
          <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
            Shown during active exploration without interrupting line of sight.
          </p>
          <div className="pt-1">
            <UICommunicationIndicator
              state={oriState}
              variant="compact"
            />
          </div>
        </UIPanel>

        <UIPanel
          variant="surface"
          padding="md"
          className="lg:col-span-2 flex flex-col gap-4"
        >
          <div className="text-xs font-display font-semibold text-[var(--lio-text-primary)]">
            Story Dialogue & Subtitle Presentation
          </div>

          <UICommunicationIndicator
            state={oriState}
            variant="expanded"
            channel={sample.channel}
            message={sample.message}
          />

          <div
            role="status"
            aria-live="polite"
            className="w-full rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-inset)] border border-[var(--lio-border-subtle)] px-4 py-3 text-center"
          >
            <div className="lio-tabular text-[11px] uppercase tracking-[0.1em] text-[var(--lio-accent-cyan)] mb-1">
              Synchronized Subtitle Strip
            </div>
            <p className="text-sm text-[var(--lio-text-primary)] leading-relaxed break-words">
              {sample.subtitle}
            </p>
          </div>
        </UIPanel>
      </div>
    </div>
  );
}

const DISCOVERY_ICON: Record<DiscoveryKind, typeof MapPin> = {
  location: MapPin,
  creature: Sparkles,
  geology: Pickaxe,
  research: FileSearch,
};

/**
 * Screen 6: Discovery Notification & Scanner Telemetry Preview.
 */
export function DiscoveryNotificationPreview() {
  const [selectedKind, setSelectedKind] = useState<DiscoveryKind>('location');
  const [signalStrength, setSignalStrength] = useState(82);

  const activeCard =
    PREVIEW_DISCOVERY_CARDS.find((c) => c.kind === selectedKind) ??
    PREVIEW_DISCOVERY_CARDS[0];
  const Icon = DISCOVERY_ICON[activeCard.kind];
  const activeBars = Math.max(1, Math.min(5, Math.ceil((signalStrength / 100) * 5)));

  return (
    <div
      data-testid="preview-discovery"
      className="flex flex-col gap-5 p-4 sm:p-6 max-w-5xl mx-auto w-full"
    >
      <UISectionHeader
        kicker="Exploration & Scanner Telemetry"
        title="Discovery Cards & Signal Calibration"
        subtitle="Consistent visual language for landmark, fauna, geological, and archive discoveries paired with calibrated MHz scanner readouts."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {PREVIEW_DISCOVERY_CARDS.map((card) => (
              <UIActionButton
                key={card.kind}
                size="sm"
                variant={selectedKind === card.kind ? 'primary' : 'secondary'}
                onClick={() => setSelectedKind(card.kind)}
              >
                {card.kind.charAt(0).toUpperCase() + card.kind.slice(1)}
              </UIActionButton>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <div className="lg:col-span-3 flex flex-col gap-4">
          <UINotificationPreview
            category="discovery"
            title={activeCard.title}
            body={activeCard.summary}
            metadata={activeCard.classification}
            onInspect={() => {}}
          />

          <UIPanel variant="elevated" padding="lg" className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[var(--lio-radius-sm)] bg-[var(--lio-accent-cyan-dim)] border border-[var(--lio-accent-cyan-border)] flex items-center justify-center shrink-0">
                <Icon
                  className="w-5 h-5 text-[var(--lio-accent-cyan)]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <div className="lio-tabular text-[11px] uppercase tracking-[0.08em] text-[var(--lio-accent-cyan)]">
                  {activeCard.classification}
                </div>
                <h3 className="font-display text-lg font-semibold text-[var(--lio-text-primary)] break-words">
                  {activeCard.title}
                </h3>
              </div>
            </div>

            <p className="text-sm text-[var(--lio-text-secondary)] leading-relaxed break-words">
              {activeCard.summary}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--lio-border-subtle)]">
              {activeCard.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-2.5 rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-inset)] border border-[var(--lio-border-subtle)] flex flex-col gap-0.5 min-w-0"
                >
                  <span className="text-[11px] text-[var(--lio-text-muted)]">
                    {m.label}
                  </span>
                  <span className="lio-tabular text-xs font-semibold text-[var(--lio-text-primary)] break-words">
                    {m.value}
                  </span>
                </div>
              ))}
            </div>
          </UIPanel>
        </div>

        <UIPanel
          variant="surface"
          padding="lg"
          className="lg:col-span-2 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[var(--lio-text-primary)]">
              <ScanLine
                className="w-4 h-4 text-[var(--lio-accent-cyan)]"
                aria-hidden="true"
              />
              Field Scanner Telemetry
            </span>
            <span className="lio-tabular text-xs text-[var(--lio-accent-cyan)]">
              142.8 MHz
            </span>
          </div>

          <UIProgressIndicator
            label="Scan Lock Progress"
            value={signalStrength}
            unit="%"
            tone={signalStrength >= 75 ? 'safe' : 'accent'}
            segments={8}
            icon={<Compass className="w-3.5 h-3.5" />}
          />

          <div className="flex items-center justify-between p-3 rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-inset)] border border-[var(--lio-border-subtle)]">
            <div className="flex items-center gap-2 text-xs text-[var(--lio-text-secondary)]">
              <Radio
                className="w-4 h-4 text-[var(--lio-accent-cyan)]"
                aria-hidden="true"
              />
              <span>Carrier Strength</span>
            </div>
            <div className="flex items-end gap-1 h-4" aria-label={`Signal strength ${activeBars} of 5`}>
              {[1, 2, 3, 4, 5].map((bar) => (
                <span
                  key={bar}
                  className={`w-1.5 rounded-[1px] ${
                    bar <= activeBars
                      ? 'bg-[var(--lio-accent-cyan)]'
                      : 'bg-[var(--lio-bg-charcoal)]'
                  }`}
                  style={{ height: `${bar * 3 + 2}px` }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <UIActionButton
              size="sm"
              variant="primary"
              onClick={() => setSignalStrength(100)}
            >
              Lock Target (100%)
            </UIActionButton>
            <UIActionButton
              size="sm"
              variant="secondary"
              onClick={() =>
                setSignalStrength((s) => (s === 100 ? 48 : Math.min(100, s + 18)))
              }
            >
              Step Pulse
            </UIActionButton>
          </div>
        </UIPanel>
      </div>
    </div>
  );
}
