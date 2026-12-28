/* ============================================================
   promotion_ui.js — 昇格試験 UI + 雑多なイベント登録
   昇格試験セクションの表示更新（progress, 状態表示）と、
   help/rules モーダル・undo ボタン等の addEventListener。
   依存：records.js（getAvailablePromotion 等）、
          undo.js（undoMove）、settings.js。
   ============================================================ */

// ===== 昇格試験 UI =====
function updatePromotionSection() {
  const section = document.getElementById('promotion-section');
  const promo = getAvailablePromotion();
  const exam = loadPromotionExam();

  if (!promo) {
    section.style.display = 'none';
    return;
  }

  section.style.display = '';
  const targetRank = RANKS[promo.targetRank];
  const matchLabel = getMatchLabel(promo.winsNeeded, promo.level);
  document.getElementById('promotion-title').innerHTML = `⚔ Rank-Up Match → ${rankIcon(promo.targetRank, 22)} ${targetRank.name}`;

  let descText = `Win ${matchLabel} to promote`;
  if (promo.careerWins > 0) {
    descText += `\nor ${promo.careerWins} cumulative wins`;
  }
  document.getElementById('promotion-desc').textContent = descText;

  const progressEl = document.getElementById('promotion-progress');
  const career = getPromotionCareer(promo.targetRank);
  let progressText = '';

  if (exam && exam.targetRank === promo.targetRank) {
    const remainingWins = promo.winsNeeded - exam.wins;
    progressText = `Current: ${exam.wins}W ${exam.losses}L (${remainingWins} more to promote)`;
  }
  // 通算成績は 10 勝超えてから表示（心理的ハードル配慮）
  if (career.wins > 10 && promo.careerWins > 0) {
    const remaining = promo.careerWins - career.wins;
    progressText += (progressText ? '\n' : '') + `Cumulative: ${career.wins}W ${career.losses}L (${remaining} more to promote)`;
    // イベント台帳への通知（通算 10 勝超表示切替）
    try { window.__RSG_EVENT__ && window.__RSG_EVENT__('PRO_012'); } catch(e) {}
  }

  if (progressText) {
    progressEl.style.display = '';
    progressEl.textContent = progressText;
  } else {
    progressEl.style.display = 'none';
  }

  // v149: If a paused exam is still on record, label the button as a resume so
  //   it is clear this continues the series (a plain "Start Game" is a casual
  //   game and is not counted towards the exam).
  const startBtn = section.querySelector('.promotion-start-btn');
  if (startBtn) {
    const inProgress = exam && exam.targetRank === promo.targetRank
                       && (exam.wins + exam.losses) > 0;
    startBtn.textContent = inProgress ? '⚔ Resume Challenge' : '⚔ Challenge';
  }
}

function getMatchLabel(winsNeeded, level) {
  let base;
  if (winsNeeded === 2) base = 'Best of 3';
  else if (winsNeeded === 3) base = 'Best of 5';
  else if (winsNeeded === 4) base = 'Best of 7';
  else if (winsNeeded === 6) base = 'Best of 11';
  else if (winsNeeded === 8) base = 'Best of 15';
  else if (winsNeeded === 11) base = 'Best of 21';
  else base = `Best of ${winsNeeded * 2 - 1}`;
  // Lv.5 以上の昇格試験は RM プレフィックスを付ける
  return (level !== undefined && level >= 5) ? 'RM ' + base : base;
}

function updatePromotionGameStatus() {
  const statusEl = document.getElementById('promotion-game-status');
  // v156: 修行コースの昇格試験中は、そちらの進み具合を出す
  if (typeof trainingExam !== 'undefined' && trainingExam) {
    const def = TRAINING_EXAMS[trainingExam.examKey];
    const ranks = (def && def.course === 'sun') ? TRAINING_SUN_RANKS : TRAINING_GALAXY_RANKS;
    const target = (def && ranks) ? ranks[def.rankIdx - 1] : null;
    const tMatchNum = trainingExam.wins + trainingExam.losses + 1;
    const tColor = humanColor === 'black' ? '●Black' : '○White';
    statusEl.style.display = '';
    statusEl.innerHTML =
      `⚔ Training Rank-Up Match ${target ? target.rank + ' ' + target.name : ''} (RM Best of 7)<br>` +
      `Game ${escHtml(tMatchNum)} ${tColor} (${escHtml(trainingExam.wins)}W ${escHtml(trainingExam.losses)}L)`;
    return;
  }
  if (!promotionExam || !examGameActive) {   // v149: 息抜きの対局では帯を出さない
    statusEl.style.display = 'none';
    return;
  }
  const targetRank = RANKS[promotionExam.targetRank];
  const matchNum = promotionExam.wins + promotionExam.losses + 1;
  const matchLabel = getMatchLabel(promotionExam.winsNeeded, promotionExam.level);
  statusEl.style.display = '';
  const colorMark = humanColor === 'black' ? '●Black' : '○White';
  statusEl.innerHTML = `⚔ Rank-Up Match ${rankIcon(promotionExam.targetRank, 18)}${targetRank.name} (${matchLabel})<br>Game ${escHtml(matchNum)} ${colorMark} (${escHtml(promotionExam.wins)}W ${escHtml(promotionExam.losses)}L)`;
}

