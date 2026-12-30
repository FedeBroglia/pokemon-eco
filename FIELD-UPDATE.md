# Field encounters, research and battle abilities

## Walking to each Gym

The Kanto invitation tracks 1 km alongside the first battle. The next seven approaches require 3 km, 5 km, 7 km, 9 km, 11 km, 13 km and 15 km respectively, for 64 km across Kanto. Each is a separate checklist. Progress updates every metre, with notifications every 100 m and at completion. Already completed steps keep their credit.

Live travel uses measured speed, independent of the camera glide. Walking and running below 15 km/h count. Trail & Hike uses the saved, corrected checkpoint distance once upon collection, including offline trips. Auto-Catch estimates, teleports and vehicle-speed legs don’t count.

## Automatic PokéNav requests

- After the tutorial the Bug Catcher can send requests after a victory. Swimmer, Hiker, Pokémon Breeder, Bird Keeper, Ace Trainer and Fisherman require a victory and one Badge. Each Gym Leader joins after defeat and can send requests once their Badge is collected. Fishing surveys run separately.
- Brock's first request is due after 195 seconds of map play following his Badge, subject to capacity and the global gap after another offer. Later requests use one shared timer. With zero, one or two slots occupied the next window is 5–8, 9–14 or 15–22 active minutes respectively. A new weather survey can reset the shared five-minute minimum. No per-contact cooldown.
- Foreground battles and menus count toward normal request time. Deliver only on the free map. A waiting story visitor or a Gym opponent no longer blocks delivery. A full board pauses the timer. Idle Modes, Fly, developer pause and background time do not advance it.
- A new sidequest notification identifies the sender and opens its card. A contact can have one procedural request at a time. The manual League fallback remains available.

## TMs and held items

- Claim a Gym victory to receive its reusable TM. Old badges restore their discs when a save loads. The Kanto order is Rock Tomb, Water Pulse, Shock Wave, Giga Drain, Toxic, Calm Mind, Fire Blast and Earthquake.
- A procedural sidequest has a 1% chance of an unowned bonus TM or a separate 6% range for new equipment. Each offer rolls once and avoids pending copies. No duplicate compensation if the pool is exhausted.
- Open Moves to teach, swap, put away or undo a move change. Teaching always keeps the move in the library. A full moveset stays intact until the player chooses a replacement. At least one battle move must remain. Switching preserves spent PP.
- Give one supported held item from Summary, Care or the Bag. Swapping returns the previous item. Healing berries are consumed in battle. Existing held evolution requirements still apply.
- Developer Mode can preview a Smeargle trail. A wild trail takes priority over a preview. A Pokémon carrying a pickup displays the item bubble in preference to a curiosity mark. Wingull flies a faster circle after fishing.

## Partner Playground playtest

Tap the walking partner and choose Play after meeting the Caretaker or in Developer Mode. The small action menu leaves the field running. A wild encounter dismisses it. During Play the trainer steps out of view. The partner keeps its map scale and pixel shadow. The camera pivots to follow walks, greetings, pickups and return trips, and the developer pause button remains accessible.

- A partner that dozed off on the map needs two gentle nudges within six seconds. At rest it may sniff, look around, wander or nap. Nature influences its pace and preferences. The partner takes breaks between actions, faces different directions and can wander within 24 m of the trainer's starting location. Some partners take short flights when they have a flight animation. Others may sip from nearby water or react to the weather.
- Partners can notice offscreen Pokémon, items and trees in any direction. They may walk over, but inspecting never collects a reward automatically. Each partner has a consistent reaction to a given trainer name and class. Territorial Pokémon stop chasing during Play. Enraged encounters keep their original event data, with their warning and charge suspended.
- The partner speeds up on longer trips and eases into short approaches. In Play, land partners can drink from the bank. Water types can play on land until they find reachable water, then stay in it. The game samples the route using local map data. A crossing can block a throw or visit even if both ends are on dry land.
- Tap tall grass to investigate. Up to four tufts can appear in one visit. Each gets one 28% chance to yield a common berry or a Potion, with a daily maximum of three finds across all partners. A tuft stays until Play closes.
- Five different activities per partner each day can earn a combined 5% of the XP needed for a level, rounded down. The first activity fixes the daily budget. Eligible activities include petting, scratching, fetching, eating, spinning, greeting and sniffing grass.

