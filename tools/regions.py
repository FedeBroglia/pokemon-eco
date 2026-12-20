"""Build Johto + Hoenn offline tables. Run from the repository root with
python tools/regions.py <PokeAPI data/v2/csv> "<Downloaded assets>".
Source for numeric records: https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv
Only local supplied sheets are read. Run tools/import-assets.cjs after this.
"""
import csv
import json
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

source, library = map(Path, sys.argv[1:])
design = json.loads(Path('tools/regional-habitats.json').read_text(encoding='utf8'))
ids = range(152, 387)


def rows(table):
    with (source / (table + '.csv')).open(encoding='utf8', newline='') as f:
        yield from csv.DictReader(f)


def index(table):
    return {int(r['id']): r for r in rows(table)}


def lookup(table):
    return {k: r['identifier'] for k, r in index(table).items()}


def group(table, field, convert):
    values = defaultdict(list)
    for row in rows(table):
        i = int(row[field])
        if i in ids:
            values[i].append(convert(row))
    return values


def words(s):
    return [] if s == '—' else s.split()


pokes = index('pokemon')
species = index('pokemon_species')
names = {int(r['pokemon_species_id']): r for r in rows('pokemon_species_names') if r['local_language_id'] == '9'}
colors, growth, shapes, habitats, types, abilities, eggs, moves = map(lookup, (
    'pokemon_colors','growth_rates','pokemon_shapes','pokemon_habitats','types','abilities','egg_groups','moves'))
stats = group('pokemon_stats','pokemon_id',lambda r: (int(r['stat_id']),int(r['base_stat'])))
typing = group('pokemon_types','pokemon_id',lambda r: (int(r['slot']),types[int(r['type_id'])].title()))
ability = group('pokemon_abilities','pokemon_id',lambda r: dict(
    name=abilities[int(r['ability_id'])].replace('-', ' ').title(), hidden=r['is_hidden']=='1'))
egg = group('pokemon_egg_groups','species_id',lambda r: eggs[int(r['egg_group_id'])].title())
fields = defaultdict(set)
learn = defaultdict(list)
for r in rows('pokemon_moves'):
    i = int(r['pokemon_id'])
    if i not in ids or int(r['version_group_id']) > 11:
        continue
    m = moves[int(r['move_id'])].replace('-', '_')
    if m in ('cut','rock_smash','headbutt','sweet_scent','flash','dig'):
        fields[m].add(i)
    if r['version_group_id']=='11' and r['pokemon_move_method_id']=='1':
        learn[i].append((max(1,int(r['level'])),m))

parents = {i: int(r['evolves_from_species_id'] or 0) for i,r in species.items()}
rules = defaultdict(list)
for r in rows('pokemon_evolution'):
    i = int(r['evolved_species_id'])
    parent = parents[i]
    if i>386 or int(r['version_group_id'])>7 or (i<152 and parent<152) or i==292:
        continue
    rule = dict(to=i)
    if r['minimum_level']:
        rule['level'] = int(r['minimum_level'])
    if r['minimum_happiness']:
        rule['friendship'] = 160
    if r['time_of_day']:
        rule['time'] = r['time_of_day']
    if r['trigger_item_id']:
        rule['stone'] = {'80':'sun','81':'moon','84':'water','85':'leaf'}[r['trigger_item_id']]
    if r['held_item_id']:
        rule.update(trade=True, held={'198':'kings_rock','210':'metal_coat','212':'dragon_scale',
                                      '229':'up_grade','203':'deep_sea_tooth','204':'deep_sea_scale'}[r['held_item_id']])
    if i==350:
        rule['item']='prism_scale'
    if parent==236:
        rule['balance']=int(r['relative_physical_stats'])
    if parent==265:
        rule['branch']=i
    assert len(rule)>1, i
    rules[parent].append(rule)

roster = {}
for biomes, places, tags, members in design['habitats']:
    for i, rarity in members:
        sp = species[i]
        p = pokes[i]
        stage = 1
        ancestor = parents[i]
        while ancestor and ancestor <= 386:
            if species[ancestor]['is_baby']!='1':
                stage += 1
            ancestor = parents[ancestor]
        is_star = i in design['hooks']['Star only']
        assert is_star == (sp['is_legendary']=='1' or sp['is_mythical']=='1')
        assert i not in roster and len(stats[i])==6 and typing[i] and ability[i]
        roster[i] = dict(id=i,name=names[i]['name'],genus=names[i]['genus'],stage=0 if is_star else min(3,stage),
            types=[v for k,v in sorted(typing[i])],heightDm=int(p['height']),weightHg=int(p['weight']),
            baseXp=int(p['base_experience']),captureRate=int(sp['capture_rate']),genderRate=int(sp['gender_rate']),
            baseHappiness=int(sp['base_happiness']),hatchCycles=int(sp['hatch_counter']),eggGroups=egg[i],
            growthRate=growth[int(sp['growth_rate_id'])],color=colors[int(sp['color_id'])],
            shape=shapes[int(sp['shape_id'])],apiHabitat=habitats.get(int(sp['habitat_id'] or 0),''),
            stats=dict(zip(['hp','attack','defense','special-attack','special-defense','speed'],[v for k,v in sorted(stats[i])])),
            abilities=ability[i], mythical=sp['is_mythical']=='1',legendary=sp['is_legendary']=='1',
            biomes=words(biomes),osm=words(places),tags=words(tags),rarity='ultra_rare' if rarity=='special' else rarity,
            learn=sorted(learn[i]))
assert sorted(roster)==list(ids)
assert all(i==292 or not parents[i] or parents[i]>386 or any(r['to']==i for r in rules[parents[i]]) for i in ids)


def animation(folder):
    tree=ET.parse(library/'pmd-sprites'/'sprite'/folder/'AnimData.xml')
    anims={}
    for a in tree.findall('Anims/Anim'):
        name=a.findtext('Name')
        if a.findtext('CopyOf'):
            anims[name]=dict(copyOf=a.findtext('CopyOf'))
        else:
            anims[name]=dict(w=int(a.findtext('FrameWidth')),h=int(a.findtext('FrameHeight')),
                             d=[int(d.text) for d in a.findall('Durations/Duration')])
    return dict(shadow=int(tree.findtext('ShadowSize')),anims=anims)


anims={str(i):animation(f'{i:04}') for i in ids}
for form in ('0001','0002','0003'):
    anims['0351/'+form]=animation('0351/'+form)
tables=dict(roster=[roster[i] for i in ids], rules=rules, fields={k:sorted(v) for k,v in fields.items()},
            hooks=design['hooks'], anims=anims)
Path('js/data/regions.js').write_text('// Generated by tools/regions.py from PokéAPI and supplied PMD metadata.\n'
    +'window.PokeEco.Regions = '+json.dumps(tables,ensure_ascii=False,separators=(',',':')).replace('},{"id":','},\n{"id":')+';\n',encoding='utf8')
print(len(roster),'species,',sum(map(len,rules.values())),'new evolution links')
