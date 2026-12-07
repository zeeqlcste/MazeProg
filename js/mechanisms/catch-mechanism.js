import { playGameSound } from "../game-audio.js";

const catchSprites = {
  space: {
    falling: `<svg viewBox="0 0 104 62" focusable="false" aria-hidden="true">
      <path d="M4 15 43 25 25 30 7 24Z" fill="#fb923c" opacity=".8"/>
      <path d="M7 36 42 32 22 45 5 43Z" fill="#ef4444" opacity=".72"/>
      <path d="M42 13c12-9 31-5 43 7 10 10 10 20 1 27-12 9-33 5-44-7-8-9-8-20 0-27Z" fill="#475569" stroke="#fbbf24" stroke-width="2"/>
      <path d="m51 19 14 2m-19 10 26 3m-12 8 13 1" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
      <circle cx="73" cy="27" r="3" fill="#fde68a"/>
    </svg>`,
    catcher: `<svg viewBox="0 0 120 58" focusable="false" aria-hidden="true">
      <path d="m60 3 12 27 38 16-31-2-19 11-19-11-31 2 38-16Z" fill="#2563eb" stroke="#7dd3fc" stroke-width="2" stroke-linejoin="round"/>
      <path d="m60 13 8 19H52Z" fill="#bae6fd" stroke="#0c4a6e" stroke-width="2"/>
      <path d="m38 42-7 9m51-9 7 9" stroke="#fb923c" stroke-width="4" stroke-linecap="round"/>
    </svg>`
  },
  cyberpunk: {
    falling: `<svg viewBox="0 0 104 62" focusable="false" aria-hidden="true">
      <path d="m35 22-24-9 8 19-8 17 26-9m34-18 24-9-8 19 8 17-26-9" fill="#7c3aed" stroke="#c4b5fd" stroke-width="2" stroke-linejoin="round"/>
      <path d="M33 16h38l8 13-8 17H33l-8-17Z" fill="#082f49" stroke="#00f5d4" stroke-width="2"/>
      <path d="M40 23h24v16H40z" fill="#0f172a" stroke="#67e8f9" stroke-width="2"/>
      <circle cx="52" cy="31" r="4" fill="#a855f7"/>
      <path d="M17 29h8m54 0h8M52 10v6m0 32v5" stroke="#00f5d4" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    catcher: `<svg viewBox="0 0 120 58" focusable="false" aria-hidden="true">
      <path d="M19 30 31 16h58l12 14-8 17H27Z" fill="#111827" stroke="#00f5d4" stroke-width="2"/>
      <path d="M6 38 24 28l5 8-11 12Zm108 0L96 28l-5 8 11 12Z" fill="#7c3aed" stroke="#c4b5fd" stroke-width="2"/>
      <path d="M39 25h42l-7 18H46Z" fill="#164e63" stroke="#67e8f9" stroke-width="2"/>
      <path d="M48 34h24" stroke="#00f5d4" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  },
  dungeon: {
    falling: `<svg viewBox="0 0 104 62" focusable="false" aria-hidden="true">
      <path d="M29 13c-10 0-10 10 0 10v16c-10 0-10 10 0 10h46c10 0 10-10 0-10V23c10 0 10-10 0-10Z" fill="#fef3c7" stroke="#d97706" stroke-width="3"/>
      <path d="M34 22v18m36-18v18" stroke="#b45309" stroke-width="2"/>
      <path d="m52 23 7 8-7 8-7-8Z" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>
      <path d="M37 17h30m-30 28h30" stroke="#fde68a" stroke-width="2"/>
    </svg>`,
    catcher: `<svg viewBox="0 0 120 58" focusable="false" aria-hidden="true">
      <path d="M17 30c2-13 18-21 43-21s41 8 43 21l-8 7H25Z" fill="#78350f" stroke="#f59e0b" stroke-width="3"/>
      <path d="M20 32h80v17H20z" fill="#92400e" stroke="#fbbf24" stroke-width="3"/>
      <path d="M27 37h66m-55 0v9m18-9v9m18-9v9m18-9v9" stroke="#fcd34d" stroke-width="2"/>
      <path d="M54 34h12v10H54z" fill="#fbbf24" stroke="#451a03" stroke-width="2"/>
    </svg>`
  },
  forest: {
    falling: `<svg viewBox="0 0 104 62" focusable="false" aria-hidden="true">
      <path d="M52 7C39 19 22 19 18 34c-3 12 9 20 21 15 16-6 28-23 13-42Z" fill="#166534" stroke="#facc15" stroke-width="2"/>
      <path d="M25 47 67 15M38 37l-1-12m12 4 11-2m-19 20 1-10" fill="none" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="78" cy="19" r="3" fill="#fef08a"/>
      <circle cx="84" cy="39" r="2" fill="#86efac"/>
      <circle cx="27" cy="12" r="2" fill="#86efac"/>
    </svg>`,
    catcher: `<svg viewBox="0 0 120 58" focusable="false" aria-hidden="true">
      <path d="M17 22h86l-10 28H27Z" fill="#14532d" stroke="#86efac" stroke-width="3" stroke-linejoin="round"/>
      <path d="M22 29h76M25 37h70M29 45h62" stroke="#a16207" stroke-width="3" stroke-linecap="round"/>
      <path d="M31 22 39 49m18-27 2 27m21-27-6 27" stroke="#facc15" stroke-width="2"/>
      <path d="M44 17c4-8 11-10 16-10m16 10c4-8 11-10 16-10" fill="none" stroke="#4ade80" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  }
};

export function renderCatchCollect(container, qData, onSubmit) {
  const correctItems = qData.correct_items || [];
  const wrongItems = qData.wrong_items || [];
  const maxLives = 3;

  let caughtCorrectCount = 0;
  let livesRemaining = maxLives;
  let isFinished = false;
  let roundSubmitted = false;
  let fallInterval = null;
  let spawnTimeout = null;
  let activeItem = null;

  let html = `
    <div style="text-align: center; max-width: 500px; margin: 0 auto;">
      <p style="font-size: 13px; color: #10b981; margin-bottom: 8px;">
        Catch the code items that best fit the challenge above.
      </p>
      <p id="catchScore" style="font-size: 12px; color: #94a3b8; margin-bottom: 12px;">
        Caught: 0 / ${correctItems.length}
      </p>
      <p id="catchLives" class="catch-lives" role="img" aria-label="3 lives remaining" style="font-size: 14px; color: #fca5a5; margin-bottom: 8px;">
        Lives: <span class="catch-hearts" aria-hidden="true">♥♥♥</span>
      </p>
      <p id="catchMessage" role="status" aria-live="polite" style="min-height: 20px; font-size: 12px; color: #cbd5e1; margin-bottom: 8px;">
        Avoid catching incorrect items!
      </p>

      <div id="catchArena" class="catch-arena" style="position: relative; width: 100%; height: 260px; background: #030712; border: 2px solid #1f2937; border-radius: 12px; overflow: hidden; margin-bottom: 12px;">
        <div id="basket" class="catch-basket" aria-hidden="true"></div>
      </div>

      <button id="finishCatchBtn" class="btn btn-primary" type="button" style="width: 100%; padding: 10px;" disabled>Finish Round</button>
    </div>
  `;

  container.innerHTML = html;

  const arena = container.querySelector('#catchArena');
  const basket = container.querySelector('#basket');
  const catchScore = container.querySelector('#catchScore');
  const catchLives = container.querySelector('#catchLives');
  const catchMessage = container.querySelector('#catchMessage');
  const finishBtn = container.querySelector('#finishCatchBtn');
  const themeName = document.body.dataset.gameTheme;
  const activeTheme = Object.prototype.hasOwnProperty.call(catchSprites, themeName)
    ? themeName
    : 'cyberpunk';
  const activeSprites = catchSprites[activeTheme];

  basket.classList.add(`catch-basket--${activeTheme}`);
  basket.innerHTML = `<span class="catch-beam"></span>${activeSprites.catcher}`;

  function moveBasket(clientX) {
    const rect = arena.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width - basket.offsetWidth, clientX - rect.left - basket.offsetWidth / 2));
    basket.style.left = `${x}px`;
  }

  basket.style.left = `${Math.max(0, (arena.clientWidth - basket.offsetWidth) / 2)}px`;
  arena.addEventListener('pointermove', (event) => moveBasket(event.clientX));

  // Gabungkan item & Mula Hujan Item
  const allFallingItems = [
    ...correctItems.map(val => ({ text: val, isCorrect: true })),
    ...wrongItems.map(val => ({ text: val, isCorrect: false }))
  ].sort(() => Math.random() - 0.5);

  let currentItemIdx = 0;

  function updateScore() {
    catchScore.textContent = `Caught: ${caughtCorrectCount} / ${correctItems.length}`;
    if (currentItemIdx >= allFallingItems.length) {
      finishBtn.disabled = false;
    }
  }

  function updateLives() {
    const hearts = `${'♥'.repeat(livesRemaining)}${'♡'.repeat(maxLives - livesRemaining)}`;
    catchLives.querySelector('span').textContent = hearts;
    catchLives.setAttribute('aria-label', `${livesRemaining} ${livesRemaining === 1 ? 'life' : 'lives'} remaining`);
  }

  function stopFallingItems() {
    if (fallInterval) {
      clearInterval(fallInterval);
      fallInterval = null;
    }
    if (spawnTimeout) {
      clearTimeout(spawnTimeout);
      spawnTimeout = null;
    }
    if (activeItem) {
      activeItem.remove();
      activeItem = null;
    }
  }

  function scheduleNextItem() {
    spawnTimeout = setTimeout(() => {
      spawnTimeout = null;
      spawnItem();
    }, 600);
  }

  function finishRound() {
    if (roundSubmitted) return;
    roundSubmitted = true;
    isFinished = true;
    stopFallingItems();
    finishBtn.disabled = true;
    const isWin = livesRemaining > 0 && caughtCorrectCount >= Math.ceil(correctItems.length * 0.7);
    onSubmit(isWin, undefined, undefined, {
      correctCount: caughtCorrectCount,
      totalCorrect: correctItems.length,
      livesRemaining,
      roundComplete: true,
      submittedAnswer: `Caught ${caughtCorrectCount}/${correctItems.length} correct items with ${livesRemaining} lives remaining`
    });
  }

  function spawnItem() {
    if (isFinished) return;

    if (currentItemIdx >= allFallingItems.length) {
      isFinished = true;
      finishBtn.disabled = false;
      return;
    }

    const itemData = allFallingItems[currentItemIdx];
    currentItemIdx++;

    const itemEl = document.createElement('div');
    itemEl.className = `catch-item catch-item--${activeTheme}`;
    itemEl.innerHTML = `<span class="catch-sprite">${activeSprites.falling}</span><span class="catch-answer"></span>`;
    itemEl.querySelector('.catch-answer').textContent = String(itemData.text ?? '');
    itemEl.style.top = '0px';
    arena.appendChild(itemEl);
    const maxLeft = Math.max(0, arena.clientWidth - itemEl.offsetWidth);
    itemEl.style.left = `${Math.floor(Math.random() * (maxLeft + 1))}px`;
    activeItem = itemEl;

    let topPos = 0;
    fallInterval = setInterval(() => {
      topPos += 3;
      itemEl.style.top = `${topPos}px`;

      const basketLeft = Number.parseFloat(basket.style.left) || 0;
      const itemLeft = Number.parseFloat(itemEl.style.left) || itemEl.offsetLeft;
      const basketTop = basket.offsetTop;
      const isOverlapping = itemLeft + itemEl.offsetWidth >= basketLeft
        && itemLeft <= basketLeft + basket.offsetWidth;

      if (topPos + itemEl.offsetHeight >= basketTop && topPos <= basketTop + basket.offsetHeight && isOverlapping) {
        clearInterval(fallInterval);
        fallInterval = null;
        itemEl.classList.add('is-collected', itemData.isCorrect ? 'is-correct-catch' : 'is-wrong-catch');
        basket.classList.remove('is-catching');
        void basket.offsetWidth;
        basket.classList.add('is-catching');
        window.setTimeout(() => itemEl.remove(), 300);
        window.setTimeout(() => basket.classList.remove('is-catching'), 320);
        if (itemData.isCorrect) {
          caughtCorrectCount++;
          catchMessage.textContent = 'Nice catch! Keep it up!';
        } else {
          livesRemaining = Math.max(0, livesRemaining - 1);
          updateLives();
          if (livesRemaining > 0) playGameSound('incorrect');
          catchMessage.textContent = livesRemaining > 0
            ? `Wrong item! You lost a life. ${livesRemaining} ${livesRemaining === 1 ? 'life' : 'lives'} left.`
            : 'No lives left! Round over.';
        }
        if (itemData.isCorrect) playGameSound('catch');
        updateScore();
        activeItem = null;
        if (livesRemaining === 0) {
          finishRound();
          return;
        }
        scheduleNextItem();
        return;
      }

      if (topPos > arena.clientHeight) {
        clearInterval(fallInterval);
        fallInterval = null;
        itemEl.remove();
        activeItem = null;
        scheduleNextItem();
      }
    }, 30);
  }

  spawnItem();

  finishBtn.onclick = finishRound;

  return () => {
    isFinished = true;
    stopFallingItems();
  };
}