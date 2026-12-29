/**
 * Fork: closing Actor Studio mid-advancement and resuming must not leave two runs working on the
 * one queue (the background was lost that way).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const dropped = [];

// setup.js stubs svelte/store; the queue needs real stores
vi.mock('svelte/store', async (importOriginal) => await importOriginal());

vi.mock('~/src/stores/index', () => ({
  activeTab: { subscribe: (fn) => { fn('advancements'); return () => {}; }, set: vi.fn(), update: vi.fn() },
  tabs: { update: vi.fn(), subscribe: (fn) => { fn([]); return () => {}; } },
  isLevelUp: { value: false },
  levelUpTabs: { value: [], update: vi.fn() },
  preAdvancementSelections: { set: vi.fn() },
  actorInGame: { subscribe: (fn) => { fn(null); return () => {}; } },
}));

vi.mock('~/src/stores/startingEquipment', () => ({ compatibleStartingEquipment: { subscribe: vi.fn() } }));
vi.mock('~/src/stores/storeDefinitions', () => ({ goldRoll: { subscribe: vi.fn() } }));
vi.mock('~/src/helpers/WorkflowStateMachine', () => ({ getWorkflowFSM: vi.fn(), WORKFLOW_EVENTS: {} }));

vi.mock('~/src/helpers/constants', () => ({ MODULE_ID: 'foundryvtt-actor-studio' }));

vi.mock('~/src/helpers/Utility', () => ({
  delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  prepareItemForDrop: async (next) => next.itemData,
  dropItemOnCharacter: async (actor, item) => { dropped.push(item.name); return true; },
  safeGetSetting: (module, key, fallback) => fallback,
  isAdvancementAutomationEnabled: () => false,
  getAdvancementAutomationConfig: () => ({}),
}));

vi.mock('~/src/helpers/advancementChoiceDetection', () => ({
  shouldRunAdvancementAutoAdvance: () => false,
  markAdvancementChoiceControlsSeen: () => {},
  shouldAutoSkipAdvancementStep: () => false,
}));

vi.mock('~/src/helpers/PendingSubclass', () => ({
  savePendingSubclass: vi.fn(),
  clearPendingSubclassIfDone: vi.fn(),
}));

const item = (id) => ({ id, actor: {}, itemData: { name: id } });

describe('a cancelled advancement run', () => {
  let registry;
  let panelHtml;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    dropped.length = 0;
    panelHtml = '<div>step</div>';
    globalThis.window = globalThis.window || globalThis;
    window.GAS = { log: { d: vi.fn(), e: vi.fn(), w: vi.fn() } };
    globalThis.$ = () => ({ length: 1, html: () => panelHtml, find: () => ({ each: () => {} }) });
    ({ dropItemRegistry: registry } = await import('~/src/stores/advancements.js'));
  });

  afterEach(() => {
    vi.useRealTimers();
    delete globalThis.$;
  });

  it('leaves the queue to the next run and never settles', async () => {
    let firstSettled = false;
    registry.add(item('race'));
    registry.add(item('background'));
    registry.advanceQueue().then(() => { firstSettled = true; });
    await vi.advanceTimersByTimeAsync(2000); // waiting for the player on the race step
    expect(dropped).toEqual(['race']);

    registry.cancel(); // Actor Studio closed
    registry.add(item('background'));
    registry.add(item('characterClass'));
    let secondResult;
    registry.advanceQueue().then((r) => { secondResult = r; });
    await vi.advanceTimersByTimeAsync(2000);
    expect(dropped).toEqual(['race', 'background']); // one run, one item at a time

    panelHtml = '';
    await vi.advanceTimersByTimeAsync(5000);
    expect(dropped).toEqual(['race', 'background', 'characterClass']);
    expect(secondResult).toBe(true);
    expect(firstSettled).toBe(false);
  });
});
