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
  const {requestAnimationFrame,performance}=window.PokeEco?.clock || window;

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  function WalkerEngine(callbacks) {
    this.cb = callbacks || {};

    // Current position (default: Central Park, NY until GPS/Search/Teleport sets it)
    this.lat = 40.7812;
    this.lon = -73.9665;
    this.anchorLat = this.lat;
    this.anchorLon = this.lon;

    // Tracking state (responsive watchPosition + silky smooth GPS glide interpolation!)
    this.gpsActive = false;
    this.gpsWatchId = null;
    this.gpsTimerId = null;
    this.pollIntervalMs = 3000;
    this.lastAccuracyM = null;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = 0;
    this.lastGpsFixTs = 0;
    this.gpsTargetLat = null;
    this.gpsTargetLon = null;
    this.gpsGlideSpeedMs = 1.6;
    this.teleportTargetLat = null;
    this.teleportTargetLon = null;
    this.teleportGlideSpeedMs = 12.0;
    this.teleportGlidePace = 'running';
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
        self._clearGpsWatchers();
        self._emitTelemetry('GPS paused (tab hidden to save battery)');
      } else if (!document.hidden && self.gpsActive && self.pausedByVisibility) {
        self.pausedByVisibility = false;
        self._startGpsWatch();
        self._emitTelemetry('GPS resumed');
      }
    });

    // Keyboard WASD / Arrow Keys for desktop walking when not typing in an input
    global.addEventListener('keydown', function (ev) {
      const tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = ev.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) !== -1) {
        if (self.gpsActive) self.stopLiveGps(true);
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
            travelSpeedMs: self.joySpeedMs * clampedMag,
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
      } else if (!document.hidden && self.teleportTargetLat !== null && self.teleportTargetLon !== null) {
        // Smooth short-distance teleport glide: player runs or bikes quickly from A -> B instead of popping!
        const remM = PokeEco.WorldApi.haversineMeters(self.lat, self.lon, self.teleportTargetLat, self.teleportTargetLon);
        if (remM > 0.6) {
          const glideSpd = self.teleportGlideSpeedMs || 12.0;
          const stepM = Math.min(remM, glideSpd * dtSec);
          const frac = stepM / remM;
          const dLat = (self.teleportTargetLat - self.lat) * frac;
          const dLon = (self.teleportTargetLon - self.lon) * frac;
          self.lat += dLat;
          self.lon += dLon;
          self.anchorLat = self.lat;
          self.anchorLon = self.lon;
          self.speedMs = glideSpd;
          self.pace = self.teleportGlidePace || (glideSpd >= 6.0 ? 'cycling' : 'running');

          const bearingDeg = (self.cb && typeof self.cb.getCameraBearing === 'function')
            ? (Number(self.cb.getCameraBearing()) || 0)
            : 0;
          const rad = (bearingDeg * Math.PI) / 180;
          const cosL = Math.max(0.2, Math.cos((self.lat * Math.PI) / 180));
          const wNorth = dLat * 111320;
          const wEast = dLon * 111320 * cosL;
          const wLen = Math.hypot(wEast, wNorth) || 1;
          const nE = wEast / wLen;
          const nN = wNorth / wLen;
          const sDx = nE * Math.cos(rad) - nN * Math.sin(rad);
          const sDy = nE * Math.sin(rad) + nN * Math.cos(rad);

          if (self.cb.onPositionUpdate) {
            self.cb.onPositionUpdate({
              lat: self.lat,
              lon: self.lon,
              movedM: 0,
              rawMovedM: stepM,
              screenDx: sDx,
              screenDy: sDy,
              speedMs: +glideSpd.toFixed(2),
              speedKmh: +(glideSpd * 3.6).toFixed(1),
              speedBand: self.pace,
              accepted: true,
              source: 'teleport-glide'
            });
          }
        } else {
          self.lat = self.teleportTargetLat;
          self.lon = self.teleportTargetLon;
          self.anchorLat = self.lat;
          self.anchorLon = self.lon;
          self.teleportTargetLat = null;
          self.teleportTargetLon = null;
          self.speedMs = 0;
          self.pace = 'still';
          self.samples = [];
          if (self.cb.onPositionUpdate) {
            self.cb.onPositionUpdate({
              lat: self.lat,
              lon: self.lon,
              movedM: 0,
              rawMovedM: 0,
              speedMs: 0,
              speedKmh: 0,
              speedBand: 'still',
              accepted: true,
              source: 'teleport-arrive'
            });
          }
        }
      } else if (!document.hidden && self.gpsActive && self.gpsTargetLat !== null && self.gpsTargetLon !== null) {
        // Silky smooth real-world GPS interpolation: Red walks/runs/bikes smoothly from A to B instead of teleporting!
        const remM = PokeEco.WorldApi.haversineMeters(self.lat, self.lon, self.gpsTargetLat, self.gpsTargetLon);
        if (remM > 0.35) {
          const glideSpd = Math.max(1.2, Math.min(28, self.gpsGlideSpeedMs || self.speedMs || 1.55));
          const stepM = Math.min(remM, glideSpd * dtSec);
          const frac = stepM / remM;
          const dLat = (self.gpsTargetLat - self.lat) * frac;
          const dLon = (self.gpsTargetLon - self.lon) * frac;
          self.lat += dLat;
          self.lon += dLon;

          const bearingDeg = (self.cb && typeof self.cb.getCameraBearing === 'function')
            ? (Number(self.cb.getCameraBearing()) || 0)
            : 0;
          const rad = (bearingDeg * Math.PI) / 180;
          const cosL = Math.max(0.2, Math.cos((self.lat * Math.PI) / 180));
          const wNorth = dLat * 111320;
          const wEast = dLon * 111320 * cosL;
          const wLen = Math.hypot(wEast, wNorth) || 1;
          const nE = wEast / wLen;
          const nN = wNorth / wLen;
          const sDx = nE * Math.cos(rad) - nN * Math.sin(rad);
          const sDy = nE * Math.sin(rad) + nN * Math.cos(rad);

          const countedDist = (self.pace === 'walking' || self.pace === 'running') ? stepM : 0;
          if (countedDist > 0) self.sessionDistanceM += countedDist;

          if (self.cb.onPositionUpdate) {
            self.cb.onPositionUpdate({
              lat: self.lat,
              lon: self.lon,
              movedM: countedDist,
              rawMovedM: stepM,
              screenDx: sDx,
              screenDy: sDy,
              travelSpeedMs:self.gpsTravelSpeedMs,
              speedMs: +Math.max(glideSpd, self.speedMs || 0).toFixed(2),
              speedKmh: +(Math.max(glideSpd, self.speedMs || 0) * 3.6).toFixed(1),
              speedBand: self.pace === 'still' ? 'walking' : self.pace,
              accepted: true,
              source: 'gps-glide'
            });
          }
        } else {
          self.lat = self.gpsTargetLat;
          self.lon = self.gpsTargetLon;
          self.gpsTargetLat = null;
          self.gpsTargetLon = null;
        }
        self._paceAccumSec += dtSec;
        if (self._paceAccumSec >= 0.25) {
          self._paceAccumSec = 0;
          self._updatePace(Date.now(), 0);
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

      requestAnimationFrame(tickFrame);
    }
    requestAnimationFrame(tickFrame);
  };

  WalkerEngine.prototype.setJoystickVector = function (x, y) {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
    // Auto-disable Live GPS the moment you touch the Dev Joystick so real GPS never snaps you back!
    if ((Math.abs(this.joyX) > 0.08 || Math.abs(this.joyY) > 0.08) && this.gpsActive) {
      this.stopLiveGps(true);
    }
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

  WalkerEngine.prototype.teleportTo = function (lat, lon, resetTrail, forceInstant) {
    // Auto-disable Live GPS on any manual search / teleport so real GPS never snaps you back!
    if (this.gpsActive) this.stopLiveGps(true);
    this.gpsTargetLat = null;
    this.gpsTargetLon = null;
    this.samples = [];
    this.stillSeconds = 0;

    const hasPrev = typeof this.lat === 'number' && typeof this.lon === 'number' && !isNaN(this.lat) && !isNaN(this.lon);
    const distM = hasPrev ? PokeEco.WorldApi.haversineMeters(this.lat, this.lon, lat, lon) : 99999;

    // Short-distance teleport (> 4m and <= 260m): smoothly run or bike quickly from A -> B!
    if (!forceInstant && distM > 4 && distM <= 260) {
      this.teleportTargetLat = lat;
      this.teleportTargetLon = lon;
      // Pick brisk running pace (short hop <= 55m) or biking pace (longer hop 55–260m), completing in ~0.55s–1.35s!
      const isBikeHop = distM > 55;
      const targetDurSec = Math.max(0.55, Math.min(1.35, distM / (isBikeHop ? 48 : 22)));
      this.teleportGlideSpeedMs = Math.max(isBikeHop ? 16 : 9, distM / targetDurSec);
      this.teleportGlidePace = isBikeHop ? 'cycling' : 'running';
      this.speedMs = this.teleportGlideSpeedMs;
      this.pace = this.teleportGlidePace;
      if (resetTrail) this.trail = [[this.lat, this.lon]];
      this._emitTelemetry((isBikeHop ? 'Biking' : 'Running') + ' smoothly to ' + lat.toFixed(5) + ', ' + lon.toFixed(5) + ' (' + Math.round(distM) + 'm)...');
      return;
    }

    this.teleportTargetLat = null;
    this.teleportTargetLon = null;
    this.lat = lat;
    this.lon = lon;
    this.anchorLat = lat;
    this.anchorLon = lon;
    this.speedMs = 0;
    this.pace = 'still';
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

  WalkerEngine.prototype._clearGpsWatchers = function () {
    if (this.gpsWatchId !== null && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(this.gpsWatchId); } catch (e) { /* ignore */ }
      this.gpsWatchId = null;
    }
    if (this.gpsTimerId) {
      clearTimeout(this.gpsTimerId);
      this.gpsTimerId = null;
    }
  };

  // --- Responsive Continuous Live GPS (watchPosition + Smooth Glide Interpolation, Zero 40s Sleep Lag!) ---
  WalkerEngine.prototype.startLiveGps = function () {
    if (!navigator.geolocation) {
      this._emitTelemetry('Browser Geolocation unavailable.');
      if (this.cb.onGpsError) this.cb.onGpsError({ code: 0, message: 'Geolocation not supported' });
      return false;
    }
    this._clearGpsWatchers();
    this.gpsActive = true;
    this.gotFirstGpsFix = false;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = Date.now();
    this.lastGpsFixTs = 0;
    this.gpsTargetLat = null;
    this.gpsTargetLon = null;
    this.pausedByVisibility = false;
    this._startGpsWatch();
    this._emitTelemetry('Live GPS active — locking high-accuracy satellite position...');
    return true;
  };

  WalkerEngine.prototype.recenterGpsNow = function () {
    if (!navigator.geolocation) return;
    this.anchorAccuracyM = 999;
    this.gpsStartedAt = Date.now();
    if (!this.gpsActive) {
      this.startLiveGps();
    } else {
      this._startGpsWatch();
      this._emitTelemetry('Re-locking high-accuracy GPS...');
    }
  };

  WalkerEngine.prototype.stopLiveGps = function (autoDisabled) {
    const wasActive = this.gpsActive;
    this.gpsActive = false;
    this.pausedByVisibility = false;
    this.gpsTargetLat = null;
    this.gpsTargetLon = null;
    this._clearGpsWatchers();
    if (wasActive && this.cb && typeof this.cb.onGpsStateChange === 'function') {
      this.cb.onGpsStateChange(false, !!autoDisabled);
    }
    this._emitTelemetry(autoDisabled ? 'Live GPS auto-paused (using Dev controls)' : 'Live GPS stopped');
  };

  WalkerEngine.prototype._startGpsWatch = function () {
    const self = this;
    if (!this.gpsActive || document.hidden || !navigator.geolocation) return;
    this._clearGpsWatchers();

    this.gpsWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        if (!self.gpsActive || document.hidden) return;
        self._handleRawGpsFix(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy,
          pos.coords.speed
        );
      },
      function (err) {
        if (!self.gpsActive) return;
        if (!self.gotFirstGpsFix && err && err.code === 3) {
          navigator.geolocation.getCurrentPosition(
            function (pos2) {
              if (!self.gpsActive || self.gotFirstGpsFix) return;
              self._handleRawGpsFix(pos2.coords.latitude, pos2.coords.longitude, pos2.coords.accuracy, pos2.coords.speed);
            },
            function (err2) {
              if (!self.gpsActive || self.gotFirstGpsFix) return;
              self.stopLiveGps(false);
              if (self.cb.onGpsError) self.cb.onGpsError(err2);
            },
            { enableHighAccuracy: false, maximumAge: 5000, timeout: 10000 }
          );
          return;
        }
        if (err && (err.code === 1 || (!self.gotFirstGpsFix && err.code === 2))) {
          self.stopLiveGps(false);
          if (self.cb.onGpsError) self.cb.onGpsError(err);
          return;
        }
        self._emitTelemetry('GPS signal weak: ' + (err && err.message ? err.message : 'retrying...'));
      },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 12000 }
    );
  };

  WalkerEngine.prototype._handleRawGpsFix = function (rawLat, rawLon, accuracyM, nativeSpeedMs) {
    if(PokeEco.clock?.paused)return;
    const now = Date.now();
    const acc = typeof accuracyM === 'number' ? accuracyM : 25;
    this.lastAccuracyM = Math.round(acc);

    if (!this.gotFirstGpsFix) {
      this.gotFirstGpsFix = true;
      this.lastGpsFixTs = now;
      this.lat = rawLat;
      this.lon = rawLon;
      this.anchorLat = rawLat;
      this.anchorLon = rawLon;
      this.gpsTargetLat = null;
      this.gpsTargetLon = null;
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
      this.cb.onWalkFix?.({lat:rawLat,lon:rawLon,accuracy:acc,speed:nativeSpeedMs,at:now});
      this._emitTelemetry('Live GPS locked (±' + this.lastAccuracyM + 'm) — continuous walk tracking active');
      return;
    }

    const distFromAnchor = PokeEco.WorldApi.haversineMeters(this.anchorLat, this.anchorLon, rawLat, rawLon);

    const muchMoreAccurate = acc < (this.anchorAccuracyM - 3) || (acc <= 15 && this.anchorAccuracyM > 18);
    const inWarmup = (now - this.gpsStartedAt) < 16000 && acc <= this.anchorAccuracyM + 2;
    if ((muchMoreAccurate || inWarmup) && distFromAnchor >= 2 && distFromAnchor <= 120) {
      this.lastGpsFixTs = now;
      this.lat = rawLat;
      this.lon = rawLon;
      this.anchorLat = rawLat;
      this.anchorLon = rawLon;
      this.gpsTargetLat = null;
      this.gpsTargetLon = null;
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
      this._emitTelemetry('Refined GPS accuracy to ±' + this.lastAccuracyM + 'm');
      return;
    }

    if (acc > 40) {
      this.droppedFixes += 1;
      this._emitTelemetry('Dropped noisy GPS fix (±' + Math.round(acc) + 'm > 40m)');
      return;
    }

    const deadZoneM = Math.max(3.5, Math.min(8.5, acc * 0.42));
    if (distFromAnchor < deadZoneM) {
      this.droppedFixes += 1;
      this._updatePace(now, 0);
      return;
    }

    this.anchorAccuracyM = acc;
    this._ingestFilteredMovement(rawLat, rawLon, acc, false, distFromAnchor, nativeSpeedMs);
  };

  WalkerEngine.prototype._ingestFilteredMovement = function (lat, lon, accuracyM, isJoystick, rawDistM, nativeSpeedMs) {
    const now = Date.now();
    const dtFixSec = this.lastGpsFixTs ? Math.max(0.8, Math.min(18, (now - this.lastGpsFixTs) / 1000)) : 2.5;
    this.lastGpsFixTs = now;
    const dist = typeof rawDistM === 'number'
      ? rawDistM
      : PokeEco.WorldApi.haversineMeters(this.anchorLat, this.anchorLon, lat, lon);

    if(!isJoystick)this.cb.onWalkFix?.({lat,lon,accuracy:accuracyM,speed:nativeSpeedMs,at:now});
    if (!isJoystick && this.acceptedFixes > 0 && dist > 300) {
      this.anchorLat = lat;
      this.anchorLon = lon;
      this.lat = lat;
      this.lon = lon;
      this.gpsTargetLat = null;
      this.gpsTargetLon = null;
      this._emitTelemetry('Large jump (' + Math.round(dist) + 'm) — re-anchored without counting steps');
      if (this.cb.onPositionUpdate) this.cb.onPositionUpdate({ lat: lat, lon: lon, movedM: 0, rawMovedM: dist <= 400 ? dist : 0, accepted: true, source: 'gps-reanchor' });
      return;
    }

    this.lastAccuracyM = isJoystick ? 5 : (typeof accuracyM === 'number' ? Math.round(accuracyM) : null);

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

    // Smoothly glide Red to the new GPS point at real speed so walk/run/bike animations play seamlessly!
    const measuredSpd = (typeof nativeSpeedMs === 'number' && !isNaN(nativeSpeedMs) && nativeSpeedMs > 0.4)
      ? nativeSpeedMs
      : (dist / dtFixSec);
    if (!isJoystick && dist <= 95) {
      this.gpsTargetLat = lat;
      this.gpsTargetLon = lon;
      // Rendering may glide faster than the measured walk to catch up to the GPS fix.
      this.gpsTravelSpeedMs = measuredSpd;
      this.gpsGlideSpeedMs = Math.max(1.35, Math.min(24, Math.max(measuredSpd, dist / 2.2)));
      this._emitTelemetry('GPS walking · ' + (this.speedMs * 3.6).toFixed(1) + ' km/h (' + this.pace + ') · ±' + this.lastAccuracyM + 'm');
      return;
    }

    this.lat = lat;
    this.lon = lon;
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
        travelSpeedMs: measuredSpd,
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
