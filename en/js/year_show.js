/* ============================================================
   year_show.js — 年間トロフィーのお祝い（v169）
   12か月のトロフィーが六角星の12の頂点（とがった先6つ＋へこんだ角6つ）に
   1つずつ集まり、12月で星が完成する。星は渦を巻いてひとつの光になり、
   その中から年間トロフィーが現れる。

   流れるのは3とおり
   - 対局に勝って、その年の最後の1日が埋まったとき
     （undo.js → scheduleYearShow）
   - そろえたのにまだ見ていない人が「デイリー」か「トロフィー一覧」を開いたとき
     （navigation.js → playUnseenYearShow）。v168 までに受け取った人も1回見られる
   - トロフィー一覧で年間トロフィーを大きくして「もう一度見る」（daily.js）

   画面はこのファイルが組み立て、閉じたら全部片付ける。
   依存：daily.js（isYearComplete / getMonthProgress）、sound.js（getAudioCtx）、
          state.js（soundEnabled / playerName）、css の「v169」のところ
   ============================================================ */

const YEAR_SHOW_KEY = 'reverstargo-year-show'; // 見終わった年の控え {"2026":true}

// 画面に出す言葉（日本語版との違いはここだけ）
const YS_TEXT = {
  label:  'Annual trophy celebration',
  year:   y => `${y}`,
  months: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
  unit:   ' days',
  star:   ['Twelve months, one star'],
  got:    'Annual Trophy',
  title:  y => `${y} Complete!`,
  days:   n => `All ${n} days cleared!`,
  praise: name => [`A big round of applause for ${name ? name + '’s' : 'your'} whole year!`],
  note:   ['Watch it again any time from the Trophy List.'],
  skip:   'Skip ▶',
  close:  'Close',
};

let _ysPlaying = false; // 上演中
let _ysTimer = null;    // 対局のあとの出番待ち

