/**
 * Remembers in this browser how WebGPU ended, so a graphics card that keeps failing is not tried
 * again on every visit (TASK-105).
 *
 * A session writes a mark before WebGPU starts and removes it when the page is left or hidden. A mark
 * whose tab is gone therefore belongs to a tab that died while it was drawing. A lock held by each tab
 * tells a dead one from another that is still open. After two failed sessions in a row, WebGL is used
 * for a week. Nothing here says anything about the device, and nothing leaves the browser.
 */

export const HEALTH_KEY = 'the-simsis-renderer-health';
export const WEBGL_MEMORY_MS = 7 * 24 * 60 * 60 * 1000;
const LOCK_PREFIX = 'the-simsis-renderer-';

interface HealthRecord {
  /** Sessions that started WebGPU; the last one is the number of the newest. */
  sessions: number;
  lastFailed: number | null;
  /** Sessions that are drawing with WebGPU right now, or died doing it. */
  open: readonly number[];
  webglUntil: number | null;
}

export interface HealthSession {
  /** WebGPU failed in this session. */
  fail(): void;
  /** WebGPU stopped for another reason. */
  close(): void;
}

export interface HealthEnvironment {
  readonly storage: () => Pick<Storage, 'getItem' | 'setItem'>;
  readonly now: () => number;
  readonly locks?: Pick<LockManager, 'request' | 'query'> | undefined;
  /** Calls back with whether the page is on screen, whenever that changes. */
  readonly watchPage: (onChange: (isShown: boolean) => void) => void;
  readonly isShown: () => boolean;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function parseRecord(text: string | null): HealthRecord {
  let saved: Partial<Record<keyof HealthRecord, unknown>> = {};
  try {
    saved = (JSON.parse(text ?? '{}') as typeof saved | null) ?? {};
  } catch {
    // Not ours any more: start again.
  }
  return {
    sessions: isCount(saved.sessions) ? saved.sessions : 0,
    lastFailed: isCount(saved.lastFailed) ? saved.lastFailed : null,
    open: Array.isArray(saved.open) ? saved.open.filter(isCount).slice(-20) : [],
    webglUntil: isCount(saved.webglUntil) ? saved.webglUntil : null,
  };
}

function withFailure(record: HealthRecord, session: number, now: number): HealthRecord {
  const open = record.open.filter((entry) => entry !== session);
  if (record.lastFailed !== null && record.lastFailed === session - 1) {
    return { ...record, open, lastFailed: null, webglUntil: now + WEBGL_MEMORY_MS };
  }
  return { ...record, open, lastFailed: session };
}

const UNTRACKED: HealthSession = { fail: () => undefined, close: () => undefined };

export class RendererHealth {
  private readonly env: HealthEnvironment;
  /** The session of this page. */
  private session: number | null = null;
  /** The start that draws with WebGPU now. An older one that ends late changes nothing. */
  private drawing: object | null = null;

  constructor(env: HealthEnvironment) {
    this.env = env;
  }

  /** Marks the start of WebGPU. `null` means that this browser has to use WebGL for now. */
  async begin(): Promise<HealthSession | null> {
    try {
      return await this.start();
    } catch {
      // Storage or locks are blocked: the game works without a memory.
      return UNTRACKED;
    }
  }

  /** The player chose an engine: whatever happened before does not count. What draws now still does. */
  forget(): void {
    this.update((record) => ({ ...record, lastFailed: null, webglUntil: null }));
  }

  /** WebGPU stopped without a failure. */
  close(): void {
    this.drawing = null;
    this.mark(false);
  }

  private async start(): Promise<HealthSession | null> {
    const { env } = this;
    const alive = await this.liveSessions();
    const now = env.now();
    let record = this.read();
    for (const session of record.open) {
      if (session !== this.session && !alive.has(session)) {
        record = withFailure(record, session, now);
      }
    }
    // One further away than the memory lasts was written with a wrong clock.
    const timeLeft = (record.webglUntil ?? now) - now;
    if (timeLeft <= 0 || timeLeft > WEBGL_MEMORY_MS) record = { ...record, webglUntil: null };
    const isFirst = this.session === null;
    const isBlocked = record.webglUntil !== null;
    if (isFirst && !isBlocked) {
      // The tabs that are open may have higher numbers when the storage was cleared.
      this.session = Math.max(record.sessions, ...alive) + 1;
      record = { ...record, sessions: this.session };
    }
    this.write(record);
    if (isBlocked || this.session === null) return null;
    if (isFirst) {
      env.watchPage((isShown) => this.mark(isShown && this.drawing !== null));
      await this.holdLock(this.session);
    }
    const start = {};
    this.drawing = start;
    this.mark(env.isShown());
    const ifDrawing = (act: () => void) => () => {
      if (this.drawing === start) act();
    };
    return { fail: ifDrawing(() => this.fail()), close: ifDrawing(() => this.close()) };
  }

  private fail(): void {
    const { session } = this;
    if (session === null) return;
    this.drawing = null;
    this.update((record) => withFailure(record, session, this.env.now()));
  }

  /** A hidden tab that the system closes is not a failure, so only a visible one has a mark. */
  private mark(isOpen: boolean): void {
    const { session } = this;
    if (session === null) return;
    this.update((record) => {
      const others = record.open.filter((entry) => entry !== session);
      return { ...record, open: isOpen ? [...others, session] : others };
    });
  }

  private async liveSessions(): Promise<ReadonlySet<number>> {
    const { held = [] } = (await this.env.locks?.query()) ?? {};
    return new Set(
      held
        .filter(({ name }) => name?.startsWith(LOCK_PREFIX))
        .map(({ name }) => Number(name!.slice(LOCK_PREFIX.length))),
    );
  }

  /** Held until the tab closes or dies. Two tabs that open at once may want the same; none waits. */
  private holdLock(session: number): Promise<void> {
    const { locks } = this.env;
    if (!locks) return Promise.resolve();
    return new Promise((resolve, reject) => {
      locks
        .request(`${LOCK_PREFIX}${session}`, { ifAvailable: true }, (lock) => {
          resolve();
          return lock ? new Promise<never>(() => undefined) : undefined;
        })
        .catch(reject);
    });
  }

  private read(): HealthRecord {
    return parseRecord(this.env.storage().getItem(HEALTH_KEY));
  }

  private write(record: HealthRecord): void {
    this.env.storage().setItem(HEALTH_KEY, JSON.stringify(record));
  }

  private update(change: (record: HealthRecord) => HealthRecord): void {
    try {
      this.write(change(this.read()));
    } catch {
      // As in `begin`.
    }
  }
}

export const rendererHealth = new RendererHealth({
  storage: () => window.localStorage,
  now: () => Date.now(),
  locks: globalThis.navigator?.locks,
  isShown: () => document.visibilityState === 'visible',
  watchPage: (onChange) => {
    document.addEventListener('visibilitychange', () => {
      onChange(document.visibilityState === 'visible');
    });
    window.addEventListener('pagehide', () => onChange(false));
  },
});
