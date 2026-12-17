const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const currentScoreEl = document.getElementById('currentScore');
const highScoreEl = document.getElementById('highScore');
const speedValEl = document.getElementById('speedVal');
const startOverlay = document.getElementById('startOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const restartBtn = document.getElementById('restartBtn');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const soundIcon = document.getElementById('soundIcon');

const GROUND_Y = 216;
const GRAVITY = 0.65;
const JUMP_FORCE = -12.5;
const BASE_SPEED = 6.5;

let soundEnabled = true;
let audioCtx = null;

function playBeep(freq, duration, type = 'square') {
  if (!soundEnabled) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
});

let highScore = Number(localStorage.getItem('dinoHighScore') || 0);
highScoreEl.textContent = String(highScore).padStart(5, '0');

let state = 'idle'; // idle | running | gameover
let speed = BASE_SPEED;
let score = 0;
let lastMilestone = 0;
let frame = 0;
let isNight = false;

const dino = {
  x: 64,
  y: GROUND_Y - 48,
  w: 44,
  h: 48,
  vy: 0,
  ducking: false,
  jumping: false,
  legFrame: 0,
};

let obstacles = [];
let clouds = [
  { x: 200, y: 55, w: 46 },
  { x: 480, y: 38, w: 54 },
  { x: 710, y: 72, w: 40 },
];
let groundDots = Array.from({ length: 28 }, (_, i) => ({
  x: i * 32 + Math.random() * 20,
  y: GROUND_Y + 6 + Math.random() * 14,
  w: 2 + Math.floor(Math.random() * 6),
}));

function resetGame() {
  state = 'running';
  speed = BASE_SPEED;
  score = 0;
  lastMilestone = 0;
  frame = 0;
  isNight = false;
  canvas.classList.remove('night');
  obstacles = [];
  dino.y = GROUND_Y - 48;
  dino.vy = 0;
  dino.ducking = false;
  dino.jumping = false;
  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  updateUI();
}

function jump() {
  if (state === 'idle') {
    resetGame();
  }
  if (state === 'running' && !dino.jumping) {
    dino.vy = JUMP_FORCE;
    dino.jumping = true;
    dino.ducking = false;
    playBeep(520, 0.09);
  }
}

function spawnObstacle() {
  const canSpawnBird = score > 250 && Math.random() < 0.28;
  if (canSpawnBird) {
    const heights = [GROUND_Y - 34, GROUND_Y - 62, GROUND_Y - 92];
    obstacles.push({
      type: 'bird',
      x: canvas.width + 20,
      y: heights[Math.floor(Math.random() * heights.length)],
      w: 42,
      h: 28,
      wing: 0,
    });
  } else {
    const count = Math.random() < 0.35 ? 2 : 1;
    const tall = Math.random() < 0.5;
    const h = tall ? 48 : 34;
    const w = count === 2 ? 42 : 24;
    obstacles.push({
      type: 'cactus',
      count,
      x: canvas.width + 20,
      y: GROUND_Y - h,
      w,
      h,
    });
  }
}

let nextSpawnIn = 65;

function update() {
  if (state !== 'running') return;
  frame++;

  speed = BASE_SPEED + Math.min(8, Math.floor(score / 100) * 0.45);
  score += 0.15 * (speed / BASE_SPEED);
  const intScore = Math.floor(score);

  if (intScore >= lastMilestone + 100 && intScore > 0) {
    lastMilestone = Math.floor(intScore / 100) * 100;
    playBeep(780, 0.12);
  }

  const nightCycle = Math.floor(intScore / 700) % 2 === 1;
  if (nightCycle !== isNight) {
    isNight = nightCycle;
    canvas.classList.toggle('night', isNight);
  }

  // Dino physics
  const targetH = dino.ducking && !dino.jumping ? 28 : 48;
  const targetW = dino.ducking && !dino.jumping ? 56 : 44;
  dino.h = targetH;
  dino.w = targetW;

  if (dino.jumping) {
    dino.vy += dino.ducking ? GRAVITY * 1.9 : GRAVITY;
    dino.y += dino.vy;
    if (dino.y >= GROUND_Y - dino.h) {
      dino.y = GROUND_Y - dino.h;
      dino.vy = 0;
      dino.jumping = false;
    }
  } else {
    dino.y = GROUND_Y - dino.h;
  }

  if (frame % 6 === 0) dino.legFrame = 1 - dino.legFrame;

  // Clouds & ground
  clouds.forEach((c) => {
    c.x -= speed * 0.25;
    if (c.x + c.w < 0) c.x = canvas.width + 40;
  });
  groundDots.forEach((d) => {
    d.x -= speed;
    if (d.x + d.w < 0) d.x = canvas.width + Math.random() * 30;
  });

  // Obstacles
  nextSpawnIn--;
  if (nextSpawnIn <= 0) {
    spawnObstacle();
    nextSpawnIn = Math.max(36, 78 - speed * 2.8) + Math.random() * 35;
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed;
    if (o.type === 'bird' && frame % 10 === 0) o.wing = 1 - o.wing;

    // Forgiving hitbox
    const pad = 6;
    if (
      dino.x + pad < o.x + o.w - pad &&
      dino.x + dino.w - pad > o.x + pad &&
      dino.y + pad < o.y + o.h - pad &&
      dino.y + dino.h - pad > o.y + pad
    ) {
      state = 'gameover';
      playBeep(180, 0.25, 'sawtooth');
      if (intScore > highScore) {
        highScore = intScore;
        localStorage.setItem('dinoHighScore', highScore);
      }
      gameOverOverlay.classList.remove('hidden');
      updateUI();
      return;
    }

    if (o.x + o.w < -20) obstacles.splice(i, 1);
  }

  updateUI();
}

