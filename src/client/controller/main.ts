import { io, Socket } from 'socket.io-client';
import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import {
  PLAYER_JOIN,
  PLAYER_SOLVED,
  PLAYER_REQUEST_STATE_SYNC,
  PLAYER_JOINED,
  GAME_COUNTDOWN,
  GAME_START,
  GAME_OVER,
  PLAYER_RESULT,
  LEADERBOARD_UPDATE,
  STATE_SYNC,
  SERVER_ERROR,
} from '../../shared/socketEvents';
import { CONFIG } from '../../shared/constants';
import { PlayerJoinedPayload, GameCountdownPayload, GameStartPayload, PlayerResultPayload, StateSyncPayload } from '../../shared/types';

// DOM elements
const joinScreen = document.getElementById('join-screen')!;
const waitingScreen = document.getElementById('waiting-screen')!;
const drawScreen = document.getElementById('draw-screen')!;
const resultScreen = document.getElementById('result-screen')!;

const roomIdDisplay = document.getElementById('room-id-display')!;
const nameInput = document.getElementById('name-input') as HTMLInputElement;
const joinBtn = document.getElementById('join-btn')!;
const joinError = document.getElementById('join-error')!;

const playerNameDisplay = document.getElementById('player-name-display')!;
const playerCountWaiting = document.getElementById('player-count-waiting')!;

const targetWordDraw = document.getElementById('target-word-draw')!;
const timerDraw = document.getElementById('timer-draw')!;
const canvas = document.getElementById('drawing-canvas') as HTMLCanvasElement;
const clearBtn = document.getElementById('clear-btn')!;
const submitBtn = document.getElementById('submit-btn')!;
const predictionLabel = document.getElementById('prediction-label')!;
const confidenceFill = document.getElementById('confidence-fill')!;
const confidenceText = document.getElementById('confidence-text')!;
const solveStatus = document.getElementById('solve-status')!;

const resultTitle = document.getElementById('result-title')!;
const resultScore = document.getElementById('result-score')!;
const resultRank = document.getElementById('result-rank')!;
const resultElapsed = document.getElementById('result-elapsed')!;
const waitNextBtn = document.getElementById('wait-next-btn')!;

const statusDot = document.getElementById('status-dot')!;

// Socket
const socket: Socket = io();

// State
let playerId: string | null = null;
let roomId: string = '';
let displayName: string = '';
let currentRoundId: string | null = null;
let targetWord: string | null = null;
let roundStartAt: number | null = null;
let roundEndAt: number | null = null;
let solved: boolean = false;
let gameActive: boolean = false;
let timerInterval: number | null = null;

// Drawing state
let drawing = false;
let ctx: CanvasRenderingContext2D | null = null;
let lastX = 0, lastY = 0;

// AI
let model: mobilenet.MobileNet | null = null;
let inferenceInterval: number | null = null;

// Get room from URL
const urlParams = new URLSearchParams(window.location.search);
roomId = urlParams.get('room') || '';
if (!roomId) {
  alert('Invalid room. Please scan the QR code.');
  window.location.href = '/';
}
roomIdDisplay.textContent = roomId;

// Init canvas
function initCanvas() {
  const rect = canvas.parentElement!.getBoundingClientRect();
  canvas.width = rect.width * window.devicePixelRatio;
  canvas.height = rect.height * window.devicePixelRatio;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
  ctx = canvas.getContext('2d')!;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  clearCanvas();
}

function clearCanvas() {
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Reset transform to device pixel ratio
  const rect = canvas.parentElement!.getBoundingClientRect();
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, rect.width, rect.height);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

// Drawing events
function getPos(e: TouchEvent | MouseEvent): { x: number; y: number } {
  let clientX, clientY;
  if (e instanceof TouchEvent) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
    e.preventDefault();
  } else {
    clientX = e.clientX;
    clientY = e.clientY;
  }
  const rect = canvas.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

function startDraw(e: TouchEvent | MouseEvent) {
  if (!ctx || solved || !gameActive) return;
  drawing = true;
  const pos = getPos(e);
  lastX = pos.x;
  lastY = pos.y;
}

function draw(e: TouchEvent | MouseEvent) {
  if (!drawing || !ctx || solved || !gameActive) return;
  const pos = getPos(e);
  ctx.beginPath();
  ctx.moveTo(lastX, lastY);
  ctx.lineTo(pos.x, pos.y);
  ctx.stroke();
  lastX = pos.x;
  lastY = pos.y;
  e.preventDefault();
}

