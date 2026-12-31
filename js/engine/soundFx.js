/* ==========================================================================
 * Pokémon Eco — Audio Mixer, Customizable Area/Action GBA Music, Cries & SFX
 * Official Gen 1 cries from https://github.com/PokeAPI/cries
 * Local playlists use a shared Web Audio context with separate music gain.
 * ========================================================================== */
(function (global) {
  'use strict';
  const {setTimeout,clearTimeout}=window.PokeEco?.clock || window;

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const MIXER_KEY = 'pokeeco_audio_mixer_v2';
  const MUSIC_MAP_KEY = 'pokeeco_music_assignments_v1';
  const CRY_LEGACY_BASE = 'assets/cries/legacy/';
  const CRY_LATEST_BASE = 'assets/cries/latest/';
  const OFFICIAL_SFX_BASE = 'https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/main/audio/';
  const OFFICIAL_SFX_URLS = {
    berry_pick: 'assets/field/berry-pick.mp3',
    message:null, medicine:null, revive:null, menu:null, hit:null, strong:null, weak:null, status:null, miss:null, release:null,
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
    if (path && (Object.hasOwn(OFFICIAL_SFX_URLS,key)||path.startsWith('assets/audio/effects/'))) OFFICIAL_SFX_URLS[key] = path;
  }
  const cryBufferCache = new Map();
  const cryFetchInFlight = new Map();
  const sfxBufferCache = new Map();
  const sfxFetchInFlight = new Map();
  let sfxPreloaded = false;

  let ctx = null;
  let idleMuted = false;
  let bgmGain, masterGain, player, ducked = false;
  const fallbackSounds = new Map();
  function routeAudio(audio,volume) {
    const remove=()=>fallbackSounds.delete(audio);
    fallbackSounds.set(audio,volume);
    audio.onended=audio.onerror=remove;
    audio.volume=settings.masterVol*volume;
    setTimeout(remove,20000);
  }
  let lastMusicContext = [];

  let settings = {
    masterVol: 1,
    muted: false,
    sfxVol: 0.75,
    cryVol: 0.75,
    musicVol: .30,
    showSongPopup: false
  };

  try {
    const raw = localStorage.getItem(MIXER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
      if(Number.isFinite(parsed.masterVol)) settings.masterVol=Math.max(0,Math.min(1,parsed.masterVol));
        settings.muted = !!parsed.muted;
        if (typeof parsed.sfxVol === 'number') settings.sfxVol = Math.max(0, Math.min(1, parsed.sfxVol));
        if (typeof parsed.cryVol === 'number') settings.cryVol = Math.max(0, Math.min(1, parsed.cryVol));
        if (typeof parsed.musicVol === 'number') settings.musicVol = Math.max(0, Math.min(1, parsed.musicVol));
        settings.showSongPopup = parsed.showSongPopup === true;
      }
    }
  } catch (e) { /* ignore */ }

  function saveSettings() {
    try { localStorage.setItem(MIXER_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }

  const MUSIC_TRACK_OPTIONS = [
    { id: 'playlist', label: 'Playlist' },
    { id: 'silent', label: 'Silent' }
  ];
  const MUSIC_SLOTS = Object.entries(PokeEco.musicMap).map(([id, entry]) => {
    const field = entry.category === 'environment';
    return { key: (field ? 'biome:' : 'action:') + id, id, label: entry.label,
      group: field ? 'Biomes & Locations' : 'Situations & Actions' };
  });

  function createDefaultMusicAssignments() {
    const map = {};
    MUSIC_SLOTS.forEach(function (s) {
      map[s.key] = { track: 'playlist', customUrl: '' };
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
              track: parsedM[k].track === 'silent' ? 'silent' : 'playlist',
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
      track: trackId || 'playlist',
      customUrl: typeof customUrl === 'string' ? customUrl.trim() : (musicAssignments[slotKey].customUrl || '')
    };
    saveMusicAssignments();
    playlists.delete(slotKey.split(':')[1]);
    syncMusicGain();
  }

  function resetMusicAssignments() {
    musicAssignments = createDefaultMusicAssignments();
    saveMusicAssignments();
    playlists.clear();
    syncMusicGain();
  }

  function getContext() {
    if (PokeEco.clock?.paused || settings.muted || idleMuted) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        masterGain=ctx.createGain();
        masterGain.gain.value=settings.masterVol;
        masterGain.connect(ctx.destination);
        bgmGain = ctx.createGain();
        bgmGain.gain.value = settings.musicVol * .75;
        bgmGain.connect(masterGain);
        player = PokeEco.createMusicPlayer(ctx, bgmGain, detail =>
          global.dispatchEvent(new CustomEvent('musicchange', { detail })));
        ctx.addEventListener('statechange', syncMusicGain);
      } catch (e) { return null; }
    }
    if (ctx && !document.hidden && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ignore */ }
    }
    if (ctx && ctx.state === 'running') preloadCommonOfficialSfx();
    return ctx;
  }

  const playlists = new Map();
  const defeat = { key:'defeat', category:'situation', tracks:[], quiet:true };
  function resolveScene({ key, token }) {
    if (key === 'defeat') return defeat;
    if (!playlists.has(key)) {
      const entry = PokeEco.musicMap[key];
      const slot = (entry.category === 'environment' ? 'biome:' : 'action:') + key;
      const choice = musicAssignments[slot];
      const custom = parseTrackPlaylist(choice.customUrl);
      const tracks = choice.track === 'silent' ? [] : custom.length ? custom.map(url => {
        let title = url.split('/').pop();
        try { title = decodeURIComponent(title); } catch {}
        return { url, title: title.replace(/^(?:[A-Z]+ Disc \d+ - )?\d+ - /, '').replace(/\.\w+$/, '').replaceAll('_', ' ') };
      }) : entry.tracks.map(t => ({ ...t, url: t.url || PokeEco.Bgm.path(t.file) }));
      playlists.set(key, { ...entry, key, tracks });
    }
    return { ...playlists.get(key), token };
  }

  function setMusicContext(scenes) {
    if (scenes.length === lastMusicContext.length &&
        scenes.every((scene,i) => scene.key === lastMusicContext[i].key && scene.token === lastMusicContext[i].token)) return;
    lastMusicContext = scenes;
    syncMusicGain();
  }

  function syncMusicGain() {
    if(PokeEco.clock?.paused)return;
    if(masterGain) masterGain.gain.setTargetAtTime((settings.muted || idleMuted)?0:settings.masterVol,ctx.currentTime,.015);
    for(const [audio,v] of fallbackSounds) audio.volume=(settings.muted||idleMuted)?0:v*settings.masterVol;
    if (!player) return;
    const enabled = !idleMuted && !settings.muted && settings.musicVol > 0 && !document.hidden;
    bgmGain.gain.setTargetAtTime(enabled ? settings.musicVol * (ducked || healing ? .15 : .75) : 0, ctx.currentTime, .025);
    player.setScenes(lastMusicContext.map(resolveScene), enabled && ctx.state === 'running');
    if (document.hidden && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (enabled && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function unlock() {
    if (!settings.muted && !document.hidden && (!ctx || ctx.state !== 'running')) {
      getContext();
      syncMusicGain();
    }
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => global.addEventListener(ev, unlock, { passive: true }));
  document.addEventListener('visibilitychange', syncMusicGain);
  PokeEco.Bgm.library().catch(() => {});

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
    if (channel==='master') {settings.masterVol=v;syncMusicGain();}
    else if (channel==='sfx') settings.sfxVol=v;
    else if (channel === 'cry') settings.cryVol = v;
    else if (channel === 'music') {
      settings.musicVol = v;
      if (v > 0 && !settings.muted) getContext();
      syncMusicGain();
    }
    saveSettings();
  }

  function playTone(opts) {
    if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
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
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(opts) {
    if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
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
    gain.connect(masterGain);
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
    routeAudio(audio,volume);
      if ('preservesPitch' in audio) audio.preservesPitch = false;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = false;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false;
      audio.playbackRate = pitch;
      audio.play().catch(function () { /* autoplay blocked */ });
    } catch (e) { /* ignore */ }
  }

  function playCry(speciesId, opts) {
    if (idleMuted || settings.muted || settings.cryVol <= 0.005 || !speciesId) return;
    const o = opts || {};
    const delayMs = Math.max(0, o.delayMs || 0);
    const spread = o.pitchSpread != null ? o.pitchSpread : 0.065;
    const basePitch = o.pitch != null ? o.pitch : (1.0 + (Math.random() * 2 - 1) * spread);
    const pitch = Math.max(0.82, Math.min(1.22, basePitch));
    const rawVol = o.volume != null ? o.volume : 0.42;
    const volume = Math.max(0.02, Math.min(0.85, rawVol * settings.cryVol));

    const trigger = function () {
      if (idleMuted || settings.muted || settings.cryVol <= 0.005) return;
      const ac = getContext();
      if (!ac || ac.state !== 'running') {
        playHtmlAudioCryFallback(speciesId, pitch, volume);
        return;
      }
      loadCryBuffer(speciesId).then(function (buf) {
        if (idleMuted || settings.muted || settings.cryVol <= 0.005) return;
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
          gain.connect(masterGain);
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
    ['menu','hit','strong','weak','heal', 'cut', 'rock_smash', 'headbutt', 'dig', 'flash', 'ball_throw', 'ball_hit', 'ball_bounce', 'ball_shake', 'ball_lock', 'medicine', 'revive', 'ball_catch', 'ball_breakout', 'wild_escape', 'item_pickup', 'spawn_rustle', 'sparkle'].forEach(function (k) {
      loadSfxBuffer(k);
    });
  }

  function playOfficialSfx(key, opts, fallbackFn) {
    if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
    const o = opts || {};
    const url = OFFICIAL_SFX_URLS[key];
    if (!url) {
      if (typeof fallbackFn === 'function') fallbackFn();
      return;
    }
    const delayMs = Math.max(0, o.delayMs || 0);
    const vol = Math.max(0.02, Math.min(0.95, (o.volume != null ? o.volume : 0.55) * settings.sfxVol));
    const pitch = o.pitch != null ? o.pitch : 1.0;

    // A battle cue can have a fixed slot. Fade long clips and discard a
    // late decode rather than starting it over the following move.
    const deadline=o.maxMs?performance.now()+o.maxMs:Infinity;
    function playBuffer(ac,buf){
      const seconds=(deadline-performance.now())/1000;
      if(seconds<.04)return;
      const src=ac.createBufferSource(),gain=ac.createGain();
      src.buffer=buf;src.playbackRate.value=pitch;
      gain.gain.value=vol;
      src.connect(gain);gain.connect(masterGain);
      if(seconds<buf.duration/pitch){
        gain.gain.setValueAtTime(vol,ac.currentTime+Math.max(0,seconds-.08));
        gain.gain.linearRampToValueAtTime(0,ac.currentTime+seconds);
      }
      src.start();
      if(seconds<buf.duration/pitch)src.stop(ac.currentTime+seconds);
      if(key==='heal')softenForHealing(buf.duration);
    }
    const trigger = function () {
      if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
      const ac = getContext();
      if (ac && ac.state === 'running') {
        preloadCommonOfficialSfx();
        const cached = sfxBufferCache.get(key);
        if (cached && cached !== 'failed') {
          try {
            playBuffer(ac,cached);
            return;
          } catch (e) { /* fall through */ }
        }
        loadSfxBuffer(key).then(function (buf) {
          if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
          if (buf) {
            try {
              playBuffer(ac,buf);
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
        routeAudio(audio,vol);
        if ('preservesPitch' in audio) audio.preservesPitch = false;
        audio.playbackRate = pitch;
        if(o.maxMs)setTimeout(()=>audio.pause(),Math.max(0,deadline-performance.now()));
        audio.play().then(()=>{ if(key==='heal') softenForHealing(audio.duration || 2); }).catch(function () {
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
    if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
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
    if (idleMuted || settings.muted || settings.sfxVol <= 0.005) return;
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

  let healing=false, healTimer;
  function softenForHealing(duration) {
    healing=true;
    syncMusicGain();
    clearTimeout(healTimer);
    healTimer=setTimeout(()=>{ healing=false; syncMusicGain(); },duration*1000);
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
    playOfficialSfx('ball_catch', { volume: .54 });
    playOfficialSfx('ball_hit', { volume: 0.60, delayMs: 310 }, function () {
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
    playOfficialSfx('ball_lock', { volume: .58 }, function () {
      playTone({type:'square',freq:830,dur:.08,vol:.1});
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

  // Start decoding before the item prompt. Normally the audio clock ends
  // playback. A watchdog also handles devices that lose the audio context.
  function prepareFlute(){
    if(!settings.muted&&!idleMuted&&settings.masterVol>0&&settings.sfxVol>.005)
      return loadSfxBuffer('poke_flute');
  }
  async function playFlute(){
    let limit;
    try{
      const buffer=await Promise.race([prepareFlute(),new Promise(resolve=>{limit=setTimeout(resolve,2500);})]);
      const ac=buffer&&getContext();
      if(!ac||ac.state!=='running'||settings.muted||idleMuted||settings.sfxVol<=.005||!settings.masterVol)return false;
      const source=ac.createBufferSource(),gain=ac.createGain();
      source.buffer=buffer;
      gain.gain.value=.65*settings.sfxVol;
      source.connect(gain);
      gain.connect(masterGain);
      // The local recording ends with about one second of silence. Leave a
      // short tail on the last note, even if a different recording is used.
      let end=0;
      for(let ch=0;ch<buffer.numberOfChannels;ch++){
        const samples=buffer.getChannelData(ch);
        let i=samples.length-1;
        while(i>end&&Math.abs(samples[i])<.0003)i--;
        end=Math.max(end,i);
      }
      const duration=Math.min(buffer.duration,end/buffer.sampleRate+.08);
      return await new Promise(resolve=>{
        const done=()=>{
          clearTimeout(limit);source.onended=null;
          source.disconnect();gain.disconnect();resolve(true);
        };
        source.onended=done;
        clearTimeout(limit);
        limit=setTimeout(done,Math.ceil(duration*1000)+2500);
        source.start(0,0,duration);
      });
    }catch{return false;}
    finally{clearTimeout(limit);}
  }

  function playFieldMove(moveId) {
    if (moveId === 'fish_land') return playOfficialSfx('fish_land',{volume:.24,pitch:1.25});
    if (moveId === 'fish_splash') return playOfficialSfx('fish_splash',{volume:.46,pitch:1.16});
    if (moveId === 'fish_reward') return playOfficialSfx('item_pickup',{volume:.42,delayMs:260});
    if (moveId === 'devon_scope') return playOfficialSfx('devon_scope',{volume:.42});
    if (moveId === 'nest_rustle') return playOfficialSfx('spawn_rustle',{volume:.44});
    if (moveId === 'berry_pick') return playOfficialSfx('berry_pick',{volume:.55});
    if (moveId === 'poke_flute') return playFlute();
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
      playOfficialSfx('fish_cast',{volume:.38});
    } else if (moveId === 'fish_bite') {
      playOfficialSfx('fish_bite', { volume: 0.52, pitch: 1.15 }, function () {
        playTone({ type: 'square', freq: 880, delay: 0.0, dur: 0.07, vol: 0.14 });
        playTone({ type: 'square', freq: 1318.5, delay: 0.075, dur: 0.12, vol: 0.14 });
      });
    } else if (moveId === 'fish_miss') {
      playOfficialSfx('miss',{volume:.32,pitch:.85});
    } else if (moveId === 'item_pickup') {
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

  let resumeContext=false;
  const pausedSounds=new Set();
  function pauseGameAudio(paused){
    if(paused){
      resumeContext=ctx?.state==='running';
      if(resumeContext)ctx.suspend().catch(()=>{});
      for(const audio of fallbackSounds.keys())if(!audio.paused){
        pausedSounds.add(audio);audio.pause();
      }
    }else{
      if(resumeContext && !document.hidden)ctx.resume().catch(()=>{});
      for(const audio of pausedSounds)audio.play().catch(()=>{});
      pausedSounds.clear();
    }
  }
  PokeEco.SoundFx = {
    pauseGameAudio,prepareFlute,
    MUSIC_TRACK_OPTIONS: MUSIC_TRACK_OPTIONS,
    MUSIC_SLOTS: MUSIC_SLOTS,
    parseTrackPlaylist: parseTrackPlaylist,
    untilLoop: () => player?.untilLoop() ?? 0,
    setIdleMuted(value) { idleMuted = value; syncMusicGain(); },
    prepareMusic(key) { if (player && PokeEco.musicMap[key]) player.prepare(resolveScene({key})); },
    playMusicCue(key, duration) { player?.cue(resolveScene({key}), duration); },
    nextTrack: () => player?.nextTrack(),
    previousTrack: () => player?.previousTrack(),
    toggleMusicPause: () => player?.togglePause(),
    setSongPopup(value) { settings.showSongPopup = value; saveSettings(); },
    duckMusic(value) { ducked = value; syncMusicGain(); },
    unlock: unlock,
    getSettings: getSettings,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,
    primeEffect(key) {
      if(!idleMuted&&!settings.muted&&settings.sfxVol>.005&&ctx?.state==='running'&&!sfxBufferCache.has(key)&&!sfxFetchInFlight.has(key))loadSfxBuffer(key);
    },
    playEffect(key,volume=.45,maxMs) { playOfficialSfx(key,{volume,maxMs}); },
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
