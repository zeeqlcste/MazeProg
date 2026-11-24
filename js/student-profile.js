import { database } from "./firebase-config.js";
import { ref, get, update, child, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { BADGES, BADGE_TIERS } from "./badge-system.js";

// 1. SEMAK LOG MASUK PELAJAR
const userString = localStorage.getItem('loggedInUser');
if (!userString) {
  alert("Please log in first.");
  window.location.href = "login.html";
}

const currentUser = JSON.parse(userString);
const userId = localStorage.getItem('userId') || currentUser.user_id || currentUser.uid || currentUser.id;

console.log("Logged in User ID:", userId);

// DOM Elements
const profilePreview = document.getElementById('profilePreview');
const avatarDropZone = document.getElementById('avatarDropZone');
const fileInput = document.getElementById('fileInput');

const nameInput = document.getElementById('nameInput');
const emailInput = document.getElementById('emailInput');
const facultyInput = document.getElementById('facultyInput');
const courseInput = document.getElementById('courseInput');
const classInput = document.getElementById('classInput');
const semesterInput = document.getElementById('semesterInput');

const profileForm = document.getElementById('profileForm');
const logoutBtn = document.getElementById('logoutBtn');
const badgeGallery = document.getElementById('badgeGallery');

let selectedBase64Image = "";

// 2. AMBIL DATA DARI DB (USER & STUDENT)
async function fetchAndPopulateProfile() {
  try {
    const dbRef = ref(database);

    // Read USER node
    const userSnap = await get(child(dbRef, `USER/${userId}`));
    if (userSnap.exists()) {
      const uData = userSnap.val();
      nameInput.value = uData.name || currentUser.name || "";
      emailInput.value = uData.email || currentUser.email || "";

      if (uData.profile_picture) {
        profilePreview.src = uData.profile_picture;
        selectedBase64Image = uData.profile_picture;
      }
    } else {
      nameInput.value = currentUser.name || "";
      emailInput.value = currentUser.email || "";
    }

    // Read STUDENT node
    const studentSnap = await get(child(dbRef, `STUDENT/${userId}`));
    if (studentSnap.exists()) {
      const sData = studentSnap.val();
      // ISI VALUE SECARA SOLID (Bukan placeholder)
      facultyInput.value = sData.faculty || "";
      courseInput.value = sData.course || "";
      classInput.value = sData.class || "";
      semesterInput.value = sData.semester || "";
    } else {
      console.warn("Student profile data was not found for this account:", userId);
    }

  } catch (error) {
    console.error("Unable to load profile data:", error);
  }
}

// Jalankan pengambilan data sebaik sahaja skrin sedia
fetchAndPopulateProfile();
loadBadgeGallery();

async function loadBadgeGallery() {
  if (!badgeGallery) return;
  try {
    const snapshot = await get(ref(database, `PLAYER_PROGRESS/${userId}`));
    const progress = snapshot.val() || {};
    const badgeProgress = progress.badges || {};
    const selected = new Set(Array.isArray(progress.showcase_badges) ? progress.showcase_badges : []);
    badgeGallery.replaceChildren();

    BADGES.forEach((badge) => {
      const state = badgeProgress[badge.id] || { current: 0, tier_index: -1, unlocked: false };
      const tier = BADGE_TIERS[Number(state.tier_index)];
      const card = document.createElement('label');
      card.className = `badge-gallery-card${tier ? ` tier-${tier.id}` : ' is-locked'}`;
      const emblem = document.createElement('span');
      emblem.className = 'badge-emblem';
      emblem.textContent = tier?.symbol || '🔒';
      const copy = document.createElement('span');
      copy.className = 'badge-gallery-copy';
      const title = document.createElement('strong');
      title.textContent = `${badge.name}${tier ? ` · ${tier.name}` : ''}`;
      const detail = document.createElement('small');
      const nextThreshold = badge.thresholds[Number(state.tier_index) + 1];
      detail.textContent = tier
        ? `${badge.category} · ${state.current} ${badge.unit}${nextThreshold ? ` · Next: ${nextThreshold}` : ' · Max tier'}`
        : `${badge.category} · ${state.current}/${badge.thresholds[0]} ${badge.unit}`;
      copy.append(title, detail);
      card.append(emblem, copy);

      const equip = document.createElement('input');
      equip.type = 'checkbox';
      equip.className = 'badge-equip';
      equip.checked = selected.has(badge.id);
      equip.disabled = !state.unlocked;
      equip.setAttribute('aria-label', `Show ${badge.name} in session rooms`);
      equip.addEventListener('change', async () => {
        const nextSelection = new Set(selected);
        if (equip.checked) {
          if (nextSelection.size >= 3) {
            equip.checked = false;
            alert('You can showcase up to three badges.');
            return;
          }
          nextSelection.add(badge.id);
        } else {
          nextSelection.delete(badge.id);
        }

        equip.disabled = true;
        try {
          const showcaseRef = ref(database, `PLAYER_PROGRESS/${userId}/showcase_badges`);
          if (nextSelection.size) await update(ref(database, `PLAYER_PROGRESS/${userId}`), {
            showcase_badges: [...nextSelection]
          });
          else await remove(showcaseRef);
          selected.clear();
          nextSelection.forEach((badgeId) => selected.add(badgeId));
        } catch (error) {
          equip.checked = selected.has(badge.id);
          console.error('Unable to save badge showcase selection:', error);
          alert(`Could not save your badge selection: ${error.message}`);
        } finally {
          equip.disabled = !state.unlocked;
        }
      });
      card.appendChild(equip);
      badgeGallery.appendChild(card);
    });
  } catch (error) {
    console.error('Unable to load badge gallery:', error);
    badgeGallery.textContent = 'Your badge gallery could not be loaded.';
  }
}

// 3. LOGIK GAMBAR DRAG & DROP / CLICK
if (avatarDropZone) {
  avatarDropZone.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) processImageFile(file);
  });

  avatarDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    avatarDropZone.classList.add('dragover');
  });

  avatarDropZone.addEventListener('dragleave', () => {
    avatarDropZone.classList.remove('dragover');
  });

  avatarDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    avatarDropZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      processImageFile(file);
    } else {
      alert("Please select or drop an image file.");
    }
  });
}

function processImageFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    selectedBase64Image = e.target.result;
    profilePreview.src = selectedBase64Image;
  };
  reader.readAsDataURL(file);
}

// 4. KEMASKINI PROFILE DALAM FIREBASE
profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const newName = nameInput.value.trim();
  const newFaculty = facultyInput.value.trim();
  const newCourse = courseInput.value.trim();
  const newClass = classInput.value.trim();
  const newSemester = semesterInput.value.trim();

  try {
    // Update Node USER
    const userUpdateData = { name: newName };
    if (selectedBase64Image) {
      userUpdateData.profile_picture = selectedBase64Image;
    }
    await update(ref(database, `USER/${userId}`), userUpdateData);

    // Update Node STUDENT
    await update(ref(database, `STUDENT/${userId}`), {
      faculty: newFaculty,
      course: newCourse,
      class: newClass,
      semester: newSemester,
      user_id: userId
    });

    // Update LocalStorage
    currentUser.name = newName;
    currentUser.faculty = newFaculty;
    currentUser.course = newCourse;
    currentUser.class = newClass;
    currentUser.semester = newSemester;
    if (selectedBase64Image) currentUser.profile_picture = selectedBase64Image;

    localStorage.setItem('loggedInUser', JSON.stringify(currentUser));

    alert("Your profile has been updated.");
    location.reload(); // Refresh halaman untuk paparan data terbaharu yang solid

  } catch (error) {
    console.error("Unable to save profile:", error);
    alert("Could not update your profile: " + error.message);
  }
});

if (logoutBtn) {
  logoutBtn.onclick = () => {
    if (confirm("Are you sure you want to log out?")) {
      localStorage.removeItem('loggedInUser');
      localStorage.removeItem('userId');
      window.location.href = 'login.html';
    }
  };
}