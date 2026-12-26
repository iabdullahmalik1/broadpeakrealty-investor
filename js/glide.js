// Camera flight: finds a way through rooms, up stairs and through doors, then moves along it like a film camera.
// Also sitting down and opening the laptop on the desk.
import * as T from 'three';
import { FLOORS } from './building.js';
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), S = .25, X0 = -11.95, Z0 = -13.45, NX = 97, NZ = 54, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const OX = -14, OZ = .35, OS = .55, ON = 128, OM = 112; // the street in front, in larger steps
const HSEAT = { chair: 1.16, bchair: 1.14, tub: 1.06, tubg: 1.06, tubb: 1.06, sofa3: 1.04, sofat: 1.04, lsofa: 1.04, lsofag: 1.04, stool: 1.3, stool2: 1.25, stool3: 1.35, bench: 1.06, cafeset: 1.08 };
export class Glide {
  constructor(G) {
    this.G = G; this.grid = {}; this.seats = []; const J = G.J; for (const k of FLOORS) for (const [t, x, y, z, r, s] of J.fur[k] || []) if (HSEAT[t]) this.seats.push({ t, k, x, z, r, h: HSEAT[t] });
    // every stair is a line that joins two places
    this.ramps = J.ramp.map(r => { const a = [r[0], r[1], r[2]], b = [r[3], r[4], r[5]]; return [a, b]; });
  }
  // free places on one floor
  cells(k) {
    if (this.grid[k]) return this.grid[k]; const G = this.G, out = k === 'OUT', nx = out ? ON : NX, nz = out ? OM : NZ, s = out ? OS : S, x0 = out ? OX : X0, z0 = out ? OZ : Z0, y = out ? .06 : G.B.ffl[k] + .03, f = new Uint8Array(nx * nz), c = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s; f[j * nx + i] = out ? +G.sim.fits(x, y, z) : !this.solid(x, y, z) ? 0 : G.sim.fits(x, y, z) ? 1 : G.sim.over(x, y, z) ? 2 : 0; } // 2: the camera passes over a chair or a desk
    // walls push the way towards the middle of the room
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz || !f[q * nx + p]) n++; } c[j * nx + i] = (1 + n * .22) * (f[j * nx + i] === 2 ? 3.5 : 1); }
    // pockets between chairs that cannot be reached are left out
    const seen = new Int32Array(nx * nz), size = [0]; let id = 0; for (let i0 = 0; i0 < f.length; i0++) { if (!f[i0] || seen[i0]) continue; id++; let n = 0; const Q = [i0]; seen[i0] = id; while (Q.length) { const i = Q.pop(); n++; const x = i % nx; for (const j of [x ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, i - nx, i + nx]) if (j >= 0 && j < f.length && f[j] && !seen[j]) { seen[j] = id; Q.push(j); } } size.push(n); } for (let i = 0; i < f.length; i++) if (f[i] && size[seen[i]] < 26) f[i] = 0;
    return this.grid[k] = { f, c, nx, nz, s, x0, z0, y: y - .03, seen, size };
  }
  solid(x, y, z) { const h = this.G.sim.w.castRay(this.ry(x, y + .4, z), .75, true); return !!h; } // there is a floor under the place
  ry(x, y, z) { const r = this.r0 ??= { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: -1, z: 0 } }; r.origin.x = x; r.origin.y = y; r.origin.z = z; return r; }
  near(k, x, z, R = 2.4, part) { const g = this.cells(k), ci = Math.round((x - g.x0) / g.s), cj = Math.round((z - g.z0) / g.s), n = Math.ceil(R / g.s); let b = -1, bd = 1e9; for (let j = Math.max(0, cj - n); j <= Math.min(g.nz - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(g.nx - 1, ci + n); i++) if (g.f[j * g.nx + i] === 1 && (!part || g.seen[j * g.nx + i] === part)) { const d = (g.x0 + i * g.s - x) ** 2 + (g.z0 + j * g.s - z) ** 2; if (d < bd) { bd = d; b = j * g.nx + i; } } return bd <= R * R ? b : -1; }
  search(k, a, b) { // shortest comfortable way on one floor
    const g = this.cells(k), n = g.f.length, D = new Float32Array(n).fill(1e9), P = new Int32Array(n).fill(-1), done = new Uint8Array(n), H = []; const hx = b % g.nx, hz = (b / g.nx) | 0, h = i => Math.hypot(i % g.nx - hx, ((i / g.nx) | 0) - hz);
    const push = (v, p) => { let i = H.length; H.push([p, v]); while (i) { const q = (i - 1) >> 1; if (H[q][0] <= H[i][0]) break; [H[q], H[i]] = [H[i], H[q]]; i = q; } }, pop = () => { const t = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return t[1]; };
    D[a] = 0; push(a, h(a)); while (H.length) { const i = pop(); if (done[i]) continue; done[i] = 1; if (i === b) break; const x = i % g.nx, z = (i / g.nx) | 0; for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dz) continue; const u = x + dx, w = z + dz; if (u < 0 || w < 0 || u >= g.nx || w >= g.nz) continue; const j = w * g.nx + u; if (!g.f[j] || done[j]) continue; if (dx && dz && (!g.f[z * g.nx + u] || !g.f[w * g.nx + x])) continue; const d = D[i] + (dx && dz ? 1.414 : 1) * g.c[j]; if (d < D[j]) { D[j] = d; P[j] = i; push(j, d + h(j)); } } }
    if (P[b] < 0 && a !== b) return null; const L = []; for (let i = b; i >= 0; i = P[i]) L.push([g.x0 + (i % g.nx) * g.s, g.y, g.z0 + ((i / g.nx) | 0) * g.s]); L.reverse(); L.cost = D[b] * g.s; return L;
  }
  links() { // floors joined by stairs, worked out once
    if (this.lk) return this.lk; const F = this.G.B.ffl, L = this.lk = [], lv = y => ['OUT', ...FLOORS].find(k => Math.abs((k === 'OUT' ? 0 : F[k]) - y) < .3), used = new Set(), R = this.ramps;
    const ext = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [a[0] - (b[0] - a[0]) / l * d, a[1], a[2] - (b[2] - a[2]) / l * d]; };
    R.forEach((r, i) => { const s = lv(r[0][1]), chain = [ext(r[0], r[1], .35), r[0], r[1]]; if (!s) return; let e = r[1], g = 0; while (!lv(e[1]) && g++ < 4) { let bd = 2.6, bn = null; R.forEach((q, j) => { if (Math.abs(q[0][1] - e[1]) < .25) { const d = Math.hypot(q[0][0] - e[0], q[0][2] - e[2]); if (d < bd) { bd = d; bn = q; } } }); if (!bn) return; const p = chain[chain.length - 2], o = ext(e, p, .55), o2 = ext(bn[0], bn[1], .55); chain.push(o, o2, bn[0], bn[1]); e = bn[1]; } const t = lv(e[1]); if (!t) return; chain.push(ext(e, chain[chain.length - 2], .35)); L.push({ a: s, b: t, p: chain }); L.push({ a: t, b: s, p: [...chain].reverse() }); });
    return L;
  }
  // way from one place to another, over any number of floors
  route(k0, x0, z0, k1, x1, z1) {
    const flat = (k, a, b) => { const g = this.cells(k); let i = this.near(k, a[0], a[1]); if (i < 0) return null; let j = this.near(k, b[0], b[1], 2.4, g.seen[i]); if (j < 0) { j = this.near(k, b[0], b[1]); if (j < 0) return null; i = this.near(k, a[0], a[1], 1.6, g.seen[j]); if (i < 0) return null; } return this.search(k, i, j); }; if (k0 === k1) return flat(k0, [x0, z0], [x1, z1]);
    const L = this.links(), best = new Map(), Q = [{ k: k0, x: x0, z: z0, c: 0, p: [] }]; let end = null, n = 0;
    while (Q.length && n++ < 60) { Q.sort((a, b) => a.c - b.c); const q = Q.shift(); if (end && q.c >= end.c) break; if (q.k === k1) { const f = flat(q.k, [q.x, q.z], [x1, z1]); if (f && (!end || q.c + f.cost < end.c)) end = { c: q.c + f.cost, p: [...q.p, ...f] }; } for (const [i, l] of L.entries()) { if (l.a !== q.k) continue; const s = l.p[0], e = l.p[l.p.length - 1]; const key = i; const f = flat(q.k, [q.x, q.z], [s[0], s[2]]); if (!f) continue; let len = 0; for (let m = 1; m < l.p.length; m++) len += Math.hypot(l.p[m][0] - l.p[m - 1][0], l.p[m][1] - l.p[m - 1][1], l.p[m][2] - l.p[m - 1][2]); const c = q.c + f.cost + len * 1.2; if (best.has(key) && best.get(key) <= c) continue; best.set(key, c); Q.push({ k: l.b, x: e[0], z: e[2], c, p: [...q.p, ...f, ...l.p] }); } }
    return end && end.p;
  }
  smooth(P) { // even steps, then rounded until it feels like one movement
    const q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = q[q.length - 1], b = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d < .02) continue; const n = Math.ceil(d / .3); for (let j = 1; j <= n; j++) q.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, a[2] + (b[2] - a[2]) * j / n]); }
    for (let r = 0; r < 14; r++) for (let i = 1; i < q.length - 1; i++) { const a = q[i - 1], b = q[i + 1], c = q[i], x = c[0] + ((a[0] + b[0]) / 2 - c[0]) * .8, z = c[2] + ((a[2] + b[2]) / 2 - c[2]) * .8; if (this.ok(x, c[1], z)) { c[0] = x; c[2] = z; } c[1] += ((a[1] + b[1]) / 2 - c[1]) * .8; }
    return q;
  }
  ok(x, y, z) { const F = this.G.B.ffl; for (const k in F) if (Math.abs(F[k] - y) < .12 && z < .3) { const g = this.cells(k), i = Math.round((x - g.x0) / g.s), j = Math.round((z - g.z0) / g.s); return i >= 0 && j >= 0 && i < g.nx && j < g.nz && !!g.f[j * g.nx + i]; } return true; }
  // ---- flight
  fly(P, o = {}) { // P points on the floor; yaw and pitch at the end, or free look
    const q = this.smooth(P); if (q.length < 2) return false; const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2])); const len = L[L.length - 1]; if (len < .05) return false; this.G.goal = null; this.f = { q, L, len, d: o.d ?? cl(1.1 + len / (len > 30 ? 6.4 : 4.2), 1.3, 11), t: 0, yaw: o.yaw, pitch: o.pitch, look: o.look !== false, done: o.done, y0: this.G.yaw, p0: this.G.pitch }; document.body.classList.add('flying'); return true;
  }
  at(s) { const f = this.f, L = f.L; let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; L[m] <= s ? a = m : b = m; } const k = cl((s - L[a]) / Math.max(1e-5, L[b] - L[a]), 0, 1), p = f.q[a], r = f.q[b]; return [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k, p[2] + (r[2] - p[2]) * k]; }
  stop() { if (!this.f) return; this.f = null; document.body.classList.remove('flying'); const p = this.G.sim.pos; this.G.sim.warp(p.x, p.y + .02, p.z); }
  update(dt) {
    const f = this.f, G = this.G; if (!f) return false; f.t += dt; const u = cl(f.t / f.d, 0, 1), a = Math.min(.32, 1.1 / f.d), v = 1 / (1 - a), e = u < a ? v * u * u / (2 * a) : u < 1 - a ? v * (u - a / 2) : 1 - v * (1 - u) ** 2 / (2 * a), s = e * f.len, p = this.at(s); G.sim.warp(p[0], p[1], p[2]);
    if (f.look && !G.held2) { const n = this.at(Math.min(f.len, s + 1.9)), dx = n[0] - p[0], dz = n[2] - p[2], rest = f.len - s; let y = Math.hypot(dx, dz) > .25 ? Math.atan2(-dx, -dz) : G.yaw, pi = cl((n[1] - p[1]) * .22, -.3, .3) - .03; if (f.yaw !== undefined) { const k = T.MathUtils.smoothstep(2.6 - rest, 0, 2.6); y += wrap(f.yaw - y) * k; pi += (f.pitch - pi) * k; } const r = 1 - Math.exp(-dt * (u > .8 ? 5 : 3.2)); G.yaw += wrap(y - G.yaw) * r; G.pitch += (pi - G.pitch) * r; }
    if (u >= 1) { const d = f.done; this.f = null; document.body.classList.remove('flying'); if (f.yaw !== undefined) this.ease = [f.yaw, f.pitch, .7]; G.sim.warp(p[0], p[1] + .02, p[2]); d && d(); } return true;
  }
  settle(dt) { const e = this.ease; if (!e) return; const G = this.G, r = 1 - Math.exp(-dt * 5); G.yaw += wrap(e[0] - G.yaw) * r; G.pitch += (e[1] - G.pitch) * r; if ((e[2] -= dt) <= 0) this.ease = null; }
  here() { const G = this.G; return G.level || (G.sim.pos.z > -.2 ? 'OUT' : null); }
  to(k, x, z, yaw, pitch) { const G = this.G, p = G.sim.pos, k0 = this.here(); if (!k0) return false; this.stand(true); const P = this.route(k0, p.x, p.z, k || 'OUT', x, z); if (!P || !P.length) return false; return this.fly([[p.x, p.y, p.z], ...P], { yaw, pitch }); }
  tap(x, z) { const G = this.G, p = G.sim.pos, k = this.here(); if (!k) return false; const P = this.route(k, p.x, p.z, k, x, z); if (!P) return false; let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]); return this.fly([[p.x, p.y, p.z], ...P], { look: len > 9, d: cl(.55 + len / 3.6, .7, 7) }); }
  // ---- sitting
  seatAt(o, d, t) { let b = null, bd = .5; const G = this.G; for (const s of this.seats) { if (s.k !== G.level) continue; const y = G.B.ffl[s.k] + .62, dx = s.x - o.x, dy = y - o.y, dz = s.z - o.z, l = dx * d.x + dy * d.y + dz * d.z; if (l < .3 || l > Math.min(12, t + .9)) continue; const e = Math.hypot(dx - d.x * l, (dy - d.y * l) * .7, dz - d.z * l); if (e < bd) { bd = e; b = s; } } return b; }
  close() { const G = this.G, p = G.sim.pos; let b = null, bd = 1.7; if (!G.level) return null; const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw); for (const s of this.seats) { if (s.k !== G.level) continue; const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz); if (d < bd && (d < .5 || (dx * fx + dz * fz) / d > .45)) { bd = d; b = s; } } return b; }
  sit(s) {
    const G = this.G; this.stop(); if (this.on) this.on = null; const p = G.sim.pos, fx = Math.sin(s.r), fz = Math.cos(s.r), y = G.B.ffl[s.k]; // the front of a seat is its +z side
    let lap = null, bd = 1.5; for (const [k, x, h, z, r] of G.B.lap || []) { if (k !== s.k) continue; const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / d > .5) { bd = d; lap = { x, y: h, z, r }; } } const desk = s.t === 'chair' || s.t === 'bchair';
    this.back = [p.x, p.y, p.z]; const E = [s.x + fx * .06, y + s.h, s.z + fz * .06], yaw = Math.atan2(-fx, -fz); this.on = { s, t: 0, a: [G.camera.position.x, G.camera.position.y, G.camera.position.z], e: E, y0: G.yaw, p0: G.pitch, yaw, pitch: desk ? -.2 : -.06, lap, desk }; G.sim.pos.set(s.x, y, s.z); document.body.classList.add('seated'); G.ui.seat(this.on);
  }
  stand(now) { if (!this.on) return; const G = this.G, o = this.on; this.on = null; document.body.classList.remove('seated'); G.ui.seat(null); const c = this.back; let p = c; const i = this.near(o.s.k, o.s.x, o.s.z, 1.8); if (i >= 0) { const g = this.cells(o.s.k); p = [g.x0 + (i % g.nx) * g.s, g.y, g.z0 + ((i / g.nx) | 0) * g.s]; } G.sim.warp(p[0], p[1] + .02, p[2]); this.rise = now ? 0 : .8; this.from = G.camera.position.clone(); }
  camera(dt, cam) { // while seated; returns true when it has placed the camera
    const o = this.on, G = this.G; if (!o) return false; o.t = Math.min(1, o.t + dt / 1.15); const k = o.t * o.t * (3 - 2 * o.t), A = o.a, E = o.e; cam.position.set(A[0] + (E[0] - A[0]) * k, A[1] + (E[1] - A[1]) * k + Math.sin(k * Math.PI) * .04, A[2] + (E[2] - A[2]) * k); if (o.t < 1) { const r = 1 - Math.exp(-dt * 4.5); G.yaw += wrap(o.yaw - G.yaw) * r; G.pitch += (o.pitch - G.pitch) * r; } cam.rotation.set(G.pitch, G.yaw, 0, 'YXZ'); return true;
  }
}
