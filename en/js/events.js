/* ============================================================
   events.js — クリック処理 + 初期化 + イベント
   - クリック処理: pixelToCell, handleBoardClick, handleGPModalClick
   - 初期化: initGame, initBoard, resetSession
   - 各種イベントリスナー登録
   依存：state.js、board.js、render.js、ai.js、records.js、
          settings.js、setup.js、tutorial.js、effects.js 等。
   ============================================================
   📌 命名メモ（次の担当者へ）:
   `_xm` プレフィックスの識別子群は、命名規則統一のため作成。
   機能追加時は同じプレフィックスを継承すること。
   詳細仕様は RSG_控/_xm_命名規則メモ.md を参照（リポジトリ外）。
   ============================================================ */

// ===== クリック処理 =====

// ピクセル座標 → cube座標 (pointy-top)
function pixelToCell(px, py) {
  const q = (SQRT3/3 * px - 1/3 * py) / HEX_SIZE;
  const r = (2/3 * py) / HEX_SIZE;
  const s = -q - r;
  // cube round
  let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  else rs = -rq - rr;
  return [rq, rr, rs];
}

/**
 * 人間プレイヤーがセルをクリックしたときの手処理。コウルール ②③④ 判定、
 * GP コール必要時のモーダル表示（color 選択待ち）、executeMove の呼び出しを担当。
 * リプレイ中・アニメ中・チュートリアル中はクリック無効。
 * @param {number} q - クリックされたセルの cube 座標 q
 * @param {number} r - クリックされたセルの cube 座標 r
 * @param {number} s - クリックされたセルの cube 座標 s
 */
async function onCellClick(q, r, s) {
  if (replayMode) return; // リプレイ中はクリック無効
  if (isAnimating) return;
  // v131: オンライン対戦中は自分のターンのみ入力可
  if (typeof onlineBlocksInput === 'function' && onlineBlocksInput()) return;
  // v75: CPコール待ち中（gp-modal表示中）は盤面クリック無効化
  // バグ修正: pendingMove が残ったままセルクリックすると別の場所に石が
  // 置けてしまい、事実上「待った」になっていた問題への対策。
  if (pendingMove !== null) return;
  if (isTutorial) { handleTutorialClick(q, r, s); return; }
  if (isCpuTurn()) return;
  if (!isOnBoard(q,r,s)) return;
  if (board[K(q,r,s)] !== null) return;
  const allValid = getValidMoves(current);
  const valid = filterKoMoves(allValid, current);
  // コウルール ②③④ の完全実装
  const needsKoException = valid.length === 0 && allValid.length > 0;

  // ルール④: 連続コウ例外を検出して終局
  // showPassModal を呼ばない（自動テストで詰まる原因を回避）
  if (needsKoException && prevKoException) {
    console.log('[KO-RULE-④] 連続コウ例外で終局 (onCellClick)');
    endGame();
    return;
  }

  // ルール③: 直前にコウ例外があれば自分は例外を使えない
  const koException = needsKoException && !prevKoException;

  // コウ手を踏んだ場合：有効手だがコウで禁止されている
  const isKoCell = allValid.some(([vq,vr,vs]) => vq===q && vr===r && vs===s)
                && !valid.some(([vq,vr,vs]) => vq===q && vr===r && vs===s);
  if (isKoCell && !koException) { showKoMessage(q, r, s); return; }
  const playable = koException ? allValid : valid;
  if (!playable.some(([vq,vr,vs]) => vq===q && vr===r && vs===s)) return;

  // GPモーダル経由でも反映されるよう、手を打つ前にフラグ更新
  prevKoException = koException;

  // v131: オンライン対戦では「1手戻る」は使えない（相手と状態がずれるため）
  if (!(typeof olActive === 'function' && olActive())) saveUndoState();
  if (needsGPCall(q,r,s,current)) {
    pendingMove = [q,r,s];
    // 自分が置いた場所にマーカーを表示してからGP選択モーダルを出す
    pendingMoveMarker = [q,r,s];
    lastMove = null; // 相手の前の手のマーカーを消す
    render([]);
    // コウになるCPコール色を無効化
    const nonKoColors = getNonKoGPColors(q, r, s, current);
    const gpBlack = document.getElementById('gp-black');
    const gpWhite = document.getElementById('gp-white');
    const gpNote = document.getElementById('gp-ko-note');
    // 例外: 両方ともコウ → 両方有効（コウ例外ルール）
    const bothKo = nonKoColors.length === 0;
    const blackAllowed = bothKo || nonKoColors.includes('black');
    const whiteAllowed = bothKo || nonKoColors.includes('white');
    gpBlack.disabled = !blackAllowed;
    gpWhite.disabled = !whiteAllowed;
    gpBlack.title = blackAllowed ? '' : 'Not allowed due to Ko';
    gpWhite.title = whiteAllowed ? '' : 'Not allowed due to Ko';
    if (gpNote) {
      if (!blackAllowed && whiteAllowed) {
        gpNote.textContent = '* Black call unavailable due to Ko';
        gpNote.style.display = '';
      } else if (!whiteAllowed && blackAllowed) {
        gpNote.textContent = '* White call unavailable due to Ko';
        gpNote.style.display = '';
      } else {
        gpNote.style.display = 'none';
      }
    }
    document.getElementById('gp-modal').style.display = 'flex';
    document.getElementById('controls').style.display = 'none';
    // v131: オンライン対戦なら相手に「CPコール待ち」と着手位置を通知
    if (typeof olNotifyGpWait === 'function') olNotifyGpWait(q, r, s);
  } else {
    executeMove(q,r,s, bestGPColor(q,r,s,current));
  }
}

