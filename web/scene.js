// Сцена: вступ → барабан → фольгова упаковка (кліки) → картка.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';

const A = window.ADVENT;
const THEME = window.ADVENT_THEME || 'magic';   // 'magic' | 'felt'
const FELT_PACK = ['#17583a', '#e5739f', '#1b2766', '#e3a12a'];
const GIFT = window.ADVENT_GIFT || 'pack';
const FLAT = GIFT === 'tree' || GIFT === 'garland', GARLAND = GIFT === 'garland', GLOSS = GARLAND && !!window.ADVENT_GLOSS;   // 'pack' | 'bauble'

// ================= Пісочниця: усі параметри, які можна крутити в панелі ⚙ =================
const TWEAK_DEFAULTS = {
  pack: { frost: .55, dayColor: true, color: '#ff3d5e', iridescence: .32, iridescenceIOR: 1.6, clearcoat: .4, clearcoatRoughness: .3, shine: .8, crumple: 1, clicks: 0, spin: window.ADVENT_GLOSS ? 3.0 : 4.6, sway: 1 },
  card: { clearcoat: window.ADVENT_GLOSS ? .1 : .6, iridescence: .5, brightness: window.ADVENT_GLOSS ? .1 : (window.ADVENT_THEME === 'felt' || /^(bauble|tree|garland)$/.test(window.ADVENT_GIFT)) ? .3 : .55, shine: window.ADVENT_GLOSS ? .3 : .6, aura: (window.ADVENT_THEME === 'felt' || /^(bauble|tree|garland)$/.test(window.ADVENT_GIFT)) ? .75 : .28, edge: '#cfd2d8', tilt: 1, depthGift: .3, depthDecor: .5, glow: .75, glowPulse: .2, float: .06 },
  scene: { exposure: window.ADVENT_GLOSS ? .82 : .78, light: window.ADVENT_GLOSS ? .8 : .38, key: 1.5, rim: 1.4, bloom: window.ADVENT_GLOSS ? .38 : window.ADVENT_GIFT === 'garland' ? .12 : .22, bloomRadius: window.ADVENT_GLOSS ? .45 : .5, bloomThreshold: window.ADVENT_GLOSS ? .96 : .96, grain: window.ADVENT_GIFT === 'garland' ? .03 : .05, vignette: window.ADVENT_GIFT === 'garland' ? .12 : .22, aberration: window.ADVENT_GIFT === 'garland' ? 0 : .007, dust: window.ADVENT_GLOSS ? .6 : window.ADVENT_GIFT === 'garland' ? 0 : .45 },
};
const TWEAK_KEY = 'advent-tweaks-' + (window.ADVENT_THEME || 'magic') + '-' + (window.ADVENT_GIFT || 'pack');
const P = (() => { const d = JSON.parse(JSON.stringify(TWEAK_DEFAULTS)); if (GLOSS) return d; try { const s = JSON.parse(localStorage.getItem(TWEAK_KEY) || '{}'); for (const g in d) Object.assign(d[g], s[g] || {}); } catch (e) {} return d; })();
const $ = s => document.querySelector(s);

