/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { WaypointSystem } from '../../gameplay/navigation/WaypointSystem';
import { ExplorationTracker } from '../../gameplay/navigation/ExplorationTracker';
import { SerializedNavigationState } from '../../gameplay/navigation/NavigationTypes';
import { Vec3 } from '../../engine/types';

interface EnhancedPlanetaryMapProps {
  navState: SerializedNavigationState;
  waypointSystem: WaypointSystem;
  explorationTracker: ExplorationTracker;
  playerPos: Vec3;
  isUnderground: boolean;
  onClose: () => void;
}

export const EnhancedPlanetaryMap: React.FC<EnhancedPlanetaryMapProps> = ({
  navState,
  waypointSystem,
  explorationTracker,
  playerPos,
  isUnderground,
  onClose,
}) => {
  const [mapLayer, setMapLayer] = useState<'surface' | 'underground'>(isUnderground ? 'underground' : 'surface');
  const [newWaypointName, setNewWaypointName] = useState('');
  const [selectedPos, setSelectedPos] = useState<Vec3 | null>(null);
  const [tick, setTick] = useState(0);

  const locations = explorationTracker.getAllLocations();
  const waypoints = waypointSystem.getWaypoints();
  const activeWp = waypointSystem.getActiveWaypoint();

  const handleAddCustomWaypoint = (e: React.FormEvent) => {
    e.preventDefault();
    const pos = selectedPos || playerPos;
    waypointSystem.addCustomWaypoint(newWaypointName || 'Custom Marker', pos, mapLayer);
    setNewWaypointName('');
    setSelectedPos(null);
    setTick((t) => t + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-5xl h-[85vh] bg-slate-950/95 border border-cyan-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden text-cyan-100 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-cyan-500/30">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
            <h2 className="text-lg font-bold tracking-wider uppercase font-['Chakra_Petch'] text-cyan-300">
              Enhanced Planetary Map // NOVA-7 Topographic Radar
            </h2>
          </div>
          <div className="flex items-center space-x-3">
            <div className="flex bg-slate-900 border border-cyan-500/30 rounded p-1 font-['JetBrains_Mono'] text-xs">
              <button
                onClick={() => setMapLayer('surface')}
                className={`px-3 py-1 rounded transition ${
                  mapLayer === 'surface' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-cyan-400 hover:text-cyan-200'
                }`}
              >
                SURFACE
              </button>
              <button
                onClick={() => setMapLayer('underground')}
                className={`px-3 py-1 rounded transition ${
                  mapLayer === 'underground' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-cyan-400 hover:text-cyan-200'
                }`}
              >
                UNDERGROUND
              </button>
            </div>
            <button
              onClick={onClose}
              className="text-cyan-400 hover:text-cyan-200 px-3 py-1.5 rounded bg-cyan-950/50 border border-cyan-500/30 transition text-sm font-['JetBrains_Mono']"
            >
              [CLOSE]
            </button>
          </div>
        </div>

        {/* Main Body Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 overflow-hidden">
          {/* Map Viewport Area */}
          <div className="lg:col-span-2 relative bg-slate-900/40 border-r border-cyan-500/20 flex items-center justify-center overflow-hidden p-6">
            <div className="absolute inset-4 border border-cyan-500/20 rounded-lg bg-slate-950/60 flex items-center justify-center relative overflow-hidden">
              {/* Simulated Topographic Grid & Radar Canvas */}
              <div className="absolute inset-0 bg-[radial-gradient(#06b6d4_1px,transparent_1px)] [background-size:24px_24px] opacity-20" />

              {/* Player Position Marker */}
              <div
                className="absolute w-4 h-4 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.9)] flex items-center justify-center z-20 transition-all duration-300"
                style={{
                  left: `calc(50% + ${playerPos.x * 1.5}px)`,
                  top: `calc(50% + ${playerPos.z * 1.5}px)`,
                }}
                title="Player Position"
              >
                <div className="w-2 h-2 rounded-full bg-slate-950 animate-ping" />
              </div>

              {/* Discovered Locations / Landmarks */}
              {locations.map((loc) => {
                if (!loc.discovered || (mapLayer === 'surface' && loc.layer !== 'surface') || (mapLayer === 'underground' && loc.layer !== 'underground')) {
                  return null;
                }
                const isSelected = selectedPos?.x === loc.position.x && selectedPos?.z === loc.position.z;
                return (
                  <div
                    key={loc.id}
                    onClick={() => setSelectedPos(loc.position)}
                    className={`absolute cursor-pointer transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group z-10`}
                    style={{
                      left: `calc(50% + ${loc.position.x * 1.5}px)`,
                      top: `calc(50% + ${loc.position.z * 1.5}px)`,
                    }}
                  >
                    <div
                      className={`w-3 h-3 rounded-sm border ${
                        isSelected ? 'bg-amber-400 border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.9)]' : 'bg-cyan-500 border-cyan-200'
                      }`}
                    />
                    <span className="text-[10px] font-['JetBrains_Mono'] text-cyan-300 bg-slate-950/80 px-1.5 py-0.5 rounded border border-cyan-500/30 mt-1 whitespace-nowrap opacity-80 group-hover:opacity-100">
                      {loc.name}
                    </span>
                  </div>
                );
              })}

              {/* Waypoints */}
              {waypoints.map((wp) => {
                if ((mapLayer === 'surface' && wp.layer !== 'surface') || (mapLayer === 'underground' && wp.layer !== 'underground')) {
                  return null;
                }
                const isActive = navState.activeWaypointId === wp.id;
                return (
                  <div
                    key={wp.id}
                    onClick={() => waypointSystem.setActiveWaypoint(wp.id)}
                    className={`absolute cursor-pointer transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-30`}
                    style={{
                      left: `calc(50% + ${wp.position.x * 1.5}px)`,
                      top: `calc(50% + ${wp.position.z * 1.5}px)`,
                    }}
                  >
                    <div className={`w-3.5 h-3.5 rotate-45 border ${isActive ? 'bg-cyan-400 border-white shadow-[0_0_12px_rgba(6,182,212,1)]' : 'bg-cyan-950 border-cyan-400'}`} />
                    <span className="text-[10px] font-['JetBrains_Mono'] text-cyan-200 bg-slate-950 px-1 rounded border border-cyan-500/50 mt-1">
                      {wp.name} {isActive ? '[ACTIVE]' : ''}
                    </span>
                  </div>
                );
              })}

              <div className="absolute bottom-3 left-3 text-[11px] font-['JetBrains_Mono'] text-cyan-400/70 bg-slate-950/80 px-3 py-1 rounded border border-cyan-500/20">
                LAYER: {mapLayer.toUpperCase()} // COORDS: X:{Math.round(playerPos.x)} Z:{Math.round(playerPos.z)}
              </div>
            </div>
          </div>

          {/* Sidebar: Waypoints & Locations */}
          <div className="p-6 flex flex-col space-y-6 overflow-y-auto bg-slate-950/80 font-['JetBrains_Mono']">
            <div>
              <h3 className="text-sm font-bold uppercase text-cyan-300 font-['Chakra_Petch'] mb-3">
                Waypoint Management
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {waypoints.map((wp) => {
                  const isActive = navState.activeWaypointId === wp.id;
                  return (
                    <div
                      key={wp.id}
                      className={`p-2.5 rounded border flex items-center justify-between transition ${
                        isActive ? 'bg-cyan-950/50 border-cyan-400 text-cyan-200' : 'bg-slate-900/60 border-cyan-500/20 text-cyan-400'
                      }`}
                    >
                      <div className="truncate">
                        <div className="font-bold text-xs truncate">{wp.name}</div>
                        <div className="text-[10px] text-cyan-500">
                          X:{Math.round(wp.position.x)} Z:{Math.round(wp.position.z)} [{wp.layer}]
                        </div>
                      </div>
                      <div className="flex space-x-1 ml-2">
                        {!isActive && (
                          <button
                            onClick={() => {
                              waypointSystem.setActiveWaypoint(wp.id);
                              setTick((t) => t + 1);
                            }}
                            className="px-2 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 rounded text-[10px]"
                          >
                            SET
                          </button>
                        )}
                        {wp.isCustom && (
                          <button
                            onClick={() => {
                              waypointSystem.removeWaypoint(wp.id);
                              setTick((t) => t + 1);
                            }}
                            className="px-2 py-1 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/40 text-rose-300 rounded text-[10px]"
                          >
                            DEL
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Waypoint Creator */}
            <form onSubmit={handleAddCustomWaypoint} className="space-y-3 pt-3 border-t border-cyan-500/20">
              <div className="text-xs font-bold text-cyan-300 uppercase font-['Chakra_Petch']">
                Add Custom Marker
              </div>
              <input
                type="text"
                value={newWaypointName}
                onChange={(e) => setNewWaypointName(e.target.value)}
                placeholder="Waypoint Label..."
                className="w-full bg-slate-900 border border-cyan-500/40 rounded px-3 py-2 text-xs text-cyan-100 placeholder-cyan-700 font-['JetBrains_Mono'] focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded text-xs tracking-wider transition"
              >
                CREATE WAYPOINT AT {selectedPos ? `X:${Math.round(selectedPos.x)} Z:${Math.round(selectedPos.z)}` : 'PLAYER POS'}
              </button>
            </form>

            {/* Discovered Locations List */}
            <div className="pt-3 border-t border-cyan-500/20">
              <h3 className="text-sm font-bold uppercase text-cyan-300 font-['Chakra_Petch'] mb-3">
                Discovered Locations
              </h3>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1 text-xs">
                {locations
                  .filter((l) => l.discovered)
                  .map((loc) => (
                    <div key={loc.id} className="p-2 bg-slate-900/60 rounded border border-cyan-500/20">
                      <div className="font-bold text-cyan-200">{loc.name}</div>
                      <div className="text-[10px] text-cyan-500 truncate">{loc.description}</div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
