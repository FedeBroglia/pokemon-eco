(function (global) {
  'use strict';
  const {requestAnimationFrame,cancelAnimationFrame}=window.PokeEco?.clock || window;
  // Atmospheric perspective only. This layer never requests elevation tiles.
  function attach(map, options) {
    const haze = document.createElement('div');
    haze.className = 'distance-haze';
    haze.hidden = true;
    map.getCanvas().after(haze);
    let frame, last;
    function draw() {
      frame = null;
      const { time, fog, visible } = options();
      const pitch = map.getPitch() * Math.PI / 180;
      const height = map.getContainer().clientHeight;
      haze.hidden = !visible || !height || pitch < 0.4;
      if (haze.hidden) return;
      const pad = map.getPadding();
      const cy = 0.5 + (pad.top - pad.bottom) / (2 * height);
      const metresPerPixel = 40075016.686 * Math.cos(map.getCenter().lat * Math.PI / 180) / (512 * 2 ** map.getZoom());
      const focal = 1.5 * height * metresPerPixel;
      const horizon = Math.max(0, cy - 1.5 / Math.tan(pitch));
      const near = Math.max(horizon + 0.01, cy - 187.5 * Math.cos(pitch) / (focal + 125 * Math.sin(pitch)));
      const tint = time === 'night' ? '43,76,133' : time === 'dawn' || time === 'dusk' ? '120,147,205' : '139,193,244';
      const gradient = 'linear-gradient(transparent ' + (horizon * 100).toFixed(1) + '%, rgba(' +
        tint + ',' + (fog ? 0.78 : 0.54) + ') ' + (horizon * 100 + 0.4).toFixed(1) +
        '%, transparent ' + (near * 100).toFixed(1) + '%)';
      if (gradient !== last) haze.style.background = last = gradient;
    }
    function update() { if (!frame) frame = requestAnimationFrame(draw); }
    map.on('move', update);
    map.on('resize', update);
    map.once('remove', () => { cancelAnimationFrame(frame); haze.remove(); });
    update();
    return { update };
  }
  global.PokeEco.Landscape = { attach };
})(window);
