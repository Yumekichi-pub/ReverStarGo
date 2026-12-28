/* ============================================================
   transfer.js — 引き継ぎコード（v155 新規）

   目的：プレミアム版（/premium-monitor_ver/）で遊んできた記録を、
   公開版（/）へ移せるようにする。

   なぜ必要か：
     ブラウザの保存領域はアドレスごとに分かれている。
       play.reverstargo.com/                     ← 公開版
       play.reverstargo.com/premium-monitor_ver/ ← プレミアム版
     別物として扱われるので、放っておくと記録は引き継がれない。
     ブラウザは別アドレスの保存領域を直接読ませてくれないため、
     「書き出して貼り付ける」以外に確実な方法がない。
     ※ v167 で確かめたところ、上の2つの保存領域は、同じブラウザなら共通だった
       （分かれるのは play.reverstargo.com の部分まで。その下のフォルダでは分かれない）。
       コードが必要なのは、端末やブラウザを変えるとき。

   方式：
     旧版で「引き継ぎコードを作る」→ 文字列をコピー
     新版で「コードを貼り付ける」→ 中身を確認して置き換え

   置き換え（マージしない）理由：
     戦績や通算勝数は足し合わせると実態と合わなくなる。
     どちらの記録を残すかは本人に選んでもらうのが確実。
   ============================================================ */

// 運ぶ記録の一覧と、取り込む前の点検のしかた（点検は v167 で追加）。
// 公開版にしか無いもの・プレミアムにしか無いものを両方並べてある。
// 無いキーは黙って飛ばすので、どちらの版でも動く。
//
//   signed : 署名付きの記録。署名が合い、中身の形も正しいときだけ通す
//            （dropUnsigned は、v81 で署名を付ける前の古い形のまま残っていることが
//              ある記録。アプリ自身も使わないので、断らずに置いていくだけにする）
//   clean  : 署名の無い記録。決まった形のものだけを残して作り直す（null なら運ばない）
//
// ⚠ キーを足すときは、点検のしかたも必ず書くこと。引き継ぎコードは誰でも作れるので、
//   点検しない値を通すと、仕込まれたプログラムが画面で動いてしまう。
// ⚠ 並び順も大事。試験の途中（-exam）は通算（-career）と見比べるので、通算より後に置く。
const TRANSFER_RULES = {
  // 戦績・ランク
  'reverstargo-battle-record':    { signed: _isCountTable },
  'reverstargo-daily-battle':     { signed: (o) => _isDay(o.date) && _isCountTable(o.record), dropUnsigned: true },
  'reverstargo-promotions':       { signed: _isBox },
  'reverstargo-promotion-career': { signed: _isCountTable, dropUnsigned: true },
  'reverstargo-promotion-exam':   { clean: _cleanJson(_fixPromotionExam) },
  // デイリーチャレンジ
  'reverstargo-daily':            { clean: _cleanJson(_fixDaily) },
  // 棋譜
  'reverstargo-kifu':             { clean: _cleanJson(_fixKifu) },
  // 設定・プレイヤー名
  'reverstargo-settings':         { clean: _cleanJson(_fixSettings) },
  'rsg-clock':                    { clean: (raw) => Object.keys(CLOCK_PRESETS).includes(raw) ? raw : null },
  // 2人対戦の成績
  'rsg2pRecords':                 { signed: _isTpRecords },
  // 既読フラグ（説明モーダルを再表示させない）
  'rsg_rm_intro_seen':            { clean: _cleanWord },
  'rsg_rm_promo_intro_seen':      { clean: _cleanWord },
  // 修行コース
  'rsg-train-sun':                       { clean: _cleanWord },
  'rsg-train-galaxy':                    { clean: _cleanWord },
  'reverstargo-training-record':         { signed: _isCountTable },
  'reverstargo-training-promotions':     { signed: _isBox },
  'reverstargo-training-exam-career':    { signed: _isCountTable },
  'reverstargo-training-exam':           { clean: _cleanJson(_fixTrainingExam) },
  'reverstargo-training-exam-migrated':  { clean: _cleanWord },
};
const TRANSFER_KEYS = Object.keys(TRANSFER_RULES);

