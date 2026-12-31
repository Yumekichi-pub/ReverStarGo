/* ============================================================
   undo.js — 1 手戻る（Undo）機能
   1 ゲームに 1 回まで使える「1 手戻る」処理。
   状態: undoSnapshot, undoUsed, gameStarted
   主要関数: saveUndoState, restoreUndoState, updateUndoButton 等
   依存：state.js（board, current, captured, moveHistory 等）、
          render.js（render, updateScore, showTurn）、
          board.js（serializeBoard）、records.js。
   ============================================================ */

let undoSnapshot = null;       // 1手戻る用スナップショット
let undoUsed = false;          // 1ゲームに1回のみ
let gameStarted = false;       // 最初の一手が打たれたか
let lastResultShareText = null; // 結果画面のシェア用テキスト（CPU対戦の終局時に組み立て）

// v156: 「師匠と修行」モード専用の複数手 undo / redo スタック
//   ゲーム開始まで連続して戻れる + 戻った分だけ進める
//   新しい手を打つと redo スタックは破棄（標準的な undo/redo の挙動）
let jukuUndoStack = [];
let jukuRedoStack = [];

function _isJukuMode() {
  return typeof isTrainingMode === 'function' && isTrainingMode()
    && (typeof trainingMode === 'undefined' || trainingMode === 'juku');
}

function _makeJukuSnapshot() {
  return {
    board: { ...board },
    captured: { ...captured },
    current: current,
    prevBoardSnapshot: prevBoardSnapshot ? { ...prevBoardSnapshot } : null,
    lastMove: lastMove ? [...lastMove] : null,
    boardHistory: boardHistory.map(b => ({ ...b })),
    moveHistory: moveHistory.map(m => ({ ...m }))
  };
}

function _applyJukuSnapshot(snap) {
  board = { ...snap.board };
  captured = { ...snap.captured };
  current = snap.current;
  prevBoardSnapshot = snap.prevBoardSnapshot ? { ...snap.prevBoardSnapshot } : null;
  lastMove = snap.lastMove ? [...snap.lastMove] : null;
  boardHistory = snap.boardHistory.map(b => ({ ...b }));
  moveHistory = snap.moveHistory.map(m => ({ ...m }));
}

function updateRedoButton() {
  const btn = document.getElementById('redo-btn');
  if (!btn) return;
  btn.disabled = !_isJukuMode() || jukuRedoStack.length === 0;
}

/**
 * v148: Reflect the current humanColor in the game-setup selection and storage.
 *
 * When a Reverse Match swapped colors, the colour button and localStorage kept
 * the Round 1 colour. In memory the swap carried over, so playing straight
 * through alternated Black -> White -> White -> Black, but closing and
 * reopening the app restored the saved (Round 1) colour, so every set started
 * with the same colour. Saving at the moment of the swap keeps the
 * set-to-set alternation across a restart.
 */
function syncColorSelectionToSettings() {
  const btn = document.querySelector(`[data-color="${humanColor}"]`);
  if (btn) {
    document.querySelectorAll('[data-color]').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
  }
  if (typeof saveSettings === 'function') saveSettings();
}

// ===== 1手戻る（Undo） =====
function saveUndoState() {
  // v144: 2人対戦では「1手戻る」を使わない。
  //   これまでは undoUsed がゲーム全体で1つの旗だったため、どちらかが一度
  //   使うと以後スナップショットが保存されず、相手は二度と使えなかった。
  //   先に押した者勝ちで不公平。加えて、このゲームは着手すると裏返りや
  //   囲み取りの結果が見えてしまうので、人間相手に戻せると答えを覗くのと
  //   同じになる。CPU戦は本人が決めればよいので、そのまま残す。
  if (typeof battleMode !== 'undefined' && battleMode === 'two') return;
  const inJuku = _isJukuMode();
  if (undoUsed && !inJuku) return; // 既に使用済みなら保存しない（通常・実戦時）

  // v156: 「師匠と修行」はスタックに積む。新しい手なので redo は捨てる
  if (inJuku) {
    jukuUndoStack.push(_makeJukuSnapshot());
    jukuRedoStack = [];
    const undoBtn = document.getElementById('undo-btn');
    if (undoBtn) undoBtn.disabled = false;
    updateRedoButton();
    return;
  }

  undoSnapshot = {
    board: { ...board },
    captured: { ...captured },
    current: current,
    prevBoardSnapshot: prevBoardSnapshot,
    boardHistoryLength: boardHistory.length,
    moveHistoryLength: moveHistory.length,
    lastMove: lastMove ? [...lastMove] : null,
  };
  document.getElementById('undo-btn').disabled = false;
}

