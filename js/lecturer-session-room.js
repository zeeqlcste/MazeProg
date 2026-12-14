import { database } from "./firebase-config.js";
import { ref, onValue, update, get } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getBadgeById, BADGE_TIERS } from "./badge-system.js";

// Get PIN from URL Parameter (e.g. lecturer-session-room.html?pin=123456)
const urlParams = new URLSearchParams(window.location.search);
const currentPin = urlParams.get('pin');

if (!currentPin) {
  alert("No Game PIN provided!");
  window.location.href = 'create-game-session.html';
}

function getLocalLecturerId() {
  try {
    const storedUser = localStorage.getItem('loggedInUser');
    const user = storedUser ? JSON.parse(storedUser) : null;
    return String(user?.user_id || '');
  } catch (error) {
    console.error('Unable to read the lecturer session:', error);
    return '';
  }
}

const currentLecturerId = getLocalLecturerId();

// DOM Elements
const lobbyPinDisplay = document.getElementById('lobbyPinDisplay');
const sessionTitleDisplay = document.getElementById('sessionTitleDisplay');
const themeBadge = document.getElementById('themeBadge');
const themeBanner = document.getElementById('themeBanner');
const playersList = document.getElementById('playersList');
const playerCount = document.getElementById('playerCount');
const sessionQuestionsContainer = document.getElementById('sessionQuestionsContainer');
const startGameBtn = document.getElementById('startGameBtn');

// Modal Elements
const addSetModal = document.getElementById('addSetModal');
const openAddQuestionModalBtn = document.getElementById('openAddQuestionModalBtn');
const closeAddSetModalBtn = document.getElementById('closeAddSetModalBtn');
const bankSetsContainer = document.getElementById('bankSetsContainer');
const confirmAddSetsBtn = document.getElementById('confirmAddSetsBtn');

let currentSessionData = {};
let cachedQuestionBank = {};
let activeQuestionList = []; // Merged questions list
let draggedIndex = null; // Menyimpan indeks item yang sedang di-drag
let isCustomized = false; // Elak overwrite jika lecturer dah delete/reorder soalan
let gameStarted = false; // Kenapa game dah mula (status IN_GAME / IN_PROGRESS)
let currentPlayers = null; // Salinan data pemain terkini supaya leaderboard boleh render sekali tukar view
let hasLoadedPlayersSnapshot = false;
const previousPlayerRanks = new Map();
let finalPodiumSignature = '';

// DOM Elements - Leaderboard
const leaderboardPanel = document.getElementById('leaderboardPanel');
const leaderboardBody = document.getElementById('leaderboardBody');
const leaderboardSummary = document.getElementById('leaderboardSummary');
const podiumPanel = document.getElementById('podiumPanel');
const lobbyGrid = document.getElementById('lobbyGrid');
const bannerHint = document.getElementById('bannerHint');
const showProjectorQrBtn = document.getElementById('showProjectorQrBtn');
const projectorQrModal = document.getElementById('projectorQrModal');
const projectorQrCode = document.getElementById('projectorQrCode');
const projectorSessionPin = document.getElementById('projectorSessionPin');
const closeProjectorQrBtn = document.getElementById('closeProjectorQrBtn');
const copyJoinLinkBtn = document.getElementById('copyJoinLinkBtn');
const copyJoinFeedback = document.getElementById('copyJoinFeedback');

if (lobbyPinDisplay) lobbyPinDisplay.textContent = currentPin;
if (projectorSessionPin) projectorSessionPin.textContent = currentPin || '------';
if (!currentPin) {
  if (showProjectorQrBtn) showProjectorQrBtn.disabled = true;
  if (copyJoinLinkBtn) copyJoinLinkBtn.disabled = true;
}

function getStudentJoinUrl() {
  const directoryPath = window.location.pathname.replace(/[^/]*$/, '');
  return `${window.location.origin}${directoryPath}index.html?pin=${encodeURIComponent(currentPin)}`;
}

