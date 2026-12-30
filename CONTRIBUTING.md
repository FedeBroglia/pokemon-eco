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

- [ ] For the Kanto League, check `js/data/kanto.js` against the approved workshop. Keep the future pool separate. For each new goal wire its actual event in `js/engine/journey.js`, test the read gate, missed attempts, reload, one-time payout, and a route for players with a full Pokédex. Recheck new contacts against the shared sidequest timer and three-slot limit.

- [ ] Give the NPC a stable kind. Decide whether the contact is a named individual or a trainer class. Define spawn eligibility, terrain, cooldowns, cleanup, a decline path and what grants the contact. Test both natural and developer spawns.
- [ ] Verify feet overlap correctly while moving and rotating the map. Check the sight cone, alert expiry, dialogue, party, loss, victory, farewell and despawn where applicable.
- [ ] Wire `js/engine/progression.js` for permanent surveys or `js/engine/missions.js` for event-driven objectives. For staged research show the current step only. Test duplicate taps, stage notices, resuming and claiming once.
- [ ] Use the shared contact and mission UI in `js/ui/inbox.js`. Add portrait, short prompt, natural sent question and reply. Check unread preview, completed card, Missions tab, Back and long history.

## Species and spawn rules

- [ ] Use the permanent Pokédex number. Review the data bundle, species registry, evolution edges, types, rarity, combat stats, moves, cry, normal and shiny art, movement and sleep poses.
- [ ] In `js/engine/ecology.js` separate eligibility from weighting. Test positive and negative habitats, regions, both hemispheres, dates, weather, minimum levels, companions, held pickups, field moves, fishing, idle modes and special-only exclusions.
- [ ] Keep habitat clues and `js/engine/oak.js` in sync. Add a Field fact for each new phenomenon. Verify search by name and number, silhouettes before capture and registration via catch and evolution.
- [ ] Check type surveys, storage groups, favorites, transfer protections and existing regional milestones. Expanding the roster must preserve earned equipment and regional completion.

## Keep this checklist current

- [ ] For every feature or behavior change, update the applicable checklist below and the linked Obsidian checklist in the same round. Add any new integration point, example and regression test. Record deferred assets and ideas in the roadmap. Keep historical release notes separate from current requirements.
- [ ] For any new mission, write the giver’s motivation, what each observation teaches, a useful tip, the outcome and the next question. Changes to targets must preserve completed steps and earned items. Test the chat claim and Missions fallback against one shared receipt. Show active objectives first and disabled completed cards last.
- [ ] For a shop or paid service, use the shared grid, a balance in the upper right, one price per tile and explicit confirmation. Check affordability again at payment. Timed stays must stop counting at expiry and survive a reload. Test one older booking.
- [ ] For a new move, register it in combat data. Exercise learning with empty and full slots, party and PC editing, drag, tap, undo, retained PP, evolution and the level notification shortcut. Recheck status animation, reduced motion and the return to capture. Keep combat stats and transfer suggestions independent of IVs.
- [ ] Check all sources of gated items, including guarded drops, gifts and direct purchase. Check the first Bag view and category order. Test filters and group navigation before and after a transfer.
- [ ] For a new field character, cache the greeting per spawn and verify retaps, contact details and the farewell. Confirm the sprite sheet has real moving frames for each travel mode. Test a missing visual or audio asset through the full interaction.
- [ ] For a new ecology modifier, test 0°, 20°, 37.5°, 55° and both poles. Verify both local seasons, habitat exclusions and the related Oak tip.

- [ ] Keep specimen descriptions in the item registry. Check the Bag, NPC menu, new messages and old attachments for the same text and no premature species reveal. Keep named Pokémon lessons separate. Use supplied artwork and verify it loads locally.
- [ ] Test consecutive levels with and without a new move, a multi-level gain, and old reports. A level-up still gets an entry. Only a new move unlock offers Review moves.
- [ ] For stationary NPCs, identify a resting frame and check that it stays put through several walk cycles. When directional sheets are available, test facing toward the player after walking and rotating the map.

- [ ] For supplied assets, run `node tools/import-assets.cjs "<Downloaded assets>"` with Node 22+. Check field motions, front/back and shiny GIFs, static portraits, cry playback and attribution. Prefer FireRed item icons and matching palettes, then individual PokeAPI item files. Never import the high-resolution subfolder.
- [ ] Test partner alerts before and after registration, including seen-only entries and tapping the same alert again. Reveal the name and color only after registration.
- [ ] Test timed training without walking, across a reload and after repeated return checks. Keep any higher legacy reward. Recheck the XP cap and carryover.
- [ ] Check ground-ball odds across manual, partner and guarded pickups. Stones share 1 in 800 and Linking Cords retain 1 in 400. Test Dig, Rock Smash and Itemfinder separately.

- [ ] Render new missions with the shared list in `js/ui/inbox.js`. Compare each card in PokéNav and the giver’s thread at phone and desktop widths. Test progress, stage transitions and a single reward claim from either entry point. Confirm completed cards are disabled and sorted last.

