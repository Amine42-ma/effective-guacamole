'use strict';
/* UI, input, menus, persistence and boot. */
const KEY = 'coa3', KEYS = 'coa3s';
const hudC = $('hud'), hx = hudC.getContext('2d'), mmC = $('mm'), mx = mmC.getContext('2d');
const mmOff = document.createElement('canvas'); mmOff.width = mmOff.height = 44; const mo = mmOff.getContext('2d');
let W_ = 1, H_ = 1, frame = 0, scale2 = 1;

/* ---------- persistence ---------- */
function loadCfg() { try { Object.assign(CFG, JSON.parse(localStorage.getItem(KEYS) || '{}')); } catch (e) { } Sfx.set(CFG.sound); }
function saveCfg() { try { localStorage.setItem(KEYS, JSON.stringify(CFG)); } catch (e) { } }
function saveGame() {
  if (!P || P.dead) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 3, x: P.x, z: P.z, yaw: P.yaw, hp: P.hp, xp: P.xp, lvl: P.lvl, sp: P.sp, sk: P.sk, inv: P.inv.map(i => WEAP[i].n), wi: P.wi, got: P.got, sites: SITES.map(s => s.got), tod: S.tod, bossDone: S.bossDone, kills: S.kills }));
  } catch (e) { }
}
function hasSave() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
function loadGame() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)); if (!d) return false;
    P = newPlayer(); Object.assign(P, { x: d.x, z: d.z, yaw: d.yaw, my: d.yaw, hp: d.hp, xp: d.xp, lvl: d.lvl, sp: d.sp, sk: Object.assign(P.sk, d.sk), got: d.got, wi: d.wi });
    P.inv = d.inv.map(n => WEAP.findIndex(w => w.n === n)).filter(i => i >= 0); if (!P.inv.length) P.inv = [START_W]; if (P.wi >= P.inv.length) P.wi = 0;
    P.y = hAt(P.x, P.z); SITES.forEach((s, i) => { s.got = !!d.sites[i]; s.spawned = false; s.seen = s.got; });
    S.tod = d.tod; S.bossDone = !!d.bossDone; S.kills = d.kills || 0; S.gotScale = P.got; S.bossSpawned = false; return true;
  } catch (e) { return false; }
}

/* ---------- menus ---------- */
const MENU = $('menu');
function menu(html) { MENU.innerHTML = '<div class="card">' + html + '</div>'; MENU.classList.add('on'); S.run = false; IN.atk = false; resetSticks(); }
function closeMenu() { MENU.classList.remove('on'); }
const btn = (a, t, cls = '', d = '') => `<button class="btn ${cls}" data-a="${a}" ${d}>${t}</button>`;
const qcol = q => 'rgb(' + QCOL[q].map(v => Math.round(v * 255)).join(',') + ')';