function renderProjectorQrCode() {
  if (!projectorQrCode || !currentPin) return;
  projectorQrCode.replaceChildren();

  if (typeof window.QRCode !== 'function') {
    projectorQrCode.textContent = 'QR code could not be loaded. Check your internet connection.';
    console.error('Unable to render the session QR code: qrcodejs is unavailable.');
    return;
  }

  try {
    new window.QRCode(projectorQrCode, {
      text: getStudentJoinUrl(),
      width: 260,
      height: 260,
      colorDark: '#0f172a',
      colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.H
    });
  } catch (error) {
    console.error('Unable to render the session QR code:', error);
    projectorQrCode.textContent = 'QR code could not be displayed. Please use the Copy Join Link button.';
  }
}

function closeProjectorQrModal() {
  if (!projectorQrModal) return;
  projectorQrModal.hidden = true;
  showProjectorQrBtn?.focus();
}

if (showProjectorQrBtn && projectorQrModal) {
  showProjectorQrBtn.addEventListener('click', () => {
    if (!currentPin) return;
    renderProjectorQrCode();
    if (copyJoinFeedback) copyJoinFeedback.textContent = '';
    projectorQrModal.hidden = false;
    closeProjectorQrBtn?.focus();
  });
  closeProjectorQrBtn?.addEventListener('click', closeProjectorQrModal);
  projectorQrModal.addEventListener('click', (event) => {
    if (event.target === projectorQrModal) closeProjectorQrModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !projectorQrModal.hidden) closeProjectorQrModal();
  });
}

if (copyJoinLinkBtn) {
  copyJoinLinkBtn.addEventListener('click', async () => {
    const joinUrl = getStudentJoinUrl();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(joinUrl);
      } else {
        const field = document.createElement('textarea');
        field.value = joinUrl;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Clipboard copy was not permitted.');
      }
      if (copyJoinFeedback) copyJoinFeedback.textContent = 'Join link copied.';
    } catch (error) {
      console.error('Unable to copy the session join link:', error);
      if (copyJoinFeedback) copyJoinFeedback.textContent = 'Could not copy the link. Please copy it manually.';
    }
  });
}

// Theme Visual Styling Helper
const themeStyles = {
  cyberpunk: { bg: 'linear-gradient(135deg, #0f172a, #1e1b4b)', badge: '🌃 Cyberpunk', border: '#a855f7' },
  dungeon: { bg: 'linear-gradient(135deg, #1c1917, #292524)', badge: '🏰 Dungeon', border: '#f97316' },
  galaxy: { bg: 'linear-gradient(135deg, #030712, #0f172a)', badge: '🚀 Space Galaxy', border: '#38bdf8' },
  forest: { bg: 'linear-gradient(135deg, #064e3b, #022c22)', badge: '🌲 Mystic Forest', border: '#10b981' }
};

// 1. LISTEN TO SESSION DATA
const sessionRef = ref(database, `GAME_SESSIONS/${currentPin}`);
onValue(sessionRef, (snapshot) => {
  if (!snapshot.exists()) {
    alert("Session not found!");
    window.location.href = 'create-game-session.html';
    return;
  }

  currentSessionData = snapshot.val();
  if (sessionTitleDisplay) sessionTitleDisplay.textContent = currentSessionData.session_title;

  // Set Theme
  if (currentSessionData.theme) {
    document.body.setAttribute('data-theme', currentSessionData.theme);
  }

  const themeInfo = themeStyles[currentSessionData.theme] || themeStyles.cyberpunk;
  if (themeBadge) themeBadge.textContent = themeInfo.badge;
  if (themeBanner) {
    themeBanner.style.background = themeInfo.bg;
    themeBanner.style.borderColor = themeInfo.border;
  }

  // Tukar paparan lobby / leaderboard mengikut status sesi
  const sessionStatus = currentSessionData.status || 'WAITING';
  toggleGameView(isInGameStatus(sessionStatus));
  if (hasLoadedPlayersSnapshot && !gameStarted) renderLobbyPlayers(currentPlayers);

  // Jika DB sudah ada custom_questions (soalan yang diedit/delete/reorder), utamakan data tersebut
  if (currentSessionData.custom_questions && currentSessionData.custom_questions.length > 0) {
    activeQuestionList = currentSessionData.custom_questions;
    isCustomized = true;
    renderQuestionsList();
  } else {
    loadAndRenderQuestions();
  }
});