- [ ] Test partner movement with slow walks, changes of direction, fast travel and GPS jumps. Check the return from field tasks, carrying a souvenir while following and claiming it once. Measure rare alert placement on tall, short and hovering poses using the visible frame bounds.
- [ ] For new habitats, check night colors in wild battles, trainer battles and catching. Keep night styling on the scenery. Check that sprites, HP bars and controls retain their daytime colors and that enclosed areas have no sky.

- [ ] For new map encounters, pin the camera to the opponent’s ground shadow. Restore the original pitch and bearing after the encounter. Test Catch → Battle → Catch, throw zoom and exit after a GPS update. During shakes, the XP summary, camera drift and resize, compare the ball’s pivot to the projected encounter point. Check that a breakout or exit releases the anchor. Keep nearby buildings and shadows outside the 32 m clearing, and check the skyline beyond it. Restore layers, controls, camera limits and GPS lock on exit. Test reduced motion, trainer encounters and the fallback scene.
- [ ] For new encounter transitions, check the matching FireRed sheet and tile layout, transparent palette entry zero and a terrain fallback. Record any approximate item or field icons in the asset checklist.

- [ ] Check both sprite changes under the full-screen transition. Keep only one opponent visible, pause camera movement during throw focus, and test interrupted exits. Check gentle breathing for sleeping opponents without dodges or attacks.
- [ ] Test new moves in manual and auto battles. Check counter switching, forced replacement, spent PP and avoiding repeated switches. Verify battle Exp. Share on and off, level reports, fainted reserves and save reload.
- [ ] Check each field NPC’s standing and walking frames in all directions, including after a tap with the map rotated. Match the contact and dialogue portrait to the map. For the supplied 238 × 2967 FRLG sheet, run `./tools/import-overworld.ps1 -Sheet "<path to Overworld NPCs.png>"` and verify transparency and foot alignment.
- [ ] For NPC-linked spawns check one roll per visit, legal placement and the population limit. Keep location-based idle prompts disabled.
- [ ] Keep reaction art separate from inventory icons. Check small indicators on both the map and party cards, and record missing assets in the asset checklist.

- [ ] For new type or status badges, check the battle HUD, move editor, Pokédex, storage, starter selection, ecology table, mission cards and message text. Keep searches, native options and screen reader labels readable. For the supplied Ruby/Sapphire set use `./tools/import-ruby-ui.ps1 -Graphics "<path to graphics>"`. Check transparency and contrast on both daylight and night backgrounds.

- [ ] For new evolutions, test Party and PC readiness after leveling up, gaining and using an item, moving between boxes and reloading. Open the exact individual from PokéNav Reports and verify no item is spent until the player chooses an evolution. Check split evolutions and duplicate species.
- [ ] For new encounter sprites, check feet against the shadow with transparent margins and status slowdown. Test the player’s type badges after a switch, the slide and fade on knockout, and the next opponent. Keep sleep Zs on the map only. Check that fed berries shrink away before the ball returns and that fishing faces the chosen ripple on a rotated map.

- [ ] For a new area, menu, NPC or encounter, choose a playlist or explicitly keep the underlying song. Update `js/data/musicMap.js` and the listening catalogue. Check real filenames and loop points, music on and banners off on a fresh install, popup resume, mute, backgrounding, idle and one track through catch and combat. Only field music gets banners. Run `node --test tests/*.test.cjs`. Keep the full library under the ignored `public/assets/music/` directory. Prepare only the selected release tracks with `node tools/prepare-soundtrack.cjs`. Check cycling and menu browsing keep the current song, NPC themes resume correctly, idle music plays only during a session, and new registrations trigger one cue while the cry still plays. Verify the Developer Mode trigger and previous/next buttons.

## Field and encounter integration

- [ ] Review Generations II and III together. Include all six regional starters, existing save compatibility, fixed equipment milestones, cross-generation evolution branches and both caught and unseen Pokédex answers. Oak should explain the actual incoming level, item or special condition using the evolution rule.
- [ ] Check js/engine/fieldRules.js for a matching landmark. Confirm the location, public access and radius before enabling a preview. Check map star, Oak’s future hint, developer search and old saves. Keep every mapped resident, Legendary, Mythical and Ultra Beast out of all encounter sources, including forced rolls, severe weather, migrations and restored pins. Preserve previously caught individuals. Check snow cover, altitude, cold and aquatic restrictions separately.
- [ ] Add combat trainers to the weighted pool with a group and habitat weight. Sample the current spawn table after the trainer opportunity roll. Keep water trainers within their shared shore allocation. Test no suitable class, first meeting, dismissal, loss, victory, farewell and delayed mail across a reload. Keep visitors separate and check departure after service.
- [ ] Exercise field moves, catching and combat on the live map. Check weather during throws, feedback contrast, hit and shadow placement and developer-only overlays. Verify regular level gains stay quiet and grouped move notices open the right party member.
- [ ] Test the intro from black, silent starter registration, evolution and hatching with reduced motion. Test an interrupted area change and a short river crossing. Check victory music returns to the previous position after registration, including during a track load.

- [ ] Check developer landmark search for names, partial matches and preview stars. A preview must never spawn a resident or give a live sighting hint. Include all new species in the habitat review, with water restrictions, time and weather bonuses.
- [ ] Verify the catch summary shows the XP actually granted, including level caps and held items. Returning must end the fanfare even if the Pokédex opens. Check the hit label over both defenders. On a wipeout, check nurse mail and resume the prior field recording after dismissing the summary.
- [ ] Check onboarding with a blank save, an import and a developer replay. Keep name, appearance, birthday, explanation and choice separate. Check February 29 and invalid dates. Verify immediate music on the first permitted audio interaction.

