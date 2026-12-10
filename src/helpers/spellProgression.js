import spellsKnownData from '~/src/stores/spellsKnown.json';
import { advancementEntriesToArray, getAdvancementEntryCount } from '~/src/helpers/Utility';

function getSpellsFromTable(classIdentifier, level, rulesVersion) {
  const normalizedClass = String(classIdentifier || '').toLowerCase();
  const numericLevel = Number(level) || 0;
  if (!normalizedClass || numericLevel <= 0) return null;

  const levelData = spellsKnownData.levels.find((entry) => Number(entry.level) === numericLevel);
  const rawValue = levelData?.[normalizedClass]?.[rulesVersion] ?? levelData?.[normalizedClass];
  if (typeof rawValue !== 'string') return null;

  const normalized = rawValue.trim();
  if (!normalized) return null;

  // New format: spells-only values (e.g. "6", "All")
  // Backward compatibility: old "cantrips / spells" format
  const spellsRaw = normalized.includes('/')
    ? normalized.split('/').map((entry) => String(entry ?? '').trim())[1]
    : normalized;

  if (!spellsRaw) return null;
  return {
    spells: Number.parseInt(spellsRaw, 10) || 0,
    hasAllSpells: spellsRaw.toLowerCase() === 'all'
  };
}

function isAllSpellsToken(raw) {
  return String(raw ?? '').trim().toLowerCase() === 'all';
}

/**
 * Read a ScaleValue entry at a level.
 * Returns { value, hasAllSpells } where value is a finite number or null.
 * "All" (any case) is treated as hasAllSpells=true with value=null.
 * Numeric parsing behavior is unchanged for backwards compatibility.
 */
function getScaleValueAtLevel(advancement, level) {
  const numericLevel = Number(level) || 0;
  const empty = { value: null, hasAllSpells: false };

  const extractEntry = (entry) => {
    if (entry === undefined || entry === null) return empty;

    const raw = (typeof entry === 'object' && !Array.isArray(entry))
      ? (entry.value ?? entry.number ?? entry.n)
      : entry;

    if (isAllSpellsToken(raw)) {
      return { value: null, hasAllSpells: true };
    }

    if (typeof entry === 'object' && !Array.isArray(entry)) {
      const parsedNested = Number.parseInt(raw, 10);
      if (Number.isFinite(parsedNested)) return { value: parsedNested, hasAllSpells: false };
    }

    const parsed = Number.parseInt(entry, 10);
    if (Number.isFinite(parsed)) return { value: parsed, hasAllSpells: false };
    return empty;
  };

  const getFromLevelMap = (mapLike) => {
    if (!mapLike || typeof mapLike !== 'object' || Array.isArray(mapLike)) return null;

    // Handle Map objects (dnd5e 5.3+)
    if (mapLike instanceof Map) {
      const exact = mapLike.get(numericLevel) ?? mapLike.get(String(numericLevel));
      if (exact !== undefined && exact !== null) {
        const parsed = extractEntry(exact);
        if (parsed.hasAllSpells || Number.isFinite(parsed.value)) return parsed;
      }
      // Fallback: find closest lower level
      const keys = Array.from(mapLike.keys()).map(k => Number(k)).filter(k => Number.isFinite(k) && k <= numericLevel).sort((a, b) => b - a);
      for (const key of keys) {
        const parsed = extractEntry(mapLike.get(key));
        if (parsed.hasAllSpells || Number.isFinite(parsed.value)) return parsed;
      }
      return null;
    }

    const exact = mapLike[String(numericLevel)] ?? mapLike[numericLevel];
    if (exact !== undefined && exact !== null) {
      const parsed = extractEntry(exact);
      if (parsed.hasAllSpells || Number.isFinite(parsed.value)) return parsed;
    }

    // Fallback: choose the closest lower level key if present.
    const levelKeys = Object.keys(mapLike)
      .map((k) => Number.parseInt(k, 10))
      .filter((k) => Number.isFinite(k) && k <= numericLevel)
      .sort((a, b) => b - a);
    for (const key of levelKeys) {
      const parsed = extractEntry(mapLike[String(key)] ?? mapLike[key]);
      if (parsed.hasAllSpells || Number.isFinite(parsed.value)) return parsed;
    }
    return null;
  };

  const configLevels = getFromLevelMap(advancement?.configuration?.levels);
  if (configLevels) return configLevels;

  const configScale = getFromLevelMap(advancement?.configuration?.scale);
  if (configScale) return configScale;

  const configValues = getFromLevelMap(advancement?.configuration?.values);
  if (configValues) return configValues;

  // Some ScaleValue payloads store level-indexed values as objects directly on value.
  const objectValue = getFromLevelMap(advancement?.value);
  if (objectValue) return objectValue;

  // Fallback for non-dnd5e map-based payloads that provide a plain progression array.
  const levelsArray = advancement?.levels;
  if (Array.isArray(levelsArray)) {
    const startLevel = Number(advancement?.level || 1);
    const index = numericLevel - startLevel;
    if (index >= 0 && index < levelsArray.length) {
      return extractEntry(levelsArray[index]);
    }
  }

  if (isAllSpellsToken(advancement?.value)) {
    return { value: null, hasAllSpells: true };
  }
  const directValue = Number.parseInt(advancement?.value, 10);
  if (Number.isFinite(directValue)) return { value: directValue, hasAllSpells: false };

  if (isAllSpellsToken(advancement?.configuration?.value)) {
    return { value: null, hasAllSpells: true };
  }
  const configValue = Number.parseInt(advancement?.configuration?.value, 10);
  if (Number.isFinite(configValue)) return { value: configValue, hasAllSpells: false };

  return empty;
}

