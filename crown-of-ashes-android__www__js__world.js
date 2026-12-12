'use strict';
/* Procedural island world (256x256 voxel columns, 16x16 chunks). */
const WS = 256, HALF = 128, SEA = 9, CH = 16, NC = WS / CH, SEED = 7;
const H = new Uint8Array(WS * WS), BIO = new Uint8Array(WS * WS);
const B_MEADOW = 0, B_FOREST = 1, B_DESERT = 2, B_SNOW = 3, B_ASH = 4;
const hAt = (x, z) => { const i = Math.floor(x) + HALF, j = Math.floor(z) + HALF; return i < 0 || j < 0 || i >= WS || j >= WS ? 0 : H[j * WS + i]; };
const bAt = (x, z) => { const i = Math.floor(x) + HALF, j = Math.floor(z) + HALF; return i < 0 || j < 0 || i >= WS || j >= WS ? 0 : BIO[j * WS + i]; };
let TSNOW = .3, TDES = .52, MDES = .66, MFOR = .62;
const BIOME_NAMES = ['المروج', 'الغابة', 'الصحراء', 'الجبال الثلجية', 'أراضي الرماد'];

const SITE_INFO = [
  ['منارة الهمس', 'نُقش على العمود: «الطواطم تهمس باسم الملك».'],
  ['ساحة الطواطم', 'الغنارلينغ يعبدون شظية مدفونة هنا.'],
  ['رواق الظلال', 'رسالة مطوية: «مجلس الفانوس يراقبك».'],
  ['ممر المجلس', 'أختام مكسورة وفوانيس مطفأة.'],
  ['قبو الغبار', 'الغبار هنا أثقل من الصمت.'],
  ['برج الصدى', 'كل خطوة تتردد باسمك.'],
  ['بوابة الأعماق', 'حراس الأعماق لا ينامون.'],
  ['محراب الجمر', 'الجمر ما زال دافئًا بعد مئة عام.'],
  ['سور الملك', 'آخر شظية... والعرش ينتظر.']
];
let SITES = [], PROPS = [], CHUNK_PROPS = [];