## Generation and feature checks

- [ ] For every species, record its National number, generation, encounter route or explicit exclusion, climate, water constraints, rarity, time and place tags. Review Cut, Headbutt, Dig, Rock Smash, fishing, idle, migration, overhead poses, single companions and egg eligibility separately. Test that a bonus cannot override a lock or create a chain.
- [ ] Verify regular and shiny field, front and back sprites, idle aliases, both cries, credits, stats, type, moves and any required ability or weather form. Check starter selection, seen and caught records, previous generations’ branches and Oak’s advice against the same evolution rules.
- [ ] Test generation filters in the Dex, Oak lookup, PC and transfer selections, radar, developer spawn picker, ecology table and editor. Exercise a boundary ID, an empty result and reset. Preserve protections and global progress across filters.
- [ ] In PC order, drag a stored individual onto another. Try Send to party on a full and partial team, including the partner and Cancel. Verify IDs, follower and order after reload. Tap the actual evolution item to confirm, verify Cancel costs nothing and double taps spend once.
- [ ] Give new mission messages an assignment ID. Show the shared mission card under the invitation with live progress, advancement and completed state. Check delayed delivery, old saves and duplicate reward prevention.
- [ ] Verify the catch report gives one party XP total with no individual list. Keep trainer victory music free of placeholder chimes. Test Pause and Play between tracks, during scene changes and after backgrounding. Sound effects and cries must remain independent.

## Regional data and regression checks

- [ ] Edit `tools/regional-habitats.json` and the rules in `tools/regions.py`. From the repository root run `python tools/regions.py "<PokeAPI data/v2/csv>" "<Downloaded assets>"` and then `node tools/import-assets.cjs "<Downloaded assets>"`. Review generated data, credits and asset changes together.
- [ ] Run `node --test tests/regions.test.cjs`. Verify all 386 entries, starter choices, the 203 wild additions and 32 exclusions. Check the baby egg pool independently of egg acquisition. Only use airborne poses when both variants support them. Shiny Delibird lacks a Float sheet.
- [ ] Exercise held trades with either cost missing, each branching evolution after reload and the extra Shedinja with and without room and a ball. Check bonus registration and one HP. Check direct damage and status separately.
- [ ] Test weather changes across the map, capture and battle. Verify Castform keeps its identity and research pays once. Reveal Kecleon before catching it. Check that migration, field moves and companions respect exclusions.

## Water, gathering and rewards

- [ ] Sample a lake and coastline while moving. Check that both pattern scales stay anchored across tile seams. Skip new blends on hidden tabs, dry views and reduced motion. Verify static water when the optional layer is missing.
- [ ] Test each rod, both trainer sprites and land or surf. Back before Cast costs nothing. Repeated taps spend a single lure. Check nibbles, a real bite, timeout, focus loss, rewards, linked encounters and return to the original view. Verify a hooked encounter starts at the same ripple.
- [ ] Check Razz and Pinap crops against fruit, soil and sprout frames. Keep configured zero weights, dense vegetation bonuses and water exclusions. Check one care pack per day across nurse encounters.
- [ ] Test either side of Mart thresholds and old gift receipts after the sample is used. For recurring tasks test existing completions, stale claim buttons, duplicate catches, a complete Dex, reward caps and chat cards.

## Field assignments, alerts and encounters

- [ ] Add recurring objectives to `js/engine/fieldJobs.js`. Check availability, catch source, size and gender, legacy progress, save and reload, stale claim IDs, full egg slots, and direct claims from chat and Missions.
- [ ] Give each new trainer a habitat weight, valid map position, party, sprite, dialogue, post-battle contact and chat topics. Save each assignment once. Document proposed missions separately from shipped ones.
- [ ] Check party HP and disabled slots, the PKMN grid in battle, a clear capture screen, potion targets and the universal close control. Confirm Delibird and future grounded fliers stand on their shadows.
- [ ] Keep fishing markers during camera movement, verify water and test a cast after the ripple timeout. Check the same marker on cancel, single lure charge, hooked encounter and camera restoration. Exercise field animations under reduced motion.
- [ ] Route field alerts through history and saved preferences. Keep level-ups out of chat. Test dismissal, muted history and View moves only for a full set with a newly benched move. Confirm collection text, single harvest and the muted berry cue.

- [ ] Test egg-only species against wild, companion, idle, restored, forced, migration and developer spawns. Verify Oak’s advice and use local dates on both sides of a seasonal event.
- [ ] Verify offshore loot with and without a rod, stable tile placement and separated fishing spots. Compare water at rest across a scale cycle, grass variation and the Cut tree before and during impact. Check fishing drift with reduced motion on and off.

## Party, contacts and seasonal encounters

- [ ] Check names, HP and static overworld portraits at narrow phone widths, including shiny and missing sheets. Test both voluntary and forced switches with fainted slots.
- [ ] Count unread messages across contacts. Open one thread, verify the remaining count, then check the all-read preview, disabled previews and reduced motion.
- [ ] For each trainer, compare their introduction, first message, advice and mission follow-up. Each should have a distinct purpose.
- [ ] Check seasonal probabilities after normalization, both local date boundaries, warm and polar habitats, excluded terrain, disabled species and migration eligibility.

