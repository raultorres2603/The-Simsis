import { describe, expect, it } from 'vitest';
import { AVATAR_OPTION_COUNTS, STARTER_STRUCTURE } from '@the-simsis/game-config';
import {
  parseClientMessage,
  parseHomeDelivery,
  parseHomeItems,
  parseHomeKitchen,
  parseServerMessage,
} from './index';

const legacyAppearance = {
  skinTone: 2,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 0,
  shoeColor: 0,
};

const appearance = { characterModel: 'remy', ...legacyAppearance };

describe('message validation', () => {
  it('accepts a well-formed join message', () => {
    const parsed = parseClientMessage({
      type: 'join',
      protocolVersion: 1,
      name: 'RaulPlay',
      appearance,
    });
    expect(parsed?.type).toBe('join');
    if (parsed?.type === 'join') {
      expect(parsed.appearance.characterModel).toBe('remy');
    }
  });

  it('accepts both approved character models on join and profile', () => {
    for (const characterModel of ['remy', 'kate'] as const) {
      const join = parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...legacyAppearance, characterModel },
      });
      expect(join?.type).toBe('join');
      if (join?.type === 'join') {
        expect(join.appearance.characterModel).toBe(characterModel);
      }

      const profile = parseClientMessage({
        type: 'profile',
        name: 'RaulPlay',
        appearance: { ...legacyAppearance, characterModel },
      });
      expect(profile?.type).toBe('profile');
      if (profile?.type === 'profile') {
        expect(profile.appearance.characterModel).toBe(characterModel);
      }
    }
  });

  it('defaults legacy join and profile payloads to remy', () => {
    const join = parseClientMessage({
      type: 'join',
      protocolVersion: 1,
      name: 'RaulPlay',
      appearance: legacyAppearance,
    });
    expect(join?.type).toBe('join');
    if (join?.type === 'join') {
      expect(join.appearance.characterModel).toBe('remy');
    }

    const profile = parseClientMessage({
      type: 'profile',
      name: 'RaulPlay',
      appearance: legacyAppearance,
    });
    expect(profile?.type).toBe('profile');
    if (profile?.type === 'profile') {
      expect(profile.appearance.characterModel).toBe('remy');
    }
  });

  it('rejects invalid character model values before any state changes', () => {
    const invalidValues: unknown[] = ['other', null, 0, 3, { model: 'kate' }, ['kate']];
    for (const characterModel of invalidValues) {
      expect(
        parseClientMessage({
          type: 'join',
          protocolVersion: 1,
          name: 'RaulPlay',
          appearance: { ...legacyAppearance, characterModel },
        }),
      ).toBeNull();
      expect(
        parseClientMessage({
          type: 'profile',
          name: 'RaulPlay',
          appearance: { ...legacyAppearance, characterModel },
        }),
      ).toBeNull();
    }
  });

  it('still rejects unknown appearance keys and invalid indexes', () => {
    expect(
      parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...appearance, outfit: 'gold' },
      }),
    ).toBeNull();

    expect(
      parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...appearance, skinTone: 99 },
      }),
    ).toBeNull();
  });

  it('rejects blank chat and accepts the unchanged move message', () => {
    expect(parseClientMessage({ type: 'chat', text: '   ' })).toBeNull();
    expect(
      parseClientMessage({
        type: 'move',
        position: { x: 1, z: 2 },
        rotation: 0.4,
        moving: true,
      })?.type,
    ).toBe('move');
  });

  it('accepts move with running: true', () => {
    const parsed = parseClientMessage({
      type: 'move',
      position: { x: 1, z: 2 },
      rotation: 0.4,
      moving: true,
      running: true,
    });
    expect(parsed?.type).toBe('move');
    if (parsed?.type === 'move') {
      expect(parsed.running).toBe(true);
    }
  });

  it('accepts move with running: false', () => {
    const parsed = parseClientMessage({
      type: 'move',
      position: { x: 1, z: 2 },
      rotation: 0.4,
      moving: true,
      running: false,
    });
    expect(parsed?.type).toBe('move');
    if (parsed?.type === 'move') {
      expect(parsed.running).toBe(false);
    }
  });

  it('accepts move without running field (backward compatibility)', () => {
    const parsed = parseClientMessage({
      type: 'move',
      position: { x: 1, z: 2 },
      rotation: 0.4,
      moving: true,
    });
    expect(parsed?.type).toBe('move');
    if (parsed?.type === 'move') {
      expect(parsed.running).toBeUndefined();
    }
  });

  it('rejects move with invalid running type', () => {
    expect(
      parseClientMessage({
        type: 'move',
        position: { x: 1, z: 2 },
        rotation: 0.4,
        moving: true,
        running: 'yes', // invalid
      }),
    ).toBeNull();
  });

  it('defaults a legacy character model on server payloads', () => {
    const welcome = parseServerMessage({
      type: 'welcome',
      selfId: 'self',
      roomId: 'plaza:001',
      players: [
        {
          id: 'self',
          name: 'RaulPlay',
          appearance: legacyAppearance,
          position: { x: 0, z: 0 },
          rotation: 0,
          moving: false,
        },
      ],
    });
    expect(welcome?.type).toBe('welcome');
    if (welcome?.type === 'welcome') {
      expect(welcome.players[0]?.appearance.characterModel).toBe('remy');
    }

    const profile = parseServerMessage({
      type: 'player-profile',
      playerId: 'peer',
      name: 'KateFan',
      appearance: { ...legacyAppearance, characterModel: 'kate' },
    });
    expect(profile?.type).toBe('player-profile');
    if (profile?.type === 'player-profile') {
      expect(profile.appearance.characterModel).toBe('kate');
    }
  });

  it('rejects invalid server appearances and keeps player-moved appearance-free', () => {
    expect(
      parseServerMessage({
        type: 'player-profile',
        playerId: 'peer',
        name: 'KateFan',
        appearance: { ...legacyAppearance, characterModel: 'other' },
      }),
    ).toBeNull();

    const moved = parseServerMessage({
      type: 'player-moved',
      playerId: 'peer',
      position: { x: 1, z: 2 },
      rotation: 0.5,
      moving: true,
    });
    expect(moved?.type).toBe('player-moved');
  });

  it('validates server messages before the client trusts them', () => {
    const parsed = parseServerMessage({
      type: 'player-left',
      playerId: 'abc',
    });
    expect(parsed).toEqual({ type: 'player-left', playerId: 'abc' });
  });

  it('accepts a valid emote client message', () => {
    const parsed = parseClientMessage({ type: 'emote', emote: 'wave' });
    expect(parsed).toEqual({ type: 'emote', emote: 'wave' });
  });

  it('rejects invalid emote client messages', () => {
    expect(parseClientMessage({ type: 'emote', emote: 'dance' })).toBeNull();
    expect(parseClientMessage({ type: 'emote', emote: '' })).toBeNull();
    expect(parseClientMessage({ type: 'emote', emote: null })).toBeNull();
    expect(parseClientMessage({ type: 'emote', emote: 1 })).toBeNull();
    expect(parseClientMessage({ type: 'emote' })).toBeNull();
    expect(parseClientMessage({ type: 'emote', emote: 'wave', playerId: 'x' })).toBeNull();
    expect(parseClientMessage({ type: 'emote', emote: 'wave', at: 1 })).toBeNull();
  });

  it('accepts a valid player-emote server message', () => {
    const parsed = parseServerMessage({
      type: 'player-emote',
      playerId: 'player-1',
      emote: 'wave',
      at: 1234567890,
    });
    expect(parsed).toEqual({
      type: 'player-emote',
      playerId: 'player-1',
      emote: 'wave',
      at: 1234567890,
    });
  });

  it('rejects invalid player-emote server messages', () => {
    expect(
      parseServerMessage({ type: 'player-emote', playerId: 'p', emote: 'dance', at: 1 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-emote', playerId: '', emote: 'wave', at: 1 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-emote', playerId: 'p', emote: 'wave', at: 0 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-emote', playerId: 'p', emote: 'wave', at: -1 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-emote', playerId: 'p', emote: 'wave', at: 1.5 }),
    ).toBeNull();
    expect(parseServerMessage({ type: 'player-emote', emote: 'wave', at: 1 })).toBeNull();
  });

  it('accepts sit and stand action client messages', () => {
    expect(
      parseClientMessage({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 1,
      }),
    ).toEqual({ type: 'action', actionId: 'sit', objectId: 'bench-0', seatIndex: 1 });
    expect(parseClientMessage({ type: 'action', actionId: 'stand' })).toEqual({
      type: 'action',
      actionId: 'stand',
    });
  });

  it('rejects malformed action client messages', () => {
    expect(parseClientMessage({ type: 'action', actionId: 'dance' })).toBeNull();
    expect(parseClientMessage({ type: 'action' })).toBeNull();
    expect(parseClientMessage({ type: 'action', actionId: 'sit', objectId: '' })).toBeNull();
    expect(
      parseClientMessage({ type: 'action', actionId: 'sit', objectId: 'bench-0', seatIndex: -1 }),
    ).toBeNull();
    expect(
      parseClientMessage({ type: 'action', actionId: 'sit', objectId: 'bench-0', seatIndex: 1.5 }),
    ).toBeNull();
    expect(
      parseClientMessage({ type: 'action', actionId: 'sit', objectId: 'bench-0', extra: true }),
    ).toBeNull();
  });

  it('accepts a valid player-action server message', () => {
    const parsed = parseServerMessage({
      type: 'player-action',
      playerId: 'player-1',
      actionId: 'sit',
      objectId: 'bench-0',
      seatIndex: 2,
      at: 1234567890,
    });
    expect(parsed).toEqual({
      type: 'player-action',
      playerId: 'player-1',
      actionId: 'sit',
      objectId: 'bench-0',
      seatIndex: 2,
      at: 1234567890,
    });
  });

  it('accepts only known café items on a player-action (TASK-070)', () => {
    const base = { type: 'player-action', playerId: 'player-1', actionId: 'eat', at: 1 };
    expect(parseServerMessage({ ...base, itemId: 'salad' })).toEqual({ ...base, itemId: 'salad' });
    expect(parseServerMessage({ ...base, itemId: 'espresso' })).not.toBeNull();
    expect(parseServerMessage({ ...base, itemId: 'cake' })).toBeNull();
    // The browser never names the item: the server reads it from the receipt.
    expect(parseClientMessage({ type: 'action', actionId: 'eat', itemId: 'salad' })).toBeNull();
    expect(
      parseClientMessage({ type: 'action', actionId: 'dine', objectId: 'chair', seatIndex: 0 }),
    ).not.toBeNull();
  });

  it('rejects malformed player-action server messages', () => {
    expect(
      parseServerMessage({ type: 'player-action', playerId: 'p', actionId: 'sit', at: 0 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-action', playerId: '', actionId: 'sit', at: 1 }),
    ).toBeNull();
    expect(
      parseServerMessage({ type: 'player-action', playerId: 'p', actionId: 'fly', at: 1 }),
    ).toBeNull();
    expect(
      parseServerMessage({
        type: 'player-action',
        playerId: 'p',
        actionId: 'sit',
        seatIndex: 99,
        at: 1,
      }),
    ).toBeNull();
  });
});

