'use strict';
/* Crown of Ashes — core gameplay. Weapon/creature data derived from Veloren (GPL-3.0). */
const $ = id => document.getElementById(id);
const R = Math.random;
const DM = 3.4, NSHARD = 9;
const WEAP = D.w.map(a => ({ n: a[0], kind: a[1], hands: a[2], q: a[3], pw: a[4], sp: a[5], rg: a[6], ep: a[7], ee: a[8], ar: a[9] }));
const CRE = D.c.map(a => ({ n: a[0], tier: a[1], arch: a[2], ar: a[3] }));
const KIND_AR = { Sword: 'سيف', Axe: 'فأس', Hammer: 'مطرقة', Dagger: 'خنجر', Bow: 'قوس', Staff: 'عصا نارية', Sceptre: 'صولجان' };
const RANGED = new Set(['Goblin Chucker', 'Cockatrice', 'Flamewyvern', 'Frostwyvern', 'Cloudwyvern', 'Seawyvern', 'Wealdwyvern', 'Icedrake', 'Lavadrake', 'Phoenix', 'Hakulaq']);
const SKILLS = [['hp', 'الحيوية', '+12 صحة لكل مستوى'], ['st', 'التحمّل', '+10 طاقة وتعافٍ أسرع'], ['dmg', 'القوة', '+8% ضرر'], ['spd', 'الرشاقة', '+4% سرعة الحركة'], ['roll', 'المراوغة', 'تدحرج أرخص'], ['vamp', 'امتصاص الحياة', 'استرجاع 2% من الضرر']];
const START_W = WEAP.findIndex(w => w.n === 'Damaged Gladius');

let P, MOBS = [], PROJ = [], DROPS = [], PARTS = [], FLOATS = [], S = { run: false, t: 0, tod: .38, boss: null, bossDone: false, bossSpawned: false, kills: 0, nid: 1, msgT: 0 };
const CFG = { q: 1, sound: true, sens: 1 };
const IN = { x: 0, y: 0, atk: false, keys: {} };
let rd, env, vp = new Float32Array(16), camPos = [0, 0, 0], tps = true, nightF = 0, curBiome = 0;
const dyn = new Builder(8192), trans = new Builder(2048), waterB = new Builder(16);

const wpn = () => WEAP[P.inv[P.wi]];
const night = () => 1 - smooth(-.1, .22, Math.sin((S.tod - .25) * TAU));
const xpNeed = l => Math.floor(40 * Math.pow(l, 1.45));
const maxHp = () => 100 + P.sk.hp * 12 + (P.lvl - 1) * 5;
const maxSt = () => 100 + P.sk.st * 10;

function newPlayer() {
  return { x: 0, y: SEA + 5, z: 9, vy: 0, yaw: 0, pit: -.2, my: 0, hp: 100, st: 100, xp: 0, lvl: 1, sp: 0, sk: { hp: 0, st: 0, dmg: 0, spd: 0, roll: 0, vamp: 0 },
    inv: [START_W], wi: 0, air: false, glide: false, roll: 0, act: null, combo: 0, comboT: 0, cd: 0, ph: 0, mv: 0, sw: -1, hurtT: 0, kx: 0, kz: 0, stT: 0, dead: false, got: 0, rollDx: 0, rollDz: 0, skCd: 0, fall: 0, beam: 0 };
}

/* ---------- messages / feedback ---------- */
function say(t, d = 4.5) { const m = $('msg'); m.textContent = t; m.classList.add('on'); clearTimeout(say.k); say.k = setTimeout(() => m.classList.remove('on'), d * 1000); }
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }
function float(x, y, z, txt, col = '#fff', big = false) { FLOATS.push({ x, y, z, txt, t: 0, col, big }); if (FLOATS.length > 40) FLOATS.shift(); }
function burst(x, y, z, n, col, sp = 4, em = true, sz = .18) {
  for (let i = 0; i < n && PARTS.length < 260; i++) { const a = R() * TAU, u = R() * sp; PARTS.push({ x, y, z, vx: Math.cos(a) * u, vy: R() * sp, vz: Math.sin(a) * u, life: .5 + R() * .5, max: 1, sz: sz * (.6 + R() * .8), c: col, em }); }
}

/* ---------- movement / terrain ---------- */
const groundAt = (x, z) => hAt(x, z);
function blocked(x, z, y, r) {
  if (x < -HALF + 3 || x > HALF - 3 || z < -HALF + 3 || z > HALF - 3) return true;
  const h = hAt(x, z); if (h < SEA - 1.5 || h > y + 1.45) return true;
  return !!treeHit(x, z, r);
}
function tryMove(e, dx, dz, r) {
  if (!blocked(e.x + dx, e.z, e.y, r)) e.x += dx;
  if (!blocked(e.x, e.z + dz, e.y, r)) e.z += dz;
}

