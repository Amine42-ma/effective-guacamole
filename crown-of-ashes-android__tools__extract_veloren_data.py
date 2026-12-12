#!/usr/bin/env python3
"""Generate www/data.js from a Veloren repository dump (repomix .txt) or checkout.
Veloren (c) the Veloren contributors, GPL-3.0. Usage: extract_veloren_data.py <dump.txt> <out.js>"""
import re, sys, json, collections
src, out = sys.argv[1], sys.argv[2]
t = open(src, encoding='utf-8', errors='replace').read()
parts = re.split(r'\n={48}\nFILE: (.+?)\n={48}\n', t)
F = {parts[i]: parts[i+1] for i in range(1, len(parts), 2)}

KEYS = ['damage','range','angle','knockback','buildup_duration','swing_duration','recover_duration',
        'energy_cost','projectile_speed','radius','heal','max_range','duration']
def nums(s):
    d = {}
    for k in KEYS:
        m = re.search(r'\b'+k+r':\s*(?:Some\()?(-?[\d.]+)', s)
        if m: d[k] = float(m.group(1))
    d['strikes'] = max(1, len(re.findall(r'buildup_duration', s)))
    d['dmgs'] = [float(x) for x in re.findall(r'\bdamage:\s*(?:Some\()?([\d.]+)', s)][:4]
    return d

def ab(path):
    s = F.get('assets/common/abilities/'+path+'.ron')
    return nums(s) if s else {}

MOVES = {  # weapon kind -> (primary file, secondary file)
 'Sword':('swordsimple/doublestrike','swordsimple/dash'),
 'Axe':('axesimple/doublestrike','axe/cleave'),
 'Hammer':('hammersimple/doublestrike','hammer/earthshaker'),
 'Dagger':('daggersimple/singlestrike','dagger/tempbasic'),
 'Bow':('bow/arrow_shot','bowsimple/basic'),
 'Staff':('staffsimple/firebomb','staffsimple/flamethrower'),
 'Sceptre':('sceptre/lifestealbeam','sceptre/healingaura'),
 'Shield':('shield/singlestrike','shield/basic_guard'),
}
moves = {k:[ab(a), ab(b)] for k,(a,b) in MOVES.items()}

AR = dict(x.split('=') for x in """Alligator=تمساح أمريكي;Antlion=أسد النمل;Asp=أفعى الصل;Basilisk=البازليسق;Batfox=ثعلب الخفاش;Black Widow=الأرملة السوداء;Cactid=صبّار حي;Cave Salamander=سمندل الكهوف;Cave Spider=عنكبوت الكهوف;Crocodile=تمساح;Deadwood=خشب ميت;Goblin Chucker=قاذف الغوبلن;Goblin Ruffian=بلطجي غوبلن;Goblin Thug=سفّاح غوبلن;Green Legoom=ليغوم أخضر;Hakulaq=هاكولاك;Horn Beetle=خنفساء قرنية;Hydra=هيدرا;Hyena=ضبع;Irrwurz=إيروورز;Lavadrake=تنين الحمم;Maneater=آكل البشر;Monitor=ورل;Mossdrake=تنين الطحلب;Ochre Legoom=ليغوم مغرة;Purple Legoom=ليغوم أرجواني;Red Legoom=ليغوم أحمر;Reefsnapper=كاسر الشعاب;Rocksnapper=كاسر الصخور;Rootsnapper=كاسر الجذور;Sandshark=قرش الرمال;Sea Crocodile=تمساح البحر;Stag Beetle=خنفساء أيّلية;Tarantula=رتيلاء;Umber Legoom=ليغوم بنّي;Weevil=سوسة;Akhlut=أخلوت;Bear=دبّ;Bonerattler=مطقطق العظام;Bristleback=أشعث الظهر;Dreadhorn=قرن الرعب;Frostfang=ناب الصقيع;Grolgar=غرولغار;Icedrake=تنين الجليد;Male Lion=أسد;Ngoubou=نغوبو;Roshwalr=روشوالر;Roshwalr Boss=زعيم الروشوالر;Saber=نمر سيفي;Snow Leopard=نمر الثلج;Tarasque=التاراسك;Tiger=نمر;Wolf=ذئب;Archaeos=أركيوس;Axebeak=منقار الفأس;Blue Oni=أوني أزرق;Cave Troll=غول الكهوف;Cloudwyvern=وايفرن السحاب;Cockatrice=الديك الأفعواني;Cyclops=سيكلوب;Dodarock=دودا صخري;Dullahan=دولاهان;Flamewyvern=وايفرن اللهب;Frostwyvern=وايفرن الصقيع;Mighty Saurok=ساوروك جبّار;Mountain Troll=غول الجبال;Ntouka=نتوكا;Occult Saurok=ساوروك خفي;Odonto=أودونتو;Ogre=غول;Phoenix=العنقاء;Red Oni=أوني أحمر;Roc=الرخّ;Sand Raptor=سارق الرمال;Seawyvern=وايفرن البحر;Sly Saurok=ساوروك ماكر;Snow Raptor=سارق الثلج;Sunlizard=سحلية الشمس;Swamp Troll=غول المستنقع;Tursus=تورسوس;Wealdwyvern=وايفرن الغابة;Wendigo=ويندغو;Werewolf=المستذئب;Wood Raptor=سارق الغابة;Yale=ييل;Malachite Axe=فأس الملاكيت;Parashu=باراشو;Notched Axe=فأس مشرّم;Sagitta=ساغيتا;Uneven Bow=قوس معوج;Velorite Bow=قوس فيلوريت;Suspicious Paper Knife=سكين ورق مريب;Magical Cultist Dagger=خنجر الطائفة السحري;Rusty Dagger=خنجر صدئ;Burnt Drumstick=عصا طبل محترقة;Magical Cultist Warhammer=مطرقة الطائفة السحرية;Flimsy Hammer=مطرقة واهنة;Crude Mallet=مدقّة خشنة;Mjolnir=ميولنير;Sturdy Old Hammer=مطرقة قديمة متينة;Amethyst Staff=صولجان الجمشت;Belzeshrub the Broom God=بلزشراب إله المكنسة;Caduceus=الكادوسيوس;The Root of Evil=جذر الشر;Velorite Sceptre=صولجان فيلوريت;Naturalist Walking Stick=عصا الطبيعي;Cultist Staff=عصا الطائفة;Laevateinn=لايفاتين;Humble Stick=عصا متواضعة;Gnarled Rod=قضيب معقّد;Caladbolg=كالادبولغ;Magical Cultist Greatsword=سيف الطائفة العظيم;Frost Cleaver=ساطور الصقيع;Frost Saw=منشار الصقيع;Damaged Greatsword=سيف عظيم متضرر;Damaged Gladius=غلاديوس متضرر""".split(';'))