// ==========================================
// Leaderboard helpers
// ==========================================
function isInGameStatus(status) {
  return status === 'IN_GAME' || status === 'IN_PROGRESS' || status === 'ENDED';
}

function toggleGameView(inGame) {
  gameStarted = inGame;
  if (leaderboardPanel) leaderboardPanel.style.display = inGame ? '' : 'none';
  if (lobbyGrid) lobbyGrid.style.display = inGame ? 'none' : '';

  if (startGameBtn) {
    if (inGame) {
      startGameBtn.textContent = currentSessionData.status === 'ENDED' ? '✅ Session Complete' : '🟢 Game in Progress';
      startGameBtn.disabled = true;
    } else {
      startGameBtn.textContent = '🚀 START GAME NOW';
      startGameBtn.disabled = false;
    }
  }

  // Kunci pemindahan / padam soalan semasa game berjalan
  document.querySelectorAll('.del-btn').forEach((btn) => {
    btn.disabled = inGame;
    btn.style.opacity = inGame ? '0.5' : '1';
  });

  if (bannerHint) {
    bannerHint.textContent = inGame
      ? 'Game in progress - students are playing now'
      : 'Students are joining using the PIN above.';
  }

  // Paparkan leaderboard dengan data murid yang sudah diketahui apabila tukar ke view game
  if (inGame && leaderboardBody) {
    if (hasLoadedPlayersSnapshot) {
      renderLeaderboard(currentPlayers);
    } else {
      leaderboardBody.innerHTML = '<tr><td class="lb-empty" colspan="9">Loading live players...</td></tr>';
    }
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text === undefined || text === null ? '' : String(text);
  return div.innerHTML;
}

function playerStatus(p) {
  const player = safePlayerRecord(p);
  const progress = safePlayerRecord(player.progress);
  const status = progress.status || player.status;
  const lastUpdated = Number(progress.last_updated || player.last_updated || 0);
  const now = Date.now();
  const idleMs = now - lastUpdated;

  if (status === 'COMPLETED' || progress.is_completed) return 'finished';
  if (status === 'IN_PROGRESS' || status === 'IN_GAME') {
    if (idleMs > 60000) return 'idle';
    return 'playing';
  }
  return 'waiting';
}

function currentQuestionNum(p) {
  const progress = safePlayerRecord(safePlayerRecord(p).progress);
  const current = Number(progress.current_question_index || 0);
  const total = Number(progress.total_questions || activeQuestionList.length || 0);
  if (current > 0 && total > 0) return `${current} / ${total}`;
  if (current > 0) return `Q${current}`;
  return '-';
}

function safePlayerRecord(value) {
  return value && typeof value === 'object' ? value : {};
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function renderLeaderboard(players) {
  if (!leaderboardBody) return;
  const previousPositions = new Map(
    [...leaderboardBody.querySelectorAll('tr[data-player-id]')].map((row) => [
      row.dataset.playerId,
      row.getBoundingClientRect().top
    ])
  );
  leaderboardBody.innerHTML = '';

  const playerRecords = safePlayerRecord(players);
  const pKeys = Object.keys(playerRecords);

  // Summary strip
  let playing = 0, finished = 0, idle = 0, waiting = 0;
  let totalScore = 0;
  pKeys.forEach((key) => {
    const p = safePlayerRecord(playerRecords[key]);
    const st = playerStatus(p);
    if (st === 'playing') playing++;
    else if (st === 'finished') finished++;
    else if (st === 'idle') idle++;
    else waiting++;
    totalScore += finiteNumber(p.score);
  });

  if (leaderboardSummary) {
    const avg = pKeys.length ? Math.round(totalScore / pKeys.length) : 0;
    leaderboardSummary.innerHTML = `
      <span>👥 ${pKeys.length} students</span>
      <span>🟢 ${playing} playing</span>
      <span>⏸️ ${idle} idle</span>
      <span>✅ ${finished} finished</span>
      <span>⭐ Avg score: ${avg}</span>
    `;
  }

  if (pKeys.length === 0) {
    leaderboardBody.innerHTML = '<tr><td class="lb-empty" colspan="9">No students joined yet.</td></tr>';
    return;
  }

  const rows = pKeys.map((key) => {
    const p = safePlayerRecord(playerRecords[key]);
    const progress = safePlayerRecord(p.progress);
    const score = finiteNumber(p.score);
    const correct = finiteNumber(progress.correct_attempts);
    const totalAttempts = finiteNumber(progress.total_attempts);
    const accuracy = totalAttempts ? Math.round((correct / totalAttempts) * 100) : 0;
    const streak = finiteNumber(p.bestStreak ?? p.streak);
    const status = playerStatus(p);
    const profilePicture = [p.profile_picture, p.avatar]
      .find((value) => typeof value === 'string' && value.trim()) || '';
    const currentQuestion = currentQuestionNum(p);
    return {
      key,
      name: p.name ? String(p.name) : key,
      score,
      correct,
      totalAttempts,
      accuracy,
      streak,
      status,
      profilePicture,
      showcaseBadges: Array.isArray(p.showcase_badges)
        ? p.showcase_badges
        : Array.isArray(p.badges) ? p.badges : [],
      badgeProgress: safePlayerRecord(p.badge_progress ?? p.badgeProgress),
      qText: currentQuestion !== '-' ? currentQuestion : String(p.currentQuestion ?? '-'),
      questionIndex: finiteNumber(progress.current_question_index),
      totalQuestions: finiteNumber(progress.total_questions || activeQuestionList.length),
      time_taken: finiteNumber(progress.time_taken)
    };
  });

  // Sort: score tertinggi dulu, baru correct lebih banyak, baru masa lebih cepat
  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correct !== a.correct) return b.correct - a.correct;
    if (a.time_taken !== b.time_taken) return a.time_taken - b.time_taken;
    return a.name.localeCompare(b.name);
  });

  renderPodium(rows);
  const rankEmoji = ['🥇', '🥈', '🥉'];

  rows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    tr.dataset.playerId = row.key;
    const isTop = idx < 3;
    if (isTop) tr.classList.add('lb-row-top');
    const rank = idx + 1;
    const previousRank = previousPlayerRanks.get(row.key);
    const movement = previousRank === undefined
      ? { text: 'NEW', className: 'is-new' }
      : previousRank > rank
        ? { text: `▲ ${previousRank - rank} place${previousRank - rank === 1 ? '' : 's'}`, className: 'is-up' }
        : previousRank < rank
          ? { text: `▼ ${rank - previousRank} place${rank - previousRank === 1 ? '' : 's'}`, className: 'is-down' }
          : { text: '—', className: '' };
    previousPlayerRanks.set(row.key, rank);

    const statusClass =
      row.status === 'finished' ? 'lb-status-finished' :
      row.status === 'playing' ? 'lb-status-playing' :
      row.status === 'idle' ? 'lb-status-idle' : 'lb-status-waiting';

    const qProgress = row.qText;
    const questionPercent = row.totalQuestions
      ? Math.max(0, Math.min(100, Math.round((row.questionIndex / row.totalQuestions) * 100)))
      : 0;

    tr.innerHTML = `
      <td class="lb-rank">${isTop ? rankEmoji[idx] : idx + 1}</td>
      <td></td>
      <td><span class="lb-score">${row.score ?? 0}</span></td>
      <td>${escapeHtml(qProgress ?? '-')}</td>
      <td>
        <div class="lb-bar"><div style="width: ${questionPercent}%;"></div></div>
        <span class="lb-sub">${questionPercent}% complete</span>
      </td>
      <td>${row.accuracy ?? 0}%</td>
      <td>${row.streak ?? 0} <span class="lb-sub">🔥</span></td>
      <td class="lb-movement ${movement?.className || ''}">${movement?.text || '—'}</td>
      <td><span class="${statusClass}">${escapeHtml(row.status.charAt(0).toUpperCase() + row.status.slice(1))}</span></td>
    `;
    const nameCell = tr.children[1];
    const identity = document.createElement('span');
    identity.className = 'player-identity';
    const avatar = document.createElement('img');
    avatar.className = 'lb-avatar';
    avatar.alt = '';
    avatar.src = /^(https:|data:image\/)/i.test(row.profilePicture) ? row.profilePicture : 'assets/mazeprog-logo.png';
    const playerName = document.createElement('span');
    playerName.className = 'player-name';
    playerName.style.fontWeight = '600';
    playerName.textContent = row.name;
    identity.append(avatar, playerName);
    nameCell.appendChild(identity);
    appendEquippedBadges(nameCell, row.showcaseBadges, row.badgeProgress);
    leaderboardBody.appendChild(tr);
  });

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    leaderboardBody.querySelectorAll('tr[data-player-id]').forEach((row) => {
      const previousTop = previousPositions.get(row.dataset.playerId);
      if (previousTop === undefined || typeof row.animate !== 'function') return;
      const offset = previousTop - row.getBoundingClientRect().top;
      if (Math.abs(offset) < 2) return;
      row.classList.add('lb-row-moving');
      row.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: 'translateY(0)' }],
        { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' }
      ).onfinish = () => row.classList.remove('lb-row-moving');
    });
  }
}

