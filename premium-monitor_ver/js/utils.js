/* ============================================================
   utils.js — 汎用ユーティリティ
   K: cube 座標 → 文字列キー
   isOnBoard: 座標が盤上か
   opp: 相手の色
   cellToPixel: cube 座標 → SVG ピクセル座標
   hexPoints: 六角形 6 頂点の座標文字列
   escHtml: 名前やメモを画面に混ぜる前に、ただの文字にする
   ============================================================ */

// ===== ユーティリティ =====
const K = (q,r,s) => `${q},${r},${s}`;
const isOnBoard = (q,r,s) => CELL_SET.has(K(q,r,s));
const opp = p => p === 'black' ? 'white' : 'black';

// v167: innerHTML に、名前・メモ・保存した値を混ぜるときは必ずこれを通す。
//   通さないと、名前に書かれた <…> がただの文字ではなく命令として動いてしまう。
//   （引き継ぎコードは誰でも作れるので、名前に何が入っているか分からない）
const _ESC_CHARS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escHtml = (s) => String(s).replace(/[&<>"']/g, c => _ESC_CHARS[c]);

// pointy-top（上下に角）座標変換
function cellToPixel(q, r) {
  return [
    HEX_SIZE * (SQRT3 * q + SQRT3 / 2 * r),
    HEX_SIZE * (3 / 2 * r)
  ];
}

function hexPoints(cx, cy) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + Math.PI / 3 * i; // -90°スタートで上下に角
    pts.push(`${cx + HEX_SIZE * 0.92 * Math.cos(a)},${cy + HEX_SIZE * 0.92 * Math.sin(a)}`);
  }
  return pts.join(' ');
}
