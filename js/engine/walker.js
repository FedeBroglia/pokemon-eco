/* ==========================================================================
 * Pokémon Eco — Smart Anti-Jitter GPS + Adaptive Polling + Virtual Joystick
 * - Accuracy Gate (drops fixes > 35m accuracy)
 * - 12m Dead-Zone Anchor (kills standing-still GPS drift)
 * - 15s Smoothed Pace Window (Stillness / Walking / Brisk / Transit Guard)
 * - Adaptive Polling (6s walking -> 18s stillness; auto-pauses when tab hidden)
 * - Virtual Joystick (Mouse, Touch & WASD/Arrow keys) feeding the SAME pipeline!
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  function WalkerEngine(callbacks) {
    this.cb = callbacks || {};

    // Current position (default: Central Park, NY until GPS/Search/Teleport sets it)
    this.lat = 40.7812;
    this.lon = -73.9665;
    this.anchorLat = this.lat;
    this.anchorLon = this.lon;

    // Tracking state
    this.gpsActive = false;
    this.gpsTimerId = null;
    this.pollIntervalMs = 5000;
    this.lastAccuracyM = null;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = 0;
    this.droppedFixes = 0;
    this.acceptedFixes = 0;
    this.pausedByVisibility = false;

    // Pace & Speed Recording (still / walking / running / cycling / transit)
    this.samples = []; // { ts, distM }
    this.speedMs = 0;
    this.pace = 'still'; // 'still' | 'walking' | 'running' | 'cycling' | 'transit'
    this.stillSeconds = 0;
    this.sessionDistanceM = 0;
    this.trail = [[this.lat, this.lon]];

    // Virtual Joystick state
    this.joyX = 0; // -1..1 (West..East)
    this.joyY = 0; // -1..1 (South..North; +1 = North)
    this.joySpeedMs = 1.45; // Default brisk-casual walking speed (m/s)
    this.keysDown = {};

    this._lastTickTs = Date.now();
    this._tickIntervalId = null;
    this._bindVisibilityAndKeyboard();
  }

  WalkerEngine.prototype._bindVisibilityAndKeyboard = function () {
    const self = this;

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && self.gpsActive) {
        self.pausedByVisibility = true;
        if (self.gpsTimerId) { clearTimeout(self.gpsTimerId); self.gpsTimerId = null; }
        self._emitTelemetry('GPS paused (tab hidden to save battery)');
      } else if (!document.hidden && self.gpsActive && self.pausedByVisibility) {
        self.pausedByVisibility = false;
        self._scheduleNextGpsPoll(200);
        self._emitTelemetry('GPS resumed');
      }
    });

    // Keyboard WASD / Arrow Keys for desktop walking when not typing in an input
    global.addEventListener('keydown', function (ev) {
      const tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = ev.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) !== -1) {
        self.keysDown[k] = true;
        if (k.indexOf('arrow') === 0) ev.preventDefault();
      }
    });

    global.addEventListener('keyup', function (ev) {
      const k = ev.key.toLowerCase();
      if (self.keysDown[k]) delete self.keysDown[k];
    });
  };

  WalkerEngine.prototype.startTickLoop = function () {
    const self = this;
    if (this._rafRunning) return;
    this._rafRunning = true;
    this._lastFrameTs = performance.now();
    this._paceAccumSec = 0;
    this._paceAccumDist = 0;

    function tickFrame(nowPerf) {
      if (!self._rafRunning) return;
      const dtSec = Math.min(0.05, Math.max(0.004, (nowPerf - self._lastFrameTs) / 1000));
      self._lastFrameTs = nowPerf;

      // Combine analog joystick + keyboard vector in SCREEN coordinates (+sx = right, +sy = up)
      let sx = self.joyX;
      let sy = self.joyY;
      if (self.keysDown.a || self.keysDown.arrowleft) sx -= 1;
      if (self.keysDown.d || self.keysDown.arrowright) sx += 1;
      if (self.keysDown.w || self.keysDown.arrowup) sy += 1;
      if (self.keysDown.s || self.keysDown.arrowdown) sy -= 1;

      const mag = Math.sqrt(sx * sx + sy * sy);
      if (mag > 0.08 && !document.hidden) {
        const clampedMag = Math.min(1, mag);
        const nsx = sx / mag;
        const nsy = sy / mag;

        // Rotate screen-space input by the live MapLibre camera bearing (clockwise deg from North)!
        const bearingDeg = (self.cb && typeof self.cb.getCameraBearing === 'function')
          ? (Number(self.cb.getCameraBearing()) || 0)
          : 0;
        const rad = (bearingDeg * Math.PI) / 180;
        const worldEast = nsx * Math.cos(rad) + nsy * Math.sin(rad);
        const worldNorth = -nsx * Math.sin(rad) + nsy * Math.cos(rad);

        const stepM = self.joySpeedMs * clampedMag * dtSec;
        const dLat = (worldNorth * stepM) / 111320;
        const cosLat = Math.max(0.2, Math.cos((self.lat * Math.PI) / 180));
        const dLon = (worldEast * stepM) / (111320 * cosLat);

        self.lat += dLat;
        self.lon += dLon;
        self._paceAccumDist += stepM;
        self._paceAccumSec += dtSec;

        // Append trail point every ~6m
        const lastPt = self.trail[self.trail.length - 1];
        const distFromLastPt = lastPt ? PokeEco.WorldApi.haversineMeters(lastPt[0], lastPt[1], self.lat, self.lon) : 999;
        if (distFromLastPt >= 6) {
          self.trail.push([self.lat, self.lon]);
          if (self.trail.length > 250) self.trail.shift();
        }

        if (self._paceAccumSec >= 0.20) {
          const added = self._paceAccumDist;
          self._paceAccumDist = 0;
          self._paceAccumSec = 0;
          self.anchorLat = self.lat;
          self.anchorLon = self.lon;
          self.acceptedFixes += 1;
          self._updatePace(Date.now(), added);
        }

        const countedDist = (self.pace === 'walking' || self.pace === 'running') ? stepM : 0;
        if (countedDist > 0) self.sessionDistanceM += countedDist;

        if (self.cb.onPositionUpdate) {
          self.cb.onPositionUpdate({
            lat: self.lat,
            lon: self.lon,
            movedM: countedDist,
            rawMovedM: stepM,
            screenDx: nsx,
            screenDy: nsy,
            speedMs: +self.speedMs.toFixed(2),
            speedKmh: +(self.speedMs * 3.6).toFixed(1),
            speedBand: self.pace,
            accepted: true,
            source: 'joystick'
          });
        }
      } else {
        self._paceAccumSec += dtSec;
        if (self._paceAccumSec >= 0.20) {
          const added = self._paceAccumDist;
          self._paceAccumDist = 0;
          self._paceAccumSec = 0;
          self._updatePace(Date.now(), added);
        }
      }

      global.requestAnimationFrame(tickFrame);
    }
    global.requestAnimationFrame(tickFrame);
  };

  WalkerEngine.prototype.setJoystickVector = function (x, y) {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  };

  WalkerEngine.prototype.setJoystickSpeed = function (speedMs) {
    this.joySpeedMs = Math.max(0.4, Math.min(60, Number(speedMs) || 1.45));
    // Immediately flush old high-speed rolling samples so switching Turbo -> Walk exits Bike mode right away!
    this.samples = [];
    this._paceAccumDist = 0;
    this.speedMs = Math.min(this.speedMs, this.joySpeedMs);
    if (this.speedMs < 0.35) this.pace = 'still';
    else if (this.joySpeedMs > 8.33) this.pace = 'transit';
    else if (this.joySpeedMs >= 4.17) this.pace = 'cycling';
    else if (this.joySpeedMs >= 1.9) this.pace = 'running';
    else this.pace = 'walking';
  };

  WalkerEngine.prototype.teleportTo = function (lat, lon, resetTrail) {
    this.lat = lat;
    this.lon = lon;
    this.anchorLat = lat;
    this.anchorLon = lon;
    this.samples = [];
    this.speedMs = 0;
    this.stillSeconds = 0;
    if (resetTrail) this.trail = [[lat, lon]];
    else this.trail.push([lat, lon]);
    if (this.trail.length > 250) this.trail.shift();

    if (this.cb.onPositionUpdate) {
      this.cb.onPositionUpdate({
        lat: lat,
        lon: lon,
        movedM: 0,
        accepted: true,
        source: 'teleport'
      });
    }
    this._emitTelemetry('Position moved to ' + lat.toFixed(5) + ', ' + lon.toFixed(5));
  };

  // --- Adaptive Live GPS Polling (High-Accuracy Convergence + Anti-Jitter) ---
  WalkerEngine.prototype.startLiveGps = function () {
    if (!navigator.geolocation) {
      this._emitTelemetry('Browser Geolocation unavailable.');
      if (this.cb.onGpsError) this.cb.onGpsError({ code: 0, message: 'Geolocation not supported' });
      return false;
    }
    this.gpsActive = true;
    this.gotFirstGpsFix = false;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = Date.now();
    this.pausedByVisibility = false;
    this.pollIntervalMs = 4000;
    this._scheduleNextGpsPoll(50);
    this._emitTelemetry('Requesting high-accuracy GPS lock...');
    return true;
  };

  WalkerEngine.prototype.recenterGpsNow = function () {
    if (!navigator.geolocation) return;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = Date.now();
    if (!this.gpsActive) {
      this.startLiveGps();
    } else {
      this._scheduleNextGpsPoll(20);
      this._emitTelemetry('Re-locking high-accuracy GPS...');
    }
  };

  WalkerEngine.prototype.stopLiveGps = function () {
    this.gpsActive = false;
    this.pausedByVisibility = false;
    if (this.gpsTimerId) {
      clearTimeout(this.gpsTimerId);
      this.gpsTimerId = null;
    }
    this._emitTelemetry('Live GPS stopped');
  };

  WalkerEngine.prototype._scheduleNextGpsPoll = function (delayMs) {
    const self = this;
    if (!this.gpsActive || document.hidden) return;
    if (this.gpsTimerId) clearTimeout(this.gpsTimerId);

    this.gpsTimerId = setTimeout(function () {
      if (!self.gpsActive || document.hidden) return;
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          self._handleRawGpsFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
          // Fast 3s lock-in during first 20s, 5s while walking, 40s Stillness Sleep
          const warmingUp = (Date.now() - self.gpsStartedAt) < 20000;
          self.pollIntervalMs = warmingUp ? 3000 : (self.stillSeconds >= 30 ? 40000 : 5000);
          self._scheduleNextGpsPoll(self.pollIntervalMs);
        },
        function (err) {
          // If first high-accuracy attempt timed out on desktop Wi-Fi, retry once with standard accuracy
          if (!self.gotFirstGpsFix && err && err.code === 3) {
            navigator.geolocation.getCurrentPosition(
              function (pos2) {
                self._handleRawGpsFix(pos2.coords.latitude, pos2.coords.longitude, pos2.coords.accuracy);
                self._scheduleNextGpsPoll(3500);
              },
              function (err2) {
                self.stopLiveGps();
                if (self.cb.onGpsError) self.cb.onGpsError(err2);
              },
              { enableHighAccuracy: false, maximumAge: 5000, timeout: 10000 }
            );
            return;
          }
          if (!self.gotFirstGpsFix && self.cb.onGpsError) {
            self.stopLiveGps();
            self.cb.onGpsError(err);
            return;
          }
          self._emitTelemetry('GPS fix warning: ' + err.message + ' (retrying in 10s)');
          self._scheduleNextGpsPoll(10000);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
      );
    }, delayMs);
  };

  WalkerEngine.prototype._handleRawGpsFix = function (rawLat, rawLon, accuracyM) {
    const acc = typeof accuracyM === 'number' ? accuracyM : 25;
    this.lastAccuracyM = Math.round(acc);

    // Always accept the VERY FIRST GPS fix so the map centers on you immediately
    if (!this.gotFirstGpsFix) {
      this.gotFirstGpsFix = true;
      this.lat = rawLat;
      this.lon = rawLon;
      this.anchorLat = rawLat;
      this.anchorLon = rawLon;
      this.anchorAccuracyM = acc;
      this.trail = [[rawLat, rawLon]];
      this.acceptedFixes += 1;
      if (this.cb.onPositionUpdate) {
        this.cb.onPositionUpdate({
          lat: rawLat,
          lon: rawLon,
          movedM: 0,
          rawMovedM: 0,
          speedMs: 0,
          speedKmh: 0,
          speedBand: 'still',
          accepted: true,
          source: 'gps-initial'
        });
      }
      this._emitTelemetry('Initial GPS locked (±' + this.lastAccuracyM + 'm) — refining...');
      return;
    }

    const distFromAnchor = PokeEco.WorldApi.haversineMeters(this.anchorLat, this.anchorLon, rawLat, rawLon);

    // Accuracy-Improvement Convergence: if a newer satellite fix is significantly more accurate
    // than our previous coarse lock (e.g. ±35m -> ±8m), ALWAYS snap cleanly to the true spot
    // without counting fake steps — fixes static 15m offset from initial Wi-Fi/coarse fixes!
    const muchMoreAccurate = acc < (this.anchorAccuracyM - 3) || (acc <= 15 && this.anchorAccuracyM > 18);
    const inWarmup = (Date.now() - this.gpsStartedAt) < 20000 && acc <= this.anchorAccuracyM + 2;
    if ((muchMoreAccurate || inWarmup) && distFromAnchor >= 2 && distFromAnchor <= 120) {
      this.lat = rawLat;
      this.lon = rawLon;
      this.anchorLat = rawLat;
      this.anchorLon = rawLon;
      this.anchorAccuracyM = Math.min(this.anchorAccuracyM, acc);
      this.acceptedFixes += 1;
      if (this.cb.onPositionUpdate) {
        this.cb.onPositionUpdate({
          lat: rawLat,
          lon: rawLon,
          movedM: 0,
          rawMovedM: 0,
          speedMs: 0,
          speedKmh: 0,
          speedBand: 'still',
          accepted: true,
          source: 'gps-refine'
        });
      }
      this._emitTelemetry('Refined GPS accuracy to ±' + this.lastAccuracyM + 'm (' + distFromAnchor.toFixed(1) + 'm correction)');
      return;
    }

    // Stage 1: Accuracy Gate — drop noisy indoor bounces > 35m on subsequent walking fixes
    if (acc > 35) {
      this.droppedFixes += 1;
      this._emitTelemetry('Dropped jittery GPS fix (accuracy ' + Math.round(acc) + 'm > 35m)');
      return;
    }

    // Stage 2: Dynamic Accuracy-Scaled Dead-Zone (tighter 5–10m when GPS accuracy is high!)
    const deadZoneM = this.stillSeconds >= 30
      ? Math.max(7, Math.min(14, acc * 0.75))
      : Math.max(4.5, Math.min(10, acc * 0.55));
    if (distFromAnchor < deadZoneM) {
      this.droppedFixes += 1;
      this._updatePace(Date.now(), 0);
      this._emitTelemetry('Holding spot (' + distFromAnchor.toFixed(1) + 'm < ' + deadZoneM.toFixed(1) + 'm dead-zone, ±' + this.lastAccuracyM + 'm)');
      return;
    }

    this.anchorAccuracyM = acc;
    this._ingestFilteredMovement(rawLat, rawLon, acc, false, distFromAnchor);
  };

  WalkerEngine.prototype._ingestFilteredMovement = function (lat, lon, accuracyM, isJoystick, rawDistM) {
    const now = Date.now();
    const dist = typeof rawDistM === 'number'
      ? rawDistM
      : PokeEco.WorldApi.haversineMeters(this.anchorLat, this.anchorLon, lat, lon);

    // Ignore absurd GPS teleport jumps (> 300m in one fix) when on Live GPS
    if (!isJoystick && this.acceptedFixes > 0 && dist > 300) {
      this.anchorLat = lat;
      this.anchorLon = lon;
      this.lat = lat;
      this.lon = lon;
      this._emitTelemetry('Large jump (' + Math.round(dist) + 'm) — re-anchored without counting steps');
      if (this.cb.onPositionUpdate) this.cb.onPositionUpdate({ lat: lat, lon: lon, movedM: 0, accepted: true, source: 'gps-reanchor' });
      return;
    }

    this.lat = lat;
    this.lon = lon;
    this.lastAccuracyM = isJoystick ? 5 : (typeof accuracyM === 'number' ? Math.round(accuracyM) : null);

    // Only append trail points every ~6m so the polyline stays clean and crisp
    const lastPt = this.trail[this.trail.length - 1];
    const distFromLastPt = lastPt ? PokeEco.WorldApi.haversineMeters(lastPt[0], lastPt[1], lat, lon) : 999;
    if (distFromLastPt >= 6) {
      this.trail.push([lat, lon]);
      if (this.trail.length > 250) this.trail.shift();
    }

    if (!isJoystick || dist >= 0.1) {
      this.anchorLat = lat;
      this.anchorLon = lon;
      this.acceptedFixes += 1;
    }

    this._updatePace(now, dist);

    // Stage 4: Classify speed band (still / walking / running / cycling / transit)
    // Walking & running earn normal steps; cycling & transit are still recorded separately!
    const countedDist = (this.pace === 'walking' || this.pace === 'running') ? dist : 0;
    if (countedDist > 0) {
      this.sessionDistanceM += countedDist;
    }

    if (this.cb.onPositionUpdate) {
      this.cb.onPositionUpdate({
        lat: lat,
        lon: lon,
        movedM: countedDist,
        rawMovedM: dist,
        speedMs: +this.speedMs.toFixed(2),
        speedKmh: +(this.speedMs * 3.6).toFixed(1),
        speedBand: this.pace,
        accepted: true,
        source: isJoystick ? 'joystick' : 'gps'
      });
    }
  };

  WalkerEngine.prototype._updatePace = function (now, addedDistM) {
    if (addedDistM > 0) {
      this.samples.push({ ts: now, distM: addedDistM });
    }
    // Keep a rolling 10-second smoothing window
    const cutoff = now - 10000;
    while (this.samples.length && this.samples[0].ts < cutoff) {
      this.samples.shift();
    }

    let sumM = 0;
    for (let i = 0; i < this.samples.length; i++) sumM += this.samples[i].distM;
    const windowSec = this.samples.length >= 2
      ? Math.max(2, (now - this.samples[0].ts) / 1000)
      : 4;
    this.speedMs = sumM / windowSec;

    let nextPace = 'walking';
    if (this.speedMs < 0.35) {
      nextPace = 'still';
      this.stillSeconds = Math.min(999, this.stillSeconds + 0.2);
    } else if (this.speedMs > 8.33) {
      nextPace = 'transit'; // > 30 km/h
      this.stillSeconds = 0;
    } else if (this.speedMs >= 4.17) {
      nextPace = 'cycling'; // 15–30 km/h (bike speed!)
      this.stillSeconds = 0;
    } else if (this.speedMs >= 1.9) {
      nextPace = 'running'; // ~6.8–15 km/h (brisk / jogging)
      this.stillSeconds = 0;
    } else {
      nextPace = 'walking'; // ~1.3–6.8 km/h
      this.stillSeconds = 0;
    }

    const paceChanged = nextPace !== this.pace;
    const enteringSleep = !this.sleepingStill && this.stillSeconds >= 30;
    this.sleepingStill = this.stillSeconds >= 30;
    this.pace = nextPace;
    if (this.cb.onSpeedTick) {
      this.cb.onSpeedTick({
        dtSec: 0.2,
        speedMs: +this.speedMs.toFixed(2),
        speedKmh: +(this.speedMs * 3.6).toFixed(1),
        band: this.pace
      });
    }
    // Only repaint telemetry when moving, changing pace, entering sleep, or once every 10s while still (saves CPU!)
    if (paceChanged || enteringSleep || addedDistM > 0 || (!this.sleepingStill && Math.floor(this.stillSeconds * 5) % 10 === 0)) {
      this._emitTelemetry(enteringSleep ? 'Stillness Sleep active — holding position & skipping tile fetches (GPS 45s check)' : '');
    }
  };

  WalkerEngine.prototype.getSnapshot = function (note) {
    return {
      lat: this.lat,
      lon: this.lon,
      gpsActive: this.gpsActive,
      pollIntervalSec: Math.round(this.pollIntervalMs / 1000),
      accuracyM: this.lastAccuracyM,
      droppedFixes: this.droppedFixes,
      acceptedFixes: this.acceptedFixes,
      speedMs: +this.speedMs.toFixed(2),
      speedKmh: +(this.speedMs * 3.6).toFixed(1),
      pace: this.pace,
      stillSeconds: Math.floor(this.stillSeconds),
      stillnessActive: this.stillSeconds >= 45,
      sessionDistanceM: Math.round(this.sessionDistanceM),
      trail: this.trail,
      note: note || ''
    };
  };

  WalkerEngine.prototype._emitTelemetry = function (note) {
    if (this.cb.onTelemetry) this.cb.onTelemetry(this.getSnapshot(note));
  };

  PokeEco.WalkerEngine = WalkerEngine;
})(window);
