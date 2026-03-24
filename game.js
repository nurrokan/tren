/* game.js – fully fixed & cleaned version with SOUNDS & FONTS */
"use strict";

const DAYS = [
  { id: 0, label: "الإثنين"  },
  { id: 1, label: "الثلاثاء" },
  { id: 2, label: "الأربعاء" },
  { id: 3, label: "الخميس"   },
  { id: 4, label: "الجمعة"   },
  { id: 5, label: "السبت"    },
  { id: 6, label: "الأحد"    }
];

const SAVE_KEY   = "week_train_game_v3";
const MAX_LIVES  = 5;
const START_LIVES = 3;

/* ── DOM refs ────────────────────────────────────────── */
const app           = document.getElementById("app");
const shelf         = document.getElementById("shelf");
const slotsRow      = document.getElementById("slotsRow");
const toastEl       = document.getElementById("toast");
const confettiEl    = document.getElementById("confetti");
const trainEl       = document.getElementById("train");

const scoreValue    = document.getElementById("scoreValue");
const coinsValue    = document.getElementById("coinsValue");
const livesValue    = document.getElementById("livesValue");
const streakValue   = document.getElementById("streakValue");
const bestValue     = document.getElementById("bestValue");
const progressText  = document.getElementById("progressText");
const progressFill  = document.getElementById("progressFill");

const checkBtn      = document.getElementById("checkBtn");
const helpBtn       = document.getElementById("helpBtn");
const shuffleBtn    = document.getElementById("shuffleBtn");
const resetBtn      = document.getElementById("resetBtn");
const soundBtn      = document.getElementById("soundBtn");
const shopBtn       = document.getElementById("shopBtn");

const startScreen   = document.getElementById("startScreen");
const resultScreen  = document.getElementById("resultScreen");
const shopModal     = document.getElementById("shopModal");
const resultTitle   = document.getElementById("resultTitle");
const resultMessage = document.getElementById("resultMessage");
const resultStars   = document.getElementById("resultStars");
const resultScore   = document.getElementById("resultScore");
const resultCoins   = document.getElementById("resultCoins");
const resultStreak  = document.getElementById("resultStreak");
const resultBest    = document.getElementById("resultBest");

/* ── State ───────────────────────────────────────────── */
let state = {
  score: 0, bestScore: 0, coins: 0,
  lives: START_LIVES, streak: 0,
  roundSolved: false, muted: false,
  started: false, checking: false
};

/* ── Drag state ──────────────────────────────────────── */
let drag = {
  card: null, pointerId: null,
  offsetX: 0, offsetY: 0,
  originSlot: null,
  originShelfPos: null
};

/* ── Audio ───────────────────────────────────────────── */
let audioCtx = null;
let engineGain = null;
let engineSource = null;
let bgMusic = null;

/* ===================================================
   SOUND EFFECTS HELPER
   =================================================== */
function playSoundEffect(filename, volume = 0.4) {
  if (state.muted) return Promise.resolve();
  
  return new Promise((resolve) => {
    const audio = new Audio(`sounds/${filename}`);
    audio.volume = volume;
    audio.play().catch(e => console.log("Audio play failed:", e));
    audio.onended = () => resolve();
  });
}

function playRandomSuccessSound() {
  if (state.muted) return;
  const sounds = ["ahsent_female.mp3", "ahsent_male.mp3", "rai_female.mp3", "rai_male.mp3"];
  const randomSound = sounds[Math.floor(Math.random() * sounds.length)];
  playSoundEffect(randomSound, 0.5);
}

/* ===================================================
   PERSISTENCE
   =================================================== */
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    state.bestScore = s.bestScore || 0;
    state.coins     = s.coins     || 0;
    state.muted     = !!s.muted;
  } catch (_) {}
}
function saveState() {
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    bestScore: state.bestScore,
    coins:     state.coins,
    muted:     state.muted
  }));
}

