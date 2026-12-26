// Broad Peak Realty: walk through the building. Loads the parts, moves the visitor, draws every frame.
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, loadBin, loadMats, readPack, Sky, indoor } from './gfx.js';
import { Building, FLOORS, FNAME, merge } from './building.js';
import { World } from './world.js';
import { Car, CARS } from './car.js';
import { People } from './people.js';
import { Sim, FIXED } from './sim.js';
import { Snd } from './audio.js';
import { UI, ic } from './ui.js';
import { Place } from './place.js';
import { AirPass, Mirror, Weather, WX } from './air.js';
import { Drive } from './drive.js';
import { Tour } from './tour.js';
import { Glide } from './glide.js';
import { Shade } from './shade.js';

const CFG = window.BPCFG || {}, q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches, TEST = q.has('test');
// only a computer with a strong graphics card draws the extra effects; everyone else gets the same building with a lighter picture
const card = (() => { try { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'), n = String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)); c.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch (e) { return ''; } })();
const soft = /swiftshader|llvmpipe|software|basic render/i.test(card), strong = /rtx|radeon rx|radeon pro|arc\(tm\) [ab]\d|apple m\d|geforce gtx 1[06]/i.test(card);
const low = q.get('q') ? q.get('q') === 'low' : touch || !strong;
const safe = low && (q.has('safe') || (() => { try { return sessionStorage.getItem('bp-safe') === '1'; } catch (e) { return false; } })()); // a phone whose graphics stopped once gets a lighter picture
U.lite = low;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const G = { mode: 'load', wx: 'clear', wk: { cov: 0, fog: .0011, rain: 0, sun: 1, sh: .3, mist: .1 }, yaw: 0, pitch: 0, dist: 0, hour: 9.2, inside: false, level: null, low, touch, keys: {}, joy: [0, 0], lights: {}, T, CARS, FNAME };

// ------------------------------------------------------------------ picture
const cv = document.getElementById('c'); if (!card) { new UI(G).film(); throw new Error('no 3D graphics'); } const R = G.R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST });
R.toneMapping = { aces: T.ACESFilmicToneMapping, agx: T.AgXToneMapping, neutral: T.NeutralToneMapping }[q.get('tm') || 'aces']; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
const S = G.S = new T.Scene(), cam = G.camera = new T.PerspectiveCamera(66, 1, low ? .1 : .05, 5200); cam.rotation.order = 'YXZ';
// sharpness: the picture is drawn at the full resolution of the screen; while moving, a slow device may draw fewer pixels, never fewer than the floor below
// phones keep one steady size, because changing it makes the picture jump and uses up memory
const DPR = devicePixelRatio || 1, full = () => Math.min(DPR, 2, Math.sqrt((safe ? 1.2e6 : low ? 3.2e6 : 6e6) / (innerWidth * innerHeight))), least = () => Math.min(full(), touch ? 1.35 : 1);
let mv0 = Math.min(full(), 2), pr = mv0, cutk = 1;
const sky = G.sky = new Sky(R, S, low); sky.light.shadow.mapSize.setScalar(safe ? 1024 : low ? 2048 : 4096); sky.light.shadow.bias = -.0006; sky.light.shadow.normalBias = low ? .05 : .035; sky.light.shadow.radius = 1.1;
let comp, bloom, air; const mirror = G.mirror = low ? { hide: [], draw() { } } : new Mirror(R, S, low);
if (!low) { const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(4, 4) }); comp = new EffectComposer(R, rt); comp.addPass(new RenderPass(S, cam)); air = G.air = new AirPass(cam); comp.addPass(air); bloom = new UnrealBloomPass(new T.Vector2(256, 256), .1, .4, 1.3); comp.addPass(bloom); comp.addPass(new OutputPass()); }
function size() { const w = innerWidth, h = innerHeight; R.setPixelRatio(pr); R.setSize(w, h, false); if (comp) { comp.setPixelRatio(pr); comp.setSize(w, h); } cam.aspect = w / h; fov(); }
function fov() { const a = cam.aspect, w = G.mode === 'drive' ? 58 : 66; cam.fov = a < 1 ? Math.min(80, Math.max(w, 2 * Math.atan(Math.tan(27 * Math.PI / 180) / a) * 57.3)) : w; cam.updateProjectionMatrix(); }
addEventListener('resize', () => { if (low) pr = mv0 = Math.max(least(), full() * cutk); else { mv0 = Math.min(mv0, full()); pr = Math.min(pr, full()); } size(); }); size(); G.fovNow = fov;
const ui = G.ui = new UI(G), snd = G.snd = new Snd(), sim = G.sim = new Sim();

