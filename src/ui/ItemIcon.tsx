import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { ItemId } from '../gameplay/inventory/ItemTypes';
import { VoxelBlockType } from '../world/VoxelTypes';

const VOXEL_PALETTE: Record<
  VoxelBlockType,
  { top: string; left: string; right: string; accent?: string }
> = {
  [VoxelBlockType.AIR]: { top: '#1e293b', left: '#0f172a', right: '#0f172a' },
  [VoxelBlockType.REGOLITH]: {
    top: '#6e7496',
    left: '#4a506b',
    right: '#393e56',
    accent: '#b88356',
  },
  [VoxelBlockType.BASALT]: {
    top: '#52596e',
    left: '#3c4254',
    right: '#2d3242',
  },
  [VoxelBlockType.OBSIDIAN]: {
    top: '#322f4d',
    left: '#211f36',
    right: '#171628',
    accent: '#62568e',
  },
  [VoxelBlockType.CRYSTAL_ORE]: {
    top: '#3b4259',
    left: '#2b3145',
    right: '#202536',
    accent: '#22d3ee',
  },
  [VoxelBlockType.CRATER_DUST]: {
    top: '#a87259',
    left: '#875742',
    right: '#6b4332',
  },
  [VoxelBlockType.ALLOY_PLATE]: {
    top: '#8a97ab',
    left: '#647287',
    right: '#4b576b',
    accent: '#d97706',
  },
};

function VoxelSwatchSvg({
  blockType,
  size,
}: {
  blockType: VoxelBlockType;
  size: number;
}) {
  const c = VOXEL_PALETTE[blockType] ?? VOXEL_PALETTE[VoxelBlockType.BASALT];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 26 26"
      fill="none"
      aria-hidden="true"
    >
      <polygon points="13,3 22,8 13,13 4,8" fill={c.top} />
      <polygon points="4,8 13,13 13,23 4,18" fill={c.left} />
      <polygon points="22,8 13,13 13,23 22,18" fill={c.right} />
      {c.accent && (
        <>
          <rect x="11" y="6.5" width="2.4" height="2.4" fill={c.accent} />
          <rect x="15.5" y="14.5" width="2.5" height="2.5" fill={c.accent} />
          <rect x="7.5" y="13.5" width="2.2" height="2.2" fill={c.accent} />
        </>
      )}
      <polygon
        points="13,3 22,8 22,18 13,23 4,18 4,8"
        stroke="#050814"
        strokeWidth="1.2"
        strokeOpacity="0.65"
        fill="none"
      />
    </svg>
  );
}

/**
 * Shared procedural SVG item icon component for both world voxel blocks and crafted survival items.
 */