/* ---------- mobs ---------- */
function mkMob(cre, x, z, o = {}) {
  const tier = o.tier != null ? o.tier : cre.tier, [tpl, as] = ARCH[cre.arch] || ARCH.creature, k = TIERK[tier] * as * (o.k || 1);
  const g = 1 + S.gotScale * .1;
  const hp = [60, 150, 420][tier] * g * Math.max(.7, k / TIERK[tier]) * (o.hpm || 1);
  return { id: S.nid++, cre, name: cre.n, ar: cre.ar, tier, tpl, k, pal: mobPal(cre.n), x, z, y: hAt(x, z), yaw: R() * TAU, hp, max: hp,
    sp: [4.1, 5.3, 3.8][tier] * (o.spm || 1), dm: [7, 13, 26][tier] * (1 + S.gotScale * .06) * (o.dmm || 1), wd: [.5, .55, .85][tier], rad: .55 * k + .25, reach: 1.25 * k + 1.1,
    st: 'idle', t: R() * 3, atk: -1, ph: R() * 6, mv: 0, flash: 0, kx: 0, kz: 0, stun: 0, hurtT: 9, hx: x, hz: z, wx: x, wz: z, rng: RANGED.has(cre.n), fly: cre.arch === 'bird_large', boss: !!o.boss, camp: o.camp, did: false, shotT: 2 + R() * 2 };
}
S.gotScale = 0;
function spawnAround(n, dmin, dmax) {
  const g = Math.min(2, P.got / 4);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = dmin + R() * (dmax - dmin), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
    if (Math.abs(x) > HALF - 6 || Math.abs(z) > HALF - 6 || hAt(x, z) < SEA + 1) continue;
    const t = Math.min(2, Math.round(g + R() * .6 - .1)), pool = CRE.filter(c => c.tier <= t && (R() < .5 ? c.tier === t : true));
    const cre = pool[Math.floor(R() * pool.length)] || CRE[0];
    MOBS.push(mkMob(cre, x, z));
  }
}
function spawnCamp(s) {
  s.spawned = true;
  const n = 2 + Math.floor(s.i / 3) + (s.i > 5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = 7 + R() * 5, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
    const pool = CRE.filter(c => c.tier === s.tier), cre = pool[Math.floor(R() * pool.length)];
    MOBS.push(mkMob(cre, x, z, { camp: s.i, spm: 1 }));
  }
}

function hurtMob(e, dmg, o = {}) {
  if (e.hp <= 0) return;
  const crit = R() < .12 && !o.noCrit; if (crit) dmg *= 1.6;
  e.hp -= dmg; e.flash = 1; e.hurtT = 0; e.st = e.st === 'idle' ? 'chase' : e.st;
  if (o.kb && e.tier < 2 && !e.boss) { const a = Math.atan2(e.z - (o.fz != null ? o.fz : P.z), e.x - (o.fx != null ? o.fx : P.x)); e.kx += Math.cos(a) * o.kb; e.kz += Math.sin(a) * o.kb; }
  if (o.stun && !e.boss) e.stun = Math.max(e.stun, o.stun);
  if (o.stagger && e.tier < 2 && !e.boss && e.st === 'wind') { e.st = 'recover'; e.t = 0; e.atk = -1; }
  float(e.x, e.y + 2.2 * e.k, e.z, Math.round(dmg) + '', crit ? '#ffd24a' : '#fff', crit);
  if (P.sk.vamp) P.hp = Math.min(maxHp(), P.hp + dmg * .02 * P.sk.vamp);
  if (o.heal) P.hp = Math.min(maxHp(), P.hp + dmg * o.heal);
  Sfx.play('hit'); buzz(12); burst(e.x, e.y + 1.2 * e.k, e.z, 5, [1, .5, .3], 3);
  if (e.hp <= 0) killMob(e);
}
function killMob(e) {
  S.kills++; Sfx.play('die'); burst(e.x, e.y + e.k, e.z, 18, e.pal[0], 5, false, .28);
  addXp([10, 30, 90][e.tier] * (e.boss ? 20 : 1));
  const r = R();
  if (e.boss) { S.bossDone = true; S.boss = null; DROPS.push({ x: e.x, z: e.z, type: 'w', w: pickWeapon(6), t: 0 }); setTimeout(() => window.endingMenu && endingMenu(), 2200); }
  else if (r < .2 + e.tier * .05) { const wi = pickWeapon(e.tier); if (wi >= 0) DROPS.push({ x: e.x, z: e.z, type: 'w', w: wi, t: 0 }); }
  else if (r < .55) DROPS.push({ x: e.x, z: e.z, type: 'h', t: 0 });
  MOBS.splice(MOBS.indexOf(e), 1);
}
function pickWeapon(tier) {
  const qmax = [2, 4, 6, 6][tier] ?? 6, qmin = [0, 1, 3, 4][tier] ?? 4;
  const pool = WEAP.map((w, i) => i).filter(i => WEAP[i].q <= qmax && WEAP[i].q >= qmin && !P.inv.includes(i));
  return pool.length ? pool[Math.floor(R() * pool.length)] : -1;
}
function addXp(n) {
  P.xp += n;
  while (P.xp >= xpNeed(P.lvl)) { P.xp -= xpNeed(P.lvl); P.lvl++; P.sp++; P.hp = maxHp(); Sfx.play('lvl'); say('المستوى ' + P.lvl + ' — نقطة مهارة جديدة! (زر ✦)'); burst(P.x, P.y + 1, P.z, 24, [1, .85, .3], 5); }
}