// 2. LISTEN TO JOINED PLAYERS REAL-TIME
const playersRef = ref(database, `GAME_SESSIONS/${currentPin}/players`);
onValue(playersRef, (snapshot) => {
  const snapshotValue = snapshot.val();
  const players = snapshot.exists() && snapshotValue && typeof snapshotValue === 'object'
    ? snapshotValue
    : null;
  hasLoadedPlayersSnapshot = true;
  currentPlayers = players;
  const pKeys = players ? Object.keys(players) : [];

  if (playerCount) playerCount.textContent = `${pKeys.length} ${pKeys.length === 1 ? 'Player' : 'Players'}`;

  // Semasa game berjalan, paparkan leaderboard bukan senarai chip menunggu
  if (gameStarted) {
    renderLeaderboard(players);
    return;
  }

  renderLobbyPlayers(players);
});

function canManageSessionPlayers() {
  return Boolean(
    currentLecturerId
    && currentSessionData.owner_id
    && String(currentSessionData.owner_id) === currentLecturerId
  );
}

function renderLobbyPlayers(players) {
  if (!playersList) return;
  playersList.innerHTML = '';
  const playerRecords = safePlayerRecord(players);
  const playerKeys = Object.keys(playerRecords);
  if (playerKeys.length) {
    playerKeys.forEach((key) => {
      const p = safePlayerRecord(playerRecords[key]);
      const participantName = String(p.name || key);
      const pBadge = document.createElement('div');
      pBadge.className = 'session-player-chip';
      pBadge.style.cssText = "display:flex; align-items:center; gap:7px; flex-wrap:wrap; background: #0f172a; border: 1px solid #38bdf8; color: #fff; padding: 6px 12px; border-radius: 20px; font-size: 12px; font-weight: bold;";
      const avatar = document.createElement('img');
      avatar.className = 'session-chip-avatar';
      avatar.alt = '';
      const profilePicture = [p.profile_picture, p.avatar]
        .find((value) => typeof value === 'string' && value.trim()) || '';
      avatar.src = /^(https:|data:image\/)/i.test(profilePicture) ? profilePicture : 'assets/mazeprog-logo.png';
      const playerName = document.createElement('span');
      playerName.textContent = `🎮 ${participantName}`;
      pBadge.append(avatar, playerName);
      if (canManageSessionPlayers()) {
        const removeButton = document.createElement('button');
        removeButton.className = 'session-player-remove';
        removeButton.type = 'button';
        removeButton.title = `Remove ${participantName} from session`;
        removeButton.setAttribute('aria-label', `Remove ${participantName} from session`);
        removeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h12m0 0-5-5m5 5-5 5M20 5v14"/></svg>';
        removeButton.addEventListener('click', async (event) => {
          event.stopPropagation();
          if (!canManageSessionPlayers()) {
            alert('Only the lecturer who owns this session can remove participants.');
            return;
          }
          if (!window.confirm(`Remove ${participantName} from session?`)) return;

          removeButton.disabled = true;
          try {
            await removeSessionPlayer(key);
          } catch (error) {
            console.error(`Unable to remove ${participantName} from session ${currentPin}:`, error);
            alert(`Unable to remove ${participantName} from the session. Please try again.`);
            removeButton.disabled = false;
          }
        });
        pBadge.appendChild(removeButton);
      }
      appendEquippedBadges(pBadge, p.showcase_badges, p.badge_progress);
      playersList.appendChild(pBadge);
    });
  } else {
    playersList.innerHTML = '<p style="color: #64748b; font-size: 13px;">Waiting for students to join...</p>';
  }
}

