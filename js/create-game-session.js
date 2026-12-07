import { database } from "./firebase-config.js";
import { ref, set, onValue, get, update } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// DOM Elements
const createSessionForm = document.getElementById('createSessionForm');
const pinDisplay = document.getElementById('pinDisplay');
const reGenPinBtn = document.getElementById('reGenPinBtn');
const activeSessionsList = document.getElementById('activeSessionsList');
const qSetContainer = document.getElementById('qSetContainer');
const themeInputs = document.querySelectorAll('input[name="selectTheme"]');
const sessionFormHeading = document.querySelector('.session-form-panel > h2');
const cancelEditSessionBtn = document.getElementById('cancelEditSessionBtn');
const submitSessionBtn = document.getElementById('submitSessionBtn');
const pinPreviewLabel = document.querySelector('.pin-preview-label');

// Detail Modal Elements
const viewDetailModal = document.getElementById('viewDetailModal');
const closeDetailModalBtn = document.getElementById('closeDetailModalBtn');
const detailTitle = document.getElementById('detailTitle');
const detailBadge = document.getElementById('detailBadge');
const detailDifficulty = document.getElementById('detailDifficulty');
const detailPublisher = document.getElementById('detailPublisher');
const detailQuestionsList = document.getElementById('detailQuestionsList');

let currentPin = "";
let cachedQuestionBank = {};
let editingSessionPin = null;
let pendingEditQuestionSetIds = null;

// ==========================================
// 0. BACA PENGGUNA DARI LOCALSTORAGE
// ==========================================
const userString = localStorage.getItem('loggedInUser');
let currentUser = null;

if (userString) {
  currentUser = JSON.parse(userString);
  console.log("Pengguna Aktif:", currentUser);
} else {
  alert("Sila log masuk terlebih dahulu!");
  window.location.href = "login.html";
}

// Muatkan sesi secara terus jika user sah
if (currentUser) {
  loadOwnerActiveSessions();
}

// ==========================================
// 1. JANA PIN RAWAK 6-DIGIT
// ==========================================
function generatePIN() {
  currentPin = Math.floor(100000 + Math.random() * 900000).toString();
  if (pinDisplay) pinDisplay.textContent = currentPin;
}
generatePIN();
if (reGenPinBtn) reGenPinBtn.onclick = generatePIN;

if (closeDetailModalBtn) closeDetailModalBtn.onclick = () => viewDetailModal.style.display = "none";
window.onclick = (e) => {
  if (e.target === viewDetailModal) viewDetailModal.style.display = "none";
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function listValues(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value);
  if (typeof value === 'string' && value.trim()) return value.split(',').map((entry) => entry.trim()).filter(Boolean);
  return value == null || value === '' ? [] : [value];
}

const themeBadgeDetails = {
  cyberpunk: {
    label: 'CYBERPUNK',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13h6l-.5 9L19 10h-6l.5-8Z"/></svg>'
  },
  dungeon: {
    label: 'DUNGEON',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V8l3 3V6l4 4V6l4 4V4h3v17M9 21v-5h4v5m4-9h2"/></svg>'
  },
  space: {
    label: 'SPACE',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c2-1 3-2 4-4l4-7c1.7-2.5 4-4 8-5-.8 4.2-2.5 6.5-5 8l-7 4c-2 1-3 2-4 4Z"/><path d="m9 15 3 3m-6 1-3 2 2-3m9-10 2 2"/></svg>'
  },
  forest: {
    label: 'FOREST',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4C10 4 5 8 5 14a6 6 0 0 0 6 6c6 0 10-6 9-16ZM4 21c3-5 7-8 12-11"/></svg>'
  }
};

function normalizeSessionTheme(theme) {
  const normalized = String(theme || 'cyberpunk').toLowerCase();
  if (normalized === 'galaxy') return 'space';
  return Object.prototype.hasOwnProperty.call(themeBadgeDetails, normalized) ? normalized : 'cyberpunk';
}

function renderSessionThemeBadge(theme) {
  const normalized = normalizeSessionTheme(theme);
  const badge = themeBadgeDetails[normalized];
  return `<span class="session-theme-badge session-theme-badge--${normalized}">${badge.icon}<span>${badge.label}</span></span>`;
}

function applyQuestionSetSelection(setIds) {
  const ids = new Set(listValues(setIds).map(String));
  const checkboxes = document.querySelectorAll('input[name="selected_q_sets"]');
  if (!checkboxes.length && ids.size) return false;
  checkboxes.forEach((checkbox) => {
    checkbox.checked = ids.has(checkbox.value);
  });
  return true;
}

function syncSelectedThemeCard() {
  document.querySelectorAll('.theme-card').forEach((card) => {
    card.classList.toggle('selected', Boolean(card.querySelector('input[type="radio"]')?.checked));
  });
}

