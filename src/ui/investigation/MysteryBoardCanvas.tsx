/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  GitBranch,
  Link2,
  Lock,
  Pin,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { EvidenceCategory } from '../../story/campaign/CampaignTypes';
import {
  EVIDENCE_RELATION_LABELS,
  type EvidenceConnectionEdge,
  type EvidenceRelationType,
  type MysteryBoardNodeHudView,
} from '../../story/investigation';

interface MysteryBoardCanvasProps {
  nodes: readonly MysteryBoardNodeHudView[];
  edges: readonly EvidenceConnectionEdge[];
  selectedEvidenceId: string | null;
  linkSourceId: string | null;
  linkRelation: EvidenceRelationType;
  onSelectEvidence: (id: string) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onResetLayout: () => void;
  onStartLinkFrom: (id: string | null) => void;
  onChangeLinkRelation: (relation: EvidenceRelationType) => void;
  onAttemptLink: (fromId: string, toId: string, relation: EvidenceRelationType) => void;
}

type CategoryFilter = 'all' | 'recovered' | EvidenceCategory;

const RELATION_OPTIONS: EvidenceRelationType[] = [
  'LINKS_SIGNAL',
  'SUPPORTS',
  'CONFIRMS',
  'EXPLAINS',
  'LOCATES_STRUCTURE',
  'CONTRADICTS',
];

const STATUS_BADGE_MAP = {
  UNDISCOVERED: {
    label: 'LOCKED',
    cardClass: 'bg-[#060a16] border-slate-800 text-slate-500',
    tagClass: 'text-slate-500 border-slate-800 bg-[#050812]',
  },
  RECOVERED: {
    label: 'RECOVERED',
    cardClass: 'bg-[#0a1324] border-amber-500/60 text-amber-100',
    tagClass: 'text-amber-300 border-amber-500/40 bg-amber-950/30',
  },
  ANALYZED: {
    label: 'ANALYZED',
    cardClass: 'bg-[#091728] border-cyan-400/70 text-cyan-100',
    tagClass: 'text-cyan-300 border-cyan-400/45 bg-cyan-950/35',
  },
  CONNECTED: {
    label: 'LINKED',
    cardClass: 'bg-[#081b24] border-emerald-400/75 text-emerald-100',
    tagClass: 'text-emerald-300 border-emerald-400/45 bg-emerald-950/35',
  },
} as const;

