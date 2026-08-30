import express from 'express';
import { createServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import path from 'path';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';

import { CONFIG } from '../shared/constants';
import { initializeDatabase, closeDatabase } from './db/database';
import { RoomManager } from './rooms/RoomManager';
import { GameManager } from './game/GameManager';
import { LeaderboardRepository } from './leaderboard/LeaderboardRepository';
import { registerDisplayHandlers } from './socket/registerDisplayHandlers';
import { registerPlayerHandlers } from './socket/registerPlayerHandlers';
import { generateRoomId } from './utils/id';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Allow inline scripts for Phaser
}));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../public')));

// Initialize DB
initializeDatabase().then(() => {
  console.log('Database initialized');
}).catch(err => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});

// Services
const leaderboardRepo = new LeaderboardRepository();
const roomManager = new RoomManager();
const gameManager = new GameManager(leaderboardRepo);

// Routes
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.get('/display', (req, res) => {
  res.sendFile(path.join(__dirname, '../../src/client/display/index.html'));
});

app.get('/controller', (req, res) => {
  res.sendFile(path.join(__dirname, '../../src/client/controller/index.html'));
});

app.get('/debug/rooms', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found' });
  }
  const rooms = Array.from((roomManager as any).rooms.values()).map((r: any) => ({
    roomId: r.roomId,
    status: r.status,
    playerCount: r.players.size,
    maxPlayers: r.maxPlayers,
  }));
  res.json({ rooms });
});

// Socket.io
io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Register handlers
  registerDisplayHandlers(io, socket, roomManager, gameManager);
  registerPlayerHandlers(io, socket, roomManager, gameManager, leaderboardRepo);

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
    // Handle player leave
    const roomId = roomManager.getRoomByPlayerSocket(socket.id)?.roomId;
    if (roomId) {
      const leaveResult = roomManager.leaveRoom(socket.id);
      if (leaveResult) {
        const room = roomManager.getRoom(roomId);
        if (room) {
          io.to(roomId).emit('player:left', {
            playerId: leaveResult.playerId,
            playerCount: room.players.size,
          });
        }
      }
    }
  });
});

const PORT = CONFIG.PORT;
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Public base URL: ${CONFIG.PUBLIC_BASE_URL}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  closeDatabase().then(() => {
    console.log('Database closed');
    process.exit(0);
  });
});