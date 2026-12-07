import { database } from "./firebase-config.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// Navigasi ke Question Bank
const manageQuestionsBtn = document.getElementById('manageQuestionsBtn');
if (manageQuestionsBtn) {
  manageQuestionsBtn.addEventListener('click', () => {
    window.location.href = 'lecturer-question-bank.html';
  });
}

// Navigasi ke Create Game Session (jika ada)
const createSessionBtn = document.getElementById('createSessionBtn');
if (createSessionBtn) {
  createSessionBtn.addEventListener('click', () => {
    window.location.href = 'create-game-session.html';
  });
}

// Navigasi ke Analytics (jika ada)
const viewAnalyticsBtn = document.getElementById('viewAnalyticsBtn');
if (viewAnalyticsBtn) {
  viewAnalyticsBtn.addEventListener('click', () => {
    window.location.href = 'analytics.html';
  });
}

const openDetailedAnalyticsBtn = document.getElementById('openDetailedAnalyticsBtn');
if (openDetailedAnalyticsBtn) {
  openDetailedAnalyticsBtn.addEventListener('click', () => {
    window.location.href = 'analytics.html';
  });
}

const profileBtn = document.getElementById('profileBtn');
const lecturerAvatar = document.getElementById('lecturerAvatar');
const lecturerAvatarFallback = document.getElementById('lecturerAvatarFallback');
const lecturerNameDisplay = document.getElementById('lecturerNameDisplay');
const loggedInUser = JSON.parse(localStorage.getItem('loggedInUser') || 'null');

if (loggedInUser) {
  const lecturerName = loggedInUser.name || loggedInUser.username || loggedInUser.email || 'Lecturer';
  lecturerNameDisplay.textContent = lecturerName;
  lecturerAvatarFallback.textContent = lecturerName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  if (loggedInUser.profile_picture) {
    lecturerAvatar.src = loggedInUser.profile_picture;
    lecturerAvatar.hidden = false;
    lecturerAvatarFallback.hidden = true;
  }
}

if (profileBtn) {
  profileBtn.addEventListener('click', () => {
    window.location.href = 'lecturer-profile.html';
  });
}

const progressSummary = document.getElementById('progressSummary');
const progressStudentsBody = document.getElementById('progressStudentsBody');
const dashboardLayout = document.querySelector('.dashboard-layout');
const actionCards = dashboardLayout?.querySelector('.card-grid');
const progressOverview = document.getElementById('progressOverview');
let sessionsData = {};
let progressData = {};
let questionBankData = {};
let quickPulseValues = {};
let livePinsList = null;
let overviewElements = {};

overviewElements = initializeOverviewLayout();

if (loggedInUser && progressSummary && progressStudentsBody) {
  onValue(ref(database, 'GAME_SESSIONS'), (snapshot) => {
    sessionsData = snapshot.val() || {};
    renderProgressOverview();
    renderQuickPulse();
    renderLiveRoomPins();
  }, (error) => showProgressError(error));

  onValue(ref(database, 'PLAYER_PROGRESS'), (snapshot) => {
    progressData = snapshot.val() || {};
    renderProgressOverview();
    renderQuickPulse();
  }, (error) => showProgressError(error));

  onValue(ref(database, 'QUESTIONS'), (snapshot) => {
    questionBankData = snapshot.val() || {};
    renderQuickPulse();
  }, (error) => {
    console.error('Unable to load question bank summary:', error);
    if (overviewElements.questionBank) overviewElements.questionBank.textContent = '—';
  });
}

