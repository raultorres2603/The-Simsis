import {
  getMealSpot,
  getRecipe,
  homePieces,
  missingFor,
  plateBeside,
  type HomePieces,
  type InteractableObject,
} from '@the-simsis/game-config';
import type {
  HomeCookClientMessage,
  HomeFoodClientMessage,
  HomeKitchen as Kitchen,
  HomePlateClientMessage,
  KitchenError,
  ServerMessage,
  Vec2,
} from '@the-simsis/game-types';
import type { CookOrder, KitchenResult, KitchenStore } from '../kitchen/kitchenStore';
import type { SocketAttachment } from './attachment';
import { cookedMs, endedAt, goOn, isCooked, keptMs } from './cooking';
import type { HomeSession } from './homeSession';
import { takeToken, type TokenBucket, type TokenLimit } from './tokenBucket';

/** Requests to the kitchen of one home, whatever they are. */
const REQUEST_LIMIT: TokenLimit = { capacity: 6, perSecond: 1 };

/** Somebody at home with their socket. */
interface Member {
  readonly socket: WebSocket;
  readonly attachment: SocketAttachment;
}

/** What the kitchen needs from the room it is in. */
export interface KitchenRoom {
  readonly store: () => KitchenStore | null;
  readonly home: HomeSession;
  /** Everybody who has joined. */
  members(): readonly Member[];
  send(socket: WebSocket, message: ServerMessage): void;
  /** Whether the furniture is being saved, and could be about to go. */
  isSavingHome(): boolean;
}

/** The owner of the home who asks for something, with the store that can do it. */
interface Request extends Member {
  readonly uid: string;
  readonly store: KitchenStore;
}

/**
 * TASK-087: the kitchen of the home this room simulates. It checks that the furniture is there, counts the
 * time of the work and tells every window what there is. Only the owner of a home is ever in its room.
 */
export class HomeKitchen {
  /** What the database said last. Null until somebody enters. */
  private known: Kitchen | null = null;
  private bucket: TokenBucket = { tokens: REQUEST_LIMIT.capacity, updatedAt: 0 };

  constructor(private readonly room: KitchenRoom) {}

  /** Tells a window that has just opened what there is. */
  async enter(socket: WebSocket, uid: string): Promise<void> {
    const kitchen = await this.room.store()?.load(uid);
    if (!kitchen) return;
    this.known = kitchen;
    this.room.send(socket, { type: 'home-kitchen', kitchen: this.shown() });
  }

  /** The kitchen as it is now: who cooks, and how far they are. */
  private shown(): Kitchen {
    const kitchen = this.known!;
    const { cooking } = kitchen;
    if (!cooking) return kitchen;
    const cook = this.cook();
    if (!cook) return { ...kitchen, cooking: { ...cooking, playerId: null } };
    const { player, cooking: work } = cook.attachment;
    const doneMs = Math.round(cookedMs(work!, Date.now()));
    return { ...kitchen, cooking: { ...cooking, doneMs, playerId: player!.id } };
  }

  /** Who is cooking: one at most. */
  private cook(): Member | undefined {
    return this.room.members().find(({ attachment }) => attachment.cooking);
  }

  private tell(kitchen: Kitchen): void {
    this.known = kitchen;
    const shown = this.shown();
    for (const { socket } of this.room.members()) {
      this.room.send(socket, { type: 'home-kitchen', kitchen: shown });
    }
  }

  private refuse(socket: WebSocket, code: KitchenError, requestId?: string): void {
    this.room.send(socket, {
      type: 'home-kitchen-rejected',
      code,
      ...(requestId ? { requestId } : {}),
    });
  }

  /** The new kitchen for everybody, or the reason for who asked. */
  private settle(socket: WebSocket, result: KitchenResult): boolean {
    if (result.ok) this.tell(result.kitchen);
    else this.refuse(socket, result.code);
    return result.ok;
  }

  /** Who asks, when they may: `null` after telling them why not. */
  private accept(member: Member, uid: string | null, requestId?: string): Request | null {
    const store = this.room.store();
    const { socket } = member;
    if (!uid || !store || !this.room.home.house) {
      this.refuse(socket, 'unavailable', requestId);
      return null;
    }
    const { allowed, bucket } = takeToken(this.bucket, REQUEST_LIMIT, Date.now());
    this.bucket = bucket;
    if (!allowed || this.room.isSavingHome()) {
      this.refuse(socket, 'rate-limited', requestId);
      return null;
    }
    return { ...member, uid, store };
  }

  private pieces(): HomePieces {
    const { home } = this.room;
    const now = Date.now();
    return homePieces(home.items, (item) => !home.isMissing(item.id, now));
  }

  /** Pays for the ingredients. The work begins when the character is at the fridge. */
  async start(member: Member, uid: string | null, order: CookOrder): Promise<void> {
    const { requestId, recipeId } = order;
    const request = this.accept(member, uid, requestId);
    if (!request) return;
    const { socket, store } = request;
    if (missingFor(getRecipe(recipeId)!, this.pieces()).length > 0) {
      return this.refuse(socket, 'missing-furniture', requestId);
    }
    const result = await store.start(request.uid, order);
    if (!result.ok) return this.refuse(socket, result.code, requestId);
    const { kitchen, coinsAfter } = result;
    this.tell(kitchen);
    const paid = { requestId, coinsAfter };
    this.room.send(socket, { type: 'home-kitchen', kitchen: this.shown(), paid });
  }