function genWorld() {
  const raw = new Float32Array(WS * WS);
  for (let j = 0; j < WS; j++) for (let i = 0; i < WS; i++) {
    const x = i - HALF, z = j - HALF, d = Math.hypot(x, z);
    const base = fbm(x * .011, z * .011, SEED, 5), mn = Math.max(0, fbm(x * .02 + 50, z * .02 + 50, SEED + 9, 4) - .46) * 2;
    let h = SEA + 3 + (base - .45) * 36 + mn * mn * 46;
    h = lerp(h, SEA + 5, smooth(40, 16, d));
    const m = smooth(0, 1, clamp((1 - d / 122) / .3, 0, 1));
    raw[j * WS + i] = lerp(SEA - 6, h, m);
  }
  /* shard sites on land, spiralling outward */
  SITES = [];
  for (let k = 0; k < 9; k++) {
    let a = k * 2.399963 + .4, r = 38 + k * 8.5, x, z, tries = 0;
    do { x = Math.round(Math.cos(a) * r); z = Math.round(Math.sin(a) * r); r -= 3; if (++tries > 12) a += .5; }
    while (raw[(z + HALF) * WS + x + HALF] < SEA + 3 && tries < 40);
    const y = clamp(Math.round(raw[(z + HALF) * WS + x + HALF]), SEA + 2, 40);
    SITES.push({ i: k, x, z, y, name: SITE_INFO[k][0], lore: SITE_INFO[k][1], tier: [0, 0, 0, 1, 1, 1, 2, 2, 2][k], got: false, spawned: false });
  }
  for (let j = 0; j < WS; j++) for (let i = 0; i < WS; i++) {
    const x = i - HALF, z = j - HALF, d = Math.hypot(x, z);
    let h = raw[j * WS + i];
    for (const s of SITES) { const sd = Math.hypot(x - s.x, z - s.z); if (sd < 11) h = lerp(s.y, h, smooth(7, 11, sd)); }
    h = clamp(Math.round(h), 1, 60);
    H[j * WS + i] = h;
    const temp = fbm(x * .008 + 200, z * .008 + 200, SEED + 3, 3), moist = fbm(x * .01 + 90, z * .01 + 90, SEED + 5, 3);
    BIO[j * WS + i] = d < 30 ? B_ASH : (h > SEA + 24 || temp < TSNOW) ? B_SNOW : (temp > TDES && moist < MDES) ? B_DESERT : moist > MFOR ? B_FOREST : B_MEADOW;
  }
  /* props */
  PROPS = []; CHUNK_PROPS = Array.from({ length: NC * NC }, () => []);
  const dens = [.014, .08, .012, .035, .014];
  for (let j = 2; j < WS - 2; j++) for (let i = 2; i < WS - 2; i++) {
    const x = i - HALF, z = j - HALF, h = H[j * WS + i], b = BIO[j * WS + i], r = hash(i, j, 77);
    if (h <= SEA + 1 || Math.hypot(x, z) < 9) continue;
    let near = false; for (const s of SITES) if (Math.hypot(x - s.x, z - s.z) < 9) { near = true; break; }
    if (near) continue;
    const sl = Math.max(Math.abs(H[j * WS + i + 1] - h), Math.abs(H[j * WS + i - 1] - h), Math.abs(H[(j + 1) * WS + i] - h), Math.abs(H[(j - 1) * WS + i] - h));
    if (sl > 2) continue;
    let t = -1, rad = 0;
    if (r < dens[b]) {
      const q = r / dens[b];
      if (b === B_MEADOW) { t = q < .6 ? 0 : q < .8 ? 6 : 4; }
      else if (b === B_FOREST) { t = q < .45 ? 0 : q < .9 ? 1 : 6; }
      else if (b === B_DESERT) { t = q < .6 ? 2 : 4; }
      else if (b === B_SNOW) { t = q < .8 ? 5 : 4; }
      else { t = q < .6 ? 3 : 4; }
    } else if (b === B_MEADOW && r > .955) t = 7;
    if (t < 0) continue;
    rad = [.6, .5, .6, .5, 1.0, .5, 0, 0][t];
    const p = { x: x + .5, z: z + .5, y: h, t, s: .8 + hash(i, j, 3) * .55, rad, i, j };
    PROPS.push(p); CHUNK_PROPS[Math.floor(j / CH) * NC + Math.floor(i / CH)].push(p);
  }
  addSitePillars();
}

function addSitePillars() {
  for (const s of SITES) for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU, px = s.x + .5 + Math.cos(a) * 4, pz = s.z + .5 + Math.sin(a) * 4, ci = Math.floor((px + HALF) / CH), cj = Math.floor((pz + HALF) / CH);
    CHUNK_PROPS[cj * NC + ci].push({ x: px, z: pz, y: s.y, t: 99, rad: .85, s: 1, i: 0, j: 0 });
  }
}
function treeHit(x, z, r) {
  const cx = Math.floor((x + HALF) / CH), cz = Math.floor((z + HALF) / CH);
  for (let a = cz - 1; a <= cz + 1; a++) for (let b = cx - 1; b <= cx + 1; b++) {
    if (a < 0 || b < 0 || a >= NC || b >= NC) continue;
    for (const p of CHUNK_PROPS[a * NC + b]) { if (!p.rad) continue; const dx = p.x - x, dz = p.z - z, rr = p.rad + r; if (dx * dx + dz * dz < rr * rr) return p; }
  }
  return null;
}

