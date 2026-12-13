import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LIO_BREAKPOINTS,
  LIO_COLORS,
  LIO_CSS_VARIABLES,
  LIO_SAFE_AREA,
  LIO_Z_INDEX,
} from './tokens';
import {
  NOTIFICATION_REGION_POLICIES,
  scheduleRegionNotifications,
  selectNotificationRegion,
  shouldSuppressDuplicate,
  tickNotifications,
  type NotificationItem,
} from './NotificationArchitecture';
import {
  computeHudCssVars,
  DEFAULT_HUD_CUSTOMIZATION,
  getHudPresetDefaults,
  HUD_OPACITY_MAX,
  HUD_OPACITY_MIN,
  HUD_SCALE_MAX,
  HUD_SCALE_MIN,
  sanitizeHudCustomization,
} from './HudCustomizationContract';

test('Design tokens expose coherent colors, z-index hierarchy, safe-area and CSS variables', () => {
  assert.equal(LIO_COLORS.background.void, '#06090f');
  assert.equal(LIO_COLORS.accent.cyan, '#67d4e8');
  assert.ok(LIO_Z_INDEX.canvas < LIO_Z_INDEX.visor);
  assert.ok(LIO_Z_INDEX.visor < LIO_Z_INDEX.hud);
  assert.ok(LIO_Z_INDEX.hud < LIO_Z_INDEX.notifications);
  assert.ok(LIO_Z_INDEX.notifications < LIO_Z_INDEX.modal);
  assert.ok(LIO_Z_INDEX.modal < LIO_Z_INDEX.overlay);
  assert.ok(LIO_SAFE_AREA.minTouchTargetPx >= 44);
  assert.equal(LIO_BREAKPOINTS.desktopWidth, 1440);
  assert.equal(LIO_BREAKPOINTS.mobilePortraitWidth, 390);
  assert.equal(LIO_BREAKPOINTS.mobileSmallWidth, 360);

  const tokensCssPath = path.resolve(
    process.cwd(),
    'src/ui/design-system/tokens.css'
  );
  const cssContent = fs.readFileSync(tokensCssPath, 'utf8');
  for (const cssVar of LIO_CSS_VARIABLES) {
    assert.ok(
      cssContent.includes(cssVar),
      `Expected tokens.css to define ${cssVar}`
    );
  }
  assert.ok(cssContent.includes('safe-area-inset-top'));
  assert.ok(cssContent.includes('[data-lio-high-contrast=\'true\']'));
  assert.ok(cssContent.includes('[data-lio-reduced-motion=\'true\']'));
});

test('Notification architecture assigns non-center regions for routine items and persists critical alerts', () => {
  assert.equal(selectNotificationRegion('toast'), 'bottom-left-rail');
  assert.equal(selectNotificationRegion('mission'), 'top-left-mission');
  assert.equal(selectNotificationRegion('discovery'), 'top-right-discovery');
  assert.equal(selectNotificationRegion('communication'), 'bottom-center-comms');
  assert.equal(selectNotificationRegion('critical'), 'top-center-alert');
  assert.equal(selectNotificationRegion('cinematic'), 'center-cinematic');

  assert.equal(NOTIFICATION_REGION_POLICIES.toast.blocksCenterGameplay, false);
  assert.equal(NOTIFICATION_REGION_POLICIES.mission.blocksCenterGameplay, false);
  assert.equal(NOTIFICATION_REGION_POLICIES.critical.requiresExplicitResolution, true);
  assert.equal(NOTIFICATION_REGION_POLICIES.critical.ariaLive, 'assertive');

  const items: NotificationItem[] = [
    {
      id: 't1',
      category: 'toast',
      title: 'Item 1',
      dedupeKey: 'crystal',
      createdAtMs: 1000,
      remainingMs: 3000,
      repeatCount: 1,
      acknowledged: false,
      resolved: false,
    },
    {
      id: 'c1',
      category: 'critical',
      title: 'Low Oxygen',
      createdAtMs: 1200,
      remainingMs: null,
      repeatCount: 1,
      acknowledged: false,
      resolved: false,
      conditionActive: true,
    },
  ];

  // Duplicate suppression catches identical dedupeKey inside window
  const dup = shouldSuppressDuplicate(items, 'crystal', 2500);
  assert.equal(dup?.id, 't1');
  assert.equal(shouldSuppressDuplicate(items, 'crystal', 8000), null);

  // Pause freezes timers
  const pausedTick = tickNotifications(items, 5000, true);
  assert.equal(pausedTick.find((i) => i.id === 't1')?.remainingMs, 3000);

  // Active tick expires toast while critical alert persists indefinitely
  const activeTick = tickNotifications(items, 5000, false);
  assert.equal(activeTick.find((i) => i.id === 't1'), undefined);
  assert.equal(activeTick.find((i) => i.id === 'c1')?.id, 'c1');

  const scheduledCritical = scheduleRegionNotifications(activeTick, 'critical');
  assert.equal(scheduledCritical.length, 1);
});

test('HUD customization contract sanitizes values, supports presets, and generates CSS vars', () => {
  const minimal = getHudPresetDefaults('minimal');
  assert.equal(minimal.preset, 'minimal');
  assert.equal(minimal.elements.objectives, false);
  assert.equal(minimal.elements.vitals, true);

  const sanitized = sanitizeHudCustomization({
    preset: 'assisted',
    hudScale: 5.0,
    hudOpacity: 0.1,
    screenShakeIntensity: -2,
    reducedMotion: true,
    highContrastMode: true,
  });

  assert.equal(sanitized.preset, 'assisted');
  assert.equal(sanitized.hudScale, HUD_SCALE_MAX);
  assert.equal(sanitized.hudOpacity, HUD_OPACITY_MIN);
  assert.equal(sanitized.screenShakeIntensity, 0);
  assert.equal(sanitized.reducedMotion, true);
  assert.equal(sanitized.highContrastMode, true);

  const clampedLow = sanitizeHudCustomization({
    hudScale: 0.1,
    hudOpacity: 9,
  });
  assert.equal(clampedLow.hudScale, HUD_SCALE_MIN);
  assert.equal(clampedLow.hudOpacity, HUD_OPACITY_MAX);

  const vars = computeHudCssVars({
    ...DEFAULT_HUD_CUSTOMIZATION,
    hudScale: 1.15,
    hudOpacity: 0.8,
    hudVisible: false,
  });
  assert.equal(vars['--lio-hud-scale'], '1.15');
  assert.equal(vars['--lio-hud-opacity'], '0');
});