function endDraw(e: TouchEvent | MouseEvent) {
  drawing = false;
  e.preventDefault();
}

canvas.addEventListener('mousedown', startDraw);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', endDraw);
canvas.addEventListener('mouseleave', endDraw);
canvas.addEventListener('touchstart', startDraw, { passive: false });
canvas.addEventListener('touchmove', draw, { passive: false });
canvas.addEventListener('touchend', endDraw, { passive: false });

clearBtn.addEventListener('click', clearCanvas);

// AI Model loading
async function loadModel() {
  try {
    await tf.ready();
    model = await mobilenet.load();
    console.log('MobileNet loaded');
    return true;
  } catch (err) {
    console.error('Model load failed:', err);
    return false;
  }
}

// Preprocess canvas for inference
function preprocessCanvas(): tf.Tensor3D | null {
  if (!canvas || !ctx) return null;
  // Resize to 224x224 (MobileNet input)
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Since we have device pixel ratio, we need to work with actual pixels
  const rect = canvas.parentElement!.getBoundingClientRect();
  const w = canvas.width;
  const h = canvas.height;
  // Create a temporary canvas to resize
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = 224;
  tempCanvas.height = 224;
  const tempCtx = tempCanvas.getContext('2d')!;
  tempCtx.drawImage(canvas, 0, 0, 224, 224);
  const imageDataSmall = tempCtx.getImageData(0, 0, 224, 224);
  // Convert to tensor
  const tensor = tf.browser.fromPixels(imageDataSmall);
  // Normalize to [0,1]
  const normalized = tensor.div(255);
  return normalized;
}

