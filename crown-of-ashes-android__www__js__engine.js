'use strict';
/* Crown of Ashes — minimal WebGL voxel engine (no third-party libraries). */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- deterministic noise ---------- */
const hash = (x, y, s) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v);
}
function fbm(x, y, s, o = 4) {
  let a = .5, f = 1, t = 0, n = 0;
  for (let i = 0; i < o; i++) { t += vnoise(x * f, y * f, s + i * 31) * a; n += a; a *= .5; f *= 2; }
  return t / n;
}

/* ---------- matrices (column-major) ---------- */
const mat = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), k = 1 / (n - f);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * k, -1, 0, 0, 2 * f * n * k, 0]);
  },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
  view(x, y, z, yaw, pit) { return mat.mul(mat.rotX(-pit), mat.mul(mat.rotY(-yaw), mat.trans(-x, -y, -z))); }
};

/* ---------- cube face tables ---------- */
// corner index bits: x=4, y=2, z=1 (set = +0.5)
const FACES = [];
(() => {
  const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t1 = [1, 2, 0], t2 = [2, 0, 1];
  for (let u = 0; u < 3; u++) for (const s of [1, -1]) {
    const a = s > 0 ? t1[u] : t2[u], b = s > 0 ? t2[u] : t1[u];
    const corner = (da, db) => { const p = [0, 0, 0]; p[u] = s * .5; p[a] = da * .5; p[b] = db * .5; return (p[0] > 0 ? 4 : 0) | (p[1] > 0 ? 2 : 0) | (p[2] > 0 ? 1 : 0); };
    FACES.push({ n: ax[u].map(v => v * s), q: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] });
  }
})();

/* ---------- geometry builder (non-indexed triangles, 9 floats / vertex) ---------- */
class Builder {
  constructor(cap = 2048) { this.a = new Float32Array(cap * 9); this.n = 0; }
  reset() { this.n = 0; }
  need(k) { if ((this.n + k) * 9 > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, (this.n + k) * 9)); b.set(this.a); this.a = b; } }
  vert(x, y, z, nx, ny, nz, c) { const a = this.a, o = this.n++ * 9; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = nx; a[o + 4] = ny; a[o + 5] = nz; a[o + 6] = c[0]; a[o + 7] = c[1]; a[o + 8] = c[2]; }
  quad(p, q, r, s, nx, ny, nz, c) { // p,q,r,s = [x,y,z], CCW
    this.need(6);
    this.vert(p[0], p[1], p[2], nx, ny, nz, c); this.vert(q[0], q[1], q[2], nx, ny, nz, c); this.vert(r[0], r[1], r[2], nx, ny, nz, c);
    this.vert(p[0], p[1], p[2], nx, ny, nz, c); this.vert(r[0], r[1], r[2], nx, ny, nz, c); this.vert(s[0], s[1], s[2], nx, ny, nz, c);
  }
  /* axis aligned box between two corners; mask selects faces (bit order of FACES) */
  aabb(x0, y0, z0, x1, y1, z1, c, emis = false, mask = 63) {
    this.need(36);
    const xs = [x0, x1], ys = [y0, y1], zs = [z0, z1];
    for (let f = 0; f < 6; f++) {
      if (!(mask & (1 << f))) continue;
      const F = FACES[f], P = F.q.map(i => [xs[(i >> 2) & 1], ys[(i >> 1) & 1], zs[i & 1]]);
      const nx = emis ? 0 : F.n[0], ny = emis ? 0 : F.n[1], nz = emis ? 0 : F.n[2];
      this.quad(P[0], P[1], P[2], P[3], nx, ny, nz, c);
    }
  }
  /* rotated box: centre O (entity space), size w,h,d; rotates by rx (X) then rz (Z) around centre+P, then entity yaw, then translate to E */
  part(E, yaw, ox, oy, oz, w, h, d, c, rx = 0, rz = 0, px = 0, py = 0, pz = 0, emis = false) {
    this.need(36);
    const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const T = (x, y, z, tr) => {
      x -= px * tr; y -= py * tr; z -= pz * tr;
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      const x2 = x * cz - y1 * sz, y2 = x * sz + y1 * cz;
      const x3 = x2 + (px + ox) * tr, y3 = y2 + (py + oy) * tr, z3 = z1 + (pz + oz) * tr;
      return [x3 * cy + z3 * sy + E[0] * tr, y3 + E[1] * tr, -x3 * sy + z3 * cy + E[2] * tr];
    };
    const P = [];
    for (let i = 0; i < 8; i++) P.push(T((i & 4 ? .5 : -.5) * w, (i & 2 ? .5 : -.5) * h, (i & 1 ? .5 : -.5) * d, 1));
    for (const F of FACES) {
      const n = emis ? [0, 0, 0] : T(F.n[0], F.n[1], F.n[2], 0);
      const q = F.q;
      this.quad(P[q[0]], P[q[1]], P[q[2]], P[q[3]], n[0], n[1], n[2], c);
    }
  }
}

