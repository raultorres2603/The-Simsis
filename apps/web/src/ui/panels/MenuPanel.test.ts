import { expect, it } from 'vitest';
import { MENU_ENTRIES } from './MenuPanel';

it('the menu keeps every panel that had a button on the screen, and only real news', () => {
  expect(MENU_ENTRIES.map(({ id }) => id)).toEqual([
    'home',
    'avatar',
    'jobs',
    'shop',
    'friends',
    'map',
    'missions',
    'notifications',
    'account',
    'settings',
  ]);
  const quiet = { isJobless: false, hasDelivery: false };
  const all = { isJobless: true, hasDelivery: true };
  expect(MENU_ENTRIES.filter(({ newsOf }) => newsOf?.(quiet))).toEqual([]);
  expect(MENU_ENTRIES.filter(({ newsOf }) => newsOf?.(all)).map(({ id }) => id)).toEqual([
    'jobs',
    'notifications',
  ]);
});
