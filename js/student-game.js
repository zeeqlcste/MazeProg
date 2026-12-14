import { database } from "./firebase-config.js";
import { ref, onValue, update, get, runTransaction, set } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// IMPORT MECHANISM FILES
import { renderMCQ } from "./mechanisms/mcq-mechanism.js";
import { renderBugSniper as renderFindBug } from "./mechanisms/bug-mechanism.js";
import { renderDragDrop as renderRearrange } from "./mechanisms/dragdrop-mechanism.js";
import { renderCatchCollect } from "./mechanisms/catch-mechanism.js";
import {
  isGameSoundEnabled,
  playGameSound,
  setGameSoundEnabled,
  setGameTheme,
  startThemeMusic,
  stopThemeMusic
} from "./game-audio.js";
import { BADGES, BADGE_TIERS, evaluateBadgeProgress } from "./badge-system.js";

const urlParams = new URLSearchParams(window.location.search);
const currentPin = urlParams.get('pin');
const userString = localStorage.getItem('loggedInUser');
const currentUser = userString ? JSON.parse(userString) : null;
const userId = localStorage.getItem('userId')
  || (currentUser ? (currentUser.user_id || currentUser.uid || currentUser.id) : null);

if (!currentPin || !currentUser || !userId) {
  alert("This game session is invalid.");
  window.location.href = 'student-dashboard.html';
}

// DOM ELEMENTS
const mechBadge = document.getElementById('mechBadge');
const questionProgress = document.getElementById('questionProgress');
const scoreDisplay = document.getElementById('scoreDisplay');
const questionTitle = document.getElementById('questionTitle');
const questionCodeBlock = document.getElementById('questionCodeBlock');
const mechanismContainer = document.getElementById('mechanismContainer');
const feedbackBox = document.getElementById('feedbackBox');
const questionTimerText = document.getElementById('questionTimerText');
const questionTimerBar = document.getElementById('questionTimerBar');
const missionProgressText = document.getElementById('missionProgressText');
const missionProgressBar = document.getElementById('missionProgressBar');
const missionProgressPercent = document.getElementById('missionProgressPercent');
const missionRemainingPercent = document.getElementById('missionRemainingPercent');
const soundToggle = document.getElementById('soundToggle');
const liveRankingList = document.getElementById('liveRankingList');
const liveRankingIndicator = document.getElementById('liveRankingIndicator');
const liveRankingMessage = document.getElementById('liveRankingMessage');
const livePodium = document.getElementById('livePodium');
const leaderboardCountdown = document.getElementById('leaderboardCountdown');
const leaderboardContinueBtn = document.getElementById('leaderboardContinueBtn');
const roomPinBadge = document.getElementById('roomPinBadge');
const streakDisplay = document.getElementById('streakDisplay');
const practiceModeBadge = document.querySelector('.practice-mode-badge');
const gameThemes = ['cyberpunk', 'dungeon', 'space', 'forest'];
let activeGameTheme = 'cyberpunk';

const MECHANISM_RULES = {
  mcq: { label: 'MCQ', minTime: 20, maxTime: 30, defaultTime: 25, basePoints: 100 },
  tf: { label: 'MCQ', minTime: 20, maxTime: 30, defaultTime: 25, basePoints: 100 },
  drag_drop: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  dragdrop: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  rearrange: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  parsons: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  blank: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  fitb: { label: 'DRAG & DROP', minTime: 45, maxTime: 60, defaultTime: 50, basePoints: 150 },
  bug: { label: 'BUG SNIPER', minTime: 60, maxTime: 90, defaultTime: 75, basePoints: 200 },
  bug_sniper: { label: 'BUG SNIPER', minTime: 60, maxTime: 90, defaultTime: 75, basePoints: 200 },
  catch: { label: 'CATCH & COLLECT', minTime: 30, maxTime: 45, defaultTime: 35, basePoints: 10, perItem: true },
  catch_collect: { label: 'CATCH & COLLECT', minTime: 30, maxTime: 45, defaultTime: 35, basePoints: 10, perItem: true }
};

// PEMBOLEHUBAH PERMAINAN
let compiledQuestions = [];
let currentIndex = 0;
let userScore = 0;
let officialScore = 0;
let practiceScore = 0;
let currentStreak = 0; // Streak sedang berjalan
let maxStreak = 0; // Streak tertinggi dalam sesi ini
let isSessionLoaded = false; // Elak soalan di-reset setiap kali DB kemaskini
let currentMechanism = 'mcq';
let currentTimeLimit = 0;
let timeLeft = 0;
let timerInterval = null;
let resultLocked = false;
let currentQuestionObject = null;
let sessionStartedAt = Date.now();
let questionStartedAt = Date.now();
let currentSessionMeta = {};
let feedbackTimeout = null;
let mechanismCleanup = null;
let originalQuestions = [];
let originalSessionCompleted = false;
let summaryDisplayed = false;
let confettiPlayed = false;
let summaryPerfectRun = false;
let sessionFirstPlaceRecorded = false;
let isRetryRound = false;
let isPracticeRetry = false;
let retryHadWrong = false;
let retryRoundId = '';
const sessionMistakes = new Map();
const knownBadgeTiers = {};
const previousLiveRanks = new Map();
let finalPodiumSignature = '';
let finalResultsShown = false;
let leaderboardAdvanceTimeout = null;
let leaderboardCountdownInterval = null;
let nextQuestionDeadline = 0;
const leaderboardPopupDuration = 5000;

function normalizeGameTheme(theme) {
  const normalizedTheme = String(theme || '').trim().toLowerCase();
  const compatibleTheme = normalizedTheme === 'galaxy' ? 'space' : normalizedTheme;
  return gameThemes.includes(compatibleTheme) ? compatibleTheme : 'cyberpunk';
}

function applyGameTheme(theme) {
  const nextTheme = normalizeGameTheme(theme);
  const themeChanged = activeGameTheme !== nextTheme;
  activeGameTheme = nextTheme;
  document.body.classList.remove(...gameThemes.map((name) => `theme-${name}`));
  document.body.classList.add(`theme-${activeGameTheme}`);
  document.body.dataset.gameTheme = activeGameTheme;
  if (themeChanged) setGameTheme(activeGameTheme);
}

applyGameTheme('cyberpunk');
if (roomPinBadge) roomPinBadge.textContent = `PIN: ${currentPin || '------'}`;

function unlockThemeMusic() {
  document.removeEventListener('pointerdown', unlockThemeMusic);
  document.removeEventListener('keydown', unlockThemeMusic);
  startThemeMusic(activeGameTheme);
}

document.addEventListener('pointerdown', unlockThemeMusic, { passive: true });
document.addEventListener('keydown', unlockThemeMusic);
window.addEventListener('pagehide', stopThemeMusic, { once: true });

soundToggle.addEventListener('click', () => {
  const enabled = !isGameSoundEnabled();
  setGameSoundEnabled(enabled);
  updateSoundToggle();
  if (enabled) playGameSound('select');
});
updateSoundToggle();
leaderboardContinueBtn.addEventListener('click', advanceAfterLeaderboard);

