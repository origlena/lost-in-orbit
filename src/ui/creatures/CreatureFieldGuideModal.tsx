/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ALL_SPECIES_IDS,
  CREATURE_REGISTRY,
} from '../../gameplay/creatures/CreatureRegistry';
import {
  CreatureDefinition,
  SerializedCreatureState,
  SpeciesId,
  ThreatLevel,
} from '../../gameplay/creatures/CreatureTypes';
import {
  CheckCircle2,
  Circle,
  Compass,
  Eye,
  Scan,
  Shield,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';

export interface CreatureFieldGuideModalProps {
  creatureState: SerializedCreatureState;
  onClose: () => void;
}

export const CreatureFieldGuideModal: React.FC<CreatureFieldGuideModalProps> = ({
  creatureState,
  onClose,
}) => {
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<SpeciesId>(
    creatureState.discoveredSpecies[0] || SpeciesId.GLIMMER
  );

  const selectedDef = CREATURE_REGISTRY[selectedSpeciesId];
  const selectedProgress = creatureState.researchProgress[selectedSpeciesId];
  const isSighted = selectedProgress?.sighted ?? false;
  const isScanned = selectedProgress?.scanned ?? false;
  const isObserved = selectedProgress?.observed ?? false;

  const totalDiscovered = creatureState.discoveredSpecies.length;
  const totalFullyResearched = ALL_SPECIES_IDS.filter(
    (id) =>
      creatureState.researchProgress[id]?.sighted &&
      creatureState.researchProgress[id]?.scanned &&
      creatureState.researchProgress[id]?.observed
  ).length;

  const getThreatBadge = (threat: ThreatLevel) => {
    switch (threat) {
      case ThreatLevel.HARMLESS:
        return (
          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono tracking-wider uppercase bg-emerald-950/80 border border-emerald-500/40 text-emerald-400">
            Harmless
          </span>
        );
      case ThreatLevel.DEFENSIVE:
        return (
          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono tracking-wider uppercase bg-amber-950/80 border border-amber-500/40 text-amber-400">
            Defensive
          </span>
        );
      case ThreatLevel.TERRITORIAL:
        return (
          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono tracking-wider uppercase bg-rose-950/80 border border-rose-500/40 text-rose-400">
            Territorial
          </span>
        );
      case ThreatLevel.NEUTRAL:
        return (
          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono tracking-wider uppercase bg-sky-950/80 border border-sky-500/40 text-sky-400">
            Neutral
          </span>
        );
      case ThreatLevel.LEGENDARY:
        return (
          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono tracking-wider uppercase bg-purple-950/80 border border-purple-500/40 text-purple-300">
            Legendary
          </span>
        );
    }
  };

  const renderCreatureWireframe = (speciesId: SpeciesId, color: string) => {
    switch (speciesId) {
      case SpeciesId.GLIMMER:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <polygon points="50,15 80,50 50,85 20,50" fill="none" strokeWidth="2" strokeDasharray="3 2" />
            <polygon points="50,25 70,50 50,75 30,50" fill="none" strokeWidth="1.5" />
            <circle cx="50" cy="50" r="8" fill={color} fillOpacity="0.3" />
            <circle cx="20" cy="20" r="3" fill={color} />
            <circle cx="80" cy="20" r="3" fill={color} />
            <circle cx="80" cy="80" r="3" fill={color} />
            <circle cx="20" cy="80" r="3" fill={color} />
          </svg>
        );
      case SpeciesId.FROST_CRAWLER:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <rect x="25" y="35" width="50" height="30" rx="6" fill="none" strokeWidth="2" />
            <line x1="25" y1="40" x2="8" y2="30" strokeWidth="2" />
            <line x1="25" y1="50" x2="6" y2="50" strokeWidth="2" />
            <line x1="25" y1="60" x2="8" y2="70" strokeWidth="2" />
            <line x1="75" y1="40" x2="92" y2="30" strokeWidth="2" />
            <line x1="75" y1="50" x2="94" y2="50" strokeWidth="2" />
            <line x1="75" y1="60" x2="92" y2="70" strokeWidth="2" />
            <polygon points="40,35 50,20 60,35" fill="none" strokeWidth="2" />
          </svg>
        );
      case SpeciesId.ECHO_STALKER:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <ellipse cx="50" cy="55" rx="18" ry="28" fill="none" strokeWidth="2" />
            <circle cx="50" cy="30" r="10" fill="none" strokeWidth="2" />
            <path d="M 38 25 Q 50 10 62 25" fill="none" strokeWidth="2" />
            <path d="M 32 20 Q 50 2 68 20" fill="none" strokeWidth="1.5" strokeDasharray="2 2" />
            <line x1="38" y1="75" x2="28" y2="92" strokeWidth="2" />
            <line x1="62" y1="75" x2="72" y2="92" strokeWidth="2" />
          </svg>
        );
      case SpeciesId.CRYSTAL_GUARDIAN:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <polygon points="50,45 80,60 70,88 30,88 20,60" fill="none" strokeWidth="2" />
            <polygon points="50,15 62,45 38,45" fill="none" strokeWidth="2" />
            <polygon points="32,25 44,45 20,45" fill="none" strokeWidth="1.5" />
            <polygon points="68,25 80,45 56,45" fill="none" strokeWidth="1.5" />
          </svg>
        );
      case SpeciesId.AETHER_DRIFTER:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <path d="M 20 50 Q 50 15 80 50 Z" fill="none" strokeWidth="2" />
            <path d="M 32 50 Q 30 75 35 92" fill="none" strokeWidth="1.5" />
            <path d="M 44 50 Q 48 70 42 90" fill="none" strokeWidth="1.5" />
            <path d="M 56 50 Q 52 70 58 90" fill="none" strokeWidth="1.5" />
            <path d="M 68 50 Q 70 75 65 92" fill="none" strokeWidth="1.5" />
          </svg>
        );
      case SpeciesId.BURROWER:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <ellipse cx="50" cy="50" rx="28" ry="18" fill="none" strokeWidth="2" />
            <path d="M 78 45 L 92 40 L 88 55 Z" fill="none" strokeWidth="2" />
            <path d="M 78 55 L 92 60 L 88 45 Z" fill="none" strokeWidth="2" />
            <line x1="22" y1="50" x2="8" y2="50" strokeWidth="2" />
            <line x1="38" y1="33" x2="38" y2="67" strokeWidth="1.5" strokeDasharray="2 2" />
            <line x1="50" y1="32" x2="50" y2="68" strokeWidth="1.5" strokeDasharray="2 2" />
            <line x1="62" y1="33" x2="62" y2="67" strokeWidth="1.5" strokeDasharray="2 2" />
          </svg>
        );
      case SpeciesId.SKY_RAY:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <polygon points="50,25 94,55 50,75 6,55" fill="none" strokeWidth="2" />
            <line x1="50" y1="25" x2="50" y2="92" strokeWidth="2" />
            <circle cx="50" cy="92" r="3" fill={color} />
          </svg>
        );
      case SpeciesId.THE_ANCIENT:
        return (
          <svg viewBox="0 0 100 100" className="w-24 h-24 stroke-current" style={{ color }}>
            <path d="M 12 50 Q 30 30 50 32 T 88 50 Q 70 70 50 68 T 12 50" fill="none" strokeWidth="2" />
            <polygon points="35,32 40,16 45,32" fill="none" strokeWidth="1.5" />
            <polygon points="52,32 58,12 64,32" fill="none" strokeWidth="1.5" />
            <polygon points="70,36 74,22 78,38" fill="none" strokeWidth="1.5" />
            <path d="M 30 55 Q 15 72 38 78 Z" fill="none" strokeWidth="1.5" />
            <path d="M 70 55 Q 85 72 62 78 Z" fill="none" strokeWidth="1.5" />
          </svg>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="field-guide-title"
      data-testid="creature-field-guide-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 select-none"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-950 border border-slate-700/80 rounded-sm shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-700/80">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-sky-400" aria-hidden="true" />
            <div>
              <h2
                id="field-guide-title"
                className="font-display text-sm sm:text-base font-bold tracking-[0.08em] uppercase text-white flex items-center gap-2"
              >
                NOVA-7 Ecosystem Field Guide
                <span className="font-mono text-xs px-2 py-0.5 rounded-[2px] bg-sky-950 border border-sky-500/40 text-sky-300">
                  {totalDiscovered}/8 Discovered
                </span>
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Authoritative xenobiological survey · {totalFullyResearched}/8 Fully Researched
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Field Guide"
            className="p-1.5 rounded-sm hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-[420px]">
          {/* Left Species Navigation List */}
          <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900/40 overflow-y-auto p-2 flex md:flex-col gap-1.5 shrink-0">
            {ALL_SPECIES_IDS.map((id) => {
              const def = CREATURE_REGISTRY[id];
              const prog = creatureState.researchProgress[id];
              const discovered = prog?.sighted ?? false;
              const scanned = prog?.scanned ?? false;
              const observed = prog?.observed ?? false;
              const isSelected = id === selectedSpeciesId;

              return (
                <button
                  key={id}
                  onClick={() => setSelectedSpeciesId(id)}
                  className={`w-full text-left px-3 py-2.5 rounded-sm flex items-center justify-between gap-2 border transition-colors ${
                    isSelected
                      ? 'bg-sky-950/70 border-sky-500/60 text-white'
                      : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-xs font-semibold uppercase tracking-wider truncate">
                      {discovered ? def.commonName : 'Unknown Organism'}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 truncate">
                      {discovered ? def.scientificName : 'Undiscovered'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {observed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-label="Fully Observed" />
                    ) : scanned ? (
                      <Scan className="w-3.5 h-3.5 text-sky-400" aria-label="Scanned" />
                    ) : discovered ? (
                      <Eye className="w-3.5 h-3.5 text-amber-400" aria-label="Sighted" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-600" aria-label="Locked" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Species Detailed Dossier */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-5 bg-slate-950/80">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-lg sm:text-xl font-bold uppercase text-white tracking-wide">
                    {isSighted ? selectedDef.commonName : 'Unidentified Xenobiotic Organism'}
                  </h3>
                  {isSighted && getThreatBadge(selectedDef.threat)}
                </div>
                <p className="font-mono text-xs text-sky-300/80 italic pt-0.5">
                  {isSighted ? selectedDef.scientificName : 'Catalog Designation: Awaiting Proximity Telemetry'}
                </p>
              </div>

              {/* Research progression checkmarks */}
              <div className="flex items-center gap-2 font-mono text-[11px] bg-slate-900 px-3 py-1.5 rounded-sm border border-slate-800">
                <span className={`flex items-center gap-1 ${isSighted ? 'text-emerald-400' : 'text-slate-500'}`}>
                  <Eye className="w-3.5 h-3.5" /> Sighted
                </span>
                <span className="text-slate-600">·</span>
                <span className={`flex items-center gap-1 ${isScanned ? 'text-sky-400' : 'text-slate-500'}`}>
                  <Scan className="w-3.5 h-3.5" /> Scanned
                </span>
                <span className="text-slate-600">·</span>
                <span className={`flex items-center gap-1 ${isObserved ? 'text-amber-400' : 'text-slate-500'}`}>
                  <Shield className="w-3.5 h-3.5" /> Observed
                </span>
              </div>
            </div>

            {/* Wireframe hologram & Quick Specs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1 bg-slate-900/60 border border-slate-800 rounded-sm p-4 flex flex-col items-center justify-center relative overflow-hidden">
                <div className="absolute inset-0 bg-radial-gradient from-sky-900/20 to-transparent pointer-events-none" />
                {renderCreatureWireframe(selectedSpeciesId, selectedDef.bioluminescenceColor)}
                <span className="font-mono text-[10px] text-slate-400 uppercase tracking-widest mt-2">
                  Holographic Silhouette
                </span>
              </div>

              <div className="sm:col-span-2 bg-slate-900/60 border border-slate-800 rounded-sm p-4 flex flex-col justify-between gap-2.5">
                <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Habitat Range</span>
                    <span className="text-slate-200 font-semibold">{selectedDef.habitat.replace('_', ' ')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Locomotion</span>
                    <span className="text-slate-200 font-semibold">{selectedDef.locomotion}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Nutritional Regimen</span>
                    <span className="text-slate-200">{isScanned ? selectedDef.diet : 'Pending Scanner Analysis'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Base Speed / Radius</span>
                    <span className="text-slate-200">
                      {isScanned ? `${selectedDef.baseSpeed} m/s · r: ${selectedDef.boundingRadius}m` : 'Encrypted Telemetry'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 font-mono text-[11px] text-sky-300/90 flex items-center gap-2">
                  <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Preferred Depth: {selectedDef.preferredDepth.toUpperCase()}</span>
                </div>
              </div>
            </div>

            {/* Scientific Description & Behavioral Field Notes */}
            <div className="flex flex-col gap-3">
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-sm p-3.5">
                <h4 className="font-mono text-xs uppercase tracking-wider text-sky-400 mb-1">
                  Morphological Overview
                </h4>
                <p className="font-mono text-xs text-slate-300 leading-relaxed">
                  {isSighted
                    ? selectedDef.description
                    : 'No optical survey on record. Explore the organism’s preferred habitat layer to record initial visual telemetry.'}
                </p>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 rounded-sm p-3.5">
                <h4 className="font-mono text-xs uppercase tracking-wider text-amber-400 mb-1 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" /> Behavioral Profile & Interaction Guidelines
                </h4>
                <p className="font-mono text-xs text-slate-300 leading-relaxed">
                  {isScanned
                    ? selectedDef.behaviorNotes
                    : 'Target organism with Research Scanner [X] within 8 meters to analyze neural response thresholds and defensive reflexes.'}
                </p>
              </div>

              {isObserved && (
                <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-sm p-3 text-emerald-300 font-mono text-xs flex items-center justify-between">
                  <span>Expedition Note: Defensive or unique reflex observed {selectedProgress.observationCount} times.</span>
                  <span className="text-emerald-400 font-bold uppercase tracking-wider">Field Guide Complete</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
          <span>Shortcuts: Press [U] or [ESC] to return to simulation</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-sm font-semibold transition-colors"
          >
            Acknowledge & Close
          </button>
        </div>
      </div>
    </div>
  );
};