function initializeOverviewLayout() {
  if (!dashboardLayout || !actionCards || !progressOverview) return {};

  const style = document.createElement('style');
  style.textContent = `
    .dashboard-layout > .overview-quick-pulse { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 22px; }
    .overview-pulse-card { position: relative; min-width: 0; padding: 15px 16px; border: 1px solid var(--line); border-radius: 12px; background: linear-gradient(145deg, var(--surface-raised), var(--surface)); color: var(--text); box-shadow: var(--shadow); }
    .overview-pulse-label { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; color: #94a3b8; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
    .overview-pulse-value { color: #f8fafc; font-size: 25px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
    .overview-pulse-live-dot { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px rgba(52, 211, 153, .72); animation: overview-live-pulse 1.6s ease-in-out infinite; }
    .overview-bottom-grid { display: grid; grid-template-columns: minmax(0, 65fr) minmax(0, 35fr); align-items: start; gap: 18px; margin-top: 24px; }
    .overview-progress-column, .live-room-pins-card { min-width: 0; }
    .overview-progress-column #progressOverview { height: 100%; margin-top: 0; padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: linear-gradient(145deg, var(--surface-raised), var(--surface)); color: var(--text); }
    .overview-progress-column .progress-table-wrap { overflow-x: auto; overflow-y: auto; overscroll-behavior: contain; scrollbar-color: var(--muted) transparent; scrollbar-width: thin; }
    .overview-progress-column .progress-table thead th { position: sticky; top: 0; z-index: 2; background: var(--surface-raised); color: var(--muted); box-shadow: 0 1px 0 var(--line); }
    .overview-progress-column .progress-table tbody tr { height: auto; }
    .live-room-pins-card { padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: linear-gradient(145deg, var(--surface-raised), var(--surface)); color: var(--text); box-shadow: var(--shadow); }
    .live-room-pins-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
    .live-room-pins-header h3 { margin: 0; color: var(--text); font-size: 16px; }
    .live-room-pins-count { padding: 4px 8px; border: 1px solid rgba(52, 211, 153, .24); border-radius: 999px; background: rgba(6, 78, 59, .25); color: #6ee7b7; font-size: 10px; font-weight: 800; white-space: nowrap; }
    .live-room-pin-list { display: grid; gap: 10px; overflow-y: auto; overscroll-behavior: contain; scrollbar-color: var(--muted) transparent; scrollbar-width: thin; }
    .live-room-pin-list::-webkit-scrollbar, .overview-progress-column .progress-table-wrap::-webkit-scrollbar { width: 6px; height: 6px; }
    .live-room-pin-list::-webkit-scrollbar-thumb, .overview-progress-column .progress-table-wrap::-webkit-scrollbar-thumb { border-radius: 999px; background: var(--muted); }
    .live-room-pin-list::-webkit-scrollbar-track, .overview-progress-column .progress-table-wrap::-webkit-scrollbar-track { background: transparent; }
    .live-room-pin-item { min-width: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: linear-gradient(145deg, var(--surface-raised), var(--surface)); color: var(--text); cursor: pointer; transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; }
    .live-room-pin-item:hover { transform: translateY(-1px); border-color: var(--purple); box-shadow: var(--shadow); }
    .live-room-pin-item:focus-visible { outline: 2px solid var(--purple); outline-offset: 3px; }
    .live-room-pin-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
    .live-room-pin-code { color: var(--text); font-size: 17px; font-weight: 900; letter-spacing: .08em; font-variant-numeric: tabular-nums; }
    .live-room-theme { padding: 4px 8px; border: 1px solid transparent; border-radius: 999px; font-size: 9px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap; }
    .live-room-theme[data-theme="cyberpunk"] { border-color: rgba(0, 245, 212, .25); background: rgba(0, 245, 212, .1); color: #67e8f9; }
    .live-room-theme[data-theme="dungeon"] { border-color: rgba(245, 158, 11, .26); background: rgba(245, 158, 11, .1); color: #fcd34d; }
    .live-room-theme[data-theme="space"] { border-color: rgba(56, 189, 248, .26); background: rgba(56, 189, 248, .1); color: #7dd3fc; }
    .live-room-theme[data-theme="forest"] { border-color: rgba(16, 185, 129, .26); background: rgba(16, 185, 129, .1); color: #6ee7b7; }
    .live-room-pin-title { overflow: hidden; margin: 0 0 10px; color: var(--muted); font-size: 12px; line-height: 1.45; text-overflow: ellipsis; }
    .live-room-pin-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .live-room-pin-date { color: #64748b; font-size: 10px; }
    .live-room-copy-btn { position: relative; min-height: 30px; padding: 6px 9px; border: 1px solid rgba(56, 189, 248, .3); border-radius: 7px; background: rgba(14, 116, 144, .2); color: #bae6fd; font: inherit; font-size: 10px; font-weight: 800; cursor: pointer; transition: background .16s ease, border-color .16s ease; }
    .live-room-copy-btn:hover { border-color: rgba(56, 189, 248, .65); background: rgba(14, 116, 144, .36); }
    .live-room-copy-btn.is-copied::after { position: absolute; z-index: 2; right: 50%; bottom: calc(100% + 7px); padding: 4px 7px; border: 1px solid rgba(52, 211, 153, .34); border-radius: 5px; background: #064e3b; color: #d1fae5; content: "Copied!"; font-size: 10px; white-space: nowrap; transform: translateX(50%); }
    .live-room-empty { margin: 0; padding: 18px 10px; border: 1px dashed rgba(100, 116, 139, .42); border-radius: 9px; color: #94a3b8; font-size: 12px; line-height: 1.5; text-align: center; }
    html[data-maze-theme="light"] body .overview-progress-column .progress-table thead th { background: #f8fafc; color: #334155; }
    @keyframes overview-live-pulse { 50% { opacity: .48; transform: scale(.78); } }
    @media (max-width: 980px) { .overview-bottom-grid { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 760px) { .dashboard-layout > .overview-quick-pulse { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 420px) { .dashboard-layout > .overview-quick-pulse { gap: 8px; } .overview-pulse-card { padding: 12px; } .overview-pulse-value { font-size: 22px; } .overview-progress-column #progressOverview, .live-room-pins-card { padding: 14px; } }
    @media (prefers-reduced-motion: reduce) { .overview-pulse-live-dot { animation: none; } }
  `;
  document.head.appendChild(style);
  progressOverview.classList.add('surface-panel');

  const quickPulse = document.createElement('section');
  quickPulse.className = 'overview-quick-pulse';
  quickPulse.setAttribute('aria-label', 'Live overview metrics');
  const pulseDefinitions = [
    { key: 'activeSessions', label: 'Active Sessions', live: true },
    { key: 'activeStudents', label: 'Total Students' },
    { key: 'questionBank', label: 'Question Bank' },
    { key: 'needAttention', label: 'Need Attention' }
  ];
  const pulseValues = {};

  pulseDefinitions.forEach(({ key, label, live }) => {
    const card = document.createElement('article');
    card.className = 'overview-pulse-card surface-panel';
    const labelElement = document.createElement('div');
    labelElement.className = 'overview-pulse-label';
    if (live) {
      const liveDot = document.createElement('span');
      liveDot.className = 'overview-pulse-live-dot';
      liveDot.setAttribute('aria-hidden', 'true');
      labelElement.appendChild(liveDot);
    }
    labelElement.append(document.createTextNode(label));
    const value = document.createElement('div');
    value.className = 'overview-pulse-value';
    value.textContent = '—';
    card.append(labelElement, value);
    quickPulse.appendChild(card);
    pulseValues[key] = value;
  });

  dashboardLayout.insertBefore(quickPulse, actionCards);

  const bottomGrid = document.createElement('div');
  bottomGrid.className = 'overview-bottom-grid';
  bottomGrid.setAttribute('aria-label', 'Student progress and live rooms');
  const progressColumn = document.createElement('div');
  progressColumn.className = 'overview-progress-column';
  progressColumn.appendChild(progressOverview);

  const roomsCard = document.createElement('aside');
  roomsCard.className = 'live-room-pins-card surface-panel';
  roomsCard.setAttribute('aria-labelledby', 'liveRoomPinsTitle');
  const roomsHeader = document.createElement('div');
  roomsHeader.className = 'live-room-pins-header';
  const roomsTitle = document.createElement('h3');
  roomsTitle.id = 'liveRoomPinsTitle';
  roomsTitle.textContent = 'Live Room PINs';
  const roomsCount = document.createElement('span');
  roomsCount.className = 'live-room-pins-count';
  roomsCount.textContent = '0 LIVE';
  roomsHeader.append(roomsTitle, roomsCount);
  livePinsList = document.createElement('div');
  livePinsList.className = 'live-room-pin-list';
  roomsCard.append(roomsHeader, livePinsList);

  bottomGrid.append(progressColumn, roomsCard);
  dashboardLayout.appendChild(bottomGrid);
  window.addEventListener('resize', () => {
    updateProgressTableScrollLimit();
    updateLiveRoomPinsScrollLimit();
  }, { passive: true });
  requestAnimationFrame(() => {
    updateProgressTableScrollLimit();
    updateLiveRoomPinsScrollLimit();
  });
  overviewElements = { ...pulseValues, livePinsCount: roomsCount };
  return overviewElements;
}