async function removeSessionPlayer(playerId) {
  if (!canManageSessionPlayers()) {
    throw new Error('The active lecturer does not own this session.');
  }

  const misconceptionSnapshot = await get(ref(database, 'MISCONCEPTION_LOGS'));
  const misconceptionLogs = misconceptionSnapshot.val() || {};
  const updates = {
    [`GAME_SESSIONS/${currentPin}/players/${playerId}`]: null,
    [`GAME_SESSIONS/${currentPin}/removed_players/${playerId}`]: true,
    [`PLAYER_PROGRESS/${playerId}/sessions/${currentPin}`]: null
  };

  Object.entries(misconceptionLogs).forEach(([logId, log]) => {
    if (
      String(log?.session_pin) === String(currentPin)
      && String(log?.user_id) === String(playerId)
    ) {
      updates[`MISCONCEPTION_LOGS/${logId}`] = null;
    }
  });

  await update(ref(database), updates);
}

function appendEquippedBadges(container, badgeIds, badgeProgress) {
  if (!container || !Array.isArray(badgeIds) || !badgeIds.length) return;
  const badgeList = document.createElement('span');
  badgeList.className = 'equipped-badges';
  badgeIds.slice(0, 3).forEach((badgeId) => {
    const badge = getBadgeById(badgeId);
    if (!badge) return;
    const state = badgeProgress?.[badgeId] || {};
    const tier = BADGE_TIERS[Number(state.tier_index)];
    const tag = document.createElement('span');
    tag.className = `equipped-badge${tier ? ` tier-${tier.id}` : ''}`;
    tag.textContent = `${tier?.symbol || '🏅'} ${badge.name}`;
    badgeList.appendChild(tag);
  });
  if (badgeList.childElementCount) container.appendChild(badgeList);
}

