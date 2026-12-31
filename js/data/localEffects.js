// Set a key to an audio file supplied for this project, e.g. assets/audio/poke_flute.ogg.
// Other mixer event keys from soundFx.js can be overridden here too.
window.PokeEco.localEffects = {
  achievement: 'assets/audio/effects/achievement.wav',
  idle_reward: 'assets/audio/effects/idle_reward.wav',
  base_decor: 'assets/audio/effects/base_decor.wav',
  par: 'assets/audio/effects/par.wav',
  psn: 'assets/audio/effects/psn.wav',
  brn: 'assets/audio/effects/brn.wav',
  frz: 'assets/audio/effects/frz.wav',
  slp: 'assets/audio/effects/slp.wav',
  confusion: 'assets/audio/effects/confusion.wav',
  up: 'assets/audio/effects/up.wav',
  down: 'assets/audio/effects/down.wav',
  fish_cast: 'assets/audio/effects/fish_cast.wav',
  fish_land: 'assets/audio/effects/fish_land.wav',
  fish_splash: 'assets/audio/effects/fish_splash.wav',
  fish_bite: 'assets/audio/effects/fish_bite.wav',
  spawn_rustle: 'assets/audio/effects/spawn_rustle.wav',
  devon_scope: 'assets/audio/effects/devon_scope.wav',
  shutter: 'assets/audio/effects/shutter.wav',
  block: 'assets/audio/effects/block.wav',
  shield: 'assets/audio/effects/shield.wav',
  heal_move: 'assets/audio/effects/heal_move.wav',
  stroke: 'assets/audio/effects/stroke.wav',
  scratch: 'assets/audio/effects/scratch.wav',
  fetch_jump: 'assets/audio/effects/fetch_jump.wav',
  ball_throw: 'assets/audio/effects/ball_throw.wav',
  ball_hit: 'assets/audio/effects/ball_hit.wav',
  ball_bounce: 'assets/audio/effects/ball_bounce.wav',
  ball_shake: 'assets/audio/effects/ball_shake.wav',
  ball_lock: 'assets/audio/effects/ball_lock.wav',
  ball_catch: 'assets/audio/effects/ball_catch.wav',
  ball_breakout: 'assets/audio/effects/ball_breakout.wav',
  wild_escape: 'assets/audio/effects/wild_escape.wav',
  item_pickup: 'assets/audio/effects/item_pickup.wav',
  medicine: 'assets/audio/effects/medicine.wav',
  revive: 'assets/audio/effects/revive.mp3',
  poke_flute: 'assets/audio/effects/poke-flute.flac',
  heal: 'assets/audio/effects/heal.mp3',
  message: 'assets/audio/effects/message.wav',
  menu: 'assets/audio/effects/menu.wav',
  cut: 'assets/audio/effects/cut.mp3',
  rock_smash: 'assets/audio/effects/rock_smash.mp3',
  headbutt: 'assets/audio/effects/headbutt.mp3',
  flash: 'assets/audio/effects/flash.mp3',
  dig: 'assets/audio/effects/dig.mp3',
  sweet_scent: 'assets/audio/effects/sweet_scent.mp3',
  hit: 'assets/audio/effects/hit.mp3',
  strong: 'assets/audio/effects/strong.mp3',
  weak: 'assets/audio/effects/weak.mp3',
  status: 'assets/audio/effects/status.mp3',
  miss: 'assets/audio/effects/miss.mp3',
  release: 'assets/audio/effects/release.mp3'
};
window.PokeEco.musicNoteUrl = 'assets/field/note.png';

for(const type of ['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy']){
  for(const category of ['physical','special']){
    const clip=type+'_'+category;
    window.PokeEco.localEffects['attack_'+clip]='assets/audio/effects/attacks/'+clip+'.wav';
  }
}
window.PokeEco.localEffects.attack_drain='assets/audio/effects/attacks/drain.wav';
