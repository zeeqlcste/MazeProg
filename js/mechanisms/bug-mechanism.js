import { playGameSound } from "../game-audio.js";

function normalizeCppCode(str) {
  return String(str ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([=+\-*\/;(){}<>])\s*/g, '$1');
}

export function renderBugSniper(container, qData, onSubmit) {
  const snippet = qData.code_snippet || "";
  const targetLine = Number(qData.bug_line) || 1;
  const correctFix = qData.correct_fix || "";

  const lines = snippet.split('\n');

  let html = `
    <div style="max-width: 550px; margin: 0 auto; text-align: left;">
      <p style="font-size: 13px; color: #94a3b8; margin-bottom: 8px;">Select the line containing the bug:</p>
      
      <div class="code-editor-box" style="background: #030712; border: 1px solid #1f2937; border-radius: 8px; padding: 12px; font-family: monospace; font-size: 13px; margin-bottom: 16px;">
  `;

  lines.forEach((lineText, index) => {
    const lineNum = index + 1;
    html += `
      <button type="button" class="code-line" data-line="${lineNum}" aria-pressed="false" style="width: 100%; padding: 4px 8px; border: 0; border-radius: 4px; background: transparent; color: inherit; cursor: pointer; display: flex; gap: 12px; text-align: left; font: inherit;">
        <span style="color: #475569; width: 20px; text-align: right; user-select: none;">${lineNum}</span>
        <span style="color: #f8fafc;">${lineText}</span>
      </button>
    `;
  });

  html += `
      </div>

      <div id="fixArea" style="display: none; margin-bottom: 16px;">
        <label for="fixInput" style="font-size: 12px; color: #38bdf8; display: block; margin-bottom: 4px;">Enter the fix for line <span id="selectedLineNum"></span>:</label>
        <input type="text" id="fixInput" placeholder="Type the corrected code..." style="width: 100%; padding: 8px 12px; background: #1e293b; color: #fff; border: 1px solid #334155; border-radius: 6px; outline: none; font-family: monospace;">
      </div>

      <button id="submitBugBtn" class="btn btn-primary" type="button" style="width: 100%; padding: 10px;" disabled>Fix the Bug!</button>
    </div>
  `;

  container.innerHTML = html;

  let selectedLine = null;
  const fixArea = container.querySelector('#fixArea');
  const editor = container.querySelector('.code-editor-box');
  const selectedLineNum = container.querySelector('#selectedLineNum');
  const fixInput = container.querySelector('#fixInput');
  const submitBtn = container.querySelector('#submitBugBtn');

  container.querySelectorAll('.code-line').forEach(lineEl => {
    lineEl.onclick = () => {
      container.querySelectorAll('.code-line').forEach(l => {
        l.style.background = 'transparent';
        l.setAttribute('aria-pressed', 'false');
      });
      lineEl.style.background = '#374151';
      lineEl.setAttribute('aria-pressed', 'true');
      
      selectedLine = parseInt(lineEl.getAttribute('data-line'));
      if (selectedLine !== targetLine && editor) {
        editor.classList.remove('bug-wrong-line-flash');
        void editor.offsetWidth;
        editor.classList.add('bug-wrong-line-flash');
        window.setTimeout(() => editor.classList.remove('bug-wrong-line-flash'), 400);
      }
      selectedLineNum.textContent = selectedLine;
      fixArea.style.display = 'block';
      submitBtn.disabled = false;
      playGameSound('select');
    };
  });

  submitBtn.onclick = () => {
    const userFix = fixInput.value.trim();
    // Semak sama ada baris betul DAN jawapan pembetulan betul
    const isCorrect = (selectedLine === targetLine)
      && (normalizeCppCode(userFix) === normalizeCppCode(correctFix));
    onSubmit(isCorrect, undefined, undefined, {
      submittedAnswer: `Line ${selectedLine}: ${userFix}`,
      selectedLine
    });
  };
}