describe('multi-map messages (protocol v2)', () => {
  it('accepts a join with a named entry and still accepts one without', () => {
    const base = { type: 'join', protocolVersion: 2, name: 'Rosa', appearance };
    expect(parseClientMessage({ ...base, entry: 'plaza-gate' })).toMatchObject({
      entry: 'plaza-gate',
    });
    expect(parseClientMessage(base)?.type).toBe('join');
  });

  it('rejects entries that are not plain ids', () => {
    const base = { type: 'join', protocolVersion: 2, name: 'Rosa', appearance };
    expect(parseClientMessage({ ...base, entry: '' })).toBeNull();
    expect(parseClientMessage({ ...base, entry: '../x' })).toBeNull();
    expect(parseClientMessage({ ...base, entry: 'A'.repeat(33) })).toBeNull();
  });

  it('accepts shop-exit for a known shop only and refuses coordinates', () => {
    expect(parseClientMessage({ type: 'shop-exit', shopId: 'kinetik' })).toEqual({
      type: 'shop-exit',
      shopId: 'kinetik',
    });
    expect(parseClientMessage({ type: 'shop-exit', shopId: 'bank' })).toBeNull();
    expect(parseClientMessage({ type: 'shop-exit' })).toBeNull();
    expect(
      parseClientMessage({ type: 'shop-exit', shopId: 'kinetik', position: { x: 0, z: 0 } }),
    ).toBeNull();
  });
});