function undoMove() {
  const inJuku = _isJukuMode();
  if (isAnimating) return;

  // v156: 「師匠と修行」は何手でも戻せる（戻した分は redo に積む）
  if (inJuku) {
    if (jukuUndoStack.length === 0) return;
    jukuRedoStack.push(_makeJukuSnapshot());
    _applyJukuSnapshot(jukuUndoStack.pop());
    document.getElementById('turn-modal').style.display = 'none';
    document.getElementById('gp-modal').style.display = 'none';
    document.getElementById('controls').style.display = '';
    const undoBtn = document.getElementById('undo-btn');
    if (undoBtn) {
      undoBtn.disabled = jukuUndoStack.length === 0;
      undoBtn.textContent = 'Undo';
    }
    updateRedoButton();
    updateScore();
    render(getValidMoves(current));
    return;
  }

  if (!undoSnapshot || undoUsed) return;
  document.getElementById('turn-modal').style.display = 'none';
  document.getElementById('gp-modal').style.display = 'none';
  document.getElementById('controls').style.display = '';
  board           = { ...undoSnapshot.board };
  captured        = { ...undoSnapshot.captured };
  current         = undoSnapshot.current;
  prevBoardSnapshot = undoSnapshot.prevBoardSnapshot;
  boardHistory    = boardHistory.slice(0, undoSnapshot.boardHistoryLength);
  moveHistory     = moveHistory.slice(0, undoSnapshot.moveHistoryLength);
  lastMove        = undoSnapshot.lastMove;
  undoSnapshot    = null;
  undoUsed        = true; // 使用済みにする
  const btn = document.getElementById('undo-btn');
  btn.disabled = true;
  btn.textContent = 'Undo (used)';
  updateScore();
  const validMoves = getValidMoves(current);
  render(validMoves);
}

// v156: 「1手進む」(Redo) — 修行モード専用
function redoMove() {
  if (!_isJukuMode()) return;
  if (isAnimating) return;
  if (jukuRedoStack.length === 0) return;
  jukuUndoStack.push(_makeJukuSnapshot());
  _applyJukuSnapshot(jukuRedoStack.pop());
  document.getElementById('turn-modal').style.display = 'none';
  document.getElementById('gp-modal').style.display = 'none';
  document.getElementById('controls').style.display = '';
  const undoBtn = document.getElementById('undo-btn');
  if (undoBtn) {
    undoBtn.disabled = false;
    undoBtn.textContent = 'Undo';
  }
  updateRedoButton();
  updateScore();
  const validMoves = getValidMoves(current);
  render(validMoves);
}

// コウ手クリック時の一時メッセージ
/**
 * v150: Work out which earlier position the move would return the board to.
 *   Ko in ReverStarGo is positional superko — no position that has already
 *   appeared may come back. The old message only said "not allowed", which
 *   made people think playing elsewhere would clear it, so name the position.
 * @returns {string|null} e.g. 'the previous board' / 'the board after move 12'
 */
function koReturnPointLabel(q, r, s, player) {
  try {
    const snaps = needsGPCall(q, r, s, player)
      ? [simulateFinalSnapshot(q, r, s, player, 'black'),
         simulateFinalSnapshot(q, r, s, player, 'white')]
      : [simulateFinalSnapshot(q, r, s, player, bestGPColor(q, r, s, player))];
    for (const snap of snaps) {
      if (snap === prevBoardSnapshot) return 'the previous board';
      const i = boardHistory.indexOf(snap);
      if (i !== -1) return `the board after move ${i + 1}`;
    }
  } catch (e) {}
  return null;
}

function showKoMessage(q, r, s) {
  if (koMessageTimer) clearTimeout(koMessageTimer);
  const el = document.getElementById('turn-info');
  // v150: name the position it would return to, when we can work it out
  const where = (q === undefined) ? null : koReturnPointLabel(q, r, s, current);
  const body = where ? `Ko: returns to ${where}` : 'Ko: that move is not allowed';
  el.innerHTML = body + ' <button onclick="showKoHelp()" style="background:none;border:2px solid #e30909;border-radius:50%;width:24px;height:24px;font-size:0.8rem;font-weight:bold;color:#e30909;cursor:pointer;vertical-align:middle;margin-left:4px;">?</button>';
  el.style.color = '#e30909';
  koMessageTimer = setTimeout(() => {
    const icon = current === 'black' ? '●' : '○';
    showTurn(`${icon} ${colorLabel(current)}'s turn`);
    el.style.color = '';
    koMessageTimer = null;
  }, 3000);
}

function showKoHelp() {
  if (koMessageTimer) { clearTimeout(koMessageTimer); koMessageTimer = null; }
  document.getElementById('ko-help-modal').style.display = 'flex';
}

function hideKoHelp() {
  document.getElementById('ko-help-modal').style.display = 'none';
  const el = document.getElementById('turn-info');
  const icon = current === 'black' ? '●' : '○';
  showTurn(`${icon} ${colorLabel(current)}'s turn`);
  el.style.color = '';
}

