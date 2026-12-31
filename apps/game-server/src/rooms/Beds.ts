import {
  bedClothes,
  planBedtime,
  type BedtimePlan,
  type InteractableObject,
  type NeedsActivity,
} from '@the-simsis/game-config';
import type { BedClothes, HomeItem, ServerMessage, Vec2 } from '@the-simsis/game-types';
import type { SocketAttachment } from './attachment';
import type { HomeSession } from './homeSession';

/** The browser may show the end this much earlier than the room counts it. */
const END_SLACK_SECONDS = 1.5;

/**
 * Somebody going to bed, asleep or getting up (TASK-098), kept in the socket so that it survives hibernation.
 * Their seat keeps the bed for them meanwhile.
 */
export interface Resting {
  readonly objectId: string;
  readonly seatIndex: number;
  /** Where they were when they asked: every browser works the visit out from there. */
  readonly from: Vec2;
  readonly heading: number;
  readonly clothes: BedClothes;
  readonly startedAt: number;
  /** When they lie covered, and from when they do not any more. Null when they got up before. */
  readonly sleepsAt: number | null;
  readonly wakesAt: number | null;
  /** When they have got up and dressed, and where. Null while nobody has asked for it. */
  readonly leaving: {
    readonly askedAt: number;
    readonly endsAt: number;
    readonly end: { readonly position: Vec2; readonly heading: number };
  } | null;
}

/** Somebody in the room with their socket. */
interface Member {
  readonly socket: WebSocket;
  readonly attachment: SocketAttachment;
}

export interface BedsRoom {
  readonly home: HomeSession;
  /** Everybody who has joined. */
  members(): readonly Member[];
  send(socket: WebSocket, message: ServerMessage): void;
  broadcast(message: ServerMessage, except?: WebSocket): void;
  findBed(id: string, attachment: SocketAttachment): InteractableObject | undefined;
  /** Counts the needs another way from a moment on. */
  setActivity(member: Member, activity: NeedsActivity, now: number): void;
}

export const isAsleepAt = (resting: Resting | null, now: number): boolean =>
  resting !== null &&
  resting.sleepsAt !== null &&
  now >= resting.sleepsAt &&
  (resting.wakesAt === null || now < resting.wakesAt);

/** Going to bed takes time, and energy only comes back while they lie in it. */
export class Beds {
  constructor(private readonly room: BedsRoom) {}

  private tell(playerId: string, resting: Resting | null, now: number, only?: WebSocket): void {
    const visit = resting && {
      objectId: resting.objectId,
      seatIndex: resting.seatIndex,
      from: resting.from,
      heading: resting.heading,
      clothes: resting.clothes,
      elapsedMs: Math.max(0, Math.round(now - resting.startedAt)),
      leavesAtMs: resting.leaving && Math.round(resting.leaving.askedAt - resting.startedAt),
    };
    const message: ServerMessage = { type: 'bed', playerId, visit };
    if (only) this.room.send(only, message);
    else this.room.broadcast(message);
  }

  /** Tells a window that opens who is in a bed. */
  enter(socket: WebSocket, now: number): void {
    for (const { attachment } of this.room.members()) {
      if (attachment.resting) this.tell(attachment.playerId, attachment.resting, now, socket);
    }
  }

  private keep({ socket, attachment }: Member, resting: Resting | null): void {
    attachment.resting = resting;
    socket.serializeAttachment(attachment);
  }

  private clothesFor(bed: InteractableObject, seatIndex: number, now: number): BedClothes | null {
    const { home } = this.room;
    const item = home.items.find(({ id }) => id === bed.id);
    const { house, items, structure } = home;
    const isUsable = (entry: HomeItem) => !home.isMissing(entry.id, now);
    const around = house && item ? { item, items, house, structure, isUsable } : null;
    return bedClothes({ bed, seatIndex }, around);
  }

  private planOf(
    bed: InteractableObject | undefined,
    resting: Pick<Resting, 'seatIndex' | 'from' | 'heading' | 'clothes'>,
    leavesAt: number | null,
  ): BedtimePlan | null {
    const { seatIndex, from, heading, clothes } = resting;
    return bed ? planBedtime({ bed, seatIndex }, { from, heading, clothes, leavesAt }) : null;
  }

  /** The caller has checked that the bed is free and near, and has given them its seat. */
  start(member: Member, bed: InteractableObject, now: number): void {
    const { attachment } = member;
    const { seatIndex } = attachment.seat!;
    const player = attachment.player!;
    const clothes = this.clothesFor(bed, seatIndex, now)!;
    const { position: from, rotation: heading } = player;
    const visit = { objectId: bed.id, seatIndex, from, heading, clothes };
    const { sleep } = this.planOf(bed, visit, null)!;
    attachment.player = { ...player, moving: false };
    const resting: Resting = {
      ...visit,
      startedAt: now,
      sleepsAt: Math.round(now + sleep!.from * 1000),
      wakesAt: null,
      leaving: null,
    };
    this.keep(member, resting);
    this.tell(attachment.playerId, resting, now);
  }

  /** Asked to get up. Asked again, once the browser has shown the end, it is over. */
  getUp(member: Member, now: number): void {
    const { attachment } = member;
    const resting = attachment.resting!;
    if (resting.leaving) {
      if (now >= resting.leaving.endsAt - END_SLACK_SECONDS * 1000) this.end(member, now);
      return;
    }
    const bed = this.room.findBed(resting.objectId, attachment);
    const plan = this.planOf(bed, resting, (now - resting.startedAt) / 1000);
    if (!plan) return this.end(member, now);
    const left: Resting = {
      ...resting,
      sleepsAt: plan.sleep && resting.sleepsAt,
      wakesAt: now,
      leaving: {
        askedAt: now,
        endsAt: Math.round(resting.startedAt + plan.seconds * 1000),
        end: plan.end,
      },
    };
    this.keep(member, left);
    this.tell(attachment.playerId, left, now);
    this.advance(member, now);
  }

  /** Brings somebody up to a moment: asleep once they lie there, and up once they have dressed. */
  advance(member: Member, now: number): void {
    const { resting } = member.attachment;
    if (!resting) return;
    if (isAsleepAt(resting, now)) this.room.setActivity(member, 'sleeping', resting.sleepsAt!);
    else this.room.setActivity(member, 'none', now);
    if (resting.leaving && now >= resting.leaving.endsAt) this.end(member, now);
  }

  /** Any message of anybody in the room is the clock. */
  advanceAll(now: number): void {
    for (const member of this.room.members()) this.advance(member, now);
  }

  private end(member: Member, now: number): void {
    const { attachment, socket } = member;
    const { playerId, resting } = attachment;
    const { leaving } = resting!;
    if (leaving) {
      const { position, heading: rotation } = leaving.end;
      attachment.player = { ...attachment.player!, position, rotation, moving: false };
      attachment.lastMoveAt = now;
      this.room.broadcast(
        { type: 'player-moved', playerId, position, rotation, moving: false },
        socket,
      );
    }
    this.leave(member, now);
  }

  /** Out of the bed at once: their connection has ended, or they are taken somewhere else. */
  leave(member: Member, now: number): void {
    const { attachment } = member;
    if (!attachment.resting) return;
    // What they slept until now counts.
    if (isAsleepAt(attachment.resting, now)) {
      this.room.setActivity(member, 'sleeping', attachment.resting.sleepsAt!);
    }
    this.room.setActivity(member, 'none', now);
    attachment.seat = null;
    this.keep(member, null);
    this.tell(attachment.playerId, null, now);
  }
}
