import type {
  ContextualInteractionKind,
  DiscoveryKind,
  OriOperationalState,
  SuitEnvironmentAlertKind,
} from '../design-system/ImmersionVisualSpecs';
import type { NotificationItem } from '../design-system/NotificationArchitecture';

export type PreviewScreenId =
  | 'fp-hud'
  | 'tp-hud'
  | 'toast-mission'
  | 'critical'
  | 'ori-comms'
  | 'discovery'
  | 'hud-settings'
  | 'wrist-computer';

export interface PreviewScreenMeta {
  id: PreviewScreenId;
  shortLabel: string;
  title: string;
  subtitle: string;
}

export const PREVIEW_SCREENS: readonly PreviewScreenMeta[] = [
  {
    id: 'fp-hud',
    shortLabel: '1P HUD',
    title: 'First-Person Visor HUD',
    subtitle: 'Restrained EVA visor optics, suit vitals, scanner reticle, and contextual interact tag',
  },
  {
    id: 'tp-hud',
    shortLabel: '3P HUD',
    title: 'Third-Person Expedition HUD',
    subtitle: 'Open center playfield without helmet framing, preserving identical live state',
  },
  {
    id: 'toast-mission',
    shortLabel: 'Toasts & Mission',
    title: 'Compact & Mission Notifications',
    subtitle: 'Reserved edge regions, non-clipping wrapped text, duplicate suppression',
  },
  {
    id: 'critical',
    shortLabel: 'Critical Alerts',
    title: 'Critical Survival Warnings',
    subtitle: 'Persistent high-priority hazards requiring explicit acknowledgment or resolution',
  },
  {
    id: 'ori-comms',
    shortLabel: 'ORI Comms',
    title: 'ORI Communication & Subtitles',
    subtitle: 'Online, listening, processing, and speaking states with waveform and subtitles',
  },
  {
    id: 'discovery',
    shortLabel: 'Discovery & Scan',
    title: 'Discovery Cards & Scanner Telemetry',
    subtitle: 'Location, creature, geology, and research cards paired with signal calibration',
  },
  {
    id: 'hud-settings',
    shortLabel: 'HUD Settings',
    title: 'HUD Customization Contract',
    subtitle: 'Live presets, scale, opacity, element toggles, subtitle styling, and accessibility',
  },
  {
    id: 'wrist-computer',
    shortLabel: 'Wrist Terminal',
    title: 'Full-Screen Wrist Computer',
    subtitle: 'Unified 6-module diegetic expedition terminal across Mission, Map, Cargo, Research, Mystery, Suit',
  },
] as const;

export interface PreviewHotbarItem {
  slot: number;
  name: string;
  shortTag: string;
  quantity: number;
  category: string;
}

export const PREVIEW_HOTBAR_ITEMS: readonly PreviewHotbarItem[] = [
  { slot: 0, name: 'Pulse Cutter', shortTag: 'CUT', quantity: 1, category: 'Tool' },
  { slot: 1, name: 'Cryo-Quartz Shard', shortTag: 'CRQ', quantity: 6, category: 'Mineral' },
  { slot: 2, name: 'Basalt Alloy', shortTag: 'BSL', quantity: 12, category: 'Material' },
  { slot: 3, name: 'Compressed O₂ Cell', shortTag: 'O2', quantity: 3, category: 'Life Support' },
  { slot: 4, name: 'Signal Beacon', shortTag: 'BCN', quantity: 2, category: 'Navigation' },
  { slot: 5, name: 'Thermal Patch', shortTag: 'MED', quantity: 2, category: 'Suit Repair' },
];

export interface PreviewInteractionOption {
  kind: ContextualInteractionKind;
  actionLabel: string;
  targetName: string;
  distanceMeters: number;
}

export const PREVIEW_INTERACTIONS: readonly PreviewInteractionOption[] = [
  {
    kind: 'terminal',
    actionLabel: 'Access Auxiliary Console',
    targetName: 'Outpost-04 Relay Terminal',
    distanceMeters: 2.1,
  },
  {
    kind: 'scanner',
    actionLabel: 'Calibrate Bio-Acoustic Scan',
    targetName: 'Glimmer Drifter Nest',
    distanceMeters: 4.6,
  },
  {
    kind: 'repair',
    actionLabel: 'Seal Coolant Conduit',
    targetName: 'Aethelgard-IV Port Thruster',
    distanceMeters: 1.8,
  },
  {
    kind: 'investigation',
    actionLabel: 'Recover Encrypted Blackbox',
    targetName: 'Helios-Four Telemetry Fragment',
    distanceMeters: 1.4,
  },
];

export const INITIAL_PREVIEW_TOASTS: readonly NotificationItem[] = [
  {
    id: 'toast-1',
    category: 'toast',
    title: 'Cryo-Quartz Shard collected',
    body: 'Stored in EVA Cargo Slot 02 (12/20 stack capacity).',
    metadata: 'CARGO +2',
    dedupeKey: 'pickup_cryo_quartz',
    createdAtMs: 1000,
    remainingMs: 3200,
    repeatCount: 2,
    acknowledged: false,
    resolved: false,
  },
  {
    id: 'toast-2',
    category: 'toast',
    title: 'Exploration Sector 04-North mapped',
    body: 'Sub-glacial ridge elevation contours synced to wrist terminal.',
    metadata: 'SURVEY',
    dedupeKey: 'sector_04n',
    createdAtMs: 900,
    remainingMs: 3200,
    repeatCount: 1,
    acknowledged: false,
    resolved: false,
  },
];

