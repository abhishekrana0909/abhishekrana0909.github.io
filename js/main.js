import * as THREE from 'three';

if (window.__failsafe) throw new Error('static page mode');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const touch = matchMedia('(hover:none),(pointer:coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => innerWidth < 761;
const rand = (a, b) => a + Math.random() * (b - a);
const wait = s => new Promise(r => gsap.delayedCall(s, r));
gsap.registerPlugin(ScrollTrigger);

/* ================= SOUND (WebAudio, no files) =================
   Only two places make sound: the intro name typing and the 8 website slides. */
const Sound = (() => {
  let ctx, out, master, noise, on = true, keys = null, lastKey = -1;
  // sprite: 7 keystrokes sliced from Mixkit "Typing on an electronic device" (KEY_SLOT s each),
  // then Mixkit "Sci Fi confirmation" at CONF_AT for CONF_LEN s (played once, after PORTFOLIO is typed)
  const KEY_SLOT = 0.12, KEY_N = 7, CONF_AT = 0.84, CONF_LEN = 1.1;
  // one-shot effects (Mixkit, trimmed): name -> buffer. Peaks: fall .256s, impact .932s, dust .03s, gather 1.439s, snap .088s, slide .226s
  const FX = ['fall', 'impact', 'dust', 'gather', 'snap', 'slide'], fxBuf = {};
  const fxData = Object.fromEntries(FX.map(n => [n, fetch(`audio/fx/${n}.mp3?v=1`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)]));
  const keyData = fetch('audio/type-hud.wav?v=1').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const init = () => {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = on ? 1 : 0;
    out = comp; comp.connect(master).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    keyData.then(b => b && new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).then(buf => { if (buf) keys = buf; }).catch(() => {});
    FX.forEach(n => fxData[n].then(b => b && new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).then(buf => { if (buf) fxBuf[n] = buf; }).catch(() => {}));
  };
  const playPart = (at, len, v, rate = 1) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = keys; s.playbackRate.value = rate; g.gain.value = v;
    s.connect(g).connect(out); s.start(ctx.currentTime + 0.002, at, len);
  };
  const playKey = i => playPart(i * KEY_SLOT, KEY_SLOT, 0.6, 0.97 + Math.random() * 0.06);
  const ok = () => on && ctx && ctx.state === 'running';
  const osc = (type, f, t, d, v, f2) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.03);
  };
  const nz = (type, f, t, d, v, q = 1, f2 = 0) => {
    const src = ctx.createBufferSource(); src.buffer = noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.12, d * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(fl).connect(g).connect(out); src.start(t, Math.random() * 0.5, d + 0.05);
  };
  return {
    get on() { return on; },
    unlock() { init(); if (ctx.state !== 'running') ctx.resume(); },
    enable(v) {
      on = v; init(); ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(v ? 1 : 0, ctx.currentTime + 0.2);
      return on;
    },
    // robotic, computer-terminal key
    type(final = false) {
      if (!ok()) return;
      if (keys) {
        let i; do { i = (Math.random() * KEY_N) | 0; } while (i === lastKey); lastKey = i;
        playKey(i); return;
      }
      const t = ctx.currentTime + 0.002, f = [880, 988, 1175, 1319, 1480][(Math.random() * 5) | 0];
      osc('square', f, t, 0.045, 0.045);
      osc('sine', f * 2.01, t, 0.03, 0.02);
      nz('highpass', 5200, t, 0.012, 0.09, 0.7);
      nz('bandpass', 1800, t + 0.004, 0.03, 0.05, 6);
      if (final) { osc('square', 220, t + 0.02, 0.12, 0.03, 110); osc('sine', 1760, t + 0.03, 0.25, 0.02); }
    },
    fx(name, vol = 0.8, rate = 1, offset = 0) {
      if (!ok() || !fxBuf[name]) return;
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = fxBuf[name]; g.gain.value = Math.min(1, vol); src.playbackRate.value = rate;
      src.connect(g).connect(out); src.start(ctx.currentTime + 0.002, offset);
    },
    // once, when PORTFOLIO is fully typed
    confirm() { if (ok() && keys) playPart(CONF_AT, CONF_LEN, 0.55); },
    slide() {
      if (!ok()) return;
      const t = ctx.currentTime + 0.002;
      nz('bandpass', 500, t, 0.45, 0.06, 1.2, 2600);   // whoosh only (the two beeps were removed on request)
    },
  };
})();

const soundBtn = $('#soundBtn');
const setSoundUI = on => { soundBtn.classList.toggle('on', on); soundBtn.setAttribute('aria-pressed', on); $('#soundLabel').textContent = on ? 'Sound on' : 'Sound off'; };
setSoundUI(true);
soundBtn.addEventListener('click', () => setSoundUI(Sound.enable(!Sound.on)));
['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, () => Sound.unlock(), { passive: true }));

/* ================= CURSOR ================= */
const cursor = $('#cursor'), pill = $('#cursorPill');
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
if (!touch) {
  const cp = { x: mouse.x, y: mouse.y };
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('pointerdown', () => cursor.classList.add('down'));
  addEventListener('pointerup', () => cursor.classList.remove('down'));
  gsap.ticker.add(() => {
    cp.x += (mouse.x - cp.x) * 0.22; cp.y += (mouse.y - cp.y) * 0.22;
    cursor.style.transform = `translate3d(${cp.x}px,${cp.y}px,0)`;
  });
  document.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-cursor]');
    if (t) { pill.textContent = t.dataset.cursor; cursor.classList.add('on'); }
    else cursor.classList.remove('on');
  });
}

/* ================= SMOOTH SCROLL ================= */
// if the smooth-scroll library fails to load, fall back to normal scrolling
const lenis = window.Lenis ? new Lenis({ lerp: 0.1, smoothWheel: true }) : {
  on() {}, raf() {}, stop() {}, start() {},
  scrollTo(el) { if (el === 0) window.scrollTo({ top: 0, behavior: 'smooth' }); else el.scrollIntoView({ behavior: 'smooth' }); },
};
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(t => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); const el = id === '#top' ? 0 : $(id);
  if (el === null) return; e.preventDefault();
  lenis.scrollTo(el, { duration: 1.6, offset: el ? -gsap.getProperty(el, 'y') : 0 });   // offset: ignore the curtain shift
}));