// SVG全体のクリックハンドラー（座標変換で確実にセルを検出）
document.getElementById('board').addEventListener('click', (e) => {
  const svg = document.getElementById('board');
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const svgPt = pt.matrixTransform(svg.getScreenCTM().inverse());
  const [q, r, s] = pixelToCell(svgPt.x, svgPt.y);
  onCellClick(q, r, s);
});

// ===== 初期化 =====

function initGame() {
  board = {};
  captured = { black: 0, white: 0 };
  current = 'black';
  pendingMove = null;
  passState = 0;
  moveHistory = [];
  ALL_CELLS.forEach(([q,r,s]) => board[K(q,r,s)] = null);

  // 初期配置：GP周囲6マスに黒白交互（白が0,2,4番目）
  const ring1 = [[1,-1,0],[1,0,-1],[0,1,-1],[-1,1,0],[-1,0,1],[0,-1,1]];
  ring1.forEach(([q,r,s], i) => board[K(q,r,s)] = i % 2 === 0 ? 'white' : 'black');

  // v131: 対局時計を初期化（2人対戦かつ設定ありのときだけ動く）
  if (typeof clockInit === 'function') clockInit();
  capturePending = new Set();
  isAnimating = false;
  lastMove = null;
  showPlacedAnim = false;
  prevBoardSnapshot = null; // コウ判定リセット
  boardHistory = [];        // スーパーコウ履歴リセット
  prevKoException = false;  // コウ例外連続検知フラグもリセット
  transTable.clear();       // 前ゲームの探索キャッシュを破棄
  undoSnapshot = null;      // Undoリセット
  undoUsed = false;         // Undo使用済みリセット
  gameStarted = false;      // ゲーム開始フラグリセット
  // v156: 「師匠と修行」専用の undo/redo スタックもリセット
  if (typeof jukuUndoStack !== 'undefined') jukuUndoStack = [];
  if (typeof jukuRedoStack !== 'undefined') jukuRedoStack = [];
  const undoBtn = document.getElementById('undo-btn');
  undoBtn.disabled = true;
  undoBtn.textContent = 'Undo';
  // v144: 2人対戦では押せないので、ボタン自体を出さない
  undoBtn.style.display = (battleMode === 'two') ? 'none' : '';
  if (battleMode === 'two') {
    // v101: show player names on score panels
    document.getElementById('black-role').textContent = (typeof tpNameFor === 'function') ? tpNameFor('black') : '';
    document.getElementById('white-role').textContent = (typeof tpNameFor === 'function') ? tpNameFor('white') : '';
    // v101: show 1/2, 2/2 during 2-player Reverse Match (same as CPU RM)
    if (typeof tpRm !== 'undefined' && tpRm) {
      const _lb = document.getElementById('level-badge');
      _lb.textContent = `🏆 ${tpRm.round}/2`;
      _lb.style.display = '';
    } else {
      document.getElementById('level-badge').style.display = 'none';
    }
  } else {
    const rIdx = calculateRank();
    document.getElementById('black-role').innerHTML = humanColor === 'black' ? `${rankIcon(rIdx, 18)} ${escHtml(getPlayerName())}` : 'CPU';
    document.getElementById('white-role').innerHTML = humanColor === 'white' ? `${rankIcon(rIdx, 18)} ${escHtml(getPlayerName())}` : 'CPU';
    document.getElementById('level-badge').style.display = '';
    // v156: 修行コースは trainingLevel (6/7/9/10) を出す。
    //   FINAL の cpuLevel=11 と太陽系 Lv.7 の内部値 11 が被るので、
    //   cpuLevel ではなく isTrainingMode() で見分ける。
    let badgeText;
    if (typeof isTrainingMode === 'function' && isTrainingMode()) {
      badgeText = `Lv.${trainingLevel}`;
    } else if (cpuLevel >= 6) {
      badgeText = LEVEL_NAMES[cpuLevel-1];
    } else {
      badgeText = `Lv.${cpuLevel}`;
    }
    // Reverse Match 中は 1/2 or 2/2 の表示を追加（v41〜）
    if (reverseMatch) {
      badgeText += ` 🏆 ${reverseMatch.round}/2`;
    }
    document.getElementById('level-badge').textContent = badgeText;
  }
  updateScore();
  document.getElementById('result-modal').style.display = 'none';
  document.getElementById('pass-modal').style.display = 'none';
  document.getElementById('turn-modal').style.display = 'none';
  document.getElementById('gp-modal').style.display = 'none';
  document.getElementById('controls').style.display = '';
  // v156: 修行コース中は「修行部屋に戻る」
  document.getElementById('restart-btn').textContent =
    (typeof isTrainingMode === 'function' && isTrainingMode())
      ? 'Back to Training Room' : 'Return to Setup';
  // v77: ゲーム状態に応じて「ゲーム設定に戻る」の有効/無効を更新
  updateRestartBtnState();
  updateTodayRecordDisplay();
  updatePromotionGameStatus();
  updateGame();
}

