/**
 * LOST IN ORBIT — UNIFIED NOTIFICATION ARCHITECTURE CONTRACT (STAGE UI-1 -> UI-3)
 *
 * Pure TypeScript specification and scheduling helpers for the unified UI-3
 * notification manager. Ensures:
 * - Zero routine notifications in the central 35%-65% gameplay reticle region
 * - Reserved non-overlapping edge/corner regions per category
 * - Priority ordering, duplicate suppression, expiration, and critical persistence
 * - Pause/resume timer freezing and screen-reader politeness routing
 */

export type NotificationCategory =
  | 'toast'
  | 'mission'
  | 'discovery'
  | 'critical'
  | 'communication'
  | 'cinematic';

export type NotificationRegion =
  | 'bottom-left-rail'
  | 'top-left-mission'
  | 'top-right-discovery'
  | 'top-center-alert'
  | 'bottom-center-comms'
  | 'center-cinematic';

export type NotificationPriority = 1 | 2 | 3 | 4 | 5;

export interface NotificationRegionPolicy {
  category: NotificationCategory;
  region: NotificationRegion;
  priority: NotificationPriority;
  maxVisible: number;
  defaultDurationMs: number | null; // null = persists until resolved or acknowledged
  requiresExplicitResolution: boolean;
  blocksCenterGameplay: boolean;
  ariaLive: 'polite' | 'assertive';
  ariaRole: 'status' | 'alert';
}

export const NOTIFICATION_REGION_POLICIES: Readonly<
  Record<NotificationCategory, NotificationRegionPolicy>
> = {
  toast: {
    category: 'toast',
    region: 'bottom-left-rail',
    priority: 1,
    maxVisible: 3,
    defaultDurationMs: 3200,
    requiresExplicitResolution: false,
    blocksCenterGameplay: false,
    ariaLive: 'polite',
    ariaRole: 'status',
  },
  mission: {
    category: 'mission',
    region: 'top-left-mission',
    priority: 2,
    maxVisible: 2,
    defaultDurationMs: 4800,
    requiresExplicitResolution: false,
    blocksCenterGameplay: false,
    ariaLive: 'polite',
    ariaRole: 'status',
  },
  discovery: {
    category: 'discovery',
    region: 'top-right-discovery',
    priority: 3,
    maxVisible: 2,
    defaultDurationMs: 5500,
    requiresExplicitResolution: false,
    blocksCenterGameplay: false,
    ariaLive: 'polite',
    ariaRole: 'status',
  },
  communication: {
    category: 'communication',
    region: 'bottom-center-comms',
    priority: 3,
    maxVisible: 1,
    defaultDurationMs: 6500,
    requiresExplicitResolution: false,
    blocksCenterGameplay: false,
    ariaLive: 'polite',
    ariaRole: 'status',
  },
  critical: {
    category: 'critical',
    region: 'top-center-alert',
    priority: 4,
    maxVisible: 2,
    defaultDurationMs: null,
    requiresExplicitResolution: true,
    blocksCenterGameplay: false,
    ariaLive: 'assertive',
    ariaRole: 'alert',
  },
  cinematic: {
    category: 'cinematic',
    region: 'center-cinematic',
    priority: 5,
    maxVisible: 1,
    defaultDurationMs: null,
    requiresExplicitResolution: true,
    blocksCenterGameplay: true,
    ariaLive: 'polite',
    ariaRole: 'status',
  },
} as const;

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  body?: string;
  metadata?: string;
  dedupeKey?: string;
  createdAtMs: number;
  remainingMs: number | null;
  repeatCount: number;
  acknowledged: boolean;
  resolved: boolean;
  conditionActive?: boolean;
}

export const DUPLICATE_SUPPRESSION_WINDOW_MS = 4000;

export function selectNotificationRegion(
  category: NotificationCategory
): NotificationRegion {
  return NOTIFICATION_REGION_POLICIES[category].region;
}

export function shouldSuppressDuplicate(
  existing: ReadonlyArray<NotificationItem>,
  incomingDedupeKey: string | undefined,
  nowMs: number,
  windowMs: number = DUPLICATE_SUPPRESSION_WINDOW_MS
): NotificationItem | null {
  if (!incomingDedupeKey) return null;
  for (const item of existing) {
    if (
      item.dedupeKey === incomingDedupeKey &&
      !item.resolved &&
      nowMs - item.createdAtMs <= windowMs
    ) {
      return item;
    }
  }
  return null;
}

export function scheduleRegionNotifications(
  items: ReadonlyArray<NotificationItem>,
  category: NotificationCategory
): NotificationItem[] {
  const policy = NOTIFICATION_REGION_POLICIES[category];
  return items
    .filter((item) => item.category === category && !item.resolved)
    .filter((item) => {
      if (category === 'critical') {
        return item.conditionActive !== false && !item.acknowledged;
      }
      return item.remainingMs === null || item.remainingMs > 0;
    })
    .sort((a, b) => {
      const pa = NOTIFICATION_REGION_POLICIES[a.category].priority;
      const pb = NOTIFICATION_REGION_POLICIES[b.category].priority;
      if (pa !== pb) return pb - pa;
      return b.createdAtMs - a.createdAtMs;
    })
    .slice(0, policy.maxVisible);
}

export function tickNotifications(
  items: ReadonlyArray<NotificationItem>,
  elapsedMs: number,
  isPaused: boolean
): NotificationItem[] {
  if (isPaused || elapsedMs <= 0) {
    return items.map((item) => ({ ...item }));
  }

  return items
    .map((item) => {
      if (item.category === 'critical' || item.remainingMs === null) {
        return { ...item };
      }
      const nextRemaining = Math.max(0, item.remainingMs - elapsedMs);
      return {
        ...item,
        remainingMs: nextRemaining,
        resolved: nextRemaining <= 0 ? true : item.resolved,
      };
    })
    .filter((item) => !item.resolved);
}