function titleMenu() {
  S.title = true; $('game').classList.add('off');
  menu(`<h1>تاج الرماد</h1><p>لعبة أكشن وتقمّص أدوار مفتوحة العالم على الجوال، مستوحاة من <b>Veloren</b>.<br><small>أسلحة وقدرات ومخلوقات مأخوذة من بيانات Veloren (GPL-3.0)</small></p>` +
    (hasSave() ? btn('continue', 'متابعة') : '') + btn('new', 'لعبة جديدة', hasSave() ? 'alt' : '') + btn('settings', 'الإعدادات', 'alt') + btn('about', 'حول اللعبة', 'alt'));
}
function introMenu() {
  menu(`<h2>قبل مئة عام…</h2><p>كسر آخر ملك تاجه فانطفأت المنارات. أنت <b>حامل الفانوس</b>: اجمع ٩ شظايا مبعثرة في أرجاء الجزيرة، وواجه مخلوقات الرماد بأسلحة تجدها في طريقك.</p>
  <p><small>اليسار: حركة · اليمين: اسحب للنظر · «تدحرج» يمنحك لحظة حصانة · «قفز» مرتين للطيران الشراعي · أعمدة الضوء الذهبية تدلّك على الشظايا</small></p>` + btn('go', 'ابدأ المغامرة'));
}
function pauseMenu() {
  if (P.dead) return; saveGame();
  menu(`<h2>متوقف مؤقتًا</h2>` + btn('resume', 'استئناف') + btn('skills', 'المهارات' + (P.sp ? ' (' + P.sp + ')' : ''), 'alt') + btn('bag', 'الحقيبة', 'alt') + btn('settings', 'الإعدادات', 'alt') + btn('title', 'القائمة الرئيسية', 'alt'));
}
function skillsMenu() {
  menu(`<h2>المهارات</h2><p>المستوى ${P.lvl} · النقاط المتاحة: <b>${P.sp}</b></p>` + SKILLS.map(([k, n, d]) =>
    `<div class="row"><span><span class="n">${n}</span> <span class="s">${d}</span></span><span>${P.sk[k]}/5 ${btn('sk', '+', '', `data-k="${k}" ${P.sp > 0 && P.sk[k] < 5 ? '' : 'disabled'}`)}</span></div>`).join('') + btn('back', 'رجوع', 'alt'));
}
function bagMenu() {
  menu(`<h2>الحقيبة</h2>` + P.inv.map((wi, i) => { const w = WEAP[wi], m = D.m[w.kind][0];
    return `<div class="row ${i === P.wi ? 'sel' : ''}" data-a="equip" data-i="${i}"><span><span class="n" style="color:${qcol(w.q)}">${w.ar}</span> <span class="s">${KIND_AR[w.kind]} · ${QNAME[w.q]}</span></span><span class="s">قوة ${w.pw.toFixed(2)} · سرعة ${w.sp.toFixed(2)}${i === P.wi ? ' ✓' : ''}</span></div>`; }).join('') + btn('back', 'رجوع', 'alt'));
}
function settingsMenu(from) {
  menu(`<h2>الإعدادات</h2><p>جودة الرسم</p>` + ['منخفضة', 'متوسطة', 'عالية'].map((n, i) => btn('q', n, CFG.q === i ? '' : 'alt', `data-v="${i}"`)).join('') +
    `<p>حساسية النظر</p>` + [['بطيئة', .6], ['عادية', 1], ['سريعة', 1.6]].map(([n, v]) => btn('sens', n, CFG.sens === v ? '' : 'alt', `data-v="${v}"`)).join('') +
    `<p>الصوت</p>` + btn('snd', CFG.sound ? 'مفعّل ✓' : 'مكتوم', CFG.sound ? '' : 'alt') + `<br>` + btn(from || 'back', 'رجوع', 'alt'));
}
function aboutMenu() {
  menu(`<h2>حول اللعبة</h2><p>«تاج الرماد» عمل مشتق غير رسمي من <b>Veloren</b> (© مساهمو Veloren) المرخّص بـ GPL-3.0.<br>استُخرجت منه إحصاءات الأسلحة وقدرات القتال وقائمة المخلوقات؛ أما الرسوم والمحرك والأصوات فمكتوبة من جديد لتعمل على أندرويد.<br>الشيفرة المصدرية متاحة بنفس الرخصة.</p>` + btn('title', 'رجوع', 'alt'));
}
function deadMenu() { menu(`<h2>انطفأ فانوسك</h2><p>سقطتَ وسط الرماد… لكن الشظايا التي جمعتها محفوظة.</p>` + btn('respawn', 'حاول مجددًا')); }
function endingMenu() { menu(`<h2>الفصل ٤ — العرش الفارغ</h2><p>سقط سيد الرماد. الملك كسر التاج ليسجنه… ماذا تفعل بالتاج الآن؟</p>` + btn('end1', 'أعد جمع التاج') + btn('end0', 'ادفنه للأبد', 'alt')); }
function finalMenu(a) {
  menu(`<h2>النهاية</h2><p>${a ? 'جمعتَ التاج وأشعلت المنارات من جديد... لكن شيئًا ما بدأ يستيقظ تحت العرش.' : 'دفنتَ الشظايا في الرماد. سيد الرماد مسجون للأبد، والمنارات صامتة، لكن الليل آمن.'}</p>` + btn('go', 'تابع الاستكشاف') + btn('new', 'لعبة جديدة', 'alt') + btn('title', 'القائمة الرئيسية', 'alt'));
}
function resetWorldState() { MOBS = []; PROJ = []; DROPS = []; PARTS = []; FLOATS = []; S.boss = null; S.bossSpawned = false; S.bossDone = false; S.gotScale = 0; S.kills = 0; }
function respawn() {
  P.dead = false; P.hp = maxHp(); P.st = maxSt(); P.x = 0; P.z = 9; P.y = hAt(0, 9); P.vy = 0; P.air = false; P.act = null; P.roll = 0; P.glide = false;
  MOBS = MOBS.filter(m => Math.hypot(m.x, m.z) > 30 || m.boss); PROJ = []; go();
}
function go() { closeMenu(); S.title = false; S.run = true; $('game').classList.remove('off'); Sfx.init(); resize(); }