// LISTEN DB
let sessionAccessRevoked = false;
const sessionRef = ref(database, `GAME_SESSIONS/${currentPin}`);
onValue(sessionRef, async (snapshot) => {
  if (!snapshot.exists()) {
    stopThemeMusic();
    alert("This game session has ended.");
    window.location.href = 'student-dashboard.html';
    return;
  }

  const sessionData = snapshot.val();
  if (sessionAccessRevoked) return;
  if (sessionData.removed_players?.[userId] || !sessionData.players?.[userId]) {
    sessionAccessRevoked = true;
    stopQuestionTimer();
    stopCurrentMechanism();
    stopThemeMusic();
    alert('You have been removed from this session.');
    window.location.href = 'student-dashboard.html';
    return;
  }

  applyGameTheme(sessionData.theme);
  if (sessionData.status === 'ENDED') stopThemeMusic();
  renderLiveRanking(sessionData.players || {}, sessionData.status);
  if (sessionData.compiled_questions && sessionData.compiled_questions.length > 0) {
    // Hanya muat sekali sahaja pada permulaan
    if (!isSessionLoaded) {
      compiledQuestions = sessionData.compiled_questions;
      originalQuestions = [...compiledQuestions];
      currentSessionMeta = {
        owner_id: sessionData.owner_id || '',
        session_title: sessionData.session_title || ''
      };
      isSessionLoaded = true;
      const player = sessionData.players?.[userId];
      userScore = Number(player?.score) || 0;
      currentStreak = Number(player?.streak) || 0;
      maxStreak = Number(player?.bestStreak || player?.maxStreak || 0);
      scoreDisplay.textContent = `Score: ${userScore}`;
      updateStreakBadge();
      await initializeStudentProgress(player);
      officialScore = userScore;
      scoreDisplay.textContent = `Score: ${userScore}`;
      loadQuestion(currentIndex);
    }
  }
  if (isSessionLoaded && sessionData.players) handleFinalSessionRanking(sessionData.players);
});

function loadQuestion(index) {
  stopQuestionTimer();
  stopCurrentMechanism();
  if (index >= compiledQuestions.length) {
    finishGame();
    return;
  }

  clearFeedback();
  mechanismContainer.innerHTML = '';
  updateMissionProgress(index);

  const currentQObj = compiledQuestions[index];
  const qData = currentQObj.data || currentQObj;
  const mechanism = normalizeMechanism(qData.mechanism || qData.type || 'mcq');
  const rules = getMechanismRules(mechanism);
  currentMechanism = mechanism;
  currentQuestionObject = currentQObj;
  questionStartedAt = Date.now();
  currentTimeLimit = Math.min(rules.maxTime, Math.max(rules.minTime, Number(qData.time_limit) || rules.defaultTime));
  timeLeft = currentTimeLimit;
  resultLocked = false;

  questionProgress.textContent = `Question ${index + 1} of ${compiledQuestions.length}`;
  mechBadge.textContent = getMechanismLabel(mechanism);
  questionTitle.textContent = qData.question_text || qData.instruction || qData.question_template || "Solve the challenge:";

  if (qData.code_snippet) {
    questionCodeBlock.style.display = 'block';
    questionCodeBlock.textContent = qData.code_snippet;
  } else {
    questionCodeBlock.style.display = 'none';
  }

  // CALLBACK UNTUK HANDLE JAWAPAN
  const handleAnswerSubmit = (isCorrect, _timeLeft, _timeLimit, extra = {}) => {
    handleMechanismResult(isCorrect, extra);
  };

  startQuestionTimer();
  updateCurrentQuestionProgress(index);

  // ROUTER: CALL MECHANISM BERDASARKAN JENIS
  try {
    switch (mechanism) {
      case 'mcq':
      case 'tf':
        renderMCQ(mechanismContainer, qData, handleAnswerSubmit);
        break;

      case 'bug':
      case 'bug_sniper':
        renderFindBug(mechanismContainer, qData, handleAnswerSubmit);
        break;

      case 'drag_drop':
      case 'dragdrop':
      case 'rearrange':
      case 'parsons':
      case 'blank':
      case 'fitb':
        renderRearrange(mechanismContainer, qData, handleAnswerSubmit);
        break;

      case 'catch_collect':
      case 'catch':
        mechanismCleanup = renderCatchCollect(mechanismContainer, qData, handleAnswerSubmit);
        break;

      default:
        renderMCQ(mechanismContainer, qData, handleAnswerSubmit);
    }
  } catch (err) {
    console.error("Ralat memuatkan mekanisme:", err);
    mechanismContainer.innerHTML = `<p style="color: #ef4444; text-align: center;">Unable to load this question.</p>`;
  }
}

function stopCurrentMechanism() {
  if (typeof mechanismCleanup === 'function') {
    mechanismCleanup();
    mechanismCleanup = null;
  }
}

function updateSoundToggle() {
  const enabled = isGameSoundEnabled();
  soundToggle.innerHTML = enabled
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"></path><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"></path></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"></path><path d="m16 9 5 6m0-6-5 6"></path></svg>';
  soundToggle.setAttribute('aria-pressed', String(enabled));
  soundToggle.setAttribute('aria-label', enabled ? 'Mute game audio' : 'Unmute game audio');
  soundToggle.title = enabled ? 'Mute game audio' : 'Unmute game audio';
}

function updateStreakBadge() {
  if (streakDisplay) streakDisplay.textContent = `Streak: ${currentStreak}`;
}

function announceBadgeUpgrades(badges) {
  BADGES.forEach((badge) => {
    const tierIndex = Number(badges[badge.id]?.tier_index ?? -1);
    const previousTier = Number(knownBadgeTiers[badge.id] ?? -1);
    if (tierIndex <= previousTier) return;
    knownBadgeTiers[badge.id] = tierIndex;
    const tier = BADGE_TIERS[tierIndex];
    if (!tier) return;
    showBadgeToast(`🏆 Achievement Unlocked: ${badge.name} (${tier.name})!`);
    playGameSound('badge');
  });
}

function showBadgeToast(message) {
  const toast = document.createElement('div');
  toast.className = 'badge-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => toast.remove(), 300);
  }, 4200);
}

function showFloatingScore(message) {
  const target = mechanismContainer.querySelector('.mcq-option-btn.is-correct')
    || document.activeElement
    || mechanismContainer;
  const bounds = target.getBoundingClientRect();
  const popup = document.createElement('span');
  popup.className = 'floating-score';
  popup.textContent = message;
  popup.style.left = `${Math.max(12, Math.min(window.innerWidth - 180, bounds.left + bounds.width / 2))}px`;
  popup.style.top = `${Math.max(12, bounds.top)}px`;
  document.body.appendChild(popup);
  window.setTimeout(() => popup.remove(), 1100);
}