## Field moves and trainer writing

- [ ] For a new field object, define the partner requirement, terrain, charges, hit count, source and rewards. Verify tap, hold, cancel, automatic use, motion preferences and camera restoration.
- [ ] Check a linked encounter, an item, money and a mission counter. Rapid taps or a reload must never duplicate rewards. Verify the supplied art in idle, impact and reveal frames.
- [ ] Review the trainer draft, question, situational reply, prerequisites and ordered objectives. Check every reward against live item IDs and verify the chat and mission claim share saved progress. Workshop approval alone does not change the game.

## Returning players and field balance

- [ ] Verify catch rates before and after the first catch, early-route exceptions, disabled encounters, special hooks, both water types and the best-rod upgrade path. Keep earlier fish obtainable.
- [ ] Check return visits under 20 seconds, around 30 seconds and past five minutes. Test location changes, expiring spawns, no GPS, previously claimed mail, Repel and a suspended encounter or idle mode. Never pay the same event twice.
- [ ] Test shared partner prompt space, alert cooldown, ground contact, split evolutions, active party and PC shortcuts. Compare map projections on a stationary and moving camera. Recheck cached PC cards after rename, favorite, transfer and new evolution availability.

- [ ] Compare ordinary and special introductions, party and enemy effects, airborne and grounded ball shadows, zoom, cloud movement and reduced motion. Check that Master volume scales music, cries and every new effect without changing the other sliders.
- [ ] Reload after a few seconds and after five minutes. Confirm the same nearby visitors and weekly pickups, first spawn delay, one-time away rewards and hatching after idle reductions. Check collisions under Repel and arrivals during menus.
- [ ] Check branching evolution hints, both item icons and the completed card for one of two identical individuals. Verify level floors and habitat inclusion for the whole line.
- [ ] Test party field move eligibility at zero and high friendship, an exhausted learner, PC exclusion, casting accuracy and buying a lure before casting.

- [ ] Check the same sprite above, beside and below the player, with the camera rotated and level. Check marker hitboxes, fading, carried-item depth and grounded Pidgeotto.
- [ ] Try each individual size on both teams. Check that each shake moves the shadow, both result paths restore framing, reduced motion works and leader status adds no label.
- [ ] Open several unread messages from one contact, exit during typing, then return. Check the chat count, unlock photos, idle sender, gift timing and one sound per pickup.
- [ ] Verify local noon, full moon and both hemispheres on the solstices. Keep Oak’s clues consistent. Check the sound mix, reserved playlists and starter transitions.

## Before release

Run `node --test tests/field.test.cjs`, `node --check` on changed scripts and `git diff --check`. Exercise a phone-sized layout with simulated GPS, an old save and a new save. Test back navigation, reduced motion and missing network data. Update changed script and stylesheet versions in `index.html`. For an approved release verify that Pages serves the tested files.

## Field progression and delivery checks

- Keep paused species data readable for owners. Check habitat rolls, saved map entities, field moves, eggs, trainer pools, reward sources, hints and the attainable roster before enabling a species.
- Validate species base XP, a low-level floor, high yields and the trainer bonus. When changing the curve, migrate partial bars once in Party, PC, nursery and JSON imports. Exercise Exp. Share, catch bonuses and the level cap.
- Test a canceled and a finished field move, reload a cleared tile and check automatic use. A returning partner has one job. Verify one delivery after reload, no competing abilities and one ball debit on a successful assist.
- Check cloud shadows at wide zoom and building height at near and far distances. Test both sides of battle, sleep and reduced motion separately from field sprites.
- Confirm departure locks out other services, first messages wait for farewell, party previews fit six members, and muted or repeated renders play no notification. Keep exact radar odds in developer mode only.
- Use supplied chat specimens independently of inventory art. Keep asset provenance and incomplete sets documented.
- For future missions, identify the exclusive reward or unlock before classifying any main mission. Validate sidequest eligibility, retry, expiry and one-time claim across both mission views. Strip encounter-only modifiers on catch, defeat and retreat.

## Badge chapters, field encounters and seasonal events