- Tap or stroke the partner for a pat. Change direction twice during a stroke for a scratch. Counts are saved per partner.
- Fetch unlocks with the first souvenir. Choose a keepsake, then tap open ground to throw it. A ground tap also throws the current keepsake. The Forked Branch and Polished Stone can each replace 15% of regional souvenir finds. The partner pauses on return and puts the toy down in front of its feet before it fades. Fetch never consumes souvenirs.
- Tap a visible wild Pokémon up to 70 m away in Play. A greeting aims for 5 m of separation with room to see both sprites. The partner can adjust its route if the other Pokémon walks away. Tapped trainers and objects retain the 35 m interaction limit. The camera sways slightly, settling while aiming or petting. Reduced motion turns off sway.
- On the map, curious Pokémon show a single question bubble on approach, yield to the held-item bubble and return to wandering at 23 m. The saved isCurious flag clears on arrival.
- Ordinary land NPCs need a dry point, including on restoration and in manual tests. Sailors and Fishermen seek banks. Swimmers require water. Mandatory story visits prefer land and can fall back to a visible point if the trainer is offshore. A rescue stays beside the player.
- Tap a nearby Trainer for a greeting without triggering a battle. Tap a visible wild Pokémon to greet it. A threatening type matchup takes priority over a shared type. The two Pokémon react to each other. The partner picks up a field ball, returns with a gift icon and waits for a tap before giving you the contents. A pending gift is saved if you leave Play. You can also harvest ripe berries and check a Headbutt tree. Directed Headbutt spends a use even at full friendship. A moving ball can startle a partner and requires personal investigation.
- Photo captures the current frame during play. PNGs may include landmarks and other local map features. Treats still use normal inventory, friendship and daily limits.
- On the local server, /assets/playground/index.html uses a practice garden, six sample partners and both new keepsakes. It never reads or writes a game save.

### Field activity playtest

During fishing, field moves and nest feeding, nearby wild Pokémon keep moving, arriving and leaving. Nearby trainers remain visible. Markers crossing the target or fishing line are temporarily hidden. Background markers cannot start an encounter or receive taps. Ordinary spawn limits and timers still apply.

### Proposed friendship behavior for review

Distant partners (under 50 friendship) may turn away from a portrait or signal for a short break after repeated play. Leave gentle gestures and treats available. Avoid penalties for declining or waiting. No changes to friendship gates in this playtest.

## Encounter rules