let lastRankUpIndex = 0; // ランクアップ時のランクindexを保持
let lastRankUpPrev = 0;  // ランクアップ前のランクindexを保持（レベル解放判定用）

function showRankUpModal(rankIdx) {
  lastRankUpIndex = rankIdx;
  const rank = RANKS[rankIdx];
  document.getElementById('rankup-icon').innerHTML = rankIcon(rankIdx, 48);
  document.getElementById('rankup-name').textContent = `Rank ${rankIdx + 1}: ${rank.name}`;
  document.getElementById('rankup-condition').textContent = rank.condition;
  document.getElementById('rankup-modal').style.display = 'flex';
  launchFireworks(4000);
}

// ===== イベント =====

document.getElementById('rankup-ok-btn').addEventListener('click', () => {
  document.getElementById('rankup-modal').style.display = 'none';
  updateLevelButtons();
  // レベル解放チェック
  const unlockedLevel = checkLevelUnlock(lastRankUpIndex);
  if (unlockedLevel > 0) {
    showLevelUnlock(unlockedLevel);
  } else {
    // レベル解放がなければ昇格試験案内チェック
    const promo = getAvailablePromotion();
    if (promo && !promotionExam) {
      showPromoAnnounce(promo);
    }
  }
});

// ===== 開発者メニュー =====
let _xmOn = false;
let _xmOvr = null;
function _xmActivate() {
  document.getElementById('xm-menu').style.display = 'flex';
  if (!_xmOn) {
    const currentRank = calculateRank();
    _xmOn = true;
    _xmOvr = currentRank;
  }
  document.getElementById('xm-toggle').textContent = '🟢 ON';
  document.getElementById('xm-indicator').style.display = '';
}

function _xmToggle() {
  if (!_xmOn) {
    // ON にする前に通常ランクを取得
    const currentRank = calculateRank();
    _xmOn = true;
    _xmOvr = currentRank;
  } else {
    _xmOn = false;
    _xmOvr = null;
  }
  const btn = document.getElementById('xm-toggle');
  btn.textContent = _xmOn ? '🟢 ON' : '🔴 OFF';
  document.getElementById('xm-indicator').style.display = _xmOn ? '' : 'none';
  updateRankDisplay();
  updateLevelButtons();
}