describe('facial hair and equipment (protocol v4)', () => {
  const base = { type: 'join', protocolVersion: 4, name: 'Rosa' };
  const equipment = {
    head: 'head.olastreet.bucket-hat',
    face: null,
    hairStyle: null,
    hairColor: null,
    top: 'top.ateliernorte.linen-shirt',
    bottom: null,
    shoes: null,
    bag: null,
    neck: null,
    ears: null,
    hands: null,
  };

  it('defaults facial hair to none for older payloads and rejects bad values', () => {
    const parsed = parseClientMessage({ ...base, appearance: legacyAppearance });
    expect(parsed).toMatchObject({ appearance: { facialHair: 0 } });
    for (const facialHair of [-1, AVATAR_OPTION_COUNTS.facialHair, 1.5, '1']) {
      expect(parseClientMessage({ ...base, appearance: { ...appearance, facialHair } })).toBeNull();
    }
    expect(
      parseClientMessage({ ...base, appearance: { ...appearance, facialHair: 3 } }),
    ).toMatchObject({ appearance: { facialHair: 3 } });
  });

  it('defaults the eye colour of older payloads and rejects bad values', () => {
    expect(parseClientMessage({ ...base, appearance })).toMatchObject({
      appearance: { eyeColor: 0 },
    });
    for (const eyeColor of [-1, AVATAR_OPTION_COUNTS.eyeColor, 1.5, '1']) {
      expect(parseClientMessage({ ...base, appearance: { ...appearance, eyeColor } })).toBeNull();
    }
  });

  it('reads equipment from a server that does not know neck, ears and hands yet', () => {
    const { neck: _neck, ears: _ears, hands: _hands, ...older } = equipment;
    expect(
      parseServerMessage({ type: 'player-equipment', playerId: 'p1', equipment: older }),
    ).toEqual({ type: 'player-equipment', playerId: 'p1', equipment });
  });

  it('accepts equipment-changed with no item ids', () => {
    expect(parseClientMessage({ type: 'equipment-changed' })).toEqual({
      type: 'equipment-changed',
    });
    expect(parseClientMessage({ type: 'equipment-changed', equipment })).toBeNull();
  });

  it('accepts player-equipment from the server and only catalog ids in their own slot', () => {
    const message = { type: 'player-equipment', playerId: 'p1', equipment };
    expect(parseServerMessage(message)).toEqual(message);
    for (const head of ['head.nowhere.crown', 'top.ateliernorte.linen-shirt']) {
      expect(parseServerMessage({ ...message, equipment: { ...equipment, head } })).toEqual({
        ...message,
        equipment: { ...equipment, head: null },
      });
    }
    for (const bad of [
      { ...equipment, head: 3 },
      { ...equipment, wings: null },
    ]) {
      expect(parseServerMessage({ ...message, equipment: bad })).toBeNull();
    }
  });
});