// ===== 見終わった年の控え =====
function _ysSeen() {
  try {
    const o = JSON.parse(localStorage.getItem(YEAR_SHOW_KEY));
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch (e) {}
  return {};
}

function _ysMark(year, seen) {
  const o = _ysSeen();
  if (seen) o[year] = true; else delete o[year];
  try { localStorage.setItem(YEAR_SHOW_KEY, JSON.stringify(o)); } catch (e) {}
}

// ===== いつ流すか =====

/**
 * 対局のあとに流す。月のお祝いが一段落するのを待ち、ランクアップなどの
 * 画面が出ていれば、閉じられるまで待つ。
 * 先にほかの画面へ移った人には、次にデイリーかトロフィー一覧を開いたときに流れる。
 */
function scheduleYearShow(year, delay) {
  _ysMark(year, false);
  _ysImages(year); // 絵を先に読んでおく
  const shown = sel => [...document.querySelectorAll(sel)].some(e => getComputedStyle(e).display !== 'none');
  const tryStart = () => {
    if (_ysPlaying || _ysSeen()[year]) return;
    if (!shown('#result-modal') || shown('.setup-page')) return;
    const busy = '#rankup-modal, #level-unlock-modal, #promo-announce-modal, #reverse-match-promo-intro-modal';
    if (document.hidden || shown(busy)) { _ysTimer = setTimeout(tryStart, 400); return; }
    playYearShow(year);
  };
  clearTimeout(_ysTimer);
  _ysTimer = setTimeout(tryStart, delay);
}

/** そろえたのにまだ見ていない年があれば流す */
function playUnseenYearShow() {
  const seen = _ysSeen();
  for (let y = new Date().getFullYear(); y >= DAILY_START_YEAR; y--) {
    if (!seen[y] && isYearComplete(y)) { playYearShow(y); return; }
  }
}

// ===== 絵 =====
const _ysPic = name => `trophy/${name}.jpg`;

/** 13枚を読み終える（または5秒たつ）まで待つ */
function _ysImages(year) {
  const load = name => new Promise(done => {
    const img = new Image();
    img.onload = img.onerror = done;
    img.src = _ysPic(name);
  });
  const all = [year, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(load);
  return Promise.race([Promise.all(all), new Promise(done => setTimeout(done, 5000))]);
}

// ===== 六角星の頂点（m = 1〜12。時計の文字盤と同じ向き）=====
// 偶数の月が星の先、奇数の月がへこんだ角。半径の比は √3 : 1
function _ysVertex(m) {
  const a = m * Math.PI / 6, r = m % 2 ? 1 / Math.sqrt(3) : 1;
  return { x: Math.sin(a) * r, y: -Math.cos(a) * r };
}

// ===== 音 =====
function _ysSound() {
  const none = { month() {}, star() {}, gather() {}, finale() {}, pop() {}, stop() {} };
  if (!soundEnabled) return none;
  let ctx, out, bus, noise;
  const newBus = () => { bus = ctx.createGain(); bus.connect(out); };
  const hush = (b, sec) => b.gain.setTargetAtTime(0, ctx.currentTime, sec);
  try {
    ctx = getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    out = ctx.createDynamicsCompressor(); // 音が重なっても割れないように
    out.threshold.value = -16;
    out.ratio.value = 8;
    const level = ctx.createGain();
    level.gain.value = 0.82;
    out.connect(level); level.connect(ctx.destination);
    newBus();
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { return none; }

  // 鳴ってすぐ消えていく音（鈴・太鼓）
  const tone = (type, f, t, dur, vol, f2) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  };
  const bell = (f, t, vol) => {
    tone('sine', f, t, 1.1, vol);
    tone('sine', f * 2, t, 0.7, vol * 0.4);
    tone('sine', f * 3.01, t, 0.35, vol * 0.16);
  };
  // ざあっという音（風・シンバル・花火・拍手）
  const hiss = (type, f1, f2, t, dur, vol, rise) => {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true;
    fl.type = type;
    fl.frequency.setValueAtTime(f1, t);
    fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  };
  // ラッパ（音の高さは MIDI の番号）
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const brass = (notes, t, dur, vol) => {
    const fl = ctx.createBiquadFilter(), g = ctx.createGain();
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(600, t);
    fl.frequency.linearRampToValueAtTime(3400, t + 0.07);
    fl.frequency.linearRampToValueAtTime(1700, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.linearRampToValueAtTime(vol * 0.7, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.12);
    fl.connect(g); g.connect(bus);
    for (const n of notes) for (const cents of [-5, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(n);
      o.detune.value = cents;
      o.connect(fl);
      o.start(t); o.stop(t + dur + 0.14);
    }
  };

  const safe = f => (...a) => { try { f(...a); } catch (e) {} };
  const SCALE = [64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91]; // 1月 → 12月で上がっていく
  return {
    month: safe(m => {
      bell(hz(SCALE[m - 1]), ctx.currentTime, 0.2);
      if (m === 12) [79, 84].forEach(n => bell(hz(n), ctx.currentTime, 0.12));
    }),
    star: safe(() => {
      [72, 76, 79, 84, 88].forEach((n, i) => bell(hz(n), ctx.currentTime + i * 0.05, 0.15));
    }),
    gather: safe(() => {
      const t = ctx.currentTime;
      hiss('bandpass', 260, 5200, t, 1.35, 0.5, 1.2);
      // ハープのように駆け上がる
      const steps = [0, 2, 4, 5, 7, 9, 11];
      for (let i = 0; i < 22; i++) {
        const n = 60 + Math.floor(i / 7) * 12 + steps[i % 7];
        tone('triangle', hz(n), t + 0.12 + 1.1 * Math.pow(i / 22, 0.8), 0.45, 0.05 + i * 0.005);
      }
    }),
    finale: safe(() => {
      hush(bus, 0.04); // 途中でスキップしたときに、前の音が残らないように
      newBus();
      const t = ctx.currentTime + 0.03, beat = 0.34;
      tone('sine', 150, t, 1.1, 0.7, 40);
      tone('triangle', 220, t, 0.3, 0.3, 60);
      hiss('highpass', 6500, 3800, t, 2.6, 0.2, 0.004);
      const T = t + 0.42; // 光がはじけた直後にファンファーレ
      [ // 拍, 長さ, 和音（いちばん上が旋律）
        [0,    0.4, [55, 67]],
        [0.5,  0.4, [55, 67]],
        [1,    1.4, [60, 64, 67, 72]],
        [2.5,  0.4, [59, 67, 71, 74]],
        [3,    0.9, [60, 67, 72, 76]],
        [4,    0.7, [57, 65, 72, 77]],
        [4.75, 0.2, [60, 67, 72, 76]],
        [5,    0.9, [62, 69, 74, 77]],
        [6,    1.8, [59, 67, 74, 79]],
        [8,    6,   [48, 60, 67, 72, 76, 84]],
      ].forEach(([b, len, notes]) => brass(notes, T + b * beat, len * beat, 0.085));
      [1, 3, 4, 5, 6, 6.5, 7, 7.25, 7.5, 7.75, 8].forEach(b =>
        tone('sine', b === 8 ? 150 : 125, T + b * beat, b === 8 ? 1 : 0.3, b === 8 ? 0.6 : 0.32, 58));
      hiss('highpass', 7000, 4200, T + 8 * beat, 2.8, 0.18, 0.004);
      for (let i = 0; i < 26; i++) { // 最後の和音の上で、きらきら
        bell(hz([84, 88, 91, 96, 100, 96, 91, 88][i % 8]), T + 8 * beat + 0.1 + i * 0.09, 0.05);
      }
      for (let i = 0; i < 170; i++) { // 大きな拍手
        const u = Math.random();
        hiss('bandpass', 1100 + Math.random() * 1500, 900, T + 8.2 * beat + u * 4.2, 0.05,
          0.34 * (1 - u * u), 0.003);
      }
    }),
    pop: safe(vol => {
      const t = ctx.currentTime;
      hiss('lowpass', 1500, 180, t, 0.55, 0.24 * vol, 0.004);
      tone('sine', 130, t, 0.3, 0.2 * vol, 45);
    }),
    stop: safe(() => {
      hush(bus, 0.09);
      setTimeout(() => { try { out.disconnect(); } catch (e) {} }, 700);
    }),
  };
}

// ===== 花火・紙吹雪・きらめき =====
// 奥のキャンバス＝花火、手前のキャンバス＝紙吹雪ときらめき
function _ysSky(back, front) {
  const B = back.getContext('2d'), F = front.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const GOLD = ['#ffd75e', '#fff3c2', '#ffb733'];
  const COLORS = [GOLD, ['#ff5d73', '#ffd3d9'], ['#58b2ff', '#d6ecff'], ['#54e39b', '#d9ffea'],
                  ['#c48bff', '#eedcff'], ['#ff9f45', '#ffe7c9']];
  const DRAG = 2.1;
  let w = 1, h = 1, few = false, slow = 0, dim = 0;
  let dots = [], rockets = [], papers = [], glints = [];

  function resize() {
    w = back.clientWidth || innerWidth;
    h = back.clientHeight || innerHeight;
    const k = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2400000 / (w * h)));
    for (const c of [back, front]) {
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      c.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
    }
  }
  function dot(x, y, vx, vy, life, color, size, fall, layer) {
    if (dots.length < (few ? 420 : 1100)) dots.push({ x, y, vx, vy, life, max: life, color, size, fall, layer });
  }
  // 1つ開く。kind: ball（丸）/ ring（輪）/ willow（しだれ）/ star（六角星）
  function burst(x, y, radius, kind) {
    const c = kind === 'star' || kind === 'willow' ? GOLD : pick(COLORS), v = radius * DRAG;
    if (kind === 'star') { // 盤と同じ六角星のかたちに開く
      const n = few ? 6 : 12;
      for (let i = 0; i < 12; i++) {
        const p = _ysVertex(i), q = _ysVertex(i + 1);
        for (let k = 0; k < n; k++) {
          const u = k / n;
          dot(x, y, (p.x + (q.x - p.x) * u) * v, (p.y + (q.y - p.y) * u) * v, rnd(1.7, 2), c[k % 3], 2.6, 16, 0);
        }
      }
      return;
    }
    const n = few ? 36 : kind === 'ring' ? 54 : 92;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = v * (kind === 'ring' ? rnd(0.94, 1.02) : Math.sqrt(rnd(0.05, 1)));
      const wl = kind === 'willow';
      dot(x, y, Math.cos(a) * s, Math.sin(a) * s, wl ? rnd(2, 2.9) : rnd(1.2, 2), pick(c), wl ? 2 : 2.6, wl ? 95 : 48, 0);
    }
  }
  function rocket(kind, onBurst) {
    const x = rnd(0.08, 0.92) * w;
    rockets.push({ x, y: h + 8, y0: h + 8, y1: rnd(0.07, 0.46) * h, t: 0, kind, onBurst });
  }
  // 小さな金の粒を散らす（トロフィーが1つ置かれるたび）
  function sprinkle(x, y, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * rnd(0.3, 1);
      dot(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.4, 0.95), pick(GOLD), rnd(1.6, 3.2), 60, 1);
    }
  }
  // 渦に吸い込まれる粒
  function swirl(x, y, r) {
    const a = Math.random() * Math.PI * 2;
    dot(x + Math.cos(a) * r, y + Math.sin(a) * r, (-Math.cos(a) - Math.sin(a)) * r * 2,
      (-Math.sin(a) + Math.cos(a)) * r * 2, 0.55, pick(GOLD), 2.6, 0, 1);
  }
  function paper(x, y, vx, vy) {
    if (papers.length > (few ? 60 : 170)) return;
    papers.push({ x, y, vx, vy, a: rnd(0, 6.3), va: rnd(-5, 5), f: rnd(0, 6.3), vf: rnd(5, 11),
      pw: rnd(5, 9), ph: rnd(8, 14), sway: rnd(18, 46),
      color: pick(['#ffd75e', '#ffd75e', '#fff3c2', '#e9a72a', '#ff5d73', '#58b2ff', '#54e39b', '#c48bff', '#ffffff']) });
  }
  // 両わきの下から、クラッカーのように
  function crackers() {
    for (let i = 0; i < (few ? 24 : 64); i++) {
      const left = i % 2 === 0, k = h * rnd(0.9, 1.75);
      paper(left ? -6 : w + 6, h * 0.86, (left ? 1 : -1) * w * rnd(0.25, 1.15), -k);
    }
  }
  function glint(x, y, size) { if (glints.length < 16) glints.push({ x, y, size, t: 0, life: rnd(0.5, 0.95) }); }

  function step(dt) {
    // 遅い端末では粒を減らして、なめらかさを優先する
    if (!few) { slow = dt > 0.038 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 24) few = true; }
    // 奥：前のコマを少しずつ薄くして、尾を引かせる（薄めすぎると消え残るので、ためてから）
    dim += dt;
    if (dim > 0.03) {
      B.globalCompositeOperation = 'destination-out';
      B.globalAlpha = 1 - Math.exp(-dim * 7.5);
      B.fillRect(0, 0, w, h);
      dim = 0;
    }
    B.globalCompositeOperation = 'lighter';
    F.globalAlpha = 1;
    F.clearRect(0, 0, w, h);

    rockets = rockets.filter(r => {
      r.t += dt / 0.8;
      const u = Math.min(1, r.t), y = r.y0 + (r.y1 - r.y0) * (1 - (1 - u) * (1 - u));
      B.globalAlpha = 0.8;
      B.fillStyle = '#ffe9a8';
      B.fillRect(r.x - 1.2, y, 2.4, r.y - y + 2);
      r.y = y;
      if (u < 1) return true;
      burst(r.x, r.y1, Math.min(w, h) * rnd(0.2, 0.34), r.kind);
      if (r.onBurst) r.onBurst();
      return false;
    });

    const keep = Math.exp(-DRAG * dt);
    dots = dots.filter(p => {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.vx *= keep; p.vy = p.vy * keep + p.fall * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const u = p.life / p.max, c = p.layer ? F : B;
      c.globalAlpha = u < 0.35 ? (u / 0.35) * rnd(0.45, 1) : 1; // 消えぎわは、またたく
      c.fillStyle = p.color;
      const s = p.size * (0.55 + 0.45 * u);
      c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      return true;
    });

    papers = papers.filter(p => {
      const air = Math.exp(-1.7 * dt);
      p.vx *= air; p.vy = p.vy * air + 235 * dt;
      p.f += p.vf * dt; p.a += p.va * dt;
      p.x += (p.vx + Math.sin(p.f * 0.4) * p.sway) * dt; p.y += p.vy * dt;
      if (p.y > h + 20) return false;
      F.save();
      F.translate(p.x, p.y); F.rotate(p.a); F.scale(1, Math.cos(p.f));
      F.globalAlpha = 0.95;
      F.fillStyle = p.color;
      F.fillRect(-p.pw / 2, -p.ph / 2, p.pw, p.ph);
      F.restore();
      return true;
    });

    glints = glints.filter(g => {
      g.t += dt / g.life;
      if (g.t >= 1) return false;
      const r = g.size * Math.sin(g.t * Math.PI);
      F.save();
      F.translate(g.x, g.y); F.rotate(g.t * 0.6);
      F.globalAlpha = 0.95;
      F.fillStyle = '#fffbe8';
      F.beginPath();
      F.moveTo(0, -r);
      F.quadraticCurveTo(0, 0, r, 0); F.quadraticCurveTo(0, 0, 0, r);
      F.quadraticCurveTo(0, 0, -r, 0); F.quadraticCurveTo(0, 0, 0, -r);
      F.fill();
      F.restore();
      return true;
    });
  }
  return { resize, burst, rocket, sprinkle, swirl, paper, crackers, glint, step, size: () => ({ w, h }) };
}