function _xmSetRk(rankIdx) {
  _xmOvr = rankIdx;
  // 設定ランク以下の昇格試験を自動的に合格済みにする
  const examRanks = [3, 6, 9, 13, 18, 23, 24, 28, 29];
  for (const er of examRanks) {
    if (er <= rankIdx) savePromotion(er);
  }
  // 進行中の昇格試験をクリア
  clearPromotionExam();
  promotionExam = null;
  examGameActive = false;
  updateRankDisplay();
  updateLevelButtons();
  updateAccountRankDisplay();
  if (typeof updatePromotionSection === 'function') updatePromotionSection();
  closeRankList();
  _xmClose();
  alert(`Rank ${rankIdx + 1}: ${RANKS[rankIdx].name} - Changed`);
}

function _xmClose() {
  document.getElementById('xm-menu').style.display = 'none';
}

function _xmRstAll() {
  if (confirm('Reset all data?')) {
    localStorage.removeItem(BATTLE_RECORD_KEY);
    localStorage.removeItem(DAILY_RECORD_KEY);
    localStorage.removeItem(PROMOTION_KEY);
    localStorage.removeItem(PROMOTION_EXAM_KEY);
    localStorage.removeItem(PROMOTION_CAREER_KEY);
    localStorage.removeItem(DAILY_KEY);
    if (typeof OL_SESSION_KEY !== 'undefined') localStorage.removeItem(OL_SESSION_KEY); // v131
    // v101: also reset 2-player head-to-head records
    if (typeof TP_RECORDS_KEY !== 'undefined') localStorage.removeItem(TP_RECORDS_KEY);
    // _xmOvr と進行中の試験もリセット
    promotionExam = null;
    examGameActive = false;
    sessionWins = { black: 0, white: 0, draw: 0 };
    if (_xmOn) _xmOvr = 0;
    _xmClose();
    updateRankDisplay();
    updateLevelButtons();
    updateTodayRecordDisplay();
    if (typeof updatePromotionSection === 'function') updatePromotionSection();
    alert('All data has been reset');
  }
}

function _xmRstBat() {
  if (confirm('Reset battle records?')) {
    localStorage.removeItem(BATTLE_RECORD_KEY);
    localStorage.removeItem(DAILY_RECORD_KEY);
    sessionWins = { black: 0, white: 0, draw: 0 };
    if (_xmOn) _xmOvr = 0;
    _xmClose();
    updateRankDisplay();
    updateLevelButtons();
    updateTodayRecordDisplay();
    alert('Battle records have been reset');
  }
}

function _xmRstPro() {
  if (confirm('Reset Rank-Up Match records?')) {
    localStorage.removeItem(PROMOTION_KEY);
    localStorage.removeItem(PROMOTION_EXAM_KEY);
    localStorage.removeItem(PROMOTION_CAREER_KEY);
    promotionExam = null;
    examGameActive = false;
    _xmClose();
    updateRankDisplay();
    updateLevelButtons();
    if (typeof updatePromotionSection === 'function') updatePromotionSection();
    alert('Rank-Up Match records have been reset');
  }
}

function _xmTgDly(dateStr, setComplete) {
  const data = loadDailyData();
  if (setComplete) {
    data[dateStr] = true;
  } else {
    delete data[dateStr];
  }
  saveDailyData(data);
  renderCalendar();
  renderTrophies();
}

function _xmRstDly() {
  if (confirm('Reset Daily records?')) {
    localStorage.removeItem(DAILY_KEY);
    _xmClose();
    alert('Daily records have been reset');
  }
}

function showPromoAnnounce(promo) {
  // v70: 初の RM 形式ランクアップマッチ案内時、説明モーダルを先に表示
  // (Lv.5 以上の昇格試験は RM 形式。promo.level >= 5 で判定)
  if (promo.level >= 5 && typeof hasSeenRmPromoIntro === 'function' && !hasSeenRmPromoIntro()) {
    showReverseMatchPromoIntro(() => {
      markRmPromoIntroSeen();
      showPromoAnnounce(promo);  // 再帰: 次回は seen=true なので素通り
    });
    return;
  }
  const targetRank = RANKS[promo.targetRank];
  const matchLabel = getMatchLabel(promo.winsNeeded, promo.level);
  // v166:「Lv.5 まで開放」が ON なら Lv.2〜5 はもう開いているので、
  //   「Lv.2 解放への挑戦権」ではなく「ストーンへの挑戦権」と出す
  const goal = (unlockTo5 && promo.targetRank <= LEVEL_UNLOCK_RANK[5]) ? targetRank.name : promo.label;
  document.getElementById('promo-announce-title').textContent = `🎉 Challenge for ${goal} earned!`;
  document.getElementById('promo-announce-desc').textContent = `You can challenge the ${targetRank.name} Rank-Up Match (${matchLabel})!`;
  // 初回のランクアップマッチのみヘルプを自動展開（以降は？ボタンで確認可能）
  const helpSeen = localStorage.getItem('rankupHelpSeen');
  if (!helpSeen) {
    document.getElementById('promo-announce-help').style.display = '';
    localStorage.setItem('rankupHelpSeen', '1');
  } else {
    document.getElementById('promo-announce-help').style.display = 'none';
  }
  document.getElementById('promo-announce-modal').style.display = 'flex';
}

