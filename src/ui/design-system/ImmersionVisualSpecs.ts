/**
 * LOST IN ORBIT — IMMERSION VISUAL SPECIFICATIONS (STAGE UI-1)
 *
 * Shared visual state models for upcoming UI-2 / UI-3 / UI-4 systems:
 * - ORI communication states & waveform presentation
 * - Scanner pulse, signal calibration & object classification
 * - Wrist computer 6-module layout
 * - Discovery card categories
 * - Contextual interaction verbs
 * - Suit & environmental hazard feedback
 */

export type OriOperationalState =
  | 'online'
  | 'listening'
  | 'processing'
  | 'speaking';

export interface OriStateVisualSpec {
  state: OriOperationalState;
  label: string;
  tone: 'neutral' | 'accent' | 'caution';
  waveformBars: readonly number[]; // normalized 0.15..1.0 bar heights
}

export const ORI_STATE_VISUAL_SPECS: Readonly<
  Record<OriOperationalState, OriStateVisualSpec>
> = {
  online: {
    state: 'online',
    label: 'ORI Standby',
    tone: 'neutral',
    waveformBars: [0.2, 0.25, 0.2, 0.25, 0.2],
  },
  listening: {
    state: 'listening',
    label: 'ORI Listening',
    tone: 'accent',
    waveformBars: [0.35, 0.6, 0.45, 0.7, 0.35],
  },
  processing: {
    state: 'processing',
    label: 'ORI Analyzing',
    tone: 'caution',
    waveformBars: [0.5, 0.3, 0.85, 0.3, 0.5],
  },
  speaking: {
    state: 'speaking',
    label: 'ORI Transmitting',
    tone: 'accent',
    waveformBars: [0.45, 0.9, 0.65, 0.95, 0.5],
  },
} as const;

export type WristModuleId =
  | 'mission'
  | 'map'
  | 'inventory'
  | 'research'
  | 'mystery_board'
  | 'suit_diagnostics';

export interface WristModuleSpec {
  id: WristModuleId;
  label: string;
  shortcut: string;
  summary: string;
}

export const WRIST_COMPUTER_MODULES: readonly WristModuleSpec[] = [
  {
    id: 'mission',
    label: 'Mission',
    shortcut: 'J',
    summary: 'Active campaign chapters, leads, and orbital objectives',
  },
  {
    id: 'map',
    label: 'Map',
    shortcut: 'N',
    summary: 'Surface & sub-glacial elevation survey and waypoints',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    shortcut: 'E',
    summary: 'EVA cargo slots, suit attachments, and field fabrication',
  },
  {
    id: 'research',
    label: 'Research',
    shortcut: 'G',
    summary: 'Scanned mineral, structural, and signal telemetry archive',
  },
  {
    id: 'mystery_board',
    label: 'Mystery Board',
    shortcut: 'Y',
    summary: 'Evidence synthesis, signal links, and deduction matrix',
  },
  {
    id: 'suit_diagnostics',
    label: 'Suit Diagnostics',
    shortcut: 'U',
    summary: 'EVA life support, thermal seal, O₂ reserves, and power bus',
  },
] as const;

export type DiscoveryKind = 'location' | 'creature' | 'geology' | 'research';

export type ContextualInteractionKind =
  | 'terminal'
  | 'scanner'
  | 'repair'
  | 'pickup'
  | 'investigation';

export type SuitEnvironmentAlertKind =
  | 'low_oxygen'
  | 'thermal_warning'
  | 'environmental_hazard'
  | 'signal_interference';
