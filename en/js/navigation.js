/* ============================================================
   navigation.js — ページ切替
   showPage(name) で各画面（main / game / settings / daily /
   account / rules / rank / kifu 等）を一括切替。
   依存：DOM、renderCalendar / renderTrophyList / renderKifuList
          / updateBattleRecordDisplay 等の描画関数。
   ============================================================ */

// ===== デイリータイルの日付表示 =====
// メインメニューのデイリータイルに今日の「月・日」をカレンダー風に表示する。
// showPage('main') のたびに呼ぶことで、日付が変わった後も表示が追従する。
// v171: 画面を開いたままのときは、daily.js の checkNewDay() が呼ぶ。
function updateDailyTileDate() {
  const monthEl = document.getElementById('daily-cal-month');
  const dayEl = document.getElementById('daily-cal-day');
  if (!monthEl || !dayEl) return;
  const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const now = new Date();
  monthEl.textContent = MONTHS[now.getMonth()];
  dayEl.textContent = now.getDate();
}

// v148: アプリとして起動しているか（TWA / インストール済み PWA）を判定する。
function isStandaloneApp() {
  try {
    if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (navigator.standalone) return true;
  } catch (e) {}
  return false;
}

// v148: Google Play への導線。すでにアプリで遊んでいる人には評価を、
// ブラウザで見ている人にはアプリ版の入手を案内する。
function updateStoreLink() {
  const el = document.getElementById('play-store-label');
  if (!el) return;
  el.textContent = isStandaloneApp() ? '★ Rate this app' : '▶ Google Play';
}

// ===== ページナビゲーション =====
/**
 * 画面（ページ）の切り替えを行う。各ページの表示/非表示を一括管理。
 * @param {string} page - 切り替え先ページ名（'main', 'game', 'settings', 'daily', 'account', 'rules', 'rank' など）
 */