function renderPodium(rows) {
  if (!podiumPanel) return;
  const allFinished = rows.length > 0 && rows.every((row) => row.status === 'finished');
  const isConcluded = currentSessionData.status === 'ENDED' || allFinished;
  podiumPanel.hidden = !isConcluded;
  if (!isConcluded) {
    finalPodiumSignature = '';
    podiumPanel.replaceChildren();
    return;
  }
  const signature = rows.slice(0, 3).map((row) => `${row.name}:${row.score}`).join('|');
  if (signature === finalPodiumSignature) return;
  finalPodiumSignature = signature;
  podiumPanel.replaceChildren();

  const heading = document.createElement('h3');
  heading.textContent = '🏆 Session podium';
  const cards = document.createElement('div');
  cards.className = 'podium-cards';
  [rows[1], rows[0], rows[2]].filter(Boolean).forEach((row) => {
    const place = rows.indexOf(row) + 1;
    const name = row.name ? String(row.name) : 'Student';
    const card = document.createElement('article');
    card.className = `podium-card place-${place}`;
    const avatar = document.createElement('img');
    avatar.className = 'podium-avatar';
    avatar.alt = `${name}'s avatar`;
    if (/^(https:|data:image\/)/i.test(row.profilePicture || '')) avatar.src = row.profilePicture;
    else {
      avatar.src = 'assets/mazeprog-logo.png';
      avatar.alt = 'MazeProg avatar';
    }
    const rank = document.createElement('strong');
    rank.textContent = ['🥇 1st Place', '🥈 2nd Place', '🥉 3rd Place'][place - 1] || `${place}th Place`;
    const playerName = document.createElement('span');
    playerName.textContent = name;
    const result = document.createElement('small');
    result.textContent = `${finiteNumber(row.score)} pts · ${finiteNumber(row.accuracy)}% accuracy`;
    const badges = document.createElement('div');
    badges.className = 'podium-badges';
    appendEquippedBadges(
      badges,
      Array.isArray(row.showcaseBadges) ? row.showcaseBadges : [],
      safePlayerRecord(row.badgeProgress)
    );
    card.append(avatar, rank, playerName, result, badges);
    cards.appendChild(card);
  });
  podiumPanel.append(heading, cards);
}