function updateMissionProgress(completedCount) {
  const total = compiledQuestions.length;
  const completed = Math.min(total, Math.max(0, completedCount));
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  const remaining = Math.max(0, 100 - percentage);
  missionProgressText.textContent = `Progress: ${completed} / ${total}`;
  if (missionProgressPercent) missionProgressPercent.textContent = `${percentage}% Completed`;
  if (missionRemainingPercent) missionRemainingPercent.textContent = `${remaining}% left`;
  missionProgressBar.style.width = `${percentage}%`;
  const progressTrack = missionProgressBar.parentElement;
  progressTrack.setAttribute('aria-valuemax', String(total));
  progressTrack.setAttribute('aria-valuenow', String(completed));
}

function clearFeedback() {
  if (feedbackTimeout) {
    clearTimeout(feedbackTimeout);
    feedbackTimeout = null;
  }
  feedbackBox.className = 'feedback-box';
  feedbackBox.replaceChildren();
}

function showFeedback(type, title, detail, duration = 2200) {
  if (feedbackTimeout) clearTimeout(feedbackTimeout);

  const icons = { correct: '✨', wrong: '💪' };
  const icon = document.createElement('span');
  icon.className = 'feedback-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = icons[type] || '🎮';

  const content = document.createElement('div');
  const titleElement = document.createElement('div');
  titleElement.className = 'feedback-title';
  titleElement.textContent = title;
  const detailElement = document.createElement('div');
  detailElement.className = 'feedback-detail';
  detailElement.textContent = detail;
  content.append(titleElement, detailElement);

  feedbackBox.replaceChildren(icon, content);
  feedbackBox.className = `feedback-box feedback-${type} is-visible`;
  feedbackTimeout = setTimeout(() => {
    feedbackBox.classList.remove('is-visible');
    feedbackTimeout = null;
  }, duration);
}

function getCorrectAnswerFeedback(extra = {}) {
  if (extra.roundComplete && Number.isFinite(Number(extra.correctCount))) {
    return `You caught ${Number(extra.correctCount)} of ${Number(extra.totalCorrect) || 0} correct items.`;
  }

  const qData = currentQuestionObject?.data || currentQuestionObject || {};
  if (['mcq', 'tf'].includes(currentMechanism)) {
    if (qData.correct_answer !== undefined && String(qData.correct_answer).trim()) {
      return `Correct answer: ${qData.correct_answer}`;
    }
    if (qData.correct_option_index !== undefined && qData.correct_option_index !== null) {
      const correctIndex = Number(qData.correct_option_index);
      if (Number.isInteger(correctIndex) && qData.options?.[correctIndex] !== undefined) {
        return `Correct answer: ${qData.options[correctIndex]}`;
      }
    }
  }

  if (currentMechanism === 'bug' || currentMechanism === 'bug_sniper') {
    const fix = qData.correct_fix ? ` The fix is: ${qData.correct_fix}` : '';
    return `The bug is on line ${qData.bug_line || 1}.${fix}`;
  }

  if (Array.isArray(qData.correct_order)) {
    return `Correct order: ${qData.correct_order.join(' → ')}`;
  }
  if (qData.correct_answer) return `Correct answer: ${qData.correct_answer}`;
  return 'Take what you learned into the next question.';
}

// FORMAT BADGE
function getMechanismLabel(mech) {
  return getMechanismRules(normalizeMechanism(mech)).label;
}

function normalizeMechanism(mech) {
  return String(mech || 'mcq').toLowerCase().replace(/\s+/g, '_');
}

function getMechanismRules(mech) {
  return MECHANISM_RULES[mech] || MECHANISM_RULES.mcq;
}

function startQuestionTimer() {
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 1);
    updateTimerDisplay();
    if (timeLeft > 0 && timeLeft <= 5) playGameSound('countdown');
    if (timeLeft === 0) {
      stopQuestionTimer();
      processResult(false, { timedOut: true });
    }
  }, 1000);
}

function stopQuestionTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimerDisplay() {
  questionTimerText.textContent = `${timeLeft}s`;
  const percentage = (timeLeft / currentTimeLimit) * 100;
  questionTimerBar.style.width = `${percentage}%`;
  const timerColor = percentage <= 25
    ? '#ef4444'
    : percentage <= 50 ? '#f59e0b' : 'var(--theme-primary)';
  document.body.style.setProperty('--timer-progress-color', timerColor);
  questionTimerText.classList.toggle('timer-warning', percentage <= 25);
}

function handleMechanismResult(isCorrect, extra = {}) {
  if (resultLocked) return;
  if (isRetryRound && !isCorrect) retryHadWrong = true;

  if (extra.itemAttempt) {
    recordProgressAttempt(isCorrect, extra, { countAttempt: true });
    if (!isCorrect && !extra.noPenalty) applyWrongAnswerPenalty(extra, false);
    return;
  }

  if (extra.penaltyOnly) {
    applyWrongAnswerPenalty(extra);
    return;
  }

  if (extra.roundComplete) {
    processResult(isCorrect, extra);
    return;
  }

  if (!isCorrect) {
    if (['mcq', 'tf'].includes(currentMechanism)) {
      processResult(false, { ...extra, firstTryWrong: true });
      return;
    }
    applyWrongAnswerPenalty(extra);
    return;
  }

  processResult(true, extra);
}

function applyWrongAnswerPenalty(extra = {}, recordAttempt = true) {
  if (resultLocked) return;
  currentStreak = 0;
  updateStreakBadge();
  if (recordAttempt) recordProgressAttempt(false, extra, { countAttempt: true });
  timeLeft = Math.max(0, timeLeft - 5);
  updateTimerDisplay();

  if (timeLeft === 0) {
    stopQuestionTimer();
    processResult(false, { timedOut: true, countAttempt: false });
    return;
  }

  playGameSound('incorrect');
  const encouragement = [
    'Almost! Take another shot.',
    'Keep going — you can crack this one.',
    'Every attempt gets you closer. Try again!',
    'You’ve got this. Give it another go!'
  ];
  const message = encouragement[Math.floor(Math.random() * encouragement.length)];
  showFeedback('wrong', message, `5-second penalty applied. ${timeLeft} seconds remain.`);
}

