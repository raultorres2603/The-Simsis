import {
  ASSEMBLY_REACH,
  STARTER_HOME,
  applyHomeChanges,
  assemblySteps,
  buildHouse,
  deliveryPlan,
  distanceToPiece,
  getFurniture,
  homeIssues,
  isBoxed,
  structureIssue,
  type HomeDesign,
  type House,
} from '@the-simsis/game-config';
import type { HomeDelivery, HomeItem, HomeStructure, Vec2 } from '@the-simsis/game-types';
import type {
  AssemblyCall,
  HomeCommit,
  HomeLayout,
  HomeSaveRequest,
  HomeStore,
} from '../home/homeStore';
import { isFinished, type Assembling } from './assembling';

/**
 * TASK-076: the furnished home that the room of a home simulates. Only that room saves it, so the
 * copy stays true; after hibernation it is read again.
 */
export class HomeSession {
  private current: { readonly house: House; readonly revision: number | null } | null = null;
  private design: HomeDesign = STARTER_HOME;
  private delivery: HomeDelivery | null = null;
  /** When `delivery` was read: its times count from here. */
  private deliveryReadAt = 0;
  private loading: Promise<void> | null = null;
  /** The last thing written about a box: they go one after another, in order. */
  private assemblyWrite: Promise<unknown> = Promise.resolve();

  constructor(private readonly store: () => HomeStore | null) {}

  /** Null in any other room, and until it is read. */
  get house(): House | null {
    return this.current?.house ?? null;
  }

  /** Null as well while what is shown is not what the database has. */
  get revision(): number | null {
    return this.current?.revision ?? null;
  }

  get items(): readonly HomeItem[] {
    return this.design.items;
  }

  get structure(): HomeStructure {
    return this.design.structure;
  }

  private item(itemId: string): HomeItem | undefined {
    return this.design.items.find((item) => item.id === itemId);
  }

  /** Whether a piece is on order, being unpacked or in its box, so nobody can use it. */
  isMissing(itemId: string, now: number): boolean {
    const item = this.item(itemId);
    return (item !== undefined && isBoxed(item)) || this.isOnOrder(itemId, now);
  }

  /** Whether the workers have not left a piece in its place yet (TASK-082). */
  private isOnOrder(itemId: string, now: number): boolean {
    const piece = this.delivery?.items.find((item) => item.id === itemId);
    if (!piece) return false;
    return piece.readyInMs === null || piece.readyInMs > now - this.deliveryReadAt;
  }

  /** The steps of a box that somebody standing at a point can put together, or null (TASK-084). */
  stepsOfBox(itemId: string, from: Vec2, now: number): number | null {
    const item = this.item(itemId);
    const piece = item && getFurniture(item.sku);
    if (!piece || !isBoxed(item) || this.isOnOrder(itemId, now)) return null;
    const distance = distanceToPiece(item, from);
    return distance !== null && distance <= ASSEMBLY_REACH ? assemblySteps(piece) : null;
  }

  private writeAssembly<T>(write: () => Promise<T>): Promise<T> {
    const next = this.assemblyWrite.then(write);
    this.assemblyWrite = next;
    return next;
  }

  /** The player begins with a box: the steps already done, or null when the database refuses. */
  startAssembly(owner: string, store: HomeStore, itemId: string): Promise<number | null> {
    return this.writeAssembly(() => store.startAssembly(owner, itemId));
  }

  /**
   * Keeps the finished steps of a box, and says how many there are: the ones of the database when it
   * refused.
   */
  saveAssembly(
    owner: string,
    store: HomeStore,
    work: Assembling,
    isWorking: boolean,
  ): Promise<number> {
    return this.writeAssembly(async () => {
      const { itemId, done, steps } = work;
      if (!(await store.saveAssembly(owner, itemId, { done, isWorking }))) {
        await this.load(owner);
        const item = this.item(itemId);
        return item ? (item.assembly?.done ?? steps) : 0;
      }
      const assembly = isFinished(work) ? null : ({ by: 'player', done } as const);
      const items = this.design.items.map((item) =>
        item.id === itemId ? { ...item, assembly } : item,
      );
      this.design = { ...this.design, items };
      return done;
    });
  }

  /** Pays workers to finish a box that is at home. */
  async callAssemblers(owner: string, store: HomeStore, call: AssemblyCall): Promise<HomeCommit> {
    return this.settle(owner, await store.callAssemblers(owner, call));
  }

  /** The visit of the workers, counted from now. */
  deliveryAt(now: number): HomeDelivery | null {
    if (!this.delivery) return null;
    const gone = now - this.deliveryReadAt;
    const { arrivesInMs, elapsedMs, items } = this.delivery;
    return {
      arrivesInMs: Math.max(0, arrivesInMs - gone),
      elapsedMs: elapsedMs === null ? null : elapsedMs + gone,
      items: items.map(({ id, readyInMs }) => ({
        id,
        readyInMs: readyInMs === null ? null : readyInMs - gone,
      })),
    };
  }

  /** Lets the workers in: the shared plan says how long each piece takes, and the database starts the clock. */
  async startDelivery(owner: string, store: HomeStore): Promise<boolean> {
    if (!this.delivery) return false;
    const { jobs } = deliveryPlan(
      this.design,
      this.delivery.items.map((item) => item.id),
    );
    const layout = await store.startDelivery(
      owner,
      jobs.map(({ itemId, installedAt }) => ({ id: itemId, seconds: installedAt })),
    );
    if (layout) this.set(layout);
    return layout !== null;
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
    this.delivery = layout.delivery;
    this.deliveryReadAt = Date.now();
    this.current = { house: buildHouse(layout), revision: layout.revision };
  }

  /**
   * One save of the home editor. The layout is checked here with the shared rules and the money in
   * the database, which also refuses a layout that is not the one checked.
   */
  async save(owner: string, store: HomeStore, request: HomeSaveRequest): Promise<HomeCommit> {
    if (this.revision !== request.revision) await this.load(owner);
    if (this.revision === null) return { ok: false, code: 'unavailable' };
    // On another revision the database either refuses or repeats the answer of a save already made.
    if (this.revision === request.revision) {
      const next = applyHomeChanges(this.design, request.changes);
      if (!next || structureIssue(next.structure) || homeIssues(next).size > 0) {
        return { ok: false, code: 'invalid-layout' };
      }
    }
    return this.settle(owner, await store.commit(owner, request));
  }

  /** Takes the home as a payment left it, or reads it again when it was not the one known here. */
  private async settle(owner: string, result: HomeCommit): Promise<HomeCommit> {
    if (result.ok) this.set(result.layout);
    else if (result.code === 'stale-layout') await this.load(owner);
    return result;
  }
}