// 3. FETCH QUESTION BANK & BUILD MERGED QUESTIONS LIST
const bankRef = ref(database, 'QUESTIONS');
onValue(bankRef, (snapshot) => {
  if (snapshot.exists()) {
    cachedQuestionBank = snapshot.val();
    if (!isCustomized) {
      loadAndRenderQuestions();
    }
  }
});

function loadAndRenderQuestions() {
  if (!currentSessionData.question_set_ids || !cachedQuestionBank) return;

  // Jika soalan belum disunting secara manual, jana senarai daripada set IDs
  if (activeQuestionList.length === 0 && !isCustomized) {
    currentSessionData.question_set_ids.forEach((setId) => {
      const qSet = cachedQuestionBank[setId];
      if (qSet && qSet.items) {
        Object.keys(qSet.items).forEach((itemKey) => {
          activeQuestionList.push({
            setId: setId,
            itemKey: itemKey,
            data: qSet.items[itemKey]
          });
        });
      }
    });
  }

  renderQuestionsList();
}

// FUNGSI KHAS: KEMAS KINI DB BILA DELETE / REORDER / ADD SET
async function syncQuestionsToDB() {
  try {
    await update(ref(database, `GAME_SESSIONS/${currentPin}`), {
      custom_questions: activeQuestionList
    });
  } catch (err) {
    console.error("Ralat mengemaskini Database:", err);
  }
}