/* ---------- colours ---------- */
const PAL = { meadow: [.31, .56, .21], forest: [.17, .42, .17], desert: [.82, .70, .42], snow: [.93, .96, 1], ash: [.25, .23, .25], sand: [.84, .76, .52], bed: [.5, .47, .38], rock: [.46, .44, .45] };
function topColor(i, j, h, b) {
  const v = hash(i, j, 5) * .09 - .045;
  let c = b === B_MEADOW ? PAL.meadow : b === B_FOREST ? PAL.forest : b === B_DESERT ? PAL.desert : b === B_SNOW ? PAL.snow : PAL.ash;
  if (h < SEA) c = PAL.bed; else if (h <= SEA + 1 && b !== B_ASH) c = PAL.sand;
  else if (h >= SEA + 30) c = PAL.snow; else if (h >= SEA + 22 && b !== B_SNOW) c = PAL.rock;
  return [clamp(c[0] + v, 0, 1), clamp(c[1] + v, 0, 1), clamp(c[2] + v, 0, 1)];
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const jit = (c, v) => [clamp(c[0] + v, 0, 1), clamp(c[1] + v, 0, 1), clamp(c[2] + v, 0, 1)];

function addProp(B, p) {
  const { x, y, z, t, s } = p, v = hash(p.i, p.j, 11) * .1 - .05;
  const wood = jit([.36, .24, .14], v), leaf = jit(B_LEAF[p.t] || [.2, .5, .2], v);
  switch (t) {
    case 0: B.aabb(x - .3, y, z - .3, x + .3, y + 3 * s, z + .3, wood);
      B.aabb(x - 1.7 * s, y + 2.8 * s, z - 1.7 * s, x + 1.7 * s, y + 4.3 * s, z + 1.7 * s, leaf);
      B.aabb(x - 1.1 * s, y + 4.3 * s, z - 1.1 * s, x + 1.1 * s, y + 5.3 * s, z + 1.1 * s, jit(leaf, .05)); break;
    case 1: case 5: B.aabb(x - .25, y, z - .25, x + .25, y + 2 * s, z + .25, wood);
      for (let l = 0; l < 4; l++) { const w = (1.9 - l * .45) * s, yy = y + (1.2 + l * 1.05) * s; B.aabb(x - w, yy, z - w, x + w, yy + 1.1 * s, z + w, t === 5 && l % 2 ? [.93, .96, 1] : leaf); }
      break;
    case 2: { const g = [.28, .55, .27]; B.aabb(x - .35, y, z - .35, x + .35, y + 3 * s, z + .35, g); B.aabb(x + .35, y + 1.4 * s, z - .2, x + 1.1, y + 1.9 * s, z + .2, g); B.aabb(x + .8, y + 1.9 * s, z - .2, x + 1.2, y + 2.8 * s, z + .2, g); break; }
    case 3: { const d = [.2, .17, .17]; B.aabb(x - .25, y, z - .25, x + .25, y + 3.4 * s, z + .25, d); B.aabb(x, y + 2 * s, z - .15, x + 1.3, y + 2.4 * s, z + .15, d); B.aabb(x - 1, y + 2.6 * s, z - .15, x, y + 3 * s, z + .15, d); break; }
    case 4: B.aabb(x - 1 * s, y, z - .8 * s, x + .9 * s, y + 1.2 * s, z + .8 * s, jit(PAL.rock, v)); B.aabb(x - .5, y + 1.2 * s, z - .4, x + .5, y + 1.7 * s, z + .4, jit(PAL.rock, v + .04)); break;
    case 6: B.aabb(x - .6, y, z - .6, x + .6, y + .9, z + .6, leaf); break;
    case 7: B.aabb(x - .06, y, z - .06, x + .06, y + .45, z + .06, [.2, .5, .2]); B.aabb(x - .2, y + .45, z - .2, x + .2, y + .65, z + .2, [[1, .35, .4], [1, .85, .3], [.7, .5, 1], [1, 1, 1]][(p.i + p.j) & 3], true); break;
  }
}
const B_LEAF = { 0: [.22, .5, .2], 1: [.1, .33, .16], 5: [.12, .32, .2], 6: [.25, .5, .2] };

function addSite(B, s) {
  const st = [.5, .5, .56], x = s.x + .5, z = s.z + .5, y = s.y;
  B.aabb(x - 4.5, y, z - 4.5, x + 4.5, y + .1, z + 4.5, [.36, .35, .4]);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU, px = x + Math.cos(a) * 4, pz = z + Math.sin(a) * 4, hh = 2.5 + hash(s.i, k, 9) * 2.5;
    B.aabb(px - .5, y, pz - .5, px + .5, y + hh, pz + .5, jit(st, hash(k, s.i, 2) * .06));
    B.aabb(px - .62, y + hh, pz - .62, px + .62, y + hh + .25, pz + .62, [.42, .42, .48]);
  }
  B.aabb(x - .7, y + .1, z - .7, x + .7, y + .6, z + .7, [.3, .3, .34]);
}
function addThrone(B) {
  const y = SEA + 5, st = [.22, .2, .26];
  B.aabb(-6, y, -6, 6, y + .4, 6, [.18, .17, .2]); B.aabb(-4, y + .4, -4, 4, y + .8, 4, [.2, .19, .23]);
  B.aabb(-1.4, y + .8, -3.4, 1.4, y + 1.6, -1, st); B.aabb(-1.4, y + 1.6, -3.4, 1.4, y + 4.8, -2.9, st);
  B.aabb(-1.8, y + .8, -3.4, -1.4, y + 2.4, -1, st); B.aabb(1.4, y + .8, -3.4, 1.8, y + 2.4, -1, st);
  for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { B.aabb(a - .5, y + .4, b - .5, a + .5, y + 4, b + .5, st); B.aabb(a - .25, y + 4, b - .25, a + .25, y + 4.6, b + .25, [1, .45, .15], true); }
}