function updateUI() {
  currentScoreEl.textContent = String(Math.floor(score)).padStart(5, '0');
  highScoreEl.textContent = String(highScore).padStart(5, '0');
  speedValEl.textContent = (speed / BASE_SPEED).toFixed(1) + 'x';
}

function drawDino(fg, bg) {
  ctx.fillStyle = fg;
  const { x, y, w, h, ducking, jumping, legFrame } = dino;

  if (ducking && !jumping) {
    // Ducking body
    ctx.fillRect(x, y + 4, 40, 18);
    ctx.fillRect(x + 36, y, 20, 14);
    // Eye
    ctx.fillStyle = bg;
    ctx.fillRect(x + 44, y + 3, 4, 4);
    ctx.fillStyle = fg;
  } else {
    // Head
    ctx.fillRect(x + 18, y, 24, 16);
    ctx.fillRect(x + 22, y + 16, 14, 4);
    // Body & tail
    ctx.fillRect(x + 8, y + 16, 22, 20);
    ctx.fillRect(x, y + 20, 8, 10);
    // Arm
    ctx.fillRect(x + 30, y + 22, 8, 4);
    // Eye
    ctx.fillStyle = bg;
    if (state === 'gameover') {
      ctx.fillRect(x + 24, y + 3, 6, 6);
    } else {
      ctx.fillRect(x + 25, y + 4, 4, 4);
    }
    ctx.fillStyle = fg;
  }

  // Legs
  if (jumping) {
    ctx.fillRect(x + 12, y + h - 12, 6, 12);
    ctx.fillRect(x + 24, y + h - 12, 6, 12);
  } else if (legFrame === 0) {
    ctx.fillRect(x + 12, y + h - 12, 6, 12);
    ctx.fillRect(x + 24, y + h - 8, 6, 6);
  } else {
    ctx.fillRect(x + 12, y + h - 8, 6, 6);
    ctx.fillRect(x + 24, y + h - 12, 6, 12);
  }
}

function draw() {
  const fg = '#38bdf8';       // неоновый голубой (как X)
  const danger = '#f43f5e';   // неоновый розовый (как O)
  const bg = '#0f172a';
  const groundColor = 'rgba(148, 163, 184, 0.45)';
  const muted = 'rgba(148, 163, 184, 0.16)';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Clouds
  ctx.fillStyle = muted;
  clouds.forEach((c) => {
    ctx.fillRect(c.x, c.y, c.w, 12);
    ctx.fillRect(c.x + 8, c.y - 6, c.w - 16, 8);
  });

  // Ground
  ctx.fillStyle = groundColor;
  ctx.fillRect(0, GROUND_Y, canvas.width, 2);
  groundDots.forEach((d) => ctx.fillRect(d.x, d.y, d.w, 2));

  // Obstacles (neon rose)
  ctx.save();
  ctx.shadowColor = 'rgba(244, 63, 94, 0.55)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = danger;
  obstacles.forEach((o) => {
    if (o.type === 'cactus') {
      const drawSingle = (cx, ch) => {
        ctx.fillRect(cx + 8, o.y, 8, ch);
        ctx.fillRect(cx, o.y + 10, 6, 12);
        ctx.fillRect(cx + 6, o.y + 18, 2, 4);
        ctx.fillRect(cx + 18, o.y + 6, 6, 12);
        ctx.fillRect(cx + 16, o.y + 14, 2, 4);
      };
      drawSingle(o.x, o.h);
      if (o.count === 2) drawSingle(o.x + 20, o.h);
    } else {
      ctx.fillRect(o.x + 6, o.y + 10, 28, 10);
      ctx.fillRect(o.x, o.y + 12, 8, 6);
      if (o.wing === 0) {
        ctx.fillRect(o.x + 14, o.y, 12, 10);
      } else {
        ctx.fillRect(o.x + 14, o.y + 20, 12, 10);
      }
    }
  });
  ctx.restore();

  // Dino (neon cyan)
  ctx.save();
  ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
  ctx.shadowBlur = 14;
  drawDino(fg, bg);
  ctx.restore();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp') {
    e.preventDefault();
    jump();
  } else if (e.code === 'ArrowDown') {
    e.preventDefault();
    dino.ducking = true;
  } else if (e.code === 'KeyR' && state === 'gameover') {
    resetGame();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown') dino.ducking = false;
});

canvas.addEventListener('mousedown', jump);
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  jump();
});
startOverlay.addEventListener('mousedown', jump);
startOverlay.addEventListener('touchstart', (e) => {
  e.preventDefault();
  jump();
});
restartBtn.addEventListener('click', resetGame);

loop();