/* ===================================================
   UTILITIES
   =================================================== */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getShelfPositions() {
  const rect   = shelf.getBoundingClientRect();
  const cardW  = Math.min(220, Math.max(130, rect.width  * 0.16));
  const cardH  = Math.min(92,  Math.max(76,  rect.height * 0.34));
  const cols   = 4, rows = 2;
  const gapX   = Math.max(8,  (rect.width  - cols * cardW) / (cols + 1));
  const gapY   = Math.max(8,  (rect.height - rows * cardH) / (rows + 1));
  const positions = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      positions.push({ left: Math.round(gapX + c * (cardW + gapX)),
                        top:  Math.round(gapY + r * (cardH + gapY)) });
  return positions.slice(0, 7);
}

function getSlot(index) {
  return [...document.querySelectorAll(".drop-slot")]
         .find(s => Number(s.dataset.index) === index) || null;
}

function placedCount() {
  return [...document.querySelectorAll(".drop-slot")]
         .filter(s => s.dataset.dayId !== "").length;
}

/* ===================================================
   UI REFRESH
   =================================================== */
function refreshUI() {
  scoreValue.textContent  = state.score;
  coinsValue.textContent  = state.coins;
  livesValue.textContent  = "❤️".repeat(state.lives) +
                             "🖤".repeat(Math.max(0, MAX_LIVES - state.lives));
  streakValue.textContent = state.streak;
  bestValue.textContent   = state.bestScore;

  const done = placedCount();
  progressText.textContent    = `${done} / 7`;
  progressFill.style.width    = `${(done / 7) * 100}%`;

  const busy = state.checking || !state.started || state.roundSolved;
  checkBtn.disabled  = done !== 7 || busy;
  helpBtn.disabled   = busy;
  shuffleBtn.disabled= busy;
  resetBtn.disabled  = !state.started;
  shopBtn.disabled   = busy;

  soundBtn.textContent = state.muted ? "🔇 صوت" : "🔊 صوت";
  saveState();
}

function showToast(msg, ms = 1800) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove("show"), ms);
}

function spawnFloating(text, x, y, color = "#fff") {
  const el = document.createElement("div");
  el.className = "floating";
  el.textContent = text;
  el.style.cssText = `left:${x}px;top:${y}px;color:${color};font-size:1.1rem;`;
  app.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

function spawnSparks(targetEl, color = "#fff79a") {
  const rect = targetEl.getBoundingClientRect();
  for (let i = 0; i < 10; i++) {
    const s = document.createElement("div");
    s.className = "spark";
    s.style.left       = (rect.left + rect.width  / 2) + "px";
    s.style.top        = (rect.top  + rect.height / 2) + "px";
    s.style.background = i % 2 ? color : "#ffffff";
    s.style.setProperty("--dx", `${Math.random() * 90 - 45}px`);
    s.style.setProperty("--dy", `${Math.random() * 80 - 40}px`);
    app.appendChild(s);
    setTimeout(() => s.remove(), 620);
  }
}

function burstConfetti(count = 80) {
  const colors = ["#ff5c7a","#ffd166","#06d6a0","#4cc9f0","#9b5de5","#ffffff"];
  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    p.className = "confetti-piece";
    p.style.left = Math.random() * 100 + "vw";
    p.style.top  = (-10 - Math.random() * 20) + "vh";
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.transform  = `rotate(${Math.random() * 360}deg)`;
    p.style.animationDuration = `${2.6 + Math.random() * 2.2}s`;
    p.style.animationDelay    = `${Math.random() * .5}s`;
    confettiEl.appendChild(p);
    setTimeout(() => p.remove(), 5400);
  }
}

function computeStars() {
  if (state.lives >= 3 && state.streak >= 1) return 3;
  if (state.lives >= 1) return 2;
  return 1;
}

/* ===================================================
   AUDIO
   =================================================== */
function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  const bufferSize = audioCtx.sampleRate * 2;
  const nb  = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const out = nb.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;

  engineSource = audioCtx.createBufferSource();
  engineSource.buffer = nb;
  engineSource.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 130;

  engineGain = audioCtx.createGain();
  engineGain.gain.value = 0;

  engineSource.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(audioCtx.destination);
  engineSource.start();

  setInterval(() => {
    if (!audioCtx || !engineGain || state.muted || engineGain.gain.value < 0.01) return;
    const now = audioCtx.currentTime;
    engineGain.gain.cancelScheduledValues(now);
    engineGain.gain.setTargetAtTime(.10, now, .04);
    engineGain.gain.setTargetAtTime(.03, now + .15, .07);
  }, 480);
}

