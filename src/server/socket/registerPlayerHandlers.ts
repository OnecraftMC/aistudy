import { Server, Socket } from 'socket.io';
import { RoomManager } from '../rooms/RoomManager';
import { GameManager } from '../game/GameManager';
import { LeaderboardRepository } from '../leaderboard/LeaderboardRepository';
import { CONFIG, ROOM_STATUS, PLAYER_STATUS } from '../../shared/constants';
import {
  PLAYER_JOIN,
  PLAYER_LEAVE,
  PLAYER_SOLVED,
  PLAYER_REQUEST_STATE_SYNC,
  PLAYER_JOINED,
  PLAYER_LEFT,
  PLAYER_RESULT,
  GAME_OVER,
  LEADERBOARD_UPDATE,
  STATE_SYNC,
  SERVER_ERROR,
} from '../../shared/socketEvents';
import { PlayerJoinPayload, PlayerSolvedPayload, PlayerResultPayload, StateSyncPayload } from '../../shared/types';
import { isValidConfidence, isValidTargetWord } from '../utils/validation';

export function registerPlayerHandlers(io: Server, socket: Socket, roomManager: RoomManager, gameManager: GameManager, leaderboardRepo: LeaderboardRepository) {
  socket.on(PLAYER_JOIN, (payload: PlayerJoinPayload) => {
    try {
      const { roomId, displayName } = payload;
      if (!roomId || !displayName) {
        socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'Missing roomId or displayName' });
        return;
      }

      const result = roomManager.joinRoom(roomId, socket.id, displayName);
      if (!result) {
        // Check why failed
        const room = roomManager.getRoom(roomId);
        if (!room) {
          socket.emit(SERVER_ERROR, { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
        } else if (room.players.size >= room.maxPlayers) {
          socket.emit(SERVER_ERROR, { code: 'ROOM_FULL', message: 'Room is full' });
        } else {
          socket.emit(SERVER_ERROR, { code: 'INVALID_NAME', message: 'Invalid display name' });
        }
        return;
      }

      const { player, room } = result;
      socket.join(roomId);

      // Broadcast to display and other players
      io.to(roomId).emit(PLAYER_JOINED, {
        player: {
          playerId: player.playerId,
          displayName: player.displayName,
          status: player.status,
        },
        playerCount: room.players.size,
      });

      // Also send leaderboard to the player
      leaderboardRepo.getTopRanked(CONFIG.LEADERBOARD_LIMIT).then(entries => {
        socket.emit(LEADERBOARD_UPDATE, { entries });
      });

      console.log(`Player ${player.displayName} joined room ${roomId}`);
    } catch (error) {
      console.error('Player join error:', error);
      socket.emit(SERVER_ERROR, { code: 'SERVER_ERROR', message: 'Failed to join' });
    }
  });

  socket.on(PLAYER_SOLVED, (payload: PlayerSolvedPayload) => {
    try {
      const { playerId, roundId, prediction, confidence } = payload;
      if (!playerId || !roundId || !prediction || confidence === undefined) {
        socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'Missing required fields' });
        return;
      }
      if (!isValidConfidence(confidence)) {
        socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'Invalid confidence' });
        return;
      }
      if (!isValidTargetWord(prediction)) {
        socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'Invalid prediction' });
        return;
      }

      const room = roomManager.getRoomByPlayerSocket(socket.id);
      if (!room) {
        socket.emit(SERVER_ERROR, { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
        return;
      }

      const player = roomManager.getPlayer(socket.id);
      if (!player || player.playerId !== playerId) {
        socket.emit(SERVER_ERROR, { code: 'NOT_AUTHORIZED', message: 'Player mismatch' });
        return;
      }

      const currentRound = gameManager.getCurrentRound(room.roomId);
      if (!currentRound || currentRound.roundId !== roundId) {
        socket.emit(SERVER_ERROR, { code: 'INVALID_EVENT', message: 'Round mismatch' });
        return;
      }

      const result = gameManager.handlePlayerSolved(room.roomId, playerId, prediction, confidence, roomManager);
      if (!result.success) {
        // Could be already solved, not active, etc.
        socket.emit(SERVER_ERROR, { code: 'ALREADY_SOLVED', message: 'Unable to solve' });
        return;
      }

      // Broadcast to all that player solved
      io.to(room.roomId).emit('player:solved', {
        playerId,
        displayName: player.displayName,
        roundId,
      });

      // Send player result
      const resultPayload: PlayerResultPayload = {
        playerId,
        roundId,
        solved: true,
        score: result.score || 0,
        elapsedMs: result.elapsedMs || 0,
        rank: null, // will be updated at end
      };
      socket.emit(PLAYER_RESULT, resultPayload);

      // Check if round ended early
      const updatedRoom = roomManager.getRoom(room.roomId);
      if (updatedRoom && updatedRoom.status === ROOM_STATUS.GAME_OVER) {
        // Game over already triggered
        const round = gameManager.getCurrentRound(room.roomId);
        if (round) {
          // Get rankings from gameManager (stored on room)
          // We need to retrieve rankings from room object
          const rankings = (updatedRoom as any).rankings || [];
          io.to(room.roomId).emit(GAME_OVER, { roundId: round.roundId, rankings });
          // Leaderboard update
          leaderboardRepo.getTopRanked(CONFIG.LEADERBOARD_LIMIT).then(entries => {
            io.to(room.roomId).emit(LEADERBOARD_UPDATE, { entries });
          });
        }
      }

      console.log(`Player ${player.displayName} solved round ${roundId}`);
    } catch (error) {
      console.error('Player solve error:', error);
      socket.emit(SERVER_ERROR, { code: 'SERVER_ERROR', message: 'Failed to process solve' });
    }
  });

  socket.on(PLAYER_LEAVE, () => {
    const roomId = roomManager.getRoomByPlayerSocket(socket.id)?.roomId;
    if (roomId) {
      const leaveResult = roomManager.leaveRoom(socket.id);
      if (leaveResult) {
        const room = roomManager.getRoom(roomId);
        if (room) {
          io.to(roomId).emit(PLAYER_LEFT, {
            playerId: leaveResult.playerId,
            playerCount: room.players.size,
          });
        }
      }
    }
  });

  socket.on(PLAYER_REQUEST_STATE_SYNC, () => {
    const room = roomManager.getRoomByPlayerSocket(socket.id);
    if (!room) {
      socket.emit(SERVER_ERROR, { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    const round = gameManager.getCurrentRound(room.roomId);
    const statePayload: StateSyncPayload = {
      roomId: room.roomId,
      roomStatus: room.status,
      round: {
        roundId: round?.roundId || null,
        targetWord: round?.targetWord || null,
        startAt: round?.startAt || null,
        endAt: round?.endAt || null,
        status: round?.status || null,
      },
      players: Array.from(room.players.values()).map(p => ({
        playerId: p.playerId,
        displayName: p.displayName,
        status: p.status,
        solved: p.solvedThisRound,
        score: p.currentRoundScore,
      })),
    };
    socket.emit(STATE_SYNC, statePayload);
  });
}