async function processResult(isCorrect, extra = {}) {
  if (resultLocked) return;
  if (isRetryRound && (!isCorrect || extra.timedOut)) retryHadWrong = true;
  resultLocked = true;
  stopQuestionTimer();
  stopCurrentMechanism();

  const rules = getMechanismRules(currentMechanism);
  let earnedPoints = 0;

  const canEarnPoints = !extra.timedOut && (isCorrect || (rules.perItem && extra.roundComplete));
  if (canEarnPoints) {
    if (isCorrect) {
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
    updateStreakBadge();

    const correctCount = rules.perItem ? Math.max(0, Number(extra.correctCount) || 0) : 1;
    const basePoints = rules.basePoints * correctCount;
    const timeRatio = currentTimeLimit > 0 ? Math.max(0, Math.min(1, timeLeft / currentTimeLimit)) : 0;
    earnedPoints = Math.round(basePoints * timeRatio);
    if (isPracticeRetry) {
      practiceScore += earnedPoints;
      scoreDisplay.textContent = `Practice: ${practiceScore} PTS`;
    } else {
      userScore += earnedPoints;
      scoreDisplay.textContent = `Score: ${userScore}`;
    }
    const pointsText = `${earnedPoints}/${basePoints} PTS`;
    const streakText = currentStreak > 1 ? ` 🔥 ${currentStreak}x STREAK!` : '';
    const resultTitle = extra.livesRemaining === 0
      ? 'Out of lives — keep going!'
      : isCorrect ? 'Correct! Great work!' : 'Round complete!';
    const resultDetail = isCorrect
      ? `+${pointsText}${streakText}`
      : `${correctCount} correct items · ${extra.livesRemaining === 0 ? 'No lives left · ' : ''}+${pointsText}`;
    showFeedback(isCorrect ? 'correct' : 'wrong', resultTitle, resultDetail, 1900);
    if (isCorrect) {
      playGameSound(currentStreak >= 3 && [3, 5, 10, 15, 25].includes(currentStreak) ? 'streak' : 'correct');
      showFloatingScore(`+${earnedPoints}${currentStreak >= 3 ? ` · COMBO x${currentStreak}!` : ''}`);
    }
    else playGameSound('incorrect');
  } else {
    currentStreak = 0;
    updateStreakBadge();
    const timedOut = Boolean(extra.timedOut);
    const resultTitle = extra.firstTryWrong
      ? 'Tough one — keep going!'
      : timedOut ? "Time's up!" : 'Keep moving forward!';
    const resultDetail = `${timedOut ? 'No points this time.' : 'No points for this question.'} ${getCorrectAnswerFeedback(extra)}`;
    showFeedback('wrong', resultTitle, resultDetail, 1900);
    playGameSound(timedOut ? 'timeout' : 'incorrect');
  }
  updateMissionProgress(currentIndex + 1);

  await recordProgressAttempt(isCorrect && !extra.timedOut, extra, {
    countAttempt: !extra.roundComplete && extra.countAttempt !== false,
    completeQuestion: true,
    timedOut: Boolean(extra.timedOut),
    earnedPoints
  });

  if (!isPracticeRetry) {
    // Kemaskini data Realtime ke Firebase
    try {
      await update(ref(database, `GAME_SESSIONS/${currentPin}/players/${userId}`), {
        score: userScore,
        streak: currentStreak,
        bestStreak: maxStreak,
        last_updated: Date.now()
      });
    } catch (err) {
      console.error("Ralat simpan markah:", err);
    }
  }

  if (isPracticeRetry) {
    window.setTimeout(() => {
      currentIndex++;
      loadQuestion(currentIndex);
    }, 1900);
    return;
  }

  showLeaderboardPopup();
}

async function initializeStudentProgress(player) {
  const progressRef = ref(database, `PLAYER_PROGRESS/${userId}`);
  const sessionProgressRef = ref(database, `PLAYER_PROGRESS/${userId}/sessions/${currentPin}`);
  const [snapshot, progressSnapshot] = await Promise.all([get(sessionProgressRef), get(progressRef)]);
  const savedProgress = snapshot.val() || {};
  const fullProgress = progressSnapshot.val() || {};
  originalSessionCompleted = savedProgress.is_completed === true;
  Object.values(savedProgress.events || {}).forEach((event) => {
    if (!event || event.is_correct === true || event.is_correct === 'true') return;
    const setId = event.set_id || 'set';
    const questionId = event.question_id || '';
    const questionKey = `${setId}_${questionId}`;
    if (!questionId || sessionMistakes.has(questionKey)) return;
    const questionData = event.question_data || {};
    sessionMistakes.set(questionKey, {
      questionObject: { setId: event.set_id || '', itemKey: questionId, data: questionData },
      questionData,
      submittedAnswer: event.answer ?? event.wrong_answer ?? (event.timed_out ? 'TIMEOUT' : 'Not recorded')
    });
  });
  Object.entries(fullProgress.badges || {}).forEach(([badgeId, badge]) => {
    knownBadgeTiers[badgeId] = Number(badge.tier_index);
  });
  const currentBadges = evaluateBadgeProgress(fullProgress);
  Object.entries(currentBadges).forEach(([badgeId, badge]) => {
    knownBadgeTiers[badgeId] = badge.tier_index;
  });
  sessionStartedAt = Number(savedProgress.started_at) || Date.now();
  const completedQuestions = savedProgress.completed_question_ids || {};
  const firstIncompleteIndex = compiledQuestions.findIndex((question, index) => {
    const questionData = question.data || question;
    const questionId = question.itemKey || questionData.question_id || `question_${index + 1}`;
    return !completedQuestions[`${question.setId || 'set'}_${questionId}`];
  });
  currentIndex = firstIncompleteIndex === -1 ? compiledQuestions.length : firstIncompleteIndex;
  const playerScore = Number(player?.score);
  const playerStreak = Number(player?.streak);
  const playerBestStreak = Number(player?.bestStreak || player?.maxStreak || 0);
  userScore = Number.isFinite(playerScore) ? playerScore : Number(savedProgress.score) || 0;
  currentStreak = Number.isFinite(playerStreak) ? playerStreak : Number(savedProgress.streak) || 0;
  maxStreak = playerBestStreak > 0 ? playerBestStreak : maxStreak;
  scoreDisplay.textContent = `Score: ${userScore}`;

  await update(progressRef, {
    user_id: userId,
    name: currentUser.name || currentUser.username || 'Student',
    email: currentUser.email || '',
    badges: currentBadges,
    highest_streak: Math.max(Number(fullProgress.highest_streak) || 0, maxStreak),
    [`sessions/${currentPin}/session_pin`]: currentPin,
    [`sessions/${currentPin}/owner_id`]: currentSessionMeta.owner_id,
    [`sessions/${currentPin}/session_title`]: currentSessionMeta.session_title,
    [`sessions/${currentPin}/status`]: originalSessionCompleted ? 'COMPLETED' : 'IN_PROGRESS',
    [`sessions/${currentPin}/started_at`]: sessionStartedAt,
    [`sessions/${currentPin}/last_updated`]: Date.now(),
    [`sessions/${currentPin}/total_questions`]: compiledQuestions.length,
    [`sessions/${currentPin}/is_completed`]: originalSessionCompleted
  });
}

async function recordProgressAttempt(isCorrect, extra = {}, options = {}) {
  const eventId = createEventId();
  const qData = currentQuestionObject?.data || currentQuestionObject || {};
  const topic = qData.topic || 'General';
  const topicKey = topic.replace(/[^a-zA-Z0-9_-]/g, '_');
  const questionId = currentQuestionObject?.itemKey || qData.question_id || `question_${currentIndex + 1}`;
  const questionKey = `${currentQuestionObject?.setId || 'set'}_${questionId}`;
  const sessionProgressRef = ref(database, `PLAYER_PROGRESS/${userId}`);
  const now = Date.now();
  const countAttempt = options.countAttempt !== false;
  const event = {
    event_id: eventId,
    user_id: userId,
    session_pin: currentPin,
    set_id: currentQuestionObject?.setId || '',
    question_id: questionId,
    question_data: qData,
    topic,
    mechanism: currentMechanism,
    is_correct: Boolean(isCorrect),
    answer: extra.submittedAnswer ?? extra.selectedAnswer ?? null,
    timed_out: Boolean(options.timedOut),
    is_retry: isRetryRound,
    retry_round_id: isRetryRound ? retryRoundId : '',
    elapsed_seconds: Math.max(0, Math.floor((now - questionStartedAt) / 1000)),
    timestamp: now
  };
  if (!isCorrect && countAttempt) {
    sessionMistakes.set(questionKey, {
      questionObject: currentQuestionObject,
      questionData: qData,
      submittedAnswer: event.answer ?? (options.timedOut ? 'TIMEOUT' : 'Not recorded')
    });
  }

  if (isPracticeRetry) return;

  try {
    const transaction = await runTransaction(sessionProgressRef, (current) => {
      const progress = current || {};
      progress.user_id = userId;
      progress.name = currentUser.name || currentUser.username || 'Student';
      progress.email = currentUser.email || '';
      progress.sessions = progress.sessions || {};
      progress.topics = progress.topics || {};
      progress.totals = progress.totals || {};

      const session = progress.sessions[currentPin] || {
        session_pin: currentPin,
        owner_id: currentSessionMeta.owner_id,
        session_title: currentSessionMeta.session_title
      };
      session.events = session.events || {};
      if (session.events[eventId]) return;
      session.events[eventId] = event;
      session.status = isRetryRound && originalSessionCompleted ? 'COMPLETED' : 'IN_PROGRESS';
      session.current_question_index = currentIndex + 1;
      session.total_questions = isRetryRound
        ? Number(session.total_questions) || originalQuestions.length
        : originalQuestions.length;
      session.last_updated = now;
      session.time_taken = Math.max(0, Math.floor((now - sessionStartedAt) / 1000));
      session.score = userScore;
      session.streak = currentStreak;
      session.bestStreak = Math.max(Number(session.bestStreak) || 0, maxStreak);
      progress.highest_streak = Math.max(Number(progress.highest_streak) || 0, maxStreak);
      session.xp = (Number(session.xp) || 0) + (Number(options.earnedPoints) || 0);

      const sessionTopic = session.topics?.[topicKey] || { topic, attempts: 0, correct: 0, wrong: 0 };
      const totalTopic = progress.topics[topicKey] || { topic, attempts: 0, correct: 0, wrong: 0 };
      if (countAttempt) {
        session.total_attempts = (Number(session.total_attempts) || 0) + 1;
        sessionTopic.attempts++;
        totalTopic.attempts++;
        if (isCorrect) {
          session.correct_attempts = (Number(session.correct_attempts) || 0) + 1;
          sessionTopic.correct++;
          progress.totals.correct_attempts = (Number(progress.totals.correct_attempts) || 0) + 1;
          totalTopic.correct++;
        } else {
          session.wrong_attempts = (Number(session.wrong_attempts) || 0) + 1;
          sessionTopic.wrong++;
          progress.totals.wrong_attempts = (Number(progress.totals.wrong_attempts) || 0) + 1;
          totalTopic.wrong++;
        }
        progress.totals.total_attempts = (Number(progress.totals.total_attempts) || 0) + 1;
      }

      session.topics = session.topics || {};
      session.topics[topicKey] = sessionTopic;
      progress.topics[topicKey] = totalTopic;
      if (options.completeQuestion) {
        session.completed_question_ids = session.completed_question_ids || {};
        if (!session.completed_question_ids[questionKey]) {
          session.completed_questions = (Number(session.completed_questions) || 0) + 1;
          session.completed_question_ids[questionKey] = true;
          progress.totals.completed_questions = (Number(progress.totals.completed_questions) || 0) + 1;
        }
      }
      progress.total_xp = (Number(progress.total_xp) || 0) + (Number(options.earnedPoints) || 0);
      session.is_completed = isRetryRound ? originalSessionCompleted : false;
      progress.sessions[currentPin] = session;
      progress.badges = evaluateBadgeProgress(progress);
      return progress;
    });

    if (!transaction.committed) return;

    if (!isCorrect && countAttempt) {
      await set(ref(database, `MISCONCEPTION_LOGS/${eventId}`), {
        ...event,
        wrong_answer: event.answer ?? (options.timedOut ? 'TIMEOUT' : ''),
        failure_type: options.timedOut ? 'timeout' : 'incorrect_answer'
      });
    }

    const updatedProgress = transaction.snapshot.val();
    announceBadgeUpgrades(updatedProgress.badges || {});
    const session = updatedProgress.sessions?.[currentPin] || {};
    await update(ref(database, `GAME_SESSIONS/${currentPin}/players/${userId}`), {
      score: userScore,
      streak: currentStreak,
      bestStreak: maxStreak,
      badge_progress: updatedProgress.badges || {},
      progress: {
        status: isRetryRound ? 'IN_PROGRESS' : (session.status || 'IN_PROGRESS'),
        current_question_index: session.current_question_index || currentIndex + 1,
        total_questions: session.total_questions || compiledQuestions.length,
        completed_questions: session.completed_questions || 0,
        total_attempts: session.total_attempts || 0,
        correct_attempts: session.correct_attempts || 0,
        wrong_attempts: session.wrong_attempts || 0,
        time_taken: session.time_taken || 0,
        topics: session.topics || {},
        is_completed: isRetryRound ? false : Boolean(session.is_completed)
      }
    });
  } catch (err) {
    console.error('Ralat menyimpan progress pelajar:', err);
  }
}

function updateCurrentQuestionProgress(index) {
  if (isPracticeRetry) return;

  const questionIndex = index + 1;
  const timestamp = Date.now();
  const progress = {
    status: isRetryRound && originalSessionCompleted ? 'COMPLETED' : 'IN_PROGRESS',
    current_question_index: questionIndex,
    total_questions: originalQuestions.length,
    is_completed: isRetryRound && originalSessionCompleted,
    last_updated: timestamp
  };
  update(ref(database, `PLAYER_PROGRESS/${userId}/sessions/${currentPin}`), {
    status: progress.status,
    current_question_index: progress.current_question_index,
    total_questions: progress.total_questions,
    is_completed: progress.is_completed,
    last_updated: timestamp
  }).catch((err) => console.error('Ralat mengemaskini posisi progress:', err));
  update(ref(database, `GAME_SESSIONS/${currentPin}/players/${userId}/progress`), {
    ...progress,
    status: 'IN_PROGRESS',
    is_completed: false
  })
    .catch((err) => console.error('Ralat mengemaskini progress sesi:', err));
}

function getLiveRankingRows(players) {
  return Object.entries(players || {}).map(([id, player]) => {
    const progress = player?.progress || {};
    return {
      id,
      name: player?.name || 'Student',
      profilePicture: player?.profile_picture || '',
      score: Number(player?.score) || 0,
      correct: Number(progress.correct_attempts) || 0,
      timeTaken: Number(progress.time_taken) || Number.MAX_SAFE_INTEGER
    };
  }).sort((left, right) => (
    right.score - left.score
    || right.correct - left.correct
    || left.timeTaken - right.timeTaken
    || left.name.localeCompare(right.name)
  ));
}

function getRankMovement(playerId, rank) {
  const previousRank = previousLiveRanks.get(playerId);
  if (previousRank === undefined) return { text: 'NEW', className: '' };
  if (previousRank === rank) return { text: '—', className: '' };
  if (previousRank > rank) {
    return { text: `▲ ${previousRank - rank}`, className: 'is-up' };
  }
  return { text: `▼ ${rank - previousRank}`, className: 'is-down' };
}

function createLiveRankingRow(player, rank) {
  const row = document.createElement('div');
  row.className = `live-rank-row${player.id === userId ? ' is-me' : ''}`;
  row.dataset.playerId = player.id;
  const rankLabel = document.createElement('span');
  rankLabel.className = 'live-rank-number';
  rankLabel.textContent = ['🥇', '🥈', '🥉'][rank - 1] || `#${rank}`;

  const avatar = document.createElement('img');
  avatar.className = 'live-rank-avatar';
  avatar.alt = '';
  avatar.src = /^(https:|data:image\/)/i.test(player.profilePicture)
    ? player.profilePicture
    : 'assets/mazeprog-logo.png';

  const name = document.createElement('span');
  name.className = 'live-rank-name';
  name.textContent = player.id === userId ? `${player.name} (You)` : player.name;

  const score = document.createElement('span');
  score.className = 'live-rank-score';
  score.textContent = `${player.score} pts`;

  const movement = document.createElement('span');
  const movementData = getRankMovement(player.id, rank);
  movement.className = `rank-movement${movementData.className ? ` ${movementData.className}` : ''}`;
  movement.textContent = movementData.text;
  movement.setAttribute('aria-label', movementData.className === 'is-up'
    ? `Moved up ${movementData.text.slice(2)} places`
    : movementData.className === 'is-down'
      ? `Moved down ${movementData.text.slice(2)} places`
      : movementData.text === 'NEW' ? 'New player' : 'Rank unchanged');

  row.append(rankLabel, avatar, name, score, movement);
  return row;
}

function animateRankingChanges(oldPositions) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  liveRankingList.querySelectorAll('.live-rank-row').forEach((row) => {
    const oldTop = oldPositions.get(row.dataset.playerId);
    if (oldTop === undefined || typeof row.animate !== 'function') return;
    const offset = oldTop - row.getBoundingClientRect().top;
    if (Math.abs(offset) < 2) return;
    row.animate(
      [{ transform: `translateY(${offset}px)`, opacity: 0.72 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
  });
}

function renderFinalPodium(rows) {
  if (!livePodium) return;
  const signature = rows.slice(0, 3).map((player) => `${player.id}:${player.score}`).join('|') || 'empty';
  if (signature === finalPodiumSignature) return;
  finalPodiumSignature = signature;
  livePodium.replaceChildren();

  const heading = document.createElement('h2');
  heading.textContent = '🏆 Final podium';
  const podiumGrid = document.createElement('div');
  podiumGrid.className = 'live-podium-grid';
  const visualOrder = [rows[1], rows[0], rows[2]].filter(Boolean);
  visualOrder.forEach((player) => {
    const place = rows.indexOf(player) + 1;
    const card = document.createElement('article');
    card.className = `live-podium-card place-${place}`;

    const avatar = document.createElement('img');
    avatar.className = 'live-podium-avatar';
    avatar.alt = `${player.name}'s profile picture`;
    avatar.src = /^(https:|data:image\/)/i.test(player.profilePicture)
      ? player.profilePicture
      : 'assets/mazeprog-logo.png';

    const placeLabel = document.createElement('strong');
    placeLabel.className = 'live-podium-place';
    placeLabel.textContent = ['🥇 1st place', '🥈 2nd place', '🥉 3rd place'][place - 1];
    const name = document.createElement('span');
    name.className = 'live-podium-name';
    name.textContent = player.name;
    const score = document.createElement('span');
    score.className = 'live-podium-score';
    score.textContent = `${player.score} points`;

    card.append(avatar, placeLabel, name, score);
    podiumGrid.appendChild(card);
  });

  if (!visualOrder.length) {
    const empty = document.createElement('p');
    empty.className = 'live-podium-empty';
    empty.textContent = 'No final rankings are available.';
    livePodium.append(heading, empty);
  } else {
    livePodium.append(heading, podiumGrid);
  }
}

function updateLeaderboardCountdown() {
  if (!leaderboardCountdown || !nextQuestionDeadline) return;
  const secondsLeft = Math.max(0, Math.ceil((nextQuestionDeadline - Date.now()) / 1000));
  leaderboardCountdown.textContent = `Next question in ${secondsLeft} ${secondsLeft === 1 ? 'second' : 'seconds'}`;
}

function clearLeaderboardAdvance() {
  if (leaderboardAdvanceTimeout) {
    clearTimeout(leaderboardAdvanceTimeout);
    leaderboardAdvanceTimeout = null;
  }
  if (leaderboardCountdownInterval) {
    clearInterval(leaderboardCountdownInterval);
    leaderboardCountdownInterval = null;
  }
}

function advanceAfterLeaderboard() {
  if (finalResultsShown) {
    liveRankingPanel.hidden = true;
    questionTitle.focus();
    return;
  }
  clearLeaderboardAdvance();
  nextQuestionDeadline = 0;
  liveRankingPanel.hidden = true;
  leaderboardContinueBtn.disabled = true;
  questionTitle.focus();
  window.setTimeout(() => {
    leaderboardContinueBtn.disabled = false;
  }, 250);
  currentIndex++;
  loadQuestion(currentIndex);
}

function showLeaderboardPopup() {
  if (finalResultsShown) return;
  clearLeaderboardAdvance();
  liveRankingPanel.hidden = false;
  liveRankingPanel.focus();
  leaderboardContinueBtn.textContent = 'Continue';
  leaderboardContinueBtn.hidden = false;
  leaderboardCountdown.hidden = false;
  liveRankingMessage.textContent = 'Your answer is in! Positions update live as your classmates answer.';
  nextQuestionDeadline = Date.now() + leaderboardPopupDuration;
  updateLeaderboardCountdown();
  leaderboardCountdownInterval = window.setInterval(updateLeaderboardCountdown, 250);
  leaderboardAdvanceTimeout = window.setTimeout(advanceAfterLeaderboard, leaderboardPopupDuration);
}

function renderLiveRanking(players, sessionStatus) {
  if (!liveRankingList) return;
  const rows = getLiveRankingRows(players);
  const oldPositions = new Map(
    [...liveRankingList.querySelectorAll('.live-rank-row')].map((row) => [
      row.dataset.playerId,
      row.getBoundingClientRect().top
    ])
  );
  const allFinished = rows.length > 0 && rows.every((player) => {
    const progress = players[player.id]?.progress || {};
    return progress.is_completed === true || progress.status === 'COMPLETED';
  });
  const showFinalPodium = sessionStatus === 'ENDED' || allFinished;

  liveRankingList.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'live-ranking-empty';
    empty.textContent = 'Waiting for students to join the session...';
    liveRankingList.appendChild(empty);
  } else {
    rows.forEach((player, index) => {
      liveRankingList.appendChild(createLiveRankingRow(player, index + 1));
      previousLiveRanks.set(player.id, index + 1);
    });
    animateRankingChanges(oldPositions);
  }

  if (liveRankingIndicator) {
    liveRankingIndicator.textContent = showFinalPodium ? 'Final results' : 'Live updates';
  }
  if (livePodium) {
    livePodium.hidden = !showFinalPodium;
    if (showFinalPodium) {
      const shouldOpenFinalPopup = !finalResultsShown;
      finalResultsShown = true;
      clearLeaderboardAdvance();
      nextQuestionDeadline = 0;
      if (shouldOpenFinalPopup) {
        liveRankingPanel.hidden = false;
        liveRankingPanel.focus();
        liveRankingMessage.textContent = 'That is the final ranking for this session. Congratulations to our podium finishers!';
        leaderboardContinueBtn.textContent = 'Close podium';
        leaderboardContinueBtn.hidden = false;
      }
      leaderboardCountdown.hidden = true;
      renderFinalPodium(rows);
    }
    else {
      finalPodiumSignature = '';
      livePodium.replaceChildren();
    }
  }
}

function createEventId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

async function markStudentProgressCompleted() {
  if (isPracticeRetry) return;

  const now = Date.now();
  const elapsed = Math.max(0, Math.floor((now - sessionStartedAt) / 1000));
  try {
    const progressRef = ref(database, `PLAYER_PROGRESS/${userId}`);
    const transaction = await runTransaction(progressRef, (current) => {
      const progress = current || {};
      progress.sessions = progress.sessions || {};
      const session = progress.sessions[currentPin] || {};
      session.status = 'COMPLETED';
      session.is_completed = true;
      session.completed_at = now;
      session.time_taken = elapsed;
      session.score = userScore;
      session.streak = currentStreak;
      session.bestStreak = Math.max(Number(session.bestStreak) || 0, maxStreak);
      session.total_questions = Number(session.total_questions) || originalQuestions.length;
      session.last_updated = now;

      if (isRetryRound && !retryHadWrong) {
        session.retry_round_ids = session.retry_round_ids || {};
        if (!session.retry_round_ids[retryRoundId]) {
          session.retry_round_ids[retryRoundId] = true;
          session.retry_rounds_completed = (Number(session.retry_rounds_completed) || 0) + 1;
          progress.retry_rounds_completed = (Number(progress.retry_rounds_completed) || 0) + 1;
        }
      }

      progress.highest_streak = Math.max(Number(progress.highest_streak) || 0, maxStreak);
      progress.sessions[currentPin] = session;
      progress.badges = evaluateBadgeProgress(progress);
      return progress;
    });
    originalSessionCompleted = true;
    if (transaction.committed) announceBadgeUpgrades(transaction.snapshot.val()?.badges || {});

    const session = transaction.snapshot.val()?.sessions?.[currentPin] || {};
    await update(ref(database, `GAME_SESSIONS/${currentPin}/players/${userId}/progress`), {
      status: 'COMPLETED',
      is_completed: true,
      completed_at: now,
      time_taken: elapsed,
      total_questions: originalQuestions.length,
      total_attempts: Number(session.total_attempts) || 0,
      correct_attempts: Number(session.correct_attempts) || 0,
      completed_questions: Number(session.completed_questions) || 0
    });
  } catch (err) {
    console.error('Ralat menamatkan progress pelajar:', err);
  }
}

function rankPlayers(players) {
  const rows = Object.entries(players || {});
  rows.sort(([, left], [, right]) => (
      (Number(right.score) || 0) - (Number(left.score) || 0)
      || (Number(right.progress?.correct_attempts) || 0) - (Number(left.progress?.correct_attempts) || 0)
      || (Number(left.progress?.time_taken) || Number.MAX_SAFE_INTEGER)
        - (Number(right.progress?.time_taken) || Number.MAX_SAFE_INTEGER)
      || String(left.name || '').localeCompare(String(right.name || ''))
    ));
  return rows.findIndex(([playerId]) => playerId === userId) + 1;
}

function handleFinalSessionRanking(players) {
  const playerEntries = Object.values(players);
  const allFinished = playerEntries.length > 0 && playerEntries.every((player) => (
    player?.progress?.is_completed === true || player?.progress?.status === 'COMPLETED'
  ));
  if (!allFinished) return;

  const finalRank = rankPlayers(players);
  if (finalRank === 1 && !isPracticeRetry) {
    recordFirstPlace().catch((error) => console.error('Unable to save the session first-place badge:', error));
  }
  if (isPracticeRetry || !summaryDisplayed) return;
  const summaryMeta = mechanismContainer.querySelector('.game-summary-meta');
  if (summaryMeta) {
    const rankText = finalRank > 0 ? ` · Final session rank: #${finalRank}` : '';
    summaryMeta.textContent = `Best streak: ${maxStreak} · ${summaryPerfectRun ? '100% accuracy' : 'Keep practising to improve your accuracy'}${rankText}`;
  }
  if (!confettiPlayed && (summaryPerfectRun || finalRank <= 3)) {
    confettiPlayed = true;
    burstConfetti();
  }
}

async function getPlayerRanking() {
  try {
    const snapshot = await get(ref(database, `GAME_SESSIONS/${currentPin}/players`));
    const players = snapshot.val() || {};
    const playerEntries = Object.values(players);
    const allFinished = playerEntries.length > 0 && playerEntries.every((player) => (
      player?.progress?.is_completed === true || player?.progress?.status === 'COMPLETED'
    ));
    return { rank: rankPlayers(players), allFinished };
  } catch (error) {
    console.error('Unable to calculate the final session rank:', error);
    return { rank: null, allFinished: false };
  }
}

async function recordFirstPlace() {
  if (isPracticeRetry || sessionFirstPlaceRecorded) return;
  sessionFirstPlaceRecorded = true;
  const progressRef = ref(database, `PLAYER_PROGRESS/${userId}`);
  try {
    const transaction = await runTransaction(progressRef, (current) => {
      const progress = current || {};
      progress.competitive = progress.competitive || {};
      progress.competitive.first_place_sessions = progress.competitive.first_place_sessions || {};
      if (!progress.competitive.first_place_sessions[currentPin]) {
        progress.competitive.first_place_sessions[currentPin] = true;
      }
      progress.competitive.first_place_count = Object.keys(progress.competitive.first_place_sessions).length
        + Object.keys(progress.competitive.first_place_classes || {}).length;
      progress.badges = evaluateBadgeProgress(progress);
      return progress;
    });
    if (transaction.committed) announceBadgeUpgrades(transaction.snapshot.val()?.badges || {});
  } catch (error) {
    sessionFirstPlaceRecorded = false;
    throw error;
  }
}

function burstConfetti() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const context = canvas.getContext('2d');
  if (!context) {
    canvas.remove();
    return;
  }

  const scale = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  context.scale(scale, scale);
  const colors = ['#fbbf24', '#38bdf8', '#a78bfa', '#34d399', '#fb7185'];
  const particles = Array.from({ length: 110 }, () => ({
    x: window.innerWidth / 2,
    y: window.innerHeight * 0.3,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 10 - 2,
    gravity: 0.22 + Math.random() * 0.12,
    size: 3 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.18
  }));
  let frame = 0;
  const drawFrame = () => {
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles.forEach((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += particle.gravity;
      particle.rotation += particle.spin;
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.rotation);
      context.fillStyle = particle.color;
      context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 1.8);
      context.restore();
    });
    frame++;
    if (frame < 90) requestAnimationFrame(drawFrame);
    else canvas.remove();
  };
  requestAnimationFrame(drawFrame);
}

