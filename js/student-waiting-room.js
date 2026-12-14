import { database } from "./firebase-config.js";
import { ref, onValue, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// DOM Elements
const displayPin = document.getElementById('displayPin');
const displayTitle = document.getElementById('displayTitle');
const displayName = document.getElementById('displayName');
const displayTheme = document.getElementById('displayTheme');
const leaveRoomBtn = document.getElementById('leaveRoomBtn');

const spotifyToggle = document.getElementById('spotifyToggle');
const spotifyPanel = document.getElementById('spotifyPanel');
const spotifyClose = document.getElementById('spotifyClose');

function setSpotifyPanelOpen(open) {
  if (!spotifyToggle || !spotifyPanel) {
    throw new Error('Spotify playlist controls are missing from the waiting room.');
  }
  spotifyPanel.hidden = !open;
  spotifyToggle.setAttribute('aria-expanded', String(open));
  if (open) spotifyClose?.focus();
  else spotifyToggle.focus();
}

spotifyToggle?.addEventListener('click', () => {
  setSpotifyPanelOpen(spotifyPanel?.hidden ?? true);
});
spotifyClose?.addEventListener('click', () => setSpotifyPanelOpen(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && spotifyPanel && !spotifyPanel.hidden) {
    setSpotifyPanelOpen(false);
  }
});

// 1. DAPATKAN PIN DARI URL PARAMETER
const urlParams = new URLSearchParams(window.location.search);
const currentPin = urlParams.get('pin');

if (!currentPin) {
  alert("No Game PIN provided!");
  window.location.href = 'student-dashboard.html';
}

if (displayPin) displayPin.textContent = currentPin;

// 2. DAPATKAN DATA PELAJAR DARIPADA LOCALSTORAGE
const userString = localStorage.getItem('loggedInUser');
let currentUser = null;
const currentUserId = localStorage.getItem('userId');

if (userString) {
  currentUser = JSON.parse(userString);
  if (!currentUserId) localStorage.setItem('userId', currentUser.user_id || currentUser.uid || currentUser.id || '');
  if (displayName) displayName.textContent = currentUser.name || "Student";
} else {
  alert("Sila log masuk terlebih dahulu!");
  window.location.href = "login.html";
}

const sessionUserId = currentUserId || currentUser?.user_id || currentUser?.uid || currentUser?.id || '';

// 3. LISTEN DATA SESI DARI FIREBASE REALTIME
const sessionRef = ref(database, `GAME_SESSIONS/${currentPin}`);

onValue(sessionRef, (snapshot) => {
  if (!snapshot.exists()) {
    alert("Sesi game ini telah dipadam atau tidak wujud!");
    window.location.href = 'student-dashboard.html';
    return;
  }

  const sessionData = snapshot.val();

  if (sessionData.removed_players?.[sessionUserId] || !sessionData.players?.[sessionUserId]) {
    alert('You have been removed from this session.');
    window.location.href = 'student-dashboard.html';
    return;
  }

  if (displayTitle) displayTitle.textContent = sessionData.session_title || "Untitled Session";
  if (displayTheme) displayTheme.textContent = (sessionData.theme || "Standard").toUpperCase();

  // A. REDIRECT AUTOMATIK JIKA LECTURER MULA GAME
  if (sessionData.status === 'IN_GAME' || sessionData.status === 'IN_PROGRESS') {
    window.location.href = `student-game.html?pin=${currentPin}`;
    return;
  }

  // B. REDIRECT JIKA MOD WHITEBOARD AKTIF
  if (sessionData.status === 'WHITEBOARD_ACTIVE') {
    window.location.href = `student-whiteboard.html?pin=${currentPin}`;
    return;
  }

  // C. JIKA SESI TAMAT
  if (sessionData.status === "ENDED") {
    alert("Sesi ini telah tamat.");
    window.location.href = 'student-dashboard.html';
    return;
  }

  console.log("Menunggu pensyarah memulakan sesi...");
});

// 4. LOGIK BUTANG LEAVE ROOM
if (leaveRoomBtn) {
  leaveRoomBtn.addEventListener('click', async () => {
    if (confirm("Adakah anda pasti mahu keluar dari room ini?")) {
      try {
        if (currentUser && currentPin) {
          const userId = currentUserId || currentUser.user_id || currentUser.uid || currentUser.id;
          const playerRef = ref(database, `GAME_SESSIONS/${currentPin}/players/${userId}`);
          await remove(playerRef);
        }
        window.location.href = 'student-dashboard.html';
      } catch (error) {
        console.error("Ralat semasa keluar dari room:", error);
        window.location.href = 'student-dashboard.html';
      }
    }
  });
}