export const MysteryBoardCanvas: React.FC<MysteryBoardCanvasProps> = ({
  nodes,
  edges,
  selectedEvidenceId,
  linkSourceId,
  linkRelation,
  onSelectEvidence,
  onMoveNode,
  onResetLayout,
  onStartLinkFrom,
  onChangeLinkRelation,
  onAttemptLink,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [zoom, setZoom] = useState<number>(1);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{
    id: string;
    moved: boolean;
    startClientX: number;
    startClientY: number;
  } | null>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const filteredNodes = useMemo(() => {
    return nodes.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'recovered') return n.status !== 'UNDISCOVERED';
      return n.category === filter;
    });
  }, [nodes, filter]);

  const visibleNodeIds = useMemo(
    () => new Set(filteredNodes.map((n) => n.id)),
    [filteredNodes]
  );

  const handleNodePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    node: MysteryBoardNodeHudView
  ) => {
    if (e.button !== 0 || linkSourceId) return;
    draggingRef.current = {
      id: node.id,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleNodePointerMove = (
    e: React.PointerEvent<HTMLButtonElement>,
    node: MysteryBoardNodeHudView
  ) => {
    const drag = draggingRef.current;
    if (!drag || drag.id !== node.id || !surfaceRef.current) return;
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (dist > 4) {
      drag.moved = true;
      const rect = surfaceRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;
      onMoveNode(node.id, xPct, yPct);
    }
  };

  const handleNodePointerUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    node: MysteryBoardNodeHudView
  ) => {
    const drag = draggingRef.current;
    if (drag && drag.id === node.id) {
      draggingRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (drag.moved) return;
    }

    if (linkSourceId) {
      if (linkSourceId === node.id) {
        onStartLinkFrom(null);
      } else {
        onAttemptLink(linkSourceId, node.id, linkRelation);
      }
      return;
    }
    onSelectEvidence(node.id);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#050814]">
      {/* Board Controls & Filter Bar */}
      <div className="px-3 py-2 border-b border-slate-800 bg-[#070d1b] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['all', 'All'],
              ['recovered', 'Recovered'],
              ['signal', 'Signal'],
              ['expedition', 'Expedition'],
              ['research', 'Research'],
              ['environmental', 'Env'],
              ['biological', 'Bio'],
              ['navigation', 'Nav'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-testid={`mystery-filter-${key}`}
              onClick={() => setFilter(key)}
              className={`px-2 py-1 text-[11px] font-mono-hud rounded-sm border transition cursor-pointer ${
                filter === key
                  ? 'border-cyan-400 bg-cyan-950/70 text-cyan-100 font-semibold'
                  : 'border-slate-700/80 bg-[#050814] text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom out board"
            onClick={() => setZoom((z) => Math.max(0.55, Math.round((z - 0.15) * 100) / 100))}
            className="w-7 h-7 rounded-sm border border-slate-700 bg-[#081020] hover:border-cyan-400/60 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="font-mono-hud text-[10px] text-slate-300 tabular-nums w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in board"
            onClick={() => setZoom((z) => Math.min(1.45, Math.round((z + 0.15) * 100) / 100))}
            className="w-7 h-7 rounded-sm border border-slate-700 bg-[#081020] hover:border-cyan-400/60 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              onResetLayout();
            }}
            data-testid="mystery-reset-layout"
            className="h-7 px-2 rounded-sm border border-slate-700 bg-[#081020] hover:border-cyan-400/60 text-[10px] font-mono-hud text-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Active Link Builder Ribbon */}
      {linkSourceId && (
        <div
          data-testid="mystery-link-banner"
          className="px-3 py-2 border-b border-cyan-500/40 bg-cyan-950/40 flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 text-xs text-cyan-100">
            <Link2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
            <span>
              Linking from{' '}
              <strong className="font-mono-hud">
                {nodeMap.get(linkSourceId)?.code ?? linkSourceId}
              </strong>{' '}
              — select target node on the board
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="text-[10px] font-mono-hud uppercase text-cyan-300">
              Relation:
              <select
                value={linkRelation}
                onChange={(e) => onChangeLinkRelation(e.target.value as EvidenceRelationType)}
                className="ml-1.5 px-2 py-1 rounded-sm bg-[#060c1a] border border-cyan-500/40 text-cyan-100 text-[11px]"
              >
                {RELATION_OPTIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {EVIDENCE_RELATION_LABELS[rel]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => onStartLinkFrom(null)}
              className="px-2 py-1 rounded-sm border border-slate-600 bg-[#091124] text-[10px] font-mono-hud text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Spatial Canvas Viewport */}
      <div className="flex-1 min-h-0 overflow-auto p-3 bg-[#040712]">
        <div
          style={{
            width: `${Math.round(1080 * zoom)}px`,
            height: `${Math.round(520 * zoom)}px`,
          }}
          className="relative shrink-0"
        >
          <div
            ref={surfaceRef}
            data-testid="mystery-board-canvas"
            style={{
              width: '1080px',
              height: '520px',
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              backgroundImage:
                'linear-gradient(to right, rgba(30,41,59,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,41,59,0.28) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
            className="relative rounded-sm border border-slate-800 bg-[#060a16]"
          >
            {/* Subtle Chronological Act Guides */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-2 px-6 grid grid-cols-4 pointer-events-none font-mono-hud text-[9px] uppercase tracking-[0.14em] text-slate-500/85"
            >
              <span>Act I · Crash & Beacon</span>
              <span>Act II · Helios & Crystals</span>
              <span>Act III · Subglacial Depth</span>
              <span className="text-right pr-2">Act IV · Orbital Return</span>
            </div>
            {/* Connection Edges SVG Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {edges.map((edge) => {
                if (!visibleNodeIds.has(edge.fromId) || !visibleNodeIds.has(edge.toId)) {
                  return null;
                }
                const fromNode = nodeMap.get(edge.fromId);
                const toNode = nodeMap.get(edge.toId);
                if (!fromNode || !toNode) return null;
                const isHighlighted =
                  selectedEvidenceId === edge.fromId || selectedEvidenceId === edge.toId;
                return (
                  <line
                    key={edge.id}
                    x1={fromNode.position.x}
                    y1={fromNode.position.y}
                    x2={toNode.position.x}
                    y2={toNode.position.y}
                    stroke={isHighlighted ? '#34d399' : '#0891b2'}
                    strokeWidth={isHighlighted ? 0.55 : 0.35}
                    strokeOpacity={isHighlighted ? 0.95 : 0.6}
                  />
                );
              })}
            </svg>

            {/* Edge Midpoint Relation Labels */}
            {edges.map((edge) => {
              if (!visibleNodeIds.has(edge.fromId) || !visibleNodeIds.has(edge.toId)) {
                return null;
              }
              const fromNode = nodeMap.get(edge.fromId);
              const toNode = nodeMap.get(edge.toId);
              if (!fromNode || !toNode) return null;
              const mx = (fromNode.position.x + toNode.position.x) / 2;
              const my = (fromNode.position.y + toNode.position.y) / 2;
              return (
                <div
                  key={`lbl_${edge.id}`}
                  style={{ left: `${mx}%`, top: `${my}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none px-1.5 py-0.5 rounded-sm bg-[#050b16] border border-emerald-500/40 font-mono-hud text-[8px] uppercase tracking-wider text-emerald-300 whitespace-nowrap"
                >
                  {EVIDENCE_RELATION_LABELS[edge.relationType]}
                </div>
              );
            })}

            {/* Spatial Evidence Nodes */}
            {filteredNodes.map((node) => {
              const isSelected = selectedEvidenceId === node.id;
              const isLinkSource = linkSourceId === node.id;
              const meta = STATUS_BADGE_MAP[node.status];
              const StatusIcon =
                node.status === 'UNDISCOVERED'
                  ? Lock
                  : node.status === 'RECOVERED'
                    ? Search
                    : node.status === 'ANALYZED'
                      ? FlaskConical
                      : GitBranch;

              return (
                <button
                  key={node.id}
                  type="button"
                  data-testid={`mystery-node-${node.id}`}
                  data-status={node.status}
                  style={{
                    left: `${node.position.x}%`,
                    top: `${node.position.y}%`,
                  }}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onPointerMove={(e) => handleNodePointerMove(e, node)}
                  onPointerUp={(e) => handleNodePointerUp(e, node)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-[136px] p-2 rounded-sm border text-left transition cursor-pointer select-none ${
                    meta.cardClass
                  } ${
                    isLinkSource
                      ? 'ring-2 ring-cyan-400 border-cyan-300'
                      : isSelected
                        ? 'ring-2 ring-amber-400 border-amber-300 z-10'
                        : 'hover:border-cyan-400/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-mono-hud text-[9px] font-semibold tracking-wider text-slate-400 tabular-nums">
                      {node.code} · CH{String(node.discoveryChapterNumber).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1">
                      {node.pinned && (
                        <Pin className="w-2.5 h-2.5 text-amber-300" aria-hidden="true" />
                      )}
                      <StatusIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold leading-tight line-clamp-2 min-h-[26px]">
                    {node.displayTitle}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span
                      className={`px-1 py-0.5 rounded-sm border font-mono-hud text-[8px] tracking-wider uppercase ${meta.tagClass}`}
                    >
                      {meta.label}
                    </span>
                    {node.status === 'CONNECTED' && (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