document.getElementById('play-again-btn').addEventListener('click', () => {
  document.getElementById('result-modal').style.display = 'none';
  if (tutorialMiniGame) {
    tutorialMiniGame = false;
    // notation復元
    if (savedNotationMode !== null) { notationMode = savedNotationMode; savedNotationMode = null; }
    document.getElementById('play-again-btn').textContent = 'Play Again';
    document.getElementById('setup-main').style.display = 'flex';
    updateRankDisplay();
    updateLevelButtons();
  } else {
    // v131: online rematch — both players agree, colors swap
    if (typeof olHandlePlayAgain === 'function' && olHandlePlayAgain()) return;
    // Reverse Match 1局目終了後：そのまま 2局目へ進む（色反転は endGame で済）
    // v101: 2-player Reverse Match — proceed to Game 2
    if (typeof tpRm !== 'undefined' && tpRm && tpRm.round === 2 && tpRm.r1) {
      initGame();
      return;
    }
    // v101: "Play Again" in 2-player mode — prepare next match (new RM if selected)
    if (battleMode === 'two' && typeof tpPrepareMatch === 'function') tpPrepareMatch();
    if (reverseMatch && reverseMatch.round === 2) {
      initGame();
      return;
    }
    // ランクアップマッチ中は白黒を交互にする（v41〜）
    // Lv.5 以上は Reverse Match（セット内で色交代）で自動的にパターンが維持されるため、ここでは Lv.4 以下のみ実行
    if (promotionExam && examGameActive && !reverseMatch && promotionExam.level < 5) {
      humanColor = opp(humanColor);
      cpuColor = opp(humanColor);
      // 設定画面の選択状態も更新
      document.querySelectorAll('[data-color]').forEach(b => b.classList.remove('selected'));
      const colorBtn = document.querySelector(`[data-color="${humanColor}"]`);
      if (colorBtn) colorBtn.classList.add('selected');
    }
    // 新規 Reverse Match 判定（v41〜）
    if (!reverseMatch && shouldUseReverseMatch()) {
      reverseMatch = {
        round: 1,
        round1Result: null,
        initialHumanColor: humanColor
      };
      // 離脱検知用フラグと履歴スタック（v44〜）
      markReverseMatchPending();
      try { history.pushState({reverseMatchActive: true}, '', location.href); } catch(e) {}
      // イベント台帳への通知（RM セット間色継続／新規 RM 開始）
      try { window.__RSG_EVENT__ && window.__RSG_EVENT__('PRO_011'); } catch(e) {}
    }
    initGame();
  }
});

// v131: 「🏁 これで終了」— 対局をはっきり終わらせてメインへ戻る。
// オンライン対戦中は相手にも退室を通知してから離れる（放置で相手を待たせない）。
function finishSession() {
  const isOnline = (typeof olActive === 'function' && olActive());
  if (isOnline) {
    const oppName = (online && online.oppName) || 'your opponent';
    if (!confirm(`Finish the game and leave the room with ${oppName}?`)) return;
    if (typeof _olClearSession === 'function') _olClearSession();
    if (typeof olTeardown === 'function') olTeardown(true); // 相手へ退室を通知
    if (typeof _olStatus === 'function') _olStatus('');
    if (typeof olUpdateLobbyButtons === 'function') olUpdateLobbyButtons();
  }
  document.getElementById('result-modal').style.display = 'none';
  // 進行中の状態を片付ける（次に遊ぶときに前の対局が残らないように）
  if (typeof tpRm !== 'undefined') tpRm = null;
  if (typeof reverseMatch !== 'undefined') reverseMatch = null;
  if (typeof clearReverseMatchPending === 'function') clearReverseMatchPending();
  const paBtn = document.getElementById('play-again-btn');
  if (paBtn) { paBtn.textContent = 'Play Again'; paBtn.disabled = false; }
  if (typeof sessionWins !== 'undefined') sessionWins = { black: 0, white: 0, draw: 0 };
  const ss = document.getElementById('session-score');
  if (ss) ss.style.display = 'none';
  showPage('main');
}

// pass-ok のクリックは showCpuPass() 内で動的にハンドリング

document.getElementById('gp-black').addEventListener('click', async () => {
  document.getElementById('gp-modal').style.display = 'none';
  document.getElementById('controls').style.display = '';
  if (pendingMove) {
    let tutFlipCount = 0;
    if (isTutorial) {
      tutFlipCount = getFlippable(...pendingMove, 'black', 'black').length;
    }
    // v131: オンライン対戦なら選んだ色を相手に通知
    if (typeof olNotifyGpSelect === 'function') olNotifyGpSelect('black');
    await executeMove(...pendingMove, 'black'); pendingMove = null;
    if (isTutorial) onTutorialGPCallComplete('black', tutFlipCount);
  }
});

document.getElementById('gp-white').addEventListener('click', async () => {
  document.getElementById('gp-modal').style.display = 'none';
  document.getElementById('controls').style.display = '';
  if (pendingMove) {
    let tutFlipCount = 0;
    if (isTutorial) {
      tutFlipCount = getFlippable(...pendingMove, 'black', 'white').length;
    }
    // v131: オンライン対戦なら選んだ色を相手に通知
    if (typeof olNotifyGpSelect === 'function') olNotifyGpSelect('white');
    await executeMove(...pendingMove, 'white'); pendingMove = null;
    if (isTutorial) onTutorialGPCallComplete('white', tutFlipCount);
  }
});

document.getElementById('undo-btn').addEventListener('click', undoMove);

// ルール説明モーダル
document.getElementById('help-btn').addEventListener('click', () => {
  document.getElementById('rules-modal').style.display = 'flex';
});
document.getElementById('rules-close').addEventListener('click', () => {
  document.getElementById('rules-modal').style.display = 'none';
});
document.getElementById('rules-modal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('rules-modal')) {
    document.getElementById('rules-modal').style.display = 'none';
  }
});

// v156: 「1手進む」(redo) — 「師匠と修行」モードのみ機能
const _redoBtn = document.getElementById('redo-btn');
if (_redoBtn) _redoBtn.addEventListener('click', redoMove);