document.getElementById('promo-announce-ok-btn').addEventListener('click', () => {
  document.getElementById('promo-announce-modal').style.display = 'none';
  showPage('game-setup');
});

document.getElementById('promo-announce-start-btn').addEventListener('click', () => {
  document.getElementById('promo-announce-modal').style.display = 'none';
  // showPage('game-setup') を削除（v40 から続いていたバグ修正）
  // showPage('game-setup') を呼ぶと updatePromotionSection が走り、
  // 何かが restart-btn を誤発火させて backToSetupPage に飛んでいた。
  // startPromotionExam が setup-game / setup-main を非表示にする処理を持っているので、
  // showPage('game-setup') は本来不要。
  startPromotionExam();
});

document.getElementById('promo-announce-help-toggle').addEventListener('click', () => {
  const helpEl = document.getElementById('promo-announce-help');
  helpEl.style.display = helpEl.style.display === 'none' ? '' : 'none';
});

// v77: 「ゲーム設定に戻る」の有効/無効状態を更新する。
// 試合中（戻ると負け確定）は disabled、それ以外は enabled。
// 西口さん設計: 「1手戻る」と同じく構造的に押せなくすることで、戻る罠を根絶。
function updateRestartBtnState() {
  const btn = document.getElementById('restart-btn');
  if (!btn) return;
  // v131: オンライン対戦中は接続を維持したまま戻れるので常に有効
  if (typeof olActive === 'function' && olActive()) { btn.disabled = false; return; }
  const resultModalOpen = document.getElementById('result-modal').style.display !== 'none';
  // 結果モーダル表示中：RM 進行中なら disable（1局目終了モーダル等）、それ以外（完全終局）は enable
  if (resultModalOpen) {
    btn.disabled = !!reverseMatch;
    return;
  }
  // v156: 修行コースは戦績の対象外なので、人間が1手も打っていなければ戻れる
  //   （RM 中でも、修行コースなら離脱時に1敗が付かないので安全）
  if (typeof isTrainingMode === 'function' && isTrainingMode()) {
    // 「師匠と修行」はいつでも戻れる（途中でやめて実戦へ移れるように）
    if (typeof trainingMode !== 'undefined' && trainingMode === 'juku') {
      btn.disabled = false;
      return;
    }
    const notMovedYet = !moveHistory.some(m => m.player === humanColor);
    btn.disabled = !notMovedYet;
    return;
  }
  // RM 進行中（結果モーダル非表示も含む）→ PENDING_KEY 残存で戻れば必ず負け → disable
  if (reverseMatch) { btn.disabled = true; return; }
  // ゲーム未開始 → enable
  if (!gameStarted) { btn.disabled = false; return; }
  // _xm モード・チュートリアル中 → 影響なし → enable
  if (_xmOn || isTutorial || tutorialMiniGame) { btn.disabled = false; return; }
  // CPU対戦で人間がまだ1手も打ってない（v62 ルール: 白番で CPU が先に打った状態など）→ enable
  if (battleMode === 'cpu') {
    const playerNotMoved = !moveHistory.some(m => m.player === humanColor);
    if (playerNotMoved) { btn.disabled = false; return; }
  }
  // 試合中（戻れば負け or 中断扱い）→ disable
  btn.disabled = true;
}

