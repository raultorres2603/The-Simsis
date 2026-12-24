import {
  STARTER_HOME,
  applyHomeChanges,
  buildHouse,
  homeIssues,
  structureIssue,
  type HomeDesign,
  type House,
} from '@the-simsis/game-config';
import type { HomeSaveError } from '@the-simsis/game-types';
import type { HomeCommit, HomeLayout, HomeSaveRequest, HomeStore } from '../home/homeStore';

/**
 * TASK-076: the furnished home that the room of a home simulates. Only that room saves it, so the
 * copy stays true; after hibernation it is read again.
 */
export class HomeSession {
  private current: { readonly house: House; readonly revision: number | null } | null = null;
  private design: HomeDesign = STARTER_HOME;
  private loading: Promise<void> | null = null;

  constructor(private readonly store: () => HomeStore | null) {}

  /** Null in any other room, and until it is read. */
  get house(): House | null {
    return this.current?.house ?? null;
  }

  /** Null as well while what is shown is not what the database has. */
  get revision(): number | null {
    return this.current?.revision ?? null;
  }

  /** A home that could not be read is asked for again by whoever comes next. */
  forgetFailedRead(): void {
    if (this.current?.revision === null && this.store()) this.current = null;
  }

  /** Reads the furniture once, however many messages wait for it. */
  load(owner: string): Promise<void> {
    this.loading ??= this.read(owner);
    return this.loading;
  }

  private async read(owner: string): Promise<void> {
    const store = this.store();
    const layout = store ? await store.load(owner) : null;
    if (layout) this.set(layout);
    else if (!this.current) {
      // Without a database everyone has the landlord's furniture. After a failed read the flat is
      // empty: the owner can walk but not sit down, and nothing can be saved over the real one.
      const house = buildHouse(store ? { ...STARTER_HOME, items: [] } : STARTER_HOME);
      this.current = { house, revision: null };
    }
    this.loading = null;
  }

  private set(layout: HomeLayout): void {
    this.design = layout;
    this.current = { house: buildHouse(layout), revision: layout.revision };
  }

  /**
   * One save of the home editor. The layout is checked here with the shared rules and the money in
   * the database, which also refuses a layout that is not the one checked.
   */
  async save(
    owner: string,
    store: HomeStore,
    request: HomeSaveRequest,
  ): Promise<Extract<HomeCommit, { ok: true }> | { ok: false; code: HomeSaveError }> {
    if (this.revision !== request.revision) await this.load(owner);
    if (this.revision === null) return { ok: false, code: 'unavailable' };
    // On another revision the database either refuses or repeats the answer of a save already made.
    if (this.revision === request.revision) {
      const next = applyHomeChanges(this.design, request.changes);
      if (!next || structureIssue(next.structure) || homeIssues(next).size > 0) {
        return { ok: false, code: 'invalid-layout' };
      }
    }
    const result = await store.commit(owner, request);
    if (result.ok) this.set(result.layout);
    else if (result.code === 'stale-layout') await this.load(owner);
    return result;
  }
}