- [ ] Test all nine starters and an existing save. Verify the meeting, tasks, trainees, team preview, retries, duplicate victory and the one-hour foreground gate plus two fresh travel goals. Check portrait, marker, contact, badge and team history.
- [ ] Check all nine level bands, previous and next evolutionary requirements, nests, rods, weather, migrations, HMs, idle sessions and stored returns. Verify polar and equatorial ocean affinities in both hemispheres. Keep special species out of unrestricted routes.
- [ ] Verify one active assignment per sidequest giver, its original chat anchor, badge eligibility, save and reload, both claim surfaces, rare repeats, single-choice rewards and angry target identity. Ensure combat boosts end before storage.
- [ ] Check partner battle safety before departure and at contact, cancellation, XP and removal. Verify automatic stat stages, explicit branch and item costs, and the trainer-wide Everstone receipt.
- [ ] Check all seven grass markers rotate with the map, share one berry and disappear together. Check wild alert sizing, public mapped habitats, campus lawns, meadow trails and riverside paths. Exclude restricted areas, buildings and water.
- [ ] Confirm park and beach eligibility, 150 m spacing, 30% roll, 5–10 remaining, no refills, visible-only emission, two-hour expiry, berry cost and one-time tutorial. Check viewport-facing tufts, activation-only motion, Bag quantities, camera return, reduced motion and double taps. Review the nest pool separately from climate weights.
- [ ] Update annual shower dates from the International Meteor Organization. Check local calendar dates, radiant visibility, both hemispheres, cloud cover, reduced motion, event caps and Oak’s explanation. Test a year without a table.
- [ ] Verify Brock’s wild exercise, Cam, fresh level and timed practice before Leah. Check old saves, blue main mission headers and one typing indicator per message, picture and mission.
- [ ] Test the Nurse’s party wipe offer, ₽500 visit confirmation and NPC fade at normal and high zoom. Check the shared pixel shadow on every trainer.
- [ ] Test natural nests on park, beach and golf-course layers and polygon boundaries. Check developer test nests without GPS and over water. Confirm fishing line and float follow the same arc and the close button exits.
- [ ] Pause during a battle, fishing and chat in developer mode. Confirm pending actions resume once with their remaining delays.
- [ ] Add a new checklist entry for every feature that introduces another content dependency.

### Recovery checks for new content

- [ ] Classify water species as warm, cold or generalist. Check wild, fishing, egg, companion, trainer and regional survey eligibility separately. Reserve paused species across new encounter routes.
- [ ] Set trainer difficulty against a new and an experienced party. Test first contact, rematches, farewell fade and contact timing. Verify repeat request cooldowns survive reloads.
- [ ] Give every partner threshold a Caretaker explanation. Test explicit opt-outs, switching partners, capped friendship and single-use daily help.
- [ ] Exercise weather overrides, restoration and local-date boundaries. Keep developer nests separate from natural spacing, history and tutorials.
- [ ] Check camera entry, motion, return and reduced motion. Switch starters before images finish decoding. Reopen a save with pending eggs and unclaimed progress.

## Field introductions and mission availability

- [ ] Route friendship through `Ecology.gainFriendship`. Test the Caretaker meeting, a declined conversation and the first saved gain. Show the correct visitor sign and check paid, free and cancelled visits.
- [ ] Give new idle activities a lesson and a frequency. Test both unlock surfaces, sessions in progress and legacy saves.
- [ ] Check the three-sidequest limit across contacts and research. Confirm old progress resumes and main missions stay available.
- [ ] Check fishing and HM camera handoffs, Run, grounded sprites, the battle health plate and Pokédex scroll containment on phone layouts.

## Mission invitations, encounter feedback and item handoffs

- [ ] Test unopened, delayed and partially typed mission mail, including a save and reload. Progress starts on reveal. Check the contact, Missions tab, inline claim, quantity, item icon and horizontal photo row. Preserve old progress.
- [ ] Test a brand-new save and one with old Mart receipts. Compare the unlock table with Oak’s sample messages. Check the medicine meter, new capture berries, empty stock and a missed throw.
- [ ] Check that the PokéNav preview opens RADAR with unread mail. Verify normal and developer visibility, Back then Exit, avatar and reward indicators, and reduced motion.
- [ ] Check every HM tap, the Headbutt reveal, small encounter framing, sky during storms, bike distance, visitor signs, and automatic departure after introductions. Check that active grass passes taps through to the emerging Pokémon.
- [ ] Confirm generation headings, caught and seen states, and the recorded region and country on newly caught Pokémon. Never invent a location for an old save.
- [ ] Check ready missions with a read Inbox and simultaneous messages. Use the shared notice animation for all unlocks and reward controls. Verify item labels and quantities on Oak’s old and new gift messages.
- [ ] Verify evolution hints, alerts and stone consumption at levels 15 and 16. Test non-stone branches independently.
- [ ] Check fast following, nest pursuit from both sides, the Headbutt handoff, catch assists and manual Master Ball throws against attacking opponents.

### Opening and progression checks

- [ ] Test a fresh profile, a resumed lesson and a save without opening data. Before Oak’s message is read, verify zero field objects, ambient visitors, reward mail and background return spawns.
- [ ] Test every starter’s first attack, interrupted throws, one-time rewards, Pokédex registration and the farewell. Check persistent visitors while moving, reloading and healing after a wipeout.
- [ ] Keep the PokéNav landing page on RADAR. Finish every new contact with the shared confirmation and sound. Guard dormant quest sources, UI and progress together.
- [ ] Use free overworld time for pacing. Verify both rod chapters independently, regional certificates including reserved species, and friendship before and after the Caretaker.
- [ ] Check locked and unlocked PokéNav tabs, persistent visitor relocation at 110 m, and alert placement against the drawn frame. Keep guided battle controls separate from ordinary encounters.
- [ ] Test first and repeat visits, manual healing and the contact confirmation. Field dialogue with Oak should keep the environment music. Put contextual partner actions in the tap menu and check availability again on use.

### Poké Ball presentation

