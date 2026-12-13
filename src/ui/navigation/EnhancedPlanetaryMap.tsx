/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  Filter,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radio,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { Vec3 } from '../../engine/types';
import type {
  ActiveGuidance,
  DiscoveryMapSnapshot,
  LandmarkLayer,
  MapDisplayMarker,
  MapFilterCategory,
  NavigationManager,
  NavigationMode,
} from '../../navigation';
import {
  ALL_MAP_FILTER_CATEGORIES,
  ALL_NAVIGATION_MODES,
  NAVIGATION_MODE_CAPABILITIES,
} from '../../navigation';

interface EnhancedPlanetaryMapProps {
  navigationManager: NavigationManager;
  navigationMode: NavigationMode;
  playerPos: Vec3;
  playerYaw: number;
  isUnderground: boolean;
  activeGuidance: ActiveGuidance | null;
  onSetNavigationMode: (mode: NavigationMode) => void;
  onRequestGuidance: (target: {
    targetId: string;
    targetLabel: string;
    targetPosition: Vec3;
    layer: LandmarkLayer;
  }) => void;
  onClearGuidance: () => void;
  onAddPlayerMarker: (label: string, position: Vec3, layer: LandmarkLayer) => void;
  onRemovePlayerMarker: (id: string) => void;
  onToggleFilter: (category: MapFilterCategory) => void;
  onClose: () => void;
}

const FILTER_LABELS: Record<MapFilterCategory, string> = {
  landmarks: 'Landmarks',
  research_facilities: 'Facilities',
  signal_anomalies: 'Signals',
  creature_observations: 'Fauna',
  survival_resources: 'Resources',
  story_discoveries: 'Story',
  player_markers: 'Markers',
};

function getElevationColor(elevation: number, layer: LandmarkLayer): string {
  if (layer === 'underground') {
    return '#152538';
  }
  if (elevation >= 14) return '#334d68';
  if (elevation >= 11) return '#273f57';
  if (elevation >= 8) return '#1e3247';
  return '#162638';
}

function getMarkerAccent(marker: MapDisplayMarker): string {
  if (marker.isActiveGuidanceTarget) return '#f59e0b';
  if (marker.isPlayerMarker) return '#f59e0b';
  if (marker.discoveryState === 'SURVEYED') return '#94a3b8';
  switch (marker.filterCategory) {
    case 'research_facilities':
      return '#38bdf8';
    case 'signal_anomalies':
      return '#22d3ee';
    case 'creature_observations':
      return '#34d399';
    case 'survival_resources':
      return '#a78bfa';
    case 'story_discoveries':
      return '#fbbf24';
    default:
      return '#cbd5e1';
  }
}

