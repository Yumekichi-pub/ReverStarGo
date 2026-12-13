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

   方式：
     旧版で「引き継ぎコードを作る」→ 文字列をコピー
     新版で「コードを貼り付ける」→ 中身を確認して置き換え

   置き換え（マージしない）理由：
     戦績や通算勝数は足し合わせると実態と合わなくなる。
     どちらの記録を残すかは本人に選んでもらうのが確実。
   ============================================================ */

// 運ぶキーの一覧。公開版にしか無いもの・プレミアムにしか無いものを
// 両方並べてある。無いキーは黙って飛ばすので、どちらの版でも動く。
const TRANSFER_KEYS = [
  // 戦績・ランク
  'reverstargo-battle-record',
  'reverstargo-daily-battle',
  'reverstargo-promotions',
  'reverstargo-promotion-career',
  'reverstargo-promotion-exam',
  // デイリーチャレンジ
  'reverstargo-daily',
  // 棋譜
  'reverstargo-kifu',
  // 設定・プレイヤー名
  'reverstargo-settings',
  'rsg-clock',
  // 2人対戦の成績
  'rsg2pRecords',
  // 既読フラグ（説明モーダルを再表示させない）
  'rsg_rm_intro_seen',
  'rsg_rm_promo_intro_seen',
  // 修行コース（プレミアム側のみ存在）
  'rsg-train-sun',
  'rsg-train-galaxy',
  'reverstargo-training-record',
  'reverstargo-training-promotions',
  'reverstargo-training-exam',
  'reverstargo-training-exam-career',
  'reverstargo-training-exam-migrated',
];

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
 * 引き継ぎコードの中身を読み解く（書き込みはしない）。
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
  return { ok: true, at: obj.at, from: obj.from, data: obj.data };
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
    `<b>Records on this device</b><br>${s.name} / ${s.rank}<br>${s.kifu} records / ${s.daily} daily days`;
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
    `<b>Records now</b><br>${now.name} / ${now.rank}<br>${now.kifu} records / ${now.daily} daily days` +
    `<hr><b>Inside the code</b><br>${code.name} / ${code.rank}<br>${code.kifu} records / ${code.daily} daily days` +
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
