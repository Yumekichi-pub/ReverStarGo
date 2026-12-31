/* ============================================================
   daily.js — デイリーチャレンジ + カレンダー + トロフィー
   毎日プレイの記録、月間カレンダー表示、月別トロフィー、
   トロフィー一覧、デイリー解説ポップアップ。
   依存：localStorage、loadBattleRecord（records.js）、
          showPage（navigation.js）等。
   ============================================================ */

// ===== デイリーチャレンジ =====
const DAILY_KEY = 'reverstargo-daily';
const DAILY_START_YEAR = 2026;
const DAILY_START_MONTH = 1; // January
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth() + 1; // 1-12
let dailyChallengeDate = null; // デイリーチャレンジの対象日付

function loadDailyData() {
  try {
    const data = JSON.parse(localStorage.getItem(DAILY_KEY));
    if (data) return data;
  } catch(e) {}
  return {};
}

function saveDailyData(data) {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(data)); } catch(e) {}
}

function markDailyComplete(dateStr) {
  const data = loadDailyData();
  data[dateStr] = true;
  saveDailyData(data);
}

// v83: デイリー達成お祝い用の状態（メモリのみ・揮発性）
let justCompletedDailyDate = null;   // 直近に新規達成した日付（カレンダーのポップ演出用）
let justCompletedMonthKey = null;    // 直近に月コンプした 'YYYY-M'（トロフィー出現演出用）

// v83: 指定月の達成日数を返す { completed, total }
function getMonthProgress(year, month) {
  const data = loadDailyData();
  const daysInMonth = new Date(year, month, 0).getDate();
  let completed = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if (data[ds]) completed++;
  }
  return { completed, total: daysInMonth };
}

// v83: デイリー達成を記録し、お祝い用の情報を返す。
// すでに達成済みの日付なら null（＝お祝い不要）を返す。
function registerDailyCompletion(dateStr) {
  const data = loadDailyData();
  if (data[dateStr]) return null;          // 既に達成済み → お祝いしない
  data[dateStr] = true;
  saveDailyData(data);
  const [y, m] = dateStr.split('-').map(Number);
  justCompletedDailyDate = dateStr;
  justCompletedAt = Date.now(); // v171
  const progress = getMonthProgress(y, m);
  const monthCompleted = isMonthComplete(y, m);
  if (monthCompleted) justCompletedMonthKey = `${y}-${m}`;
  // v169: その1日で、12か月が全部そろったか
  const yearCompleted = monthCompleted && isYearComplete(y);
  return { dateStr, year: y, month: m, monthCompleted, yearCompleted, progress };
}

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/* ============================================================
   v171: アプリを開いたまま日付が変わっても、カレンダーが追いつくようにする
   それまでは「アプリを開いた時点の月」を覚えたままだったので、年が明けても
   12月が出続けた（右の矢印を押すか、開き直せば1月になった）。
   ============================================================ */
let calNow = `${calYear}-${calMonth}`; // 最後に確かめた「今月」
let calToday = getTodayStr();          // 最後に確かめた「今日」
let justCompletedAt = 0;               // 直近の達成を記録した時刻

/**
 * 月が変わっていたら、「今月」を見ていた人だけ新しい月へ進める。
 * 前の月を見ていた人（過去の日を埋めている途中など）は、そのまま。
 */
function followCalendarMonth() {
  const d = new Date();
  const now = `${d.getFullYear()}-${d.getMonth() + 1}`;
  if (now === calNow) return;
  const shown = `${calYear}-${calMonth}`;
  if (shown === calNow) {
    // 日付をまたいで勝ち、いま見ている月を埋めたばかりの人には、先にその日のお祝いと
    // トロフィーの登場を見てもらう（1時間以内）。次に開いたときに進む。
    if (justCompletedDailyDate && Date.now() - justCompletedAt < 60 * 60 * 1000) {
      const [y, m] = justCompletedDailyDate.split('-').map(Number);
      if (`${y}-${m}` === shown) return;
    }
    calYear = d.getFullYear();
    calMonth = d.getMonth() + 1;
  }
  calNow = now;
}