function renderQuickPulse() {
  if (!overviewElements.activeSessions) return;

  const activeSessions = Object.values(sessionsData).filter((session) =>
    session
    && session.owner_id === loggedInUser?.user_id
    && !isSessionEnded(session.status)
  );
  const activeGameSessions = activeSessions.filter((session) => session.session_type !== 'whiteboard');
  const activeStudentIds = new Set();
  activeGameSessions.forEach((session) => {
    Object.entries(session.players || {}).forEach(([studentId, player]) => {
      if (player && studentId) activeStudentIds.add(studentId);
    });
  });

  overviewElements.activeSessions.textContent = String(activeSessions.length);
  overviewElements.activeStudents.textContent = String(activeStudentIds.size);
  overviewElements.questionBank.textContent = String(
    Object.values(questionBankData).reduce((total, questionSet) =>
      total + Object.keys(questionSet?.items || {}).length, 0)
  );
  overviewElements.needAttention.textContent = String(quickPulseValues.needAttention || 0);
}

function isSessionEnded(status) {
  return ['ENDED', 'COMPLETED', 'CLOSED'].includes(String(status || '').toUpperCase());
}

function renderLiveRoomPins() {
  if (!livePinsList) return;
  const roomsCount = overviewElements.livePinsCount;
  const sessions = Object.entries(sessionsData)
    .filter(([, session]) =>
      session
      && session.owner_id === loggedInUser?.user_id
      && session.session_type !== 'whiteboard'
      && !isSessionEnded(session.status)
    )
    .sort(([, first], [, second]) => parseTimestamp(second.created_at) - parseTimestamp(first.created_at))

  roomsCount.textContent = `${sessions.length} LIVE`;
  livePinsList.replaceChildren();

  if (!sessions.length) {
    const empty = document.createElement('p');
    empty.className = 'live-room-empty';
    empty.textContent = 'No active game rooms right now. New session PINs will appear here.';
    livePinsList.appendChild(empty);
    requestAnimationFrame(updateLiveRoomPinsScrollLimit);
    return;
  }

  sessions.forEach(([pin, session]) => {
    const card = document.createElement('article');
    card.className = 'live-room-pin-item surface-panel';
    card.tabIndex = 0;
    card.setAttribute('role', 'link');
    card.setAttribute('aria-label', `Open ${session.session_title || 'game session'}, PIN ${session.game_pin || pin}`);
    const openSession = () => {
      window.location.href = `lecturer-session-room.html?pin=${encodeURIComponent(session.game_pin || pin)}`;
    };
    card.addEventListener('click', (event) => {
      if (!event.target.closest('button')) openSession();
    });
    card.addEventListener('keydown', (event) => {
      if (event.target.closest('button')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openSession();
      }
    });
    const top = document.createElement('div');
    top.className = 'live-room-pin-top';
    const pinCode = document.createElement('strong');
    pinCode.className = 'live-room-pin-code';
    pinCode.textContent = session.game_pin || pin;
    const theme = normalizeSessionTheme(session.theme);
    const themeBadge = document.createElement('span');
    themeBadge.className = 'live-room-theme';
    themeBadge.dataset.theme = theme;
    themeBadge.textContent = theme;
    top.append(pinCode, themeBadge);

    const title = document.createElement('p');
    title.className = 'live-room-pin-title';
    title.textContent = session.session_title || session.topic || 'Game session';

    const actions = document.createElement('div');
    actions.className = 'live-room-pin-actions';
    const date = document.createElement('span');
    date.className = 'live-room-pin-date';
    date.textContent = formatDate(parseTimestamp(session.created_at));
    const copyButton = document.createElement('button');
    copyButton.className = 'live-room-copy-btn';
    copyButton.type = 'button';
    copyButton.textContent = 'Copy PIN';
    copyButton.setAttribute('aria-label', `Copy session PIN ${session.game_pin || pin}`);
    copyButton.addEventListener('click', (event) => {
      event.stopPropagation();
      copyRoomPin(String(session.game_pin || pin), copyButton);
    });
    actions.append(date, copyButton);

    card.append(top, title, actions);
    livePinsList.appendChild(card);
  });
  requestAnimationFrame(updateLiveRoomPinsScrollLimit);
}