function startBgMusic() {
  if (state.muted || bgMusic) return;
  bgMusic = new Audio("sounds/stop.mp3");
  bgMusic.loop = true;
  bgMusic.volume = 0.15;
  bgMusic.play().catch(e => console.log("BG music play failed:", e));
}

function stopBgMusic() {
  if (bgMusic) {
    bgMusic.pause();
    bgMusic.currentTime = 0;
    bgMusic = null;
  }
}

function ensureAudio() {
  if (!audioCtx) initAudio();
  if (audioCtx?.state === "suspended") audioCtx.resume();
}

function playTone(freq = 440, dur = .15, type = "sine", vol = .07) {
  if (state.muted) return;
  ensureAudio();
  const osc = audioCtx.createOscillator();
  const g   = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + dur);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + dur);
}

function playPickupSound(ok = true) {
  if (ok) {
    playSoundEffect("dogru.mp3", 0.4);
  } else {
    playSoundEffect("yanliscevap.mp3", 0.5);
  }
}

function playSuccessSound() {
  playRandomSuccessSound();
}

function playFailSound() {
  playSoundEffect("yanliscevap.mp3", 0.5);
}

function playHorn() {
  if (state.muted) return;
  playSoundEffect("geliyor.mp3", 0.5);
}

function playTrainDepartSound() {
  if (state.muted) return;
  playSoundEffect("tren_gecis.mp3", 0.6);
}

function setEngineRunning(on) {
  if (!engineGain) return;
  ensureAudio();
  const now = audioCtx.currentTime;
  engineGain.gain.cancelScheduledValues(now);
  engineGain.gain.setTargetAtTime(
    (on && !state.muted) ? 0.055 : 0.0001, now, 0.16
  );
}