- The first Fisherman and first fishing lesson explain that an Excellent cast pays out when reeled in successfully. Missing a bite still loses the opportunity. Chef bait keeps the catch pool Pokémon-only.
- Regular ground encounters can roll an enraged opponent after the Old Rod. The chance is 0.5% of a selected species list, with one active event and a 15-minute cooldown. A manual battle is required. A victory removes the 15% damage bonus, clears status, restores 25% HP rounded up and offers capture, berries or release. For five minutes, the ordinary population cap rises by one and new spawn checks run at 70% of the usual interval. Save fields include rageNext, calmSpawnUntil and the encounter's rage and calmed markers.
- Kecleon can appear in forests and parks from zero badges. Until you obtain the Devon Scope, tapping the stripe frames it with the sleeping Snorlax camera, records sawStripe and returns to the map after the hint. After the Marsh Badge, Oak offers Hidden in Plain Sight (hidden_colors). Inspect one stripe, catch six different Normal species and four different Grass species, then catch five Pokémon without battling. Each step requires a manual turn-in. An early sighting counts. Old completed objectives transfer. Claim the reusable devon_scope and tap a stripe to reveal the Pokémon and enter capture in one motion. The two transparent sheets came from the player's Keckleon folder. The Scope uses the existing silph_scope.png icon. The Scope uses no music.
- A Brush with Color arrives from Oak two minutes of active exploration after Erika. Later saves receive it on the next eligible field check. Catch four distinct Grass or Bug species, continue the research, then catch five without battling. Claim the unlock in Missions. Developer previews remain available independently.
- Once unlocked, paint has a 1.5% chance per eligible natural land attempt with mapped paths, a free slot, no other trail and a ten-minute cooldown since the previous trail appeared. A route needs a starting point within 36 m. Smeargle uses one ordinary spawn slot. Natural paint runs 340–440 m along connected mapped public footways and paths with endpoints over 315 m apart. Private, broken, tunnel, ford and bridge segments are excluded. Known water blocks the route. Beyond the viewport, the game relies on pedestrian geometry where the water cache has no reading. Map data cannot verify access on the ground.
- If a trail appears within 50 m of an endpoint, Smeargle waits at the opposite end. Otherwise either end works. Approach within 45 m to see it. A shortcut works too. The destination is saved at discovery. The trail remains visible in battle and capture, then fades on victory or capture. Before discovery, leaving the area by more than 500 m from both ends drops the trail. The trail lasts 20 minutes with at least three minutes to tap Smeargle after finding it. Keep the path coverage mechanic in FieldRules.followPaint for future route missions. Developer Mode can use an unmapped joystick test line and never saves that preview.
- A Change in the Air (climate_survey) needs a Badge, a prior scheduled request, a free sidequest slot and five active minutes since the last offer. Changing weather tracks three shifts at least a minute apart. Repeats, temperature alone, developer simulations and offline defaults do not count. Unclaimed older surveys retain only genuine transitions. Previously paid surveys stay complete. Claiming sets castformUntil for ten minutes. A 7% check applies to ordinary land rolls when no Castform is present. The repeatable form survey retains its choice of one Sun Stone or one Moon Stone.
- The Fossil Maniac arrives five eligible minutes after Misty. Each of five four-stage investigations queues one return in fossilVisits on claiming the fossil. Restore one specimen per visit at level 5. Later visits use the existing 2% eligible visitor roll. A fossil_maniac_20 receipt in fieldJobHistory opens a 3% fossil roll in both Rock Smash and Dig. Old missions retain saved targets.
- Nine field challengers use regular trainer slots and the supplied or existing trainer sheets. Their profiles live in FieldRules.visitors. They stay out of contacts. Time and weather shift local class weights. Recent activity can bias one selection and temporarily favor compatible Pokémon. Ghost, Electric, garden, quarry, station, library, industrial waterfront, sanctuary and zoo habitats have local modifiers. Gym training encounters stay out of Oak’s tips.

## Battle rules and follow-up

Battle-local units keep copied abilities, screens, status counters and temporary types outside save data. Weather from abilities lasts five battle turns and never edits local weather. Manual and automated turns use the same resolution functions. Added Fury Swipes, Heavy Slam, Reflect, Fire Punch, Explosion and Roar. Sitrus Berries can be equipped from a Pokémon’s summary.

The current singles engine has rules for 146 of 151 ability names. Some use simplified behavior. Reflect belongs to the current battler, Pickpocket borrowing is temporary, and Pickup and Honey Gather award a Potion or Honey Lure to the Bag. Ally effects for Friend Guard, Healer, Plus, Minus and Telepathy need a future multi-combatant mode. The ability and move sweep checks execution and HP bounds. Dedicated tests check selected mechanics. Exact parity across generations has not been established.

Beyond the Fossil (ancient_notes) requires the fossil_maniac_20 receipt. Show the visitor a living Omastar, Kabutops, Cradily or Armaldo from the party or Storage. Each appearance in ancientNotes.shown can be paid once, in any order. The index ancientNotes.paid advances when the player claims two Rare Candies and ₽1,500 in Missions. The fourth pays ₽5,000 and adds an Everstone. A Pokédex record alone is insufficient. Aerodactyl has no ordinary evolution.


## Field follow-up

- Snorlax sleeps from zero badges. Inspect the sleeper to zoom in. Dismiss the hint to return without a flute or tap the reusable Poké Flute after the hint. The blue banner precedes the supplied local FireRed/LeafGreen recording. Snorlax stands up 1.4 seconds after playback and enters capture. Muted or unavailable audio skips playback. The Sound of Sleep (sleep_study) arrives from Oak two active minutes after the Thunder Badge. sawSleeper customizes the greeting. Existing Flute owners and active studies are excluded.
- A manual field move now uses the existing stripe banner after impact and before the reveal. Devon Scope and field moves share the transition. Kecleon uses the supplied stripe sheets on the 32×40 Walk grid with foot padding from the visible body.
- The Aroma Lady uses the supplied Ruby/Sapphire woman_4 overworld sheet with palette index zero transparent. Swimmers have a temperature-independent water roll. Sailors use dry bank points and favor wind. Fishing Hook and Hook Pack retain the fishing_lure and fishing_lure_pack IDs.
- Calmed encounters leave Battle disabled in its usual slot. The five-minute Calm timer reads calmSpawnUntil. Collectibles use one fade on the pin child from the first frame.
- See the local Obsidian note [[Field-Update]] for design decisions.