/* ================= HERO PARTICLES ================= */
const Hero = (() => {
  const canvas = $('#heroCanvas'), section = $('#hero');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { document.documentElement.classList.add('no-webgl'); return { ready: Promise.resolve(), intro() {} }; }
  const pr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 5;
  const uniforms = {
    uTime: { value: 0 }, uIntro: { value: reduce ? 1 : 0 }, uScatter: { value: 0 },
    uMouse: { value: new THREE.Vector2(9, 9) }, uVel: { value: new THREE.Vector2() }, uMouseStr: { value: 0 }, uSize: { value: 10 }, uPR: { value: pr },
  };
  const vert = `
    uniform float uTime,uIntro,uScatter,uSize,uPR,uMouseStr; uniform vec2 uMouse,uVel;
    attribute vec3 aStart; attribute float aLum,aSeed;
    varying float vLum,vA,vHole;
    void main(){
      float t = clamp(uIntro*1.7 - aSeed*0.7, 0., 1.);
      t = 1. - pow(1. - t, 4.);
      vec3 p = mix(aStart, position, t);
      float settle = 1. - t;
      p.x += sin(uTime*1.3 + aSeed*40.)*(0.0012 + settle*0.02);
      p.y += cos(uTime*1.1 + aSeed*31.)*(0.0012 + settle*0.02);
      vec2 d = p.xy - uMouse; float dist = length(d);
      float f = smoothstep(0.1, 0.0, dist) * uMouseStr * t;
      vec2 swirl = vec2(sin(aSeed*91. + uTime*4.), cos(aSeed*57. + uTime*3.3));
      p.xy += (normalize(d + 1e-5) * 0.035 + swirl * 0.05 * aSeed + uVel * (0.4 + aSeed*1.6)) * f;
      p.z += f * (0.15 + aSeed*0.9);
      p += (aStart - position) * uScatter * (0.35 + aSeed);
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      float sz = uSize * (0.8 + aLum*0.4) * uPR / max(-mv.z, 2.5);
      gl_PointSize = min(sz, 6. * uPR);
      vLum = aLum; vA = t * (1. - uScatter*0.85); vHole = f;
    }`;
  const frag = `
    varying float vLum,vA,vHole;
    void main(){
      vec2 c = gl_PointCoord - .5; float r = length(c); if (r > .5) discard;
      float a = smoothstep(.5, .2, r);
      vec3 col = vec3(pow(vLum, .85));
      gl_FragColor = vec4(col * (1. + vHole*0.6), a * (0.3 + vLum*0.7) * (0.15 + 0.85*vA));
    }`;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending });
  const group = new THREE.Group(); scene.add(group);
  let points, rows = 1, aspectImg = 0.73;


  const ready = new Promise(res => {
    const img = new Image(); img.src = 'images/abhishek-p.png';
    img.onload = () => {
      const W = img.width, H = img.height; aspectImg = W / H;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const data = cx.getImageData(0, 0, W, H).data;
      const step = small() ? 3 : 2; rows = H / step;
      const pos = [], start = [], lum = [], seed = [];
      for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
        const i = (y * W + x) * 4, a = data[i + 3];
        if (a < 120) continue;
        const l = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
        pos.push((x / W - 0.5) * aspectImg * 2, (0.5 - y / H) * 2, 0);
        const th = rand(0, Math.PI * 2), rr = rand(1.6, 4.5);
        start.push(Math.cos(th) * rr * 1.3, Math.sin(th) * rr * 0.8, rand(-3, 0.6));
        lum.push(Math.min(1, 0.04 + l * 1.05)); seed.push(Math.random());
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 3));
      g.setAttribute('aLum', new THREE.Float32BufferAttribute(lum, 1));
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
      points = new THREE.Points(g, mat); points.frustumCulled = false; group.add(points);
      resize(); res();
    };
    img.onerror = () => res();
  });

  let visH = 1, visW = 1;
  function resize() {
    const w = section.clientWidth, h = section.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); visW = visH * camera.aspect;
    const photoH = Math.min(visH * 0.9, (visW * 0.96) / aspectImg);
    group.scale.setScalar(photoH / 2);
    group.position.set(0, -visH / 2 + photoH / 2, 0);
    uniforms.uSize.value = (photoH / visH * h / rows) * camera.position.z * 1.15;
  }
  addEventListener('resize', resize);
  const fadeMask = () => {
    const hr = section.getBoundingClientRect(), tr = $('#heroName').getBoundingClientRect();
    const a = tr.top - hr.top + tr.height * 0.35, b = tr.bottom - hr.top + 4;
    const m = `linear-gradient(180deg,#000 0px,#000 ${a}px,transparent ${b}px)`;
    canvas.style.webkitMaskImage = m; canvas.style.maskImage = m;
  };
  document.fonts.ready.then(fadeMask); addEventListener('resize', fadeMask); fadeMask();

  const target = new THREE.Vector2(9, 9), cur = new THREE.Vector2(9, 9);
  let strT = 0;
  const setFromClient = (cx, cy) => {
    const r = section.getBoundingClientRect();
    const wx = ((cx - r.left) / r.width - 0.5) * visW, wy = (0.5 - (cy - r.top) / r.height) * visH;
    target.set((wx - group.position.x) / group.scale.x, (wy - group.position.y) / group.scale.y);
  };
  section.addEventListener('pointermove', e => { setFromClient(e.clientX, e.clientY); strT = 1; });
  section.addEventListener('pointerleave', () => { strT = 0; });
  section.addEventListener('touchmove', e => { const t = e.touches[0]; setFromClient(t.clientX, t.clientY); strT = 1; }, { passive: true });
  section.addEventListener('touchend', () => { strT = 0; });

  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(section);
  const clock = new THREE.Clock();
  gsap.ticker.add(() => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;
    const px = cur.x, py = cur.y; cur.lerp(target, 0.18); uniforms.uMouse.value.copy(cur);
    const v = uniforms.uVel.value; v.x += ((cur.x - px) * 3 - v.x) * 0.2; v.y += ((cur.y - py) * 3 - v.y) * 0.2; v.clampLength(0, 0.12);
    uniforms.uMouseStr.value += (strT - uniforms.uMouseStr.value) * 0.06;
    group.rotation.y = (mouse.x / innerWidth - 0.5) * 0.1; group.rotation.x = (mouse.y / innerHeight - 0.5) * -0.04;
    renderer.render(scene, camera);
  });

  if (reduce) gsap.to(uniforms.uScatter, { value: 1, ease: 'none', scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true } });
  return {
    ready,
    intro(d = 3.4) { gsap.fromTo(uniforms.uIntro, { value: reduce ? 1 : 0 }, { value: 1, duration: reduce ? 0.01 : d, ease: 'none' }); },
  };
})();