function getSpellLimitsFromAdvancements(classItem, level, { classIdentifier, rulesVersion } = {}) {
  const advancements = advancementEntriesToArray(classItem?.system?.advancement);
  if (advancements.length === 0) return null;

  const numericLevel = Number(level) || 0;
  if (numericLevel <= 0) return null;

  const applicable = advancements.filter((adv) =>
    adv?.type === 'ScaleValue' && Number(adv?.level || 0) <= numericLevel
  );
  if (!applicable.length) return null;

  let cantrips = null;
  let spellsKnown = null;
  let preparedSpells = null;
  let hasAllSpells = false;

  for (const advancement of applicable) {
    const title = String(advancement?.title || '').toLowerCase();
    const scale = getScaleValueAtLevel(advancement, numericLevel);
    const value = scale.value;
    const entryHasAllSpells = scale.hasAllSpells === true;

    // "All" only applies to leveled spell progression, not cantrips.
    if (entryHasAllSpells) {
      if (title === 'cantrips known' || title.includes('cantrip')) continue;

      if (
        title === 'spells known'
        || (title.includes('spell') && !title.includes('prepared'))
      ) {
        hasAllSpells = true;
        spellsKnown = 0;
      }
      continue;
    }

    if (!Number.isFinite(value)) continue;

    if (title === 'cantrips known' || title.includes('cantrip')) {
      cantrips = value;
      continue;
    }

    if (title === 'spells known') {
      spellsKnown = value;
      continue;
    }

    if (title.includes('prepared') && title.includes('spell')) {
      preparedSpells = value;
      continue;
    }

    if (title.includes('spell') && !title.includes('prepared')) {
      spellsKnown = value;
    }
  }

  const normalizedClass = String(classIdentifier || '').toLowerCase();
  const shouldUsePreparedAsSpellsKnown = (
    rulesVersion === '2024'
    && normalizedClass === 'sorcerer'
    && spellsKnown === null
    && preparedSpells !== null
    && !hasAllSpells
  );
  const resolvedSpells = hasAllSpells
    ? 0
    : (spellsKnown ?? (shouldUsePreparedAsSpellsKnown ? preparedSpells : null));

  if (cantrips === null && resolvedSpells === null && !hasAllSpells) return null;

  return {
    cantrips: cantrips === null ? null : Math.max(0, cantrips),
    spells: resolvedSpells === null ? null : Math.max(0, resolvedSpells),
    hasAllSpells
  };
}

