import { useState } from 'react';
import {
  Activity,
  Backpack,
  BookOpen,
  Compass,
  GitBranch,
  Map as MapIcon,
  ShieldCheck,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  WRIST_COMPUTER_MODULES,
  type WristModuleId,
} from '../design-system/ImmersionVisualSpecs';
import { UIPanel } from '../design-system/UIPanel';
import { UIProgressIndicator } from '../design-system/UIProgressIndicator';
import { UISectionHeader } from '../design-system/UISectionHeader';
import { UIStatusIndicator } from '../design-system/UIStatusIndicator';
import { PREVIEW_HOTBAR_ITEMS } from './PreviewData';

const MODULE_ICONS: Record<WristModuleId, typeof Compass> = {
  mission: Compass,
  map: MapIcon,
  inventory: Backpack,
  research: BookOpen,
  mystery_board: GitBranch,
  suit_diagnostics: Activity,
};

/**
 * Screen 8: Full-Screen Wrist-Computer Layout Preview.
 * Unifies Mission, Map, Inventory, Research, Mystery Board, and Suit Diagnostics
 * inside one diegetic EVA wrist-terminal shell.
 */
export function WristComputerPreview() {
  const [activeModule, setActiveModule] = useState<WristModuleId>('mission');
  const activeSpec =
    WRIST_COMPUTER_MODULES.find((m) => m.id === activeModule) ??
    WRIST_COMPUTER_MODULES[0];

  return (
    <div
      data-testid="preview-wrist-computer"
      className="flex flex-col gap-4 p-3 sm:p-6 max-w-6xl mx-auto w-full"
    >
      <UIPanel variant="elevated" padding="none" className="overflow-hidden">
        {/* Wrist Terminal Top Telemetry Strip */}
        <div className="px-4 sm:px-5 py-3.5 bg-[var(--lio-bg-graphite)] border-b border-[var(--lio-border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="lio-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--lio-accent-cyan)]">
              MK-IV Wrist Terminal · Aethelgard-IV Expedition
            </span>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--lio-text-primary)]">
              {activeSpec.label}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <UIStatusIndicator label="EVA Link Nominal" tone="safe" />
            <span className="lio-tabular text-[11px] text-[var(--lio-text-secondary)]">
              SOL 04 · 142.8 MHz
            </span>
          </div>
        </div>

        {/* Body Grid: Left Nav Rail (Desktop) / Horizontal Scroll Strip (Mobile) + Main Pane */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
          <nav
            aria-label="Wrist Computer Modules"
            className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-[var(--lio-border-subtle)] bg-[var(--lio-bg-void)] p-2.5 flex md:flex-col gap-1.5 overflow-x-auto"
          >
            {WRIST_COMPUTER_MODULES.map((mod) => {
              const Icon = MODULE_ICONS[mod.id];
              const isActive = mod.id === activeModule;
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`wrist-tab-${mod.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveModule(mod.id)}
                  className={`lio-focus-ring min-h-[44px] px-3 py-2 rounded-[var(--lio-radius-sm)] border flex items-center justify-between gap-2 text-left whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[var(--lio-accent-cyan-dim)] border-[var(--lio-accent-cyan-border)] text-[var(--lio-text-primary)]'
                      : 'bg-transparent border-transparent text-[var(--lio-text-secondary)] hover:bg-[var(--lio-bg-graphite)] hover:border-[var(--lio-border-subtle)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-[var(--lio-accent-cyan)]'
                          : 'text-[var(--lio-text-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{mod.label}</span>
                  </span>
                  <span className="hidden md:inline lio-tabular text-[11px] text-[var(--lio-text-muted)]">
                    [{mod.shortcut}]
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="md:col-span-8 lg:col-span-9 p-4 sm:p-6 bg-[var(--lio-bg-navy)] flex flex-col gap-5">
            <UISectionHeader
              title={activeSpec.label}
              subtitle={activeSpec.summary}
              as="h3"
            />

            {activeModule === 'mission' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-2">
                  <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                    ACT I · CHAPTER 02
                  </span>
                  <div className="font-display text-base font-semibold">
                    The Silent Outpost
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Restore Outpost-04 auxiliary power, decrypt Sector-B access logs, and triangulate the glacial 142.8 MHz beacon.
                  </p>
                  <UIProgressIndicator
                    label="Chapter Objectives"
                    value={2}
                    max={4}
                    valueLabel="2 / 4"
                    tone="accent"
                  />
                </UIPanel>

                <UIPanel variant="surface" padding="md" className="flex flex-col gap-2">
                  <span className="lio-tabular text-[11px] text-[var(--lio-text-muted)]">
                    ACTIVE LEAD
                  </span>
                  <div className="font-display text-base font-semibold">
                    Verify Auxiliary Solar Bus
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Inspect the western solar junction box (X 16 · Z -82) and replace blown cryo-fuses.
                  </p>
                  <UIStatusIndicator label="Beacon Signal Active" tone="safe" detail="48m NE" />
                </UIPanel>
              </div>
            )}

            {activeModule === 'map' && (
              <UIPanel variant="inset" padding="md" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                    SURFACE LAYER · NOVA-7 POLAR BASIN
                  </span>
                  <span className="lio-tabular text-[var(--lio-text-secondary)]">
                    PLAYER X 16 · Z -82
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <UIPanel variant="surface" padding="sm">
                    <div className="text-xs font-medium">Landing Pod 01</div>
                    <div className="lio-tabular text-[11px] text-[var(--lio-text-muted)]">
                      Safe Zone · 76m SW
                    </div>
                  </UIPanel>
                  <UIPanel variant="surface" padding="sm">
                    <div className="text-xs font-medium">Outpost-04</div>
                    <div className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                      Current Sector · 12m N
                    </div>
                  </UIPanel>
                  <UIPanel variant="surface" padding="sm">
                    <div className="text-xs font-medium">Sub-Glacial Shaft</div>
                    <div className="lio-tabular text-[11px] text-[var(--lio-status-caution)]">
                      Sealed · 118m NE
                    </div>
                  </UIPanel>
                </div>
              </UIPanel>
            )}

            {activeModule === 'inventory' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {PREVIEW_HOTBAR_ITEMS.map((item) => (
                  <UIPanel key={item.slot} variant="surface" padding="sm" className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="lio-tabular text-[var(--lio-accent-cyan)]">
                        {item.shortTag}
                      </span>
                      <span className="lio-tabular text-[var(--lio-text-secondary)]">
                        ×{item.quantity}
                      </span>
                    </div>
                    <div className="font-display text-sm font-medium text-[var(--lio-text-primary)]">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-[var(--lio-text-muted)]">
                      {item.category}
                    </div>
                  </UIPanel>
                ))}
              </div>
            )}

            {activeModule === 'research' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-1.5">
                  <div className="lio-tabular text-[11px] text-[var(--lio-status-safe)]">
                    MINERAL · VERIFIED
                  </div>
                  <div className="font-display text-sm font-semibold">
                    Cryo-Quartz Lattice
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Resonates cleanly at 142.8 MHz under low-temperature compression; suitable for oscillator repair.
                  </p>
                </UIPanel>
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-1.5">
                  <div className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                    FAUNA · OBSERVED
                  </div>
                  <div className="font-display text-sm font-semibold">
                    Glimmer Drifter
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Non-hostile sky-drifter drawn to exposed thermal vents and harmonic crystal ridges.
                  </p>
                </UIPanel>
              </div>
            )}

            {activeModule === 'mystery_board' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-1.5">
                  <div className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)]">
                    EVIDENCE 01 · RECOVERED
                  </div>
                  <div className="font-display text-sm font-semibold">
                    Outpost-04 Power Log
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Records intentional shutdown of long-range uplink 14 hours before Aethelgard-IV entered NOVA-7 orbit.
                  </p>
                </UIPanel>
                <UIPanel variant="caution" padding="md" className="flex flex-col gap-1.5">
                  <div className="lio-tabular text-[11px] text-[var(--lio-status-caution)]">
                    DEDUCTION PENDING
                  </div>
                  <div className="font-display text-sm font-semibold">
                    Quarantine Protocol Origin
                  </div>
                  <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed">
                    Connect Sub-Glacial Borehole Sample with Outpost-04 Relay Log to confirm cause of evacuation.
                  </p>
                </UIPanel>
              </div>
            )}

            {activeModule === 'suit_diagnostics' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-3">
                  <UIProgressIndicator
                    label="Primary O₂ Tank"
                    value={68}
                    unit="%"
                    tone="accent"
                    segments={6}
                    icon={<Wind className="w-3.5 h-3.5" />}
                  />
                  <UIProgressIndicator
                    label="Suit Structural Integrity"
                    value={92}
                    unit="%"
                    tone="safe"
                    segments={6}
                    icon={<ShieldCheck className="w-3.5 h-3.5" />}
                  />
                </UIPanel>
                <UIPanel variant="surface" padding="md" className="flex flex-col gap-2">
                  <UIStatusIndicator
                    label="Thermal Seal"
                    tone="safe"
                    detail="94% · Nominal at -118°C"
                  />
                  <div className="flex items-center gap-2 text-xs text-[var(--lio-text-secondary)] pt-1">
                    <Thermometer className="w-3.5 h-3.5 text-[var(--lio-accent-cyan)]" aria-hidden="true" />
                    <span>Internal Suit Temp: +20.4°C</span>
                  </div>
                  <div className="text-xs text-[var(--lio-text-muted)]">
                    Upgrades Equipped: Standard O₂ Tank · Base Cryo Seal
                  </div>
                </UIPanel>
              </div>
            )}
          </div>
        </div>
      </UIPanel>
    </div>
  );
}
