/**
 * script.js — 英単語クイズ メインロジック
 */

// ===== 定数 =====
const QUESTIONS_PER_GAME = 10;
const CHOICES_COUNT      = 4;
const BASE_SCORE         = 10;

// ===== ゲーム状態 =====
const gameState = {
  difficulty:   null,
  questions:    [],
  currentIndex: 0,
  score:        0,
  comboCount:   0,
  timer:        null,
  timeLeft:     0,
  answered:     false,
  correctCount: 0,
};

// ===== 音声（Web Audio API） =====
function playCorrectSound() {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(523, ctx.currentTime);
    osc.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
    osc.frequency.setValueAtTime(784, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (_) {}
}

function playWrongSound() {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(280, ctx.currentTime);
    osc.frequency.setValueAtTime(180, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch (_) {}
}

// ===== 画面切り替え =====
function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) setTimeout(() => el.classList.add("active"), 50);
}

// ===== ユーティリティ =====
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ===== 問題準備 =====
function prepareQuestions(difficulty) {
  const words = DIFFICULTY_CONFIG[difficulty].words;
  const picked = shuffleArray(words).slice(0, QUESTIONS_PER_GAME);
  gameState.questions = picked.map(word => ({
    word,
    choices: generateChoices(word, words),
  }));
}

function generateChoices(correctWord, allWords) {
  const wrong = shuffleArray(
    allWords.filter(w => w.japanese !== correctWord.japanese)
  ).slice(0, CHOICES_COUNT - 1);
  return shuffleArray([correctWord, ...wrong]);
}

// ===== 進行ドット =====
function buildProgressDots() {
  const container = document.getElementById("progress-dots");
  container.innerHTML = "";
  for (let i = 0; i < QUESTIONS_PER_GAME; i++) {
    const dot = document.createElement("div");
    dot.className = "progress-dot";
    dot.id = `dot-${i}`;
    container.appendChild(dot);
  }
}

function updateProgressDots(index) {
  for (let i = 0; i < QUESTIONS_PER_GAME; i++) {
    const dot = document.getElementById(`dot-${i}`);
    if (!dot) continue;
    dot.className = "progress-dot";
    if (i < index)        dot.classList.add("done");
    else if (i === index) dot.classList.add("current");
  }
}

