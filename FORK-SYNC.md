# Fork sync: pulling an upstream Actor Studio release

This fork (`Gnuminator/foundryvtt-actor-studio`) carries a few fixes on top of upstream
(`geoidesic/foundryvtt-actor-studio`) in the branch `aitool/fixes`. Remotes: `origin` is the fork,
`upstream` is geoidesic. Nothing is ever pushed to `upstream`, and we open no issues or pull requests there.

Our commits on top of upstream 2.10.5 (one fix each, so a rebase conflict is easy to place):

1. (dropped in 2.12.1-aitool.1: upstream fixed it) jQuery selector error on advancement dialogs (`src/hooks/captureAdvancement.js`)
2. Doubled `black-parchment.webp` path (`src/components/organisms/dnd5e/Tabs/Advancements.svelte`)
3. Usage tracking off by default (upstream 2.12.1 also defaults it to off; our welcome text stays) (`src/settings/index.ts`, `src/app/WelcomeAppShell.svelte`)
4. Subclass recorded on the class's Subclass advancement (`src/hooks/recordSubclassAdvancement.js`, `src/index.js`)
5. New and levelled-up heroes start with full spell slots (`src/helpers/fillSpellSlots.js`, `src/helpers/WorkflowStateMachine.js` at creation, `src/helpers/LevelUpStateMachine.js` at level-up, one or many levels and multiclass; added in 2.10.5-aitool.2)
6. (narrowed in 2.12.1-aitool.1: upstream 2.12 filters by the registry too, `src/helpers/spellListJournalFilter.js`, but lets spells no list names pass, so Chaos Bolt reached the Wizard; our strict gate for classes the registry covers stays on top) The Spells tab filtered by the dnd5e registry's class spell lists (`src/stores/spellSelection.js`,
   test `src/tests/test-registry-spell-lists.test.js`; added in 2.10.5-aitool.3)
7. Pack labels keep ", Lineage" names when stripping the ", Book" suffix would make two items equal (`src/helpers/Utility.js`,
   test `src/tests/test-pack-label-cleaning.test.js`), and the select option label does not strip such labels again
   (`src/helpers/selectOptionLabel.js`, `src/components/atoms/select/SelectOptionLabel.svelte`, `iconSelectOption.svelte`,
   test `src/tests/test-select-option-label.test.js`); added in 2.10.5-aitool.4
8. Spell picker for spell ItemChoice steps (Magic Initiate and similar): `src/helpers/spellChoice.js`, `src/components/molecules/dnd5e/Spells/SpellChoiceSelector.svelte`, `interceptSpellBrowseButtons` in `src/hooks/captureAdvancement.js`, setting `enableSpellChoiceSelector` (default on), test `src/tests/test-spell-choice.test.js`; added in 2.10.5-aitool.5
8b. Spell ability select starts on the class spellcasting ability (`src/helpers/spellAbilityCarry.js`, `src/hooks/captureAdvancement.js`, test `src/tests/test-spell-ability-carryover.test.js`); starting body armor and shield equipped after Confirm (`src/helpers/equipStartingArmor.js`, `src/lib/workflow.js`); Equipment tab hint under the progress bar and a close warning below 100% (`Footer.svelte`, `src/app/PCApplication.js`, lang `Footer.EquipmentHint`, `Footer.EquipmentCloseWarning`); added by L153
8c. Abilities tab starts on a method: with two or more methods on (standard array and point buy) it opens on Standard Array (else the first method) instead of an empty tab (`src/components/organisms/dnd5e/Tabs/Abilities.svelte`); added for session 0, shipped in the next release after 2.10.5-aitool.13
9. Fork version, URLs and README notes (`module.json`, `package.json`, `README.md`)
10. Rebuilt tracked `dist/style.css`

When upstream fixes one of these itself, drop our commit during the rebase (`git rebase -i` is not
available in some of our shells; use `git rebase --onto` or `git cherry-pick` of the commits we keep).

## Steps

Use the portable Node 22 first on PATH (see the AI Tool repo notes). Upstream ships `bun.lock` and
`yarn.lock` but no `package-lock.json`, so install with npm like this:

```
git fetch upstream --tags
git checkout aitool/fixes
git rebase <new-upstream-tag>          # for example: git rebase 2.10.6
npm install --no-package-lock --legacy-peer-deps
npx vitest run                         # upstream's own tests plus ours; all must pass
npm run build                          # vite build, writes dist/
```

Before `npm run build`, delete every file in `dist/` except the tracked `style.css`, or older hashed chunks end up in
the copy. Test-kit build folders are kept per version (`2.10.5-aitool.1`, `2.10.5-aitool.2`); never edit an old one.
Fork counter: `.1` the first fixes, `.2` the level-up spell slot fill, `.3` the class spell list filter, `.4` species lineage names, `.5` the spell picker. A new fork fix raises it; a new upstream base
resets it to 1.

Then:

