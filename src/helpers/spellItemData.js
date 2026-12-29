/**
 * Embedded effects of a compendium spell that is being added to a character (fork).
 *
 * The origin points at the compendium and is removed. The effect ids are kept on purpose: a spell's
 * activities list the effects they apply by id (Bless, Guidance, Hold Person), so without the id the
 * chat card has nothing to apply. Upstream (up to 2.15.1) deletes them.
 */
export function prepareSpellEffects(data) {
  if (Array.isArray(data?.effects)) {
    data.effects = data.effects.map((effect) => {
      const copy = { ...effect };
      delete copy.origin;
      return copy;
    });
  }
  return data;
}