/* ---------- GL wrapper ---------- */
const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;
uniform mat4 uVP;uniform vec3 uSun,uSunC,uAmb,uLan;uniform float uLanI;
varying vec3 vL;varying vec3 vW;
void main(){
  vec3 L;
  if(dot(aN,aN)<.1){L=aC*1.15;}
  else{
    float d=max(dot(aN,uSun),0.);
    L=aC*(uAmb+uSunC*d);
    vec3 tl=uLan-aP;float ld=length(tl);
    float at=max(0.,1.-ld/24.);
    L+=aC*vec3(1.,.66,.28)*uLanI*at*at*(.45+.55*max(dot(aN,tl/(ld+.001)),0.));
  }
  vL=L;vW=aP;gl_Position=uVP*vec4(aP,1.);
}`;
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uCam,uFog;uniform float uFN,uFF,uA;
varying vec3 vL;varying vec3 vW;
void main(){
  float f=clamp((distance(vW,uCam)-uFN)/(uFF-uFN),0.,1.);
  gl_FragColor=vec4(mix(vL,uFog,f),uA);
}`;

class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL غير مدعوم');
    this.canvas = canvas;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aP'); gl.bindAttribLocation(p, 1, 'aN'); gl.bindAttribLocation(p, 2, 'aC');
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    this.u = {}; for (const n of ['uVP', 'uSun', 'uSunC', 'uAmb', 'uLan', 'uLanI', 'uCam', 'uFog', 'uFN', 'uFF', 'uA']) this.u[n] = gl.getUniformLocation(p, n);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.dyn = gl.createBuffer();
  }
  resize(w, h) { this.canvas.width = w; this.canvas.height = h; this.gl.viewport(0, 0, w, h); }
  frame(env) {
    const gl = this.gl, u = this.u;
    gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(u.uVP, false, env.vp);
    gl.uniform3fv(u.uSun, env.sun); gl.uniform3fv(u.uSunC, env.sunC); gl.uniform3fv(u.uAmb, env.amb);
    gl.uniform3fv(u.uLan, env.lan); gl.uniform1f(u.uLanI, env.lanI);
    gl.uniform3fv(u.uCam, env.cam); gl.uniform3fv(u.uFog, env.fog); gl.uniform1f(u.uFN, env.fogN); gl.uniform1f(u.uFF, env.fogF);
    gl.uniform1f(u.uA, 1);
  }
  alpha(a) { this.gl.uniform1f(this.u.uA, a); }
  bind(buf) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
  }
  /* static mesh upload */
  upload(b) {
    if (!b.n) return null;
    const gl = this.gl, buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, b.a.slice(0, b.n * 9), gl.STATIC_DRAW);
    return { buf, n: b.n };
  }
  draw(m) { if (!m) return; this.bind(m.buf); this.gl.drawArrays(this.gl.TRIANGLES, 0, m.n); }
  free(m) { if (m) this.gl.deleteBuffer(m.buf); }
  /* dynamic builder draw */
  drawDyn(b) {
    if (!b.n) return; const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn);
    gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n * 9), gl.STREAM_DRAW);
    this.bind(this.dyn); gl.drawArrays(gl.TRIANGLES, 0, b.n);
  }
}
