export const BADGE_TIERS = [
  { id: 'bronze', name: 'Bronze', symbol: '🥉' },
  { id: 'silver', name: 'Silver', symbol: '🥈' },
  { id: 'gold', name: 'Gold', symbol: '🥇' },
  { id: 'platinum', name: 'Platinum', symbol: '💎' }
];

export const BADGES = [
  { id: 'first_steps', name: 'First Steps', category: 'Onboarding', description: 'Complete your first game session or practice module.', thresholds: [1], unit: 'session or practice round' },
  { id: 'code_arranger', name: 'Code Arranger', category: 'Drag & Drop', description: 'Arrange code blocks correctly.', thresholds: [5, 15, 30, 50], unit: 'correct blocks' },
  { id: 'syntax_solver', name: 'Syntax Solver', category: 'Fill in the Blank', description: 'Complete syntax slots correctly.', thresholds: [5, 15, 30, 50], unit: 'correct slots' },
  { id: 'bug_hunter', name: 'Bug Hunter', category: 'Bug Sniper', description: 'Identify and fix buggy C++ lines.', thresholds: [5, 15, 30, 50], unit: 'correct fixes' },
  { id: 'maze_finisher', name: 'Maze Finisher', category: 'Consistency', description: 'Complete full game sessions.', thresholds: [1, 5, 15, 30], unit: 'sessions' },
  { id: 'perfect_run', name: 'Perfect Run', category: 'Mastery', description: 'Finish sessions with 100% accuracy.', thresholds: [1, 3, 5, 10], unit: 'perfect sessions' },
  { id: 'never_give_up', name: 'Never Give Up', category: 'Resilience', description: 'Complete Retry Missed Questions rounds perfectly.', thresholds: [1, 3, 5, 10], unit: 'recovery rounds' },
  { id: 'dominator', name: 'Dominator', category: 'Competitive', description: 'Reach first place in a class ranking or live session.', thresholds: [1], unit: 'first-place finishes' },
  { id: 'unstoppable', name: 'Unstoppable', category: 'Streak', description: 'Build a streak of consecutive correct answers.', thresholds: [5, 10, 15, 25], unit: 'answers in a streak' },
  { id: 'speed_demon', name: 'Speed Demon', category: 'Efficiency', description: 'Finish a session under 5 seconds per question with at least 80% accuracy.', thresholds: [1], unit: 'qualifying sessions' },
  { id: 'cpp_polymath', name: 'C++ Polymath', category: 'Topic Mastery', description: 'Reach at least 80% mastery in all five core C++ topics.', thresholds: [1], unit: 'topic mastery milestones' }
];

const dragMechanisms = new Set(['drag_drop', 'dragdrop', 'rearrange', 'parsons']);
const blankMechanisms = new Set(['blank', 'fitb', 'fill_in_the_blank']);
const bugMechanisms = new Set(['bug', 'bug_sniper', 'find_bug']);
const coreTopics = ['basic syntax', 'data types', 'sequential', 'selection', 'iteration'];

function isCorrect(event) {
  return event && (event.is_correct === true || event.is_correct === 'true');
}

function getSessionEntries(progress) {
  return Object.entries(progress?.sessions || {}).filter(([, session]) => session && typeof session === 'object');
}

function getEvents(sessions) {
  return sessions.flatMap(([, session]) => Object.values(session.events || {}).filter(Boolean));
}

function getCoreTopicAccuracy(topics, coreTopic) {
  const entries = Object.values(topics || {}).filter((topic) => {
    const name = String(topic?.topic || '').trim().toLowerCase();
    return name === coreTopic || (coreTopic === 'basic syntax' && name === 'syntax')
      || (coreTopic === 'data types' && name === 'data type');
  });
  const attempts = entries.reduce((sum, topic) => sum + (Number(topic.attempts) || 0), 0);
  const correct = entries.reduce((sum, topic) => sum + (Number(topic.correct) || 0), 0);
  return attempts > 0 && correct / attempts >= 0.8;
}

function collectBadgeCounts(progress) {
  const sessions = getSessionEntries(progress);
  const events = getEvents(sessions);
  const completedSessions = sessions.filter(([, session]) => session.is_completed === true);
  const perfectSessions = completedSessions.filter(([, session]) => {
    const attempts = Number(session.total_attempts) || 0;
    return attempts > 0 && Number(session.correct_attempts) === attempts;
  });
  const speedDemonSessions = completedSessions.filter(([, session]) => {
    const questions = Number(session.total_questions) || 0;
    const attempts = Number(session.total_attempts) || 0;
    const correct = Number(session.correct_attempts) || 0;
    const seconds = Number(session.time_taken) || 0;
    return questions > 0 && attempts > 0 && seconds / questions < 5 && correct / attempts >= 0.8;
  });
  const longestStreak = Math.max(
    Number(progress?.highest_streak) || 0,
    Number(progress?.best_streak) || 0,
    ...sessions.map(([, session]) => Math.max(
      Number(session.bestStreak) || 0,
      Number(session.maxStreak) || 0,
      Number(session.streak) || 0
    ))
  );
  const correctlySolved = (mechanisms) => events.filter((event) => (
    isCorrect(event) && mechanisms.has(String(event.mechanism || '').toLowerCase().replace(/[\s-]+/g, '_'))
  )).length;
  const retryRounds = Math.max(
    Number(progress?.retry_rounds_completed) || 0,
    ...sessions.map(([, session]) => Number(session.retry_rounds_completed) || 0)
  );

  return {
    first_steps: completedSessions.length > 0 || Number(progress?.practice_rounds_completed) > 0 ? 1 : 0,
    code_arranger: correctlySolved(dragMechanisms),
    syntax_solver: correctlySolved(blankMechanisms),
    bug_hunter: correctlySolved(bugMechanisms),
    maze_finisher: completedSessions.length,
    perfect_run: perfectSessions.length,
    never_give_up: retryRounds,
    dominator: Number(progress?.competitive?.first_place_count) || 0,
    unstoppable: longestStreak,
    speed_demon: speedDemonSessions.length,
    cpp_polymath: coreTopics.every((topic) => getCoreTopicAccuracy(progress?.topics, topic)) ? 1 : 0
  };
}

export function evaluateBadgeProgress(progress = {}) {
  const counts = collectBadgeCounts(progress);
  return Object.fromEntries(BADGES.map((badge) => {
    const current = counts[badge.id] || 0;
    const tierIndex = badge.thresholds.reduce(
      (highest, threshold, index) => current >= threshold ? index : highest,
      -1
    );
    const nextThreshold = badge.thresholds[tierIndex + 1] ?? null;
    return [badge.id, {
      current,
      tier: tierIndex >= 0 ? BADGE_TIERS[tierIndex].id : null,
      tier_name: tierIndex >= 0 ? BADGE_TIERS[tierIndex].name : null,
      tier_index: tierIndex,
      next_threshold: nextThreshold,
      unlocked: tierIndex >= 0
    }];
  }));
}

export function getBadgeById(badgeId) {
  return BADGES.find((badge) => badge.id === badgeId) || null;
}