QUAL = {'Low':0,'Common':1,'Moderate':2,'High':3,'Epic':4,'Legendary':5,'Artifact':6,'Debug':6}
weapons = []
for f, s in sorted(F.items()):
    if not f.startswith('assets/common/items/weapons/') or not f.endswith('.ron'): continue
    kind = re.search(r'kind:\s*(\w+),\s*hands:\s*(\w+)', s)
    st = re.search(r'stats:\s*\((.*?)\)', s, re.S)
    nm = re.search(r'legacy_name:\s*"(.*?)"', s)
    if not (kind and st and nm): continue
    k, hands = kind.groups()
    if k in ('Pick','Farming','Shovel','Debug','Empty','Throwable','Natural','Instrument','Tool','Hoe','Rake','Axe') and 'axe/' not in f: 
        if k not in ('Axe',): continue
    if k == 'Sword' and 'sword_1h' in f: k = 'Sword'
    if k not in MOVES or k == 'Shield' or 'golf' in f: continue
    g = lambda key, d=1.0: float(re.search(key+r':\s*([\d.]+)', st.group(1)).group(1)) if re.search(key+r':\s*([\d.]+)', st.group(1)) else d
    q = re.search(r'quality:\s*(\w+)', s)
    weapons.append([nm.group(1), k, hands, QUAL.get(q.group(1),1) if q else 1,
        round(g('power'),3), round(g('speed'),3), round(g('range'),3), round(g('effect_power'),3), round(g('energy_efficiency'),3)])

# creatures: name/tier come from the previous data.js (kept), body archetype from loot-table family
old = json.loads(re.search(r'=(\{.*\});?\s*$', open(sys.argv[3]).read(), re.S).group(1)) if len(sys.argv) > 3 else {'c':[]}
tier = {n:t for n,t in old['c']}
creatures = []
for f, s in sorted(F.items()):
    m = re.match(r'assets/common/entity/wild/(aggressive|peaceful)/([^/]+)\.ron$', f)
    if not m: continue
    lt = re.search(r'LootTable\("([\w.]+)"\)', s)
    arch = lt.group(1).split('.')[-2] if lt else 'quad_medium'
    name = m.group(2).replace('_',' ').title()
    if m.group(1) != 'aggressive' or name not in tier: continue
    creatures.append([name, tier[name], arch, AR.get(name, name)])
for w in weapons: w.append(AR.get(w[0], w[0]))
data = {'w':weapons,'m':moves,'c':creatures}
open(out,'w',encoding='utf-8').write('/* Generated by tools/extract_veloren_data.py from Veloren (GPL-3.0). */\nconst D='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(weapons),'weapons',len(creatures),'creatures')