## Local field and mission polish

- On the road to Celadon, choose five new Pokédex entries or 30 different catches. Repeated catches do not advance the second option. Keep earned completions on older saves.
- Enabled mission choices share the blue and white notification pulse. Sidequest headers use muted green until rewards are ready.
- Using medicine keeps local healing feedback and the battle log without queuing an overworld notice.
- Shoreline crests use the existing water mask independently of the surface pattern. Test rapid zoom reversal, unloaded tiles and recovery from empty source queries.

## Living World

Switch Partner searches Party and Storage by nickname or species. Choosing a stored partner leaves the six battle slots and their experience distribution intact. The partner stays selected when moved between storage and party. Choose another before transfer or boarding. Play tracks the most visited play areas by distinct days, the most recent dozen species meetings, the longest completed Trail & Hike and Gym victories when the partner was in the team. Place labels are optional in PNG exports. Photos have a permanent optional gold frame for ₽15,000.

The field checks for a diversion every 6–11.5 seconds. One interaction can run at a time. Individual visitors wait 30–80 seconds between starts and avoid repeating the same act. These interactions consume no objects or spawn slots and do not extend expiration. Water partners make ripples and spray during Play and ordinary following. Motion reduction suppresses spray.

### Shelved Fly prototype

Fly is disabled, including developer controls, destination visits and Oak’s advice. [Prototype notes and restoration steps](FLIGHT.md) cover the retained files. The following describes the prototype.

Blaine’s Volcano Badge unlocks Fly and destination visits together. A healthy Fly-compatible partner attracts drifting clouds. The first check occurs after 45 seconds, with 150–240 seconds between checks. Developer mode bypasses the badge gate and Spawn Fly cloud also previews the ride with other partners. Tap a cloud to confirm. Steer with the stick, drag sideways to turn and drag vertically to tilt. Changes between heights take 3.05 seconds. The camera rises vertically with the rider and looks farther ahead. Ground shadows fade above low sky. The upper two layers share the horizon noise sampler. The two-minute flight timer pauses during encounters.

Land fades to the latest actual location. Visit uses up to 60 seconds of remaining flight time at the destination once every 12 hours. The visit clock keeps running during encounters. Finish an ongoing encounter before returning. Neither form of movement earns walking credit. A visit opens the regular field with its camera, encounters, people and objects. The game keeps the actual GPS fix separate while you visit and returns there when you leave. A passing Fly cloud waits during menus and encounters.

The HM cut-in leads into the supplied Ruby/Sapphire Fly bird with a seated FireRed rider. The raised-arm item pose and FireRed bird are pending their source sheets. Aerial encounters use a curated pool at each height, the usual level limits and the existing capture and combat screens. Dragonite is the sole level 55 exception after the eighth Badge. See [the altitude list](FLIGHT.md) for conditional encounters and groups. Run `node tools/sky-sim.cjs` for the seeded comparison.

## Local economy comparison

48 campaigns per version, up to 72 active hours each. Each group used 12 simulated players. Values are arithmetic means at completion or the cutoff.

| Profile | League clears before → after | Cash before → after | Balls before → after | Bag units before → after |
| --- | --- | --- | --- | --- |
| Collector | 10 → 10 | 142,465 → 66,724 | 643 → 128 | 1,188 → 672 |
| Explorer | 7 → 9 | 160,236 → 130,695 | 1,027 → 147 | 1,799 → 820 |
| Inland | 3 → 5 | 22,619 → 30,694 | 922 → 246 | 2,184 → 1,420 |
| Ranch | 9 → 10 | 204,025 → 184,417 | 1,225 → 285 | 1,711 → 813 |
| Overall, 48 runs | 29 → 34 | 132,336 → 103,132 | 954 → 201 | 1,720 → 931 |

