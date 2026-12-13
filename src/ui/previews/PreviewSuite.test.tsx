import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  UIActionButton,
  UICommunicationIndicator,
  UIIconButton,
  UIInteractionPrompt,
  UINotificationPreview,
  UIProgressIndicator,
  UISectionHeader,
  UIStatusIndicator,
} from '../design-system';
import { ExpeditionHudPreview } from './ExpeditionHudPreview';
import { HudCustomizationPreview } from './HudCustomizationPreview';
import {
  CompactNotificationPreview,
  CriticalNotificationPreview,
  DiscoveryNotificationPreview,
  OriCommunicationPreview,
} from './NotificationAndCommsPreviews';
import { ExpeditionUIPreviewSuite } from './ExpeditionUIPreviewSuite';
import { WristComputerPreview } from './WristComputerPreview';

test('Reusable design system primitives render with accessible semantics and focus rings', () => {
  const markup = renderToStaticMarkup(
    React.createElement(
      'div',
      null,
      React.createElement(UISectionHeader, {
        kicker: 'Expedition Telemetry',
        title: 'Suit Diagnostics',
        subtitle: 'Nominal pressure and seal status',
      }),
      React.createElement(UIActionButton, {
        variant: 'primary',
        shortcut: 'F',
        children: 'Activate Console',
      }),
      React.createElement(UIIconButton, {
        icon: React.createElement('span', null, 'X'),
        label: 'Close Panel',
      }),
      React.createElement(UIStatusIndicator, {
        label: 'Pressurized',
        tone: 'safe',
        detail: '101.3 kPa',
      }),
      React.createElement(UIProgressIndicator, {
        label: 'O₂ Reserve',
        value: 72,
        unit: '%',
        segments: 6,
      }),
      React.createElement(UIInteractionPrompt, {
        kind: 'scanner',
        actionLabel: 'Scan Specimen',
        targetName: 'Cryo-Quartz',
        distanceMeters: 2.4,
      })
    )
  );

  assert.ok(markup.includes('Suit Diagnostics'));
  assert.ok(markup.includes('Activate Console'));
  assert.ok(markup.includes('aria-label="Close Panel"'));
  assert.ok(markup.includes('role="progressbar"'));
  assert.ok(markup.includes('lio-focus-ring'));
  assert.ok(markup.includes('2.4m'));
  assert.ok(!markup.includes('// '), 'Must not contain code-comment prefixes');
});

test('First-person and third-person HUD previews render distinct visor framing while sharing live telemetry', () => {
  const fpMarkup = renderToStaticMarkup(
    React.createElement(ExpeditionHudPreview, {
      initialCameraMode: 'first-person',
    })
  );
  const tpMarkup = renderToStaticMarkup(
    React.createElement(ExpeditionHudPreview, {
      initialCameraMode: 'third-person',
    })
  );

  assert.ok(fpMarkup.includes('data-testid="preview-fp-visor-frame"'));
  assert.ok(fpMarkup.includes('1P VISOR'));
  assert.ok(!fpMarkup.includes('data-testid="tp-astronaut-framing"'));

  assert.ok(!tpMarkup.includes('data-testid="preview-fp-visor-frame"'));
  assert.ok(tpMarkup.includes('data-testid="tp-astronaut-framing"'));
  assert.ok(tpMarkup.includes('3P CHASE'));

  // Shared core state across camera modes
  assert.ok(fpMarkup.includes('Restore Auxiliary Solar Array'));
  assert.ok(tpMarkup.includes('Restore Auxiliary Solar Array'));
});

test('Notification previews wrap long text without truncation clipping and include ARIA alert/status roles', () => {
  const longMessage =
    'Extremely long diagnostic notification detailing sub-glacial pressure fluctuations and auxiliary relay calibration requirements across Outpost-04.';
  const notificationMarkup = renderToStaticMarkup(
    React.createElement(UINotificationPreview, {
      category: 'critical',
      title: 'Critical Thermal Seal Breach',
      body: longMessage,
      metadata: 'EVA-01',
      onAcknowledge: () => {},
    })
  );

  assert.ok(notificationMarkup.includes(longMessage));
  assert.ok(notificationMarkup.includes('role="alert"'));
  assert.ok(notificationMarkup.includes('aria-live="assertive"'));
  assert.ok(notificationMarkup.includes('break-words'));
  assert.ok(notificationMarkup.includes('Acknowledge Alert'));
});

test('All remaining representative Stage UI-1 preview screens render cleanly', () => {
  const compactMarkup = renderToStaticMarkup(
    React.createElement(CompactNotificationPreview)
  );
  assert.ok(compactMarkup.includes('Top-Left Mission Rail'));
  assert.ok(compactMarkup.includes('Bottom-Left Toast Rail'));

  const criticalMarkup = renderToStaticMarkup(
    React.createElement(CriticalNotificationPreview)
  );
  assert.ok(criticalMarkup.includes('Suit Oxygen Reserve Critical'));

  const oriMarkup = renderToStaticMarkup(
    React.createElement(OriCommunicationPreview)
  );
  assert.ok(oriMarkup.includes('data-ori-state="speaking"'));
  assert.ok(oriMarkup.includes('Synchronized Subtitle Strip'));

  const oriCompactMarkup = renderToStaticMarkup(
    React.createElement(UICommunicationIndicator, {
      state: 'processing',
      variant: 'compact',
    })
  );
  assert.ok(oriCompactMarkup.includes('ORI Analyzing'));

  const discoveryMarkup = renderToStaticMarkup(
    React.createElement(DiscoveryNotificationPreview)
  );
  assert.ok(discoveryMarkup.includes('Sub-Glacial Faultline Basin'));
  assert.ok(discoveryMarkup.includes('142.8 MHz'));

  const customizationMarkup = renderToStaticMarkup(
    React.createElement(HudCustomizationPreview)
  );
  assert.ok(customizationMarkup.includes('HUD Density Preset'));
  assert.ok(customizationMarkup.includes('High-Contrast Mode'));
  assert.ok(customizationMarkup.includes('Reduced Motion'));

  const wristMarkup = renderToStaticMarkup(
    React.createElement(WristComputerPreview)
  );
  assert.ok(wristMarkup.includes('wrist-tab-mission'));
  assert.ok(wristMarkup.includes('wrist-tab-map'));
  assert.ok(wristMarkup.includes('wrist-tab-inventory'));
  assert.ok(wristMarkup.includes('wrist-tab-research'));
  assert.ok(wristMarkup.includes('wrist-tab-mystery_board'));
  assert.ok(wristMarkup.includes('wrist-tab-suit_diagnostics'));

  const suiteMarkup = renderToStaticMarkup(
    React.createElement(ExpeditionUIPreviewSuite, {
      initialScreen: 'wrist-computer',
    })
  );
  assert.ok(suiteMarkup.includes('data-testid="ui1-preview-suite"'));
  assert.ok(suiteMarkup.includes('data-testid="preview-wrist-computer"'));
});