function beginSessionEdit(pin, session) {
  createSessionForm.reset();
  editingSessionPin = String(pin);
  pendingEditQuestionSetIds = listValues(session.question_set_ids).map(String);
  if (applyQuestionSetSelection(pendingEditQuestionSetIds)) pendingEditQuestionSetIds = null;

  document.getElementById('sessionTitle').value = session.session_title || '';
  const selectedTheme = normalizeSessionTheme(session.theme);
  themeInputs.forEach((input) => {
    input.checked = input.value === selectedTheme;
  });
  syncSelectedThemeCard();

  currentPin = String(session.game_pin || pin);
  pinDisplay.textContent = currentPin;
  pinPreviewLabel.textContent = 'Session PIN (unchanged)';
  reGenPinBtn.hidden = true;
  cancelEditSessionBtn.hidden = false;
  submitSessionBtn.textContent = 'Save Session Changes';
  sessionFormHeading.textContent = 'Edit Session Setup';
  document.getElementById('sessionTitle').focus();
}

function cancelSessionEdit() {
  editingSessionPin = null;
  pendingEditQuestionSetIds = null;
  createSessionForm.reset();
  syncSelectedThemeCard();
  reGenPinBtn.hidden = false;
  cancelEditSessionBtn.hidden = true;
  submitSessionBtn.textContent = '🚀 Launch Game Session';
  sessionFormHeading.textContent = 'New Session Setup';
  pinPreviewLabel.textContent = 'Generated Session PIN';
  generatePIN();
}

themeInputs.forEach((input) => input.addEventListener('change', syncSelectedThemeCard));
syncSelectedThemeCard();
cancelEditSessionBtn.addEventListener('click', cancelSessionEdit);

// ==========================================
// 2. DAPATKAN & RENDER QUESTION BANK
// ==========================================
const qBankRef = ref(database, 'QUESTIONS');
onValue(qBankRef, (snapshot) => {
  if (!qSetContainer) return;
  qSetContainer.innerHTML = '';
  
  if (snapshot.exists()) {
    cachedQuestionBank = snapshot.val();
    
    Object.keys(cachedQuestionBank).forEach((key) => {
      const qSet = cachedQuestionBank[key];
      const totalQs = Object.keys(qSet.items || {}).length;

      const itemDiv = document.createElement('div');
      itemDiv.className = 'question-set-row';

      const label = document.createElement('label');
      label.className = 'question-set-label';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'selected_q_sets';
      checkbox.value = qSet.question_id || key;

      const setDetails = document.createElement('div');
      const setTitle = document.createElement('strong');
      setTitle.className = 'question-set-title';
      setTitle.textContent = qSet.title || 'Untitled Set';
      const setMeta = document.createElement('small');
      setMeta.className = 'question-set-meta';
      setMeta.textContent = `${qSet.topic || 'General'} | ${totalQs} Qs | ${qSet.difficulty || 'Normal'}`;
      setDetails.append(setTitle, setMeta);
      label.append(checkbox, setDetails);

      const previewButton = document.createElement('button');
      previewButton.type = 'button';
      previewButton.className = 'view-set-btn';
      previewButton.textContent = '👁️ Preview';
      previewButton.onclick = (e) => {
        e.preventDefault();
        showSetDetails(qSet.question_id || key);
      };

      itemDiv.append(label, previewButton);
      qSetContainer.appendChild(itemDiv);
    });
    if (pendingEditQuestionSetIds !== null && applyQuestionSetSelection(pendingEditQuestionSetIds)) {
      pendingEditQuestionSetIds = null;
    }
  } else {
    qSetContainer.innerHTML = '<p style="color: #64748b; font-size: 12px;">No question sets available in Question Bank.</p>';
  }
});

