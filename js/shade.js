// Shadow of the visitor's car. It is drawn from the car itself every time the car turns, and moves with the car in every frame.
import * as T from 'three';
export class Shade {
  constructor(scene) {
    this.rt = new T.WebGLRenderTarget(192, 192, { depthBuffer: true, generateMipmaps: false }); this.cam = new T.OrthographicCamera(-3.6, 3.6, 3.6, -3.6, 1, 40); this.black = new T.MeshBasicMaterial({ color: 0x000000, side: T.DoubleSide, fog: false, toneMapped: false }); this.sc = new T.Scene(); this.sc.background = new T.Color(1, 1, 1); this.sc.overrideMaterial = this.black; this.key = -99; this.sun = 1; this.k = 1; this.n = 0;
    this.u = { map: { value: this.rt.texture }, M: { value: new T.Matrix4() }, C: { value: new T.Vector4() }, H: { value: new T.Vector3(.9, 2.2, 0) }, S: { value: 1 }, A: { value: .5 } };
    const m = new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: `uniform sampler2D map;uniform mat4 M;uniform vec4 C;uniform vec3 H;uniform float S,A;varying vec3 w;float t(vec2 u){return u.x<.004||u.y<.004||u.x>.996||u.y>.996?0.:1.-texture2D(map,u).r;}
void main(){vec4 p=M*vec4(w,1.);vec2 u=p.xy*.5+.5;float d=.0062,s=t(u)*4.+(t(u+vec2(d,0.))+t(u-vec2(d,0.))+t(u+vec2(0.,d))+t(u-vec2(0.,d)))*2.+t(u+d)+t(u-d)+t(u+vec2(d,-d))+t(u+vec2(-d,d));s/=16.;
vec2 r=w.xz-C.xy;vec2 l=abs(vec2(r.x*C.z-r.y*C.w,r.x*C.w+r.y*C.z))-H.xy+.32;float b=length(max(l,0.))+min(max(l.x,l.y),0.)-.32;float ao=1.-smoothstep(-.30,.34,b);ao*=ao*(3.-2.*ao)*A;
float a=1.-(1.-s*S)*(1.-ao);if(a<.004)discard;gl_FragColor=vec4(.012,.014,.02,a);}` });
    const g = this.m = new T.Mesh(new T.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), m); g.renderOrder = 1; g.frustumCulled = false; scene.add(g);
  }
  update(R, car, sky, sim, dt) {
    const p = car.pos, d = sky.dir, bb = car.s; if ((this.n -= dt) <= 0) { this.n = .12; const o = { x: p.x + d.x * 2.4, y: p.y + 1.0 + d.y * 2.4, z: p.z + d.z * 2.4 }; const h = sim.w.castRay({ origin: o, dir: { x: d.x, y: d.y, z: d.z } }, 60, true, undefined, undefined, undefined, car.c.body); this.sun = h ? 0 : 1; }
    this.k += (this.sun - this.k) * Math.min(1, dt * 7); const L = sky.light.intensity * Math.max(.15, d.y); this.u.S.value = this.k * L / (L + 1.7 * (.25 + .75 * sky.day)); this.u.A.value = .55 + .2 * sky.day;
    // the car seen from the sun; drawn again only when the car has turned towards or away from it
    const q = car.g.quaternion, key = q.x * 91 + q.y * 57 + q.z * 83 + d.x * 40 + d.y * 40 + (car.c.steer || 0) * 6 + car.k.length * 7; if (Math.abs(key - this.key) > .25) {
      this.key = key; const c = this.cam; this.off = new T.Vector3(d.x, d.y, d.z).multiplyScalar(14); c.position.copy(this.off).add(car.g.position); c.position.y += .5; c.lookAt(p.x, p.y + .5, p.z); c.updateMatrixWorld(); this.rel = c.matrixWorld.clone().setPosition(this.off.x, this.off.y + .5, this.off.z);
      const par = car.g.parent, hid = []; car.g.traverse(o => { if ((o.isSprite || o.isPoints || o.isLight || (o.isMesh && o.material.transparent && o.material.opacity < .3)) && o.visible) { o.visible = false; hid.push(o); } }); if (car.ck && car.ck.g.visible) { car.ck.g.visible = false; hid.push(car.ck.g); } const sm = R.shadowMap.enabled, tm = R.toneMapping, vis = car.g.visible; car.g.visible = true; R.toneMapping = T.NoToneMapping; const au = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; this.sc.add(car.g); R.setRenderTarget(this.rt); R.render(this.sc, c); R.setRenderTarget(null); par.add(car.g); car.g.visible = vis; R.shadowMap.needsUpdate = au; R.toneMapping = tm; hid.forEach(o => o.visible = true);
    }
    const w = this.rel.clone(), e = w.elements; e[12] += p.x; e[13] += p.y; e[14] += p.z; this.u.M.value.copy(this.cam.projectionMatrix).multiply(w.invert()); const y = car.yaw; this.u.C.value.set(p.x, p.z, Math.cos(y), Math.sin(y)); this.u.H.value.set(bb.tr + .12, bb.L / 2 - .05, 0); this.m.position.set(p.x - d.x * 1.5, p.y + .022, p.z - d.z * 1.5); this.m.visible = car.g.visible;
  }
}