- [ ] Check a ball with a three-frame sheet and one with only its inventory icon. Match the ball from selection to impact and recall. Test breakout, lock sparkles, both trainer send-outs, voluntary and forced switches, and skipping Oak’s demonstration with reduced motion on and off.

### Field and encounter checks

- [ ] Match tutorial prompts to buttons and check item colors during dragging and flight. Verify a wild loss keeps the encounter song through the return to capture.
- [ ] Pan and zoom away from an active nest and back. Preserve its seven anchors and pause its spawn timer while offscreen.
- [ ] Apply the shared ball rarity rule to new random loot sources. Keep weekly finds deterministic and guaranteed rewards separate.

### Care, Gym chapters and seasonal textures

- [ ] Check new saves, upgraded saves, active stays, stored partners and full parties. Protect the first eligible gain, daily treat limits, unique returns and one pending nursery offer.
- [ ] Check story priority, interruptions, a lost battle, a retry and re-entry from 110 m. Verify message read gates and Gym Trainer replacements. Test both the chat and Missions views.
- [ ] Register new badge collections independently. Check saved victory teams, incomplete collections, unearned slots, level curves, evolution floors and the regional cap.
- [ ] Tag grass textures, preserve non-vegetation pixels and check hemisphere reversal, tropical and polar limits, spring decorations and automatic reset. Preview effects must never change spawn logic.

### Seasonal map and pickup checks

- [ ] Test integer and fractional zoom, encounter close-ups and style reloads. Keep ground patterns fixed to the map, distinguish athletic turf in all seasons and limit flowers to natural grass and parks.
- [ ] Check tropical and polar water, lake islands, narrow inlets and open ocean. Keep the shoreline tint over mapped water and update the local mask only as the visible area changes.
- [ ] Verify bloom bonuses in both hemispheres, normal spawn restrictions and matching Oak clues. Keep developer color previews independent from encounter rates.
- [ ] Try a saved pickup from before the stash rollback. It should use ordinary ground loot without offering a berry exchange.

### Gym visitors, travel and shoreline checks

- [ ] Assign the Gym's trainer sheets to both map and dialogue. Check new and restored trainers, the mission read gate, the spawn timeout, and a tap to challenge. Walking into view must leave the trainer idle.
- [ ] Test empty chats, Nurse booking with a conscious party member, a full wipeout, duplicate taps, an active visit, insufficient funds and the cooldown.
- [ ] Cross a bank by foot, bike and at running speed. Check the actual bridge deck, tile loading and the mounted fishing pose.
- [ ] Restore local colors after changing hemispheres. Check foliage on standing trees, Cut frames, leaf particles and the Headbutt scene. Check the distant shoreline at minimum zoom.

### Animated surfaces and battle costs

- [ ] Repack supplied frames with `tools/import-water.ps1` if the tileset changes. Check pond, lake, ocean, river and narrow stream motion, wind, shore foam, reduced motion, menu pause and camera zoom. Moving waves must leave dry land still.
- [ ] Check seeded grass and flower rotations after a seasonal reset and a zoom round trip.
- [ ] Check the Nurse quote and actual charge at every badge tier. Keep free nearby healing and the three-hour call cooldown.
- [ ] Test Trainer defeat, forfeit, cancellation during Auto Battle and repeated taps. Verify the 10% wallet cap, Gym Leader versus trainee rates, and free wild exits and losses.

### Caretaker, Trainer audio and shoreline motion

- [ ] Keep the Caretaker track through both partner reactions. Check two hops, the heart bubble, three hops and the return to dialogue. Verify reduced motion and the contact handoff.
- [ ] Warm the next battle track on a Trainer tap, including Gym challengers without an intro theme. Declining must preserve playlist order. Confirm one request for a track still loading at battle start.
- [ ] Check wave fronts on bays, islands and open coasts. Verify travel away from shore, fading, and no animation uploads on dry land or with reduced motion.
- [ ] For every grass sheet, test varied orientations and sparse flowers in spring. Compare park, golf, pitch and ordinary ground colors for both landuse and landcover tags. Confirm flowers disappear outside spring.

### Regional ground

- [ ] Check both landcover and landuse for farms and vineyards. Keep mapped vegetation, ice, beaches, paths and water above regional backgrounds. A protected area alone does not imply a lawn.
- [ ] Test central Córdoba, Atacama, Etna and Mendoza at field and encounter zoom. Check a coastal dune, a hot spring, a city park and an oasis. A hot spring alone never indicates volcanic rock.
- [ ] Use existing loaded map features and local surveys. Keep rough Natural Earth desert polygons as visual fallbacks only. Verify no extra remote calls, recurring idle scans or changes to ecology and nests.
- [ ] Keep unapproved art studies in the offline review.