/* ---------- player combat ---------- */
const dmgMul = () => 1 + P.sk.dmg * .08;
function facing() { return tps ? P.my : P.yaw; }
function aimAssist(range) {
  let best = null, bd = 1e9; const ang = P.yaw;
  for (const e of MOBS) {
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > range + e.rad) continue;
    const da = Math.abs(((Math.atan2(-dx, -dz) - ang + Math.PI * 3) % TAU) - Math.PI); if (da > 1.3) continue;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function face() { const t = aimAssist(9); P.my = t ? Math.atan2(-(t.x - P.x), -(t.z - P.z)) : P.yaw; }
function cone(range, half, fn) {
  const f = P.my, fx = -Math.sin(f), fz = -Math.cos(f); let n = 0;
  for (const e of MOBS.slice()) {
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || .01;
    if (d > range + e.rad) continue;
    if (half < Math.PI && (dx * fx + dz * fz) / d < Math.cos(half) && d > e.rad + .8) continue;
    fn(e); n++;
  }
  return n;
}
function act(dur, evs, o = {}) { P.act = { t: 0, dur, evs, i: 0, mul: o.mul ?? .45, pose: o.pose || 'swing' }; }

function primary() {
  if (P.act || P.dead || P.roll > 0 || P.air && P.glide) return;
  const w = wpn(), m = D.m[w.kind][0], n = P.comboT > 0 ? P.combo : 0, strikes = Math.min(m.strikes || 1, 3);
  const spd = clamp(w.sp * 1.15, .75, 1.6), bu = (m.buildup_duration || .3) / spd, sw = (m.swing_duration || .1) / spd, rc = (m.recover_duration || .3) * .5 / spd;
  const dmgs = m.dmgs.length ? m.dmgs : [m.damage || 5], base = dmgs[n % dmgs.length] * w.pw * DM * dmgMul();
  P.combo = (n + 1) % strikes; P.comboT = bu + sw + rc + .7;
  face();
  const k = w.kind;
  if (k === 'Bow') {
    act(bu + rc + .1, [{ t: bu, fn: () => { const sp = Math.min(60, (m.projectile_speed || 80) * .6); shoot(sp, base * 1.1, 'arrow'); Sfx.play('shoot'); } }], { pose: 'cast', mul: .6 });
  } else if (k === 'Staff') {
    act(bu + rc + .1, [{ t: bu, fn: () => { shoot(34, base * 1.15, 'fire', 3.2); Sfx.play('fire'); } }], { pose: 'cast', mul: .6 });
  } else if (k === 'Sceptre') {
    act(.45 / spd, [{ t: .14, fn: () => {
      const t = aimAssist(14); Sfx.play('fire');
      if (t) { P.my = Math.atan2(-(t.x - P.x), -(t.z - P.z)); hurtMob(t, base * .95, { heal: .25, noCrit: true }); for (let i = 0; i < 6; i++) PARTS.push({ x: lerp(P.x, t.x, i / 6), y: lerp(P.y + 1.6, t.y + 1.2, i / 6), z: lerp(P.z, t.z, i / 6), vx: 0, vy: .3, vz: 0, life: .25, max: 1, sz: .16, c: [.4, 1, .5], em: true }); }
    } }], { pose: 'cast', mul: .6 });
  } else {
    const range = (m.range || 3.5) * w.rg + 1, half = clamp((m.angle || 50) / 2 + 25, 40, 180) * Math.PI / 180;
    const wide = k === 'Hammer' ? 1.15 : 1;
    act(bu + sw + rc, [{ t: bu + sw * .5, fn: () => {
      Sfx.play('swing'); P.sw2 = 1;
      let hit = cone(range * wide, half, e => hurtMob(e, base, { kb: (m.knockback || 4) * .35 + (k === 'Hammer' ? 1.5 : 0), stagger: n % 2 === 1 || k === 'Hammer', fx: P.x, fz: P.z }));
      if (hit) { P.st = Math.min(maxSt(), P.st + 6 * hit); P.stT = .4; }
    } }]);
    // lunge a bit forward on swings
    P.kx += -Math.sin(P.my) * 3; P.kz += -Math.cos(P.my) * 3;
  }
}

function shoot(speed, dmg, type, aoe = 0, o = {}) {
  const f = P.my, p = P.pit * .5, dx = -Math.sin(f) * Math.cos(p), dy = Math.sin(p) * .5, dz = -Math.cos(f) * Math.cos(p);
  PROJ.push({ x: P.x + dx * .8, y: P.y + 1.5, z: P.z + dz * .8, vx: dx * speed, vy: dy * speed + (type === 'arrow' ? 1.2 : 0), vz: dz * speed, life: 2.2, dmg, fr: true, type, aoe, pierce: !!o.pierce, hit: [], kb: o.kb || 2 });
}

function skill() {
  if (P.act || P.dead || P.roll > 0 || P.skCd > 0) return;
  const w = wpn(), k = w.kind, m = D.m[k][1], dm = (m.dmgs && m.dmgs.length ? Math.max(...m.dmgs) : m.damage || 8) * w.pw * DM * dmgMul();
  const cost = { Sword: 25, Axe: 22, Hammer: 35, Dagger: 14, Bow: 22, Staff: 30, Sceptre: 40 }[k];
  if (P.st < cost) { say('الطاقة غير كافية'); return; }
  P.st -= cost; P.stT = 1; face(); P.skCd = { Sword: 2, Axe: 2.5, Hammer: 4, Dagger: 1.2, Bow: 2.5, Staff: 3, Sceptre: 8 }[k];
  const fx = -Math.sin(P.my), fz = -Math.cos(P.my);
  switch (k) {
    case 'Sword': // dash through enemies
      act(.4, [{ t: 0, fn: () => { P.roll = .22; P.rollDx = fx; P.rollDz = fz; P.dashing = true; Sfx.play('roll'); } }, ...[.05, .1, .15, .2].map(t => ({ t, fn: () => cone(2.6, Math.PI, e => { if (!e.dashHit || e.dashHit !== P.skCd) { e.dashHit = P.skCd; hurtMob(e, dm * .6, { kb: 2.5, stagger: true }); } }) }))], { mul: 0 }); break;
    case 'Axe':
      act(.75, [{ t: .3, fn: () => { Sfx.play('swing'); cone(5.4, 1.3, e => hurtMob(e, dm * 1.1, { kb: 4, stagger: true })); burst(P.x + fx * 2.5, P.y + 1, P.z + fz * 2.5, 10, [.9, .9, 1], 4); } }]); break;
    case 'Hammer':
      act(1.0, [{ t: .55, fn: () => { Sfx.play('boom'); buzz(60); cone(6.3, Math.PI, e => hurtMob(e, dm * 1.15, { kb: 8, stun: 1.6, stagger: true })); ring(P.x, P.z, 6.3, [1, .8, .4]); } }], { mul: .1 }); break;
    case 'Dagger':
      act(.45, [{ t: 0, fn: () => { P.kx += fx * 7; P.kz += fz * 7; } }, { t: .15, fn: () => { Sfx.play('swing'); cone(3.6, .6, e => hurtMob(e, dm * 2.2, { kb: 1, noCrit: false })); } }], { mul: .3 }); break;
    case 'Bow':
      act(.95, [{ t: .7, fn: () => { shoot(72, dm * 2.4, 'arrow', 0, { pierce: true, kb: 6 }); Sfx.play('shoot'); } }], { pose: 'cast', mul: .3 }); break;
    case 'Staff':
      act(1.45, [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ t: .25 + i * .15, fn: () => { Sfx.play('fire'); cone(9, .5, e => hurtMob(e, dm * .5, { noCrit: true })); for (let j = 0; j < 4; j++) PARTS.push({ x: P.x + fx * 1.2, y: P.y + 1.5, z: P.z + fz * 1.2, vx: fx * (6 + R() * 4) + (R() - .5) * 2, vy: R() * 1.2, vz: fz * (6 + R() * 4) + (R() - .5) * 2, life: .45, max: 1, sz: .3, c: [1, .4 + R() * .3, .1], em: true }); } })), { pose: 'cast', mul: .35 }); break;
    case 'Sceptre':
      act(.7, [{ t: .25, fn: () => { P.hp = Math.min(maxHp(), P.hp + maxHp() * .32); Sfx.play('heal'); ring(P.x, P.z, 4, [.4, 1, .5]); burst(P.x, P.y + 1, P.z, 18, [.4, 1, .5], 3); float(P.x, P.y + 2.6, P.z, '+' + Math.round(maxHp() * .32), '#7dff9a'); cone(4.5, Math.PI, e => hurtMob(e, dm * .6, { kb: 3, noCrit: true })); } }], { pose: 'cast' }); break;
  }
}
function ring(x, z, r, col) { for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; PARTS.push({ x: x + Math.cos(a) * r * .3, y: hAt(x, z) + .3, z: z + Math.sin(a) * r * .3, vx: Math.cos(a) * r * 1.6, vy: .4, vz: Math.sin(a) * r * 1.6, life: .45, max: 1, sz: .25, c: col, em: true }); } }

