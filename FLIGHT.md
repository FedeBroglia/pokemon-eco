# Fly prototype · shelved

Fly is disabled in the playable game, including Developer Mode. Keep the modules, CSS, supplied sprites, tests and simulation for a future design pass. The descriptions below document the prototype.

Pending artwork includes a transparent, pixel-art Fly cloud with no baked-in shadow and two transparent 32 × 32 mount frames, `fly-up.png` and `fly-down.png`, without the rider.

To restore the prototype, enable the Fly entry in `js/data/kanto.js`, restore the following page entries in their original sections and refresh the script versions. The stylesheet belongs after living.css, the button beside the migration control and both scripts immediately before app.js.

```html
  <link rel="stylesheet" href="styles/sky.css?v=sky4">
          <button type="button" id="btn-trigger-flight">Spawn Fly cloud</button>
  <script defer src="js/engine/flight.js?v=sky4"></script>
  <script defer src="js/ui/flight.js?v=sky4"></script>
```

## Fly encounter list

Fly and destination visits unlock together with Blaine’s Volcano Badge. Developer mode bypasses the badge requirement. Visits last up to one minute of remaining flight time and have a 12-hour cooldown.

| Height | Possible sightings before eligibility checks |
| --- | --- |
| Low · 58 m | Butterfree, Beedrill, Pidgey, Spearow, Zubat, Venomoth, Yanma, Beautifly, Dustox, Masquerain, Illumise, Ledyba, Ledian, Volbeat, Natu, Hoppip, Farfetch'd, Gligar, Magnemite, Castform |
| Middle · 112 m | Pidgeotto, Spearow, Fearow, Golbat, Noctowl, Xatu, Murkrow, Taillow, Swellow, Wingull, Pelipper, Vibrava, Tropius, Hoppip, Skiploom, Jumpluff, Delibird, Gligar, Magneton, Castform, Chimecho |
| High · 166 m | Charizard, Pidgeot, Fearow, Crobat, Skarmory, Swellow, Wingull, Pelipper, Flygon, Swablu, Altaria, Salamence, Jumpluff, Castform, Chimecho, Solrock, Lunatone, Dragonair, Dragonite |

Each layer has its own flying population. The table shows all 49 possible species across conditions at eight Badges. Oak uses the same rules. Daylight, altitude, weather, nearby water and wild level limits decide what actually appears.

| New sightings | Look for |
| --- | --- |
| Ledyba and Ledian | Morning. Ledian also appears at dusk. |
| Volbeat | Humid nights |
| Natu and Farfetch'd | Forests or mountains for Natu, open fields for Farfetch'd |
| Hoppip, Skiploom and Jumpluff | Wind carries these groups along. Jumpluff needs strong winds. |
| Delibird and Gligar | Cold for Delibird, mountains or dry habitats for Gligar |
| Magnemite and Magneton | Cities and electrical sites for Magnemite. Thunderstorms attract both at their own heights. |
| Castform and Chimecho | The first 15 minutes after a change in weather for Castform, mountainous areas for Chimecho |
| Solrock and Lunatone | Daylight for Solrock, dusk and night for Lunatone |
| Dragonair and Dragonite | Very rare near water for Dragonair. Dragonite gets a sky-only level 55 exception after the eighth Badge. |

V formations and lines share the same eight slots as individual encounters on a layer. At night look for groups of Zubat down low or Golbat and Murkrow higher up. Swablu and Altaria occasionally travel together. Over the sea, Wingull and Pelipper have four times their normal inland weight.
