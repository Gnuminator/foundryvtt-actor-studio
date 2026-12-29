import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('svelte/store');

// aitool: upstream (up to 2.15.1) deletes effect ids when the Spells tab adds a spell.
describe('spells added by the Spells tab keep their effect ids', () => {
  let spellModule;

  const bless = () => ({
    id: 'bless',
    name: 'Bless',
    uuid: 'Compendium.dnd5e.spells.Item.bless',
    toObject: () => ({
      _id: 'bless',
      name: 'Bless',
      type: 'spell',
      system: { level: 1, activities: { a: { effects: [{ _id: 'eff1' }] } } },
      effects: [{ _id: 'eff1', name: 'Bless', origin: 'Compendium.x' }],
    }),
  });

  beforeEach(async () => {
    vi.resetModules();

    global.window = global;
    global.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
    global.foundry = { utils: { deepClone: (o) => JSON.parse(JSON.stringify(o)) } };
    global.game = {
      settings: { get: vi.fn(() => true) },
      actors: { get: vi.fn(), contents: [] },
    };
    global.window.GAS = {
      log: { d: vi.fn(), w: vi.fn(), e: vi.fn(), g: vi.fn(), p: vi.fn() },
      dnd5eRules: '2014',
    };

    const { writable } = await vi.importActual('svelte/store');

    vi.doMock('~/src/stores/index', () => ({
      activeTab: writable('spells'),
      tabs: writable([]),
      readOnlyTabs: writable([]),
      preAdvancementSelections: writable({}),
      dropItemRegistry: { advanceQueue: vi.fn() },
      characterClass: writable({
        name: 'Cleric',
        system: { identifier: 'cleric', spellcasting: { progression: 'full' } },
      }),
      characterSubClass: writable(null),
      level: writable(1),
      isLevelUp: writable(false),
      newLevelValueForExistingClass: writable(false),
      levelUpClassObject: writable(null),
      classUuidForLevelUp: writable(null),
    }));

    vi.doMock('~/src/stores/storeDefinitions', () => ({
      actorInGame: writable({}),
    }));

    vi.doMock('~/src/lib/workflow.js', () => ({
      handleAdvancementCompletion: vi.fn(),
      handleFinalizeSpells: vi.fn(),
      handleSpellsCompleteLevelUp: vi.fn(async () => {}),
    }));

    vi.doMock('~/src/helpers/AdvancementManager', () => ({
      AdvancementManager: class AdvancementManager {},
      destroyAdvancementManagers: vi.fn(),
      createTestAdvancementManager: vi.fn(),
      default: { destroyAdvancementManagers: vi.fn() },
    }));

    vi.doMock('~/src/helpers/Utility', () => ({
      getPacksFromSettings: vi.fn(() => []),
      extractItemsFromPacksAsync: vi.fn(() => Promise.resolve([])),
      advancementEntriesToArray: vi.fn((v) => (Array.isArray(v) ? v : [])),
    }));

    spellModule = await import('~/src/stores/spellSelection.js');
  });

  it('creates Bless with the effect id its activity points at, and without the origin', async () => {
    const actor = {
      name: 'Cleric',
      id: 'cleric-1',
      items: [],
      createEmbeddedDocuments: vi.fn(async (_type, items) => items),
    };
    global.game.actors.get.mockImplementation((id) => (id === actor.id ? actor : null));
    spellModule.selectedSpells.set(new Map([['bless', { itemData: bless() }]]));

    await spellModule.finalizeSpellSelection(actor);
    const created = actor.createEmbeddedDocuments.mock.calls[0][1][0];

    expect(created.effects).toEqual([{ _id: 'eff1', name: 'Bless' }]);
    expect(created.system.activities.a.effects[0]._id).toBe(created.effects[0]._id);
  });
});