// 運ばないもの（意図的に除外）
//   rsg-ol-session            … オンライン対戦の途中状態。持ち込むと混乱する
//   rsg_reverse_match_pending … 中断検知の一時フラグ
//   _rsg_v                    … 署名移行の済み印。版ごとに判断させる

const TRANSFER_PREFIX = 'RSG1:';   // 先頭に付ける目印（版が上がったら RSG2: 等）

/* ---------- 書き出し ---------- */

/**
 * いまの記録をひとつの文字列にまとめる。
 * JSON → UTF-8 → base64。改行は入れない（コピペで崩れないように）。
 * @returns {string} 引き継ぎコード
 */
function buildTransferCode() {
  const bag = {};
  for (const k of TRANSFER_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) bag[k] = v;
  }
  const payload = JSON.stringify({
    v: 1,
    at: new Date().toISOString(),
    from: location.pathname,
    data: bag,
  });
  return TRANSFER_PREFIX + btoa(unescape(encodeURIComponent(payload)));
}

/**
 * 引き継ぎコードの中身を読み解き、点検する（書き込みはしない）。
 * @param {string} code
 * @returns {{ok: boolean, reason?: string, at?: string, from?: string, data?: Object}}
 */
function parseTransferCode(code) {
  const raw = String(code || '').trim().replace(/\s+/g, '');
  if (!raw) return { ok: false, reason: 'empty' };
  if (raw.indexOf(TRANSFER_PREFIX) !== 0) return { ok: false, reason: 'prefix' };
  let obj;
  try {
    obj = JSON.parse(decodeURIComponent(escape(atob(raw.slice(TRANSFER_PREFIX.length)))));
  } catch (e) {
    return { ok: false, reason: 'broken' };
  }
  if (!obj || typeof obj !== 'object' || !obj.data || typeof obj.data !== 'object') {
    return { ok: false, reason: 'broken' };
  }
  const chk = inspectTransferData(obj.data);   // v167
  if (!chk.ok) return chk;
  return { ok: true, at: obj.at, from: obj.from, data: chk.data };
}

/* ---------- 取り込む前の点検（v167） ----------
   引き継ぎコードは誰でも作れるし、書き換えられる。ほかの人が作ったコードを
   貼り付けても困らないように、取り込む前に全部の記録を調べる。

   断るのは次の2つだけ。それ以外のおかしな値は、捨てるか正しい形に直して通す。
     altered  … 署名の付いた記録が、持ち出したときと変わっている
     mismatch … ランクアップマッチの合格に、勝ち数が足りていない

   v166 までは、署名の合わない記録だけを黙って0に戻していた。そのため
   「戦績は0勝なのにランク25」という、ちぐはぐな状態で取り込めてしまった。

   ※ ブラウザで動くゲームなので、署名まで正しく作られたコードは見分けられない。
   ------------------------------------------------ */

/**
 * コードの中身を点検する。
 * @param {Object} data - コードに入っていた記録（キー → 保存文字列）
 * @returns {{ok: boolean, reason?: string, data?: Object}} data は取り込んでよい形に整えたもの
 */
function inspectTransferData(data) {
  const out = {};
  const rec = {};   // 署名付きの記録の中身
  for (const k of TRANSFER_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(data, k)) continue;
    const raw = data[k], rule = TRANSFER_RULES[k];
    if (typeof raw !== 'string') return { ok: false, reason: 'altered' };
    if (rule.signed) {
      const obj = _rsgUnpack(raw);
      if (rule.dropUnsigned && _isBox(obj) && obj.__legacy__) continue;
      if (!_isBox(obj) || obj.__legacy__ || !rule.signed(obj)) return { ok: false, reason: 'altered' };
      rec[k] = obj;
      out[k] = raw;
    } else {
      const v = rule.clean(raw, rec);
      if (v !== null) out[k] = v;
    }
  }
  if (!Object.keys(out).length) return { ok: false, reason: 'broken' };
  if (!_winsBackUpPasses(rec)) return { ok: false, reason: 'mismatch' };
  return { ok: true, data: out };
}