describe('home messages (TASK-076)', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const at = { x: 39, z: 25, rotation: 3 };
  const save = (changes: object) => ({
    type: 'home-save',
    requestId: id,
    revision: 0,
    expectedTotal: -100,
    changes: { moves: [], sells: [], buys: [], ...changes },
  });

  it('accepts a save and refuses places outside the grid or anything extra', () => {
    const good = save({
      moves: [{ id, at: null }],
      sells: [id],
      buys: [{ sku: 'sofa-grey', at }],
    });
    expect(parseClientMessage(good)).toEqual(good);
    // On the terrace (TASK-086).
    const outside = save({ buys: [{ sku: 'plant', at: { x: -8, z: 2, rotation: 0 } }] });
    expect(parseClientMessage(outside)).toEqual(outside);
    for (const wrong of [
      { ...at, x: 40 },
      { ...at, x: -9 },
      { ...at, z: -1 },
      { ...at, rotation: 4 },
      { ...at, x: 1.5 },
      { ...at, y: 1 },
    ]) {
      expect(parseClientMessage(save({ buys: [{ sku: 'plant', at: wrong }] }))).toBeNull();
    }
    expect(parseClientMessage(save({ buys: [{ sku: 'plant', at, price: 1 }] }))).toBeNull();
    expect(parseClientMessage(save({ sells: Array(76).fill(id) }))).toBeNull();
    expect(parseClientMessage({ ...good, coins: 5 })).toBeNull();
  });

  it('accepts encoded layers of the walls and nothing else (TASK-077)', () => {
    const good = save({ structure: { floor: 'a1040', facesX: '.3Y9-.12' } });
    expect(parseClientMessage(good)).toEqual(good);
    for (const structure of [
      { floor: '' },
      { floor: '3a' },
      { floor: 'a12345' },
      { floor: 'a b' },
      { floor: 'ñ3' },
      { roof: 'a3' },
    ]) {
      expect(parseClientMessage(save({ structure })), JSON.stringify(structure)).toBeNull();
    }
  });

  it('accepts the answers of the room', () => {
    const items = [{ id, sku: 'plant', at, paidCoins: null }];
    const saved = {
      type: 'home-saved',
      requestId: id,
      revision: 1,
      coinsAfter: 5,
      items,
      structure: STARTER_STRUCTURE,
      delivery: null,
    };
    expect(parseServerMessage(saved)).toEqual(saved);
    const delivery = {
      arrivesInMs: 0,
      elapsedMs: 900,
      items: [
        { id, readyInMs: null },
        { id: id.replace('1', '2'), readyInMs: -40 },
      ],
    };
    expect(parseServerMessage({ ...saved, delivery })).toEqual({ ...saved, delivery });
    expect(parseServerMessage({ type: 'home-delivery', delivery })).not.toBeNull();
    expect(parseServerMessage({ type: 'home-delivery', delivery: null })).toBeNull();
    expect(parseHomeDelivery(null)).toBeNull();
    expect(parseHomeDelivery({ ...delivery, items: [] })).toBeUndefined();
    expect(parseClientMessage({ type: 'home-delivery-open' })).not.toBeNull();
    expect(parseClientMessage({ type: 'home-delivery-open', items: [] })).toBeNull();
    const unpainted = { ...STARTER_STRUCTURE, facesX: '.'.repeat(1040) };
    expect(parseServerMessage({ ...saved, structure: unpainted })).toBeNull();
    expect(
      parseServerMessage({ type: 'home-save-rejected', requestId: id, code: 'stale-layout' }),
    ).not.toBeNull();
    expect(
      parseServerMessage({ type: 'home-save-rejected', requestId: id, code: 'other' }),
    ).toBeNull();
    expect(parseServerMessage({ type: 'home-layout', revision: 2 })).not.toBeNull();
  });

  it('accepts the messages about a box, and nothing the browser could cheat with (TASK-084)', () => {
    const start = { type: 'home-assembly', action: 'start', itemId: id };
    const call = {
      type: 'home-assembly-call',
      requestId: id,
      itemId: id,
      expectedCoins: 1_349,
    };
    expect(parseClientMessage(start)).toEqual(start);
    expect(parseClientMessage({ ...start, action: 'stop' })).not.toBeNull();
    expect(parseClientMessage(call)).toEqual(call);
    for (const wrong of [
      { ...start, done: 8 },
      { ...start, seconds: 60 },
      { ...start, action: 'finish' },
      { ...start, itemId: 'box' },
      { ...call, expectedCoins: -1 },
      { ...call, userId: id },
    ]) {
      expect(parseClientMessage(wrong), JSON.stringify(wrong)).toBeNull();
    }

    const ordered = save({ buys: [{ sku: 'desk', at }], assembly: [0] });
    expect(parseClientMessage(ordered)).toEqual(ordered);
    expect(parseClientMessage(save({ assembly: [75] }))).toBeNull();
    expect(parseClientMessage(save({ assembly: Array(76).fill(0) }))).toBeNull();
    expect(parseClientMessage(save({ assembly: [{ index: 0, coins: 1 }] }))).toBeNull();
  });

  it('reads how far a box is, by itself and in the pieces of a home (TASK-084)', () => {
    const item = { id, sku: 'desk', at, paidCoins: 11_900 };
    const boxed = { ...item, assembly: { by: 'player', done: 3 } };
    expect(parseHomeItems([item, boxed, { ...item, assembly: null }])).toHaveLength(3);
    expect(parseHomeItems([{ ...item, assembly: { by: 'somebody', done: 3 } }])).toBeNull();
    expect(parseHomeItems([{ ...item, assembly: { by: 'player', done: 21 } }])).toBeNull();
    const news = { type: 'home-assembly', itemId: id, done: 3, playerId: 'p1', elapsedMs: 40 };
    expect(parseServerMessage(news)).toEqual(news);
    expect(parseServerMessage({ ...news, playerId: null })).not.toBeNull();
    expect(parseServerMessage({ ...news, done: -1 })).toBeNull();
  });
});