/* ================= TEXT HELPERS ================= */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+/<>!?';
function scramble(el, text, dur = 0.9, onLetter) {
  return new Promise(res => {
    const len = text.length, o = { p: 0 }; let last = -1;
    gsap.to(o, {
      p: 1, duration: dur, ease: 'power2.out',
      onUpdate() {
        const n = Math.floor(o.p * len); let s = '';
        if (n !== last) { last = n; onLetter && onLetter(n); }
        for (let i = 0; i < len; i++) s += i < n || text[i] === ' ' ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.textContent = s;
      },
      onComplete() { el.textContent = text; res(); },
    });
  });
}
function splitChars(el, cls = '') {
  const t = el.textContent; el.textContent = '';
  return [...t].map(c => { const s = document.createElement('span'); s.className = 'ch ' + cls; s.textContent = c === ' ' ? ' ' : c; el.appendChild(s); return s; });
}
function splitWords(root) {
  const walk = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
          else { const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s); }
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
  };
  walk(root); return $$('.w', root);
}

/* ================= LOADER ================= */
const heroH1 = $('#heroName');
heroH1.classList.remove('chrome');
const heroChars = splitChars($('span', heroH1), 'chrome');
gsap.set(heroH1, { opacity: 0 });
gsap.set(['.hero__sub', '.hero__top', '.hero__hint'], { opacity: 0 });
gsap.set('#dock', { opacity: 0, y: 24 });

function heroUI() {
  gsap.to(['.hero__sub', '.hero__top', '.hero__hint'], { opacity: 1, duration: 1, delay: 0.6, stagger: 0.12 });
  gsap.to('#dock', { opacity: 1, y: 0, duration: 0.9, delay: 1, ease: 'expo.out' });
  document.body.classList.remove('is-loading');
  lenis.start(); ScrollTrigger.sort(); ScrollTrigger.refresh();
  Dust.arm();
}

const ROBO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*/<>';

async function typeLetter(span, ch, final = false) {
  span.style.opacity = 1;
  for (let k = 0; k < 2; k++) { span.textContent = ROBO[(Math.random() * ROBO.length) | 0]; await wait(0.03); }
  span.textContent = ch; Sound.type(final);
  gsap.fromTo(span, { filter: 'brightness(2.2)' }, { filter: 'brightness(1)', duration: 0.35 });
}