function roll() {
  const cost = Math.max(10, 25 - P.sk.roll * 3);
  if (P.dead || P.roll > 0 || P.st < cost || P.air) return;
  if (P.act) { if (P.act.t < P.act.dur * .55) return; P.act = null; P.sw = -1; }
  P.st -= cost; P.stT = .9; P.roll = .38;
  let dx = IN.x * Math.cos(P.yaw) + IN.y * Math.sin(P.yaw), dz = -IN.x * Math.sin(P.yaw) + IN.y * Math.cos(P.yaw), l = Math.hypot(dx, dz);
  if (l < .1) { dx = -Math.sin(P.my); dz = -Math.cos(P.my); l = 1; }
  P.rollDx = dx / l; P.rollDz = dz / l; P.my = Math.atan2(-P.rollDx, -P.rollDz); Sfx.play('roll'); burst(P.x, P.y + .2, P.z, 6, [.7, .65, .55], 2, false);
}
function jump() {
  if (P.dead) return;
  if (!P.air) { P.vy = 9.5; P.air = true; P.glide = false; }
  else if (!P.glide && P.vy < 2) { P.glide = true; say('الطيران الشراعي — اضغط قفز مجددًا للإنهاء', 2); }
  else P.glide = false;
}
function swapWeapon() { if (P.dead || P.inv.length < 2) return; P.wi = (P.wi + 1) % P.inv.length; P.combo = 0; const w = wpn(); say(w.ar + ' — ' + KIND_AR[w.kind] + ' [' + QNAME[w.q] + ']', 2.5); Sfx.play('ui'); }

function hurtPlayer(d, sx, sz) {
  if (P.dead || P.roll > 0) return false;
  d = Math.max(1, d); P.hp -= d; P.hurtT = .35; Sfx.play('hurt'); buzz(40);
  const a = Math.atan2(P.z - sz, P.x - sx); P.kx += Math.cos(a) * 3.5; P.kz += Math.sin(a) * 3.5;
  float(P.x, P.y + 2.4, P.z, '-' + Math.round(d), '#ff5a4a');
  if (P.act && P.act.pose === 'swing' && d > 10) { P.act = null; P.sw = -1; }
  if (P.hp <= 0) { P.hp = 0; P.dead = true; S.run = false; Sfx.play('die'); setTimeout(() => window.deadMenu && deadMenu(), 900); }
  return true;
}