Trainer wins now grant two balls below level 16 and one thereafter. Prize growth above 18 is halved, which also reduces the corresponding defeat penalty. Later procedural requests grant 20% less cash after badge four. Double drops for ordinary ground Poké Balls are less frequent above ten in stock. Honey Lure, Ultra Ball and Max Potion prices rose to ₽900, ₽1,400 and ₽2,600. Blaine and Giovanni have slightly less HP. Spare-material trades have been removed. Old earned vouchers are still redeemable.

The simulation approximates movement, geography, decisions, equipment and transfers. It excludes optional photo purchases, partner interactions and Fly. The remaining excess on ranch runs and lower inland completion rate warrant another pass with live play data.

## Future work

- Review PokéNav clutter before adding more contacts. There are 20 possible contacts, including 15 procedural quest givers. Try pinning favorites, putting unread conversations first, separating services and archiving quiet contacts. Preserve access to existing quests.
- Add Drifloon to low sky when Generation IV species data and flight frames arrive.
- If Fly returns, request a dedicated transparent cloud sprite and two 32 × 32 bird frames for up and down. Keep the shadow separate.

## Fishing keepsakes and The Moving Letters

- Fishing catch photos use the supplied shared Fishing Studio coordinates in js/data/fishingPoses.js. A successful fishing capture records the true length and size class in adventure.recent. Only a first catch or a strictly larger measurement updates adventure.records for that species. The photo button remains available after non-record catches. No photo prompt appears for a failed throw or a non-fishing encounter. Existing journal pages derive a size class from the measurement.
- The Moving Letters keeps the permanent moving_letters ID. Teasers begin after Erika. After three minutes of eligible play following Koga, Oak invites the player to study the markings. Read the first clue, find six different tablet pieces, translate the full text and open the four seals. A site can give one fragment alongside an ordinary field result. A loaned tool gives only the fragment when a party lacks the move. Mission state holds the site assignments, progress, tracing flag and draft. Earlier saves with the reflection puzzle retain that route. The final receipt retains the existing symbolLead encounter and later geographical rolls.
- Artwork comes from the player’s fishing layers and poses, local item and underground specimen sets, existing Unown forms, and supplied field sprite library. Keep the existing PMDCollab attribution. No new music or sound files. Asset review and optional briefs are in the design vault under Fishing-and-Inscription-Art.

### Fishing photo context

- Each new fishing capture stores its named place, time of day, weather and relevant regional weather flags in adventure.recent[].scene. Species records also keep the scene of the longest catch. No raw GPS data, live weather requests, new rewards, artwork or audio are needed. Existing photos without these details keep their original framing and lighting.
- Open Take photo or a fishing entry in the journal. Show location toggles the label on this export only. A catch without a known place omits the label and toggle. The scene uses the supplied background and saved conditions with static pixel effects behind the supplied portrait layers.
- [[Fishing-and-Inscription-Art]] lists every partner keepsake, the Focus Berry and the blank six-layer tablet file specification.

### Partner keepsakes, the tablet and battle effects

- The supplied Pokémon keepsakes PNG provides 17 icons in assets/keepsakes. The collection, gift toasts and Partner Play use js/data/keepsakes.js. Existing souvenir names resolve previous shared icons without changing other items or old saves. Keep both generic 15% rolls and the same biome selection. No extra loot, new sounds or new save fields. See [[Fishing-and-Inscription-Art]].
- The second supplied 256 × 128 sheet provides the 32 transparent tiles in assets/eco-icons. Inventory IDs and prices are unchanged. The Hook Pack stacks the same Fishing Hook. The curator offers the borrowed trowel only when needed on a marked site. Other tiles cover the Pinap plant, field and battle controls, Idle Modes, mute and all eight Kanto badges.
- The Moving Letters renders one inscription using the existing Unown alphabet. The original six transparent fragments reveal it in order. Once all pieces are present, the player can fit them together or inspect the cracks. The same research progress and translation answers work on older saves.
- Wild and Trainer battles use the approved physical and special effects for each of the 18 types. The supplied Ruby/Sapphire sheets, stat mask, two palettes and existing battle effect files power the animation. Warm and cool waves follow the affected sprite. Actual stage changes, healing, confusion and protection trigger feedback. The five major conditions persist through the capture view. Frozen uses the intact frame. Failed attacks skip hit effects. Reduced motion uses still frames.
- Verify both directions, capture after a status move, the mobile battle switches, the curator’s alphabet and a previously started tablet. The art editor and animation review pages stay local. Fly remains disabled.