// v168: 上の3つのレベルは、そのレベルで20勝するまでランクアップマッチを受けられない
//   （calculateRank のランク18・23・28。FINAL は v150 まで50勝だった）。
//   Lv.1〜4 は入れない。v165 の「Lv.5 まで開放」では、勝ち数が少なくても受けられたので、
//   入れると正直な人を断ってしまう。
// ⚠ calculateRank の勝ち数を減らすときは、ここも同じだけ減らすこと。
const WINS_BEFORE_EXAM = { 5: 20, 6: 20, 7: 20 };

/**
 * ランクアップマッチに受かっているなら、少なくともその分は勝っているはず。
 * 1試合勝つごとに戦績にも1勝が付くので、ふつうに遊んでいて足りなくなることはない。
 * 合計だけを比べる（v149 より前は、別のレベルの勝ちも試験に数えられていた）。
 * そのうえで、Lv.5・MAX・FINAL は「受験できるだけの勝ち数」があったかも見る（v168）。
 */
function _winsBackUpPasses(rec) {
  const battle = rec['reverstargo-battle-record'] || {}, promos = rec['reverstargo-promotions'] || {};
  for (const id of Object.keys(PROMOTION_EXAMS)) {
    const lv = PROMOTION_EXAMS[id].level;
    if (promos[id] && ((battle[lv] || {}).win || 0) < (WINS_BEFORE_EXAM[lv] || 0)) return false;
  }
  const wins = (table) => Object.values(table || {}).reduce((n, r) => n + (r.win || 0), 0);
  const need = (passed, exams) => Object.keys(exams)
    .reduce((n, id) => n + (passed && passed[id] ? exams[id].winsNeeded : 0), 0);
  return need(rec['reverstargo-promotions'], PROMOTION_EXAMS) <= wins(rec['reverstargo-battle-record'])
      && need(rec['reverstargo-training-promotions'], TRAINING_EXAMS) <= wins(rec['reverstargo-training-record']);
}

// ---- 署名付きの記録：中身の形を調べる ----