function updateProgressTableScrollLimit() {
  const tableWrap = document.querySelector('.overview-progress-column .progress-table-wrap');
  const tableHeader = tableWrap?.querySelector('thead');
  if (!tableWrap || !tableHeader) return;

  const visibleRows = Array.from(progressStudentsBody.rows).slice(0, 5);
  const visibleRowsHeight = visibleRows.reduce((height, row) =>
    height + row.getBoundingClientRect().height, 0);
  tableWrap.style.maxHeight = `${Math.ceil(tableHeader.getBoundingClientRect().height + visibleRowsHeight + 2)}px`;
}

function updateLiveRoomPinsScrollLimit() {
  if (!livePinsList) return;

  const visibleCards = Array.from(livePinsList.children).slice(0, 3);
  const gap = Number.parseFloat(getComputedStyle(livePinsList).rowGap) || 0;
  const visibleCardsHeight = visibleCards.reduce((height, card) =>
    height + card.getBoundingClientRect().height, 0);
  livePinsList.style.maxHeight = `${Math.ceil(visibleCardsHeight + gap * Math.max(0, visibleCards.length - 1))}px`;
}

function normalizeSessionTheme(theme) {
  const normalized = String(theme || '').toLowerCase();
  const compatible = normalized === 'galaxy' ? 'space' : normalized;
  return ['cyberpunk', 'dungeon', 'space', 'forest'].includes(compatible) ? compatible : 'cyberpunk';
}

