import type { MessageKey } from './i18n';

/**
 * Jobs and pay (TASK-071).
 *
 * The character works all the time, while the player plays and while the player is away. The
 * database measures the time and pays; this file is display copy of the job migrations, and
 * `jobs.test.ts` fails when they differ.
 */

/** One game month in real seconds: 72 hours. Each completed month is paid at once. */
export const GAME_MONTH_SECONDS = 72 * 3600;
/** One absence adds at most this long. */
export const MAX_ABSENCE_SECONDS = 24 * 3600;
/** How often the room reports a connected player, and so the longest wait to see a payslip. */
export const WORK_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const CAREER_IDS = [
  'hospitality',
  'retail',
  'construction',
  'health',
  'education',
  'technology',
] as const;
export type CareerId = (typeof CAREER_IDS)[number];

export const JOB_LEVELS = [1, 2, 3, 4, 5] as const;
export type JobLevel = (typeof JOB_LEVELS)[number];

export interface JobLevelDefinition {
  readonly level: JobLevel;
  /** Net pay of one game month, in coins (euro cents). */
  readonly netMonthCoins: number;
  /** Gems to buy the next position (TASK-072), the only way to get it; `null` at the top. */
  readonly promotionGems: number | null;
  readonly titleKey: MessageKey;
}

export interface CareerDefinition {
  readonly id: CareerId;
  readonly nameKey: MessageKey;
  readonly levels: readonly JobLevelDefinition[];
}

/** `euros` is the net month per level; `gems` is the price of each promotion. */
function career(
  id: CareerId,
  euros: readonly [number, number, number, number, number],
  gems: readonly [number, number, number, number],
): CareerDefinition {
  return {
    id,
    nameKey: `job.career.${id}`,
    levels: JOB_LEVELS.map((level, index) => ({
      level,
      netMonthCoins: euros[index]! * 100,
      promotionGems: gems[index] ?? null,
      titleKey: `job.title.${id}.${level}`,
    })),
  };
}

/**
 * The trade-off is on purpose: hospitality and shops pay more at first and promote for few gems;
 * health, education and technology start low, cost more gems and end higher.
 */
export const CAREERS: readonly CareerDefinition[] = [
  career('hospitality', [1500, 1620, 1800, 2100, 2500], [10, 10, 20, 30]),
  career('retail', [1450, 1560, 1750, 2150, 2700], [10, 20, 20, 30]),
  career('construction', [1550, 1750, 2000, 2350, 2800], [10, 20, 30, 40]),
  career('health', [1450, 1600, 2200, 2700, 3500], [20, 30, 40, 60]),
  career('education', [1450, 1600, 2100, 2350, 2800], [20, 30, 40, 50]),
  career('technology', [1400, 1800, 2400, 3100, 4200], [20, 30, 50, 70]),
];

export function isCareerId(value: unknown): value is CareerId {
  return typeof value === 'string' && (CAREER_IDS as readonly string[]).includes(value);
}

export function getCareer(id: CareerId): CareerDefinition {
  return CAREERS.find((entry) => entry.id === id)!;
}

export function getJobLevel(id: CareerId, level: number): JobLevelDefinition | undefined {
  return getCareer(id).levels.find((entry) => entry.level === level);
}
