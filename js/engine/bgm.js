/* Shared by the game mixer and the loop audition page. */
(function (global) {
  'use strict';

  const PokeEco = global.PokeEco = global.PokeEco || {};
  const root = new URL('assets/audio/music/', document.baseURI);
  let manifest;

  async function request(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error('Music request failed (' + response.status + ') ' + url);
    return response;
  }

  function library() {
    if (!manifest) {
      manifest = request(new URL('loop-points.json', root), { cache: 'no-cache' })
        .then(response => response.json())
        .catch(() => ({}));
    }
    return manifest;
  }

  function path(name) {
    return 'assets/audio/music/' + encodeURIComponent(name);
  }

  async function load(context, url, signal) {
    const location = new URL(url, document.baseURI);
    const managed = location.href.startsWith(root.href);
    const name = decodeURIComponent(location.pathname.split('/').pop());
    const points = managed ? (await library())[name] : null;
    const response = await request(location, { signal });
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (points && !(Number.isFinite(points.loopStart) && Number.isFinite(points.loopEnd) &&
        points.loopStart >= 0 && points.loopStart < points.loopEnd && points.loopEnd <= buffer.duration)) {
      throw new Error('Invalid loop points for ' + name);
    }
    return { buffer, points };
  }

  // A buffer source is single-use. Seeking and resuming create a new node
  // with the same buffer and loop, without fetching or decoding it again.
  function play(context, output, track, offset = 0, fade = 0, onEnd) {
    const source = context.createBufferSource();
    source.buffer = track.buffer;
    if (track.points) {
      source.loop = true;
      source.loopStart = track.points.loopStart;
      source.loopEnd = track.points.loopEnd;
    } else {
      // Legacy custom URLs have no analysis. Keep their original playlist behavior.
      source.loop = !onEnd;
    }
    const gain = context.createGain();
    source.connect(gain);
    gain.connect(output);
    const start = context.currentTime;
    if (fade) {
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + fade);
    }
    let stopped = false;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (!stopped && onEnd) onEnd();
    };
    source.start(start, offset);
    return {
      untilLoop() {
        const {loopStart:a, loopEnd:b} = track.points || {loopStart:0,loopEnd:track.buffer.duration};
        const elapsed = offset + context.currentTime-start;
        return 1000*(elapsed < b ? b-elapsed : b-a-(elapsed-a)%(b-a));
      },
      stop(seconds = 0) {
        const now = context.currentTime;
        stopped = true;
        if (seconds) {
          const value = gain.gain.value;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(value, now);
          gain.gain.linearRampToValueAtTime(0, now + seconds);
        }
        source.stop(now + seconds);
        const elapsed = offset + now - start;
        const { loopStart, loopEnd } = track.points || { loopStart: 0, loopEnd: track.buffer.duration };
        return elapsed < loopEnd ? elapsed : loopStart + (elapsed - loopStart) % (loopEnd - loopStart);
      }
    };
  }

  PokeEco.Bgm = { library, path, load, play };
})(window);