// 4. RENDER QUESTION LIST DENGAN FUNGSI DRAG & DROP
function renderQuestionsList() {
  if (!sessionQuestionsContainer) return;
  sessionQuestionsContainer.innerHTML = '';

  if (activeQuestionList.length === 0) {
    sessionQuestionsContainer.innerHTML = '<p style="color: #64748b; font-size: 13px;">No questions selected. Add some!</p>';
    return;
  }

  activeQuestionList.forEach((qObj, index) => {
    const item = qObj.data;
    const card = document.createElement('div');
    card.className = 'session-question-row';
    
    // Dayakan draggable pada elemen
    card.draggable = true;
    card.dataset.index = index;
    card.style.cssText = "background: #0f172a; padding: 12px; border-radius: 6px; border: 1px solid #334155; display: flex; justify-content: space-between; align-items: center; cursor: grab; user-select: none; transition: background 0.2s, border-color 0.2s; margin-bottom: 8px;";

    let titleText = item.question_text || item.instruction || `Code Snippet (Line ${item.bug_line})`;

    card.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
        <span style="color: #64748b; font-size: 16px; cursor: grab;">☰</span>
        <div>
          <span class="session-question-mechanism">${String(item.mechanism || item.type || 'mcq').replace(/_/g, ' ')}</span>
          <div style="font-size: 13px; color: #fff; margin-top: 4px; font-weight: 500;">
            <strong>Q${index + 1}:</strong> ${titleText}
          </div>
        </div>
      </div>

      <button class="del-btn" style="background: #ef4444; color: #fff; border: none; border-radius: 4px; padding: 4px 8px; cursor: pointer; font-size: 12px;">Delete</button>
    `;

    // --- EVENT LISTENERS DRAG & DROP ---
    card.addEventListener('dragstart', (e) => {
      if (gameStarted) return;
      draggedIndex = index;
      card.style.opacity = '0.5';
      card.style.border = '1px dashed #38bdf8';
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragend', () => {
      card.style.opacity = '1';
      card.style.border = '1px solid #334155';
      draggedIndex = null;
    });

    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      card.style.background = '#1e293b';
      card.style.borderColor = '#38bdf8';
    });

    card.addEventListener('dragleave', () => {
      card.style.background = '#0f172a';
      card.style.borderColor = '#334155';
    });

    card.addEventListener('drop', (e) => {
      if (gameStarted) return;
      e.preventDefault();
      card.style.background = '#0f172a';
      card.style.borderColor = '#334155';

      const targetIndex = parseInt(card.dataset.index);

      if (draggedIndex !== null && draggedIndex !== targetIndex) {
        // Alihkan item dalam array
        const draggedItem = activeQuestionList.splice(draggedIndex, 1)[0];
        activeQuestionList.splice(targetIndex, 0, draggedItem);

        // Render semula senarai & simpan ke DB
        isCustomized = true;
        renderQuestionsList();
        syncQuestionsToDB();
      }
    });

    // Delete Question
    card.querySelector('.del-btn').onclick = (e) => {
      e.stopPropagation();
      removeQuestion(index);
    };

    sessionQuestionsContainer.appendChild(card);
  });
}

function removeQuestion(index) {
  if (gameStarted) return;
  activeQuestionList.splice(index, 1);
  isCustomized = true;
  renderQuestionsList();
  syncQuestionsToDB();
}

// 5. ADD EXTRA QUESTION SETS MODAL
if (openAddQuestionModalBtn) {
  openAddQuestionModalBtn.onclick = () => {
    if (gameStarted) return;
    bankSetsContainer.innerHTML = '';
    Object.keys(cachedQuestionBank).forEach((setId) => {
      const set = cachedQuestionBank[setId];
      const div = document.createElement('div');
      div.style.cssText = "margin-bottom: 8px; display: flex; gap: 8px; align-items: center;";
      div.innerHTML = `
        <input type="checkbox" value="${setId}" class="add-set-cb" style="accent-color: #38bdf8;">
        <label style="font-size: 13px; color: #fff;">${set.title} (${Object.keys(set.items || {}).length} Qs)</label>
      `;
      bankSetsContainer.appendChild(div);
    });
    addSetModal.style.display = "flex";
  };
}

if (closeAddSetModalBtn) {
  closeAddSetModalBtn.onclick = () => addSetModal.style.display = "none";
}

if (confirmAddSetsBtn) {
  confirmAddSetsBtn.onclick = async () => {
    if (gameStarted) return;
    const checked = document.querySelectorAll('.add-set-cb:checked');
    const newSetIds = Array.from(checked).map(cb => cb.value);

    if (newSetIds.length > 0) {
      newSetIds.forEach((setId) => {
        const qSet = cachedQuestionBank[setId];
        if (qSet && qSet.items) {
          Object.keys(qSet.items).forEach((itemKey) => {
            activeQuestionList.push({
              setId: setId,
              itemKey: itemKey,
              data: qSet.items[itemKey]
            });
          });
        }
      });

      isCustomized = true;
      renderQuestionsList();
      await syncQuestionsToDB();
      
      if (addSetModal) addSetModal.style.display = "none";
    }
  };
}

// 6. START GAME (Termasuk session_type = "game")
if (startGameBtn) {
  startGameBtn.onclick = async () => {
    if (activeQuestionList.length === 0) {
      alert("Sila masukkan sekurang-kurangnya satu soalan!");
      return;
    }

    try {
      // Update status, session_type, dan compiled_questions
      await update(ref(database, `GAME_SESSIONS/${currentPin}`), {
        status: "IN_GAME",
        session_type: "game",
        compiled_questions: activeQuestionList
      });

      alert("Game Started! Students are entering the game field.");
    } catch (err) {
      console.error("Ralat semasa memulakan game:", err);
      alert("Gagal memulakan game. Sila cuba lagi.");
    }
  };
}