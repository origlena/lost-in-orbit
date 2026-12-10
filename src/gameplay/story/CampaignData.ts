import { ItemId } from '../inventory/ItemTypes';
import {
  ChapterDefinition,
  ChapterId,
  JournalEntryDefinition,
  MissionDefinition,
  OriDialogueDefinition,
  SerializedStoryState,
  TutorialDefinition,
  TutorialStepId,
} from './StoryTypes';

export const CAMPAIGN_ID = 'the_long_way_home' as const;
export const CAMPAIGN_TITLE = 'THE LONG WAY HOME';
export const SETTING_NAME = 'NOVA-7 · Saturn System';

/**
 * Five-chapter campaign structure.
 * Chapters 1–4 are playable; Chapter 5 remains metadata-only and explicitly locked.
 */
export const CAMPAIGN_CHAPTERS: ReadonlyArray<ChapterDefinition> = [
  {
    id: 'ch1_alone_on_nova7',
    number: 1,
    title: 'Alone on NOVA-7',
    subtitle: 'Crash Site Survival & First Shelter',
    location: 'NOVA-7 Equatorial Ice-Rock Basin',
    description:
      'Regain consciousness inside your damaged landing pod on NOVA-7, a fictional icy moon in Saturn’s system. Run suit diagnostics, learn surface survival, gather basalt and crystals, craft vital components, and establish your first shelter beside the wreckage.',
    status: 'playable',
    prerequisites: [],
    missionIds: [
      'ch1_m1_diagnostics',
      'ch1_m2_resources',
      'ch1_m3_fabrication',
      'ch1_m4_shelter',
    ],
  },
  {
    id: 'ch2_silent_outpost',
    number: 2,
    title: 'The Silent Outpost',
    subtitle: 'Abandoned Research Station & Relay Array',
    location: 'NOVA-7 Northern Ridge · Outpost-04',
    description:
      'Trace the weak 142.8 MHz repeating signal beyond the landing basin to an abandoned research outpost. Restore auxiliary power, recover the station’s final research logs, and repair the external Communication Array to attempt long-range contact.',
    status: 'playable',
    prerequisites: ['Complete Chapter 1: Alone on NOVA-7'],
    missionIds: [
      'ch2_m1_follow_signal',
      'ch2_m2_dark_station',
      'ch2_m3_restore_power',
      'ch2_m4_research_log',
      'ch2_m5_comms_array',
    ],
  },
  {
    id: 'ch3_beneath_the_ice',
    number: 3,
    title: 'Beneath the Ice',
    subtitle: 'Sub-Glacial Complex & Lost Navigation Core',
    location: 'NOVA-7 Sub-Glacial Complex · -18m',
    description:
      'Use the recovered Research Data Core to unseal Sector-B inside Outpost-04. Descend 25 metres via the industrial drill hoist, navigate unstable ice fissures, restore the Frozen Laboratory, analyze the 142.8 MHz deep carrier, and recover the Lost Navigation Core.',
    status: 'playable',
    prerequisites: ['Complete Chapter 2: The Silent Outpost'],
    missionIds: [
      'ch3_m1_sealed_door',
      'ch3_m2_descent_into_darkness',
      'ch3_m3_frozen_laboratory',
      'ch3_m4_signal_below',
      'ch3_m5_lost_navigation_core',
    ],
  },
  {
    id: 'ch4_last_hope',
    number: 4,
    title: 'The Last Hope',
    subtitle: 'Spacecraft Overhaul & Pre-Launch Readiness',
    location: 'NOVA-7 Orbital Launch Basin & Outpost-04',
    description:
      'Decode the recovered Lost Navigation Core to plot an Earth-return trajectory, overhaul main propulsion, power a surface Fuel Cell Station, synchronize the Outpost-04 array, and complete every pre-launch check.',
    status: 'playable',
    prerequisites: ['Complete Chapter 3: Beneath the Ice'],
    missionIds: [
      'ch4_m1_route_back_home',
      'ch4_m2_engines_of_escape',
      'ch4_m3_fuel_and_power',
      'ch4_m4_last_signal',
      'ch4_m5_ready_for_departure',
    ],
  },
  {
    id: 'ch5_long_way_home',
    number: 5,
    title: 'The Long Way Home',
    subtitle: 'Final Launch & Return Trajectory',
    location: 'High Saturn Orbit — Earth Transfer',
    description:
      'Ignite the main thrusters to depart NOVA-7, operate the spacecraft command deck in deep space, isolate the 142.8 MHz Helios-Four carrier, purge the harmonic trajectory drift, and guide Aethelgard-IV home to Earth.',
    status: 'playable',
    prerequisites: ['Complete Chapter 4: The Last Hope'],
    missionIds: [
      'ch5_m1_departure',
      'ch5_m2_deep_space',
      'ch5_m3_the_signal',
      'ch5_m4_last_obstacle',
      'ch5_m5_home',
    ],
  },
];

export const CHAPTER_BY_ID: Readonly<Record<ChapterId, ChapterDefinition>> =
  CAMPAIGN_CHAPTERS.reduce(
    (acc, ch) => {
      acc[ch.id] = ch;
      return acc;
    },
    {} as Record<ChapterId, ChapterDefinition>
  );

/**
 * Playable Chapter 1 missions. Every objective binds strictly to verified gameplay events.
 */