function finishGame() {
  stopCurrentMechanism();
  stopThemeMusic();
  updateMissionProgress(compiledQuestions.length);
  playGameSound('complete');
  if (isPracticeRetry) {
    clearFeedback();
    renderGameSummary(null, false);
    return;
  }

  markStudentProgressCompleted().then(async () => {
    const ranking = await getPlayerRanking();
    if (ranking.allFinished && ranking.rank === 1) {
      try {
        await recordFirstPlace();
      } catch (error) {
        console.error('Unable to save the first-place badge progress:', error);
      }
    }

    const progressSnapshot = await get(ref(database, `PLAYER_PROGRESS/${userId}/sessions/${currentPin}`))
      .catch((error) => {
        console.error('Unable to load final session accuracy:', error);
        return null;
      });
    const sessionProgress = progressSnapshot?.val() || {};
    const attempts = Number(sessionProgress.total_attempts) || 0;
    const perfectRun = attempts > 0 && Number(sessionProgress.correct_attempts) === attempts;
    summaryPerfectRun = !isRetryRound && perfectRun;
    if (summaryPerfectRun || (ranking.allFinished && ranking.rank !== null && ranking.rank <= 3)) {
      confettiPlayed = true;
      burstConfetti();
    }
    renderGameSummary(ranking.rank, perfectRun);
  }).catch((error) => {
    console.error('Unable to finish the game summary:', error);
    renderGameSummary(null, false);
  });
  clearFeedback();
}

