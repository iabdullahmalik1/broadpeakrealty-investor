// Graphics core: one shared material system, sky, sun, street light and glow.
import * as T from 'three';
export const U = { // values shared by every material
  time:{value:0}, night:{value:0}, dayCol:{value:new T.Color(1,1,1)}, lamp:{value:1}, mc:{value:null}, mn:{value:null}, flr:{value:-99}, lampTex:{value:null},
  explode:{value:0}, cut:{value:0}, wind:{value:1}, hi:{value:0}, specIn:{value:1}, car:{value:null}, wet:{value:0}, rain:{value:0}, refl:{value:null}, reflM:{value:new T.Matrix4()}, reflOn:{value:0}, res:{value:new T.Vector2(1,1)}, flash:{value:0}
};
export const loadBin = async (url, prog) => { // compressed text to bytes
  const r = await fetch(url.replace('.', '_') + '.json'); if (!r.ok) throw new Error(url + ' ' + r.status); const s = await r.json(); let u; if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { const b = atob(s); u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); }
  const b = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); prog && prog(b.byteLength); return b;
};
// mesh pack: header length, JSON header, then aligned binary blocks
export function readPack(buf) {
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, out = {};
  for (const [k, h] of Object.entries(H.meshes)) {
    const g = new T.BufferGeometry(); if (!h.nv) continue;
    if (h.qp) { const a = new Int16Array(buf, o + h.P, h.nv * 3), f = new Float32Array(h.nv * 3); for (let i = 0; i < f.length; i++) f[i] = a[i] / h.qp; g.setAttribute('position', new T.BufferAttribute(f, 3)); } else g.setAttribute('position', new T.BufferAttribute(new Float32Array(buf, o + h.P, h.nv * 3), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, o + h.N, h.nv * 4), 4, true));
    const nn = new Float32Array(h.nv * 3), s = g.attributes.normal.array; for (let i = 0; i < h.nv; i++) for (let j = 0; j < 3; j++) nn[i * 3 + j] = s[i * 4 + j] / 127;
    g.setAttribute('normal', new T.BufferAttribute(nn, 3));
    g.setAttribute('aC', new T.BufferAttribute(new Uint8Array(buf, o + h.C, h.nv * 4), 4, true));
    g.setAttribute('aA', new T.BufferAttribute(new Uint8Array(buf, o + h.A, h.nv * 4), 4, true));
    const u = h.U === undefined ? new Float32Array(h.nv * 2) : h.u01 ? new Uint16Array(buf, o + h.U, h.nv * 2) : new Float32Array(buf, o + h.U, h.nv * 2);
    g.setAttribute('aU', new T.BufferAttribute(u, 2, !!h.u01));
    g.setIndex(new T.BufferAttribute(h.u16 ? new Uint16Array(buf, o + h.I, h.ni) : new Uint32Array(buf, o + h.I, h.ni), 1));
    g.computeBoundingSphere(); out[k] = g;
  }
  return out;
}
export async function loadMats(low, prog) { // sixteen scanned materials, colour and relief, repeated in metres
  const S = low ? 512 : 1024, one = async (u, srgb) => { const im = await createImageBitmap(await (await fetch(u)).blob()), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S * S * 64); for (let l = 0; l < 16; l++) { x.drawImage(im, (l % 4) * S, (l >> 2) * S, S, S, 0, 0, S, S); d.set(x.getImageData(0, 0, S, S).data, l * S * S * 4); } im.close(); const t = new T.DataArrayTexture(d, S, S, 16); t.format = T.RGBAFormat; if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 4 : 12; t.needsUpdate = true; prog && prog(low ? 7e5 : 3e6); return t; };
  const q = low ? 's' : ''; [U.mc.value, U.mn.value] = await Promise.all([one('t/mc' + q + '.webp', true), one('t/mn' + q + '.webp')]);
}
export const LAMPAREA = 460;
export function buildLampTex(lamps) { // pools of street light, drawn once from above
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'lighter'; const k = n / (2 * LAMPAREA);
  for (const [a, b] of lamps) { const px = (a + LAMPAREA) * k, py = (b + LAMPAREA) * k, r = 23 * k, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.25, 'rgba(255,255,255,.5)'); g.addColorStop(.6, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
  const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; U.lampTex.value = t;
}
const VH = `attribute vec4 aC;attribute vec4 aA;attribute vec2 aU;varying vec4 vC;varying vec4 vA;varying vec2 vU2;varying vec3 vP2;varying vec3 vN2;varying vec3 vW2;varying vec3 vI2;uniform vec3 uIrr;`;
const FH = `precision highp sampler2DArray;varying vec4 vC;varying vec4 vA;varying vec2 vU2;varying vec3 vP2;varying vec3 vN2;varying vec3 vI2;
uniform sampler2DArray uMC,uMN;uniform float uFlr;uniform sampler2D uLA;uniform sampler2D uLB;uniform sampler2D uLampTex;uniform float uNight,uLamp,uTime,uHi,uCut,uSpecIn;uniform vec3 uDayCol;uniform vec2 uRange;uniform float uTop,uPark;uniform sampler2D uCar;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}uniform float uWet,uRain,uReflOn;uniform sampler2D uRefl;uniform mat4 uReflM;varying vec3 vW2;float gPud,gW;float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
float gA=1.;float gBump;vec3 gEmi;float gR,gM,gNk;vec3 gCol,gTN;vec2 gUv;
// code to material sheet, size in metres, strength of colour and of relief
const vec4 MK[17]=vec4[17](vec4(0.,2.4,.8,.6),vec4(1.,1.8,.7,.32),vec4(2.,.9,.35,1.),vec4(3.,1.6,.9,.5),vec4(4.,1.8,1.,0.),vec4(5.,.45,.9,.9),vec4(6.,1.4,.7,.25),vec4(7.,2.3,1.,1.),vec4(9.,2.4,1.,1.1),vec4(10.,3.2,1.,1.),vec4(0.,2.4,.7,.12),vec4(11.,1.7,1.,1.2),vec4(12.,1.9,1.,1.2),vec4(0.,1.9,.9,.5),vec4(15.,1.2,.6,.3),vec4(13.,.9,1.,.25),vec4(14.,2.2,1.,.6));
vec3 nmap(vec3 p,vec3 n,vec2 uv,vec3 t){vec3 q0=dFdx(p),q1=dFdy(p);vec2 s0=dFdx(uv),s1=dFdy(uv);vec3 a=cross(q1,n),b=cross(n,q0),X=a*s0.x+b*s1.x,Y=a*s0.y+b*s1.y;float d=max(dot(X,X),dot(Y,Y)),s=d<=0.?0.:inversesqrt(d);return normalize(X*(t.x*s)+Y*(t.y*s)+n*t.z);}
void surf(){float L=floor(vA.x*255.+.5);vec3 an=abs(vN2);vec2 uv=an.y>.6?vP2.xz:(an.x>an.z?vP2.zy:vP2.xy);vec3 c=pow(max(vC.rgb,vec3(1e-4)),vec3(2.2));gR=vA.y;gM=vA.z;gEmi=vec3(0.);gBump=0.;gNk=0.;gTN=vec3(0.,0.,1.);gUv=uv;float fw=max(fwidth(uv.x),fwidth(uv.y));
 if(L<16.5){vec4 k=MK[int(L)];vec2 q=uv/k.y;if((L==3.||L==16.)&&an.y>.6)q=q.yx;gUv=q;vec3 t=texture(uMC,vec3(q,k.x)).rgb*4.;vec3 nr=texture(uMN,vec3(q,k.x)).rgb;

#ifndef LITE
  if(L>6.5&&L<9.5){float m=smoothstep(.35,.65,n2(uv*.23+L)); if(L>7.5){vec2 q2=uv.yx/(k.y*1.73)+.37;t=mix(t,texture(uMC,vec3(q2,k.x)).rgb*4.,m);nr=mix(nr,texture(uMN,vec3(q2,k.x)).rgb,m);}
   if(L==7.){float pt=n2(uv*.11)*.6+n2(uv*.37+9.)*.4;c*=mix(.82,1.14,pt);vec2 pc=floor(uv/vec2(7.,11.));vec2 pf=abs(fract(uv/vec2(7.,11.))-.5);float pm=step(.9,hs(pc))*(1.-smoothstep(.30,.31,pf.x))*(1.-smoothstep(.22,.23,pf.y));c*=1.-pm*.25;float cr=abs(n2(uv*.55+n2(uv*2.1)*.8)-.5),cf=1.-smoothstep(.02,.12,fw);c*=1.-(1.-smoothstep(.0,.010,cr))*.5*cf*step(.5,n2(uv*.09+31.));c*=1.-.3*smoothstep(.74,.9,n2(uv*.8+70.))*cf;}
   if(L==9.){float g=smoothstep(.52,.72,n2(uv*.045+3.)*.62+n2(uv*.31)*.38);vec2 q3=uv/2.4;vec3 gt=texture(uMC,vec3(q3,9.)).rgb*4.;c*=mix(.86,1.12,n2(uv*.07+20.));c=mix(c,vec3(.165,.150,.070)*gt/max(t,vec3(.2)),g*.5);nr=mix(nr,texture(uMN,vec3(q3,9.)).rgb,g);}
   if(L==8.)c*=mix(.72,1.2,n2(uv*.13)*.6+n2(uv*.7)*.4);}
#else
  if(L==7.){float p0=n2(uv*.11)*.6+n2(uv*.37+9.)*.4,p1=n2(uv*.9+4.);c*=mix(.80,1.16,p0)*mix(.94,1.05,p1);vec2 pc=floor(uv/vec2(7.,11.)),pf=abs(fract(uv/vec2(7.,11.))-.5);float pm=step(.86,hs(pc))*(1.-smoothstep(.30,.31,pf.x))*(1.-smoothstep(.22,.23,pf.y));c*=1.-pm*.22;float cf=1.-smoothstep(.02,.12,fw),cr=abs(n2(uv*.55+p1*.8)-.5);c*=1.-(1.-smoothstep(0.,.010,cr))*.45*cf*step(.5,n2(uv*.09+31.));}else if(L==9.)c=mix(c*1.05,vec3(.125,.150,.045)*t,smoothstep(.45,.75,n2(uv*.06+3.))*.7);else if(L==8.)c*=mix(.72,1.2,n2(uv*.13));
#endif
  if(L==7.)c*=vec3(.93,.985,1.06);c*=mix(vec3(1.),t,k.z);gR=clamp(gR+(nr.b-.5)*(gR<.3?.25:.7),.03,1.);gTN=vec3((nr.r*2.-1.),-(nr.g*2.-1.),1.);gNk=k.w*(1.-smoothstep(.02,.35,fw/k.y*6.)*.6);gTN.xy*=gNk;gTN=normalize(gTN);
  if(L==10.){vec2 cl=uv/.61+.5;vec2 g=abs(fract(cl)-.5)*.61;g=.305-g;float ln=smoothstep(.0009,.0019+fw*.6,min(g.x,g.y)),f=1.-smoothstep(.006,.07,fw);c*=(1.+(hs(floor(cl))-.5)*.10);c=mix(c,vec3(.40,.40,.385),(1.-ln)*f*.8);gR=mix(gR+.35,gR,mix(1.,ln,f));gBump=ln*.0008*f;}
  if(L==13.){vec2 u=uv/vec2(.2,.1);u.x+=.5*mod(floor(u.y),2.);vec2 cl=floor(u),g=(.5-abs(fract(u)-.5))*vec2(.2,.1);float ln=smoothstep(.0012,.005+fw,min(g.x,g.y)),f=1.-smoothstep(.02,.10,fw);c*=mix(1.,mix(.45,1.,ln),f)*(1.+(hs(cl)-.5)*.22*f);c=mix(c,c*vec3(1.12,.93,.84),step(.55,hs(floor(uv/vec2(1.2,.6))))*.0+step(.5,fract(uv.x/2.4))*step(.5,fract(uv.y/2.4))*.0);gBump=ln*.0016*f;}
  if(L==12.)gR=.95;
  if(L==1.||L==11.)c*=mix(.93,1.05,n2(uv*.6));}
 else if(L<17.5){vec2 q7=uv*vec2(150.,110.),g=abs(fract(q7)-.5),e7=max(fwidth(q7),vec2(.001));float n=1.-smoothstep(.25,.6,max(e7.x,e7.y));vec2 h7=1.-smoothstep(vec2(.29)-e7*.7,vec2(.29)+e7*.7,g);gA=mix(.76,1.-h7.x*h7.y,n);if(gA<.04)discard;c*=1.25;}
 else if(L>19.5&&L<21.5){float seed=floor(vA.y*255.+.5)/255.,fl=floor(vA.z*255.+.5);vec2 ce=floor(vU2),f=fract(vU2);gR=.9;gM=0.;float dd=dot(texture(uMC,vec3(uv/2.6,11.)).rgb,vec3(1.3333));c*=mix(1.,dd,.6);bool com=L<20.5;
  if(vU2.y>0.&&ce.y<fl){vec4 r=com?(ce.y<.5?vec4(.06,.94,.04,.8):vec4(.12,.88,.26,.8)):vec4(.24,.76,.3,.74);float h=hs(ce+seed*91.);if(!com&&h<.16){r=vec4(2.);}
   vec2 a=smoothstep(r.xz-fwidth(vU2)*.7,r.xz+fwidth(vU2)*.7,f)*(1.-smoothstep(r.yw-fwidth(vU2)*.7,r.yw+fwidth(vU2)*.7,f));float w=a.x*a.y;float fr=max(1.-smoothstep(.0,.03,abs(f.x-(r.x+r.y)*.5)),0.);
   vec3 gl=mix(vec3(.018,.026,.034),vec3(.05,.07,.09),hs(ce*3.+seed));gl=mix(gl,vec3(.35,.33,.3),step(.62,hs(ce*7.+seed))*smoothstep(.25,.75,f.y)*.7);c=mix(c*(1.-.35*(1.-smoothstep(r.w,r.w+.06,f.y))*step(r.x,f.x)*step(f.x,r.y)),mix(gl,vec3(.03),fr),w);gR=mix(.9,.12,w);
   float on=step(hs(ce*1.7+seed*37.),com?(ce.y<.5?.8:.42):.34);gEmi+=w*on*uNight*mix(vec3(1.,.66,.34),vec3(1.,.9,.74),hs(ce+4.))*(.45+.55*f.y)*(com&&ce.y<.5?1.5:.75)*(1.-fr);}}
 else if(L>21.5&&L<22.5){float sd=floor(vA.y*255.+.5)/255.;gR=.035;gM=1.;c=mix(vec3(.13,.16,.175),vec3(.20,.23,.24),hs(vec2(sd,2.)));float cu=step(.55,hs(vec2(sd,7.)));if(cu>.5){c=mix(c,vec3(.42,.40,.36)*(.85+.15*sin(uv.x*46.)),.5);gM=.55;}gEmi+=step(hs(vec2(sd,3.)),.42)*uNight*mix(vec3(1.,.66,.34),vec3(1.,.88,.7),hs(vec2(sd,5.)))*.8*(cu>.5?.8:1.);}
 else if(L>29.5&&L<38.5){vec3 tn=vI2;float dr=step(1.5,tn.r);tn.r-=2.*dr;float bk=step(1.5,tn.g);tn.g-=2.*bk;
  if(L<30.5){c=tn;gR=.2;gM=.25;}
  else if(L<31.5)gEmi+=vec3(1.,.95,.85)*uNight*5.*uPark;else if(L<32.5)gEmi+=vec3(1.,.05,.03)*uNight*2.*uPark;
  else{if(L<33.5||L>36.5){vec4 t=texture2D(uCar,vU2);if(t.a<.45)discard;c=pow(t.rgb,vec3(2.2));}
   if(L>33.5&&L<34.5||L>36.5&&L<37.5)gEmi+=(L<35.?vec3(1.,.95,.86):c*1.6)*(uNight*5.+.22)*dr;if(L>34.5&&L<35.5||L>37.5){c=max(c,vec3(.10,.004,.005)*step(L,35.5));gEmi+=(L<36.?vec3(1.,.03,.02):c*vec3(1.6,.25,.2))*(uNight*.9+bk*3.2+.03)*dr;}}}
 gCol=c;
 gW=0.;if(uWet>.01&&an.y>.6&&L<33.){float up=step(.5,vN2.y);gPud=smoothstep(.47,.66,n2(vW2.xz*.16)*.65+n2(vW2.xz*.7+5.)*.35)*uWet;gW=uWet*up;bool gr=L==9.||L==8.;gTN=normalize(mix(gTN,vec3(0.,0.,1.),gPud*gW));if(L==7.||L==13.||L==6.||L==1.){c*=mix(1.,.5,gW);gR=mix(gR,mix(.34,.045,gPud),gW);gBump*=1.-gPud;}else if(gr){c*=mix(1.,.62,gW);gR=mix(gR,.6,gW);gW=0.;}}
 gCol=c;}
vec3 bmp(vec3 p,vec3 n,float h){vec3 a=dFdx(p),b=dFdy(p);vec3 r1=cross(b,n),r2=cross(n,a);float det=dot(a,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);vec3 o=abs(det)*n-g;float ln=dot(o,o);return ln>1e-24?o*inversesqrt(ln):n;}`;
// kind: 'in' baked interior, 'item' furniture, 'out' exterior, 'skin' person
export function uber(kind, o = {}) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, side: o.side ?? T.FrontSide }); if (U.lite) m.defines = { ...m.defines, LITE: 1 }; m.shadowSide = o.shadowSide ?? null; const inside = kind === 'in' || kind === 'item'; if (kind === 'item') m.alphaToCoverage = true;
  m.userData.u = { uLA: { value: o.lmA || null }, uLB: { value: o.lmB || null }, uRange: { value: new T.Vector2(o.ra || 1, o.rb || 1) }, uTop: { value: o.top ?? 1e4 }, uPark: { value: o.parked ? 0 : 1 }, uIrr: { value: new T.Vector3(...(o.tint ? new T.Color(o.tint).toArray() : [1, 1, 0])) }, uLamp: o.lamp || U.lamp };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u, { uCar: U.car, uWet: U.wet, uRain: U.rain, uReflOn: U.reflOn, uRefl: U.refl, uReflM: U.reflM, uMC: U.mc, uMN: U.mn, uFlr: U.flr, uLampTex: U.lampTex, uNight: U.night, uTime: U.time, uDayCol: U.dayCol, uHi: U.hi, uCut: U.cut, uSpecIn: U.specIn });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VH).replace('#include <color_vertex>', `
      vC=aC;vA=aA;vU2=aU;vP2=position;vN2=normal;vI2=uIrr;
      #ifdef USE_BATCHING
        vI2=getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vI2=instanceColor.rgb;
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_BATCHING
        wq=batchingMatrix*wq;
      #endif
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      vW2=(modelMatrix*wq).xyz;`);
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FH)
      .replace('#include <color_fragment>', 'surf();diffuseColor.rgb=gCol;diffuseColor.a=gA;' + (kind === 'in' ? 'if(uCut>.5&&vP2.y>uTop)discard;' : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.04,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(gNk>0.)normal=nmap(-vViewPosition,normal,gUv,gTN);if(gBump>0.)normal=bmp(-vViewPosition,normal,gBump);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEmi;' + (kind === 'item' ? 'totalEmissiveRadiance+=gCol*step(.02,vC.a)*vC.a*step(vC.a,.99)*3.*uLamp;if(vI2.b>.01)totalEmissiveRadiance+=vec3(.12,.42,1.)*(.35+.25*sin(uTime*3.))*vI2.b;' : ''));
    const irr = kind === 'in' ? `vec3 bk=texture2D(uLA,vU2).rgb*uRange.x*uLamp+texture2D(uLB,vU2).rgb*uRange.y*uDayCol*1.5+vec3(.078,.074,.067)*uLamp*.238+uDayCol*.018+.006;vec3 wn=inverseTransformDirection(normal,viewMatrix);bk*=clamp(1.+dot(wn-normalize(vN2),vec3(.3,.9,.5))*1.1,.45,1.6);irradiance=bk*PI;iblIrradiance=vec3(0.);float so=clamp(dot(bk,vec3(.33))*1.6,0.,1.2);if(uFlr>-90.&&vN2.y>.9&&abs(vW2.y-uFlr)<.03)so=0.;radiance*=so*uSpecIn;`
      : kind === 'item' ? `vec3 bk=(vec3(1.,.88,.72)*vI2.r*uLamp+uDayCol*vI2.g)*mix(.62,1.2,vN2.y*.5+.5)+vec3(.078,.074,.067)*uLamp*.238+uDayCol*.018;irradiance=bk*PI;iblIrradiance=vec3(0.);radiance*=clamp(dot(bk,vec3(.33))*1.5,0.,1.1)*uSpecIn;`
      : `vec2 lu=vW2.xz/${(2 * LAMPAREA).toFixed(1)}+.5;vec3 wn=inverseTransformDirection(normal,viewMatrix);float lt=texture2D(uLampTex,lu).r*step(abs(lu.x-.5),.5)*step(abs(lu.y-.5),.5);iblIrradiance*=vec3(1.16,1.,.76);irradiance+=vec3(1.,.74,.46)*lt*uNight*5.2*mix(.45,1.,max(wn.y,0.))*exp(-max(vW2.y-3.,0.)*.22);${o.key === 'e' ? 'float fz=max(wn.z,0.)*step(-3.5,vW2.z);vec2 sg=(vW2.xy-vec2(.3,14.5))/vec2(6.5,2.6);irradiance+=uNight*fz*(vec3(1.,.76,.5)*(1.5*exp(-vW2.y*.17)+.16)+vec3(.62,.86,1.)*.55*exp(-dot(sg,sg)));' : ''}`;
    s.fragmentShader = (inside ? noSpot(f) : f).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + irr);
    if (kind === 'in') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if(uFlr>-90.&&vN2.y>.9&&abs(vW2.y-uFlr)<.03&&gR<.62){vec3 V2=normalize(cameraPosition-vW2);vec4 k=uReflM*vec4(vW2.x,uFlr,vW2.z,1.);vec2 u=k.xy/k.w*.5+.5;u+=(inverseTransformDirection(normal,viewMatrix).xz)*.03;float sp=gR*.16;vec3 rc=vec3(0.);float ws=0.;for(int i=-3;i<=3;i++){float t=float(i)/3.,w=exp(-t*t*1.6);rc+=min(texture2D(uRefl,clamp(u+vec2(0.,t*sp),vec2(.002),vec2(.998))).rgb,vec3(6.))*w;ws+=w;}rc/=ws;float F=.045+.955*pow(clamp(1.-V2.y,1e-4,1.),5.);outgoingLight+=rc*F*(1.-gR*.9)*(1.-gM);}\n#include <opaque_fragment>`);
    if (o.key === 'c') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if(gW>.01&&vW2.y<.4){vec3 V2=normalize(cameraPosition-vW2);vec2 rp=vec2(0.);if(uRain>.02){for(int i=0;i<2;i++){vec2 q=vW2.xz*(i==0?2.3:3.7)+float(i)*13.;vec2 c0=floor(q),f0=fract(q)-.5;float h0=hs(c0),l0=fract(uTime*(1.1+h0*.6)+h0*9.);vec2 d0=f0-(vec2(hs(c0+2.),hs(c0+5.))-.5)*.4;float r0=length(d0);rp+=normalize(d0+1e-4)*sin((r0-l0*.42)*52.)*exp(-abs(r0-l0*.42)*26.)*(1.-l0)*step(h0,uRain);}rp*=.35;}
      rp+=(vec2(n2(vW2.xz*1.6+uTime*.5),n2(vW2.xz*1.6-uTime*.4+7.))-.5)*.10;float F=.03+.97*pow(clamp(1.-V2.y,1e-4,1.),4.2);vec3 rc=vec3(0.);
      if(uReflOn>.5){vec4 k=uReflM*vec4(vW2.x,0.,vW2.z,1.);vec2 u=k.xy/k.w*.5+.5;float sp=mix(.11,.012,gPud),j=hs(gl_FragCoord.xy);float ws=0.;for(int i=0;i<9;i++){float t=(float(i)+j)/9.;float w=1.-t*.75;vec2 o=vec2((hs(gl_FragCoord.xy+float(i))-.5)*sp*.16,(t-.35)*sp);rc+=min(texture2D(uRefl,clamp(u+o+rp*.035,vec2(.002),vec2(.998))).rgb,vec3(9.))*w;ws+=w;}rc/=ws;outgoingLight=mix(outgoingLight,rc,clamp(F*mix(.62,1.,gPud)+.03,0.,1.)*gW);}
      }\n#include <opaque_fragment>`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(!(dot(outgoingLight,vec3(1.))<1e5))outgoingLight=gCol*.35;\n#include <opaque_fragment>');
    m.userData.shader = s;
  };
  m.customProgramCacheKey = () => 'uber' + kind + (o.key || ''); return m;
}
// ---------------------------------------------------------------- sky
// The sky is worked out in ordinary numbers and drawn with the plainest materials there are, so every phone shows the same sky.
const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
export class Sky {
  constructor(R, scene, low) {
    this.R = R; this.scene = scene; this.low = low; this.sun = new T.Vector3(); this.g = new T.Group(); this.g.renderOrder = -10; this.k = 1; this.cov = 0; this.hour = 9; this.last = -99; this.sunC = new T.Vector3();
    // dome of coloured points: rows are closer together near the horizon, where the colour changes fastest
    const NX = 48, E = []; for (let i = -10; i <= 26; i++) E.push(Math.sign(i) * (Math.abs(i) / (i < 0 ? 10 : 26)) ** 1.9 * Math.PI / 2);
    const P = [], I = []; E.forEach(e => { for (let j = 0; j <= NX; j++) { const a = j / NX * Math.PI * 2; P.push(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); } });
    for (let i = 0; i < E.length - 1; i++) for (let j = 0; j < NX; j++) { const q = i * (NX + 1) + j; I.push(q, q + 1, q + NX + 1, q + 1, q + NX + 2, q + NX + 1); }
    const geo = this.geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(P.length), 3)); geo.setIndex(I);
    const o = { side: T.DoubleSide, fog: false, depthWrite: false }; this.mat = new T.MeshBasicMaterial({ ...o, vertexColors: true, dithering: true });
    const cg = this.cg = new T.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2); this.cm = [0, 1].map(() => new T.MeshBasicMaterial({ ...o, transparent: true, opacity: 0 }));
    this.dome = new T.Mesh(geo, this.mat); this.dome.renderOrder = -10; this.cl = this.cm.map((m, i) => { const q = new T.Mesh(cg, m); q.renderOrder = -9 + i * .1; q.scale.setScalar(.985); q.visible = false; return q; });
    const add = { transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }; this.sp = [.62, .055].map((r, i) => { const q = new T.Sprite(new T.SpriteMaterial({ ...add, map: glowTex(), color: 0xffffff })); q.scale.setScalar(r * (i ? 1 : 1.6)); q.renderOrder = -8; return q; });
    const st = []; let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 520; i++) { const y = .06 + rnd() * .94, a = rnd() * 6.283, c = Math.sqrt(1 - y * y); st.push(c * Math.cos(a), y, c * Math.sin(a)); } const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(st, 3)); this.st = new T.Points(sg, new T.PointsMaterial({ color: 0xdfe8ff, size: low ? 2.4 : 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); this.st.renderOrder = -9.5;
    this.g.add(this.dome, ...this.cl, ...this.sp, this.st); this.g.scale.setScalar(3400); this.g.traverse(q => { q.frustumCulled = false; }); scene.add(this.g); scene.background = new T.Color(.5, .62, .8);
    if (!low) { this.es = new T.Scene(); const d = new T.Mesh(geo, this.mat), c = this.cl.map(q => { const m = new T.Mesh(cg, q.material); m.scale.setScalar(4.9); return m; }); d.scale.setScalar(5); this.es.add(d, ...c); this.pm = new T.PMREMGenerator(R); }
    else { this.hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi); } // light from the sky and from the ground, without any picture
    this.light = new T.DirectionalLight(0xffffff, 3); this.light.castShadow = true; scene.add(this.light, this.light.target); this.fog = scene.fog = new T.FogExp2(0xffffff, .0013);
  }
  clouds(im) { // left half of the picture: separate clouds, right half: closed cover. Red is how thick, green is how bright.
    const w = im.width >> 1, h = im.height, c = document.createElement('canvas'); c.width = im.width; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const A = x.getImageData(0, 0, im.width, h).data;
    [0, 1].forEach(n => { const d = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) { const el = 1 - j / (h - 1), f = n ? 1 : smooth(el, .0, .06); for (let i = 0; i < w; i++) { const s = ((h - 1 - j) * w + i) * 4, a = (j * im.width + i + n * w) * 4, g = A[a + 1] / 255, l = n ? .42 + .8 * g : .38 + .86 * g; d[s] = d[s + 1] = d[s + 2] = Math.min(255, l * 204); d[s + 3] = (n ? 255 : Math.min(255, A[a] * 1.05)) * f; } } const t = new T.DataTexture(d, w, h, T.RGBAFormat); t.colorSpace = T.NoColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping; t.needsUpdate = true; this.cm[n].map = t; this.cm[n].needsUpdate = true; });
  }
  paint(day, dusk) { // colour of the clear sky at every point of the dome
    const P = this.geo.attributes.position.array, C = this.geo.attributes.color.array, S = this.sun, cv = this.cov, m3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    const zen0 = m3(m3([.008, .013, .032], [.095, .235, .60], day), [.12, .14, .32], dusk * .5), h0 = m3([.04, .044, .062], [.62, .75, .90], day), gr = m3([.02, .02, .02], [.27, .25, .21], day), gy = m3([.02, .024, .03], [.50, .55, .62], day), nt = this.nt;
    for (let i = 0; i < P.length; i += 3) { const y = P[i + 1], sd = Math.max(0, P[i] * S.x + y * S.y + P[i + 2] * S.z); let hor = m3(h0, m3([.55, .25, .16], [1.05, .5, .2], sd ** 1.6), dusk * .85), c; if (y >= 0) { c = m3(hor, zen0, y ** .42); const g = (sd ** 8 * .16 + sd ** 90 * .3) * (day * .7 + dusk); c[0] += g; c[1] += g * .72; c[2] += g * .42; c = m3(c, gy, cv * .75); const u = nt * Math.exp(-y * 9); c[0] += .16 * u; c[1] += .09 * u; c[2] += .04 * u; } else c = m3([hor[0] * .8, hor[1] * .8, hor[2] * .8], gr, 1 - smooth(y, -.25, 0)); C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; }
    this.geo.attributes.color.needsUpdate = true;
  }
  at(p, t) { this.g.position.copy(p); this.cl[0].rotation.y = t * .0006; this.cl[1].rotation.y = t * .0009; const f = U.flash.value; this.mat.color.setScalar(1 + f * 1.4); }
  set(hour, force) { // sun path for Islamabad on an autumn day, turned to the building's axes
    this.hour = hour; const lat = 33.52 * Math.PI / 180, dec = .29, ha = (hour - 12.2) * Math.PI / 12, sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha), E = -Math.cos(dec) * Math.sin(ha), N = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha);
    this.sun.set(-.546 * E + .838 * N, sy, .838 * E + .546 * N).normalize(); const e = this.sun.y, day = smooth(e, -.08, .22), dusk = Math.exp(-(((e - .03) / .13) ** 2)); this.day = day; U.night.value = 1 - smooth(e, -.05, .13); this.nt = 1 - smooth(e, -.16, .02);
    const up = e > -.03, L = this.light; this.dir = up ? this.sun : new T.Vector3(-this.sun.x, Math.max(.45, -e), -this.sun.z).normalize();
    L.intensity = up ? 3.6 * smooth(e, -.03, .3) + .15 : .34; L.color.setRGB(1, up ? lerp(.52, .95, smooth(e, 0, .45)) : .9, up ? lerp(.24, .86, smooth(e, 0, .5)) : 1.2);
    const h = new T.Color(.018, .022, .036).lerp(new T.Color(.62, .74, .88), day); h.lerp(new T.Color(.8, .42, .24), dusk * .55); this.fog.color.copy(h).multiplyScalar(.92); U.dayCol.value.setRGB(.012, .015, .026).lerp(new T.Color(.86, .95, 1.1), day); U.dayCol.value.r += dusk * .14; U.dayCol.value.g += dusk * .05; const cv = this.cov; L.intensity *= this.k; if (up) L.color.lerp(new T.Color(.86, .93, 1), cv * .8); U.dayCol.value.multiplyScalar(1 - cv * .42); const gy = new T.Color(.42, .46, .52).multiplyScalar(day * .8 + .04); this.fog.color.lerp(gy, cv * .85); this.sunC.set(L.color.r, L.color.g, L.color.b).multiplyScalar(up ? L.intensity * .28 : .02);
    // sun or moon in the picture, clouds and stars
    this.sp[0].position.copy(this.dir).multiplyScalar(.95); this.sp[1].position.copy(this.dir).multiplyScalar(.94); const cs = 1 - cv * .92; this.sp[0].material.color.setRGB(1, up ? lerp(.55, .86, day) : .7, up ? lerp(.25, .62, day) : .9).multiplyScalar((up ? .30 + dusk * .3 : .05) * cs); this.sp[1].material.color.setRGB(1, .96, .88).multiplyScalar((up ? 5 : 1.5) * cs);
    const ov = smooth(cv, .12, .6), ct = new T.Color(.03, .034, .046).lerp(new T.Color(1.29, 1.27, 1.25), day); ct.lerp(new T.Color(1.25, .68, .46), dusk * .7); this.cm[0].color.copy(ct); this.cm[1].color.setRGB(.028, .032, .042).lerp(new T.Color(.72, .77, .84), day); this.cm[0].opacity = 1 - ov; this.cm[1].opacity = ov; this.cl.forEach((q, i) => q.visible = !!q.material.map && q.material.opacity > .01); this.st.material.opacity = this.nt * cs; this.st.visible = this.nt > .02;
    if (force || Math.abs(hour - this.last) > .06 || Math.abs(cv - (this.lcv ?? 0)) > .06) {
      this.last = hour; this.lcv = cv; this.paint(day, dusk); this.scene.background.copy(this.fog.color); const n = U.night.value;
      if (this.low) { const c = new T.Color(.022, .026, .038).lerp(new T.Color(.52, .54, .55), day); c.r += dusk * .16; c.g += dusk * .05; c.multiplyScalar(1 - cv * .12); this.hemi.color.copy(c).multiplyScalar(Math.PI * (1 + n * .6)); this.hemi.groundColor.setRGB(.016, .015, .014).lerp(new T.Color(.27, .25, .215), day * (1 - cv * .4)).multiplyScalar(Math.PI * (1 + n)); this.hemi.position.set(0, 1, 0); this.dirty = true; }
      else { const t = this.pm.fromScene(this.es, 0, .1, 10); this.scene.environment = t.texture; this.rt && this.rt.dispose(); this.rt = t; this.scene.environmentIntensity = 1 + n * 1.1; this.dirty = true; } }
  }
  follow(p, r) { const L = this.light, s = (r * 2) / L.shadow.mapSize.x, q = p.clone(); q.x = Math.round(q.x / s / 8) * s * 8; q.z = Math.round(q.z / s / 8) * s * 8; q.y = Math.round(q.y); L.target.position.copy(q); L.position.copy(q).addScaledVector(this.dir, 90); const c = L.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 190; c.updateProjectionMatrix(); } }
}
// without a picture of the sky, smooth surfaces still mirror its colours: light above, a dark line of houses, ground below
T.ShaderChunk.lights_fragment_maps += `
#if defined( RE_IndirectSpecular ) && NUM_HEMI_LIGHTS > 0 && ! defined( USE_ENVMAP )
{ vec3 skR = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ); float skA = material.roughness * material.roughness, skY = mix( skR.y, .35, skA * .8 ), skW = .03 + skA * .9; vec3 skC = hemisphereLights[ 0 ].skyColor * RECIPROCAL_PI, skG = hemisphereLights[ 0 ].groundColor * RECIPROCAL_PI;
vec3 skL = mix( skC * vec3( 1.3, 1.42, 1.55 ), skC * vec3( .42, .66, 1.12 ), pow( clamp( skY, 0., 1. ), .5 ) ); float skH = .035 + .03 * sin( skR.x * 9. + skR.z * 5. ) ; skL = mix( skG * .55, skL, smoothstep( skH - skW * .4, skH + skW, skY ) ); radiance += mix( skG, skL, smoothstep( - skW, skW * .5, skY ) );
#ifdef USE_CLEARCOAT
clearcoatRadiance += mix( skG, skL, smoothstep( - .02, .02, skR.y ) );
#endif
}
#endif
`;
// soft shadow edges with a fixed pattern: the library's random pattern shows as dots on a phone screen
{ const k = 'shadowmap_pars_fragment', s = T.ShaderChunk[k], a = s.indexOf('float getShadow( sampler2DShadow shadowMap'); if (a > 0) { const b = s.indexOf('#elif', a); T.ShaderChunk[k] = s.slice(0, a) + `float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
 shadowCoord.xyz /= shadowCoord.w; shadowCoord.z += shadowBias; if ( shadowCoord.x < 0. || shadowCoord.x > 1. || shadowCoord.y < 0. || shadowCoord.y > 1. || shadowCoord.z > 1. ) return 1.;
 vec2 t = shadowRadius / shadowMapSize; float z = shadowCoord.z, v = texture( shadowMap, vec3( shadowCoord.xy, z ) ) * 4.;
 v += ( texture( shadowMap, vec3( shadowCoord.xy + vec2( t.x, 0. ), z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( t.x, 0. ), z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( 0., t.y ), z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( 0., t.y ), z ) ) ) * 2.;
 v += texture( shadowMap, vec3( shadowCoord.xy + t, z ) ) + texture( shadowMap, vec3( shadowCoord.xy - t, z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( t.x, - t.y ), z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( - t.x, t.y ), z ) );
 return mix( 1., v / 16., shadowIntensity ); }
` + s.slice(b); } }
export const glowTex = (() => { let t; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.42)'); g.addColorStop(.65, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return t = new T.CanvasTexture(c); }; })();

// ordinary three.js materials placed indoors: replace open-sky light with the measured room light
export function indoor(m, lamp, a, b) {
  const u = { uIr: { value: new T.Vector2(a, b) }, uLp: lamp || { value: 1 }, uDC: U.dayCol, uLT: U.lampTex, uNi: U.night, uIn: { value: 1 } }; m.userData.ir = u;
  const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev && prev.call(m, s, r); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWq;').replace('#include <project_vertex>', `#include <project_vertex>
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vWq=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uIr;uniform float uLp,uNi,uIn;uniform vec3 uDC;uniform sampler2D uLT;varying vec3 vWq;').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 wn=inverseTransformDirection(normal,viewMatrix);if(uIn>.5){vec3 bk=(vec3(1.,.88,.72)*uIr.x*uLp+uDC*uIr.y)*mix(.72,1.2,wn.y*.5+.5)+vec3(.06,.057,.052)*uLp*.238+uDC*.02;irradiance=bk*PI;iblIrradiance=vec3(0.);radiance*=clamp(dot(bk,vec3(.33))*1.5,0.,1.);}
      else{iblIrradiance*=vec3(1.3,1.18,.96);vec2 lu=vWq.xz/${(2 * LAMPAREA).toFixed(1)}+.5;float lt=texture2D(uLT,lu).r*step(abs(lu.x-.5),.5)*step(abs(lu.y-.5),.5);irradiance+=vec3(1.,.74,.46)*lt*uNi*5.*mix(.55,1.,max(wn.y,0.))*exp(-max(vWq.y-3.,0.)*.22);}`); };
  m.customProgramCacheKey = () => 'indoor' + (m.type || ''); return m;
}

export const outdoor = m => { indoor(m, null, 0, 0); m.userData.ir.uIn.value = 0; return m; };
// interiors never receive car headlights through the walls
const LB = T.ShaderChunk.lights_fragment_begin.replaceAll('NUM_SPOT_LIGHTS > 0', '0 > 1');
export const noSpot = f => f.replace('#include <lights_fragment_begin>', LB);
