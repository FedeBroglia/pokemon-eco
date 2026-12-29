// Field movement in local metres. Match a fast trainer only while catching up.
(function (P) {
  'use strict';
  const M = 111320;
  const catchUpAt = 17, restAt = 10, teleportAt = 70;
  function advance(partner, player, elapsedMs, task = null) {
    const lonScale = M * Math.max(0.01, Math.cos(player.lat * Math.PI / 180));
    let x = (partner.lon - player.lon) * lonScale;
    let y = (partner.lat - player.lat) * M;
    const gap = Math.hypot(x, y);
    const dt = Math.max(0, Math.min(250, elapsedMs)) / 1000;
    let following = partner.following, heading, moving = false;
    const teleported = gap > teleportAt;
    if (teleported) {
      // Reappear in the direction we came from, with room to run back into view.
      x *= 27 / gap;
      y *= 27 / gap;
      following = true;
      heading = Math.atan2(-x, -y);
    } else {
      // Walk at 1.5× the previous pace, slow for the last five metres
      // and build into a run as the trainer pulls further ahead.
      let dx = -x, dy = -y, stop = restAt;
      let speed = 3.9 + 4.2 * Math.min(1, Math.max(0, (gap-21)/9));
      if (gap < restAt+5) speed *= .5 + .5*Math.max(0,(gap-restAt)/5);
      if (task) {
        following = false;
        dx = (task.lon - partner.lon) * lonScale;
        dy = (task.lat - partner.lat) * M;
        speed = 28;
        stop = task.returning ? 4.8 : 0.5;
      } else if (gap < 6) {
        // Step out of the way when the trainer turns back.
        following = false;
        dx = gap ? x / gap : 1;
        dy = gap ? y / gap : 0;
        speed = 3.4;
        stop = 0;
      } else {
        if (gap >= catchUpAt) following = true;
        if(following && gap>restAt){
          const pace=Math.max(0,Number(player.speedMs)||0);
          // A small lead closes an existing gap, then tapers off at the follow distance.
          if(pace>=speed) speed=pace+Math.min(2,(gap-restAt)*.18);
        }
        if (gap <= restAt + 0.01) following = false;
      }
      if (task || following || gap < 6) {
        const distance = Math.hypot(dx, dy);
        const step = Math.min(Math.max(0, distance - stop), speed * dt);
        if (step > 0.001) {
          heading = Math.atan2(dx, dy);
          x += dx * step / distance;
          y += dy * step / distance;
          moving = true;
        }
      }
      // GPS jumps and fast errands can put both markers on the same point.
      const separation = Math.hypot(x, y);
      if (task && !task.returning && separation < 2 && Math.hypot(dx,dy) > 2.4) {
        // Pass to one side on the way to an object behind the trainer.
        const d = Math.hypot(dx,dy);
        x = -2 * dy / d;
        y = 2 * dx / d;
        moving = true;
      } else if (separation < 2) {
        x = separation ? x * 2 / separation : 2;
        y = separation ? y * 2 / separation : 0;
        moving = true;
      }
    }
    return {lat:player.lat + y / M, lon:player.lon + x / lonScale, following, heading, moving, teleported};
  }
  P.PartnerMotion = { advance, teleportAt };
})(window.PokeEco);