### Field graphics and movement
- [ ] Verify physical widths of roads, paths, bridges and piers at field and encounter zoom. Keep clay on athletic tracks and sand on playgrounds.
- [ ] Check flowers fade from 45 m to 30 m and buildings from 165 m to 100 m on approach. Leave footprints visible. Rotate the camera in dense cities during catching, battle, fishing, field moves and nest visits. Keep up to 18 flowers off paving, roads and water.
- [ ] Test reduced motion, wind on upright plants, active nest rustling, berry picking, Cut and Headbutt separately. Check rain and snow resets, extreme humidity, fog and Flash.
- [ ] Use existing tiles and supplied field sprites. Check garden lawns and flowerbeds below sports grounds, paths, sand and water. Verify ordinary parks still use the seasonal texture.
- [ ] Check that windows and walls rotate together without flicker at dawn, night and dusk. Keep roofs clear and buildings translucent. Check alternating mountain, forest and volcano strips. Keep cities and open ocean clear.
- [ ] Zoom out and back through multiple tile levels. Verify that surface textures return and shoreline ripples stay in motion, including during dialogue. Test reduced motion separately.
- [ ] Check all seven tufts scale with their ground spacing. Throw a berry for the activation burst. While active and visible, expect occasional leaves from individual tufts. Test pausing, leaving, restoring, exhaustion and reduced motion.
- [ ] Verify the Surf mount touches water in both rider sheets for all four directions. Use expanding rings without dotted lines. Ride across a narrow lake and confirm tracks stop at the bank. Check bridges, popups and dismounting.
- [ ] Test fresh and saltwater spots in a park pond, lake with an island, stream, river and open ocean. Check bridge exclusion and spacing. Verify the sparse weekly ocean item roll survives reopening.
- [ ] Test a hooked encounter with a slow camera and size or shiny announcement. Check the splash and zoom without a dark flash, then the announcement after framing. Preserve regular transitions. Check Cast, Bait and Reel in on narrow screens.
- [ ] Check the return summary preserves the aspect ratio of trainer sheets, Oak, the Caretaker, service portraits and Pokémon.
- [ ] Check green Caretaker and Nurse visit actions, price confirmation for paid visits and unchanged balances after cancellations.
- [ ] In a disposable profile, reset from Trainer and finish the introduction. Verify that the map opens with the previous menus closed.
- [ ] Confirm that explored tile squares start hidden, appear only with the developer toggle enabled and clear when Developer Mode ends. Tile discovery must continue while hidden.

## Economy and progression checks

- [ ] Verify that a new reward can be earned on an ordinary save. Test reloads, repeated claims and old saves. Keep optional costs out of the critical path.
- [ ] For League tasks, check alternatives with an inland player, a nearly complete Pokédex and a broken streak. Test the actual leader roster, moves, level cap and HP at the badge before the fight.
- [ ] For every field pool, resolve the low-badge evolution fallback before sampling. Exclude paused, egg-only and reserved species. Verify the resulting encounter exists.
- [ ] Reconcile coins and inventory across opening, long and assisted economy simulations. Report skipped steps separately and test manual exchanges, idle XP and simultaneous egg deliveries.

- [ ] Give each League a header palette. Keep each Gym’s original repeatable task independent from the main mission alternatives. Compare sequential difficulty with ordinary and prepared teams.
- [ ] Check wipe fees against forfeits, free recovery with no cash, and permanent purchase receipts after reload. Gray unaffordable items without hiding the description.
- [ ] Check catch controls during absorption, shakes, escape and disguise reveals. Validate new fishing sources against pool tags, tiny polygons, rivers, lakes and islands.

## Encounter and field feedback

- [ ] Check real objective gains across active missions, alternatives and Gym battles. Switching saves, reading mail and receiving a new objective should stay silent.
- [ ] Compare the wild nameplate before and after FIGHT at phone and desktop widths. Show the registration icon only for caught wild species.
- [ ] On a trainer wipe, check the single penalty, instant heal, rescue message and temporary nurse. Verify forfeits and wild battles separately.
- [ ] Test nests with full spawn slots, offscreen pauses and older saves. Restart a populated save and verify the tutorial has no old occupants.

## Notifications, encounters and nests

- [ ] Use the shared queue for temporary notices. Check a track change, a place name, field alerts and completed objectives together. Preserve every earned reward independently of notification delivery.
- [ ] Check the daily briefing in Radar before and after GPS is ready. Verify the local conditions, boosted type icons and absence of duplicate daily mail from Oak.
- [ ] Verify each new trainer has a working dialogue theme. Check XP in the party and battle displays. Keep friendship details in the individual summary and give each new ability a personal Caretaker message.
- [ ] Run a full nest without catching anything. Check initial visitors, skipped catches, shiny protection, blocked releases, pauses and depletion. Check that held loot indicators stay on the map and fishing spray appears on both sides of the sprite.

## Regional progression and local phenomena

- [ ] Assign the adult's normal badge stage and check legitimate exceptions in `js/engine/ecology.js`. Adding a baby must preserve its adult's early wild availability. Check both the adult's wild minimum and every descendant, and keep the baby egg-only. Confirm Pikachu, Clefairy, Jigglypuff and Marill at 5, 8, 5 and 6 respectively.
- [ ] Check ordinary spawn tables before Brock, after Blaine and after Giovanni. Verify habitat, local weather, maximum wild level, evolved forms, the 28% species limit and the 20% Delibird holiday exception. Check excluded species, migration leaders, paired encounters, nests, fishing, Cut and Headbutt separately.
- [ ] Test the Radar and Oak fact for each phenomenon. Test local arrival, weather changes, leaving the radius, returning, 10–20 minute expiry, reload and the 90-minute cooldown. Verify that a developer preview resets without changing the earned Badges or overwriting a natural event.
- [ ] Keep electrical activity possible away from power sites and check enhanced Electric encounters within 150 m of mapped power infrastructure. Verify natural dragon sightings only after Giovanni. Do not add congregations or mass evolution.
- [ ] Run `node --test tests/regional-spawns.test.cjs` and rerun matched ecological and campaign simulations when changing weights. Compare the starting pool, early Gym completion, late diversity and recovery from resource shortages.