// ===== 画面の組み立て =====
function _ysBuild(year) {
  const mk = (parent, tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const el = mk(document.body, 'div', 'ys');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', YS_TEXT.label);

  const stars = mk(el, 'div', 'ys-stars');
  for (let i = 0; i < 46; i++) {
    const s = mk(stars, 'i', '');
    s.style.left = Math.random() * 100 + '%';
    s.style.top = Math.random() * 100 + '%';
    s.style.animationDelay = -Math.random() * 4 + 's';
  }
  const back = mk(el, 'canvas', 'ys-back');
  const body = mk(el, 'div', 'ys-body');

  const head = mk(body, 'div', 'ys-head');
  mk(head, 'p', 'ys-year', YS_TEXT.year(year));
  const title = mk(head, 'div', 'ys-titles');
  mk(title, 'p', 'ys-got', YS_TEXT.got);
  mk(title, 'p', 'ys-title', YS_TEXT.title(year));

  const stage = mk(body, 'div', 'ys-stage');
  mk(stage, 'div', 'ys-rays');
  const NS = 'http://www.w3.org/2000/svg', R = 43;
  const at = m => { const v = _ysVertex(m); return `${(v.x * R).toFixed(2)} ${(v.y * R).toFixed(2)}`; };
  const starSvg = (parent, cls) => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', '-50 -50 100 100');
    parent.appendChild(svg);
    return (d, c) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', c || '');
      svg.appendChild(p);
      return p;
    };
  };
  const whole = 'M' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(at).join('L') + 'Z';
  starSvg(stage, 'ys-wave')(whole);
  starSvg(stage, 'ys-wave ys-wave2')(whole);

  const ring = mk(stage, 'div', 'ys-ring');
  const line = starSvg(ring, 'ys-lines');
  line('M' + [1, 3, 5, 7, 9, 11].map(at).join('L') + 'Z', 'ys-hex');
  const lines = [], months = [];
  for (let m = 1; m <= 12; m++) lines[m] = line(`M${at(m)}L${at(m % 12 + 1)}`, 'ys-edge'); // m月 → 次の月
  for (let m = 1; m <= 12; m++) {
    const v = _ysVertex(m), box = mk(ring, 'div', 'ys-month');
    box.style.setProperty('--x', (v.x * R / 100).toFixed(4));
    box.style.setProperty('--y', (v.y * R / 100).toFixed(4));
    const coin = mk(box, 'div', 'ys-coin');
    const img = mk(coin, 'img', '');
    img.alt = '';
    img.src = _ysPic(m);
    mk(coin, 'span', '', YS_TEXT.months[m - 1]);
    months[m] = box;
  }
  const count = mk(stage, 'div', 'ys-count');
  const num = mk(count, 'b', '', '0');
  mk(count, 'span', '', YS_TEXT.unit);

  const trophy = mk(stage, 'div', 'ys-trophy');
  const pic = mk(trophy, 'img', '');
  pic.alt = YS_TEXT.got;
  // 絵が用意されていない年（2031年〜）でも、さびしくならないように
  pic.onerror = () => { pic.remove(); mk(trophy, 'div', 'ys-cup', '🏆'); };
  pic.src = _ysPic(year);

  const foot = mk(body, 'div', 'ys-foot');
  // 文は、切れ目（配列の区切り）でだけ折り返す
  const phrases = (parent, cls, parts) => {
    const p = mk(parent, 'p', cls);
    parts.forEach(s => mk(p, 'span', '', s));
  };
  phrases(foot, 'ys-star-msg', YS_TEXT.star);
  const words = mk(foot, 'div', 'ys-words');
  const total = mk(words, 'p', 'ys-days');
  phrases(words, 'ys-praise', YS_TEXT.praise(playerName));
  const close = mk(words, 'button', 'ys-close', YS_TEXT.close);
  phrases(words, 'ys-note', YS_TEXT.note);

  const front = mk(el, 'canvas', 'ys-front');
  const flash = mk(el, 'div', 'ys-flash');
  const skip = mk(el, 'button', 'ys-skip', YS_TEXT.skip);
  return { el, back, front, stage, ring, lines, months, num, total, trophy, flash, close, skip };
}

