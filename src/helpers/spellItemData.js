/**
 * Prepare a compendium spell's data for adding to a character (fork).
 *
 * Document and ownership metadata that can carry stale references is removed. Embedded effect ids are kept on
 * purpose: a spell's activities list the effects they apply by id (Bless, Guidance, Hold Person), so a new id
 * leaves the chat card with nothing to apply.
 */
export function prepareSpellItemData(data) {
  delete data._id;
  delete data.uuid;
  delete data.parent;
  delete data.pack;
  delete data.folder;
  delete data.sort;
  delete data._stats;

  if (Array.isArray(data.effects)) {
    data.effects = data.effects.map((effect) => {
      const copy = { ...effect };
      delete copy.origin;
      return copy;
    });
  }

  return data;
}
