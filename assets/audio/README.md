# Background music

## Local playtest

Run `node tools/music-preview.cjs` at the repository root. Open [the local game](http://127.0.0.1:5178/).
The preview serves the same selected songs as the release. It binds only to this computer.
The local save lives on a separate origin from the Pages game.

New players start at 30% music volume with song banners off. The browser may require a tap to start audio. Saved preferences are preserved. Previous and Next work outside encounters. Banners stay longer after skipping a track.
A new habitat needs 30 seconds of continuous presence, then the current loop boundary or 45 more seconds, whichever comes first. Moving into another habitat during that wait cancels the switch. Surf requires 20 seconds to enter and 15 to leave before the loop wait.
The field playlist changes every 5–8 minutes of playback. Each biome draws without
replacement during a visit and remembers the remaining songs when the player returns.
Biking, travel, weather and ordinary menus leave the current song alone. The Sound menu
shows the trigger and playlist position in Developer Mode.

RSE Introductions starts at full volume when the browser permits playback. NPC
themes start without a fade and continue through service screens. Each active
idle mode has a song while visible. The same encounter recording continues
across catching and battle. Defeat fades the battle song out until the player
leaves the result panel. Field music then resumes from its saved position.
The catch summary owns the victory theme until the player returns. A new
Pokédex entry for that catch skips the second fanfare. Standalone registrations
use a four-second cue. Evolution plays its congratulations cue first.
Cries and effects have their own volume controls.

Open **Sound → Customize Area & Action Music** to select one recording, enter paths
separated by commas or mute a scene. Clear the path to restore a default selection.

**Check a loop** opens [the audition page](../../loop-check.html) in a new tab.
Pick a track, then jump to three seconds before its endpoint. Press the same
button to replay the transition. The tool has its own volume and leaves game
settings alone. Serve the project over HTTP so the browser can fetch audio.

## Prepare the library

Run these commands from the repository root with Python 3.10 or newer.
Install the dependencies once, preferably in a virtual environment.

```sh
python -m pip install numpy scipy "soundfile>=0.13"
python tools/music_loops.py
node tools/prepare-soundtrack.cjs
```

The analyzer reads MP3s directly inside `public/assets/music/` and replaces
`loop-points.json` there. Rerun it after adding or re-encoding tracks, then
reload the game. For the original FLAC collection, replace the analysis
command with the following command. It expects game and disc subfolders.

```powershell
python tools/music_loops.py --from-flac "path-to-your-music-library"
```

The importer preserves existing MP3s and the original FLACs. It keeps new
MP3s only when it finds a repeat. The local recordings are ignored by Git.
Update `js/data/musicMap.js` and run `node tools/prepare-soundtrack.cjs` to copy
the listed tracks and their loop data to `assets/audio/music/`. Remove retired
release copies when changing this list. The preparation script never deletes files.
The evolution completion recording is a single cue in `assets/audio/evolution-complete.mp3`. Six reserved character and lab tracks remain available for later use.

The analyzer estimates a period from spectral autocorrelation, compares
levels across repeated passages, then aligns the stereo waveforms to the
sample. Both times are in seconds. The splice can fall inside a repeated
phrase. Playback starts at zero, so the intro plays once. Tracks without a
convincing match are printed as skipped and omitted from the manifest.

Previously assigned files outside the library, such as `assets/audio/town.ogg`,
retain whole-track playback. Remote URLs need to permit cross-origin fetches.
For seamless loops, place the MP3 in the library and select its new path.

Run `python -m unittest discover -s tests` and `node --test tests/*.test.cjs`
to check detection and playback.