async function copyRoomPin(pin, button) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(pin);
    } else {
      const field = document.createElement('textarea');
      field.value = pin;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (!copied) throw new Error('Clipboard copy was not permitted.');
    }

    button.classList.add('is-copied');
    button.title = 'Copied!';
    window.setTimeout(() => {
      button.classList.remove('is-copied');
      button.removeAttribute('title');
    }, 1400);
  } catch (error) {
    console.error(`Unable to copy session PIN ${pin}:`, error);
    button.title = 'Unable to copy PIN';
  }
}

function renderProgressOverview() {
  const ownedSessions = getOwnedSessionsWithProgress();
  const students = new Map();

  ownedSessions.forEach(([pin, session]) => {
    Object.entries(session.players || {}).forEach(([studentId, player]) => {
      const playerData = player || {};
      const savedProgress = progressData[studentId]?.sessions?.[pin] || playerData.progress;
      const hasProgressData = Boolean(savedProgress);
      const progress = savedProgress || {};
      const student = students.get(studentId) || {
        id: studentId,
        name: playerData.name || progressData[studentId]?.name || studentId,
        attempts: 0,
        correct: 0,
        wrong: 0,
        completed: 0,
        totalQuestions: 0,
        trackedSessionCount: 0,
        sessionCount: 0,
        score: 0,
        lastActivity: 0,
        topics: {}
      };

      student.sessionCount++;
      const activityTimestamp = parseTimestamp(progress.last_updated || progress.started_at || playerData.last_seen_at || session.created_at);
      student.lastActivity = Math.max(student.lastActivity, activityTimestamp);
      if (hasProgressData) {
        student.trackedSessionCount++;
        student.attempts += Number(progress.total_attempts) || 0;
        student.correct += Number(progress.correct_attempts) || 0;
        student.wrong += Number(progress.wrong_attempts) || 0;
        student.completed += Number(progress.completed_questions) || 0;
        student.totalQuestions += Number(progress.total_questions) || (session.compiled_questions || []).length;
      }
      student.score += Number(session.players?.[studentId]?.score ?? progress.score) || 0;
      Object.values(progress.topics || {}).forEach((topicProgress) => {
        const topicName = topicProgress.topic || 'General';
        const topic = student.topics[topicName] || { attempts: 0, correct: 0, wrong: 0 };
        topic.attempts += Number(topicProgress.attempts) || 0;
        topic.correct += Number(topicProgress.correct) || 0;
        topic.wrong += Number(topicProgress.wrong) || 0;
        student.topics[topicName] = topic;
      });

      students.set(studentId, student);
    });
  });

  const rows = [...students.values()].map((student) => {
    const weakTopic = Object.entries(student.topics)
      .map(([topic, stats]) => ({ topic, ...stats, accuracy: stats.attempts ? stats.correct / stats.attempts : 0 }))
      .filter((topic) => topic.attempts >= 3 && topic.accuracy < 0.6)
      .sort((a, b) => a.accuracy - b.accuracy)[0];
    return { ...student, weakTopic };
  }).sort((a, b) => Number(Boolean(b.weakTopic)) - Number(Boolean(a.weakTopic)) || a.name.localeCompare(b.name));

  const studentsNeedingAttention = rows.filter((student) => student.weakTopic).length;
  quickPulseValues.needAttention = studentsNeedingAttention;
  progressSummary.textContent = `${rows.length} students · ${studentsNeedingAttention} need attention · ${ownedSessions.length} game sessions`;
  renderQuickPulse();
  progressStudentsBody.replaceChildren();

  if (!rows.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    cell.textContent = 'No student progress yet. Progress appears after students join and answer questions.';
    row.appendChild(cell);
    progressStudentsBody.appendChild(row);
    requestAnimationFrame(updateProgressTableScrollLimit);
    return;
  }

  rows.forEach((student) => {
    const row = document.createElement('tr');
    const studentCell = document.createElement('td');
    studentCell.textContent = student.name;
    const progressCell = document.createElement('td');
    progressCell.textContent = student.trackedSessionCount
      ? `${student.completed}/${student.totalQuestions} questions · ${student.attempts} attempts${student.trackedSessionCount < student.sessionCount ? ` · tracked in ${student.trackedSessionCount}/${student.sessionCount} sessions` : ''}`
      : 'Question-level details not tracked';
    const scoreCell = document.createElement('td');
    scoreCell.textContent = `${student.score} pts`;
    const activityCell = document.createElement('td');
    activityCell.textContent = formatDate(student.lastActivity);
    const recommendationCell = document.createElement('td');
    recommendationCell.className = student.weakTopic ? 'progress-attention' : 'progress-ok';
    recommendationCell.textContent = student.weakTopic
      ? `Review ${student.weakTopic.topic}: ${student.weakTopic.wrong}/${student.weakTopic.attempts} incorrect`
      : !student.trackedSessionCount ? 'No question-level data' : student.attempts >= 3 ? 'No topic flagged' : 'Insufficient data';
    row.append(studentCell, progressCell, scoreCell, activityCell, recommendationCell);
    progressStudentsBody.appendChild(row);
  });
  requestAnimationFrame(updateProgressTableScrollLimit);
}

