// Scene state retains positions, never decoded buffers. Short cues can pause each other.
(function (P) {
  'use strict';
  // Sample continuously but never commit a stale boundary crossing.
  P.travelMusic = function () {
    let playing, pending, since, deadline, lockedUntil = 0, last;
    return (key, now, loopIn = Infinity) => {
      if (!playing) return playing = key;
      if (last && now-last>4000) pending = null;
      last = now;
      if (pending !== key) {
        if (deadline != null) lockedUntil = Math.max(lockedUntil,since + 45000);
        pending = key;
        since = now;
        deadline = null;
      }
      if (playing === key || now < lockedUntil) return playing;
      const wait = key === 'surfing' ? 20000 : playing === 'surfing' ? 15000 : 30000;
      if (deadline == null && now-since < wait) return playing;
      if (deadline == null) {
        deadline = now + Math.min(45000,loopIn);
        // Keep sampling through the wait. Any change cancels the queued switch.
        since = now;
      }
      if (now>=deadline) { playing=key; deadline=null; }
      return playing;
    };
  };
  P.createMusicPlayer = function (context, output, onChange, options = {}) {
    const audio = options.audio || P.Bgm;
    const clock = options.clock || P.clock || window;
    const now = options.now || P.clock?.performance.now || Date.now;
    const random = options.random || Math.random;
    const cache = new Map(), cursors = new Map(), remainingSongs = new WeakMap();
    let stack = [], cues = [], voice, playing, pending, timer, deadline, enabled = false;
    let failed;
    const immediate = new Set(['oak_intro','evolution','bug_intro','fish_intro','nurse_joy','fossil_maniac','chef','caretaker','oak_field','gym_workout','wild_win','trainer_win']);
    const warming = new Map();
    function rememberAudio(url,data) {
      cache.delete(url);
      cache.set(url,data);
      if (cache.size>4) cache.delete(cache.keys().next().value);
      return data;
    }
    function prepare(scene) {
      if (!enabled || paused || !scene.tracks.length) return;
      // Reserve a third slot for the immediate challenge if background cues are still loading.
      if (warming.size >= (scene.key==='trainer_battle'?3:2)) return;
      const url=scene.tracks[(cursors.get(scene.key)||0)%scene.tracks.length].url;
      if (cache.has(url)||warming.has(url)||url===song(pending?.frame)?.url) return;
      const request=audio.load(context,url).then(data=>rememberAudio(url,data))
        .catch(()=>null).finally(()=>warming.delete(url));
      warming.set(url,request);
    }
    const top = () => cues.at(-1) || stack.at(-1);
    const song = frame => frame?.tracks[frame.index];
    const rotating = frame => frame?.category === 'environment' && frame.tracks.length > 1;
    const canSkip = frame => frame?.tracks.length > 1 && !frame.perEncounter && !frame.cue;
    const hold = () => 300000 + Math.floor(random() * 180000);
    let paused = false;
    const allowed = () => enabled && !paused && !!song(top());

    // A biome keeps its unused songs across visits for this play session.
    function draw(tracks, avoid) {
      let pool = remainingSongs.get(tracks);
      if (!pool?.size) {
        pool = new Set(tracks.keys());
        remainingSongs.set(tracks, pool);
      }
      const choices = [...pool].filter(i => i !== avoid);
      return choices[Math.floor(random() * choices.length)] ?? (avoid + 1) % tracks.length;
    }
    function remember(frame) {
      if (rotating(frame)) remainingSongs.get(frame.tracks)?.delete(frame.index);
    }
    function report(announce = false) {
      const frame = top(), track = song(frame);
      onChange({ track, category: frame?.category, key: frame?.key, reason: frame?.reason,
        number: (frame?.index || 0) + 1, total: frame?.tracks.length || 0,
        paused, playing: !!voice && playing === frame, canSkip: allowed() && canSkip(frame),
        quiet: !!frame?.quiet, unavailable: !!failed && failed === frame, announce });
    }
    function pauseTimer() {
      if (timer != null) {
        playing.remaining = Math.max(0, deadline - now());
        clock.clearTimeout(timer);
        timer = null;
      }
    }
    function schedule() {
      if (timer != null || !(rotating(playing) || playing.cue)) return;
      deadline = now() + playing.remaining;
      timer = clock.setTimeout(() => {
        timer = null;
        if (playing.cue) return endCue(playing);
        return skip(0);
      }, playing.remaining);
    }
    function stop(fade) {
      pauseTimer();
      if (voice) playing.offset = voice.stop(fade);
      voice = playing = null;
    }
    function cancel() {
      pending?.abort();
      pending = null;
    }
    function endCue(frame, natural = false) {
      if (top() !== frame) return;
      cues.pop();
      if (natural) { pauseTimer(); playing = voice = null; }
      else stop(frame.oneShot ? 0 : .45);
      return update();
    }
    async function update() {
      const frame = top();
      if (!allowed()) {
        cancel();
        stop(frame?.quiet && enabled ? .65 : 0);
        report();
        return;
      }
      const track = song(frame);
      if (pending?.frame === frame || failed === frame) return;
      cancel();
      if (voice && song(playing).url === track.url && !frame.cue && !playing.cue) {
        if (frame !== playing) {
          pauseTimer();
          frame.heard = true;
          playing = frame;
          remember(frame);
          report();
        }
        schedule();
        return;
      }
      pauseTimer();
      const job = pending = new AbortController();
      job.frame = frame;
      report();
      try {
        const preloaded = cache.get(track.url) || (warming.has(track.url) && await warming.get(track.url));
        if (job !== pending) return;
        const data = preloaded || await audio.load(context, track.url, job.signal);
        if (job !== pending || !allowed()) return;
        rememberAudio(track.url,data);
        const fade = voice || frame.heard ? .85 : .18;
        const attack = frame.perEncounter || frame.oneShot || immediate.has(frame.key) ? 0 : fade;
        // The opening beat of a battle is always at full gain. Only the outgoing song fades.
        stop(frame.perEncounter ? .08 : frame.oneShot ? .14 : fade);
        voice = audio.play(context, output, frame.oneShot ? {buffer:data.buffer} : data,
          frame.offset, attack, frame.oneShot ? () => endCue(frame,true) : undefined);
        playing = frame;
        const announce = !frame.heard && frame.category === 'environment';
        if (frame.heard) frame.reason = 'Resumed';
        frame.heard = true;
        remember(frame);
        schedule();
        report(announce);
      } catch (error) {
        if (job !== pending) return;
        console.warn('Cannot play track', track.title, error);
        if (frame.cue) {
          cues.pop();
          return update();
        }
        stop(.15);
        failed = frame;
        report();
      } finally {
        if (pending === job) pending = null;
      }
    }
    function skip(step) {
      const frame = top();
      if (!allowed() || !canSkip(frame)) return;
      const index = step ? (frame.index + step + frame.tracks.length) % frame.tracks.length : draw(frame.tracks, frame.index);
      stack[stack.length - 1] = { ...frame, index, reason: step ? 'Manual selection' : 'Automatic rotation',
        offset: 0, remaining: hold(), heard: false };
      return update();
    }
    function setScenes(scenes, active) {
      const before = top();
      const next = scenes.map(scene => {
        const old = stack.find(f => f.key === scene.key && f.token === scene.token && f.tracks === scene.tracks);
        if (old) return old;
        let index = 0;
        if (scene.tracks.length > 1) {
          if (scene.perEncounter) {
            index = (cursors.get(scene.key) || 0) % scene.tracks.length;
            cursors.set(scene.key, index + 1);
          } else {
            const current = song(playing)?.url;
            const match = scene.tracks.findIndex(track => track.url === current);
            index = match >= 0 ? match : rotating(scene) ? draw(scene.tracks) : Math.floor(random() * scene.tracks.length);
          }
        }
        return { ...scene, index, offset: 0, remaining: hold(), heard: false,
          reason: scene.perEncounter ? 'Encounter' : rotating(scene) ? 'Area playlist' : 'Situation' };
      });
      const entering = next.at(-1);
      if (!active || (entering?.category === 'situation' && entering.key !== 'surfing' && entering !== stack.at(-1))) cues = [];
      stack = next;
      const changed = before !== top() || active !== enabled;
      enabled = active;
      if (!changed) return;
      failed = null;
      return update();
    }
    function cue(scene, duration) {
      if (paused || !enabled || top()?.quiet || !scene.tracks.length || !(scene.oneShot || duration > 0)) return;
      if (top()?.key === scene.key) return;
      if (scene.key==='wild_win' && top()?.key==='evolved') {
        if (cues.length===1) cues.unshift({...scene,index:0,cue:true,remaining:duration,offset:0,reason:'Event'});
        return;
      }
      // A fresh celebration replaces an older one. Never stack duplicate victory loops.
      cues = [];
      cues.push({ ...scene, index: 0, cue: true, remaining: duration || 6000, offset: 0, reason: 'Event' });
      return update();
    }
    return { setScenes, cue, prepare, togglePause() { paused = !paused; return update(); }, untilLoop:()=>voice?.untilLoop?.() ?? 0, nextTrack: () => skip(1), previousTrack: () => skip(-1) };
  };
})(window.PokeEco);