// ---------- Тексти (міняй тут) ----------
const COPY = {
  lead: GARLAND ? 'А що приготував Миколай сьогодні?' : 'А що нам сьогодні приготував Святий Миколай?',
  leadAgain: 'Здається, тут є ще один подарунок, який на тебе чекає…',
  leadBefore: 'Святий Миколай ще пакує подарунки…',
  go: GARLAND ? 'Крути барабан' : 'Дізнатися',
  tapPack: FLAT ? 'Постукай по іграшці' : GIFT === 'bauble' ? 'Натисни на кульку' : 'Натисни на упаковку',
  tapMoreTree: ['Трісь!', 'Ще разок!', 'Обережно…', 'Майже!', 'Ще трошки!', 'Міцненька!', 'Ще один стук…'],
  tapInside: 'Усередині щось є… натисни ще раз',
  tapMoreBauble: ['Тріснула!', 'Ще раз!', 'Обережно…', 'Майже!', 'Ще трошки!', 'Скло міцне!', 'Остання спроба… чи ні?'],
  tapMore: ['Міцно запаковано…', 'Ще раз!', 'Ну ж бо!', 'Майже!', 'Ще трошки!', 'Тягни сильніше!', 'Остання спроба… чи ні?'],
  tooEarly: 'Ще рано!',
  nextTomorrow: d => `Наступний сюрприз ${d}`,
  comeTomorrow: 'Сьогоднішній подарунок уже в тебе',
  tomorrowSub: 'Завтра на гірлянді чекатиме новий',
  tapCard: 'Торкнись картки, щоб перечитати',
  notYet: ['Ця іграшка ще чекає свого дня', 'Не сьогодні, ще трошки терпіння', 'Ця — на інший день'],
  back: 'До гірлянди',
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
  let PR = Math.min(devicePixelRatio, GLOSS ? (mobile ? 1.3 : 1.5) : (mobile ? 1.6 : 2)); renderer.setPixelRatio(PR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = .78;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  // зоряна ніч: глибокий синій фон із зорями (фетрова версія і кульки)
  const STARRY = THEME === 'felt' || GIFT === 'bauble' || FLAT;
  if (GARLAND) { // пласке ризо-тло: рівний синій, зерно, пласкі зірочки
    const c = cv(1536, 1024), x = c.getContext('2d'); x.fillStyle = '#17266f'; x.fillRect(0, 0, 1536, 1024);
    for (let i = 0; i < 60000; i++) { x.fillStyle = rnd() < .55 ? 'rgba(10,16,60,.55)' : 'rgba(80,110,220,.35)'; const z = 1 + rnd() * 1.6; x.fillRect(rnd() * 1536, rnd() * 1024, z, z); }
    const sp = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r * .8, cy); x.quadraticCurveTo(cx, cy, cx, cy + r); x.quadraticCurveTo(cx, cy, cx - r * .8, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill(); };
    for (let i = 0; i < 70; i++) sp(rnd() * 1536, rnd() * 1024, 4 + rnd() * (i < 10 ? 16 : 7), ['#fff1d6', '#ffd1e3', '#cfe0ff'][i % 3]);
    for (let i = 0; i < 260; i++) { x.fillStyle = ['rgba(255,241,214,.8)', 'rgba(207,224,255,.7)'][i % 2]; x.beginPath(); x.arc(rnd() * 1536, rnd() * 1024, 1 + rnd() * 2, 0, 7); x.fill(); }
    scene.background = tex(c, true);
    const BG = window.ADVENT_BG || { land: '/bg/garland-black.webp', port: '/bg/garland-black.webp' }, bgT = {};
    let bgTall = null, bgTallA = 0;
    const fitBg = () => { const a = innerWidth / innerHeight, t = bgT[a < 1 ? 'port' : 'land']; if (!t) return; const ia = t.image.width / t.image.height;
      if (false) { // вужчий екран: малюнок по ширині, а зверху дотягуємо чистий папір, щоб не обрізати зірочки з боків
        if (!bgTall || Math.abs(bgTallA - a) > .01) { const im = t.image, W = 1024, H = Math.round(W / a), sc = W / im.width, ih = im.height * sc, c = cv(W, H), x = c.getContext('2d');
          const strip = Math.min(im.height * .45, (H - ih) / sc + 10); let y = H - ih; x.drawImage(im, 0, 0, W, ih * 1, 0, y, W, ih);
          let flip = true; while (y > 0) { const hh = Math.min(strip * sc, y + 2); x.save(); if (flip) { x.translate(0, y); x.scale(1, -1); x.drawImage(im, 0, 0, im.width, hh / sc, 0, 0, W, hh); } else x.drawImage(im, 0, 0, im.width, hh / sc, 0, y - hh, W, hh); x.restore(); y -= hh; flip = !flip; }
          if (bgTall) bgTall.dispose(); bgTall = tex(c, true); bgTallA = a; }
        scene.background = bgTall; return; }
      // папір + чітке ризо-зерно, як на іграшках: малюємо під розмір екрана
      const W = Math.min(2200, Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2) * .8)), H = Math.round(W / a), c = cv(W, H), x = c.getContext('2d');
      const im = t.image, sc = Math.max(W / im.width, H / im.height); x.drawImage(im, (W - im.width * sc) / 2, (H - im.height * sc) / 2, im.width * sc, im.height * sc);
      const dk = new Path2D(), md = new Path2D(), lt = new Path2D(), n = W * H * .13;
      for (let i = 0; i < n; i++) { const px = Math.random() * W, py = Math.random() * H, r = Math.hypot(px / W - .5, (py / H - .5) / a * 1.2), z = 1.3 + Math.random() * 1.5, q = Math.random();
        if (q < .45) dk.rect(px, py, z, z); else if (q < .45 + .42 * (1 - Math.min(1, r * 1.2))) md.rect(px, py, z, z); else if (q > .985) lt.rect(px, py, z * .9, z * .9); }
      x.fillStyle = '#060606'; x.fill(dk); x.fillStyle = '#211f1d'; x.fill(md); x.fillStyle = '#34312e'; x.fill(lt);
      if (bgTall) bgTall.dispose(); bgTall = tex(c, true); scene.background = bgTall; };
    for (const k of ['land', 'port']) { const im = new Image(); im.onload = () => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; bgT[k] = t; fitBg(); }; im.src = BG[k]; }
    addEventListener('resize', fitBg);
  } else if (STARRY) {
    const c = cv(1024, 1024), x = c.getContext('2d'), g = x.createRadialGradient(512, 430, 40, 512, 560, 760);
    g.addColorStop(0, '#1b2f86'); g.addColorStop(.45, '#0f1b5c'); g.addColorStop(1, '#060a2a'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26000; i++) { x.fillStyle = rnd() < .5 ? '#fff' : '#000'; x.globalAlpha = rnd() * .05; x.fillRect(rnd() * 1024, rnd() * 1024, 1.5, 1.5); }
    x.globalAlpha = 1; for (let i = 0; i < 700; i++) { const r = rnd() < .96 ? .6 + rnd() * .9 : 1.6 + rnd() * 1.4; x.fillStyle = ['#ffffff', '#dfe6ff', '#ffe9c9', '#ffd6e8'][i % 4]; x.globalAlpha = .35 + rnd() * .65; x.beginPath(); x.arc(rnd() * 1024, rnd() * 1024, r, 0, 7); x.fill(); }
    const bt = tex(c, true); scene.background = bt;
  }
  const gUni = { uTime: { value: 0 } };
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = GLOSS ? (() => { // неонова «студія»: хром відбиває рожеве, блакитне, лаймове й помаранчеве світло
    const es = new THREE.Scene(), em = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; vec3 blob(vec3 d, vec3 c, vec3 col, float k){ return col * pow(max(0.0, dot(d, normalize(c))), k); }
        void main(){ vec3 d = normalize(vP); vec3 col = vec3(0.02, 0.015, 0.03);
          col += blob(d, vec3(0.0, 1.0, 0.3), vec3(1.0, 0.95, 0.9) * 2.6, 16.0); col += blob(d, vec3(-1.0, 0.3, 0.6), vec3(1.0, 0.3, 0.7) * 2.0, 5.0);
          col += blob(d, vec3(1.0, 0.1, 0.5), vec3(0.2, 0.7, 1.0) * 1.9, 5.0); col += blob(d, vec3(0.2, -1.0, 0.4), vec3(0.55, 1.0, 0.3) * 1.1, 4.0);
          col += blob(d, vec3(0.6, 0.6, -1.0), vec3(1.0, 0.6, 0.2) * 1.5, 6.0); col += blob(d, vec3(-0.5, 0.35, 1.0), vec3(4.0), 70.0); col += blob(d, vec3(0.6, 0.5, 1.0), vec3(2.5), 90.0);
          gl_FragColor = vec4(col, 1.0); }` });
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), em)); return pmrem.fromScene(es, 0).texture; })() : pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .38;
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 200);

  const key = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfcaff, 1.4); rim.position.set(-8, 5, -6); scene.add(rim);
  const leak = new THREE.PointLight(0xffe2b0, 0, 9, 2); scene.add(leak);
  const glossLights = [];
  if (GLOSS) { const l1 = new THREE.PointLight(0xff9cc4, 16, 40, 1.6); l1.position.set(-7, 5, 7); const l2 = new THREE.PointLight(0x9fd4ff, 13, 40, 1.6); l2.position.set(7, -3, 7); const l3 = new THREE.PointLight(0xffe0a0, 10, 30, 1.6); l3.position.set(0, 7, 4); scene.add(l1, l2, l3); glossLights.push([l1, 16], [l2, 13], [l3, 10]); }

  // ---------- Пил ----------
  const NP = reduced ? 0 : 260, dpos = new Float32Array(NP * 3), dseed = [];
  for (let i = 0; i < NP; i++) dseed.push([rnd() * 30 - 15, rnd() * 24 - 12, rnd() * 14 - 10, .12 + rnd() * .4, rnd() * 6.28]);
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const glowTex = stops => { const c = cv(256, 256), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([o, col]) => r.addColorStop(o, col)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return tex(c, true); };
  const dMat = new THREE.PointsMaterial({ size: .07, map: glowTex([[0, 'rgba(255,255,255,1)'], [.4, 'rgba(255,245,230,.5)'], [1, 'rgba(255,240,220,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: GLOSS ? 0xffd98a : 0xfff1dc, opacity: .45 });
  const dPts = new THREE.Points(dGeo, dMat); scene.add(dPts);
  // ---------- 3D: справжні сніжинки (шестипроменеві, кожна крутиться й гойдається; ближчі більші й м'якші) ----------
  const flakeAtlas = (() => { const S = 128, c = cv(S * 2, S * 2), x = c.getContext('2d'); x.lineCap = 'round'; x.strokeStyle = '#fff'; x.shadowColor = 'rgba(200,225,255,.9)';
    const arm = (v, L) => { x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L); x.stroke();
      if (v === 0) [.35, .6, .8].forEach((t, i) => { const b = L * (.32 - i * .07); x.beginPath(); x.moveTo(0, -L * t); x.lineTo(-b, -L * t - b * .9); x.moveTo(0, -L * t); x.lineTo(b, -L * t - b * .9); x.stroke(); });
      if (v === 1) { x.beginPath(); x.moveTo(-L * .16, -L * .55); x.lineTo(0, -L * .72); x.lineTo(L * .16, -L * .55); x.stroke(); x.beginPath(); x.moveTo(-L * .12, -L * .82); x.lineTo(0, -L * .92); x.lineTo(L * .12, -L * .82); x.stroke(); }
      if (v === 2) { [.45, .75].forEach(t => { x.beginPath(); x.moveTo(-L * .2, -L * t + L * .12); x.lineTo(0, -L * t); x.lineTo(L * .2, -L * t + L * .12); x.stroke(); }); x.beginPath(); x.arc(0, -L * .95, L * .07, 0, 7); x.fillStyle = '#fff'; x.fill(); }
      if (v === 3) { x.beginPath(); x.moveTo(0, -L * .3); x.lineTo(-L * .14, -L * .5); x.lineTo(0, -L * .7); x.lineTo(L * .14, -L * .5); x.closePath(); x.stroke(); [.8].forEach(t => { x.beginPath(); x.moveTo(-L * .15, -L * t - L * .1); x.lineTo(0, -L * t); x.lineTo(L * .15, -L * t - L * .1); x.stroke(); }); } };
    for (let v = 0; v < 4; v++) { x.save(); x.translate((v % 2) * S + S / 2, Math.floor(v / 2) * S + S / 2); x.lineWidth = v === 2 ? 5 : 4; x.shadowBlur = 6;
      for (let k = 0; k < 6; k++) { x.save(); x.rotate(k * Math.PI / 3); arm(v, S * .44); x.restore(); }
      x.beginPath(); x.arc(0, 0, v === 3 ? 9 : 6, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore(); }
    const t = tex(c, true); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; })();
  const NF = GLOSS && !reduced ? 170 : 0, fpos = new Float32Array(NF * 3), frot = new Float32Array(NF), fsz = new Float32Array(NF), fvar = new Float32Array(NF), fseed = [];
  for (let i = 0; i < NF; i++) { const z = rnd() * 16 - 12; fseed.push([rnd() * 34 - 17, rnd() * 26 - 13, z, .35 + rnd() * .55, rnd() * 6.28, (rnd() - .5) * 1.6]); fsz[i] = (.15 + rnd() * .2) * (1 + Math.max(0, z) * .12); fvar[i] = Math.floor(rnd() * 4); }
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3)); fGeo.setAttribute('aRot', new THREE.BufferAttribute(frot, 1)); fGeo.setAttribute('aSize', new THREE.BufferAttribute(fsz, 1)); fGeo.setAttribute('aVar', new THREE.BufferAttribute(fvar, 1));
  const fU = { uMap: { value: flakeAtlas }, uScale: { value: 400 }, uOp: { value: 1 } };
  const flakes = new THREE.Points(fGeo, new THREE.ShaderMaterial({ uniforms: fU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float aRot, aSize, aVar; uniform float uScale; varying float vRot, vVar, vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      float d = -mv.z; gl_PointSize = clamp(aSize * uScale / d, 1.0, 64.0); vRot = aRot; vVar = aVar; vA = smoothstep(2.0, 7.0, d) * (0.45 + 0.55 * smoothstep(60.0, 22.0, d)); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uOp; varying float vRot, vVar, vA; void main(){ vec2 c = gl_PointCoord - 0.5; float cs = cos(vRot), sn = sin(vRot); c = mat2(cs, -sn, sn, cs) * c; if (abs(c.x) > 0.5 || abs(c.y) > 0.5) discard;
      vec2 cell = vec2(mod(vVar, 2.0), floor(vVar / 2.0)); vec4 t = texture2D(uMap, (c + 0.5 + cell) * 0.5); gl_FragColor = vec4(vec3(0.88, 0.93, 1.0) * t.a * vA * uOp * 0.75, 1.0); }` }));
  flakes.frustumCulled = false; flakes.renderOrder = 6; if (NF) { scene.add(flakes); dPts.visible = false; }
  function stepFlakes(time) { if (!NF) return; const fy = (camera.position.y || 0);
    for (let i = 0; i < NF; i++) { const [x0, y0, z, sp, ph, rs] = fseed[i]; fpos[i * 3] = x0 + Math.sin(time * .35 + ph) * .7 + camera.position.x * .0; fpos[i * 3 + 1] = fy + ((y0 - time * sp + 13) % 26 + 26) % 26 - 13; fpos[i * 3 + 2] = z; frot[i] = ph + time * rs; }
    fGeo.attributes.position.needsUpdate = true; fGeo.attributes.aRot.needsUpdate = true; fU.uOp.value += ((mode === 'card' ? .3 : 1) - fU.uOp.value) * .05; fU.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); }

  // ---------- Постобробка: світіння + плівка ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .5, .96); composer.addPass(bloom);
  const film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: .05 }, uVig: { value: .22 }, uCA: { value: .007 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFade, uFlash, uGrain, uVig, uCA; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - .5; float d = length(c); vec2 off = c * d * uCA;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        col *= smoothstep(.95, uVig, d);
        col += (h(floor(vUv * uRes) + fract(uTime * 7.31) * 100.) - .5) * uGrain;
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
    const col = cv(W, H), cc = col.getContext('2d'); cc.fillStyle = '#fff'; cc.fillRect(0, 0, W, H); cc.drawImage(tint('#0b0c0e'), 0, 0);
    const rm = cv(W, H), rc = rm.getContext('2d'); rc.fillStyle = 'rgb(0,70,255)'; rc.fillRect(0, 0, W, H); rc.drawImage(tint('rgb(0,200,0)'), 0, 0);
    const diss = { value: 0 };
    const front = new THREE.MeshPhysicalMaterial({
      map: tex(col, true), roughnessMap: tex(rm), metalnessMap: tex(rm), normalMap: crumple, alphaMap: crimp, alphaTest: .5,
      metalness: 1, roughness: 1, iridescence: .32, iridescenceIOR: 1.6, iridescenceThicknessMap: iriThick, iridescenceThicknessRange: [250, 650],
      clearcoat: .4, clearcoatRoughness: .3, envMapIntensity: .8, transparent: false, color: new THREE.Color(tone),
    });
    front.userData.kind = 'packFront'; front.userData.tone = tone;
    const back = new THREE.MeshStandardMaterial({ color: new THREE.Color(tone).multiplyScalar(.28), metalness: 1, roughness: .4, normalMap: crumple, alphaMap: crimp, alphaTest: .5 });
    back.userData.kind = 'packBack'; back.userData.tone = tone; tunePack(front, back);
    if (withDissolve) [front, back].forEach(m => dissolvable(m, diss));
    return { front, back, diss };
  }
  function tunePack(f, b) {
    const q = P.pack, dayTone = THEME === 'felt' ? FELT_PACK[[...f.userData.tone].reduce((a, ch) => a + ch.charCodeAt(0), 0) % FELT_PACK.length] : f.userData.tone, tone = q.dayColor ? dayTone : q.color;
    f.color.set(tone); b.color.set(tone).multiplyScalar(.28);
    f.iridescence = q.iridescence; f.iridescenceIOR = q.iridescenceIOR; f.clearcoat = q.clearcoat; f.clearcoatRoughness = q.clearcoatRoughness; f.envMapIntensity = q.shine;
    f.normalScale.setScalar(q.crumple); b.normalScale.setScalar(q.crumple);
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
    if (FLAT) return makeFlat(number === 0 ? 'disco' : centre, true);
    if (GIFT === 'bauble') { const g = makeBauble(centre, number, tone, hi); g.userData.tone = tone; tuneBauble(g, 0); return g; }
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
  const CW = 1024, CH = GLOSS ? 1380 : GARLAND ? 1024 : 1456, FR = 34, CWU = GARLAND ? 5 : 4.5, CHU = GLOSS ? 5 * 1380 / 1024 : GARLAND ? 5 : 6.4, CD = .045;   // 3D: картка вища — зверху хибна ілюстрація
  const cardGroup = new THREE.Group(); scene.add(cardGroup); cardGroup.visible = false;
  const cardShape = (() => { const w = CWU, h = CHU, r = .2, s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0); s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2); s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI); s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5); return s; })();
  const edgeGeo = new THREE.ExtrudeGeometry(cardShape, { depth: CD, bevelEnabled: false, curveSegments: 10 }); edgeGeo.translate(0, 0, -CD / 2);
  const faceGeo = front => { const g = new THREE.ShapeGeometry(cardShape, 10), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, front ? CD / 2 + .001 : -CD / 2 - .001); u.setXY(i, front ? x / CWU + .5 : .5 - x / CWU, y / CHU + .5); } if (!front) g.rotateY(0), g.scale(1, 1, 1); return g; };
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d8, metalness: 1, roughness: .25, iridescence: .6 });
  const fCan = cv(CW, CH), fEm = cv(CW, CH), bCan = cv(CW, CH);
  const cardNormal = (() => { const h = cv(512, 728), c = h.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 728); noiseInto(c, 512, 728, 18); return tex(heightToNormal(h, 1.2)); })();
  const frontRM = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = 'rgb(0,255,255)'; x.fillRect(0, 0, CW, CH); x.fillStyle = 'rgb(0,120,0)'; x.fillRect(0, 0, CW, CH); return tex(c); })();
  const frontIri = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, CW, CH); x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, CW, CH); return tex(c); })();
  const fMap = tex(fCan, true), fEmT = tex(fEm, true), bMap = tex(bCan, true);
  const frontMat = new THREE.MeshPhysicalMaterial({ map: fMap, emissiveMap: fMap, emissive: 0xffffff, emissiveIntensity: .55, roughnessMap: frontRM, metalnessMap: frontRM, roughness: 1, metalness: 1, clearcoat: .6, clearcoatRoughness: .08, iridescence: .5, iridescenceMap: frontIri, iridescenceIOR: 1.7, normalMap: cardNormal, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .6 });
  const backRMc = (() => { const c = cv(CW, CH), x = c.getContext('2d'); x.fillStyle = 'rgb(0,120,0)'; x.fillRect(0, 0, CW, CH); return tex(c); })();
  const backMat = new THREE.MeshPhysicalMaterial({ map: bMap, roughnessMap: backRMc, metalnessMap: backRMc, roughness: 1, metalness: 0, clearcoat: .6, clearcoatRoughness: .1, iridescence: .2, normalMap: cardNormal, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .5, emissive: 0xffffff, emissiveMap: bMap, emissiveIntensity: .55 });
  const cardMesh = new THREE.Group();
  cardMesh.add(new THREE.Mesh(edgeGeo, edgeMat), new THREE.Mesh(faceGeo(true), frontMat));
  const backFace = new THREE.Mesh(faceGeo(false), backMat); backFace.geometry.index && (() => { const ix = backFace.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } })(); backFace.geometry.computeVertexNormals();
  cardMesh.add(backFace); cardGroup.add(cardMesh);
  // 3D-версія: голографічна фольга на картці — веселковий відблиск і блискітки, що рухаються від нахилу
  const holoU = { uTime: gUni.uTime, uTilt: { value: new THREE.Vector2() }, uOp: { value: 0 } };
  const holoMat = back => new THREE.ShaderMaterial({ uniforms: Object.assign({ uBack: { value: back ? 1 : 0 }, uSize: { value: new THREE.Vector2(CW, CH) }, uB: { value: 118 }, uR: { value: 92 } }, holoU), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uOp, uBack, uB, uR; uniform vec2 uTilt, uSize;
      void main(){ vec2 q = abs(vUv - 0.5); vec2 P = vUv * uSize; P.y = uSize.y - P.y; float inR = step(uB, P.x) * step(P.x, uSize.x - uB) * step(uB, P.y) * step(P.y, uSize.y - uB);
        vec2 cq = vec2(min(abs(P.x - uB), abs(P.x - uSize.x + uB)), min(abs(P.y - uB), abs(P.y - uSize.y + uB))); float cut = step(length(cq), uR + 4.0);
        float frame = max(1.0 - inR, cut); float m = uBack > 0.5 ? 0.5 : mix(0.04, 1.0, frame);
        float band = dot(vUv, vec2(0.8, 0.55)) * 2.4 + uTilt.x * 1.8 + uTilt.y * 1.3;
        vec3 rb = 0.5 + 0.5 * cos(6.2831 * (band + vec3(0.0, 0.33, 0.67)));
        float sheen = pow(0.5 + 0.5 * sin(band * 3.14159), 8.0);
        vec2 gc = floor(vUv * 380.0); float h = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
        float s = pow(max(0.0, sin(h * 50.0 + uTilt.x * 18.0 + uTilt.y * 12.0 + uTime * 0.7)), 30.0) * step(0.7, h);
        vec3 col = rb * (0.05 + 0.32 * sheen) * m + vec3(1.0, 0.95, 0.85) * s * 0.9 * m;
        gl_FragColor = vec4(col * uOp, 1.0); }` });
  if (GLOSS) { const hf = new THREE.Mesh(faceGeo(true), holoMat(false)); hf.position.z = .003; hf.renderOrder = 6; cardMesh.add(hf);
    const hb = new THREE.Mesh(backFace.geometry, holoMat(true)); hb.position.z = -.003; hb.renderOrder = 6; cardMesh.add(hb); edgeMat.color.set(0xe8c77a); frontMat.color.setScalar(.72); backMat.color.setScalar(.75); }
  // ----- шари ілюстрації (спрайти): фон на самій картці, світіння, подарунок і декор трохи над нею -> паралакс -----
  const ZF = CD / 2 + .002;
  const layerMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, color: 0xe6e6e6 });
  const glowLayer = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: glowTex([[0, 'rgba(255,240,225,1)'], [.3, 'rgba(255,190,200,.45)'], [1, 'rgba(255,160,190,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const giftLayer = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), layerMat());
  const decorLayer = new THREE.Mesh(new THREE.PlaneGeometry(CWU * .97, CHU * .97), layerMat());
  glowLayer.position.z = ZF + .06; giftLayer.position.z = ZF + .3; decorLayer.position.z = ZF + .5;
  glowLayer.renderOrder = 2; giftLayer.renderOrder = 3; decorLayer.renderOrder = 4;
  const layers = [glowLayer, giftLayer, decorLayer]; layers.forEach(m => { m.visible = false; cardMesh.add(m); });
  const imgTex = img => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
  let layerImgs = null;

  // ----- застосування параметрів пісочниці -----
  function applyTweaks() {
    const S = P.scene, C = P.card;
    renderer.toneMappingExposure = S.exposure; scene.environmentIntensity = S.light; rim.intensity = S.rim;
    bloom.radius = S.bloomRadius; bloom.threshold = S.bloomThreshold;
    film.uniforms.uGrain.value = S.grain; film.uniforms.uVig.value = S.vignette; film.uniforms.uCA.value = S.aberration; dMat.opacity = S.dust;
    for (const m of [frontMat, backMat]) { m.clearcoat = C.clearcoat; m.emissiveIntensity = C.brightness; m.envMapIntensity = C.shine; }
    frontMat.iridescence = C.iridescence; edgeMat.color.set(C.edge);
    giftLayer.position.z = ZF + C.depthGift; decorLayer.position.z = ZF + C.depthDecor; glowLayer.position.z = ZF + Math.min(.06, C.depthGift * .2);
    scene.traverse(o => { const m = o.material; if (GIFT === 'bauble' && o.userData && o.userData.shell) tuneBauble(o, o.userData.clear || 0);
      if (m && m.userData && m.userData.kind === 'packFront') { const b = o.parent && o.parent.children.find(c => c.material && c.material.userData.kind === 'packBack'); tunePack(m, b ? b.material : m.clone()); } });
    localStorage.setItem(TWEAK_KEY, JSON.stringify(P));
  }
  if (GLOSS) applyTweaks(); else {   // фінальна 3D-версія: без пісочниці налаштувань
    const gui = new GUI({ title: 'Пісочниця', width: 270 }); gui.domElement.classList.add('tweaks'); gui.hide();
    const fp = gui.addFolder(GIFT === 'bauble' ? 'Кулька' : 'Упаковка');
    fp.add(P.pack, 'dayColor').name('колір з дня');
    fp.addColor(P.pack, 'color').name('свій колір');
    if (GIFT === 'bauble') fp.add(P.pack, 'frost', 0, 1, .01).name('матовість скла');
    fp.add(P.pack, 'iridescence', 0, 1, .01).name('перламутр');
    fp.add(P.pack, 'iridescenceIOR', 1, 2.4, .01).name('відтінок перламутру');
    fp.add(P.pack, 'clearcoat', 0, 1, .01).name('лак');
    fp.add(P.pack, 'clearcoatRoughness', 0, 1, .01).name('матовість лаку');
    fp.add(P.pack, 'shine', 0, 2, .01).name('відблиски');
    fp.add(P.pack, 'crumple', 0, 3, .01).name('зім’ятість');
    fp.add(P.pack, 'clicks', 0, 12, 1).name('кліків (0 = як у дні)');
    fp.add(P.pack, 'spin', 1.5, 9, .1).name('барабан, сек');
    fp.add(P.pack, 'sway', 0, 3, .01).name('гойдання');
    const fc = gui.addFolder('Картка');
    fc.add(P.card, 'brightness', 0, 1.5, .01).name('яскравість');
    fc.add(P.card, 'shine', 0, 2, .01).name('відблиски');
    fc.add(P.card, 'clearcoat', 0, 1, .01).name('лак');
    fc.add(P.card, 'iridescence', 0, 1, .01).name('голограма');
    fc.addColor(P.card, 'edge').name('торець');
    fc.add(P.card, 'tilt', 0, 3, .01).name('нахил за курсором');
    fc.add(P.card, 'depthGift', 0, 1.2, .01).name('глибина подарунка');
    fc.add(P.card, 'depthDecor', 0, 1.5, .01).name('глибина декору');
    fc.add(P.card, 'aura', 0, 2, .01).name('сяйво позаду');
    fc.add(P.card, 'glow', 0, 1.5, .01).name('світіння');
    fc.add(P.card, 'glowPulse', 0, .6, .01).name('пульс світіння');
    fc.add(P.card, 'float', 0, .3, .005).name('плавання');
    const fs = gui.addFolder('Сцена');
    fs.add(P.scene, 'exposure', .3, 1.6, .01).name('експозиція');
    fs.add(P.scene, 'light', 0, 1.5, .01).name('освітлення');
    fs.add(P.scene, 'key', 0, 5, .05).name('основне світло');
    fs.add(P.scene, 'rim', 0, 5, .05).name('контрове світло');
    fs.add(P.scene, 'bloom', 0, 1.5, .01).name('сяйво');
    fs.add(P.scene, 'bloomRadius', 0, 1.5, .01).name('радіус сяйва');
    fs.add(P.scene, 'bloomThreshold', 0, 1, .01).name('поріг сяйва');
    fs.add(P.scene, 'grain', 0, .25, .005).name('зерно');
    fs.add(P.scene, 'vignette', 0, .9, .01).name('віньєтка');
    fs.add(P.scene, 'aberration', 0, .04, .001).name('хроматика');
    fs.add(P.scene, 'dust', 0, 1, .01).name('пилинки');
    fc.close(); fs.close();
    gui.onChange(applyTweaks);
    const acts = {
      copy() { const t = JSON.stringify(P, null, 2); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => hint('Налаштування скопійовано')).catch(() => { console.log(t); hint('Не вийшло скопіювати, дивись консоль'); }); },
      reset() { const d = JSON.parse(JSON.stringify(TWEAK_DEFAULTS)); for (const g in d) Object.assign(P[g], d[g]); gui.controllersRecursive().forEach(c => c.updateDisplay()); applyTweaks(); },
    };
    gui.add(acts, 'copy').name('📋 Скопіювати налаштування');
    gui.add(acts, 'reset').name('↺ Скинути до початкових');
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tweakBtn'; btn.title = 'Пісочниця'; btn.textContent = '⚙';
    btn.onclick = () => { gui._hidden ? gui.show() : gui.hide(); btn.classList.toggle('on', !gui._hidden); document.body.classList.toggle('dev', !gui._hidden); };
    document.body.appendChild(btn);
    applyTweaks();
  }
  const cardGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,220,170,.55)'], [.5, 'rgba(255,190,110,.15)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  cardGlow.scale.set(12, 14, 1); scene.add(cardGlow);
  // велике м'яке сяйво позаду картки (для зоряної ночі)
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: GARLAND ? glowTex([[0, 'rgba(255,214,140,.62)'], [.3, 'rgba(240,180,80,.24)'], [.65, 'rgba(200,140,50,.07)'], [1, 'rgba(0,0,0,0)']]) : glowTex([[0, 'rgba(255,214,232,.75)'], [.3, 'rgba(214,170,255,.32)'], [.65, 'rgba(120,140,255,.12)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false }));
  aura.scale.set(24, 24, 1); aura.position.set(0, -.3, -3.5); aura.renderOrder = -2; scene.add(aura);

  // звичайний шар картки (без анімованих смуг) кешуємо
  // ----- сорочки (перемикач у превʼю) -----
  const BACKS = THEME === 'felt'
    ? (window.ADVENT_BACKS || { stars: '/backs/felt/stars.webp', harlequin: '/backs/felt/harlequin.webp', pink: '/backs/felt/pink.webp' })
    : Object.assign({}, window.ADVENT_BACKS || { spirit: '/backs/spirit.webp', rays: '/backs/rays.webp', stilllife: '/backs/stilllife.webp', kaleido: '/backs/kaleido.webp' }, { retro: null });
  // фетрова палітра: [фон, силует, акцент]
  // ---- варіанти сяйва за карткою (гірлянда) ----
  const GLOWS = { sparkle: 'Зірочки', rim: 'Обідок', tint: 'Під колір', none: 'Без сяйва' };
  let glowMode = GARLAND ? 'sparkle' : (() => { try { const v = localStorage.getItem('advent-glow'); return GLOWS[v] ? v : 'sparkle'; } catch { return 'sparkle'; } })();
  const rimMesh = (() => { const c = cv(512, 680), x = c.getContext('2d'); x.filter = 'blur(26px)'; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(60, 60, 392, 560, 40); x.fill();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(CWU * 1.3, CWU * 1.3 * 680 / 512), new THREE.MeshBasicMaterial({ map: tex(c, true), color: 0xfff1d6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
    m.position.z = -.12; m.renderOrder = -1; return m; })();
  const tintAura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,255,255,.55)'], [.35, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false }));
  tintAura.position.z = -2; tintAura.scale.setScalar(13);
  const starTex = (col) => { const c = cv(128, 128), x = c.getContext('2d'); riso(x, xx => { xx.moveTo(64, 6); xx.quadraticCurveTo(64, 64, 118, 64); xx.quadraticCurveTo(64, 64, 64, 122); xx.quadraticCurveTo(64, 64, 10, 64); xx.quadraticCurveTo(64, 64, 64, 6); }, { base: col, dark: 'rgba(0,0,0,.18)', light: '#ffffff', box: [10, 6, 108, 116], n: .6 }); return tex(c, true); };
  const sparkles = [];
  // 3D: зірочка-відблиск: яскраве ядро, два довгі тонкі промені й два коротші навскіс
  const glintTex = col => { const S = 256, c = cv(S, S), x = c.getContext('2d'), h = S / 2; x.globalCompositeOperation = 'lighter';
    const core = x.createRadialGradient(h, h, 0, h, h, h * .35); core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(.25, col); core.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = core; x.fillRect(0, 0, S, S);
    const ray = (a, L, w) => { x.save(); x.translate(h, h); x.rotate(a); const g = x.createLinearGradient(-L, 0, L, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -w, L, 0); x.quadraticCurveTo(0, w, -L, 0); x.fill(); x.restore(); };
    ray(0, h * .98, 7); ray(Math.PI / 2, h * .98, 7); ray(Math.PI / 4, h * .45, 4); ray(-Math.PI / 4, h * .45, 4); return tex(c, true); };
  function buildSparkles() { const cols = ['#ffe3a3', '#fff4e0', '#ffc2d6', '#ffd257'], tx = cols.map(GLOSS ? glintTex : starTex);
    for (let i = 0; i < 24; i++) { const a = i / 16 * Math.PI * 2 + (Math.random() - .5) * .3, rx = CWU * (.56 + Math.random() * .22), ry = CHU * (.55 + Math.random() * .14);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx[i % 4], transparent: true, depthWrite: false, toneMapped: false, opacity: 0, blending: GLOSS ? THREE.AdditiveBlending : THREE.NormalBlending })); sp.userData = { a, rx, ry, s: (i % 3 ? .16 : .3) + Math.random() * .18, ph: Math.random() * 6, nx: Math.random() * 1.9 - .95, ny: Math.random() * 1.8 - .9 }; sparkles.push(sp); } }
  const glowTint = () => backId === 'pink' ? FELT.pink[0] : (FELT[backId] || FELT.stars)[1];
  const FELT = { stars: ['#17583a', '#eba92c', '#efe1c4'], harlequin: ['#16205a', '#ee86b0', '#f6b9d2'], pink: ['#e996b0', '#1f6a3e', '#1f6a3e'] };
  const BACK_TONES = { spirit: ['#2a1a33', '#050308', '#f6c6e0'], rays: ['#7f93dc', '#33408f', '#ffd7e6'], stilllife: ['#3b3bd6', '#15156b', '#c8ff5a'], kaleido: ['#2a2440', '#06050c', '#f2e6ff'], retro: ['#c6b6f2', '#26263a', '#f6a713'] };
  const BACK_KEY = THEME === 'felt' ? 'advent-back-felt' : 'advent-back';
  let backId = localStorage.getItem(BACK_KEY) || Object.keys(BACKS)[0]; if (!(backId in BACKS)) backId = Object.keys(BACKS)[0]; if (GARLAND && 'pink' in BACKS) backId = 'pink';   // гірлянда: обрані сорочка «Ялинки» і сяйво «Зірочки»
  const backImgs = {};
  const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const getBack = async id => BACKS[id] ? (backImgs[id] || (backImgs[id] = await loadImg(BACKS[id]))) : null;
  const cover = (x, img) => { const k = Math.max(CW / img.width, CH / img.height); x.drawImage(img, (CW - img.width * k) / 2, (CH - img.height * k) / 2, img.width * k, img.height * k); };
  const grain = (x, a) => { x.save(); for (let i = 0; i < 30000; i++) { x.fillStyle = rnd() < .5 ? '#fff' : '#000'; x.globalAlpha = rnd() * a; x.fillRect(rnd() * CW, rnd() * CH, 1.6, 1.6); } x.restore(); };
  const spark = (x, cx, cy, r) => { x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx + r * .12, cy - r * .12, cx + r, cy); x.quadraticCurveTo(cx + r * .12, cy + r * .12, cx, cy + r); x.quadraticCurveTo(cx - r * .12, cy + r * .12, cx - r, cy); x.quadraticCurveTo(cx - r * .12, cy - r * .12, cx, cy - r); x.fill(); };
  let cardDay = null, cardBase = null, statT0 = -1, artImg = null;
  // ----- ретро-стиль (як колекційні картки 90-х): усе малюється на canvas -----
  const RI = '#26263a', RO = '#f6a713', RL = '#c6b6f2', RP = '#f7a9b8', RC = '#fbf3e3';
  const isRetro = () => backId === 'retro';
  let retroImg = null;
  const retroGrain = x => { x.save(); for (let i = 0; i < 16000; i++) { x.fillStyle = RI; x.globalAlpha = rnd() * .07; x.fillRect(rnd() * CW, rnd() * CH, 2, 2); } x.restore(); };
  const retroFrame = (x, fill) => {
    x.fillStyle = RO; x.fillRect(0, 0, CW, CH);
    x.lineWidth = 10; x.strokeStyle = RI; rr(x, 8, 8, CW - 16, CH - 16, 26); x.stroke();
    x.fillStyle = fill; rr(x, 46, 46, CW - 92, CH - 92, 6); x.fill(); x.lineWidth = 9; x.stroke();
  };
  const star4p = (x, cx, cy, r) => { x.beginPath(); x.moveTo(cx, cy - r); x.bezierCurveTo(cx + r * .09, cy - r * .22, cx + r * .22, cy - r * .09, cx + r, cy); x.bezierCurveTo(cx + r * .22, cy + r * .09, cx + r * .09, cy + r * .22, cx, cy + r); x.bezierCurveTo(cx - r * .09, cy + r * .22, cx - r * .22, cy + r * .09, cx - r, cy); x.bezierCurveTo(cx - r * .22, cy - r * .09, cx - r * .09, cy - r * .22, cx, cy - r); x.closePath(); };
  function drawRetroFront(day) {
    const c = cv(CW, CH), x = c.getContext('2d'), s = day.secret;
    retroFrame(x, RL);
    txt(x, s.name, 84, 150, '800 76px "Inter Tight"', RI, 'left', -1);
    txt(x, 'HP', CW - 150, 150, '700 40px Oswald', RI, 'right');
    txt(x, String(s.hp ?? ''), CW - 206, 152, '700 60px Oswald', RI, 'right');
    x.fillStyle = RC; x.lineWidth = 6; x.strokeStyle = RI; x.beginPath(); x.arc(CW - 110, 136, 26, 0, 7); x.fill(); x.stroke();
    txt(x, '❄', CW - 110, 150, '700 30px Oswald', RI, 'center');
    const ax = 84, ay = 196, aw = CW - 168, ah = Math.round(aw * 2 / 3);
    x.save(); x.beginPath(); x.rect(ax, ay, aw, ah); x.clip(); x.fillStyle = RP; x.fillRect(ax, ay, aw, ah);
    if (retroImg) { const k = Math.max(aw / retroImg.width, ah / retroImg.height); x.drawImage(retroImg, ax + (aw - retroImg.width * k) / 2, ay + (ah - retroImg.height * k) / 2, retroImg.width * k, retroImg.height * k); }
    else {
      x.fillStyle = 'rgba(38,38,58,.12)'; for (let yy = ay + 8; yy < ay + ah; yy += 14) for (let xx = ax + 8 + ((yy / 14) % 2) * 7; xx < ax + aw; xx += 14) { x.beginPath(); x.arc(xx, yy, 2.4, 0, 7); x.fill(); }
      drawShape(x, s.shape, CW / 2 + 8, ay + ah / 2 + 10, 400, RI); drawShape(x, s.shape, CW / 2, ay + ah / 2, 380, RC);
      x.fillStyle = RI; star4p(x, ax + aw - 120, ay + 110, 40); x.fill();
    }
    x.restore(); x.lineWidth = 9; x.strokeStyle = RI; x.strokeRect(ax, ay, aw, ah);
    const st = (s.stats || []).slice().sort((a, b) => b.v - a.v).slice(0, 2);
    st.forEach((m, i) => { const y = ay + ah + 130 + i * 104; txt(x, String(m.k).toUpperCase(), 84, y, '700 92px Oswald', RI, 'left', -1); txt(x, String(m.v), CW - 84, y, '400 92px Oswald', RI, 'right'); });
    if (s.flavor) { x.save(); x.translate(84, ay + ah + 330); x.rotate(-.025); wrapLines(x, s.flavor, 640, '600 36px "Inter Tight"').slice(0, 3).forEach((l, i) => txt(x, l, 0, i * 44, '600 36px "Inter Tight"', RI)); x.restore(); }
    txt(x, ((s.type || '') + ' · №' + day.n).toUpperCase(), 84, CH - 86, '700 28px Oswald', 'rgba(38,38,58,.7)', 'left', 4);
    txt(x, 'АДВЕНТ ’26', CW - 84, CH - 86, '700 28px Oswald', 'rgba(38,38,58,.7)', 'right', 4);
    retroGrain(x);
    return c;
  }
  function drawRetroBack(x) {
    retroFrame(x, RP);
    const cx = CW / 2, cy = 640;
    x.save(); rr(x, 50, 50, CW - 100, CH - 100, 4); x.clip(); x.fillStyle = 'rgba(255,255,255,.32)';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 1600, a, a + Math.PI / 36); x.closePath(); x.fill(); } x.restore();
    x.fillStyle = RI; x.beginPath(); x.arc(cx + 18, cy + 22, 250, 0, 7); x.fill();
    x.fillStyle = RC; x.lineWidth = 10; x.strokeStyle = RI; x.beginPath(); x.arc(cx, cy, 250, 0, 7); x.fill(); x.stroke();
    x.fillStyle = RO; x.lineWidth = 9; x.lineJoin = 'round'; star4p(x, cx, cy, 170); x.fill(); x.stroke();
    x.fillStyle = RC; x.beginPath(); x.arc(cx, cy, 26, 0, 7); x.fill(); x.lineWidth = 7; x.stroke();
    txt(x, 'АДВЕНТ ’26', cx, 1060, '700 128px Oswald', RI, 'center');
    txt(x, 'для Тані', cx, 1140, '800 48px "Inter Tight"', RI, 'center');
    retroGrain(x);
  }
  function feltTexture(x, w, h, fibers, specks) {
    x.save(); x.lineCap = 'round';
    for (let i = 0; i < fibers; i++) { const px = rnd() * w, py = rnd() * h, a = rnd() * Math.PI, l = 4 + rnd() * 14; x.strokeStyle = rnd() < .5 ? '#fff' : '#000'; x.globalAlpha = .03 + rnd() * .06; x.lineWidth = .8 + rnd() * 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    const cols = ['#f3e7cc', '#e94b5b', '#f2b233', '#2f7d58', '#9fb7ff'];
    for (let i = 0; i < specks; i++) { x.fillStyle = cols[i % cols.length]; x.globalAlpha = .25 + rnd() * .5; x.fillRect(rnd() * w, rnd() * h, 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5); }
    x.restore();
  }
  function drawFeltFront(day) {
    const c = cv(CW, CH), x = c.getContext('2d'), s = day.secret, [bgc, fg, ac] = FELT[backId] || FELT.stars;
    x.fillStyle = bgc; x.fillRect(0, 0, CW, CH); feltTexture(x, CW, CH, 9000, 900);
    // пунктирна рамка і зірочки в кутах, як на сорочках
    x.fillStyle = ac; x.globalAlpha = .9;
    const dots = (x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { x.beginPath(); x.arc(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 6, 0, 7); x.fill(); } };
    dots(150, 90, CW - 150, 90, 20); dots(150, CH - 90, CW - 150, CH - 90, 20); dots(90, 150, 90, CH - 150, 30); dots(CW - 90, 150, CW - 90, CH - 150, 30);
    x.globalAlpha = 1; x.fillStyle = fg;
    const star4c = (cx, cy, r) => { x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r); x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill(); };
    [[90, 90], [CW - 90, 90], [90, CH - 90], [CW - 90, CH - 90]].forEach(([a, b]) => star4c(a, b, 44));
    // силует подарунка: фетрова аплікація з пухнастим краєм
    const hint = GARLAND && s.hint, cyF = hint ? CH * .27 : cyF, S = hint ? 380 : 600, t = cv(S + 80, S + 80), tx = t.getContext('2d');
    for (let k = 0; k < 14; k++) { tx.globalAlpha = k ? .09 : 1; drawShape(tx, s.shape, (S + 80) / 2 + (rnd() - .5) * 10, (S + 80) / 2 + (rnd() - .5) * 10, S, fg); }
    tx.globalAlpha = 1; tx.globalCompositeOperation = 'source-atop'; feltTexture(tx, S + 80, S + 80, 5000, 0);
    x.save(); x.globalAlpha = .28; x.drawImage(t, CW / 2 - (S + 80) / 2 + 14, cyF - (S + 80) / 2 + 18); x.restore();
    x.save(); x.globalCompositeOperation = 'source-over'; const sh = cv(S + 80, S + 80), sx = sh.getContext('2d'); sx.drawImage(t, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = 'rgba(0,0,0,.35)'; sx.fillRect(0, 0, S + 80, S + 80);
    x.drawImage(sh, CW / 2 - (S + 80) / 2 + 12, cyF - (S + 80) / 2 + 16); x.restore();
    x.drawImage(t, CW / 2 - (S + 80) / 2, cyF - (S + 80) / 2);
    x.fillStyle = ac; if (hint) { star4c(CW / 2 + 190, cyF - 160, 40); star4c(CW / 2 - 200, cyF + 150, 26); } else { star4c(CW / 2 + 250, cyF - 250, 54); star4c(CW / 2 - 270, cyF + 230, 34); }
    if (hint) { // інструкція прямо на картці, від руки
      const L = 170, R = CW - 170, maxW = R - L - 60; let y = CH * .5;
      x.textAlign = 'center'; x.fillStyle = ac; x.font = '700 76px Caveat, Cormorant, Georgia, serif'; x.fillText(hint.title || 'Як знайти подарунок', CW / 2, y); y += 40;
      x.globalAlpha = .55; x.fillStyle = ac; for (let k = 0; k < 18; k++) { x.beginPath(); x.arc(CW / 2 - 170 + k * 20, y, 3.5, 0, 7); x.fill(); } x.globalAlpha = 1; y += 70;
      x.textAlign = 'left'; x.font = '500 50px Caveat, Cormorant, Georgia, serif';
      (hint.steps || []).forEach((st, n) => { const words = st.split(' '); let line = '', first = true;
        x.fillStyle = fg; x.font = '700 52px Caveat, Cormorant, Georgia, serif'; x.fillText((n + 1) + '.', L, y); x.font = '500 50px Caveat, Cormorant, Georgia, serif'; x.fillStyle = ac;
        for (const w of words) { const tl = line ? line + ' ' + w : w; if (x.measureText(tl).width > maxW && line) { x.fillText(line, L + 56, y); y += 56; line = w; } else line = tl; }
        if (line) { x.fillText(line, L + 56, y); y += 70; } });
    }
    return c;
  }
  function drawCardBase(day) {
    if (GARLAND) return drawSquareFront(day);
    if (THEME === 'felt') return drawFeltFront(day);
    if (isRetro()) return drawRetroFront(day);
    const c = cv(CW, CH), x = c.getContext('2d'), s = day.secret;
    if (artImg) { cover(x, artImg); return c; }
    // заглушка в стилі сорочки: зерно, пухнасте світіння, силует, блискітки
    const [t1, t2, ink] = BACK_TONES[backId];
    const g = x.createRadialGradient(CW / 2, CH * .45, 40, CW / 2, CH * .5, CH * .75); g.addColorStop(0, t1); g.addColorStop(1, t2); x.fillStyle = g; x.fillRect(0, 0, CW, CH);
    x.save(); x.filter = 'blur(60px)'; x.globalAlpha = .55; x.fillStyle = ink; x.beginPath(); x.arc(CW / 2, CH * .47, 250, 0, 7); x.fill(); x.restore();
    x.save(); x.filter = 'blur(10px)'; drawShape(x, s.shape, CW / 2, CH * .47, 520, '#fff3e8'); x.restore();
    x.save(); x.filter = 'blur(2px)'; x.globalAlpha = .9; drawShape(x, s.shape, CW / 2, CH * .47, 500, '#ffe9df'); x.restore();
    x.fillStyle = ink; [[CW / 2, 170, 30], [CW / 2, CH - 200, 26], [170, CH * .47, 22], [CW - 170, CH * .47, 22], [CW / 2, 260, 12], [CW / 2, CH - 290, 12]].forEach(([a, b, r]) => spark(x, a, b, r));
    x.save(); for (let i = 0; i < 90; i++) { x.globalAlpha = .3 + rnd() * .6; x.beginPath(); x.arc(rnd() * CW, rnd() * CH, 1 + rnd() * 2.4, 0, 7); x.fill(); } x.restore();
    grain(x, .18);
    x.strokeStyle = ink; x.globalAlpha = .7; x.lineWidth = 3; rr(x, 52, 52, CW - 104, CH - 104, 6); x.stroke(); x.globalAlpha = 1;
    return c;
  }
  function thumbFront() {
    if (!layerImgs) return fCan.toDataURL('image/jpeg', .85);
    const c = cv(CW, CH), x = c.getContext('2d'); x.drawImage(fCan, 0, 0);
    const g = layerImgs.gift; if (g) { const w = CW * .73, h = w * g.height / g.width; x.drawImage(g, (CW - w) / 2, (CH - h) / 2, w, h); }
    if (layerImgs.decor) cover(x, layerImgs.decor);
    return c.toDataURL('image/jpeg', .85);
  }
  function drawCardFront() {
    fCan.getContext('2d').drawImage(cardBase, 0, 0); fMap.needsUpdate = true;
  }
  async function drawCardBack() {
    const x = bCan.getContext('2d');
    if (GARLAND) { drawSquareBack(x, cardDay ? cardDay.n : 1); bMap.needsUpdate = true; return; }
    const img = await getBack(backId);
    if (isRetro()) drawRetroBack(x); else if (img) cover(x, img); else { x.fillStyle = BACK_TONES[backId][1]; x.fillRect(0, 0, CW, CH); }
    bMap.needsUpdate = true;
  }
  async function setBack(id) {
    backId = id; localStorage.setItem(BACK_KEY, id);
    document.querySelectorAll('#backSel button').forEach(b => b.classList.toggle('on', b.dataset.b === id));
    if (id === 'retro') await Promise.race([Promise.all(['700 40px Oswald', '400 40px Oswald', '800 40px "Inter Tight"', '600 40px "Inter Tight"'].map(f => document.fonts.load(f).catch(() => null))), new Promise(r => setTimeout(r, 2500))]);
    await drawCardBack();
    if (cardDay) { cardBase = drawCardBase(cardDay); drawCardFront(); }
    syncLayers();
  }
  function syncLayers() {
    const on = THEME !== 'felt' && !isRetro() && !!(layerImgs && layerImgs.gift);
    giftLayer.visible = on; glowLayer.visible = on; decorLayer.visible = THEME !== 'felt' && !isRetro() && !!(layerImgs && layerImgs.decor);
    const nm = document.getElementById('cardName'); if (nm) nm.style.visibility = isRetro() ? 'hidden' : '';
  }
  document.querySelectorAll('#backSel button').forEach(b => b.onclick = () => setBack(b.dataset.b));
  setBack(backId);
  async function setCard(day) {
    cardDay = day; artImg = null; layerImgs = null; retroImg = null;
    if (A.isLayered(day)) {
      const [bg, gift, decor] = await Promise.all(['bg', 'gift', 'decor'].map(k => { const u = A.artUrl(day, k); return u ? loadImg(u) : null; }));
      artImg = bg; layerImgs = { gift, decor };
      const ru = A.artUrl(day, 'retro'); if (ru) retroImg = await loadImg(ru);
    } else {
      const url = A.artUrl(day);
      if (url) artImg = await loadImg(url);
    }
    for (const [m, img] of [[giftLayer, layerImgs && layerImgs.gift], [decorLayer, layerImgs && layerImgs.decor]]) {
      if (m.material.map) m.material.map.dispose();
      m.material.map = img ? imgTex(img) : null; m.material.needsUpdate = true; m.visible = !!img;
      if (img && m === giftLayer) { const k = img.width / img.height; m.scale.set(k >= 1 ? 1 : k, k >= 1 ? 1 / k : 1, 1); }
    }
    syncLayers();
    cardBase = drawCardBase(day); await drawCardBack(); drawCardFront();
    const nm = document.getElementById('cardName'); if (nm) nm.textContent = day.secret.name || '';
  }

  // ================= Стан і анімація =================
  let mode = 'idle', T0 = 0;             // idle | intro | spin | pack | burst | card
  const reel = new THREE.Group(); scene.add(reel);
  let reelPacks = [], reelR = 6.9, reelStep = Math.PI / 6, reelAngle = 0, reelFrom = 0, reelTo = 0, reelDur = 4.6, chosen = null, chosenIdx = 0;
  let pack = null, packDay = null, clicks = 0, need = 1, hitT = -9, tearP = 0, tearShown = 0, burstT0 = 0;
  let camZ = 30, camZT = 30, fadeT = 0, lookY = 0;
  let ry = Math.PI, rx = 0, vy = 0, vx = 0, flipTo = null, drag = false, lx = 0, ly = 0, lt = 0, hx = 0, hy = 0, shx = 0, shy = 0;
  const cardFrom = new THREE.Vector3(0, 0, .45);
  let finaleT0 = -99, lastFw = 0, lastSlot = null, spinK = 0, spinBusy = false, spinOpt = { dir: 1, loops: 1, fling: 0, d: 3 };
  let cardDelay = 0, cardFree = 0, cardT0 = 0, statP = 0, sLvl = 0, glossK = 0, perfT = 0, perfN = 0;

  const fitZ = (hgt, wid) => { const tv = Math.tan(camera.fov * Math.PI / 360); return Math.max(hgt / 2 / tv, wid / 2 / (tv * camera.aspect)); };
  function resize() {
    const w = innerWidth, h = innerHeight, a = w / h;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = a; camera.fov = a < 1 ? 2 * Math.atan(Math.tan(13 * Math.PI / 180) * .92 / a) * 180 / Math.PI : 26; camera.updateProjectionMatrix();
    { const gr = GARLAND ? 900 : 1080; film.uniforms.uRes.value.set(gr, gr / a); }
    bloom.resolution.set(w / 2, h / 2);
    camZT = targetZ();
  }
  function targetZ() {
    if (mode === 'spin' || (GARLAND && (mode === 'intro' || mode === 'pack' || mode === 'inside' || mode === 'burst'))) return GARLAND ? fitZ(10, 8.5) : FLAT ? fitZ(13, 10) : fitZ(11, 7);
    if (FLAT && (mode === 'pack' || mode === 'burst' || mode === 'idle' || mode === 'intro' || mode === 'inside')) return GARLAND ? fitZ(OHU * 1.1, OWU * 1.15) : fitZ(OHU * 1.3, OWU * 1.35);
    if (mode === 'pack' || mode === 'burst' || mode === 'idle' || mode === 'intro' || mode === 'inside') return fitZ(TOT * 1.45, PWU * 1.5);
    return .45 + (GARLAND ? (GLOSS ? fitZ(CHU * 1.2, CWU * 1.08) : fitZ(CHU * 1.3, CWU * 1.18)) : fitZ(CHU * 1.62, CWU * 1.45));
  }
  addEventListener('resize', resize);

  const hint = (t, big = false) => { const h = $('#hint'); h.textContent = t || ''; h.classList.toggle('big', big); };

  // ---------- Вступ ----------
  const INTRO_FONTS = ['400 40px Lobster', '400 20px "Yeseva One"', '400 18px Kurale'];
  function showIntro(text, sub, withButton) {
    if (GLOSS && document.fonts && !showIntro.waited) { showIntro.waited = true; $('#intro').hidden = true; Promise.race([Promise.all(INTRO_FONTS.map(f => document.fonts.load(f, 'АаЇїЄєІіҐґ ' + text + (sub || '')))), new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(() => new Promise(r => setTimeout(r, 250))).then(() => showIntro(text, sub, withButton)); return; }   // спершу шрифти, інакше рядки перескакують
    const intro = $('#intro'); intro.hidden = false; intro.classList.remove('out');
    $('#lead').innerHTML = text.split(' ').map(w => `<span>${w.replace(/[&<>]/g, '')}</span>`).join(' ');
    $('#sublead').textContent = sub || '';
    const spans = [...document.querySelectorAll('#lead span')];
    requestAnimationFrame(() => spans.forEach(sp => sp.style.setProperty('--ox', sp.offsetLeft + 'px')));   // перелив іде суцільно через усі слова
    spans.forEach((s, i) => setTimeout(() => s.classList.add('in'), 500 + i * 160));
    const go = $('#go'); go.hidden = true; go.textContent = COPY.go;
    if (withButton) setTimeout(() => { if (mode !== 'intro' || spinBusy) return; go.hidden = false; go.style.animation = 'none'; void go.offsetWidth; go.style.animation = ''; }, 700 + spans.length * 160);
  }
  function hideIntro() { const intro = $('#intro'); intro.classList.add('out'); setTimeout(() => { intro.hidden = true; }, 700); }

  // ================= Ялинкова кулька (окремий прототип: ?gift=bauble) =================
  const BR = 2.5;
  const glassGeoHi = new THREE.SphereGeometry(BR, 96, 64), glassGeoLo = new THREE.SphereGeometry(BR, 40, 28);
  const bandTex = (() => { // золотий пояс з зірочками й крапками (alpha)
    const c = cv(1024, 512), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#fff';
    x.fillRect(0, 196, 1024, 6); x.fillRect(0, 310, 1024, 6);
    for (let i = 0; i < 16; i++) { const cx = i * 64 + 32, cy = 256; x.beginPath(); x.moveTo(cx, cy - 34); x.quadraticCurveTo(cx, cy, cx + 34, cy); x.quadraticCurveTo(cx, cy, cx, cy + 34); x.quadraticCurveTo(cx, cy, cx - 34, cy); x.quadraticCurveTo(cx, cy, cx, cy - 34); x.fill(); }
    for (let i = 0; i < 64; i++) { x.beginPath(); x.arc(i * 16 + 8, 176, 3.5, 0, 7); x.arc(i * 16 + 8, 336, 3.5, 0, 7); x.fill(); }
    for (let i = 0; i < 1400; i++) { x.globalAlpha = rnd(); x.fillRect(rnd() * 1024, rnd() * 512, 2, 2); }
    return tex(c);
  })();
  const capMat = new THREE.MeshPhysicalMaterial({ color: 0xd9b35a, metalness: 1, roughness: .28, clearcoat: .5 });
  const capGeo = new THREE.CylinderGeometry(.42, .5, .55, 32), ringGeo = new THREE.TorusGeometry(.26, .06, 12, 32);
  function makeBauble(centre, number, tone, hi) {
    const g = new THREE.Group(), diss = { value: 0 };
    const glass = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(tone), metalness: 0, roughness: .55, transmission: .92, thickness: 2.2, ior: 1.45,
      attenuationColor: new THREE.Color(tone), attenuationDistance: 2.5, iridescence: .35, iridescenceIOR: 1.5, clearcoat: .6, clearcoatRoughness: .4, envMapIntensity: 1, specularIntensity: 1 });
    glass.userData.kind = 'bauble';
    const band = new THREE.MeshPhysicalMaterial({ color: 0xf2d38a, metalness: 1, roughness: .3, alphaMap: bandTex, alphaTest: .45, side: THREE.DoubleSide, emissive: 0x3a2a10 });
    const cap = capMat.clone();
    if (hi) [glass, band, cap].forEach(m => dissolvable(m, diss));
    const shell = new THREE.Mesh(hi ? glassGeoHi : glassGeoLo, glass); g.add(shell);
    const bandM = new THREE.Mesh(hi ? glassGeoHi : glassGeoLo, band); bandM.scale.setScalar(1.004); bandM.rotation.z = .12; g.add(bandM);
    const capM = new THREE.Mesh(capGeo, cap); capM.position.y = BR * .98; g.add(capM);
    const ring = new THREE.Mesh(ringGeo, cap); ring.position.y = BR * .98 + .42; g.add(ring);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 14, 6), new THREE.MeshBasicMaterial({ color: 0xc9b37a, transparent: true, opacity: .55 }));
    string.position.y = BR + .6 + 7; g.add(string);
    g.userData = { shell, glass, band, bandM, cap, diss, string, clear: 0, gift: true };
    return g;
  }
  // всередині: мініатюра подарунка в снігу
  const insideGroup = new THREE.Group();
  const miniMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
  const mini = new THREE.Sprite(miniMat); mini.scale.set(1.5, 1.5 * CH / CW, 1); mini.renderOrder = 6; insideGroup.add(mini);
  const miniGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,240,220,.9)'], [.4, 'rgba(255,200,210,.35)'], [1, 'rgba(255,180,200,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
  miniGlow.scale.set(4, 4, 1); insideGroup.add(miniGlow); miniGlow.renderOrder = 5;
  const SN = 160, snowPos = new Float32Array(SN * 3), snowSeed = [];
  for (let i = 0; i < SN; i++) { const r = Math.cbrt(rnd()) * BR * .82, th = rnd() * 6.28, ph = Math.acos(2 * rnd() - 1); snowSeed.push([r, th, ph, .3 + rnd()]); }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: .09, map: glowTex([[0, 'rgba(255,255,255,1)'], [.5, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  insideGroup.add(snow); snow.renderOrder = 7;
  // всередині кульки: маленька картка (сорочкою до нас), яка потім виростає у справжню
  function setMini() {
    const c = cv(CW / 2, CH / 2), x = c.getContext('2d'); x.save(); rr(x, 0, 0, CW / 2, CH / 2, 22); x.clip(); x.drawImage(bCan, 0, 0, CW / 2, CH / 2); x.restore();
    if (miniMat.map) miniMat.map.dispose(); miniMat.map = tex(c, true); miniMat.needsUpdate = true;
  }
  // тріщини: малюються на прозорому колі перед кулькою
  const crackC = cv(1024, 1024), crackX = crackC.getContext('2d'), crackT = tex(crackC, true);
  const crackM = new THREE.Mesh(new THREE.CircleGeometry(BR * .985, 64), new THREE.MeshBasicMaterial({ map: crackT, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  crackM.position.z = BR * .55; crackM.renderOrder = 5;
  function clearCracks() { crackX.clearRect(0, 0, 1024, 1024); crackT.needsUpdate = true; }
  function addCrack(power) {
    const x = crackX, cx = 512 + (rnd() - .5) * 420, cy = 512 + (rnd() - .5) * 420;
    x.save(); x.beginPath(); x.arc(512, 512, 500, 0, 7); x.clip(); x.lineCap = 'round'; x.lineJoin = 'round';
    const branch = (px, py, a, len, w, depth) => {
      x.beginPath(); x.moveTo(px, py); let qx = px, qy = py;
      const steps = 6 + Math.floor(rnd() * 5);
      for (let i = 0; i < steps; i++) { a += (rnd() - .5) * .7; qx += Math.cos(a) * len / steps; qy += Math.sin(a) * len / steps; x.lineTo(qx, qy); }
      x.shadowColor = 'rgba(255,220,180,.9)'; x.shadowBlur = 18; x.strokeStyle = 'rgba(255,246,235,.95)'; x.lineWidth = w; x.stroke();
      if (depth > 0) for (let k = 0; k < 2; k++) if (rnd() < .7) branch(px + (qx - px) * (.3 + rnd() * .5), py + (qy - py) * (.3 + rnd() * .5), a + (rnd() - .5) * 1.8, len * .55, w * .6, depth - 1);
    };
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) branch(cx, cy, i / n * 6.28 + rnd() * .5, 160 + 220 * power * rnd() + 80, 3.2, 2);
    x.fillStyle = 'rgba(255,250,240,.9)'; x.shadowBlur = 30; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill();
    x.restore(); crackT.needsUpdate = true;
  }
  function tuneBauble(g, clear) {
    const U = g.userData, m = U.glass, q = P.pack;
    m.roughness = lerp(q.frost, .02, clear); m.transmission = lerp(.88, 1, clear); m.thickness = lerp(2.2, .6, clear);
    m.attenuationDistance = lerp(2.2, 40, clear); m.color.set(U.tone || '#ffffff').lerp(new THREE.Color('#ffffff'), clear * .85);
    m.iridescence = q.iridescence; m.clearcoat = q.clearcoat; m.envMapIntensity = q.shine * 1.25;
    U.band.opacity = 1;
  }


  // ================= Іграшки на ялинці: пласка ілюстрація з зерном (?gift=tree) =================
  const ORN_KINDS = {
    disco:       { split: 'x', crack: '#fff2e2', mini: 1.3 },
    mushroom:    { split: 'x', crack: '#fff2e2', mini: 1.2 },
    gingerhouse: { split: 'x', crack: '#5c2a0c', mini: 1.2 },
    horse:       { split: 'x', crack: '#fff2e2', mini: 1.1 },
    rooster:     { split: 'x', crack: '#fff2e2', mini: 1.1 },
    snowglobe:   { glass: true, mini: 1.2 },
    bauhaus:     { split: 'x', crack: '#fff2e2', mini: 1.15 },
    fish:        { split: 'x', crack: '#fff2e2', mini: 1.1 },
    bird:        { split: 'x', crack: '#fff2e2', mini: 1.1 },
    angel:       { split: 'x', crack: '#fff2e2', mini: 1.1 },
    snowflake:   { glass: true, mini: 1.1 },
    bell:        { glass: true, mini: 1.0 },
    gingerheart: { split: 'x', crack: '#5c2a0c', mini: 1.2 },
    crystalstar: { glass: true, mini: 1.1 },
    mandarin:    { split: 'x', crack: '#fff2e2', mini: 1.2 },
  };
  const KIND_LIST = Object.keys(ORN_KINDS);
  const OW = 512, OH = 640, OWU = 5, OHU = OWU * OH / OW;   // розмір текстури й площини
  function sm(v) { v = clamp(v); return v * v * (3 - 2 * v); }
  // ризографічне зерно: точки темнішого/світлішого кольору, густіші з боку тіні/світла
  function riso(x, path, o) {
    x.save(); x.beginPath(); path(x); x.clip();
    x.fillStyle = o.base; x.fillRect(-4000, -4000, 8000, 8000);
    const [bx, by, bw, bh] = o.box, n = (o.n || .55) * bw * bh, a = o.ang ?? -2.2, ca = Math.cos(a), sa = Math.sin(a), cx = bx + bw / 2, cy = by + bh / 2, r = Math.max(bw, bh) / 2;
    const dk = new Path2D(), lt = new Path2D(), sp = new Path2D();
    for (let i = 0; i < n; i++) { const px = bx + rnd() * bw, py = by + rnd() * bh, s = ((px - cx) * ca + (py - cy) * sa) / r, z = 1.4 + rnd() * 1.6;
      if (o.dark && rnd() < sm(-s * .85 + .05) * .9) dk.rect(px, py, z, z);
      else if (o.light && rnd() < sm(s * 1.1 - .35) * .9) lt.rect(px, py, z, z);
      else if (rnd() < .05) sp.rect(px, py, 1.6, 1.6); }
    if (o.dark) { x.fillStyle = o.dark; x.fill(dk); } if (o.light) { x.fillStyle = o.light; x.fill(lt); }
    x.fillStyle = o.speck || 'rgba(255,255,255,.35)'; x.fill(sp);
    x.restore();
  }
  const P2 = (fn) => x => fn(x);
  function circ(cx, cy, r) { return x => x.arc(cx, cy, r, 0, Math.PI * 2); }
  const ell = (cx, cy, rx, ry) => x => x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  function starPath(cx, cy, R, r, n = 5, rot = -Math.PI / 2, round = .16) { return x => { const pts = [];
    for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, rr = i % 2 ? r : R; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    const L = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    pts.forEach((p, i) => { const a = L(p, pts[(i + pts.length - 1) % pts.length], round), b = L(p, pts[(i + 1) % pts.length], round); i ? x.lineTo(...a) : x.moveTo(...a); x.quadraticCurveTo(p[0], p[1], ...b); }); x.closePath(); }; }
  const heartPath = (cx, cy, k) => x => { x.moveTo(cx, cy + 1.15 * k); x.bezierCurveTo(cx - .6 * k, cy + .6 * k, cx - 1.25 * k, cy + .2 * k, cx - 1.25 * k, cy - .35 * k);
    x.bezierCurveTo(cx - 1.25 * k, cy - .9 * k, cx - .8 * k, cy - 1.15 * k, cx - .48 * k, cy - 1.15 * k); x.bezierCurveTo(cx - .2 * k, cy - 1.15 * k, cx, cy - .95 * k, cx, cy - .72 * k);
    x.bezierCurveTo(cx, cy - .95 * k, cx + .2 * k, cy - 1.15 * k, cx + .48 * k, cy - 1.15 * k); x.bezierCurveTo(cx + .8 * k, cy - 1.15 * k, cx + 1.25 * k, cy - .9 * k, cx + 1.25 * k, cy - .35 * k);
    x.bezierCurveTo(cx + 1.25 * k, cy + .2 * k, cx + .6 * k, cy + .6 * k, cx, cy + 1.15 * k); x.closePath(); };
  const GOLD = { base: '#e9b949', dark: '#b07a1c', light: '#fff0b0' };
  function drawCap(x, topY, w = 64) {
    x.lineWidth = 7; x.strokeStyle = '#c99a32'; x.beginPath(); x.arc(256, topY - 40, 15, 0, 7); x.stroke();
    riso(x, xx => xx.roundRect(256 - w / 2, topY - 26, w, 32, 7), { ...GOLD, box: [256 - w / 2, topY - 26, w, 32], ang: -2.6 });
    x.fillStyle = 'rgba(120,80,10,.5)'; for (let i = 1; i < 5; i++) x.fillRect(256 - w / 2 + i * w / 5, topY - 22, 2.5, 24);
  }
  function icing(x, path, w = 9, dash = [18, 12]) { x.save(); x.beginPath(); path(x); x.setLineDash(dash); x.lineCap = 'round'; x.lineWidth = w; x.strokeStyle = '#fff7ee'; x.stroke(); x.restore(); }
  function dots(x, list, r, colors) { list.forEach(([px, py], i) => { x.fillStyle = colors[i % colors.length]; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(px - r * .3, py - r * .35, r * .3, 0, 7); x.fill(); }); }
  // кожна іграшка: draw(x) — повний (матовий) вигляд; body — силует тіла; top — де гачок; glass: clear(x) — прозорий вигляд
  const ORN_DRAW = {
    // баухауз: арка з кольорових геометричних блоків
    bauhaus: { top: 150, body: x => { x.moveTo(104, 300); x.arc(256, 300, 152, Math.PI, 0); x.lineTo(408, 590); x.lineTo(104, 590); x.closePath(); },
      draw(x) { const b = this.body, R = (p, base, dark, box) => riso(x, p, { base, dark, light: 'rgba(255,255,255,.35)', box, n: .5 });
        R(b, '#f2e8d5', '#cdbf9f', [104, 148, 304, 442]);
        x.save(); x.beginPath(); b(x); x.clip();
        R(xx => xx.rect(104, 300, 152, 290), '#e0362c', '#a8201a', [104, 300, 152, 290]);
        R(xx => { xx.moveTo(256, 300); xx.arc(256, 300, 152, -Math.PI / 2, 0); xx.closePath(); }, '#f4c21b', '#c99410', [256, 148, 152, 152]);
        R(xx => { xx.moveTo(104, 300); xx.arc(256, 300, 152, Math.PI, -Math.PI / 2); xx.closePath(); }, '#1f4fb4', '#14327a', [104, 148, 152, 152]);
        R(circ(332, 470, 64), '#1f4fb4', '#14327a', [268, 406, 128, 128]);
        R(xx => { xx.moveTo(256, 590); xx.lineTo(408, 590); xx.lineTo(408, 470); xx.closePath(); }, '#161616', '#000000', [256, 470, 152, 120]);
        R(xx => { xx.moveTo(104, 590); xx.arc(104, 590, 120, -Math.PI / 2, 0); xx.closePath(); }, '#f4c21b', '#c99410', [104, 470, 120, 120]);
        x.fillStyle = '#161616'; x.fillRect(250, 148, 12, 442); x.fillRect(104, 294, 304, 12); x.restore();
        x.fillStyle = '#f2e8d5'; x.beginPath(); x.arc(332, 470, 22, 0, 7); x.fill(); drawCap(x, this.top, 34); } },
    // диско-куля: дзеркальні квадратики
    disco: { top: 205, body: circ(256, 395, 185), draw(x) { const b = this.body;
      riso(x, b, { base: '#c9cede', dark: '#6f7690', light: '#ffffff', box: [71, 210, 370, 370] });
      x.save(); x.beginPath(); b(x); x.clip(); const T = ['#f3f5ff', '#aab2cc', '#ffd1e6', '#c9f1ff', '#8a92ad', '#fff4c9', '#dcd2ff', '#6c738c'];
      for (let y = 214; y < 580; y += 28) { const dy = (y + 14 - 395) / 185, w = Math.sqrt(Math.max(0, 1 - dy * dy)) * 185, n = Math.max(3, Math.round(w * 2 / 28));
        for (let i = 0; i < n; i++) { const x0 = 256 - w + i * (2 * w / n); x.fillStyle = T[Math.floor(rnd() * T.length)]; x.globalAlpha = .55 + rnd() * .45; x.fillRect(x0 + 2, y + 2, 2 * w / n - 4, 24); } }
      x.globalAlpha = 1; x.restore();
      [[180, 300, 26], [320, 460, 18], [210, 500, 12]].forEach(([cx, cy, r]) => { x.beginPath(); starPath(cx, cy, r, r * .18, 4, -Math.PI / 2, .05)(x); x.fillStyle = '#fff'; x.fill(); });
      drawCap(x, this.top, 50); } },
    // грибочок: червоний капелюшок у білий горошок
    mushroom: { top: 236, body: x => { x.moveTo(86, 405); x.bezierCurveTo(86, 282, 170, 232, 256, 232); x.bezierCurveTo(342, 232, 426, 282, 426, 405); x.quadraticCurveTo(256, 442, 86, 405); x.closePath();
        x.moveTo(206, 412); x.lineTo(306, 412); x.quadraticCurveTo(324, 500, 312, 572); x.quadraticCurveTo(256, 592, 200, 572); x.quadraticCurveTo(188, 500, 206, 412); x.closePath(); },
      draw(x) { riso(x, xx => { xx.moveTo(206, 412); xx.lineTo(306, 412); xx.quadraticCurveTo(324, 500, 312, 572); xx.quadraticCurveTo(256, 592, 200, 572); xx.quadraticCurveTo(188, 500, 206, 412); xx.closePath(); }, { base: '#fbf1de', dark: '#d9c39a', light: '#ffffff', box: [188, 410, 136, 182] });
        const cap = xx => { xx.moveTo(86, 405); xx.bezierCurveTo(86, 282, 170, 232, 256, 232); xx.bezierCurveTo(342, 232, 426, 282, 426, 405); xx.quadraticCurveTo(256, 442, 86, 405); xx.closePath(); };
        riso(x, cap, { base: '#ea4238', dark: '#b01f1f', light: '#ff8f7a', box: [86, 232, 340, 210] });
        x.save(); x.beginPath(); cap(x); x.clip(); [[170, 330, 26], [256, 290, 22], [338, 335, 28], [130, 392, 15], [220, 372, 18], [300, 385, 16], [385, 392, 14]].forEach(([cx, cy, r]) => riso(x, circ(cx, cy, r), { base: '#fff7ee', dark: '#e6d6c0', light: '#ffffff', box: [cx - r, cy - r, 2 * r, 2 * r], n: .5 })); x.restore();
        drawCap(x, this.top, 40); } },
    // пряникова хатка з глазур'ю
    gingerhouse: { top: 212, body: x => { x.moveTo(256, 208); x.lineTo(442, 362); x.lineTo(402, 362); x.lineTo(402, 576); x.lineTo(110, 576); x.lineTo(110, 362); x.lineTo(70, 362); x.closePath(); },
      draw(x) { riso(x, this.body, { base: '#c97b3d', dark: '#8c4a1d', light: '#eaa868', box: [70, 208, 372, 368] });
        icing(x, xx => { xx.moveTo(96, 350); xx.lineTo(256, 222); xx.lineTo(416, 350); }, 12, [1, 0]);
        icing(x, xx => { for (let i = 0; i < 8; i++) { const px = 120 + i * 34; xx.moveTo(px, 376); xx.arc(px + 17, 376, 17, Math.PI, 0, true); } }, 7, [1, 0]);
        riso(x, xx => xx.roundRect(224, 470, 64, 106, [32, 32, 0, 0]), { base: '#ff8fb8', dark: '#d9578f', light: '#ffd6e6', box: [224, 470, 64, 106] });
        [[140, 420], [314, 420]].forEach(([wx, wy]) => { riso(x, xx => xx.rect(wx, wy, 58, 58), { base: '#ffd36b', dark: '#e0a12a', light: '#fff4c9', box: [wx, wy, 58, 58] }); x.fillStyle = '#fff7ee'; x.fillRect(wx + 26, wy, 6, 58); x.fillRect(wx, wy + 26, 58, 6); });
        dots(x, [[256, 300], [196, 334], [316, 334]], 13, ['#ff5d7a', '#3fb27f', '#ffc94a']); drawCap(x, this.top, 38); } },
    // народний півник: помаранчевий, з різнокольоровим хвостом
    rooster: { top: 356, body: x => { x.ellipse(276, 446, 132, 96, 0, 0, 7); x.moveTo(230, 330); x.arc(176, 330, 54, 0, 7);
        x.moveTo(150, 352); x.lineTo(212, 318); x.lineTo(268, 384); x.lineTo(192, 424); x.closePath();
        [[-1.35, 165], [-.95, 160], [-.55, 140]].forEach(([a, len]) => { const bx = 368, by = 420, ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len; x.moveTo(bx, by); x.quadraticCurveTo(bx + Math.cos(a - .45) * len * .85, by + Math.sin(a - .45) * len * .85, ex, ey); x.quadraticCurveTo(bx + Math.cos(a + .45) * len * .85, by + Math.sin(a + .45) * len * .85, bx, by); });
        [[158, 282, 19], [182, 272, 19], [206, 282, 17]].forEach(([cx, cy, r]) => { x.moveTo(cx + r, cy); x.arc(cx, cy, r, 0, 7); }); x.moveTo(124, 322); x.lineTo(92, 336); x.lineTo(126, 348); x.closePath(); },
      draw(x) { const plume = (a, len) => xx => { const bx = 368, by = 420, ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len; xx.moveTo(bx, by); xx.quadraticCurveTo(bx + Math.cos(a - .45) * len * .85, by + Math.sin(a - .45) * len * .85, ex, ey); xx.quadraticCurveTo(bx + Math.cos(a + .45) * len * .85, by + Math.sin(a + .45) * len * .85, bx, by); };
        [[-1.35, 165, '#ea4238', '#b01f1f'], [-.95, 160, '#2f9e6a', '#1d6b47'], [-.55, 140, '#4d72d8', '#2b4aa8']].forEach(([a, l, c, d]) => riso(x, plume(a, l), { base: c, dark: d, light: '#ffffff', box: [300, 240, 212, 200] }));
        [[158, 282, 19], [182, 272, 19], [206, 282, 17]].forEach(([cx, cy, r]) => riso(x, circ(cx, cy, r), { base: '#ea4238', dark: '#b01f1f', light: '#ff8f7a', box: [cx - r, cy - r, 2 * r, 2 * r] }));
        const bd = xx => { xx.ellipse(276, 446, 132, 96, 0, 0, 7); xx.moveTo(230, 330); xx.arc(176, 330, 54, 0, 7); xx.moveTo(150, 352); xx.lineTo(212, 318); xx.lineTo(268, 384); xx.lineTo(192, 424); xx.closePath(); };
        riso(x, bd, { base: '#f6a03a', dark: '#c4641a', light: '#ffd79a', box: [122, 276, 286, 266] });
        riso(x, xx => { xx.moveTo(230, 440); xx.quadraticCurveTo(310, 360, 380, 420); xx.quadraticCurveTo(320, 500, 230, 440); xx.closePath(); }, { ...GOLD, box: [230, 380, 150, 100] });
        x.fillStyle = '#ffc94a'; x.beginPath(); x.moveTo(124, 322); x.lineTo(92, 336); x.lineTo(126, 348); x.closePath(); x.fill();
        x.fillStyle = '#ea4238'; x.beginPath(); x.arc(148, 368, 12, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(166, 320, 11, 0, 7); x.fill(); x.fillStyle = '#1b2766'; x.beginPath(); x.arc(163, 321, 5.5, 0, 7); x.fill();
        dots(x, [[200, 480], [240, 500], [284, 506], [328, 496]], 9, ['#ea4238', '#fff2e2', '#2f9e6a', '#4d72d8']); drawCap(x, this.top, 36); } },
    // рибка: бірюзова з рожевою лускою
    fish: { top: 322, body: x => { x.moveTo(84, 405); x.bezierCurveTo(140, 296, 330, 290, 392, 405); x.bezierCurveTo(330, 516, 140, 512, 84, 405); x.closePath();
        x.moveTo(380, 405); x.lineTo(468, 326); x.quadraticCurveTo(444, 405, 468, 484); x.closePath(); x.moveTo(200, 330); x.quadraticCurveTo(250, 262, 316, 318); x.lineTo(200, 330); x.closePath(); },
      draw(x) { const b = this.body; riso(x, b, { base: '#4cc6dc', dark: '#1f8aa8', light: '#c9f6ff', box: [84, 262, 384, 250] });
        x.save(); x.beginPath(); b(x); x.clip(); x.strokeStyle = '#ff8fb8'; x.lineWidth = 6; for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const cx = 180 + i * 34 + (r % 2) * 17, cy = 352 + r * 32; x.beginPath(); x.arc(cx, cy, 16, .2 * Math.PI, .8 * Math.PI); x.stroke(); } x.restore();
        riso(x, xx => { xx.moveTo(380, 405); xx.lineTo(468, 326); xx.quadraticCurveTo(444, 405, 468, 484); xx.closePath(); }, { base: '#ff8fb8', dark: '#d9578f', light: '#ffd6e6', box: [380, 326, 88, 158] });
        x.fillStyle = '#fff'; x.beginPath(); x.arc(140, 392, 15, 0, 7); x.fill(); x.fillStyle = '#1b2766'; x.beginPath(); x.arc(136, 393, 7, 0, 7); x.fill();
        x.strokeStyle = '#1f8aa8'; x.lineWidth = 5; x.beginPath(); x.arc(176, 405, 40, -.9, .9); x.stroke(); drawCap(x, this.top, 34); } },
    // янголик: рожева сукня, золоті крила
    angel: { top: 226, body: x => { x.ellipse(176, 392, 74, 112, -.35, 0, 7); x.moveTo(410, 392); x.ellipse(336, 392, 74, 112, .35, 0, 7);
        x.moveTo(222, 300); x.lineTo(290, 300); x.quadraticCurveTo(330, 420, 372, 572); x.quadraticCurveTo(256, 602, 140, 572); x.quadraticCurveTo(182, 420, 222, 300); x.closePath(); x.moveTo(302, 262); x.arc(256, 262, 46, 0, 7); },
      draw(x) { [[176, -.35], [336, .35]].forEach(([cx, a]) => riso(x, xx => xx.ellipse(cx, 392, 74, 112, a, 0, 7), { base: '#fff1cf', dark: '#e3bf72', light: '#ffffff', box: [cx - 80, 280, 160, 225] }));
        riso(x, xx => { xx.moveTo(222, 300); xx.lineTo(290, 300); xx.quadraticCurveTo(330, 420, 372, 572); xx.quadraticCurveTo(256, 602, 140, 572); xx.quadraticCurveTo(182, 420, 222, 300); xx.closePath(); }, { base: '#f6a3c7', dark: '#d8447e', light: '#ffe3f0', box: [140, 300, 232, 300] });
        riso(x, circ(256, 262, 46), { base: '#f7d2b8', dark: '#d9a184', light: '#fff1e6', box: [210, 216, 92, 92] });
        riso(x, xx => { xx.arc(256, 252, 48, Math.PI * 1.05, Math.PI * 1.95); xx.quadraticCurveTo(256, 230, 210, 250); xx.closePath(); }, { ...GOLD, box: [206, 204, 100, 50] });
        x.fillStyle = '#1b2766'; [[240, 268], [272, 268]].forEach(([ex, ey]) => { x.beginPath(); x.arc(ex, ey, 4.5, 0, 7); x.fill(); }); x.fillStyle = '#ff8fb8'; [[230, 284], [282, 284]].forEach(([ex, ey]) => { x.beginPath(); x.arc(ex, ey, 7, 0, 7); x.fill(); });
        x.fillStyle = "#e9b949"; for (let i = 0; i < 8; i++) { x.beginPath(); starPath(162 + i * 27, 560 + Math.sin(i * .9) * 4, 9, 3, 4, -Math.PI / 2, .05)(x); x.fill(); } drawCap(x, this.top, 30); } },
    // сніжинка: крижана, з гілочками
    snowflake: { top: 186, body: x => { for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), R = (px, py, w, h, rot) => { const ca = Math.cos(rot), sa = Math.sin(rot), pts = [[0, -w / 2], [h, -w / 2], [h, w / 2], [0, w / 2]].map(([u, v]) => [px + u * ca - v * sa, py + u * sa + v * ca]); x.moveTo(...pts[0]); pts.slice(1).forEach(p => x.lineTo(...p)); x.closePath(); };
          R(256, 400, 34, 214, a); [.5, .74].forEach((f, k) => { const px = 256 + c * 214 * f, py = 400 + s * 214 * f, L = k ? 52 : 74; R(px, py, 22, L, a - .8); R(px, py, 22, L, a + .8); }); } x.moveTo(306, 400); x.arc(256, 400, 50, 0, 7); },
      draw(x) { riso(x, this.body, { base: '#dcefff', dark: '#8fb2e8', light: '#ffffff', box: [30, 180, 452, 440] });
        riso(x, circ(256, 400, 32), { base: '#b9a6f6', dark: '#7c66d8', light: '#e4dcff', box: [224, 368, 64, 64] }); drawCap(x, this.top, 30); } },
    // народний коник: блакитний, з червоними зірочками і гривою-кружечками
    horse: { top: 336, body: x => { x.moveTo(150, 300); x.lineTo(166, 248); x.lineTo(192, 292); x.quadraticCurveTo(232, 322, 262, 348); x.lineTo(380, 348); x.quadraticCurveTo(434, 362, 432, 420);
        x.lineTo(426, 578); x.lineTo(356, 578); x.lineTo(356, 478); x.quadraticCurveTo(296, 404, 236, 478); x.lineTo(236, 578); x.lineTo(164, 578); x.lineTo(170, 432);
        x.quadraticCurveTo(160, 392, 132, 388); x.quadraticCurveTo(84, 388, 80, 354); x.quadraticCurveTo(84, 316, 150, 300); x.closePath(); },
      draw(x) { const b = this.body, B = { base: '#86adff', dark: '#4d72d8', light: '#d6e4ff' };
        [[182, 268, 22], [206, 290, 22], [230, 310, 21], [254, 330, 20], [440, 384, 19], [452, 414, 18], [448, 446, 17]].forEach(([cx, cy, r]) => riso(x, circ(cx, cy, r), { ...B, box: [cx - r, cy - r, 2 * r, 2 * r] }));
        riso(x, b, { ...B, box: [78, 246, 360, 334] });
        x.save(); x.beginPath(); b(x); x.clip(); [[300, 390, 34, 0], [220, 360, 26, .4], [395, 430, 30, .2], [190, 470, 28, .7], [400, 530, 26, .1], [205, 555, 24, .5], [330, 360, 18, .9], [120, 340, 14, .3]].forEach(([cx, cy, r, a]) => riso(x, starPath(cx, cy, r, r * .42, 6, a), { base: '#ea4238', dark: '#b51f1c', light: '#ff8a76', box: [cx - r, cy - r, 2 * r, 2 * r], n: .6 })); x.restore();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(122, 334, 11, 0, 7); x.fill(); x.fillStyle = '#1b2766'; x.beginPath(); x.arc(122, 334, 5.5, 0, 7); x.fill();
        drawCap(x, this.top, 36); } },
    // пташка-свистулька: смарагдова, з золотим крилом і рожевими цятками
    bird: { top: 322, body: x => { x.ellipse(272, 430, 152, 100, -.08, 0, 7); x.moveTo(212, 352); x.arc(152, 352, 60, 0, 7); x.moveTo(98, 336); x.lineTo(56, 356); x.lineTo(98, 372); x.closePath();
        [[-.9, 96], [-.45, 108], [0, 96]].forEach(([a, len]) => { const bx = 404, by = 400, ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len; x.moveTo(bx, by); x.quadraticCurveTo(bx + Math.cos(a - .5) * len * .8, by + Math.sin(a - .5) * len * .8, ex, ey); x.quadraticCurveTo(bx + Math.cos(a + .5) * len * .8, by + Math.sin(a + .5) * len * .8, bx, by); }); },
      draw(x) { const b = this.body;
        riso(x, b, { base: '#33b07c', dark: '#1d7651', light: '#a6f0c8', box: [54, 290, 460, 245] });
        riso(x, xx => { xx.moveTo(220, 420); xx.quadraticCurveTo(300, 330, 392, 380); xx.quadraticCurveTo(330, 470, 220, 420); xx.closePath(); }, { ...GOLD, box: [220, 340, 172, 110] });
        x.save(); x.beginPath(); b(x); x.clip(); x.fillStyle = '#ff8fb8'; for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(170 + i * 34, 488 + Math.sin(i) * 6, 9, 0, 7); x.fill(); } x.fillStyle = '#fff2e2'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(187 + i * 34, 512, 5, 0, 7); x.fill(); } x.restore();
        x.fillStyle = '#ffc94a'; x.beginPath(); x.moveTo(98, 336); x.lineTo(56, 356); x.lineTo(98, 372); x.closePath(); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(140, 340, 12, 0, 7); x.fill(); x.fillStyle = '#1b2766'; x.beginPath(); x.arc(137, 341, 6, 0, 7); x.fill();
        x.fillStyle = '#ff8fb8'; x.beginPath(); x.arc(150, 378, 10, 0, 7); x.fill();
        drawCap(x, this.top, 36); } },
    ball: { top: 200, body: circ(256, 395, 185), draw(x) { const b = this.body;
      riso(x, b, { base: '#f6a3c7', dark: '#d8447e', light: '#ffe3f0', box: [71, 210, 370, 370] });
      x.save(); x.beginPath(); b(x); x.clip(); for (let k = -4; k < 5; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, px = 40 + t * 440, py = 395 + k * 62 + (t - .5) * 160 + Math.sin(t * 7) * 18; i ? x.lineTo(px, py) : x.moveTo(px, py); } for (let i = 40; i >= 0; i--) { const t = i / 40, px = 40 + t * 440, py = 395 + k * 62 + 26 + (t - .5) * 160 + Math.sin(t * 7) * 18; x.lineTo(px, py); } x.closePath(); x.save(); x.clip(); riso(x, b, { base: '#ec4b3f', dark: '#a8202c', light: '#ff9a7c', box: [71, 210, 370, 370] }); x.restore(); } x.restore();
      drawCap(x, this.top); } },
    walnut: { top: 190, body: ell(256, 395, 165, 200), draw(x) { const b = this.body;
      riso(x, b, { ...GOLD, box: [91, 195, 330, 400] });
      x.save(); x.beginPath(); b(x); x.clip(); x.lineCap = 'round'; x.strokeStyle = 'rgba(150,96,22,.75)'; x.lineWidth = 6;
      for (let i = 0; i < 16; i++) { const sx = 110 + rnd() * 290, sy = 220 + rnd() * 340; x.beginPath(); x.moveTo(sx, sy); x.bezierCurveTo(sx + 30 * (rnd() - .5), sy + 20, sx + 40 * (rnd() - .5), sy + 40, sx + 60 * (rnd() - .5), sy + 50 + rnd() * 30); x.stroke(); }
      x.lineWidth = 10; x.strokeStyle = '#a87018'; x.beginPath(); for (let i = 0; i <= 30; i++) { const y = 195 + i * 400 / 30; x.lineTo(256 + Math.sin(i * 1.7) * 6, y); } x.stroke(); x.restore();
      drawCap(x, this.top + 4, 52); } },
    gingerstar: { top: 150, body: starPath(256, 390, 230, 125, 6), draw(x) { const b = this.body;
      riso(x, b, { base: '#c97b3d', dark: '#8c4a1d', light: '#eaa868', box: [26, 160, 460, 440] });
      icing(x, starPath(256, 390, 192, 104, 6)); dots(x, [[256, 330], [210, 410], [302, 410], [256, 470]], 13, ['#ff5d7a', '#3fb27f', '#fff2e2', '#ffc94a']);
      drawCap(x, this.top + 12, 46); } },
    icicle: { top: 150, body: x => { x.moveTo(176, 150); x.lineTo(336, 150); x.bezierCurveTo(330, 330, 290, 470, 258, 625); x.bezierCurveTo(222, 470, 182, 330, 176, 150); x.closePath(); }, glass: 1, draw(x) { const b = this.body;
      riso(x, b, { base: '#bfe4fb', dark: '#6ea9dc', light: '#ffffff', box: [176, 150, 160, 475], ang: -3 });
      x.save(); x.beginPath(); b(x); x.clip(); riso(x, xx => { xx.moveTo(256, 150); xx.lineTo(340, 150); xx.lineTo(258, 625); xx.closePath(); }, { base: '#9fcdf0', dark: '#5d95cc', light: '#e4f5ff', box: [176, 150, 160, 475] }); x.restore();
      drawCap(x, this.top, 150); } },
    mandarin: { top: 205, body: ell(256, 400, 185, 168), draw(x) { const b = this.body;
      riso(x, b, { base: '#ff8b2c', dark: '#d4501b', light: '#ffc47e', box: [71, 232, 370, 336] });
      x.save(); x.beginPath(); b(x); x.clip(); x.fillStyle = 'rgba(190,70,10,.35)'; for (let i = 0; i < 160; i++) { x.beginPath(); x.arc(80 + rnd() * 352, 240 + rnd() * 320, 2 + rnd() * 3, 0, 7); x.fill(); } x.restore();
      const leaf = (a, l) => xx => { xx.save(); xx.translate(256, 238); xx.rotate(a); xx.moveTo(0, 0); xx.quadraticCurveTo(l * .4, -l * .45, l, 0); xx.quadraticCurveTo(l * .4, l * .45, 0, 0); xx.restore(); };
      riso(x, leaf(-.45, 120), { base: '#3f9a52', dark: '#1f6331', light: '#8fd18a', box: [250, 160, 130, 90] }); riso(x, leaf(Math.PI + .5, 95), { base: '#2f8446', dark: '#1a5329', light: '#7cc47b', box: [150, 170, 110, 80] });
      x.fillStyle = '#6b4a22'; x.fillRect(250, 205, 12, 34); drawCap(x, 206, 40); } },
    snowglobe: { top: 175, body: circ(256, 350, 170), glass: 1, draw(x) { const b = this.body;
      riso(x, b, { base: '#cfe9f7', dark: '#86bde0', light: '#ffffff', box: [86, 180, 340, 340] });
      x.save(); x.beginPath(); b(x); x.clip();
      riso(x, xx => { xx.moveTo(256, 300); xx.lineTo(320, 430); xx.lineTo(192, 430); xx.closePath(); }, { base: '#2f8a5a', dark: '#1b5a39', light: '#6cc58f', box: [192, 300, 128, 130] });
      x.fillStyle = '#7a4b2a'; x.fillRect(248, 430, 16, 22); riso(x, ell(256, 470, 150, 34), { base: '#ffffff', dark: '#cfe4f2', box: [106, 436, 300, 68] });
      x.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(100 + rnd() * 312, 190 + rnd() * 260, 2 + rnd() * 3, 0, 7); x.fill(); } x.restore();
      this.base(x); drawCap(x, this.top, 54); },
      base(x) { riso(x, xx => { xx.moveTo(150, 495); xx.lineTo(362, 495); xx.lineTo(392, 585); xx.quadraticCurveTo(256, 605, 120, 585); xx.closePath(); }, { base: '#e2453f', dark: '#a52430', light: '#ff8f7a', box: [120, 495, 272, 110] });
        x.fillStyle = '#f2c14e'; x.fillRect(146, 520, 220, 12); dots(x, [[200, 560], [256, 565], [312, 560]], 7, ['#fff2d8']); } },
    pinecone: { top: 180, body: x => { x.moveTo(256, 185); x.bezierCurveTo(400, 200, 420, 420, 256, 620); x.bezierCurveTo(92, 420, 112, 200, 256, 185); x.closePath(); }, draw(x) { const b = this.body;
      riso(x, b, { base: '#7a4628', dark: '#4a2614', light: '#a8683c', box: [100, 185, 312, 435] });
      x.save(); x.beginPath(); b(x); x.clip();
      for (let r = 0; r < 9; r++) { const y = 225 + r * 44, w = Math.sin(Math.PI * (y - 170) / 470) * 165, n = 4 + (r % 2);
        for (let i = 0; i < n; i++) { const cx = 256 - w + (i + .5 + (r % 2) * .5) * (2 * w / n) - (r % 2) * w / n;
          riso(x, xx => { xx.moveTo(cx - 34, y); xx.quadraticCurveTo(cx, y + 64, cx + 34, y); xx.quadraticCurveTo(cx, y + 14, cx - 34, y); }, { base: '#9b5d33', dark: '#5c3119', light: '#c98a52', box: [cx - 34, y, 68, 50] });
          x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(cx - 4, y + 5, 14, 4, -.1, 0, 7); x.fill(); } }
      x.restore(); drawCap(x, this.top + 6, 40); } },
    egg: { top: 175, seam: 345, body: x => { x.moveTo(256, 178); x.bezierCurveTo(375, 178, 420, 420, 400, 500); x.bezierCurveTo(380, 600, 132, 600, 112, 500); x.bezierCurveTo(92, 420, 137, 178, 256, 178); x.closePath(); }, draw(x) { const b = this.body;
      riso(x, b, { base: '#4f63d6', dark: '#2a338f', light: '#9fb2ff', box: [92, 178, 328, 420] });
      x.save(); x.beginPath(); b(x); x.clip();
      riso(x, xx => xx.rect(60, 335, 400, 22), GOLD && { ...GOLD, box: [60, 335, 400, 22] }); riso(x, xx => xx.rect(60, 470, 400, 14), { ...GOLD, box: [60, 470, 400, 14] });
      for (let i = 0; i < 7; i++) starPath(130 + i * 42, 410, 12, 5, 4, 0, .1)(x); x.fillStyle = '#ffe7a3'; x.fill();
      x.beginPath(); for (let i = 0; i < 6; i++) { x.moveTo(150 + i * 42 + 8, 270); x.arc(150 + i * 42, 270, 8, 0, 7); } x.fillStyle = '#ffd1e3'; x.fill(); x.restore();
      dots(x, [[256, 346]], 14, ['#ff4d7d']); drawCap(x, this.top + 4, 44); } },
    iceheart: { top: 292, body: heartPath(256, 410, 165), glass: 1, draw(x) { const b = this.body;
      riso(x, b, { base: '#ffcfe1', dark: '#f08ab4', light: '#ffffff', box: [50, 220, 412, 380] });
      x.save(); x.beginPath(); b(x); x.clip(); riso(x, xx => { xx.moveTo(256, 290); xx.lineTo(470, 300); xx.lineTo(256, 600); xx.closePath(); }, { base: '#ffb5d1', dark: '#e46a9d', light: '#ffe6f0', box: [256, 290, 214, 310] }); x.restore();
      drawCap(x, this.top, 40); } },
    chocolate: { top: 210, body: circ(256, 395, 180), draw(x) { const b = this.body;
      riso(x, b, { base: '#6a3a22', dark: '#371a0d', light: '#9a6040', box: [76, 215, 360, 360] });
      x.save(); x.beginPath(); b(x); x.clip(); x.lineCap = 'round'; x.lineJoin = 'round';
      for (let k = 0; k < 4; k++) { x.strokeStyle = k % 2 ? '#f3dcc0' : '#d49a62'; x.lineWidth = 9; x.beginPath(); for (let i = 0; i <= 22; i++) x.lineTo(60 + i * 18, 300 + k * 52 + (i % 2 ? 20 : -20)); x.stroke(); }
      for (let i = 0; i < 70; i++) { x.fillStyle = ['#ffd45e', '#ff8fb1', '#fff4e0'][i % 3]; x.save(); x.translate(90 + rnd() * 330, 230 + rnd() * 330); x.rotate(rnd() * 3); x.fillRect(-6, -2, 12, 4); x.restore(); }
      x.restore(); drawCap(x, this.top, 52); } },
    paperstar: { top: 150, body: starPath(256, 395, 240, 120, 8, -Math.PI / 2, .02), draw(x) {
      riso(x, this.body, { base: '#f6a9c8', dark: '#d9578f', light: '#ffe1ee', box: [16, 155, 480, 460] });
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 8, b2 = a + Math.PI / 8; riso(x, xx => { xx.moveTo(256, 395); xx.lineTo(256 + Math.cos(a) * 240, 395 + Math.sin(a) * 240); xx.lineTo(256 + Math.cos(b2) * 120, 395 + Math.sin(b2) * 120); xx.closePath(); }, { base: '#e77aa8', dark: '#b8386f', light: '#ffc6dc', box: [16, 155, 480, 460] }); }
      drawCap(x, this.top + 10, 40); } },
    bell: { top: 175, body: x => { x.moveTo(206, 180); x.lineTo(306, 180); x.bezierCurveTo(360, 190, 350, 380, 372, 462); x.quadraticCurveTo(386, 506, 420, 522); x.bezierCurveTo(450, 534, 448, 568, 414, 568); x.lineTo(98, 568); x.bezierCurveTo(64, 568, 62, 534, 92, 522); x.quadraticCurveTo(126, 506, 140, 462); x.bezierCurveTo(162, 380, 152, 190, 206, 180); x.closePath(); }, glass: 1, draw(x) {
      riso(x, this.body, { base: '#cbbcff', dark: '#8a76e0', light: '#ffffff', box: [72, 180, 368, 380] });
      riso(x, xx => xx.roundRect(88, 530, 336, 30, 15), { base: '#b6a3fb', dark: '#7a64d6', light: '#e6ddff', box: [88, 530, 336, 30] }); this.base(x); drawCap(x, this.top + 6, 70); },
      base(x) { riso(x, circ(256, 594, 28), { ...GOLD, box: [228, 566, 56, 56] }); } },
    gingerheart: { top: 290, body: heartPath(256, 410, 168), draw(x) {
      riso(x, this.body, { base: '#c97b3d', dark: '#8c4a1d', light: '#eaa868', box: [46, 215, 420, 390] });
      icing(x, heartPath(256, 410, 135)); dots(x, [[200, 360], [312, 360], [256, 460]], 13, ['#ff5d7a', '#fff2e2', '#3fb27f']); drawCap(x, this.top, 40); } },
    crystalstar: { top: 120, body: starPath(256, 375, 250, 58, 4, -Math.PI / 2, .02), glass: 1, draw(x) {
      const b = this.body; riso(x, b, { base: '#f8e7c6', dark: '#d9b98a', light: '#ffffff', box: [6, 125, 500, 500] });
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2, b2 = a + Math.PI / 4; riso(x, xx => { xx.moveTo(256, 375); xx.lineTo(256 + Math.cos(a) * 250, 375 + Math.sin(a) * 250); xx.lineTo(256 + Math.cos(b2) * 58, 375 + Math.sin(b2) * 58); xx.closePath(); }, { base: '#b8a6f6', dark: '#7c66d8', light: '#e4dcff', box: [6, 125, 500, 500] }); }
      drawCap(x, this.top + 6, 34); } },
  };
  // прозорий вигляд скла: ледь тонований силует, обідок, блик
  function drawClear(x, D) {
    x.save(); x.beginPath(); D.body(x); x.fillStyle = 'rgba(220,235,255,.12)'; x.fill(); x.clip();
    x.lineWidth = 14; x.strokeStyle = 'rgba(255,255,255,.55)'; x.beginPath(); D.body(x); x.stroke();
    const g = x.createRadialGradient(190, 300, 10, 190, 300, 160); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, OW, OH);
    x.restore(); x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.8)'; x.beginPath(); D.body(x); x.stroke();
    if (D.base) D.base(x); drawCap(x, D.top, 50);
  }
  const ornCache = {};
  function ornCanvases(kind) {
    if (ornCache[kind]) return ornCache[kind];
    const D = ORN_DRAW[kind] || ORN_DRAW.ball, sd = seed; seed = 1 + KIND_LIST.indexOf(kind) * 977;
    const full = cv(OW, OH); D.draw(full.getContext('2d'));
    // м'яка тінь-обвідка, щоб іграшка «трималась» на фоні
    let clear = null; if ((ORN_KINDS[kind] || {}).glass) { clear = cv(OW, OH); drawClear(clear.getContext('2d'), D); }
    seed = sd;
    const C = { D, full, clear, tFull: tex(full, true), tClear: clear && tex(clear, true) };
    return ornCache[kind] = C;
  }
  // розрізаємо іграшку по зубчастій лінії на дві половини
  function splitCanvases(kind) {
    const C = ornCanvases(kind); if (C.halves) return C.halves;
    const lid = (ORN_KINDS[kind] || {}).split === 'lid', pts = [];
    if (lid) { const y0 = C.D.seam || 360; for (let i = 0; i <= 16; i++) pts.push([i * OW / 16, y0 + (i % 2 ? 14 : -14)]); }
    else for (let i = 0; i <= 20; i++) pts.push([256 + (i % 2 ? 16 : -16) + (rnd() - .5) * 10, i * OH / 20]);
    const half = side => { const c = cv(OW, OH), x = c.getContext('2d'); x.beginPath();
      if (lid) { x.moveTo(0, side ? OH : 0); pts.forEach(p => x.lineTo(...p)); x.lineTo(OW, side ? OH : 0); }
      else { x.moveTo(side ? OW : 0, 0); pts.forEach(p => x.lineTo(...p)); x.lineTo(side ? OW : 0, OH); }
      x.closePath(); x.clip(); x.drawImage(C.full, 0, 0);
      x.lineWidth = 6; x.strokeStyle = 'rgba(255,245,225,.9)'; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke();
      x.globalCompositeOperation = 'destination-in'; x.drawImage(C.full, 0, 0); return tex(c, true); };
    return C.halves = [half(0), half(1)];
  }
  const planeGeo = new THREE.PlaneGeometry(OWU, OHU);
  const flatMat = (map, ro) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  // тріщини на окремому полотні, обрізані по силуету іграшки
  // тріщини на окремому полотні, обрізані по силуету іграшки. 3D: удвічі детальніше + карта «гранок» (нахил уламків)
  const CS = GLOSS ? 2 : 1, fcrackC = cv(OW * CS, OH * CS), fcrackX = fcrackC.getContext('2d'), fcrackT = tex(fcrackC, true), fcrackLines = cv(OW * CS, OH * CS);
  fcrackX.setTransform(CS, 0, 0, CS, 0, 0); fcrackLines.getContext('2d').setTransform(CS, 0, 0, CS, 0, 0);
  const facetC = cv(OW / 2, OH / 2), facetX = facetC.getContext('2d'), facetT = tex(facetC, false); facetX.setTransform(.5, 0, 0, .5, 0, 0);
  if (GLOSS) { fcrackT.colorSpace = THREE.NoColorSpace; fcrackT.channel = 1; facetT.channel = 1; fcrackT.anisotropy = 16; }
  const facetReset = () => { facetX.fillStyle = 'rgb(128,128,0)'; facetX.fillRect(0, 0, OW, OH); facetT.needsUpdate = true; }; facetReset();
  function flatCrack(kind, power) {
    const C = ornCanvases(kind), K = ORN_KINDS[kind], x = fcrackLines.getContext('2d');
    const cx = 256 + (rnd() - .5) * 160, cy = 380 + (rnd() - .5) * 160; x.lineCap = 'round'; x.lineJoin = 'round';
    const branch = (px, py, a, len, w, depth) => { x.beginPath(); x.moveTo(px, py); let qx = px, qy = py; const st = 5 + Math.floor(rnd() * 4);
      for (let i = 0; i < st; i++) { a += (rnd() - .5) * .8; qx += Math.cos(a) * len / st; qy += Math.sin(a) * len / st; x.lineTo(qx, qy); }
      if (K.glass || GLOSS) { x.shadowColor = 'rgba(255,255,255,.9)'; x.shadowBlur = GLOSS ? 2 : 10; x.strokeStyle = 'rgba(255,255,255,.95)'; } else { x.shadowBlur = 0; x.strokeStyle = K.crack; }
      x.lineWidth = GLOSS ? w * .5 : w; x.stroke();
      if (depth > 0) for (let k = 0; k < 2; k++) if (rnd() < .7) branch(px + (qx - px) * (.3 + rnd() * .5), py + (qy - py) * (.3 + rnd() * .5), a + (rnd() - .5) * 1.8, len * .55, w * .6, depth - 1); };
    if (GLOSS) glossCrack(x, cx, cy, power); else { const n = 4 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) branch(cx, cy, i / n * 6.28 + rnd() * .5, 70 + 140 * power * rnd() + 50, 5, 2); }
    fcrackX.clearRect(0, 0, OW, OH);
    if (GLOSS) { fcrackX.fillStyle = '#000'; fcrackX.fillRect(0, 0, OW, OH); fcrackX.globalCompositeOperation = 'lighter'; }   // непрозора основа: інакше рельєф у B «розпреміюється» до 255
    else fcrackX.globalCompositeOperation = 'source-over';
    fcrackX.drawImage(fcrackLines, 0, 0, OW, OH);
    fcrackX.globalCompositeOperation = 'destination-in'; fcrackX.save(); fcrackX.beginPath(); C.D.body(fcrackX); fcrackX.fillStyle = '#000'; fcrackX.fill(); fcrackX.restore();
    fcrackX.globalCompositeOperation = 'source-over'; fcrackT.needsUpdate = true;
  }
  // 3D: тріщини як у справжньому кольоровому склі.
  // R — тонкий блиск на зламі, G — темна серцевина тріщини, B — «рельєф» (м'який гребінь), з якого шейдер рахує нормаль і заломлення.
  // Окремо facetC: кожен клин між променями трохи нахилений, тож уламки по-різному ловлять світло.
  function glossCrack(x, cx, cy, power) {
    x.shadowBlur = 0; x.globalCompositeOperation = 'lighter'; const segs = [], rays = [];
    const line = (px, py, a, len, depth, w0) => { const pts = [[px, py]]; let qx = px, qy = py, st = 6 + Math.floor(rnd() * 6);
      for (let i = 0; i < st; i++) { a += (rnd() - .5) * (rnd() < .2 ? .7 : .22); const l = len / st * (.5 + rnd()); qx += Math.cos(a) * l; qy += Math.sin(a) * l; pts.push([qx, qy]); }
      segs.push({ pts, w0, w1: w0 * (.15 + rnd() * .2) }); if (depth === 2) rays.push(pts);
      if (depth > 0) { const nb = depth === 2 ? (rnd() < .7 ? 1 : 0) + (rnd() < .25 ? 1 : 0) : (rnd() < .3 ? 1 : 0);
        for (let k = 0; k < nb; k++) { const j = 2 + Math.floor(rnd() * (pts.length - 2)), t = pts[j]; line(t[0], t[1], a + (rnd() < .5 ? -1 : 1) * (.45 + rnd() * .8), len * (.25 + rnd() * .35), depth - 1, w0 * (.55 + rnd() * .2)); } } };
    const n = 5 + Math.floor(rnd() * 3), L0 = 80 + 150 * power;
    for (let i = 0; i < n; i++) line(cx, cy, i / n * 6.28 + (rnd() - .5) * .5, L0 * (.4 + rnd() * .8), 2, 2.4 + rnd() * .8);
    // павутинка біля удару: ламані дуги, ближче до центру частіші
    for (let r = 7 + rnd() * 5, ring = 0; r < L0 * .45 && ring < 4; r *= 1.55 + rnd() * .35, ring++) { const a0 = rnd() * 6.28, m = n + 2;
      for (let i = 0; i < m; i++) if (rnd() < .75 - ring * .12) { const a1 = a0 + i / m * 6.28, a2 = a1 + 6.28 / m * (.6 + rnd() * .4), pts = [];
        for (let k = 0; k <= 3; k++) { const aa = a1 + (a2 - a1) * k / 3, rr = r * (1 + (rnd() - .5) * .18); pts.push([cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr]); }
        segs.push({ pts, w0: 1.4 - ring * .2, w1: .7 }); } }
    // дрібне кришиво в самій точці удару
    for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, r0 = rnd() * 6, l = 3 + rnd() * 7; segs.push({ pts: [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a + .3) * (r0 + l), cy + Math.sin(a + .3) * (r0 + l)]], w0: .9, w1: .4 }); }
    // сегменти з товщиною, що сходить нанівець до кінця
    const stroke = (col, k, dx, dy, alpha) => { x.strokeStyle = col; segs.forEach(({ pts, w0, w1 }) => { const N = pts.length - 1; for (let i = 0; i < N; i++) { const t = i / N;
      x.globalAlpha = alpha; x.lineWidth = Math.max(.35, (w0 + (w1 - w0) * t) * k); x.beginPath(); x.moveTo(pts[i][0] + dx, pts[i][1] + dy); x.lineTo(pts[i + 1][0] + dx, pts[i + 1][1] + dy); x.stroke(); } }); x.globalAlpha = 1; };
    stroke('rgb(0,0,255)', 7, 0, 0, .14); stroke('rgb(0,0,255)', 3.6, 0, 0, .22); stroke('rgb(0,0,255)', 1.6, 0, 0, .35);   // м'який гребінь рельєфу
    stroke('rgb(0,255,0)', 1.15, 0, 0, .95);                       // темна волосина
    stroke('rgb(255,0,0)', .55, .7, -.7, 1);                 // блиск на зламі з одного боку
                       // слабший відблиск з другого
    // відколоті лусочки біля удару: темна пляма з яскравим краєм
    for (let i = 0; i < 3 + Math.floor(rnd() * 3); i++) { const a = rnd() * 6.28, r0 = 4 + rnd() * 14, fx = cx + Math.cos(a) * r0, fy = cy + Math.sin(a) * r0, sz = 2 + rnd() * 4, k = 4 + Math.floor(rnd() * 3);
      x.beginPath(); for (let j = 0; j < k; j++) { const b = j / k * 6.28, rr = sz * (.5 + rnd() * .6); j ? x.lineTo(fx + Math.cos(b) * rr, fy + Math.sin(b) * rr) : x.moveTo(fx + Math.cos(b) * rr, fy + Math.sin(b) * rr); } x.closePath();
      x.fillStyle = 'rgba(0,150,200,.9)'; x.fill(); x.strokeStyle = 'rgba(255,0,0,.8)'; x.lineWidth = .4; x.stroke(); }
    x.fillStyle = 'rgba(0,255,255,.9)'; x.beginPath(); x.arc(cx, cy, 2.2, 0, 7); x.fill(); x.fillStyle = 'rgba(255,0,0,1)'; x.beginPath(); x.arc(cx + .6, cy - .6, 1, 0, 7); x.fill();
    x.globalCompositeOperation = 'source-over';
    // клини між променями: кожен зі своїм нахилом, що згасає від центру удару
    const ord = rays.map(p => [Math.atan2(p[1][1] - cy, p[1][0] - cx), p]).sort((a, b) => a[0] - b[0]);
    ord.forEach(([a, p], i) => { const q = ord[(i + 1) % ord.length][1], ta = rnd() * 6.28, tm = .35 + rnd() * .5, R = L0 * 1.1;
      const g = facetX.createRadialGradient(cx, cy, 0, cx, cy, R), col = `${Math.round(128 + Math.cos(ta) * tm * 120)},${Math.round(128 + Math.sin(ta) * tm * 120)},0`;
      g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(.6, `rgba(${col},.75)`); g.addColorStop(1, `rgba(${col},0)`);
      facetX.beginPath(); facetX.moveTo(cx, cy); p.forEach(pt => facetX.lineTo(...pt)); [...q].reverse().forEach(pt => facetX.lineTo(...pt)); facetX.closePath(); facetX.fillStyle = g; facetX.fill(); });
    facetT.needsUpdate = true;
  }

  function clearFlatCracks() { fcrackLines.getContext('2d').clearRect(0, 0, OW, OH); fcrackX.clearRect(0, 0, OW, OH); fcrackT.needsUpdate = true; facetReset(); }

  // іграшка: група-шарнір на гачку; площина звисає донизу
  function makeFlat(kind, hi) {
    if (GLOSS) return makeGloss(kind, hi);
    const C = ornCanvases(kind), K = ORN_KINDS[kind] || ORN_KINDS.disco, g = new THREE.Group(), body = new THREE.Group();
    const hookY = OHU / 2 - (C.D.top - 48) / OH * OHU; body.position.y = -hookY; g.add(body);   // точка гачка в (0,0)
    const frost = new THREE.Mesh(planeGeo, flatMat(C.tFull)); frost.renderOrder = 4; body.add(frost);
    const U = { kind, K, C, body, frost, shell: frost, clear: 0, gift: true, hookY };
    if (hi) {
      if (C.tClear) { U.clearM = new THREE.Mesh(planeGeo, flatMat(C.tClear)); U.clearM.material.opacity = 0; U.clearM.position.z = -.01; U.clearM.renderOrder = 3; body.add(U.clearM); }
      U.crackM = new THREE.Mesh(planeGeo, flatMat(fcrackT)); U.crackM.position.z = .01; U.crackM.renderOrder = 5; body.add(U.crackM);
      const mm = new THREE.Mesh(new THREE.PlaneGeometry(1, CH / CW), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      mm.renderOrder = 1; mm.position.set(0, (OH / 2 - 390) / OH * OHU, -.03); mm.scale.setScalar(K.mini); body.add(mm); U.mini = mm;
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,240,220,.9)'], [.4, 'rgba(255,200,210,.35)'], [1, 'rgba(255,180,200,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
      gl.position.copy(mm.position); gl.position.z = -.05; gl.scale.setScalar(4); gl.renderOrder = 0; body.add(gl); U.glow = gl;
      if (K.split || GARLAND) { U.halves = splitCanvases(kind).map((t, i) => { const m = new THREE.Mesh(planeGeo, flatMat(t)); m.visible = false; m.renderOrder = 4; body.add(m); return m; }); }
    }
    const string = new THREE.Mesh(new THREE.PlaneGeometry(.03, 14), new THREE.MeshBasicMaterial({ color: 0xe9cf8a, transparent: true, opacity: .7, toneMapped: false }));
    string.position.y = 7; g.add(string); U.string = string;
    g.userData = U; return g;
  }
  // ================= 3D-версія (window.ADVENT_GLOSS): «надуті» іграшки з блиском, глітером і уламками =================
  const GLOSS_MAT = { // металевість, шорсткість, перламутр, глітер
    disco: [1, .06, .25, 1], bauhaus: [.05, .3, .15, .4], mushroom: [.05, .32, .2, .5], gingerhouse: [0, .6, 0, 1], rooster: [.3, .26, .4, .7], fish: [.4, .14, .9, .6], angel: [.2, .2, .8, .8], snowflake: [.2, .05, 1, .9], ball: [.15, .1, .9, .5], horse: [.1, .25, .45, .6], bird: [.45, .22, .6, .7], walnut: [.95, .26, .1, .7], gingerstar: [0, .6, 0, 1], icicle: [.1, .05, 1, .5], mandarin: [.05, .4, .25, .35], snowglobe: [.05, .04, .8, .35], pinecone: [.75, .28, .3, .9],
    egg: [.3, .18, .85, .6], iceheart: [.1, .06, 1, .7], chocolate: [.85, .22, .35, .6], paperstar: [.25, .45, .6, 1], bell: [.95, .18, .25, .6], gingerheart: [0, .6, 0, 1], crystalstar: [.2, .05, 1, .8] };
  const glossGeoCache = {}, shardCache = {};
  function inflateGeo(kind) {
    if (glossGeoCache[kind]) return glossGeoCache[kind];
    const C = ornCanvases(kind), MW = 84, MH = 105, mc = cv(MW, MH), mx = mc.getContext('2d'); mx.drawImage(C.full, 0, 0, MW, MH);
    const a = mx.getImageData(0, 0, MW, MH).data, ins = new Uint8Array(MW * MH), D = new Float32Array(MW * MH);
    for (let i = 0; i < MW * MH; i++) { ins[i] = a[i * 4 + 3] > 90 ? 1 : 0; D[i] = ins[i] ? 1e9 : 0; }
    const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 0 : D[y * MW + x];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; if (!ins[i]) continue; D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
    for (let y = MH - 1; y >= 0; y--) for (let x = MW - 1; x >= 0; x--) { const i = y * MW + x; if (!ins[i]) continue; D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
    for (let pass = 0; pass < 12; pass++) { const E = D.slice(); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; if (!ins[i]) continue; let sm = 0, n = 0;   // згладжуємо «хребет», щоб іграшка була круглою, а не зім'ятою
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const xx = x + k, yy = y + j; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) { n++; continue; } sm += E[yy * MW + xx]; n++; } D[i] = Math.max(.5, sm / n); } }
    let dmax = 1; for (let i = 0; i < D.length; i++) dmax = Math.max(dmax, D[i]);
    const du = OWU / MW, A = Math.min(1.15, dmax * du * .62), pos = [], uv = [], uv1 = [], idx = [], vid = new Int32Array((MW + 1) * (MH + 1)).fill(-1);
    const cellIn = (x, y) => { for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (at(x + k, y + j) > 0) return true; return false; };
    for (const side of [1, -1]) {
      vid.fill(-1);
      const V = (i, j) => { const k = j * (MW + 1) + i; if (vid[k] >= 0) return vid[k];
        const d = (at(i - 1, j - 1) + at(i, j - 1) + at(i - 1, j) + at(i, j)) / 4, t = Math.min(1, Math.max(0, d - .5) / (dmax - .5)), z = A * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
        pos.push((i / MW - .5) * OWU, (.5 - j / MH) * OHU, side * z);
        let ui = i, uj = j; if (d < 1.5) { let bd = 1e9; for (let yy = j - 2; yy <= j + 2; yy++) for (let xx = i - 2; xx <= i + 2; xx++) if (at(xx, yy) >= 1.5) { const q = (xx + .5 - i) ** 2 + (yy + .5 - j) ** 2; if (q < bd) { bd = q; ui = xx + .5; uj = yy + .5; } } }   // край бере колір зсередини малюнка, а не темний контур
        uv.push(ui / MW, 1 - uj / MH); uv1.push(i / MW, 1 - j / MH); return vid[k] = pos.length / 3 - 1; };
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { if (!cellIn(x, y)) continue;
        const a0 = V(x, y), b0 = V(x + 1, y), c0 = V(x + 1, y + 1), d0 = V(x, y + 1);
        if (side > 0) idx.push(a0, d0, b0, b0, d0, c0); else idx.push(a0, b0, d0, b0, c0, d0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); g.setIndex(idx); g.computeVertexNormals();
    g.userData.ins = (u, v) => ins[Math.min(MH - 1, Math.floor((1 - v) * MH)) * MW + Math.min(MW - 1, Math.floor(u * MW))];
    return glossGeoCache[kind] = g;
  }
  const alphaCache = {};
  function glossAlpha(kind) { if (alphaCache[kind]) return alphaCache[kind]; const C = ornCanvases(kind), w = C.full.width, h = C.full.height, c = cv(w, h), x = c.getContext('2d'), t2 = cv(w, h), y = t2.getContext('2d');
    y.drawImage(C.full, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fff'; y.fillRect(0, 0, w, h); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.drawImage(t2, 0, 0);
    const t = new THREE.CanvasTexture(c); t.channel = 1; t.flipY = C.tFull.flipY; return alphaCache[kind] = t; }   // контур — з точних UV, колір — зі зсунутих усередину
  function glossMat(kind, crack) {
    const C = ornCanvases(kind), [mt, ro, ir, gl] = GLOSS_MAT[kind] || [.3, .3, .3, .5];
    const m = new THREE.MeshPhysicalMaterial({ map: C.tFull, alphaMap: glossAlpha(kind), alphaTest: .5, transparent: true, metalness: mt, roughness: ro, clearcoat: 1, clearcoatRoughness: .05, iridescence: ir, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 720],
      envMapIntensity: 1.25, emissive: crack ? 0xfff6ea : 0x000000, emissiveIntensity: 0 });
    if (crack) m.emissiveMap = fcrackT;
    const glit = { value: gl }, crk = { value: 0 }; m.userData.crk = crk;
    m.onBeforeCompile = sh => { sh.uniforms.uTime = gUni.uTime; sh.uniforms.uGlit = glit; sh.uniforms.uCrk = crk; if (crack) sh.uniforms.uFacet = { value: facetT };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uGlit; uniform float uCrk;' + (crack ? ' uniform sampler2D uFacet;' : ''))
        .replace('#include <emissivemap_fragment>', (crack ? `{ vec2 cu = vEmissiveMapUv; vec4 ck = texture2D(emissiveMap, cu); vec2 e = vec2(1.0 / 1024.0, 1.0 / 1280.0);
            float hx = texture2D(emissiveMap, cu + vec2(e.x, 0.0)).b - texture2D(emissiveMap, cu - vec2(e.x, 0.0)).b;
            float hy = texture2D(emissiveMap, cu + vec2(0.0, e.y)).b - texture2D(emissiveMap, cu - vec2(0.0, e.y)).b;
            vec2 ft = (texture2D(uFacet, cu).rg - 0.5) * 2.0;
            vec2 tilt = (vec2(hx, hy) * 3.2 + ft * 0.35) * uCrk;
            normal = normalize(normal + vec3(tilt, 0.0)); clearcoatNormal = normalize(clearcoatNormal + vec3(tilt * 1.3, 0.0));
            vec2 off = (vec2(hx, hy) * 0.012 + ft * 0.004) * uCrk;
            vec3 rc = texture2D(map, vMapUv - off).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * rc, step(0.0005, length(off)));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * diffuseColor.rgb * 0.35, clamp(ck.g * uCrk * 1.1, 0.0, 1.0));
            float vf = 0.3 + 1.4 * pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 1.5);
            totalEmissiveRadiance *= ck.r * vf + ck.b * 0.07 * uCrk; }` : '#include <emissivemap_fragment>') + `
        { vec2 gc = floor(vMapUv * vec2(170.0, 212.0)); float h = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
          float ph = h * 60.0 + dot(normal, vec3(5.1, 4.3, 2.7)) * 7.0 + uTime * (0.5 + h);
          float s = pow(max(0.0, sin(ph)), 28.0) * step(0.5, h);
          totalEmissiveRadiance += (diffuseColor.rgb * 1.2 + vec3(1.0, 0.94, 0.8)) * s * uGlit * 1.0; }
        { float fr = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 1.6);   // боки світяться кольором самої іграшки, а не чорніють
          totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.75 * fr) + vec3(1.0, 0.95, 0.88) * pow(fr, 4.0) * 0.35; }`); };
    m.customProgramCacheKey = () => 'gloss4' + (crack ? 'c' : '');
    return m;
  }
  const BREAK = { gingerhouse: 'crumb', gingerheart: 'crumb', pinecone: 'crumb', disco: 'tiles', bauhaus: 'tiles', snowglobe: 'snow', snowflake: 'snow' };
  // експеримент: зовсім різні способи розбиття (вмикається в окремому прев'ю)
  const BRKX = GLOSS && !!window.ADVENT_BRKX, BRK_STYLES = ['shatter', 'pop', 'dust', 'halves', 'slice', 'implode', 'drop', 'spiral'];
  const BRK_NAMES = { day: 'По черзі', shatter: 'Скло', pop: 'Хлоп-конфеті', dust: 'Розсипається в пил', halves: 'Розкривається навпіл', slice: 'Розрізає', implode: 'Стискається й вибухає', drop: 'Падає шматками', spiral: 'Вихор' };
  let brkCount = -1, brkSel = BRKX ? (localStorage.getItem('advent-brk') || 'day') : null;
  function brkStyle(kind) { if (!BRKX) return BREAK[kind]; if (brkSel === 'day') return BRK_STYLES[brkCount % BRK_STYLES.length]; return brkSel; }
  function shardGeos(kind, st = BREAK[kind]) {
    const ck = kind + ':' + (st || ''); if (shardCache[ck]) return shardCache[ck];
    const g = inflateGeo(kind).toNonIndexed(), P3 = g.attributes.position.array, N3 = g.attributes.normal.array, U2 = g.attributes.uv.array, U1 = g.attributes.uv1.array, seeds = [];
    if (st === 'tiles') { for (let a = 0; a < 8; a++) for (let b = 0; b < 9; b++) seeds.push([(a / 7 - .5) * OWU * .8, ((b + .5) / 9 - .5) * OHU * .8]); }   // дзеркальні квадратики
    else if (st === 'halves') seeds.push([-OWU * .25, 0], [OWU * .25, 0]);
    else if (st === 'slice') seeds.push([-OWU * .14, OHU * .22], [OWU * .14, -OHU * .22]);
    else { const ns = { crumb: 30, snow: 16, pop: 26, dust: 70, implode: 16, drop: 8, spiral: 22 }[st] || 11; let guard = 0; while (seeds.length < ns && guard++ < 5000) { const u = .1 + rnd() * .8, v = .1 + rnd() * .75; if (inflateGeo(kind).userData.ins(u, v)) seeds.push([(u - .5) * OWU, (v - .5) * OHU]); } }
    const B = seeds.map(() => ({ p: [], n: [], u: [], u1: [] }));
    for (let t = 0; t < P3.length / 9; t++) { let cx = 0, cy = 0; for (let k = 0; k < 3; k++) { cx += P3[t * 9 + k * 3]; cy += P3[t * 9 + k * 3 + 1]; } cx /= 3; cy /= 3;
      let bi = 0, bd = 1e9; seeds.forEach(([sx, sy], i) => { const d = (sx - cx) ** 2 + (sy - cy) ** 2; if (d < bd) { bd = d; bi = i; } });
      for (let k = 0; k < 3; k++) { const o = t * 3 + k; B[bi].p.push(P3[o * 3], P3[o * 3 + 1], P3[o * 3 + 2]); B[bi].n.push(N3[o * 3], N3[o * 3 + 1], N3[o * 3 + 2]); B[bi].u.push(U2[o * 2], U2[o * 2 + 1]); B[bi].u1.push(U1[o * 2], U1[o * 2 + 1]); } }
    return shardCache[ck] = B.filter(b => b.p.length).map(b => { const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); sg.setAttribute('uv1', new THREE.Float32BufferAttribute(b.u1, 2));
      sg.computeBoundingBox(); const c = new THREE.Vector3(); sg.boundingBox.getCenter(c); sg.translate(-c.x, -c.y, -c.z); sg.userData.c = c; return sg; });
  }
  function makeGloss(kind, hi) {
    const C = ornCanvases(kind), K = ORN_KINDS[kind] || ORN_KINDS.disco, g = new THREE.Group(), body = new THREE.Group();
    const hookY = OHU / 2 - (C.D.top - 48) / OH * OHU; body.position.y = -hookY; g.add(body);
    const mat = glossMat(kind, hi), mesh = new THREE.Mesh(inflateGeo(kind), mat); body.add(mesh);
    { mat.side = THREE.DoubleSide; const pg = new THREE.PlaneGeometry(OWU, OHU); pg.setAttribute('uv1', pg.attributes.uv.clone()); mesh.add(new THREE.Mesh(pg, mat)); }   // серцевина: закриває шов між половинками, коли іграшку видно збоку addGlints(body, mesh, kind, hi ? 3 : 2);
    const U = { kind, K, C, body, frost: mesh, shell: mesh, clear: 0, gift: true, hookY, gloss: true };
    if (hi) {
      U.crackM = { visible: true, material: { set opacity(v) { mat.emissiveIntensity = (.5 + .5 * tearP) * v; mat.userData.crk.value = Math.min(1, (.7 + .3 * tearP) * v); } } };
      const mm = new THREE.Mesh(new THREE.PlaneGeometry(1, CH / CW), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0 }));
      mm.position.set(0, (OH / 2 - 390) / OH * OHU, 0); mm.scale.setScalar(K.mini); body.add(mm); U.mini = mm;
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,240,220,.9)'], [.4, 'rgba(255,200,170,.35)'], [1, 'rgba(255,180,140,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
      gl.position.copy(mm.position); gl.position.z = -.4; gl.scale.setScalar(4); body.add(gl); U.glow = gl;
      const sm = glossMat(kind, true); sm.side = THREE.DoubleSide; U.shardMat = sm;
      const bst = brkStyle(kind); U.brk = bst || 'shatter';
      U.shards = shardGeos(kind, bst).map(sg => { const s = new THREE.Mesh(sg, sm), c = sg.userData.c; s.visible = false; s.position.copy(c);
        const d = new THREE.Vector2(c.x, c.y - (OH / 2 - 390) / OH * OHU); if (d.lengthSq() < 1e-4) d.set(rnd() - .5, rnd() - .5); d.normalize();
        s.userData = { c: c.clone(), v: new THREE.Vector3(d.x * (2.6 + rnd() * 2.8), d.y * (2.6 + rnd() * 2.8) + 1.2, 1.2 + rnd() * 3.2), r: new THREE.Vector3((rnd() - .5) * 9, (rnd() - .5) * 9, (rnd() - .5) * 6), k: rnd(), d2: d.clone(), p: c.clone(), vel: new THREE.Vector3(), lt: 0 };
        body.add(s); return s; });
    }
    const string = new THREE.Mesh(new THREE.PlaneGeometry(.03, 14), new THREE.MeshBasicMaterial({ color: 0xe9cf8a, transparent: true, opacity: .7, toneMapped: false }));
    string.position.y = 7; g.add(string); U.string = string;
    g.userData = U; return g;
  }
  // ================= Звуки (Web Audio, синтезовані; вмикаються з першим дотиком — так вимагає iOS) =================
  let AC = null, MG = null;
  let RV = null;   // реверб: м'який «зал», щоб усе звучало казково
  function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); MG = AC.createGain(); MG.gain.value = .5; MG.connect(AC.destination);
      const L = Math.floor(AC.sampleRate * 3.2), ir = AC.createBuffer(2, L, AC.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let k = 0; k < L; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / L, 3.2); }
      const cv2 = AC.createConvolver(); cv2.buffer = ir; RV = AC.createGain(); RV.gain.value = .32; RV.connect(cv2); cv2.connect(MG); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
  addEventListener('pointerdown', () => audio());
  const SND_TYPE = { disco: 'mirror', bell: 'bell', snowglobe: 'glass', snowflake: 'glass', crystalstar: 'glass', gingerhouse: 'wood', gingerheart: 'wood', pinecone: 'wood', bauhaus: 'block' };
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  const MF = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(f, t0, dur, type = 'sine', vol = .18, dest, wet = .5) { const a = AC, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .004); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g); g.connect(dest || MG); if (RV && wet && !dest) { const w = a.createGain(); w.gain.value = wet; g.connect(w); w.connect(RV); } o.start(t0); o.stop(t0 + dur + .05); }
  let noiseBuf = null;
  function noise(t0, dur, vol, ftype, freq, q = 1, sweepTo, wet = .3) { const a = AC; if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; f.type = ftype; f.frequency.setValueAtTime(freq, t0); if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); s.connect(f); f.connect(g); g.connect(MG); if (RV && wet) { const w = a.createGain(); w.gain.value = wet; g.connect(w); w.connect(RV); } s.start(t0, Math.random() * .5); s.stop(t0 + dur + .05); }
  // інструменти
  const celesta = (f, t, v = .1, dur = 1.6) => { tone(f, t, dur, 'sine', v); tone(f * 1.003, t, dur * .8, 'sine', v * .5); tone(f * 4, t, dur * .25, 'sine', v * .12); tone(f * 2, t, dur * .4, 'triangle', v * .08); };
  const glock = (f, t, v = .08) => [1, 2.76, 5.4, 8.93].forEach((m, i) => tone(f * m, t, 2.2 / (i * .8 + 1), 'sine', v / (i * 1.6 + 1)));
  const mbox = (f, t, v = .07) => { tone(f, t, 1.1, 'sine', v); tone(f * 3, t, .35, 'sine', v * .18); tone(f * 5.02, t, .15, 'sine', v * .08); noise(t, .012, .04, 'highpass', 6000, 1, 0, .1); };
  const jingle = (t, v = .06, n = 5) => { for (let i = 0; i < n; i++) { const tt = t + Math.random() * .05, f = 2600 + Math.random() * 2200; tone(f, tt, .22, 'sine', v * .5); tone(f * 1.51, tt, .14, 'sine', v * .3); tone(f * 2.37, tt, .08, 'sine', v * .2); } noise(t, .09, v * 1.1, 'highpass', 7000, 1, 0, .25); };
  const sleigh = (t, dur, v = .05, rate = 5) => { for (let k = 0; k * (1 / rate) < dur; k++) jingle(t + k / rate + (k % 2) * .03, v * (k % 2 ? .7 : 1), 4); };
  const shimmer = (t, n = 14, v = .05, span = 1) => { const sc = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]; for (let i = 0; i < n; i++) celesta(MF(sc[Math.floor(Math.random() * sc.length)] + 12 * (i % 3 === 0)), t + i / n * span + Math.random() * .03, v * (1 - i / n * .5), 1.2); noise(t, span + .6, v * .5, 'bandpass', 9000, 2, 4000, .6); };
  // мелодії скриньки: народні колядки (суспільне надбання); «Щедрик» Леонтовича — для фіналу
  const CAROLS = [
    [[76, .5], [76, .5], [76, 1], [76, .5], [76, .5], [76, 1], [76, .5], [79, .5], [72, .75], [74, .25], [76, 2]],   // Jingle Bells
    [[79, .75], [77, .25], [76, .5], [74, .5], [72, .5], [74, .5], [76, .5], [72, 1.5]],   // Deck the Halls
    [[79, .75], [81, .25], [79, .5], [76, 1.5]],   // Тиха ніч
    [[72, .5], [77, .5], [77, .25], [79, .25], [77, .25], [76, .25], [74, .5], [74, .5], [74, 1]],   // We Wish You
    [[72, .5], [77, .75], [77, .25], [77, 1], [79, .5], [81, .75], [81, .25], [81, 1.5]],   // O Tannenbaum
    [[75, .5], [74, .25], [75, .25], [72, .5], [75, .5], [74, .25], [75, .25], [72, .5], [75, .5], [74, .25], [75, .25], [72, 1]],   // Щедрик
  ];
  const SHCHEDRYK = [[75, .5], [74, .25], [75, .25], [72, .5], [75, .5], [74, .25], [75, .25], [72, .5], [75, .5], [74, .25], [75, .25], [72, .5], [75, .5], [74, .25], [75, .25], [72, .5],
    [79, .5], [77, .25], [79, .25], [75, .5], [79, .5], [77, .25], [79, .25], [75, .5], [84, .5], [82, .25], [84, .25], [79, .5], [84, .5], [82, .25], [84, .25], [79, 1.5]];
  function playTune(notes, t, beat = .36, up = 12, v = .07) { let tt = t; notes.forEach(([m, d]) => { mbox(MF(m + up), tt, v); tt += d * beat; }); return tt; }
  // усе в одній тональності (до-мажорна пентатоніка), по одному інструменту за раз — без какофонії
  const arp = (notes, t, gap, v, inst = glock) => notes.forEach((m, i) => inst(MF(m), t + i * gap, v));
  function sndTap(kind, k) { if (!audio()) return; const t = AC.currentTime + .01, ty = SND_TYPE[kind] || 'toy', sc = [72, 74, 76, 79, 81, 84, 86, 88];
    celesta(MF(sc[Math.min(sc.length - 1, k - 1)]), t, .085, 1.3);   // з кожним стуком нота вища
    if (ty === 'wood' || ty === 'block') noise(t, .04, .07, 'bandpass', 1200, 5, 0, 0); }
  function sndBreak(kind) { if (!audio()) return; const t = AC.currentTime + .01, ty = SND_TYPE[kind] || 'toy';
    if (ty === 'wood') noise(t, .18, .12, 'lowpass', 1600, 1, 400, .1); else noise(t, .3, .07, 'highpass', 5000, 1, 0, .3);
    arp([96, 91, 88, 84, 79, 76, 72], t + .02, .07, .045);   // каскад дзвіночків донизу
    const di = packDay ? (packDay.n - 1) % (CAROLS.length - 1) : 0; if (!(packDay && packDay.n === N)) playTune(CAROLS[di], t + 1.1, .34, 12, .06); }
  let lastTick = 0;
  // ---------- тихий різдвяний ембієнт: теплий пад-акорд, що повільно змінюється, і рідкі дзвіночки. Без мелодії, усе в тій самій до-мажорній пентатоніці ----------
  let ambOn = GLOSS && (() => { try { return localStorage.getItem('advent-music') !== 'off'; } catch { return true; } })(), AMB = null, ambTimer = null, ambNext = 0, ambChord = 0, ambBell = 0, ambJ = 0;
  const AMB_CHORDS = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 48, 57, 64, 67], [43, 50, 59, 62, 69]];   // Cmaj9 → Am9 → Fmaj9 → G6/9
  function ambPad(notes, t0, dur) { notes.forEach((m, i) => [-4, 4].forEach(dt => { const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
    o.type = i ? 'sine' : 'triangle'; o.frequency.value = MF(m); o.detune.value = dt; f.type = 'lowpass'; f.frequency.value = 1400;
    const v = (i ? .016 : .022) / (1 + i * .25); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + dur * .4); g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(f); f.connect(g); g.connect(AMB); const w = AC.createGain(); w.gain.value = .6; g.connect(w); w.connect(RV); o.start(t0); o.stop(t0 + dur + .1); })); }
  function ambTick() { if (!AC || !AMB || AC.state !== 'running') return; const now = AC.currentTime;
    while (ambNext < now + 1.5) { const t = Math.max(ambNext, now + .05);
      if (ambBell % 8 === 0) { ambPad(AMB_CHORDS[ambChord % 4], t, 19); ambChord++; }
      const ch = AMB_CHORDS[(ambChord + 3) % 4], pool = [ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[2] + 24, 72, 76, 79, 84, 88]; if (Math.random() < .75) { const m = pool[Math.floor(Math.random() * pool.length)];
        (Math.random() < .5 ? celestaA : glockA)(MF(m), t + Math.random() * .3, .022 + Math.random() * .014); if (Math.random() < .3) (Math.random() < .5 ? celestaA : glockA)(MF(m + (Math.random() < .5 ? 5 : 7)), t + .45 + Math.random() * .3, .015); }
      if (++ambJ % 11 === 0) { for (let k = 0; k < 6; k++) { const tt = t + k * .19 + Math.random() * .03, f = 3400 + Math.random() * 2400; toneA(f, tt, .25, .008); toneA(f * 1.51, tt, .16, .005); } }   // далекі бубонці
      ambBell++; ambNext = t + 1.75; } }
  function toneA(f, t0, dur, vol) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .006); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g); g.connect(AMB); const w = AC.createGain(); w.gain.value = .9; g.connect(w); w.connect(RV); o.start(t0); o.stop(t0 + dur + .05); }
  const celestaA = (f, t, v) => { toneA(f, t, 2.4, v); toneA(f * 2, t, .9, v * .12); toneA(f * 4, t, .35, v * .05); };
  const glockA = (f, t, v) => [1, 2.76, 5.4].forEach((m, i) => toneA(f * m, t, 3 / (i + 1), v / (i * 1.8 + 1)));
  function ambStart() { if (!GLOSS || !ambOn || !audio() || !RV) return; if (!AMB) { AMB = AC.createGain(); AMB.gain.value = 0; AMB.connect(MG); }
    AMB.gain.cancelScheduledValues(AC.currentTime); AMB.gain.setTargetAtTime(1, AC.currentTime, 1.5); ambNext = AC.currentTime + .3; if (!ambTimer) ambTimer = setInterval(ambTick, 400); }
  function ambStop() { if (AMB) AMB.gain.setTargetAtTime(0, AC.currentTime, .4); clearInterval(ambTimer); ambTimer = null; }
  if (GLOSS) { addEventListener('pointerdown', () => { if (ambOn && !ambTimer) ambStart(); });
    const mb = document.createElement('button'); mb.id = 'musicBtn'; mb.type = 'button'; mb.setAttribute('aria-label', 'Музика');
    mb.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 17.5V5.2l10-2v11.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.6" cy="17.6" r="2.6" fill="currentColor"/><circle cx="16.6" cy="15.4" r="2.6" fill="currentColor"/><path class="x" d="M3 3l18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    const upd = () => { mb.classList.toggle('off', !ambOn); mb.title = ambOn ? 'Вимкнути музику' : 'Увімкнути музику'; }; upd();
    mb.addEventListener('pointerdown', e => e.stopPropagation());
    mb.onclick = e => { e.stopPropagation(); ambOn = !ambOn; try { localStorage.setItem('advent-music', ambOn ? 'on' : 'off'); } catch {} upd(); ambOn ? ambStart() : ambStop(); };
    document.body.appendChild(mb);
    document.addEventListener('visibilitychange', () => { if (!AMB || !AC) return; if (document.hidden) AMB.gain.setTargetAtTime(0, AC.currentTime, .2); else if (ambOn) AMB.gain.setTargetAtTime(1, AC.currentTime, 1); }); }
  function sndTick() { if (!AC || AC.state !== 'running') return; const t = AC.currentTime; if (t - lastTick < .06) return; lastTick = t; tone(2093, t, .06, 'sine', .012, null, .15); }
  function sndSpin(d) { if (!audio()) return; const t = AC.currentTime + .02; sleigh(t, Math.max(.8, d - .8), .018, 4); }
  function sndDing() { if (!audio()) return; const t = AC.currentTime + .01; arp([79, 84, 88], t, .09, .055); }
  function sndFinale() { if (!audio()) return; const t = AC.currentTime; arp([72, 76, 79, 84, 88, 91, 96], t, .1, .04); playTune(SHCHEDRYK, t + 1.0, .3, 12, .065); }
  // 4-променеві зірочки-відблиски (як на хромі в референсах)
  const flareT = (() => { const c = cv(256, 256), x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,250,240,.55)'); g.addColorStop(1, 'rgba(255,240,230,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const ray = (w, a, al) => { x.save(); x.translate(128, 128); x.rotate(a); const lg = x.createLinearGradient(-128, 0, 128, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, `rgba(255,255,255,${al})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = lg; x.beginPath(); x.moveTo(-128, 0); x.quadraticCurveTo(0, -w, 128, 0); x.quadraticCurveTo(0, w, -128, 0); x.fill(); x.restore(); };
    ray(7, 0, 1); ray(7, Math.PI / 2, 1); ray(3, Math.PI / 4, .45); ray(3, -Math.PI / 4, .45); return tex(c, true); })();
  const glints = [];
  function addGlints(body, mesh, kind, n) {
    const g = mesh.geometry, P3 = g.attributes.position, N3 = g.attributes.normal, L = new THREE.Vector3(-.45, .55, .7).normalize(), cand = [];
    for (let i = 0; i < P3.count; i += 7) { if (P3.getZ(i) <= 0) continue; const d = N3.getX(i) * L.x + N3.getY(i) * L.y + N3.getZ(i) * L.z; if (d > .9) cand.push(i); }
    for (let k = 0; k < n && cand.length; k++) { const i = cand[Math.floor(rnd() * cand.length)];
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0, color: new THREE.Color().setHSL(rnd() < .5 ? .12 : .9, .5, .85) }));
      sp.position.set(P3.getX(i), P3.getY(i), P3.getZ(i) + .08); sp.userData = { ph: rnd() * 6.28, sp: .5 + rnd() * .7, s: .9 + rnd() * .9, src: mesh }; body.add(sp); glints.push(sp); }
  }
  function stepGlints(time) { for (let i = glints.length - 1; i >= 0; i--) { const sp = glints[i], u = sp.userData;
    let r = sp; while (r.parent) r = r.parent; if (r !== scene) { if (!u.keep) { glints.splice(i, 1); } continue; }
    const w = Math.pow(.5 + .5 * Math.sin(time * u.sp + u.ph), 10), vis = u.src.visible && sp.parent.visible ? u.src.material.opacity : 0;
    sp.material.opacity = w * vis; sp.scale.setScalar(u.s * (.4 + .6 * w)); sp.material.rotation = .3 * Math.sin(time * .3 + u.ph); } }
  // м'які неонові плями на фоні (як у Wrapped)
  const spot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,250,235,1)'], [.3, 'rgba(255,230,200,.5)'], [1, 'rgba(255,220,190,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
  spot.scale.setScalar(8); spot.userData.t0 = -9;
  function stepSpot(time) { if (!GLOSS || !spot.parent) return; const t = time - spot.userData.t0;   // прожектор на обраній іграшці
    spot.material.opacity = mode === 'pack' ? (t < .12 ? t / .12 : 1 - .72 * sm((t - .12) / 1.3)) : mode === 'burst' ? Math.max(0, spot.material.opacity - .04) : 0; if (mode !== 'pack' && mode !== 'burst') spot.parent.remove(spot); }
  const burstFlare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 })); burstFlare.userData.t0 = -9; if (GLOSS) scene.add(burstFlare);
  const neon = GLOSS ? [[0xff4fa8, -9, 4], [0x3fb8ff, 10, -3], [0x9dff6a, -2, -8]].map(([c, x0, y0], i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,255,255,1)'], [.5, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: .1 }));
    s.position.set(x0, y0, -14); s.scale.setScalar(26); s.userData = { x0, y0, ph: i * 2.1 }; scene.add(s); return s; }) : [];
  // ---------- 3D: варіанти фону (0 — як було; 1 ніч, 2 неон, 3 сяйво, 4 боке, 5 сніг) ----------
  const BG_NAMES = ['Як зараз', 'Глибока ніч', 'Неонове сяйво', 'Північне сяйво', 'Боке', 'Сніг з глибиною', 'Кімната з каміном'];
  let bgMode = GLOSS ? +(window.ADVENT_BGMODE ?? (window.ADVENT_BGSW ? (localStorage.getItem('advent-bg') ?? 5) : 5)) : 0;
  const bgU = { uTime: gUni.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uMode: { value: bgMode }, uDim: { value: 0 }, uPar: { value: new THREE.Vector2(0, 0) } };
  const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: bgU, depthWrite: false, depthTest: false, toneMapped: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `uniform float uTime, uMode, uDim; uniform vec2 uRes, uPar;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, r = 0.0; for (int i = 0; i < 4; i++) { r += a * vn(p); p *= 2.03; a *= 0.5; } return r; }
      float stars(vec2 uv, float sc, float th){ vec2 g = floor(uv * sc), f = fract(uv * sc) - 0.5; float h = h21(g); if (h < th) return 0.0; vec2 o = vec2(h21(g + 7.1), h21(g + 3.3)) - 0.5; float d = length(f - o * 0.6);
        float tw = 0.55 + 0.45 * sin(uTime * (1.0 + h * 2.5) + h * 40.0); return smoothstep(0.08, 0.0, d) * tw; }
      void main(){ vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y; vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5); float t = uTime; vec3 col = vec3(0.0);
        if (uMode < 1.5) {   // глибока ніч
          col = mix(vec3(0.004, 0.006, 0.02), vec3(0.03, 0.05, 0.14), smoothstep(-0.1, 1.0, uv.y)); col += vec3(0.05, 0.03, 0.09) * smoothstep(0.7, 0.0, length(p - vec2(0.0, 0.15)));
          col += vec3(0.85, 0.88, 1.0) * stars(p, 70.0, 0.9) * 0.9 + vec3(1.0, 0.9, 0.8) * stars(p + 3.7, 28.0, 0.93) * 1.1;
        } else if (uMode < 2.5) {   // неонові плями, як у Wrapped
          col = vec3(0.012, 0.006, 0.025);
          vec2 c1 = vec2(-0.45 * asp + 0.2 * sin(t * 0.13), 0.25 + 0.15 * cos(t * 0.11)), c2 = vec2(0.42 * asp + 0.18 * cos(t * 0.09), -0.05 + 0.2 * sin(t * 0.12)), c3 = vec2(0.1 * sin(t * 0.07), -0.42 + 0.1 * cos(t * 0.1)), c4 = vec2(0.3 * cos(t * 0.05), 0.45);
          float w = fbm(p * 2.2 + t * 0.05) * 0.25;
          col += vec3(1.0, 0.18, 0.55) * 0.36 * exp(-pow(length(p - c1) + w, 2.0) * 5.0); col += vec3(0.42, 0.2, 1.0) * 0.36 * exp(-pow(length(p - c2) - w, 2.0) * 5.0);
          col += vec3(0.1, 0.55, 1.0) * 0.35 * exp(-pow(length(p - c3) + w, 2.0) * 6.0); col += vec3(1.0, 0.45, 0.2) * 0.18 * exp(-pow(length(p - c4), 2.0) * 9.0);
          col *= 0.85 + 0.3 * h21(gl_FragCoord.xy + fract(t) * 91.0);
        } else if (uMode < 3.5) {   // північне сяйво
          col = mix(vec3(0.003, 0.008, 0.02), vec3(0.01, 0.03, 0.07), uv.y);
          for (int i = 0; i < 3; i++) { float fi = float(i); float y0 = -0.05 + fi * 0.14 + 0.1 * sin(p.x * (1.6 + fi * 0.7) + t * (0.12 + fi * 0.05) + fi * 2.0) + 0.05 * fbm(vec2(p.x * 3.0 + t * 0.1, fi));
            float d = p.y - y0; float curtain = exp(-max(d, 0.0) * (3.0 + fi * 1.5)) * smoothstep(-0.04, 0.02, d) * (0.5 + 0.5 * fbm(vec2(p.x * 9.0 + fi * 5.0, t * 0.25)));
            vec3 c = mix(vec3(0.15, 1.0, 0.55), vec3(1.0, 0.3, 0.75), smoothstep(0.0, 0.25, d) + fi * 0.25); col += c * curtain * (0.32 - fi * 0.06); }
          col += vec3(0.9, 0.95, 1.0) * stars(p, 60.0, 0.92) * 0.7;
        } else if (uMode < 4.5) {   // боке
          col = mix(vec3(0.01, 0.006, 0.012), vec3(0.03, 0.015, 0.03), uv.y);
          for (int L = 0; L < 3; L++) { float fl = float(L), sc = 3.5 + fl * 2.5; vec2 q = p * sc + vec2(t * (0.03 + fl * 0.02), sin(t * 0.1 + fl) * 0.2); vec2 g = floor(q), f = fract(q) - 0.5; float h = h21(g + fl * 17.0);
            if (h > 0.45) { vec2 o = (vec2(h21(g + 1.7), h21(g + 9.2)) - 0.5) * 0.5; float r = 0.22 + 0.16 * h21(g + 4.4) - fl * 0.04, d = length(f - o);
              vec3 c = h < 0.6 ? vec3(1.0, 0.72, 0.3) : h < 0.75 ? vec3(1.0, 0.35, 0.5) : h < 0.88 ? vec3(0.4, 0.75, 1.0) : vec3(0.6, 1.0, 0.55);
              float disc = smoothstep(r, r - 0.04 - fl * 0.03, d) * (0.6 + 0.4 * smoothstep(r - 0.1, r, d)); col += c * disc * (0.26 - fl * 0.05) * (0.75 + 0.25 * sin(t * 0.6 + h * 30.0)); } }
        } else if (uMode > 5.5) {   // затишна різдвяна кімната ввечері: вікно зі снігом, камін з вогнем і панчохами, розмита ялинка з вогниками, гілка попереду; плани зсуваються з різною швидкістю
          float aa = 1.5 / uRes.y, bl = 0.006, PW = 2.0 * asp + 0.8;   // кімната повторюється, тож гірлянду можна крутити безкінечно   // усе трохи розфокусоване, щоб не відволікало від гірлянди
          float fire = 0.85 + 0.1 * sin(t * 2.3) + 0.06 * sin(t * 5.7 + 1.0) + 0.04 * sin(t * 11.3);
          // 1) стіна: глибокий вишневий з теплою лампою, ледь помітні шпалери
          float x1 = p.x + uPar.x * 0.08 + uPar.y * 0.003;
          col = mix(vec3(0.16, 0.06, 0.08), vec3(0.06, 0.035, 0.07), smoothstep(-0.55, 0.5, p.y));
          float stripe = smoothstep(0.38, 0.5, abs(fract(x1 * 8.0) - 0.5)); vec2 dq = vec2(x1 * 8.0, p.y * 8.0 + floor(x1 * 8.0) * 0.5); float dots = smoothstep(0.1, 0.05, length(fract(dq) - 0.5));
          col *= 1.0 + 0.08 * stripe + 0.12 * dots;
          // 2) вікно ліворуч: сніжна ніч, трохи інею по кутках, дерев'яна рама
          float x2 = mod(p.x + uPar.x * 0.2 + uPar.y * 0.008 + PW * 0.5, PW) - PW * 0.5; vec2 wc = vec2(-0.4 * asp, 0.03), wh = vec2(0.2, 0.26); vec2 wq = vec2(x2, p.y) - wc;
          float wd = max(abs(wq.x) - wh.x, abs(wq.y) - wh.y), win = smoothstep(bl, -bl, wd), frame = smoothstep(bl, -bl, wd - 0.028);
          vec3 sky = mix(vec3(0.07, 0.1, 0.24), vec3(0.02, 0.03, 0.1), smoothstep(-0.26, 0.26, wq.y)); sky += vec3(0.2, 0.22, 0.32) * exp(-length(wq - vec2(0.1, 0.15)) * 10.0);
          sky += vec3(0.9, 0.92, 1.0) * stars(wq + 2.0, 50.0, 0.93) * 0.5;
          sky = mix(sky, vec3(0.06, 0.08, 0.16), smoothstep(-0.12, -0.16, wq.y + 0.03 * sin(wq.x * 9.0 + 1.0)));   // далекі ялинки за вікном
          sky = mix(sky, vec3(0.42, 0.45, 0.62), smoothstep(-0.19, -0.22, wq.y + 0.012 * sin(wq.x * 20.0)));     // замети
          for (int L = 0; L < 2; L++) { float fl = float(L); vec2 q = wq * (36.0 - fl * 14.0); q.y += t * (0.5 + fl * 0.35); q.x += sin(q.y * 0.4 + fl * 3.0 + t * 0.3) * 0.6; vec2 gq = floor(q), f = fract(q) - 0.5; float hq = h21(gq + fl * 31.0);
            if (hq > 0.7) sky += vec3(0.8, 0.85, 1.0) * smoothstep(0.09, 0.015, length(f - (vec2(h21(gq + 2.3), h21(gq + 5.9)) - 0.5) * 0.6)) * (0.4 + fl * 0.2); }
          vec2 pane = abs(wq); float edge = min(wh.x - pane.x, wh.y - pane.y), cross = min(pane.x, pane.y);
          sky = mix(sky, vec3(0.6, 0.65, 0.8), smoothstep(0.06, 0.0, min(edge, cross) - 0.02 * fbm(wq * 50.0)) * 0.3);
          vec3 wood = vec3(0.13, 0.07, 0.05) * (0.85 + 0.15 * fbm(vec2(x2 * 60.0, p.y * 4.0)));
          float mull = smoothstep(0.009 + bl, 0.009 - bl, cross);
          col += vec3(0.07, 0.08, 0.15) * exp(-max(0.0, wd) * 10.0) * (1.0 - frame);   // холодне світло з вікна
          col = mix(col, wood, frame); col = mix(col, mix(sky, wood, mull), win);
          col = mix(col, vec3(0.2, 0.12, 0.08), smoothstep(bl, -bl, max(abs(wq.x) - wh.x - 0.05, abs(wq.y + wh.y + 0.04) - 0.014)));   // підвіконня
          // 3) камін посередині-праворуч: цегла, полиця, вогонь, панчохи, свічки
          float x3 = mod(p.x + uPar.x * 0.32 + uPar.y * 0.012 + PW * 0.5, PW) - PW * 0.5; vec2 fc = (vec2(x3 - 0.2 * asp, p.y + 0.5)) / 0.8;   // низ каміна на підлозі
          float body = smoothstep(bl, -bl, max(abs(fc.x) - 0.25, max(-fc.y, fc.y - 0.33)));
          float shelf = smoothstep(bl, -bl, max(abs(fc.x) - 0.3, abs(fc.y - 0.345) - 0.018));
          vec2 oq = vec2(fc.x, fc.y - 0.0); float open = smoothstep(bl, -bl, max(abs(oq.x) - 0.14, max(-oq.y, oq.y - 0.2 - 0.03 * (1.0 - pow(oq.x / 0.14, 2.0)))));
          vec2 br = vec2(fc.x * 22.0 + floor(fc.y * 30.0) * 0.5, fc.y * 30.0); float mortar = max(smoothstep(0.42, 0.5, abs(fract(br.x) - 0.5)), smoothstep(0.38, 0.5, abs(fract(br.y) - 0.5)));
          vec3 brick = mix(vec3(0.3, 0.12, 0.08), vec3(0.22, 0.09, 0.07), h21(floor(br))) * (1.0 - 0.45 * mortar);
          brick += vec3(0.5, 0.22, 0.06) * exp(-length(fc - vec2(0.0, 0.08)) * 7.0) * fire * 0.5;   // відблиск вогню на цеглі
          col += vec3(0.4, 0.18, 0.06) * exp(-length((vec2(x3, p.y) - vec2(0.2 * asp, -0.42)) * vec2(0.8, 1.2)) * 2.6) * fire * 0.55;   // тепле світло на стіну
          col = mix(col, brick, body);
          vec3 inside = vec3(0.04, 0.015, 0.01);
          vec2 flq = vec2(fc.x / 0.12, (fc.y - 0.03) / 0.15); float fn = fbm(vec2(flq.x * 3.0, flq.y * 2.5 - t * 2.6)), tongues = 0.5 + 0.5 * sin(flq.x * 9.0 + fn * 4.0 + t * 1.5);
          float flame = smoothstep(0.0, 0.2, 1.0 - abs(flq.x) * 1.15 - flq.y * (1.2 - 0.5 * tongues) + (fn - 0.5) * 1.1) * step(0.0, flq.y) * smoothstep(1.0, 0.75, abs(flq.x));
          vec3 fcol = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.45), smoothstep(0.1, 0.9, flame * (1.0 - flq.y * 0.6)));
          inside += fcol * flame * fire * 0.75 + vec3(0.5, 0.15, 0.03) * exp(-length(flq - vec2(0.0, 0.1)) * 2.2) * 0.35 * fire;
          float logs = smoothstep(bl, -bl, length(vec2(fc.x * 0.5, fc.y - 0.025) ) - 0.035) * step(abs(fc.x), 0.1);
          inside = mix(inside, vec3(0.12, 0.05, 0.03) + vec3(0.6, 0.2, 0.03) * 0.3 * fire, logs);
          col = mix(col, inside, open);
          col = mix(col, vec3(0.22, 0.12, 0.08) * (0.9 + 0.1 * fbm(vec2(x3 * 40.0, 1.0))) + vec3(0.25, 0.1, 0.03) * 0.15 * fire, shelf);
          for (int k = 0; k < 3; k++) { float fk = float(k); vec2 sq = fc - vec2(-0.17 + fk * 0.17, 0.32);   // панчохи на полиці
            float sock = smoothstep(bl, -bl, max(abs(sq.x - 0.005) - 0.028, max(sq.y, -sq.y - 0.11)));
            sock = max(sock, smoothstep(bl, -bl, length((sq - vec2(0.02, -0.11)) * vec2(1.0, 1.6)) - 0.04));
            float cuff = smoothstep(bl, -bl, max(abs(sq.x - 0.005) - 0.032, abs(sq.y + 0.012) - 0.016));
            vec3 sc = k == 0 ? vec3(0.55, 0.08, 0.1) : k == 1 ? vec3(0.08, 0.3, 0.16) : vec3(0.6, 0.12, 0.14);
            col = mix(col, sc * (0.9 + 0.2 * step(0.5, fract((sq.y) * 30.0))), sock); col = mix(col, vec3(0.75, 0.72, 0.68), cuff); }
          for (int k = 0; k < 2; k++) { float fk = float(k); vec2 cq = fc - vec2(-0.25 + fk * 0.5, 0.37);   // свічки з полум'ям
            col = mix(col, vec3(0.75, 0.68, 0.58), smoothstep(bl, -bl, max(abs(cq.x) - 0.012, max(-cq.y, cq.y - 0.06))));
            float fl = length((cq - vec2(0.0, 0.075 + 0.002 * sin(t * 9.0 + fk))) * vec2(1.6, 0.8)); col += vec3(1.0, 0.75, 0.35) * (smoothstep(0.012, 0.004, fl) + 0.25 * exp(-fl * 30.0)) * fire; }
          // 4) розмита ялинка праворуч з вогниками-боке
          float x4 = mod(p.x + uPar.x * 0.5 + uPar.y * 0.02 + PW * 0.5, PW) - PW * 0.5; vec2 tq = vec2(x4 - 0.66 * asp, p.y + 0.56); float th = 0.95, ty = tq.y / th;
          float tw = th * 0.36 * (1.0 - ty) * (0.8 + 0.2 * (1.0 - fract(ty * 5.0))); float tree = smoothstep(tw + 0.03, tw - 0.03, abs(tq.x)) * smoothstep(0.0, 0.02, ty) * smoothstep(1.02, 0.96, ty);
          col = mix(col, vec3(0.04, 0.11, 0.07) * (0.8 + 0.4 * fbm(tq * 12.0)), tree * 0.95);
          vec3 bk = vec3(0.0); for (int k = 0; k < 22; k++) { float fk = float(k), r1 = h21(vec2(fk, 3.0)), r2 = h21(vec2(fk, 7.0)), yy = 0.05 + r1 * 0.85;
            vec2 bp = vec2((r2 - 0.5) * 2.0 * th * 0.34 * (1.0 - yy) * 0.9, yy * th); float d = length(tq - bp), rr = 0.02 + 0.01 * h21(vec2(fk, 9.0));
            vec3 bc = r2 < 0.3 ? vec3(1.0, 0.7, 0.35) : r2 < 0.55 ? vec3(1.0, 0.45, 0.45) : r2 < 0.8 ? vec3(1.0, 0.85, 0.55) : vec3(0.5, 0.75, 1.0);
            bk += bc * (smoothstep(rr, rr - 0.008, d) * 0.45 + 0.2 * exp(-d * 40.0)) * (0.7 + 0.3 * sin(t * (0.8 + r1) + fk)); }
          col += bk * 0.6;
          col += vec3(0.9, 0.8, 0.4) * smoothstep(0.03, 0.0, length((tq - vec2(0.0, th * 0.98)) * vec2(1.0, 1.0))) * 0.6;   // зірка на верхівці
          // 5) підлога: дерев'яні дошки в тіні, теплий відблиск від каміна
          float flo = smoothstep(-0.49 + aa, -0.49 - aa, p.y); vec3 fl2 = vec3(0.07, 0.035, 0.03) * (0.85 + 0.15 * step(0.5, fract((p.x + uPar.x * 0.6) * 10.0 + p.y * 3.0)));
          fl2 += vec3(0.35, 0.15, 0.05) * exp(-abs(x3 - 0.2 * asp) * 3.5) * exp((p.y + 0.5) * 12.0) * fire * 0.6;
          col = mix(col, fl2, flo);
          // 6) ледь помітна ялинкова гілка попереду, зовсім розмита
          float x6 = mod(p.x + uPar.x * 1.2 + uPar.y * 0.05 + PW * 0.5, PW) - PW * 0.5; vec2 bq = vec2(x6 + 0.95 * asp, p.y - 0.55); float ba = -0.5; bq = mat2(cos(ba), -sin(ba), sin(ba), cos(ba)) * bq;
          float needles = 0.0; if (bq.x > -0.05 && bq.x < 0.55) { float tt = bq.x / 0.55, nd = abs(fract(bq.x * 40.0) - 0.5); float hw2 = 0.09 * (1.0 - tt * 0.6);
            needles = smoothstep(hw2 + 0.03, hw2 - 0.03, abs(bq.y)) * (0.75 + 0.25 * smoothstep(0.1, 0.5, nd)); }
          col = mix(col, vec3(0.015, 0.035, 0.025), needles * 0.85);
          // 7) кілька м'яких плям світла попереду
          for (int k = 0; k < 4; k++) { float fk = float(k); vec2 bp = vec2((h21(vec2(fk, 41.0)) - 0.5) * 2.2 * asp - uPar.x * 0.9 + 0.05 * sin(t * 0.1 + fk), (h21(vec2(fk, 43.0)) - 0.5) * 1.0 + 0.04 * cos(t * 0.13 + fk));
            bp.x = mod(bp.x + 1.2 * asp, 2.4 * asp) - 1.2 * asp; float d = length(p - bp), rr = 0.07 + 0.05 * h21(vec2(fk, 47.0));
            col += mix(vec3(1.0, 0.75, 0.45), vec3(1.0, 0.55, 0.7), h21(vec2(fk, 49.0))) * smoothstep(rr, rr * 0.75, d) * 0.035; }
          col *= 0.9;
        } else {   // сніг з глибиною
          col = mix(vec3(0.005, 0.01, 0.03), vec3(0.04, 0.07, 0.15), uv.y); col += vec3(0.06, 0.08, 0.16) * smoothstep(0.8, 0.0, length(p - vec2(0.0, 0.6)));
          for (int L = 0; L < 4; L++) { float fl = float(L), sc = 22.0 - fl * 5.0; vec2 q = p * sc; q.y += t * (0.6 + fl * 0.5); q.x += sin(q.y * 0.4 + fl * 3.0 + t * 0.3) * 0.6; vec2 g = floor(q), f = fract(q) - 0.5; float h = h21(g + fl * 31.0);
            if (h > 0.5 + fl * 0.12) { vec2 o = (vec2(h21(g + 2.3), h21(g + 5.9)) - 0.5) * 0.6; float r = 0.035 + fl * 0.012, d = length(f - o); col += vec3(0.85, 0.9, 1.0) * smoothstep(r, r * (0.15 + fl * 0.22), d) * (0.45 + fl * 0.1); } }
        }
        float gn = uMode < 1.5 ? 1.75 : uMode < 2.5 ? 1.0 : uMode < 3.5 ? 1.7 : uMode < 4.5 ? 2.0 : uMode < 5.5 ? 1.65 : 1.75; col = pow(max(col * gn, 0.0), vec3(2.2)); gl_FragColor = vec4(col * (1.0 - 0.45 * uDim), 1.0); }` }));
  bgQuad.frustumCulled = false; bgQuad.renderOrder = -1000;
  function setBg(m) { bgMode = m; bgU.uMode.value = m; if (bgQuad.parent && !m) scene.remove(bgQuad); if (m && !bgQuad.parent) scene.add(bgQuad); }
  if (GLOSS) setBg(bgMode);
  if (BRKX) { const bar = document.createElement('div'); bar.className = 'bgsw brksw';
    ['day', ...BRK_STYLES].forEach(k => { const b = document.createElement('button'); b.textContent = BRK_NAMES[k]; b.className = k === brkSel ? 'on' : ''; b.onclick = e => { e.stopPropagation(); brkSel = k; localStorage.setItem('advent-brk', k); bar.querySelectorAll('button').forEach(bb => bb.className = bb.textContent === BRK_NAMES[k] ? 'on' : ''); }; b.addEventListener('pointerdown', e => e.stopPropagation()); bar.appendChild(b); });
    document.body.appendChild(bar); }
  const BTN_NAMES = { holo: 'Голографічна фольга', ring: 'Обідок по колу', gold: 'Золото з відблиском', aurora: 'Сяйво' };
  if (GLOSS && window.ADVENT_ATTSW) { const ATT_NAMES = { pegs: 'Прищепки на шпагаті', pins: 'Золоті цвяшки', threads: 'Нитки з бантиками' }, cur = localStorage.getItem('advent-att') || 'pegs', bar = document.createElement('div'); bar.className = 'bgsw';
    Object.entries(ATT_NAMES).forEach(([k, nm]) => { const b = document.createElement('button'); b.textContent = nm; b.className = k === cur ? 'on' : ''; b.onclick = e => { e.stopPropagation(); localStorage.setItem('advent-att', k); location.reload(); }; b.addEventListener('pointerdown', e => e.stopPropagation()); bar.appendChild(b); });
    document.body.appendChild(bar); }
  if (GLOSS) { const b0 = window.ADVENT_BTNSW ? (localStorage.getItem('advent-btn') || 'holo') : (window.ADVENT_BTN || 'holo'); if (b0) document.body.classList.add('btn-' + b0);
    if (window.ADVENT_BTNSW) { const bar = document.createElement('div'); bar.className = 'bgsw'; Object.entries(BTN_NAMES).forEach(([k, nm]) => { const b = document.createElement('button'); b.textContent = nm; b.className = k === b0 ? 'on' : '';
      b.onclick = e => { e.stopPropagation(); Object.keys(BTN_NAMES).forEach(q => document.body.classList.remove('btn-' + q)); document.body.classList.add('btn-' + k); localStorage.setItem('advent-btn', k); if (mode === 'intro' && A.pending()) { const g = $('#go'); g.hidden = false; g.style.animation = 'none'; g.offsetWidth; g.style.animation = ''; } bar.querySelectorAll('button').forEach(bb => bb.className = bb.textContent === nm ? 'on' : ''); };
      b.addEventListener('pointerdown', e => e.stopPropagation()); bar.appendChild(b); }); document.body.appendChild(bar); } }
  if (GLOSS && window.ADVENT_BGSW) { const bar = document.createElement('div'); bar.className = 'bgsw';
    BG_NAMES.forEach((nm, i) => { const b = document.createElement('button'); b.textContent = nm; b.className = i === bgMode ? 'on' : ''; b.onclick = e => { e.stopPropagation(); setBg(i); localStorage.setItem('advent-bg', i); bar.querySelectorAll('button').forEach((bb, k) => bb.className = k === i ? 'on' : ''); }; b.addEventListener('pointerdown', e => e.stopPropagation()); bar.appendChild(b); });
    document.body.appendChild(bar); }
  // іскри: пул частинок, що вилітають при ударі й розломі
  const SPN = GLOSS ? 1200 : 1, spPos = new Float32Array(SPN * 3), spCol = new Float32Array(SPN * 3), spBase = new Float32Array(SPN * 3), spV = new Float32Array(SPN * 3), spLife = new Float32Array(SPN), spMax = new Float32Array(SPN);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
  const sparkPts = new THREE.Points(spGeo, new THREE.PointsMaterial({ size: .16, vertexColors: true, map: glowTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,250,235,.7)'], [1, 'rgba(255,240,210,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparkPts.frustumCulled = false; if (GLOSS) scene.add(sparkPts);
  let spNext = 0; const SPC = [[1, .82, .45], [1, .95, .8], [1, .6, .75], [.75, .9, 1]];
  function emitSparks(p, n, pow, pal) { for (let k = 0; k < n; k++) { const i = spNext; spNext = (spNext + 1) % SPN;
    const th = rnd() * 6.283, ph = Math.acos(2 * rnd() - 1), sp = (1.2 + rnd() * 3.6) * pow;
    spPos.set([p.x, p.y, p.z], i * 3); spV.set([Math.sin(ph) * Math.cos(th) * sp, Math.sin(ph) * Math.sin(th) * sp + .8 * pow, Math.abs(Math.cos(ph)) * sp * .8], i * 3);
    if (pal) { const c = pal[k % pal.length]; spBase.set(c, i * 3); } else if (pow > 1.2) { const c = new THREE.Color().setHSL(rnd(), .9, .62); spBase.set([c.r, c.g, c.b], i * 3); } else spBase.set(SPC[k % 4], i * 3); spLife[i] = spMax[i] = .7 + rnd() * .9; } }
  function stepSparks(dt) { if (!GLOSS) return; for (let i = 0; i < SPN; i++) { if (spLife[i] <= 0) { spCol[i * 3] = spCol[i * 3 + 1] = spCol[i * 3 + 2] = 0; continue; }
    spLife[i] -= dt; const f = Math.max(0, spLife[i] / spMax[i]), k = Math.exp(-dt * 1.8), tw = .6 + .4 * Math.sin(i * 7.3 + spLife[i] * 30);
    spV[i * 3] *= k; spV[i * 3 + 1] = spV[i * 3 + 1] * k - 2.6 * dt; spV[i * 3 + 2] *= k;
    for (let c = 0; c < 3; c++) { spPos[i * 3 + c] += spV[i * 3 + c] * dt; spCol[i * 3 + c] = spBase[i * 3 + c] * f * f * tw * 1.6; } }
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true; }
  function setFlatMini(p) { const c = cv(CW / 2, CH / 2), x = c.getContext('2d'); x.save(); rr(x, 0, 0, CW / 2, CH / 2, 22); x.clip(); x.drawImage(bCan, 0, 0, CW / 2, CH / 2); x.restore();
    const m = p.userData.mini.material; if (m.map) m.map.dispose(); m.map = tex(c, true); m.needsUpdate = true; }

  // пласка ялинка, якою камера повільно спускається до сьогоднішньої іграшки
  const TW = 22, TH = 34;
  let tree = null, treeSlots = [];
  function makeTree() {
    const c = cv(1024, Math.round(1024 * TH / TW)), x = c.getContext('2d'), W = c.width, H = c.height, sx = W / TW;
    const ty = y => (TH / 2 - y) * sx, txx = X => W / 2 + X * sx;   // світові координати → пікселі
    const tiers = 6, top = TH / 2 - 2.2, bot = -TH / 2 + 1.5;
    x.fillStyle = '#6b4226'; x.fillRect(txx(-1), ty(bot + .5), 2 * sx, 2 * sx);
    for (let k = tiers - 1; k >= 0; k--) {
      const yT = top - k * (top - bot) / tiers * .78 + (k ? 1.4 : 0), yB = top - (k + 1) * (top - bot) / tiers - .2, wB = 3 + (k + 1) / tiers * 8.2;
      const path = xx => { xx.moveTo(txx(0), ty(yT)); const n = 5 + k; for (let i = 0; i <= n; i++) { const X = -wB + i * 2 * wB / n; if (i === 0) xx.lineTo(txx(X), ty(yB)); else xx.quadraticCurveTo(txx(X - wB / n), ty(yB - .9), txx(X), ty(yB)); } xx.closePath(); };
      riso(x, path, { base: k % 2 ? '#2f7d4f' : '#2a7148', dark: '#174a2e', light: '#5fae6f', box: [txx(-wB), ty(yT), 2 * wB * sx, (yT - yB + 1) * sx], ang: -2.4, n: .45 });
    }
    // гірлянда: хвилясті нитки з вогниками
    for (let k = 0; k < 6; k++) { const y0 = top - 3.2 - k * 4.6, w = 2 + (top - y0) / (top - bot) * 9.5; x.strokeStyle = 'rgba(255,236,190,.55)'; x.lineWidth = 3; x.beginPath();
      for (let i = 0; i <= 30; i++) { const X = -w + i * 2 * w / 30, Y = y0 - .8 * Math.sin(i / 30 * Math.PI) - X * .12; i ? x.lineTo(txx(X), ty(Y)) : x.moveTo(txx(X), ty(Y)); } x.stroke();
      for (let i = 1; i < 30; i += 3) { const X = -w + i * 2 * w / 30, Y = y0 - .8 * Math.sin(i / 30 * Math.PI) - X * .12; x.fillStyle = ['#ffd36b', '#ff8fb1', '#9fd8ff', '#fff3d6'][(i + k) % 4]; x.beginPath(); x.arc(txx(X), ty(Y), 9, 0, 7); x.fill(); } }
    riso(x, starPath(txx(0), ty(top + .3), 1.5 * sx, .65 * sx), { base: '#ffd257', dark: '#e09a1f', light: '#fff5c4', box: [txx(-1.6), ty(top + 1.9), 3.2 * sx, 3.2 * sx] });
    const t = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), flatMat(tex(c, true))); m.renderOrder = 0; t.add(m);
    // м'які вогники, що мерехтять
    const glowM = glowTex([[0, 'rgba(255,236,190,.8)'], [1, 'rgba(255,236,190,0)']]); t.userData.twinkle = [];
    for (let k = 0; k < 26; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowM, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: .4 }));
      const y = top - 2 - rnd() * (top - bot - 3), w = 2 + (top - y) / (top - bot) * 9; s.position.set((rnd() * 2 - 1) * w * .85, y, .05); s.scale.setScalar(.9); t.add(s); t.userData.twinkle.push(s); }
    // місця для іграшок: на кінчиках гілок
    treeSlots = [];
    for (let k = 1; k < tiers; k++) { const yB = top - (k + 1) * (top - bot) / tiers + .6, wB = 3 + (k + 1) / tiers * 8.2, n = 2 + Math.floor(k * .8);
      for (let i = 0; i < n; i++) treeSlots.push([-wB * .78 + i * (wB * 1.56) / (n - 1 || 1) + (rnd() - .5) * .6, yB + (rnd() - .5) * .8]); }
    return t;
  }

  const ORN_FORCE = new URLSearchParams(location.search).get('orn');
  const dayKind = day => ORN_FORCE && ORN_KINDS[ORN_FORCE] ? ORN_FORCE : (day && day.teaser && ORN_KINDS[day.teaser.ornament]) ? day.teaser.ornament : KIND_LIST[((day && day.n || 1) - 1) % KIND_LIST.length];
  let treeFrom = [0, 0], treeTo = [0, 0];
  const ORN_NAMES = { ball: 'Скляна кулька', walnut: 'Золотий горіх', gingerstar: 'Імбирна зірка', icicle: 'Бурулька', mandarin: 'Мандаринка', snowglobe: 'Снігова куля', pinecone: 'Шишка', egg: 'Ювелірне яйце', iceheart: 'Крижане серце', chocolate: 'Шоколадна куля', paperstar: 'Паперова зірочка', bell: 'Скляний дзвіночок', gingerheart: 'Пряникове серце', crystalstar: 'Кришталева зірка' };
  if (GARLAND) document.body.classList.add('garland'); if (GLOSS) document.body.classList.add('gloss');
  if (GARLAND) { // перемикач сяйва
    const lab = document.createElement('label'); lab.className = 'ornsel glowsel'; lab.innerHTML = '<span>сяйво</span>';
    const sel = document.createElement('select'); for (const k in GLOWS) { const o = document.createElement('option'); o.value = k; o.textContent = GLOWS[k]; sel.appendChild(o); }
    sel.value = glowMode; sel.onchange = () => { glowMode = sel.value; try { localStorage.setItem('advent-glow', glowMode); } catch {} };
    lab.appendChild(sel); document.body.appendChild(lab);
  }
  if (FLAT) { // перемикач іграшки для перегляду прототипу
    const lab = document.createElement('label'); lab.className = 'ornsel'; lab.innerHTML = '<span>іграшка</span>';
    const sel = document.createElement('select'); KIND_LIST.forEach((k, i) => { const o = document.createElement('option'); o.value = k; o.textContent = `${i + 1}. ${ORN_NAMES[k]}`; sel.appendChild(o); });
    sel.value = ORN_FORCE && ORN_KINDS[ORN_FORCE] ? ORN_FORCE : 'disco';
    sel.onchange = () => { A.reset(); const u = new URL(location.href); u.searchParams.set('orn', sel.value); location.href = u.toString(); };
    lab.appendChild(sel); document.body.appendChild(lab);
  }

  // ================= Гірлянда: горизонтальний барабан з іграшками всіх 14 днів =================
  const GSP = 4.4, GY = 2.3, GS = .74, GN = 15, GCH = 10, GRW = 36, INTRO_LIFT = 1.5;   // крок, висота мотузки, масштаб іграшок
  let gPx = null, gPv = 0, gPa = 0, spinV0 = 0;   // швидкість і прискорення гачків гірлянди (для інерції іграшок)
  let garland = null, gHold = [], rowX = 0, rowV = 0, rowFrom = 0, rowTo = 0, gDrag = false, gVel = 0, gPrevV = 0, gLastX = 0, gLastT = 0;
  const MON = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
  function tagTex(day, opened, today) {
    const c = cv(160, 200), x = c.getContext('2d');
    const path = xx => { xx.moveTo(40, 14); xx.lineTo(120, 14); xx.lineTo(150, 50); xx.lineTo(150, 186); xx.lineTo(10, 186); xx.lineTo(10, 50); xx.closePath(); };
    riso(x, path, { base: today ? '#ffd257' : opened ? '#f6c9da' : '#fbf1de', dark: today ? '#e09a1f' : opened ? '#e48fb0' : '#e3cfa8', light: '#ffffff', box: [10, 14, 140, 172], n: .5 });
    x.fillStyle = '#17266f'; x.beginPath(); x.arc(80, 44, 9, 0, 7); x.fill();
    const [, m, d] = day.date.split('-').map(Number);
    x.fillStyle = today ? '#5a2a00' : '#2a3a8f'; x.textAlign = 'center';
    if (opened) { x.font = '700 70px Caveat, Cormorant, serif'; x.fillStyle = '#d8447e'; x.fillText('♥', 80, 140); }
    else { x.font = '700 78px Caveat, Cormorant, Georgia, serif'; x.fillText(String(d), 80, 132); x.font = '600 30px Caveat, Cormorant, Georgia, serif'; x.fillText(MON[m - 1], 80, 168); }
    return tex(c, true);
  }
  // відкритий день висить на гірлянді вже карткою: іграшку ж розбили
  function makeHangCard(d, L) {
    const p = new THREE.Group(), S = GLOSS ? .4 : .62, big = drawSquareFront(d), c = cv(512, Math.round(512 * CH / CW)); c.getContext('2d').drawImage(big, 0, 0, c.width, c.height);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(CWU * S, CHU * S), flatMat(tex(c, true))); m.position.y = -L - CHU * S / 2 + .06; m.rotation.z = (d.n % 3 - 1) * .035; p.add(m);
    const sm2 = o => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, toneMapped: false }, o));
    const st = new THREE.Mesh(new THREE.PlaneGeometry(.05, L + .1), sm2({ color: 0xe9cf8a })); st.position.set(0, -L / 2, -.01); p.add(st);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(.22, .36), sm2({ color: 0xc99a32 })); cl.position.set(0, -L + .02, .01); p.add(cl);
    p.userData = { frost: m, baseOp: 1, card: true, day: d, hookY: 0, extra: [st.material, cl.material] };
    return p;
  }
  // наскільки іграшка виступає над своїм гачком (серця, коник): щоб верх не заходив за мотузку
  const aboveCache = {};
  function ornAbove(kind) { if (kind in aboveCache) return aboveCache[kind];
    const C = ornCanvases(kind), d = C.full.getContext('2d').getImageData(0, 0, OW, OH).data; let top = OH;
    for (let y = 0; y < OH && top === OH; y++) for (let x = 0; x < OW; x += 2) if (d[(y * OW + x) * 4 + 3] > 60) { top = y; break; }
    return aboveCache[kind] = Math.max(0, (C.D.top - 48 - top) / OH * OHU * GS); }
  function makeGarland(day) {
    const g = new THREE.Group(), W = GRW * GSP, x0 = -3 * GSP;
    // мотузка з вогниками: провисає між гачками. Малюємо один період (4 гачки) у високій роздільності й повторюємо
    const ATT = GLOSS ? (window.ADVENT_ATTSW ? (localStorage.getItem('advent-att') || 'pegs') : (window.ADVENT_ATT ?? 'threads')) : '', TOPU = ATT === 'pegs' ? 1.25 : ATT === 'pins' ? .8 : 28 / 50;   // чим тримається гірлянда
    const SPX = 128, P4 = 4 * GSP, HU = TOPU + 84 / 50, c = cv(Math.round(P4 * SPX), Math.round(HU * SPX)), x = c.getContext('2d'), py = Y => TOPU * SPX + (GY - Y) * SPX;
    const ropeY = X => { const f = ((X / GSP) % 1 + 1) % 1; return GY - .5 * Math.sin(Math.PI * f) ** .8; };
    { const pts = []; for (let i = -8; i <= P4 * 40 + 8; i++) { const X = x0 + i / 40; pts.push([(X - x0) * SPX, py(ropeY(X))]); }
      const path = (dy = 0) => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b + dy) : x.moveTo(a, b + dy)); };
      x.lineCap = 'round'; x.lineJoin = 'round';
      path(1.5); x.strokeStyle = 'rgba(40,24,6,.55)'; x.lineWidth = 11; x.stroke();   // тінь знизу
      path(); x.strokeStyle = '#b8893a'; x.lineWidth = 9; x.stroke();
      path(); x.strokeStyle = '#e9cf8a'; x.lineWidth = 9; x.setLineDash([5, 6]); x.stroke(); x.setLineDash([]);   // скручений шнур: дві пасма
      x.strokeStyle = 'rgba(122,82,24,.75)'; x.lineWidth = 1.4; for (let k = 0; k < pts.length - 1; k += 2) { const [a, b] = pts[k], [a2, b2] = pts[k + 1], ang = Math.atan2(b2 - b, a2 - a) + 1; x.beginPath(); x.moveTo(a - Math.cos(ang) * 4.5, b - Math.sin(ang) * 4.5); x.lineTo(a + Math.cos(ang) * 4.5, b + Math.sin(ang) * 4.5); x.stroke(); }
      path(-2.2); x.strokeStyle = 'rgba(255,246,214,.75)'; x.lineWidth = 1.6; x.stroke(); }
    // ялинкові гілочки вздовж шнура: біля кожного вузлика пучок, між лампочками по одній. Малюємо з тим самим «насінням» на краях періоду, щоб не було шва
    const sprig = (sx, sy, ang, len, sd) => { let q = sd; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647);
      x.save(); x.translate(sx, sy); x.rotate(ang);
      x.strokeStyle = '#4a3016'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * .5, -len * .06, len, 0); x.stroke();   // гілочка
      for (let layer = 0; layer < 2; layer++) for (let t = .05; t < 1; t += .045) { const px = len * t, py = -len * .06 * 4 * t * (1 - t), nl = (9 + 9 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * (layer ? .8 : 1);
        for (const side of [-1, 1]) { const a2 = side * (.75 + r() * .3) - .25 * side * t, nx = px + Math.cos(a2) * nl * .35, ny = py + Math.sin(a2) * nl;
          x.strokeStyle = layer ? `rgb(${60 + r() * 30},${120 + r() * 40},${70 + r() * 30})` : `rgb(${16 + r() * 14},${58 + r() * 24},${34 + r() * 16})`; x.lineWidth = layer ? 1.3 : 2;
          x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); } }
      x.restore(); };
    const sprigsAt = off => { for (let k = 0; k <= 4; k++) { const hx = k * GSP * SPX + off, hy = py(GY), sd = 1 + (k % 4) * 977;
        sprig(hx - 4, hy + 2, Math.PI + .38, 64, sd); sprig(hx + 4, hy + 2, -.38, 64, sd + 11); sprig(hx - 2, hy + 4, Math.PI * .5 + .9, 40, sd + 23); sprig(hx + 2, hy + 4, Math.PI * .5 - .9, 40, sd + 37); }
      for (let k = 0; k < 4; k++) for (const f of [.125, .375, .625, .875]) { const X = x0 + (k + f) * GSP, bx = (X - x0) * SPX + off, by = py(ropeY(X)), d = (ropeY(X + .01) - ropeY(X - .01)) / .02;
        sprig(bx - 18, by + 1, -Math.atan(d) + (f < .5 ? .15 : -.15), 40, 7 + k * 131 + f * 1000); } };
    x.lineCap = 'round'; sprigsAt(0);
    const bulbs = [];
    for (let X = x0 + GSP / 4; X < x0 + W; X += GSP / 4) { { const f = ((X / GSP) % 1 + 1) % 1; if (Math.min(f, 1 - f) < .05) continue; } const col = ['#ffd36b', '#ff8fb1', '#9fd8ff', '#b8f0a0'][bulbs.length % 4];
      if (X < x0 + P4) { const bx = (X - x0) * SPX, by = py(ropeY(X)), r = .2 * SPX, h = .3 * SPX, cy = by + 8 + h + 2;
        // патрон: золотий циліндрик з рисками
        // кріплення: дріт обвиває шнур двома витками і тримає патрон на короткій скрученій ніжці
        x.lineCap = 'round'; x.strokeStyle = '#1f3a22'; x.lineWidth = 2.4; [-3, 3].forEach(o => { x.beginPath(); x.ellipse(bx + o, by - 1, 3.2, 7, o * .06, 0, 7); x.stroke(); });
        x.strokeStyle = 'rgba(160,210,150,.55)'; x.lineWidth = .9; [-3, 3].forEach(o => { x.beginPath(); x.ellipse(bx + o - .8, by - 2, 2.4, 5.5, o * .06, Math.PI * 1.1, Math.PI * 1.7); x.stroke(); });
        x.strokeStyle = '#1f3a22'; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, by + 5); x.lineTo(bx, by + 11); x.stroke();
        x.strokeStyle = 'rgba(150,200,140,.5)'; x.lineWidth = 1; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(bx - 1.5, by + 6 + k * 2); x.lineTo(bx + 1.5, by + 7 + k * 2); x.stroke(); }
        x.save(); x.translate(0, 8);
        const sg = x.createLinearGradient(bx - 9, 0, bx + 9, 0); sg.addColorStop(0, '#7a5a1c'); sg.addColorStop(.35, '#f3dc96'); sg.addColorStop(.6, '#c99a32'); sg.addColorStop(1, '#5e4312');
        x.fillStyle = sg; x.beginPath(); x.roundRect(bx - 9, by - 3, 18, 15, 3); x.fill(); x.strokeStyle = 'rgba(70,46,10,.6)'; x.lineWidth = 1.2; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(bx - 9, by + 2 + k * 4); x.lineTo(bx + 9, by + 2 + k * 4); x.stroke(); }
        // скляна лампочка: світлий центр, колір, темніший край, блиск і нитка розжарення
        const bg = x.createRadialGradient(bx - r * .25, cy - h * .2, 1, bx, cy, h * 1.05); bg.addColorStop(0, '#fffdf4'); bg.addColorStop(.35, col); bg.addColorStop(1, 'rgba(0,0,0,.35)');
        x.save(); x.beginPath(); x.moveTo(bx - 7, by + 10); x.bezierCurveTo(bx - r * 1.1, cy - h * .5, bx - r * 1.05, cy + h * .75, bx, cy + h); x.bezierCurveTo(bx + r * 1.05, cy + h * .75, bx + r * 1.1, cy - h * .5, bx + 7, by + 10); x.closePath();
        x.fillStyle = col; x.fill(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = bg; x.fill(); x.globalCompositeOperation = 'source-over'; x.restore();
        x.strokeStyle = 'rgba(255,250,230,.8)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(bx - 4, cy - h * .35); x.lineTo(bx - 2, cy); x.lineTo(bx + 2, cy - 4); x.lineTo(bx + 4, cy - h * .35); x.stroke();
        x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(bx - r * .45, cy - h * .25, r * .16, h * .3, -.25, 0, 7); x.fill(); x.restore(); }
      bulbs.push([X, ropeY(X) - .4 - 8 / SPX, col]); }
    if (ATT === 'pegs') {   // шпагат угорі і дерев'яні прищепки, що тримають гірлянду в кожній верхній точці
      const ty = py(GY) - .62 * SPX; x.lineCap = 'round';
      x.strokeStyle = 'rgba(40,24,6,.5)'; x.lineWidth = 6; x.beginPath(); x.moveTo(-10, ty + 3); x.lineTo(c.width + 10, ty + 3); x.stroke();
      x.strokeStyle = '#d8c39a'; x.lineWidth = 4.5; x.beginPath(); x.moveTo(-10, ty); x.lineTo(c.width + 10, ty); x.stroke();
      x.strokeStyle = 'rgba(120,96,60,.8)'; x.lineWidth = 1; for (let px = 0; px < c.width; px += 7) { x.beginPath(); x.moveTo(px, ty - 2); x.lineTo(px + 4, ty + 2); x.stroke(); }
      for (let k = 0; k <= 4; k++) { const bx = k * GSP * SPX, top = ty - 40, bot = py(GY) + 26;
        x.save(); x.translate(bx, 0); x.rotate((k % 2 ? 1 : -1) * .04);
        x.fillStyle = 'rgba(30,16,4,.45)'; x.beginPath(); x.roundRect(-13 + 4, top + 5, 26, bot - top, 6); x.fill();
        [-1, 1].forEach(sd => { const g2 = x.createLinearGradient(sd * 13, 0, 0, 0); g2.addColorStop(0, '#a8743c'); g2.addColorStop(.5, '#e2bd86'); g2.addColorStop(1, '#c79457');
          x.fillStyle = g2; x.beginPath(); x.moveTo(0, top); x.lineTo(sd * 12, top + 4); x.lineTo(sd * 13, bot - 10); x.quadraticCurveTo(sd * 12, bot, sd * 3, bot); x.lineTo(0, bot); x.closePath(); x.fill(); });
        x.strokeStyle = 'rgba(90,56,20,.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, top + 2); x.lineTo(0, bot); x.stroke();
        const sy = top + (bot - top) * .45, mg = x.createLinearGradient(0, sy - 6, 0, sy + 6); mg.addColorStop(0, '#f2f2f2'); mg.addColorStop(.5, '#8d8d94'); mg.addColorStop(1, '#d9d9de');
        x.fillStyle = mg; x.fillRect(-15, sy - 5, 30, 10); x.restore(); } }
    if (ATT === 'threads') {   // гірлянда підвішена на нитках згори, на кожному вузлику червоний бантик
      for (let k = 0; k <= 4; k++) { const bx = k * GSP * SPX, by = py(GY) - 20; x.save(); x.translate(bx, by); x.scale(1.15, 1.15);
        const red = (a, b) => { const g2 = x.createLinearGradient(0, a, 0, b); g2.addColorStop(0, '#ff5a6e'); g2.addColorStop(1, '#a3122a'); return g2; };
        x.fillStyle = red(-20, 40); [[-1], [1]].forEach(([sd]) => { x.beginPath(); x.moveTo(sd * 4, 2); x.quadraticCurveTo(sd * 16, 12, sd * 30, 16); x.lineTo(sd * 26, 22); x.quadraticCurveTo(sd * 12, 18, sd * 1, 6); x.closePath(); x.fill(); });
        [[-1], [1]].forEach(([sd]) => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(sd * 30, -26, sd * 38, 14, 0, 2); x.fill(); });
        x.fillStyle = '#c51f38'; x.beginPath(); x.ellipse(0, 1, 7, 8, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.ellipse(-14, -8, 6, 3, -.5, 0, 7); x.fill(); x.restore(); } }
    if (ATT === 'pins') {   // золоті цвяшки-кнопки з круглою голівкою: гірлянда накинута на них
      for (let k = 0; k <= 4; k++) { const bx = k * GSP * SPX, by = py(GY) - 6;
        x.fillStyle = 'rgba(20,10,2,.5)'; x.beginPath(); x.ellipse(bx + 6, by + 8, 23, 21, 0, 0, 7); x.fill();
        const pg = x.createRadialGradient(bx - 8, by - 9, 2, bx, by, 24); pg.addColorStop(0, '#fff6d0'); pg.addColorStop(.35, '#f0c85a'); pg.addColorStop(.8, '#a8741c'); pg.addColorStop(1, '#6e4a10');
        x.fillStyle = pg; x.beginPath(); x.arc(bx, by, 23, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(bx - 8, by - 9, 7, 4.5, -.6, 0, 7); x.fill(); } }
    const ropeG = new THREE.Group(); g.add(ropeG); g.userData.ropeG = ropeG;
    const rt = tex(c, true); rt.wrapS = THREE.RepeatWrapping; rt.repeat.x = W / P4; rt.anisotropy = 16; const rope = new THREE.Mesh(new THREE.PlaneGeometry(W, HU), flatMat(rt)); rope.position.set(x0 + W / 2, GY - HU / 2 + TOPU, -.05); rope.renderOrder = 0; ropeG.add(rope);
    if (ATT === 'threads') { const tm = new THREE.MeshBasicMaterial({ color: 0xe9cf8a, transparent: true, opacity: .75, toneMapped: false, depthWrite: false }); for (let k = 0; k <= W / GSP; k++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(.035, 14), tm); t.position.set(x0 + k * GSP, GY + 7, -.06); ropeG.add(t); } g.userData.extraMats = [tm]; }
    g.userData.bulbs = bulbs.map(([X, Y, col]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,255,255,1)'], [.22, 'rgba(255,250,235,.75)'], [.5, 'rgba(255,240,210,.25)'], [1, 'rgba(255,240,210,0)']]), color: new THREE.Color(col), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: .3 })); s.position.set(X, Y, .02); s.scale.setScalar(1.0); ropeG.add(s); return s; });
    g.userData.rope = rope;
    // ряд випадкових іграшок; сьогоднішня стоїть на місці chosenIdx (ілюзія випадковості)
    gHold = []; reelPacks = [];
    // кільце з 14 днів: кожна іграшка рівно один раз; відкриті дні висять картками
    const op = A.openedDays(), opened = new Set(op.map(d => d.n)), order = data.days.slice().sort(() => Math.random() - .5);
    const put = (d, idx) => { const j = order.findIndex(o => o.n === d.n); [order[idx], order[j]] = [order[j], order[idx]]; };
    const tmrwDay = null;   // тизер завтрашньої іграшки вимкнено: щодня має випадати ніби випадкова іграшка
    if (day) put(day, GCH); if (op.length) put(op[op.length - 1], GCH - 6); if (tmrwDay) put(tmrwDay, GCH - 5);   // сьогоднішня там, куди їде барабан; найновіша картка там, де стартує погляд
    const cardAt = new Map(); order.forEach((d, i) => { if (opened.has(d.n)) cardAt.set(i, op.find(o => o.n === d.n)); });
    const kinds = order.map(d => dayKind(d));
    kinds.forEach((kind, i) => {
      const X = i * GSP, L = Math.max(.25 + ((i * 37) % 5) * .22, cardAt.has(i) ? 0 : ornAbove(kind) + .45), hold = new THREE.Group(); hold.position.set(X, GY, .1 + i * .003); g.add(hold);
      if (cardAt.has(i)) { const p = makeHangCard(cardAt.get(i), L + .3); hold.add(p); hold.userData = { th: (Math.random() - .5) * .1, w: 0, L: L + 2, p, ph: i * 1.3, day: cardAt.get(i) }; gHold.push(hold); reelPacks.push(p); return; }
      const p = makeFlat(kind, false); p.scale.setScalar(GS); p.position.y = -L; hold.add(p);
      const st = p.userData.string; st.scale.y = (L / GS) / 14; st.position.y = (L / GS) / 2; if (GLOSS) st.position.z = -.16 / GS;   // ниточка ховається за шнур і бантик
      p.userData.baseOp = 1; p.userData.ph = i * 1.3;
      hold.userData = { th: (Math.random() - .5) * .1, w: 0, L: L + 1.6, p, ph: i * 1.3 };
      gHold.push(hold); reelPacks.push(p);
      if (tmrwDay && order[i] && order[i].n === tmrwDay.n) { g.userData.tmrw = gHold.length - 1;
        const gw = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,236,190,1)'], [.35, 'rgba(255,200,150,.45)'], [1, 'rgba(255,180,140,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
        gw.position.set(0, -L - OHU * GS * .45, -.3); gw.scale.setScalar(5.5); hold.add(gw); hold.userData.glow = gw; }
    });
    return g;
  }

  // ================= Квадратні картки (гірлянда): рамка, панель, мотиви в кутах =================
  const SQ_PAL = [ // рамка, панель, мотиви, чорнило
    ['#2f7d4f', '#f6ead2', '#f29ac0', '#1d4a31'],
    ['#f29ac0', '#2f7d4f', '#f3c34a', '#f6ead2'],
    ['#e3b23c', '#161616', '#f29ac0', '#f6ead2'],
    ['#161616', '#f29ac0', '#f3c34a', '#161616'],
    ['#c8364a', '#f6ead2', '#2f7d4f', '#7a1f2c'],
    ['#2f7d4f', '#e3b23c', '#f6ead2', '#161616'],
    ['#f6ead2', '#c8364a', '#f3c34a', '#f6ead2'],
  ];
  const SQ_BACK = { stars: ['#161616', '#2f7d4f', '#f3c34a', '#f6ead2'], harlequin: ['#c8364a', '#161616', '#f29ac0', '#f6ead2'], pink: ['#2f7d4f', '#f29ac0', '#f6ead2', '#c8364a'] };
  const SQB = 118, SQR = 92;   // ширина рамки, радіус вирізів у кутах панелі
  function sqPanel(x) { const a = SQB, b = CW - SQB, c = CH - SQB, r = SQR;
    x.moveTo(a + r, a); x.lineTo(b - r, a); x.arc(b, a, r, Math.PI, Math.PI / 2, true); x.lineTo(b, c - r); x.arc(b, c, r, -Math.PI / 2, Math.PI, true);
    x.lineTo(a + r, c); x.arc(a, c, r, 0, -Math.PI / 2, true); x.lineTo(a, a + r); x.arc(a, a, r, Math.PI / 2, 0, true); x.closePath(); }
  function motif(x, kind, cx, cy, s, col, ink) {
    x.save(); x.translate(cx, cy);
    if (kind === 'snow') { x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = s * .09;
      for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s * .48); x.moveTo(0, -s * .3); x.lineTo(-s * .13, -s * .42); x.moveTo(0, -s * .3); x.lineTo(s * .13, -s * .42); x.moveTo(0, -s * .16); x.lineTo(-s * .1, -s * .25); x.moveTo(0, -s * .16); x.lineTo(s * .1, -s * .25); x.stroke(); x.restore(); }
      x.fillStyle = col; x.beginPath(); x.arc(0, 0, s * .07, 0, 7); x.fill(); }
    else if (kind === 'holly') { const leaf = (a) => xx => { xx.save(); xx.rotate(a); xx.moveTo(0, 0); for (let k = 0; k <= 4; k++) { const t = k / 4; xx.quadraticCurveTo(s * (.12 + t * .05), -s * (t * .5 + .06), s * .02, -s * (t + .125) * .5); } xx.lineTo(0, -s * .56);
        for (let k = 4; k >= 0; k--) { const t = k / 4; xx.quadraticCurveTo(-s * (.12 + t * .05), -s * (t * .5 + .06), -s * .02, -s * t * .5); } xx.restore(); };
      const box = [-s * .6, -s * .6, s * 1.2, s * 1.2];
      riso(x, leaf(-.9), { base: col, dark: 'rgba(0,0,0,.25)', light: 'rgba(255,255,255,.35)', box, n: .5 }); riso(x, leaf(.9), { base: col, dark: 'rgba(0,0,0,.25)', light: 'rgba(255,255,255,.35)', box, n: .5 });
      [[-.08, .02], [.09, .03], [0, .14]].forEach(([dx, dy]) => riso(x, circ(dx * s, dy * s, s * .09), { base: ink, dark: 'rgba(0,0,0,.3)', light: 'rgba(255,255,255,.5)', box: [dx * s - s * .1, dy * s - s * .1, s * .2, s * .2], n: .6 })); }
    else if (kind === 'tree') { const p = xx => { xx.moveTo(0, -s * .5); xx.lineTo(s * .22, -s * .15); xx.lineTo(s * .12, -s * .15); xx.lineTo(s * .34, s * .22); xx.lineTo(-s * .34, s * .22); xx.lineTo(-s * .12, -s * .15); xx.lineTo(-s * .22, -s * .15); xx.closePath(); };
      riso(x, p, { base: col, dark: 'rgba(0,0,0,.25)', light: 'rgba(255,255,255,.35)', box: [-s * .4, -s * .55, s * .8, s * .8], n: .5 }); x.fillStyle = ink; x.fillRect(-s * .05, s * .22, s * .1, s * .12); }
    else { starPath(0, 0, s * .5, s * .14, 4, -Math.PI / 2, .05)(x); x.fillStyle = col; x.fill(); }
    x.restore();
  }
  function sqFrame(x, [bd, pn, ac, ink], seedN) {
    riso(x, xx => xx.rect(0, 0, CW, CH), { base: bd, dark: 'rgba(0,0,0,.22)', light: 'rgba(255,255,255,.18)', box: [0, 0, CW, CH], n: .35 });
    riso(x, sqPanel, { base: pn, dark: 'rgba(0,0,0,.14)', light: 'rgba(255,255,255,.22)', box: [SQB, SQB, CW - 2 * SQB, CH - 2 * SQB], n: .3 });
    const kinds = [['snow', 'holly', 'holly', 'snow'], ['tree', 'star', 'star', 'tree'], ['holly', 'snow', 'snow', 'holly']][seedN % 3];
    [[SQB, SQB], [CW - SQB, SQB], [SQB, CH - SQB], [CW - SQB, CH - SQB]].forEach(([cx, cy], i) => motif(x, kinds[i], cx, cy, 130, ac, ink === pn ? bd : (ac === ink ? bd : ink)));
    // крапочки по рамці
    x.fillStyle = ac; x.globalAlpha = .8; for (let i = 0; i < 9; i++) { const t = .25 + i * .0625; [[t * CW, SQB / 2 + 2], [t * CW, CH - SQB / 2 - 2]].forEach(([px, py]) => { if (Math.abs(px - CW / 2) < (GLOSS ? 250 : 150)) return; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); }); [[SQB / 2, t * CH], [CW - SQB / 2, t * CH]].forEach(([px, py]) => { x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); }); } x.globalAlpha = 1;
  }
  function wrapBal(x, t, W) { const n = wrapText(x, t, W).length; let best = wrapText(x, t, W); for (let w = W - 20; w > W * .5; w -= 20) { const l = wrapText(x, t, w); if (l.length > n) break; best = l; } return best; }   // рівні рядки, без «висячих» слів
  function wrapText(x, text, maxW) { const out = []; let line = ''; for (const w of String(text).split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
  // ================= Хибні ілюстрації: упаковка у формі чогось великого, а всередині — зовсім інше =================
  // кожна функція малює чорний силует у полотні 600×420
  const DECOYS3 = [
    x => { x.lineCap = 'round'; x.lineJoin = 'round'; [[150, 300], [450, 300]].forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, 98, 0, 7); x.fill(); }); x.lineWidth = 36;   // велосипед
      x.beginPath(); x.moveTo(150, 300); x.lineTo(265, 180); x.lineTo(405, 180); x.lineTo(450, 300); x.moveTo(265, 180); x.lineTo(305, 300); x.lineTo(150, 300); x.moveTo(305, 300); x.lineTo(405, 180); x.stroke();
      x.lineWidth = 30; x.beginPath(); x.moveTo(225, 140); x.lineTo(295, 140); x.moveTo(400, 180); x.lineTo(420, 120); x.lineTo(470, 115); x.stroke(); },
    x => { x.beginPath(); x.moveTo(60, 195); x.lineTo(370, 195); x.bezierCurveTo(470, 195, 470, 150, 530, 165); x.quadraticCurveTo(575, 180, 565, 235); x.lineTo(560, 275); x.lineTo(60, 275); x.closePath(); x.fill();   // рояль
      x.beginPath(); x.moveTo(75, 192); x.lineTo(470, 45); x.lineTo(492, 62); x.lineTo(115, 196); x.closePath(); x.fill(); x.lineWidth = 12; x.beginPath(); x.moveTo(330, 195); x.lineTo(372, 100); x.stroke();
      x.fillRect(25, 222, 60, 28); [[78, 120], [488, 120], [300, 105]].forEach(([lx, lh]) => x.fillRect(lx, 268, 28, lh)); x.fillRect(285, 368, 58, 14); },
    x => { x.beginPath(); x.ellipse(330, 280, 170, 100, -.1, 0, 7); x.fill(); x.lineCap = 'round'; x.lineWidth = 52; x.beginPath(); x.moveTo(210, 250); x.quadraticCurveTo(150, 170, 175, 85); x.stroke();   // гуска
      x.beginPath(); x.arc(185, 80, 46, 0, 7); x.fill(); x.beginPath(); x.moveTo(140, 70); x.lineTo(80, 92); x.lineTo(145, 105); x.fill(); x.lineWidth = 14; x.beginPath(); x.moveTo(300, 370); x.lineTo(290, 410); x.moveTo(360, 370); x.lineTo(370, 410); x.stroke(); },
    x => { [[300, 130, 82], [232, 66, 36], [368, 66, 36], [300, 290, 118], [180, 240, 42], [420, 240, 42], [230, 385, 48], [370, 385, 48]].forEach(([cx, cy, r]) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }); },   // ведмідь
    x => { x.beginPath(); x.moveTo(40, 300); x.lineTo(60, 240); x.lineTo(200, 215); x.lineTo(270, 150); x.lineTo(420, 150); x.lineTo(480, 215); x.lineTo(565, 235); x.lineTo(570, 300); x.closePath(); x.fill();   // спорткар
      [[150, 305], [460, 305]].forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, 58, 0, 7); x.fill(); }); },
    x => { x.beginPath(); x.roundRect(105, 80, 390, 190, 34); x.fill(); x.beginPath(); x.roundRect(95, 235, 410, 100, 22); x.fill(); x.beginPath(); x.roundRect(35, 165, 105, 195, 48); x.fill(); x.beginPath(); x.roundRect(460, 165, 105, 195, 48); x.fill();   // диван
      [[70, 355], [508, 355], [160, 330], [418, 330]].forEach(([lx, ly]) => x.fillRect(lx, ly, 22, 50)); x.globalCompositeOperation = 'destination-out'; x.lineWidth = 9; x.beginPath(); x.moveTo(300, 95); x.lineTo(300, 225); x.moveTo(140, 240); x.lineTo(460, 240); x.moveTo(300, 248); x.lineTo(300, 325); x.stroke(); x.globalCompositeOperation = 'source-over'; },
    x => { x.beginPath(); x.ellipse(300, 200, 78, 175, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(230, 250); x.lineTo(160, 380); x.lineTo(250, 340); x.closePath(); x.fill(); x.beginPath(); x.moveTo(370, 250); x.lineTo(440, 380); x.lineTo(350, 340); x.closePath(); x.fill();   // ракета
      x.beginPath(); x.moveTo(265, 360); x.lineTo(300, 415); x.lineTo(335, 360); x.fill(); },
    x => { x.beginPath(); x.ellipse(300, 235, 140, 178, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(300, 62, 70, 40, 0, Math.PI, 0); x.fill(); x.beginPath(); x.moveTo(330, 30); x.lineTo(345, 0); x.lineTo(365, 34); x.fill();   // яйце динозавра, що тріснуло
      x.globalCompositeOperation = 'destination-out'; x.lineWidth = 12; x.lineJoin = 'miter'; x.beginPath(); x.moveTo(150, 140); [[190, 175], [225, 125], [265, 180], [300, 120], [340, 178], [380, 128], [415, 172], [450, 140]].forEach(([a, b]) => x.lineTo(a, b)); x.stroke();
      [[230, 300, 22], [360, 260, 16], [310, 350, 18], [250, 215, 12], [390, 340, 13]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); x.globalCompositeOperation = 'source-over'; },
    x => { x.fillRect(110, 170, 380, 230); [[60, 120, 110, 280], [430, 120, 110, 280], [240, 80, 120, 320]].forEach(([tx, ty, tw, th]) => { x.fillRect(tx, ty, tw, th); for (let i = 0; i < 3; i++) x.fillRect(tx + i * tw / 2.5, ty - 30, tw / 5, 32); });   // замок
      [[115, 90], [485, 90], [300, 50]].forEach(([cx, cy]) => { x.beginPath(); x.moveTo(cx - 60, cy + 2); x.lineTo(cx, cy - 70); x.lineTo(cx + 60, cy + 2); x.fill(); }); },
    x => { [[205, 20, -.12, 1], [395, 30, .1, -1]].forEach(([sx, sy, a, f]) => { x.save(); x.translate(sx, sy); x.rotate(a); x.scale(f, 1);   // гора шкарпеток
        x.beginPath(); x.roundRect(-50, 0, 100, 290, 18); x.fill(); x.beginPath(); x.roundRect(-50, 215, 200, 105, 52); x.fill(); x.beginPath(); x.arc(-8, 268, 52, 0, 7); x.fill();
        x.globalCompositeOperation = 'destination-out'; x.fillRect(-60, 52, 120, 10); x.fillRect(-60, 72, 120, 7); x.globalCompositeOperation = 'source-over'; x.restore(); }); },
    x => { x.beginPath(); x.arc(300, 160, 150, 0, 7); x.fill(); x.beginPath(); x.moveTo(170, 230); x.lineTo(250, 340); x.lineTo(350, 340); x.lineTo(430, 230); x.fill(); x.fillRect(245, 330, 110, 80); },   // повітряна куля
    x => { x.beginPath(); x.ellipse(330, 240, 180, 120, 0, 0, 7); x.fill(); x.beginPath(); x.arc(160, 190, 85, 0, 7); x.fill(); x.lineCap = 'round'; x.lineWidth = 46; x.beginPath(); x.moveTo(110, 230); x.quadraticCurveTo(80, 330, 120, 380); x.stroke();   // слон
      [[200, 320], [290, 330], [380, 330], [460, 320]].forEach(([lx, ly]) => x.fillRect(lx, ly, 50, 85)); },
    x => { x.beginPath(); x.moveTo(40, 290); x.lineTo(560, 290); x.lineTo(480, 380); x.lineTo(110, 380); x.closePath(); x.fill(); x.fillRect(290, 40, 14, 260);   // яхта
      x.beginPath(); x.moveTo(280, 50); x.lineTo(280, 270); x.lineTo(120, 270); x.closePath(); x.fill(); x.beginPath(); x.moveTo(315, 70); x.lineTo(315, 270); x.lineTo(470, 270); x.closePath(); x.fill(); },
    x => { x.beginPath(); x.moveTo(60, 200); x.lineTo(540, 200); x.quadraticCurveTo(540, 360, 400, 360); x.lineTo(200, 360); x.quadraticCurveTo(60, 360, 60, 200); x.fill(); x.fillRect(110, 350, 30, 50); x.fillRect(460, 350, 30, 50);   // ванна
      x.lineWidth = 22; x.lineCap = 'round'; x.beginPath(); x.moveTo(500, 200); x.lineTo(500, 90); x.lineTo(440, 90); x.stroke(); },
    x => { x.beginPath(); x.moveTo(60, 250); x.bezierCurveTo(60, 120, 230, 95, 340, 130); x.bezierCurveTo(420, 155, 450, 230, 470, 262); x.bezierCurveTo(500, 230, 530, 170, 575, 160); x.bezierCurveTo(560, 215, 545, 255, 510, 290); x.bezierCurveTo(545, 320, 565, 360, 570, 395);   // кит
      x.bezierCurveTo(520, 380, 485, 345, 462, 310); x.bezierCurveTo(400, 370, 260, 385, 160, 360); x.bezierCurveTo(95, 345, 60, 310, 60, 250); x.closePath(); x.fill();
      x.lineCap = 'round'; x.lineWidth = 16; x.beginPath(); x.moveTo(210, 112); x.quadraticCurveTo(205, 70, 215, 40); x.moveTo(210, 100); x.quadraticCurveTo(170, 70, 150, 55); x.moveTo(212, 100); x.quadraticCurveTo(250, 68, 275, 58); x.stroke();
      x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(150, 215, 13, 0, 7); x.fill(); x.lineWidth = 9; x.beginPath(); x.moveTo(75, 270); x.quadraticCurveTo(150, 300, 250, 285); x.stroke(); x.globalCompositeOperation = 'source-over'; },
  ];
  // справжні подарунки дня, силуети 600×420 (той самий порядок, що й дні). Впізнаються з самого обрису, без внутрішніх деталей
  const tkt = (x, w, h, r) => { x.moveTo(-w / 2, -h / 2); x.lineTo(w / 2, -h / 2); x.lineTo(w / 2, -r); x.arc(w / 2, 0, r, -Math.PI / 2, Math.PI / 2, true); x.lineTo(w / 2, h / 2); x.lineTo(-w / 2, h / 2); x.lineTo(-w / 2, r); x.arc(-w / 2, 0, r, Math.PI / 2, -Math.PI / 2, true); x.closePath(); };
  const GIFTS3 = [__ART__]; const GIFT_FOCUS = [__FOCUS__];
  const DECOY_LIST = window.ADVENT_DECOYS ? DECOYS3 : GIFTS3;   // на картці — сам подарунок дня (хибні ілюстрації лишаються як опція)
  const DECOY_STYLE = window.ADVENT_DECOY || 'rays';   // 'cut' — вирізаний силует з акварельним градієнтом; 'rays' — силует на променях; 'wrap' — у обгортці
  // подарунок — суцільний силует без деталей: заливаємо все, куди не дістати ззовні
  function solidify(c) { const W = c.width, H = c.height, g = c.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data, out = new Uint8Array(W * H), st = [];
    const push = i => { if (!out[i] && d[i * 4 + 3] < 128) { out[i] = 1; st.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (st.length) { const i = st.pop(), x = i % W, y = (i - x) / W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W); }
    for (let i = 0; i < W * H; i++) if (!out[i]) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c; }
  function decoyMask(n) { const c = cv(600, 420), g = c.getContext('2d');
    if (DECOY_LIST === GIFTS3) { const pd = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalCompositeOperation');   // вирізи-деталі не робимо: лише силует
      Object.defineProperty(g, 'globalCompositeOperation', { get() { return pd.get.call(g); }, set(v) { pd.set.call(g, v === 'destination-out' ? 'source-atop' : v); } }); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; DECOY_LIST[(n - 1) % DECOY_LIST.length](g); return c; }
  function drawDecoyStyled(x, n, cx, cy, w, pal, style) {
    const [bd, pn, ac, ink] = pal, h = w * 420 / 600, M = decoyMask(n), X0 = cx - w / 2, Y0 = cy - h / 2;
    if (style === 'cut') {
      // акварель, що просвічує крізь виріз
      const WC = [['#7fb2d9', '#f08a6c', '#f3c34a'], ['#f29ac0', '#7fb2d9', '#f6d38a'], ['#f08a6c', '#f29ac0', '#9fd0b0'], ['#9fd0b0', '#7fb2d9', '#f29ac0']][n % 4];
      const c = cv(600, 420), g = c.getContext('2d'); g.drawImage(M, 0, 0); g.globalCompositeOperation = 'source-in';
      const lg = g.createLinearGradient(0, 0, 600, 420 * (n % 2 ? .4 : 1)); lg.addColorStop(0, WC[0]); lg.addColorStop(.55, WC[1]); lg.addColorStop(1, WC[2]); g.fillStyle = lg; g.fillRect(0, 0, 600, 420);
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 26; i++) { const bx = rnd() * 600, by = rnd() * 420, r = 30 + rnd() * 90, rg = g.createRadialGradient(bx, by, 0, bx, by, r); const col = rnd() < .5 ? 'rgba(255,255,255,' : 'rgba(120,60,60,'; rg.addColorStop(0, col + (.12 + rnd() * .14) + ')'); rg.addColorStop(1, col + '0)'); g.fillStyle = rg; g.fillRect(bx - r, by - r, 2 * r, 2 * r); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.12)'; g.fillRect(rnd() * 600, rnd() * 420, 2, 2); }   // фактура паперу
      // тінь від краю паперу всередині вирізу (зверху-зліва) і світла кромка (знизу-справа)
      const sh = cv(600, 420), s2 = sh.getContext('2d'); s2.drawImage(M, 0, 0); s2.globalCompositeOperation = 'destination-out'; s2.drawImage(M, 7, 9); s2.globalCompositeOperation = 'source-in'; s2.fillStyle = 'rgba(40,20,20,.55)'; s2.fillRect(0, 0, 600, 420);
      g.globalCompositeOperation = 'source-atop'; g.filter = 'blur(3px)'; g.drawImage(sh, 0, 0); g.filter = 'none';
      const hl = cv(600, 420), h2 = hl.getContext('2d'); h2.drawImage(M, 0, 0); h2.globalCompositeOperation = 'destination-out'; h2.drawImage(M, -2, -3); h2.globalCompositeOperation = 'source-in'; h2.fillStyle = 'rgba(255,255,255,.7)'; h2.fillRect(0, 0, 600, 420);
      x.drawImage(c, X0, Y0, w, h); x.drawImage(hl, X0, Y0, w, h);
      // кілька маленьких вирізаних ромбиків-іскорок довкола
      x.fillStyle = WC[1]; [[-.44, -.36], [.42, -.42], [.47, .1], [-.48, .18], [.05, -.52]].forEach(([dx, dy], i) => { const px = cx + dx * w, py = cy + dy * h, r = 9 + (i % 2) * 5; x.beginPath(); x.moveTo(px, py - r * 1.5); x.lineTo(px + r * .7, py); x.lineTo(px, py + r * 1.5); x.lineTo(px - r * .7, py); x.closePath(); x.fill(); }); x.beginPath();
      return;
    }
    if (style === 'rays') {
      // промені займають верх самої панелі: та сама форма з вирізаними кутами, з відступом m, знизу пряма межа
      const m = 26, A = SQB, B = CW - SQB, R = SQR + m, e = A + m, k = Math.sqrt(R * R - m * m), as = Math.asin(m / R), yb = cy + h / 2 + 34;
      const region = xx => { xx.moveTo(A + k, e); xx.lineTo(B - k, e); xx.arc(B, A, R, Math.PI - as, Math.PI / 2 + as, true); xx.lineTo(B - m, yb); xx.lineTo(A + m, yb); xx.lineTo(A + m, A + k); xx.arc(A, A, R, Math.PI / 2 - as, as, true); xx.closePath(); };
      // межі силуету, щоб поставити «?» впритул
      const md = M.getContext('2d').getImageData(0, 0, 600, 420).data; let bx0 = 600, bx1 = 0, by0 = 420, by1 = 0;
      for (let yy = 0; yy < 420; yy += 3) for (let xx = 0; xx < 600; xx += 3) if (md[(yy * 600 + xx) * 4 + 3] > 100) { if (xx < bx0) bx0 = xx; if (xx > bx1) bx1 = xx; if (yy < by0) by0 = yy; if (yy > by1) by1 = yy; }
      const GZ = window.ADVENT_DECOYS ? 1 : (window.ADVENT_ZOOM || 1), F = window.ADVENT_DECOYS ? [.5, .5] : (GIFT_FOCUS[(n - 1) % GIFT_FOCUS.length] || [.5, .5]);   // подарунок: великий план шматочка, щоб треба було вгадувати
      const ws = w * .86 * GZ, sc = ws / 600, hs = 420 * sc, ox = cx - 46, sx = ox - (bx0 + (bx1 - bx0) * (GZ > 1 ? F[0] : .5)) * sc, sy = cy - (by0 + (by1 - by0) * (GZ > 1 ? F[1] : .5)) * sc + 6;
      const c1 = pn === '#161616' ? '#2b2b2b' : pn, c2 = ac === pn ? bd : ac;
      x.save(); x.beginPath(); region(x); x.clip(); x.fillStyle = c2; x.fillRect(0, 0, CW, CH);
      x.fillStyle = c1; for (let i = 0; i < 48; i++) { const a0 = i / 48 * Math.PI * 2, a1 = a0 + Math.PI / 48 * (.6 + .5 * ((i * 7) % 5) / 5); x.beginPath(); x.moveTo(ox, cy); x.lineTo(ox + Math.cos(a0) * 900, cy + Math.sin(a0) * 900); x.lineTo(ox + Math.cos(a1) * 900, cy + Math.sin(a1) * 900); x.closePath(); x.fill(); }
      const rg = x.createRadialGradient(ox, cy, 0, ox, cy, 380); rg.addColorStop(0, 'rgba(255,255,255,.85)'); rg.addColorStop(.45, 'rgba(255,255,255,.25)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = rg; x.fillRect(0, 0, CW, CH);
      x.restore(); x.beginPath();
      x.strokeStyle = c2; x.lineWidth = 6; x.beginPath(); x.moveTo(A + m, yb + 14); x.lineTo(B - m, yb + 14); x.stroke(); x.beginPath();
      const s = cv(600, 420), g = s.getContext('2d'); g.drawImage(M, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#f6ead2'; g.fillRect(0, 0, 600, 420);
      x.save(); if (GZ > 1) { x.beginPath(); region(x); x.clip(); } x.drawImage(s, sx + 9 * GZ, sy + 9 * GZ, ws, hs);
      g.fillStyle = '#1f3f7a'; g.fillRect(0, 0, 600, 420); x.drawImage(s, sx, sy, ws, hs); x.restore();
      // великий сміливий «?» одразу біля силуету
      const qx = Math.min(B - m - 70, sx + bx1 * sc + 62), qy = Math.max(e + 110, sy + by0 * sc + 70);
      x.save(); x.translate(qx, qy); x.rotate(.16); x.font = '400 240px Lobster, "Playfair Display", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.lineWidth = 34; x.strokeStyle = '#f6ead2'; x.strokeText('?', 6, 6); x.lineWidth = 20; x.strokeStyle = '#1f3f7a'; x.strokeText('?', 0, 0); x.fillStyle = '#f3c34a'; x.fillText('?', 0, 0); x.restore(); x.beginPath();
      return;
    }
    drawDecoy(x, n, cx, cy, w, pal);
  }
  function drawDecoy(x, n, cx, cy, w, pal) {
    const [bd, pn, ac, ink] = pal, c = cv(600, 420), g = c.getContext('2d'); g.fillStyle = '#000'; g.strokeStyle = '#000'; DECOY_LIST[(n - 1) % DECOY_LIST.length](g);
    // обгортковий папір усередині силуету
    g.globalCompositeOperation = 'source-in'; const paper = ac === pn ? bd : ac, stripe = paper === '#f6ead2' ? '#c8364a' : '#f6ead2';
    g.fillStyle = paper; g.fillRect(0, 0, 600, 420); g.globalCompositeOperation = 'source-atop'; g.fillStyle = stripe; const kind = n % 3;
    if (kind === 0) { g.save(); g.translate(300, 210); g.rotate(-.6); for (let i = -20; i < 20; i++) g.fillRect(i * 44, -500, 18, 1000); g.restore(); }
    else if (kind === 1) { for (let yy = 0; yy < 420; yy += 36) for (let xx = (yy / 36 % 2) * 18; xx < 600; xx += 36) { g.beginPath(); g.arc(xx, yy, 7, 0, 7); g.fill(); } }
    else for (let yy = 0; yy < 420; yy += 54) for (let xx = (yy / 54 % 2) * 27; xx < 600; xx += 54) { starPath(xx, yy, 12, 4, 4, -Math.PI / 2, .05)(g); g.fill(); g.beginPath(); }
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.18)'; g.fillRect(rnd() * 600, rnd() * 420, 2.2, 2.2); }   // ризо-зерно
    const rib = paper === '#f3c34a' || paper === '#e3b23c' ? '#c8364a' : paper === '#c8364a' ? '#f3c34a' : '#e9b949'; g.fillStyle = rib; g.fillRect(282, 0, 36, 420); g.fillRect(0, 196, 600, 30);   // стрічка хрестом
    g.globalCompositeOperation = 'source-over';
    // бант
    g.fillStyle = rib; [[-1], [1]].forEach(([s]) => { g.beginPath(); g.ellipse(300 + s * 44, 210 - 16, 46, 26, s * .5, 0, 7); g.fill(); }); g.beginPath(); g.arc(300, 210, 18, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(300, 214, 10, 0, 7); g.fill();
    const h = w * 420 / 600; x.save(); x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); x.ellipse(cx, cy + h / 2 - 6, w * .36, 16, 0, 0, 7); x.fill(); x.restore();
    x.drawImage(c, cx - w / 2, cy - h / 2, w, h);
  }
  function drawSquareFront(day) {
    const c = cv(CW, CH), x = c.getContext('2d'), s = day.secret || {}, pal = SQ_PAL[(day.n - 1) % SQ_PAL.length], [bd, pn, ac, ink] = pal;
    const sd = seed; seed = 100 + day.n * 31; sqFrame(x, pal, day.n); seed = sd;
    // верхня смужка: маленькі літери; нижня: дата великим числом
    const [, m, d] = (day.date || '2026-12-20').split('-').map(Number);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = ac === bd ? pn : ac;
    const mon = ['січня', '', '', '', '', '', '', '', '', '', '', 'грудня'][m - 1];
    if (GLOSS) { const lum = h => { const v = [1, 3, 5].map(i => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + .05) / (Math.min(A, B) + .05); };
      x.fillStyle = [ac, pn, ink, '#f6ead2', '#161616'].find(c => c !== bd && cr(c, bd) > 2.6) || '#f6ead2'; }
    if (GLOSS) {   // 3D: Unbounded для шапки й дати, вміщаємо між кутовими мотивами
      x.font = '400 28px "Yeseva One", Georgia, serif'; x.letterSpacing = '8px'; x.fillText('ДЛЯ ТАНІ', CW / 2 + 4, SQB / 2 + 2);
      let ds = 58; x.letterSpacing = '4px'; do { x.font = `400 ${ds}px "Yeseva One", Georgia, serif`; ds -= 2; } while (x.measureText(d + ' ' + mon.toUpperCase()).width > CW - 2 * (SQB + SQR) - 40 && ds > 26);
      x.fillText(d + ' ' + mon.toUpperCase(), CW / 2 + 1.5, CH - SQB / 2 + 2); x.letterSpacing = '0px';
    } else {
    x.font = '700 30px Oswald, "Geist Mono", sans-serif'; x.letterSpacing = '6px'; x.fillText('ДЛЯ ТАНІ', CW / 2, SQB / 2 + 4); x.letterSpacing = '0px';
    x.font = '700 92px Caveat, Cormorant, Georgia, serif'; x.fillText(d + ' ' + mon, CW / 2, CH - SQB / 2 + 4); }
    // текст у панелі: сама інструкція, по центру, без заголовка; кроки розділені зірочками
    const hint = s.hint, W = CW - 2 * (SQB + 64); x.fillStyle = ink; x.textAlign = 'center';
    const paras = (hint ? (hint.steps || []) : [s.flavor || s.name || '']).map(t => String(t).replace(/ —/g, '\u00a0—'));
    // 3D: зверху хибна ілюстрація (упаковка у формі чогось величезного), текст під нею
    let top = SQB + 45, bot = CH - SQB - 45;
    if (GLOSS) { const dw = 680; drawDecoyStyled(x, day.n, CW / 2, SQB + 70 + dw * 420 / 600 / 2, dw, pal, day._decoy || DECOY_STYLE); top = SQB + 70 + dw * 420 / 600 + 78; bot = CH - SQB - 60; }
    const FONT = f => GLOSS ? `400 ${f}px Kurale, Georgia, serif` : `500 ${f}px Caveat, Cormorant, Georgia, serif`, LHK = GLOSS ? 1.24 : 1.08;
    let fs = GLOSS ? 60 : 64, lines, th; const sepH = GLOSS ? 46 : 54;
    do { x.font = FONT(fs); lines = paras.map(t => GLOSS ? wrapBal(x, t, W) : wrapText(x, t, W)); th = lines.reduce((a, l) => a + l.length * fs * LHK, 0) + (paras.length - 1) * sepH; fs -= 2; } while (th > bot - top && fs > 26);
    fs += 2; const lh = fs * LHK; let y = (top + bot) / 2 - th / 2 + lh / 2;
    lines.forEach((ls, i) => {
      if (i) { const cy = y - lh / 2 + sepH / 2; x.fillStyle = ac === pn ? bd : ac; starPath(CW / 2, cy, 13, 4, 4, -Math.PI / 2, .05)(x); x.fill(); y += sepH; }
      x.fillStyle = ink; x.font = FONT(fs); ls.forEach(l => { x.fillText(l, CW / 2, y); y += lh; });
    });
    return c;
  }
  // сорочки: у кожного дня свій геометричний візерунок і своя палітра (ризо)
  function sqBacks() { return [
    ['stars', '#1f5c3c', '#f6ead2', '#f3c34a'], ['harlequin', '#c8364a', '#f29ac0', '#f6ead2', '#f3c34a'], ['trees', '#f29ac0', '#2f7d4f', '#f6ead2', '#c8364a'],
    ['dots', '#161616', '#f29ac0', '#f3c34a'], ['candy', '#f6ead2', '#c8364a', '#2f7d4f'], ['gingham', '#2f7d4f', '#f6ead2', '#c8364a'],
    ['stars', '#c8364a', '#f29ac0', '#f6ead2'], ['harlequin', '#1f5c3c', '#2f7d4f', '#f3c34a', '#f6ead2'], ['trees', '#161616', '#2f7d4f', '#f6ead2', '#f3c34a'],
    ['dots', '#2f7d4f', '#f6ead2', '#f29ac0'], ['candy', '#f29ac0', '#f6ead2', '#c8364a'], ['gingham', '#c8364a', '#f29ac0', '#f6ead2'],
    ['stars', '#161616', '#f3c34a', '#f29ac0'], ['trees', '#f6ead2', '#2f7d4f', '#f29ac0', '#c8364a'],
    ['candy', '#2f7d4f', '#f6ead2', '#f3c34a'],
  ]; }
  function drawSquareBack(x, n = 1) {
    const sd = seed; seed = 7 + n * 13; const RA = (p, o) => riso(x, p, Object.assign({ dark: 'rgba(0,0,0,.22)', light: 'rgba(255,255,255,.3)', n: .45 }, o));
    const [pat, bg, c1, c2, c3] = sqBacks()[(n - 1) % 14];
    RA(xx => xx.rect(0, 0, CW, CH), { base: bg, box: [0, 0, CW, CH], n: .35 });
    const star = (cx, cy, r, col) => RA(starPath(cx, cy, r, r * .27, 4, -Math.PI / 2, .05), { base: col, box: [cx - r, cy - r, 2 * r, 2 * r] });
    if (pat === 'harlequin') {
      const k = 6, w = CW / k, h = CH / k;
      for (let r = -1; r <= k; r++) for (let q = -1; q <= k; q++) if ((r + q) % 2 === 0) { const cx = q * w + w / 2, cy = r * h + h / 2;
        RA(xx => { xx.moveTo(cx, cy - h / 2); xx.lineTo(cx + w / 2, cy); xx.lineTo(cx, cy + h / 2); xx.lineTo(cx - w / 2, cy); xx.closePath(); }, { base: c1, box: [cx - w / 2, cy - h / 2, w, h] }); }
      x.fillStyle = c2; for (let r = 0; r <= k; r++) for (let q = 0; q <= k; q++) { x.beginPath(); x.arc(q * w, r * h, 9, 0, 7); x.fill(); }
      for (let r = 0; r < k; r++) for (let q = 0; q < k; q++) if ((r + q) % 2) { starPath(q * w + w / 2, r * h + h / 2, 30, 8, 4, -Math.PI / 2, .05)(x); x.fillStyle = c3; x.fill(); }
    } else if (pat === 'trees') {
      const k = 5, w = CW / k, kr = Math.ceil(CH / w);
      for (let r = 0; r < kr; r++) for (let q = 0; q < k; q++) { const cx = q * w + w / 2, cy = r * w + w / 2;
        if ((r + q) % 2 === 0) RA(xx => { xx.moveTo(cx, cy - 70); xx.lineTo(cx + 34, cy - 20); xx.lineTo(cx + 18, cy - 20); xx.lineTo(cx + 52, cy + 34); xx.lineTo(cx - 52, cy + 34); xx.lineTo(cx - 18, cy - 20); xx.lineTo(cx - 34, cy - 20); xx.closePath(); }, { base: c1, box: [cx - 55, cy - 72, 110, 110] });
        else motif(x, 'snow', cx, cy, 110, c2, c2); }
      x.strokeStyle = c3; x.lineWidth = 8; x.lineJoin = 'round';
      for (let r = 1; r < kr; r++) { x.beginPath(); for (let q = 0; q <= 40; q++) x.lineTo(q * CW / 40, r * w + (q % 2 ? 9 : -9)); x.stroke(); }
    } else if (pat === 'dots') {
      const k = 8, w = CW / k, kr = Math.ceil(CH / w);
      for (let r = 0; r < kr; r++) for (let q = 0; q < k; q++) { const cx = q * w + w / 2 + (r % 2 ? w / 2 : 0), cy = r * w + w / 2;
        if ((r + q) % 3 === 0) star(cx, cy, 34, c2); else RA(circ(cx, cy, 17), { base: c1, box: [cx - 18, cy - 18, 36, 36], n: .5 }); }
    } else if (pat === 'candy') {
      x.save(); x.beginPath(); x.rect(0, 0, CW, CH); x.clip(); x.translate(CW / 2, CH / 2); x.rotate(-Math.PI / 4);
      for (let i = -12; i <= 12; i++) { const y0 = i * 96; RA(xx => xx.rect(-CW, y0, 2 * CW, 46), { base: c1, box: [-CW, y0, 2 * CW, 46] }); x.fillStyle = c2; x.fillRect(-CW, y0 + 62, 2 * CW, 10); }
      x.restore();
      for (let i = 0; i < 5; i++) star(CW * (.2 + .15 * i), CH * (.2 + .15 * ((i * 3) % 5)), 40, c2 === bg ? c1 : '#f3c34a');
    } else if (pat === 'gingham') {
      const k = 8, w = CW / k; x.globalAlpha = .55;
      const kr = Math.ceil(CH / w) + 1; for (let i = 0; i < kr; i += 2) { if (i < k) RA(xx => xx.rect(i * w, 0, w, CH), { base: c1, box: [i * w, 0, w, CH] }); RA(xx => xx.rect(0, i * w, CW, w), { base: c1, box: [0, i * w, CW, w] }); }
      x.globalAlpha = 1;
      for (let r = 0; r < kr - 1; r += 2) for (let q = 1; q < k; q += 2) motif(x, 'holly', q * w + w / 2, r * w + w / 2 + w, 90, '#2f7d4f' === bg ? c2 : '#2f7d4f', c2 === '#c8364a' ? '#f6ead2' : '#c8364a');
    } else {
      const cols = 7, w = CW / cols;
      for (let q = 0; q < cols; q++) { const cx = q * w + w / 2;
        if (q % 2) { RA(xx => xx.rect(cx - 14, 0, 28, CH), { base: c1, box: [cx - 14, 0, 28, CH] }); RA(xx => xx.rect(cx - 40, 0, 8, CH), { base: c1, box: [cx - 40, 0, 8, CH] }); RA(xx => xx.rect(cx + 32, 0, 8, CH), { base: c1, box: [cx + 32, 0, 8, CH] }); }
        else for (let r = 0; r < 6; r++) star(cx, r * CH / 6 + CH / 12 + (q % 4 ? CH / 12 : 0), 56, c2); }
    }
    // тонка обвідка
    x.strokeStyle = bg === '#f6ead2' ? '#c8364a' : '#f6ead2'; x.lineWidth = 10; x.beginPath(); x.roundRect(46, 46, CW - 92, CH - 92, 30); x.stroke();
    seed = sd;
  }

  // ---------- Барабан ----------
  function buildReel(day) {
    reel.clear(); reelPacks = [];
    if (GARLAND) {
      if (!(garland && garland.userData.day === (day ? day.n : 0))) { garland = makeGarland(day); garland.userData.day = day ? day.n : 0; garland.userData.packs = reelPacks; garland.userData.holds = gHold; }
      reelPacks = garland.userData.packs; gHold = garland.userData.holds; reel.add(garland); reel.position.z = 0;
      chosenIdx = GCH; const R = GN * GSP;
      if (mode === 'intro' && garland.userData.scrolled) { rowFrom = rowX; rowTo = GCH * GSP + Math.round((rowX - GCH * GSP) / R) * R; }   // до найближчої «сьогоднішньої» іграшки
      else { rowTo = GCH * GSP; rowFrom = rowTo - 6 * GSP; }
      if (GLOSS && mode === 'intro' && spinBusy) { const minD = (spinOpt.loops - 1) * R + 7 * GSP;   // 3D: щонайменше одне коло в обраний бік
        if (spinOpt.dir > 0) { while (rowTo - rowFrom < minD) rowTo += R; } else { while (rowFrom - rowTo < minD) rowTo -= R; }
        if (spinOpt.fling) spinOpt.d = clamp(3 * Math.abs(rowTo - rowFrom) / spinOpt.fling, 2.4, 6.5); }
      rowX = rowFrom; rowV = 0;
      return;
    }
    if (FLAT) {
      if (!tree) tree = makeTree(); reel.add(tree); reel.position.set(0, 0, 0);
      const kind = dayKind(day), others = KIND_LIST.filter(k => k !== kind);
      const lowHalf = treeSlots.map((s, i) => i).filter(i => treeSlots[i][1] < 2 && treeSlots[i][1] > -7 && Math.abs(treeSlots[i][0]) < 5);
      chosenIdx = lowHalf[Math.floor(Math.random() * lowHalf.length)];
      treeSlots.forEach(([X, Y], i) => { const p = makeFlat(i === chosenIdx ? kind : others[(i * 5 + day.n) % others.length], false);
        p.scale.setScalar(.42); p.position.set(X, Y, .15 + i * .002); p.userData.string.visible = false; p.userData.ph = i * 1.7; reel.add(p); reelPacks.push(p); });
      const c = treeSlots[chosenIdx], U = reelPacks[chosenIdx].userData;
      treeFrom = [0, Math.min(TH / 2 - 5.5, c[1] + 9)]; treeTo = [c[0], c[1] - (U.hookY + .68) * .42];
      return;
    }
    const count = 12; reelStep = Math.PI * 2 / count;
    chosenIdx = Math.floor(Math.random() * count);
    const pool = DECOYS.slice().sort(() => Math.random() - .5);
    for (let i = 0; i < count; i++) {
      const isChosen = i === chosenIdx;
      const tone = GIFT === 'bauble' ? (isChosen ? mixHex('#ffffff', day.teaser.wrap || '#ff9fb8', .55) : mixHex('#ffffff', ['#ff3d5e', '#2ec4b6', '#ffb703', '#8e7dff', '#4cc9f0', '#ff8fc4'][i % 6], .5)) : isChosen ? mixHex('#c3c7ce', day.teaser.wrap || '#c3c7ce', .28) : mixHex('#c3c7ce', ['#ff3d5e', '#2ec4b6', '#ffb703', '#8e7dff', '#4cc9f0'][i % 5], .2);
      const p = makePack(isChosen ? 'gift' : pool[i % pool.length], isChosen ? day.n : 1 + Math.floor(Math.random() * 99), tone, false);
      p.scale.setScalar(.42);
      reel.add(p); reelPacks.push(p);
    }
    reelR = GIFT === 'bauble' ? .42 * BR * 2 * 1.25 / (2 * Math.sin(reelStep / 2)) : .42 * TOT * 1.12 / (2 * Math.sin(reelStep / 2));
    reel.position.set(0, 0, -reelR);
    // кінцевий кут: обраний пакет стає прямо перед камерою після кількох обертів
    reelFrom = reelAngle = Math.random() * Math.PI * 2;
    reelTo = Math.ceil((reelFrom + Math.PI * 2 * 4) / (Math.PI * 2)) * Math.PI * 2 + chosenIdx * reelStep;
    if (reelTo - reelFrom < Math.PI * 6) reelTo += Math.PI * 2;
    placeReel(0);
  }
  function placeReel(t) {
    if (GIFT === 'bauble') {
      reelPacks.forEach((p, i) => {
        const a = i * reelStep - reelAngle;
        p.position.set(Math.sin(a) * reelR, .6 * Math.sin(i * 1.7) + .15 * Math.sin(t * 2 + i), Math.cos(a) * reelR);
        p.rotation.set(0, -a * .3, .08 * Math.sin(t * 1.3 + i)); p.visible = true;
      });
      return;
    }
    reelPacks.forEach((p, i) => {
      const a = i * reelStep - reelAngle;
      p.position.set(0, Math.sin(a) * reelR, Math.cos(a) * reelR);
      p.rotation.set(-a, 0, 0);
      const front = Math.cos(a);
      p.visible = front > -.2;
    });
  }

  async function runSpin(opt = {}) { if (GLOSS) { haptic(10); sndSpin(3.2); } if (BRKX) brkCount++;
    const day = A.pending(); if (!day || spinBusy) return; spinBusy = true; $('#go').hidden = true;
    { const n = day.n, fl = opt.fling || 0;   // щодня інакше: кількість обертів, напрямок і темп; або від сили свайпу
      spinOpt = fl ? { dir: Math.sign(fl), loops: clamp(Math.round(Math.abs(fl) / 7), 1, 4), fling: Math.abs(fl), d: 3 } : { dir: n % 2 ? 1 : -1, loops: 1 + n % 3, fling: 0, d: 2.7 + (1 + n % 3) * .5 + (n % 4) * .15 }; }
    if (GLOSS && garland) garland.userData.scrolled = true;
    packDay = day; hideIntro(); hint('');
    if (GARLAND && document.fonts) await Promise.race([Promise.all([document.fonts.load('700 40px Caveat'), document.fonts.load('500 40px Caveat'), document.fonts.load('700 30px Oswald'), document.fonts.load('600 40px Lora'), document.fonts.load('400 40px Kurale', 'Зазирни під ялинку їЇєЄіІґ'), document.fonts.load('400 40px "Yeseva One"', 'ДЛЯ ТАНІ ГРУДНЯ 0123456789'), document.fonts.load('400 40px Lobster', '?'), document.fonts.load('700 40px "Playfair Display"'), document.fonts.load('italic 500 40px "Playfair Display"')]), new Promise(r => setTimeout(r, 800))]).catch(() => {});
    buildReel(day);
    await setCard(day);
    if (GLOSS) try { // картку й її шейдери готуємо заздалегідь, щоб вона не підлагувала, коли вилітає
      renderer.initTexture(fMap); renderer.initTexture(bMap); const cv0 = cardGroup.visible; cardGroup.visible = true; renderer.compile(scene, camera); cardGroup.visible = cv0; } catch (e) {}
    spinV0 = GLOSS && GARLAND ? clamp(gVel, -40, 40) : 0; gVel = 0;   // барабан підхоплює поточний рух, а не смикається з місця
    mode = 'spin'; T0 = clock.elapsedTime; camZT = targetZ(); spinBusy = false;
  }

  // ---------- Упаковка ----------
  function takePack() {
    // замінюємо обраний пакет детальнішим, з розчиненням
    const day = packDay;
    if (FLAT) {
      if (GARLAND) {
        const src = reelPacks[chosenIdx], hold = src.parent; pack = makeFlat(dayKind(day), true);
        pack.position.copy(src.position); pack.scale.copy(src.scale); pack.userData.s0 = src.scale.x;
        pack.userData.string.scale.copy(src.userData.string.scale); pack.userData.string.position.copy(src.userData.string.position);
        hold.add(pack); src.visible = false; setFlatMini(pack); clearFlatCracks();
        if (GLOSS) { spot.position.set(0, pack.position.y - pack.userData.hookY * pack.scale.x + (OH / 2 - 390) / OH * OHU * pack.scale.x, -.6); hold.add(spot); spot.userData.t0 = clock.elapsedTime; sndDing(); haptic([15, 30, 15]); }
        clicks = 0; need = P.pack.clicks > 0 ? P.pack.clicks : Math.max(1, +(day.teaser.taps || day.teaser.clicks) || 3); if (GLOSS) need = 5 + day.n % 3; tearP = 0;
        mode = 'pack'; T0 = clock.elapsedTime; camZT = targetZ();
        setTimeout(() => mode === 'pack' && hint(COPY.tapPack), 1600);
        return;
      }
      pack = makeFlat(dayKind(day), true); const src = reelPacks[chosenIdx]; src.updateWorldMatrix(true, false);
      src.getWorldPosition(pack.position); const ws = new THREE.Vector3(); src.getWorldScale(ws); pack.userData.s0 = ws.x; pack.scale.setScalar(ws.x); scene.add(pack); src.visible = false;
      setFlatMini(pack); clearFlatCracks();
      clicks = 0; need = P.pack.clicks > 0 ? P.pack.clicks : Math.max(1, +(day.teaser.taps || day.teaser.clicks) || 3); if (GLOSS) need = 5 + day.n % 3; tearP = 0;
      mode = 'pack'; T0 = clock.elapsedTime; camZT = targetZ();
      setTimeout(() => mode === 'pack' && hint(COPY.tapPack), 1200);
      return;
    }
    pack = makePack('gift', day.n, GIFT === 'bauble' ? mixHex('#ffffff', day.teaser.wrap || '#ff9fb8', .55) : mixHex('#c3c7ce', day.teaser.wrap || '#c3c7ce', .28), true);
    const src = reelPacks[chosenIdx]; src.updateWorldMatrix(true, false);
    src.getWorldPosition(pack.position); pack.scale.setScalar(.42);
    scene.add(pack); src.visible = false;
    if (GIFT === 'bauble') { pack.add(insideGroup, crackM); setMini(); clearCracks(); insideGroup.visible = true; }
    else pack.add(tear, tearHead, leakCore);
    tear.position.set(-PWU / 2, BODY / 2 - STRU / 2, .06); tear.scale.x = .0001; tearHead.visible = false; leakCore.material.opacity = 0;
    clicks = 0; need = P.pack.clicks > 0 ? P.pack.clicks : Math.max(1, +day.teaser.clicks || 1); tearP = 0; tearShown = 0;
    mode = 'pack'; T0 = clock.elapsedTime; camZT = targetZ();
    setTimeout(() => mode === 'pack' && hint(COPY.tapPack), 900);
  }
  // вібровідгук: Android — navigator.vibrate; iPhone (iOS 18+) — клік по прихованому перемикачу <input switch> дає легкий «тік» (лише у відповідь на дотик); інше — тихо нічого
  const haptic = (() => { let lab = null; return (pat = 12) => { try {
    if (navigator.vibrate) { navigator.vibrate(pat); return; }
    if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) return;
    if (!lab) { lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true'); lab.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; lab.appendChild(i); lab.addEventListener('click', e => e.stopPropagation()); document.body.appendChild(lab); }
    lab.click(); } catch (e) {} }; })();
  let clearT0 = -1;
  function hitPack() {
    if (FLAT) {
      if (mode === 'inside') { if (clock.elapsedTime - clearT0 > 1.2) burst(); return; }
      if (mode !== 'pack' || clock.elapsedTime - T0 < 1) return;
      clicks++; hitT = clock.elapsedTime; tearP = clicks / need; flatCrack(pack.userData.kind, tearP);
      if (GLOSS) { const wp = new THREE.Vector3(); pack.userData.body.getWorldPosition(wp); wp.y += (OH / 2 - 390) / OH * OHU * pack.scale.x; wp.z += .8; emitSparks(wp, 18 + clicks * 6, .7); }
      sndTap(pack.userData.kind, clicks); haptic(clicks >= need ? [25, 40, 70] : 12);
      if (clicks >= need) { if (!BRKX && !window.ADVENT_BTNSW) A.markOpened(packDay.n); hint(''); if (pack.userData.K.glass && !GARLAND) { mode = 'inside'; clearT0 = clock.elapsedTime; } else burst(); return; }
      return hint(COPY.tapMoreTree[(clicks - 1) % COPY.tapMoreTree.length]);
    }
    if (mode === 'inside') { if (clock.elapsedTime - clearT0 > 1.2) burst(); return; }
    if (mode !== 'pack' || clock.elapsedTime - T0 < .8) return;
    clicks++; hitT = clock.elapsedTime;
    tearP = clicks / need;
    if (GIFT === 'bauble') {
      addCrack(tearP);
      if (clicks >= need) { mode = 'inside'; clearT0 = clock.elapsedTime; hint(''); if (!BRKX && !window.ADVENT_BTNSW) A.markOpened(packDay.n); return; }
      return hint(COPY.tapMoreBauble[(clicks - 1) % COPY.tapMoreBauble.length]);
    }
    if (clicks >= need) return burst();
    hint(COPY.tapMore[(clicks - 1) % COPY.tapMore.length]);
  }
  const sliceLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); if (BRKX) scene.add(sliceLine);
  function brkAnim(U, st, tt, b, dt, time) {
    const cy0 = (OH / 2 - 390) / OH * OHU, eO = eOut, cl = clamp;
    U.shards.forEach((sh, i) => { const d = sh.userData, c = d.c, dir = d.d2; let s = 1;
      if (st === 'pop') { const r = 9 * (1 - Math.exp(-7 * tt)); sh.position.set(c.x + dir.x * r, c.y + dir.y * r - .8 * tt * tt, c.z + (1 + 3 * d.k) * r * .3); sh.rotation.set(d.r.x * tt * 2, d.r.y * tt * 2, d.r.z * tt * 2); s = Math.max(0, 1 - tt * 1.7); }
      else if (st === 'dust') { const del = (1 - (c.y / OHU + .5)) * .7 + d.k * .15, t2 = Math.max(0, tt - del); sh.position.set(c.x + Math.sin(t2 * 3 + d.k * 6) * .45 * t2 + t2 * .5, c.y + 1.2 * t2 + .6 * t2 * t2, c.z + .4 * t2); sh.rotation.set(t2 * d.r.x * .3, t2 * d.r.y * .3, t2 * d.r.z * .3); s = Math.max(0, 1 - t2 * .85);
        if (t2 > 0 && !d.puff) { d.puff = 1; const wp = sh.getWorldPosition(new THREE.Vector3()); emitSparks(wp, 6, .35, [[1, .85, .55], [1, .95, .8]]); } }
      else if (st === 'halves') { const sd = Math.sign(c.x) || 1, e = eO(cl(tt / .8)), f = Math.max(0, tt - .8); sh.position.set(c.x + sd * (.9 * e + .6 * f), c.y - 3.2 * f * f, c.z + .5 * e); sh.rotation.set(0, sd * 1.7 * e, sd * -.5 * f); }
      else if (st === 'slice') { const n = new THREE.Vector2(-.42, .9).normalize(), sd = Math.sign(c.x * n.y - c.y * n.x) || 1, along = new THREE.Vector2(n.y, -n.x), e = eO(cl((tt - .12) / .6)), f = Math.max(0, tt - .5);
        sh.position.set(c.x + sd * along.x * .25 * e + sd * n.x * 1.6 * e, c.y + sd * along.y * .25 * e + sd * n.y * 1.6 * e - 2.6 * f * f, c.z); sh.rotation.set(0, 0, sd * .25 * e + sd * .6 * f); }
      else if (st === 'implode') { const t1 = cl(tt / .38), t2 = Math.max(0, tt - .38), k = 1 - .6 * eS(t1);
        sh.position.set(c.x * k + dir.x * 8 * eO(cl(t2 / 1.1)), (c.y - cy0) * k + cy0 + dir.y * 8 * eO(cl(t2 / 1.1)) - 1.5 * t2 * t2, c.z + 4 * d.k * eO(cl(t2 / 1.1))); sh.rotation.set(d.r.x * t2, d.r.y * t2, d.r.z * t2 + t1 * 3 * (d.k - .5)); s = (1 - .35 * eS(t1)) * Math.max(0, 1 - t2 * .6);
        if (t2 > 0 && !U.boom) { U.boom = 1; const wp = U.body.getWorldPosition(new THREE.Vector3()); wp.y += cy0 * pack.scale.x; wp.z += .6; emitSparks(wp, 320, 2.2); burstFlare.position.copy(wp); burstFlare.userData.t0 = time; sndBreak(U.kind); haptic([20, 30, 60]); } }
      else if (st === 'drop') { if (!d.init) { d.init = 1; d.p.copy(c); d.vel.set(dir.x * 1.2, 1.5 + d.k, 1.2 * d.k); }
        const floor = -OHU * 1.15, sdt = Math.min(dt, .033); d.vel.y -= 14 * sdt; d.p.addScaledVector(d.vel, sdt); if (d.p.y < floor) { d.p.y = floor; d.vel.y *= -.42; d.vel.x *= .7; d.vel.z *= .7; }
        sh.position.copy(d.p); sh.rotation.set(d.r.x * tt * .4, d.r.y * tt * .4, d.r.z * Math.min(tt, .7) * .5); }
      else if (st === 'spiral') { const a0 = Math.atan2(c.y - cy0, c.x), r0 = Math.hypot(c.x, c.y - cy0) + .2, a = a0 + (5 * tt - .9 * tt * tt), r = r0 * (1 + 2.2 * tt * tt);
        sh.position.set(Math.cos(a) * r, cy0 + Math.sin(a) * r + 1.1 * tt * tt, c.z + .8 * tt); sh.rotation.set(tt * d.r.x * .4, tt * d.r.y * .4, a); s = Math.max(0, 1 - .3 * tt); }
      sh.scale.setScalar(Math.max(.001, s)); });
    if (st === 'slice') { const wp = U.body.getWorldPosition(new THREE.Vector3()); sliceLine.position.set(wp.x, wp.y + cy0 * pack.scale.x, wp.z + 1); sliceLine.rotation.z = Math.atan2(-.42, .9) + Math.PI / 2; const e = cl(b / .12); sliceLine.scale.set(14 * eO(e), .07 + .1 * (1 - e), 1); sliceLine.material.opacity = Math.max(0, 1 - Math.max(0, b - .1) / .5); }
    else sliceLine.material.opacity = 0;
  }
  function burst() {
    mode = 'burst'; burstT0 = clock.elapsedTime; hint('');
    if (!BRKX && !window.ADVENT_BTNSW) A.markOpened(packDay.n);
  }

  // ---------- Картка ----------
  function showCard(day, fromPack) {
    cardGroup.visible = true;
    if (!fromPack) { setCard(day).then(() => { drawCardFront(1); }); ry = 0; cardFree = 1; statP = 1; cardGroup.position.set(0, 0, .45); }
    mode = 'card'; cardT0 = clock.elapsedTime; camZT = targetZ();
    afterCard();
  }
  function afterCard() {
    if (GARLAND) { $('#bar').hidden = true; hint(''); setTimeout(() => { if (mode === 'card') { $('#backBtn').hidden = false; syncDayNav(); } }, 900); return; }
    $('#cardName').hidden = false;
    const more = A.pending();
    const bar = $('#bar'); bar.hidden = false;
    $('#nextBtn').hidden = !more;
    syncHintBtn();
    const op = A.openedDays(); $('#collBtn').hidden = op.length < 2; $('#collBtn').textContent = `Мої подарунки · ${op.length}`;
    if (more || GARLAND) hint(''); else {
      const last = data.days[N - 1];
      if (data.today >= last.date) hint(COPY.allDone);
      else { const nx = data.days.find(d => !d.unlocked); hint(nx ? COPY.nextTomorrow(A.inDays(A.daysBetween(data.today, nx.date))) : ''); }
    }
  }
  function syncHintBtn() { const h = cardDay && cardDay.secret && cardDay.secret.hint; $('#hintBtn').hidden = !h; }
  $('#hintBtn').onclick = () => {
    const h = cardDay && cardDay.secret && cardDay.secret.hint; if (!h) return;
    $('#noteTitle').textContent = h.title || 'Як знайти подарунок';
    const ol = $('#noteSteps'); ol.innerHTML = '';
    for (const t of h.steps || []) { const li = document.createElement('li'); li.textContent = t; ol.appendChild(li); }
    $('#noteSign').textContent = h.sign || ''; $('#noteSign').hidden = !h.sign;
    $('#note').hidden = false;
  };
  $('#note').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('#note').hidden = true; });
  $('#flipBtn').onclick = () => { const face = Math.round(ry / Math.PI); vy = 0; flipTo = (face + 1) * Math.PI; };
  $('#nextBtn').onclick = () => {
    $('#bar').hidden = true; hint(''); $('#cardName').hidden = true;
    cardGroup.visible = false;
    if (GARLAND) return toIntro();
    showIntro(COPY.leadAgain, '', true); mode = 'intro'; camZT = targetZ(); introGarland();
  };
  // повернення з картки до гірлянди: коло «сьогодні — одна іграшка, завтра — нова»
  function toIntro() {
    $('#backBtn').hidden = true; $('#bar').hidden = true; hint(''); cardGroup.visible = false; $('#coll').hidden = true; dayNav.hidden = true;
    const p = A.pending(), op = A.openedDays(); mode = 'intro'; camZT = targetZ(); introGarland();
    if (p) showIntro(COPY.lead, '', true);
    else { const fin = op.length && op[op.length - 1].n === data.days[N - 1].n; showIntro(fin ? COPY.allDone : COPY.comeTomorrow, fin ? '' : COPY.tomorrowSub, false); }
    document.body.classList.toggle('waiting', !p);
  }
  // 3D: гортання між днями на сторінці картки — компактна скляна пігулка внизу: ‹ 15 крапок › (як пейджер у сторіз).
  // Відкриті дні — золоті крапки (на них можна натиснути), поточний — витягнута крапка, закриті — тьмяні, найближчий закритий — із замочком.
  const dayNav = document.createElement('nav'); dayNav.id = 'dayNav'; dayNav.hidden = true; dayNav.setAttribute('aria-label', 'Дні календаря');
  dayNav.addEventListener('pointerdown', e => e.stopPropagation());
  const CHEV = d => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d ? 'M8 4.5 13.5 10 8 15.5' : 'M12 4.5 6.5 10l5.5 5.5'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LOCK = '<svg class="lk" viewBox="0 0 16 18" aria-hidden="true"><path d="M4.5 8V5.5a3.5 3.5 0 0 1 7 0V8" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="2" y="8" width="12" height="9" rx="2.2" fill="currentColor"/></svg>';
  const dnPrev = document.createElement('button'), dnNext = document.createElement('button'), dnDots = document.createElement('div');
  dnPrev.type = dnNext.type = 'button'; dnPrev.className = 'dn prev'; dnNext.className = 'dn next'; dnDots.className = 'dots'; dnPrev.innerHTML = CHEV(0);
  dayNav.append(dnPrev, dnDots, dnNext); if (GARLAND && GLOSS) document.body.appendChild(dayNav);
  const dnDate = d => { const dt = new Date(d.date + 'T12:00:00Z'), wd = dt.toLocaleDateString('uk-UA', { weekday: 'long', timeZone: 'UTC' }); return `${wd[0].toUpperCase() + wd.slice(1)}, ${A.fmtDate(d.date)}`; };
  const isOpen = d => d && d.unlocked && A.isOpened(d.n);
  function syncDayNav() {
    if (!(GARLAND && GLOSS) || !cardDay || mode !== 'card') { dayNav.hidden = true; return; }
    const i = data.days.findIndex(d => d.n === cardDay.n);
    let prev = null; for (let k = i - 1; k >= 0; k--) if (isOpen(data.days[k])) { prev = data.days[k]; break; }
    const next = i >= 0 && i < N - 1 ? data.days[i + 1] : null;
    dnPrev.disabled = !prev; dnPrev.setAttribute('aria-label', prev ? 'Попередній день: ' + dnDate(prev) : 'Попереднього дня немає'); dnPrev.title = prev ? dnDate(prev) : ''; dnPrev.onclick = prev ? () => goDay(prev) : null;
    dnNext.classList.remove('locked', 'gift'); dnNext.hidden = !next;
    if (next) { if (isOpen(next)) { dnNext.innerHTML = CHEV(1); dnNext.disabled = false; dnNext.title = dnDate(next); dnNext.onclick = () => goDay(next); }
      else if (next.unlocked) { dnNext.classList.add('gift'); dnNext.innerHTML = CHEV(1); dnNext.disabled = false; dnNext.title = dnDate(next) + ': подарунок чекає на барабані'; dnNext.onclick = () => { dayNav.hidden = true; toIntro(); }; }
      else { dnNext.classList.add('locked'); dnNext.innerHTML = LOCK; dnNext.disabled = true; dnNext.title = dnDate(next) + ': ще закрито'; dnNext.onclick = null; }
      dnNext.setAttribute('aria-label', dnNext.title); }
    dnDots.innerHTML = ''; const firstLocked = data.days.findIndex(d => d.date > data.today);
    data.days.forEach((d, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dot' + (k === i ? ' cur' : isOpen(d) ? ' open' : d.unlocked ? ' wait' : ' shut') + (k === firstLocked ? ' first-shut' : '');
      b.title = dnDate(d) + (isOpen(d) || k === i ? '' : d.unlocked ? ': подарунок чекає на барабані' : ': ще закрито'); b.setAttribute('aria-label', b.title);
      if (k !== i && isOpen(d)) b.onclick = () => goDay(d); else if (k !== i && d.unlocked) b.onclick = () => { dayNav.hidden = true; toIntro(); }; else b.disabled = true;
      dnDots.appendChild(b); });
    dayNav.hidden = false;
  }
  let dnBusy = false;
  function goDay(d) { if (dnBusy) return; dnBusy = true; setTimeout(() => { dnBusy = false; }, 500); cardGroup.visible = false; showCard(d, false); syncDayNav(); }
  addEventListener('keydown', e => { if (dayNav.hidden) return; if (e.key === 'ArrowLeft' && !dnPrev.disabled) dnPrev.click(); if (e.key === 'ArrowRight' && !dnNext.disabled && !dnNext.hidden && !dnNext.classList.contains('gift')) dnNext.click(); });
  $('#backBtn').querySelector('span').textContent = COPY.back;
  $('#backBtn').onclick = () => toIntro();
  function gTap(e) {
    if (!garland) return; ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(gHold, true)[0]; if (!hit) return;
    let o = hit.object; while (o && !gHold.includes(o)) o = o.parent; if (!o) return;
    const i = gHold.indexOf(o), u = o.userData;
    if (i === garland.userData.tmrw && !A.pending()) { u.w += 1.2; hint('Ця — завтра. Повертайся!'); clearTimeout(gTap.t); gTap.t = setTimeout(() => mode === 'intro' && hint(''), 2200); return; }
    if (u.day) { document.body.classList.remove('waiting'); hideIntro(); hint(''); showCard(u.day, false); return; }
    if (i === GCH && A.pending() && !$('#go').hidden) return $('#go').click();
    { const side = (hit.point.x - o.getWorldPosition(new THREE.Vector3()).x) >= 0 ? 1 : -1;   // як бейдж на шнурку: смикається, підстрибує й крутиться навколо мотузки
      u.w += side * 3.4; u.vy = (u.vy || 0) - 4.2; u.sp = (u.sp || 0) + side * (9 + Math.random() * 4); u.jig = 1; }
    haptic(8); hint(COPY.notYet[Math.floor(Math.random() * COPY.notYet.length)]); clearTimeout(gTap.t); gTap.t = setTimeout(() => mode === 'intro' && hint(''), 2200);
  }
  $('#go').onclick = () => { $('#go').hidden = true; runSpin(); };


  // колекція
  $('#collBtn').onclick = async () => {
    const row = $('#collRow'); row.innerHTML = '';
    for (const d of A.openedDays()) {
      const prev = cardDay; await setCard(d); drawCardFront(1);
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', d.secret.name);
      const img = document.createElement('img'); img.src = thumbFront(); img.alt = ''; b.appendChild(img);
      b.onclick = () => { $('#coll').hidden = true; setCard(d).then(() => { syncHintBtn(); drawCardFront(0); statP = 0; cardT0 = clock.elapsedTime; ry = Math.PI; flipTo = 2 * Math.PI; }); };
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
    if ((mode === 'pack' || mode === 'inside') && pack) { ray.setFromCamera(ndc, camera); if (ray.intersectObject(GIFT === 'bauble' ? pack.userData.shell : pack, true).length) hitPack(); return; }
    if (mode === 'idle' && pack) { ray.setFromCamera(ndc, camera); if (ray.intersectObject(pack, true).length) { hitT = clock.elapsedTime; hint(COPY.tooEarly); } return; }
    if (mode === 'card') { drag = true; lx = e.clientX; ly = e.clientY; lt = performance.now(); vy = vx = 0; flipTo = null; el.setPointerCapture(e.pointerId); }
  });
  addEventListener('pointermove', e => {
    hx = e.clientX / innerWidth * 2 - 1; hy = e.clientY / innerHeight * 2 - 1;
    if (mode === 'pack' || mode === 'idle' || mode === 'inside') { ndc.set(hx, -hy); ray.setFromCamera(ndc, camera); el.style.cursor = pack && ray.intersectObject(GIFT === 'bauble' ? pack.userData.shell : pack, true).length ? 'pointer' : 'default'; }
    else el.style.cursor = mode === 'card' ? (drag ? 'grabbing' : 'grab') : 'default';
    if (!drag) return;
    const now = performance.now(), dt = Math.max(1, now - lt) / 1000, dx = e.clientX - lx, dy = e.clientY - ly, k = 4.2 / Math.min(innerWidth, innerHeight);
    ry += dx * k; rx = clamp(rx + dy * k * .8, -.9, .9); vy = lerp(vy, dx * k / dt, .5); vx = lerp(vx, dy * k * .8 / dt, .5); lx = e.clientX; ly = e.clientY; lt = now;
  });
  let tapX = 0, tapY = 0, tapT = 0; el.addEventListener('pointerdown', e => { tapX = e.clientX; tapY = e.clientY; tapT = performance.now();
    if (GARLAND && mode === 'intro' && garland) { gDrag = true; gVel = 0; gLastX = e.clientX; gLastT = performance.now(); garland.userData.scrolled = true; el.setPointerCapture(e.pointerId); } });
  addEventListener('pointermove', e => { if (!gDrag) return; const hh = Math.tan(camera.fov * Math.PI / 360) * camZ, wpp = 2 * hh / innerHeight, dx = (e.clientX - gLastX) * wpp, now = performance.now();
    rowX -= dx; gVel = lerp(gVel, -dx / Math.max((now - gLastT) / 1000, .008), .5); gLastX = e.clientX; gLastT = now; });
  addEventListener('pointerup', e => { if (gDrag) { gDrag = false; if (performance.now() - gLastT > 90) gVel = 0; gVel = clamp(gVel, -30, 30);
    if (Math.hypot(e.clientX - tapX, e.clientY - tapY) < 8 && performance.now() - tapT < 400) gTap(e); } });
  addEventListener('wheel', e => { if (!GARLAND || mode !== 'intro' || !garland) return; e.preventDefault();   // на компі: колесо / тачпад крутить гірлянду
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) * .5 ? e.deltaX : e.deltaY; garland.userData.scrolled = true; gVel = clamp(gVel + dx * (e.deltaMode ? 1.6 : .07), -30, 30); }, { passive: false });
  const up = e => { if (!drag) return; drag = false; if (performance.now() - lt > 80) { vy = 0; vx = 0; }
    if (e && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 8 && performance.now() - tapT < 350) { const face = Math.round(ry / Math.PI); vy = 0; flipTo = (face + 1) * Math.PI; } };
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
    if (GLOSS) { perfT += dt; perfN++; if (perfT > 1.5) { const avg = perfT / perfN; perfT = 0; perfN = 0;   // якщо телефон не встигає — тихо знижуємо роздільність
        if (avg > .021 && PR > .85) { PR = Math.max(.85, PR - .2); renderer.setPixelRatio(PR); composer.setPixelRatio(PR); resize(); }
        else if (avg > .03 && bloom.enabled && PR <= .85) bloom.enabled = false; } }
    if (GLOSS && time - finaleT0 < 4 && time - lastFw > .32) { lastFw = time; const fp = new THREE.Vector3(camera.position.x + (rnd() - .5) * 12, 1 + rnd() * 4, -3 - rnd() * 3); emitSparks(fp, 130, 1.7); }
    if (GLOSS && garland && (mode === 'spin' || mode === 'intro')) { const si = Math.round(rowX / GSP); if (si !== lastSlot) { if (lastSlot !== null) sndTick(); lastSlot = si; } }
    spinK += ((mode === 'spin' ? 1 : 0) - spinK) * (1 - Math.exp(-dt * 3));
    gUni.uTime.value = time; stepSparks(dt); stepSpot(time); if (GLOSS) { stepGlints(time); neon.forEach(s => { const u = s.userData; s.position.x = u.x0 + 2.5 * Math.sin(time * .07 + u.ph); s.position.y = u.y0 + 2 * Math.cos(time * .06 + u.ph); s.material.opacity = bgMode ? 0 : (.09 + .03 * Math.sin(time * .2 + u.ph)) * (1 - .5 * glossK); }); bgU.uDim.value = glossK; renderer.getDrawingBufferSize(bgU.uRes.value); bgU.uPar.value.set(GARLAND ? rowX * .045 : 0, shx * 2 + .35 * Math.sin(time * .25) * 2); }
    if (GLOSS) { const cm = mode === 'card' ? 1 : 0; glossK += (cm - glossK) * (1 - Math.exp(-dt * 2)); glossLights.forEach(([l, i]) => { l.intensity = i * (1 - glossK); });   // на картці світло м'якше, щоб текст не вигорав
      scene.environmentIntensity = lerp(P.scene.light, .4, glossK); renderer.toneMappingExposure = lerp(P.scene.exposure, .74, glossK); }
    shx += (hx - shx) * .06; shy += (hy - shy) * .06;
    fadeT = Math.min(1, fadeT + dt / 1.4);
    film.uniforms.uFade.value = eS(fadeT); film.uniforms.uTime.value = GARLAND ? 0 : time;
    let flash = 0;

    camZ += (camZT - camZ) * (1 - Math.exp(-dt * 2.4)) * (GLOSS && mode === 'pack' ? .1 + .9 * sm(t / .9) : 1);   // наближення починається плавно, без ривка
    camera.position.set(.35 * Math.sin(time * .25) + shx * .4, .3 - shy * .25, camZ);
    lookY += ((mode === 'card' ? (GARLAND ? -.12 : -.55) : mode === 'pack' || mode === 'burst' || mode === 'inside' ? -.25 : 0) - lookY) * (1 - Math.exp(-dt * 2.4));
    camera.lookAt(0, lookY, 0);
    key.position.set(shx * 14, 5 - shy * 7, 9); key.intensity = P.scene.key;
    leak.intensity = 0;

    // барабан
    reel.visible = mode === 'spin' || (FLAT && (mode === 'pack' || mode === 'inside' || mode === 'burst')) || (GARLAND && mode === 'intro' && !!garland);
    if (GARLAND && reel.visible && garland) {
      let dim = 1;
      if (mode === 'spin') {
        let d = P.pack.spin + .6, q = clamp(t / d), e = .5 - .5 * Math.cos(Math.PI * q);
        if (GLOSS) { d = spinOpt.d; q = clamp(t / d); const ov = .5 * GSP / Math.max(1, Math.abs(rowTo - rowFrom)), main = s2 => spinOpt.fling ? 1 - Math.pow(1 - s2, 3) : lerp(s2 * s2, 1 - Math.pow(1 - s2, 3), s2);
          e = q < .84 ? (1 + ov) * main(q / .84) : 1 + ov - ov * sm((q - .84) / .16); }   // інтрига: ледь проскакує повз і повертається
        const nx = lerp(rowFrom, rowTo, e) + spinV0 * t * Math.exp(-t / .35), v = (nx - rowX) / Math.max(dt, 1e-3), acc = (v - rowV) / Math.max(dt, 1e-3); rowV = v; rowX = nx;
        gHold.forEach(h => { const u = h.userData; u.acc = acc; });
        if (t > d + (GLOSS ? .5 : 1.1)) takePack();
      } else if (mode === 'intro') { // гірлянду можна погортати пальцем чи мишкою
        const pv = rowX; if (!gDrag) { rowX += gVel * dt; gVel *= Math.exp(-dt * 2.6); }
        const v = (rowX - pv) / Math.max(dt, 1e-3), acc = clamp((v - (gPrevV || 0)) / Math.max(dt, 1e-3), -6, 6); gPrevV = v; gHold.forEach(h => { h.userData.acc = acc; });
      } else {
        // камера «підлітає» до іграшки: наближаємо весь ряд, іграшка лишається на гірлянді
        gHold.forEach(h => { h.userData.acc = 0; });
        const hold = gHold[chosenIdx], L = hold.userData.L - 1.6, cy = GY - L - (OHU / 2 - (390 - 48) / OH * OHU) * GS * 0 - ((reelPacks[chosenIdx].userData.hookY) + .68) * GS;
        const zT = camZ - fitZ(OHU * 1.12, OWU * 1.2) * GS, k = (1 - Math.exp(-dt * 1.8)) * (GLOSS && mode === 'pack' ? .05 + .95 * sm(t / .9) : 1);
        reel.position.z += (zT - reel.position.z) * k; rowX += (rowTo - rowX) * k;
        reel.position.y += (lookY - cy - .45 - reel.position.y) * k;
        dim = mode === 'burst' ? .6 * (1 - seg(time - burstT0, 0, 1.4)) : lerp(1, .6, seg(t, 0, 1.5));
      }
      reel.position.x = -rowX;
      { const sd = Math.max(dt, 1e-3); if (gPx == null || Math.abs(rowX - gPx) > 3 * GSP) { gPx = rowX; gPv = 0; gPa = 0; }   // перебудова ряду: без ривка
        const pv = -(rowX - gPx) / sd, ra = clamp((pv - gPv) / sd, -90, 90); gPa += (ra - gPa) * (1 - Math.exp(-dt * 22)); gPv = pv; gPx = rowX; }
      { const R = GN * GSP, P = 4 * GSP; gHold.forEach((h, i) => { const b = i * GSP; h.position.x = b + Math.round((rowX - b) / R) * R; });   // нескінченна гірлянда в обидва боки
        garland.userData.ropeG.position.x = Math.floor(rowX / P) * P - 15 * GSP; }
      if (mode === 'spin' || mode === 'intro') reel.position.y += ((mode === 'intro' ? INTRO_LIFT : 0) - reel.position.y) * (1 - Math.exp(-dt * 1.6));
      // маятники: іграшки відстають від руху і гойдаються
      // справжній маятник у прискореній системі: θ'' = −(g/L)·sinθ − (a/L)·cosθ − тертя − опір повітря; гачок їде вправо, іграшка відстає вліво
      gHold.forEach((h, i) => { const u = h.userData, G = 150, L = u.L, n = dt > .02 ? 2 : 1, sd = Math.min(dt, .05) / n;
        for (let k = 0; k < n; k++) { u.w += (-(G / L) * Math.sin(u.th) - (gPa / L) * Math.cos(u.th) - 3.5 * u.w - .8 * gPv / L + .02 * Math.sin(time * .9 + u.ph)) * sd; u.th += u.w * sd; }
        if (Math.abs(u.th) > .95) { u.th = Math.sign(u.th) * .95; u.w *= .3; } h.rotation.z = u.th;
        if (u.jig) { if (u.y0 == null) u.y0 = h.position.y; u.yy = u.yy || 0; u.ry = u.ry || 0; const sd = Math.min(dt, .033);
          u.vy += (-70 * u.yy - 5 * u.vy) * sd; u.yy += u.vy * sd; u.sp += (-22 * u.ry - 2.4 * u.sp) * sd; u.ry += u.sp * sd;
          h.position.y = u.y0 + u.yy * .35; h.scale.set(1 - u.yy * .25, 1 + u.yy * .4, 1); h.rotation.y = .75 * Math.tanh(u.ry / .75);
          if (Math.abs(u.yy) + Math.abs(u.vy) + Math.abs(u.ry) + Math.abs(u.sp) < .004) { u.jig = 0; u.yy = u.vy = u.ry = u.sp = 0; h.position.y = u.y0; h.scale.set(1, 1, 1); h.rotation.y = 0; } }
        const pu = u.p.userData; pu.frost.material.opacity = dim * pu.baseOp; if (pu.string) pu.string.material.opacity = .7 * dim; if (pu.extra) pu.extra.forEach(m => { m.opacity = dim; }); });   // мотузочки згасають разом з іграшками
      garland.userData.rope.material.opacity = dim; (garland.userData.extraMats || []).forEach(m => { m.opacity = .75 * dim; });
      { const lit = GLOSS ? 1.01 : .45 + .55 * A.openedDays().length / N;   // 3D: горять усі лампочки
        garland.userData.bulbs.forEach((b, i) => { const h = (Math.sin(i * 12.9898) * 43758.5453) % 1, on = Math.abs(h) < lit; const base = on ? .85 + .15 * Math.sin(time * 1.1 + i * 1.9) : .04, ch = Math.pow(.5 + .5 * Math.sin(i * .7 - time * 15 * spinOpt.dir), 5); b.material.opacity = dim * lerp(base, .1 + .9 * ch, spinK); }); }   // під час обертання лампочки біжать хвилею
      { const ti = garland.userData.tmrw, tl = $('#tmrw'); if (ti != null && mode === 'intro' && !A.pending()) { const h = gHold[ti], u = h.userData, ph = (time % 3.4), sh = ph < .7 ? Math.sin(ph * 38) * .07 * Math.sin(Math.PI * ph / .7) : 0;   // завтрашня іграшка світиться й тремтить
          h.rotation.z += sh; if (u.glow) u.glow.material.opacity = .35 + .15 * Math.sin(time * 2);
          const wp = new THREE.Vector3(); u.p.updateWorldMatrix(true, false); u.p.getWorldPosition(wp); wp.y -= OHU * GS * .95; wp.project(camera);
          tl.hidden = !(Math.abs(wp.x) < 1.1); tl.style.transform = `translate(${(wp.x * .5 + .5) * innerWidth}px, ${(-wp.y * .5 + .5) * innerHeight}px) translate(-50%, 0)`; }
        else if (tl) tl.hidden = true; }
    }
    if (FLAT && reel.visible && tree) {
      let dim = 1;
      if (mode === 'spin') {
        const d = P.pack.spin + .8, e = .5 - .5 * Math.cos(Math.PI * clamp(t / d));   // повільний плавний спуск, без обертання
        reel.position.set(-lerp(treeFrom[0], treeTo[0], e), -lerp(treeFrom[1], treeTo[1], e), 0);
        if (t > d + .7) takePack();
      } else {
        reel.position.z += (-7 - reel.position.z) * (1 - Math.exp(-dt * 1.5));
        dim = mode === 'burst' ? .5 * (1 - seg(time - burstT0, 0, 1.6)) : lerp(1, .5, seg(t, 0, 1.5));
      }
      reelPacks.forEach(p => { p.rotation.z = .07 * Math.sin(time * .9 + p.userData.ph); p.userData.frost.material.opacity = dim; });
      tree.children[0].material.opacity = dim;
      tree.userData.twinkle.forEach((s, i) => { s.material.opacity = dim * (.18 + .22 * Math.sin(time * 1.2 + i * 2.1)); });
    }
    if (!FLAT && mode === 'spin') {
      reelDur = P.pack.spin; const p = clamp(t / reelDur);
      // плавний розгін і довге гальмування з легким «перескоком»
      const e = p < .12 ? .5 * eS(p / .12) * .12 : .06 + .94 * (1 - Math.pow(1 - (p - .12) / .88, 3.4));
      const over = Math.sin(clamp((t - reelDur) / .6) * Math.PI) * .04 * (1 - clamp((t - reelDur) / .6));
      reelAngle = lerp(reelFrom, reelTo, clamp(e)) - over;
      placeReel(t);
      reel.rotation.y = .12 * Math.sin(time * .5);
      if (t > reelDur + .7) takePack();
    }

    // кулька
    if (GIFT === 'bauble' && pack && (mode === 'pack' || mode === 'inside' || mode === 'burst' || mode === 'idle')) {
      const U = pack.userData, tp = mode === 'idle' ? 1 : clamp(t / 1.2), ep = eOut(tp);
      pack.scale.setScalar(lerp(.42, 1, mode === 'pack' ? ep : 1));
      pack.position.lerp(tmp.set(0, 0, 0), mode === 'pack' ? .08 : 1);
      const hitA = Math.exp(-(time - hitT) * 7) * (time - hitT < 2 ? 1 : 0);
      pack.rotation.set(.05 * P.pack.sway * Math.sin(time * .6) - shy * .1 * P.pack.sway + hitA * .05 * Math.sin(time * 50), .25 * Math.sin(time * .4) + shx * .3 + hitA * .1 * Math.sin(time * 43), .06 * Math.sin(time * .9) * P.pack.sway + hitA * .06 * Math.sin(time * 37));
      pack.position.y += .06 * Math.sin(time * 1.1);
      U.string.visible = mode !== 'burst';
      // матове скло тане і стає прозорим
      const target = mode === 'inside' || mode === 'burst' ? 1 : 0;
      if (mode === 'inside' && time - clearT0 > 3.4) burst();
      if (mode === 'inside') { U.clear = eS(seg(time - clearT0, .2, 1.8)); flash = .15 * Math.sin(Math.PI * seg(time - clearT0, 0, .9)); }
      else if (mode !== 'burst') U.clear += (target - U.clear) * .1;
      tuneBauble(pack, U.clear);
      crackM.material.opacity = 1 - U.clear;
      crackM.quaternion.copy(pack.quaternion).invert();   // тріщини завжди до камери
      insideGroup.quaternion.copy(pack.quaternion).invert();
      // мініатюра й сніг
      const spin = time * .8;
      mini.material.opacity = lerp(.1, 1, U.clear); snow.material.opacity = lerp(.15, 1, U.clear); mini.scale.set(1.5 * Math.cos(spin * .6) * (U.clear > .99 ? 1 : 1), 1.5 * CH / CW, 1); if (Math.abs(mini.scale.x) < .05) mini.scale.x = .05; mini.position.y = .12 * Math.sin(time * 1.6);
      miniGlow.material.opacity = .12 + .22 * U.clear + .05 * Math.sin(time * 2.2) + .2 * tearP * (1 - U.clear); miniGlow.scale.setScalar(3);
      for (let i = 0; i < SN; i++) { const [r, th, ph, sp] = snowSeed[i], a = th + time * .25 * sp, yy = ((r * Math.cos(ph) - time * .25 * sp + BR) % (2 * BR * .82) + 2 * BR * .82) % (2 * BR * .82) - BR * .82, rr = Math.sqrt(Math.max(0, (BR * .82) ** 2 - yy * yy)) * Math.min(1, r / BR + .2);
        snowPos[i * 3] = Math.cos(a) * rr; snowPos[i * 3 + 1] = yy; snowPos[i * 3 + 2] = Math.sin(a) * rr; }
      snowGeo.attributes.position.needsUpdate = true;
      leak.intensity = 4 * (mode === 'pack' ? tearP : 0) + 3 * (mode === 'inside' ? U.clear : 0); leak.position.set(0, 0, BR + 1);
    }
    if (GIFT === 'bauble' && mode === 'burst' && pack) {
      const b = time - burstT0, U = pack.userData;
      // подарунок вилітає назустріч, скло розчиняється, з'являється картка
      U.diss.value = eS(seg(b, .2, 1.8)); U.bandM.visible = b < 1.9;
      mini.position.z = lerp(0, 2.2, eS(seg(b, 0, .9))); mini.scale.multiplyScalar(1 + .9 * eS(seg(b, 0, .9))); mini.material.opacity = 1 - seg(b, .7, 1.0);
      miniGlow.material.opacity = .4 * (1 - seg(b, .6, 1.4)); miniGlow.scale.setScalar(3 + 3 * seg(b, 0, 1));
      snow.material.opacity = 1 - seg(b, .3, 1.2);
      flash = .22 * Math.sin(Math.PI * seg(b, .3, 1.1));
      leak.intensity = 12 * Math.sin(Math.PI * seg(b, .1, 2)); leak.position.set(0, 0, 2);
      pack.visible = b < 2.2;
      if (b > .7 && !cardGroup.visible) { cardGroup.visible = true; ry = Math.PI; cardFree = 0; statP = 0; }
      if (b > 3.0) { pack.remove(insideGroup, crackM); scene.remove(pack); pack = null; mini.position.z = 0; snow.material.opacity = 1; showCard(packDay, true); }
    }

    // пласка іграшка: гойдається на гачку, тріскається, прозоріє або розламується
    if (FLAT && pack && (mode === 'pack' || mode === 'inside' || mode === 'burst' || mode === 'idle')) {
      const U = pack.userData, tp = mode === 'idle' ? 1 : clamp(t / 1.6), ep = eS(tp);
      if (!GARLAND) { if (mode !== 'burst') pack.scale.setScalar(lerp(U.s0 || .42, 1, mode === 'pack' ? ep : 1));
        pack.position.lerp(tmp.set(0, U.hookY + .68 + .05 * Math.sin(time * 1.1), 0), mode === 'pack' ? .05 : .2); }
      const hitA = Math.exp(-(time - hitT) * 6) * (time - hitT < 2 ? 1 : 0);
      pack.rotation.set(0, shx * .1, (GARLAND ? 0 : .045 * Math.sin(time * .8)) + hitA * .04 * Math.sin(time * 26));
      U.body.scale.set(1 + hitA * .025, 1 - hitA * .025, 1);
      if (mode === 'inside') { U.clear = eS(seg(time - clearT0, .2, 1.8)); flash = .08 * Math.sin(Math.PI * seg(time - clearT0, 0, .9)); if (time - clearT0 > 3.4) burst(); }
      if (mode !== 'burst') {
        if (U.clearM) { U.frost.material.opacity = 1 - U.clear; U.clearM.material.opacity = U.clear; }
        U.crackM.material.opacity = 1 - U.clear;
        U.mini.material.opacity = U.K.glass ? U.clear : 0; U.mini.rotation.y = .2 * Math.sin(time * .7);
        U.glow.material.opacity = U.K.glass ? .1 + .3 * U.clear + .04 * Math.sin(time * 2) : 0;
      }
      U.string.visible = mode !== 'burst' || (!!GARLAND && clock.elapsedTime - burstT0 < .3);   // мотузочка зникає, щойно іграшка розкололась
    }
    if (FLAT && mode === 'burst' && pack) {
      const b = time - burstT0, U = pack.userData;
      if (U.shards) {
        if (U.frost.visible) { U.frost.visible = false; U.shards.forEach(sh => { sh.visible = true; }); const wp = new THREE.Vector3(); U.body.getWorldPosition(wp); wp.y += (OH / 2 - 390) / OH * OHU * pack.scale.x; wp.z += .6; { const st = BRKX ? U.brk : BREAK[U.kind]; if (st === 'pop') { emitSparks(wp, 420, 2.1, [[1, .3, .55], [.3, .8, 1], [1, .85, .2], [.5, 1, .5], [.8, .4, 1]]); } else if (st === 'dust') emitSparks(wp, 200, .6, [[1, .85, .5], [1, .95, .8], [.9, .7, .4]]); else if (st === 'implode') { } else if (st === 'crumb') emitSparks(wp, 160, 1.1, [[.9, .55, .25], [.7, .4, .18], [1, .85, .6]]); else if (st === 'snow') { emitSparks(wp, 260, .9, [[1, 1, 1], [.85, .92, 1], [.9, .95, 1]]); emitSparks(wp, 90, 1.5); } else if (st === 'tiles') { emitSparks(wp, 120, 1.6, [[1, 1, 1], [.8, .9, 1], [1, .85, .95]]); emitSparks(wp, 120, 1.5); } else emitSparks(wp, 240, 1.5); }
          sndBreak(U.kind); if (packDay && packDay.n === N) { finaleT0 = time; sndFinale(); }
          burstFlare.position.copy(wp); burstFlare.userData.t0 = time;
          cardDelay = BRKX ? ({ dust: .9, halves: .55, slice: .5, implode: .55, spiral: .6, drop: .45 }[U.brk] || 0) : 0; U.boom = 0;
          cardFrom.copy(wp); cardGroup.visible = true; ry = Math.PI; cardFree = 0; statP = 0; camZT = .45 + (GLOSS ? fitZ(CHU * 1.08, CWU * 1.04) : fitZ(CHU * 1.3, CWU * 1.18)); }   // картка народжується з центру розбитої іграшки
        const tt = Math.min(b, 2.6), bs = BRKX ? U.brk : 'shatter';
        if (BRKX && bs !== 'shatter') brkAnim(U, bs, tt, b, dt, time);
        else { const grav = BREAK[U.kind] === 'crumb' ? 4.2 : BREAK[U.kind] === 'snow' ? 1.4 : 2.2;
        U.shards.forEach(sh => { const d = sh.userData; sh.position.set(d.c.x + d.v.x * tt, d.c.y + d.v.y * tt - grav * tt * tt, d.c.z + d.v.z * tt); sh.rotation.set(d.r.x * tt, d.r.y * tt, d.r.z * tt); }); }
        U.shardMat.opacity = 1 - (BRKX && (bs === 'dust' || bs === 'spiral' || bs === 'drop') ? seg(b, 1.3, 2.4) : seg(b, .7, 1.5)); { const fb = time - burstFlare.userData.t0; burstFlare.material.opacity = Math.max(0, 1 - fb / .7); burstFlare.scale.setScalar(3 + 14 * eOut(clamp(fb / .7))); burstFlare.material.rotation = fb * .4; } U.shardMat.emissiveIntensity = .7 * (1 - seg(b, 0, .8));
      } else if (U.halves) {
        if (U.frost.visible) { U.frost.visible = false; U.crackM.visible = false; U.halves.forEach(h => { h.visible = true; }); }
        const e = eOut(seg(b, 0, 1.4)), lid = U.K.split === 'lid';
        U.halves.forEach((h, i) => { const s = i ? 1 : -1;
          if (lid) { h.position.set(i ? 0 : -.6 * e, i ? -1.2 * e : 1.7 * e, 0); h.rotation.z = i ? 0 : .4 * e; }
          else { h.position.set(s * 2.3 * e, -.5 * e * e, 0); h.rotation.z = -s * .3 * e; }
          h.material.opacity = 1 - seg(b, .8, 1.6); });
      } else if (U.clearM) { U.clearM.material.opacity = 1 - seg(b, 0, .9); U.clearM.scale.setScalar(1 + .12 * eOut(seg(b, 0, .9))); U.crackM.material.opacity = 0; }
      const mu = eS(seg(b, .2, 1.1));
      U.mini.material.opacity = GLOSS ? 0 : (U.halves ? seg(b, .1, .4) : 1) * (1 - seg(b, .8, 1.1)); U.mini.rotation.y *= .9;
      U.mini.position.z = -.03 + 1.6 * mu; U.mini.scale.setScalar(U.K.mini * (1 + .6 * mu));
      U.glow.material.opacity = (GARLAND ? .18 : .45) * Math.sin(Math.PI * seg(b, 0, 1.6)); U.glow.scale.setScalar(4 + 3 * seg(b, 0, 1.4));
      flash = (GLOSS ? .3 : .12) * Math.sin(Math.PI * seg(b, GLOSS ? 0 : .3, GLOSS ? .7 : 1.1));
      if (b > .8 && !cardGroup.visible) { cardGroup.visible = true; ry = Math.PI; cardFree = 0; statP = 0; if (GARLAND) camZT = .45 + (GLOSS ? fitZ(CHU * 1.08, CWU * 1.04) : fitZ(CHU * 1.3, CWU * 1.18)); }
      if (GARLAND && b > 2.1 && flipTo === null && Math.cos(ry) < 0 && !drag) flipTo = Math.round(ry / Math.PI) * Math.PI + Math.PI;   // м'який переворот ще під час появи
      if (b > 3.0) { pack.parent.remove(pack); pack = null; showCard(packDay, true); }
    }

    // упаковка
    if (GIFT === 'pack' && pack && (mode === 'pack' || mode === 'burst' || mode === 'idle')) {
      const tp = mode === 'idle' ? 1 : clamp(t / 1.2);
      const ep = eOut(tp);
      pack.scale.setScalar(lerp(.42, 1, mode === 'pack' ? ep : 1));
      pack.position.lerp(tmp.set(0, 0, 0), mode === 'pack' ? .08 : 1);
      const hitA = Math.exp(-(time - hitT) * 7) * (time - hitT < 2 ? 1 : 0);
      pack.rotation.set(.06 * P.pack.sway * Math.sin(time * .6) - shy * .12 * P.pack.sway + hitA * .05 * Math.sin(time * 50), .1 * Math.sin(time * .5) + shx * .25 + hitA * .12 * Math.sin(time * 43), hitA * .08 * Math.sin(time * 37));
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
    if (GIFT === 'pack' && mode === 'burst' && pack) {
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
      const tb = fromBurst ? time - burstT0 - (GLOSS ? cardDelay : .7) : 99;
      const free = fromBurst ? (GLOSS ? eS(seg(tb, .05, 1.7)) : eS(seg(tb, .2, 2.2))) : 1;
      cardFree = Math.max(cardFree, free);
      // після виходу: автоматичний переворот на лицьовий бік
      if (mode === 'card' && time - cardT0 < .1 && Math.cos(ry) < 0 && !drag && flipTo === null) flipTo = Math.round(ry / Math.PI) * Math.PI + Math.PI;
      if (!drag) {
        if (flipTo !== null) { vy += ((flipTo - ry) * (GARLAND ? 20 : 38) - vy * (GARLAND ? 7.2 : 7.5)) * dt; if (Math.abs(flipTo - ry) < .002 && Math.abs(vy) < .01) flipTo = null; }
        else { const tg = Math.round(ry / Math.PI) * Math.PI, sp = Math.abs(vy) > 2.2 ? 0 : 1; vy += ((tg - ry) * 26 * sp - vy * (sp ? 6.5 : 1.6)) * dt; }
        ry += vy * dt; vx += (-rx * 30 - vx * 7) * dt; rx += vx * dt;
      }
      const showsFront = Math.cos(ry) > 0;
      if (giftLayer.visible) { const t = clock.elapsedTime; giftLayer.position.y = Math.sin(t * 1.4) * P.card.float; giftLayer.rotation.z = Math.sin(t * .9) * .025; glowLayer.material.opacity = P.card.glow + Math.sin(t * 2.1) * P.card.glowPulse; glowLayer.scale.setScalar(1 + Math.sin(t * 1.4) * .04); }
      
      if (GLOSS) { cardGroup.position.set(lerp(cardFrom.x, 0, cardFree), lerp(cardFrom.y, CHU * .045, cardFree) + .04 * Math.sin(time * 1.1), lerp(cardFrom.z, .45, cardFree)); cardGroup.scale.setScalar(lerp(.1, 1, cardFree)); }
      else { cardGroup.position.set(0, lerp(GARLAND ? -.15 : -.4, 0, cardFree) + .04 * Math.sin(time * 1.1), lerp(0, .45, cardFree));
      cardGroup.scale.setScalar(lerp(GARLAND ? .3 : .86, 1, cardFree)); }   // гірлянда: картка виростає з розколотої іграшки
      cardGroup.rotation.order = 'YXZ';
      cardGroup.rotation.set(rx + (shy * .1 + .04 * Math.sin(time * .6)) * P.card.tilt, ry + (shx * .16 + .05 * Math.sin(time * .8)) * P.card.tilt, .01 * Math.sin(time * .7));
      cardGlow.position.set(0, 0, -.75); cardGlow.material.opacity = .28 * cardFree;
      if (GLOSS) { holoU.uOp.value = cardFree; holoU.uTilt.value.set(Math.sin(ry) * 1.4 + shx * 1.2 + .3 * Math.sin(time * .4), rx * 1.4 + shy * 1.0); }
      aura.material.opacity = (STARRY ? P.card.aura : 0) * cardFree * (.9 + .1 * Math.sin(time * 1.3)); aura.scale.setScalar(24 + Math.sin(time * .9));
    } else { cardGlow.material.opacity = 0; aura.material.opacity *= .95; }
    if (GARLAND) {
      const on = cardGroup.visible ? cardFree : 0, introOn = mode === 'intro' ? 1 : 0;
      if (introOn && !rimMesh.parent) { buildSparkles(); cardGroup.add(rimMesh); scene.add(tintAura); sparkles.forEach(s => scene.add(s)); }
      aura.material.opacity = 0; cardGlow.material.opacity = 0;
      if (!rimMesh.parent) { buildSparkles(); cardGroup.add(rimMesh); scene.add(tintAura); sparkles.forEach(s => scene.add(s)); }
      rimMesh.material.opacity = (glowMode === 'rim' ? .5 + .06 * Math.sin(time * 1.4) : 0) * on;
      tintAura.material.color.set(glowTint()); tintAura.material.opacity = (glowMode === 'tint' ? .55 : 0) * on; tintAura.position.set(0, cardGroup.position.y, -2);
      // зірочки розкидані випадково по екрану й мерехтять на місці
      const zS = -1.2, hh = Math.tan(camera.fov * Math.PI / 360) * (camera.position.z - zS), hw = hh * camera.aspect;
      // рівень зірочок плавно тягнеться до цілі: не блимають при зміні екранів
      const sT = mode === 'intro' || mode === 'card' ? 1 : mode === 'idle' ? 0 : .85; sLvl += (sT - sLvl) * (1 - Math.exp(-dt * 1.2));
      if (GLOSS) sparkles.forEach((sp, i) => { const u = sp.userData, fl = Math.pow(Math.max(0, Math.sin(time * (.9 + (i % 5) * .17) + u.ph * 3)), 14), tw = .3 + .25 * Math.sin(time * 2.3 + u.ph * 5) + fl;   // спалах: зірочка різко розгоряється й обертається
        sp.position.set(camera.position.x + u.nx * hw, camera.position.y + u.ny * hh, zS); sp.scale.setScalar(u.s * (hh / 4) * (.55 + .9 * fl + .15 * Math.sin(time * 3 + u.ph))); sp.material.rotation = u.ph + time * .15 + fl * .5;
        sp.material.opacity = Math.min(1, tw) * sLvl; });
      else sparkles.forEach((sp, i) => { const u = sp.userData, tw = .5 + .5 * Math.sin(time * .7 + u.ph);
        sp.position.set(camera.position.x + u.nx * hw, camera.position.y + u.ny * hh, zS); sp.scale.setScalar(u.s * (hh / 4) * (.8 + .2 * tw)); sp.material.rotation = .1 * Math.sin(time * .5 + u.ph);
        sp.material.opacity = (.55 + .45 * tw) * sLvl; });
    }

    // пил
    for (let i = 0; i < NP; i++) { const [x, y, z, s, p] = dseed[i]; dpos[i * 3] = x + Math.sin(time * .3 + p) * .4; dpos[i * 3 + 1] = ((y + time * s + 12) % 24 + 24) % 24 - 12; dpos[i * 3 + 2] = z; }
    if (NP) dGeo.attributes.position.needsUpdate = true; stepFlakes(time);
    film.uniforms.uFlash.value = flash;
    bloom.strength = P.scene.bloom + flash * .6;
    composer.render();
  }

  // на першому екрані гірлянда вже висить угорі й тихенько гойдається
  async function introGarland() { if (!GARLAND) return; const d = A.pending();
    if (A.openedDays().length && document.fonts) await Promise.race([Promise.all([document.fonts.load('700 40px Caveat'), document.fonts.load('500 40px Caveat'), document.fonts.load('700 30px Oswald'), document.fonts.load('600 40px Lora'), document.fonts.load('400 40px Kurale', 'Зазирни під ялинку їЇєЄіІґ'), document.fonts.load('400 40px "Yeseva One"', 'ДЛЯ ТАНІ ГРУДНЯ 0123456789'), document.fonts.load('400 40px Lobster', '?'), document.fonts.load('700 40px "Playfair Display"'), document.fonts.load('italic 500 40px "Playfair Display"')]), new Promise(r => setTimeout(r, 800))]).catch(() => {});
    if (mode !== 'intro') return;
    if (garland) { garland.userData.rope.material.map.dispose(); (garland.userData.holds || []).forEach(h => { const pu = h.userData.p && h.userData.p.userData; if (pu && pu.card) pu.frost.material.map.dispose(); });
      garland.traverse(o => { if (o.material && o.material.dispose) o.material.dispose(); }); }   // звільняємо пам'ять старої гірлянди
    garland = null; buildReel(d); reel.position.set(-rowFrom, INTRO_LIFT, 0);
    if (GLOSS && d) setTimeout(() => { try { // заздалегідь готуємо уламки й шейдери, щоб не було ривка на розломі
      const tmp = makeGloss(dayKind(d), true); tmp.userData.shards.forEach(sh => { sh.visible = true; }); tmp.position.set(0, -50, 0); scene.add(tmp); sparkPts.visible = true; burstFlare.visible = true;
      renderer.compile(scene, camera); scene.remove(tmp); } catch (e) {} }, 400); }
  // ---------- Перший екран ----------
  resize();
  const pend = A.pending();
  const first = data.days[0];
  if (data.today < first.date) {
    // ще рано: закрита упаковка і відлік
    pack = makePack('gift', 0, GIFT === 'bauble' ? '#ffd0dc' : '#c3c7ce', true); scene.add(pack); if (GIFT === 'pack') pack.add(tear, tearHead, leakCore); tear.material.opacity = 0; tearHead.visible = false;
    mode = 'idle'; camZT = camZ = targetZ() * 1.08;
    showIntro(COPY.leadBefore, `Перший подарунок ${A.fmtDate(first.date)} · ${A.inDays(A.daysBetween(data.today, first.date))}`, false);
    $('#intro').style.justifyContent = 'flex-start'; $('#intro').style.paddingTop = '8vh';
  } else if (GARLAND) {
    toIntro(); camZ = camZT;
  } else if (pend) {
    mode = 'intro'; camZT = camZ = targetZ(); introGarland();
    showIntro(A.openedDays().length ? COPY.leadAgain : COPY.lead, '', true);
  } else {
    const op = A.openedDays(); const last = op[op.length - 1];
    if (last) showCard(last, false); else { mode = 'intro'; showIntro(COPY.lead, '', false); }
    camZ = camZT;
  }
  renderer.setAnimationLoop(frame);
  window.__adv = { get mode() { return mode; }, dbg: { get tree() { return tree; }, get garland() { return garland; }, front: (n, steps, st) => drawSquareFront({ n, _decoy: st, date: '2026-12-' + (16 + n), secret: { hint: { steps } } }).toDataURL('image/jpeg', .9), back: n => { const c = cv(CW, CH); drawSquareBack(c.getContext('2d'), n); return c.toDataURL('image/jpeg', .9); }, orn: k => { const C = ornCanvases(k); return [C.full.toDataURL(), C.clear ? C.clear.toDataURL() : null]; }, insideGroup, crackM, leak, get pack() { return pack; }, bloom, film } };
}