/* ---------- update ---------- */
function updatePlayer(dt) {
  const p = P; p.cd -= dt; p.comboT -= dt; p.skCd -= dt; p.hurtT -= dt; p.stT -= dt;
  const kd = k => IN.keys[k];
  let ix = IN.x + (kd('d') ? 1 : 0) - (kd('a') ? 1 : 0), iy = IN.y + (kd('s') ? 1 : 0) - (kd('w') ? 1 : 0);
  if (kd('arrowleft')) p.yaw += 2 * dt; if (kd('arrowright')) p.yaw -= 2 * dt; if (kd('arrowup')) p.pit = Math.min(.8, p.pit + dt); if (kd('arrowdown')) p.pit = Math.max(-1.2, p.pit - dt);
  const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  if (p.st < maxSt() && p.stT <= 0 && !p.act) p.st = Math.min(maxSt(), p.st + (20 + p.sk.st * 4) * dt);
  if (IN.atk && !p.act) primary();
  /* action timeline */
  let mul = 1;
  if (p.act) {
    const a = p.act; a.t += dt; mul = a.mul;
    while (a.i < a.evs.length && a.t >= a.evs[a.i].t) a.evs[a.i++].fn();
    p.sw = a.t / a.dur; if (a.t >= a.dur) { p.act = null; p.sw = -1; }
    p.swPose = a.pose;
  } else p.sw = -1;
  const sw = 1 + p.sk.spd * .04, base = 6.4 * sw;
  let vx = 0, vz = 0;
  if (p.roll > 0) { p.roll -= dt; const s = p.dashing ? 28 : 13; vx = p.rollDx * s; vz = p.rollDz * s; if (p.roll <= 0) p.dashing = false; }
  else if (p.glide) { const f = [-Math.sin(p.yaw), -Math.cos(p.yaw)]; vx = f[0] * 10 + (ix * Math.cos(p.yaw)) * 3; vz = f[1] * 10 + (-ix * Math.sin(p.yaw)) * 3; p.my = p.yaw; }
  else {
    vx = (ix * Math.cos(p.yaw) + iy * Math.sin(p.yaw)) * base * mul; vz = (-ix * Math.sin(p.yaw) + iy * Math.cos(p.yaw)) * base * mul;
    if (il > .15 && !p.act) { const ta = Math.atan2(-vx, -vz); let d = ((ta - p.my + Math.PI * 3) % TAU) - Math.PI; p.my += d * Math.min(1, 14 * dt); }
    if (!tps && !p.act) p.my = p.yaw;
  }
  if (p.air === false && hAt(p.x, p.z) < SEA) { vx *= .6; vz *= .6; }
  vx += p.kx; vz += p.kz; p.kx *= Math.max(0, 1 - 9 * dt); p.kz *= Math.max(0, 1 - 9 * dt);
  tryMove(p, vx * dt, vz * dt, .45);
  p.mv = Math.min(1, Math.hypot(vx, vz) / 6) * (p.air ? 0 : 1); p.ph += dt * (6 + Math.hypot(vx, vz) * .8) * (p.mv > .05 ? 1 : 0);
  /* vertical */
  const g = hAt(p.x, p.z);
  if (!p.air) {
    if (g > p.y) p.y = Math.min(g, p.y + 16 * dt); else if (g < p.y - .6) { p.air = true; p.vy = 0; } else p.y = g;
  }
  if (p.air) {
    if (p.glide) p.vy = Math.max(p.vy - 8 * dt, -2.4); else p.vy -= 26 * dt;
    p.y += p.vy * dt;
    if (p.y <= g) { if (p.vy < -22 && !p.glide) hurtPlayer((-p.vy - 22) * 4, p.x, p.z); p.y = g; p.vy = 0; p.air = false; p.glide = false; burst(p.x, p.y + .1, p.z, 4, [.7, .65, .55], 2, false); }
  }
  p.y = Math.max(p.y, 0);
  if (p.hp < maxHp() && S.t % 1 < dt) p.hp = Math.min(maxHp(), p.hp + .6);
}

function updateMobs(dt) {
  const night1 = nightF, A = (e) => (e.tier ? 20 : 15) * (1 + night1 * .4);
  for (const e of MOBS.slice()) {
    const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || .01;
    e.hurtT += dt; e.flash = Math.max(0, e.flash - dt * 4);
    if (d > 150 && !e.camp && !e.boss) { MOBS.splice(MOBS.indexOf(e), 1); continue; }
    if (d > 95 && !e.boss) { e.y = hAt(e.x, e.z); continue; }
    let mvx = 0, mvz = 0, moving = false;
    if (e.stun > 0) { e.stun -= dt; e.st = e.st === 'wind' ? 'recover' : e.st; e.atk = -1; }
    else switch (e.st) {
      case 'idle':
        e.t -= dt; if (e.t <= 0) { e.t = 2 + R() * 4; const a = R() * TAU; e.wx = e.hx + Math.cos(a) * 6; e.wz = e.hz + Math.sin(a) * 6; }
        { const wx = e.wx - e.x, wz = e.wz - e.z, wl = Math.hypot(wx, wz); if (wl > 1) { mvx = wx / wl * e.sp * .35; mvz = wz / wl * e.sp * .35; e.yaw = Math.atan2(-wx, -wz); moving = true; } }
        if (!P.dead && d < A(e)) { e.st = 'chase'; if (e.boss) say('«' + e.ar + '» يستيقظ!'); }
        break;
      case 'chase': {
        e.yaw = Math.atan2(-dx, -dz);
        if (P.dead) { e.st = 'idle'; break; }
        if (d > 70 && !e.boss) { e.st = 'idle'; break; }
        e.shotT -= dt;
        if (e.rng && d < 18) {
          if (d > 12) { mvx = dx / d * e.sp; mvz = dz / d * e.sp; moving = true; } else if (d < 7) { mvx = -dx / d * e.sp * .8; mvz = -dz / d * e.sp * .8; moving = true; }
          if (e.shotT <= 0 && d < 17) { e.st = 'wind'; e.t = 0; e.did = false; e.shotT = 2.6 + R() * 1.5; }
        } else if (d > e.reach) { mvx = dx / d * e.sp; mvz = dz / d * e.sp; moving = true; }
        else { e.st = 'wind'; e.t = 0; e.did = false; }
        break; }
      case 'wind': {
        e.t += dt; e.yaw = Math.atan2(-dx, -dz);
        const wd = e.boss ? 1.0 : e.wd; e.atk = Math.min(1, e.t / (wd + .3));
        if (!e.did && e.t >= wd) {
          e.did = true;
          if (e.rng && d > e.reach * 1.5) { PROJ.push({ x: e.x, y: e.y + 1.5 * e.k, z: e.z, vx: dx / d * 20, vy: 1.5, vz: dz / d * 20, life: 3, dmg: e.dm * .75, fr: false, type: 'rock', hit: [] }); Sfx.play('shoot'); }
          else if (e.boss || e.tier === 2 && R() < .35) { Sfx.play('boom'); ring(e.x, e.z, 6.5, [1, .4, .2]); if (d < 6.5 + .4) hurtPlayer(e.dm * 1.3, e.x, e.z); buzz(50); }
          else if (d < e.reach * 1.35) hurtPlayer(e.dm, e.x, e.z);
        }
        if (e.t >= wd + .3) { e.st = 'recover'; e.t = 0; e.atk = -1; }
        break; }
      case 'recover': e.t += dt; if (e.t > (e.tier === 2 ? .8 : .55)) e.st = 'chase'; break;
    }
    mvx += e.kx; mvz += e.kz; e.kx *= Math.max(0, 1 - 8 * dt); e.kz *= Math.max(0, 1 - 8 * dt);
    tryMove(e, mvx * dt, mvz * dt, e.rad * .8);
    e.y = hAt(e.x, e.z); e.mv = moving ? 1 : 0; e.ph += dt * (moving ? 7 : 0);
    if (e.boss && !e.summoned && e.hp < e.max * .5) { e.summoned = true; say('سيد الرماد يستدعي رماده!'); for (let i = 0; i < 3; i++) { const a = i * 2.1; MOBS.push(mkMob(CRE.filter(c => c.tier === 0)[Math.floor(R() * 30)], e.x + Math.cos(a) * 7, e.z + Math.sin(a) * 7, { hpm: .7 })); } }
  }
}