// ==========================================
// 3. SHOW DETAILS MODAL
// ==========================================
function showSetDetails(setId) {
  const q = cachedQuestionBank[setId]
    || Object.values(cachedQuestionBank).find((set) => set.question_id === setId);
  if (!q) return;

  if (detailTitle) detailTitle.textContent = q.title || 'Untitled Set';
  if (detailBadge) detailBadge.textContent = q.topic || 'General';
  if (detailDifficulty) detailDifficulty.textContent = q.difficulty || 'Easy';
  if (detailPublisher) detailPublisher.textContent = q.publisher || 'MazeProg System';

  if (detailQuestionsList) {
    detailQuestionsList.innerHTML = '';

    if (q.items) {
      Object.keys(q.items).forEach((itemKey, index) => {
        const item = q.items[itemKey];
        const qDiv = document.createElement('div');
        qDiv.className = 'preview-question-card';

        const mech = String(item.mechanism || item.type || 'mcq').toLowerCase();
        const prompt = item.question_text || item.instruction || item.question || item.text || '';
        let content = `<strong>${index + 1}. [${escapeHtml(mech.toUpperCase())}]</strong>`;

        if (mech === 'mcq') {
          const options = listValues(item.options).map((option) => {
            const isCorrect = String(option) === String(item.correct_answer);
            return `<li class="preview-option${isCorrect ? ' is-correct' : ''}">${isCorrect ? '✓ ' : ''}${escapeHtml(option)}</li>`;
          }).join('');
          content += `
            <div class="preview-question-prompt">${escapeHtml(prompt)}</div>
            <ul class="preview-options">${options || '<li>No options provided.</li>'}</ul>
            <div class="preview-correct">Ans: ${escapeHtml(item.correct_answer ?? 'Not specified')}</div>
          `;
        } else if (mech === 'catch_collect') {
          const targets = listValues(item.correct_items).map((target) => `<li>${escapeHtml(target)}</li>`).join('');
          const avoidItems = listValues(item.wrong_items).map((target) => `<li>${escapeHtml(target)}</li>`).join('');
          content += `
            <div class="preview-question-prompt">${escapeHtml(prompt)}</div>
            <strong class="preview-correct">Valid targets to catch:</strong>
            <ul class="preview-targets">${targets || '<li>No valid targets provided.</li>'}</ul>
            ${avoidItems ? `<div style="margin-top: 6px;">Avoid:</div><ul class="preview-targets">${avoidItems}</ul>` : ''}
          `;
        } else if (mech === 'drag_drop') {
          const template = item.question_template || item.codeTemplate || item.code_template
            || item.code || item.question || item.text || item.question_text || item.instruction || 'No code template provided.';
          const answerTokens = listValues(item.correct_answer);
          content += `
            <pre class="preview-code">${escapeHtml(template).replace(/\[BLANK\]/gi, '___')}</pre>
            <div class="preview-correct">Correct answer tokens:</div>
            <div>${answerTokens.length
              ? answerTokens.map((token) => `<code class="preview-token">${escapeHtml(token)}</code>`).join('')
              : '<span>Not specified</span>'}
            </div>
          `;
        } else if (['bug_sniper', 'bug', 'find_bug'].includes(mech)) {
          const instruction = item.instruction || item.question_text || 'Find and fix the bug in this C++ code.';
          const code = String(item.code_snippet || item.code || '');
          const buggyLine = Number(item.bug_line);
          const numberedCode = code
            ? code.split(/\r?\n/).map((line, lineIndex) => `
            <span class="preview-code-line${lineIndex + 1 === buggyLine ? ' is-buggy' : ''}">
              <span class="preview-line-number">${lineIndex + 1}</span>${escapeHtml(line) || ' '}
            </span>
            `).join('')
            : '<span class="preview-code-line">No code snippet provided.</span>';
          content += `
            <div class="preview-question-prompt">${escapeHtml(instruction)}</div>
            <pre class="preview-code">${numberedCode}</pre>
            <div>Buggy line: <strong>${escapeHtml(item.bug_line ?? 'Not specified')}</strong></div>
            <div class="preview-correct">Correct fix: <code class="preview-correct-fix">${escapeHtml(item.correct_fix || 'Not specified')}</code></div>
          `;
        } else {
          content += `<div class="preview-question-prompt">${escapeHtml(prompt)}</div>`;
        }

        qDiv.innerHTML = content;
        detailQuestionsList.appendChild(qDiv);
      });
    }

    if (!detailQuestionsList.children.length) {
      detailQuestionsList.innerHTML = '<p class="preview-question-card">No questions in this set.</p>';
    }
  }

  if (viewDetailModal) viewDetailModal.style.display = "flex";
}

// ==========================================
// 4. SIMPAN SESI
// ==========================================
if (createSessionForm) {
  createSessionForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!currentUser) {
      alert("Sila log masuk terlebih dahulu!");
      return;
    }

    const sessionType = 'game';
    const title = document.getElementById('sessionTitle').value;

    const checkedBoxes = document.querySelectorAll('input[name="selected_q_sets"]:checked');
    if (checkedBoxes.length === 0) {
      alert("Sila tick sekurang-kurangnya SATU Question Set untuk Game Mode!");
      return;
    }
    const selectedSets = Array.from(checkedBoxes).map(cb => cb.value);
    const theme = document.querySelector('input[name="selectTheme"]:checked')?.value || 'cyberpunk';

    try {
      if (editingSessionPin) {
        await update(ref(database, `GAME_SESSIONS/${editingSessionPin}`), {
          session_type: sessionType,
          session_title: title,
          question_set_ids: selectedSets,
          theme
        });
        alert(`Session ${editingSessionPin} updated.`);
        cancelSessionEdit();
        return;
      }

      const sessionData = {
        game_pin: currentPin,
        session_type: sessionType,
        owner_id: currentUser.user_id,
        owner_name: currentUser.name || '',
        owner_email: currentUser.email || '',
        session_title: title,
        question_set_ids: selectedSets,
        theme,
        status: "WAITING",
        created_at: new Date().toISOString()
      };

      await set(ref(database, 'GAME_SESSIONS/' + currentPin), sessionData);
      alert(`Game Session Created! PIN: ${currentPin}`);
      
      const launchedPin = currentPin;
      createSessionForm.reset();
      syncSelectedThemeCard();
      generatePIN();

      window.location.href = `lecturer-session-room.html?pin=${launchedPin}`;

    } catch (err) {
      alert("Error: " + err.message);
    }
  });
}

