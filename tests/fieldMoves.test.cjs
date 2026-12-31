const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
global.PokeEco = {Ecology:{},FieldJobs:{}};
require('../js/engine/discoveries.js');
require('../js/ui/fieldMoves.js');
const {moves,check,resolve} = PokeEco.FieldMoves;
const save = () => ({stats:{}, bag:{}, treasures:{}, pokedollars:5});
test('field moves respect partner eligibility, dry land and separate daily limits', () => {
  const mon = {nickname:'Leaf'};
  PokeEco.Ecology.getPartnerMoStatus = () => ({unlocked:false, reason:'Needs friendship'});
  assert.equal(check(moves.cut_bush,mon,{},{}),'Needs friendship');
  PokeEco.Ecology.getPartnerMoStatus = () => ({unlocked:true});
  assert.match(check(moves.dig_patch,mon,{},{onWater:true}),/dry land/);
  assert.equal(check(moves.cut_bush,mon,{digsUsed:3},{}),'');
  for(const move of Object.values(moves)) {
    assert.match(check(move,mon,{[move.dailyField]:3},{}),/Leaf is tired/);
    assert.equal(check(move,mon,{[move.dailyField]:2},{}),'');
  }
});
test('each field object gives one reward and increments the correct counter once', () => {
  const state=save(), daily={}, events=[];
  PokeEco.FieldJobs.record = (_,event)=>events.push(event);
  Object.assign(PokeEco.Ecology,{
    rollRockSmashOutcome:()=>({type:'treasure',treasure:{id:'mineral'}}),
    rollCutOutcome:()=>({type:'coins',coins:30}),
    rollDigOutcome:()=>({type:'item',item:{id:'potion'},qty:2}),
    rollHeadbuttOutcome:()=>({type:'encounter',encounter:{speciesId:10}})
  });
  for(const kind of Object.keys(moves)) {
    const asset={kind};
    assert.ok(resolve(asset,state,daily,{},null,()=>false));
    assert.equal(resolve(asset,state,daily,{},null,()=>false),undefined);
    assert.equal(daily[moves[kind].dailyField],1);
  }
  assert.deepEqual(events,['smash']);
  assert.deepEqual(state,{stats:{digsTotal:1},bag:{potion:2},treasures:{mineral:1},pokedollars:35});
});
test('a hiding Pokémon takes priority over a disguised tree and preserves its identity', () => {
  const linkedEncounter = {speciesId:16, shiny:true};
  const state=save(),daily={};
  const result = resolve({kind:'cut_bush',linkedEncounter},state,daily,{},null,()=>assert.fail());
  assert.equal(result.encounter,linkedEncounter);
  PokeEco.Ecology.createSpecialEncounter = speciesId=>({speciesId});
  assert.equal(resolve({kind:'cut_bush'},state,daily,{},null,()=>true).encounter.speciesId,185);
});

test('Field rings go from red to green before the last strike or the cast resets',()=>{
  const pin={style:{}};
  const paint=(scale,min)=>{
    PokeEco.FieldMoves.paintRing(pin,scale,min);
    return pin.style.borderColor.match(/\d+/g).map(Number);
  };
  for(const min of [.16,...Object.values(moves).map(m=>1/m.hits)]){
    const [r,g]=paint(1,min),[red,green]=paint(min,min);
    assert.ok(r>g&&red<green);
    assert.deepEqual(paint(1,min).slice(0,2),[r,g]);
  }
});