// ===== タイマー =====
function startTimer() {
  const { timeLimit } = DIFFICULTY_CONFIG[gameState.difficulty];
  gameState.timeLeft = timeLimit;
  updateTimerDisplay();
  clearInterval(gameState.timer);

  gameState.timer = setInterval(() => {
    gameState.timeLeft--;
    updateTimerDisplay();
    if (gameState.timeLeft <= 0) {
      clearInterval(gameState.timer);
      handleTimeout();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const { timeLimit } = DIFFICULTY_CONFIG[gameState.difficulty];
  const ratio = gameState.timeLeft / timeLimit;

  const countEl = document.getElementById("timer-count");
  const barEl   = document.getElementById("timer-bar");

  if (countEl) countEl.textContent = gameState.timeLeft;
  if (barEl) {
    barEl.style.width = (ratio * 100) + "%";
    barEl.style.background =
      ratio <= 0.3 ? "#C0392B" :
      ratio <= 0.6 ? "#E67E22" :
      "var(--orange)";
  }
}

function stopTimer() { clearInterval(gameState.timer); }

// ===== 問題表示 =====
function displayQuestion() {
  const q = gameState.questions[gameState.currentIndex];
  gameState.answered = false;

  // ヘッダー更新
  document.getElementById("question-number").textContent =
    `Q${gameState.currentIndex + 1} / ${QUESTIONS_PER_GAME}`;
  document.getElementById("current-score").textContent = gameState.score;

  updateProgressDots(gameState.currentIndex);

  // コンボ
  const comboEl = document.getElementById("combo-display");
  if (gameState.comboCount >= 2) {
    comboEl.textContent = `${gameState.comboCount} コンボ継続中`;
    comboEl.classList.add("visible");
  } else {
    comboEl.classList.remove("visible");
  }

  // 英単語（フェードイン）
  const wordEl = document.getElementById("quiz-word");
  wordEl.textContent = q.word.english;
  wordEl.classList.remove("fade-in");
  void wordEl.offsetWidth; // リフロー
  wordEl.classList.add("fade-in");

  // 選択肢更新
  const buttons = document.querySelectorAll(".choice-btn");
  buttons.forEach((btn, i) => {
    btn.textContent  = q.choices[i].japanese;
    btn.dataset.index = i;
    btn.className    = "choice-btn";
    btn.disabled     = false;
    // data-label（A/B/C/D）は HTML 側で固定済みなので維持
  });

  // 選択肢フェードイン
  const choicesEl = document.getElementById("choices-container");
  choicesEl.classList.remove("fade-in");
  void choicesEl.offsetWidth;
  choicesEl.classList.add("fade-in");

  startTimer();
}

// ===== 回答処理 =====
function handleAnswer(choiceIndex) {
  if (gameState.answered) return;
  gameState.answered = true;
  stopTimer();

  const q            = gameState.questions[gameState.currentIndex];
  const isCorrect    = q.choices[choiceIndex].japanese === q.word.japanese;
  const correctIndex = q.choices.findIndex(c => c.japanese === q.word.japanese);

  document.querySelectorAll(".choice-btn").forEach((btn, i) => {
    btn.disabled = true;
    if (i === correctIndex) btn.classList.add("correct");
    else if (i === choiceIndex && !isCorrect) btn.classList.add("wrong");
  });

  if (isCorrect) handleCorrect();
  else           handleWrong(q.word.japanese);

  setTimeout(nextQuestion, 1800);
}

function handleTimeout() {
  if (gameState.answered) return;
  gameState.answered = true;

  const q            = gameState.questions[gameState.currentIndex];
  const correctIndex = q.choices.findIndex(c => c.japanese === q.word.japanese);

  document.querySelectorAll(".choice-btn").forEach((btn, i) => {
    btn.disabled = true;
    if (i === correctIndex) btn.classList.add("correct");
  });

  showFeedback(false, "時間切れ", `正解：${q.word.japanese}`);
  playWrongSound();
  gameState.comboCount = 0;
  setTimeout(nextQuestion, 1800);
}

function handleCorrect() {
  gameState.comboCount++;
  gameState.correctCount++;

  const comboBonus = gameState.comboCount >= 2 ? (gameState.comboCount - 1) * 5 : 0;
  const gained     = BASE_SCORE + comboBonus;
  gameState.score += gained;

  const sub = comboBonus > 0
    ? `+${gained} 点（コンボボーナス +${comboBonus} 点）`
    : `+${gained} 点`;

  showFeedback(true, "正解", sub);
  playCorrectSound();
}

function handleWrong(correctAnswer) {
  gameState.comboCount = 0;
  showFeedback(false, "不正解", `正解：${correctAnswer}`);
  playWrongSound();
}

function showFeedback(isCorrect, title, sub) {
  const panel = document.getElementById("feedback-panel");
  document.getElementById("feedback-title").textContent = title;
  document.getElementById("feedback-sub").textContent   = sub;
  panel.className = (isCorrect ? "correct" : "wrong");
  panel.classList.add("show");

  const wordEl = document.getElementById("quiz-word");
  if (isCorrect) {
    wordEl.classList.add("pop");
    setTimeout(() => wordEl.classList.remove("pop"), 450);
  } else {
    wordEl.classList.add("shake");
    setTimeout(() => wordEl.classList.remove("shake"), 400);
  }

  setTimeout(() => panel.classList.remove("show"), 1500);
}

// ===== 次の問題 =====
function nextQuestion() {
  gameState.currentIndex++;
  if (gameState.currentIndex >= QUESTIONS_PER_GAME) showResultScreen();
  else displayQuestion();
}

// ===== 結果画面 =====
function showResultScreen() {
  stopTimer();
  showScreen("result-screen");

  const pct    = Math.round((gameState.correctCount / QUESTIONS_PER_GAME) * 100);
  const config = DIFFICULTY_CONFIG[gameState.difficulty];

  document.getElementById("correct-count").textContent   = `${gameState.correctCount} / ${QUESTIONS_PER_GAME} 問`;
  document.getElementById("accuracy-rate").textContent   = `${pct}%`;
  document.getElementById("result-difficulty").textContent = config.label;

  const msg =
    pct === 100 ? "パーフェクト。素晴らしい結果です。" :
    pct >= 80   ? "よくできました。" :
    pct >= 60   ? "まずまずの結果です。" :
    pct >= 40   ? "もう少し復習しましょう。" :
                  "もっと練習してみましょう。";

  document.getElementById("result-message").textContent = msg;
  animateScore(gameState.score);
}

function animateScore(target) {
  const el    = document.getElementById("final-score");
  let current = 0;
  const step  = Math.ceil(target / 40);
  const iv    = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current;
    if (current >= target) clearInterval(iv);
  }, 28);
}

// ===== ゲームフロー =====
function onDifficultySelect(difficulty) {
  gameState.difficulty   = difficulty;
  gameState.currentIndex = 0;
  gameState.score        = 0;
  gameState.comboCount   = 0;
  gameState.correctCount = 0;
  gameState.answered     = false;

  prepareQuestions(difficulty);
  buildProgressDots();
  showScreen("quiz-screen");
  displayQuestion();
}

// ===== 初期化 =====
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("start-btn").addEventListener("click", () => showScreen("difficulty-screen"));
  document.getElementById("retry-btn").addEventListener("click", () => showScreen("difficulty-screen"));
  document.getElementById("title-btn").addEventListener("click", () => showScreen("title-screen"));

  document.querySelectorAll(".difficulty-btn").forEach(btn => {
    btn.addEventListener("click", () => onDifficultySelect(btn.dataset.difficulty));
  });

  document.querySelectorAll(".choice-btn").forEach((btn, i) => {
    btn.addEventListener("click", () => handleAnswer(i));
  });

  showScreen("title-screen");
});
