/**
 * Spell item data (fork): effect ids must survive, or activities point at effects that no longer exist.
 */
import { describe, it, expect } from 'vitest';
import { prepareSpellItemData } from '~/src/helpers/spellItemData';

const spell = () => ({
  _id: 'item000000000000',
  uuid: 'Compendium.x.Item.item000000000000',
  folder: 'f',
  sort: 5,
  _stats: { coreVersion: '14' },
  name: 'Made-up blessing',
  system: { activities: { a: { effects: [{ _id: 'effect0000000000' }] } } },
  effects: [{ _id: 'effect0000000000', name: 'Blessed', origin: 'Actor.abc' }]
});

describe('prepareSpellItemData', () => {
  it('keeps the effect ids the activities point at', () => {
    const data = prepareSpellItemData(spell());
    const wanted = data.system.activities.a.effects.map((e) => e._id);
    expect(data.effects.map((e) => e._id)).toEqual(wanted);
  });

  it('drops document metadata and effect origins', () => {
    const data = prepareSpellItemData(spell());
    for (const key of ['_id', 'uuid', 'folder', 'sort', '_stats']) expect(data).not.toHaveProperty(key);
    expect(data.effects[0]).not.toHaveProperty('origin');
  });
});