function speakDays() {
  if (state.muted || !("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(
    "الإثنين، الثلاثاء، الأربعاء، الخميس، الجمعة، السبت، الأحد"
  );
  utter.lang = "ar-SA";
  utter.rate = 0.9;
  utter.pitch = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

/* ===================================================
   CARD / SLOT CREATION
   =================================================== */
function createSlots() {
  slotsRow.innerHTML = "";
  for (let i = 0; i < DAYS.length; i++) {
    const slot = document.createElement("div");
    slot.className = "drop-slot";
    slot.dataset.index = i;
    slot.dataset.dayId = "";
    slot.dataset.locked = "0";
    slot.innerHTML = `
      <div class="slot-num">${i + 1}</div>
      <div class="slot-mark"></div>
      <div class="w-left"></div>
      <div class="w-right"></div>
      <div class="coupler"></div>
    `;
    slotsRow.appendChild(slot);
  }
}

function createCard(day) {
  const card = document.createElement("div");
  card.className = "day-card";
  card.textContent = day.label;
  card.dataset.dayId = day.id;
  card.dataset.slot  = "";
  card.dataset.shelfPos = "";
  card.addEventListener("pointerdown", onPointerDown);
  return card;
}

function buildCardsRandom() {
  shelf.querySelectorAll(".day-card").forEach(el => el.remove());
  const shuffledDays = shuffle(DAYS);
  const positions    = shuffle(getShelfPositions());
  shuffledDays.forEach((day, i) => {
    const card = createCard(day);
    shelf.appendChild(card);
    setCardToShelf(card, positions[i], i);
  });
  refreshUI();
  setTimeout(() => {
    shelf.querySelectorAll(".day-card").forEach(c => c.classList.add("pulse"));
    setTimeout(() =>
      shelf.querySelectorAll(".day-card").forEach(c => c.classList.remove("pulse")), 660);
  }, 80);
}

/* ===================================================
   CARD PLACEMENT
   =================================================== */
function placeCardIntoSlot(card, slotIndex, withFx = true) {
  const slot = getSlot(slotIndex);
  if (!slot || slot.dataset.locked === "1") return false;

  const prevSlotIndex = card.dataset.slot !== "" ? Number(card.dataset.slot) : null;

  const existing = slot.querySelector(".day-card");
  if (existing && existing !== card) {
    if (existing.classList.contains("locked")) return false;
    if (prevSlotIndex !== null) {
      const prevSlot = getSlot(prevSlotIndex);
      if (prevSlot) {
        prevSlot.appendChild(existing);
        prevSlot.dataset.dayId = existing.dataset.dayId;
        prevSlot.classList.add("filled");
        prevSlot.classList.remove("correct-slot", "wrong-slot", "show-mark");
        prevSlot.querySelector(".slot-mark").textContent = "";
        existing.dataset.slot = prevSlotIndex;
        existing.style.cssText +=
          ";position:relative;left:auto;top:auto;width:100%;height:100%;";
      }
    } else {
      moveCardBackToShelf(existing);
    }
  }

  if (prevSlotIndex !== null) {
    const prevSlot = getSlot(prevSlotIndex);
    if (prevSlot && prevSlot !== slot) {
      prevSlot.dataset.dayId = "";
      prevSlot.dataset.locked = "0";
      prevSlot.classList.remove("filled", "correct-slot", "wrong-slot", "show-mark");
      prevSlot.querySelector(".slot-mark").textContent = "";
    }
  }

  slot.appendChild(card);
  slot.dataset.dayId  = card.dataset.dayId;
  slot.dataset.locked = "0";
  slot.classList.add("filled");
  slot.classList.remove("correct-slot", "wrong-slot", "show-mark");
  slot.querySelector(".slot-mark").textContent = "";

  card.dataset.slot     = slotIndex;
  card.dataset.shelfPos = "";
  card.style.position   = "relative";
  card.style.left       = "auto";
  card.style.top        = "auto";
  card.style.width      = "100%";
  card.style.height     = "100%";
  card.style.transform  = "";

  if (withFx) {
    card.classList.add("bounce");
    setTimeout(() => card.classList.remove("bounce"), 560);
    playPickupSound(true);
    spawnSparks(slot);
  }

  refreshUI();
  return true;
}

function getFreeShelfPositions() {
  const all  = getShelfPositions();
  const used = new Set(
    [...shelf.querySelectorAll(".day-card")]
      .map(c => c.dataset.shelfPos).filter(v => v !== "").map(Number)
  );
  return all.map((p, i) => ({ p, i })).filter(item => !used.has(item.i));
}

function setCardToShelf(card, pos, posIndex = null) {
  const prevSlotIndex = card.dataset.slot !== "" ? Number(card.dataset.slot) : null;
  if (prevSlotIndex !== null) {
    const s = getSlot(prevSlotIndex);
    if (s) {
      s.dataset.dayId  = "";
      s.dataset.locked = "0";
      s.classList.remove("filled", "correct-slot", "wrong-slot", "show-mark");
      s.querySelector(".slot-mark").textContent = "";
    }
  }
  card.dataset.slot     = "";
  card.dataset.shelfPos = posIndex !== null ? posIndex : "";
  card.classList.remove("locked");
  card.style.position   = "absolute";
  card.style.left       = pos.left + "px";
  card.style.top        = pos.top  + "px";
  card.style.width      = "";
  card.style.height     = "";
  card.style.transform  = "";
  if (card.parentElement !== shelf) shelf.appendChild(card);
}

function moveCardBackToShelf(card) {
  const free = getFreeShelfPositions();
  const pick = free[Math.floor(Math.random() * free.length)]
             || { p: { left: 20, top: 20 }, i: 0 };
  setCardToShelf(card, pick.p, pick.i);
  refreshUI();
}

/* ===================================================
   GAME FLOW - DÜZELTİLMİŞ TREN ANİMASYONLARI
   =================================================== */
function animateTrainEntrance() {
  return new Promise((resolve) => {
    // Treni ekran dışına (sol) al
    trainEl.style.transition = "none";
    trainEl.style.transform = "translateX(-100%)";
    
    // Önce sesi başlat
    playHorn();
    
    setTimeout(() => {
      // Treni yavaşça içeri al
      trainEl.style.transition = "transform 2.5s cubic-bezier(0.32, 0.01, 0.2, 1)";
      trainEl.style.transform = "translateX(0)";
      setTimeout(resolve, 2600);
    }, 200);
  });
}

function animateTrainExit() {
  return new Promise((resolve) => {
    // Tren çıkış sesini başlat
    playTrainDepartSound();
    
    // Treni sağa doğru hareket ettir
    trainEl.style.transition = "transform 2.2s cubic-bezier(0.32, 0.01, 0.2, 1)";
    trainEl.style.transform = "translateX(120%)";
    
    setTimeout(resolve, 2300);
  });
}

function startGame() {
  ensureAudio();
  state.started     = true;
  state.score       = 0;
  state.lives       = START_LIVES;
  state.streak      = 0;
  state.roundSolved = false;
  state.checking    = false;

  startScreen.classList.remove("show");
  resultScreen.classList.remove("show");
  createSlots();
  buildCardsRandom();
  
  // Tren giriş animasyonu (önce ses, sonra tren)
  animateTrainEntrance().then(() => {
    setEngineRunning(true);
    startBgMusic();
  });
  
  refreshUI();
  showToast("رتّب الأيام من اليمين إلى اليسار ثم اضغط ✅ تحقّق");
}

function resetRound() {
  if (!state.started) return;
  
  // Önce varsa arka plan müziğini durdur
  stopBgMusic();
  setEngineRunning(false);
  
  state.score       = 0;
  state.lives       = START_LIVES;
  state.streak      = 0;
  state.roundSolved = false;
  state.checking    = false;

  resultScreen.classList.remove("show");
  
  // Treni sıfırla ve yeniden konumlandır
  trainEl.style.transition = "none";
  trainEl.style.transform = "translateX(-100%)";
  
  setTimeout(() => {
    createSlots();
    buildCardsRandom();
    
    // Tren giriş animasyonu
    animateTrainEntrance().then(() => {
      setEngineRunning(true);
      startBgMusic();
    });
  }, 50);
  
  refreshUI();
  showToast("تمت إعادة الجولة!");
}

function closeAllMarks() {
  document.querySelectorAll(".drop-slot").forEach(slot => {
    slot.classList.remove("correct-slot", "wrong-slot", "show-mark");
    slot.querySelector(".slot-mark").textContent = "";
  });
}

function markSlot(slot, ok) {
  const mark = slot.querySelector(".slot-mark");
  if (ok) {
    slot.classList.remove("wrong-slot");
    slot.classList.add("correct-slot", "show-mark");
    mark.textContent = "✔";
  } else {
    slot.classList.remove("correct-slot");
    slot.classList.add("wrong-slot", "show-mark");
    mark.textContent = "✘";
  }
}

function checkRound() {
  if (placedCount() !== 7 || state.checking || state.roundSolved) return;
  state.checking = true;
  closeAllMarks();

  let correct = 0, wrong = 0, newlyLocked = 0;

  document.querySelectorAll(".drop-slot").forEach((slot, index) => {
    const dayId    = Number(slot.dataset.dayId);
    const card     = slot.querySelector(".day-card");
    const isLocked = slot.dataset.locked === "1";

    if (dayId === index) {
      correct++;
      markSlot(slot, true);
      if (!isLocked && card) {
        slot.dataset.locked = "1";
        newlyLocked++;
        card.classList.add("locked");
        state.score += 15;
      }
    } else {
      wrong++;
      markSlot(slot, false);
      state.score = Math.max(0, state.score - 4);
      if (card) card.classList.add("wrong-glow");
    }
  });

  if (wrong === 0) {
    state.streak += 1;
    const bonus    = 30 + state.lives * 5;
    const coinGain = 10 + correct * 2;
    state.score   += bonus;
    state.coins   += coinGain;
    state.bestScore = Math.max(state.bestScore, state.score);
    refreshUI();
    playSuccessSound();
    burstConfetti(110);
    showToast(`ممتاز! +${bonus} نقطة  +${coinGain} عملة 🎉`);
    setTimeout(winRound, 900);
    return;
  }

  state.streak = 0;
  state.lives  = Math.max(0, state.lives - wrong);
  state.coins += newlyLocked * 2;
  refreshUI();
  playFailSound();
  showToast(`✔ صحيح: ${correct}   ✘ خطأ: ${wrong}`);

  if (state.lives <= 0) {
    setTimeout(() => gameOver(correct, wrong), 900);
    return;
  }

  setTimeout(() => {
    document.querySelectorAll(".drop-slot").forEach(slot => {
      if (!slot.dataset.dayId) return;
      if (slot.dataset.locked === "1") {
        slot.classList.remove("show-mark");
        slot.querySelector(".slot-mark").textContent = "";
        return;
      }
      const card = slot.querySelector(".day-card");
      slot.dataset.dayId = "";
      slot.classList.remove("filled", "wrong-slot", "show-mark");
      slot.querySelector(".slot-mark").textContent = "";
      if (card) { card.classList.remove("wrong-glow"); moveCardBackToShelf(card); }
    });
    state.checking = false;
    refreshUI();
  }, 1400);
}

async function winRound() {
  state.roundSolved = true;
  state.checking    = false;
  state.bestScore   = Math.max(state.bestScore, state.score);
  refreshUI();
  
  // Arka plan müziğini ve motor sesini durdur
  stopBgMusic();
  setEngineRunning(false);
  
  // Tren çıkış animasyonu
  await animateTrainExit();
  
  // Treni sıfırla (bir sonraki tur için)
  trainEl.style.transition = "none";
  trainEl.style.transform = "";
  
  speakDays();

  const stars = computeStars();
  resultTitle.textContent   = "أحسنت! 🎉";
  resultMessage.textContent = "رتّبت أيام الأسبوع بالترتيب الصحيح من اليمين إلى اليسار.";
  resultStars.textContent   = "⭐️".repeat(stars) + "☆".repeat(3 - stars);
  resultScore.textContent   = state.score;
  resultCoins.textContent   = state.coins;
  resultStreak.textContent  = state.streak;
  resultBest.textContent    = state.bestScore;
  resultScreen.classList.add("show");
}

async function gameOver(correct, wrong) {
  state.roundSolved = true;
  state.checking    = false;
  
  // Sesleri durdur
  setEngineRunning(false);
  stopBgMusic();
  
  // Tren çıkış animasyonu
  await animateTrainExit();
  
  // Treni sıfırla
  trainEl.style.transition = "none";
  trainEl.style.transform = "";
  
  refreshUI();

  resultTitle.textContent   = "انتهت الجولة 😢";
  resultMessage.textContent = `صحيح: ${correct} | خطأ: ${wrong}. حاول مجدداً!`;
  resultStars.textContent   = "⭐️☆☆";
  resultScore.textContent   = state.score;
  resultCoins.textContent   = state.coins;
  resultStreak.textContent  = state.streak;
  resultBest.textContent    = state.bestScore;
  resultScreen.classList.add("show");
}

/* ===================================================
   HINT / SHOP
   =================================================== */
function showQuickHint() {
  if (state.roundSolved || state.checking) return;
  for (let i = 0; i < DAYS.length; i++) {
    const slot = getSlot(i);
    if (slot.dataset.locked === "1") continue;
    const card = slot.querySelector(".day-card");
    if (!card) {
      showToast(`تلميح: العربة ${i + 1} تحتاج ➜ يوم ${DAYS[i].label}`);
      playTone(720, .13, "triangle", .045);
      return;
    }
    if (Number(card.dataset.dayId) !== i) {
      showToast(`تلميح: ضع يوم ${DAYS[i].label} في العربة ${i + 1}`);
      playTone(720, .13, "triangle", .045);
      return;
    }
  }
  showToast("كل الأيام في مكانها، اضغط ✅ تحقّق!");
}

function autoPlaceOneHint() {
  for (let i = 0; i < DAYS.length; i++) {
    const slot = getSlot(i);
    if (slot.dataset.locked === "1") continue;
    const cur = slot.querySelector(".day-card");
    if (cur && Number(cur.dataset.dayId) === i) continue;
    const target = [...document.querySelectorAll(".day-card")]
      .find(c => Number(c.dataset.dayId) === i && !c.classList.contains("locked"));
    if (!target) continue;
    if (placeCardIntoSlot(target, i, true)) {
      spawnFloating("تلميح ✨", window.innerWidth / 2, 180, "#ffe27a");
      showToast(`تم وضع يوم ${DAYS[i].label} في مكانه`);
      return true;
    }
  }
  return false;
}

function reshuffleShelfOnly() {
  if (state.roundSolved || state.checking) return;
  const cards = [...shelf.querySelectorAll(".day-card")];
  if (!cards.length) { showToast("لا توجد بطاقات على الرف"); return; }
  const pos = shuffle(getShelfPositions());
  cards.forEach((card, i) => {
    card.style.left = pos[i].left + "px";
    card.style.top  = pos[i].top  + "px";
    card.dataset.shelfPos = i;
  });
  playTone(500, .07, "triangle", .04);
  setTimeout(() => playTone(640, .07, "triangle", .04), 75);
  showToast("تم خلط البطاقات 🔀");
  refreshUI();
}

function buyWithCoins(price, action) {
  if (state.coins < price) {
    showToast("العملات غير كافية 🪙");
    playFailSound();
    return;
  }
  if (action()) { state.coins -= price; refreshUI(); }
}

function openShop()  { if (state.started) shopModal.classList.add("show"); }
function closeShop() { shopModal.classList.remove("show"); }

/* ===================================================
   DRAG & DROP
   =================================================== */
function onPointerDown(e) {
  const card = e.currentTarget;
  if (!state.started || state.roundSolved || state.checking) return;
  if (card.classList.contains("locked")) return;

  ensureAudio();
  e.preventDefault();

  drag.card      = card;
  drag.pointerId = e.pointerId;
  drag.originSlot = card.dataset.slot !== "" ? Number(card.dataset.slot) : null;
  drag.originShelfPos = {
    left: parseFloat(card.style.left) || 0,
    top:  parseFloat(card.style.top)  || 0,
    idx:  card.dataset.shelfPos !== "" ? Number(card.dataset.shelfPos) : null
  };

  const rect    = card.getBoundingClientRect();
  const appRect = app.getBoundingClientRect();

  drag.offsetX = e.clientX - rect.left;
  drag.offsetY = e.clientY - rect.top;

  if (drag.originSlot !== null) {
    const s = getSlot(drag.originSlot);
    if (s) {
      s.dataset.dayId  = "";
      s.dataset.locked = "0";
      s.classList.remove("filled", "correct-slot", "wrong-slot", "show-mark");
      s.querySelector(".slot-mark").textContent = "";
    }
  }

  app.appendChild(card);
  card.style.position = "absolute";
  card.style.left     = (rect.left - appRect.left) + "px";
  card.style.top      = (rect.top  - appRect.top)  + "px";
  card.style.width    = rect.width  + "px";
  card.style.height   = rect.height + "px";
  card.style.transform = "";
  card.classList.add("dragging");

  try { card.setPointerCapture(e.pointerId); } catch (_) {}
  window.addEventListener("pointermove", onPointerMove, { passive: false });
  window.addEventListener("pointerup",   onPointerUp,   { once: true });
}

function onPointerMove(e) {
  if (!drag.card) return;
  e.preventDefault();

  const appRect = app.getBoundingClientRect();
  drag.card.style.left = (e.clientX - appRect.left - drag.offsetX) + "px";
  drag.card.style.top  = (e.clientY - appRect.top  - drag.offsetY) + "px";

  drag.card.style.pointerEvents = "none";
  const elem = document.elementFromPoint(e.clientX, e.clientY);
  drag.card.style.pointerEvents = "";

  document.querySelectorAll(".drop-slot").forEach(s => s.classList.remove("active"));
  const slot = elem?.closest(".drop-slot");
  if (slot && slot.dataset.locked !== "1") slot.classList.add("active");
}

function onPointerUp(e) {
  if (!drag.card) return;

  const card = drag.card;
  card.classList.remove("dragging");
  document.querySelectorAll(".drop-slot").forEach(s => s.classList.remove("active"));

  card.style.pointerEvents = "none";
  const elem = document.elementFromPoint(e.clientX, e.clientY);
  card.style.pointerEvents = "";

  const targetSlot = elem?.closest(".drop-slot");
  let success = false;

  if (targetSlot && targetSlot.dataset.locked !== "1") {
    success = placeCardIntoSlot(card, Number(targetSlot.dataset.index), true);
  }

  if (!success) {
    if (drag.originSlot !== null) {
      placeCardIntoSlot(card, drag.originSlot, false);
    } else {
      setCardToShelf(
        card,
        { left: drag.originShelfPos.left, top: drag.originShelfPos.top },
        drag.originShelfPos.idx
      );
      refreshUI();
    }
    playPickupSound(false);
  }

  try { card.releasePointerCapture(drag.pointerId); } catch (_) {}

  drag.card = null; drag.pointerId = null;
  drag.originSlot = null; drag.originShelfPos = null;
  window.removeEventListener("pointermove", onPointerMove);
}

/* ===================================================
   RESIZE
   =================================================== */
function reflowShelfCards() {
  const cards = [...shelf.querySelectorAll(".day-card")];
  if (!cards.length) return;
  const pos = shuffle(getShelfPositions());
  cards.forEach((card, i) => {
    card.style.left = pos[i].left + "px";
    card.style.top  = pos[i].top  + "px";
    card.dataset.shelfPos = i;
  });
}

/* ===================================================
   EVENT BINDINGS
   =================================================== */
document.getElementById("startBtn").addEventListener("click", startGame);
document.getElementById("playAgainBtn").addEventListener("click", resetRound);
document.getElementById("closeResultBtn").addEventListener("click",
  () => resultScreen.classList.remove("show"));
document.getElementById("closeShopBtn").addEventListener("click", closeShop);

checkBtn.addEventListener("click",  checkRound);
helpBtn.addEventListener("click",   showQuickHint);
shuffleBtn.addEventListener("click", reshuffleShelfOnly);
resetBtn.addEventListener("click",  resetRound);
shopBtn.addEventListener("click",   openShop);

soundBtn.addEventListener("click", () => {
  state.muted = !state.muted;
  if (state.muted) {
    if (engineGain) engineGain.gain.value = 0.0001;
    stopBgMusic();
    speechSynthesis?.cancel?.();
  } else {
    ensureAudio();
    if (state.started && !state.roundSolved) {
      setEngineRunning(true);
      startBgMusic();
    }
    playTone(700, .09, "triangle", .045);
  }
  refreshUI();
  showToast(state.muted ? "🔇 الصوت مكتوم" : "🔊 الصوت مفعّل");
});

document.getElementById("buyHintBtn").addEventListener("click", () =>
  buyWithCoins(12, () => {
    if (!autoPlaceOneHint()) { showToast("لا يمكن استخدام التلميح الآن"); return false; }
    return true;
  })
);
document.getElementById("buyLifeBtn").addEventListener("click", () =>
  buyWithCoins(18, () => {
    if (state.lives >= MAX_LIVES) { showToast("الحياة ممتلئة!"); return false; }
    state.lives++;
    playTone(600, .13, "triangle", .045);
    spawnFloating("+1 ❤️", window.innerWidth / 2, 200, "#ff7b98");
    showToast("تمت إضافة قلب ❤️");
    return true;
  })
);
document.getElementById("buyShuffleBtn").addEventListener("click", () =>
  buyWithCoins(6, () => { reshuffleShelfOnly(); return true; })
);

window.addEventListener("resize", () => {
  clearTimeout(window.__resizeT);
  window.__resizeT = setTimeout(reflowShelfCards, 130);
});

window.addEventListener("keydown", e => {
  if (e.key === "Enter" && !checkBtn.disabled) checkRound();
  if (e.key.toLowerCase() === "h") showQuickHint();
  if (e.key.toLowerCase() === "r") resetRound();
  if (e.key.toLowerCase() === "s") openShop();
});

/* ── boot ── */
loadState();
refreshUI();