  async work(
    member: Member,
    uid: string | null,
    action: HomeCookClientMessage['action'],
  ): Promise<void> {
    if (action === 'stop') {
      if (uid) await this.stop(member, uid);
      return;
    }
    const request = this.accept(member, uid);
    if (!request) return;
    if (action === 'resume') return this.resume(request);
    const cook = this.cook();
    if (cook) {
      cook.attachment.cooking = null;
      cook.socket.serializeAttachment(cook.attachment);
    }
    this.settle(request.socket, await request.store.discardCooking(request.uid));
  }

  private async resume({ socket, uid, store }: Request): Promise<void> {
    // Another window of the account may be at it.
    const cook = this.cook();
    if (cook) await this.stop(cook, uid);
    const recipe = this.known?.cooking && getRecipe(this.known.cooking.recipeId);
    if (!recipe) return this.refuse(socket, 'gone');
    if (missingFor(recipe, this.pieces()).length > 0) {
      return this.refuse(socket, 'missing-furniture');
    }
    const result = await store.resume(uid);
    if (!result.ok || !result.kitchen.cooking) {
      return this.refuse(socket, result.ok ? 'gone' : result.code);
    }
    const now = Date.now();
    const { recipeId, doneMs } = result.kitchen.cooking;
    const work = { recipeId, doneMs, startedAt: now, seenAt: now };
    // They may have left or sat down while the database answered.
    const fresh = this.room.members().find((member) => member.socket === socket);
    if (!fresh || fresh.attachment.seat) {
      this.settle(socket, await store.save(uid, doneMs, false));
      return;
    }
    fresh.attachment.cooking = work;
    socket.serializeAttachment(fresh.attachment);
    this.tell(result.kitchen);
  }

  /**
   * Stops who is cooking, if they are, and keeps what they have finished: with everything done, the dish is
   * ready. `hasLeft` when their connection has ended.
   */
  async stop(member: Member, uid: string, hasLeft = false): Promise<void> {
    const { socket, attachment } = member;
    const { cooking } = attachment;
    const store = this.room.store();
    if (!cooking || !store) return;
    const now = Date.now();
    attachment.cooking = null;
    socket.serializeAttachment(attachment);
    const doneMs = keptMs(cooking, hasLeft ? endedAt(cooking, now) : now);
    const result = await store.save(uid, doneMs, false);
    // Whatever went wrong, the database has what was saved before.
    const kitchen = result.ok ? result.kitchen : await store.load(uid);
    if (kitchen) this.tell(kitchen);
  }

  /** Stops the cooking of any window: the furniture is about to change. */
  async stopAll(uid: string): Promise<void> {
    const cook = this.cook();
    if (cook) await this.stop(cook, uid);
  }

  /**
   * The game is still open: keeps the steps finished since the last time, and ends the dish. The state of the
   * socket may change while the database answers, so nothing of it is read after waiting.
   */
  async keep(member: Member, uid: string): Promise<void> {
    const { socket, attachment } = member;
    const { cooking } = attachment;
    const store = this.room.store();
    if (!cooking || !store) return;
    const now = Date.now();
    if (isCooked(cooking, now)) return this.stop(member, uid);
    const work = goOn(cooking, now);
    attachment.cooking = work;
    socket.serializeAttachment(attachment);
    if (work.doneMs === cooking.doneMs) return;
    const result = await store.save(uid, work.doneMs, true);
    if (result.ok) this.known = result.kitchen;
  }

  async food(
    member: Member,
    uid: string | null,
    { action, dishId }: Omit<HomeFoodClientMessage, 'type'>,
  ): Promise<void> {
    const request = this.accept(member, uid);
    if (!request) return;
    const { socket, store } = request;
    const dish = this.known?.dishes.find((entry) => entry.id === dishId);
    if (!dish) return this.refuse(socket, 'gone');
    if (action === 'discard') {
      this.settle(socket, await store.discardDish(request.uid, dishId));
      return;
    }
    const { fridge, cupboard } = this.pieces();
    const needsPlate = action === 'serve' && getRecipe(dish.recipeId)!.servedOn === 'plate';
    const usesFridge = action === 'store' || dish.place === 'fridge';
    if ((usesFridge && !fridge) || (needsPlate && !cupboard)) {
      return this.refuse(socket, 'missing-furniture');
    }
    if (action === 'store') {
      this.settle(socket, await store.storeDish(request.uid, dishId));
      return;
    }
    const result = await store.serveDish(request.uid, dishId);
    if (!this.settle(socket, result) || !result.ok) return;
    const { recipeId } = dish;
    this.room.send(socket, { type: 'home-serving', orderId: result.orderId, recipeId });
  }

  async wash(
    member: Member,
    uid: string | null,
    { plateId, how }: Omit<HomePlateClientMessage, 'type'>,
  ): Promise<void> {
    const request = this.accept(member, uid);
    if (!request) return;
    const { socket, store } = request;
    if (!this.pieces()[how]) return this.refuse(socket, 'missing-furniture');
    this.settle(socket, await store.washPlate(request.uid, plateId));
  }

  /** A serving of this kitchen has been eaten here: its plate stays where it was eaten. */
  async leavePlate({ attachment }: Member, uid: string, servingId: string): Promise<void> {
    const store = this.room.store();
    const { house, items } = this.room.home;
    const { player, seat } = attachment;
    if (!store || !house || !player) return;
    const object: InteractableObject | undefined =
      seat?.actionId === 'dine'
        ? house.objects.find((entry) => entry.id === seat.objectId)
        : undefined;
    const at: Vec2 =
      (object && seat && getMealSpot(object, seat.seatIndex)) ??
      plateBeside(items, house, player.position, player.rotation);
    const result = await store.leavePlate(uid, servingId, at);
    if (result.ok) this.tell(result.kitchen);
  }
}
