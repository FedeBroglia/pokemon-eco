# Pokémon Eco — Custom BGM Audio Folder (`assets/audio/`)

Drop your `.ogg` or `.mp3` soundtrack files directly into this folder (for example: `oak_intro.ogg`, `town_1.ogg`, `town_2.ogg`, `forest_1.ogg`, `ocean_1.ogg`, `wild_encounter.ogg`).

## Assigning Single or Multi-Track Playlists
1. Open **Audio** (top right) → **Customize Area & Action Music**.
2. In any **Situation** (e.g., *Professor Oak Intro*, *Wild Encounter*, *Poké Mart*, *Surfing*, *Biking*) or **Biome** (e.g., *Urban / City*, *Park*, *Forest*, *Saltwater / Ocean*), paste one or more file paths separated by commas:
   - Single track: `assets/audio/pallet_town.ogg`
   - Multi-track playlist (auto-rotates with smooth crossfades!):
     `assets/audio/pallet_town.ogg, assets/audio/viridian_city.ogg, assets/audio/cerulean_city.ogg`
3. Switching biomes or situations smoothly crossfades (`~500ms`) between tracks, and multi-track playlists rotate smoothly from one song to the next!