export function ItemIcon({
  itemId,
  size = 26,
}: {
  itemId: ItemId;
  size?: number;
}) {
  const def = getItemDefinition(itemId);

  if (def.placeableBlock !== undefined) {
    return <VoxelSwatchSvg blockType={def.placeableBlock} size={size} />;
  }

  if (itemId === ItemId.OXYGEN_CANISTER) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="10.5" y="3" width="5" height="2.5" rx="1" fill="#94a3b8" />
        <rect x="8" y="6" width="10" height="16.5" rx="3.2" fill="#0284c7" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="8.8" y="10.5" width="8.4" height="5" fill="#e0f2fe" />
        <text
          x="13"
          y="14.5"
          textAnchor="middle"
          fontSize="4.6"
          fontWeight="700"
          fill="#0c4a6e"
          fontFamily="monospace"
        >
          O2
        </text>
      </svg>
    );
  }

  if (itemId === ItemId.MED_GEL_PATCH) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4" y="6" width="18" height="14" rx="2.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="11.2" y="8.5" width="3.6" height="9" rx="0.8" fill="#10b981" />
        <rect x="8.5" y="11.2" width="9" height="3.6" rx="0.8" fill="#10b981" />
      </svg>
    );
  }

  if (itemId === ItemId.PORTABLE_LIGHT) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <polygon points="13,3.5 18.5,11 13,16.5 7.5,11" fill="#fde047" stroke="#f59e0b" strokeWidth="1.2" />
        <rect x="8" y="16.5" width="10" height="5.5" rx="1.2" fill="#64748b" stroke="#0f172a" strokeWidth="1.1" />
        <line x1="13" y1="7" x2="13" y2="13" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (itemId === ItemId.STANDARD_O2_TANK || itemId === ItemId.IMPROVED_O2_TANK) {
    const isImproved = itemId === ItemId.IMPROVED_O2_TANK;
    const bodyColor = isImproved ? '#f59e0b' : '#38bdf8';
    const bandColor = isImproved ? '#fef3c7' : '#bae6fd';
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="5.5" y="6" width="6.2" height="16" rx="2.6" fill={bodyColor} stroke="#0f172a" strokeWidth="1.1" />
        <rect x="14.3" y="6" width="6.2" height="16" rx="2.6" fill={bodyColor} stroke="#0f172a" strokeWidth="1.1" />
        <rect x="7" y="3.5" width="12" height="2.6" rx="1" fill="#94a3b8" />
        <rect x="6.2" y="12" width="4.8" height="2.8" fill={bandColor} />
        <rect x="15" y="12" width="4.8" height="2.8" fill={bandColor} />
      </svg>
    );
  }

  if (itemId === ItemId.POWER_CELL) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="9.5" y="3" width="7" height="2.4" rx="0.8" fill="#94a3b8" />
        <rect x="6.5" y="5.5" width="13" height="17" rx="2" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.3" />
        <rect x="8.8" y="8" width="8.4" height="3.2" rx="0.6" fill="#f59e0b" />
        <rect x="8.8" y="12.4" width="8.4" height="3.2" rx="0.6" fill="#38bdf8" />
        <rect x="8.8" y="16.8" width="8.4" height="3.2" rx="0.6" fill="#38bdf8" />
      </svg>
    );
  }

  if (itemId === ItemId.LIFE_SUPPORT_FILTER) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="5.5" y="5" width="15" height="16" rx="2.5" fill="#0f172a" stroke="#10b981" strokeWidth="1.4" />
        <line x1="8.5" y1="8.5" x2="17.5" y2="8.5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="8.5" y1="13" x2="17.5" y2="13" stroke="#10b981" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="8.5" y1="17.5" x2="17.5" y2="17.5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (itemId === ItemId.ELECTRONIC_COMPONENTS) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4" y="5" width="18" height="16" rx="2" fill="#0f2922" stroke="#10b981" strokeWidth="1.3" />
        <rect x="9" y="9" width="8" height="8" rx="1" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.1" />
        <line x1="6.5" y1="8" x2="9" y2="8" stroke="#f59e0b" strokeWidth="1.3" />
        <line x1="6.5" y1="13" x2="9" y2="13" stroke="#f59e0b" strokeWidth="1.3" />
        <line x1="6.5" y1="18" x2="9" y2="18" stroke="#f59e0b" strokeWidth="1.3" />
        <line x1="17" y1="10" x2="19.5" y2="10" stroke="#38bdf8" strokeWidth="1.3" />
        <line x1="17" y1="16" x2="19.5" y2="16" stroke="#38bdf8" strokeWidth="1.3" />
      </svg>
    );
  }

  if (itemId === ItemId.COMMS_RELAY_MODULE) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <path d="M7 18 C7 11, 19 11, 19 18 Z" fill="#334155" stroke="#38bdf8" strokeWidth="1.3" />
        <line x1="13" y1="12" x2="13" y2="6.5" stroke="#e2e8f0" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="13" cy="5.5" r="2" fill="#38bdf8" />
        <path d="M9 5.5 A5 5 0 0 1 17 5.5" stroke="#f59e0b" strokeWidth="1.2" fill="none" />
        <rect x="7" y="18" width="12" height="4" rx="1" fill="#475569" stroke="#0f172a" strokeWidth="1.1" />
      </svg>
    );
  }

  if (itemId === ItemId.RESEARCH_DATA_CORE) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <polygon points="13,3 21,7.5 21,18.5 13,23 5,18.5 5,7.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
        <polygon points="13,7 17.5,9.5 17.5,16.5 13,19 8.5,16.5 8.5,9.5" fill="#0284c7" fillOpacity="0.6" />
        <circle cx="13" cy="13" r="2.2" fill="#e0f2fe" />
      </svg>
    );
  }

  if (itemId === ItemId.SUBGLACIAL_CRYSTAL) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <polygon points="13,2.5 19.5,9.5 16.5,22 9.5,22 6.5,9.5" fill="#0891b2" stroke="#67e8f9" strokeWidth="1.4" />
        <polygon points="13,5 16.5,10 14.5,19 11.5,19 9.5,10" fill="#a5f3fc" fillOpacity="0.55" />
        <line x1="13" y1="2.5" x2="13" y2="22" stroke="#ecfeff" strokeWidth="1.1" strokeOpacity="0.7" />
      </svg>
    );
  }

  if (itemId === ItemId.NAVIGATION_COMPONENT) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4.5" y="5.5" width="17" height="15" rx="2" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.4" />
        <circle cx="13" cy="13" r="4.2" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.3" />
        <polygon points="13,9.6 15.2,13 13,16.4 10.8,13" fill="#f59e0b" />
      </svg>
    );
  }

  if (itemId === ItemId.DEEP_SIGNAL_DATA) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4" y="4.5" width="18" height="17" rx="2.5" fill="#091529" stroke="#22d3ee" strokeWidth="1.4" />
        <path d="M6.5 13 H9.5 L11.5 8.5 L14 17.5 L16 11.5 L17.5 13 H19.5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (itemId === ItemId.LOST_NAVIGATION_CORE) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="13" cy="13" r="9" fill="#0c192c" stroke="#f59e0b" strokeWidth="1.5" />
        <circle cx="13" cy="13" r="5.5" fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 2" />
        <circle cx="13" cy="13" r="2.6" fill="#fbbf24" />
      </svg>
    );
  }

  if (itemId === ItemId.PROPULSION_COMPONENT) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="8.5" y="4" width="9" height="6" rx="1.4" fill="#64748b" stroke="#0f172a" strokeWidth="1.1" />
        <polygon points="7.5,10 18.5,10 21,19 5,19" fill="#334155" stroke="#f59e0b" strokeWidth="1.3" />
        <polygon points="9.5,19 16.5,19 14.5,23.5 11.5,23.5" fill="#fb923c" />
        <circle cx="13" cy="14.5" r="2" fill="#38bdf8" />
      </svg>
    );
  }

  if (itemId === ItemId.FUEL_CELL) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="7" y="4.5" width="12" height="17.5" rx="2.4" fill="#0c1e36" stroke="#22d3ee" strokeWidth="1.4" />
        <rect x="9.5" y="2.5" width="7" height="2.4" rx="0.8" fill="#f59e0b" />
        <rect x="9.2" y="8" width="7.6" height="10.5" rx="1" fill="#0284c7" fillOpacity="0.65" />
        <polygon points="13.8,9.2 10.6,13.5 13.1,13.5 12.2,17.3 15.4,12.8 12.9,12.8" fill="#fef08a" />
      </svg>
    );
  }

  if (itemId === ItemId.LAUNCH_CONTROL_MODULE) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
      >
        <rect x="3.5" y="5" width="19" height="16" rx="2.2" fill="#101c33" stroke="#38bdf8" strokeWidth="1.4" />
        <rect x="6" y="7.5" width="14" height="6.5" rx="1" fill="#082f49" />
        <path d="M8 12 L11 9.5 L14 11.5 L18 8.5" stroke="#2dd4bf" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="8" cy="17.5" r="1.5" fill="#f59e0b" />
        <circle cx="13" cy="17.5" r="1.5" fill="#10b981" />
        <circle cx="18" cy="17.5" r="1.5" fill="#38bdf8" />
      </svg>
    );
  }

  // Reinforced Suit Seal
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 26 26"
      fill="none"
      aria-hidden="true"
    >
      <polygon
        points="13,3 21,6.5 20,15 13,22.5 6,15 5,6.5"
        fill="#334155"
        stroke="#38bdf8"
        strokeWidth="1.5"
      />
      <polygon points="13,7 17.5,9.2 16.8,14.5 13,18.5 9.2,14.5 8.5,9.2" fill="#0ea5e9" fillOpacity="0.45" />
    </svg>
  );
}