export const INITIAL_PREVIEW_MISSIONS: readonly NotificationItem[] = [
  {
    id: 'mission-1',
    category: 'mission',
    title: 'Objective Updated: Restore Outpost-04 Relay',
    body: 'Route auxiliary power from the western solar array before the glacial storm intensifies.',
    metadata: 'CH 02 · ACTIVE',
    dedupeKey: 'obj_outpost_power',
    createdAtMs: 1200,
    remainingMs: 4800,
    repeatCount: 1,
    acknowledged: false,
    resolved: false,
  },
];

export interface PreviewCriticalAlertConfig {
  kind: SuitEnvironmentAlertKind;
  title: string;
  body: string;
  metadata: string;
}

export const PREVIEW_CRITICAL_ALERTS: readonly PreviewCriticalAlertConfig[] = [
  {
    kind: 'low_oxygen',
    title: 'Suit Oxygen Reserve Critical (14%)',
    body: 'Return immediately to Landing Pod Life Support or deploy a Compressed O₂ Cell from Hotbar Slot 04.',
    metadata: 'EVA-01 · 38s EST',
  },
  {
    kind: 'thermal_warning',
    title: 'Sub-Glacial Cryo Exposure (-138°C)',
    body: 'Helmet thermal seal efficiency dropping near fracture vent. Seek pressurized shelter or activate thermal patch.',
    metadata: 'THERMAL SEAL 42%',
  },
  {
    kind: 'environmental_hazard',
    title: 'Unstable Ice Shelf Fracture Detected',
    body: 'Structural resonance exceeding safety threshold beneath western catwalk. Traverse via reinforced steel span.',
    metadata: 'SECTOR-B SHAFT',
  },
  {
    kind: 'signal_interference',
    title: 'Severe 142.8 MHz Carrier Interference',
    body: 'Compass bearing telemetry degraded inside magnetic basalt cavern. Rely on short-range acoustic pulse.',
    metadata: 'SIGNAL LOSS 68%',
  },
];

export interface PreviewOriDialogueSample {
  state: OriOperationalState;
  channel: string;
  message: string;
  subtitle: string;
}

export const PREVIEW_ORI_SAMPLES: Record<
  OriOperationalState,
  PreviewOriDialogueSample
> = {
  online: {
    state: 'online',
    channel: 'Suit Telemetry Link · Nominal',
    message:
      'All MK-IV EVA suit subsystems nominal. Press [O] anytime for contextual guidance or environmental readings.',
    subtitle: 'ORI: Suit telemetry link nominal. Standing by on local channel.',
  },
  listening: {
    state: 'listening',
    channel: 'Voice Input Active · Local Bus',
    message:
      'Receiving pilot query regarding Outpost-04 carrier frequency and sub-glacial access routes.',
    subtitle: 'Pilot: ORI, isolate the 142.8 MHz source bearing from Outpost-04.',
  },
  processing: {
    state: 'processing',
    channel: 'Signal Triangulation · 4.2s',
    message:
      'Cross-referencing seismic borehole logs with Helios-Four navigation archive fragments...',
    subtitle: 'ORI: Cross-referencing borehole telemetry with Helios-Four logs.',
  },
  speaking: {
    state: 'speaking',
    channel: 'Priority Link · 142.8 MHz',
    message:
      'Carrier echo confirmed 118 meters northeast beneath the glacial shelf. Warning: oxygen reserve is dropping faster at this depth.',
    subtitle:
      'ORI: Carrier echo confirmed 118 meters northeast beneath the glacial shelf.',
  },
};

export interface PreviewDiscoverySample {
  kind: DiscoveryKind;
  title: string;
  classification: string;
  summary: string;
  metrics: ReadonlyArray<{ label: string; value: string }>;
}

export const PREVIEW_DISCOVERY_CARDS: readonly PreviewDiscoverySample[] = [
  {
    kind: 'location',
    title: 'Sub-Glacial Faultline Basin',
    classification: 'Landmark · Depth -34m',
    summary:
      'Tectonic fissure exposing pressurized ice-vault struts and dormant Helios-era power conduits.',
    metrics: [
      { label: 'Coordinates', value: 'X 48 · Y -34 · Z -112' },
      { label: 'Ambient Temp', value: '-124°C' },
      { label: 'Signal Strength', value: '74% (142.8 MHz)' },
    ],
  },
  {
    kind: 'creature',
    title: 'Glimmer Drifter (Crystallis volans)',
    classification: 'Fauna · Harmless · Scan 100%',
    summary:
      'Bioluminescent atmospheric filter-feeder that clusters near mineral vents and reacts calmly to scanner pulses.',
    metrics: [
      { label: 'Threat Class', value: 'Harmless' },
      { label: 'Habitat', value: 'Crystal Ridges' },
      { label: 'Bio-Resonance', value: '412 Hz' },
    ],
  },
  {
    kind: 'geology',
    title: 'Cryo-Quartz Harmonic Vein',
    classification: 'Geological · High Conductivity',
    summary:
      'Dense crystalline lattice capable of stabilizing damaged spacecraft navigation oscillators.',
    metrics: [
      { label: 'Purity', value: '94.2%' },
      { label: 'Yield', value: '3–5 Shards' },
      { label: 'Hardness', value: '7.8 Mohs' },
    ],
  },
  {
    kind: 'research',
    title: 'Helios-Four Quarantine Directive #09',
    classification: 'Research Log · Encrypted Archive',
    summary:
      'Recovered log proves the 142.8 MHz distress signal was throttled automatically to prevent orbital fleet contamination.',
    metrics: [
      { label: 'Archive ID', value: 'LOG-09-SEC-B' },
      { label: 'Mystery Link', value: '+1 Evidence Node' },
      { label: 'Integrity', value: 'Verified' },
    ],
  },
];
