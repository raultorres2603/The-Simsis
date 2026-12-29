import {
  bathroomRestore,
  bathroomStand,
  bathroomUse,
  entersRoom,
  homeRoomAt,
  isWashing,
  pickBathroomAct,
  planBathroom,
  privateRoomOf,
  wayOut,
  type NeedId,
} from '@the-simsis/game-config';
import type { HomeItem, ServerMessage, Vec2 } from '@the-simsis/game-types';
import type { SocketAttachment } from './attachment';
import {
  beginBathing,
  cutShort,
  isWaiting,
  mainShare,
  secondsOf,
  visitOf,
  type Bathing,
} from './bathing';
import type { HomeSession } from './homeSession';

/** How long the others have to leave by themselves before they are taken out. */
const CLEAR_ROOM_MS = 10_000;
/** How far from where a piece is used somebody may ask for it, in metres. */
const REACH = 1;
/** The browser may show the end this much earlier than the room counts it. */
const END_SLACK_SECONDS = 1.5;

/** Somebody at home with their socket. */
interface Member {
  readonly socket: WebSocket;
  readonly attachment: SocketAttachment;
}
type Bather = Member & { readonly bathing: Bathing };

/** What the bathroom needs from the room it is in. */
export interface BathroomRoom {
  readonly home: HomeSession;
  /** Everybody who has joined. */
  members(): readonly Member[];
  send(socket: WebSocket, message: ServerMessage): void;
  broadcast(message: ServerMessage, except?: WebSocket): void;
  refuse(socket: WebSocket, code: 'bathroom-in-use' | 'bathroom-refused'): void;
  /** Whether the furniture is being saved, and could be about to go. */
  isSavingHome(): boolean;
  /** Ends whatever somebody is doing and puts them somewhere. */
  takeTo(member: Member, spot: Vec2): void;
  restore(member: Member, restore: { need: NeedId; amount: number }, now: number): void;
}

/**
 * TASK-091: toilets, showers and bathtubs of the home this room simulates. Who washes has the room for them
 * alone: the others are asked to leave, nobody comes in, and the time only counts once they have gone.
 */
export class HomeBathroom {
  constructor(
    private readonly room: BathroomRoom,
    private readonly chance: () => number = Math.random,
  ) {}

  private bathers(): Bather[] {
    return this.room.members().flatMap((member) => {
      const { bathing } = member.attachment;
      return bathing ? [{ ...member, bathing }] : [];
    });
  }

  /** Whether the furniture and the walls have to stay as they are. */
  get isBusy(): boolean {
    return this.bathers().length > 0;
  }

  private tell({ attachment, bathing }: Bather, now: number, only?: WebSocket): void {
    const message: ServerMessage = {
      type: 'bathroom',
      playerId: attachment.playerId,
      visit: visitOf(bathing, now),
    };
    if (only) this.room.send(only, message);
    else this.room.broadcast(message);
  }

  /** Tells a window that opens who is at it. */
  enter(socket: WebSocket, now: number): void {
    for (const bather of this.bathers()) this.tell(bather, now, socket);
  }

  private keep({ socket, attachment }: Member, bathing: Bathing | null): void {
    attachment.bathing = bathing;
    socket.serializeAttachment(attachment);
  }

  /** Whether a step goes into a room somebody else has closed. */
  blocks({ attachment }: Member, to: Vec2): boolean {
    const from = attachment.player!.position;
    const { structure } = this.room.home;
    return this.bathers().some(
      ({ attachment: other, bathing: { closedRoom } }) =>
        closedRoom !== null &&
        other.playerId !== attachment.playerId &&
        entersRoom(structure, closedRoom, from, to),
    );
  }

  /** The piece somebody asks for, when they may use it. */
  private usable({ attachment }: Member, itemId: string, now: number): HomeItem | null {
    const { home } = this.room;
    const item = home.items.find((entry) => entry.id === itemId);
    if (!home.house || !item || home.isMissing(itemId, now) || !attachment.player) return null;
    const stand = bathroomStand(item, home.house);
    const { x, z } = attachment.player.position;
    return stand && Math.hypot(stand.x - x, stand.z - z) <= REACH ? item : null;
  }

  /**
   * Whether somebody is at the piece, or one of the two needs the room of both alone: who asks to wash, or who has
   * asked before and waits for it to be empty.
   */
  private isTaken(item: HomeItem, isToWash: boolean): boolean {
    const { items, house, structure } = this.room.home;
    const room = privateRoomOf(item, house!, structure);
    return this.bathers().some(({ bathing }) => {
      if (bathing.itemId === item.id) return true;
      if (room === null) return false;
      const other = items.find((entry) => entry.id === bathing.itemId);
      const isSameRoom = other && privateRoomOf(other, house!, structure) === room;
      return isSameRoom && (isToWash || bathing.closedRoom !== null);
    });
  }

