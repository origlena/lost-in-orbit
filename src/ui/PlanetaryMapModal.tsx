import { useState } from 'react';
import {
  Compass,
  Layers,
  MapPin,
  Radio,
  Rocket,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { PlanetaryMapHudState } from '../engine/types';
import {
  EARTH_RETURN_CORRIDOR_LABEL,
  LaunchPrepHudSnapshot,
} from '../gameplay/launch/LaunchPrepTypes';
import { OutpostHudSnapshot } from '../gameplay/outpost/OutpostTypes';
import { SpaceflightHudSnapshot } from '../gameplay/spaceflight/SpaceflightTypes';
import { StoryHudState } from '../gameplay/story/StoryTypes';
import { UndergroundHudSnapshot } from '../gameplay/underground/UndergroundTypes';

interface PlanetaryMapModalProps {
  map: PlanetaryMapHudState;
  outpost: OutpostHudSnapshot;
  underground: UndergroundHudSnapshot;
  launchPrep: LaunchPrepHudSnapshot;
  spaceflight?: SpaceflightHudSnapshot;
  story: StoryHudState;
  onClose: () => void;
}

function formatCompassCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(((deg % 360) / 22.5)) % 16;
  return dirs[idx];
}

export function PlanetaryMapModal({
  map,
  outpost,
  underground,
  launchPrep,
  spaceflight,
  story,
  onClose,
}: PlanetaryMapModalProps) {
  const inSpaceflight = Boolean(spaceflight?.inSpaceflight);
  const [layer, setLayer] = useState<'surface' | 'subglacial'>(
    underground.inUnderground ? 'subglacial' : 'surface'
  );

  // Surface radar bounds: Landing Pod (0.5,-7.5) .. Outpost-04 (16,-82)
  const surfMinX = -56;
  const surfMaxX = 88;
  const surfMinZ = -114;
  const surfMaxZ = 30;
  const svgSize = 400;

  const toSurfaceSvg = (wx: number, wz: number) => ({
    x: Math.max(
      12,
      Math.min(svgSize - 12, ((wx - surfMinX) / (surfMaxX - surfMinX)) * svgSize)
    ),
    y: Math.max(
      12,
      Math.min(svgSize - 12, ((wz - surfMinZ) / (surfMaxZ - surfMinZ)) * svgSize)
    ),
  });

  // Sub-Glacial schematic bounds: x ∈ [-10, 34], z ∈ [-170, -80]
  const subMinX = -10;
  const subMaxX = 34;
  const subMinZ = -170;
  const subMaxZ = -80;

  const toSubSvg = (wx: number, wz: number) => ({
    x: Math.max(
      10,
      Math.min(svgSize - 10, ((wx - subMinX) / (subMaxX - subMinX)) * svgSize)
    ),
    y: Math.max(
      10,
      Math.min(svgSize - 10, ((wz - subMinZ) / (subMaxZ - subMinZ)) * svgSize)
    ),
  });

  const subRect = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const tl = toSubSvg(minX, minZ);
    const br = toSubSvg(maxX, maxZ);
    return {
      x: tl.x,
      y: tl.y,
      width: Math.max(2, br.x - tl.x),
      height: Math.max(2, br.y - tl.y),
    };
  };

  const playerPt =
    layer === 'surface'
      ? toSurfaceSvg(map.playerPos.x, map.playerPos.z)
      : toSubSvg(map.playerPos.x, map.playerPos.z);
  const podPt = toSurfaceSvg(map.landingPodPos.x, map.landingPodPos.z);
  const shipPt = toSurfaceSvg(map.spacecraftPos.x, map.spacecraftPos.z);
  const outpostPt = toSurfaceSvg(map.outpostPos.x, map.outpostPos.z);
  const arrayPt = toSurfaceSvg(map.commsArrayPos.x, map.commsArrayPos.z);

  const showSignalTarget =
    story.currentChapterId === 'ch2_silent_outpost' ||
    story.currentChapterId === 'ch3_beneath_the_ice' ||
    story.currentChapterId === 'ch4_last_hope' ||
    story.chapterCompletedIds.includes('ch1_alone_on_nova7') ||
    outpost.discovered;

  const showSubglacialToggle =
    story.currentChapterId === 'ch3_beneath_the_ice' ||
    story.chapter3Unlocked ||
    outpost.sectorBUnlocked ||
    underground.inUnderground;

  // Player yaw: 0 faces -Z (North = up on map)
  const headingDeg = ((-map.playerYaw * 180) / Math.PI + 360) % 360;
  const bearingInt = Math.round(outpost.bearingDegrees);
  const cardinal = formatCompassCardinal(outpost.bearingDegrees);
  const distMeters = Math.round(outpost.distanceToOutpost);

  const shaftBox = subRect(8.0, 11.0, -88.0, -85.0);
  const galleryBox = subRect(5.5, 13.5, -116.0, -88.0);
  const catwalkBox = subRect(10.4, 13.1, -112.0, -92.0);
  const hazardZones = [
    subRect(5.9, 9.7, -97.8, -94.2),
    subRect(5.9, 9.7, -103.8, -100.2),
    subRect(5.9, 9.7, -109.8, -106.2),
  ];
  const corridorBox = subRect(6.5, 12.5, -142.0, -116.0);
  const powerRoomBox = subRect(-3.5, 6.2, -126.5, -117.5);
  const cryoRoomBox = subRect(-3.5, 6.2, -141.0, -127.5);
  const geoRoomBox = subRect(12.8, 22.5, -126.5, -117.5);
  const obsRoomBox = subRect(12.8, 22.5, -141.0, -127.5);
  const deepChamberBox = subRect(3.5, 16.0, -164.0, -142.0);
  const archiveVaultBox = subRect(16.3, 28.5, -164.0, -149.0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="planetary-map-heading"
      data-testid="planetary-map-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#040712]/84 px-3 py-4 sm:p-6"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-3xl max-h-[90vh] rounded-sm border border-sky-400/35 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-700/60 flex items-center justify-between gap-2 sm:gap-3 shrink-0 flex-wrap">
          <div className="min-w-0">
            <div className="font-mono-hud text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-sky-300 truncate">
              {inSpaceflight
                ? 'SOL SYSTEM ASTROGATION · SATURN TO EARTH CORRIDOR 04-A'
                : layer === 'surface'
                  ? 'NOVA-7 SURFACE TELEMETRY · NORTHERN SECTOR'
                  : 'SECTOR-B SUB-GLACIAL LEVEL (-18M) · HELIOS-FOUR COMPLEX'}
            </div>
            <h2
              id="planetary-map-heading"
              className="font-display text-base sm:text-xl font-bold tracking-[0.08em] uppercase text-slate-50 truncate"
            >
              {inSpaceflight
                ? 'Interplanetary Transfer & Deck Map'
                : 'Planetary Navigation Map'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showSubglacialToggle && !inSpaceflight && (
              <div
                role="tablist"
                aria-label="Map elevation layers"
                className="flex items-center rounded-sm border border-slate-700/70 bg-[#060b18] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={layer === 'surface'}
                  data-testid="map-layer-surface"
                  onClick={() => setLayer('surface')}
                  className={`min-h-[30px] px-2.5 py-1 rounded-sm font-mono-hud text-[10px] sm:text-[11px] flex items-center gap-1 cursor-pointer ${
                    layer === 'surface'
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/60 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Layers className="w-3 h-3" aria-hidden="true" />
                  <span>Surface (+7m)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={layer === 'subglacial'}
                  data-testid="map-layer-subglacial"
                  onClick={() => setLayer('subglacial')}
                  className={`min-h-[30px] px-2.5 py-1 rounded-sm font-mono-hud text-[10px] sm:text-[11px] flex items-center gap-1 cursor-pointer ${
                    layer === 'subglacial'
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/60 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Layers className="w-3 h-3" aria-hidden="true" />
                  <span>Sub-Glacial (-18m)</span>
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="map-close"
              aria-label="Close Planetary Map"
              onClick={onClose}
              className="hud-button w-9 h-9 rounded-sm flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 auto-rows-max items-start md:grid-cols-[1fr_255px] gap-4">
          {/* Radar / Sub-Glacial / Spaceflight Schematic SVG */}
          <div className="relative rounded-sm bg-[#060b18] border border-slate-700/70 p-2 flex items-center justify-center shrink-0">
            {inSpaceflight && spaceflight ? (
              <svg
                viewBox={`0 0 ${svgSize} ${svgSize}`}
                data-testid="map-spaceflight-svg"
                className="w-full h-auto max-w-[320px] sm:max-w-[380px] aspect-square block"
                aria-label="Interplanetary transfer corridor from Saturn to Earth"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const p = (n / 8) * svgSize;
                  return (
                    <g key={n}>
                      <line x1={p} y1={0} x2={p} y2={svgSize} stroke="#16213a" strokeWidth="1" />
                      <line x1={0} y1={p} x2={svgSize} y2={p} stroke="#16213a" strokeWidth="1" />
                    </g>
                  );
                })}

                {/* Saturn & NOVA-7 Origin (Bottom-Left) */}
                <circle cx={68} cy={325} r={22} fill="#1e293b" stroke="#f59e0b" strokeWidth="1.6" />
                <ellipse cx={68} cy={325} rx={36} ry={10} fill="none" stroke="#fbbf24" strokeWidth="1.4" transform="rotate(-18 68 325)" />
                <text x={68} y={362} textAnchor="middle" fill="#fde68a" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  SATURN / NOVA-7
                </text>

                {/* Earth Target (Top-Right) */}
                <circle cx={332} cy={75} r={20} fill="#0369a1" stroke="#38bdf8" strokeWidth="2" />
                <circle cx={332} cy={75} r={26} fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />
                <text x={332} y={38} textAnchor="middle" fill="#7dd3fc" fontSize="10.5" fontFamily="monospace" fontWeight="bold">
                  EARTH (SOL-3)
                </text>

                {/* Transfer Corridor Curve */}
                <line
                  x1={68}
                  y1={325}
                  x2={332}
                  y2={75}
                  stroke={
                    spaceflight.navigationConflictDetected &&
                    !spaceflight.courseCorrectionCompleted
                      ? '#f59e0b'
                      : '#34d399'
                  }
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                />

                {/* Live Spacecraft Position along Corridor */}
                {(() => {
                  const prog = Math.max(0.08, Math.min(1, spaceflight.earthDistanceProgress));
                  const sx = 68 + (332 - 68) * prog;
                  const sy = 325 + (75 - 325) * prog;
                  return (
                    <g transform={`translate(${sx}, ${sy})`}>
                      <circle r={12} fill="#38bdf8" fillOpacity="0.24" />
                      <polygon
                        points="6,-6 10,0 -4,6 0,0"
                        fill="#f8fafc"
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                      />
                      <text x={0} y={-14} textAnchor="middle" fill="#e0f2fe" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                        AETHELGARD-IV ({Math.round(prog * 100)}%)
                      </text>
                    </g>
                  );
                })()}
              </svg>
            ) : layer === 'surface' ? (
              <svg
                viewBox={`0 0 ${svgSize} ${svgSize}`}
                className="w-full h-auto max-w-[320px] sm:max-w-[380px] aspect-square block"
                aria-label="NOVA-7 planetary surface radar map"
              >
                <defs>
                  <radialGradient id="mapSignalGlow" cx="50%" cy="50%" r="50%">
                    <stop
                      offset="0%"
                      stopColor={outpost.auxiliaryPowerRestored ? '#10b981' : '#f59e0b'}
                      stopOpacity="0.34"
                    />
                    <stop
                      offset="100%"
                      stopColor={outpost.auxiliaryPowerRestored ? '#10b981' : '#f59e0b'}
                      stopOpacity="0"
                    />
                  </radialGradient>
                </defs>

                {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const p = (n / 8) * svgSize;
                  return (
                    <g key={n}>
                      <line
                        x1={p}
                        y1={0}
                        x2={p}
                        y2={svgSize}
                        stroke="#1e293b"
                        strokeWidth="1"
                        strokeDasharray={n === 4 ? undefined : '3 4'}
                      />
                      <line
                        x1={0}
                        y1={p}
                        x2={svgSize}
                        y2={p}
                        stroke="#1e293b"
                        strokeWidth="1"
                        strokeDasharray={n === 4 ? undefined : '3 4'}
                      />
                    </g>
                  );
                })}

                {[60, 125, 195].map((r) => (
                  <circle
                    key={r}
                    cx={podPt.x}
                    cy={podPt.y}
                    r={r}
                    fill="none"
                    stroke="#38bdf8"
                    strokeOpacity="0.14"
                    strokeWidth="1"
                  />
                ))}

                <text x={svgSize / 2} y={14} textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
                  N (-Z)
                </text>
                <text x={svgSize / 2} y={svgSize - 5} textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
                  S (+Z)
                </text>
                <text x={14} y={svgSize / 2 + 3} textAnchor="start" fill="#64748b" fontSize="10" fontFamily="monospace">
                  W
                </text>
                <text x={svgSize - 14} y={svgSize / 2 + 3} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
                  E
                </text>

                {showSignalTarget && (
                  <line
                    x1={playerPt.x}
                    y1={playerPt.y}
                    x2={outpostPt.x}
                    y2={outpostPt.y}
                    stroke={outpost.auxiliaryPowerRestored ? '#34d399' : '#f59e0b'}
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                    strokeOpacity="0.72"
                  />
                )}

                {showSignalTarget && (
                  <g data-testid="map-outpost-marker">
                    <circle
                      cx={outpostPt.x}
                      cy={outpostPt.y}
                      r={outpost.discovered ? 24 : 38}
                      fill="url(#mapSignalGlow)"
                    />
                    <circle
                      cx={outpostPt.x}
                      cy={outpostPt.y}
                      r={outpost.discovered ? 16 : 28}
                      fill="none"
                      stroke={outpost.auxiliaryPowerRestored ? '#34d399' : '#f59e0b'}
                      strokeWidth="1.4"
                      strokeDasharray={outpost.discovered ? undefined : '4 3'}
                      strokeOpacity="0.85"
                    />
                    {outpost.discovered ? (
                      <>
                        <rect
                          x={outpostPt.x - 9}
                          y={outpostPt.y - 6}
                          width={18}
                          height={12}
                          fill={outpost.auxiliaryPowerRestored ? '#065f46' : '#78350f'}
                          stroke={outpost.auxiliaryPowerRestored ? '#34d399' : '#fbbf24'}
                          strokeWidth="1.5"
                        />
                        <circle
                          cx={arrayPt.x}
                          cy={arrayPt.y}
                          r={3.5}
                          fill={
                            outpost.commsArrayActivated
                              ? '#38bdf8'
                              : outpost.commsArrayRepaired
                                ? '#34d399'
                                : '#f59e0b'
                          }
                        />
                        <text
                          x={outpostPt.x}
                          y={outpostPt.y - 12}
                          textAnchor="middle"
                          fill={outpost.auxiliaryPowerRestored ? '#6ee7b7' : '#fde68a'}
                          fontSize="10"
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          OUTPOST-04
                        </text>
                      </>
                    ) : (
                      <>
                        <circle cx={outpostPt.x} cy={outpostPt.y} r={4} fill="#f59e0b" />
                        <text
                          x={outpostPt.x}
                          y={outpostPt.y - 11}
                          textAnchor="middle"
                          fill="#fbbf24"
                          fontSize="10"
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          142.8 MHz SIGNAL
                        </text>
                      </>
                    )}
                  </g>
                )}

                {map.baseStructures.map((st) => {
                  const pt = toSurfaceSvg(st.x, st.z);
                  return (
                    <rect
                      key={st.id}
                      x={pt.x - 2.5}
                      y={pt.y - 2.5}
                      width={5}
                      height={5}
                      fill={st.isPowered ? '#38bdf8' : '#94a3b8'}
                      fillOpacity="0.9"
                    />
                  );
                })}

                <g>
                  <circle
                    cx={podPt.x}
                    cy={podPt.y}
                    r={5.5}
                    fill="#0c4a6e"
                    stroke="#38bdf8"
                    strokeWidth="1.5"
                  />
                  <text
                    x={podPt.x - 10}
                    y={podPt.y + 16}
                    textAnchor="middle"
                    fill="#7dd3fc"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    LANDING POD
                  </text>
                </g>

                <g>
                  <polygon
                    points={`${shipPt.x},${shipPt.y - 6} ${shipPt.x + 6},${shipPt.y + 5} ${shipPt.x - 6},${shipPt.y + 5}`}
                    fill="#475569"
                    stroke="#e2e8f0"
                    strokeWidth="1.3"
                  />
                  <text
                    x={shipPt.x + 12}
                    y={shipPt.y + 3}
                    textAnchor="start"
                    fill="#cbd5e1"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    SPACECRAFT
                  </text>
                </g>

                {!underground.inUnderground && (
                  <g transform={`translate(${playerPt.x}, ${playerPt.y}) rotate(${headingDeg})`}>
                    <polygon points="0,-16 8,-3 -8,-3" fill="#38bdf8" fillOpacity="0.24" />
                    <polygon
                      points="0,-7 5,5 0,2 -5,5"
                      fill="#f8fafc"
                      stroke="#0284c7"
                      strokeWidth="1.4"
                    />
                  </g>
                )}
              </svg>
            ) : (
              <svg
                viewBox={`0 0 ${svgSize} ${svgSize}`}
                data-testid="map-subglacial-svg"
                className="w-full h-auto max-w-[320px] sm:max-w-[380px] aspect-square block"
                aria-label="NOVA-7 sub-glacial level schematic map"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const p = (n / 8) * svgSize;
                  return (
                    <g key={n}>
                      <line x1={p} y1={0} x2={p} y2={svgSize} stroke="#16213a" strokeWidth="1" />
                      <line x1={0} y1={p} x2={svgSize} y2={p} stroke="#16213a" strokeWidth="1" />
                    </g>
                  );
                })}

                {/* Deep Ice Monitoring Chamber & Archive Vault */}
                <rect
                  {...deepChamberBox}
                  fill="#0f1e3a"
                  stroke={underground.frequencyAnalyzed ? '#38bdf8' : '#475569'}
                  strokeWidth="1.4"
                />
                <text
                  x={deepChamberBox.x + deepChamberBox.width / 2}
                  y={deepChamberBox.y + 18}
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  DEEP MONITORING
                </text>

                <rect
                  {...archiveVaultBox}
                  fill={underground.archivePowerRestored ? '#064e3b' : '#131d36'}
                  stroke={underground.frequencyAnalyzed ? '#34d399' : '#475569'}
                  strokeWidth="1.4"
                />
                <text
                  x={archiveVaultBox.x + archiveVaultBox.width / 2}
                  y={archiveVaultBox.y + 22}
                  textAnchor="middle"
                  fill="#a7f3d0"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  ARCHIVE VAULT
                </text>

                {/* 4 Lab Wings + Central Corridor */}
                <rect {...corridorBox} fill="#162744" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.2" />
                <rect
                  {...powerRoomBox}
                  fill={underground.labPowerRestored ? '#065f46' : '#2a1a10'}
                  stroke={underground.labPowerRestored ? '#34d399' : '#f59e0b'}
                  strokeWidth="1.4"
                />
                <text
                  x={powerRoomBox.x + powerRoomBox.width / 2}
                  y={powerRoomBox.y + 22}
                  textAnchor="middle"
                  fill="#fde68a"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  POWER CTRL
                </text>

                <rect {...cryoRoomBox} fill="#102542" stroke="#38bdf8" strokeWidth="1.3" />
                <text
                  x={cryoRoomBox.x + cryoRoomBox.width / 2}
                  y={cryoRoomBox.y + 26}
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  CRYO (LOG 1)
                </text>

                <rect {...geoRoomBox} fill="#102542" stroke="#38bdf8" strokeWidth="1.3" />
                <text
                  x={geoRoomBox.x + geoRoomBox.width / 2}
                  y={geoRoomBox.y + 22}
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  GEO LAB (LOG 2)
                </text>

                <rect
                  {...obsRoomBox}
                  fill={underground.labPowerRestored ? '#132d4a' : '#1b1d2e'}
                  stroke={underground.labPowerRestored ? '#38bdf8' : '#64748b'}
                  strokeWidth="1.3"
                />
                <text
                  x={obsRoomBox.x + obsRoomBox.width / 2}
                  y={obsRoomBox.y + 26}
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize="7.5"
                  fontFamily="monospace"
                >
                  OBS (LOG 3 + COMP)
                </text>

                {/* Drill Gallery, Ice Fracture Hazards, and Safe East Catwalk */}
                <rect {...galleryBox} fill="#0e1b33" stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="1.2" />
                {hazardZones.map((hz, i) => (
                  <rect
                    key={i}
                    {...hz}
                    fill="#dc2626"
                    fillOpacity="0.45"
                    stroke="#f87171"
                    strokeWidth="1"
                  />
                ))}
                <rect {...catwalkBox} fill="#047857" fillOpacity="0.6" stroke="#34d399" strokeWidth="1.2" />
                <text
                  x={catwalkBox.x + catwalkBox.width + 6}
                  y={catwalkBox.y + catwalkBox.height / 2}
                  textAnchor="start"
                  fill="#6ee7b7"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  SAFE CATWALK
                </text>

                {/* Drill Shaft Elevator */}
                <rect {...shaftBox} fill="#d97706" fillOpacity="0.4" stroke="#fbbf24" strokeWidth="1.6" />
                <text
                  x={shaftBox.x + shaftBox.width / 2}
                  y={shaftBox.y + shaftBox.height + 13}
                  textAnchor="middle"
                  fill="#fde68a"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  DRILL ELEVATOR
                </text>

                {/* Live Sub-Glacial Player Arrow */}
                {underground.inUnderground && (
                  <g transform={`translate(${playerPt.x}, ${playerPt.y}) rotate(${headingDeg})`}>
                    <polygon points="0,-16 8,-3 -8,-3" fill="#38bdf8" fillOpacity="0.28" />
                    <polygon
                      points="0,-7 5,5 0,2 -5,5"
                      fill="#f8fafc"
                      stroke="#0284c7"
                      strokeWidth="1.5"
                    />
                  </g>
                )}
              </svg>
            )}
          </div>

          {/* Right Telemetry Sidebar */}
          <div className="flex flex-col gap-3">
            {layer === 'subglacial' ? (
              <div
                data-testid="map-subglacial-telemetry"
                className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center gap-2 text-sky-200 font-display text-xs font-bold uppercase tracking-[0.08em]">
                  <Layers className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>Sub-Glacial Status (-18m)</span>
                </div>
                <div className="flex flex-col gap-1.5 font-mono-hud text-[11px] pt-1 border-t border-slate-700/50">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Zone</span>
                    <span className="text-sky-200 uppercase">
                      {underground.currentRoom.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Elevator Depth</span>
                    <span className="text-amber-300">{underground.elevatorY.toFixed(1)}m</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Lab Power</span>
                    <span className={underground.labPowerRestored ? 'text-emerald-300' : 'text-amber-300'}>
                      {underground.labPowerRestored ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Lab Logs</span>
                    <span className="text-sky-200">
                      {underground.archivedLogCount}/{underground.totalLogCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">142.8 MHz Echo</span>
                    <span className={underground.frequencyAnalyzed ? 'text-emerald-300' : 'text-amber-300'}>
                      {underground.frequencyAnalyzed ? 'ANALYZED' : 'PENDING'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Navigation Core</span>
                    <span className={underground.lostNavCoreRecovered ? 'text-emerald-300' : 'text-amber-300'}>
                      {underground.lostNavCoreRecovered ? 'RECOVERED' : 'SEALED'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-sm bg-[#091124]/95 border border-amber-400/35 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-300 font-display text-xs font-bold uppercase tracking-[0.08em]">
                  <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Signal Bearing · 142.8 MHz</span>
                </div>
                {showSignalTarget ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 font-mono-hud text-xs pt-1 border-t border-slate-700/50">
                      <div>
                        <div className="text-[10px] text-slate-400">BEARING</div>
                        <div className="text-slate-100 font-semibold">
                          {bearingInt.toString().padStart(3, '0')}° {cardinal}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">DISTANCE</div>
                        <div
                          data-testid="map-outpost-distance"
                          className="text-amber-300 font-semibold"
                        >
                          {distMeters}m
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {outpost.discovered
                        ? 'Outpost-04 coordinates locked on northern plateau (X: 16, Z: -82).'
                        : 'Weak repeating emergency signal originates north-northeast of your landing site. Travel north along the dashed bearing.'}
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Complete Chapter 1 survival objectives to lock long-range signal triangulation.
                  </p>
                )}
              </div>
            )}

            {showSignalTarget && (
              <div className="rounded-sm bg-[#091124]/95 border border-slate-700/60 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-200 font-display text-xs font-bold uppercase tracking-[0.08em]">
                  <MapPin className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>Outpost-04 &amp; Sector-B</span>
                </div>
                <div className="flex flex-col gap-1.5 font-mono-hud text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Auxiliary Power</span>
                    <span className={outpost.auxiliaryPowerRestored ? 'text-emerald-300' : 'text-amber-300'}>
                      {outpost.auxiliaryPowerRestored ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Sector-B Bulkhead</span>
                    <span className={outpost.sectorBUnlocked ? 'text-emerald-300' : 'text-amber-300'}>
                      {outpost.sectorBUnlocked ? 'UNLOCKED' : 'SEALED'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {(story.currentChapterId === 'ch4_last_hope' ||
              story.chapter4Unlocked ||
              launchPrep.flightDiagnosticsRun) && (
              <div
                data-testid="map-launch-telemetry"
                className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center gap-2 text-sky-200 font-display text-xs font-bold uppercase tracking-[0.08em]">
                  <Rocket className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" aria-hidden="true" />
                  <span>Earth Return Trajectory</span>
                </div>
                <div className="flex flex-col gap-1.5 font-mono-hud text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Corridor</span>
                    <span
                      className={
                        launchPrep.earthReturnTrajectoryCalculated
                          ? 'text-emerald-300 truncate'
                          : 'text-amber-300'
                      }
                    >
                      {launchPrep.earthReturnTrajectoryCalculated
                        ? EARTH_RETURN_CORRIDOR_LABEL
                        : 'UNCOMPUTED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Launch Window</span>
                    <span
                      className={
                        launchPrep.launchWindowConfirmed
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }
                    >
                      {launchPrep.launchWindowConfirmed ? 'CONFIRMED' : 'PENDING'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Readiness</span>
                    <span className="text-sky-200 font-semibold">
                      {launchPrep.completedChecklistCount}/{launchPrep.totalChecklistCount} ({launchPrep.readinessPercent}%)
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-sm bg-[#091124]/95 border border-slate-700/60 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between font-mono-hud text-[11px]">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  <span>POSITION</span>
                </span>
                <span className="text-slate-100">
                  X {Math.round(map.playerPos.x)} · Y {Math.round(map.playerPos.y)} · Z {Math.round(map.playerPos.z)}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-700/50 grid grid-cols-2 gap-y-1.5 gap-x-2 font-mono-hud text-[10px] text-slate-300">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block shrink-0" />
                  <span>Landing Pod</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Rocket className="w-3 h-3 text-slate-300 shrink-0" aria-hidden="true" />
                  <span>Spacecraft</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Zap className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>Outpost-04</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>Base ({map.baseStructures.length})</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
