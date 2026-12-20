# Adding content to Pokémon Eco

Start with a short record in the change description. Include the stable ID, name, first way to discover it, requirements, repeat behavior, reward or effect, save fields, artwork and sound sources. Describe one situation where the player must **not** get it. Link the relevant roadmap note.

## For every addition

1. Keep permanent IDs separate from display names. Find every use of a similar ID before adding one. Good examples are `good_rod`, `bug_catcher` and the species with Pokédex number 16.
2. Put the rule in the engine. The map, developer controls, menus, labels, Oak and mission cards should read the same rule. Check the actual action as well as its visibility.
3. Make old saves work in `js/engine/storage.js`. Preserve existing rewards, contacts and in-progress objectives. Keep one-time receipts independent of chat history. Try a reload before and after claiming a reward.
4. Use supplied or cleared assets. Record the source and permission. Check sprite scale, transparency, muted audio and missing assets. Wait for approval before creating art. For supplied sound files use `assets/audio/` and map the event in `js/data/localEffects.js`.
5. Prove the happy path and the excluded case. Add a regression test and update the corresponding design note.

## Items

- [ ] Define ID, pocket, price, effect, quantity and description in `js/data/gen1.js`. Register the icon in `js/engine/gbaAssets.js`. Check both Bag and Mart pocket mapping in `js/ui/app.js`.
- [ ] Decide where the item comes from. Review the Mart allowlist in `js/engine/progression.js`, special purchases, field drops, Party Finds, research, gifts and developer tools. Explicitly test sell-only or mission-only restrictions.
- [ ] For species unlocks test one registration below, at and above the threshold. Confirm Oak sends one sample and no duplicate. Test the last unit, full inventory where applicable, cancellation and ineligible targets. Use the same medicine rules in battle and in the Bag.

## NPCs and missions

- [ ] Give the NPC a stable kind. Decide whether the contact is a named individual or a trainer class. Define spawn eligibility, terrain, cooldowns, cleanup, a decline path and what grants the contact. Test both natural and developer spawns.
- [ ] Verify feet overlap correctly while moving and rotating the map. Check the sight cone, alert expiry, dialogue, party, loss, victory, farewell and despawn where applicable.
- [ ] Wire `js/engine/progression.js` for permanent surveys or `js/engine/missions.js` for event-driven objectives. For staged research show the current step only. Test duplicate taps, stage notices, resuming and claiming once.
- [ ] Use the shared contact and mission UI in `js/ui/inbox.js`. Add portrait, short prompt, natural sent question and reply. Check unread preview, completed card, Missions tab, Back and long history.

## Species and spawn rules

- [ ] Use the permanent Pokédex number. Review the data bundle, species registry, evolution edges, types, rarity, combat stats, moves, cry, normal and shiny art, movement and sleep poses.
- [ ] In `js/engine/ecology.js` separate eligibility from weighting. Test positive and negative habitats, regions, both hemispheres, dates, weather, minimum levels, companions, held pickups, field moves, fishing, idle modes and special-only exclusions.
- [ ] Keep habitat clues and `js/engine/oak.js` in sync. Add a Field fact for each new phenomenon. Verify search by name and number, silhouettes before capture and registration via catch and evolution.
- [ ] Check type surveys, storage groups, favorites, transfer protections and existing regional milestones. Expanding the roster must preserve earned equipment and regional completion.

## Before release

Run `node --test tests/field.test.cjs`, `node --check` on changed scripts and `git diff --check`. Exercise a phone-sized layout with simulated GPS, an old save and a new save. Test back navigation, reduced motion and missing network data. Update changed script and stylesheet versions in `index.html`. For an approved release verify that Pages serves the tested files.
