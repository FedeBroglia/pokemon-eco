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

  let ctx = null;
  let musicGainNode = null;
  let musicTimerId = null;
  let musicStepIdx = 0;
  let activeTrackId = 'route101';
  let activeCustomAudio = null;
  let activeCustomUrl = '';
  let lastMusicContext = { biome: 'park', action: '', tags: [] };

  let settings = {
    muted: false,
    sfxVol: 0.75,
    cryVol: 0.75,
    musicVol: 0.35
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

  // Organized customizable slots: Actions (highest priority), Tags/Conditions, and Biomes
  const MUSIC_SLOTS = [
    // Actions
    { key: 'action:nurse_joy',     group: 'Actions & States', label: 'Nurse Joy Interaction' },
    { key: 'action:fossil_maniac', group: 'Actions & States', label: 'Fossil Maniac Interaction' },
    { key: 'action:encounter',     group: 'Actions & States', label: 'Wild Catch Encounter' },
    { key: 'action:surfing',       group: 'Actions & States', label: 'Surfing (Over Water)' },
    { key: 'action:biking',        group: 'Actions & States', label: 'Biking / Transit' },
    // Tags & Conditions
    { key: 'tag:bridge',           group: 'Special Tags & Conditions', label: 'On a Bridge' },
    { key: 'tag:full_moon',        group: 'Special Tags & Conditions', label: 'Full Moon Night' },
    { key: 'tag:rain',             group: 'Special Tags & Conditions', label: 'Rain / Storm' },
    { key: 'tag:snow',             group: 'Special Tags & Conditions', label: 'Snow' },
    { key: 'tag:night',            group: 'Special Tags & Conditions', label: 'Nighttime' },
    // Biomes
    { key: 'biome:park',           group: 'Biomes', label: 'Park' },
    { key: 'biome:forest',         group: 'Biomes', label: 'Forest' },
    { key: 'biome:rainforest',     group: 'Biomes', label: 'Rainforest' },
    { key: 'biome:grassland',      group: 'Biomes', label: 'Grassland / Meadow' },
    { key: 'biome:farmland',       group: 'Biomes', label: 'Farmland' },
    { key: 'biome:urban',          group: 'Biomes', label: 'Urban / City' },
    { key: 'biome:beach',          group: 'Biomes', label: 'Beach / Coast' },
    { key: 'biome:saltwater',      group: 'Biomes', label: 'Saltwater / Ocean' },
    { key: 'biome:freshwater',     group: 'Biomes', label: 'Freshwater / Lake' },
    { key: 'biome:wetland',        group: 'Biomes', label: 'Wetland / Marsh' },
    { key: 'biome:mountain',       group: 'Biomes', label: 'Mountain / Highland' },
    { key: 'biome:alpine',         group: 'Biomes', label: 'Alpine Summit' },
    { key: 'biome:desert',         group: 'Biomes', label: 'Desert' },
    { key: 'biome:cave',           group: 'Biomes', label: 'Cave / Quarry' },
    { key: 'biome:tundra',         group: 'Biomes', label: 'Tundra / Snowfield' }
  ];

  function createDefaultMusicAssignments() {
    const map = {};
    MUSIC_SLOTS.forEach(function (s) {
      map[s.key] = { track: 'route101', customUrl: '' };
    });
    return map;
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
    return ctx;
  }

  function stopCustomAudio() {
    if (activeCustomAudio) {
      try { activeCustomAudio.pause(); } catch (e) { /* ignore */ }
      activeCustomAudio = null;
      activeCustomUrl = '';
    }
  }

  function resolveDesiredMusic(context) {
    const c = context || lastMusicContext || {};
    // Priority 1: Active Action (Nurse Joy > Fossil Maniac > Encounter > Surfing > Biking)
    if (c.action) {
      const aKey = 'action:' + c.action;
      if (musicAssignments[aKey]) return musicAssignments[aKey];
    }
    // Priority 2: Special Tags / Conditions
    const tags = Array.isArray(c.tags) ? c.tags : [];
    for (let i = 0; i < tags.length; i++) {
      const tKey = 'tag:' + tags[i];
      if (musicAssignments[tKey]) {
        const entry = musicAssignments[tKey];
        if (entry.customUrl || entry.track !== 'route101') return entry;
      }
    }
    // Priority 3: Biome
    const bKey = 'biome:' + (c.biome === 'city' ? 'urban' : (c.biome || 'park'));
    if (musicAssignments[bKey]) return musicAssignments[bKey];
    return { track: 'route101', customUrl: '' };
  }

  function applyResolvedMusicFromContext() {
    const desired = resolveDesiredMusic(lastMusicContext);
    if (desired.customUrl) {
      stopMusicLoop();
      if (activeCustomUrl !== desired.customUrl || !activeCustomAudio) {
        stopCustomAudio();
        try {
          const aud = new Audio(desired.customUrl);
          aud.loop = true;
          aud.volume = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
          activeCustomAudio = aud;
          activeCustomUrl = desired.customUrl;
          if (!settings.muted && settings.musicVol > 0.01 && !(typeof document !== 'undefined' && document.hidden)) {
            aud.play().catch(function () { /* wait for gesture */ });
          }
        } catch (e) { /* ignore */ }
      } else if (activeCustomAudio) {
        activeCustomAudio.volume = settings.muted ? 0 : Math.min(1, settings.musicVol * 0.75);
      }
      activeTrackId = 'custom';
      return;
    }

    stopCustomAudio();
    const nextTrack = desired.track || 'route101';
    if (nextTrack !== activeTrackId) {
      activeTrackId = nextTrack;
      musicStepIdx = 0;
      stopMusicLoop();
      if (activeTrackId !== 'silent' && !settings.muted && settings.musicVol > 0.01 && ctx && ctx.state === 'running') {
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

  function playSpawnChime(opts) {
    if (settings.muted || settings.sfxVol <= 0.005) return;
    const o = opts || {};
    const delaySec = Math.max(0, (o.delayMs || 0) / 1000);
    const pMult = 0.92 + Math.random() * 0.16;
    const volScale = o.volume != null ? o.volume : 1.0;
    playNoise({ filterType: 'bandpass', freq: 1850 * pMult, freqEnd: 950, delay: delaySec, dur: 0.085, vol: 0.07 * volScale });
    playTone({ type: 'triangle', freq: 523.25 * pMult, freqEnd: 698.46 * pMult, exp: true, delay: delaySec + 0.02, dur: 0.08, vol: 0.085 * volScale });
    playTone({ type: 'sine', freq: 783.99 * pMult, delay: delaySec + 0.085, dur: 0.11, vol: 0.075 * volScale });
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
    [320, 540, 820, 1240, 1780].forEach(function (f, i) {
      playTone({ type: 'sine', freq: f, freqEnd: f * 1.45, exp: true, delay: i * 0.055, dur: 0.11, vol: 0.11 });
      playTone({ type: 'triangle', freq: f * 0.5, freqEnd: f * 0.8, exp: true, delay: i * 0.055, dur: 0.09, vol: 0.06 });
    });
  }

  function playWildEscape() {
    playNoise({ filterType: 'bandpass', freq: 650, freqEnd: 2400, dur: 0.24, vol: 0.14 });
    playTone({ type: 'triangle', freq: 440, freqEnd: 170, exp: true, dur: 0.22, vol: 0.11 });
  }

  function playHealJingle() {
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
  }

  function playBallThrow() {
    playTone({ type: 'triangle', freq: 260, freqEnd: 780, exp: true, dur: 0.16, vol: 0.11 });
    playNoise({ filterType: 'bandpass', freq: 900, freqEnd: 2400, dur: 0.14, vol: 0.08 });
  }

  function playBallHit() {
    playTone({ type: 'square', freq: 520, freqEnd: 210, exp: true, dur: 0.09, vol: 0.12 });
    playTone({ type: 'triangle', freq: 587.33, freqEnd: 1174.66, exp: true, delay: 0.09, dur: 0.22, vol: 0.11 });
    playTone({ type: 'square', freq: 880, freqEnd: 1318.5, exp: true, delay: 0.16, dur: 0.16, vol: 0.07 });
  }

  function playBallBounceOff() {
    playTone({ type: 'square', freq: 340, freqEnd: 150, exp: true, dur: 0.12, vol: 0.13 });
  }

  function playBallShake() {
    playTone({ type: 'triangle', freq: 290, freqEnd: 410, exp: true, delay: 0.0, dur: 0.09, vol: 0.13 });
    playTone({ type: 'square', freq: 210, freqEnd: 165, exp: true, delay: 0.09, dur: 0.09, vol: 0.08 });
    playNoise({ filterType: 'bandpass', freq: 650, freqEnd: 380, delay: 0.02, dur: 0.08, vol: 0.05 });
  }

  function playCatchSuccess() {
    playTone({ type: 'square', freq: 1046.5, freqEnd: 1568, delay: 0.0, dur: 0.07, vol: 0.12 });
    const fanfare = [
      { f: 523.25, d: 0.14, len: 0.11 },
      { f: 659.25, d: 0.26, len: 0.11 },
      { f: 783.99, d: 0.38, len: 0.11 },
      { f: 1046.50, d: 0.52, len: 0.42 }
    ];
    fanfare.forEach(function (n) {
      playTone({ type: 'square', freq: n.f, delay: n.d, dur: n.len, vol: 0.11 });
      playTone({ type: 'triangle', freq: n.f * 0.5, delay: n.d, dur: n.len, vol: 0.09 });
    });
  }

  function playBallBreakout() {
    playNoise({ filterType: 'highpass', freq: 1100, freqEnd: 320, dur: 0.18, vol: 0.13 });
    playTone({ type: 'sawtooth', freq: 620, freqEnd: 190, exp: true, dur: 0.20, vol: 0.11 });
  }

  function playFieldMove(moveId) {
    if (moveId === 'cut') {
      playNoise({ filterType: 'highpass', freq: 3400, freqEnd: 700, dur: 0.16, vol: 0.18 });
      playTone({ type: 'sawtooth', freq: 1600, freqEnd: 320, exp: true, dur: 0.15, vol: 0.12 });
      playTone({ type: 'square', freq: 1200, freqEnd: 260, exp: true, delay: 0.07, dur: 0.12, vol: 0.08 });
    } else if (moveId === 'rock_smash') {
      playTone({ type: 'square', freq: 170, freqEnd: 52, exp: true, dur: 0.20, vol: 0.18 });
      playNoise({ filterType: 'lowpass', freq: 1200, freqEnd: 220, dur: 0.28, vol: 0.22 });
      playNoise({ filterType: 'bandpass', freq: 2100, freqEnd: 600, delay: 0.10, dur: 0.18, vol: 0.12 });
    } else if (moveId === 'headbutt') {
      playTone({ type: 'triangle', freq: 165, freqEnd: 62, exp: true, dur: 0.16, vol: 0.20 });
      playNoise({ filterType: 'bandpass', freq: 1500, freqEnd: 700, delay: 0.11, dur: 0.22, vol: 0.12 });
    } else if (moveId === 'dig') {
      [0, 0.11, 0.22].forEach(function (d) {
        playNoise({ filterType: 'bandpass', freq: 720, freqEnd: 280, delay: d, dur: 0.09, vol: 0.16 });
        playTone({ type: 'triangle', freq: 210, freqEnd: 95, exp: true, delay: d, dur: 0.08, vol: 0.10 });
      });
    } else if (moveId === 'flash') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach(function (f, i) {
        playTone({ type: 'sine', freq: f, delay: i * 0.04, dur: 0.34, vol: 0.09 });
        playTone({ type: 'triangle', freq: f * 1.5, delay: i * 0.04, dur: 0.26, vol: 0.05 });
      });
    } else if (moveId === 'sweet_scent') {
      [440, 554.37, 659.25, 880, 1108.73].forEach(function (f, i) {
        playTone({ type: 'sine', freq: f, delay: i * 0.08, dur: 0.28, vol: 0.09 });
      });
    } else if (moveId === 'fish_cast') {
      playTone({ type: 'sine', freq: 420, freqEnd: 180, exp: true, dur: 0.11, vol: 0.11 });
      playNoise({ filterType: 'bandpass', freq: 1200, freqEnd: 500, delay: 0.07, dur: 0.12, vol: 0.09 });
    } else if (moveId === 'fish_bite') {
      playTone({ type: 'square', freq: 880, delay: 0.0, dur: 0.07, vol: 0.14 });
      playTone({ type: 'square', freq: 1318.5, delay: 0.075, dur: 0.12, vol: 0.14 });
    } else if (moveId === 'fish_miss') {
      playTone({ type: 'triangle', freq: 360, freqEnd: 170, exp: true, dur: 0.22, vol: 0.11 });
    } else if (moveId === 'berry_pick' || moveId === 'item_pickup') {
      playTone({ type: 'square', freq: 587.33, delay: 0.0, dur: 0.08, vol: 0.10 });
      playTone({ type: 'square', freq: 880.0, delay: 0.085, dur: 0.15, vol: 0.10 });
    }
  }

  function playEvoTick(isEvolvedFrame) {
    playTone({ type: 'triangle', freq: isEvolvedFrame ? 659.25 : 493.88, dur: 0.08, vol: 0.10 });
  }

  function playEvoFanfare() {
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
      playTone({ type: 'triangle', freq: n.f * 0.5, delay: n.d, dur: n.len, vol: 0.10 });
    });
  }

  function playFossilRevive() {
    [220, 277.18, 329.63, 440, 554.37, 659.25, 880].forEach(function (f, i) {
      playTone({ type: 'triangle', freq: f, delay: i * 0.09, dur: 0.22, vol: 0.10 });
    });
  }

  PokeEco.SoundFx = {
    MUSIC_TRACK_OPTIONS: MUSIC_TRACK_OPTIONS,
    MUSIC_SLOTS: MUSIC_SLOTS,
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
    playFieldMove: playFieldMove,
    playEvoTick: playEvoTick,
    playEvoFanfare: playEvoFanfare,
    playFossilRevive: playFossilRevive
  };
})(window);