// 終了処理
function endGame() {
  // 診断ログ（endGame 呼び出し検出用）
  console.log(`[DIAG endGame] called: mv=${moveHistory.length}, stones=${Object.values(board).filter(v => v !== null).length}, cur=${current}`);
  let _dailyCelebrateKind = null; // v83: デイリー達成お祝いの種類 ('day'|'month'|null)
  let _dailyCelebrateMonth = null; // v83: 月コンプ時の月番号（トロフィー登場用）
  let _dailyCelebrateYear = null; // v169: 年間コンプ時の年（特別なお祝い用）
  // v131: 終局したら時計を止める
  if (typeof clockStop === 'function') clockStop();
  // v131: 「これで終了」は完全終局のときだけ出す（既定は表示）
  const _finishBtn = document.getElementById('finish-btn');
  if (_finishBtn) _finishBtn.style.display = '';
  // v101: remember this game's player names for kifu (before auto color swap)
  if (battleMode === 'two' && typeof tpMarkGameNames === 'function') tpMarkGameNames();
  // v101: hide 2-player result buttons by default (re-shown in the 2-player branch)
  const _tpResultBtn = document.getElementById('tp-records-result-btn');
  if (_tpResultBtn) _tpResultBtn.style.display = 'none';
  const _tpSwapNote = document.getElementById('tp-swap-note');
  if (_tpSwapNote) _tpSwapNote.style.display = 'none';
  // ゲーム終了時は「1手戻る」を完全に無効化（勝利2重カウント防止）
  undoUsed = true;
  undoSnapshot = null;
  // v156: 「師匠と修行」用のスタックも空にして「1手進む」も無効化
  jukuUndoStack = [];
  jukuRedoStack = [];
  if (typeof updateRedoButton === 'function') updateRedoButton();
  const undoBtnEnd = document.getElementById('undo-btn');
  if (undoBtnEnd) {
    undoBtnEnd.disabled = true;
    undoBtnEnd.textContent = 'Undo (used)';
  }
  let bCount = 0, wCount = 0;
  for (const [q,r,s] of ALL_CELLS) {
    // v79: CP セル [0,0,0] は盤面得点に含めない
    if (q === 0 && r === 0 && s === 0) continue;
    const c = board[K(q,r,s)];
    if (c === 'black') bCount++;
    else if (c === 'white') wCount++;
  }
  const bTotal = bCount + captured.black;
  const wTotal = wCount + captured.white;
  let msg;
  let soundType = 'draw';
  // 同点の場合は囲んで取った石の数で勝敗を決める
  let tiebreakWinner = null;
  if (bTotal === wTotal) {
    if (captured.black > captured.white) tiebreakWinner = 'black';
    else if (captured.white > captured.black) tiebreakWinner = 'white';
  }
  if (battleMode === 'two' && typeof tpRm !== 'undefined' && tpRm && tpRm.round === 1) {
    // v101: 2-player Reverse Match — Game 1 finished, show interim result
    tpRm.r1 = { bs: bTotal, ws: wTotal, bc: captured.black, wc: captured.white };
    tpRm.round = 2;
    document.getElementById('result-text').textContent =
      `🔄 Reverse Match — Game 1 finished\n` +
      `Game 1 (${tpRm.aName}⚫): ${bTotal} — ${wTotal}\n\n` +
      `Swap colors for Game 2!\nThe 2-game total decides the winner`;
    if (typeof tpSwapNames === 'function') tpSwapNames();
    const _paBtn = document.getElementById('play-again-btn');
    if (_paBtn) _paBtn.textContent = 'Game 2 ▶';
    // v131: the match is not over yet — hide "Finish"
    if (_finishBtn) _finishBtn.style.display = 'none';
    document.getElementById('back-to-daily-btn').style.display = 'none';
    document.getElementById('kifu-btn-row').style.display = 'none';
    document.getElementById('goto-kifu-btn').style.display = 'none';
    const _shareBtnTp = document.getElementById('share-result-btn');
    if (_shareBtnTp) _shareBtnTp.style.display = 'none';
    document.getElementById('result-modal').style.display = 'flex';
    if (typeof updateRestartBtnState === 'function') updateRestartBtnState();
    playSound('draw');
    return;
  }
  if (battleMode === 'two' && typeof tpRm !== 'undefined' && tpRm && tpRm.round === 2) {
    // v101: 2-player Reverse Match — Game 2 finished, decide by totals
    const aTotal = tpRm.r1.bs + wTotal;
    const bTotalSum = tpRm.r1.ws + bTotal;
    const aCap = tpRm.r1.bc + captured.white;
    const bCap = tpRm.r1.wc + captured.black;
    let _rmR;
    if (aTotal > bTotalSum) _rmR = 'a';
    else if (bTotalSum > aTotal) _rmR = 'b';
    else if (aCap > bCap) _rmR = 'a';
    else if (bCap > aCap) _rmR = 'b';
    else _rmR = 'd';
    msg = `🏆 Reverse Match Result\n` +
          `Game 1 (${tpRm.aName}⚫): ${tpRm.r1.bs} — ${tpRm.r1.ws}\n` +
          `Game 2 (${tpRm.aName}⚪): ${wTotal} — ${bTotal}\n` +
          `───────────────\n` +
          `Total: ${tpRm.aName} ${aTotal} — ${tpRm.bName} ${bTotalSum}\n\n`;
    if (aTotal === bTotalSum) {
      msg += `* Tied total → decided by captured stones (${tpRm.aName} ${aCap} — ${tpRm.bName} ${bCap})\n\n`;
    }
    if (_rmR === 'd') { msg += `Captured stones also equal — Draw`; soundType = 'draw'; }
    else { msg += `🎉 ${_rmR === 'a' ? tpRm.aName : tpRm.bName} wins!`; soundType = 'win'; }
    if (typeof recordTpRm === 'function') recordTpRm(tpRm.aName, tpRm.bName, aTotal, bTotalSum, _rmR);
    if (_tpResultBtn) _tpResultBtn.style.display = '';
    const _paBtn2 = document.getElementById('play-again-btn');
    if (_paBtn2) _paBtn2.textContent = 'Play Again';
    tpRm = null;
  } else if (battleMode === 'two') {
    // v101: include player names in the result message when entered
    const _bn = (typeof tpNameFor === 'function' && tpNameFor('black')) ? `Black (${tpNameFor('black')})` : 'Black';
    const _wn = (typeof tpNameFor === 'function' && tpNameFor('white')) ? `White (${tpNameFor('white')})` : 'White';
    let _tpResult;
    if (bTotal > wTotal) { sessionWins.black++; msg = `⚫${_bn} wins! (Black ${bTotal} vs White ${wTotal})`; soundType = 'win'; _tpResult = 'b'; }
    else if (wTotal > bTotal) { sessionWins.white++; msg = `⚪${_wn} wins! (Black ${bTotal} vs White ${wTotal})`; soundType = 'win'; _tpResult = 'w'; }
    else if (tiebreakWinner === 'black') { sessionWins.black++; msg = `⚫${_bn} wins! (Black ${bTotal} vs White ${wTotal})\n* Tiebreak by captured stones (Black ${captured.black} vs White ${captured.white})`; soundType = 'win'; _tpResult = 'b'; }
    else if (tiebreakWinner === 'white') { sessionWins.white++; msg = `⚪${_wn} wins! (Black ${bTotal} vs White ${wTotal})\n* Tiebreak by captured stones (Black ${captured.black} vs White ${captured.white})`; soundType = 'win'; _tpResult = 'w'; }
    else { sessionWins.draw++; msg = `Draw (Black ${bTotal} vs White ${wTotal})`; _tpResult = 'd'; }
    if (typeof recordTpMatch === 'function') recordTpMatch(bTotal, wTotal, _tpResult);
    const _tpNamed = (typeof tpNameFor === 'function') && tpNameFor('black') && tpNameFor('white');
    if (_tpNamed) {
      if (_tpResultBtn) _tpResultBtn.style.display = '';
      if (_tpSwapNote) _tpSwapNote.style.display = '';
      if (typeof tpAutoSwapAfterGame === 'function') tpAutoSwapAfterGame();
    }
  } else {
    // ============================================
    // Reverse Match 1局目終了時の中間処理（v41〜）
    // ============================================
    if (reverseMatch && reverseMatch.round === 1) {
      // v71: 1局目終了時に局単位で盤面制覇判定（humanColor 入れ替え前）
      const perfectResult1 = (typeof checkPerfectBonus === 'function')
        ? checkPerfectBonus(bTotal, wTotal, bCount, wCount)
        : null;
      // 1局目の結果を保存
      const humanPointsR1 = humanColor === 'black' ? bTotal : wTotal;
      const cpuPointsR1 = humanColor === 'black' ? wTotal : bTotal;
      reverseMatch.round1Result = {
        bTotal, wTotal,
        humanColor,
        humanPoints: humanPointsR1,
        cpuPoints: cpuPointsR1,
        capturedBlack: captured.black,
        capturedWhite: captured.white
      };
      // 色を入れ替えて 2局目へ
      humanColor = opp(humanColor);
      cpuColor = opp(cpuColor);
      reverseMatch.round = 2;
      // v148: persist the swapped colour so the order survives a restart
      syncColorSelectionToSettings();
      // イベント台帳への通知（RM 1局目→2局目 色交換）
      try { window.__RSG_EVENT__ && window.__RSG_EVENT__('PRO_010'); } catch(e) {}
      // 中間結果メッセージ
      const r1 = reverseMatch.round1Result;
      msg = `🏆 Reverse Match — Round 1 ended\n` +
            `You (${r1.humanColor === 'black' ? '⚫Black' : '⚪White'}): ${r1.humanPoints}\n` +
            `CPU (${r1.humanColor === 'black' ? '⚪White' : '⚫Black'}): ${r1.cpuPoints}\n\n` +
            `Now swapping colors for Round 2\n` +
            `You: ${humanColor === 'black' ? '⚫Black (1st)' : '⚪White (2nd)'}\n` +
            `CPU: ${cpuColor === 'black' ? '⚫Black (1st)' : '⚪White (2nd)'}`;
      // v71: 盤面制覇なら専用音＋演出（通常の中間音はスキップ）
      if (perfectResult1) {
        triggerPerfectBonus(perfectResult1);
      } else {
        soundType = 'draw'; // 中間なので中性的な音
        playSound(soundType);
      }
      document.getElementById('result-text').textContent = msg;
      const playAgainBtn1 = document.getElementById('play-again-btn');
      playAgainBtn1.textContent = 'Round 2 ▶';
      // v131: RM 1局目の中間結果では「これで終了」を出さない
      if (_finishBtn) _finishBtn.style.display = 'none';
      // デイリーボタン・シェアボタン非表示（1局目は中間結果のため）
      document.getElementById('back-to-daily-btn').style.display = 'none';
      // v154: allow saving the round-1 record here too. humanColor has
      //   already flipped for round 2; saveGameRecord picks the round-1
      //   colour out of round1Result.
      document.getElementById('kifu-btn-row').style.display = '';
      const _saveBtnR1 = document.getElementById('save-game-btn');
      if (_saveBtnR1) {
        _saveBtnR1.textContent = '⭐ Save Game 1 Record';
        _saveBtnR1.disabled = false;
      }
      document.getElementById('goto-kifu-btn').style.display = 'none';
      const shareBtnR1 = document.getElementById('share-result-btn');
      if (shareBtnR1) shareBtnR1.style.display = 'none';
      document.getElementById('result-modal').style.display = 'flex';
      // v77: RM 進行中なので「ゲーム設定に戻る」を無効化（戻れば負け確定の罠を防ぐ）
      updateRestartBtnState();
      return; // 戦績・昇格試験の記録はまだしない
    }

    // ============================================
    // Reverse Match 2局目終了時の合計判定（v41〜）
    // ============================================
    let smFinalMsg = null;
    if (reverseMatch && reverseMatch.round === 2) {
      const r1 = reverseMatch.round1Result;
      const humanPointsR2 = humanColor === 'black' ? bTotal : wTotal;
      const cpuPointsR2 = humanColor === 'black' ? wTotal : bTotal;
      const humanTotal = r1.humanPoints + humanPointsR2;
      const cpuTotal = r1.cpuPoints + cpuPointsR2;
      const humanName = getPlayerName();
      let smWinner; // 'human' | 'cpu' | 'draw'
      // v85: 合計同点時のタイブレーク表示用（1局目+2局目の囲み合計）
      let smCapTiebreak = false, smHumanCapTotal = 0, smCpuCapTotal = 0;
      if (humanTotal > cpuTotal) { smWinner = 'human'; soundType = 'win'; sessionWins.black++; }
      else if (cpuTotal > humanTotal) { smWinner = 'cpu'; soundType = 'lose'; sessionWins.white++; }
      else {
        // v85: 合計同点 → 1局目+2局目の「囲んで取った石」の合計（あなた vs CPU）で判定。
        // 旧実装は2局目の囲みのみ＆2局目盤面が同点のときしか働かず、ほぼ引き分けになっていた。
        const humanCapR1 = r1.humanColor === 'black' ? r1.capturedBlack : r1.capturedWhite;
        const cpuCapR1   = r1.humanColor === 'black' ? r1.capturedWhite : r1.capturedBlack;
        const humanCapR2 = humanColor === 'black' ? captured.black : captured.white;
        const cpuCapR2   = humanColor === 'black' ? captured.white : captured.black;
        smHumanCapTotal = humanCapR1 + humanCapR2;
        smCpuCapTotal   = cpuCapR1 + cpuCapR2;
        smCapTiebreak = true;
        if (smHumanCapTotal > smCpuCapTotal)      { smWinner = 'human'; soundType = 'win';  sessionWins.black++; }
        else if (smCpuCapTotal > smHumanCapTotal) { smWinner = 'cpu';   soundType = 'lose'; sessionWins.white++; }
        else                                      { smWinner = 'draw';  soundType = 'draw'; sessionWins.draw++; }
      }
      smFinalMsg = `🏆 Reverse Match Result\n` +
                   `Round 1 (You ${r1.humanColor === 'black' ? '⚫' : '⚪'}): ${r1.humanPoints} — ${r1.cpuPoints}\n` +
                   `Round 2 (You ${humanColor === 'black' ? '⚫' : '⚪'}): ${humanPointsR2} — ${cpuPointsR2}\n` +
                   `───────────────\n` +
                   `Total: You ${humanTotal} — CPU ${cpuTotal}\n\n`;
      if (smCapTiebreak) {
        smFinalMsg += `※ Tie on total → decided by total captured stones (You ${smHumanCapTotal} — CPU ${smCpuCapTotal})\n\n`;
      }
      if (smWinner === 'human') smFinalMsg += `🎉 ${winsText(humanName)}`;
      else if (smWinner === 'cpu') smFinalMsg += `😢 CPU wins`;
      else smFinalMsg += `Draw`;
      msg = smFinalMsg;
      // SM状態クリア（戦績処理より先にクリアしても影響なし）
      reverseMatch = null;
      // Reverse Match 正常終了なので離脱検知フラグを削除（v44〜）
      clearReverseMatchPending();
    } else {
      // ============================================
      // 通常対戦（非 Reverse Match）の既存処理
      // ============================================
      const blackLabel = humanColor === 'black' ? getPlayerName() : 'CPU';
      const whiteLabel = humanColor === 'white' ? getPlayerName() : 'CPU';
      if (bTotal > wTotal) {
        sessionWins.black++;
        msg = `${winsText(blackLabel)} (Black ${bTotal} vs White ${wTotal})`;
        soundType = humanColor === 'black' ? 'win' : 'lose';
      } else if (wTotal > bTotal) {
        sessionWins.white++;
        msg = `${winsText(whiteLabel)} (Black ${bTotal} vs White ${wTotal})`;
        soundType = humanColor === 'white' ? 'win' : 'lose';
      } else if (tiebreakWinner) {
        const winnerLabel = tiebreakWinner === 'black' ? blackLabel : whiteLabel;
        if (tiebreakWinner === 'black') sessionWins.black++; else sessionWins.white++;
        msg = `${winsText(winnerLabel)} (Black ${bTotal} vs White ${wTotal})\n* Tiebreak by captured stones (Black ${captured.black} vs White ${captured.white})`;
        soundType = humanColor === tiebreakWinner ? 'win' : 'lose';
      } else { sessionWins.draw++; msg = `Draw (Black ${bTotal} vs White ${wTotal})`; }
    }
    // 戦績を保存
    // v156: 修行コース (cpuLevel = 11/13/14/21) は戦績/昇格対象外（既知の課題、後で専用 key で記録予定）
    const isTrainingMatch = cpuLevel >= 11;
    // v156: 修行コースは「実戦」モードのみ専用 key で記録
    //   「師匠と修行」モードは記録対象外（純粋な学びの場）
    const _isTrainingReal = isTrainingMatch
      && (typeof trainingMode !== 'undefined' && trainingMode === 'real');
    if (!tutorialMiniGame && _isTrainingReal) {
      // v156: ランクアップ前のランクを記録
      const _prevTrainingRanks = (typeof calculateTrainingRank === 'function')
        ? calculateTrainingRank() : null;
      const tRecord = loadTrainingRecord();
      const lvKey = String(cpuLevel);
      if (tRecord[lvKey]) {
        if (soundType === 'win') tRecord[lvKey].win++;
        else if (soundType === 'lose') tRecord[lvKey].lose++;
        else tRecord[lvKey].draw++;
        saveTrainingRecord(tRecord);
      }
      // v156: 修行コースの昇格試験（RM 7番勝負）中なら、その結果も記録する。
      //   合格するとランクが上がるので、下のランクアップ判定より先に置く。
      if (typeof trainingExam !== 'undefined' && trainingExam) {
        const tMatchNum = trainingExam.wins + trainingExam.losses + 1;
        const tRes = recordTrainingExamResult(soundType === 'win');
        if (tRes) {
          if (tRes.passed) {
            if (tRes.careerPass) {
              msg += `\n\n🎉 ${tRes.career.wins} cumulative wins!\nTraining Rank-Up Match Passed!`;
            } else {
              msg += `\n\n🎉 Training Rank-Up Match Passed!\nRM Best of 7: ${tRes.exam.wins}W ${tRes.exam.losses}L`;
            }
            // v145.6: 「🔓 Lv.7 解放」は下のランクアップ側で出すので、ここでは出さない
          } else {
            let tCareerMsg = '';
            if (tRes.def && tRes.def.careerWins > 0) {
              tCareerMsg = `\nCareer: ${tRes.career.wins}W (${tRes.def.careerWins - tRes.career.wins} more to rank up)`;
            }
            msg += `\n\n😢 Training Rank-Up Match Failed...\nRM Best of 7: ${tRes.exam.wins}W ${tRes.exam.losses}L${tCareerMsg}\nYou can try again!`;
          }
        } else {
          // まだ続く（ここに来る時は clearTrainingExam されていない）
          const tNext = trainingExam.wins + trainingExam.losses + 1;
          msg += `\n\n⚔ Training Rank-Up Match (RM Best of 7)\nGame ${tMatchNum} ended\n` +
                 `${trainingExam.wins}W ${trainingExam.losses}L (Next: Game ${tNext})`;
        }
      }
      // v156: ランクアップ判定（戦績更新後）と通知メッセージ追記
      if (_prevTrainingRanks && typeof calculateTrainingRank === 'function') {
        const newRanks = calculateTrainingRank();
        if (newRanks.sunRank > _prevTrainingRanks.sunRank
            && typeof TRAINING_SUN_RANKS !== 'undefined') {
          const r = TRAINING_SUN_RANKS[newRanks.sunRank - 1];
          msg += `\n\n🌟 Solar System Rank Up!\n${r.rank} ${r.name} reached!`;
          // v145.6: レベルが開くときは「解放」まで書く（「🔓 Lv.7 解放」）。
          //   修了（「修行終了 MAX へ」など）はそのまま出す。
          if (r.unlock) {
            const u = String(r.unlock).replace(/<br>/g, ' ');
            msg += `\n🔓 ${u}` + (/^Lv\.\d+$/.test(u) ? ' unlocked' : '');
          }
        }
        if (newRanks.galaxyRank > _prevTrainingRanks.galaxyRank
            && typeof TRAINING_GALAXY_RANKS !== 'undefined') {
          const r = TRAINING_GALAXY_RANKS[newRanks.galaxyRank - 1];
          msg += `\n\n🌟 Galaxy Rank Up!\n${r.rank} ${r.name} reached!`;
          // v145.6: レベルが開くときは「解放」まで書く（「🔓 Lv.7 解放」）。
          //   修了（「修行終了 MAX へ」など）はそのまま出す。
          if (r.unlock) {
            const u = String(r.unlock).replace(/<br>/g, ' ');
            msg += `\n🔓 ${u}` + (/^Lv\.\d+$/.test(u) ? ' unlocked' : '');
          }
        }
      }
      // v161: 実戦モードで勝ったら、その日のデイリーも埋める。
      //   「師匠と修行」は何度でも待ったできるので対象外
      //   （このブロックは _isTrainingReal の中なので自動的に除かれる）。
      //   戦績・当日成績は Lv.1〜7 の箱しか無く、修行レベル(11/13/14/21)を
      //   入れられないので触らない。カレンダーのマークだけ付ける。
      if (soundType === 'win') {
        // v163: カレンダーから「🪐 修行コースで挑戦」で入ってきたときは、
        //   選んだ過去の日付を埋める。そうでなければ今日。
        //   （v162 ではここを今日固定にしていたが、通路を作ったので戻した）
        const dateToMark = (isDailySetup && dailyChallengeDate) ? dailyChallengeDate : getTodayStr();
        const dailyCompletion = (typeof registerDailyCompletion === 'function')
          ? registerDailyCompletion(dateToMark)
          : (markDailyComplete(dateToMark), null);
        dailyChallengeDate = null;
        if (dailyCompletion) {
          const _mn = ['January','February','March','April','May','June','July','August','September','October','November','December'];
          if (dailyCompletion.monthCompleted) {
            msg += `\n\n🏆 ${_mn[dailyCompletion.month-1]} Complete!\nAll ${dailyCompletion.progress.total} days cleared — Trophy unlocked!`;
            _dailyCelebrateKind = 'month';
            _dailyCelebrateMonth = dailyCompletion.month;
            if (dailyCompletion.yearCompleted) { // v169: 12か月が全部そろった
              msg += `\n\n👑 ${dailyCompletion.year} Complete!\nAll 12 months cleared — Annual trophy unlocked!`;
              _dailyCelebrateYear = dailyCompletion.year;
            }
          } else {
            // v163: 過去の日を埋めたときは日付を添える
            const _dHead = (dateToMark === getTodayStr())
              ? 'Daily Challenge cleared!'
              : `${_mn[dailyCompletion.month-1]} ${Number(dateToMark.split('-')[2])} Daily cleared!`;
            msg += `\n\n📅 ${_dHead} (${_mn[dailyCompletion.month-1]} ${dailyCompletion.progress.completed}/${dailyCompletion.progress.total})`;
            _dailyCelebrateKind = 'day';
          }
        }
      }
    }
    if (!tutorialMiniGame && !isTrainingMatch) {
      const record = loadBattleRecord();
      const lvKey = String(cpuLevel);
      if (soundType === 'win') record[lvKey].win++;
      else if (soundType === 'lose') record[lvKey].lose++;
      else record[lvKey].draw++;
      saveBattleRecord(record);
      // 当日成績も保存
      const dailyRec = loadDailyRecord();
      if (soundType === 'win') dailyRec[lvKey].win++;
      else if (soundType === 'lose') dailyRec[lvKey].lose++;
      else dailyRec[lvKey].draw++;
      saveDailyRecord(dailyRec);
      updateTodayRecordDisplay();
      // デイリーチャレンジ記録（v83: 新規達成時はお祝い演出を仕込む）
      if (soundType === 'win') {
        // v162: 過去の日付を埋めるのは「カレンダーから始めた対局」だけ。
        //   dailyChallengeDate は勝ったときにしか消えないため、負けたあとも
        //   残り続け、次に勝った別の対局が古い日付を埋めてしまっていた。
        //   ゲーム設定画面が「📅 Daily - ○月○日」と出す条件
        //   （isDailySetup && dailyChallengeDate）と同じ判定にそろえる。
        const dateToMark = (isDailySetup && dailyChallengeDate) ? dailyChallengeDate : getTodayStr();
        const dailyCompletion = (typeof registerDailyCompletion === 'function')
          ? registerDailyCompletion(dateToMark)
          : (markDailyComplete(dateToMark), null);
        dailyChallengeDate = null;
        if (dailyCompletion) {
          const _mn = ['January','February','March','April','May','June','July','August','September','October','November','December'];
          if (dailyCompletion.monthCompleted) {
            msg += `\n\n🏆 ${_mn[dailyCompletion.month-1]} Complete!\nAll ${dailyCompletion.progress.total} days cleared — Trophy unlocked!`;
            _dailyCelebrateKind = 'month';
            _dailyCelebrateMonth = dailyCompletion.month;
            if (dailyCompletion.yearCompleted) { // v169: 12か月が全部そろった
              msg += `\n\n👑 ${dailyCompletion.year} Complete!\nAll 12 months cleared — Annual trophy unlocked!`;
              _dailyCelebrateYear = dailyCompletion.year;
            }
          } else {
            // v163: 過去の日を埋めたときは日付を添える
            const _dHead = (dateToMark === getTodayStr())
              ? 'Daily Challenge cleared!'
              : `${_mn[dailyCompletion.month-1]} ${Number(dateToMark.split('-')[2])} Daily cleared!`;
            msg += `\n\n📅 ${_dHead} (${_mn[dailyCompletion.month-1]} ${dailyCompletion.progress.completed}/${dailyCompletion.progress.total})`;
            _dailyCelebrateKind = 'day';
          }
        }
      }
      // _xmOn: 通常勝利でランク+1（昇格試験中は除く）
      // 次の昇格試験ランクの1つ手前まで進める（昇格試験は別途挑戦）
      if (_xmOn && _xmOvr !== null && soundType === 'win' && !promotionExam) {
        const examRanks = [3, 6, 9, 13, 18, 23, 24, 28, 29];
        const cap = examRanks.find(r => r > _xmOvr && !hasPassedPromotion(r));
        const maxRank = cap !== undefined ? cap - 1 : 29;
        if (_xmOvr < maxRank) {
          _xmOvr++;
        }
      }
      // 昇格試験の結果記録
      let promotionPassed = false;
      if (promotionExam && examGameActive) {
        const matchNum = promotionExam.wins + promotionExam.losses + 1;
        const promoResult = recordPromotionResult(soundType === 'win');
        if (promoResult) {
          if (promoResult.passed) {
            promotionPassed = true;
            // _xmOn: 昇格試験合格でランクを試験ランクへ
            if (_xmOn && _xmOvr !== null) {
              _xmOvr = promoResult.exam.targetRank;
              if (_xmOvr > 29) _xmOvr = 29;
            }
            if (promoResult.careerPass) {
              msg += `\n\n🎉 ${promoResult.career.wins} cumulative wins!\nRank-Up Match Passed!`;
            } else {
              const passLabel = getMatchLabel(promoResult.exam.winsNeeded, promoResult.exam.level);
              msg += `\n\n🎉 Rank-Up Match Passed!\n${passLabel}: ${promoResult.exam.wins}W ${promoResult.exam.losses}L`;
            }
          } else {
            const examDef = PROMOTION_EXAMS[promoResult.exam.targetRank];
            let careerMsg = '';
            if (examDef && examDef.careerWins > 0) {
              careerMsg = `\nCumulative: ${promoResult.career.wins}W (${examDef.careerWins - promoResult.career.wins} more to promote)`;
            }
            const failLabel = getMatchLabel(promoResult.exam.winsNeeded, promoResult.exam.level);
            msg += `\n\n😢 Rank-Up Match Failed...\n${failLabel}: ${promoResult.exam.wins}W ${promoResult.exam.losses}L${careerMsg}\nYou can try again!`;
          }
        } else {
          // 試験続行中 - 次の試合番号を表示
          const nextMatch = promotionExam.wins + promotionExam.losses + 1;
          const mLabel = getMatchLabel(promotionExam.winsNeeded, promotionExam.level);
          msg += `\n\n⚔ Rank-Up Match (${mLabel})\nGame ${matchNum} ended\n${promotionExam.wins}W ${promotionExam.losses}L (Next: Game ${nextMatch})`;
        }
      }
      // ランクアップチェック
      const newRank = calculateRank();
      dropOvertakenExam(); // v166: 飛び級で要らなくなった試験を片付ける
      if (newRank > prevRank || promotionPassed) {
        const rankToShow = Math.max(newRank, prevRank + 1);
        lastRankUpPrev = prevRank; // レベル解放判定のため更新前の値を保持
        setTimeout(() => {
          showRankUpModal(rankToShow);
        }, 1800);
        prevRank = newRank;
      }
    }
  }
  // v67/v68: パーフェクト/盤面制覇 判定（通常対戦のみ、CPU/2人対戦両対応）
  const perfectResult = (typeof checkPerfectBonus === 'function')
    ? checkPerfectBonus(bTotal, wTotal, bCount, wCount)
    : null;
  if (perfectResult) {
    triggerPerfectBonus(perfectResult);  // 専用音と演出（通常勝利音はスキップ）
  } else {
    playSound(soundType);
  }
  document.getElementById('result-text').textContent = msg;
  // 結果シェア用テキストを組み立て（CPU対戦のみ。チュートリアルは除外）
  if (battleMode === 'cpu' && !tutorialMiniGame) {
    const shareLv = cpuLevel >= 6 ? LEVEL_NAMES[cpuLevel - 1] : `Lv.${cpuLevel} ${LEVEL_NAMES[cpuLevel - 1]}`;
    lastResultShareText = `[ReverStarGo] vs ${shareLv}\n` +
      `${msg}\n\n` +
      `Can you conquer FINAL?\n` +
      `${location.origin}/`;
  } else {
    lastResultShareText = null;
  }
  const shareResultBtn = document.getElementById('share-result-btn');
  if (shareResultBtn) shareResultBtn.style.display = lastResultShareText ? '' : 'none';
  // もう一度ボタンのラベル（ランクアップマッチ中は「Next Game ▶」）
  const playAgainBtn = document.getElementById('play-again-btn');
  if (promotionExam) {
    playAgainBtn.textContent = 'Next Game ▶';
  } else if (shouldUseReverseMatch()) {
    // 次も Reverse Match になる場合（v41〜）
    playAgainBtn.textContent = 'Next Match ▶';
  } else {
    playAgainBtn.textContent = 'Play Again';
  }
  if (tutorialMiniGame) {
    document.getElementById('result-text').textContent =
      msg + '\n\nTutorial Complete!\nCongratulations!\nYou have mastered the basic rules of ReverStarGo.\nNow try the real game!';
    playAgainBtn.textContent = 'To the Real Game';
  }
  // デイリーチャレンジの場合は「デイリーへ戻る」ボタンを表示
  document.getElementById('back-to-daily-btn').style.display = isDailySetup ? '' : 'none';
  // v154: game records are open to everyone now, so always show this
  document.getElementById('kifu-btn-row').style.display = '';
  document.getElementById('save-game-btn').textContent = '⭐ Save Record';
  document.getElementById('save-game-btn').disabled = false;
  document.getElementById('goto-kifu-btn').style.display = 'none';
  document.getElementById('result-modal').style.display = 'flex';
  // v83: 月コンプ時は結果画面にトロフィー画像を「登場」させる（それ以外は隠す）
  const _resultTrophy = document.getElementById('result-trophy');
  if (_resultTrophy) {
    if (_dailyCelebrateKind === 'month' && _dailyCelebrateMonth) {
      _resultTrophy.src = `trophy/${_dailyCelebrateMonth}.jpg`;
      _resultTrophy.style.display = '';
      _resultTrophy.classList.remove('trophy-appear');
      void _resultTrophy.offsetWidth; // リフローでアニメ再生
      _resultTrophy.classList.add('trophy-appear');
    } else {
      _resultTrophy.style.display = 'none';
      _resultTrophy.classList.remove('trophy-appear');
    }
  }
  // v83: デイリー達成のお祝い演出（パーフェクト演出と重複しないときのみ）
  if (_dailyCelebrateKind && !perfectResult) {
    if (_dailyCelebrateKind === 'month') {
      try { playSound('fanfare'); } catch (e) {}
      if (typeof showFireworks === 'function') showFireworks(4000);
    } else {
      try { playSound('capture-praise'); } catch (e) {}
      if (typeof showConfetti === 'function') showConfetti(2500);
    }
  }
  // v169: 年間コンプのときは、月のお祝いに続けて特別な演出を流す
  if (_dailyCelebrateYear && typeof scheduleYearShow === 'function') {
    scheduleYearShow(_dailyCelebrateYear, perfectResult ? 5400 : 3800);
  }
  // v77: 試合終了で「ゲーム設定に戻る」を再有効化（通常終局は戻ってOK）
  updateRestartBtnState();
  if (!tutorialMiniGame) updateSessionScore();
}
