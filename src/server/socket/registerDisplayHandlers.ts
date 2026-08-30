import { Server, Socket } from 'socket.io';
import { RoomManager } from '../rooms/RoomManager';
import { GameManager } from '../game/GameManager';
import { CONFIG, ROOM_STATUS } from '../../shared/constants';
import {
  DISPLAY_CREATE,
  DISPLAY_START_ROUND,
  DISPLAY_RESET_ROOM,
  DISPLAY_NEXT_ROUND,
  ROOM_CREATED,
  GAME_COUNTDOWN,
  GAME_START,
  GAME_OVER,
  LEADERBOARD_UPDATE,
  SERVER_ERROR,
} from '../../shared/socketEvents';
import { RoomCreatedPayload, GameCountdownPayload, GameStartPayload } from '../../shared/types';

export function registerDisplayHandlers(io: Server, socket: Socket, roomManager: RoomManager, gameManager: GameManager) {
  socket.on(DISPLAY_CREATE, () => {
    try {
      // If this socket already has a room, clean it up
      const existingRoom = roomManager.getRoomByPlayerSocket(socket.id);
      if (existingRoom) {
        roomManager.removeRoom(existingRoom.roomId);
      }

      const room = roomManager.createRoom(socket.id);
      const controllerUrl = `${CONFIG.PUBLIC_BASE_URL}/controller?room=${room.roomId}`;
      const payload: RoomCreatedPayload = {
        roomId: room.roomId,
        controllerUrl,
        status: room.status,
        gameMode: room.gameMode,
        maxPlayers: room.maxPlayers,
      };
      socket.emit(ROOM_CREATED, payload);
      socket.join(room.roomId);
      console.log(`Display created room: ${room.roomId}`);
    } catch (error) {
      console.error('Failed to create room:', error);
      socket.emit(SERVER_ERROR, { code: 'SERVER_ERROR', message: 'Failed to create room' });
    }
  });

  socket.on(DISPLAY_START_ROUND, () => {
    const room = roomManager.getRoomByPlayerSocket(socket.id);
    if (!room) {
      socket.emit(SERVER_ERROR, { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    if (socket.id !== room.displaySocketId) {
      socket.emit(SERVER_ERROR, { code: 'NOT_AUTHORIZED', message: 'Only display can start round' });
      return;
    }
    if (room.status !== ROOM_STATUS.LOBBY) {
      socket.emit(SERVER_ERROR, { code: 'NOT_ACTIVE', message: 'Round already in progress' });
      return;
    }
    if (room.players.size === 0) {
      socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'No players in room' });
      return;
    }

    const result = gameManager.startCountdown(room.roomId, roomManager);
    if (!result) {
      socket.emit(SERVER_ERROR, { code: 'SERVER_ERROR', message: 'Failed to start round' });
      return;
    }

    const { roundId, targetWord } = result;
    // Emit countdown to all in room
    const countdownPayload: GameCountdownPayload = {
      roundId,
      secondsRemaining: CONFIG.COUNTDOWN_SECONDS,
      targetWord,
    };
    io.to(room.roomId).emit(GAME_COUNTDOWN, countdownPayload);

    // After countdown, game:start will be emitted by GameManager's timer
    // We need to listen for that and broadcast
    // Actually, GameManager doesn't emit socket events; we need to hook into it
    // We'll use a custom event or modify GameManager to accept a callback
    // For simplicity, we'll override the startRound method or add a listener.
    // Since we can't easily modify GameManager now, we'll use setInterval to check status
    // Better: add a callback in GameManager. Let's adjust GameManager later.
    // For now, we'll rely on the GameManager's internal timer, but we need to emit game:start.
    // We'll add a small interval to detect when room becomes ACTIVE.
    const checkInterval = setInterval(() => {
      const currentRoom = roomManager.getRoom(room.roomId);
      if (currentRoom && currentRoom.status === ROOM_STATUS.ACTIVE) {
        clearInterval(checkInterval);
        const round = gameManager.getCurrentRound(room.roomId);
        if (round && round.startAt && round.endAt) {
          const startPayload: GameStartPayload = {
            roundId: round.roundId,
            targetWord: round.targetWord,
            startAt: round.startAt,
            endAt: round.endAt,
          };
          io.to(room.roomId).emit(GAME_START, startPayload);
        }
      }
    }, 100);
    // Also set a timeout to clear interval if not triggered
    setTimeout(() => clearInterval(checkInterval), CONFIG.COUNTDOWN_SECONDS * 1000 + 2000);
  });

  socket.on(DISPLAY_RESET_ROOM, () => {
    const room = roomManager.getRoomByPlayerSocket(socket.id);
    if (!room) {
      socket.emit(SERVER_ERROR, { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    if (socket.id !== room.displaySocketId) {
      socket.emit(SERVER_ERROR, { code: 'NOT_AUTHORIZED', message: 'Only display can reset room' });
      return;
    }
    gameManager.resetRoom(room.roomId, roomManager);
    // Also clear players? Reset keeps players.
    // Emit updated state
    io.to(room.roomId).emit('room:state', roomManager.getRoomState(room.roomId));
    io.to(room.roomId).emit(LEADERBOARD_UPDATE, { entries: [] }); // Will be replaced
  });

  socket.on(DISPLAY_NEXT_ROUND, () => {
    // Same as start round for MVP
    socket.emit(DISPLAY_START_ROUND);
  });
}