export const EnhancedPlanetaryMap: React.FC<EnhancedPlanetaryMapProps> = ({
  navigationManager,
  navigationMode,
  playerPos,
  playerYaw,
  isUnderground,
  activeGuidance,
  onSetNavigationMode,
  onRequestGuidance,
  onClearGuidance,
  onAddPlayerMarker,
  onRemovePlayerMarker,
  onToggleFilter,
  onClose,
}) => {
  const [mapLayer, setMapLayer] = useState<LandmarkLayer>(
    isUnderground ? 'underground' : 'surface'
  );
  const [centerX, setCenterX] = useState<number>(playerPos.x);
  const [centerZ, setCenterZ] = useState<number>(playerPos.z);
  const [zoom, setZoom] = useState<number>(1.25);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [pickedCoord, setPickedCoord] = useState<{ x: number; z: number } | null>(null);
  const [markerLabel, setMarkerLabel] = useState('');
  const [mobilePanelTab, setMobilePanelTab] = useState<'map' | 'intel'>('map');
  const [revision, setRevision] = useState(0);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originCenterX: number;
    originCenterZ: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originCenterX: 0,
    originCenterZ: 0,
  });

  const snapshot: DiscoveryMapSnapshot = useMemo(
    () => navigationManager.buildMapSnapshot(mapLayer),
    // revision triggers deterministic recompute after filter/marker clicks
    [navigationManager, mapLayer, activeGuidance, revision]
  );

  const selectedMarker = useMemo(
    () => snapshot.markers.find((m) => m.id === selectedMarkerId) ?? null,
    [snapshot.markers, selectedMarkerId]
  );

  const pixelsPerMeter = 1.65;
  const viewWidth = 600;
  const viewHeight = 460;
  const viewport = { centerX, centerZ, zoom };
  const playerHeadingDeg = Math.round(
    (((-playerYaw * 180) / Math.PI) % 360 + 360) % 360
  );

  const handleZoomDelta = (delta: number) => {
    setZoom((prev) => navigationManager.map.clampZoom(Number((prev + delta).toFixed(2))));
  };

  const handleRecenter = () => {
    setCenterX(playerPos.x);
    setCenterZ(playerPos.z);
    setZoom(navigationManager.config.mapDefaultZoom);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originCenterX: centerX,
      originCenterZ: centerZ,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !canvasRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = viewWidth / Math.max(1, rect.width);
    const scaleY = viewHeight / Math.max(1, rect.height);
    const worldPerPx = 1 / Math.max(0.05, pixelsPerMeter * zoom);
    setCenterX(dragRef.current.originCenterX - dx * scaleX * worldPerPx);
    setCenterZ(dragRef.current.originCenterZ - dy * scaleY * worldPerPx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!wasDrag && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * viewWidth;
      const svgY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * viewHeight;
      const world = navigationManager.map.canvasToWorld(
        svgX,
        svgY,
        viewport,
        viewWidth,
        viewHeight,
        pixelsPerMeter
      );
      setPickedCoord({ x: Math.round(world.x), z: Math.round(world.z) });
      setSelectedMarkerId(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    handleZoomDelta(e.deltaY < 0 ? 0.2 : -0.2);
  };

  const handleCreateMarker = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPos: Vec3 = pickedCoord
      ? {
          x: pickedCoord.x,
          y: mapLayer === 'underground' ? -18 : playerPos.y,
          z: pickedCoord.z,
        }
      : { ...playerPos };
    onAddPlayerMarker(markerLabel || 'Field Marker', targetPos, mapLayer);
    setMarkerLabel('');
    setPickedCoord(null);
    setRevision((r) => r + 1);
  };

  const handleFilterClick = (cat: MapFilterCategory) => {
    onToggleFilter(cat);
    setRevision((r) => r + 1);
  };

  const canUseGuidance = NAVIGATION_MODE_CAPABILITIES[navigationMode].allowTemporaryGuidance;

  const playerScreen = navigationManager.map.worldToCanvas(
    playerPos.x,
    playerPos.z,
    viewport,
    viewWidth,
    viewHeight,
    pixelsPerMeter
  );

  return (
    <div
      data-testid="discovery-map-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030711]/90 p-2 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-6xl h-[92vh] sm:h-[86vh] bg-[#070d1b] border border-sky-400/35 rounded-sm shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-[#0a1326] border-b border-slate-700/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-slate-100 truncate">
                NOVA-7 Exploration Map
              </h2>
              <p className="font-mono-hud text-[10px] text-slate-400 tabular-nums">
                Surveyed Sectors: {snapshot.counts.surveyedSectors} · Confirmed Sites:{' '}
                {snapshot.counts.discoveredLandmarks}/{snapshot.counts.totalLandmarksOnLayer} ·
                Investigated: {snapshot.counts.investigatedLandmarks}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Layer Switcher */}
            <div className="flex items-center bg-[#060b16] border border-slate-700/80 rounded-sm p-0.5 font-mono-hud text-[11px]">
              <button
                type="button"
                data-testid="map-layer-surface"
                onClick={() => setMapLayer('surface')}
                className={`px-2.5 py-1 rounded-sm cursor-pointer transition-colors ${
                  mapLayer === 'surface'
                    ? 'bg-sky-400 text-[#050914] font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Surface
              </button>
              <button
                type="button"
                data-testid="map-layer-underground"
                onClick={() => setMapLayer('underground')}
                className={`px-2.5 py-1 rounded-sm cursor-pointer transition-colors ${
                  mapLayer === 'underground'
                    ? 'bg-sky-400 text-[#050914] font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sub-Glacial
              </button>
            </div>

            <button
              type="button"
              data-testid="map-close-button"
              onClick={onClose}
              aria-label="Close Exploration Map"
              className="hud-button min-h-[34px] px-2.5 rounded-sm flex items-center gap-1 font-mono-hud text-xs text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Close [N]</span>
            </button>
          </div>
        </div>

        {/* Filter Strip (7 Categories) */}
        <div className="flex items-center gap-1.5 px-3 sm:px-5 py-2 bg-[#081020] border-b border-slate-800 overflow-x-auto shrink-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1" aria-hidden="true" />
          {ALL_MAP_FILTER_CATEGORIES.map((cat) => {
            const enabled = snapshot.filters[cat];
            return (
              <button
                key={cat}
                type="button"
                data-testid={`map-filter-${cat}`}
                aria-pressed={enabled}
                onClick={() => handleFilterClick(cat)}
                className={`px-2.5 py-1 rounded-sm font-mono-hud text-[11px] whitespace-nowrap cursor-pointer border transition-colors ${
                  enabled
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 font-semibold'
                    : 'bg-[#0b1324] border-slate-700/70 text-slate-500 hover:text-slate-300'
                }`}
              >
                {FILTER_LABELS[cat]}
              </button>
            );
          })}
        </div>

        {/* Mobile Tab Switcher (Map vs Intel/Markers) */}
        <div className="flex lg:hidden border-b border-slate-800 bg-[#091224] font-mono-hud text-xs shrink-0">
          <button
            type="button"
            onClick={() => setMobilePanelTab('map')}
            className={`flex-1 py-2 text-center cursor-pointer border-b-2 ${
              mobilePanelTab === 'map'
                ? 'border-sky-400 text-sky-200 font-semibold'
                : 'border-transparent text-slate-400'
            }`}
          >
            Survey Canvas
          </button>
          <button
            type="button"
            onClick={() => setMobilePanelTab('intel')}
            className={`flex-1 py-2 text-center cursor-pointer border-b-2 ${
              mobilePanelTab === 'intel'
                ? 'border-sky-400 text-sky-200 font-semibold'
                : 'border-transparent text-slate-400'
            }`}
          >
            Markers &amp; Legend ({snapshot.markers.length})
          </button>
        </div>

        {/* Main Content Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* Left: Topographic Discovery Map Canvas */}
          <div
            className={`${
              mobilePanelTab === 'map' ? 'flex' : 'hidden lg:flex'
            } lg:col-span-8 flex-col relative bg-[#050a14] border-r border-slate-800 min-h-0`}
          >
            <div
              ref={canvasRef}
              data-testid="discovery-map-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onWheel={handleWheel}
              className="relative flex-1 w-full h-full touch-none cursor-grab active:cursor-grabbing overflow-hidden select-none"
            >
              <svg
                viewBox={`0 0 ${viewWidth} ${viewHeight}`}
                className="w-full h-full block"
                role="img"
                aria-label="NOVA-7 Discovery Terrain Map"
              >
                {/* Unexplored Fog Background */}
                <rect width={viewWidth} height={viewHeight} fill="#050a14" />

                {/* Subtle Coordinate Reference Grid */}
                {[-160, -120, -80, -40, 0, 40, 80, 120, 160].map((w) => {
                  const pX = navigationManager.map.worldToCanvas(
                    w,
                    0,
                    viewport,
                    viewWidth,
                    viewHeight,
                    pixelsPerMeter
                  );
                  const pZ = navigationManager.map.worldToCanvas(
                    0,
                    w,
                    viewport,
                    viewWidth,
                    viewHeight,
                    pixelsPerMeter
                  );
                  return (
                    <g key={w} stroke="#162236" strokeWidth={w === 0 ? 1.1 : 0.6}>
                      <line x1={pX.x} y1={0} x2={pX.x} y2={viewHeight} />
                      <line x1={0} y1={pZ.y} x2={viewWidth} y2={pZ.y} />
                    </g>
                  );
                })}

                {/* Surveyed Real Terrain Cells ONLY (Unexplored stays dark fog) */}
                {snapshot.surveyedCells.map((cell) => {
                  const topLeft = navigationManager.map.worldToCanvas(
                    cell.worldX - cell.size * 0.5,
                    cell.worldZ - cell.size * 0.5,
                    viewport,
                    viewWidth,
                    viewHeight,
                    pixelsPerMeter
                  );
                  const cellPx = cell.size * pixelsPerMeter * zoom;
                  if (
                    topLeft.x + cellPx < -20 ||
                    topLeft.x > viewWidth + 20 ||
                    topLeft.y + cellPx < -20 ||
                    topLeft.y > viewHeight + 20
                  ) {
                    return null;
                  }
                  return (
                    <rect
                      key={cell.key}
                      x={topLeft.x}
                      y={topLeft.y}
                      width={cellPx + 0.6}
                      height={cellPx + 0.6}
                      fill={getElevationColor(cell.elevation, mapLayer)}
                      stroke="#2a435f"
                      strokeWidth={0.4}
                    />
                  );
                })}

                {/* Active Guidance Bearing Line (only when player requested temporary guidance or Assisted mode) */}
                {activeGuidance && activeGuidance.layer === mapLayer && (() => {
                  const targetPt = navigationManager.map.worldToCanvas(
                    activeGuidance.targetPosition.x,
                    activeGuidance.targetPosition.z,
                    viewport,
                    viewWidth,
                    viewHeight,
                    pixelsPerMeter
                  );
                  return (
                    <line
                      x1={playerScreen.x}
                      y1={playerScreen.y}
                      x2={targetPt.x}
                      y2={targetPt.y}
                      stroke="#f59e0b"
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      opacity={0.85}
                    />
                  );
                })()}

                {/* Picked Coordinate Preview */}
                {pickedCoord && (() => {
                  const pt = navigationManager.map.worldToCanvas(
                    pickedCoord.x,
                    pickedCoord.z,
                    viewport,
                    viewWidth,
                    viewHeight,
                    pixelsPerMeter
                  );
                  return (
                    <g transform={`translate(${pt.x}, ${pt.y})`}>
                      <circle r={7} fill="none" stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="3 2" />
                      <line x1={-10} y1={0} x2={10} y2={0} stroke="#f59e0b" strokeWidth={1} />
                      <line x1={0} y1={-10} x2={0} y2={10} stroke="#f59e0b" strokeWidth={1} />
                    </g>
                  );
                })()}

                {/* Visible Landmarks & Observations (UNKNOWN landmarks NEVER appear here) */}
                {(() => {
                  const placedLabels: Array<{ x: number; y: number }> = [];
                  return snapshot.markers.map((marker) => {
                    const pt = navigationManager.map.worldToCanvas(
                      marker.position.x,
                      marker.position.z,
                      viewport,
                      viewWidth,
                      viewHeight,
                      pixelsPerMeter
                    );
                    if (
                      pt.x < -30 ||
                      pt.x > viewWidth + 30 ||
                      pt.y < -30 ||
                      pt.y > viewHeight + 30
                    ) {
                      return null;
                    }
                    const color = getMarkerAccent(marker);
                    const isSelected = marker.id === selectedMarkerId;
                    const isSurveyedOnly = marker.discoveryState === 'SURVEYED';
                    const isInvestigated = marker.discoveryState === 'INVESTIGATED';

                    let labelDy = marker.isPlayerMarker ? -12 : 17;
                    for (let attempt = 0; attempt < 4; attempt++) {
                      const candY = pt.y + labelDy;
                      const collides = placedLabels.some(
                        (l) => Math.abs(l.x - pt.x) < 76 && Math.abs(l.y - candY) < 13
                      );
                      if (!collides) break;
                      labelDy =
                        attempt === 0
                          ? -12
                          : attempt === 1
                            ? 28
                            : attempt === 2
                              ? -24
                              : 39;
                    }
                    placedLabels.push({ x: pt.x, y: pt.y + labelDy });

                    return (
                      <g
                        key={marker.id}
                        data-testid={`map-marker-${marker.id}`}
                        transform={`translate(${pt.x}, ${pt.y})`}
                        className="cursor-pointer"
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          if (!dragRef.current.moved) {
                            setSelectedMarkerId(marker.id);
                            setPickedCoord(null);
                          }
                        }}
                      >
                        {isSelected && (
                          <circle r={11} fill="none" stroke="#f8fafc" strokeWidth={1.5} />
                        )}
                        {marker.isPlayerMarker ? (
                          <polygon
                            points="0,-7 6,0 0,7 -6,0"
                            fill={color}
                            stroke="#050a14"
                            strokeWidth={1.2}
                          />
                        ) : isSurveyedOnly ? (
                          <circle
                            r={5.5}
                            fill="#0b1526"
                            stroke={color}
                            strokeWidth={1.5}
                            strokeDasharray="2.5 2"
                          />
                        ) : (
                          <>
                            <rect
                              x={-5}
                              y={-5}
                              width={10}
                              height={10}
                              rx={1.5}
                              fill={color}
                              stroke="#050a14"
                              strokeWidth={1.2}
                            />
                            {isInvestigated && (
                              <circle
                                r={8.5}
                                fill="none"
                                stroke={color}
                                strokeWidth={1}
                                opacity={0.75}
                              />
                            )}
                          </>
                        )}
                        <text
                          x={0}
                          y={labelDy}
                          textAnchor="middle"
                          fill="#e2e8f0"
                          stroke="#050a14"
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                          style={{ pointerEvents: 'none' }}
                        >
                          {marker.label}
                        </text>
                      </g>
                    );
                  });
                })()}

                {/* Astronaut Position & Facing Chevron */}
                {(mapLayer === 'underground') === isUnderground && (
                  <g
                    transform={`translate(${playerScreen.x}, ${playerScreen.y}) rotate(${playerHeadingDeg})`}
                  >
                    <circle r={9} fill="#38bdf8" opacity={0.18} />
                    <polygon
                      points="0,-8 6,6 0,3 -6,6"
                      fill="#38bdf8"
                      stroke="#f8fafc"
                      strokeWidth={1.2}
                    />
                  </g>
                )}
              </svg>

              {/* Cardinal Edge Labels */}
              <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 font-mono-hud text-[11px] font-bold text-slate-300">
                N
              </span>
              <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 font-mono-hud text-[11px] text-slate-400">
                S
              </span>
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono-hud text-[11px] text-slate-400">
                W
              </span>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono-hud text-[11px] text-slate-400">
                E
              </span>

              {/* Zoom & Recenter Controls */}
              <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
                <button
                  type="button"
                  data-testid="map-zoom-in"
                  aria-label="Zoom In"
                  onClick={() => handleZoomDelta(0.25)}
                  className="hud-button w-9 h-9 rounded-sm flex items-center justify-center text-slate-100 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="map-zoom-out"
                  aria-label="Zoom Out"
                  onClick={() => handleZoomDelta(-0.25)}
                  className="hud-button w-9 h-9 rounded-sm flex items-center justify-center text-slate-100 cursor-pointer"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="map-recenter"
                  aria-label="Recenter on Astronaut"
                  onClick={handleRecenter}
                  className="hud-button w-9 h-9 rounded-sm flex items-center justify-center text-sky-300 cursor-pointer"
                >
                  <Crosshair className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Bottom-left Coordinates & Hint */}
              <div className="pointer-events-none absolute left-3 bottom-3 right-14 sm:right-auto px-2.5 py-1.5 rounded-sm bg-[#070d1b]/90 border border-slate-700/80 font-mono-hud text-[10px] text-slate-300 tabular-nums truncate">
                X:{Math.round(playerPos.x)} · Z:{Math.round(playerPos.z)} ·{' '}
                {Math.round(zoom * 100)}%
                <span className="hidden sm:inline">
                  {' '}· Drag to pan, tap map to pick marker point
                </span>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Selected Target, Custom Markers, Mode & Legend */}
          <div
            className={`${
              mobilePanelTab === 'intel' ? 'flex' : 'hidden lg:flex'
            } lg:col-span-4 flex-col gap-4 p-4 bg-[#081021] overflow-y-auto min-h-0`}
          >
            {/* Navigation Mode Quick Selector */}
            <div className="border border-slate-700/70 rounded-sm p-3 bg-[#0a1428]">
              <div className="flex items-center justify-between mb-2">
                <span className="font-display text-xs font-bold uppercase tracking-[0.1em] text-sky-300 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Navigation Mode</span>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {ALL_NAVIGATION_MODES.map((m) => {
                  const caps = NAVIGATION_MODE_CAPABILITIES[m];
                  const active = navigationMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-testid={`map-nav-mode-${m}`}
                      onClick={() => onSetNavigationMode(m)}
                      className={`py-1.5 px-1 rounded-sm font-mono-hud text-[10px] uppercase cursor-pointer border transition-colors ${
                        active
                          ? 'bg-[#f59e0b] text-[#050914] border-[#f59e0b] font-bold'
                          : 'bg-[#070d1b] text-slate-300 border-slate-700 hover:border-sky-400/60'
                      }`}
                    >
                      {caps.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 font-mono-hud text-[10px] text-slate-400 leading-relaxed">
                {NAVIGATION_MODE_CAPABILITIES[navigationMode].description}
              </p>
            </div>

            {/* Active Guidance Status / Clear */}
            {activeGuidance && (
              <div className="border border-amber-400/50 rounded-sm p-3 bg-amber-950/25">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold uppercase text-amber-300">
                    Active Guidance
                  </span>
                  <button
                    type="button"
                    data-testid="map-clear-guidance"
                    onClick={onClearGuidance}
                    className="px-2 py-0.5 rounded-sm bg-slate-900 border border-amber-400/40 font-mono-hud text-[10px] text-amber-200 hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-1 font-mono-hud text-xs text-slate-100 font-semibold">
                  {activeGuidance.targetLabel}
                </div>
                <div className="mt-0.5 font-mono-hud text-[10px] text-amber-200/90">
                  {activeGuidance.advisoryText}
                </div>
              </div>
            )}

            {/* Selected Marker Inspector */}
            {selectedMarker && (
              <div className="border border-sky-400/45 rounded-sm p-3 bg-[#0c1830]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-xs font-bold uppercase text-sky-200">
                      {selectedMarker.label}
                    </div>
                    <div className="font-mono-hud text-[10px] text-slate-400 uppercase mt-0.5">
                      {selectedMarker.discoveryState
                        ? `Status: ${selectedMarker.discoveryState}`
                        : FILTER_LABELS[selectedMarker.filterCategory]}
                      {' · '}X:{Math.round(selectedMarker.position.x)} Z:
                      {Math.round(selectedMarker.position.z)}
                    </div>
                  </div>
                  {selectedMarker.isPlayerMarker && (
                    <button
                      type="button"
                      data-testid="map-delete-selected-marker"
                      onClick={() => {
                        onRemovePlayerMarker(selectedMarker.id);
                        setSelectedMarkerId(null);
                        setRevision((r) => r + 1);
                      }}
                      aria-label="Remove marker"
                      className="p-1.5 rounded-sm bg-rose-950/60 border border-rose-500/40 text-rose-300 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {selectedMarker.subtitle && (
                  <p className="mt-2 font-mono-hud text-[11px] text-slate-300 leading-relaxed">
                    {selectedMarker.subtitle}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="map-guide-selected"
                    disabled={!canUseGuidance}
                    onClick={() =>
                      onRequestGuidance({
                        targetId: selectedMarker.id,
                        targetLabel: selectedMarker.label,
                        targetPosition: selectedMarker.position,
                        layer: selectedMarker.layer,
                      })
                    }
                    className={`flex-1 py-1.5 px-2.5 rounded-sm font-mono-hud text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
                      canUseGuidance
                        ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050914]'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {canUseGuidance
                      ? 'Set Temporary Guidance'
                      : 'Guidance Off (Immersive)'}
                  </button>
                </div>
              </div>
            )}

            {/* Place Custom Player Marker */}
            <form
              onSubmit={handleCreateMarker}
              className="border border-slate-700/70 rounded-sm p-3 bg-[#0a1428] flex flex-col gap-2"
            >
              <div className="font-display text-xs font-bold uppercase tracking-[0.08em] text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Add Astronaut Marker</span>
              </div>
              <input
                type="text"
                data-testid="map-marker-input"
                value={markerLabel}
                onChange={(e) => setMarkerLabel(e.target.value)}
                maxLength={32}
                placeholder="Label (e.g. Crystal Ridge)"
                className="w-full bg-[#060b16] border border-slate-700 rounded-sm px-2.5 py-1.5 font-mono-hud text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                data-testid="map-marker-submit"
                className="w-full py-2 rounded-sm bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-mono-hud text-[11px] font-semibold uppercase cursor-pointer"
              >
                Place Marker at{' '}
                {pickedCoord
                  ? `X:${pickedCoord.x} Z:${pickedCoord.z}`
                  : 'Current Position'}
              </button>
            </form>

            {/* Known Sites & Player Markers List */}
            <div className="border border-slate-700/70 rounded-sm p-3 bg-[#0a1428] flex flex-col gap-2">
              <div className="font-display text-xs font-bold uppercase tracking-[0.08em] text-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  <span>Charted Entries ({snapshot.markers.length})</span>
                </span>
              </div>
              {snapshot.markers.length === 0 ? (
                <p className="font-mono-hud text-[11px] text-slate-400">
                  No charted markers match active filters on this layer. Explore and scan to populate the map.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {snapshot.markers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedMarkerId(m.id);
                        setCenterX(m.position.x);
                        setCenterZ(m.position.z);
                      }}
                      className={`text-left px-2.5 py-1.5 rounded-sm border font-mono-hud text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        selectedMarkerId === m.id
                          ? 'bg-sky-950/60 border-sky-400 text-white'
                          : 'bg-[#070e1d] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="truncate">{m.label}</span>
                      <span className="text-[9px] uppercase text-slate-400 shrink-0">
                        {m.isPlayerMarker
                          ? 'Marker'
                          : m.discoveryState ?? FILTER_LABELS[m.filterCategory]}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Clear Map Legend */}
            <div className="border border-slate-800 rounded-sm p-3 bg-[#060c18] font-mono-hud text-[10px] text-slate-400 space-y-1.5">
              <div className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-slate-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                <span>Legend</span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-400 inline-block" />
                  Surveyed Silhouette
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[1px] bg-sky-400 inline-block" />
                  Confirmed Site
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[1px] bg-cyan-400 ring-1 ring-cyan-300 inline-block" />
                  Investigated / Signal
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rotate-45 bg-amber-400 inline-block" />
                  Player Marker
                </span>
              </div>
              <div className="pt-1 border-t border-slate-800/80 text-slate-500 flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>Unexplored regions remain uncharted until surveyed.</span>
              </div>
              <button
                type="button"
                onClick={handleRecenter}
                className="mt-1 inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset View</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