function _isBox(o) {
  return !!o && typeof o === 'object' && !Array.isArray(o);
}
function _isDay(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
// 数えた回数か（0以上の整数）。古い記録には項目ごと無いこともあるので、空も通す
function _isCount(n) {
  return n == null || (Number.isInteger(n) && n >= 0);
}
// { '1': { win: 3, lose: 1, draw: 0 }, … } のように、中身が全部ただの回数か
function _isCountTable(o) {
  return _isBox(o) && Object.values(o).every(r => _isBox(r) && Object.values(r).every(_isCount));
}
function _isTpRecords(o) {
  const isName = (s) => typeof s === 'string';
  return Array.isArray(o.players) && o.players.every(isName)
    && Array.isArray(o.matches) && o.matches.every(m => _isBox(m) && _isDay(m.d)
      && (m.t === 'rm' ? [m.a, m.b] : [m.b, m.w]).every(isName)
      && (m.t === 'rm' ? [m.as, m.bs] : [m.bs, m.ws]).every(_isCount));
}

// ---- 署名の無い記録：正しい形に作り直す ----

// 'off' や '1' のような、決まった短い単語だけの記録
function _cleanWord(raw) {
  return /^[\w-]{1,20}$/.test(raw) ? raw : null;
}
// JSON の記録。読めなければ運ばない
function _cleanJson(fix) {
  return (raw, rec) => {
    try {
      const v = fix(JSON.parse(raw), rec);
      return v ? JSON.stringify(v) : null;
    } catch (e) { return null; }
  };
}
function _fixDaily(o) {
  const out = {};
  for (const day of Object.keys(o)) {
    if (_isDay(day) && o[day]) out[day] = true;
  }
  return out;
}
// 棋譜。手の一覧（moves）のほかは、どれも文字か数だけなので、それ以外は取り除く
function _fixKifu(list) {
  return list.filter(_isBox).map(g => {
    const out = {};
    for (const k of Object.keys(g)) {
      if (k === 'moves') out.moves = Array.isArray(g.moves) ? g.moves.filter(_isBox) : [];
      else if (g[k] === null || typeof g[k] !== 'object') out[k] = g[k];
    }
    return out;
  });
}
// 設定。選択肢の決まっているものは、その中の値だけを通す（知らない値が混じると
// loadSettings が途中で止まり、名前まで読まれなくなる）。
// 表に無い項目も「はい・いいえ」「数」「短い単語」なら通すので、設定を増やしても運ばれる。
function _fixSettings(o) {
  if (!_isBox(o)) return null;
  const choices = {
    speed: [1, 2, 3], notation: [0, 1, 2],
    cpuLevel: [1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 21],   // 11 以降は修行コースの内部値
    theme: Object.keys(THEMES), bg: Object.keys(BG_COLORS),
  };
  const out = {};
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (k === 'name') {
      if (typeof v === 'string') out.name = v.slice(0, 20);
    } else if (choices[k] ? choices[k].includes(v)
        : typeof v === 'boolean' || Number.isInteger(v) || (typeof v === 'string' && _cleanWord(v))) {
      out[k] = v;
    }
  }
  return out;
}
// 受験中のランクアップマッチ。「何勝で合格か」はコードの値を使わず、アプリの決まりに合わせる。
// 途中の勝ち数は通算成績にも同じだけ付くので、通算を超えていたら通算まで下げる。
function _fixPromotionExam(o, rec) {
  return _fixExam(o, PROMOTION_EXAMS, o.targetRank, rec['reverstargo-promotion-career'],
    (def) => ({ targetRank: Number(o.targetRank), level: def.level }));
}
function _fixTrainingExam(o, rec) {
  return _fixExam(o, TRAINING_EXAMS, o.examKey, rec['reverstargo-training-exam-career'],
    (def) => ({ examKey: String(o.examKey), tLevel: def.tLevel }));
}
function _fixExam(o, exams, id, career, head) {
  if (!Object.prototype.hasOwnProperty.call(exams, id)) return null;
  const def = exams[id];
  const total = ((career || {})[id] || {}).wins || 0;
  const upTo = (n, max) => Number.isInteger(n) ? Math.max(0, Math.min(n, max)) : 0;
  return Object.assign(head(def), {
    wins: upTo(o.wins, Math.min(total, def.winsNeeded - 1)),
    losses: upTo(o.losses, def.maxLosses - 1),
    winsNeeded: def.winsNeeded,
    maxLosses: def.maxLosses,
  });
}

/* ---------- 中身の要約（確認画面用） ---------- */

/**
 * 保存領域の中身から「ランク / 棋譜の数 / デイリーの日数」を読み取る。
 * 署名付きデータ（v81〜）にも生データにも対応する。
 * @param {function(string):(string|null)} get - キーを渡すと値を返す関数
 * @returns {{rank: string, kifu: number, daily: number, name: string}}
 */
function summarizeSave(get) {
  const out = { rank: '—', kifu: 0, daily: 0, name: '—' };

  // プレイヤー名
  try {
    const s = JSON.parse(get('reverstargo-settings') || '{}');
    if (s && s.name) out.name = s.name;
  } catch (e) {}

  // 棋譜の件数
  try {
    const list = JSON.parse(get('reverstargo-kifu') || '[]');
    if (Array.isArray(list)) out.kifu = list.length;
  } catch (e) {}

  // デイリーの達成日数
  try {
    const d = JSON.parse(get('reverstargo-daily') || '{}');
    if (d && typeof d === 'object') out.daily = Object.keys(d).length;
  } catch (e) {}

  // ランク：戦績と昇格試験から計算する。
  //   計算そのものは既存の calculateRank() に任せたいが、あれは
  //   いまの localStorage を直接読むので、渡されたデータでは使えない。
  //   ここでは「勝ち数と合格済み試験」から同じ順序で判定する。
  try {
    out.rank = _transferRankLabel(get);
  } catch (e) {}
  return out;
}

