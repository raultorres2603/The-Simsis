import { STARTER_STRUCTURE, WORLDS, type MapId } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { portalDestination } from './homeTravel';

const door = (map: MapId, id: string) => WORLDS[map].portals.find((portal) => portal.id === id)!;
const homeIn = (building: number) => ({
  building,
  unit: 1,
  squareMetres: 65,
  rentCoins: 89_000,
  residents: [],
  layoutRevision: 0,
  delivery: null,
  items: [],
  structure: STARTER_STRUCTURE,
});

describe('portalDestination', () => {
  it('leaves the ordinary doors alone, with or without a home', () => {
    expect(portalDestination(door('plaza', 'mall-gate'), 'plaza', undefined)).toEqual({
      map: 'mall',
      entry: 'plaza-gate',
    });
  });

  it('opens only the building the player lives in', () => {
    // Building 4 is the second one of street 2.
    const home = homeIn(4);
    expect(portalDestination(door('street', 'door-1'), 'street', home)).toEqual({
      map: 'house',
      entry: 'front-door',
    });
    expect(portalDestination(door('street', 'door-0'), 'street', home)).toEqual({
      refused: 'street.notYours',
      params: { building: 4 },
    });
  });

  it('leaves home at the door of the own building, and arrives from the plaza at the gate', () => {
    const exit = door('house', 'front-door');
    expect(portalDestination(exit, 'house', homeIn(3))).toEqual({ map: 'street', entry: 'door-0' });
    expect(portalDestination(exit, 'house', homeIn(4))).toEqual({ map: 'street', entry: 'door-1' });
    expect(portalDestination(door('plaza', 'street-gate'), 'plaza', homeIn(4))).toEqual({
      map: 'street',
      entry: 'plaza-gate',
    });
  });

  it('goes nowhere before the address is known', () => {
    expect(portalDestination(door('plaza', 'street-gate'), 'plaza', undefined)).toEqual({
      refused: 'home.loadError',
    });
  });
});