function updateProj(dt) {
  for (const q of PROJ.slice()) {
    q.life -= dt; q.vy -= (q.type === 'fire' ? 0 : q.type === 'rock' ? 12 : 9) * dt;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    let boom = false;
    if (q.life <= 0 || q.y < hAt(q.x, q.z) || treeHit(q.x, q.z, .1) && q.y < hAt(q.x, q.z) + 4) boom = true;
    else if (q.fr) {
      for (const e of MOBS) { if (q.hit.includes(e)) continue; const dx = e.x - q.x, dz = e.z - q.z; if (dx * dx + dz * dz < (e.rad + .5) ** 2 && q.y > e.y - .3 && q.y < e.y + 2.4 * e.k) { q.hit.push(e); if (!q.aoe) hurtMob(e, q.dmg, { kb: q.kb, fx: q.x - q.vx * .1, fz: q.z - q.vz * .1, stagger: true }); if (!q.pierce) { boom = true; break; } } }
    } else if (!P.dead) { const dx = P.x - q.x, dz = P.z - q.z; if (dx * dx + dz * dz < 1 && q.y > P.y - .3 && q.y < P.y + 2.2) { hurtPlayer(q.dmg, q.x - q.vx, q.z - q.vz); boom = true; } }
    if (boom) {
      if (q.aoe) { Sfx.play('boom'); for (const e of MOBS.slice()) if (Math.hypot(e.x - q.x, e.z - q.z) < q.aoe + e.rad) hurtMob(e, q.dmg, { kb: 4, fx: q.x, fz: q.z, stagger: true }); burst(q.x, q.y, q.z, 20, [1, .5, .15], 6); }
      else burst(q.x, q.y, q.z, 4, q.type === 'rock' ? [.5, .45, .4] : [.9, .9, .8], 2);
      PROJ.splice(PROJ.indexOf(q), 1);
    } else if (q.type === 'fire' && R() < .8 && PARTS.length < 250) PARTS.push({ x: q.x, y: q.y, z: q.z, vx: (R() - .5), vy: R(), vz: (R() - .5), life: .3, max: 1, sz: .22, c: [1, .45 + R() * .3, .1], em: true });
  }
}

function updateWorld(dt) {
  for (const d of DROPS.slice()) {
    d.t += dt; d.y = hAt(d.x, d.z);
    if (Math.hypot(d.x - P.x, d.z - P.z) < 1.9 && !P.dead) {
      if (d.type === 'h') { P.hp = Math.min(maxHp(), P.hp + 25); Sfx.play('heal'); float(P.x, P.y + 2.4, P.z, '+25', '#7dff9a'); }
      else {
        const w = WEAP[d.w]; if (P.inv.includes(d.w)) { addXp(30); }
        else {
          if (P.inv.length >= 8) { let lo = 0; for (let i = 1; i < P.inv.length; i++) if (WEAP[P.inv[i]].q < WEAP[P.inv[lo]].q && i !== P.wi) lo = i; if (lo === P.wi) lo = (P.wi + 1) % P.inv.length; P.inv.splice(lo, 1); if (P.wi >= P.inv.length) P.wi = 0; }
          P.inv.push(d.w); say('سلاح جديد: ' + w.ar + ' [' + QNAME[w.q] + '] — زر «سلاح» للتبديل', 5); Sfx.play('pick');
        }
      }
      DROPS.splice(DROPS.indexOf(d), 1);
    } else if (d.t > 120) DROPS.splice(DROPS.indexOf(d), 1);
  }
  for (const s of SITES) {
    const d = Math.hypot(s.x - P.x, s.z - P.z);
    if (!s.spawned && !s.got && d < 40) spawnCamp(s);
    if (!s.got && d < 14 && !s.seen) { s.seen = true; say(s.name + ' — ' + s.lore, 5); }
    if (!s.got && d < 2.4 && !P.dead) {
      s.got = true; P.got++; S.gotScale = P.got; P.hp = Math.min(maxHp(), P.hp + 30); Sfx.play('shard'); buzz(80); burst(s.x + .5, s.y + 2, s.z + .5, 30, [1, .85, .3], 6);
      const ST = { 1: 'الفصل ١ — همس الطواطم: الغنارلينغ يعبدون شظية مدفونة.', 3: 'الفصل ٢ — رسائل في الظل: مجلس الفانوس يراقبك.', 6: 'الفصل ٣ — حراس الأعماق: كل شظية تخفي سرًّا من أسرار الملك.' };
      say(ST[P.got] || ('شظية ' + P.got + ' من ' + NSHARD), 6);
      if (P.got === NSHARD) { say('اكتمل التاج. ارجع إلى العرش الفارغ في قلب الأرض الرمادية...', 8); }
      saveGame();
    }
  }
  if (P.got === NSHARD && !S.bossSpawned && Math.hypot(P.x, P.z) < 48) {
    S.bossSpawned = true; const c = CRE.find(c => c.n === 'Ogre'), b = mkMob(c, 0, -1, { tier: 2, k: 2.1, hpm: 1.6, dmm: 1.2, boss: true, spm: 1 }); b.ar = 'سيد الرماد'; b.pal = [[.28, .22, .25], [.15, .12, .14], [.5, .3, .25], [1, .25, .1]]; b.st = 'idle'; b.wd = 1; MOBS.push(b); S.boss = b; say('سيد الرماد ينهض من العرش!', 6);
  }
  if (S.boss && S.boss.hp <= 0) S.boss = null;
  const cap = 3 + Math.floor(P.got * .8) + Math.round(nightF * 2);
  if (MOBS.filter(m => !m.camp).length < cap && R() < dt * .35 && !P.dead) spawnAround(1, 42, 68);
  for (const q of PARTS.slice()) { q.life -= dt; q.vy -= 9 * dt * (q.em ? .4 : 1); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.life <= 0) PARTS.splice(PARTS.indexOf(q), 1); }
  for (const f of FLOATS.slice()) { f.t += dt; if (f.t > 1.1) FLOATS.splice(FLOATS.indexOf(f), 1); }
}