// ------------------------------------------------------------------ load
const HOME = 7, LAMP = 4.2; let B, W, P, PL, car, wea, GL, myLap;
async function load() {
  const tot = low ? 17.6e6 : 27e6; let got = 0; const pg = n => { got += n; ui.progress(Math.min(.97, got / tot)); }, J = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const tl = new T.TextureLoader(), lms = low ? 't/lms_' : 't/lm_', tex = {}, keys = FLOORS.flatMap(k => ['A', 'B'].map(a => k + '_' + a));
  const [bj, cj, lmr, irr, bb, cb, ib, sb, dn, kb, ki, lb] = await Promise.all([J('a/bld.json'), J('a/city.json'), J('a/lm.json'), loadBin('a/irr.bin', pg), loadBin('a/bld.bin', pg), loadBin('a/city.bin', pg), loadBin('a/items.bin', pg), loadBin('a/signs.bin', pg), loadBin(low ? 'a/carsl.bin' : 'a/cars.bin', pg), loadBin('a/c_porsche.bin', pg), J('a/cars.json'), loadBin('a/lift.bin', pg),
    tl.loadAsync('t/cars.webp').then(t => { t.flipY = false; t.anisotropy = 4; U.car.value = t; }), tl.loadAsync(low ? 't/skys.webp' : 't/sky.webp').then(t => { sky.clouds(t.image); t.dispose(); }), loadMats(low, pg),
    ...keys.map(k => tl.loadAsync(lms + k + '.webp').then(t => { t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.anisotropy = 1; tex[k] = t; pg(3e5); }))]);
  const ig = {}; FLOORS.forEach((k, i) => ig[k] = new Uint8Array(irr, i * 96 * 54 * 2, 96 * 54 * 2)); G.C = cj; G.J = bj; sky.set(G.hour, true);
  B = G.B = new Building({ scene: S, J: bj, bin: bb, signBin: sb, itemBin: ib, liftBin: lb, tex, lmr, irrG: ig, low }); const n = new DataView(ib).getUint32(0, true), IH = JSON.parse(new TextDecoder().decode(new Uint8Array(ib, 4, n)));
  await sim.init(bj, cj, IH); B.build(); W = G.W = new World({ R, scene: S, C: cj, cityBin: cb, carsBin: dn, kindInfo: ki, sim, low, bay: -1, home: HOME }); await W.build();
  car = G.car = new Car(S, sim, low, ki); car.cache.porsche = readPack(kb); await car.set('porsche', cj.bays[HOME][0], cj.bays[HOME][1], 0); snd.setEngine(CARS.porsche);
  for (const k of FLOORS) { G.lights[k] = 1; B.lamp[k].value = LAMP; }
  B.onDing = L => { if (Math.hypot(sim.pos.x - L.cx, sim.pos.z - L.cz) < 9) snd.ding(); }; B.gates = B.lift.map(L => { L.gt = {}; for (const k of FLOORS.slice(0, 5)) L.gt[k] = sim.gate(-10.02, B.ffl[k], L.z0, L.z1); return L.gt; });
  wea = G.wea = new Weather(S, cj.lamps, low); mirror.hide.push(wea.r, wea.beam, wea.s); rail(); PL = G.PL = new Place(G, B, W, S, sim, low); PL.board(0); posters(); mirror.hide.push(PL.gr); live();
  P = G.P = new People(S, B, cj); B.shootCabin(R); B.mirrorOn = () => { };
  start(); rooms(); G.dr = new Drive(G, ic); G.tour = new Tour(G, ic); GL = G.gl = new Glide(G); { const g = B.laptopGeo(), m = myLap = new T.Mesh(g, indoor(new T.MeshStandardMaterial({ color: 0xaab0b8, roughness: .4, metalness: .6 }), null, 1.1, .5)); m.add(new T.Mesh(new T.PlaneGeometry(.31, .19).translate(0, .118, -.062).rotateX(-.3), new T.MeshBasicMaterial({ map: (() => { const t = new T.TextureLoader().load('r/front_s.webp'); t.colorSpace = T.SRGBColorSpace; return t; })(), toneMapped: false }))); m.visible = false; S.add(m); } try { R.compile(S, cam); } catch (e) { } ui.progress(1); G.ready = true; G.mode = 'walk'; ui.ready();
  setTimeout(() => P.load(low ? ['host', 'm1', 'w1', 'w2', 'guard', 'suit'] : ['host', 'm1', 'm2', 'w1', 'w2', 'sk', 'guard', 'suit', 'w3', 'w4']).then(() => { P.populate(low); G.full = true; if (low && !safe) loadBin('a/cars.bin').then(b => W.fine(b)).catch(() => { }); }).catch(e => console.warn('people', e)), TEST ? 0 : 1800);
}
// what polished steel, glass and stone reflect: a picture of each floor taken from inside it
function rooms() {
  const at = { LG: [2.4, 1.5, -5.4], GF: [-5.2, 1.5, -5.6], F1: [-1.5, 1.5, -5.7], F2: [4.6, 1.5, -8.6], TF: [4.6, 1.5, -8.6], RF: [1, 1.5, -5] }, pm = new T.PMREMGenerator(R), set = (m, t) => { m.envMap = t; m.needsUpdate = true; }; G.env = {}; let one = null;
  for (const k of FLOORS) { if (low && k !== 'GF') { G.env[k] = G.env.GF || null; continue; } FLOORS.forEach(j => B.f[j].visible = j === k); W.root.visible = false; const o = G.env[k] = pm.fromScene(S, 0, .05, 60, { size: low ? 128 : 256, position: new T.Vector3(at[k][0], B.ffl[k] + at[k][1], at[k][2]) }).texture; one ??= o; }
  FLOORS.forEach(k => { G.env[k] ??= one; B.f[k].visible = true; B.f[k].traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) set(m, G.env[k]); }); }); set(B.liftM, G.env.GF); W.root.visible = true; pm.dispose();
}
function rail() { const y = B.ffl.RF, m = indoor(new T.MeshStandardMaterial({ color: 0x15171b, roughness: .5, metalness: .5 }), null, .2, .7), bx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), L = [bx(1.25, .05, .05, 5.31, y + 1.05, -4.42), bx(1.25, .03, .03, 5.31, y + .12, -4.42)]; for (let i = 0; i < 9; i++) L.push(bx(.018, 1, .018, 4.72 + i * .147, y + .55, -4.42)); const q = new T.Mesh(merge(L), m); q.castShadow = true; B.f.RF.add(q); }
function posters() { // the frosted film with lime shapes that is on the front windows, and screens that are switched off
  B.post.forEach((p, n) => { const c = p.c, x = c.getContext('2d'), w = c.width, h = c.height, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d5e2dd'); g.addColorStop(.5, '#e3ebe7'); g.addColorStop(1, '#ccd8d2'); x.fillStyle = g; x.fillRect(0, 0, w, h); const rr = (a, b, u, v, r) => { x.beginPath(); x.roundRect(a * w, b * h, u * w, v * h, r * h); x.fill(); }, lime = '#b9c63f', y0 = .27, k = p.wide ? 6 : 2; for (let i = 0; i < k; i++) { const a = (i + .06) / k, u = .88 / k; x.fillStyle = lime; rr(a, y0, u, .5, .012); x.fillStyle = '#e1eae6'; const t = (i + n * 2) % 4; if (t === 0) { rr(a + u * .34, y0 + .22, u * .32, .3, .02); } else if (t === 1) { rr(a + u * .3, y0 - .02, u * .4, .2, .02); rr(a + u * .3, y0 + .33, u * .4, .2, .02); } else if (t === 2) { rr(a + u * .62, y0 + .12, u * .4, .13, .02); rr(a - u * .02, y0 + .33, u * .36, .13, .02); } else { rr(a + u * .3, y0 + .16, u * .4, .17, .04); } } x.globalAlpha = .10; for (let i = 0; i < 26; i++) { x.fillStyle = i % 2 ? '#fff' : '#6c7f76'; x.fillRect(0, Math.random() * h, w, 1 + Math.random() * h * .02); } x.globalAlpha = 1; x.fillStyle = 'rgba(16,20,22,.9)'; for (let i = 1; i < (p.wide ? 2 : 1); i++) x.fillRect(w * i / 2 - w * .004, 0, w * .008, h); p.t.needsUpdate = true; });
  const s = B.game, x = s.c.getContext('2d'), g = x.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, '#16181c'); g.addColorStop(.45, '#0a0b0d'); g.addColorStop(1, '#0c0d10'); x.fillStyle = g; x.fillRect(0, 0, 640, 360); s.t.needsUpdate = true;
}
// weather in Islamabad now, only where the page is allowed to ask for it
const WC = c => c <= 1 ? ['clear', 'Clear'] : c === 2 ? ['clear', 'Partly cloudy'] : c === 3 ? ['cloud', 'Cloudy'] : c < 50 ? ['haze', 'Hazy'] : c < 95 ? ['rain', 'Rain'] : ['storm', 'Storm'];
async function live() { if (TEST) return; try { const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=33.519&longitude=73.091&current=temperature_2m,weather_code'); if (!r.ok) return; const c = (await r.json()).current, [k, txt] = WC(c.weather_code); G.live = { t: Math.round(c.temperature_2m), k, txt }; ui.sync(); } catch (e) { } }
G.now = () => { const d = new Date(Date.now() + 5 * 36e5); G.setHour(d.getUTCHours() + d.getUTCMinutes() / 60); if (G.live) G.setWeather(G.live.k); };

// ------------------------------------------------------------------ places and movement
const fy = k => B.ffl[k]; sim.clear = (x, y, z) => !sim.w.intersectionWithShape({ x, y: y + sim.h + sim.r + .06, z }, { x: 0, y: 0, z: 0, w: 1 }, sim.pc.shape, undefined, 0x0001ffff, sim.pc);
function start() { go(q.get('at') && ROOM[q.get('at')] ? q.get('at') : 'front', true); }
// name, floor, position, direction of view; the same list drives the floor panel
export const ROOM = G.ROOM = {
  front: ['Front of the building', null, 13.4, 19.2, .53, .15], entry: ['Entrance', 'GF', -10.75, -.45, -.02, -.03], reception: ['Reception', 'GF', -7.5, -6.9, -1.45, -.05], board: ['Boardroom', 'GF', -8.35, -9.65, -1.2, -.1], gdesk: ['Work hall, 22 seats', 'GF', .55, -8.4, -.98, -.08], gteam: ['Work hall, 14 seats', 'GF', 8.4, -4.3, 3.0, -.1], wash: ['Washroom', 'GF', -11.55, -11.2, -1.66, -.08], hall: ['Co-working hall', 'LG', 7.9, -9.65, 1.42, -.05], lounge: ['Lounge', 'LG', 1.7, -4.5, -2.45, -.08], stair: ['Seating stairs', 'LG', 2.6, -3.0, 1.62, .03], games: ['Common room', 'LG', 6.45, -2.1, -1.27, -.05], manager: ['Executive office', 'LG', -7.3, -4.2, 2.2, -.1],
  mezz: ['Shared table', 'F1', .9, -8.0, 1.95, -.08], meet1: ['Meeting rooms', 'F1', .9, -5.0, -1.1, -.05], off1: ['Work hall, 18 seats', 'F1', -3.95, -9.4, .6, -.1], pods: ['Booth and pod', 'F1', 8.8, -8.5, -2.4, -.05], fire: ['Fire stair', 'F1', 11.55, -8.75, .45, .05], meet2: ['Glass meeting rooms', 'F2', 1.0, -8.3, 1.82, -.05], open2: ['Work hall, 24 seats', 'F2', .5, -4.1, 1.93, -.08], off2: ['Work hall, 14 seats', 'F2', 6.85, -9.4, .75, -.1], lounge3: ['Lounge', 'TF', 3.9, -8.55, -2.05, -.08], off3: ['Team room, 8 seats', 'TF', 2.15, -9.4, .05, -.1], open3: ['Work hall, 24 seats', 'TF', .5, -4.1, 1.93, -.08],
  roof: ['Roof cafe', 'RF', 2.3, -4.4, 1.85, -.04], terrace: ['Terrace', 'RF', -1.6, -12.3, -2.25, -.04], view: ['View from the roof', 'RF', 8.6, -7.3, -2.5, -.03]
};
// inside the building the finished pictures of the rooms take over: they load at once and run smoothly on every phone
const VIEW = { entry: 'gf_entry', reception: 'gf_desk', board: 'gf_board', gdesk: 'gf_hall', gteam: 'gf_team', wash: 'gf_lift', hall: 'lg_hall', lounge: 'lg_lounge', stair: 'lg_lounge', games: 'lg_games', manager: 'lg_office', mezz: 'f1_mezz', meet1: 'f1_mezz', off1: 'f1_off', pods: 'f1_pods', fire: 'f1_pods', meet2: 'f2_meet', open2: 'f2_open', off2: 'f2_off', lounge3: 'tf_lounge', off3: 'tf_room', open3: 'tf_open', roof: 'rf_cafe', terrace: 'rf_terrace', view: 'rf_view' };
G.photo = !q.has('free') && !TEST; const LOOK = document.getElementById('look');
G.look = at => { if (G.looking) return; G.looking = true; GL && GL.stop(); G.goal = null; ui.closeAll(); G.joy = [0, 0]; for (const k in K) K[k] = false; const f = document.createElement('iframe'); f.title = 'Inside the building'; f.src = (CFG.dir || '') + 'look.html?walk&at=' + at; LOOK.replaceChildren(f); LOOK.classList.add('on'); f.onload = () => { f.focus(); setTimeout(() => { G.pause = true; if (snd.x) snd.x.suspend(); }, 350); }; };
G.outside = () => { if (!G.looking) return; G.pause = false; G.looking = false; if (snd.x && !ui.mute) snd.x.resume(); sim.warp(-9.6, .08, 3.4); sim.step(); G.yaw = -2.55; G.pitch = .02; G.snap = true; G.jump = 1; sky.dirty = true; LOOK.classList.remove('on'); setTimeout(() => LOOK.replaceChildren(), 400); };
addEventListener('message', e => { if (e.origin === location.origin && e.data && (e.data.bp === 'out' || e.data.bp === 'close') && G.looking) G.outside(); });
function go(id, quiet) { const r = ROOM[id]; if (!r) return; if (G.photo && VIEW[id]) return G.look(VIEW[id]); ui.closeAll(); if (!quiet && !calm && G.mode === 'walk' && !G.inLift && GL && GL.to(r[1], r[2], r[3], r[4], r[5])) return; if (GL) { GL.stop(); GL.stand(true); GL.ease = null; } if (G.mode === 'drive') exitCar(true); const y = r[1] ? fy(r[1]) + .02 : .08; let p = [r[2], r[3]]; o: for (let d = 0; d < 1.8; d += .2) for (let a = 0; a < 8; a++) { const u = r[2] + Math.cos(a * .785) * d, v = r[3] + Math.sin(a * .785) * d; if (sim.clear(u, y, v)) { p = [u, v]; break o; } } sim.warp(p[0], y, p[1]); sim.step(); G.goal = null; G.yaw = r[4]; G.pitch = r[5]; G.snap = true; sky.dirty = true; if (!quiet) ui.fade(); G.still = 0; }
G.go = go; G.ui.seat0 = o => { if (!myLap) return; myLap.visible = !!(o && o.desk && !o.lap); if (myLap.visible) { const d = .56, r = o.s.r; myLap.position.set(o.s.x + Math.sin(r) * d, B.ffl[o.s.k] + .757, o.s.z + Math.cos(r) * d); myLap.rotation.y = r + Math.PI; } };
G.setHour = h => { G.hour = (h + 24) % 24; ui.sync(); }; G.setWeather = (k, now) => { if (!WX[k]) return; G.wx = k; if (now) { Object.assign(G.wk, WX[k]); U.wet.value = WX[k].rain > .1 ? 1 : 0; } ui.sync(); };
G.enterCar = () => { if (CFG.drive === false) return; GL.stop(); GL.stand(true); if (car.pos.distanceTo(sim.pos) > 4 && G.inB) ui.fade(); ui.closeAll(); G.mode = 'drive'; G.goal = null; G.snap = true; G.dr.show(true); sim.pc.setEnabled(false); snd.start(); snd.car(true); snd.starter(); sim.ignition(true); G.yaw = car.yaw + (Math.abs(car.pos.z) < 9 && Math.abs(car.pos.x) < 14 ? .62 : Math.PI); G.free = 1.4; G.snap = false; G.pitch = -.12; G.dist = 5; fov(); document.getElementById('hint').classList.remove('on'); ui.mode(); };
function exitCar(now) { if (!now && Math.abs(car.c.speed) > 1.2) return ui.note('Stop the car first'); const y = car.yaw; for (const [sx, sz] of [[1.75, .2], [-1.75, .2], [0, -3.2], [0, 3.6]]) { const x = car.pos.x + Math.cos(y) * sx + Math.sin(y) * sz, z = car.pos.z - Math.sin(y) * sx + Math.cos(y) * sz; if (sim.clear(x, .1, z)) { sim.warp(x, .1, z); break; } } if (now) car.c.body.setLinvel({ x: 0, y: 0, z: 0 }, true); G.mode = 'walk'; G.dr.show(false); cam.near = low ? .1 : .05; car.lights = undefined; car.c.steer = 0; sim.ignition(false); snd.car(false); fov(); G.yaw = Math.atan2(sim.pos.x, sim.pos.z); G.pitch = .05; G.snap = true; ui.mode(); }
G.exitCar = exitCar;
G.pickCar = async k => { if (k === car.k) return true; if (Math.abs(car.c.speed) > 1.5) { ui.note('Stop the car first'); return false; } const was = car.c.on, p = car.pos.clone(), y = car.yaw; try { await car.set(k, p.x, p.z, y); } catch (e) { ui.note('This car could not load. Check the connection.'); return false; } snd.setEngine(CARS[k]); if (was) sim.ignition(true); if (G.mode === 'walk' && Math.hypot(sim.pos.x - p.x, sim.pos.z - p.z) < 1.9) { const x = p.x + Math.cos(y) * 2.1, z = p.z - Math.sin(y) * 2.1; if (sim.clear(x, .1, z)) sim.warp(x, .1, z); } sky.dirty = true; G.near = null; return true; };
G.toggleLights = (k = G.level) => { if (!k) return; G.lights[k] = G.lights[k] ? 0 : 1; snd.click(); ui.sync(); };

// ------------------------------------------------------------------ input
const K = G.keys, LK = { Digit1: 'F1', Digit2: 'F2', Digit3: 'TF', Digit0: 'GF', KeyG: 'GF', KeyB: 'LG' };
addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,textarea,select')) return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && !(ui.open && e.target.closest('button,input'))) e.preventDefault(); if (e.repeat) return; K[e.code] = 1; if (!G.ready) return; const c = e.code; if (G.inLift && LK[c]) { snd.click(); B.call(G.inLift, LK[c]); } else if (c === 'KeyE') G.act && G.act(); else if (G.mode === 'tour') { if (c === 'Space') G.tour.pause(); else if (c === 'ArrowRight') G.tour.go(G.tour.i + 1); else if (c === 'ArrowLeft') G.tour.go(G.tour.i - 1); else if (c === 'Escape') G.tour.stop(); } else if (G.mode === 'drive' && c === 'KeyC') G.dr.nextCam(); else if (G.mode === 'drive' && c === 'KeyH') snd.horn(); else if (G.mode === 'drive' && c === 'KeyL') document.getElementById('dlamp').click(); else if (G.mode === 'drive' && c === 'KeyR') G.dr.reset(); else if (c === 'KeyM') ui.toggle('floors'); else if (c === 'KeyT') ui.toggle('light'); else if (c === 'Escape') ui.open ? ui.closeAll() : ui.leave(); });
addEventListener('keyup', e => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; });
const pt = new Map(); let moved = 0, sp = [0, 0];
cv.addEventListener('pointerdown', e => { if (!G.ready) return; document.activeElement?.blur?.(); if (ui.open) ui.closeAll(); pt.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; sp = [0, 0]; try { cv.setPointerCapture(e.pointerId); } catch (x) { } snd.start(); });
cv.addEventListener('pointermove', e => { const p = pt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], k = cam.fov / 57.3 / innerHeight * 1.25; pt.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; if (GL) { GL.ease = null; if (GL.f) GL.f.look = false; } G.yaw += dx * k; G.pitch = T.MathUtils.clamp(G.pitch + dy * k, -1.4, 1.4); sp = [dx * k, dy * k]; G.free = 1.6; });
const up = e => { if (!pt.delete(e.pointerId)) return; if (moved < 7 && e.type === 'pointerup' && G.mode === 'walk') tap(e.clientX, e.clientY); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); G.zoom = T.MathUtils.clamp((G.zoom || 1) * (1 - e.deltaY * .001), 1, 2.6); }, { passive: false });
const rc = new T.Raycaster(), hit = new T.Vector3();
function tap(px, py) { // walk to the point on the floor, press a lift button, or call a lift
  rc.setFromCamera(new T.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), cam); const o = rc.ray.origin, d = rc.ray.direction, L = G.inLift;
  if (L) { const X = L.cx + .72, t = (X - o.x) / d.x; if (t > 0) { hit.copy(d).multiplyScalar(t).add(o); const y = hit.y - L.y, z = hit.z - L.cz; if (z < -.44 && z > -.66) { const i = Math.round((y - .98) / .105); if (i >= 0 && i < 5 && Math.abs(y - .98 - i * .105) < .05) { snd.click(); B.call(L, FLOORS[i]); return; } } } }
  { const t = sim.ray(o, d, 14), s = GL.seatAt(o, d, t); if (s && (!GL.on || GL.on.s !== s)) { GL.sit(s); return; } if (GL.on) { GL.stand(); return; } }
  if (Math.abs(d.y) < .02) return; const y0 = G.level ? fy(G.level) : 0; let t = (y0 - o.y) / d.y; if (t < 0 || t > 45) return; const w = sim.ray ? sim.ray(o, d, t - .3) : t; hit.copy(d).multiplyScalar(Math.max(.4, Math.min(t, w - .35))).add(o); if (GL.tap(hit.x, hit.z)) { G.goal = { x: hit.x, z: hit.z, n: 0, best: 1e9, fly: 1 }; ui.mark(hit.x, y0, hit.z); return; } G.goal = { x: hit.x, z: hit.z, n: 0, best: 1e9 }; ui.mark(hit.x, y0, hit.z);
}