/* ---------- chunk meshes ---------- */
const chunkMesh = new Array(NC * NC).fill(null), chunkBuilder = new Builder(16384);
function buildChunk(R, cx, cz) {
  const B = chunkBuilder; B.reset();
  for (let j = cz * CH; j < cz * CH + CH; j++) for (let i = cx * CH; i < cx * CH + CH; i++) {
    const h = H[j * WS + i], b = BIO[j * WS + i], x = i - HALF, z = j - HALF, c = topColor(i, j, h, b);
    B.aabb(x, h, z, x + 1, h, z + 1, c, false, 4);
    const nb = [[1, 0, 0], [-1, 0, 1], [0, 1, 4], [0, -1, 5]];
    for (const [di, dj, f] of nb) {
      const ii = i + di, jj = j + dj, nh = ii < 0 || jj < 0 || ii >= WS || jj >= WS ? 0 : H[jj * WS + ii];
      if (nh < h) { const sc = h - nh >= 3 && h < SEA + 30 ? shade(PAL.rock, .85 + hash(i, j, 1) * .1) : shade(c, .72); B.aabb(x, nh, z, x + 1, h, z + 1, sc, false, 1 << f); }
    }
  }
  for (const p of CHUNK_PROPS[cz * NC + cx]) addProp(B, p);
  for (const s of SITES) if (Math.floor((s.x + HALF) / CH) === cx && Math.floor((s.z + HALF) / CH) === cz) addSite(B, s);
  if (cx === 7 && cz === 7 || cx === 8 && cz === 8 || cx === 7 && cz === 8 || cx === 8 && cz === 7) { /* throne spans four chunks near origin; draw once */ }
  if (cx === 8 && cz === 8) addThrone(B);
  chunkMesh[cz * NC + cx] = R.upload(B) || { buf: null, n: 0 };
}
function dropFarChunks(R, px, pz, keep) {
  for (let k = 0; k < chunkMesh.length; k++) {
    const m = chunkMesh[k]; if (!m) continue;
    const cx = k % NC, cz = Math.floor(k / NC), d = Math.hypot((cx + .5) * CH - HALF - px, (cz + .5) * CH - HALF - pz);
    if (d > keep) { if (m.buf) R.free(m); chunkMesh[k] = null; }
  }
}
