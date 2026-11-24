import { database } from "./firebase-config.js";
import { onValue, ref } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { BADGES, BADGE_TIERS, evaluateBadgeProgress } from "./badge-system.js";

const userString = localStorage.getItem('loggedInUser');
if (!userString) {
  alert('Please log in to view your badges.');
  window.location.href = 'login.html';
}

let currentUser = null;
try {
  currentUser = JSON.parse(userString || 'null');
} catch (error) {
  console.error('Unable to read the current student session:', error);
}

const userId = localStorage.getItem('userId') || currentUser?.user_id || currentUser?.uid || currentUser?.id;
if (!userId) {
  if (userString) alert('Your session is invalid. Please log in again.');
  localStorage.removeItem('loggedInUser');
  window.location.href = 'login.html';
}

const badgeCatalog = document.getElementById('badgeCatalog');
const resultsStatus = document.getElementById('badgeResultsStatus');
const searchInput = document.getElementById('badgeSearch');
const categoryFilter = document.getElementById('badgeCategoryFilter');
const earnedBadgeCount = document.getElementById('earnedBadgeCount');
const highestBadgeTier = document.getElementById('highestBadgeTier');
const remainingBadgeCount = document.getElementById('remainingBadgeCount');

const coreTopics = [
  { label: 'Basic Syntax', aliases: ['basic syntax', 'syntax'] },
  { label: 'Data Types', aliases: ['data types', 'data type'] },
  { label: 'Sequential', aliases: ['sequential'] },
  { label: 'Selection', aliases: ['selection'] },
  { label: 'Iteration', aliases: ['iteration'] }
];
const milestoneRequirements = {
  first_steps: 'Complete your first C++ session or practice round',
  dominator: 'Reach #1 in the class leaderboard or win a live-session podium',
  speed_demon: 'Average under 5 seconds per question with at least 80% accuracy',
  cpp_polymath: 'Reach 80%+ mastery in each of the five core topics'
};
let latestProgress = {};
let latestBadgeStates = evaluateBadgeProgress(latestProgress);

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function populateCategoryFilter() {
  const categories = [...new Set(BADGES.map((badge) => badge.category))].sort((a, b) => a.localeCompare(b));
  categories.forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categoryFilter.appendChild(option);
  });
}

function formatThreshold(threshold, unit) {
  const singularUnits = {
    'correct blocks': 'correct block',
    'correct slots': 'correct slot',
    'correct fixes': 'correct fix',
    'sessions': 'session',
    'perfect sessions': 'perfect session',
    'recovery rounds': 'recovery round',
    'first-place finishes': 'first-place finish',
    'answers in a streak': 'answer in a streak',
    'qualifying sessions': 'qualifying session',
    'topic mastery milestones': 'topic mastery milestone'
  };
  const label = threshold === 1 ? singularUnits[unit] || unit : unit;
  return `${threshold} ${label}`;
}

function getTierRequirement(badge, threshold) {
  return milestoneRequirements[badge.id] || `Achieve ${formatThreshold(threshold, badge.unit)}`;
}

function getProgressView(badge, state) {
  const current = Math.max(0, Number(state.current) || 0);
  const tierIndex = Number(state.tier_index);
  if (badge.id === 'cpp_polymath') {
    const masteredTopics = coreTopics.filter((topic) => {
      const mastery = getTopicMastery(latestProgress.topics, topic.aliases);
      return mastery.attempts > 0 && mastery.percent >= 80;
    }).length;
    return {
      percent: masteredTopics / coreTopics.length * 100,
      label: `${masteredTopics} / ${coreTopics.length} topics at 80%+`,
      next: masteredTopics === coreTopics.length ? 'All topics mastered' : 'Master each topic to 80%+'
    };
  }
  if (badge.thresholds.length === 1) {
    const complete = tierIndex >= 0;
    return {
      percent: complete ? 100 : Math.min(100, current / badge.thresholds[0] * 100),
      label: complete ? 'Requirement complete' : `${current} / ${formatThreshold(badge.thresholds[0], badge.unit)}`,
      next: complete ? 'Achieved' : 'Not yet earned'
    };
  }

  const nextIndex = Math.min(tierIndex + 1, badge.thresholds.length - 1);
  const start = tierIndex >= 0 ? badge.thresholds[tierIndex] : 0;
  const target = badge.thresholds[nextIndex];
  if (tierIndex >= badge.thresholds.length - 1) {
    return { percent: 100, label: `${current} ${badge.unit}`, next: 'Platinum · Max tier' };
  }
  const percent = Math.max(0, Math.min(100, (current - start) / Math.max(1, target - start) * 100));
  const nextTier = BADGE_TIERS[nextIndex];
  return {
    percent,
    label: `${current} / ${formatThreshold(target, badge.unit)}`,
    next: `${tierIndex >= 0 ? `${BADGE_TIERS[tierIndex].name} earned · ` : ''}Next: ${nextTier.name}`
  };
}

function getTopicMastery(topicProgress, aliases) {
  const matching = Object.values(topicProgress || {}).filter((topic) => aliases.includes(
    String(topic?.topic || '').trim().toLowerCase()
  ));
  const attempts = matching.reduce((total, topic) => total + (Number(topic.attempts) || 0), 0);
  const correct = matching.reduce((total, topic) => total + (Number(topic.correct) || 0), 0);
  return { attempts, percent: attempts ? Math.round(correct / attempts * 100) : 0 };
}