export const CHAPTER_1_MISSIONS: ReadonlyArray<MissionDefinition> = [
  {
    id: 'ch1_m1_diagnostics',
    chapterId: 'ch1_alone_on_nova7',
    order: 1,
    title: 'Suit Diagnostics',
    description:
      'Your landing pod touched down hard on NOVA-7. Run an EVA suit diagnostic at the Landing Pod console and verify thruster mobility and visor optics.',
    objectives: [
      {
        id: 'obj_init_suit_diag',
        title: 'Initialize Suit Diagnostics',
        hint: 'Stand near the Landing Pod and press [F] to run Suit Diagnostics',
        mobileHint: 'Stand near the Landing Pod and tap Interact to run Suit Diagnostics',
        conditionKind: 'suit_diagnostic',
        targetCount: 1,
      },
      {
        id: 'obj_test_movement',
        title: 'Verify Mobility & Visor Feed',
        hint: 'Use WASD to walk across the landing pad and move the mouse to look around',
        mobileHint: 'Use the left joystick to walk and drag the right viewport to look around',
        conditionKind: 'move_and_look',
        targetCount: 1,
      },
    ],
    prerequisites: [],
    rewards: {
      description: 'EVA suit telemetry calibrated · Black-box crash log recovered',
      unlockJournalIds: ['log_malfunction_blackbox'],
    },
    introDialogueId: 'ori_ch1_awakening',
    completionDialogueId: 'ori_diag_complete',
  },
  {
    id: 'ch1_m2_resources',
    chapterId: 'ch1_alone_on_nova7',
    order: 2,
    title: 'Surface Salvage',
    description:
      'Before attempting structural repairs or shelter construction, harvest local basalt and surface rock from the NOVA-7 crust.',
    objectives: [
      {
        id: 'obj_mine_blocks',
        title: 'Mine Surface Terrain',
        hint: 'Aim at nearby basalt or regolith blocks and left-click to mine (3 blocks)',
        mobileHint: 'Aim at nearby basalt or regolith blocks and tap Mine (3 blocks)',
        conditionKind: 'mine_blocks',
        targetCount: 3,
      },
      {
        id: 'obj_collect_basalt',
        title: 'Collect 5 Units of Basalt',
        hint: 'Mine dark Basalt rock around the basin until you have collected 5 units',
        mobileHint: 'Mine dark Basalt rock around the basin until you collect 5 units',
        conditionKind: 'collect_basalt',
        targetCount: 5,
      },
      {
        id: 'obj_optional_crystals',
        title: 'Harvest Aether Crystals (Optional)',
        hint: 'Mine glowing cyan Crystal Ore outcrops for resonant energy crystals',
        mobileHint: 'Mine glowing cyan Crystal Ore outcrops for energy crystals',
        conditionKind: 'collect_crystals',
        targetCount: 2,
        optional: true,
      },
    ],
    prerequisites: ['ch1_m1_diagnostics'],
    rewards: {
      description: 'Surface mineral profile logged · Fabrication blueprints ready',
      unlockJournalIds: ['disc_basalt_regolith'],
    },
    introDialogueId: 'ori_gather_intro',
    completionDialogueId: 'ori_gather_complete',
  },
  {
    id: 'ch1_m3_fabrication',
    chapterId: 'ch1_alone_on_nova7',
    order: 3,
    title: 'Field Engineering',
    description:
      'Fabricate structural or life-support supplies inside your Cargo fabricator and test your oxygen refill cycle at the Landing Pod safe zone.',
    objectives: [
      {
        id: 'obj_craft_component',
        title: 'Craft a Survival Item or Component',
        hint: 'Open Cargo [E] and craft Alloy Plates or an Oxygen Canister',
        mobileHint: 'Tap Cargo and craft Alloy Plates or an Oxygen Canister',
        conditionKind: 'craft_item',
        targetCount: 1,
      },
      {
        id: 'obj_safe_zone_cycle',
        title: 'Test EVA Oxygen & Safe-Zone Refill',
        hint: 'Step outside the Landing Pod safe zone, then return inside to confirm O₂ refill',
        mobileHint: 'Walk outside the Landing Pod safe zone, then return inside to refill O₂',
        conditionKind: 'eva_safe_zone_cycle',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch1_m2_resources'],
    rewards: {
      description: 'Life-support field protocol confirmed · +1 Oxygen Canister',
      grantItems: [{ itemId: ItemId.OXYGEN_CANISTER, quantity: 1 }],
    },
    introDialogueId: 'ori_craft_intro',
    completionDialogueId: 'ori_craft_complete',
  },
  {
    id: 'ch1_m4_shelter',
    chapterId: 'ch1_alone_on_nova7',
    order: 4,
    title: 'First Foothold',
    description:
      'Begin establishing a surface outpost beside the crash site and inspect the damaged research spacecraft to assess the path home.',
    objectives: [
      {
        id: 'obj_build_shelter',
        title: 'Build an Emergency Shelter Structure',
        hint: 'Press [B] for Build Mode, select a structure (e.g., Base Floor), and right-click to place it',
        mobileHint: 'Tap Build, choose a structure, and tap Place to construct it',
        conditionKind: 'build_shelter',
        targetCount: 1,
      },
      {
        id: 'obj_inspect_ship',
        title: 'Inspect the Damaged Spacecraft',
        hint: 'Walk northeast to the crashed spacecraft and press [F] to inspect its systems',
        mobileHint: 'Walk northeast to the crashed spacecraft and tap Interact to inspect it',
        conditionKind: 'inspect_spacecraft',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch1_m3_fabrication'],
    rewards: {
      description:
        'Chapter 1 Complete · +2 Alloy Plates · Faint anomalous transmission logged',
      grantItems: [{ itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 }],
      unlockJournalIds: ['log_unidentified_carrier'],
    },
    introDialogueId: 'ori_shelter_intro',
    completionDialogueId: 'ori_ch1_complete',
  },
];

/**
 * Playable Chapter 2 missions — The Silent Outpost.
 * Every objective binds strictly to real exploration, crafting, terminal, and array gameplay events.
 */
export const CHAPTER_2_MISSIONS: ReadonlyArray<MissionDefinition> = [
  {
    id: 'ch2_m1_follow_signal',
    chapterId: 'ch2_silent_outpost',
    order: 1,
    title: 'Follow the Signal',
    description:
      'ORI has isolated a weak repeating 142.8 MHz transmission north-northeast of the landing basin. Open your Planetary Map to lock the bearing and travel across NOVA-7 to locate the abandoned research outpost.',
    objectives: [
      {
        id: 'obj_ch2_open_map',
        title: 'Open Planetary Map & Locate Signal Bearing',
        hint: 'Press [N] or click Map to inspect the 142.8 MHz signal vector',
        mobileHint: 'Tap Map at top-right to inspect the 142.8 MHz signal vector',
        conditionKind: 'open_planetary_map',
        targetCount: 1,
      },
      {
        id: 'obj_ch2_reach_outpost',
        title: 'Locate the Abandoned Research Outpost',
        hint: 'Travel north-northeast along bearing 011° N to discover Outpost-04',
        mobileHint: 'Follow the north-northeast signal vector to reach Outpost-04',
        conditionKind: 'reach_outpost',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch1_m4_shelter'],
    rewards: {
      description: 'Outpost-04 coordinates locked on Planetary Map',
      unlockJournalIds: ['disc_silent_outpost'],
    },
    completionDialogueId: 'ori_ch2_outpost_found',
  },
  {
    id: 'ch2_m2_dark_station',
    chapterId: 'ch2_silent_outpost',
    order: 2,
    title: 'A Dark Station',
    description:
      'Outpost-04 stands silent under emergency reserve strobes. Open the south airlock to explore the dark corridor and inspect the exterior Power Access Panel to diagnose the station blackout.',
    objectives: [
      {
        id: 'obj_ch2_enter_station',
        title: 'Enter the Research Outpost',
        hint: 'Open the south Airlock Door [F] and step inside Outpost-04',
        mobileHint: 'Tap Interact at the south Airlock Door and step inside',
        conditionKind: 'enter_outpost',
        targetCount: 1,
      },
      {
        id: 'obj_ch2_inspect_power',
        title: 'Inspect the Exterior Power Access Panel',
        hint: 'Examine the Power Access Panel [F] mounted on the southeast exterior wall',
        mobileHint: 'Tap Interact on the exterior Power Access Panel beside the airlock',
        conditionKind: 'inspect_power_panel',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch2_m1_follow_signal'],
    rewards: {
      description:
        'Damaged bus diagnosed · Salvaged +1 Electronic Parts & +1 Alloy Plate',
      grantItems: [
        { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
        { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 1 },
      ],
    },
    completionDialogueId: 'ori_ch2_power_fault',
  },
  {
    id: 'ch2_m3_restore_power',
    chapterId: 'ch2_silent_outpost',
    order: 3,
    title: 'Restore Auxiliary Power',
    description:
      'Main reactor power is severed, sealing the Research Lab and Communications Room. Gather or craft Power Cell ×1, Electronic Parts ×1, and Alloy Plate ×2, then install them at the Auxiliary Power Terminal in the West Power Room.',
    objectives: [
      {
        id: 'obj_ch2_restore_aux_power',
        title: 'Activate Station Auxiliary Power',
        hint: 'Install Power Cell ×1, Electronic Parts ×1 & Alloy Plate ×2 at the West Power Room terminal [F]',
        mobileHint: 'Use the West Power Room terminal to install Power Cell ×1, Electronics ×1 & Alloy ×2',
        conditionKind: 'restore_aux_power',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch2_m2_dark_station'],
    rewards: {
      description:
        'Outpost lighting, security doors & breathable O₂ life support online',
    },
    completionDialogueId: 'ori_ch2_power_online',
  },
  {
    id: 'ch2_m4_research_log',
    chapterId: 'ch2_silent_outpost',
    order: 4,
    title: 'The Last Research Log',
    description:
      'With auxiliary power restored, the North Research Laboratory is unlocked. Access the Main Research Terminal inside and recover all three archival logs to learn what happened to the Helios-Four expedition.',
    objectives: [
      {
        id: 'obj_ch2_recover_logs',
        title: 'Recover Outpost Research Logs (3 Entries)',
        hint: 'Walk into the North Research Lab and access the Main Research Terminal [F]',
        mobileHint: 'Enter the North Research Lab and tap Interact on the Main Research Terminal',
        conditionKind: 'recover_research_logs',
        targetCount: 3,
      },
    ],
    prerequisites: ['ch2_m3_restore_power'],
    rewards: {
      description:
        'Helios-Four archive recovered · +1 Research Data Core, +1 Power Cell, +1 Electronic Parts',
      grantItems: [
        { itemId: ItemId.RESEARCH_DATA_CORE, quantity: 1 },
        { itemId: ItemId.POWER_CELL, quantity: 1 },
        { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
      ],
    },
    completionDialogueId: 'ori_ch2_logs_recovered',
  },
  {
    id: 'ch2_m5_comms_array',
    chapterId: 'ch2_silent_outpost',
    order: 5,
    title: 'The Communication Array',
    description:
      'The station’s external Communication Array stands damaged on the east platform. Inspect the dish, fabricate a Comms Relay Module in Cargo [E], repair the transceiver, and broadcast an emergency transmission.',
    objectives: [
      {
        id: 'obj_ch2_inspect_array',
        title: 'Inspect the External Communication Array',
        hint: 'Walk to the east exterior pad and inspect the damaged Communication Array [F]',
        mobileHint: 'Go to the east exterior pad and tap Interact on the Communication Array',
        conditionKind: 'inspect_comms_array',
        targetCount: 1,
      },
      {
        id: 'obj_ch2_repair_array',
        title: 'Repair the Communication Array',
        hint: 'Install Comms Relay Module ×1 & Alloy Plate ×2 at the external array console [F]',
        mobileHint: 'Install Comms Relay Module ×1 & Alloy Plate ×2 at the external array console',
        conditionKind: 'repair_comms_array',
        targetCount: 1,
      },
      {
        id: 'obj_ch2_activate_array',
        title: 'Activate Emergency Transmission',
        hint: 'Trigger the repaired Communication Array [F] to broadcast a long-range distress call',
        mobileHint: 'Interact with the repaired Communication Array to activate transmission',
        conditionKind: 'activate_comms_array',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch2_m4_research_log'],
    rewards: {
      description:
        'Chapter 2 Complete · +2 Electronic Parts, +2 Alloy Plates · Chapter 3 Unlocked',
      grantItems: [
        { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 2 },
        { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      ],
      unlockJournalIds: ['log_ch2_unknown_transmission'],
    },
    completionDialogueId: 'ori_ch2_complete',
  },
];

/**
 * Playable Chapter 3 missions — Beneath the Ice.
 * Every objective binds strictly to real Sector-B, elevator, lab power, archive terminal,
 * Deep Signal, Archive Vault, and surface debrief gameplay events.
 */
export const CHAPTER_3_MISSIONS: ReadonlyArray<MissionDefinition> = [
  {
    id: 'ch3_m1_sealed_door',
    chapterId: 'ch3_beneath_the_ice',
    order: 1,
    title: 'The Sealed Door',
    description:
      'Helios-Four welded Sector-B shut beneath Outpost-04. Approach the Sector-B Bulkhead in the north corridor, insert your recovered Research Data Core, decrypt the security protocol, and open the bulkhead into the drill vestibule.',
    objectives: [
      {
        id: 'obj_ch3_unlock_sector_b',
        title: 'Unlock & Open the Sector-B Bulkhead',
        hint: 'Use the Sector-B Keypad [F] in Outpost-04 to insert Research Data Core ×1, decrypt protocol & open the door',
        mobileHint: 'Interact with the Sector-B Keypad to insert the Research Data Core & unlock the door',
        conditionKind: 'unlock_sector_b',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch2_m5_comms_array'],
    rewards: {
      description: 'Sector-B Bulkhead unlocked · Sub-glacial drill shaft accessible',
      unlockJournalIds: ['disc_subglacial_shaft'],
    },
    completionDialogueId: 'ori_ch3_sector_b_open',
  },
  {
    id: 'ch3_m2_descent_into_darkness',
    chapterId: 'ch3_beneath_the_ice',
    order: 2,
    title: 'Descent into Darkness',
    description:
      'Step onto the industrial drill elevator inside Sector-B and descend 25 metres into the frozen Drill Gallery. Traverse the ice fissure corridor via the reinforced east catwalk and activate the Complex Access Terminal.',
    objectives: [
      {
        id: 'obj_ch3_enter_drill_gallery',
        title: 'Descend 25m to the Sub-Glacial Drill Gallery',
        hint: 'Step onto the Sector-B drill platform and press [F] to ride down to -18m',
        mobileHint: 'Stand on the drill platform and tap Interact to descend to -18m',
        conditionKind: 'enter_drill_gallery',
        targetCount: 1,
      },
      {
        id: 'obj_ch3_activate_complex_access',
        title: 'Activate Complex Access Terminal',
        hint: 'Follow the reinforced east catwalk past the ice fissures and activate the Complex Access Terminal [F]',
        mobileHint: 'Take the east catwalk past ice fissures and activate Complex Access Terminal',
        conditionKind: 'activate_complex_access',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch3_m1_sealed_door'],
    rewards: {
      description: 'Sub-Glacial Research Complex unsealed · Wing schematic uploaded',
      unlockJournalIds: ['disc_descent_report'],
    },
    completionDialogueId: 'ori_ch3_complex_open',
  },
  {
    id: 'ch3_m3_frozen_laboratory',
    chapterId: 'ch3_beneath_the_ice',
    order: 3,
    title: 'The Frozen Laboratory',
    description:
      'The subterranean wing stands dark and unpressurized. Restore Laboratory Power in the southwest Power Control Room, decrypt all three research log terminals across separate wing rooms, and recover the Navigation Component inside Restricted Observation.',
    objectives: [
      {
        id: 'obj_ch3_restore_lab_power',
        title: 'Restore Sub-Glacial Laboratory Power',
        hint: 'Enter the SW Power Control Room and engage the emergency breaker [F]',
        mobileHint: 'Enter the SW Power Control Room and tap Interact at the breaker',
        conditionKind: 'restore_lab_power',
        targetCount: 1,
      },
      {
        id: 'obj_ch3_archive_logs',
        title: 'Decrypt All 3 Lab Terminals (Cryo, Geo, Observation)',
        hint: 'Decrypt LOG 01 (NW Cryo), LOG 02 (SE Geo Lab), and LOG 03 (NE Observation) [F]',
        mobileHint: 'Decrypt LOG 01, LOG 02, and LOG 03 across the three lab rooms',
        conditionKind: 'archive_underground_logs',
        targetCount: 3,
      },
      {
        id: 'obj_ch3_recover_nav_component',
        title: 'Recover Navigation Component',
        hint: 'Unlock the Restricted Equipment Locker in NE Observation [F] once all 3 logs are archived',
        mobileHint: 'Extract the Navigation Component from the NE Observation locker',
        conditionKind: 'recover_nav_component',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch3_m2_descent_into_darkness'],
    rewards: {
      description: 'Sub-glacial logs archived · Sector-C Deep Monitoring unsealed',
    },
    completionDialogueId: 'ori_ch3_nav_comp_recovered',
  },
  {
    id: 'ch3_m4_signal_below',
    chapterId: 'ch3_beneath_the_ice',
    order: 4,
    title: 'The Signal Below',
    description:
      'Enter the Deep Ice Monitoring Chamber beyond the north laboratory gate. Repair the damaged Deep-Ice Signal Receiver using Electronic Parts ×1 or Sub-Glacial Crystal ×2, then analyze the 142.8 MHz carrier waveform.',
    objectives: [
      {
        id: 'obj_ch3_repair_receiver',
        title: 'Repair Deep-Ice Signal Receiver',
        hint: 'Inspect & repair the receiver [F] with Electronic Parts ×1 or Sub-Glacial Crystal ×2 (veins grow nearby)',
        mobileHint: 'Repair the Deep-Ice Signal Receiver with Electronics ×1 or Sub-Glacial Crystals ×2',
        conditionKind: 'repair_signal_receiver',
        targetCount: 1,
      },
      {
        id: 'obj_ch3_analyze_frequency',
        title: 'Analyze 142.8 MHz Harmonic Signal',
        hint: 'Access the Harmonic Frequency Console [F] beside the repaired receiver',
        mobileHint: 'Use the Harmonic Frequency Console beside the receiver to analyze 142.8 MHz',
        conditionKind: 'analyze_deep_frequency',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch3_m3_frozen_laboratory'],
    rewards: {
      description: 'Deep Signal Data collected · Navigation Archive Vault unlocked',
      unlockJournalIds: ['log_ch3_deep_signal_echo'],
    },
    completionDialogueId: 'ori_ch3_deep_signal_decoded',
  },
  {
    id: 'ch3_m5_lost_navigation_core',
    chapterId: 'ch3_beneath_the_ice',
    order: 5,
    title: 'The Lost Navigation Core',
    description:
      'Step east into the Navigation Archive Vault, energize its power relay, mount your Navigation Component to unlock the pedestal, extract the Lost Navigation Core, and ride the drill elevator back to NOVA-7’s surface to brief ORI.',
    objectives: [
      {
        id: 'obj_ch3_restore_archive_power',
        title: 'Restore Navigation Archive Power',
        hint: 'Activate the Archive Vault Power Relay [F] on the east wall of the vault',
        mobileHint: 'Tap Interact at the Archive Vault Power Relay on the east wall',
        conditionKind: 'restore_archive_power',
        targetCount: 1,
      },
      {
        id: 'obj_ch3_recover_lost_core',
        title: 'Insert Component & Recover Lost Navigation Core',
        hint: 'Approach the Astrogation Pedestal [F], insert the Navigation Component & extract the Core',
        mobileHint: 'Insert the Navigation Component at the pedestal and extract the Core',
        conditionKind: 'recover_lost_nav_core',
        targetCount: 1,
      },
      {
        id: 'obj_ch3_surface_debrief',
        title: 'Return to Surface & Complete ORI Debrief',
        hint: 'Ride the drill elevator up to Sector-B (+7m) and confirm the ORI Surface Debrief [F]',
        mobileHint: 'Ride the drill elevator to the surface and confirm the ORI Surface Debrief',
        conditionKind: 'surface_ori_debrief',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch3_m4_signal_below'],
    rewards: {
      description: 'Chapter 3 Complete · Lost Navigation Core secured · Chapter 4 Unlocked',
      unlockJournalIds: ['disc_navigation_core_recovered'],
    },
    completionDialogueId: 'ori_ch3_complete',
  },
];

/**
 * Playable Chapter 4 missions — The Last Hope.
 * Culminates in full Pre-Launch Readiness without launching into Chapter 5.
 */
export const CHAPTER_4_MISSIONS: ReadonlyArray<MissionDefinition> = [
  {
    id: 'ch4_m1_route_back_home',
    chapterId: 'ch4_last_hope',
    order: 1,
    title: 'A Route Back Home',
    description:
      'Return to the downed Aethelgard-IV northeast of the Landing Pod, run Flight Diagnostics on core spacecraft systems, and decode the Lost Navigation Core archive (preserved intact) to lock Saturn Escape Corridor 04-A.',
    objectives: [
      {
        id: 'obj_ch4_flight_diagnostics',
        title: 'Run Spacecraft Flight Diagnostics',
        hint: 'Approach the spacecraft [F], open the Navigation Core tab, and run Flight Diagnostics',
        mobileHint: 'Tap Interact at the spacecraft and run Flight Diagnostics on Navigation Core',
        conditionKind: 'inspect_flight_diagnostics',
        targetCount: 1,
      },
      {
        id: 'obj_ch4_decode_nav_core',
        title: 'Decode Lost Navigation Core Archive',
        hint: 'Decode the Lost Navigation Core at the spacecraft console [F] (core stays intact)',
        mobileHint: 'Use the Navigation Core tab at the spacecraft to decode the return route',
        conditionKind: 'decode_nav_archive',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch3_m5_lost_navigation_core'],
    rewards: {
      description:
        'Saturn Escape Corridor 04-A computed · +2 Electronic Parts, +1 Power Cell',
      grantItems: [
        { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 2 },
        { itemId: ItemId.POWER_CELL, quantity: 1 },
      ],
      unlockJournalIds: ['log_ch4_nav_trajectory'],
    },
    completionDialogueId: 'ori_ch4_route_decoded',
  },
  {
    id: 'ch4_m2_engines_of_escape',
    chapterId: 'ch4_last_hope',
    order: 2,
    title: 'Engines of Escape',
    description:
      'Fabricate a Propulsion Thruster Assembly in Cargo [E], overhaul the spacecraft propulsion manifold (1 Propulsion Unit, 3 Alloy Plates, 1 Power Cell), and run a low-thrust Safe Engine Firing Test.',
    objectives: [
      {
        id: 'obj_ch4_overhaul_propulsion',
        title: 'Overhaul Spacecraft Propulsion System',
        hint: 'Craft Propulsion Thruster Assembly [E] and install it in Spacecraft Propulsion Bay [F]',
        mobileHint: 'Craft a Propulsion Thruster Assembly and overhaul Propulsion Bay at the ship',
        conditionKind: 'overhaul_propulsion',
        targetCount: 1,
      },
      {
        id: 'obj_ch4_test_propulsion',
        title: 'Complete Safe Engine Firing Test',
        hint: 'Ensure Hull Integrity & Power Core are online, then run Safe Engine Firing Test [F]',
        mobileHint: 'Run the Safe Engine Firing Test on the Propulsion Bay tab',
        conditionKind: 'test_propulsion',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch4_m1_route_back_home'],
    rewards: {
      description: 'Dual thrusters calibrated · +2 Alloy Plates, +1 Power Cell',
      grantItems: [
        { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
        { itemId: ItemId.POWER_CELL, quantity: 1 },
      ],
      unlockJournalIds: ['log_ch4_propulsion_report'],
    },
    completionDialogueId: 'ori_ch4_engines_ready',
  },
  {
    id: 'ch4_m3_fuel_and_power',
    chapterId: 'ch4_last_hope',
    order: 3,
    title: 'Fuel & Power',
    description:
      'Deploy and power a Fuel Cell Station (-4W) via Build Mode [B] on a net-positive Base Power Grid, craft two Cryogenic Fuel Cells in Cargo [E], and pressurize the spacecraft propellant manifold.',
    objectives: [
      {
        id: 'obj_ch4_base_fuel_grid',
        title: 'Establish Powered Base Fuel Cell Station',
        hint: 'Press [B], build Fuel Cell Station (7) alongside Solar Generator (net ≥ 0W)',
        mobileHint: 'Open Build Mode, place Fuel Cell Station with Solar Generator power',
        conditionKind: 'establish_base_fuel_power',
        targetCount: 1,
      },
      {
        id: 'obj_ch4_load_fuel_cells',
        title: 'Load 2× Cryogenic Fuel Cells into Spacecraft',
        hint: 'Craft 2× Cryogenic Fuel Cells [E] and transfer both on the Fuel & Power tab [F]',
        mobileHint: 'Craft 2× Fuel Cells in Cargo and load them on the Fuel & Power ship tab',
        conditionKind: 'load_ship_fuel_cells',
        targetCount: 2,
      },
    ],
    prerequisites: ['ch4_m2_engines_of_escape'],
    rewards: {
      description: 'Departure propellant pressurized · +1 Comms Relay Module',
      grantItems: [{ itemId: ItemId.COMMS_RELAY_MODULE, quantity: 1 }],
    },
    completionDialogueId: 'ori_ch4_fuel_loaded',
  },
  {
    id: 'ch4_m4_last_signal',
    chapterId: 'ch4_last_hope',
    order: 4,
    title: 'The Last Signal',
    description:
      'Travel back to the Outpost-04 External Communication Array, synchronize orbital telemetry to broadcast your return vector, and log the final automated orbital relay confirmation.',
    objectives: [
      {
        id: 'obj_ch4_sync_orbital_comms',
        title: 'Synchronize Outpost-04 Array & Confirm Launch Window',
        hint: 'Interact with the Outpost-04 Communication Array [F] and transmit orbital trajectory',
        mobileHint: 'Tap Interact at the Outpost-04 Communication Array and transmit trajectory',
        conditionKind: 'sync_outpost_orbital_comms',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch4_m3_fuel_and_power'],
    rewards: {
      description:
        'Orbital launch window locked · +1 Electronic Parts · Final Automated Signal archived',
      grantItems: [{ itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 }],
      unlockJournalIds: ['log_ch4_final_automated_signal'],
    },
    completionDialogueId: 'ori_ch4_signal_synced',
  },
  {
    id: 'ch4_m5_ready_for_departure',
    chapterId: 'ch4_last_hope',
    order: 5,
    title: 'Ready for Departure',
    description:
      'Craft and install the Launch Control Module inside your restored spacecraft, verify all 8 live Launch Readiness checks reach 100%, and arm the Pre-Launch Readiness Finale.',
    objectives: [
      {
        id: 'obj_ch4_install_launch_ctrl',
        title: 'Craft & Install Launch Control Module',
        hint: 'Craft Launch Control Module [E] and install it on Spacecraft Launch Readiness tab [F]',
        mobileHint: 'Craft Launch Control Module and install it on the Launch Readiness tab',
        conditionKind: 'install_launch_control',
        targetCount: 1,
      },
      {
        id: 'obj_ch4_verify_checklist',
        title: 'Verify 8-Point Launch Readiness Checklist (100%)',
        hint: 'Ensure all 8 ship, propulsion, fuel, and comms items pass and click Verify Checklist [F]',
        mobileHint: 'Confirm all 8 checks pass and tap Verify Checklist at the spacecraft',
        conditionKind: 'verify_prelaunch_readiness',
        targetCount: 1,
      },
      {
        id: 'obj_ch4_prelaunch_finale',
        title: 'Arm Pre-Launch Ignition Sequence',
        hint: 'Trigger the Pre-Launch Readiness Finale on the Spacecraft Console [F]',
        mobileHint: 'Tap Arm Pre-Launch Sequence on the Launch Readiness tab',
        conditionKind: 'complete_ch4_finale',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch4_m4_last_signal'],
    rewards: {
      description:
        'Chapter 4 Complete · Spacecraft Pre-Launch Armed · Chapter 5: The Long Way Home Unlocked',
      unlockJournalIds: ['disc_ch4_departure_readiness'],
    },
    completionDialogueId: 'ori_ch4_complete',
  },
];

/**
 * Playable Chapter 5 missions — The Long Way Home (Final Campaign Chapter).
 * Every objective binds strictly to real launch, spacecraft cabin station, signal analysis,
 * astrogation course correction, and Earth arrival gameplay events.
 */
export const CHAPTER_5_MISSIONS: ReadonlyArray<MissionDefinition> = [
  {
    id: 'ch5_m1_departure',
    chapterId: 'ch5_long_way_home',
    order: 1,
    title: 'Departure',
    description:
      'All eight pre-launch checks stand green. Open the Spacecraft Console on the Launch Readiness tab (or access the Forward Cockpit Helm), confirm your Earth return trajectory, and ignite main thrusters to lift off from NOVA-7.',
    objectives: [
      {
        id: 'obj_ch5_confirm_departure',
        title: 'Confirm Earth Trajectory & Ignite Main Thrusters',
        hint: 'Interact with the Spacecraft Console [F] and engage Launch Into Orbit on the Launch Readiness tab',
        mobileHint: 'Tap Interact at the spacecraft and tap Launch Into Orbit on the Launch Readiness tab',
        conditionKind: 'ch5_confirm_departure',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_ascend_orbit',
        title: 'Ascend Through Saturn Escape Corridor 04-A',
        hint: 'Complete orbital liftoff from NOVA-7 into deep-space transit',
        mobileHint: 'Complete orbital liftoff from NOVA-7 into deep-space transit',
        conditionKind: 'ch5_complete_launch_ascent',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch4_m5_ready_for_departure'],
    rewards: {
      description: 'NOVA-7 orbit cleared · Trans-Saturnian escape trajectory active',
      unlockJournalIds: ['disc_ch5_orbital_ascent'],
    },
    introDialogueId: 'ori_ch5_departure_ready',
    completionDialogueId: 'ori_ch5_in_deep_space',
  },
  {
    id: 'ch5_m2_deep_space',
    chapterId: 'ch5_long_way_home',
    order: 2,
    title: 'Deep Space',
    description:
      'You are aboard the Aethelgard-IV command cabin in deep space. Walk the deck to inspect flight status at the Cockpit Helm, verify cabin O₂ scrubbers at the Life-Support Panel, check transfer vectors at Astrogation, equalize coolant & thruster trim at Engineering, and look out the Observation Viewport.',
    objectives: [
      {
        id: 'obj_ch5_inspect_ship_status',
        title: 'Inspect Flight Status at Forward Cockpit Helm',
        hint: 'Approach the Forward Cockpit Helm (Z -4.6) and press [F] to run ship status check',
        mobileHint: 'Walk to the Forward Cockpit Helm and tap Interact to inspect ship status',
        conditionKind: 'ch5_inspect_ship_status',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_monitor_life_support',
        title: 'Verify Cabin O₂ Scrubbers at Life-Support Panel',
        hint: 'Walk aft-starboard to the Life-Support Panel and press [F] to verify O₂ loop',
        mobileHint: 'Interact with the aft-starboard Life-Support Panel to verify O₂ loop',
        conditionKind: 'ch5_monitor_life_support',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_check_nav_systems',
        title: 'Check Transit Vector at Astrogation Console',
        hint: 'Interact with the port Astrogation Console [F] to verify transfer telemetry',
        mobileHint: 'Tap Interact at the port Astrogation Console to verify telemetry',
        conditionKind: 'ch5_check_nav_systems',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_engineering_task',
        title: 'Balance Coolant Loop & Calibrate Thruster Trim at Engineering',
        hint: 'Operate the aft-port Engineering Manifold [F] to equalize coolant and calibrate gimbal trim',
        mobileHint: 'Operate the aft-port Engineering Manifold to balance coolant and thruster trim',
        conditionKind: 'ch5_complete_engineering_task',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_observe_viewport',
        title: 'Observe Saturn & Earth Target at Observation Viewport',
        hint: 'Step up to the forward-starboard Observation Viewport [F] to inspect exterior optical tracking',
        mobileHint: 'Interact with the forward-starboard Observation Viewport',
        conditionKind: 'ch5_observe_viewport',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch5_m1_departure'],
    rewards: {
      description: 'Deep-space cruise stabilized · 142.8 MHz carrier anomaly isolated on comms bus',
      unlockJournalIds: ['log_ch5_deep_space_cruise'],
    },
    completionDialogueId: 'ori_ch5_signal_detected',
  },
  {
    id: 'ch5_m3_the_signal',
    chapterId: 'ch5_long_way_home',
    order: 3,
    title: 'The Signal',
    description:
      'A repeating 142.8 MHz carrier wave is resonating from inside the installed Navigation Core archive. Access the starboard Deep-Space Communications Array, compare the waveform against your recovered Helios-Four logs from Chapters 2–4, and isolate the harmonic phase to uncover the truth.',
    objectives: [
      {
        id: 'obj_ch5_inspect_comms',
        title: 'Inspect 142.8 MHz Carrier at Communications Console',
        hint: 'Approach the starboard Deep-Space Communications Array and press [F]',
        mobileHint: 'Tap Interact at the starboard Deep-Space Communications Array',
        conditionKind: 'ch5_inspect_comms_console',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_compare_logs',
        title: 'Cross-Reference Carrier Against Recovered Helios-Four Archives',
        hint: 'Run Archive Correlation on the Comms Console to match Ch 2–4 signal logs',
        mobileHint: 'Tap Cross-Reference Helios-Four Archives inside the Comms Console',
        conditionKind: 'ch5_compare_archived_logs',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_isolate_signal',
        title: 'Isolate Harmonic Phase & Decode Helios-Four Quarantine Beacon',
        hint: 'Execute Phase Isolation on the Comms Console to resolve the 142.8 MHz mystery',
        mobileHint: 'Tap Isolate 142.8 MHz Harmonic Phase inside the Comms Console',
        conditionKind: 'ch5_isolate_signal_source',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch5_m2_deep_space'],
    rewards: {
      description: '142.8 MHz Helios-Four mystery resolved · Astrogation vector drift alert triggered',
      unlockJournalIds: ['log_ch5_signal_truth_resolved'],
    },
    completionDialogueId: 'ori_ch5_nav_conflict_alert',
  },
  {
    id: 'ch5_m4_last_obstacle',
    chapterId: 'ch5_long_way_home',
    order: 4,
    title: 'The Last Obstacle',
    description:
      'The embedded 142.8 MHz quarantine recall loop inside the Helios-Four Navigation Core is pulling Aethelgard-IV back toward Saturn relay orbit. Move to the port Astrogation Console, diagnose the vector conflict between archived and live telemetry, and purge the harmonic offset.',
    objectives: [
      {
        id: 'obj_ch5_diagnose_conflict',
        title: 'Diagnose Trajectory Conflict at Astrogation Console',
        hint: 'Open the port Astrogation Console [F] and run Vector Drift Diagnostics',
        mobileHint: 'Tap Interact at the port Astrogation Console and run Vector Drift Diagnostics',
        conditionKind: 'ch5_diagnose_nav_conflict',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_restore_course',
        title: 'Purge 142.8 MHz Recall Offset & Restore Earth Return Course',
        hint: 'Execute Harmonic Offset Purge on the Astrogation Console to lock live Earth telemetry',
        mobileHint: 'Tap Purge Harmonic Offset & Restore Earth Course on the Astrogation Console',
        conditionKind: 'ch5_complete_course_correction',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch5_m3_the_signal'],
    rewards: {
      description: 'True Earth transfer corridor restored · Heliocentric approach locked',
      unlockJournalIds: ['log_ch5_course_correction'],
    },
    completionDialogueId: 'ori_ch5_course_restored',
  },
  {
    id: 'ch5_m5_home',
    chapterId: 'ch5_long_way_home',
    order: 5,
    title: 'Home',
    description:
      'Earth lies directly ahead on the long transfer corridor. Confirm the final Earth orbital approach corridor, complete pre-entry shipboard diagnostics, establish a direct high-gain communications handshake with Earth, and initiate the final arrival sequence at the Forward Cockpit Helm.',
    objectives: [
      {
        id: 'obj_ch5_confirm_earth_approach',
        title: 'Confirm Earth Orbital Approach Corridor',
        hint: 'Verify final approach corridor at the Astrogation Console or Forward Cockpit Helm [F]',
        mobileHint: 'Confirm Earth approach corridor at Astrogation or Forward Cockpit Helm',
        conditionKind: 'ch5_confirm_earth_approach',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_final_diagnostics',
        title: 'Run Final Pre-Entry Shipboard Diagnostics',
        hint: 'Execute Final Pre-Entry Diagnostics at the Cockpit Helm or Engineering Manifold [F]',
        mobileHint: 'Run Final Pre-Entry Diagnostics at Cockpit Helm or Engineering',
        conditionKind: 'ch5_complete_final_diagnostics',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_earth_comms',
        title: 'Establish High-Gain Earth Orbital Communications Link',
        hint: 'Open the starboard Communications Console [F] and transmit Earth DSN Handshake',
        mobileHint: 'Establish Earth DSN Handshake at the starboard Communications Console',
        conditionKind: 'ch5_establish_earth_comms',
        targetCount: 1,
      },
      {
        id: 'obj_ch5_earth_arrival',
        title: 'Initiate Final Earth Return Sequence',
        hint: 'Return to the Forward Cockpit Helm [F] and engage Initiate Earth Arrival',
        mobileHint: 'Interact with the Forward Cockpit Helm and tap Initiate Earth Arrival',
        conditionKind: 'ch5_complete_earth_return',
        targetCount: 1,
      },
    ],
    prerequisites: ['ch5_m4_last_obstacle'],
    rewards: {
      description: 'Campaign Complete · The Long Way Home Achieved · Earth Orbit Reached',
      unlockJournalIds: ['disc_ch5_welcome_home'],
    },
    completionDialogueId: 'ori_ch5_welcome_home',
  },
];

export const ALL_MISSIONS: ReadonlyArray<MissionDefinition> = [
  ...CHAPTER_1_MISSIONS,
  ...CHAPTER_2_MISSIONS,
  ...CHAPTER_3_MISSIONS,
  ...CHAPTER_4_MISSIONS,
  ...CHAPTER_5_MISSIONS,
];

export const MISSION_BY_ID: Readonly<Record<string, MissionDefinition>> =
  ALL_MISSIONS.reduce(
    (acc, m) => {
      acc[m.id] = m;
      return acc;
    },
    {} as Record<string, MissionDefinition>
  );

/**
 * 8-step progressive onboarding flow verified against live player actions.
 * Legacy tutorial IDs remain indexed in TUTORIAL_BY_ID for SaveGameV8 compatibility.
 */
export const TUTORIAL_DEFINITIONS: ReadonlyArray<TutorialDefinition> = [
  {
    id: 'onboard_move',
    order: 1,
    title: 'Move Around',
    summary: 'Walk across the NOVA-7 landing basin.',
    desktopInstruction:
      'Use WASD or Arrow keys to walk across the frozen basin (Shift to sprint, Space to jump).',
    mobileInstruction:
      'Use the left thumbstick to move around the landing basin and tap Jump on the right.',
  },
  {
    id: 'onboard_camera',
    order: 2,
    title: 'Look Around',
    summary: 'Orient your visor camera to survey the crash site.',
    desktopInstruction:
      'Click and drag anywhere on the 3D view (or Middle-Click for Mouse-Look) to look around. Press [V] to toggle camera view.',
    mobileInstruction:
      'Swipe across the upper screen to look around the basin. Tap View to switch camera.',
  },
  {
    id: 'onboard_inspect',
    order: 3,
    title: 'Inspect an Object',
    summary: 'Identify terrain minerals and nearby hardware.',
    desktopInstruction:
      'Aim your center reticle at a Basalt rock, glowing Crystal Ore, or the Landing Pod ahead to read its scan label.',
    mobileInstruction:
      'Aim the center reticle at a rock, glowing Crystal Ore, or the Landing Pod to inspect it.',
  },
  {
    id: 'onboard_interact',
    order: 4,
    title: 'Run Suit Diagnostics',
    summary: 'Calibrate life support at the Landing Pod console.',
    desktopInstruction:
      'Walk beside the illuminated Landing Pod console and press [F] when prompted to initialize Suit Diagnostics.',
    mobileInstruction:
      'Walk beside the illuminated Landing Pod console and tap Interact when prompted.',
  },
  {
    id: 'onboard_collect',
    order: 5,
    title: 'Collect Resources',
    summary: 'Harvest surface minerals into your cargo pack.',
    desktopInstruction:
      'Center the reticle on nearby dark Basalt or glowing Crystal Ore within reach and Left-Click to mine it.',
    mobileInstruction:
      'Aim at nearby dark Basalt or glowing Crystal Ore and tap Mine on the right to harvest.',
  },
  {
    id: 'onboard_inventory',
    order: 6,
    title: 'Open Inventory',
    summary: 'Review cargo stacks and field crafting blueprints.',
    desktopInstruction:
      'Press [E] (or click Cargo at top-right) to inspect your harvested materials and fabrication recipes.',
    mobileInstruction:
      'Tap Cargo at top-right to view your harvested materials and fabrication recipes.',
  },
  {
    id: 'onboard_oxygen',
    order: 7,
    title: 'Oxygen & Safe Zones',
    summary: 'Monitor EVA oxygen outside pressurized habitats.',
    desktopInstruction:
      'Your bottom O₂ bar drains away from the Landing Pod. Return inside the glowing blue ring anytime to recharge O₂.',
    mobileInstruction:
      'Your bottom O₂ bar drains away from the Landing Pod. Return inside the glowing blue ring anytime to recharge O₂.',
  },
  {
    id: 'onboard_mission',
    order: 8,
    title: 'Follow First Mission',
    summary: 'Track your active objective toward Aethelgard-IV.',
    desktopInstruction:
      'Follow the top-left Objective card and compass beacon toward the damaged Aethelgard-IV spacecraft to begin repairs.',
    mobileInstruction:
      'Follow the top-left Objective card and compass beacon toward the damaged Aethelgard-IV spacecraft.',
  },
];

const LEGACY_TUTORIAL_DEFINITIONS: ReadonlyArray<TutorialDefinition> = [
  {
    id: 'movement_camera',
    order: 1,
    title: 'Move & Look',
    summary: 'Navigate the icy basin and orient your EVA visor.',
    desktopInstruction: TUTORIAL_DEFINITIONS[0].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[0].mobileInstruction,
  },
  {
    id: 'suit_diagnostics',
    order: 2,
    title: 'Suit Diagnostics',
    summary: 'Calibrate life-support sensors at the Landing Pod.',
    desktopInstruction: TUTORIAL_DEFINITIONS[3].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[3].mobileInstruction,
  },
  {
    id: 'oxygen_health',
    order: 3,
    title: 'Oxygen & Health',
    summary: 'Monitor EVA suit vitals outside pressurized zones.',
    desktopInstruction: TUTORIAL_DEFINITIONS[6].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[6].mobileInstruction,
  },
  {
    id: 'resource_collection',
    order: 4,
    title: 'Resource Collection',
    summary: 'Identify surface minerals across NOVA-7.',
    desktopInstruction: TUTORIAL_DEFINITIONS[2].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[2].mobileInstruction,
  },
  {
    id: 'mining',
    order: 5,
    title: 'Mining Terrain',
    summary: 'Harvest blocks directly into your cargo pack.',
    desktopInstruction: TUTORIAL_DEFINITIONS[4].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[4].mobileInstruction,
  },
  {
    id: 'inventory_hotbar',
    order: 6,
    title: 'Inventory & Hotbar',
    summary: 'Organize cargo slots and active tools.',
    desktopInstruction: TUTORIAL_DEFINITIONS[5].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[5].mobileInstruction,
  },
  {
    id: 'crafting',
    order: 7,
    title: 'Field Crafting',
    summary: 'Fabricate plates, cells, and oxygen canisters.',
    desktopInstruction:
      'Open Cargo [E] and choose a blueprint to craft. Advanced components require standing near the Landing Pod Workstation.',
    mobileInstruction:
      'Tap Cargo to view crafting blueprints. Advanced ship components require the Landing Pod Workstation.',
  },
  {
    id: 'building_shelter',
    order: 8,
    title: 'Building a Shelter',
    summary: 'Deploy modular outpost structures.',
    desktopInstruction:
      'Press [B] to enter Base Build Mode. Choose a module with [1]–[6], rotate with [R], and Right-Click to place structures.',
    mobileInstruction:
      'Tap Build at top-right, choose a structure, tap Rotate if needed, and tap Place to construct it.',
  },
  {
    id: 'safe_zone_awareness',
    order: 9,
    title: 'Safe-Zone Awareness',
    summary: 'Use pressurized zones to recharge oxygen.',
    desktopInstruction: TUTORIAL_DEFINITIONS[6].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[6].mobileInstruction,
  },
  {
    id: 'mission_completion',
    order: 10,
    title: 'Mission Journal & Progress',
    summary: 'Track story chapters, logs, and discoveries.',
    desktopInstruction: TUTORIAL_DEFINITIONS[7].desktopInstruction,
    mobileInstruction: TUTORIAL_DEFINITIONS[7].mobileInstruction,
  },
];

export const TUTORIAL_BY_ID: Readonly<Record<TutorialStepId, TutorialDefinition>> =
  [...TUTORIAL_DEFINITIONS, ...LEGACY_TUTORIAL_DEFINITIONS].reduce(
    (acc, t) => {
      acc[t.id] = t;
      return acc;
    },
    {} as Record<TutorialStepId, TutorialDefinition>
  );

/**
 * Scripted, offline, data-driven dialogue from ORI (Onboard Research Intelligence).
 * Zero external AI API calls.
 */
export const ORI_DIALOGUES: Readonly<Record<string, OriDialogueDefinition>> = {
  ori_ch1_awakening: {
    id: 'ori_ch1_awakening',
    speaker: 'ORI',
    channel: 'POD TELEMETRY',
    text: 'Emergency landing pod intact. Main spacecraft severely damaged on impact. Please initialize Suit Diagnostics at the pod console.',
    tone: 'info',
    durationSeconds: 9,
    priority: 3,
  },
  ori_diag_complete: {
    id: 'ori_diag_complete',
    speaker: 'ORI',
    channel: 'EVA DIAGNOSTICS',
    text: 'Suit diagnostics complete. Pressure seals nominal, but long-range comms are offline. Let’s survey the basin and collect Basalt for repairs.',
    tone: 'success',
    durationSeconds: 8,
    priority: 3,
  },
  ori_gather_intro: {
    id: 'ori_gather_intro',
    speaker: 'ORI',
    channel: 'MINERAL SCAN',
    text: 'NOVA-7’s crust is rich in dense Basalt and trace crystalline formations. Mine surface rock to gather 5 units of Basalt.',
    tone: 'info',
    durationSeconds: 7.5,
    priority: 2,
  },
  ori_gather_complete: {
    id: 'ori_gather_complete',
    speaker: 'ORI',
    channel: 'FABRICATOR',
    text: 'Sufficient Basalt collected. Open your Cargo fabricator to process Alloy Plates or backup Oxygen Canisters.',
    tone: 'success',
    durationSeconds: 7.5,
    priority: 2,
  },
  ori_craft_intro: {
    id: 'ori_craft_intro',
    speaker: 'ORI',
    channel: 'LIFE SUPPORT',
    text: 'Craft a survival component in Cargo and verify that your EVA oxygen refills cleanly when returning to the Landing Pod envelope.',
    tone: 'info',
    durationSeconds: 8,
    priority: 2,
  },
  ori_craft_complete: {
    id: 'ori_craft_complete',
    speaker: 'ORI',
    channel: 'OUTPOST PROTOCOL',
    text: 'Fabrication and safe-zone refill verified. I’ve released an emergency Oxygen Canister to your pack. Next, build a shelter foundation and inspect the spacecraft.',
    tone: 'success',
    durationSeconds: 8.5,
    priority: 3,
  },
  ori_shelter_intro: {
    id: 'ori_shelter_intro',
    speaker: 'ORI',
    channel: 'SURVEY',
    text: 'The main research vessel rests northeast of the landing pad. Place an emergency shelter module, then inspect the hull damage up close.',
    tone: 'info',
    durationSeconds: 8,
    priority: 2,
  },
  ori_spacecraft_damaged: {
    id: 'ori_spacecraft_damaged',
    speaker: 'ORI',
    channel: 'SHIP TELEMETRY',
    text: 'Spacecraft hull breach confirmed. Power Core and Life Support are offline. You can begin staging repairs here whenever you gather the required components.',
    tone: 'warning',
    durationSeconds: 8.5,
    priority: 3,
  },
  ori_crystal_discovery: {
    id: 'ori_crystal_discovery',
    speaker: 'ORI',
    channel: 'SPECTROMETER',
    text: 'Unusual mineral reading. These Aether Crystals resonate near the same frequency band as the interference we intercepted before impact.',
    tone: 'transmission',
    durationSeconds: 8.5,
    priority: 3,
  },
  ori_first_eva_exit: {
    id: 'ori_first_eva_exit',
    speaker: 'ORI',
    channel: 'OXYGEN MONITOR',
    text: 'You have left the Landing Pod breathable envelope. Suit oxygen is now draining—keep an eye on your O₂ reserve.',
    tone: 'info',
    durationSeconds: 6.5,
    priority: 2,
  },
  ori_oxygen_low: {
    id: 'ori_oxygen_low',
    speaker: 'ORI',
    channel: 'OXYGEN WARNING',
    text: 'Life-support integrity is unstable. Oxygen reserves are limited. I recommend returning to the landing pod or using an Oxygen Canister.',
    tone: 'warning',
    durationSeconds: 7.5,
    priority: 4,
  },
  ori_oxygen_critical: {
    id: 'ori_oxygen_critical',
    speaker: 'ORI',
    channel: 'CRITICAL ALERT',
    text: 'Critical oxygen reserve! Return to a breathable safe zone immediately to prevent suit decompression damage.',
    tone: 'warning',
    durationSeconds: 7,
    priority: 5,
  },
  ori_ch1_complete: {
    id: 'ori_ch1_complete',
    speaker: 'ORI',
    channel: 'ANOMALOUS SIGNAL',
    text: 'Chapter 1 survival foothold established. Wait—short-range sensors just locked onto a repeating emergency carrier beyond the northern ridge.',
    tone: 'transmission',
    durationSeconds: 7,
    priority: 5,
  },
  ori_ch2_outpost_found: {
    id: 'ori_ch2_outpost_found',
    speaker: 'ORI',
    channel: 'OUTPOST SCAN',
    text: 'Outpost-04 confirmed. Exterior strobes are on backup capacitor drain and no thermal life signs remain inside. Enter the airlock and inspect the exterior Power Access Panel.',
    tone: 'info',
    durationSeconds: 8,
    priority: 3,
  },
  ori_ch2_power_fault: {
    id: 'ori_ch2_power_fault',
    speaker: 'ORI',
    channel: 'POWER DIAGNOSTICS',
    text: 'Primary reactor bus is severed. I salvaged usable electronics from the fuse housing—bring Power Cell ×1, Electronic Parts ×1, and Alloy Plate ×2 to the West Power Room terminal.',
    tone: 'warning',
    durationSeconds: 8.5,
    priority: 3,
  },
  ori_ch2_power_online: {
    id: 'ori_ch2_power_online',
    speaker: 'ORI',
    channel: 'OUTPOST LIFE SUPPORT',
    text: 'Auxiliary power is online! Interior lighting, breathable oxygen scrubbers, and the North Research Laboratory are now active. Access the Main Research Terminal inside.',
    tone: 'success',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch2_logs_recovered: {
    id: 'ori_ch2_logs_recovered',
    speaker: 'ORI',
    channel: 'ARCHIVE DECRYPTED',
    text: 'All three Helios-Four logs archived. Their warning cuts off abruptly—head outside to the East Communication Array pad so we can repair the dish and transmit a distress call.',
    tone: 'transmission',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch2_complete: {
    id: 'ori_ch2_complete',
    speaker: 'ORI',
    channel: 'DEEP SIGNAL ANOMALY',
    text: 'Pilot, that voice was not part of the original emergency beacon. Its carrier echoed from beneath the northern ice shelf—Chapter 3 coordinates logged.',
    tone: 'transmission',
    durationSeconds: 9.5,
    priority: 5,
  },
  ori_ch3_sector_b_open: {
    id: 'ori_ch3_sector_b_open',
    speaker: 'ORI',
    channel: 'SECTOR-B BREACH',
    text: 'Sector-B bulkhead locks released. Sensor sweeps reveal a vertical drill hoist descending 25 metres into a frozen gallery beneath Outpost-04.',
    tone: 'info',
    durationSeconds: 8,
    priority: 4,
  },
  ori_ch3_drill_gallery_warning: {
    id: 'ori_ch3_drill_gallery_warning',
    speaker: 'ORI',
    channel: 'STRUCTURAL HAZARD',
    text: 'Sub-glacial depth minus eighteen metres reached. Warning: floor ice along the central axis is fractured and unstable. Use the reinforced steel catwalk along the east wall.',
    tone: 'warning',
    durationSeconds: 9,
    priority: 5,
  },
  ori_ch3_complex_open: {
    id: 'ori_ch3_complex_open',
    speaker: 'ORI',
    channel: 'COMPLEX ACCESS',
    text: 'Sub-Glacial Research Complex bulkhead open. Power and life-support scrubbers are offline—locate the Power Control Room in the southwest wing first.',
    tone: 'info',
    durationSeconds: 8,
    priority: 4,
  },
  ori_ch3_lab_power_online: {
    id: 'ori_ch3_lab_power_online',
    speaker: 'ORI',
    channel: 'SUB-GLACIAL LIFE SUPPORT',
    text: 'Laboratory power grid restored. Oxygen scrubbers are circulating breathable air across the wing, terminal archives are online, and Restricted Observation is unlocked.',
    tone: 'success',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch3_nav_comp_recovered: {
    id: 'ori_ch3_nav_comp_recovered',
    speaker: 'ORI',
    channel: 'ASTROGATION MATCH',
    text: 'Orbital Navigation Component recovered. Wait—this hardware serial matches an orbital guidance bus. Sector-C Deep Monitoring doors just unlatched to the north.',
    tone: 'transmission',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch3_deep_chamber_entered: {
    id: 'ori_ch3_deep_chamber_entered',
    speaker: 'ORI',
    channel: 'RESONANCE CHAMBER',
    text: '142.8 MHz field intensity spikes inside this chamber. Repair the damaged Deep-Ice Signal Receiver so we can isolate the carrier waveform.',
    tone: 'transmission',
    durationSeconds: 8,
    priority: 4,
  },
  ori_ch3_deep_signal_decoded: {
    id: 'ori_ch3_deep_signal_decoded',
    speaker: 'ORI',
    channel: 'TELEMETRY LINK',
    text: 'Pilot... that echo was modulated across our own ship trajectory data. The Navigation Archive Vault east door is open—retrieve the Core.',
    tone: 'transmission',
    durationSeconds: 8.5,
    priority: 5,
  },
  ori_ch3_archive_power_online: {
    id: 'ori_ch3_archive_power_online',
    speaker: 'ORI',
    channel: 'ARCHIVE VAULT',
    text: 'Archive pedestal powered. Mount the Navigation Component from Restricted Observation to release the Lost Navigation Core.',
    tone: 'info',
    durationSeconds: 7.5,
    priority: 4,
  },
  ori_ch3_core_recovered: {
    id: 'ori_ch3_core_recovered',
    speaker: 'ORI',
    channel: 'CORE SECURED',
    text: 'Lost Navigation Core secured in your cargo manifest! Return to the drill shaft elevator and ascend back to the NOVA-7 surface for mission debrief.',
    tone: 'success',
    durationSeconds: 8.5,
    priority: 5,
  },
  ori_ch3_complete: {
    id: 'ori_ch3_complete',
    speaker: 'ORI',
    channel: 'CHAPTER 3 COMPLETE',
    text: 'Orbital trajectory math is back in reach, Pilot. When you are ready, our next stage begins above ground with full spacecraft overhaul.',
    tone: 'success',
    durationSeconds: 9,
    priority: 5,
  },
  ori_ch4_route_decoded: {
    id: 'ori_ch4_route_decoded',
    speaker: 'ORI',
    channel: 'ASTROGATION LOCKED',
    text: 'Saturn Escape Corridor 04-A verified without degrading the Navigation Core. Next, let us craft propulsion parts and overhaul main thrusters.',
    tone: 'success',
    durationSeconds: 8,
    priority: 4,
  },
  ori_ch4_engines_ready: {
    id: 'ori_ch4_engines_ready',
    speaker: 'ORI',
    channel: 'THRUST TELEMETRY',
    text: 'Static burn test clean across both nacelles. Build and power a base Fuel Cell Station, then load two Cryogenic Fuel Cells into the ship.',
    tone: 'info',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch4_fuel_loaded: {
    id: 'ori_ch4_fuel_loaded',
    speaker: 'ORI',
    channel: 'PROPELLANT MANIFOLD',
    text: 'Both departure fuel tanks pressurized at nominal cryogenic hold. Head to Outpost-04’s external dish to broadcast our orbital corridor.',
    tone: 'success',
    durationSeconds: 8.5,
    priority: 4,
  },
  ori_ch4_signal_synced: {
    id: 'ori_ch4_signal_synced',
    speaker: 'ORI',
    channel: 'LAUNCH WINDOW CONFIRMED',
    text: 'Orbital relay acknowledged—though an anomalous 142.8 MHz echo lingered behind the handshake. Return to the ship and install Launch Control.',
    tone: 'transmission',
    durationSeconds: 8.5,
    priority: 5,
  },
  ori_ch4_complete: {
    id: 'ori_ch4_complete',
    speaker: 'ORI',
    channel: 'CHAPTER 4 COMPLETE',
    text: 'Pre-launch ignition hold engaged at 100% readiness. Aethelgard-IV stands poised for Earth departure in Chapter 5: The Long Way Home.',
    tone: 'success',
    durationSeconds: 9.5,
    priority: 5,
  },
  ori_ch5_departure_ready: {
    id: 'ori_ch5_departure_ready',
    speaker: 'ORI',
    channel: 'FLIGHT DIRECTOR',
    text: 'Chapter 5 active. Saturn Escape Corridor 04-A is open. Access the Spacecraft Console Launch Readiness tab to confirm trajectory and ignite main thrusters.',
    tone: 'info',
    durationSeconds: 8.5,
    priority: 5,
  },
  ori_ch5_in_deep_space: {
    id: 'ori_ch5_in_deep_space',
    speaker: 'ORI',
    channel: 'ORBITAL ASCENT COMPLETE',
    text: 'We have broken free of NOVA-7’s gravity well. You can now unstrap and walk the spacecraft command deck to verify flight systems, life support, engineering trim, and exterior optics.',
    tone: 'success',
    durationSeconds: 9.5,
    priority: 5,
  },
  ori_ch5_signal_detected: {
    id: 'ori_ch5_signal_detected',
    speaker: 'ORI',
    channel: 'CARRIER INTERCEPT · 142.8 MHz',
    text: 'All shipboard checks nominal. Wait—the 142.8 MHz carrier is pulsing directly inside our recovered Navigation Core archive. Report to the starboard Communications Console.',
    tone: 'transmission',
    durationSeconds: 9.0,
    priority: 5,
  },
  ori_ch5_nav_conflict_alert: {
    id: 'ori_ch5_nav_conflict_alert',
    speaker: 'ORI',
    channel: 'ASTROGATION DRIFT ALERT',
    text: 'Warning! Helios-Four’s embedded quarantine recall loop is overriding our live astrogation bus and pulling us back toward Saturn orbit. Diagnose and purge the offset at the port Astrogation Console.',
    tone: 'warning',
    durationSeconds: 9.5,
    priority: 5,
  },
  ori_ch5_course_restored: {
    id: 'ori_ch5_course_restored',
    speaker: 'ORI',
    channel: 'EARTH VECTOR RESTORED',
    text: 'Harmonic offset purged! Aethelgard-IV is locked onto a clean heliocentric transfer corridor to Earth. Confirm approach, run final diagnostics, and establish Earth orbital comms.',
    tone: 'success',
    durationSeconds: 9.0,
    priority: 5,
  },
  ori_ch5_welcome_home: {
    id: 'ori_ch5_welcome_home',
    speaker: 'ORI',
    channel: 'EARTH ORBITAL HANDSHAKE',
    text: 'Planetary identification confirmed: Earth. Atmospheric entry corridor 09-Alpha is locked. Welcome home, pilot.',
    tone: 'success',
    durationSeconds: 9.5,
    priority: 5,
  },
};

/**
 * Persistent Journal entries unlocked strictly via real gameplay and discovery events.
 */
export const JOURNAL_ENTRIES: ReadonlyArray<JournalEntryDefinition> = [
  {
    id: 'log_mission_manifest',
    category: 'research_log',
    title: 'Mission Brief: Deep-Space Transit',
    subtitle: 'Vessel Aethelgard-IV · Automated Manifest',
    timestampLabel: 'Transit Day 412',
    body: 'Primary assignment: outer-system planetary survey in Saturn’s orbital plane. Approximately 19 minutes prior to scheduled deceleration burn, an unscheduled narrowband carrier wave struck the navigation bus, triggering cascading power distribution faults and forcing emergency pod separation toward NOVA-7.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'log_malfunction_blackbox',
    category: 'research_log',
    title: 'Flight Recorder Fragment #01',
    subtitle: 'Recovered via Landing Pod Suit Diagnostics',
    timestampLabel: 'T-00:01:42 Before Impact',
    body: '[ORI FLIGHT RECORDER] Unidentified signal detected on 142.8 MHz. Pattern is non-thermal and rhythmically structured—three short pulses followed by a silent interval. Attitude thrusters lost lock 11 seconds later. Source bearing originates from the surface of NOVA-7 itself.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'log_spacecraft_assessment',
    category: 'research_log',
    title: 'Spacecraft Damage Assessment',
    subtitle: 'Hull, Power Core & Life Support Telemetry',
    timestampLabel: 'Surface Day 01',
    body: 'Visual and telemetry inspection of the downed spacecraft confirms three critical faults: outer hull plating ruptured along the port bulkhead, main power core discharged, and cabin life-support scrubbers offline. Full orbital launch remains impossible until all three subsystems and long-range navigation are restored.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'log_unidentified_carrier',
    category: 'research_log',
    title: 'Transmission Intercept: 142.8 MHz',
    subtitle: 'Faint Surface Carrier Pulse · Bearing 014° N',
    timestampLabel: 'Chapter 1 Debrief',
    body: 'With surface power telemetry calibrated, ORI isolated a weak repeating beacon echoing across the frozen northern ridge. Its modulation predates our arrival—suggesting our crew may not be the first mission to touch down on NOVA-7. Further investigation awaits in Chapter 2: The Silent Outpost.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_nova7_basin',
    category: 'discovery',
    title: 'NOVA-7 Equatorial Basin',
    subtitle: 'Fictional Icy Moon · Saturn Orbital Sector',
    timestampLabel: 'Surface Survey',
    body: 'A cold, airless moon locked beneath Saturn’s sweeping ring plane. Thin cryogenic dust overlays fractured dark basalt shelves. Unassisted survival outside pressurized habitats is limited strictly by EVA suit oxygen capacity.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_basalt_regolith',
    category: 'discovery',
    title: 'Cryovolcanic Basalt & Regolith',
    subtitle: 'Surface Mineral Composition',
    timestampLabel: 'Geological Sample',
    body: 'Dense silicate basalt veins beneath loose lunar regolith provide reliable raw aggregate for smelting structural Alloy Plates and anchoring modular outpost foundations.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_aether_crystal',
    category: 'discovery',
    title: 'Resonant Aether Crystals',
    subtitle: 'Anomalous Luminescent Mineral',
    timestampLabel: 'Spectrometer Analysis',
    body: 'Pale cyan crystalline outcrops embedded in dark basalt. Beyond their high energy-storage density for Power Cells and filters, ORI notes a faint electromagnetic harmonic matching fragments of the orbital interference signal.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_crash_site_vessel',
    category: 'discovery',
    title: 'Downed Research Spacecraft',
    subtitle: 'Crash Site Landmark · Northeast Sector',
    timestampLabel: 'Field Reconnaissance',
    body: 'The primary orbital module skidded across the landing plateau northeast of the pod. Its structural frame survived intact enough to serve as a future pressurized refuge once Hull Integrity, Power Core, and Life Support are repaired.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_emergency_shelter',
    category: 'discovery',
    title: 'NOVA-7 Surface Outpost',
    subtitle: 'Modular Shelter Anchor',
    timestampLabel: 'Outpost Construction',
    body: 'First modular base structure anchored onto NOVA-7 terrain. Expanding the outpost with Storage Containers, Solar Generators, and Habitat Modules creates a permanent foothold beyond the Landing Pod.',
    chapterId: 'ch1_alone_on_nova7',
  },
  {
    id: 'disc_silent_outpost',
    category: 'discovery',
    title: 'Outpost-04 // Silent Research Station',
    subtitle: 'Abandoned Helios-Four Facility · Northern Ridge',
    timestampLabel: 'Chapter 2 Discovery',
    body: 'A prefabricated deep-space research station erected on the northern ridge of NOVA-7 years prior to the Aethelgard-IV crash. Its exterior emergency strobes still pulse weakly in the arctic dust, while Sector B remains welded shut from the outside.',
    chapterId: 'ch2_silent_outpost',
  },
  {
    id: 'log_ch2_expedition_record',
    category: 'research_log',
    title: 'LOG 01 — EXPEDITION RECORD',
    subtitle: 'Dr. Elena Vance · Helios-Four Survey Team',
    timestampLabel: 'Cycle 014 · 08:42 UTC',
    body: 'Survey team Helios-Four completed modular deployment of Outpost-04 at northern basin coordinates. Core drilling confirmed thick cryogenic basalt layered over an unusually dense ice shelf. Initial atmospheric and orbital telemetry remained nominal, though Saturn’s magnetosphere periodically disrupts our high-gain uplink. Seven personnel on site; supply shuttle scheduled in ninety days.',
    chapterId: 'ch2_silent_outpost',
  },
  {
    id: 'log_ch2_signal_anomaly',
    category: 'research_log',
    title: 'LOG 02 — SIGNAL ANOMALY',
    subtitle: 'Marcus Chen · Communications Engineer',
    timestampLabel: 'Cycle 051 · 22:19 UTC',
    body: 'At first we assumed the 142.8 MHz narrowband pulse was bounced orbital traffic from a lost relay buoy. Triangulation proved us wrong. The carrier originates below the northern ice shelf—nearly two kilometres beneath the bedrock crust. Its harmonic modulation shifts whenever our surface array transmits. Dr. Vance ordered a deep acoustic scan before notifying Earth Command.',
    chapterId: 'ch2_silent_outpost',
  },
  {
    id: 'log_ch2_final_entry',
    category: 'research_log',
    title: 'LOG 03 — FINAL ENTRY',
    subtitle: 'Dr. Elena Vance · Emergency Archive',
    timestampLabel: 'Cycle 063 · 03:07 UTC',
    body: 'Primary reactor bus failed forty minutes after the sub-glacial cavity scan reached resonance depth. Something in the ice answered on our exact emergency frequency—repeating our own distress call back to us. We sealed Sector B and cut exterior array power to stop the relay from broadcasting into orbit. If anyone intercepts our beacon and comes looking for us: repair the array only to call home, and whatever you hear below the ice—',
    chapterId: 'ch2_silent_outpost',
  },
  {
    id: 'log_ch2_unknown_transmission',
    category: 'research_log',
    title: 'Intercepted Echo: "...do not follow the signal..."',
    subtitle: 'Outpost-04 External Array Telemetry',
    timestampLabel: 'Chapter 2 Finale',
    body: 'Seconds after the repaired Communication Array transmitted an emergency Mayday burst on 142.8 MHz, an unlogged voice cut across the static: "...do not follow the signal..." ORI verified that the voice did not originate from the automated orbital beacon. Its phase echo points beneath the northern ice shelf—setting the stage for Chapter 3: Beneath the Ice.',
    chapterId: 'ch2_silent_outpost',
  },
  {
    id: 'disc_subglacial_shaft',
    category: 'discovery',
    title: 'Sector-B Drill Vestibule',
    subtitle: 'Helios-Four Sealed Shaft · Outpost-04',
    timestampLabel: 'Chapter 3 · Descent',
    body: 'Using the recovered Research Data Core, Sector-B’s welded bulkhead retracted to expose an industrial core-drilling hoist descending 25 metres straight into NOVA-7’s cryogenic crust.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'disc_descent_report',
    category: 'discovery',
    title: 'Sub-Glacial Drill Gallery (-18m)',
    subtitle: 'Fractured Ice Shelf · East Catwalk',
    timestampLabel: 'Sub-Glacial Survey',
    body: 'At eighteen metres below datum, Helios-Four carved a tunnel across crystalline ice fissures emitting acoustic stress tremors. A bolted steel catwalk along the east bulkhead bypasses the fractured gallery floor.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'log_ch3_discovery',
    category: 'research_log',
    title: 'SUB-LOG 01 — The Discovery',
    subtitle: 'Dr. Elena Vance · Cryogenic Storage Bay',
    timestampLabel: 'Cycle 054 · 11:18 UTC',
    body: 'Drill head Three broke through dense cryogenic basalt into a naturally vaulted sub-glacial chamber at minus eighteen metres. The ice walls here are neither fractured by impacts nor formed by freezing meltwater—they are lattice-structured and faintly piezoluminescent. Ice core samples emit an electrostatic charge whenever exposed to 142.8 MHz RF sweeps.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'log_ch3_experiment',
    category: 'research_log',
    title: 'SUB-LOG 02 — The Experiment',
    subtitle: 'Marcus Chen · Geological Analysis Lab',
    timestampLabel: 'Cycle 059 · 19:45 UTC',
    body: 'Instead of merely listening to the 142.8 MHz carrier, Command instructed us to bridge an orbital astrogation module into the deep harmonic receiver. When we locked phase across the ice lattice, telemetry briefly displayed orbital vector trajectories matching an approaching transport ship—years before any rescue ship was scheduled. Then every cryo-clamp on the lower floor ruptured.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'log_ch3_evacuation',
    category: 'research_log',
    title: 'SUB-LOG 03 — The Evacuation',
    subtitle: 'Dr. Elena Vance · Restricted Observation',
    timestampLabel: 'Cycle 063 · 02:51 UTC',
    body: 'We cut the main lab bus, locked the orbital Navigation Component inside this chamber, and sealed the lower archive vault behind Sector-C bulkheads. Something inside the deep ice isn’t just reflecting radio waves—it is predicting trajectories and echoing voices back through our hardware. Seal Sector B on the way up. Leave the Navigation Core buried.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'log_ch3_deep_signal_echo',
    category: 'research_log',
    title: 'Harmonic Analysis: "...you came back..."',
    subtitle: 'Deep Ice Monitoring Chamber · 142.8 MHz',
    timestampLabel: 'Chapter 3 · Signal Origin',
    body: 'Repairing the Deep-Ice Signal Receiver isolated a phase-coherent resonance inside the crystalline wall. Spectral decoding overlaid human speech ("...you came back...") directly across Aethelgard-IV’s orbital approach telemetry—confirming the sub-glacial anomaly interfered with our navigation core before impact.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'disc_navigation_core_recovered',
    category: 'discovery',
    title: 'Lost Navigation Core Secured',
    subtitle: 'Astrogation Core · NOVA-7 Surface Debrief',
    timestampLabel: 'Chapter 3 Finale',
    body: 'Inside the Navigation Archive Vault, pairing the Navigation Component with the energized astrogation pedestal released the Lost Navigation Core. Carrying this guidance hardware back to NOVA-7’s surface marks the first viable bridge toward rebuilding Aethelgard-IV in Chapter 4.',
    chapterId: 'ch3_beneath_the_ice',
  },
  {
    id: 'log_ch4_nav_trajectory',
    category: 'research_log',
    title: 'Astrogation Solution: Corridor 04-A',
    subtitle: 'Aethelgard-IV Navigation Core Decode',
    timestampLabel: 'Chapter 4 · Orbital Plot',
    body: 'Non-destructive optical readout of the sub-glacial Lost Navigation Core reconstructed Earth-return delta-v margins through Saturn Escape Corridor 04-A. The core remains undamaged in cargo reserve alongside flight avionics.',
    chapterId: 'ch4_last_hope',
  },
  {
    id: 'log_ch4_propulsion_report',
    category: 'research_log',
    title: 'Propulsion Static Firing Report',
    subtitle: 'Main Engine Nacelles · Low-Thrust Verification',
    timestampLabel: 'Chapter 4 · Engineering',
    body: 'After seating the replacement Propulsion Thruster Assembly and alloy manifold collars, dual-nacelle chamber pressure stabilized within 0.4% of orbital baseline during a 2.6-second static test burn.',
    chapterId: 'ch4_last_hope',
  },
  {
    id: 'log_ch4_final_automated_signal',
    category: 'research_log',
    title: 'Final Automated Signal (142.8 MHz Echo)',
    subtitle: 'Outpost-04 Orbital Handshake Telemetry',
    timestampLabel: 'Chapter 4 · Uplink Sync',
    body: 'Broadcasting Saturn Escape Corridor 04-A through Outpost-04’s repaired dish confirmed an open return launch window. Yet buried beneath the automated relay checksum was a faint 142.8 MHz phase echo—mirroring NOVA-7’s deep-ice signal. Its ultimate origin remains unresolved for Chapter 5.',
    chapterId: 'ch4_last_hope',
  },
  {
    id: 'disc_ch4_departure_readiness',
    category: 'discovery',
    title: 'Aethelgard-IV Launch Hold Cleared',
    subtitle: '8/8 Systems Verified · NOVA-7 Launch Basin',
    timestampLabel: 'Chapter 4 Finale',
    body: 'Every core hull, power, life-support, navigation, propulsion, cryogenic propellant, and long-range comms system is synchronized at 100%. The Launch Control Module holds main engines at pre-ignition standby for The Long Way Home.',
    chapterId: 'ch4_last_hope',
  },
  {
    id: 'disc_ch5_orbital_ascent',
    category: 'discovery',
    title: 'Ascent Through Corridor 04-A',
    subtitle: 'NOVA-7 Liftoff & Saturn Ring Plane Departure',
    timestampLabel: 'Chapter 5 · Departure',
    body: 'Main nacelles ignited at full thrust, lifting Aethelgard-IV out of the NOVA-7 glacial basin and through Saturn Escape Corridor 04-A during the harmonic trough. Through the forward viewport, Saturn’s sunlit ring plane recedes astern.',
    chapterId: 'ch5_long_way_home',
  },
  {
    id: 'log_ch5_deep_space_cruise',
    category: 'research_log',
    title: 'Deep-Space Shipboard Verification',
    subtitle: 'Aethelgard-IV Command Deck · Transit Log',
    timestampLabel: 'Chapter 5 · Deep Space',
    body: 'Cabin pressure holds steady at 101.3 kPa with closed-loop O₂ scrubbers at 99.6% efficiency. Primary-secondary coolant loops equalized and aft thruster gimbal trim calibrated within 0.02 degrees of heliocentric transfer baseline.',
    chapterId: 'ch5_long_way_home',
  },
  {
    id: 'log_ch5_signal_truth_resolved',
    category: 'research_log',
    title: 'Final Resolution: The 142.8 MHz Helios-Four Beacon',
    subtitle: 'Sub-Glacial Piezo-Acoustic Mirror Deconstruction',
    timestampLabel: 'Chapter 5 · The Signal',
    body: 'Cross-referencing the 142.8 MHz carrier embedded inside the Navigation Core against Outpost-04 and sub-glacial logs resolved the mystery of NOVA-7. The sub-glacial piezoluminescent ice fault acted as a natural phase-conjugate acoustic mirror: it absorbed Helios-Four’s automated 142.8 MHz distress beacon, amplified it via Saturnian tidal stress, and reflected a focused electromagnetic shear wave into low orbit—downing approaching vessels. Before evacuating, Dr. Elena Vance encoded an automated quarantine warning ("...do not follow the signal...") and an orbital trajectory logger ("...you came back...") into the core to warn future ships away.',
    chapterId: 'ch5_long_way_home',
  },
  {
    id: 'log_ch5_course_correction',
    category: 'research_log',
    title: 'Astrogation Purge: Harmonic Recall Offset',
    subtitle: 'Heliocentric Earth Transfer Corridor Restored',
    timestampLabel: 'Chapter 5 · The Last Obstacle',
    body: 'Helios-Four’s Navigation Core retained a hardwired station-keeping recall loop tuned to 142.8 MHz that biased Aethelgard-IV’s guidance bus back toward Saturn relay orbit. Isolating and purging the harmonic offset decoupled the legacy recall vector and restored a direct trajectory toward Earth.',
    chapterId: 'ch5_long_way_home',
  },
  {
    id: 'disc_ch5_welcome_home',
    category: 'discovery',
    title: 'Earth Orbital Arrival — The Long Way Home',
    subtitle: 'Deep-Space Network Handshake & Planetary Approach',
    timestampLabel: 'Campaign Finale',
    body: 'High-gain 8.4 GHz telemetry locked with Earth Orbital Command, transmitting the complete Helios-Four scientific archive and NOVA-7 hazard beacons. Blue oceans and white cloud bands fill the forward canopy as Aethelgard-IV enters Earth orbital approach corridor 09-Alpha. Mission Complete.',
    chapterId: 'ch5_long_way_home',
  },
];

export const JOURNAL_BY_ID: Readonly<Record<string, JournalEntryDefinition>> =
  JOURNAL_ENTRIES.reduce(
    (acc, entry) => {
      acc[entry.id] = entry;
      return acc;
    },
    {} as Record<string, JournalEntryDefinition>
  );

export function createDefaultStoryState(
  options: { cinematicCompleted?: boolean } = {}
): SerializedStoryState {
  const cinematicCompleted = options.cinematicCompleted ?? false;
  return {
    campaignId: CAMPAIGN_ID,
    currentChapterId: 'ch1_alone_on_nova7',
    currentMissionId: 'ch1_m1_diagnostics',
    completedMissionIds: [],
    chapterCompletedIds: [],
    objectiveProgress: {},
    tutorialCompletedIds: [],
    tutorialDismissedIds: [],
    unlockedJournalIds: ['log_mission_manifest'],
    discoveredLocations: [],
    cinematicCompleted,
    chapterIntroSeenIds: [],
    oriTriggeredIds: [],
    metrics: {
      distanceMoved: 0,
      cameraRotated: false,
      suitDiagnosticCompleted: false,
      objectInspected: false,
      inventoryOpened: false,
      oxygenUnderstood: false,
      onboardingSkipped: false,
      blocksMined: 0,
      basaltCollected: 0,
      crystalsCollected: 0,
      itemsCrafted: 0,
      blocksPlaced: 0,
      baseStructuresBuilt: 0,
      leftSafeZone: false,
      returnedToSafeZone: false,
      spacecraftInspected: false,
      shipSystemsRepaired: 0,
      ch2SignalReceived: false,
      planetaryMapOpened: false,
      outpostDiscovered: false,
      outpostEntered: false,
      powerPanelInspected: false,
      auxiliaryPowerRestored: false,
      researchLogsRecovered: 0,
      commsArrayInspected: false,
      commsArrayRepaired: false,
      commsArrayActivated: false,
      sectorBUnlocked: false,
      drillGalleryEntered: false,
      complexAccessActivated: false,
      labPowerRestored: false,
      undergroundLogsArchived: 0,
      navComponentRecovered: false,
      deepChamberEntered: false,
      signalReceiverRepaired: false,
      deepFrequencyAnalyzed: false,
      archivePowerRestored: false,
      lostNavCoreRecovered: false,
      surfaceDebriefCompleted: false,
      flightDiagnosticsRun: false,
      navArchiveDecoded: false,
      propulsionRepaired: false,
      propulsionTested: false,
      baseFuelPowerVerified: false,
      fuelCellsLoaded: 0,
      orbitalCommsSynced: false,
      launchControlInstalled: false,
      preLaunchChecklistVerified: false,
      finaleSequenceCompleted: false,
      ch5DepartureConfirmed: false,
      ch5LaunchSequenceCompleted: false,
      ch5ShipStatusInspected: false,
      ch5LifeSupportMonitored: false,
      ch5NavSystemsChecked: false,
      ch5EngineeringMaintenanceDone: false,
      ch5ObservationWindowVisited: false,
      ch5AnomalousSignalDetected: false,
      ch5CommsConsoleInspected: false,
      ch5ArchivedLogsCompared: false,
      ch5SignalSourceIsolated: false,
      ch5NavigationConflictActive: false,
      ch5NavigationConflictDiagnosed: false,
      ch5CourseCorrectionCompleted: false,
      ch5EarthApproachConfirmed: false,
      ch5FinalDiagnosticsCompleted: false,
      ch5EarthCommsEstablished: false,
      ch5EarthArrivalCompleted: false,
      ch5CampaignCompleted: false,
    },
  };
}