describe('the kitchen (TASK-087)', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const start = {
    type: 'home-cook-start',
    requestId: id,
    recipeId: 'roast-chicken',
    servings: 4,
    expectedCoins: 1_120,
  };

  it('accepts what the browser may ask, and nothing else', () => {
    expect(parseClientMessage(start)).toEqual(start);
    expect(parseClientMessage({ ...start, recipeId: 'caviar' })).toBeNull();
    for (const servings of [0, 3, 9]) {
      expect(parseClientMessage({ ...start, servings })).toBeNull();
    }
    expect(parseClientMessage({ ...start, expectedCoins: -1 })).toBeNull();
    expect(parseClientMessage({ type: 'home-cook', action: 'finish' })).toBeNull();
    expect(parseClientMessage({ type: 'home-cook', action: 'resume', doneMs: 5 })).toBeNull();
    expect(parseClientMessage({ type: 'home-food', action: 'serve', dishId: 'x' })).toBeNull();
    expect(parseClientMessage({ type: 'home-plate', plateId: id, how: 'sink' })).not.toBeNull();
    expect(parseClientMessage({ type: 'home-plate', plateId: id, how: 'throw' })).toBeNull();
  });

  it('reads a kitchen and the meal of a recipe', () => {
    const kitchen = {
      cooking: { recipeId: 'tomato-pasta', servings: 2, doneMs: 8_000, playerId: null },
      dishes: [
        {
          id,
          recipeId: 'garden-salad',
          servings: 1,
          cookedServings: 4,
          place: 'fridge',
          keepsMs: 0,
        },
      ],
      plates: [{ id, recipeId: 'roast-chicken', x: 1.5, z: -0.25 }],
    };
    expect(parseHomeKitchen(kitchen)).toEqual(kitchen);
    expect(parseHomeKitchen({ ...kitchen, plates: Array(9).fill(kitchen.plates[0]) })).toBeNull();
    expect(parseServerMessage({ type: 'home-kitchen', kitchen })).not.toBeNull();
    const meal = { type: 'player-action', playerId: 'p', actionId: 'eat', at: 1 };
    expect(parseServerMessage({ ...meal, itemId: 'roast-chicken' })).not.toBeNull();
  });
});
