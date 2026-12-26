// People: ten different characters, thirty people at work, walking, talking and serving.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { indoor, loadBin } from './gfx.js';
const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export async function loadAnim(url) {
  const b = await loadBin(url), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, out = {};
  for (const [k, c] of Object.entries(H.clips)) { const tr = [], mv = k === 'walk' || k === 'run';
    for (const [nm, p, off, cnt] of c.tr) { const t = new Float32Array(cnt); for (let i = 0; i < cnt; i++) t[i] = c.dur * i / Math.max(1, cnt - 1); const name = nm.replace(/\s/g, '_');
      if (p === 'q') { const s = new Int16Array(b, o + off, cnt * 4), v = new Float32Array(cnt * 4); for (let i = 0; i < v.length; i++) v[i] = s[i] / 32767; tr.push(new T.QuaternionKeyframeTrack(name + '.quaternion', t, v)); }
      else if (nm === 'Bip01') { const v = new Float32Array(b.slice(o + off, o + off + cnt * 12)); if (mv) for (let i = 0; i < cnt; i++) { v[i * 3] = 0; v[i * 3 + 2] = 0; } tr.push(new T.VectorKeyframeTrack(name + '.position', t, v)); } }
    out[k] = new T.AnimationClip(k, c.dur, tr); }
  return out;
}
export const CAST = { host: 'Business_Male_06', suit: 'Business_Male_01', sk: 'Male_Adult_15', m1: 'Male_Adult_08', m2: 'Male_Adult_20', w1: 'Business_Female_01', w2: 'Female_Adult_09', w3: 'Female_Adult_14', w4: 'Female_Adult_15', guard: 'Security_Male_01' };
export class People {
  constructor(scene, B, C) { this.scene = scene; this.B = B; this.C = C; this.tpl = {}; this.all = []; }
  async load(keys) { if (!this.am) [this.am, this.af] = await Promise.all([loadAnim('a/anim_m.bin'), loadAnim('a/anim_f.bin')]);
    await Promise.all(keys.map(async k => { if (this.tpl[k]) return; const g = await ld.parseAsync(await loadBin('a/' + CAST[k] + '.glb'), ''); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; const m = o.material; m.envMapIntensity = .8; if (m.transparent) { m.transparent = false; m.alphaTest = .45; m.side = T.DoubleSide; } } }); this.tpl[k] = { s: g.scene, a: CAST[k].includes('Female') ? this.af : this.am, f: CAST[k].includes('Female') }; })); }
  make(k, o = {}) {
    if (!this.tpl[k]) k = { m2: 'm1', sk: 'suit', w3: 'w2', w4: 'w1' }[k] || 'm1'; const t = this.tpl[k], g = clone(t.s), p = { g, k, clips: t.a, act: {}, cur: null, female: t.f, spd: t.f ? 1.26 : 1.36, ...o }; g.scale.setScalar(o.scale || (t.f ? .97 : 1)); p.mats = [];
    g.traverse(q => { if (q.isMesh) { const ms = Array.isArray(q.material) ? q.material : [q.material]; const nw = ms.map(m => { const c = m.clone(); indoor(c, o.lamp, 1, 1); p.mats.push(c); return c; }); q.material = Array.isArray(q.material) ? nw : nw[0]; if (q.isSkinnedMesh) { q.boundingSphere = new T.Sphere(new T.Vector3(0, .9, 0), 1.3); q.computeBoundingSphere = () => {}; } } });
    p.mix = new T.AnimationMixer(g); p.light = (a, b, inn) => p.mats.forEach(m => { const u = m.userData.ir; u.uIr.value.set(inn ? Math.max(a, .3) : a, b); u.uIn.value = inn ? 1 : 0; });
    p.play = (n, f = .28, rate = 1) => { if (p.cur === n) { p.act[n].timeScale = rate; return; } const a = p.act[n] || (p.act[n] = p.mix.clipAction(p.clips[n])); a.reset(); a.timeScale = rate; a.fadeIn(f).play(); if (p.cur) p.act[p.cur].fadeOut(f); p.cur = n; if (o.offset) a.time = o.offset % p.clips[n].duration; }; return p;
  }
  populate(low) {
    const B = this.B, J = B.J, seats = J.seat.map((s, i) => ({ s, i })), put = (k, x, y, z, r, lv, o = {}) => { const p = this.make(k, { lamp: lv ? B.lamp[lv] : null, offset: Math.random() * 9, ...o }); p.g.position.set(x, y, z); p.g.rotation.y = r; p.lv = lv; if (lv) { B.f[lv].add(p.g); const [a, b] = B.irr(lv, x, z); p.light(a, b, true); } else { this.scene.add(p.g); p.light(0, 0, false); } p.home = [x, y, z, r]; this.all.push(p); this.fresh = 1; return p; };
    this.used = new Set(); const F = B.ffl; let rn = 7; const rnd = () => (rn = rn * 16807 % 2147483647) / 2147483647; const who = ['m1', 'w1', 'm2', 'w2', 'suit', 'w3', 'sk', 'w4'];
    // people at work at desks that have a laptop
    const per = low ? { LG: 2, GF: 2, F1: 4, F2: 4, TF: 3 } : { LG: 4, GF: 3, F1: 8, F2: 8, TF: 6 }; let w = 0;
    for (const k in per) { const c = seats.filter(q => q.s[0] === k && q.s[4] === 0 && q.s.lap); for (let i = 0; i < per[k] && c.length; i++) { const q = c.splice(Math.floor(rnd() * c.length), 1)[0], r = q.s[3] * Math.PI / 180, p = put(who[w++ % who.length], q.s[1] - Math.sin(r) * .02, F[k], q.s[2] - Math.cos(r) * .02, r, k); this.used.add(q.i); p.kind = 'work'; p.play(rnd() < .6 ? 'sitT' : 'sitK', 0); this.typing(p, rnd()); p.say = ['I come here every weekday. The floor is quiet in the morning.', 'We are a team of six and we share one office on this floor.', 'The internet and the backup power are the reason I stay here.', 'I started with one desk. Now my whole team sits here.'][w % 4]; } }
    // the people who run the building
    const rc = this.rec = put('w1', -.72, F.GF, -6.05, -Math.PI / 2, 'GF'); rc.kind = 'desk'; rc.play('idle', 0); rc.name = 'Reception'; rc.say = 'Welcome to Broad Peak Realty. Offices are on the first, second and third floors. The cafe is on the roof, and the lifts are on your left.';
    const gd = put('guard', -9.0, .06, 1.75, .25, null); gd.kind = 'guard'; gd.play('idle', 0); gd.name = 'Security'; gd.say = 'Good day. The entrance is up these steps. Visitors can park in any marked bay.'; this.guard = gd;
    const br = this.bar = put('m2', -1.5, F.RF, -1.02, Math.PI, 'RF'); br.kind = 'bar'; br.play('idle', 0); br.name = 'Cafe'; br.say = 'What can I get you?';
    // conversations
    const talk = (a, b, x, z, k, y, d = .52) => { const p = put(a, x - d, y, z, Math.PI / 2, k), q = put(b, x + d, y, z, -Math.PI / 2, k); p.kind = q.kind = 'talk'; p.play('talk', 0); q.play('idle', 0); p.pair = q; p.t = 0; p.say = q.say = 'We were just talking about taking the bigger office upstairs.'; };
    talk('suit', 'w2', 1.0, -4.9, 'F1', F.F1); talk('m1', 'w4', 8.7, -8.6, 'RF', F.RF); if (!low) { talk('sk', 'suit', 6.4, 2.3, null, .06); talk('w3', 'm2', -7.4, -6.1, 'GF', F.GF); }
    const st = (k, x, z, lv, r, a, say) => { const p = put(k, x, lv ? F[lv] : .06, z, r, lv); p.kind = 'stand'; p.play(a, 0); p.say = say; }; st('m2', -8.6, -5.6, 'F2', 2.2, 'call', 'One second, I am on a call.'); st('w3', 4.3, -8.1, 'TF', 0, 'drink', 'The coffee here is worth the climb.'); st('w4', 10.7, -5.4, 'RF', 1.3, 'text', 'You can see the Rawalpindi side from here.'); if (!low) st('sk', 14.0, 1.4, null, .5, 'text', 'Waiting for my ride.');
    // walkers indoors: loops of points on open floor
    const walk = (k, lv, pts) => { const j = lv ? pts.length >> 1 : 0, p = put(k, pts[j][0], lv ? F[lv] : .06, pts[j][1], 0, lv); p.kind = 'walk'; p.pts = pts; p.i = (j + 1) % pts.length; p.wait = 0; p.play('walk', 0); p.say = 'Good to see you. Have you been up to the roof cafe yet?'; return p; };
    this.walkers = []; const LP = this.C.loops || {}; for (const [lv, k, pts] of LP.in || []) walk(k, lv, pts); (LP.out || []).slice(0, low ? 4 : 9).forEach((pts, i) => walk(['sk', 'm1', 'w3', 'm2', 'sk', 'w4', 'suit', 'm1', 'w2'][i], null, pts));
  }
  typing(p, r) { // small hand movement on top of the seated clip
    const b = {}; p.g.traverse(o => { if (o.isBone && /Forearm|Hand$/.test(o.name)) b[o.name] = o; }); p.bones = Object.values(b); p.ph = r * 9; }
  update(dt, t, cam, level, inside, lowRate) {
    if (this.fresh) { this.fresh = 0; for (const p of this.all) p.mix.update(.4); } let n = 0; for (const p of this.all) {
      const vis = p.lv ? this.B.f[p.lv].visible : true; if (p.kind === 'walk') this.step(p, dt); const w = p.g.position, dx = w.x - cam.x, dy = w.y + 1 - cam.y, dz = w.z - cam.z, d = dx * dx + dy * dy * 2 + dz * dz; const far = p.lv ? (inside ? 26 : 34) : 120; p.g.visible = vis && d < far * far && !(p.lv && !inside && ['LG'].includes(p.lv)); if (!p.g.visible) continue;
      p.acc = (p.acc || 0) + dt; const iv = d < 100 ? 0 : d < 500 ? .04 : .09; if (p.acc >= iv) { p.mix.update(p.acc); p.acc = 0; if (p.bones && d < 200) { const s = Math.sin(t * 9 + p.ph) * .05 * (Math.sin(t * .7 + p.ph) > -.2 ? 1 : 0); for (const b of p.bones) b.rotateZ(s); } } n++;
      if (p.kind === 'talk' && p.pair) { p.t -= dt; if (p.t < 0) { p.t = 6 + Math.random() * 6; p.sw = !p.sw; p.play(p.sw ? 'talk' : 'idle'); p.pair.play(p.sw ? 'idle' : 'talk'); } }
      if (p.act2 && (p.act2 -= dt) < 0) { p.act2 = 0; p.play('idle'); }
    } this.shown = n;
  }
  step(p, dt) { const c = this.car; if (c && !p.lv) { const dx = p.g.position.x - c.pos.x, dz = p.g.position.z - c.pos.z, d = Math.hypot(dx, dz); if (d < 7 && Math.abs(c.c.speed) > .4) { if ((dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) * c.c.speed > 0) p.stop = .8; if (d < 3.2) { p.g.position.x += dx / d * dt * 3.4; p.g.position.z += dz / d * dt * 3.4; } } } const v = this.you; if (v && p.stop <= .3 || !p.stop) { const dx = v.x - p.g.position.x, dz = v.z - p.g.position.z, d = Math.hypot(dx, dz); if (Math.abs(v.y - p.g.position.y) < 1 && d < 1.05 && dx * Math.sin(p.g.rotation.y) + dz * Math.cos(p.g.rotation.y) > .1) p.stop = 1.2; } if (p.stop > 0) { p.stop -= dt; p.play('idle'); return; } const g = p.g, a = p.pts[p.i], dx = a[0] - g.position.x, dz = a[1] - g.position.z, d = Math.hypot(dx, dz); if (p.wait > 0) { p.wait -= dt; if (p.wait <= 0) p.play('walk'); return; } if (d < .12) { if (a[2]) { p.wait = a[2]; p.play(p.i % 2 ? 'text' : 'look'); } p.i = (p.i + 1) % p.pts.length; return; } let r = Math.atan2(dx, dz) - g.rotation.y; r = Math.atan2(Math.sin(r), Math.cos(r)); g.rotation.y += Math.sign(r) * Math.min(Math.abs(r), dt * 5); const s = Math.min(d, p.spd * dt * Math.max(.15, Math.cos(r))); p.play('walk'); g.position.x += dx / d * s; g.position.z += dz / d * s; if (p.lv) { const k = this.B.irr(p.lv, g.position.x, g.position.z); p.light(k[0], k[1], true); } }
}