document.getElementById('restart-btn').addEventListener('click', (ev) => {
  // v131: オンライン対戦中は接続を維持したまま戻る（確認・ペナルティなし）
  if (typeof olActive === 'function' && olActive()) { backToSetupPage(); return; }
  // v77: disabled 状態でのクリックは無視（保険、通常はブラウザが防ぐ）
  if (ev.currentTarget.disabled) return;
  // ゲーム終了後（結果表示中）はそのまま戻る
  if (document.getElementById('result-modal').style.display !== 'none') {
    backToSetupPage();
    return;
  }
  // ゲームがまだ始まっていない場合はそのまま戻る
  if (!gameStarted) {
    backToSetupPage();
    return;
  }
  // 開発者モード中は警告なしでそのまま戻る（負け記録もしない）
  if (_xmOn) {
    backToSetupPage();
    return;
  }
  // v62: プレイヤーがまだ自分の石を1手も置いていない場合は、警告なしで即座に戻る。
  // 白番で「ゲーム開始」を押すと CPU が即座に黒の1手目を置くため、設定変更したくても
  // 「中断＝負け」モーダルに阻まれるという問題を解消する。CPU 対戦時のみ適用。
  if (battleMode === 'cpu') {
    const playerNotMoved = !moveHistory.some(m => m.player === humanColor);
    if (playerNotMoved) {
      backToSetupPage();
      return;
    }
  }
  // ゲーム中は確認ポップアップを表示（対戦モードでメッセージ切り替え）
  const quitMsg = document.querySelector('.quit-confirm-inner p');
  if (battleMode === 'two') {
    quitMsg.innerHTML = '⚠ Cancel the match?';
  } else if (typeof trainingMode !== 'undefined' && trainingMode === 'juku') {
    // v156: 「師匠と修行」は戦績に残らないので、負けではなく中断の確認だけ
    quitMsg.innerHTML = '🪐 If you go back to the Training Room,<br>you <strong>cannot resume this game</strong>.<br>Are you sure?';
  } else {
    quitMsg.innerHTML = '⚠ If you quit the game,<br>it counts as a <strong>loss</strong>.<br>Are you sure?';
  }
  document.getElementById('quit-confirm').style.display = 'flex';
});

function confirmQuit() {
  document.getElementById('quit-confirm').style.display = 'none';
  // Reverse Match 中ならフラグをクリア（v44〜）
  clearReverseMatchPending();
  reverseMatch = null;
  // v156: 「師匠と修行」は戦績の対象外（純粋な学びの場）
  const _isJukuQuit = typeof trainingMode !== 'undefined' && trainingMode === 'juku';
  // 負けとして記録（CPU対戦・チュートリアル以外、開発者モード以外、師匠と修行以外）
  if (battleMode === 'cpu' && !isTutorial && !tutorialMiniGame && !_xmOn && !_isJukuQuit) {
    const record = loadBattleRecord();
    const lvKey = String(cpuLevel);
    record[lvKey].lose++;
    saveBattleRecord(record);
    // 当日成績も記録
    const dailyRec = loadDailyRecord();
    dailyRec[lvKey].lose++;
    saveDailyRecord(dailyRec);
    // ランクアップマッチ中なら1敗として記録（息抜きの対局は数えない）
    if (promotionExam && examGameActive) {
      recordPromotionResult(false);
    }
  }
  backToSetupPage();
}

function cancelQuit() {
  document.getElementById('quit-confirm').style.display = 'none';
}

function backToDaily() {
  document.getElementById('result-modal').style.display = 'none';
  isDailySetup = false;
  dailyChallengeDate = null;
  showPage('daily');
}

function backToSetupPage() {
  // v131: オンライン対戦中は結果画面と「もう1局」の状態を保持したまま設定へ
  const _olKeep = (typeof olActive === 'function' && olActive());
  if (!_olKeep) {
    document.getElementById('result-modal').style.display = 'none';
  }
  if (typeof olUpdateLobbyButtons === 'function') olUpdateLobbyButtons();
  // v101: leaving mid 2-player Reverse Match discards the match (no penalty)
  if (typeof tpRm !== 'undefined') tpRm = null;
  const _paBtn = document.getElementById('play-again-btn');
  if (_paBtn) _paBtn.textContent = 'Play Again';
  // v156: 修行コース中・終了後は大宇宙の修行部屋へ戻る
  if (typeof isTrainingMode === 'function' && isTrainingMode()) {
    showPage('training');
    return;
  }
  if (isDailySetup) {
    isDailySetup = false;
    dailyChallengeDate = null; // v162: 日付も一緒に消す（残ると次の勝利が古い日を埋める）
    showPage('daily');
  } else if (promotionExam) {
    // ランクアップマッチ中はゲーム設定画面に直接戻す
    showPage('game-setup');
  } else {
    showPage('game-setup');
  }
}
