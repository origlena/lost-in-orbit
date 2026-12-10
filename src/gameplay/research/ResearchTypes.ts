/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ResearchEntry {
  id: string;
  category: 'MINERAL' | 'MACHINERY' | 'LOCATION' | 'RECORD' | 'SIGNAL' | 'CREATURE';
  title: string;
  description: string;
  discovered: boolean;
  discoveredAt?: number;
  properties?: Record<string, string | number>;
}

export interface SerializedResearchState {
  scannedTargetIds: string[];
  databaseEntries: Record<string, boolean>;
}

export const INITIAL_RESEARCH_ENTRIES: Omit<ResearchEntry, 'discovered' | 'discoveredAt'>[] = [
  {
    id: 'res_iron_ore',
    category: 'MINERAL',
    title: 'Aetheric Iron Deposit',
    description: 'Densely compressed ferrous mineral native to NOVA-7 crust. Used for structural framing and heavy plating.',
    properties: { Hardness: '3.2', Purity: '84%' },
  },
  {
    id: 'res_crystal',
    category: 'MINERAL',
    title: 'Aether Crystal Lattice',
    description: 'Energy-conductive crystalline formations emitting low-frequency harmonic resonance.',
    properties: { Resonance: '142.8 MHz', Stability: 'Moderate' },
  },
  {
    id: 'res_landing_pod',
    category: 'MACHINERY',
    title: 'Awakening & Life-Support Pod',
    description: 'Standard emergency descent vessel equipped with cryogenic recovery and basic diagnostic telemetry.',
    properties: { Status: 'Operational', Power: 'Auxiliary' },
  },
  {
    id: 'res_outpost_comms',
    category: 'MACHINERY',
    title: 'Outpost-04 Comms Array',
    description: 'Long-range phased-array transmitter capable of sub-space signal broadcasting.',
    properties: { Frequency: '142.8 MHz', Status: 'Repaired' },
  },
  {
    id: 'res_helios_log',
    category: 'RECORD',
    title: 'Helios-Four Expedition Log',
    description: 'Recovered data fragments detailing the 2142 research mission and the anomalous sub-glacial anomaly.',
    properties: { Origin: 'Helios-Four', Author: 'Dr. Evelyn Vance' },
  },
  {
    id: 'res_signal_142',
    category: 'SIGNAL',
    title: '142.8 MHz Harmonic Transmission',
    description: 'Unidentified repeating signal originating from beneath the NOVA-7 ice shelf.',
    properties: { Frequency: '142.8 MHz', Classification: 'Artificial / Encrypted' },
  },
  {
    id: 'res_glimmer',
    category: 'CREATURE',
    title: 'Bio-Crystalline Glimmer',
    description: 'A delicate floating organism composed of energized crystal facets. Harmless, pulsing in harmony with planetary resonance.',
    properties: { Species: 'Pyrolucis crystallina', Threat: 'Harmless', Habitat: 'Crystal Fields' },
  },
  {
    id: 'res_frost_crawler',
    category: 'CREATURE',
    title: 'Permafrost Crawler',
    description: 'Armored multi-legged scavenger of the open frozen plains. Displays rattling dorsal spines when its warning perimeter is breached.',
    properties: { Species: 'Cryoscutum serratus', Threat: 'Defensive', Habitat: 'Equatorial Basin' },
  },
  {
    id: 'res_echo_stalker',
    category: 'CREATURE',
    title: 'Subglacial Echo Stalker',
    description: 'Blind cavern predator guided by resonant acoustic crests. Drawn to footsteps and mining vibrations, startled by intense lights.',
    properties: { Species: 'Nyctoacoustes velox', Threat: 'Territorial', Habitat: 'Frozen Caves' },
  },
  {
    id: 'res_crystal_guardian',
    category: 'CREATURE',
    title: 'Monolithic Crystal Guardian',
    description: 'Colossal lithotrophic organism that mimics geological mineral formations until disturbed by mining tremors.',
    properties: { Species: 'Litholithus custos', Threat: 'Defensive', Habitat: 'Crystal Fields / Vault' },
  },
  {
    id: 'res_aether_drifter',
    category: 'CREATURE',
    title: 'Atmospheric Aether Drifter',
    description: 'Buoyant jellyfish-like organism floating gracefully on thermal wind currents, emitting melodic chimes.',
    properties: { Species: 'Aetheromedusa borealis', Threat: 'Neutral', Habitat: 'Basin / High Cliffs' },
  },
  {
    id: 'res_burrower',
    category: 'CREATURE',
    title: 'Permafrost Burrower',
    description: 'Skittish sub-surface organism with diamond-hard digging claws. Burrows into frozen ground when approached.',
    properties: { Species: 'Talpamorpha glacialis', Threat: 'Harmless', Habitat: 'Equatorial Basin' },
  },
  {
    id: 'res_sky_ray',
    category: 'CREATURE',
    title: 'High-Altitude Sky Ray',
    description: 'Aerodynamic bio-glider with broad manta-like wing surfaces soaring across mountain updrafts and valleys.',
    properties: { Species: 'Voliptera titanis', Threat: 'Neutral', Habitat: 'High Cliffs / Sky' },
  },
  {
    id: 'res_the_ancient',
    category: 'CREATURE',
    title: 'The Subglacial Ancient',
    description: 'A colossal, mythic leviathan dormant within the subglacial abyss for millennia. A living testament to NOVA-7 history.',
    properties: { Species: 'Aethelgardia primus', Threat: 'Legendary', Habitat: 'Subglacial Abyss' },
  },
];

export function createDefaultResearchState(): SerializedResearchState {
  return {
    scannedTargetIds: ['res_landing_pod'],
    databaseEntries: {
      res_landing_pod: true,
      res_iron_ore: true,
    },
  };
}