function createTopicChecklist() {
  const checklist = createElement('div', 'topic-checklist');
  coreTopics.forEach((topic) => {
    const mastery = getTopicMastery(latestProgress.topics, topic.aliases);
    const mastered = mastery.attempts > 0 && mastery.percent >= 80;
    const row = createElement('div', `topic-check${mastered ? ' is-mastered' : ''}`);
    row.append(
      createElement('span', '', topic.label),
      createElement('strong', '', mastery.attempts ? `${mastery.percent}%${mastered ? ' · Mastered' : ''}` : 'Try a question')
    );
    checklist.appendChild(row);
  });
  return checklist;
}

function createTierList(badge, tierIndex) {
  const list = createElement('ul', 'achievement-tiers');
  badge.thresholds.forEach((threshold, index) => {
    const tier = BADGE_TIERS[index];
    const item = createElement('li', `achievement-tier${index <= tierIndex ? ' is-earned' : ''}`);
    item.append(
      createElement('span', 'achievement-tier-symbol', tier.symbol),
      createElement('span', 'achievement-tier-copy')
    );
    const copy = item.lastElementChild;
    copy.append(
      createElement('strong', '', badge.thresholds.length === 1 ? `${tier.name} milestone` : tier.name),
      createElement('small', '', getTierRequirement(badge, threshold))
    );
    list.appendChild(item);
  });
  return list;
}

function createBadgeCard(badge) {
  const state = latestBadgeStates[badge.id] || { current: 0, tier_index: -1, unlocked: false };
  const tierIndex = Number(state.tier_index);
  const tier = tierIndex >= 0 ? BADGE_TIERS[tierIndex] : null;
  const card = createElement('article', `achievement-card${tier ? ` tier-${tier.id}` : ' is-locked'}`);
  const heading = createElement('div', 'achievement-heading');
  const emblem = createElement('span', 'achievement-emblem', tier?.symbol || '🔒');
  emblem.setAttribute('aria-hidden', 'true');
  const title = createElement('div', 'achievement-title');
  title.append(
    createElement('h2', '', badge.name),
    createElement('p', '', badge.category)
  );
  const stateLabel = createElement('span', 'achievement-state', tier ? `${tier.name} earned` : 'Locked');
  heading.append(emblem, title, stateLabel);

  const description = createElement('p', 'achievement-description', badge.description);
  const progressView = getProgressView(badge, state);
  const progressCopy = createElement('div', 'achievement-progress-copy');
  progressCopy.append(
    createElement('span', '', 'Your progress'),
    createElement('strong', '', progressView.label)
  );
  const progress = createElement('div', 'achievement-progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', `${badge.name} progress`);
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.setAttribute('aria-valuenow', String(Math.round(progressView.percent)));
  const fill = document.createElement('span');
  fill.style.width = `${progressView.percent}%`;
  progress.appendChild(fill);
  const nextStep = createElement('p', 'achievement-next', progressView.next);

  card.append(
    heading,
    description,
    progressCopy,
    progress,
    nextStep,
    createElement('p', 'achievement-how', badge.thresholds.length > 1 ? 'How to reach each tier' : 'How to earn it'),
    createTierList(badge, tierIndex)
  );
  if (badge.id === 'cpp_polymath') {
    card.appendChild(createTopicChecklist());
  }
  return card;
}

function updateSummary() {
  const unlocked = BADGES.filter((badge) => latestBadgeStates[badge.id]?.unlocked);
  const highestTierIndex = unlocked.reduce((highest, badge) => Math.max(
    highest,
    Number(latestBadgeStates[badge.id].tier_index)
  ), -1);
  earnedBadgeCount.textContent = `${unlocked.length} / ${BADGES.length}`;
  highestBadgeTier.textContent = highestTierIndex >= 0 ? BADGE_TIERS[highestTierIndex].name : 'Not earned yet';
  remainingBadgeCount.textContent = String(BADGES.length - unlocked.length);
}

function renderBadges() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const visibleBadges = BADGES.filter((badge) => (
    (!category || badge.category === category)
    && (!search || `${badge.name} ${badge.category} ${badge.description}`.toLowerCase().includes(search))
  ));
  badgeCatalog.replaceChildren();
  if (!visibleBadges.length) {
    badgeCatalog.appendChild(createElement('p', 'badge-empty', 'No badges match that search. Try another name or category.'));
  } else {
    visibleBadges.forEach((badge) => badgeCatalog.appendChild(createBadgeCard(badge)));
  }
  resultsStatus.textContent = `Showing ${visibleBadges.length} of ${BADGES.length} badges`;
  updateSummary();
}

populateCategoryFilter();
searchInput.addEventListener('input', renderBadges);
categoryFilter.addEventListener('change', renderBadges);

if (userId) {
  onValue(ref(database, `PLAYER_PROGRESS/${userId}`), (snapshot) => {
    latestProgress = snapshot.val() || {};
    latestBadgeStates = evaluateBadgeProgress(latestProgress);
    renderBadges();
  }, (error) => {
    console.error('Unable to load badge progress:', error);
    resultsStatus.textContent = 'Your badge progress could not be loaded. Please try again later.';
    badgeCatalog.replaceChildren(createElement('p', 'badge-empty', 'Badge data is unavailable right now.'));
  });
} else {
  resultsStatus.textContent = 'Please log in to view your badge progress.';
}
