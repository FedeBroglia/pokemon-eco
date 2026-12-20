/* ==========================================================================
 * Pokémon Eco — Audio Mixer, Customizable Area/Action GBA Music, Cries & SFX
 * Official Gen 1 cries from https://github.com/PokeAPI/cries
 * Supports per-Biome, per-Tag, and per-Action music assignment (all defaulting
 * to Route 101 right now) + optional custom audio URLs!
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const MIXER_KEY = 'pokeeco_audio_mixer_v2';
  const MUSIC_MAP_KEY = 'pokeeco_music_assignments_v1';
  const CRY_LEGACY_BASE = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/legacy/';
  const CRY_LATEST_BASE = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/';
  const OFFICIAL_SFX_BASE = 'https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/main/audio/';
  const OFFICIAL_SFX_URLS = {
    poke_flute: null,
    heal: OFFICIAL_SFX_BASE + 'bgm/heal.mp3',
    cut: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Cut.wav',
    rock_smash: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Rock%20Smash.wav',
    headbutt: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Headbutt1.wav',
    dig: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Dig1.wav',
    flash: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Flash.wav',
    sweet_scent: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Aromatherapy.wav',
    teleport: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Psychic.wav',
    ball_throw: OFFICIAL_SFX_BASE + 'se/pb_throw.wav',
    ball_hit: OFFICIAL_SFX_BASE + 'se/pb_bounce_1.wav',
    ball_bounce: OFFICIAL_SFX_BASE + 'se/pb_bounce_2.wav',
    ball_shake: OFFICIAL_SFX_BASE + 'se/pb_move.wav',
    ball_lock: OFFICIAL_SFX_BASE + 'se/pb_lock.wav',
    ball_catch: OFFICIAL_SFX_BASE + 'se/pb_catch.wav',
    ball_breakout: OFFICIAL_SFX_BASE + 'se/pb_rel.wav',
    wild_escape: OFFICIAL_SFX_BASE + 'se/flee.wav',
    item_pickup: OFFICIAL_SFX_BASE + 'se/item_fanfare.wav',
    evo_fanfare: OFFICIAL_SFX_BASE + 'se/level_up_fanfare.wav',
    fossil_revive: OFFICIAL_SFX_BASE + 'se/shine.wav',
    spawn_rustle: OFFICIAL_SFX_BASE + 'battle_anims/PRSFX-%20Leafage%201.wav',
    sparkle: OFFICIAL_SFX_BASE + 'se/sparkle.wav'
  };
  // Optional project-supplied sounds. Empty slots never make a network request.
  for (const [key,path] of Object.entries(PokeEco.localEffects || {})) {
    if (path && Object.hasOwn(OFFICIAL_SFX_URLS,key)) OFFICIAL_SFX_URLS[key] = path;
  }
  const sfxBufferCache = new Map();
  const sfxFetchInFlight = new Map();
  let sfxPreloaded = false;

  let ctx = null;
  let musicGainNode = null;
  let musicTimerId = null;
  let musicStepIdx = 0;
  let activeTrackId = 'route101';
  let activeCustomAudio = null;
  let activeCustomUrl = '';
  let activePlaylistKey = '';
  let activePlaylistTracks = [];
  let activePlaylistIdx = 0;
  let playlistRotateTimerId = null;
  let activeCrossfadeTimerId = null;
  let lastMusicContext = { biome: 'park', action: '' };

  let settings = {
    muted: false,
    sfxVol: 0.75,
    cryVol: 0.75,
    musicVol: 0,
    playlistRotateSec: 150
  };

  try {
    const raw = localStorage.getItem(MIXER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        settings.muted = !!parsed.muted;
        if (typeof parsed.sfxVol === 'number') settings.sfxVol = Math.max(0, Math.min(1, parsed.sfxVol));
        if (typeof parsed.cryVol === 'number') settings.cryVol = Math.max(0, Math.min(1, parsed.cryVol));
        if (typeof parsed.musicVol === 'number') settings.musicVol = Math.max(0, Math.min(1, parsed.musicVol));
        if (typeof parsed.playlistRotateSec === 'number') settings.playlistRotateSec = Math.max(20, Math.min(600, Math.round(parsed.playlistRotateSec)));
      }
    }
  } catch (e) { /* ignore */ }

  function saveSettings() {
    try { localStorage.setItem(MIXER_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }

  // --- Selectable Built-In GBA Music Tracks (All slots default to 'route101' right now!) ---
  const MUSIC_TRACK_OPTIONS = [
    { id: 'route101',     label: 'Route 101 (Default Pastoral)' },
    { id: 'biking',       label: 'Cycling Road (Upbeat Bike)' },
    { id: 'surfing',      label: 'Surfing Breeze (Calm Waves)' },
    { id: 'pokecenter',   label: 'Pokémon Center (Nurse Joy)' },
    { id: 'wild_tension', label: 'Wild Catch (Energetic)' },
    { id: 'night_calm',   label: 'Moonlit Route (Calm Night)' },
    { id: 'cave_echo',    label: 'Mt. Moon Echo (Mystery)' },
    { id: 'silent',       label: 'Silent (No Music)' }
  ];

  // Clean Situation > Biome priority slots (zero weather-override music!).
  // Every slot supports a built-in fallback OR a multi-track .ogg/.mp3 playlist (comma-separated)!
  const MUSIC_SLOTS = [
    // Situations & Actions (highest priority)
    { key: 'action:oak_intro',     group: 'Situations & Actions', label: 'Professor Oak Intro (Future Song)', defaultTrack: 'silent' },
    { key: 'action:encounter',     group: 'Situations & Actions', label: 'Wild Catch Encounter' },
    { key: 'action:mart',          group: 'Situations & Actions', label: 'Online Poké Mart' },
    { key: 'action:nurse_joy',     group: 'Situations & Actions', label: 'Nurse Joy Interaction' },
    { key: 'action:fossil_maniac', group: 'Situations & Actions', label: 'Fossil Maniac Interaction' },
    { key: 'action:surfing',       group: 'Situations & Actions', label: 'Surfing (Over Water)' },
    { key: 'action:biking',        group: 'Situations & Actions', label: 'Biking / Transit' },
    // Biomes (supports multiple tracks per town/biome rotating with smooth crossfades!)
    { key: 'biome:urban',          group: 'Biomes & Locations', label: 'Urban / City / Town' },
    { key: 'biome:park',           group: 'Biomes & Locations', label: 'Park' },
    { key: 'biome:forest',         group: 'Biomes & Locations', label: 'Forest' },
    { key: 'biome:rainforest',     group: 'Biomes & Locations', label: 'Rainforest' },
    { key: 'biome:grassland',      group: 'Biomes & Locations', label: 'Grassland / Meadow' },
    { key: 'biome:farmland',       group: 'Biomes & Locations', label: 'Farmland' },
    { key: 'biome:beach',          group: 'Biomes & Locations', label: 'Beach / Coast' },
    { key: 'biome:saltwater',      group: 'Biomes & Locations', label: 'Saltwater / Ocean' },
    { key: 'biome:freshwater',     group: 'Biomes & Locations', label: 'Freshwater / Lake' },
    { key: 'biome:wetland',        group: 'Biomes & Locations', label: 'Wetland / Marsh' },
    { key: 'biome:mountain',       group: 'Biomes & Locations', label: 'Mountain / Highland' },
    { key: 'biome:alpine',         group: 'Biomes & Locations', label: 'Alpine Summit' },
    { key: 'biome:desert',         group: 'Biomes & Locations', label: 'Desert' },
    { key: 'biome:cave',           group: 'Biomes & Locations', label: 'Cave / Quarry' },
    { key: 'biome:tundra',         group: 'Biomes & Locations', label: 'Tundra / Snowfield' }
  ];

  function createDefaultMusicAssignments() {
    const map = {};
    MUSIC_SLOTS.forEach(function (s) {
      map[s.key] = { track: s.defaultTrack || 'route101', customUrl: '' };
    });
    return map;
  }

  function parseTrackPlaylist(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
    }
    return String(raw)
      .split(/[\n,;]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  let musicAssignments = createDefaultMusicAssignments();
  try {
    const rawM = localStorage.getItem(MUSIC_MAP_KEY);
    if (rawM) {
      const parsedM = JSON.parse(rawM);
      if (parsedM && typeof parsedM === 'object') {
        Object.keys(musicAssignments).forEach(function (k) {
          if (parsedM[k] && typeof parsedM[k] === 'object') {
            musicAssignments[k] = {
              track: parsedM[k].track || 'route101',
              customUrl: typeof parsedM[k].customUrl === 'string' ? parsedM[k].customUrl : ''
            };
          }
        });
      }
    }
  } catch (e) { /* ignore */ }

  function saveMusicAssignments() {
    try { localStorage.setItem(MUSIC_MAP_KEY, JSON.stringify(musicAssignments)); } catch (e) { /* ignore */ }
  }

  function getMusicAssignments() {
    return JSON.parse(JSON.stringify(musicAssignments));
  }

  function setMusicAssignment(slotKey, trackId, customUrl) {
    if (!musicAssignments[slotKey]) return;
    musicAssignments[slotKey] = {
      track: trackId || 'route101',
      customUrl: typeof customUrl === 'string' ? customUrl.trim() : (musicAssignments[slotKey].customUrl || '')
    };
    saveMusicAssignments();
    applyResolvedMusicFromContext();
  }

  function resetMusicAssignments() {
    musicAssignments = createDefaultMusicAssignments();
    saveMusicAssignments();
    applyResolvedMusicFromContext();
  }

  // --- Notes & Built-In GBA Sequencer Track Definitions ---
  const N = {
    _: 0,
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94,
    C4: 261.63, Cs4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Gs4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
    C5: 523.25, Cs5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00
  };

  const SEQUENCES = {
    route101: {
      stepMs: 225,
      lead: [
        N.D5, N.B4, N.G4, N.A4, N.B4, N.D5, N.E5, N.D5,
        N.C5, N.A4, N.Fs4, N.A4, N.D5, N._,  N.B4, N.A4,
        N.G4, N.A4, N.B4, N.D5, N.G5, N.Fs5, N.E5, N.D5,
        N.E5, N.D5, N.C5, N.B4, N.A4, N._,  N.B4, N.C5,
        N.D5, N.G5, N.Fs5, N.D5, N.E5, N.C5, N.A4, N.C5,
        N.B4, N.D5, N.G5, N.E5, N.D5, N._,  N.B4, N.G4,
        N.A4, N.B4, N.C5, N.D5, N.E5, N.Fs5, N.G5, N.E5,
        N.D5, N.B4, N.A4, N.Fs4, N.G4, N._,  N._,  N._
      ],
      harm: [
        N.B4, N._, N.D4, N._, N.G4, N._, N.B4, N._,
        N.A4, N._, N.D4, N._, N.Fs4, N._, N.Fs4, N._,
        N.D4, N._, N.G4, N._, N.B4, N._, N.G4, N._,
        N.G4, N._, N.E4, N._, N.Fs4, N._, N._, N._,
        N.B4, N._, N.D5, N._, N.G4, N._, N.E4, N._,
        N.G4, N._, N.B4, N._, N.A4, N._, N.G4, N._,
        N.E4, N._, N.G4, N._, N.B4, N._, N.C5, N._,
        N.B4, N._, N.Fs4, N._, N.D4, N._, N._, N._
      ],
      bass: [
        N.G3, N._, N.D4, N._, N.G3, N._, N.B3, N._,
        N.D4, N._, N.A3, N._, N.D4, N._, N.C4, N._,
        N.B3, N._, N.G3, N._, N.E4, N._, N.B3, N._,
        N.C4, N._, N.G3, N._, N.D4, N._, N.A3, N._,
        N.G3, N._, N.B3, N._, N.C4, N._, N.A3, N._,
        N.G3, N._, N.E4, N._, N.D4, N._, N.B3, N._,
        N.C4, N._, N.A3, N._, N.G3, N._, N.C4, N._,
        N.D4, N._, N.A3, N._, N.G3, N._, N.D4, N._
      ]
    },
    biking: {
      stepMs: 155,
      lead: [
        N.C5, N.E5, N.G5, N.E5, N.F5, N.D5, N.B4, N.D5,
        N.C5, N.G4, N.A4, N.B4, N.C5, N.D5, N.E5, N._,
        N.A5, N.G5, N.F5, N.E5, N.D5, N.E5, N.F5, N.D5,
        N.E5, N.C5, N.D5, N.B4, N.C5, N._,  N.G4, N._
      ],
      harm: [
        N.G4, N._, N.C5, N._, N.B4, N._, N.G4, N._,
        N.G4, N._, N.F4, N._, N.G4, N._, N.C5, N._,
        N.C5, N._, N.A4, N._, N.G4, N._, N.B4, N._,
        N.G4, N._, N.G4, N._, N.E4, N._, N._,  N._
      ],
      bass: [
        N.C3, N.G3, N.C4, N.G3, N.G3, N.D4, N.G3, N.D4,
        N.A3, N.E4, N.F3, N.C4, N.C3, N.G3, N.C4, N.G3,
        N.F3, N.C4, N.D3, N.A3, N.G3, N.D4, N.G3, N.B3,
        N.C3, N.G3, N.G3, N.D4, N.C3, N._,  N.G3, N._
      ]
    },
    surfing: {
      stepMs: 280,
      lead: [
        N.E5, N._, N.G5, N.Fs5, N.E5, N.D5, N.B4, N._,
        N.C5, N._, N.E5, N.D5, N.C5, N.B4, N.A4, N._,
        N.B4, N.D5, N.G5, N._, N.Fs5, N.E5, N.D5, N._,
        N.E5, N.D5, N.B4, N.A4, N.G4, N._,  N._,  N._
      ],
      harm: [
        N.B4, N._, N.B4, N._, N.G4, N._, N.G4, N._,
        N.G4, N._, N.G4, N._, N.E4, N._, N.E4, N._,
        N.G4, N._, N.B4, N._, N.A4, N._, N.Fs4, N._,
        N.G4, N._, N.Fs4, N._, N.D4, N._, N._,  N._
      ],
      bass: [
        N.E3, N.B3, N.E4, N._, N.G3, N.D4, N.G3, N._,
        N.C3, N.G3, N.C4, N._, N.A3, N.E4, N.A3, N._,
        N.G3, N.D4, N.B3, N._, N.D3, N.A3, N.D4, N._,
        N.C3, N.G3, N.D3, N.A3, N.G3, N._,  N._,  N._
      ]
    },
    pokecenter: {
      stepMs: 240,
      lead: [
        N.D5, N.A4, N.D5, N.A5, N.G5, N.Fs5, N.E5, N.Cs5,
        N.E5, N.A4, N.E5, N.G5, N.Fs5, N.E5, N.D5, N._,
        N.Fs5, N.D5, N.Fs5, N.A5, N.G5, N.E5, N.Cs5, N.E5,
        N.D5, N.Fs5, N.E5, N.Cs5, N.D5, N._,  N._,  N._
      ],
      harm: [
        N.Fs4, N._, N.A4, N._, N.B4, N._, N.A4, N._,
        N.G4, N._, N.Cs5, N._, N.A4, N._, N.Fs4, N._,
        N.A4, N._, N.D5, N._, N.B4, N._, N.G4, N._,
        N.Fs4, N._, N.G4, N._, N.Fs4, N._, N._, N._
      ],
      bass: [
        N.D3, N.A3, N.D4, N._, N.G3, N.D4, N.A3, N._,
        N.A3, N.E4, N.A3, N._, N.D3, N.A3, N.D4, N._,
        N.D3, N.A3, N.Fs4, N._, N.G3, N.D4, N.A3, N._,
        N.D3, N.A3, N.A3, N.E4, N.D3, N._,  N._,  N._
      ]
    },
    wild_tension: {
      stepMs: 140,
      lead: [
        N.E5, N.Eb5, N.E5, N.G5, N.Fs5, N.E5, N.D5, N.B4,
        N.C5, N.B4, N.C5, N.E5, N.D5, N.C5, N.B4, N._,
        N.E5, N.G5, N.A5, N.G5, N.Fs5, N.E5, N.D5, N.Fs5,
        N.E5, N.B4, N.D5, N.E5, N.E5, N._,  N._,  N._
      ],
      harm: [
        N.B4, N._, N.B4, N._, N.A4, N._, N.G4, N._,
        N.G4, N._, N.G4, N._, N.Fs4, N._, N.Fs4, N._,
        N.B4, N._, N.C5, N._, N.A4, N._, N.A4, N._,
        N.G4, N._, N.Fs4, N._, N.G4, N._, N._, N._
      ],
      bass: [
        N.E3, N.E3, N.B3, N.E3, N.D3, N.D3, N.A3, N.D3,
        N.C3, N.C3, N.G3, N.C3, N.B3, N.B3, N.Fs4, N.B3,
        N.E3, N.E3, N.C4, N.A3, N.D3, N.D3, N.B3, N.A3,
        N.E3, N.G3, N.B3, N.D4, N.E3, N._,  N._,  N._
      ]
    },
    night_calm: {
      stepMs: 320,
      lead: [
        N.A4, N._, N.C5, N.E5, N.D5, N._, N.B4, N._,
        N.G4, N._, N.B4, N.D5, N.C5, N._, N.A4, N._,
        N.F4, N.A4, N.C5, N.E5, N.D5, N.C5, N.B4, N._,
        N.E5, N.D5, N.C5, N.B4, N.A4, N._,  N._,  N._
      ],
      harm: [
        N.E4, N._, N._, N._, N.G4, N._, N._, N._,
        N.D4, N._, N._, N._, N.E4, N._, N._, N._,
        N.C4, N._, N._, N._, N.G4, N._, N._, N._,
        N.E4, N._, N.G4, N._, N.E4, N._, N._, N._
      ],
      bass: [
        N.A3, N._, N.E4, N._, N.G3, N._, N.D4, N._,
        N.F3, N._, N.C4, N._, N.E3, N._, N.B3, N._,
        N.F3, N._, N.C4, N._, N.G3, N._, N.D4, N._,
        N.E3, N._, N.G3, N._, N.A3, N._, N._,  N._
      ]
    },
    cave_echo: {
      stepMs: 300,
      lead: [
        N.D4, N._, N.F4, N._, N.A4, N.Bb4, N.A4, N._,
        N.G4, N._, N.E4, N._, N.F4, N._,  N.D4, N._,
        N.A4, N._, N.C5, N._, N.Bb4, N.A4, N.G4, N._,
        N.F4, N.E4, N.D4, N._, N.Cs4, N._, N._,  N._
      ],
      harm: [
        N.A3, N._, N._, N._, N.D4, N._, N._, N._,
        N.Bb3, N._, N._, N._, N.A3, N._, N._, N._,
        N.D4, N._, N._, N._, N.G4, N._, N._, N._,
        N.A3, N._, N._, N._, N.A3, N._, N._, N._
      ],
      bass: [
        N.D3, N._, N._, N.A3, N.D3, N._, N._, N._,
        N.G3, N._, N._, N.D4, N.A3, N._, N._, N._,
        N.Bb3, N._, N._, N.F3, N.G3, N._, N._, N._,
        N.A3, N._, N.E3, N._, N.D3, N._, N._, N._
      ]
    }
  };

  const cryBufferCache = new Map();
  const cryFetchInFlight = new Map();

  function getContext() {
    if (settings.muted) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        musicGainNode = ctx.createGain();
        musicGainNode.gain.value = settings.muted ? 0 : (settings.musicVol * 0.24);
        musicGainNode.connect(ctx.destination);
      } catch (e) { return null; }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ignore */ }
    }
    if (ctx && ctx.state === 'running') preloadCommonOfficialSfx();
    return ctx;
  }

  function clearPlaylistRotationTimer() {
    if (playlistRotateTimerId) {
      clearTimeout(playlistRotateTimerId);
      playlistRotateTimerId = null;
    }
  }

  function fadeOutAndStopAudio(aud, fadeMs) {
    if (!aud) return;
    const ms = typeof fadeMs === 'number' ? fadeMs : 480;
    const startVol = typeof aud.volume === 'number' ? aud.volume : 0;
    if (ms <= 20 || startVol <= 0.005) {
      try { aud.pause(); aud.currentTime = 0; } catch (e) { /* ignore */ }
      return;
    }
    const startTs = Date.now();
    const tid = setInterval(function () {
      const frac = Math.min(1, (Date.now() - startTs) / ms);
      try { aud.volume = Math.max(0, startVol * (1 - frac)); } catch (e) { /* ignore */ }
      if (frac >= 1) {
        clearInterval(tid);
        try { aud.pause(); } catch (e) { /* ignore */ }
      }
    }, 25);
  }

  function stopCustomAudio(withFade) {
    clearPlaylistRotationTimer();
    if (activeCrossfadeTimerId) {
      clearInterval(activeCrossfadeTimerId);
      activeCrossfadeTimerId = null;
    }
    if (activeCustomAudio) {
      const oldAud = activeCustomAudio;
      activeCustomAudio = null;
      activeCustomUrl = '';
      if (withFade) fadeOutAndStopAudio(oldAud, 460);
      else { try { oldAud.pause(); } catch (e) { /* ignore */ } }
    }
    activePlaylistKey = '';
    activePlaylistTracks = [];
    activePlaylistIdx = 0;
  }

  function startCustomTrackWithCrossfade(url, isMultiTrack, onAdvance) {
    const prevAud = activeCustomAudio;
    const targetVol = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
    if (activeCrossfadeTimerId) {
      clearInterval(activeCrossfadeTimerId);
      activeCrossfadeTimerId = null;
    }
    clearPlaylistRotationTimer();

    try {
      const aud = new Audio(url);
      aud.loop = !isMultiTrack;
      aud.volume = 0;
      activeCustomAudio = aud;
      activeCustomUrl = url;

      if (isMultiTrack && typeof onAdvance === 'function') {
        aud.addEventListener('ended', function () {
          if (activeCustomAudio === aud) onAdvance();
        });
        const rotMs = Math.max(20000, (settings.playlistRotateSec || 150) * 1000);
        playlistRotateTimerId = setTimeout(function () {
          if (activeCustomAudio === aud) onAdvance();
        }, rotMs);
      }

      const canPlayNow = !settings.muted && settings.musicVol > 0.01 && !(typeof document !== 'undefined' && document.hidden);
      if (canPlayNow) {
        aud.play().catch(function () { /* wait for user gesture */ });
      }

      // Smooth 500ms dual-channel crossfade between outgoing track and incoming track!
      const fadeMs = 500;
      const startTs = Date.now();
      const prevStartVol = prevAud ? (prevAud.volume || 0) : 0;
      activeCrossfadeTimerId = setInterval(function () {
        const frac = Math.min(1, (Date.now() - startTs) / fadeMs);
        const liveTarget = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
        try {
          if (activeCustomAudio === aud) aud.volume = Math.max(0, Math.min(1, liveTarget * frac));
          if (prevAud) prevAud.volume = Math.max(0, prevStartVol * (1 - frac));
        } catch (e) { /* ignore */ }
        if (frac >= 1) {
          clearInterval(activeCrossfadeTimerId);
          activeCrossfadeTimerId = null;
          if (prevAud && prevAud !== aud) {
            try { prevAud.pause(); } catch (e) { /* ignore */ }
          }
        }
      }, 25);
    } catch (e) {
      if (prevAud) fadeOutAndStopAudio(prevAud, 300);
    }
  }

  function resolveDesiredMusic(context) {
    const c = context || lastMusicContext || {};
    // Priority 1: Active Situation / Action (Oak Intro > Encounter > Mart > Nurse Joy > Fossil Maniac > Surfing > Biking)
    if (c.action) {
      const aKey = 'action:' + c.action;
      if (musicAssignments[aKey]) {
        return { slotKey: aKey, entry: musicAssignments[aKey] };
      }
    }
    // Priority 2: Location / Biome (clean, zero weather-override music!)
    const bKey = 'biome:' + (c.biome === 'city' ? 'urban' : (c.biome || 'park'));
    if (musicAssignments[bKey]) {
      return { slotKey: bKey, entry: musicAssignments[bKey] };
    }
    return { slotKey: 'biome:park', entry: { track: 'route101', customUrl: '' } };
  }

  function advanceActivePlaylist() {
    if (!activePlaylistTracks || activePlaylistTracks.length <= 1) return;
    activePlaylistIdx = (activePlaylistIdx + 1) % activePlaylistTracks.length;
    const nextUrl = activePlaylistTracks[activePlaylistIdx];
    startCustomTrackWithCrossfade(nextUrl, true, advanceActivePlaylist);
  }

  function applyResolvedMusicFromContext() {
    const resolved = resolveDesiredMusic(lastMusicContext);
    const desired = resolved.entry || { track: 'route101', customUrl: '' };
    const playlist = parseTrackPlaylist(desired.customUrl);

    if (playlist.length > 0) {
      // Fade out built-in synth smoothly before/during custom .ogg/.mp3 crossfade
      if (musicGainNode && ctx) {
        try { musicGainNode.gain.setTargetAtTime(0, ctx.currentTime, 0.14); } catch (e) { /* ignore */ }
      }
      stopMusicLoop();
      const plKey = resolved.slotKey + '::' + playlist.join('|');
      if (plKey !== activePlaylistKey || !activeCustomAudio) {
        activePlaylistKey = plKey;
        activePlaylistTracks = playlist.slice();
        activePlaylistIdx = 0;
        startCustomTrackWithCrossfade(activePlaylistTracks[0], activePlaylistTracks.length > 1, advanceActivePlaylist);
      } else if (activeCustomAudio && !activeCrossfadeTimerId) {
        activeCustomAudio.volume = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
      }
      activeTrackId = 'custom';
      return;
    }

    // No custom .ogg/.mp3 assigned -> crossfade cleanly out of any custom track into built-in synth or silence!
    stopCustomAudio(true);
    const nextTrack = desired.track || 'route101';
    if (nextTrack !== activeTrackId) {
      activeTrackId = nextTrack;
      musicStepIdx = 0;
      if (musicGainNode && ctx) {
        try {
          musicGainNode.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        } catch (e) { /* ignore */ }
      }
      stopMusicLoop();
      if (activeTrackId !== 'silent' && !settings.muted && settings.musicVol > 0.01 && ctx && ctx.state === 'running') {
        if (musicGainNode && ctx) {
          try {
            musicGainNode.gain.setValueAtTime(0.001, ctx.currentTime);
            musicGainNode.gain.setTargetAtTime(settings.musicVol * 0.24, ctx.currentTime + 0.02, 0.18);
          } catch (e) { /* ignore */ }
        }
        startMusicLoop();
      }
    }
  }

  function setMusicContext(context) {
    lastMusicContext = context || lastMusicContext;
    applyResolvedMusicFromContext();
  }

  function syncMusicGain() {
    if (activeCustomAudio) {
      activeCustomAudio.volume = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
      if (settings.muted || settings.musicVol <= 0.01) {
        try { activeCustomAudio.pause(); } catch (e) { /* ignore */ }
      } else {
        activeCustomAudio.play().catch(function () { /* ignore */ });
      }
      return;
    }
    if (!musicGainNode || !ctx) return;
    const target = settings.muted ? 0 : (settings.musicVol * 0.24);
    try {
      musicGainNode.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    } catch (e) {
      musicGainNode.gain.value = target;
    }
    if (!settings.muted && settings.musicVol > 0.01 && activeTrackId !== 'silent' && !musicTimerId && ctx.state === 'running') {
      startMusicLoop();
    } else if ((settings.muted || settings.musicVol <= 0.01 || activeTrackId === 'silent') && musicTimerId) {
      stopMusicLoop();
    }
  }

  function unlock() {
    if (settings.muted) return;
    const ac = getContext();
    if (activeCustomAudio && settings.musicVol > 0.01) {
      activeCustomAudio.play().catch(function () { /* ignore */ });
      return;
    }
    if (ac && settings.musicVol > 0.01 && activeTrackId !== 'silent' && !musicTimerId) {
      startMusicLoop();
    }
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    global.addEventListener(ev, unlock, { passive: true, once: false });
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopMusicLoop();
        if (activeCustomAudio) { try { activeCustomAudio.pause(); } catch (e) { /* ignore */ } }
      } else if (!settings.muted && settings.musicVol > 0.01) {
        if (activeCustomAudio) {
          activeCustomAudio.play().catch(function () { /* ignore */ });
        } else if (ctx && ctx.state === 'running' && activeTrackId !== 'silent') {
          startMusicLoop();
        }
      }
    });
  }

  function getSettings() { return Object.assign({}, settings); }
  function isMuted() { return settings.muted; }

  function setMuted(v) {
    settings.muted = !!v;
    saveSettings();
    syncMusicGain();
    return settings.muted;
  }

  function toggleMute() {
    const next = setMuted(!settings.muted);
    if (!next) unlock();
    return next;
  }

  function setVolume(channel, val) {
    const v = Math.max(0, Math.min(1, Number(val) || 0));
    if (channel === 'sfx') settings.sfxVol = v;
    else if (channel === 'cry') settings.cryVol = v;
    else if (channel === 'music') {
      settings.musicVol = v;
      if (v > 0 && !settings.muted) getContext();
      syncMusicGain();
    }
    saveSettings();
  }

  function scheduleMusicNote(ac, freq, type, dur, vol) {
    if (!freq || !musicGainNode) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(musicGainNode);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function startMusicLoop() {
    if (musicTimerId || activeTrackId === 'silent' || activeTrackId === 'custom') return;
    const seq = SEQUENCES[activeTrackId] || SEQUENCES.route101;
    const stepMs = seq.stepMs || 225;
    musicTimerId = setInterval(function () {
      if (settings.muted || settings.musicVol <= 0.01 || activeTrackId === 'silent' || (typeof document !== 'undefined' && document.hidden)) return;
      const ac = getContext();
      if (!ac || ac.state !== 'running') return;
      const curSeq = SEQUENCES[activeTrackId] || SEQUENCES.route101;
      const i = musicStepIdx % curSeq.lead.length;
      musicStepIdx = (musicStepIdx + 1) % curSeq.lead.length;
      const durSec = Math.max(0.11, (curSeq.stepMs || 225) / 1000 * 0.85);
      scheduleMusicNote(ac, curSeq.lead[i], 'square', durSec, 0.24);
      scheduleMusicNote(ac, curSeq.harm[i], 'triangle', durSec * 1.05, 0.20);
      scheduleMusicNote(ac, curSeq.bass[i], 'triangle', durSec * 1.15, 0.30);
    }, stepMs);
  }

  function stopMusicLoop() {
    if (musicTimerId) {
      clearInterval(musicTimerId);
      musicTimerId = null;
    }
  }

  // --- Low-level GBA Chip Synth Helpers (Scaled by sfxVol!) ---
  function playTone(opts) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const ac = getContext();
    if (!ac) return;
    const now = ac.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.12;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(opts.freq || 440, now);
    if (opts.freqEnd != null) {
      if (opts.exp) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
      else osc.frequency.linearRampToValueAtTime(opts.freqEnd, now + dur);
    }
    const vol = Math.min(0.42, (opts.vol != null ? opts.vol : 0.12) * settings.sfxVol);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.015, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(opts) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const ac = getContext();
    if (!ac) return;
    const now = ac.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.14;
    const sampleCount = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1);
    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1400, now);
    if (opts.freqEnd != null) filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqEnd), now + dur);
    filter.Q.value = opts.q || 1.2;

    const gain = ac.createGain();
    const vol = Math.min(0.42, (opts.vol != null ? opts.vol : 0.14) * settings.sfxVol);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  async function loadCryBuffer(speciesId) {
    const id = Number(speciesId);
    if (!id || id < 1) return null;
    if (cryBufferCache.has(id)) {
      const cached = cryBufferCache.get(id);
      return cached === 'failed' ? null : cached;
    }
    if (cryFetchInFlight.has(id)) return cryFetchInFlight.get(id);

    const p = (async function () {
      const ac = getContext();
      if (!ac) return null;
      const urls = [CRY_LEGACY_BASE + id + '.ogg', CRY_LATEST_BASE + id + '.ogg'];
      for (let i = 0; i < urls.length; i++) {
        try {
          const resp = await fetch(urls[i], { mode: 'cors' });
          if (!resp.ok) continue;
          const arr = await resp.arrayBuffer();
          const buf = await ac.decodeAudioData(arr.slice(0));
          cryBufferCache.set(id, buf);
          return buf;
        } catch (e) { /* try next */ }
      }
      cryBufferCache.set(id, 'failed');
      return null;
    })().finally(function () {
      cryFetchInFlight.delete(id);
    });

    cryFetchInFlight.set(id, p);
    return p;
  }

  function playHtmlAudioCryFallback(speciesId, pitch, volume) {
    try {
      const audio = new Audio(CRY_LEGACY_BASE + Number(speciesId) + '.ogg');
      audio.volume = Math.max(0.03, Math.min(0.85, volume));
      if ('preservesPitch' in audio) audio.preservesPitch = false;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = false;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false;
      audio.playbackRate = pitch;
      audio.play().catch(function () { /* autoplay blocked */ });
    } catch (e) { /* ignore */ }
  }

  function playCry(speciesId, opts) {
    if (settings.muted || settings.cryVol <= 0.005 || !speciesId) return;
    const o = opts || {};
    const delayMs = Math.max(0, o.delayMs || 0);
    const spread = o.pitchSpread != null ? o.pitchSpread : 0.065;
    const basePitch = o.pitch != null ? o.pitch : (1.0 + (Math.random() * 2 - 1) * spread);
    const pitch = Math.max(0.82, Math.min(1.22, basePitch));
    const rawVol = o.volume != null ? o.volume : 0.42;
    const volume = Math.max(0.02, Math.min(0.85, rawVol * settings.cryVol));

    const trigger = function () {
      if (settings.muted || settings.cryVol <= 0.005) return;
      const ac = getContext();
      if (!ac || ac.state !== 'running') {
        playHtmlAudioCryFallback(speciesId, pitch, volume);
        return;
      }
      loadCryBuffer(speciesId).then(function (buf) {
        if (settings.muted || settings.cryVol <= 0.005) return;
        if (!buf) {
          playHtmlAudioCryFallback(speciesId, pitch, volume);
          return;
        }
        try {
          const src = ac.createBufferSource();
          const gain = ac.createGain();
          src.buffer = buf;
          src.playbackRate.value = pitch;
          gain.gain.value = volume;
          src.connect(gain);
          gain.connect(ac.destination);
          src.start();
        } catch (e) { /* ignore */ }
      });
    };

    if (delayMs > 0) setTimeout(trigger, delayMs);
    else trigger();
  }

  async function loadSfxBuffer(key) {
    const url = OFFICIAL_SFX_URLS[key];
    if (!url) return null;
    if (sfxBufferCache.has(key)) {
      const cached = sfxBufferCache.get(key);
      return cached === 'failed' ? null : cached;
    }
    if (sfxFetchInFlight.has(key)) return sfxFetchInFlight.get(key);
    const p = (async function () {
      const ac = getContext();
      if (!ac) return null;
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const arr = await resp.arrayBuffer();
        const buf = await ac.decodeAudioData(arr.slice(0));
        sfxBufferCache.set(key, buf);
        return buf;
      } catch (e) {
        sfxBufferCache.set(key, 'failed');
        return null;
      }
    })().finally(function () {
      sfxFetchInFlight.delete(key);
    });
    sfxFetchInFlight.set(key, p);
    return p;
  }

  function preloadCommonOfficialSfx() {
    if (sfxPreloaded) return;
    sfxPreloaded = true;
    ['heal', 'cut', 'rock_smash', 'headbutt', 'dig', 'flash', 'ball_throw', 'ball_hit', 'ball_bounce', 'ball_shake', 'ball_catch', 'ball_breakout', 'wild_escape', 'item_pickup', 'spawn_rustle', 'sparkle'].forEach(function (k) {
      loadSfxBuffer(k);
    });
  }

  function playOfficialSfx(key, opts, fallbackFn) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const o = opts || {};
    const url = OFFICIAL_SFX_URLS[key];
    if (!url) {
      if (typeof fallbackFn === 'function') fallbackFn();
      return;
    }
    const delayMs = Math.max(0, o.delayMs || 0);
    const vol = Math.max(0.02, Math.min(0.95, (o.volume != null ? o.volume : 0.55) * settings.sfxVol));
    const pitch = o.pitch != null ? o.pitch : 1.0;

    const trigger = function () {
      if (settings.muted || settings.sfxVol <= 0.005) return;
      const ac = getContext();
      if (ac && ac.state === 'running') {
        preloadCommonOfficialSfx();
        const cached = sfxBufferCache.get(key);
        if (cached && cached !== 'failed') {
          try {
            const src = ac.createBufferSource();
            const gain = ac.createGain();
            src.buffer = cached;
            src.playbackRate.value = pitch;
            gain.gain.value = vol;
            src.connect(gain);
            gain.connect(ac.destination);
            src.start();
            return;
          } catch (e) { /* fall through */ }
        }
        loadSfxBuffer(key).then(function (buf) {
          if (settings.muted || settings.sfxVol <= 0.005) return;
          if (buf) {
            try {
              const src = ac.createBufferSource();
              const gain = ac.createGain();
              src.buffer = buf;
              src.playbackRate.value = pitch;
              gain.gain.value = vol;
              src.connect(gain);
              gain.connect(ac.destination);
              src.start();
              return;
            } catch (e) { /* fall through */ }
          }
          if (typeof fallbackFn === 'function') fallbackFn();
        });
        return;
      }
      // HTMLAudio fallback if AudioContext isn't running yet
      try {
        const audio = new Audio(url);
        audio.volume = vol;
        if ('preservesPitch' in audio) audio.preservesPitch = false;
        audio.playbackRate = pitch;
        audio.play().catch(function () {
          if (typeof fallbackFn === 'function') fallbackFn();
        });
      } catch (e) {
        if (typeof fallbackFn === 'function') fallbackFn();
      }
    };

    if (delayMs > 0) setTimeout(trigger, delayMs);
    else trigger();
  }

  function playSpawnChime(opts) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const o = opts || {};
    const delayMs = Math.max(0, o.delayMs || 0);
    const pMult = 0.90 + Math.random() * 0.20;
    const volScale = o.volume != null ? o.volume : 1.0;
    playOfficialSfx('spawn_rustle', { delayMs: delayMs, volume: 0.26 * volScale, pitch: pMult }, function () {
      const delaySec = delayMs / 1000;
      playNoise({ filterType: 'bandpass', freq: 1850 * pMult, freqEnd: 950, delay: delaySec, dur: 0.085, vol: 0.07 * volScale });
      playTone({ type: 'triangle', freq: 523.25 * pMult, freqEnd: 698.46 * pMult, exp: true, delay: delaySec + 0.02, dur: 0.08, vol: 0.085 * volScale });
    });
  }

  function playHerdSpawnChimes(count, baseVol) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const n = Math.min(Math.max(1, count || 1), 5);
    let cursor = 30;
    for (let i = 0; i < n; i++) {
      const gap = i === 0 ? 0 : (115 + Math.floor(Math.random() * 210));
      cursor += gap;
      playSpawnChime({ delayMs: cursor, volume: (baseVol != null ? baseVol : 0.78) * (0.75 + Math.random() * 0.25) });
    }
  }

  function playTeleport() {
    playOfficialSfx('teleport', { volume: 0.55 }, function () {
      [320, 540, 820, 1240, 1780].forEach(function (f, i) {
        playTone({ type: 'sine', freq: f, freqEnd: f * 1.45, exp: true, delay: i * 0.055, dur: 0.11, vol: 0.11 });
      });
    });
  }

  function playWildEscape() {
    playOfficialSfx('wild_escape', { volume: 0.60 }, function () {
      playNoise({ filterType: 'bandpass', freq: 650, freqEnd: 2400, dur: 0.24, vol: 0.14 });
      playTone({ type: 'triangle', freq: 440, freqEnd: 170, exp: true, dur: 0.22, vol: 0.11 });
    });
  }

  function playHealJingle() {
    playOfficialSfx('heal', { volume: 0.65 }, function () {
      const notes = [
        { f: 493.88, d: 0.00, len: 0.16 },
        { f: 493.88, d: 0.21, len: 0.16 },
        { f: 493.88, d: 0.42, len: 0.16 },
        { f: 415.30, d: 0.63, len: 0.18 },
        { f: 659.25, d: 0.85, len: 0.46 }
      ];
      notes.forEach(function (n) {
        playTone({ type: 'square', freq: n.f, delay: n.d, dur: n.len, vol: 0.11 });
        playTone({ type: 'triangle', freq: n.f * 0.5, delay: n.d, dur: n.len * 1.05, vol: 0.10 });
      });
    });
  }

  function playBallThrow() {
    playOfficialSfx('ball_throw', { volume: 0.58 }, function () {
      playTone({ type: 'triangle', freq: 260, freqEnd: 780, exp: true, dur: 0.16, vol: 0.11 });
    });
  }

  function playBallHit() {
    playOfficialSfx('ball_hit', { volume: 0.60 }, function () {
      playTone({ type: 'square', freq: 520, freqEnd: 210, exp: true, dur: 0.09, vol: 0.12 });
    });
  }

  function playBallBounceOff() {
    playOfficialSfx('ball_bounce', { volume: 0.60 }, function () {
      playTone({ type: 'square', freq: 340, freqEnd: 150, exp: true, dur: 0.12, vol: 0.13 });
    });
  }

  function playBallShake() {
    playOfficialSfx('ball_shake', { volume: 0.60 }, function () {
      playTone({ type: 'triangle', freq: 290, freqEnd: 410, exp: true, delay: 0.0, dur: 0.09, vol: 0.13 });
    });
  }

  function playCatchSuccess() {
    playOfficialSfx('ball_lock', { volume: 0.55 });
    playOfficialSfx('ball_catch', { delayMs: 140, volume: 0.65 }, function () {
      const fanfare = [
        { f: 523.25, d: 0.14, len: 0.11 },
        { f: 659.25, d: 0.26, len: 0.11 },
        { f: 783.99, d: 0.38, len: 0.11 },
        { f: 1046.50, d: 0.52, len: 0.42 }
      ];
      fanfare.forEach(function (n) {
        playTone({ type: 'square', freq: n.f, delay: n.d, dur: n.len, vol: 0.11 });
      });
    });
  }

  function playBallBreakout() {
    playOfficialSfx('ball_breakout', { volume: 0.62 }, function () {
      playNoise({ filterType: 'highpass', freq: 1100, freqEnd: 320, dur: 0.18, vol: 0.13 });
    });
  }

  function playCurveSparkle() {
    playOfficialSfx('sparkle', { volume: 0.32, pitch: 1.05 + Math.random() * 0.12 }, function () {
      playTone({ type: 'sine', freq: 1174.66, freqEnd: 1568, exp: true, dur: 0.09, vol: 0.06 });
    });
  }

  function playFieldMove(moveId) {
    if (moveId === 'poke_flute') {
      if (OFFICIAL_SFX_URLS.poke_flute) playOfficialSfx('poke_flute', {volume:0.65});
      return;
    }
    if (moveId === 'cut') {
      playOfficialSfx('cut', { volume: 0.65 }, function () {
        playNoise({ filterType: 'highpass', freq: 3400, freqEnd: 700, dur: 0.16, vol: 0.18 });
      });
    } else if (moveId === 'rock_smash') {
      playOfficialSfx('rock_smash', { volume: 0.68 }, function () {
        playTone({ type: 'square', freq: 170, freqEnd: 52, exp: true, dur: 0.20, vol: 0.18 });
      });
    } else if (moveId === 'headbutt') {
      playOfficialSfx('headbutt', { volume: 0.65 }, function () {
        playTone({ type: 'triangle', freq: 165, freqEnd: 62, exp: true, dur: 0.16, vol: 0.20 });
      });
    } else if (moveId === 'dig') {
      playOfficialSfx('dig', { volume: 0.65 }, function () {
        [0, 0.11, 0.22].forEach(function (d) {
          playNoise({ filterType: 'bandpass', freq: 720, freqEnd: 280, delay: d, dur: 0.09, vol: 0.16 });
        });
      });
    } else if (moveId === 'flash') {
      playOfficialSfx('flash', { volume: 0.65 }, function () {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach(function (f, i) {
          playTone({ type: 'sine', freq: f, delay: i * 0.04, dur: 0.34, vol: 0.09 });
        });
      });
    } else if (moveId === 'sweet_scent') {
      playOfficialSfx('sweet_scent', { volume: 0.60 }, function () {
        [440, 554.37, 659.25, 880, 1108.73].forEach(function (f, i) {
          playTone({ type: 'sine', freq: f, delay: i * 0.08, dur: 0.28, vol: 0.09 });
        });
      });
    } else if (moveId === 'fish_cast') {
      playTone({ type: 'sine', freq: 420, freqEnd: 180, exp: true, dur: 0.11, vol: 0.11 });
      playNoise({ filterType: 'bandpass', freq: 1200, freqEnd: 500, delay: 0.07, dur: 0.12, vol: 0.09 });
    } else if (moveId === 'fish_bite') {
      playOfficialSfx('sparkle', { volume: 0.60, pitch: 1.15 }, function () {
        playTone({ type: 'square', freq: 880, delay: 0.0, dur: 0.07, vol: 0.14 });
        playTone({ type: 'square', freq: 1318.5, delay: 0.075, dur: 0.12, vol: 0.14 });
      });
    } else if (moveId === 'fish_miss') {
      playTone({ type: 'triangle', freq: 360, freqEnd: 170, exp: true, dur: 0.22, vol: 0.11 });
    } else if (moveId === 'berry_pick' || moveId === 'item_pickup') {
      playOfficialSfx('item_pickup', { volume: 0.55 }, function () {
        playTone({ type: 'square', freq: 587.33, delay: 0.0, dur: 0.08, vol: 0.10 });
        playTone({ type: 'square', freq: 880.0, delay: 0.085, dur: 0.15, vol: 0.10 });
      });
    }
  }

  function playEvoTick(isEvolvedFrame) {
    playTone({ type: 'triangle', freq: isEvolvedFrame ? 659.25 : 493.88, dur: 0.08, vol: 0.10 });
  }

  function playEvoFanfare() {
    playOfficialSfx('evo_fanfare', { volume: 0.65 }, function () {
      const notes = [
        { f: 523.25, d: 0.00, len: 0.12 },
        { f: 587.33, d: 0.13, len: 0.12 },
        { f: 659.25, d: 0.26, len: 0.12 },
        { f: 783.99, d: 0.39, len: 0.18 },
        { f: 659.25, d: 0.59, len: 0.12 },
        { f: 1046.50, d: 0.73, len: 0.55 }
      ];
      notes.forEach(function (n) {
        playTone({ type: 'square', freq: n.f, delay: n.d, dur: n.len, vol: 0.11 });
      });
    });
  }

  function playFossilRevive() {
    playOfficialSfx('fossil_revive', { volume: 0.62 }, function () {
      [220, 277.18, 329.63, 440, 554.37, 659.25, 880].forEach(function (f, i) {
        playTone({ type: 'triangle', freq: f, delay: i * 0.09, dur: 0.22, vol: 0.10 });
      });
    });
  }

  function setPlaylistRotateSec(sec) {
    settings.playlistRotateSec = Math.max(20, Math.min(600, Math.round(Number(sec) || 150)));
    saveSettings();
    return settings.playlistRotateSec;
  }

  PokeEco.SoundFx = {
    MUSIC_TRACK_OPTIONS: MUSIC_TRACK_OPTIONS,
    MUSIC_SLOTS: MUSIC_SLOTS,
    parseTrackPlaylist: parseTrackPlaylist,
    setPlaylistRotateSec: setPlaylistRotateSec,
    unlock: unlock,
    getSettings: getSettings,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,
    setVolume: setVolume,
    getMusicAssignments: getMusicAssignments,
    setMusicAssignment: setMusicAssignment,
    resetMusicAssignments: resetMusicAssignments,
    setMusicContext: setMusicContext,
    playCry: playCry,
    playSpawnChime: playSpawnChime,
    playHerdSpawnChimes: playHerdSpawnChimes,
    playTeleport: playTeleport,
    playWildEscape: playWildEscape,
    playHealJingle: playHealJingle,
    playBallThrow: playBallThrow,
    playBallHit: playBallHit,
    playBallBounceOff: playBallBounceOff,
    playBallShake: playBallShake,
    playCatchSuccess: playCatchSuccess,
    playBallBreakout: playBallBreakout,
    playCurveSparkle: playCurveSparkle,
    playFieldMove: playFieldMove,
    playEvoTick: playEvoTick,
    playEvoFanfare: playEvoFanfare,
    playFossilRevive: playFossilRevive
  };
})(window);