/**
 * 渡されたデータからランク名を求める（calculateRank と同じ判定順）。
 */
function _transferRankLabel(get) {
  const rec = _transferUnpack(get('reverstargo-battle-record'));
  const promos = _transferUnpack(get('reverstargo-promotions'));
  if (!rec) return '—';
  const wins = (lv) => (rec[String(lv)] && rec[String(lv)].win) || 0;
  const passed = (r) => Array.isArray(promos) ? promos.indexOf(r) !== -1
                      : !!(promos && promos[r]);
  let idx = 0;
  if (passed(29)) idx = 29;
  else if (passed(28)) idx = 28;
  else if (wins(7) >= 20) idx = 27;
  else if (wins(7) >= 10) idx = 26;
  else if (wins(7) >= 5) idx = 25;
  else if (passed(24)) idx = 24;
  else if (passed(23)) idx = 23;
  else if (wins(6) >= 20) idx = 22;
  else if (wins(6) >= 10) idx = 21;
  else if (wins(6) >= 5) idx = 20;
  else if (wins(6) >= 2) idx = 19;
  else if (passed(18)) idx = 18;
  else if (wins(5) >= 20) idx = 17;
  else if (wins(5) >= 10) idx = 16;
  else if (wins(5) >= 5) idx = 15;
  else if (wins(5) >= 2) idx = 14;
  else if (passed(13)) idx = 13;
  else if (wins(4) >= 10) idx = 12;
  else if (wins(4) >= 5) idx = 11;
  else if (wins(4) >= 2) idx = 10;
  else if (passed(9)) idx = 9;
  else if (wins(3) >= 10) idx = 8;
  else if (wins(3) >= 5) idx = 7;
  else if (passed(6)) idx = 6;
  else if (wins(2) >= 10) idx = 5;
  else if (wins(2) >= 5) idx = 4;
  else if (passed(3)) idx = 3;
  else if (wins(1) >= 3) idx = 2;
  else if ([1,2,3,4,5,6,7].reduce((a, lv) => a + wins(lv), 0) >= 1) idx = 1;  // 本家は全レベルの合計
  const nm = (typeof RANKS !== 'undefined' && RANKS[idx]) ? RANKS[idx].name : '';
  return `Rank ${idx + 1}${nm ? ': ' + nm : ''}`;
}

/**
 * 署名付き（v81〜）でも生 JSON でも読めるように取り出す。
 */
function _transferUnpack(value) {
  if (value == null) return null;
  if (typeof _rsgUnpack === 'function') {
    const u = _rsgUnpack(value);
    // _rsgUnpack は版によって「オブジェクト」を返すことも
    // 「JSON 文字列」を返すこともあるので、両方を受ける
    if (u && u !== '__TAMPERED__') {
      if (typeof u === 'object') return u;
      try { return JSON.parse(u); } catch (e) {}
    }
  }
  try { return JSON.parse(value); } catch (e) {}
  return null;
}

/* ---------- 取り込み ---------- */

/**
 * 引き継ぎコードの中身で、いまの記録を置き換える。
 * 運ぶ対象のキーだけを入れ替える（他のキーには触らない）。
 * @param {Object} data - parseTransferCode().data
 */
function applyTransferData(data) {
  for (const k of TRANSFER_KEYS) {
    try {
      if (Object.prototype.hasOwnProperty.call(data, k)) {
        localStorage.setItem(k, data[k]);
      } else {
        // コード側に無いキーは消す。古い記録が中途半端に残らないように。
        localStorage.removeItem(k);
      }
    } catch (e) {}
  }
  // 中断検知の一時フラグは持ち越さない
  try { localStorage.removeItem('rsg_reverse_match_pending'); } catch (e) {}
  try { localStorage.removeItem('rsg-ol-session'); } catch (e) {}
}

/* ============================================================
   画面まわり
   ============================================================ */