  start(member: Member, itemId: string, now: number): void {
    const { socket, attachment } = member;
    const { home } = this.room;
    const item = this.usable(member, itemId, now);
    const { player } = attachment;
    const isFree = !attachment.seat && !attachment.bathing && !this.room.isSavingHome();
    if (!item || !player || !isFree) return this.room.refuse(socket, 'bathroom-refused');

    const isMan = player.appearance.characterModel === 'remy';
    const act = pickBathroomAct(bathroomUse(item)!, isMan, this.chance());
    const { items, structure } = home;
    const house = home.house!;
    const closedRoom = isWashing(act) ? privateRoomOf(item, house, structure) : null;
    if (this.isTaken(item, isWashing(act))) return this.room.refuse(socket, 'bathroom-in-use');

    const isUsable = (entry: HomeItem) => !home.isMissing(entry.id, now);
    const place = { item, items, house, structure, isUsable };
    const plan = planBathroom(act, place, player.position, player.rotation);
    if (!plan) return this.room.refuse(socket, 'bathroom-refused');
    attachment.player = { ...player, moving: false };
    this.keep(member, beginBathing(itemId, plan, player, closedRoom, now));
    this.advance(now, true);
  }

  /** The end as the browser has shown it, or washing for less time. */
  finish(member: Member, now: number): void {
    const { bathing } = member.attachment;
    if (!bathing || isWaiting(bathing)) return;
    const seconds = secondsOf(bathing, now);
    if (seconds >= bathing.seconds - END_SLACK_SECONDS)
      return this.end({ ...member, bathing }, now);
    const { from, to } = bathing.main;
    if (seconds < from || seconds >= to) return;
    this.giveBack({ ...member, bathing }, now);
    this.keep(member, { ...cutShort(bathing, now), isGivenBack: true });
    this.tell({ ...member, bathing: member.attachment.bathing! }, now);
  }

  /** Only while waiting: nobody is left half dressed. */
  cancel(member: Member): void {
    const { bathing, playerId } = member.attachment;
    if (!bathing || !isWaiting(bathing)) return;
    this.keep(member, null);
    this.room.broadcast({ type: 'bathroom', playerId, visit: null });
  }

  /** Brings every visit up to a moment. Any message of anybody in the room is the clock. */
  advance(now: number, isNew = false): void {
    for (const { socket } of this.bathers()) {
      // Read again: what one of them ends may change another window of the same account.
      const bather = this.bathers().find((entry) => entry.socket === socket);
      if (!bather) continue;
      const { bathing } = bather;
      if (isWaiting(bathing)) this.clearRoom(bather, now, isNew);
      else if (secondsOf(bathing, now) >= bathing.seconds) this.end(bather, now);
      else if (!bathing.isGivenBack && secondsOf(bathing, now) >= bathing.main.to) {
        this.giveBack(bather, now);
        this.keep(bather, { ...bathing, isGivenBack: true });
      }
    }
  }

  /** Begins once the others have left, or takes them out when they do not. */
  private clearRoom(bather: Bather, now: number, isNew: boolean): void {
    const { bathing } = bather;
    const inside = this.othersInside(bather);
    if (inside.length > 0 && now - bathing.askedAt < CLEAR_ROOM_MS) {
      if (isNew) this.tell(bather, now);
      return;
    }
    const { house, structure } = this.room.home;
    for (const other of inside) {
      const { position } = other.attachment.player!;
      this.room.takeTo(other, wayOut(house!, structure, bathing.closedRoom!, position));
    }
    const begun = { ...bathing, startedAt: now };
    this.keep(bather, begun);
    this.tell({ ...bather, bathing: begun }, now);
  }

  private othersInside({ attachment, bathing }: Bather): readonly Member[] {
    const { closedRoom } = bathing;
    if (closedRoom === null) return [];
    const { structure } = this.room.home;
    return this.room
      .members()
      .filter(
        (other) =>
          other.attachment.playerId !== attachment.playerId &&
          homeRoomAt(structure, other.attachment.player!.position) === closedRoom,
      );
  }

  private giveBack(bather: Bather, now: number): void {
    const { need, amount } = bathroomRestore(bather.bathing.act);
    this.room.restore(bather, { need, amount: amount * mainShare(bather.bathing, now) }, now);
  }

  private end(bather: Bather, now: number): void {
    const { attachment, bathing, socket } = bather;
    if (!bathing.isGivenBack) this.giveBack(bather, now);
    const { position, heading: rotation } = bathing.end;
    attachment.player = { ...attachment.player!, position, rotation, moving: false };
    attachment.lastMoveAt = now;
    this.keep(bather, null);
    const { playerId } = attachment;
    this.room.broadcast({ type: 'bathroom', playerId, visit: null });
    this.room.broadcast(
      { type: 'player-moved', playerId, position, rotation, moving: false },
      socket,
    );
  }

  /** Their connection has ended: the door opens, and what they had done counts. */
  leave(member: Member, now: number): void {
    const { bathing } = member.attachment;
    if (!bathing) return;
    if (!isWaiting(bathing) && !bathing.isGivenBack) this.giveBack({ ...member, bathing }, now);
    this.keep(member, null);
  }
}
