import { useState } from 'react';
import { ArrowLeft, Layers } from 'lucide-react';
import {
  DEFAULT_HUD_CUSTOMIZATION,
  type HudCustomizationSettings,
} from '../design-system/HudCustomizationContract';
import { UIActionButton } from '../design-system/UIActionButton';
import { ExpeditionHudPreview } from './ExpeditionHudPreview';
import { HudCustomizationPreview } from './HudCustomizationPreview';
import {
  CompactNotificationPreview,
  CriticalNotificationPreview,
  DiscoveryNotificationPreview,
  OriCommunicationPreview,
} from './NotificationAndCommsPreviews';
import {
  PREVIEW_SCREENS,
  type PreviewScreenId,
} from './PreviewData';
import { WristComputerPreview } from './WristComputerPreview';

export interface ExpeditionUIPreviewSuiteProps {
  initialScreen?: PreviewScreenId;
  onExit?: () => void;
}

export function isValidPreviewScreenId(
  value: string | null
): value is PreviewScreenId {
  return PREVIEW_SCREENS.some((s) => s.id === value);
}

/**
 * Isolated Stage UI-1 Design System & Representative Screen Workbench.
 * Renders all 8 required interactive screens using production UI primitives
 * without injecting preview state into GameStateStore or SaveGameV8.
 */
export function ExpeditionUIPreviewSuite({
  initialScreen = 'fp-hud',
  onExit,
}: ExpeditionUIPreviewSuiteProps) {
  const [activeScreen, setActiveScreen] =
    useState<PreviewScreenId>(initialScreen);
  const [hudCustomization, setHudCustomization] =
    useState<HudCustomizationSettings>(() => ({ ...DEFAULT_HUD_CUSTOMIZATION }));

  const activeMeta =
    PREVIEW_SCREENS.find((s) => s.id === activeScreen) ?? PREVIEW_SCREENS[0];

  return (
    <div
      role="region"
      aria-label="Lost in Orbit Expedition Interface Preview Suite"
      data-testid="ui1-preview-suite"
      data-lio-reduced-motion={
        hudCustomization.reducedMotion ? 'true' : undefined
      }
      data-lio-high-contrast={
        hudCustomization.highContrastMode ? 'true' : undefined
      }
      className="fixed inset-0 z-50 flex flex-col bg-[var(--lio-bg-void)] text-[var(--lio-text-primary)] overflow-hidden"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Top Preview Navigation Bar */}
      <header className="shrink-0 bg-[var(--lio-bg-graphite)] border-b border-[var(--lio-border-default)]">
        <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3 border-b border-[var(--lio-border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers
              className="w-4 h-4 text-[var(--lio-accent-cyan)] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold tracking-[0.04em] text-[var(--lio-text-primary)] truncate">
                Expedition Interface · {activeMeta.title}
              </div>
              <div className="hidden sm:block text-xs text-[var(--lio-text-muted)] truncate">
                {activeMeta.subtitle}
              </div>
            </div>
          </div>

          {onExit && (
            <UIActionButton
              size="sm"
              variant="secondary"
              data-testid="ui1-preview-exit"
              icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={onExit}
            >
              Exit Preview
            </UIActionButton>
          )}
        </div>

        <nav
          aria-label="Representative Preview Screens"
          className="px-3 sm:px-5 py-1.5 flex items-center gap-1.5 overflow-x-auto w-full min-w-0"
        >
          {PREVIEW_SCREENS.map((screen) => {
            const active = screen.id === activeScreen;
            return (
              <button
                key={screen.id}
                type="button"
                data-testid={`ui1-tab-${screen.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveScreen(screen.id)}
                className={`lio-focus-ring min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-[var(--lio-radius-sm)] border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--lio-accent-cyan)] border-[var(--lio-accent-cyan)] text-[var(--lio-text-inverse)] font-semibold'
                    : 'bg-[var(--lio-surface-elevated)] border-[var(--lio-border-subtle)] text-[var(--lio-text-secondary)] hover:text-[var(--lio-text-primary)] hover:border-[var(--lio-border-strong)]'
                }`}
              >
                {screen.shortLabel}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Active Preview Stage */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        {activeScreen === 'fp-hud' && (
          <ExpeditionHudPreview
            key="fp"
            initialCameraMode="first-person"
            customization={hudCustomization}
            onCameraModeChange={(mode) =>
              setActiveScreen(mode === 'first-person' ? 'fp-hud' : 'tp-hud')
            }
          />
        )}

        {activeScreen === 'tp-hud' && (
          <ExpeditionHudPreview
            key="tp"
            initialCameraMode="third-person"
            customization={hudCustomization}
            onCameraModeChange={(mode) =>
              setActiveScreen(mode === 'first-person' ? 'fp-hud' : 'tp-hud')
            }
          />
        )}

        {activeScreen === 'toast-mission' && <CompactNotificationPreview />}

        {activeScreen === 'critical' && <CriticalNotificationPreview />}

        {activeScreen === 'ori-comms' && <OriCommunicationPreview />}

        {activeScreen === 'discovery' && <DiscoveryNotificationPreview />}

        {activeScreen === 'hud-settings' && (
          <HudCustomizationPreview
            value={hudCustomization}
            onChange={setHudCustomization}
          />
        )}

        {activeScreen === 'wrist-computer' && <WristComputerPreview />}
      </main>
    </div>
  );
}