function closeTransferModals() {
  for (const id of ['transfer-export-modal', 'transfer-import-modal']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
}

/** 「📤 コードを作る」 */
function showTransferExport() {
  const code = buildTransferCode();
  const s = summarizeSave((k) => localStorage.getItem(k));
  document.getElementById('transfer-export-summary').innerHTML =
    `<b>Records on this device</b><br>${escHtml(s.name)} / ${s.rank}<br>${s.kifu} records / ${s.daily} daily days`;
  document.getElementById('transfer-export-text').value = code;
  document.getElementById('transfer-copy-msg').textContent = '';
  document.getElementById('transfer-export-modal').style.display = 'flex';
}

/** コードをクリップボードへ */
function copyTransferCode() {
  const ta = document.getElementById('transfer-export-text');
  const msg = document.getElementById('transfer-copy-msg');
  const done = () => { msg.textContent = '✅ Copied'; msg.className = 'transfer-msg ok'; };
  const fail = () => { msg.textContent = 'Please copy by hand (long-press the box, then Select All)'; msg.className = 'transfer-msg warn'; };
  try {
    ta.select();
    ta.setSelectionRange(0, ta.value.length);   // iOS 対策
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(done, () => {
        document.execCommand('copy') ? done() : fail();
      });
    } else {
      document.execCommand('copy') ? done() : fail();
    }
  } catch (e) { fail(); }
}

/** 「📥 コードを読み込む」 */
function showTransferImport() {
  document.getElementById('transfer-import-text').value = '';
  document.getElementById('transfer-import-msg').textContent = '';
  document.getElementById('transfer-compare').style.display = 'none';
  document.getElementById('transfer-check-btn').style.display = '';
  document.getElementById('transfer-apply-btn').style.display = 'none';
  document.getElementById('transfer-import-modal').style.display = 'flex';
}

// 確認を通ったコードの中身を、置き換え実行まで覚えておく
let _transferPending = null;

/** 貼り付けられたコードを読み、いまの記録と見比べて見せる */
function checkTransferCode() {
  const msg = document.getElementById('transfer-import-msg');
  const cmp = document.getElementById('transfer-compare');
  const res = parseTransferCode(document.getElementById('transfer-import-text').value);
  if (!res.ok) {
    const why = {
      empty:  'No code was entered.',
      prefix: 'That does not look like a transfer code. Paste the string that starts with RSG1:.',
      broken: 'The code is cut short or damaged. Please copy the whole thing again.',
      altered:  'This code has changed since it was taken out. Please paste the code exactly as "📤 Take Out" made it.',
      mismatch: 'The Rank-Up Match passes in this code do not have enough wins behind them. This code cannot be brought in.',
    }[res.reason] || 'Could not read the code.';
    msg.textContent = '⚠ ' + why;
    msg.className = 'transfer-msg warn';
    cmp.style.display = 'none';
    document.getElementById('transfer-apply-btn').style.display = 'none';
    _transferPending = null;
    return;
  }
  const now  = summarizeSave((k) => localStorage.getItem(k));
  const code = summarizeSave((k) => Object.prototype.hasOwnProperty.call(res.data, k) ? res.data[k] : null);
  msg.textContent = '';
  cmp.innerHTML =
    `<b>Records now</b><br>${escHtml(now.name)} / ${now.rank}<br>${now.kifu} records / ${now.daily} daily days` +
    `<hr><b>Inside the code</b><br>${escHtml(code.name)} / ${code.rank}<br>${code.kifu} records / ${code.daily} daily days` +
    `<hr><span class="transfer-warn-line">Your current records will be erased and replaced by the code.</span>`;
  cmp.style.display = '';
  document.getElementById('transfer-check-btn').style.display = 'none';
  document.getElementById('transfer-apply-btn').style.display = '';
  _transferPending = res.data;
}

/** 置き換えを実行する */
function applyTransferCode() {
  if (!_transferPending) return;
  if (!confirm('This erases your current records and replaces them with the code.\nThis cannot be undone. Continue?')) return;
  applyTransferData(_transferPending);
  _transferPending = null;
  alert('Transfer complete. Reloading.');
  location.reload();
}