const slugifyIdentifier = (text) => String(text || '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

/**
 * Extra cantrips an Active Effect on the actor adds on top of the class advancement.
 * dnd5e exposes each class ScaleValue as actor.system.scale.<class>.<identifier>.value, and an
 * effect that changes that path (Thaumaturge: +1 on cantrips-known) shows up there but not in the
 * class advancement data. The bonus is live value minus what the advancement alone gives at the
 * class level the actor has now. Any effect that raises cantrips known counts, not one feature.
 *
 * @returns {number} 0 when the actor has no such scale value yet (class not on the actor)
 */
export function getEffectCantripBonus({ actor, classIdentifier, classItem } = {}) {
  const identifier = String(classIdentifier || '').toLowerCase();
  const scaleGroup = actor?.system?.scale?.[identifier];
  if (!identifier || !scaleGroup) return 0;

  const actorClass = actor?.items?.find?.((item) => item?.type === 'class'
    && String(item?.system?.identifier || item?.name || '').toLowerCase() === identifier);
  const classLevel = Number(actorClass?.system?.levels) || 0;
  if (classLevel <= 0) return 0;

  let bonus = 0;
  const advancements = advancementEntriesToArray(classItem?.system?.advancement ?? actorClass?.system?.advancement)
    .filter((adv) => adv?.type === 'ScaleValue' && String(adv?.title || '').toLowerCase().includes('cantrip'));
  for (const adv of advancements) {
    const scaleKey = adv?.configuration?.identifier || slugifyIdentifier(adv?.title);
    const entry = scaleGroup[scaleKey];
    // dnd5e prepares the scale value after effects run, so system.scale can read the plain class
    // value while actor.overrides still holds what the effect set (seen live: scale 3, override 4).
    const overrideEntry = actor?.overrides?.system?.scale?.[identifier]?.[scaleKey];
    const liveScale = Number(entry?.value ?? entry?.number ?? entry);
    const liveOverride = Number(overrideEntry?.value ?? overrideEntry?.number ?? overrideEntry);
    const live = Math.max(Number.isFinite(liveScale) ? liveScale : -Infinity, Number.isFinite(liveOverride) ? liveOverride : -Infinity);
    // upstream 2.12 returns { value, hasAllSpells } here, not a bare number
    const base = getScaleValueAtLevel(adv, classLevel)?.value;
    if (Number.isFinite(live) && Number.isFinite(base) && live > base) bonus += live - base;
  }
  return bonus;
}

export function getSpellLimitsForClassLevel({ classIdentifier, classItem, level, rulesVersion = '2014' }) {
  const fromAdvancements = getSpellLimitsFromAdvancements(classItem, level, { classIdentifier, rulesVersion });
  const fromTable = getSpellsFromTable(classIdentifier, level, rulesVersion);

  if (!fromAdvancements && !fromTable) return null;

  const hasAllSpells = Boolean(fromAdvancements?.hasAllSpells || fromTable?.hasAllSpells);

  return {
    // Cantrip limits come from advancements only; table cantrip data is intentionally ignored.
    cantrips: Math.max(0, fromAdvancements?.cantrips ?? 0),
    // Spells-known comes from explicit Spells Known advancement, else fallback to spellsKnown.json.
    // "All" casters never require a numeric spell pick count.
    spells: hasAllSpells ? 0 : Math.max(0, (fromAdvancements?.spells ?? fromTable?.spells ?? 0)),
    hasAllSpells
  };
}

export function getSpellDeltaForClassLevel({
  classIdentifier,
  classItem,
  oldLevel,
  newLevel,
  rulesVersion = '2014'
}) {
  const oldLimits = getSpellLimitsForClassLevel({ classIdentifier, classItem, level: oldLevel, rulesVersion });
  const newLimits = getSpellLimitsForClassLevel({ classIdentifier, classItem, level: newLevel, rulesVersion });
  if (!oldLimits || !newLimits) return null;

  if (oldLimits.hasAllSpells || newLimits.hasAllSpells) {
    return {
      cantrips: Math.max(0, newLimits.cantrips - oldLimits.cantrips),
      spells: 0,
      hasAllSpells: true
    };
  }

  return {
    cantrips: Math.max(0, newLimits.cantrips - oldLimits.cantrips),
    spells: Math.max(0, newLimits.spells - oldLimits.spells),
    hasAllSpells: false
  };
}
