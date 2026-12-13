/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { EvidenceRecordDefinition } from './CampaignTypes';

/**
 * Authoritative Mystery Board evidence contract registry for Stage N2 -> Stage N3.
 * Covers all six evidence categories (signal, expedition, research, environmental,
 * biological, navigation). Entries whose detailed Mystery Board dossiers are scheduled
 * for Stage N3 are explicitly marked `contentStatus: 'deferred_stage_n3'` rather than
 * fabricated as recovered documents.
 */
export const CAMPAIGN_EVIDENCE_DEFINITIONS: readonly EvidenceRecordDefinition[] = [
  {
    id: 'ev_crash_blackbox',
    title: 'Aethelgard-IV Descent Black-Box',
    description:
      'Flight telemetry captured during the orbital approach anomaly over NOVA-7, showing navigation drift prior to emergency landing.',
    category: 'navigation',
    sourceLocation: 'Landing Pod Console',
    discoveryChapterId: 'ch02_awakening',
    relatedChapterIds: ['ch01_the_last_descent', 'ch02_awakening', 'ch13_the_navigation_core'],
    relatedEvidenceIds: ['ev_signal_142_initial', 'ev_nav_core_archive'],
    narrativeInterpretation:
      'Orbital instrumentation began registering conflicting heading vectors before the descent thrusters failed.',
    landmarkId: 'landing_pod',
    codexEntryId: 'codex_nova7',
    legacyJournalId: 'log_malfunction_blackbox',
    unlockTrigger: 'suit_diagnostic_completed',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_spacecraft_damage_report',
    title: 'Spacecraft Systems Assessment',
    description:
      'Initial hull, power core, and life-support diagnostic pulled from the stranded Aethelgard-IV wreckage.',
    category: 'expedition',
    sourceLocation: 'Aethelgard-IV Wreckage',
    discoveryChapterId: 'ch03_no_way_home',
    relatedChapterIds: ['ch03_no_way_home', 'ch16_a_ship_rebuilt'],
    relatedEvidenceIds: ['ev_crash_blackbox', 'ev_return_corridor_calc'],
    narrativeInterpretation:
      'Orbital return is impossible until structural plating, propulsion, and navigation telemetry are reconstructed.',
    landmarkId: 'damaged_spacecraft',
    legacyJournalId: 'log_spacecraft_assessment',
    unlockTrigger: 'spacecraft_inspected',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_signal_142_initial',
    title: '142.8 MHz Repeating Carrier',
    description:
      'Narrow-band 142.8 MHz transmission detected in the crash basin with rhythmic modulation inconsistent with standard orbital distress beacons.',
    category: 'signal',
    sourceLocation: 'NOVA-7 Equatorial Basin',
    discoveryChapterId: 'ch04_the_silent_signal',
    relatedChapterIds: [
      'ch04_the_silent_signal',
      'ch05_outpost_04',
      'ch06_dead_frequency',
      'ch18_the_signals_origin',
    ],
    relatedEvidenceIds: ['ev_crash_blackbox', 'ev_outpost_relay_burst', 'ev_deep_signal_harmonic'],
    narrativeInterpretation:
      'The signal vector aligns with an abandoned human structure north-northeast of the landing site.',
    landmarkId: 'outpost_04',
    codexEntryId: 'codex_signal_142',
    legacyJournalId: 'log_unidentified_carrier',
    unlockTrigger: 'signal_142_detected',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_outpost_helios_logs',
    title: 'Outpost-04 Helios-Four Records',
    description:
      'Three archived research logs recovered from Outpost-04 confirming the earlier Helios-Four mission led by Dr. Evelyn Vance.',
    category: 'expedition',
    sourceLocation: 'Outpost-04 Main Research Terminal',
    discoveryChapterId: 'ch05_outpost_04',
    relatedChapterIds: ['ch05_outpost_04', 'ch06_dead_frequency', 'ch08_helios_four'],
    relatedEvidenceIds: ['ev_signal_142_initial', 'ev_outpost_relay_burst', 'ev_subglacial_lab_logs'],
    narrativeInterpretation:
      'Helios-Four was investigating subsurface resonance and sealed their lower access sector shortly before contact was lost.',
    landmarkId: 'outpost_04',
    codexEntryId: 'codex_helios_four',
    legacyJournalId: 'disc_silent_outpost',
    unlockTrigger: 'outpost_logs_recovered',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_outpost_relay_burst',
    title: 'Fragmented Helios-Four Relay Burst',
    description:
      'Partial long-range transmission recovered after restoring and activating the Outpost-04 external Communication Array.',
    category: 'signal',
    sourceLocation: 'Outpost-04 Communication Array',
    discoveryChapterId: 'ch06_dead_frequency',
    relatedChapterIds: ['ch06_dead_frequency', 'ch07_the_crystal_fields', 'ch15_the_last_transmission'],
    relatedEvidenceIds: ['ev_signal_142_initial', 'ev_outpost_helios_logs', 'ev_crystal_em_response'],
    narrativeInterpretation:
      'The array echoed back a harmonic reflection pointing toward resonant mineral basins and a sealed subglacial sector.',
    landmarkId: 'communication_array',
    codexEntryId: 'codex_signal_142',
    legacyJournalId: 'log_ch2_unknown_transmission',
    unlockTrigger: 'comms_array_activated',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_crystal_em_response',
    title: 'Aether Crystal Electromagnetic Response',
    description:
      'Field scanner measurements of crystalline formations in the Crystal Fields exhibiting sympathetic oscillation near 142.8 MHz.',
    category: 'environmental',
    sourceLocation: 'Aether Crystal Fields',
    discoveryChapterId: 'ch07_the_crystal_fields',
    relatedChapterIds: ['ch07_the_crystal_fields', 'ch08_helios_four', 'ch11_the_frozen_gate'],
    relatedEvidenceIds: ['ev_outpost_relay_burst', 'ev_helios_programme_dossier'],
    narrativeInterpretation:
      'Crystalline lattices across NOVA-7 act as natural electromagnetic waveguides linked to the frequency Helios-Four monitored.',
    landmarkId: 'crystal_fields',
    codexEntryId: 'codex_crystal_network',
    unlockTrigger: 'crystal_formation_scanned',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_helios_programme_dossier',
    title: 'Helios-Four Research Mandate',
    description:
      'Laboratory documentation outlining why Helios-Four selected NOVA-7 for deep-ice crystallographic and acoustic study.',
    category: 'research',
    sourceLocation: 'Helios Research Lab',
    discoveryChapterId: 'ch08_helios_four',
    relatedChapterIds: ['ch08_helios_four', 'ch09_echoes_beneath_the_ice', 'ch12_the_subglacial_facility'],
    relatedEvidenceIds: ['ev_outpost_helios_logs', 'ev_crystal_em_response', 'ev_cavern_acoustic_profile'],
    narrativeInterpretation:
      'Helios-Four discovered that surface crystal anomalies correlated with structured activity deep below the glacier.',
    landmarkId: 'research_laboratory',
    codexEntryId: 'codex_vance',
    unlockTrigger: 'helios_records_connected',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_cavern_acoustic_profile',
    title: 'Frozen Cavern Acoustic Echoes',
    description:
      'Acoustic resonance sweeps and Echo Stalker movement profiles recorded inside the Frozen Valley caves.',
    category: 'environmental',
    sourceLocation: 'Frozen Valley Cavern',
    discoveryChapterId: 'ch09_echoes_beneath_the_ice',
    relatedChapterIds: ['ch09_echoes_beneath_the_ice', 'ch10_the_frozen_valley', 'ch11_the_frozen_gate'],
    relatedEvidenceIds: ['ev_helios_programme_dossier', 'ev_frozen_valley_survey'],
    narrativeInterpretation:
      'Subsurface acoustic reflections indicate cavernous passages connecting toward a constructed subglacial complex.',
    landmarkId: 'frozen_cave_entrance',
    codexEntryId: 'codex_frozen_caves',
    unlockTrigger: 'echo_stalker_observed',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_frozen_valley_survey',
    title: 'Frozen Valley Survey Beacon',
    description:
      'Recovered survey equipment notes from the Frozen Valley confirming Helios-Four routed their primary shaft beneath Outpost-04.',
    category: 'expedition',
    sourceLocation: 'Northern Glacial Escarpment / Frozen Valley',
    discoveryChapterId: 'ch10_the_frozen_valley',
    relatedChapterIds: ['ch10_the_frozen_valley', 'ch11_the_frozen_gate'],
    relatedEvidenceIds: ['ev_cavern_acoustic_profile', 'ev_subglacial_lab_logs'],
    narrativeInterpretation:
      'All surface survey lines converge on the sealed Sector-B vertical shaft.',
    landmarkId: 'glacial_ridge_north',
    unlockTrigger: 'frozen_valley_surveyed',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_subglacial_lab_logs',
    title: 'Subglacial Facility Archived Logs',
    description:
      'Three subterranean terminal logs (Cryo, Geo Lab, Restricted Observation) decrypted inside the Subglacial Facility at -18m.',
    category: 'research',
    sourceLocation: 'Sub-Glacial Research Complex (-18m)',
    discoveryChapterId: 'ch12_the_subglacial_facility',
    relatedChapterIds: ['ch11_the_frozen_gate', 'ch12_the_subglacial_facility', 'ch13_the_navigation_core'],
    relatedEvidenceIds: ['ev_outpost_helios_logs', 'ev_deep_signal_harmonic', 'ev_nav_core_archive'],
    narrativeInterpretation:
      'The subterranean complex housed Helios-Four’s deep acoustic array and the Navigation Archive Vault.',
    landmarkId: 'subglacial_sector_b',
    codexEntryId: 'codex_vance',
    legacyJournalId: 'disc_descent_report',
    unlockTrigger: 'underground_logs_archived',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_deep_signal_harmonic',
    title: 'Subglacial 142.8 MHz Harmonic Analysis',
    description:
      'High-resolution spectral capture from the Deep Monitoring Chamber showing structured harmonic feedback between the ice shelf and Navigation Core.',
    category: 'signal',
    sourceLocation: 'Deep Monitoring Chamber (-18m)',
    discoveryChapterId: 'ch13_the_navigation_core',
    relatedChapterIds: ['ch13_the_navigation_core', 'ch14_the_ancient', 'ch15_the_last_transmission'],
    relatedEvidenceIds: ['ev_signal_142_initial', 'ev_nav_core_archive', 'ev_ancient_bio_link'],
    narrativeInterpretation:
      'The 142.8 MHz carrier interacts directly with both the crystalline substrate and expedition navigation hardware.',
    landmarkId: 'subglacial_monitoring_chamber',
    codexEntryId: 'codex_signal_142',
    legacyJournalId: 'log_ch3_deep_signal_echo',
    unlockTrigger: 'deep_frequency_analyzed',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_nav_core_archive',
    title: 'The Lost Navigation Core',
    description:
      'Helios-Four quantum astrogation core extracted from the Archive Vault, holding both return-corridor telemetry and harmonic recall data.',
    category: 'navigation',
    sourceLocation: 'Archive Vault (-18m)',
    discoveryChapterId: 'ch13_the_navigation_core',
    relatedChapterIds: [
      'ch13_the_navigation_core',
      'ch15_the_last_transmission',
      'ch16_a_ship_rebuilt',
      'ch18_the_signals_origin',
    ],
    relatedEvidenceIds: ['ev_crash_blackbox', 'ev_deep_signal_harmonic', 'ev_return_corridor_calc'],
    narrativeInterpretation:
      'Restoring this archive is essential to computing a safe Saturn escape corridor back toward Earth.',
    landmarkId: 'subglacial_archive_vault',
    codexEntryId: 'codex_nav_core',
    legacyJournalId: 'disc_navigation_core_recovered',
    unlockTrigger: 'lost_nav_core_recovered',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_ancient_bio_link',
    title: 'Observation of The Ancient',
    description:
      'Biological and resonant telemetry recorded during an encounter with The Ancient, revealing deep ecological coupling with NOVA-7’s crystal network.',
    category: 'biological',
    sourceLocation: 'Subglacial Abyss / Deep Crystal Network',
    discoveryChapterId: 'ch14_the_ancient',
    relatedChapterIds: ['ch14_the_ancient', 'ch15_the_last_transmission', 'ch18_the_signals_origin'],
    relatedEvidenceIds: ['ev_crystal_em_response', 'ev_deep_signal_harmonic'],
    narrativeInterpretation:
      'NOVA-7’s biological and crystalline systems operate in quiet resonance rather than hostility; The Ancient is a rare, story-linked presence.',
    landmarkId: 'subglacial_monitoring_chamber',
    codexEntryId: 'codex_the_ancient',
    unlockTrigger: 'ancient_encountered',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_return_corridor_calc',
    title: 'Saturn Escape Corridor 04-A & Final Transmission',
    description:
      'Decoded Helios-Four trajectory dossier and reconstructed final transmission uniting the expedition’s findings with Earth-return navigation.',
    category: 'navigation',
    sourceLocation: 'Aethelgard-IV Navigation Console',
    discoveryChapterId: 'ch15_the_last_transmission',
    relatedChapterIds: ['ch15_the_last_transmission', 'ch16_a_ship_rebuilt', 'ch19_the_final_coordinates'],
    relatedEvidenceIds: ['ev_nav_core_archive', 'ev_spacecraft_damage_report', 'ev_orbital_phase_resolution'],
    narrativeInterpretation:
      'With the archive decoded, Aethelgard-IV has the flight data needed to complete repairs and attempt orbital departure.',
    landmarkId: 'damaged_spacecraft',
    codexEntryId: 'codex_nav_core',
    legacyJournalId: 'log_ch4_nav_trajectory',
    unlockTrigger: 'nav_archive_decoded',
    contentStatus: 'implemented',
  },
  {
    id: 'ev_orbital_phase_resolution',
    title: 'Helios-Four Quarantine Beacon Resolution',
    description:
      'Deep-space communications correlation proving the 142.8 MHz recall loop embedded in the Navigation Core was a protective quarantine echo.',
    category: 'signal',
    sourceLocation: 'Aethelgard-IV Deep-Space Comms Array',
    discoveryChapterId: 'ch18_the_signals_origin',
    relatedChapterIds: ['ch18_the_signals_origin', 'ch19_the_final_coordinates', 'ch20_the_long_way_home'],
    relatedEvidenceIds: ['ev_signal_142_initial', 'ev_deep_signal_harmonic', 'ev_return_corridor_calc'],
    narrativeInterpretation:
      'Isolating the harmonic phase clears the trajectory recall drift and unlocks the true homeward vector to Earth.',
    codexEntryId: 'codex_signal_142',
    legacyJournalId: 'log_ch5_signal_truth_resolved',
    unlockTrigger: 'orbital_signal_isolated',
    contentStatus: 'implemented',
  },
];