// 日付が変わっていたら、メインのタイルと、いま出ているカレンダーを描き直す。
// カレンダーが出ていないときは何もしない（開いたときに followCalendarMonth が進める）。
function checkNewDay() {
  const today = getTodayStr();
  if (today === calToday) return;
  calToday = today;
  updateDailyTileDate();
  if (document.getElementById('setup-daily').style.display === 'none') return;
  followCalendarMonth();
  renderCalendar();
  renderTrophies();
}
setInterval(checkNewDay, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkNewDay();
});

/**
 * デイリーチャレンジのカレンダー UI を描画する。
 * 当月の日付、完了済み日、未完了日、月跨ぎナビなどを表示。
 */
function renderCalendar() {
  const data = loadDailyData();
  const today = new Date();
  const todayStr = getTodayStr();

  // Clamp calendar range
  if (calYear < DAILY_START_YEAR || (calYear === DAILY_START_YEAR && calMonth < DAILY_START_MONTH)) {
    calYear = DAILY_START_YEAR;
    calMonth = DAILY_START_MONTH;
  }
  if (calYear > today.getFullYear() || (calYear === today.getFullYear() && calMonth > today.getMonth() + 1)) {
    calYear = today.getFullYear();
    calMonth = today.getMonth() + 1;
  }

  const _calMonthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  document.getElementById('cal-month-label').textContent = `${_calMonthNames[calMonth-1]} ${calYear}`;

  // Navigation buttons
  const prevBtn = document.getElementById('cal-prev');
  const nextBtn = document.getElementById('cal-next');
  prevBtn.disabled = (calYear === DAILY_START_YEAR && calMonth === DAILY_START_MONTH);
  nextBtn.disabled = (calYear === today.getFullYear() && calMonth === today.getMonth() + 1);

  // Build calendar
  const firstDay = new Date(calYear, calMonth - 1, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();

  const tbody = document.getElementById('calendar-body');
  tbody.innerHTML = '';

  let completedCount = 0;
  let day = 1;
  for (let row = 0; row < 6; row++) {
    if (day > daysInMonth) break;
    const tr = document.createElement('tr');
    for (let col = 0; col < 7; col++) {
      const td = document.createElement('td');
      if ((row === 0 && col < firstDay) || day > daysInMonth) {
        td.textContent = '';
      } else {
        const dateStr = `${calYear}-${String(calMonth).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        const span = document.createElement('span');
        span.className = 'cal-day';
        span.textContent = day;

        const dateObj = new Date(calYear, calMonth - 1, day);
        const isFuture = dateObj > today;
        const isToday = dateStr === todayStr;

        if (isToday) span.classList.add('today');

        if (data[dateStr]) {
          span.classList.add('completed');
          // v83: 直近に新規達成した日はポップ＆グロー演出
          if (dateStr === justCompletedDailyDate) span.classList.add('just-completed');
          completedCount++;
          // _xmOn: タップで未クリアに戻す
          if (_xmOn) {
            span.onclick = (() => {
              const ds = dateStr;
              return () => { _xmTgDly(ds, false); };
            })();
          }
        } else if (isFuture) {
          span.classList.add('future');
          // _xmOn: 未来の日付もタップでクリア済みにできる
          if (_xmOn) {
            span.onclick = (() => {
              const ds = dateStr;
              return () => { _xmTgDly(ds, true); };
            })();
          }
        } else {
          // Playable (past or today, not completed)
          span.classList.add('playable');
          span.onclick = (() => {
            const ds = dateStr;
            return () => {
              if (_xmOn) { _xmTgDly(ds, true); }
              else { startDailyChallenge(ds); }
            };
          })();
        }

        td.appendChild(span);
        day++;
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  // Stats
  document.getElementById('calendar-stats').textContent =
    `${_calMonthNames[calMonth-1]}: ${completedCount} / ${daysInMonth} cleared`;

  // v83: ポップ演出は一度きり（描画後にフラグを消費）
  justCompletedDailyDate = null;
}

function isMonthComplete(year, month) {
  const data = loadDailyData();
  const daysInMonth = new Date(year, month, 0).getDate();
  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  // Future months → not complete
  if (year > todayYear || (year === todayYear && month > todayMonth)) {
    return false;
  }
  // Check all days in the month
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    if (!data[dateStr]) return false;
  }
  return true;
}

// v169: 1月から12月まで、全部そろっているか
function isYearComplete(year) {
  for (let m = 1; m <= 12; m++) {
    if (!isMonthComplete(year, m)) return false;
  }
  return true;
}

/* ============================================================
   v152: tap a trophy to see it full size
   Only trophies you have earned respond; months not yet complete
   do nothing when tapped.
   ============================================================ */

// One line per month. Nothing about seasons or weather — just the
// fact that they kept at it.
const TROPHY_COMMENTS = [
  'Started the year without missing a single day.',
  'A short month, finished cleanly.',
  'Every day adds up — and it shows.',
  'Not one day skipped. Well done.',
  'Same again next month?',
  'Keeping it up is the hard part.',
  'Thank you for showing up every day.',
  'A whole month, seen through.',
  'Quietly, steadily. Impressive.',
  'Nicely done.',
  'One day at a time, and here it is.',
  'A fine way to close out the year.'
];
const TROPHY_YEAR_COMMENT = 'All twelve months. Genuinely impressive.';
const TROPHY_ZOOM_HINT = 'Tap to enlarge 🔍';

function openTrophyZoom(src, title, comment, year) {
  const modal = document.getElementById('trophy-zoom-modal');
  if (!modal) return;
  document.getElementById('trophy-zoom-img').src = src;
  document.getElementById('trophy-zoom-title').textContent = title;
  document.getElementById('trophy-zoom-comment').textContent = comment;
  // v169: 年間トロフィーのときだけ「もう一度見る」を出す
  const replay = document.getElementById('trophy-zoom-replay');
  replay.style.display = year ? '' : 'none';
  replay.onclick = () => { closeTrophyZoom(); playYearShow(year); };
  modal.style.display = 'flex';
}

function closeTrophyZoom() {
  const modal = document.getElementById('trophy-zoom-modal');
  if (modal) modal.style.display = 'none';
}

function makeTrophyZoomable(wrap, img, title, comment, year) {
  img.classList.add('trophy-zoomable');
  img.onclick = () => openTrophyZoom(img.src, title, comment, year);
  const hint = document.createElement('div');
  hint.className = 'trophy-zoom-hint';
  hint.textContent = TROPHY_ZOOM_HINT;
  wrap.appendChild(hint);
}

/**
 * 月別トロフィーアイコンを描画する。
 * 各月のデイリーチャレンジ全完了でブロンズ→シルバー→ゴールドが付与される仕組み。
 */
function renderTrophies() {
  const year = calYear;
  const month = calMonth;
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const container = document.getElementById('monthly-trophy-container');
  const complete = isMonthComplete(year, month);
  // v83: 直近に月コンプしたトロフィーは「出現（グレー→カラー）」演出を付ける
  const justRevealed = complete && justCompletedMonthKey === `${year}-${month}`;
  justCompletedMonthKey = null; // 一度きり
  container.className = 'custom-section' + (complete ? '' : ' locked') + (justRevealed ? ' just-revealed' : '');
  container.innerHTML = '';

  const img = document.createElement('img');
  img.src = `trophy/${month}.jpg`;
  img.alt = `${monthNames[month-1]} Trophy`;

  const label = document.createElement('div');
  label.className = 'trophy-label';
  label.textContent = complete ? `🏆 ${monthNames[month-1]} Complete!` : `${monthNames[month-1]} Trophy`;

  container.appendChild(img);
  container.appendChild(label);
  // v152: only an earned month opens full size
  if (complete) {
    makeTrophyZoomable(container, img,
      `🏆 ${monthNames[month-1]} Complete!`, TROPHY_COMMENTS[month-1]);
  }
}

/**
 * 取得済みトロフィーの一覧をモーダルに描画する。
 * 月ごとのトロフィー画像とラベルを表示。
 */
function renderTrophyList() {
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const container = document.getElementById('trophy-list-container');
  container.innerHTML = '';

  const today = new Date();
  const currentYear = today.getFullYear();
  const startYear = 2026;
  const endYear = Math.max(currentYear, startYear);

  // 新しい年から順に表示
  for (let year = endYear; year >= startYear; year--) {
    const section = document.createElement('div');
    section.className = 'trophy-year-section custom-section';

    let completedMonths = 0;

    const title = document.createElement('h2');
    section.appendChild(title);

    // 月間トロフィーグリッド
    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(4, 1fr)';
    grid.style.gap = '8px';
    grid.style.marginBottom = '12px';

    for (let m = 1; m <= 12; m++) {
      const complete = isMonthComplete(year, m);
      if (complete) completedMonths++;

      const div = document.createElement('div');
      div.className = 'trophy-item' + (complete ? '' : ' locked');

      const img = document.createElement('img');
      img.src = `trophy/${m}.jpg`;
      img.alt = `${monthNames[m-1]} Trophy`;

      const label = document.createElement('div');
      label.className = 'trophy-label';
      label.textContent = monthNames[m-1];

      div.appendChild(img);
      div.appendChild(label);
      if (complete) {
        makeTrophyZoomable(div, img,
          `🏆 ${monthNames[m-1]} Complete!`, TROPHY_COMMENTS[m-1]);
      }
      grid.appendChild(div);
    }

    title.textContent = `🏆 ${year} (${completedMonths}/12)`;
    section.appendChild(grid);

    // 年間トロフィー
    const yearDiv = document.createElement('div');
    const yearComplete = completedMonths === 12;
    yearDiv.className = 'trophy-item' + (yearComplete ? '' : ' locked');
    yearDiv.style.textAlign = 'center';

    const yearImg = document.createElement('img');
    yearImg.src = `trophy/${year}.jpg`;
    yearImg.alt = `${year} Year Trophy`;
    yearImg.style.width = '120px';
    yearImg.style.maxWidth = '120px';
    yearImg.style.border = '3px solid ' + (yearComplete ? '#c0a858' : '#d0c8b0');
    yearImg.style.borderRadius = '16px';
    yearImg.style.background = '#fff';
    yearImg.onerror = function() { this.style.display = 'none'; };

    const yearLabel = document.createElement('div');
    yearLabel.className = 'trophy-label';
    yearLabel.textContent = yearComplete ? `🏆 ${year} Complete!` : `${year}`;

    yearDiv.appendChild(yearImg);
    yearDiv.appendChild(yearLabel);
    if (yearComplete) {
      makeTrophyZoomable(yearDiv, yearImg,
        `🏆 ${year} Complete!`, TROPHY_YEAR_COMMENT, year);
    }
    section.appendChild(yearDiv);

    container.appendChild(section);
  }
}

function calendarPrev() {
  calMonth--;
  if (calMonth < 1) { calMonth = 12; calYear--; }
  renderCalendar();
  renderTrophies();
}

function calendarNext() {
  calMonth++;
  if (calMonth > 12) { calMonth = 1; calYear++; }
  renderCalendar();
  renderTrophies();
}

let isDailySetup = false;

function startDailyChallenge(dateStr) {
  dailyChallengeDate = dateStr;
  isDailySetup = true;
  showPage('game-setup');
}

// v163: デイリーの日付を持ったまま修行部屋へ移る。
//   それまでカレンダーで日を選んでも修行部屋へ行く通路が無く、いったん
//   メインへ戻ると日付だけが残って「古い日が埋まる」事故になっていた。
//   埋まるのは「実戦でランクアップ」だけなので、最初から実戦を開く。
function goTrainingFromDaily() {
  if (typeof trainingMode !== 'undefined') trainingMode = 'real';
  showPage('training');
}

// v163: 修行部屋を出るときはデイリーの日付も捨てる
function leaveTrainingRoom() {
  isDailySetup = false;
  dailyChallengeDate = null;
  showPage('main');
}

function showDailyHelp() {
  document.getElementById('daily-help-popup').style.display = 'flex';
}
function hideDailyHelp() {
  document.getElementById('daily-help-popup').style.display = 'none';
}
