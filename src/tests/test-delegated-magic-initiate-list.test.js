import { describe, it, expect, vi, beforeEach } from 'vitest';

// aitool: with spell selection on, Magic Initiate is picked on the Spells tab (upstream #306);
// a background that names a list must still limit it there.
vi.mock('~/src/helpers/Utility', () => ({ safeGetSetting: vi.fn(() => true) }));

import { collectPendingSpellItemChoiceGrants } from '~/src/helpers/spellItemChoiceGrants';

const collection = (entries) => Object.assign(entries, { get: (id) => entries.find((i) => i.id === id) });

const actorWith = (origin) => {
  const background = { id: 'bg', type: 'background', name: 'Sage', system: {} };
  const feat = {
    id: 'mi', type: 'feat', name: 'Magic Initiate',
    flags: origin ? { dnd5e: { advancementOrigin: origin } } : {},
    system: {
      advancement: [{
        _id: 'adv1', type: 'ItemChoice', title: 'Cantrips',
        configuration: { type: 'spell', choices: { 0: { count: 2 } }, restriction: {} },
        value: {},
      }],
    },
  };
  const actor = { system: { details: { level: 1 } }, items: collection([background, feat]) };
  feat.parent = actor;
  return actor;
};

describe('delegated Magic Initiate grants', () => {
  beforeEach(() => {
    global.window = global;
    global.window.GAS = { log: { d: vi.fn(), w: vi.fn(), e: vi.fn() } };
  });

  it('limits a background feat to the background list', () => {
    expect(collectPendingSpellItemChoiceGrants(actorWith('bg.x'))[0].spellLists).toEqual(['wizard']);
  });

  it('leaves a freely chosen feat with all three lists', () => {
    expect(collectPendingSpellItemChoiceGrants(actorWith(null))[0].spellLists).toEqual(['cleric', 'druid', 'wizard']);
  });
});