function showPage(page) {
  // ランクアップマッチ中でも画面移動は自由（進捗は localStorage に保持される）
  // 対戦中の離脱のみ 1 敗扱い（REVERSE_MATCH_PENDING_KEY で管理）
  // v156: 盤面以外へ移るときは修行コースの背景を外す
  document.body.classList.remove('training-sun-bg', 'training-galaxy-bg', 'juku-mode');
  document.getElementById('setup-main').style.display = 'none';
  document.getElementById('setup-game').style.display = 'none';
  document.getElementById('setup-custom').style.display = 'none';
  document.getElementById('setup-account').style.display = 'none';
  document.getElementById('setup-daily').style.display = 'none';
  document.getElementById('setup-trophies').style.display = 'none';
  document.getElementById('setup-rules').style.display = 'none';
  document.getElementById('setup-kifu').style.display = 'none';
  // v156: 修行コース
  const trainingEl = document.getElementById('setup-training');
  if (trainingEl) trainingEl.style.display = 'none';
  if (page === 'main') {
    document.getElementById('setup-main').style.display = 'flex';
    updatePlayerNameDisplay();
    updateRankDisplay();
    updateDailyTileDate();
    // v164: 修行コースの鍵マークを反映
    if (typeof updateTrainingTileLock === 'function') updateTrainingTileLock();
  } else if (page === 'game-setup') {
    document.getElementById('setup-game').style.display = 'flex';
    updateLevelButtons();
    const titleEl = document.getElementById('game-setup-title');
    // v57.1〜: tutorial-btn は v38 で削除済み。getElementById は null を返すため
    // 「.style」アクセスで TypeError が発生していた。これが showPage 全体の
    // 処理中断を引き起こし、updatePromotionSection が呼ばれず ランクアップマッチ
    // セクションが非表示になっていた真犯人。null チェックを追加。
    const tutBtn = document.getElementById('tutorial-btn');
    const backBtn = document.getElementById('game-setup-back');
    const battleSection = document.getElementById('battle-mode-section');
    const promoSection = document.getElementById('promotion-section');
    // v163: 「🪐 修行コースで挑戦」はデイリーのときだけ出す
    const dailyTrainBtn = document.getElementById('daily-training-btn');
    // v164: 修行コースが開放されていなければ出さない
    const trainOk = (typeof isTrainingCourseUnlocked !== 'function') || isTrainingCourseUnlocked();
    if (dailyTrainBtn) dailyTrainBtn.style.display = (isDailySetup && dailyChallengeDate && trainOk) ? '' : 'none';
    if (isDailySetup && dailyChallengeDate) {
      const parts = dailyChallengeDate.split('-');
      const m = parseInt(parts[1]);
      const d = parseInt(parts[2]);
      titleEl.textContent = '📅 Daily - ' + m + '/' + d;
      if (tutBtn) tutBtn.style.display = 'none';
      battleSection.style.display = 'none';
      promoSection.style.display = 'none';
      backBtn.textContent = 'Return to Daily';
      // v162: 日付も一緒に消す（残ると次の勝利が古い日を埋める）
      backBtn.onclick = function() { isDailySetup = false; dailyChallengeDate = null; showPage('daily'); };
    } else {
      titleEl.textContent = '🎮 Game Setup';
      if (tutBtn) tutBtn.style.display = '';
      battleSection.style.display = '';
      backBtn.textContent = 'Return to Main';
      backBtn.onclick = function() { showPage('main'); };
      // 昇格試験の表示
      updatePromotionSection();
    }
  } else if (page === 'custom') {
    document.getElementById('setup-custom').style.display = 'flex';
  } else if (page === 'account') {
    document.getElementById('player-name-input').value = playerName;
    updateAccountRankDisplay();
    updateBattleRecordDisplay();
    document.getElementById('setup-account').style.display = 'flex';
  } else if (page === 'daily') {
    document.getElementById('setup-daily').style.display = 'flex';
    followCalendarMonth(); // v171: 開いたまま月が変わっていたら、新しい月へ
    renderCalendar();
    renderTrophies();
    // v169: 年間トロフィーのお祝いをまだ見ていなければ流す
    if (typeof playUnseenYearShow === 'function') playUnseenYearShow();
  } else if (page === 'trophies') {
    document.getElementById('setup-trophies').style.display = 'flex';
    renderTrophyList();
    if (typeof playUnseenYearShow === 'function') playUnseenYearShow(); // v169
  } else if (page === 'rules') {
    document.getElementById('setup-rules').style.display = 'flex';
  } else if (page === 'kifu') {
    document.getElementById('setup-kifu').style.display = 'flex';
    renderKifuList();
  } else if (page === 'training') {
    // v156: 修行コース「大宇宙の修行部屋」
    if (trainingEl) trainingEl.style.display = 'flex';
    // v163: デイリーの日付を持って入ってきたときだけ案内を出す
    const dBanner = document.getElementById('training-daily-banner');
    if (dBanner) {
      if (isDailySetup && dailyChallengeDate) {
        const _mnB = ['January','February','March','April','May','June','July','August','September','October','November','December'];
        const dp = dailyChallengeDate.split('-');
        dBanner.innerHTML = '📅 Working on the <b>' + _mnB[parseInt(dp[1]) - 1] + ' ' + parseInt(dp[2]) + '</b> Daily'
          + '<br><span style="font-size:0.85em;opacity:0.85;">Win in &quot;⚔️ Rank Up for Real&quot; to clear that day.</span>';
        dBanner.style.display = '';
      } else {
        dBanner.style.display = 'none';
      }
    }
    if (typeof applyTrainingUnlocks === 'function') applyTrainingUnlocks();
    // モードが決まっていれば詳細画面、未設定なら入口を出す
    if (typeof trainingMode !== 'undefined' && trainingMode) {
      if (typeof enterTrainingMode === 'function') enterTrainingMode(trainingMode);
    } else {
      const sel = document.getElementById('training-mode-select');
      const detail = document.getElementById('training-detail-area');
      if (sel) sel.style.display = '';
      if (detail) detail.style.display = 'none';
    }
  }
}
