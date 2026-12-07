(() => {
const themeStorageKey = 'mazeprog-theme-mode';
const sessionStorageKeys = ['loggedInUser', 'userId'];

let savedTheme = 'dark';
try {
  savedTheme = localStorage.getItem(themeStorageKey) === 'light' ? 'light' : 'dark';
} catch (error) {
  console.warn('Display mode preference could not be restored.', error);
}

document.documentElement.dataset.mazeTheme = savedTheme;

const toolbarStyles = document.createElement('link');
toolbarStyles.rel = 'stylesheet';
toolbarStyles.href = 'css/site-toolbar.css';
document.head.appendChild(toolbarStyles);

const hasSidebar = Boolean(document.querySelector('.student-sidebar, .lecturer-sidebar'));
document.documentElement.dataset.mazeLayout = hasSidebar ? 'sidebar' : 'toolbar';

const toolbar = document.createElement('header');
toolbar.className = 'mazeprog-toolbar';
toolbar.setAttribute('aria-label', 'MazeProg controls');

const publicNavbar = document.querySelector('.navbar');
const publicAuthLinks = publicNavbar?.querySelector('.nav-links');
const existingBrand = document.querySelector('a.site-brand');
let currentUser = null;
let storedUserString = null;
try {
  storedUserString = localStorage.getItem('loggedInUser');
  currentUser = JSON.parse(storedUserString || 'null');
} catch (error) {
  console.warn('Current user session could not be read.', error);
}

let brand = null;
if (hasSidebar) {
  existingBrand?.remove();
} else {
  brand = existingBrand || document.createElement('a');
  brand.classList.add('mazeprog-toolbar__brand');
  brand.href = currentUser?.role === 'lecturer'
    ? 'lecturer-dashboard.html'
    : currentUser ? 'student-dashboard.html' : 'index.html';
  brand.setAttribute('aria-label', 'MazeProg home');
  if (!existingBrand) {
    const logo = document.createElement('img');
    logo.src = 'assets/mazeprog-logo.png';
    logo.alt = 'MazeProg';
    brand.appendChild(logo);
  } else {
    brand.replaceChildren(...existingBrand.querySelectorAll('img'));
    const logo = brand.querySelector('img');
    if (logo) logo.alt = 'MazeProg';
  }
}

const actions = document.createElement('div');
actions.className = 'mazeprog-toolbar__actions';

const themeButton = document.createElement('button');
themeButton.className = 'mazeprog-toolbar__button mazeprog-toolbar__theme';
themeButton.type = 'button';

function updateThemeButton(theme) {
  const nextTheme = theme === 'light' ? 'dark' : 'light';
  themeButton.innerHTML = theme === 'light'
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"></path></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>';
  themeButton.setAttribute('aria-label', `Switch to ${nextTheme} mode`);
  themeButton.title = `Switch to ${nextTheme} mode`;
  themeButton.setAttribute('aria-pressed', String(theme === 'light'));
}

updateThemeButton(savedTheme);
themeButton.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.mazeTheme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.mazeTheme = nextTheme;
  updateThemeButton(nextTheme);
  try {
    localStorage.setItem(themeStorageKey, nextTheme);
  } catch (error) {
    console.error('Display mode preference could not be saved.', error);
  }
});
actions.appendChild(themeButton);

document.querySelectorAll('[data-maze-toolbar-action]').forEach((action) => {
  actions.insertBefore(action, themeButton);
});

window.mazeprogLogout = () => {
  if (!window.confirm('Are you sure you want to log out?')) return;
  sessionStorageKeys.forEach((key) => localStorage.removeItem(key));
  window.location.href = 'login.html';
};

if (storedUserString) {
  publicAuthLinks?.remove();
} else if (publicAuthLinks) {
  [...publicAuthLinks.children].forEach((link) => {
    link.classList.add('mazeprog-toolbar__auth-link');
    actions.appendChild(link);
  });
  publicAuthLinks.remove();
}

if (brand) toolbar.appendChild(brand);
if (hasSidebar) {
  themeButton.classList.add('mazeprog-theme-fab');
  document.body.appendChild(themeButton);
} else {
  toolbar.appendChild(actions);
  if (publicNavbar && publicNavbar.childElementCount === 0) publicNavbar.remove();
  document.body.prepend(toolbar);
}
})();