function parseTimestamp(value) {
  if (typeof value === 'number') return value;
  const timestamp = Date.parse(value || '');
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function formatDate(timestamp) {
  return timestamp ? new Date(timestamp).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' }) : 'No date recorded';
}

function showProgressError(error) {
  console.error('Unable to load student progress:', error);
  progressSummary.textContent = 'Progress is unavailable right now.';
}

function getOwnedSessionsWithProgress() {
  const ownedSessions = new Map(Object.entries(sessionsData).filter(([, session]) =>
    session && session.owner_id === loggedInUser.user_id && session.session_type !== 'whiteboard'
  ));

  Object.entries(progressData).forEach(([studentId, studentProgress]) => {
    Object.entries(studentProgress.sessions || {}).forEach(([pin, progress]) => {
      if (progress.owner_id !== loggedInUser.user_id) return;
      if (!ownedSessions.has(pin)) {
        ownedSessions.set(pin, {
          owner_id: progress.owner_id,
          session_title: progress.session_title || `Game ${pin}`,
          session_type: 'game',
          compiled_questions: [],
          players: {}
        });
      }
      const session = ownedSessions.get(pin);
      session.players = session.players || {};
      if (!session.players[studentId]) {
        session.players[studentId] = {
          name: studentProgress.name || studentId,
          score: progress.score || 0,
          progress
        };
      }
    });
  });

  return [...ownedSessions.entries()];
}