const ACT = {
  continue() { resetWorldState(); if (!loadGame()) { newGame(); return; } go(); say('أهلًا بعودتك يا حامل الفانوس.'); },
  new() { newGame(); }, go, resume: go, respawn,
  settings() { settingsMenu(S.title ? 'title' : 'pause'); }, about: aboutMenu, title: () => { if (P && !S.title) saveGame(); titleMenu(); },
  skills: skillsMenu, bag: bagMenu, back: () => (S.title ? titleMenu() : pauseMenu()), pause: pauseMenu,
  sk(d) { if (P.sp > 0 && P.sk[d.k] < 5) { P.sk[d.k]++; P.sp--; if (d.k === 'hp') P.hp = Math.min(maxHp(), P.hp + 12); Sfx.play('ui'); } skillsMenu(); },
  equip(d) { P.wi = +d.i; P.combo = 0; Sfx.play('ui'); bagMenu(); },
  q(d) { CFG.q = +d.v; saveCfg(); resize(); settingsMenu(S.title ? 'title' : 'pause'); },
  sens(d) { CFG.sens = +d.v; saveCfg(); settingsMenu(S.title ? 'title' : 'pause'); },
  snd() { CFG.sound = !CFG.sound; Sfx.set(CFG.sound); Sfx.init(); saveCfg(); settingsMenu(S.title ? 'title' : 'pause'); },
  end1() { finalMenu(1); }, end0() { finalMenu(0); }
};
function newGame() {
  resetWorldState(); P = newPlayer(); SITES.forEach(s => { s.got = false; s.spawned = false; s.seen = false; }); S.tod = .38; P.y = hAt(P.x, P.z);
  try { localStorage.removeItem(KEY); } catch (e) { }
  introMenu();
}
MENU.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; Sfx.init(); Sfx.play('ui'); const f = ACT[el.dataset.a]; f && f(el.dataset); });

/* ---------- input ---------- */
let joy = null, look = null;
const stick = $('stick'), thumb = stick.firstElementChild;
function resetSticks() { joy = look = null; IN.x = IN.y = 0; stick.style.display = 'none'; document.querySelectorAll('.cb.on').forEach(b => b.classList.remove('on')); }
const BTN = { atk: d => { IN.atk = d; }, skl: d => d && skill(), rol: d => d && roll(), jmp: d => d && jump(), swp: d => d && swapWeapon(), cam: d => { if (d) { tps = !tps; say(tps ? 'منظور الشخص الثالث' : 'منظور الشخص الأول', 1.5); } } };
const held = new Map();
window.addEventListener('pointerdown', e => {
  if (!S.run) return; Sfx.init();
  const b = e.target.closest && e.target.closest('.cb');
  if (b) { b.classList.add('on'); BTN[b.id](true); held.set(e.pointerId, b); return; }
  if (e.target.closest && e.target.closest('.tb')) return;
  if (e.clientX < innerWidth * .45 && !joy) { joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; stick.style.display = 'block'; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; thumb.style.transform = 'none'; }
  else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', e => {
  if (joy && e.pointerId === joy.id) { const dx = e.clientX - joy.x, dy = e.clientY - joy.y, l = Math.hypot(dx, dy) || 1, m = Math.min(l, 52); IN.x = dx / l * m / 52; IN.y = dy / l * m / 52; thumb.style.transform = `translate(${dx / l * m}px,${dy / l * m}px)`; }
  else if (look && e.pointerId === look.id && S.run) { const k = .0055 * CFG.sens; P.yaw -= (e.clientX - look.x) * k; P.pit = clamp(P.pit - (e.clientY - look.y) * k, -1.2, .8); look.x = e.clientX; look.y = e.clientY; }
});
const up = e => {
  const b = held.get(e.pointerId); if (b) { b.classList.remove('on'); if (b.id === 'atk') IN.atk = false; held.delete(e.pointerId); }
  if (joy && e.pointerId === joy.id) { joy = null; IN.x = IN.y = 0; stick.style.display = 'none'; }
  if (look && e.pointerId === look.id) look = null;
};
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); IN.keys[k] = 1; if (!S.run) { if (k === 'escape' && MENU.classList.contains('on') && !S.title) go(); return; }
  if (k === ' ') jump(); else if (k === 'j' || k === 'enter') IN.atk = true; else if (k === 'k') skill(); else if (k === 'shift') roll(); else if (k === 'q') swapWeapon(); else if (k === 'c') BTN.cam(true); else if (k === 'escape') pauseMenu(); else if (k === 'i') bagMenu(); else if (k === 'x') skillsMenu();
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); IN.keys[k] = 0; if (k === 'j' || k === 'enter') IN.atk = false; });
$('bPause').onclick = pauseMenu; $('bBag').onclick = bagMenu; $('bSk').onclick = skillsMenu;
document.addEventListener('visibilitychange', () => { if (document.hidden && S.run) pauseMenu(); });
addEventListener('beforeunload', saveGame);
addEventListener('contextmenu', e => e.preventDefault());