// Inference loop
async function runInference() {
  if (!model || !gameActive || solved) return;
  const input = preprocessCanvas();
  if (!input) return;
  try {
    const predictions = await model.classify(input as any);
    input.dispose();
    if (predictions && predictions.length > 0) {
      const top = predictions[0];
      const className = top.className;
      const confidence = top.probability;
      // Map to our target words (simplified: we take the class name and see if it matches)
      // MobileNet classes are very detailed; we need to map to our set.
      // For MVP, we'll just show the top prediction and confidence.
      // We'll check if the class name contains or matches our target set.
      // For simplicity, we'll just display the prediction and confidence.
      predictionLabel.textContent = className;
      confidenceFill.style.width = (confidence * 100) + '%';
      confidenceText.textContent = Math.round(confidence * 100) + '%';

      // Check if it matches target and threshold
      if (targetWord && confidence >= CONFIG.AI_CONFIDENCE_THRESHOLD) {
        // Check if class name contains targetWord (case insensitive)
        const lowerClass = className.toLowerCase();
        const lowerTarget = targetWord.toLowerCase();
        if (lowerClass.includes(lowerTarget) || lowerTarget.includes(lowerClass)) {
          // Success! Submit solve
          if (!solved) {
            solved = true;
            submitBtn.disabled = true;
            solveStatus.classList.remove('hidden');
            socket.emit(PLAYER_SOLVED, {
              playerId,
              roundId: currentRoundId,
              prediction: targetWord,
              confidence,
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Inference error:', err);
  }
}

// Socket events
socket.on('connect', () => {
  statusDot.className = 'status-dot status-connected';
  // If we have roomId, try to join automatically? We'll wait for user.
});

socket.on('disconnect', () => {
  statusDot.className = 'status-dot status-disconnected';
});

socket.on(PLAYER_JOINED, (data: PlayerJoinedPayload) => {
  playerId = data.player.playerId;
  displayName = data.player.displayName;
  playerNameDisplay.textContent = displayName;
  // Show waiting screen
  showScreen('waiting');
});

socket.on(GAME_COUNTDOWN, (data: GameCountdownPayload) => {
  currentRoundId = data.roundId;
  targetWord = data.targetWord;
  targetWordDraw.textContent = targetWord.toUpperCase();
  // Show draw screen (countdown will be handled by server)
  showScreen('draw');
  gameActive = false; // not yet active
  solved = false;
  solveStatus.classList.add('hidden');
  submitBtn.disabled = true;
  clearCanvas();
  // Start countdown timer
  let count = CONFIG.COUNTDOWN_SECONDS;
  timerDraw.textContent = String(count);
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = window.setInterval(() => {
    count--;
    if (count <= 0) {
      clearInterval(timerInterval!);
      timerDraw.textContent = 'GO!';
    } else {
      timerDraw.textContent = String(count);
    }
  }, 1000);
});

socket.on(GAME_START, (data: GameStartPayload) => {
  gameActive = true;
  roundStartAt = data.startAt;
  roundEndAt = data.endAt;
  targetWord = data.targetWord;
  targetWordDraw.textContent = targetWord.toUpperCase();
  submitBtn.disabled = false;
  // Start timer
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = window.setInterval(() => {
    const remaining = Math.max(0, Math.floor((data.endAt - Date.now()) / 1000));
    timerDraw.textContent = String(remaining);
    if (remaining <= 0) {
      clearInterval(timerInterval!);
      gameActive = false;
      submitBtn.disabled = true;
    }
  }, 1000);
  // Start inference loop
  if (inferenceInterval) clearInterval(inferenceInterval);
  inferenceInterval = window.setInterval(runInference, CONFIG.AI_INFERENCE_INTERVAL_MS);
});

socket.on(PLAYER_RESULT, (data: PlayerResultPayload) => {
  solved = true;
  if (inferenceInterval) clearInterval(inferenceInterval);
  if (timerInterval) clearInterval(timerInterval);
  // Show result screen
  showScreen('result');
  resultTitle.textContent = data.solved ? 'SOLVED!' : 'Time\'s Up';
  resultScore.textContent = String(data.score);
  resultRank.textContent = data.rank !== null ? String(data.rank) : '-';
  resultElapsed.textContent = String(data.elapsedMs);
});

socket.on(GAME_OVER, (data) => {
  // Might already be on result screen
  if (inferenceInterval) clearInterval(inferenceInterval);
  if (timerInterval) clearInterval(timerInterval);
  gameActive = false;
  // If not solved, show timeout
  if (!solved) {
    showScreen('result');
    resultTitle.textContent = 'Time\'s Up';
    resultScore.textContent = '0';
    resultRank.textContent = '-';
    resultElapsed.textContent = '0';
  }
});

socket.on(LEADERBOARD_UPDATE, (data) => {
  // Could display leaderboard on waiting screen or result
});

socket.on(STATE_SYNC, (data: StateSyncPayload) => {
  // Restore state
  roomId = data.roomId;
  // Update UI
  if (data.roomStatus === 'LOBBY') {
    showScreen('waiting');
  } else if (data.roomStatus === 'COUNTDOWN' || data.roomStatus === 'ACTIVE') {
    // Rejoin active game
    if (data.round.targetWord) {
      targetWord = data.round.targetWord;
      targetWordDraw.textContent = targetWord.toUpperCase();
    }
    showScreen('draw');
    if (data.roomStatus === 'ACTIVE') {
      gameActive = true;
      // restart timer
    }
  } else if (data.roomStatus === 'GAME_OVER') {
    showScreen('result');
  }
});

socket.on(SERVER_ERROR, (data) => {
  console.error('Server error:', data);
  alert(`Error: ${data.message}`);
});

// UI helpers
function showScreen(screen: 'join' | 'waiting' | 'draw' | 'result') {
  joinScreen.classList.remove('active-screen');
  waitingScreen.classList.remove('active-screen');
  drawScreen.classList.remove('active-screen');
  resultScreen.classList.remove('active-screen');
  if (screen === 'join') joinScreen.classList.add('active-screen');
  else if (screen === 'waiting') waitingScreen.classList.add('active-screen');
  else if (screen === 'draw') drawScreen.classList.add('active-screen');
  else if (screen === 'result') resultScreen.classList.add('active-screen');
}

// Join button
joinBtn.addEventListener('click', async () => {
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = 'Please enter a nickname';
    joinError.classList.remove('hidden');
    return;
  }
  if (name.length > 16) {
    joinError.textContent = 'Name too long (max 16 chars)';
    joinError.classList.remove('hidden');
    return;
  }
  joinError.classList.add('hidden');
  joinBtn.disabled = true;

  // Load model before joining? Do it in background.
  await loadModel();

  socket.emit(PLAYER_JOIN, { roomId, displayName: name });
});

// Wait next button
waitNextBtn.addEventListener('click', () => {
  showScreen('waiting');
  // Reset state
  solved = false;
  gameActive = false;
  if (inferenceInterval) clearInterval(inferenceInterval);
  if (timerInterval) clearInterval(timerInterval);
});

// Resize canvas on resize
window.addEventListener('resize', () => {
  if (drawScreen.classList.contains('active-screen')) {
    initCanvas();
  }
});

// Init
initCanvas();
// Show join screen initially
showScreen('join');

// Request state sync after connect
socket.on('connect', () => {
  if (playerId) {
    socket.emit(PLAYER_REQUEST_STATE_SYNC);
  }
});