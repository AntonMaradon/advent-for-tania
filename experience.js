// Сцена: вступ → барабан → фольгова упаковка (кліки) → картка.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const A = window.ADVENT;
const $ = s => document.querySelector(s);

// ---------- Тексти (міняй тут) ----------
const COPY = {
  lead: 'А що нам сьогодні приготував Святий Миколай?',
  leadAgain: 'Здається, тут є ще один подарунок, який на тебе чекає…',
  leadBefore: 'Святий Миколай ще пакує подарунки…',
  go: 'Дізнатися',
  tapPack: 'Натисни на упаковку',
  tapMore: ['Міцно запаковано…', 'Ще раз!', 'Ну ж бо!', 'Майже!', 'Ще трошки!', 'Тягни сильніше!', 'Остання спроба… чи ні?'],
  tooEarly: 'Ще рано!',
  nextTomorrow: d => `Наступний сюрприз ${d}`,
  allDone: 'Це був останній подарунок. З Новим роком!',
  cardHint: 'Покрути картку',
};

// ---------- Утиліти ----------
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, p) => a + (b - a) * p;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eOut = p => 1 - Math.pow(1 - p, 3);
const eIO = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const eS = p => p * p * (3 - 2 * p);
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function txt(c, s, x, y, font, color, align = 'left', ls = 0) {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.letterSpacing = ls + 'px'; c.fillText(s, x, y); c.letterSpacing = '0px';
}
function wrapLines(c, s, maxW, font) {
  c.font = font; const words = String(s).split(/\s+/); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
const tex = (c, srgb = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };

// ---------- Схематичні силуети подарунків (заглушки до ілюстрацій з Figma) ----------
// Кожна малює фігуру в квадраті 100×100 поточним fillStyle.
const SHAPES = {
  gift(c) { c.fillRect(14, 40, 72, 50); c.fillRect(8, 28, 84, 16); c.clearRect(46, 28, 8, 62); c.beginPath(); c.ellipse(38, 22, 14, 8, -.5, 0, 7); c.ellipse(62, 22, 14, 8, .5, 0, 7); c.fill(); },
  hat(c) { c.beginPath(); c.ellipse(50, 70, 46, 12, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(24, 70); c.bezierCurveTo(24, 28, 76, 28, 76, 70); c.fill(); },
  mug(c) { rr(c, 18, 26, 50, 62, 8); c.fill(); c.lineWidth = 9; c.strokeStyle = c.fillStyle; c.beginPath(); c.arc(70, 54, 14, -1.3, 1.3); c.stroke(); for (let i = 0; i < 3; i++) { c.lineWidth = 4; c.beginPath(); c.moveTo(30 + i * 13, 20); c.quadraticCurveTo(36 + i * 13, 12, 30 + i * 13, 4); c.stroke(); } },
  sock(c) { c.beginPath(); c.moveTo(34, 6); c.lineTo(62, 6); c.lineTo(62, 56); c.quadraticCurveTo(62, 64, 70, 68); c.lineTo(84, 74); c.quadraticCurveTo(96, 82, 86, 92); c.lineTo(46, 92); c.quadraticCurveTo(30, 92, 32, 74); c.closePath(); c.fill(); },
  book(c) { rr(c, 16, 10, 64, 80, 4); c.fill(); c.clearRect(26, 10, 4, 80); c.fillRect(74, 14, 10, 72); },
  candle(c) { rr(c, 34, 40, 32, 54, 4); c.fill(); c.beginPath(); c.moveTo(50, 8); c.quadraticCurveTo(64, 26, 50, 34); c.quadraticCurveTo(36, 26, 50, 8); c.fill(); },
  scarf(c) { c.beginPath(); c.moveTo(20, 20); c.quadraticCurveTo(50, 40, 80, 20); c.lineTo(80, 34); c.quadraticCurveTo(50, 54, 20, 34); c.closePath(); c.fill(); c.fillRect(56, 38, 16, 54); c.fillRect(36, 40, 14, 44); },
  headphones(c) { c.lineWidth = 10; c.strokeStyle = c.fillStyle; c.beginPath(); c.arc(50, 52, 34, Math.PI, 0); c.stroke(); rr(c, 10, 50, 20, 34, 8); c.fill(); rr(c, 70, 50, 20, 34, 8); c.fill(); },
  perfume(c) { rr(c, 22, 38, 56, 54, 10); c.fill(); c.fillRect(40, 22, 20, 18); rr(c, 34, 8, 32, 16, 4); c.fill(); },
  teddy(c) { c.beginPath(); c.arc(50, 60, 28, 0, 7); c.arc(50, 30, 20, 0, 7); c.fill(); c.beginPath(); c.arc(33, 14, 9, 0, 7); c.arc(67, 14, 9, 0, 7); c.fill(); },
  camera(c) { rr(c, 8, 30, 84, 56, 10); c.fill(); c.fillRect(34, 20, 30, 14); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(50, 58, 16, 0, 7); c.fill(); c.restore(); c.beginPath(); c.arc(50, 58, 9, 0, 7); c.fill(); },
  plant(c) { rr(c, 30, 62, 40, 32, 6); c.fill(); c.beginPath(); c.ellipse(36, 40, 10, 22, -.6, 0, 7); c.ellipse(64, 40, 10, 22, .6, 0, 7); c.ellipse(50, 30, 10, 26, 0, 0, 7); c.fill(); },
  ticket(c) { c.beginPath(); c.moveTo(8, 28); c.lineTo(92, 28); c.lineTo(92, 42); c.arc(92, 50, 8, -Math.PI / 2, Math.PI / 2, true); c.lineTo(92, 72); c.lineTo(8, 72); c.lineTo(8, 58); c.arc(8, 50, 8, Math.PI / 2, -Math.PI / 2, true); c.closePath(); c.fill(); },
  ringbox(c) { rr(c, 16, 50, 68, 40, 6); c.fill(); c.beginPath(); c.moveTo(16, 46); c.lineTo(24, 22); c.lineTo(76, 22); c.lineTo(84, 46); c.closePath(); c.fill(); c.lineWidth = 6; c.strokeStyle = c.fillStyle; c.beginPath(); c.arc(50, 12, 8, 0, 7); c.stroke(); },
  star(c) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 18 : 44; c.lineTo(50 + Math.cos(a) * r, 54 + Math.sin(a) * r); } c.closePath(); c.fill(); },
};
const DECOYS = ['hat', 'mug', 'sock', 'book', 'candle', 'scarf', 'headphones', 'perfume', 'teddy', 'camera', 'plant', 'ticket', 'ringbox', 'star'];
function drawShape(c, name, x, y, size, col) {
  const f = SHAPES[name] || SHAPES.gift;
  const t = cv(200, 200), tc = t.getContext('2d'); tc.scale(2, 2); tc.fillStyle = '#000'; f(tc);
  tc.globalCompositeOperation = 'source-in'; tc.setTransform(1, 0, 0, 1, 0, 0); tc.fillStyle = col; tc.fillRect(0, 0, 200, 200);
  c.drawImage(t, x - size / 2, y - size / 2, size, size);
}