## Move recovery, alerts and calendar visitors

- [ ] For PP medicine, test full HP and depleted PP, fainted and full targets, slot caps, a benched move, reload, a transformed Ditto and a no-money team. Keep automatic medicine use opt-in and Elixirs manual. Try an exhausted party against a Ghost in manual and automatic battles. Check field skills separately.
- [ ] Compare map and dialogue portraits for both Gym trainees. Test mission progress, completion, music and location in the shared upper-left queue on the map, in a menu and during an encounter.
- [ ] For seasonal exceptions, test both hemispheres and both equinoxes at zero and eight badges, inside and outside normal habitats and hours. Preserve disabled species, water restrictions, normal days and the separate fishing pool. See tests/field.test.cjs and tests/regional-spawns.test.cjs.

- [ ] Check the depleted moveset with a status move left, a forced Struggle against a Ghost, recoil and double knockouts. Manual Fight and automatic battles must agree.
- [ ] Test seasonal bonuses over three local dates on both sides of the date line. An overlapping eclipse cannot suppress seasonal visitors. Keep sky visuals and one-time birthday rewards on their own clocks.
- [ ] Check Brock's first follow-up after 195 active seconds, an occupied visitor, a recent assignment and pre-existing contacts. Verify all 12 repeatable tasks through the same read, delete and reward paths.

### Calendar, missions and feedback

- [ ] Compare the briefing and Radar with the local calendar on either side of midnight. Check the day before and after a peak, the full seven-day migration, the southern hemisphere, eclipses overlapping meteor showers and Friday-only Lapras across map, stillness and fishing.
- [ ] Keep date-based wildlife windows independent from sky rendering. Sample zero and eight badges and local water rules. Verify the seasonal visitors and excluded species.
- [ ] Retry both Misty choices from Inbox and Missions. Check reload, previous saves with partial counters, stale buttons and no progress until a route is chosen. Leave the two fishing tasks on separate choices.
- [ ] Test one-time rolled sidequest prizes, off-battle candy at levels 99 and 100 and a trainer wipe through the Nurse farewell. Queue four simultaneous alerts. Verify completion replaces progress and dismissing a row moves the rest up.

- [ ] For a mission offering separate routes, choose once per objective through either chat or Missions. Test old counters, locked choices, impossible registrations and reloads. Keep mandatory goals independent.
- [ ] Check shared battle and catch XP with 1–6 eligible members, fainted and max-level members, and sharing off. Apply the square-root divisor once.
- [ ] **Future asset requirement** — source closed-eye sleep art for normal, shiny, front, back and alternate forms. Check alignment and keep the slowed idle fallback where art is unavailable.

- [ ] Test Trail & Hike in a secure browser with a controlling service worker. Confirm Ready offline, pause, resume with a new GPS fix, foreground checkpoints, cold offline launch, offline finish and a single reward claim after reconnection and reload. Check a lost fix and an out-and-back walk. Version the offline shell when its resources change.
- [ ] For regional weather, verify the latest local sunrise, sunset and UV with three days of hourly history. Check that the event-only migration bonus ends after the seven-day opening window.


## Field research and close-ups

- [ ] Test HM impact, cut-in, then one result. Cancel before impact, test repeated taps and check reduced motion.
- [ ] For an equipment-gated species, test first sighting without equipment, saved progress, a single item claim and encounter entry with the item. Match masked sprite rows to visible poses.
- [ ] For specimen research verify ownership in the party or Storage at presentation, retain the specimen, reject repeats and preserve the earned reward across reloads. See Field-Update.
- [ ] Check that the Poké Flute prompt can be cancelled. Test the wake-up delay with sound, muted audio and missing audio. Confirm one encounter per use.
- [ ] Test a steady sky, a change, a return to the first sky and an older survey with duplicate readings. Keep raw weather keys off mission cards.
- [ ] Check that Smeargle’s paint stays on the route across camera rotation and disappears during close-ups.

- [ ] For fishing photos test the first catch, tied sizes, a new record for a single species, non-fishing catches, a shiny specimen, off-frame framing, journal reopening and PNG export. Verify both trainer hand masks against the supplied Fishing Studio poses. See [[Fishing-and-Inscription-Art]].
- [ ] Reopen a fishing photo after changing place and weather. Test a long accented name, an unnamed area, an older record and the location checkbox. Check that hiding the place changes the saved PNG and leaves the journal intact. Keep GPS coordinates out of the photo record.
- [ ] Check partner keepsakes by displayed name in both the collection and Partner Play. Multiple gifts share one temporary icon. Preserve old saves when replacing the art. See [[Fishing-and-Inscription-Art]].
- [ ] For The Moving Letters, check the teaser fade before Koga, persistent sites after the invitation, direct Dig and Rock Smash loot, borrowed tools, saved partial translations and the original mission on older saves. Include shiny and regular Eat sheet resolution in field sprite checks.