function getCorrectAnswerText(question) {
  if (question.correct_answer !== undefined && question.correct_answer !== null) return String(question.correct_answer);
  if (question.correct_option_index !== undefined && question.options?.[Number(question.correct_option_index)] !== undefined) {
    return String(question.options[Number(question.correct_option_index)]);
  }
  if (question.correct_fix) return `Line ${question.bug_line || 'unknown'}: ${question.correct_fix}`;
  if (Array.isArray(question.correct_order)) return question.correct_order.join(' → ');
  if (Array.isArray(question.correct_items)) return question.correct_items.join(', ');
  return 'Correct answer unavailable in this question.';
}

function renderGameSummary(rank, perfectRun) {
  summaryDisplayed = true;
  mechanismContainer.replaceChildren();
  const summary = document.createElement('section');
  summary.className = 'game-summary';
  const heading = document.createElement('h1');
  heading.textContent = isPracticeRetry
    ? 'Practice Review Complete'
    : isRetryRound ? 'Recovery round complete' : '🎉 Mission complete!';
  const score = document.createElement('p');
  score.className = 'game-summary-score';
  score.textContent = isPracticeRetry
    ? `Official score remains: ${officialScore} PTS`
    : `Final score: ${userScore} PTS`;
  const performance = document.createElement('p');
  performance.className = 'game-summary-meta';
  performance.textContent = isPracticeRetry
    ? `Practice score: ${practiceScore} PTS · Official leaderboard result unchanged`
    : `Best streak: ${maxStreak} · ${perfectRun ? '100% accuracy' : 'Keep practising to improve your accuracy'}${rank ? ` · Session rank: #${rank}` : ''}`;
  summary.append(heading, score, performance);

  const review = document.createElement('section');
  review.className = 'mistake-review';
  const reviewHeading = document.createElement('h2');
  reviewHeading.textContent = 'Mistake review';
  review.appendChild(reviewHeading);

  if (!sessionMistakes.size) {
    const empty = document.createElement('p');
    empty.textContent = 'No incorrect answers to review. Excellent work!';
    review.appendChild(empty);
  } else {
    sessionMistakes.forEach((mistake) => {
      const card = document.createElement('article');
      card.className = 'mistake-review-card';
      const question = document.createElement('strong');
      question.textContent = mistake.questionData.question_text
        || mistake.questionData.instruction
        || mistake.questionData.question_template
        || 'Question';
      const answers = document.createElement('div');
      answers.className = 'mistake-review-answers';
      const submitted = document.createElement('p');
      submitted.textContent = `Your answer: ${String(mistake.submittedAnswer)}`;
      const correct = document.createElement('p');
      correct.textContent = `Correct answer: ${getCorrectAnswerText(mistake.questionData)}`;
      answers.append(submitted, correct);
      card.append(question, answers);
      review.appendChild(card);
    });
  }
  summary.appendChild(review);

  if (sessionMistakes.size && (!isRetryRound || retryHadWrong)) {
    const retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.className = 'btn btn-primary retry-missed-button';
    retryButton.textContent = 'Retry Missed Questions';
    retryButton.addEventListener('click', () => {
      const missedQuestions = [...sessionMistakes.values()].map((mistake) => mistake.questionObject);
      if (!missedQuestions.length) return;
      startThemeMusic(activeGameTheme);
      isPracticeRetry = true;
      practiceScore = 0;
      if (practiceModeBadge) practiceModeBadge.hidden = false;
      scoreDisplay.textContent = `Practice: ${practiceScore} PTS`;
      isRetryRound = true;
      retryHadWrong = false;
      retryRoundId = createEventId();
      compiledQuestions = missedQuestions;
      currentIndex = 0;
      updateMissionProgress(0);
      loadQuestion(currentIndex);
    });
    summary.appendChild(retryButton);
  } else if (isRetryRound && !retryHadWrong) {
    const recovered = document.createElement('p');
    recovered.className = 'recovery-success';
    recovered.textContent = isPracticeRetry
      ? 'All missed questions were answered correctly. Your official result was not changed.'
      : 'All missed questions were answered correctly. Never Give Up progress updated!';
    summary.appendChild(recovered);
  }

  const dashboardButton = document.createElement('a');
  dashboardButton.className = 'btn btn-outline';
  dashboardButton.href = 'student-dashboard.html';
  dashboardButton.textContent = 'Back to Dashboard';
  summary.appendChild(dashboardButton);
  mechanismContainer.appendChild(summary);
}