/* ---------- rendering ---------- */
function computeEnv() {
  const a = (S.tod - .25) * TAU, sh = Math.sin(a), day = smooth(-.12, .25, sh), hz = 1 - smooth(0, .4, Math.abs(sh));
  let sv = [Math.cos(a) * .7, sh, .35]; if (sh < 0) sv = [-sv[0], -sv[1], -sv[2]]; const l = Math.hypot(...sv); sv = sv.map(v => v / l);
  const warm = [1, .93, .8], dusk = [1, .52, .28], moon = [.28, .34, .55];
  const sc = [0, 1, 2].map(i => lerp(moon[i] * .8, lerp(warm[i], dusk[i], hz * .75) * .9, day));
  const amb = [0, 1, 2].map(i => lerp([.12, .13, .22][i], [.56, .6, .7][i], day));
  let fog = [0, 1, 2].map(i => lerp([.03, .04, .09][i], lerp([.63, .76, .9][i], dusk[i] * .8, hz * .7 * (sh > -.15 ? 1 : 0)), day));
  const d0 = Math.hypot(P.x, P.z), ash = smooth(46, 28, d0), snow = curBiome === B_SNOW ? 1 : 0;
  fog = fog.map((v, i) => lerp(v, [.22, .15, .17][i] * (.4 + day * .6), ash * .8));
  if (snow) fog = fog.map((v, i) => lerp(v, [.8, .85, .92][i] * (.15 + day * .85), .45));
  const view = [58, 76, 94][CFG.q];
  const hd = tps ? 1.8 : 1.7;
  env = { vp, sun: sv, sunC: sc, amb, lan: [P.x, P.y + 2.4, P.z], lanI: lerp(1.15, .3, day), cam: camPos, fog, fogN: view * .3, fogF: view, day };
}
function camSetup() {
  const f = [-Math.sin(P.yaw) * Math.cos(P.pit), Math.sin(P.pit), -Math.cos(P.yaw) * Math.cos(P.pit)];
  const hx = P.x, hy = P.y + (tps ? 1.9 : 1.75), hz = P.z; let dist = tps ? 6.2 + (P.glide ? 2 : 0) : 0;
  if (dist > 0) for (let s = .15; s <= 1.001; s += .12) { const x = hx - f[0] * dist * s, y = hy - f[1] * dist * s, z = hz - f[2] * dist * s; if (treeHit(x, z, .35) && y < hAt(x, z) + 5) { dist = Math.max(1.2, dist * (s - .12)); break; } }
  camPos[0] = hx - f[0] * dist; camPos[1] = hy - f[1] * dist; camPos[2] = hz - f[2] * dist;
  camPos[1] = Math.max(camPos[1], hAt(camPos[0], camPos[2]) + 1.1);
  const cv = $('gl'), asp = cv.width / cv.height;
  vp = mat.mul(mat.persp(1.15, asp, .3, 150), mat.view(camPos[0], camPos[1], camPos[2], P.yaw, P.pit));
}
const GOLD = [1, .82, .35], TMP = [0, 0, 0];
function render(dt) {
  camSetup(); curBiome = bAt(P.x, P.z); computeEnv(); env.vp = vp;
  rd.frame(env);
  /* terrain chunks (missing ones are built nearest-first) */
  const R_ = [4, 5, 6][CFG.q], pcx = Math.floor((P.x + HALF) / CH), pcz = Math.floor((P.z + HALF) / CH), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), miss = [];
  for (let cz = Math.max(0, pcz - R_); cz <= Math.min(NC - 1, pcz + R_); cz++) for (let cx = Math.max(0, pcx - R_); cx <= Math.min(NC - 1, pcx + R_); cx++) {
    const ccx = (cx + .5) * CH - HALF, ccz = (cz + .5) * CH - HALF, dx = ccx - camPos[0], dz = ccz - camPos[2], d = Math.hypot(dx, dz);
    if (d > (R_ + .6) * CH) continue;
    if (d > CH * 1.4 && (dx * fx + dz * fz) / d < -.25) continue;
    const m = chunkMesh[cz * NC + cx];
    if (!m) miss.push([d, cx, cz]); else if (m.buf) rd.draw(m);
  }
  if (miss.length) {
    miss.sort((a, b) => a[0] - b[0]);
    const n = miss[0][0] < CH ? 6 : 3;
    for (let i = 0; i < Math.min(n, miss.length); i++) { buildChunk(rd, miss[i][1], miss[i][2]); const m = chunkMesh[miss[i][2] * NC + miss[i][1]]; if (m.buf) rd.draw(m); }
  }
  if (S.t % 2 < dt) dropFarChunks(rd, P.x, P.z, (R_ + 3) * CH);
  /* dynamic opaque */
  const B = dyn; B.reset(); const t = S.t;
  if (tps && !P.dead) {
    const w = wpn(); drawPlayer(B, { x: P.x, y: P.y + (P.hurtT > 0 && P.hurtT % .1 < .05 ? .05 : 0), z: P.z, yaw: P.my, ph: P.ph, mv: P.mv, sw: P.sw, kind: w.kind, roll: P.roll > 0 && !P.dashing, glide: P.glide });
  }
  for (const e of MOBS) { const dx = e.x - camPos[0], dz = e.z - camPos[2], d = Math.hypot(dx, dz); if (d > env.fogF + 4 || (d > 16 && (dx * fx + dz * fz) / d < -.35)) continue; drawMob(B, e, t); }
  for (const s of SITES) if (!s.got) {
    const sx = s.x + .5, sz = s.z + .5, by = s.y + 2.2 + Math.sin(t * 2 + s.i) * .25, dd = Math.hypot(sx - camPos[0], sz - camPos[2]);
    if (dd > 150) continue;
    B.part([sx, by, sz], t * 1.5, 0, 0, 0, .8, .8, .8, GOLD, .6, .6, 0, 0, 0, true); B.part([sx, by, sz], -t * 1.1, 0, 0, 0, .55, .55, .55, [1, 1, .7], .3, .9, 0, 0, 0, true);
    B.aabb(sx - .12, s.y + 3, sz - .12, sx + .12, s.y + 70, sz + .12, [1, .8, .3], true);
  }
  for (const d of DROPS) {
    const by = d.y + .9 + Math.sin(d.t * 3) * .2;
    if (d.type === 'h') B.part([d.x, by, d.z], d.t * 2, 0, 0, 0, .5, .5, .5, [1, .25, .3], 0, 0, 0, 0, 0, true);
    else { const q = QCOL[WEAP[d.w].q]; B.part([d.x, by, d.z], d.t * 2, 0, 0, 0, .55, .55, .55, q, .5, .5, 0, 0, 0, true); B.aabb(d.x - .05, d.y, d.z - .05, d.x + .05, d.y + 3.2, d.z + .05, q, true); }
  }
  for (const q of PROJ) {
    if (q.type === 'arrow') B.part([q.x, q.y, q.z], Math.atan2(-q.vx, -q.vz), 0, 0, 0, .08, .08, .9, [.9, .85, .7], 0, 0, 0, 0, 0, true);
    else B.part([q.x, q.y, q.z], t * 5, 0, 0, 0, q.type === 'fire' ? .55 : .4, q.type === 'fire' ? .55 : .4, q.type === 'fire' ? .55 : .4, q.type === 'fire' ? [1, .5, .1] : [.55, .5, .45], 0, 0, 0, 0, 0, q.type === 'fire');
  }
  for (const q of PARTS) { const s = q.sz * clamp(q.life * 3, .2, 1); B.aabb(q.x - s, q.y - s, q.z - s, q.x + s, q.y + s, q.z + s, q.c, q.em); }
  /* ambient particles around the camera */
  const amb = curBiome === B_ASH ? 0 : curBiome === B_SNOW ? 1 : (nightF > .4 && (curBiome === B_MEADOW || curBiome === B_FOREST)) ? 2 : -1;
  const ambB = Math.hypot(P.x, P.z) < 46 ? 0 : amb;
  if (ambB >= 0) for (let i = 0; i < 46; i++) {
    const a = i * 2.399, r = 3 + (i * 7 % 17), px = P.x + Math.cos(a) * r, pz = P.z + Math.sin(a) * r, ph = (t * (ambB === 2 ? .15 : .7) + i * .37) % 1;
    const py = ambB === 2 ? hAt(px, pz) + 1 + Math.sin(t + i) * .8 : P.y + 9 - ph * 10, s = ambB === 2 ? .07 : .07;
    B.aabb(px - s, py - s, pz - s, px + s, py + s, pz + s, ambB === 0 ? (i % 5 ? [.55, .5, .5] : [1, .5, .2]) : ambB === 1 ? [1, 1, 1] : [.9, 1, .4], true);
  }
  rd.drawDyn(B);
  /* transparent: water + telegraphs */
  const gl = rd.gl; gl.disable(gl.CULL_FACE); gl.depthMask(false);
  waterB.reset(); const wy = SEA - .18, wr = env.fogF + 10, cxw = Math.floor(camPos[0] / 8) * 8, czw = Math.floor(camPos[2] / 8) * 8; // snapped to avoid shimmering
  waterB.aabb(cxw - wr, wy, czw - wr, cxw + wr, wy, czw + wr, [.14 + env.day * .06, .34 + env.day * .1, .52 + env.day * .1], false, 4);
  rd.alpha(.72); rd.drawDyn(waterB);
  trans.reset();
  for (const e of MOBS) if (e.st === 'wind' && (e.boss || e.tier === 2)) disc(trans, e.x, e.z, e.boss ? 6.5 : e.reach * 1.4, [1, .2, .1]);
  if (P.act && P.skCd > 0 && wpn().kind === 'Hammer') disc(trans, P.x, P.z, 6.3 * smooth(0, .55, P.act.t), [1, .8, .3]);
  rd.alpha(.38); rd.drawDyn(trans); rd.alpha(1); gl.depthMask(true); gl.enable(gl.CULL_FACE);
}
function disc(B, x, z, r, c) {
  const y = hAt(x, z) + .15; B.need(72);
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, b = (i + 1) / 24 * TAU; B.vert(x, y, z, 0, 0, 0, c); B.vert(x + Math.cos(b) * r, y, z + Math.sin(b) * r, 0, 0, 0, c); B.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 0, 0, c); }
}

function step(dt) {
  S.t += dt; if (!S.run) return;
  S.tod = (S.tod + dt / 480) % 1; nightF = night();
  updatePlayer(dt); updateMobs(dt); updateProj(dt); updateWorld(dt);
}
