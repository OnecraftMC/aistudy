import { io, Socket } from 'socket.io-client';
import QRCode from 'qrcode';
import {
  DISPLAY_CREATE,
  ROOM_CREATED,
  PLAYER_JOINED,
  PLAYER_LEFT,
  GAME_COUNTDOWN,
  GAME_START,
  GAME_OVER,
  LEADERBOARD_UPDATE,
  SERVER_ERROR,
} from '../../shared/socketEvents';
import { RoomCreatedPayload, PlayerJoinedPayload, GameCountdownPayload, GameStartPayload, GameOverPayload, LeaderboardUpdatePayload } from '../../shared/types';
import Phaser from 'phaser';

// Phaser game instance
let phaserGame: Phaser.Game | null = null;

// Socket
const socket: Socket = io();

// State
let roomId: string = '';
let players: Array<{ playerId: string; displayName: string; status: string }> = [];
let maxPlayers: number = 10;
let currentRoundId: string | null = null;
let targetWord: string | null = null;
let timerSeconds: number = 20;
let gameActive: boolean = false;
let countdownActive: boolean = false;

// DOM elements
const lobbyUI = document.getElementById('lobby-ui')!;
const countdownUI = document.getElementById('countdown-ui')!;
const activeUI = document.getElementById('active-ui')!;
const gameoverUI = document.getElementById('gameover-ui')!;
const roomIdDisplay = document.getElementById('room-id-display')!;
const playerCount = document.getElementById('player-count')!;
const maxPlayersDisplay = document.getElementById('max-players')!;
const playerList = document.getElementById('player-list')!;
const startBtn = document.getElementById('start-btn')!;
const countdownNumber = document.getElementById('countdown-number')!;
const targetWordDisplay = document.getElementById('target-word-display')!;
const timerDisplay = document.getElementById('timer-display')!;
const solvedNotification = document.getElementById('solved-notification')!;
const rankingsList = document.getElementById('rankings-list')!;
const leaderboardDisplay = document.getElementById('leaderboard-display')!;
const nextRoundBtn = document.getElementById('next-round-btn')!;
const qrContainer = document.getElementById('qr-container')!;

// Socket events
socket.on('connect', () => {
  console.log('Display connected to server');
  // Create room
  socket.emit(DISPLAY_CREATE);
});

socket.on(ROOM_CREATED, (data: RoomCreatedPayload) => {
  roomId = data.roomId;
  maxPlayers = data.maxPlayers;
  roomIdDisplay.textContent = roomId;
  maxPlayersDisplay.textContent = String(maxPlayers);
  // Generate QR
  QRCode.toCanvas(qrContainer, data.controllerUrl, { width: 200 }, (err: any, canvas: HTMLCanvasElement) => {
    if (err) console.error('QR generation failed:', err);
  });
  // Show lobby
  showLobby();
});

socket.on(PLAYER_JOINED, (data: PlayerJoinedPayload) => {
  const player = data.player;
  if (!players.find(p => p.playerId === player.playerId)) {
    players.push(player);
  }
  updatePlayerList();
  playerCount.textContent = String(data.playerCount);
});

socket.on(PLAYER_LEFT, (data: { playerId: string; playerCount: number }) => {
  players = players.filter(p => p.playerId !== data.playerId);
  updatePlayerList();
  playerCount.textContent = String(data.playerCount);
});

socket.on(GAME_COUNTDOWN, (data: GameCountdownPayload) => {
  currentRoundId = data.roundId;
  targetWord = data.targetWord;
  countdownActive = true;
  showCountdown(data.secondsRemaining);
  // Update target word
  targetWordDisplay.textContent = targetWord.toUpperCase();
});

socket.on(GAME_START, (data: GameStartPayload) => {
  countdownActive = false;
  gameActive = true;
  targetWord = data.targetWord;
  timerSeconds = Math.floor((data.endAt - Date.now()) / 1000);
  showActive();
  // Start timer
  const timerInterval = setInterval(() => {
    if (!gameActive) {
      clearInterval(timerInterval);
      return;
    }
    timerSeconds = Math.max(0, Math.floor((data.endAt - Date.now()) / 1000));
    timerDisplay.textContent = String(timerSeconds);
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
    }
  }, 1000);
});