/* ---------- HUD ---------- */
function proj(x, y, z) {
  const m = vp, cw = m[3] * x + m[7] * y + m[11] * z + m[15]; if (cw < .2) return null;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  return [(cx / cw * .5 + .5) * W_, (1 - (cy / cw * .5 + .5)) * H_, cw];
}
const cache = {}; const setT = (id, v, prop = 'textContent') => { if (cache[id] !== v) { cache[id] = v; $(id)[prop] = v; } };
const setS = (id, v) => { if (cache[id + 's'] !== v) { cache[id + 's'] = v; $(id).style.width = v; } };
function nextTarget() {
  let b = null, bd = 1e9; if (P.got >= NSHARD) return S.bossDone ? null : { x: 0, z: 0, n: 'العرش الفارغ' };
  for (const s of SITES) if (!s.got) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; b = s; } }
  return b && { x: b.x, z: b.z, n: b.name };
}
function hud() {
  if (S.title || !P) return;
  setS('hpb', clamp(P.hp / maxHp(), 0, 1) * 100 + '%'); setT('hpt', Math.ceil(P.hp) + ' / ' + maxHp());
  setS('stb', clamp(P.st / maxSt(), 0, 1) * 100 + '%'); setS('xpb', clamp(P.xp / xpNeed(P.lvl), 0, 1) * 100 + '%');
  setT('lvl', 'Lv ' + P.lvl + '  ·  ◆ ' + P.got + '/' + NSHARD); setT('spn', P.sp ? String(P.sp) : '');
  const w = wpn(); setT('wn', w.ar + ' · ' + KIND_AR[w.kind] + ' [' + QNAME[w.q] + ']  —  ' + BIOME_NAMES[curBiome]); $('wn').style.color = qcol(w.q);
  const t = nextTarget();
  if (t) { const dx = t.x - P.x, dz = t.z - P.z, u = Math.cos(P.yaw) * dx - Math.sin(P.yaw) * dz, v = Math.sin(P.yaw) * dx + Math.cos(P.yaw) * dz; $('arr').style.transform = `rotate(${Math.atan2(u, -v)}rad)`; setT('obj', t.n + ' · ' + Math.round(Math.hypot(dx, dz)) + 'م'); } else setT('obj', 'العالم بين يديك');
  const bs = S.boss; $('bossw').classList.toggle('off', !bs); if (bs) { setS('bossb', clamp(bs.hp / bs.max, 0, 1) * 100 + '%'); setT('bossn', bs.ar); }
  /* overlay: mob bars + floating numbers */
  hx.clearRect(0, 0, W_, H_); hx.textAlign = 'center';
  for (const e of MOBS) {
    if (e.hp >= e.max && !e.boss || e.hurtT > 6 && !e.boss) continue;
    const p = proj(e.x, e.y + 2.5 * e.k + .4, e.z); if (!p || p[2] > 40) continue; const w = 46 * scale2, f = clamp(e.hp / e.max, 0, 1);
    hx.fillStyle = 'rgba(0,0,0,.6)'; hx.fillRect(p[0] - w / 2 - 1, p[1] - 1, w + 2, 7 * scale2 + 2); hx.fillStyle = f > .35 ? '#e04a3a' : '#ff9a2a'; hx.fillRect(p[0] - w / 2, p[1], w * f, 7 * scale2);
    hx.font = `${11 * scale2}px sans-serif`; hx.fillStyle = '#fff'; hx.fillText(e.ar, p[0], p[1] - 4 * scale2);
  }
  for (const f of FLOATS) { const p = proj(f.x, f.y + f.t * 1.4, f.z); if (!p) continue; hx.globalAlpha = clamp(1.3 - f.t, 0, 1); hx.font = `bold ${(f.big ? 22 : 16) * scale2}px sans-serif`; hx.lineWidth = 3 * scale2; hx.strokeStyle = '#000'; hx.strokeText(f.txt, p[0], p[1]); hx.fillStyle = f.col; hx.fillText(f.txt, p[0], p[1]); }
  hx.globalAlpha = 1;
  if (P.hurtT > 0) { hx.fillStyle = `rgba(200,20,10,${P.hurtT * .8})`; hx.fillRect(0, 0, W_, H_); }
  minimap();
}
const MMC = [[.3, .55, .2], [.17, .42, .17], [.82, .7, .42], [.93, .96, 1], [.25, .23, .25]];
function minimap() {
  const RR = 40;
  if (frame % 6 === 0) {
    const id = mo.createImageData(44, 44);
    for (let j = 0; j < 44; j++) for (let i = 0; i < 44; i++) {
      const u = (i / 43 * 2 - 1), v = (j / 43 * 2 - 1), c = Math.cos(P.yaw), s = Math.sin(P.yaw), wx = P.x + RR * (c * u + s * v), wz = P.z + RR * (-s * u + c * v), h = hAt(wx, wz), o = (j * 44 + i) * 4;
      let col = h < SEA ? [.12, .3, .5] : MMC[bAt(wx, wz)], k = .75 + Math.min(.35, (h - SEA) * .012);
      if (Math.abs(wx) > HALF - 2 || Math.abs(wz) > HALF - 2) col = [0, 0, 0];
      id.data[o] = col[0] * 255 * k; id.data[o + 1] = col[1] * 255 * k; id.data[o + 2] = col[2] * 255 * k; id.data[o + 3] = 255;
    }
    mo.putImageData(id, 0, 0);
  }
  mx.imageSmoothingEnabled = false; mx.drawImage(mmOff, 0, 0, 96, 96);
  const dot = (wx, wz, col, r, clampEdge) => {
    const dx = wx - P.x, dz = wz - P.z, u = (Math.cos(P.yaw) * dx - Math.sin(P.yaw) * dz) / RR, v = (Math.sin(P.yaw) * dx + Math.cos(P.yaw) * dz) / RR; let l = Math.hypot(u, v), uu = u, vv = v;
    if (l > .92) { if (!clampEdge) return; uu = u / l * .92; vv = v / l * .92; }
    mx.fillStyle = col; mx.beginPath(); mx.arc(48 + uu * 48, 48 + vv * 48, r, 0, TAU); mx.fill();
  };
  for (const e of MOBS) dot(e.x, e.z, e.boss ? '#ff2a2a' : '#ff6a4a', e.boss ? 4 : 2, false);
  for (const s of SITES) if (!s.got) dot(s.x, s.z, '#ffd24a', 3.5, true);
  if (P.got >= NSHARD && !S.bossDone) dot(0, 0, '#ff8a3a', 4, true);
  mx.fillStyle = '#fff'; mx.beginPath(); mx.moveTo(48, 41); mx.lineTo(53, 55); mx.lineTo(48, 52); mx.lineTo(43, 55); mx.closePath(); mx.fill();
}