1. Set the version in `module.json` and `package.json` to `<upstream version>-aitool.1`
   (the counter restarts at 1 for each new upstream base; it grows for our own later fixes).
   Keep `id` as `foundryvtt-actor-studio`, keep the fork's `url`, `manifest` and `download`.
   A rebase onto a new upstream release overwrites these lines with upstream's, so check them.
2. Commit `dist/style.css` if the build changed it (it is the one tracked file under `dist/`).
3. Copy the module folder as Foundry installs it into the test kit folder:
   `module.json LICENSE index.js dist templates lang assets` into
   `C:\FoundryTest\test-kit\actor-studio-fork\<version>\`.
4. Install that folder on the TEST server first (copy to
   `C:\FoundryTest\data\Data\modules\foundryvtt-actor-studio`, restart the world) and run the test kit's
   `heroes-studio` scenario (`npm run kit -- ...`, see `docs/dev/TEST-KIT.md` in the AI Tool repo, section
   heroes-studio). Compare the report with `scripts/test-kit/data/studio-expected.json`: a finding that is
   not on the list, or that changed kind, fails the run. Remove entries from the list that a fix now
   resolves, and add new ones only after looking at why.
5. Only when the scenario is clean, install on the real server.
6. `git push --force-with-lease origin aitool/fixes` (a rebase rewrites the branch; this is our fork, not upstream).

A GitHub release on the fork (tag `<version>`, for example `2.10.6-aitool.1`) is what makes the
`manifest` and `download` URLs in `module.json` work. Creating tags and releases needs the owner's OK.
No workflow runs on the fork: `.github/workflows/main.yml` is upstream's and nothing builds
`module.zip` when a release is published. Build it by hand (the `aitool.9` to `aitool.11` releases were):

1. Build the module (`npm run build`) and use the finished module folder, as the test kit installs it.
2. Zip files only (no directory entries), in sorted path order, with forward-slash paths, so the zip
   is the same each time. Each entry has `create_system` 0 and `external_attr` `0x81b60000`
   (a regular file, mode 0666). The Pi stage 13 refuses other path styles and special entries.
3. `module.json` and `module.zip` are the release assets. Upload both with
   `gh release create <version> module.json module.zip -R Gnuminator/foundryvtt-actor-studio`
   (or `gh release upload <version> ... --clobber` on an existing release; needs the owner's OK).
4. Note the zip's sha256: the AI Tool's stage 13 pins it.

## Things to re-check after each upstream release

- Did upstream fix any of the bugs above? Then drop our commit.
- Does `module.json` `compatibility` still cover the Foundry version in use (verified 14)?
- The setting `usage-tracking` must still default to `false`.
- Human size step: dnd5e's own advancement dialog lists Small before Medium, so heroes come out Small
  unless the player picks Medium. We have not changed this (see the final report of the fork work).

## 2.12.1-aitool.1 (2026-12-10)

Upstream 2.12.1 was merged into `aitool/fixes` (a merge, not a rebase: about 70 fork commits). Counter restarted at .1. Conflicts: module.json and package.json (fork version and URLs kept), `captureAdvancement.js` (our wider average-checkbox selector list kept), `Class.svelte` (upstream selection guard plus our unchanged-class check), settings (upstream onChange guard), `spellSelection.js` (upstream filter taken, our strict class-list gate kept on top with its test). `getEffectCantripBonus` reads `getScaleValueAtLevel(...).value` now.

## 2.12.1-aitool.2 (2026-12-27)

Spells added by the Spells tab keep their effect ids, so Bless, Guidance and the like can be applied from the chat card (`src/helpers/spellItemData.js`, test `src/tests/spell-item-data.test.js`). Spells added by earlier versions stay broken until removed and added again.

## 2.15.1-aitool.1 (trial merge)

Upstream 2.15.1 merged. The numbered list above has changed as follows:

- Dropped, upstream solves them: unfinished-character resume (2.10.5-aitool.7, upstream #130; `CharacterResume.js` removed), lineage names (fix 7, upstream #320; `selectOptionLabel.js` removed). `rawLabel` stays for the edition filter.
- Kept and moved: subclass edition filter now in `getFilteredSubclassesForClassIdentifier` (`Utility.js`); Magic Initiate background list also applies to the Spells tab grants (`spellItemChoiceGrants.js`); the strict registry list gate also covers upstream's CompendiumBrowser supplement; spell effect ids via `prepareSpellEffects` (upstream still deletes them).
- `dist/style.css` is no longer tracked (upstream). Delete the whole `dist/` before building.
- `npm install` fails with EOVERRIDE (upstream's `overrides.postcss` against its own dependency). Set the dependency `postcss` to the override version for the install, then restore `package.json`.
- Added on top of upstream's resume: closing the window cancels the advancement run (`AdvancementManager.cancel`, `dropItemRegistry.cancel` from `resetStores`). Without it, resuming after the X button without a page reload left two runs pulling from the one queue, and the background was lost (test-abandoned-advancement-run).