socket.on('player:solved', (data: { playerId: string; displayName: string }) => {
  // Show notification
  solvedNotification.textContent = `${data.displayName} solved!`;
  solvedNotification.classList.remove('hidden');
  setTimeout(() => {
    solvedNotification.classList.add('hidden');
  }, 3000);
});

socket.on(GAME_OVER, (data: GameOverPayload) => {
  gameActive = false;
  showGameOver(data);
});

socket.on(LEADERBOARD_UPDATE, (data: LeaderboardUpdatePayload) => {
  renderLeaderboard(data.entries);
});

socket.on(SERVER_ERROR, (data) => {
  console.error('Server error:', data);
  alert(`Error: ${data.message}`);
});

// UI functions
function showLobby() {
  lobbyUI.classList.remove('hidden');
  countdownUI.classList.add('hidden');
  activeUI.classList.add('hidden');
  gameoverUI.classList.add('hidden');
  startBtn.disabled = false;
}

function showCountdown(seconds: number) {
  lobbyUI.classList.add('hidden');
  countdownUI.classList.remove('hidden');
  activeUI.classList.add('hidden');
  gameoverUI.classList.add('hidden');
  let count = seconds;
  countdownNumber.textContent = String(count);
  const interval = setInterval(() => {
    count--;
    if (count <= 0) {
      clearInterval(interval);
      countdownNumber.textContent = 'GO!';
      setTimeout(() => {
        // Will be hidden by GAME_START
      }, 500);
    } else {
      countdownNumber.textContent = String(count);
    }
  }, 1000);
}

function showActive() {
  lobbyUI.classList.add('hidden');
  countdownUI.classList.add('hidden');
  activeUI.classList.remove('hidden');
  gameoverUI.classList.add('hidden');
  timerDisplay.textContent = String(timerSeconds);
  targetWordDisplay.textContent = targetWord?.toUpperCase() || '---';
}

function showGameOver(data: GameOverPayload) {
  lobbyUI.classList.add('hidden');
  countdownUI.classList.add('hidden');
  activeUI.classList.add('hidden');
  gameoverUI.classList.remove('hidden');
  // Render rankings
  rankingsList.innerHTML = '';
  data.rankings.forEach((r, idx) => {
    const div = document.createElement('div');
    div.className = 'flex justify-between items-center p-2 border-b border-gray-700';
    div.innerHTML = `<span class="font-bold">${idx+1}. ${r.displayName}</span><span>${r.score} pts</span>`;
    rankingsList.appendChild(div);
  });
  // Leaderboard already rendered
  nextRoundBtn.disabled = false;
}

function renderLeaderboard(entries: Array<{ rank: number; displayName: string; score: number }>) {
  leaderboardDisplay.innerHTML = '';
  if (entries.length === 0) {
    leaderboardDisplay.innerHTML = '<div class="text-gray-400">No scores yet</div>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'w-full text-left';
  table.innerHTML = `
    <thead><tr><th>Rank</th><th>Name</th><th>Score</th></tr></thead>
    <tbody>
      ${entries.map(e => `<tr><td>${e.rank}</td><td>${e.displayName}</td><td>${e.score}</td></tr>`).join('')}
    </tbody>
  `;
  leaderboardDisplay.appendChild(table);
}

function updatePlayerList() {
  playerList.innerHTML = '';
  if (players.length === 0) {
    playerList.innerHTML = '<div class="text-gray-400 col-span-2 text-center">No players yet</div>';
    return;
  }
  players.forEach(p => {
    const div = document.createElement('div');
    div.className = 'text-white text-lg';
    div.textContent = p.displayName;
    playerList.appendChild(div);
  });
}

// Button handlers
startBtn.addEventListener('click', () => {
  startBtn.disabled = true;
  socket.emit('display:start-round');
});

nextRoundBtn.addEventListener('click', () => {
  nextRoundBtn.disabled = true;
  socket.emit('display:next-round');
});

// Phaser setup (minimal)
function initPhaser() {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'phaser-container',
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#1a1a2e',
    scene: {
      create: function() {
        this.add.text(100, 100, 'AI STUDY BATTLE', { fontSize: '64px', color: '#ffffff' });
        // We'll add more later
      }
    }
  };
  phaserGame = new Phaser.Game(config);
}

// Init
initPhaser();
window.addEventListener('resize', () => {
  if (phaserGame) {
    phaserGame.scale.resize(window.innerWidth, window.innerHeight);
  }
});