/* ---------- boot ---------- */
function resize() {
  if (!rd) return; const dpr = window.devicePixelRatio || 1, sc = [.6, .85, Math.min(dpr, 1.5)][CFG.q];
  rd.resize(Math.max(2, Math.floor(innerWidth * sc)), Math.max(2, Math.floor(innerHeight * sc)));
  scale2 = Math.min(dpr, 2); W_ = hudC.width = Math.floor(innerWidth * scale2); H_ = hudC.height = Math.floor(innerHeight * scale2);
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
let last = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (!rd || !P) return;
  frame++; if (S.title) { S.t += dt; }
  if (S.title) { P.yaw += dt * .12; P.pit = -.28; P.x = 0; P.z = 22; P.y = hAt(0, 22); S.tod = (S.tod + dt / 120) % 1; nightF = night(); }
  else step(dt);
  if (!S.title && S.run && S.t % 25 < dt) saveGame();
  render(dt); hud();
}
function boot() {
  try {
    rd = new Renderer($('gl')); loadCfg(); genWorld(); P = newPlayer(); P.x = 0; P.z = 22; resize();
    /* pre-build the first chunks so the title screen isn't empty */
    P.y = hAt(0, 22); S.tod = .4; camSetup();
    $('load').remove(); titleMenu(); requestAnimationFrame(loop);
    window.__game = { get P() { return P; }, S, MOBS: () => MOBS, SITES, IN, go, newGame, spawnAround, hurtMob };
  } catch (err) { $('load').innerHTML = '<h1>تعذّر التشغيل</h1><p style="max-width:80%">' + (err && err.message || err) + '</p>'; console.error(err); }
}
setTimeout(boot, 30);