/* dust kicked up where the letters land: a short-lived canvas of soft grains and puffs */
function dustBurst(parent, points, fs, amount = 1) {
  const cv = document.createElement('canvas'), dpr = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight;
  cv.className = 'dust-burst'; cv.width = W * dpr; cv.height = H * dpr; parent.appendChild(cv);
  const c = cv.getContext('2d'); c.scale(dpr, dpr);
  // one soft dot, drawn once and stamped per particle (much cheaper than a gradient per particle per frame)
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const dc = dot.getContext('2d'), dg = dc.createRadialGradient(32, 32, 0, 32, 32, 32);
  dg.addColorStop(0, 'rgba(214,206,194,1)'); dg.addColorStop(1, 'rgba(214,206,194,0)'); dc.fillStyle = dg; dc.fillRect(0, 0, 64, 64);
  const ps = [];
  points.forEach(([x, y]) => {
    for (let k = 0; k < Math.round(34 * amount); k++) {              // grains
      const dir = Math.random() < 0.5 ? -1 : 1;
      ps.push({ x: x + rand(-fs * 0.2, fs * 0.2), y, vx: dir * rand(40, 300), vy: -rand(30, 230), r: rand(0.8, 2.6), life: rand(0.6, 1.4), t: 0, a: rand(0.5, 0.9), g: 260 });
    }
    for (let k = 0; k < Math.max(2, Math.round(5 * amount)); k++)    // soft clouds
      ps.push({ x: x + rand(-fs * 0.3, fs * 0.3), y: y - rand(0, fs * 0.15), vx: rand(-60, 60), vy: -rand(10, 50), r: rand(fs * 0.15, fs * 0.3), grow: rand(fs * 0.5, fs * 1.1), life: rand(1, 1.7), t: 0, a: rand(0.12, 0.22), g: 0, cloud: true });
  });
  let last = performance.now();
  const step = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    c.clearRect(0, 0, W, H); let alive = 0;
    for (const p of ps) {
      p.t += dt; if (p.t >= p.life) continue; alive++;
      p.vx *= 1 - dt * 2.2; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.t / p.life, r = p.cloud ? p.r + p.grow * (1 - k) : p.r;
      c.globalAlpha = p.a * k; c.drawImage(dot, p.x - r, p.y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
    if (alive) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
function shake(el, amp, n = 9) {
  const tl = gsap.timeline();
  for (let k = 0; k < n; k++) { const a = amp * (1 - k / n); tl.to(el, { x: rand(-a, a), y: rand(-a, a), duration: 0.045, ease: 'none' }); }
  return tl.to(el, { x: 0, y: 0, duration: 0.08 });
}

// the intro plays on every visit. It is left out only right after "Skip intro" and on #section links.
const SKIP = 'skipIntro';
const skipped = (() => { try { const v = sessionStorage.getItem(SKIP); sessionStorage.removeItem(SKIP); return !!v; } catch (e) { return false; } })();
const direct = skipped || location.hash.length > 1;

async function runLoader() {
  const loader = $('#loader'), word = $('#loaderWord'), glow = $('.loader__glow'), count = $('#loaderCount');
  const gate = $('#gate');
  if (reduce || direct) {
    loader.remove(); gsap.set(heroH1, { opacity: 1 }); await Hero.ready; Hero.intro(); heroUI();
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView());
    return;
  }
  // skip: reopen the page once without the intro, so no half-finished animation or sound keeps running
  const skip = $('#skipIntro');
  skip.hidden = false;
  loader.removeAttribute('aria-hidden');
  skip.addEventListener('click', e => { e.stopPropagation(); try { sessionStorage.setItem(SKIP, '1'); } catch (err) {} history.replaceState(null, '', location.pathname); location.reload(); });

  // click to enter (browsers only allow sound after a click)
  gsap.fromTo(glow, { scale: 0 }, { scale: 1, duration: 0.8, ease: 'back.out(3)' });
  gsap.to(glow, { scale: 1.35, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  gsap.from(gate, { opacity: 0, y: 10, duration: 0.8, delay: 0.3 });
  await new Promise(res => {
    const go = withSound => { setSoundUI(Sound.enable(withSound)); res(); };
    $('#enterSound').addEventListener('click', () => go(true), { once: true });
    $('#enterMute').addEventListener('click', e => { e.stopPropagation(); go(false); }, { once: true });
    const kd = e => { if (e.key === 'Enter' && e.target !== skip) { removeEventListener('keydown', kd); go(true); } }; addEventListener('keydown', kd);
  });
  gsap.killTweensOf(glow);
  gsap.to(gate, { opacity: 0, duration: 0.25, onComplete: () => gate.remove() });
  const c = { v: 0 };
  gsap.to(c, { v: 100, duration: 6, ease: 'power1.inOut', onUpdate: () => { count.textContent = String(Math.round(c.v)).padStart(3, '0'); } });

  // 1. ABHISHEK is thrown down letter by letter onto a floor: real rigid bodies (Matter.js) that collide, tumble and pile up.
  //    Sound, dust and shake come from the engine's collision events, so they land exactly on each hit.
  gsap.to(glow, { scale: 0.3, opacity: 0, duration: 0.4 });
  word.className = 'loader__word name'; gsap.set(word, { opacity: 1, filter: 'none' });
  word.textContent = 'ABHISHEK';
  const chs = splitChars(word, 'chrome');
  chs.forEach(s => { s.style.opacity = 0; });
  await Promise.race([document.fonts.load(getComputedStyle(word).font, 'ABHISHEK').catch(() => {}), wait(0.8)]);
  const fs = parseFloat(getComputedStyle(word).fontSize), W = innerWidth, H = innerHeight, n = chs.length, mob = W < 761;
  const rects = chs.map(s => s.getBoundingClientRect()), home = rects.map(r => [r.left + r.width / 2, r.top + r.height / 2]);
  const floorY = mob ? H * 0.7 : Math.min(H * 0.8, home[0][1] + fs * 1.5);   // the floor line (letters rest on it)
  // floor shadows: one soft ellipse per letter, darker and tighter as the letter gets close
  const shadows = chs.map(() => { const d = document.createElement('i'); d.className = 'drop-shadow'; loader.appendChild(d); return d; });
  if (window.Matter) {
    const { Engine, Bodies, Body, Composite, Events } = Matter;
    const engine = Engine.create({ gravity: { x: 0, y: 2.6 }, positionIterations: 10, velocityIterations: 8 });
    const T = 200;                                                               // thick static walls
    Composite.add(engine.world, [
      Bodies.rectangle(W / 2, floorY + T / 2, W * 3, T, { isStatic: true, friction: 0.9, label: 'floor' }),
      Bodies.rectangle(-T / 2 + 4, H / 2, T, H * 4, { isStatic: true, label: 'wall' }),
      Bodies.rectangle(W + T / 2 - 4, H / 2, T, H * 4, { isStatic: true, label: 'wall' })]);
    const capH = fs * 0.7;
    const bodies = chs.map((s, i) => {
      const w = Math.max(fs * 0.18, rects[i].width * 0.9);
      const b = Bodies.rectangle(-999, -999, w, capH, { chamfer: { radius: Math.min(w, capH) * 0.12 }, density: 0.004, restitution: 0.28, friction: 0.55, frictionAir: 0.008, label: 'L' + i });
      b.plugin = { i, lastHit: 0 }; return b;
    });
    // spawn spots: spread across the width, shuffled, so the pile isn't in reading order
    const lanes = gsap.utils.shuffle([...Array(n).keys()]), spread = mob ? W * 0.7 : Math.min(W * 0.5, fs * 3.8);
    const GAP = 0.12;
    let firstFloorHit = true;
    Events.on(engine, 'collisionStart', ev => {
      const now = performance.now();
      for (const pr of ev.pairs) {
        const A = pr.bodyA, B = pr.bodyB, L = A.label[0] === 'L' ? A : B, other = L === A ? B : A;
        if (L.label[0] !== 'L') continue;
        const nrm = pr.collision.normal, rv = { x: A.velocity.x - B.velocity.x, y: A.velocity.y - B.velocity.y };
        const impact = Math.abs(rv.x * nrm.x + rv.y * nrm.y);                      // px per step along the contact normal
        if (impact < 1.2 || now - L.plugin.lastHit < 90) continue;
        L.plugin.lastHit = now;
        const k = Math.min(1, impact / 22), sp = pr.collision.supports[0] || L.position;
        if (other.label === 'floor') {
          if (firstFloorHit && impact > 8) { firstFloorHit = false; Sound.fx('impact', 0.75, 1, 0.86); }   // the big boom, started at its peak
          Sound.fx('dust', 0.25 + k * 0.6, rand(0.88, 1.12));
          if (impact > 4) dustBurst(loader, [[sp.x, floorY]], fs, 0.25 + k * 0.7);
          if (impact > 6) shake(loader, Math.min(18, fs * 0.09) * k, 5);
          gsap.fromTo(chs[L.plugin.i], { scaleX: 1 + 0.1 * k, scaleY: 1 - 0.12 * k }, { scaleX: 1, scaleY: 1, duration: 0.35, ease: 'elastic.out(1, 0.4)' });
        } else if (other.label[0] === 'L') {
          Sound.fx('snap', 0.08 + k * 0.3, rand(1.15, 1.45));                       // letter-on-letter clack
        }
      }
    });
    chs.forEach((s, i) => gsap.delayedCall(i * GAP, () => {
      const b = bodies[i], x = W / 2 - spread / 2 + (lanes[i] + 0.5) * spread / n + rand(-fs * 0.1, fs * 0.1);
      Body.setPosition(b, { x, y: -capH - rand(20, 120) });
      Body.setAngle(b, rand(-0.6, 0.6));
      Body.setVelocity(b, { x: rand(-3, 3), y: rand(4, 8) });
      Body.setAngularVelocity(b, rand(-0.18, 0.18));
      Composite.add(engine.world, b);
      s.style.opacity = 1;
      Sound.fx('fall', 0.18, rand(0.9, 1.15));
    }));
    // step the engine on the GSAP ticker (fixed 60 Hz sub-steps) and mirror every body onto its letter + shadow
    await new Promise(done => {
      let acc = 0, still = 0, t0 = performance.now(), last = t0;
      const tick = () => {
        const now = performance.now(); acc += Math.min(50, now - last); last = now;
        while (acc >= 1000 / 60) { Engine.update(engine, 1000 / 60); acc -= 1000 / 60; }
        let moving = false;
        bodies.forEach((b, i) => {
          if (b.position.x < -500) return;
          gsap.set(chs[i], { x: b.position.x - home[i][0], y: b.position.y - home[i][1], rotation: b.angle * 180 / Math.PI });
          const hgt = Math.max(0, floorY - b.position.y - capH / 2), near = Math.max(0, 1 - hgt / (H * 0.6));
          gsap.set(shadows[i], { x: b.position.x, y: floorY, scaleX: 0.5 + near * 0.6, opacity: 0.15 + near * 0.55 });
          if (b.speed > 0.5 || Math.abs(b.angularVelocity) > 0.015) moving = true;
        });
        const allIn = (now - t0) / 1000 > (n - 1) * GAP + 0.3;
        still = allIn && !moving ? still + 1 : 0;
        if (still > 10 || now - t0 > ((n - 1) * GAP + 2.4) * 1000) { gsap.ticker.remove(tick); done(); }
      };
      gsap.ticker.add(tick);
    });
  } else {                                                                       // no engine: a simple drop into place
    chs.forEach((s, i) => { s.style.opacity = 1; gsap.from(s, { y: -H, rotation: rand(-90, 90), duration: 0.6, delay: i * 0.08, ease: 'power2.in' }); });
    await wait(1.4);
  }
  gsap.to(shadows, { opacity: 0, duration: 0.5, onComplete: () => shadows.forEach(d => d.remove()) });
  await wait(0.15);
  // 2. the letters lift and swirl home, centre first; the swirl sound peaks as the last one locks
  Sound.fx('gather', 0.7);
  await wait(0.19);
  const homeOrder = [3, 4, 2, 5, 1, 6, 0, 7], tl = gsap.timeline();
  chs.forEach((s, i) => {
    const d = homeOrder.indexOf(i) * 0.05;
    const x0 = gsap.getProperty(s, 'x'), y0 = gsap.getProperty(s, 'y'), r0 = gsap.getProperty(s, 'rotation');
    tl.to(s, { y: y0 - fs * 0.55, x: x0 * 0.85, rotation: r0 * 0.4, duration: 0.3, ease: 'power2.out' }, d)
      .to(s, { x: 0, y: 0, rotation: 0, duration: 0.6, ease: 'expo.inOut' }, d + 0.3);
  });
  gsap.delayedCall(tl.duration() - 0.09, () => Sound.fx('snap', 0.55));   // the clank's peak on the lock
  await tl;
  shake(word, fs * 0.04, 5);
  gsap.fromTo(chs, { filter: 'brightness(2.6)' }, { filter: 'brightness(1)', duration: 0.5, stagger: 0.02 });
  await wait(0.45);

  // 3. keep only the I, it slides to PORTFOLIO's I
  const iOld = chs[3], x0 = iOld.getBoundingClientRect().left;
  await gsap.to(chs.filter((_, i) => i !== 3), { opacity: 0, y: () => rand(-14, 14), filter: 'blur(6px)', duration: 0.35, stagger: 0.03 });
  word.textContent = 'PORTFOLIO';
  const pchs = splitChars(word, 'chrome');
  pchs.forEach((s, i) => { if (i !== 7) s.style.opacity = 0; });
  const x1 = pchs[7].getBoundingClientRect().left;
  gsap.set(pchs[7], { x: x0 - x1 });
  gsap.delayedCall(0.15, () => Sound.fx('slide', 0.6));   // sweep peaks mid-slide
  await gsap.to(pchs[7], { x: 0, duration: 0.75, ease: 'expo.inOut' });

  // 4. the rest of PORTFOLIO types in around the I
  const order = [0, 1, 2, 3, 4, 5, 6, 8];
  for (let k = 0; k < order.length; k++) { await typeLetter(pchs[order[k]], 'PORTFOLIO'[order[k]], k === order.length - 1); await wait(0.04); }
  await wait(0.1); Sound.confirm();   // typing done: one sci-fi confirmation
  await Promise.all([Hero.ready, wait(0.45)]);

  // 5. PORTFOLIO glides into the hero, photo assembles
  const from = word.getBoundingClientRect(), to = heroH1.getBoundingClientRect();
  const sc = to.width / from.width;
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  Hero.intro(3.2);
  gsap.to(count.parentElement, { opacity: 0, duration: 0.4 });
  gsap.to(loader, { backgroundColor: 'rgba(0,0,0,0)', duration: 1.3, ease: 'power2.inOut' });
  await gsap.to(word, { x: dx, y: dy, scale: sc, duration: 1.3, ease: 'expo.inOut' });
  gsap.set(heroH1, { opacity: 1 });
  loader.remove();
  heroUI();
}

/* hero scroll-out is driven by Dust (below): the word and the photo turn into dust */

/* ================= INTRO ================= */
const words = splitWords($('#introBig'));
gsap.to(words, { opacity: 1, stagger: 0.08, ease: 'none', scrollTrigger: { trigger: '#introBig', start: 'top 80%', end: 'bottom 50%', scrub: true } });
$$('[data-count]').forEach(b => {
  const n = +b.dataset.count, o = { v: 0 };
  ScrollTrigger.create({ trigger: b, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: n, duration: 1.6, ease: 'power2.out', onUpdate: () => { b.textContent = Math.round(o.v); } }) });
});

/* ================= DUST: PORTFOLIO + photo blow away, gather into the Experience heading =================
   A fixed overlay of points in screen px. Each point starts on a pixel of the hero (PORTFOLIO glyphs or the photo),
   blows up into a faint cloud while the hero scrolls out (e1), floats behind the intro, then swirls into a pixel of
   "Experience that shapes my work" as it arrives (e3). Everything is a function of scrollY, so scrolling up plays it backwards. */
const Dust = (() => {
  if (reduce) return { arm() {} };
  const hero = $('#hero'), heroCanvas = $('#heroCanvas'), heroSub = $('.hero__sub');
  const title = $('#experience .h2');
  const cv = document.createElement('canvas'); cv.className = 'dust'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { cv.remove(); return { arm() {} }; }
  const pr = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(pr);
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const U = { uScroll: { value: 0 }, uPin: { value: 1e9 }, uE1: { value: 0 }, uE3: { value: 0 }, uTime: { value: 0 }, uOut: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) }, uPR: { value: pr } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform float uScroll,uPin,uE1,uE3,uTime,uPR; uniform vec2 uRes;
      attribute vec2 aTgt, aCloud; attribute vec4 aRnd; attribute vec3 aC0, aC1; attribute float aSize;
      varying vec3 vCol; varying float vA;
      float ease(float x){ return x*x*(3.-2.*x); }
      void main(){
        vec2 s = position.xy - vec2(0., uScroll);                       // on the hero, moving up with the page
        float k1 = ease(clamp((uE1 - aRnd.x*0.35) / 0.65, 0., 1.));     // staggered break-up
        vec2 cloud = aCloud + vec2(sin(uTime*.25 + aRnd.z*20.)*26., cos(uTime*.21 + aRnd.w*17.)*20.);
        vec2 wind = vec2((aRnd.y - .5)*320. + sin(uTime*.8 + aRnd.z*30.)*30., -140. - aRnd.w*300.) * sin(3.14159*k1);
        vec2 p = mix(s, cloud, k1) + wind;
        float k3 = ease(clamp((uE3 - (1. - aRnd.x)*0.3) / 0.7, 0., 1.)); // staggered gathering
        vec2 t = aTgt - vec2(0., min(uScroll, uPin));                     // the title, moving with its section
        float an = aRnd.z*6.2832 + k3*4.;
        vec2 swirl = vec2(cos(an), sin(an)) * (60. + aRnd.y*160.) * sin(3.14159*k3);
        p = mix(p, t, k3) + swirl;
        gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
        gl_PointSize = aSize * uPR * (1. + 0.35*sin(3.14159*k1));
        vCol = mix(aC0, aC1, k3);
        vA = mix(mix(1., .3, k1), 1., k3);
      }`,
    fragmentShader: `
      uniform float uOut; varying vec3 vCol; varying float vA;
      void main(){ vec2 c = gl_PointCoord - .5; float r = length(c); if (r > .5) discard;
        gl_FragColor = vec4(vCol, smoothstep(.5, .15, r) * vA * uOut); }`,
  });
  let points = null, armed = false, active = false, H = 1, e1a = 0, e1b = 1, e3a = 0, e3b = 1, lastE1 = 0;

  const photo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'images/abhishek-p.png'; });
  // chrome gradient of the hero word (.chrome), as a grey value 0..1 down the glyph
  const CHROME = [[0, 1], [.2, .95], [.4, .81], [.56, .57], [.68, .66], [.86, .9], [1, 1]];
  const chrome = t => { for (let i = 1; i < CHROME.length; i++) if (t <= CHROME[i][0]) { const [a, va] = CHROME[i - 1], [b, vb] = CHROME[i]; return va + (vb - va) * (t - a) / (b - a); } return 1; };
  const rgb = s => (s.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(v => v / 255);

  // every visible pixel of the given characters, in viewport px: [{x, y, ch: {top, h}, col}]
  function glyphPixels(chars, step) {
    let L = 1e9, T = 1e9, R = -1e9, B = -1e9;
    chars.forEach(c => { L = Math.min(L, c.r.left); T = Math.min(T, c.r.top); R = Math.max(R, c.r.right); B = Math.max(B, c.r.bottom); });
    const pad = 20, w = Math.ceil(R - L) + pad * 2, h = Math.ceil(B - T) + pad * 2;
    if (!isFinite(w) || w < 2 || h < 2) return [];
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
    const x = c2.getContext('2d', { willReadFrequently: true });
    const out = [], owner = new Int16Array(w * h).fill(-1);
    chars.forEach((c, i) => {
      x.font = c.font; if ('fontStretch' in x) x.fontStretch = c.stretch;
      const m = x.measureText(c.t), asc = m.fontBoundingBoxAscent || c.r.height * .8, desc = m.fontBoundingBoxDescent || c.r.height * .2;
      const base = c.r.top - T + pad + (c.r.height - (asc + desc)) / 2 + asc;
      x.clearRect(0, 0, w, h); x.fillText(c.t, c.r.left - L + pad, base);
      const d = x.getImageData(0, 0, w, h).data;
      for (let yy = 0; yy < h; yy += step) for (let xx = 0; xx < w; xx += step)
        if (d[(yy * w + xx) * 4 + 3] > 140) out.push({ x: xx + L - pad, y: yy + T - pad, c });
    });
    return out;
  }
  const charsOf = (root, fn) => {
    const list = [], walk = n => {
      if (n.nodeType === 3) {
        const st = getComputedStyle(n.parentElement);
        for (let i = 0; i < n.length; i++) {
          const t = n.data[i]; if (!t.trim()) continue;
          const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1);
          const r = rg.getBoundingClientRect(); if (!r.width) continue;
          list.push({ t, r: fn ? fn(r) : r, font: `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`,
            stretch: /wdth"?\s*12\d/.test(st.fontVariationSettings) ? 'expanded' : 'normal', col: rgb(st.color) });
        }
      } else n.childNodes.forEach(walk);
    };
    walk(root); return list;
  };

  async function build() {
    const im = await photo; await document.fonts.ready;
    const W = innerWidth, VH = innerHeight, sm = small(), sy = scrollY;
    H = hero.offsetHeight; const heroTop = hero.getBoundingClientRect().top + sy;
    const h1 = $('#heroName'), h1r = h1.getBoundingClientRect();
    // --- start points (page coords at scroll 0) ---
    const S = [], C0 = [], SZ = [];
    const word = glyphPixels(charsOf(h1, r => ({ left: r.left, right: r.right, top: r.top + sy - heroTop, bottom: r.bottom + sy - heroTop, height: r.height })), sm ? 3 : 2);
    const nWord = sm ? 2600 : 5200;
    for (let i = 0; i < nWord && word.length; i++) {
      const p = word[(Math.random() * word.length) | 0], g = chrome(Math.min(1, Math.max(0, (p.y - p.c.r.top) / p.c.r.height)));
      S.push(p.x + Math.random() * 2 - 1, p.y + heroTop + Math.random() * 2 - 1); C0.push(g, g, g); SZ.push(sm ? 2.2 : 2.4);
    }
    if (im) {
      const iw = im.width, ih = im.height, asp = iw / ih, Wh = hero.clientWidth, Hh = hero.clientHeight;
      const ph = Math.min(0.9 * Hh, 0.96 * Wh / asp), pw = ph * asp, left = (Wh - pw) / 2, top = Hh - ph;
      const cut = h1r.bottom + sy - heroTop;                          // the photo is masked out below the word
      const c2 = document.createElement('canvas'); c2.width = iw; c2.height = ih;
      const x = c2.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, iw, ih).data, step = sm ? 6 : 4;
      for (let yy = 0; yy < ih; yy += step) for (let xx = 0; xx < iw; xx += step) {
        const k = (yy * iw + xx) * 4; if (d[k + 3] < 120) continue;
        const l = Math.min(1, 0.04 + (d[k] * .3 + d[k + 1] * .59 + d[k + 2] * .11) / 255 * 1.05);
        if (Math.random() > 0.35 + l * 0.65) continue;                // dark pixels are mostly invisible on the hero too
        const px = left + ((xx + Math.random() * step) / iw) * pw, py = top + ((yy + Math.random() * step) / ih) * ph;   // jitter: no grid
        if (py > cut) continue;
        S.push(px, py + heroTop); const g = Math.pow(l, .85) * .9; C0.push(g, g, g); SZ.push(sm ? 2 : 2.1);
      }
    }
    const N = S.length / 2; if (!N) return;
    // --- target: the Experience heading (page coords); fully formed when it is a third of the way down the screen ---
    const lift = gsap.getProperty('#experience', 'y');              // the curtain shifts the section once scrolled past
    const endScroll = title.getBoundingClientRect().top - lift + sy - VH * 0.32;
    const tgt = glyphPixels(charsOf(title, r => ({ left: r.left, right: r.right, top: r.top - lift + sy, bottom: r.bottom - lift + sy, height: r.height })), 2);
    const A = new Float32Array(N * 2), CL = new Float32Array(N * 2), R4 = new Float32Array(N * 4), C1 = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const p = tgt.length ? tgt[(Math.random() * tgt.length) | 0] : { x: W / 2, y: endScroll + VH / 2, c: { col: [1, 1, 1] } };
      A[i * 2] = p.x; A[i * 2 + 1] = p.y; C1.set(p.c.col, i * 3);
      CL[i * 2] = W * (0.04 + Math.random() * 0.92); CL[i * 2 + 1] = VH * (0.08 + Math.pow(Math.random(), 1.2) * 0.84);
      R4[i * 4] = Math.random(); R4[i * 4 + 1] = Math.random(); R4[i * 4 + 2] = Math.random(); R4[i * 4 + 3] = Math.random();
    }
    const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = S[i * 2]; pos[i * 3 + 1] = S[i * 2 + 1]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aTgt', new THREE.BufferAttribute(A, 2)); g.setAttribute('aCloud', new THREE.BufferAttribute(CL, 2));
    g.setAttribute('aRnd', new THREE.BufferAttribute(R4, 4)); g.setAttribute('aC0', new THREE.Float32BufferAttribute(C0, 3));
    g.setAttribute('aC1', new THREE.BufferAttribute(C1, 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(SZ, 1));
    if (points) { scene.remove(points); points.geometry.dispose(); }
    points = new THREE.Points(g, mat); points.frustumCulled = false; scene.add(points);
    renderer.setSize(W, VH, false); U.uRes.value.set(W, VH);
    e1a = heroTop + H * 0.03; e1b = heroTop + H * 0.78;
    e3b = endScroll; e3a = Math.max(e1b, endScroll - VH * 0.95);
  }
  let pending = null;
  const rebuild = () => { clearTimeout(pending); pending = setTimeout(() => build().then(tick), 60); };
  ScrollTrigger.addEventListener('refresh', () => { if (armed) rebuild(); });

  const clamp01 = v => Math.max(0, Math.min(1, v));
  function tick() {
    if (!armed || !points) return;
    const y = scrollY, e1 = clamp01((y - e1a) / (e1b - e1a)), e3 = clamp01((y - e3a) / (e3b - e3a));
    if (e1 > 0 || lastE1 > 0) {                                         // (at the top, leave the intro's own fades alone)
      const fade = clamp01(e1 / 0.06);                                  // hand the hero over to the dust
      heroCanvas.style.opacity = 1 - fade; heroH1.style.opacity = 1 - fade;
      heroSub.style.opacity = 1 - clamp01(e1 / 0.35);
    }
    lastE1 = e1;
    title.style.opacity = clamp01((e3 - 0.86) / 0.14);                  // the real heading takes over from the grains
    const on = e1 > 0 && e3 < 1;
    if (on !== active) { active = on; cv.style.display = on ? 'block' : 'none'; }
    if (!on) return;
    U.uScroll.value = y; U.uE1.value = e1; U.uE3.value = e3; U.uTime.value = performance.now() / 1000;
    U.uOut.value = 1 - clamp01((e3 - 0.93) / 0.07);
    renderer.render(scene, camera);
  }
  gsap.ticker.add(tick);
  addEventListener('resize', () => { if (armed) rebuild(); });
  return { arm() { if (armed) return; armed = true; build().then(tick); } };
})();

/* ================= SERVICES ================= */
$$('.srow').forEach(r => {
  gsap.from(r, { y: 50, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: r, start: 'top 90%' } });
});

/* ================= PLAY: DOT MATRIX ================= */
(() => {
  const cv = $('#playCanvas'), ctx = cv.getContext('2d'), countEl = $('#playCount');
  let dots = [], W = 0, H = 0, dpr = 1, gap = 10, pushed = 0, running = false;
  const m = { x: -999, y: -999 };
  const build = () => {
    dpr = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight;
    if (!W || !H) { dots = []; setTimeout(build, 500); return; }
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gap = W < 600 ? 6 : W < 1000 ? 8 : 10;
    const off = document.createElement('canvas'); off.width = W; off.height = H; const o = off.getContext('2d');
    const lines = W < 600 ? ['SITES', 'THAT', 'SELL.'] : ['SITES THAT', 'SELL.'];
    let fs = Math.min(H / (lines.length * 0.98), 400);
    o.font = `900 ${fs}px Archivo`; const maxW = Math.max(...lines.map(l => o.measureText(l).width));
    if (maxW > W * 0.94) fs *= (W * 0.94) / maxW;
    o.font = `900 ${fs}px Archivo`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff';
    const lh = fs * 0.92, top = H / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => o.fillText(l, W / 2, top + i * lh));
    const d = o.getImageData(0, 0, W, H).data; dots = [];
    for (let y = gap / 2; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) {
      if (d[((y | 0) * W + (x | 0)) * 4 + 3] > 128) dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, off: false });
    }
  };
  const tick = () => {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    const s = gap * 0.62, R = gap * 9;
    for (const p of dots) {
      const dx = p.x - m.x, dy = p.y - m.y, dd = dx * dx + dy * dy;
      if (dd < R * R) { const dist = Math.sqrt(dd) || 1, f = (1 - dist / R) * 2.4; p.vx += (dx / dist) * f; p.vy += (dy / dist) * f; }
      p.vx += (p.hx - p.x) * 0.05; p.vy += (p.hy - p.y) * 0.05; p.vx *= 0.84; p.vy *= 0.84;
      p.x += p.vx; p.y += p.vy;
      const disp = Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy);
      if (disp > 6 && !p.off) { p.off = true; pushed++; } else if (disp < 1) p.off = false;
      const k = Math.min(1, disp / 40);
      ctx.fillStyle = k > 0.05 ? `rgb(255,${(240 - k * 118) | 0},${(235 - k * 209) | 0})` : '#efece6';
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    countEl.textContent = pushed.toLocaleString('en-IN');
    requestAnimationFrame(tick);
  };
  const pos = e => { const r = cv.getBoundingClientRect(); m.x = e.clientX - r.left; m.y = e.clientY - r.top; };
  cv.addEventListener('pointermove', pos);
  cv.addEventListener('pointerleave', () => { m.x = m.y = -999; });
  cv.addEventListener('pointerdown', e => {
    pos(e);
    for (const p of dots) { const dx = p.x - m.x, dy = p.y - m.y, dist = Math.hypot(dx, dy) || 1; if (dist < 260) { const f = (1 - dist / 260) * 34; p.vx += (dx / dist) * f + rand(-3, 3); p.vy += (dy / dist) * f + rand(-3, 3); } }
  });
  document.fonts.ready.then(() => { build(); new IntersectionObserver(([en]) => { const was = running; running = en.isIntersecting; if (running && !was) tick(); }).observe(cv); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
})();

/* ================= CONTACT ================= */
gsap.from('.cbtn', { y: 30, opacity: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out', scrollTrigger: { trigger: '.contact__btns', start: 'top 92%' } });
if (!touch) $$('.magnet').forEach(b => {
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.4 }); });
  b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1,0.4)' }));
});

/* ================= SCROLL PROGRESS: back-to-top ring + nav line ================= */
(() => {
  const btn = $('#toTop'), ring = $('#toTopRing'), C = 2 * Math.PI * 27;
  const nav = $('#nav'), fill = $('#navFill'), dot = $('#navDot'), track = $('.nav__track');
  const links = $$('.nav__links a');
  const ids = links.map(a => a.getAttribute('href'));
  let starts = [], centers = [];
  const measure = () => {
    starts = ids.map(id => { const el = $(id); const sp = el.closest('.pin-spacer') || el; return sp.getBoundingClientRect().top + scrollY; });
    const tr = track.getBoundingClientRect();
    centers = links.map(a => { const r = a.getBoundingClientRect(); return (r.left + r.width / 2 - tr.left) / tr.width; });
  };
  ScrollTrigger.addEventListener('refresh', measure);
  addEventListener('resize', measure);
  btn.addEventListener('click', () => lenis.scrollTo(0, { duration: 2 }));
  let lastActive = -2;
  const update = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? y / max : 0;
    ring.style.strokeDashoffset = C * (1 - p);
    btn.classList.toggle('show', y > innerHeight * 0.8);
    nav.classList.toggle('solid', y > 40);
    if (!starts.length) measure();
    const off = innerHeight * 0.4;
    let f;
    if (y + off < starts[0]) f = centers[0] * Math.max(0, (y + off) / starts[0]);
    else {
      let i = starts.length - 1; while (i > 0 && y + off < starts[i]) i--;
      if (i < starts.length - 1) f = centers[i] + (centers[i + 1] - centers[i]) * ((y + off - starts[i]) / (starts[i + 1] - starts[i]));
      else f = centers[i] + (1 - centers[i]) * Math.min(1, (y + off - starts[i]) / Math.max(1, max + off - starts[i]));
    }
    f = Math.max(0, Math.min(1, f));
    fill.style.transform = `scaleX(${f})`; dot.style.left = (f * 100) + '%';
    let a = -1; starts.forEach((s, i) => { if (y + off >= s) a = i; });
    if (a !== lastActive) { lastActive = a; links.forEach((l, i) => l.classList.toggle('active', i === a)); }
  };
  lenis.on('scroll', update); addEventListener('scroll', update, { passive: true });
  ScrollTrigger.addEventListener('refresh', update);
})();

/* ================= CLOCK ================= */
const fmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const tickClock = () => { $('#clock').textContent = fmt.format(new Date()); };
tickClock(); setInterval(tickClock, 15000);

/* experience: the orange line draws as the list scrolls into view */
if (!reduce) gsap.fromTo('#xpList', { '--p': 0 }, { '--p': 1, ease: 'none', scrollTrigger: { trigger: '#xpList', start: 'top 85%', end: 'top 40%', scrub: true } });
gsap.from('.xp__list li', { y: 40, opacity: 0, duration: 0.9, stagger: 0.15, ease: 'power3.out', scrollTrigger: { trigger: '#xpList', start: 'top 85%' } });

/* moving wall: each row gets a second copy so the loop has no gap (hidden from keyboard and screen readers) */
if (!reduce) {
  $$('.wall__row').forEach(row => [...row.children].forEach(a => {
    const copy = a.cloneNode(true); copy.tabIndex = -1; copy.setAttribute('aria-hidden', 'true'); $('img', copy).alt = ''; row.appendChild(copy);
  }));
  $('#wall').classList.add('looping');
}
/* pause button (anything that moves for long needs one) */
$('#wallPause').addEventListener('click', e => {
  const off = $('#wall').classList.toggle('paused');
  e.currentTarget.setAttribute('aria-pressed', off);
  e.currentTarget.textContent = off ? 'Play motion' : 'Pause motion';
});

/* header WhatsApp button (phones): hidden while the big contact buttons are on screen */
new IntersectionObserver(([en]) => $('#waFab').classList.toggle('away', en.isIntersecting)).observe($('.contact__btns'));
$$('.qa').forEach(d => d.addEventListener('toggle', () => ScrollTrigger.refresh()));

/* ================= SECTION TRANSITIONS: curtain + rising heading lines ================= */
if (!reduce) ['#services', '#work', '#process', '#faq', '#contact'].forEach(id => {
  const next = $(id);
  // curtain: the section before lags behind and dims while this one slides up over it
  gsap.to(next.previousElementSibling, { y: () => innerHeight * 0.3, opacity: 0.35, ease: 'none',
    scrollTrigger: { trigger: next, start: 'top 60%', end: 'top top', scrub: true, invalidateOnRefresh: true } });
  // heading: each line (split at <br>) rises out of its own mask
  $$('h2', next).forEach(h => {
    const lines = [[]];
    [...h.childNodes].forEach(n => n.nodeName === 'BR' ? lines.push([]) : lines[lines.length - 1].push(n));
    h.textContent = '';
    const inners = lines.map(nodes => {
      const mask = document.createElement('span'), inner = document.createElement('span');
      mask.className = 'ln'; inner.append(...nodes); mask.append(inner); h.append(mask, ' ');
      return inner;
    });
    gsap.from(inners, { yPercent: 115, duration: 1.1, stagger: 0.15, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 88%' } });
  });
  $$('.label, .contact__sub, .steps li, .qa', next).forEach(el =>
    gsap.from(el, { y: 24, opacity: 0, duration: 0.9, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 92%' } }));
});

ScrollTrigger.sort();
document.fonts.ready.then(() => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });
window.__ready = true;
runLoader().catch(err => { console.error(err); failsafe(); });