// ------------------------------------------------------------------ frame
const v3 = new T.Vector3(), v4 = new T.Vector3(), foc = new T.Vector3(), vel = new T.Vector3(); let acc = 0, tm = 0, stepD = 0, fr = 0, bob = 0, shT = 0, last = new T.Vector3(), scan = 0, lt = 4, fl2 = 0;
const lift = () => { const p = sim.pos; for (const L of B.lift) if (p.x > L.x0 - .02 && p.x < L.x1 + .1 && p.z > L.z0 && p.z < L.z1 && Math.abs(p.y - L.y) < .5) return L; return null; };
function weather(dt) {
  const w = G.wk, t = WX[G.wx], k = Math.min(1, dt * .7); for (const q of ['cov', 'fog', 'rain', 'sun', 'sh', 'mist']) w[q] += (t[q] - w[q]) * k; U.rain.value = w.rain > .03 ? w.rain : 0; U.wet.value = T.MathUtils.clamp(U.wet.value + (w.rain > .25 ? dt * .16 : -dt * .018), 0, 1); sim.grip = 1 - U.wet.value * .22;
  sky.k = w.sun; sky.cov = w.cov; if (Math.abs(w.cov - (G.wc ?? -1)) > .03) { G.wc = w.cov; G.hs = -1; }
  if (G.wx === 'storm') { lt -= dt; if (lt < 0) { lt = 7 + Math.random() * 11; if (!calm) fl2 = .34; snd.thunder(.6 + Math.random() * 2); } } fl2 = Math.max(0, fl2 - dt); U.flash.value = fl2 > 0 ? (fl2 > .26 ? .75 : fl2 > .2 ? .1 : .9 * fl2 / .2) : 0; S.fog.density = w.fog * .55 + .0002; if (W.pano) { const q = W.pano.material.userData, L = sky.light, k = up1(L.intensity); q.day.value.set(L.color.r * k + U.dayCol.value.r * .3, L.color.g * k + U.dayCol.value.g * .3, L.color.b * k + U.dayCol.value.b * .3).multiplyScalar(sky.day); q.fog.value.copy(S.fog.color); q.k.value = Math.min(.96, .08 + w.fog * 58); q.nt.value = n0(); }
}
const up1 = i => Math.min(.75, i / 4.4), n0 = () => U.night.value;
export function tick(dt) {
  tm += dt; U.time.value = tm; if (!G.ready) return; fr++; const p = sim.pos;
  if (Math.abs(G.hour - (G.hs ?? -1)) > .012) { sky.set(G.hour); G.hs = G.hour; shT = 0; } weather(dt); const n = U.night.value;
  for (const k of FLOORS) { const l = B.lamp[k], w = G.lights[k] ? LAMP : 0; l.value += (w - l.value) * Math.min(1, dt * 9); B.f[k].userData.lampM.color.setScalar(.06 + l.value / LAMP * 2.2); }
  const sm = B.sm; sm.dao.emissiveIntensity = n * .8; sm.pill.emissiveIntensity = n * 1.1; sm.com.emissiveIntensity = n * .2; sm.dk.emissiveIntensity = n * .85; sm.dky.emissiveIntensity = n * 1.8; B.cubeM.emissiveIntensity = .12 + n; for (const [m, o] of B.halo) m.opacity = n * o * .22;
  // movement
  const mv = [0, 0]; if (!ui.block) { mv[0] = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + G.joy[0]; mv[1] = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) + G.joy[1]; }
  const ml = Math.hypot(...mv), walk = G.mode === 'walk', touring = G.mode === 'tour', run = K.ShiftLeft || K.ShiftRight || (touch && Math.hypot(...G.joy) > .94); let sy = Math.sin(G.yaw), cy = Math.cos(G.yaw), vx = 0, vz = 0; if (ml > .05 && G.mode === 'walk') { G.goal = null; GL.stop(); GL.ease = null; if (GL.on && GL.on.t > .6) GL.stand(); } const flying = G.mode === 'walk' && GL.update(dt); if (flying && G.goal) G.goal.n = 0; if (!flying && G.goal && G.goal.fly) { G.goal = null; ui.mark(null); } GL.settle(dt);
  if (walk && ml > .05) { const s = (run ? (G.inside ? 4.4 : 8) : (G.inside ? 2.6 : 4.2)) * Math.min(1, ml), a = mv[0] / ml, b = mv[1] / ml; vx = (-sy * b + cy * a) * s; vz = (-cy * b - sy * a) * s; }
  else if (walk && G.goal && !G.goal.fly) { const g = G.goal, dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz); if (d < .18) G.goal = null; else { if (d < g.best - .02) { g.best = d; g.n = 0; } else if ((g.n += dt) > .7) G.goal = null; const s = Math.min(G.inside ? 3 : 5, .5 + d * 2.2); vx = dx / d * s; vz = dz / d * s; } if (!G.goal) ui.mark(null); }
  if (!pt.size && (Math.abs(sp[0]) + Math.abs(sp[1])) > 1e-4) { const f = Math.exp(-dt * 7); sp[0] *= f; sp[1] *= f; G.yaw += sp[0] * dt * 40; G.pitch = T.MathUtils.clamp(G.pitch + sp[1] * dt * 40, -1.4, 1.4); }
  acc = Math.min(acc + dt, .1); while (acc >= FIXED) {
    acc -= FIXED; const L0 = walk ? lift() : null;
    for (const L of B.lift) { L.block = false; for (const k in L.D) { const open = k === L.at && !L.moving && L.open > .55; L.gt[k].setEnabled(!open); } if (Math.abs(p.x + 10.02) < .5 && p.z > L.z0 && p.z < L.z1 && Math.abs(p.y - L.y) < .4) L.block = true; if (L0 === L && !L.moving && !L.q.length) { L.want = 1; L.wait = Math.max(L.wait, .8); } B.stepLift(L, FIXED, L0 === L); }
    G.vx = T.MathUtils.lerp(G.vx || 0, vx, .11); G.vz = T.MathUtils.lerp(G.vz || 0, vz, .11); if (walk && !flying && !GL.on) sim.walk(G.vx, G.vz, false, FIXED, L0, 0); const dr = G.mode === 'drive', I = G.dr.in; G.dr.th = dr ? (I.brake > 0 ? -I.brake : I.gas > 0 ? I.gas : T.MathUtils.clamp(mv[1], -1, 1)) : 0; sim.drive(G.dr.th, dr ? T.MathUtils.clamp(-mv[0] - I.steer, -1, 1) : 0, dr ? !!K.Space || I.hand > 0 : true, FIXED); sim.step();
  }
  if (walk && !flying && !GL.on && (p.x < -13.6 || p.x > 55 || p.z > 63.5 || p.z < -16.8)) sim.warp(T.MathUtils.clamp(p.x, -13.5, 54.9), p.y, T.MathUtils.clamp(p.z, -16.7, 63.4));
  const Lf = walk ? lift() : null; if (Lf !== G.inLift) { G.inLift = Lf; ui.lift(Lf); } car.sync(dt); if (G.mode === 'drive') { G.dr.events(); G.dr.tyres(dt, wea, low); G.dr.frame(dt); } else car.c.ev.length = 0; spray(dt); if (touring) { G.tour.update(dt, cam); G.zoom = 1; }
  // where is the visitor
  const wp = walk ? p : touring ? v4.copy(cam.position).setY(cam.position.y - 1.55) : car.pos; let lv = 'LG'; for (const k of FLOORS) if (wp.y > fy(k) - .75) lv = k; const inB = Math.abs(wp.x) < 12.15 && wp.z < .05 && wp.z > -13.7; G.inside = inB && lv !== 'RF'; if (G.photo && inB && walk && !G.looking && G.mode === 'walk') G.look(lv === 'RF' ? 'rf_cafe' : lv === 'LG' ? 'lg_lounge' : 'gf_entry'); if ((inB ? lv : null) !== G.level) { G.level = inB ? lv : null; shT = 0; } G.inB = inB; if (Lf) ui.liftAt(Lf); PL.update(dt, wp, G.level, G.inside);
  // a lift comes by itself when someone stands in front of it
  if ((scan -= dt) <= 0) { scan = .2; if (walk && inB && !Lf && lv !== 'RF' && p.x < -8.7 && p.x > -10.1) for (const L of B.lift) if (Math.abs(p.z - L.cz) < .72 && Math.sin(G.yaw) > .3 && (L.at !== lv || L.moving || !L.want) && !L.q.includes(lv)) B.call(L, lv); const dc = walk && !inB ? Math.hypot(car.pos.x - p.x, car.pos.z - p.z) : 9; ui.car(G.mode === 'drive' ? 2 : dc < 3.2 ? 1 : 0); ui.near(walk && !flying && !GL.on && inB ? GL.close() : null); ui.place(); }
  // doors open for anyone close
  for (const d of B.doors) { let near = (walk || touring) && Math.abs(d.y - wp.y) < 1.2 && Math.hypot(d.wx - wp.x, d.wz - wp.z) < (touring || flying ? 2.6 : 1.5); if (!near && P && P.walkers !== undefined && fr % 4 === 0) near = P.all.some(q => q.kind === 'walk' && q.lv === d.k && Math.hypot(d.wx - q.g.position.x, d.wz - q.g.position.z) < 1.1); else if (!near && d.want && fr % 4) near = true; if (near && !d.want) { const s = d.a ? p.x - d.x : p.z - d.z; d.dir = s > 0 ? 1 : -1; if (Math.hypot(d.wx - p.x, d.wz - p.z) < 5) snd.door(); } d.want = near ? 1 : 0; if (d.ang !== d.want) { d.ang += T.MathUtils.clamp(d.want - d.ang, -dt * 1.5, dt * 2.6); d.p.rotation.y = d.ang * d.ang * (3 - 2 * d.ang) * 1.5 * (d.dir || 1); } }
  if (touring) { } else if (!walk) G.dr.view(dt, cam, foc, v3); else if (GL.camera(dt, cam)) { G.fy = undefined; } else { foc.set(p.x, p.y + 1.62, p.z); if (GL.rise > 0) { GL.rise = Math.max(0, GL.rise - dt); const k = 1 - (1 - GL.rise / .8) ** 2; foc.lerp(GL.from, k); G.fy = foc.y; } G.fy = G.snap || Lf || G.fy === undefined || Math.abs(G.fy - foc.y) > 1.6 ? foc.y : G.fy + (foc.y - G.fy) * (1 - Math.exp(-dt * (flying ? 16 : 7))); foc.y = G.fy; cam.position.copy(foc); cam.rotation.set(G.pitch, G.yaw, 0, 'YXZ'); G.snap = false; }
  const zm = G.zoom || 1; if (Math.abs(cam.zoom - zm) > .001) { cam.zoom += (zm - cam.zoom) * Math.min(1, dt * 10); cam.updateProjectionMatrix(); }
  snd.frame({ inside: G.inside, roof: lv === 'RF' && inB, high: wp.y > 9, night: n, near: W.nearCar && W.nearCar[0], car: G.mode === 'drive' ? car.c : null, cabin: G.mode === 'drive' && G.dr.cam === 3, rain: U.rain.value, wet: U.wet.value, inB, hall: lv === 'LG', lift: G.inLift && G.inLift.moving }, dt);
  sky.at(cam.position, tm); if (car.g.visible && (G.mode === 'drive' || cam.position.distanceToSquared(car.pos) < 4900)) (G.shade ??= new Shade(S)).update(R, car, sky, sim, dt); else if (G.shade) G.shade.m.visible = false;
  // what is drawn
  const far = cam.position.distanceTo(v3.set(0, 6, -6)), i = FLOORS.indexOf(lv); FLOORS.forEach((k, j) => { const f = B.f[k]; let v, b; if (inB) { const st = wp.x > 10.1 && wp.z < -8; v = Math.abs(j - i) <= 1 || st; b = low || G.eco ? j === i || Math.abs(wp.y - fy(k)) < 2.4 || (lv === 'GF' && k === 'LG') : Math.abs(j - i) <= 1; } else { v = far < 260; b = low || G.eco ? far < 19 && (j === 1 || j === 2) : far < 48 && j > 0 && j < 4; } f.visible = v; f.userData.batch.visible = b; if (low && f.userData.doors) f.userData.doors.visible = b; f.userData.batch.castShadow = inB && j === i; });
  for (const L of B.lift) { const c = cam.position, on = low ? true : (G.inLift === L || L.open > .02) && Math.abs(c.y - L.y - 1.5) < 2.2 && (c.x - L.cx) ** 2 + (c.z - L.cz) ** 2 < 81; if (L.mr.visible !== on) L.mr.visible = on; } // the cabin mirror draws the room again, so it only runs when it can be seen
  if (fr % 9 === 0) B.lod(cam.position, low || G.eco, G.level); car.g.visible = !(G.inside && car.pos.distanceTo(wp) > (low ? 20 : 60)); W.near = G.inside && low; cam.getWorldDirection(W.dir ??= new T.Vector3()); W.inside = G.inside; W.mine = [car.pos.x, car.pos.z, car.yaw, { w: [[car.s.tr]], L: car.s.L }]; W.update(dt, tm, wp, [{ x: car.pos.x, z: car.pos.z }, { x: p.x, z: p.z }]); if (P && G.full) { P.you = p; P.car = car; P.update(dt, tm, cam.position, lv, G.inside, low); }
  const ex = (G.inside ? 1.3 + n * .1 : T.MathUtils.lerp(1.0, 1.5, n)) * (G.exk || 1); R.toneMappingExposure += (ex - R.toneMappingExposure) * (G.jump ? 1 : Math.min(1, dt * 2.2)); G.jump = 0;
  // sun shadow follows the visitor
  shT -= dt; const sr = G.inside ? 15 : low ? 34 : 50; if (sky.dirty || shT <= 0 || last.distanceToSquared(cam.position) > (low ? (G.inside ? 6 : 30) : 4)) { sky.dirty = false; shT = low ? 6 : 1.2; last.copy(cam.position); foc.copy(wp); if (!G.inside) foc.addScaledVector(v3.set(-Math.sin(G.yaw), 0, -Math.cos(G.yaw)), sr * .5); sky.follow(foc, sr); R.shadowMap.needsUpdate = true; }
  vel.subVectors(cam.position, G.lc ??= cam.position.clone()).divideScalar(Math.max(dt, .001)); if (vel.length() > 60) vel.set(0, 0, 0); G.lc.copy(cam.position); wea.mist = G.wk.mist; wea.update(dt, cam, vel, n, innerHeight * pr);
  if (air) { const m = air.m, w = G.wk; air.shaft = G.inside ? 0 : w.sh * .5 * sky.day; m.uSunC.value.copy(sky.sunC); const l = (S.fog.color.r + S.fog.color.g + S.fog.color.b) / 3; m.uHaze.value.set(S.fog.color.r * .8 + l * .2, S.fog.color.g * .8 + l * .2, S.fog.color.b * .8 + l * .2); m.uSunD.value.copy(sky.dir); m.uFogK.value = Math.max(0, w.fog - .0011) * (G.inside ? 0 : .8); m.uMB.value = m.uDrop.value = m.uDof.value = 0; m.uVig.value = .1; m.uAO.value = G.inside ? .8 : 1; air.c.uR.value = G.inside ? .4 : .7; }
  // stillness decides how many pixels are drawn
  const key = cam.position.x * 31 + cam.position.y * 17 + cam.position.z * 7 + cam.rotation.x * 5 + cam.rotation.y * 3 + cam.zoom; G.still = Math.abs(key - (G.kk ?? 0)) < 2e-4 ? (G.still || 0) + dt : 0; G.kk = key; ui.tickMark && ui.tickMark(cam);
}
function spray(dt) { const c = car.c, sp = Math.abs(c.speed), w = U.wet.value; G.puT = (G.puT || 0) - dt; if (!wea || G.puT > 0 || sp < 5 || w < .25) return; G.puT = low ? .06 : .025; for (const s of [-1, 1]) { v3.set(s * car.s.tr, .12, car.s.zb - .25).applyQuaternion(car.g.quaternion).add(car.g.position); const l = c.body.linvel(), r = () => Math.random() - .5; wea.puff(v3.x, v3.y, v3.z, l.x * .32 + r() * 1.6, 1 + sp * .085, l.z * .32 + r() * 1.6, .34 + sp * .02, .55 + Math.random() * .5, Math.min(.3, sp * .013)); } }
export function render() {
  R.info.reset(); if (G.mode === 'drive' && G.dr.cam === 3 && car.ck && !G.inB) car.ck.behind(R, S, car, car.s.eye); if (low) { R.render(S, cam); G.stat = { calls: R.info.render.calls, tris: R.info.render.triangles }; return; }
  const wet = U.wet.value > .06 && !G.inB, fl = G.inside && G.level && !G.inLift, y = fl ? B.ffl[G.level] : 0; U.reflOn.value = wet ? 1 : 0; U.flr.value = -99;
  if (wet || fl) { const hid = []; if (fl) { const H = o => { if (o && o.visible) { o.visible = false; hid.push(o); } }; H(W.root); H(car.g); FLOORS.forEach(k => k !== G.level && H(B.f[k])); B.lift.forEach(L => H(L.g)); PL.hideOut && PL.hideOut(H); } mirror.draw(cam, innerWidth * pr, innerHeight * pr, y, fl); hid.forEach(o => o.visible = true); U.flr.value = fl ? y : -99; U.reflOn.value = wet ? 1 : 0; }
  if (comp) { bloom.strength = (G.inside ? .05 : .03) + U.night.value * .14; comp.render(); } else R.render(S, cam); G.stat = { calls: R.info.render.calls, tris: R.info.render.triangles };
}
let t0 = 0, ms = 16, qT = 0, sharp = false;
function loop(t) {
  requestAnimationFrame(loop); if (document.hidden || G.pause || G.held) { t0 = t; return; } const d = Math.min(.1, (t - t0) / 1000 || .016); t0 = t; tick(d);
  if (low) { // if a device is slow it first drops shadows and far detail, and only then a little sharpness, never below the floor
    render(); if (d < .09) ms += (d * 1000 - ms) * .05; if (G.ready && (qT += d) > 2.5) { qT = 0; const f = full(); if (ms > 34) { if (!G.eco) { G.eco = W.eco = true; W.tp.set(1e9, 0, 0); } else if (mv0 > least() + .01) { cutk *= .85; pr = mv0 = Math.max(least(), f * cutk); size(); } else if (!G.eco2) { G.eco2 = true; R.shadowMap.enabled = false; sky.light.castShadow = false; } } G.ms = ms; } return; }
  const f = full(), want = G.still > .3 && G.ready && !G.inLift; if (want !== sharp) { sharp = want; const o = want ? f : mv0; if (Math.abs(o - pr) > .02) { pr = o; size(); } qT = 0; }
  render(); if (sharp) return; ms += (d * 1000 - ms) * .06; if (G.ready && (qT += d) > 1.5) { qT = 0; const o = mv0; if (ms > 30 && mv0 <= least() + .01 && !G.eco) { G.eco = W.eco = true; W.tp.set(1e9, 0, 0); air && (air.shaft = 0); } else if (ms > 30) mv0 = Math.max(least(), mv0 * .87); else if (ms < 17.6 && mv0 < f) mv0 = Math.min(f, mv0 * 1.1); if (Math.abs(o - mv0) > .02) { pr = mv0; size(); } G.ms = ms; }
}
document.addEventListener('visibilitychange', () => { if (snd.x) document.hidden ? snd.x.suspend() : snd.x.resume(); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G.pause = true; let again = safe; try { again = again || sessionStorage.getItem('bp-safe') === '1'; sessionStorage.setItem('bp-safe', '1'); } catch (x) { again = true; } if (again) ui.stopped(); else location.reload(); });
G.tick = tick; G.render = render; G.size = size; G.setPR = v => { pr = v; size(); }; window.BP = G;
if (soft && !TEST) { ui.film(); } else (window.BPturn || Promise.resolve()).then(load).then(() => { if (!TEST) requestAnimationFrame(loop); else window.BPready = true; }).catch(e => { console.error(e); ui.fail('This could not load. Check the connection and reload.'); });