// ===== 上演 =====
function playYearShow(year) {
  if (_ysPlaying) return;
  _ysPlaying = true;
  const ui = _ysBuild(year);
  // v170: 見た目の部品（css）が届いていないと、見えないまま進んで「見た」ことに
  //   なってしまう。そのときは始めずに、次に開いたときに流す
  if (getComputedStyle(ui.el).position !== 'fixed') {
    ui.el.remove();
    _ysPlaying = false;
    return;
  }
  const snd = _ysSound();   // 押した流れの中で作らないと、音の出ない端末がある
  const sky = _ysSky(ui.back, ui.front);
  let clock = 0, last = 0, raf = 0, started = false, finaleAt = 0, nextRocket = 0, rockets = 0;
  let goal = 0, now = 0, gathering = 0, script = [];

  // 画面の大きさに合わせて舞台を決める（横長の小さい画面では、文字を右に並べる）
  function fit() {
    const w = ui.el.clientWidth, h = ui.el.clientHeight, side = w > h && h < 560;
    ui.el.classList.toggle('ys-side', side);
    const s = side ? Math.min(h * 0.94, w * 0.5) : Math.min(w * 0.96, h * 0.54, 580);
    ui.el.style.setProperty('--s', s.toFixed(1) + 'px');
    sky.resize();
  }
  const center = () => {
    const r = ui.stage.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width };
  };

  function month(m) {
    ui.months[m].classList.add('on');
    if (m > 1) ui.lines[m - 1].classList.add('on');
    goal += getMonthProgress(year, m).total;
    const c = center(), v = _ysVertex(m);
    sky.sprinkle(c.x + v.x * c.s * 0.43, c.y + v.y * c.s * 0.43, m === 12 ? 34 : 13, m === 12 ? 260 : 170);
    snd.month(m);
  }
  function star() {
    ui.lines[12].classList.add('on'); // 12月 → 1月で星が閉じる
    ui.el.classList.add('ys-done');
    const c = center();
    for (let m = 1; m <= 12; m++) {
      const v = _ysVertex(m);
      sky.sprinkle(c.x + v.x * c.s * 0.43, c.y + v.y * c.s * 0.43, 7, 200);
    }
    snd.star();
  }
  function gather() {
    ui.el.classList.add('ys-gather');
    gathering = clock;
    snd.gather();
  }
  function finale() {
    script = [];
    gathering = 0;
    finaleAt = clock || 0.001;
    _ysMark(year, true); // ここまで来たら「見た」ことにする
    for (let m = 1; m <= 12; m++) { // そろった12個は、トロフィーを囲む輪になる
      const a = m * Math.PI / 6;
      ui.months[m].style.setProperty('--x', (Math.sin(a) * 0.45).toFixed(4));
      ui.months[m].style.setProperty('--y', (-Math.cos(a) * 0.45).toFixed(4));
      ui.months[m].classList.add('on');
    }
    ui.el.classList.remove('ys-gather', 'ys-done');
    ui.el.classList.add('ys-finale');
    const c = center(), k = Math.min(sky.size().w, sky.size().h);
    sky.burst(c.x, c.y, c.s * 0.75, 'star');
    sky.burst(c.x, c.y, c.s * 0.5, 'star');
    [[0.16, 0.2], [0.84, 0.2], [0.2, 0.62], [0.8, 0.62]].forEach(([x, y]) =>
      sky.burst(sky.size().w * x, sky.size().h * y, k * 0.3, 'ball'));
    sky.crackers();
    snd.finale();
    nextRocket = 0.7;
  }

  function frame(time) {
    try {
      const dt = Math.min(0.05, Math.max(0, (time - (last || time)) / 1000));
      last = time;
      if (started) clock += dt;
      while (script.length && clock >= script[0][0]) script.shift()[1]();
      // 日数を数え上げる
      if (now < goal) {
        now = Math.min(goal, now + Math.max(1, (goal - now) * Math.min(1, dt * 11)));
        ui.num.textContent = Math.round(now);
      }
      if (gathering) {
        const c = center(), u = (clock - gathering) / 1.3;
        for (let i = 0; i < 5; i++) sky.swirl(c.x, c.y, c.s * 0.5 * Math.max(0.12, 1 - u * u) * (0.75 + Math.random() * 0.4));
      }
      if (finaleAt) {
        const since = clock - finaleAt, { w, h } = sky.size(), c = center();
        nextRocket -= dt;
        if (nextRocket <= 0 && since < 90) { // はじめの10秒は次々に、あとは静かに
          const big = since < 10;
          rockets++;
          sky.rocket(rockets % 4 === 0 ? 'star' : ['ball', 'ring', 'willow', 'ball'][Math.floor(Math.random() * 4)],
            big ? () => snd.pop(0.5 + Math.random() * 0.5) : null);
          nextRocket = big ? 0.24 + Math.random() * 0.3 : 1.3 + Math.random() * 1.4;
        }
        if (since < 11 ? Math.random() < dt * 22 : since < 90 && Math.random() < dt * 3) {
          sky.paper(Math.random() * w, -14, 0, 60);
        }
        if (since > 0.9 && Math.random() < dt * 7) { // トロフィーのまわりがきらりと光る
          const a = Math.random() * 6.3, r = c.s * 0.34 * Math.sqrt(Math.random());
          sky.glint(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.s * (0.03 + Math.random() * 0.045));
        }
      }
      sky.step(dt);
      raf = requestAnimationFrame(frame);
    } catch (e) { // 演出の失敗で、ゲームが止まらないように
      console.error(e);
      end();
    }
  }

  function end() {
    if (!_ysPlaying) return;
    _ysPlaying = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', fit);
    document.removeEventListener('keydown', key);
    snd.stop();
    ui.el.classList.remove('open');
    ui.el.style.pointerEvents = 'none';
    setTimeout(() => ui.el.remove(), 500);
  }
  function key(e) {
    if (e.key !== 'Escape') return;
    if (finaleAt) end(); else skip();
  }
  function skip() { if (!finaleAt) { started = true; finale(); } }

  ui.skip.onclick = skip;
  ui.close.onclick = end;
  window.addEventListener('resize', fit);
  document.addEventListener('keydown', key);

  // 進行表（秒）。1月から12月へ、だんだん速く
  let t = 0.8, days = 0;
  for (let m = 1; m <= 12; m++) {
    script.push([t, () => month(m)]);
    days += getMonthProgress(year, m).total;
    t += 0.47 - m * 0.018;
  }
  script.push([t + 0.25, star], [t + 1.95, gather], [t + 3.25, finale]);
  ui.total.textContent = YS_TEXT.days(days);

  fit();
  raf = requestAnimationFrame(frame);
  setTimeout(() => ui.el.classList.add('open'), 20);
  _ysImages(year).then(() => { started = true; });
}