// ---------- Термодрук: 1-бітний растр ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function thermal(src, blk = 4) {
  const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cv(w, h), o = out.getContext('2d'); o.fillStyle = '#000';
  for (let by = 0; by < h; by += blk) {
    const fade = 1 - .22 * (.5 + .5 * Math.sin(by * .09) * Math.sin(by * .023)) - rnd() * .06;
    for (let bx = 0; bx < w; bx += blk) {
      const a = sd[(Math.min(h - 1, by + (blk >> 1)) * w + Math.min(w - 1, bx + (blk >> 1))) * 4 + 3] / 255 * fade;
      if (a < .02) continue;
      const th = (BAYER[((by / blk) % 4) * 4 + ((bx / blk) % 4)] + .5) / 16;
      if (a > th && rnd() > .03) o.fillRect(bx, by, blk, blk);
    }
  }
  return out;
}
function heightToNormal(h, strength) {
  const w = h.width, hh = h.height, src = h.getContext('2d').getImageData(0, 0, w, hh).data;
  const out = cv(w, hh), oc = out.getContext('2d'), od = oc.createImageData(w, hh), d = od.data;
  const H = (x, y) => src[(Math.min(hh - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  oc.putImageData(od, 0, 0); return out;
}
function noiseInto(c, w, h, amt) { const id = c.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } c.putImageData(id, 0, 0); }
function mixHex(a, b, k) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(); }

// ================= Старт =================
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }

boot();

async function boot() {
  try { await A.load(); } catch (e) {
    const m = $('#msg'); m.hidden = false;
    m.textContent = e.code === 401 ? 'Цей календар відкривається лише за особливим посиланням.' : 'Щось пішло не так. Спробуй оновити сторінку.';
    return;
  }
  if (!renderer) { const m = $('#msg'); m.hidden = false; m.textContent = 'Відкрий, будь ласка, цю сторінку в сучасному браузері: тут потрібна 3D-графіка.'; return; }
  await Promise.race([
    Promise.all(['300 80px Cormorant', 'italic 300 40px Cormorant', '500 24px "Geist Mono"', '400 24px "Geist Mono"', '600 24px Geist'].map(f => document.fonts.load(f).catch(() => null))),
    sleep(3000),
  ]);
  start();
}

