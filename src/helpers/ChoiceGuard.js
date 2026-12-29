/**
 * Choice guard (fork): the dnd5e advancement window lets Next and Complete through while a counter such as
 * "Chosen: 0 of 1" or "Select 2 more Languages" is still open. This reads those counters from the window's own
 * text and, when one is unsatisfied, asks before the click goes through. "Continue anyway" always works, so a
 * step that cannot be satisfied never traps anyone.
 */

const COUNTER_KEYS = {
  chosen: 'DND5E.ADVANCEMENT.ItemChoice.Chosen',
  remaining: 'DND5E.ADVANCEMENT.Trait.ChoicesRemaining'
};

const FALLBACK = {
  chosen: 'Chosen: {current} of {max}',
  remaining: 'Select {count} more {type}'
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const localized = (kind) => {
  try {
    const text = game?.i18n?.localize?.(COUNTER_KEYS[kind]);
    if (text && text !== COUNTER_KEYS[kind]) return text;
  } catch (e) {
    // fall through to the English text
  }
  return FALLBACK[kind];
};

/** Turn "Chosen: {current} of {max}" into a regex that captures each placeholder. */
export const patternFor = (template) => {
  const names = [];
  const source = escapeRegex(template)
    .replace(/\\\{(\w+)\\\}/g, (_, name) => {
      names.push(name);
      return name === 'type' ? '[^\\n]*' :'(\\d+)';
    })
    .replace(/\s+/g, '\\s+');
  return { regex: new RegExp(source, 'gi'), names: names.filter((n) => n !== 'type') };
};

/**
 * Open counters in the text of one advancement window.
 * @returns {Array<{kind: string, current?: number, max?: number, count?: number, text: string}>}
 */
export const findOpenCounters = (text) => {
  const found = [];
  const source = String(text ?? '');
  for (const kind of ['chosen', 'remaining']) {
    const { regex, names } = patternFor(localized(kind));
    for (const match of source.matchAll(regex)) {
      const values = {};
      names.forEach((name, i) => { values[name] = Number(match[i + 1]); });
      if (kind === 'chosen' && values.current < values.max) {
        found.push({ kind, current: values.current, max: values.max, text: match[0].trim() });
      }
      if (kind === 'remaining' && values.count > 0) {
        found.push({ kind, count: values.count, text: match[0].trim() });
      }
    }
  }
  return found;
};

const askToContinue = async (counters) => {
  const lines = counters.map((c) => c.text).join('; ');
  const content = `<p>This step still has choices open: <strong>${lines.replace(/</g, '&lt;')}</strong>.</p>`
    + '<p>Go back and finish them, or continue anyway if there is nothing more to pick here.</p>';
  const title = 'Choices still open';
  try {
    const V2 = foundry?.applications?.api?.DialogV2;
    if (V2?.confirm) {
      return !!(await V2.confirm({
        window: { title },
        content,
        yes: { label: 'Continue anyway' },
        no: { label: 'Go back', default: true },
        rejectClose: false
      }));
    }
    return !!(await Dialog.confirm({ title, content, yes: () => true, no: () => false, defaultYes: false }));
  } catch (e) {
    // a dialog that cannot open must not trap the player
    return true;
  }
};

/** The window's text without the spell steps that are picked on the Spells tab instead. */
export const stepText = (root) => {
  let text = String(root?.innerText ?? root?.textContent ?? '');
  for (const form of root?.querySelectorAll?.('form.gas-spell-choice-delegated') ?? []) {
    const own = String(form.innerText ?? form.textContent ?? '');
    if (own) text = text.replace(own, '');
  }
  return text;
};

/**
 * Watch Next and Complete in a captured advancement window.
 * The click is stopped in the capture phase while a counter is open; "Continue anyway" replays it once.
 */
export const guardChoiceButtons = (element, isAutomated = () => false) => {
  const root = element?.[0] ?? element;
  // an empty jQuery object arrives when the manager window has no element yet
  if (!root?.dataset || !root.addEventListener || root.dataset.gasChoiceGuard) return;
  root.dataset.gasChoiceGuard = '1';
  let override = false;
  let asking = false;
  root.addEventListener('click', async (event) => {
    const button = event.target?.closest?.('button[data-action="next"], button[data-action="complete"]');
    if (!button || override) return;
    // automated advancement (a setting) clicks Next itself and must never wait for a dialog
    if (isAutomated()) return;
    if (asking) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const counters = findOpenCounters(stepText(root));
    if (!counters.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    asking = true;
    let go = false;
    try {
      go = await askToContinue(counters);
    } finally {
      asking = false;
    }
    if (go) {
      override = true;
      try {
        // the window may have re-rendered while the box was open: click the live button
        (root.querySelector?.(`button[data-action="${button.dataset?.action}"]`) ?? button).click();
      } finally {
        override = false;
      }
    }
  }, true);
};

/** True when the character still carries the player's own name, which Studio fills in by default. */
export const nameIsPlayerName = (name, userName) => {
  const a = String(name ?? '').trim().toLowerCase();
  const b = String(userName ?? '').trim().toLowerCase();
  return !!a && !!b && a === b;
};

/**
 * Create Character guard: ask once before creating a character named after the player.
 * @returns {Promise<boolean>} true to go on
 */
export const confirmCharacterName = async (name, userName = globalThis.game?.user?.name) => {
  if (!nameIsPlayerName(name, userName)) return true;
  const V2 = globalThis.foundry?.applications?.api?.DialogV2;
  const content = `<p>The character is still named after you (<strong>${String(name).replace(/</g, '&lt;')}</strong>).</p><p>Create it with that name, or go back and type the character's name?</p>`;
  try {
    if (V2?.confirm) {
      return !!(await V2.confirm({
        window: { title: 'Character name' },
        content,
        yes: { label: 'Create anyway' },
        no: { label: 'Go back', default: true },
        rejectClose: false
      }));
    }
    return !!(await Dialog.confirm({ title: 'Character name', content, yes: () => true, no: () => false, defaultYes: false }));
  } catch (e) {
    return true;
  }
};

const BACKGROUND_NOTE = ' (already given by your background)';

/** Skill keys ("skills:ins") that the background item grants outright. */
export const backgroundSkillGrants = (backgroundItem) => {
  try {
    const advancements = backgroundItem?.advancement?.byType?.Trait;
    const list = advancements ? [...advancements] : [];
    return new Set(
      list.flatMap((advancement) => [...(advancement?.configuration?.grants ?? [])]).filter((g) => String(g).startsWith('skills:'))
    );
  } catch (e) {
    return new Set();
  }
};

/**
 * Mark the skills the background already gives in a species skill step, so a player does not pick one twice and
 * lose it. Works on the option list and on the chosen slots; safe to call repeatedly.
 */
export const markBackgroundSkills = (element, backgroundItem) => {
  const root = element?.[0] ?? element;
  const grants = backgroundSkillGrants(backgroundItem);
  if (!root?.querySelectorAll || !grants.size) return 0;
  let marked = 0;
  for (const option of root.querySelectorAll('option')) {
    if (grants.has(option.value) && !option.textContent.includes(BACKGROUND_NOTE)) {
      option.textContent += BACKGROUND_NOTE;
      marked += 1;
    }
  }
  for (const slot of root.querySelectorAll('li[data-key]')) {
    const title = slot.querySelector('.title');
    if (grants.has(slot.dataset.key) && title && !title.textContent.includes(BACKGROUND_NOTE.trim())) {
      const note = globalThis.document?.createElement?.('span');
      if (note) {
        note.textContent = BACKGROUND_NOTE;
        title.append(note);
      } else {
        title.textContent += BACKGROUND_NOTE;
      }
      marked += 1;
    }
  }
  return marked;
};

/** Keep the marks up to date while the step re-renders. */
export const watchBackgroundSkills = (element, getBackground) => {
  const root = element?.[0] ?? element;
  if (!root?.addEventListener || typeof MutationObserver === 'undefined' || root.dataset?.gasSkillMarks) return;
  root.dataset.gasSkillMarks = '1';
  const run = () => markBackgroundSkills(root, getBackground());
  run();
  new MutationObserver(run).observe(root, { childList: true, subtree: true });
};