// ==========================================
// 5. PAPARKAN SESI MILIK LECTURER INI SAHAJA
// ==========================================
function loadOwnerActiveSessions() {
  const sessionsRef = ref(database, 'GAME_SESSIONS');
  onValue(sessionsRef, (snapshot) => {
    if (!activeSessionsList) return;
    activeSessionsList.innerHTML = '';

    if (snapshot.exists()) {
      const sessions = snapshot.val();
      let hasSessions = false;

      Object.keys(sessions).forEach((pin) => {
        const session = sessions[pin];

        if (currentUser && session.owner_id === currentUser.user_id) {
          hasSessions = true;
          const countSets = listValues(session.question_set_ids).length;
          const sessionPin = String(session.game_pin || pin);

          const card = document.createElement('div');
          card.className = 'active-session-card';
          card.setAttribute('role', 'link');
          card.tabIndex = 0;
          card.setAttribute('aria-label', `Open game session ${sessionPin}`);

          card.innerHTML = `
            <div class="active-session-info">
              <div class="active-session-heading">
                <span class="session-pin-badge">${escapeHtml(sessionPin)}</span>
                <strong class="active-session-title" style="font-size: 15px; word-break: break-word;">${escapeHtml(session.session_title || 'Untitled Session')}</strong>
                ${renderSessionThemeBadge(session.theme)}
              </div>
              <div class="active-session-meta">${countSets} question set${countSets === 1 ? '' : 's'} selected</div>
            </div>
            <div class="active-session-actions">
              <button type="button" class="session-action-btn session-action-btn--edit edit-session-btn" title="Edit Session" aria-label="Edit Session">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
              </button>
              <button type="button" class="session-action-btn session-action-btn--delete delete-btn" title="Delete Session" aria-label="Delete Session">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v6m4-6v6"/></svg>
              </button>
            </div>
          `;

          card.onclick = () => {
            window.location.href = `lecturer-session-room.html?pin=${encodeURIComponent(sessionPin)}`;
          };
          card.onkeydown = (e) => {
            if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              card.click();
            }
          };

          card.querySelector('.edit-session-btn').onclick = (e) => {
            e.stopPropagation();
            beginSessionEdit(pin, session);
          };

          card.querySelector('.delete-btn').onclick = async (e) => {
            e.stopPropagation();
            if (confirm(`Delete Session PIN: ${pin}?`)) {
              try {
                const [progressSnapshot, misconceptionSnapshot] = await Promise.all([
                  get(ref(database, 'PLAYER_PROGRESS')),
                  get(ref(database, 'MISCONCEPTION_LOGS'))
                ]);
                const updates = {
                  [`GAME_SESSIONS/${pin}`]: null
                };
                const playerProgress = progressSnapshot.val() || {};
                const misconceptionLogs = misconceptionSnapshot.val() || {};

                Object.entries(playerProgress).forEach(([userId, progress]) => {
                  if (progress?.sessions?.[pin]) {
                    updates[`PLAYER_PROGRESS/${userId}/sessions/${pin}`] = null;
                  }
                });

                Object.entries(misconceptionLogs).forEach(([logId, log]) => {
                  if (String(log?.session_pin) === String(pin)) {
                    updates[`MISCONCEPTION_LOGS/${logId}`] = null;
                  }
                });

                await update(ref(database), updates);
              } catch (error) {
                console.error(`Unable to delete session ${pin} and related records:`, error);
                alert(`Unable to delete session ${pin}. Please try again.`);
              }
            }
          };

          activeSessionsList.appendChild(card);
        }
      });

      if (!hasSessions) {
        activeSessionsList.innerHTML = '<p style="color: #64748b; font-size: 13px;">No active sessions created by you.</p>';
      }
    } else {
      activeSessionsList.innerHTML = '<p style="color: #64748b; font-size: 13px;">No active sessions.</p>';
    }
  });
}