function start() {
  const data = A.data, N = data.days.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.6 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = .78;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .38;
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 200);

  const key = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfcaff, 1.4); rim.position.set(-8, 5, -6); scene.add(rim);
  const leak = new THREE.PointLight(0xffe2b0, 0, 9, 2); scene.add(leak);

  // ---------- Пил ----------
  const NP = reduced ? 0 : 260, dpos = new Float32Array(NP * 3), dseed = [];
  for (let i = 0; i < NP; i++) dseed.push([rnd() * 30 - 15, rnd() * 24 - 12, rnd() * 14 - 10, .12 + rnd() * .4, rnd() * 6.28]);
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const glowTex = stops => { const c = cv(256, 256), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([o, col]) => r.addColorStop(o, col)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return tex(c, true); };
  const dMat = new THREE.PointsMaterial({ size: .07, map: glowTex([[0, 'rgba(255,255,255,1)'], [.4, 'rgba(255,245,230,.5)'], [1, 'rgba(255,240,220,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xfff1dc, opacity: .45 });
  scene.add(new THREE.Points(dGeo, dMat));

  // ---------- Постобробка: світіння + плівка ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .5, .96); composer.addPass(bloom);
  const film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFade, uFlash; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - .5; float d = length(c); vec2 off = c * d * .007;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        col *= smoothstep(.95, .22, d);
        col += (h(floor(vUv * uRes) + fract(uTime * 7.31) * 100.) - .5) * .05;
        col += uFlash * vec3(1., .93, .82) * smoothstep(.8, 0., d);
        gl_FragColor = vec4(col * uFade, 1.);
      }`,
  });
  composer.addPass(film); composer.addPass(new OutputPass());

  // ================= Упаковка =================
  const PW = 1024, PH = 1496, STRIP = 126;
  const PWU = 5.2, BODY = 6.96, STRU = .64, TOT = BODY + STRU;

  // спільна мапа «зімʼятої фольги»
  const crumple = (() => {
    const h = cv(512, 748), c = h.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 748); c.filter = 'blur(3px)';
    for (let i = 0; i < 40; i++) { const x = rnd() * 512, y = rnd() * 748, a = rnd() * Math.PI, l = 100 + rnd() * 450; c.strokeStyle = rnd() < .5 ? `rgba(255,255,255,${.2 + rnd() * .3})` : `rgba(0,0,0,${.2 + rnd() * .3})`; c.lineWidth = 1 + rnd() * 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    c.filter = 'none'; noiseInto(c, 512, 748, 22); return tex(heightToNormal(h, 1.6));
  })();
  const iriThick = (() => { const c = cv(256, 374), g = c.getContext('2d'); g.fillStyle = '#555'; g.fillRect(0, 0, 256, 374); g.filter = 'blur(50px)'; for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(${rnd() < .5 ? 255 : 0},${rnd() < .5 ? 255 : 0},${rnd() < .5 ? 255 : 0},.8)`; g.beginPath(); g.arc(rnd() * 256, rnd() * 374, 20 + rnd() * 60, 0, 7); g.fill(); } return tex(c); })();
  const crimp = (() => { const c = cv(256, 374), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 374); g.fillStyle = '#000'; for (let x = 0; x < 256; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 3, 4); g.lineTo(x + 6, 0); g.fill(); g.beginPath(); g.moveTo(x, 374); g.lineTo(x + 3, 370); g.lineTo(x + 6, 374); g.fill(); } return tex(c); })();

  function arcText(c, str, cx, cy, r, start, font, col) {
    c.save(); c.font = font; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    let a = start; for (const ch of str) { const w = c.measureText(ch).width + 3; a += w / 2 / r; c.save(); c.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); c.rotate(a + Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); a += w / 2 / r; }
    c.restore();
  }
  // друк на упаковці: рамка, печатка з силуетом, розкидані іконки
  function packInk(centre, number, s) {
    const W = PW * s, H = PH * s, M = cv(W, H), c = M.getContext('2d'); c.scale(s, s);
    const ink = '#000', gx = PW / 2, gy = STRIP + 690, R = 250;
    const G = cv(W, H), g = G.getContext('2d'); g.scale(s, s);
    // сфера-печатка з тоновою тінню, щоб растр читався як друк
    const sh = g.createRadialGradient(gx - 80, gy - 90, 20, gx, gy, R); sh.addColorStop(0, 'rgba(0,0,0,.08)'); sh.addColorStop(.75, 'rgba(0,0,0,.28)'); sh.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = sh; g.beginPath(); g.arc(gx, gy, R, 0, 7); g.fill();
    g.save(); g.globalCompositeOperation = 'destination-out'; drawShape(g, centre, gx, gy + 6, R * 1.25, '#000'); g.restore();
    g.globalAlpha = .95; drawShape(g, centre, gx, gy + 6, R * 1.12, '#000'); g.globalAlpha = 1;
    // іконки довкола
    const spots = [[150, 300, 130, -16], [880, 330, 110, 14], [120, 1040, 100, 22], [900, 1130, 124, -12], [280, 1240, 84, 10], [660, 1250, 100, -20], [360, 190, 80, 12], [740, 175, 70, -10]];
    spots.forEach(([x, y, S, r], i) => { g.save(); g.translate(x, y + STRIP - 126); g.rotate(r * Math.PI / 180); g.globalAlpha = .55; drawShape(g, DECOYS[(i * 5 + number) % DECOYS.length], 0, 0, S, '#000'); g.restore(); });
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(thermal(G, Math.max(2, Math.round(4 * s))), 0, 0); c.scale(s, s);
    c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.arc(gx, gy, R + 34, 0, 7); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.arc(gx, gy, R + 104, 0, 7); c.stroke();
    const phrase = 'СВЯТИЙ МИКОЛАЙ ✦ ПОДАРУНОК ДНЯ ✦ ';
    arcText(c, phrase + phrase, gx, gy, R + 69, -Math.PI / 2 - 2.9, '500 30px "Geist Mono"', ink);
    txt(c, 'SERIES 2026', 70, STRIP + 86, '500 22px "Geist Mono"', ink, 'left', 6);
    txt(c, 'No. ' + String(number).padStart(3, '0'), PW - 70, STRIP + 86, '500 22px "Geist Mono"', ink, 'right', 6);
    c.fillStyle = ink; c.fillRect(70, STRIP + 1300, PW - 140, 2);
    txt(c, '1 ПОДАРУНОК', 70, STRIP + 1340, '500 20px "Geist Mono"', ink, 'left', 6);
    txt(c, 'КОЛЕКЦІЙНЕ ВИДАННЯ', PW - 70, STRIP + 1340, '500 20px "Geist Mono"', ink, 'right', 6);
    for (let x = 0; x < PW; x += 22) c.fillRect(x, STRIP - 2, 12, 2);
    txt(c, 'РОЗІРВИ ТУТ', PW / 2, 76, '500 24px "Geist Mono"', ink, 'center', 12);
    return M;
  }
  function packMaterials(centre, number, tone, s, withDissolve) {
    const ink = packInk(centre, number, s), W = ink.width, H = ink.height;
    const tint = (col) => { const t = cv(W, H), x = t.getContext('2d'); x.drawImage(ink, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return t; };
    const col = cv(W, H), cc = col.getContext('2d'); cc.fillStyle = tone; cc.fillRect(0, 0, W, H); cc.drawImage(tint('#0b0c0e'), 0, 0);
    const rm = cv(W, H), rc = rm.getContext('2d'); rc.fillStyle = 'rgb(0,70,255)'; rc.fillRect(0, 0, W, H); rc.drawImage(tint('rgb(0,200,0)'), 0, 0);
    const diss = { value: 0 };
    const front = new THREE.MeshPhysicalMaterial({
      map: tex(col, true), roughnessMap: tex(rm), metalnessMap: tex(rm), normalMap: crumple, alphaMap: crimp, alphaTest: .5,
      metalness: 1, roughness: 1, iridescence: .32, iridescenceIOR: 1.6, iridescenceThicknessMap: iriThick, iridescenceThicknessRange: [250, 650],
      clearcoat: .4, clearcoatRoughness: .3, envMapIntensity: .8, transparent: false,
    });
    const back = new THREE.MeshStandardMaterial({ color: new THREE.Color(tone).multiplyScalar(.28), metalness: 1, roughness: .4, normalMap: crumple, alphaMap: crimp, alphaTest: .5 });
    if (withDissolve) [front, back].forEach(m => dissolvable(m, diss));
    return { front, back, diss };
  }
  function dissolvable(m, U) {
    m.onBeforeCompile = sh => {
      sh.uniforms.uDiss = U;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPL = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPL; uniform float uDiss;
        float hh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm3(vec3 p){ float a = .5, r = 0.; for (int k = 0; k < 5; k++){ r += a * vn(p); p *= 2.03; a *= .5; } return r; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float dN = fbm3(vPL * 1.4 + 3.1) * .55 + (1. - clamp((vPL.y + 4.) / 8., 0., 1.)) * .45;
          float th = uDiss * 1.25 - .1; if (dN < th) discard;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float edge = 1. - smoothstep(0., .05, dN - th); totalEmissiveRadiance += vec3(1., .86, .62) * edge * edge * step(.001, uDiss) * 1.4;`);
    };
    m.customProgramCacheKey = () => 'diss' + m.type;
  }
  function packGeo(h, v0, v1, segX, segY, bulge) {
    const g = new THREE.PlaneGeometry(PWU, h, segX, segY), pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) { uv.setY(i, lerp(v0, v1, uv.getY(i))); pos.setZ(i, bulge(pos.getX(i), pos.getY(i))); }
    g.computeVertexNormals(); return g;
  }
  const crink = (x, y) => .018 * Math.sin(x * 3.1 + y * 1.7) + .012 * Math.sin(-x * 5.3 + y * 4.1 + 1.3) + .008 * Math.sin(y * 9 + x * 2);
  const bodyBulge = (x, y) => { const nx = x / (PWU / 2), ny = y / (BODY / 2); return .34 * Math.sqrt(Math.max(0, 1 - nx * nx)) * Math.max(0, 1 - Math.pow(Math.abs(ny), 5)) + crink(x, y); };
  const geoBodyHi = packGeo(BODY, 0, BODY / TOT, 80, 100, bodyBulge), geoBodyLo = packGeo(BODY, 0, BODY / TOT, 24, 30, bodyBulge);
  const geoBack = packGeo(BODY, 0, BODY / TOT, 24, 30, (x, y) => bodyBulge(x, y) * .9);
  const geoStrip = packGeo(STRU, BODY / TOT, 1, 40, 6, (x, y) => .02 * Math.sqrt(Math.max(0, 1 - (x / (PWU / 2)) ** 2)) + crink(x, y) * .5);
  geoStrip.translate(-PWU / 2, STRU / 2, 0); // точка обертання: правий нижній кут

  function makePack(centre, number, tone, hi) {
    const m = packMaterials(centre, number, tone, hi ? 1 : .5, hi);
    const g = new THREE.Group();
    const body = new THREE.Mesh(hi ? geoBodyHi : geoBodyLo, m.front); body.position.y = -STRU / 2; g.add(body);
    const back = new THREE.Mesh(geoBack, m.back); back.rotation.y = Math.PI; back.position.y = -STRU / 2; g.add(back);
    const strip = new THREE.Group(); strip.position.set(PWU / 2, BODY / 2 - STRU / 2, 0);
    const sf = new THREE.Mesh(geoStrip, m.front); const sb = new THREE.Mesh(geoStrip, m.back); sb.scale.z = -1; sb.position.z = -.005;
    strip.add(sf, sb); g.add(strip);
    g.userData = { body, strip, m };
    return g;
  }

  // розрив: світла лінія + «голова»
  const tearMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const tearGeo = new THREE.PlaneGeometry(1, .05); tearGeo.translate(.5, 0, 0);
  const tear = new THREE.Mesh(tearGeo, tearMat);
  const tearHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,210,.6)'], [1, 'rgba(255,220,160,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  tearHead.scale.set(1.3, 1.3, 1);
  const leakCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,252,240,1)'], [.3, 'rgba(255,232,190,.55)'], [1, 'rgba(255,210,140,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));

  // ================= Картка =================
  const CW = 1024, CH = 1456, FR = 34, CWU = 4.5, CHU = 6.4, CD = .045;
  const cardGroup = new THREE.Group(); scene.add(cardGroup); cardGroup.visible = false;
  const cardShape = (() => { const w = CWU, h = CHU, r = .2, s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0); s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2); s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI); s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5); return s; })();
  const edgeGeo = new THREE.ExtrudeGeometry(cardShape, { depth: CD, bevelEnabled: false, curveSegments: 10 }); edgeGeo.translate(0, 0, -CD / 2);
  const faceGeo = front => { const g = new THREE.ShapeGeometry(cardShape, 10), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, front ? CD / 2 + .001 : -CD / 2 - .001); u.setXY(i, front ? x / CWU + .5 : .5 - x / CWU, y / CHU + .5); } if (!front) g.rotateY(0), g.scale(1, 1, 1); return g; };
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d8, metalness: 1, roughness: .25, iridescence: .6 });
  const fCan = cv(CW, CH), fEm = cv(CW, CH), bCan = cv(CW, CH);
  const cardNormal = (() => { const h = cv(512, 728), c = h.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 728); noiseInto(c, 512, 728, 18); return tex(heightToNormal(h, 1.2)); })();
  const frontRM = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = 'rgb(0,255,255)'; x.fillRect(0, 0, CW, CH); x.fillStyle = 'rgb(0,90,0)'; rr(x, FR, FR, CW - 2 * FR, CH - 2 * FR, 12); x.fill(); return tex(c); })();
  const frontIri = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, CW, CH); x.fillStyle = '#000'; rr(x, FR, FR, CW - 2 * FR, CH - 2 * FR, 12); x.fill(); return tex(c); })();
  const fMap = tex(fCan, true), fEmT = tex(fEm, true), bMap = tex(bCan, true);
  const frontMat = new THREE.MeshPhysicalMaterial({ map: fMap, emissiveMap: fEmT, emissive: 0xffffff, emissiveIntensity: .5, roughnessMap: frontRM, metalnessMap: frontRM, roughness: 1, metalness: 1, clearcoat: .6, clearcoatRoughness: .08, iridescence: .5, iridescenceMap: frontIri, iridescenceIOR: 1.7, normalMap: cardNormal, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .6 });
  const backRMc = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = 'rgb(0,165,0)'; x.fillRect(0, 0, CW, CH); x.strokeStyle = 'rgb(0,95,80)'; x.lineWidth = 6; x.beginPath(); x.arc(CW / 2, 560, 232, 0, 7); x.stroke(); x.lineWidth = 12; x.beginPath(); x.arc(CW / 2, 560, 262, 0, 7); x.stroke(); return tex(c); })();
  const backMat = new THREE.MeshPhysicalMaterial({ map: bMap, roughnessMap: backRMc, metalnessMap: backRMc, roughness: 1, metalness: 1, clearcoat: .6, clearcoatRoughness: .1, iridescence: .3, normalMap: cardNormal, normalScale: new THREE.Vector2(.5, .5), envMapIntensity: .6, emissive: 0xffffff, emissiveMap: bMap, emissiveIntensity: .25 });
  const cardMesh = new THREE.Group();
  cardMesh.add(new THREE.Mesh(edgeGeo, edgeMat), new THREE.Mesh(faceGeo(true), frontMat));
  const backFace = new THREE.Mesh(faceGeo(false), backMat); backFace.geometry.index && (() => { const ix = backFace.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } })(); backFace.geometry.computeVertexNormals();
  cardMesh.add(backFace); cardGroup.add(cardMesh);
  const cardGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,220,170,.55)'], [.5, 'rgba(255,190,110,.15)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  cardGlow.scale.set(12, 14, 1); scene.add(cardGlow);

  // звичайний шар картки (без анімованих смуг) кешуємо
  let cardDay = null, cardBase = null, statT0 = -1, artImg = null;
  function drawCardBase(day) {
    const c = cv(CW, CH), x = c.getContext('2d'), s = day.secret, wrap = day.teaser.wrap || '#ff3d5e';
    x.fillStyle = '#d9dce2'; x.fillRect(0, 0, CW, CH);
    // легкий візерунок на рамці
    x.save(); x.globalAlpha = .18; for (let i = 0; i < 260; i++) { x.fillStyle = rnd() < .5 ? '#fff' : '#9aa0aa'; x.beginPath(); x.arc(rnd() * CW, rnd() * CH, 1 + rnd() * 3, 0, 7); x.fill(); } x.restore();
    x.fillStyle = '#08080a'; rr(x, FR, FR, CW - 2 * FR, CH - 2 * FR, 12); x.fill();
    const g = x.createRadialGradient(CW / 2, 0, 50, CW / 2, 200, 900); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; rr(x, FR, FR, CW - 2 * FR, CH - 2 * FR, 12); x.fill();
    txt(x, 'No. ' + String(day.n).padStart(2, '0'), 80, 112, '500 26px "Geist Mono"', '#9a9aa3', 'left', 4);
    txt(x, 'HP', CW - 150, 112, '500 22px "Geist Mono"', '#6e6e76', 'right', 4);
    txt(x, String(s.hp ?? '—'), CW - 80, 114, '500 36px "Geist Mono"', '#ffffff', 'right', 2);
    const nameFont = '300 100px Cormorant';
    let lines = wrapLines(x, s.name, CW - 160, nameFont); let nf = nameFont;
    if (lines.length > 2) { nf = '300 76px Cormorant'; lines = wrapLines(x, s.name, CW - 160, nf).slice(0, 2); }
    lines.slice(0, 2).forEach((l, i) => txt(x, l, 78, (lines.length === 1 ? 250 : 212) + i * 96, nf, '#dcdce2', 'left', -1));
    txt(x, ('Тип · ' + (s.type || 'Особливий')).toUpperCase(), 80, 350, '500 20px "Geist Mono"', '#7c7c85', 'left', 4);
    // вікно ілюстрації
    const px = 78, py = 378, pw = CW - 156, ph = 560;
    x.save(); rr(x, px, py, pw, ph, 14); x.clip();
    if (artImg) { const k = Math.max(pw / artImg.width, ph / artImg.height); x.drawImage(artImg, px + (pw - artImg.width * k) / 2, py + (ph - artImg.height * k) / 2, artImg.width * k, artImg.height * k); }
    else {
      const bg = x.createRadialGradient(CW / 2, py + 230, 20, CW / 2, py + 280, 520); bg.addColorStop(0, mixHex(wrap, '#0e0e11', .72)); bg.addColorStop(1, '#0b0b0e'); x.fillStyle = bg; x.fillRect(px, py, pw, ph);
      for (let yy = py + 10; yy < py + ph; yy += 10) for (let xx = px + 10; xx < px + pw; xx += 10) { x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(xx, yy, 2, 2); }
      drawShape(x, s.shape, CW / 2, py + ph / 2 + 6, 360, '#ece6db');
    }
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 2; rr(x, px, py, pw, ph, 14); x.stroke();
    // підписи характеристик (смуги домальовуються в анімації)
    (s.stats || []).slice(0, 5).forEach((st, i) => { const y = 1004 + i * 56; txt(x, String(st.k).toUpperCase(), 80, y, '500 22px "Geist Mono"', 'rgba(200,200,208,.9)', 'left', 3); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(470, y - 10, 390, 3); });
    if (s.flavor) wrapLines(x, s.flavor, CW - 160, 'italic 300 36px Cormorant').slice(0, 2).forEach((l, i) => txt(x, l, 80, 1300 + i * 40, 'italic 300 36px Cormorant', '#8d8d96'));
    txt(x, 'СВЯТИЙ МИКОЛАЙ · 2026', 80, CH - 70, '400 18px "Geist Mono"', '#5c5c64', 'left', 5);
    txt(x, String(day.n).padStart(2, '0') + '/' + N + ' ◆', CW - 80, CH - 70, '500 22px "Geist Mono"', '#8d8d96', 'right', 3);
    return c;
  }
  function drawCardFront(p) {
    const x = fCan.getContext('2d'), e = fEm.getContext('2d'), s = cardDay.secret;
    x.drawImage(cardBase, 0, 0); e.fillStyle = '#000'; e.fillRect(0, 0, CW, CH);
    (s.stats || []).slice(0, 5).forEach((st, i) => {
      const y = 1004 + i * 56, q = eOut(clamp(p * 1.6 - i * .14)), v = clamp(+st.v / 100);
      x.fillStyle = '#fff'; x.fillRect(470, y - 10, 390 * v * q, 3); e.fillStyle = '#fff'; e.fillRect(470, y - 11, 390 * v * q, 5);
      txt(x, String(Math.round(+st.v * q)), CW - 80, y + 2, '500 30px "Geist Mono"', `rgba(255,255,255,${Math.min(1, q * 3)})`, 'right', 2);
    });
    fMap.needsUpdate = true; fEmT.needsUpdate = true;
  }
  function drawCardBack(day) {
    const x = bCan.getContext('2d'), base = '#a3122a', ink = '#f3e6cf', gx = CW / 2, gy = 560;
    x.fillStyle = base; x.fillRect(0, 0, CW, CH);
    const g = x.createRadialGradient(gx, 520, 40, gx, 700, 1000); g.addColorStop(0, 'rgba(255,170,150,.25)'); g.addColorStop(1, 'rgba(40,0,10,.35)'); x.fillStyle = g; x.fillRect(0, 0, CW, CH);
    x.save(); for (let i = 0; i < 26000; i++) { x.fillStyle = '#2a0008'; x.globalAlpha = rnd() * .22; x.fillRect(rnd() * CW, rnd() * CH, 1.6, 1.6); } x.restore();
    const star4 = (cx, cy, r) => { x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 - Math.PI / 2, q = k % 2 ? r * .28 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); };
    x.strokeStyle = 'rgba(243,230,207,.55)'; x.fillStyle = 'rgba(243,230,207,.55)'; x.lineWidth = 3; x.beginPath(); x.arc(gx, gy, 232, 0, 7); x.stroke(); x.lineWidth = 6; x.beginPath(); x.arc(gx, gy, 262, 0, 7); x.stroke();
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 - Math.PI / 2 + Math.PI / 8; star4(gx + Math.cos(a) * 247, gy + Math.sin(a) * 247, 9); }
    x.fillStyle = 'rgba(243,230,207,.9)'; star4(gx, gy - 8, 120);
    x.strokeStyle = 'rgba(243,230,207,.35)'; x.lineWidth = 2; rr(x, FR + 12, FR + 12, CW - 2 * FR - 24, CH - 2 * FR - 24, 18); x.stroke();
    x.fillStyle = 'rgba(243,230,207,.45)'; [[FR + 40, FR + 40], [CW - FR - 40, FR + 40], [FR + 40, CH - FR - 40], [CW - FR - 40, CH - FR - 40]].forEach(([a, b]) => star4(a, b, 9));
    txt(x, 'ADVENT ’26', gx, 190, '500 30px "Geist Mono"', ink, 'center', 8);
    txt(x, 'Для Тані', gx, 990, 'italic 300 150px Cormorant', ink, 'center', -2);
    txt(x, 'ПОДАРУНОК ' + String(day.n).padStart(2, '0') + ' З ' + N, gx, 1080, '500 26px "Geist Mono"', ink, 'center', 8);
    txt(x, 'з любовʼю, Святий Миколай', gx, 1260, 'italic 300 46px Cormorant', 'rgba(243,230,207,.8)', 'center');
    bMap.needsUpdate = true;
  }
  async function setCard(day) {
    cardDay = day; artImg = null;
    const url = A.artUrl(day);
    if (url) artImg = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
    cardBase = drawCardBase(day); drawCardBack(day); drawCardFront(0);
  }

  // ================= Стан і анімація =================
  let mode = 'idle', T0 = 0;             // idle | intro | spin | pack | burst | card
  const reel = new THREE.Group(); scene.add(reel);
  let reelPacks = [], reelR = 6.9, reelStep = Math.PI / 6, reelAngle = 0, reelFrom = 0, reelTo = 0, reelDur = 4.6, chosen = null, chosenIdx = 0;
  let pack = null, packDay = null, clicks = 0, need = 1, hitT = -9, tearP = 0, tearShown = 0, burstT0 = 0;
  let camZ = 30, camZT = 30, fadeT = 0, lookY = 0;
  let ry = Math.PI, rx = 0, vy = 0, vx = 0, flipTo = null, drag = false, lx = 0, ly = 0, lt = 0, hx = 0, hy = 0, shx = 0, shy = 0;
  let cardFree = 0, cardT0 = 0, statP = 0;

  const fitZ = (hgt, wid) => { const tv = Math.tan(camera.fov * Math.PI / 360); return Math.max(hgt / 2 / tv, wid / 2 / (tv * camera.aspect)); };
  function resize() {
    const w = innerWidth, h = innerHeight, a = w / h;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = a; camera.fov = a < 1 ? 2 * Math.atan(Math.tan(13 * Math.PI / 180) * .92 / a) * 180 / Math.PI : 26; camera.updateProjectionMatrix();
    film.uniforms.uRes.value.set(1080, 1080 / a);
    bloom.resolution.set(w / 2, h / 2);
    camZT = targetZ();
  }
  function targetZ() {
    if (mode === 'spin') return fitZ(11, 7);
    if (mode === 'pack' || mode === 'burst' || mode === 'idle' || mode === 'intro') return fitZ(TOT * 1.45, PWU * 1.5);
    return .45 + fitZ(CHU * 1.62, CWU * 1.45);
  }
  addEventListener('resize', resize);

  const hint = (t, big = false) => { const h = $('#hint'); h.textContent = t || ''; h.classList.toggle('big', big); };

  // ---------- Вступ ----------
  function showIntro(text, sub, withButton) {
    const intro = $('#intro'); intro.hidden = false; intro.classList.remove('out');
    $('#lead').innerHTML = text.split(' ').map(w => `<span>${w.replace(/[&<>]/g, '')}</span>`).join(' ');
    $('#sublead').textContent = sub || '';
    const spans = [...document.querySelectorAll('#lead span')];
    spans.forEach((s, i) => setTimeout(() => s.classList.add('in'), 500 + i * 160));
    const go = $('#go'); go.hidden = true; go.textContent = COPY.go;
    if (withButton) setTimeout(() => { go.hidden = false; go.style.animation = 'none'; void go.offsetWidth; go.style.animation = ''; }, 700 + spans.length * 160);
  }
  function hideIntro() { const intro = $('#intro'); intro.classList.add('out'); setTimeout(() => { intro.hidden = true; }, 700); }

  // ---------- Барабан ----------
  function buildReel(day) {
    reel.clear(); reelPacks = [];
    const count = 12; reelStep = Math.PI * 2 / count;
    chosenIdx = Math.floor(Math.random() * count);
    const pool = DECOYS.slice().sort(() => Math.random() - .5);
    for (let i = 0; i < count; i++) {
      const isChosen = i === chosenIdx;
      const tone = isChosen ? mixHex('#c3c7ce', day.teaser.wrap || '#c3c7ce', .28) : mixHex('#c3c7ce', ['#ff3d5e', '#2ec4b6', '#ffb703', '#8e7dff', '#4cc9f0'][i % 5], .2);
      const p = makePack(isChosen ? 'gift' : pool[i % pool.length], isChosen ? day.n : 1 + Math.floor(Math.random() * 99), tone, false);
      p.scale.setScalar(.42);
      reel.add(p); reelPacks.push(p);
    }
    reelR = .42 * TOT * 1.12 / (2 * Math.sin(reelStep / 2));
    reel.position.set(0, 0, -reelR);
    // кінцевий кут: обраний пакет стає прямо перед камерою після кількох обертів
    reelFrom = reelAngle = Math.random() * Math.PI * 2;
    reelTo = Math.ceil((reelFrom + Math.PI * 2 * 4) / (Math.PI * 2)) * Math.PI * 2 + chosenIdx * reelStep;
    if (reelTo - reelFrom < Math.PI * 6) reelTo += Math.PI * 2;
    placeReel(0);
  }
  function placeReel(t) {
    reelPacks.forEach((p, i) => {
      const a = i * reelStep - reelAngle;
      p.position.set(0, Math.sin(a) * reelR, Math.cos(a) * reelR);
      p.rotation.set(-a, 0, 0);
      const front = Math.cos(a);
      p.visible = front > -.2;
    });
  }

  async function runSpin() {
    const day = A.pending(); if (!day) return;
    packDay = day; hideIntro(); hint('');
    buildReel(day);
    await setCard(day);
    mode = 'spin'; T0 = clock.elapsedTime; camZT = targetZ();
  }

  // ---------- Упаковка ----------
  function takePack() {
    // замінюємо обраний пакет детальнішим, з розчиненням
    const day = packDay;
    pack = makePack('gift', day.n, mixHex('#c3c7ce', day.teaser.wrap || '#c3c7ce', .28), true);
    const src = reelPacks[chosenIdx]; src.updateWorldMatrix(true, false);
    src.getWorldPosition(pack.position); pack.scale.setScalar(.42);
    scene.add(pack); src.visible = false;
    pack.add(tear, tearHead, leakCore);
    tear.position.set(-PWU / 2, BODY / 2 - STRU / 2, .06); tear.scale.x = .0001; tearHead.visible = false; leakCore.material.opacity = 0;
    clicks = 0; need = Math.max(1, +day.teaser.clicks || 1); tearP = 0; tearShown = 0;
    mode = 'pack'; T0 = clock.elapsedTime; camZT = targetZ();
    setTimeout(() => mode === 'pack' && hint(COPY.tapPack), 900);
  }
  function hitPack() {
    if (mode !== 'pack' || clock.elapsedTime - T0 < .8) return;
    clicks++; hitT = clock.elapsedTime;
    tearP = clicks / need;
    if (clicks >= need) return burst();
    hint(COPY.tapMore[(clicks - 1) % COPY.tapMore.length]);
  }
  function burst() {
    mode = 'burst'; burstT0 = clock.elapsedTime; hint('');
    A.markOpened(packDay.n);
  }

  // ---------- Картка ----------
  function showCard(day, fromPack) {
    cardGroup.visible = true;
    if (!fromPack) { setCard(day).then(() => { drawCardFront(1); }); ry = 0; cardFree = 1; statP = 1; cardGroup.position.set(0, 0, .45); }
    mode = 'card'; cardT0 = clock.elapsedTime; camZT = targetZ();
    afterCard();
  }
  function afterCard() {
    const more = A.pending();
    const bar = $('#bar'); bar.hidden = false;
    $('#nextBtn').hidden = !more;
    const op = A.openedDays(); $('#collBtn').hidden = op.length < 2; $('#collBtn').textContent = `Мої подарунки · ${op.length}`;
    if (more) hint(''); else {
      const last = data.days[N - 1];
      if (data.today >= last.date) hint(COPY.allDone, true);
      else { const nx = data.days.find(d => !d.unlocked); hint(nx ? COPY.nextTomorrow(A.inDays(A.daysBetween(data.today, nx.date))) : '', true); }
    }
  }
  $('#flipBtn').onclick = () => { const face = Math.round(ry / Math.PI); vy = 0; flipTo = (face + 1) * Math.PI; };
  $('#nextBtn').onclick = () => {
    $('#bar').hidden = true; hint('');
    cardGroup.visible = false;
    showIntro(COPY.leadAgain, '', true); mode = 'intro'; camZT = targetZ();
  };
  $('#go').onclick = () => { $('#go').hidden = true; runSpin(); };

  // колекція
  $('#collBtn').onclick = async () => {
    const row = $('#collRow'); row.innerHTML = '';
    for (const d of A.openedDays()) {
      const prev = cardDay; await setCard(d); drawCardFront(1);
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', d.secret.name);
      const img = document.createElement('img'); img.src = fCan.toDataURL('image/jpeg', .85); img.alt = ''; b.appendChild(img);
      b.onclick = () => { $('#coll').hidden = true; setCard(d).then(() => { drawCardFront(0); statP = 0; cardT0 = clock.elapsedTime; ry = Math.PI; flipTo = 2 * Math.PI; }); };
      row.appendChild(b); if (prev) cardDay = prev;
    }
    if (cardDay) { await setCard(cardDay); drawCardFront(1); }
    $('#coll').hidden = false;
  };
  $('#coll').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('#coll').hidden = true; });

  // ---------- Курсор / дотик ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (mode === 'pack' && pack) { ray.setFromCamera(ndc, camera); if (ray.intersectObject(pack, true).length) hitPack(); return; }
    if (mode === 'idle' && pack) { ray.setFromCamera(ndc, camera); if (ray.intersectObject(pack, true).length) { hitT = clock.elapsedTime; hint(COPY.tooEarly); } return; }
    if (mode === 'card') { drag = true; lx = e.clientX; ly = e.clientY; lt = performance.now(); vy = vx = 0; flipTo = null; el.setPointerCapture(e.pointerId); }
  });
  addEventListener('pointermove', e => {
    hx = e.clientX / innerWidth * 2 - 1; hy = e.clientY / innerHeight * 2 - 1;
    if (mode === 'pack' || mode === 'idle') { ndc.set(hx, -hy); ray.setFromCamera(ndc, camera); el.style.cursor = pack && ray.intersectObject(pack, true).length ? 'pointer' : 'default'; }
    else el.style.cursor = mode === 'card' ? (drag ? 'grabbing' : 'grab') : 'default';
    if (!drag) return;
    const now = performance.now(), dt = Math.max(1, now - lt) / 1000, dx = e.clientX - lx, dy = e.clientY - ly, k = 4.2 / Math.min(innerWidth, innerHeight);
    ry += dx * k; rx = clamp(rx + dy * k * .8, -.9, .9); vy = lerp(vy, dx * k / dt, .5); vx = lerp(vx, dy * k * .8 / dt, .5); lx = e.clientX; ly = e.clientY; lt = now;
  });
  const up = () => { if (!drag) return; drag = false; if (performance.now() - lt > 80) { vy = 0; vx = 0; } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  el.addEventListener('dblclick', () => mode === 'card' && $('#flipBtn').click());
  addEventListener('deviceorientation', e => { if (e.gamma == null || drag) return; hx = clamp(e.gamma / 30, -1, 1); hy = clamp((e.beta - 45) / 30, -1, 1); });
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') addEventListener('pointerdown', () => DOE.requestPermission().catch(() => null), { once: true });

  // ---------- Кадр ----------
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  function frame() {
    const dt = Math.min(clock.getDelta(), .05), time = clock.elapsedTime, t = time - T0;
    shx += (hx - shx) * .06; shy += (hy - shy) * .06;
    fadeT = Math.min(1, fadeT + dt / 1.4);
    film.uniforms.uFade.value = eS(fadeT); film.uniforms.uTime.value = time;
    let flash = 0;

    camZ += (camZT - camZ) * (1 - Math.exp(-dt * 2.4));
    camera.position.set(.35 * Math.sin(time * .25) + shx * .4, .3 - shy * .25, camZ);
    lookY += ((mode === 'card' ? -.55 : mode === 'pack' || mode === 'burst' ? -.25 : 0) - lookY) * (1 - Math.exp(-dt * 2.4));
    camera.lookAt(0, lookY, 0);
    key.position.set(shx * 14, 5 - shy * 7, 9); key.intensity = 1.5;
    leak.intensity = 0;

    // барабан
    reel.visible = mode === 'spin';
    if (mode === 'spin') {
      const p = clamp(t / reelDur);
      // плавний розгін і довге гальмування з легким «перескоком»
      const e = p < .12 ? .5 * eS(p / .12) * .12 : .06 + .94 * (1 - Math.pow(1 - (p - .12) / .88, 3.4));
      const over = Math.sin(clamp((t - reelDur) / .6) * Math.PI) * .04 * (1 - clamp((t - reelDur) / .6));
      reelAngle = lerp(reelFrom, reelTo, clamp(e)) - over;
      placeReel(t);
      reel.rotation.y = .12 * Math.sin(time * .5);
      if (t > reelDur + .7) takePack();
    }

    // упаковка
    if (pack && (mode === 'pack' || mode === 'burst' || mode === 'idle')) {
      const tp = mode === 'idle' ? 1 : clamp(t / 1.2);
      const ep = eOut(tp);
      pack.scale.setScalar(lerp(.42, 1, mode === 'pack' ? ep : 1));
      pack.position.lerp(tmp.set(0, 0, 0), mode === 'pack' ? .08 : 1);
      const hitA = Math.exp(-(time - hitT) * 7) * (time - hitT < 2 ? 1 : 0);
      pack.rotation.set(.06 * Math.sin(time * .6) - shy * .12 + hitA * .05 * Math.sin(time * 50), .1 * Math.sin(time * .5) + shx * .25 + hitA * .12 * Math.sin(time * 43), hitA * .08 * Math.sin(time * 37));
      const sq = 1 + hitA * .06; pack.scale.x *= sq; pack.scale.y *= 2 - sq;
      pack.position.y += .05 * Math.sin(time * 1.1);
      const U = pack.userData;
      tearShown += (tearP - tearShown) * .15;
      if (mode !== 'burst') {
        U.strip.rotation.set(0, 0, -.05 * tearShown); U.strip.position.set(PWU / 2, BODY / 2 - STRU / 2, .02 * tearShown);
        tear.scale.x = Math.max(.0001, PWU * tearShown); tear.material.opacity = tearShown > .01 ? .85 : 0;
        tearHead.visible = tearShown > .01 && tearShown < .99; tearHead.position.set(-PWU / 2 + PWU * tearShown, BODY / 2 - STRU / 2, .1);
        leakCore.material.opacity = .25 * tearShown; leakCore.position.set(0, BODY / 2 - STRU / 2, .2); leakCore.scale.set(PWU * 1.3, 2, 1);
      }
    }
    if (mode === 'burst' && pack) {
      const b = time - burstT0, U = pack.userData;
      // смужка відривається і відлітає
      const fly = eOut(seg(b, 0, .9));
      U.strip.rotation.z = -1.4 * fly; U.strip.position.set(PWU / 2 + 1.5 * fly, BODY / 2 - STRU / 2 + 2.2 * fly, .3 * fly);
      U.strip.visible = b < 1.1; tear.material.opacity = .85 * (1 - seg(b, 0, .4)); tearHead.visible = false;
      leakCore.material.opacity = .9 * Math.sin(Math.PI * seg(b, .1, 2.6)); leakCore.scale.set(PWU * 1.6, 3.2, 1);
      leak.intensity = 30 * Math.sin(Math.PI * seg(b, .1, 2.6)); leak.position.set(0, BODY / 2, 1.4);
      flash = .35 * Math.sin(Math.PI * seg(b, .25, 1.1));
      // упаковка розчиняється, картка виходить
      U.m.diss.value = eS(seg(b, .7, 2.5));
      pack.visible = b < 2.6;
      if (b > .7 && !cardGroup.visible) { cardGroup.visible = true; ry = Math.PI; cardFree = 0; statP = 0; }
      if (b > 3.0) { scene.remove(pack); pack = null; showCard(packDay, true); }
    }

    // картка
    if (cardGroup.visible) {
      const fromBurst = mode === 'burst';
      const tb = fromBurst ? time - burstT0 - .7 : 99;
      const free = fromBurst ? eS(seg(tb, .2, 2.2)) : 1;
      cardFree = Math.max(cardFree, free);
      // після виходу: автоматичний переворот на лицьовий бік
      if (mode === 'card' && time - cardT0 < .1 && Math.cos(ry) < 0 && !drag && flipTo === null) flipTo = Math.round(ry / Math.PI) * Math.PI + Math.PI;
      if (!drag) {
        if (flipTo !== null) { vy += ((flipTo - ry) * 38 - vy * 7.5) * dt; if (Math.abs(flipTo - ry) < .002 && Math.abs(vy) < .01) flipTo = null; }
        else { const tg = Math.round(ry / Math.PI) * Math.PI, sp = Math.abs(vy) > 2.2 ? 0 : 1; vy += ((tg - ry) * 26 * sp - vy * (sp ? 6.5 : 1.6)) * dt; }
        ry += vy * dt; vx += (-rx * 30 - vx * 7) * dt; rx += vx * dt;
      }
      const showsFront = Math.cos(ry) > 0;
      if (showsFront && statP < 1 && mode === 'card') { statP = Math.min(1, statP + dt / 1.6); drawCardFront(statP); }
      cardGroup.position.set(0, lerp(-.4, 0, cardFree) + .04 * Math.sin(time * 1.1), lerp(0, .45, cardFree));
      cardGroup.scale.setScalar(lerp(.86, 1, cardFree));
      cardGroup.rotation.order = 'YXZ';
      cardGroup.rotation.set(rx + shy * .1 + .04 * Math.sin(time * .6), ry + shx * .16 + .05 * Math.sin(time * .8), .01 * Math.sin(time * .7));
      cardGlow.position.set(0, 0, -.75); cardGlow.material.opacity = .28 * cardFree;
    } else cardGlow.material.opacity = 0;

    // пил
    for (let i = 0; i < NP; i++) { const [x, y, z, s, p] = dseed[i]; dpos[i * 3] = x + Math.sin(time * .3 + p) * .4; dpos[i * 3 + 1] = ((y + time * s + 12) % 24 + 24) % 24 - 12; dpos[i * 3 + 2] = z; }
    if (NP) dGeo.attributes.position.needsUpdate = true;
    film.uniforms.uFlash.value = flash;
    bloom.strength = .22 + flash * .6;
    composer.render();
  }

  // ---------- Перший екран ----------
  resize();
  const pend = A.pending();
  const first = data.days[0];
  if (data.today < first.date) {
    // ще рано: закрита упаковка і відлік
    pack = makePack('gift', 0, '#c3c7ce', true); scene.add(pack); pack.add(tear, tearHead, leakCore); tear.material.opacity = 0; tearHead.visible = false;
    mode = 'idle'; camZT = camZ = targetZ() * 1.08;
    showIntro(COPY.leadBefore, `Перший подарунок ${A.fmtDate(first.date)} · ${A.inDays(A.daysBetween(data.today, first.date))}`, false);
    $('#intro').style.justifyContent = 'flex-start'; $('#intro').style.paddingTop = '8vh';
  } else if (pend) {
    mode = 'intro'; camZT = camZ = targetZ();
    showIntro(A.openedDays().length ? COPY.leadAgain : COPY.lead, '', true);
  } else {
    const op = A.openedDays(); const last = op[op.length - 1];
    if (last) showCard(last, false); else { mode = 'intro'; showIntro(COPY.lead, '', false); }
    camZ = camZT;
  }
  renderer.setAnimationLoop(frame);
  window.__adv = { get mode() { return mode; } };
}
