import { Room, Player, RoomStatus } from '../../shared/types';
import { CONFIG, ROOM_STATUS } from '../../shared/constants';
import { generateRoomId, generatePlayerId } from '../utils/id';
import { isValidDisplayName, sanitizeDisplayName } from '../utils/validation';

export class RoomManager {
  private rooms: Map<string, Room> = new Map();
  private playerToRoom: Map<string, string> = new Map(); // socketId -> roomId

  createRoom(displaySocketId: string): Room {
    let roomId: string;
    let attempts = 0;
    do {
      roomId = generateRoomId();
      attempts++;
      if (attempts > 100) throw new Error('Failed to generate unique room ID');
    } while (this.rooms.has(roomId));

    const room: Room = {
      roomId,
      status: ROOM_STATUS.LOBBY,
      displaySocketId,
      gameMode: 'standard',
      playerIds: [],
      currentRoundId: null,
      createdAt: Date.now(),
      maxPlayers: CONFIG.MAX_PLAYERS,
      players: new Map(),
    };
    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  getRoomByPlayerSocket(socketId: string): Room | undefined {
    const roomId = this.playerToRoom.get(socketId);
    if (!roomId) return undefined;
    return this.rooms.get(roomId);
  }

  joinRoom(roomId: string, socketId: string, displayName: string): { player: Player; room: Room } | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.status !== ROOM_STATUS.LOBBY && room.status !== ROOM_STATUS.GAME_OVER) {
      return null; // Only join in lobby or game over states
    }
    if (room.players.size >= room.maxPlayers) return null;
    if (!isValidDisplayName(displayName)) return null;

    const sanitizedName = sanitizeDisplayName(displayName);
    // Check for duplicate name (optional, but we allow it with a suffix maybe)
    // For simplicity, we allow duplicates but could add a suffix.
    // We'll just ensure unique player IDs.
    const playerId = generatePlayerId();
    const player: Player = {
      playerId,
      socketId,
      roomId,
      displayName: sanitizedName,
      status: 'CONNECTED',
      connectedAt: Date.now(),
      currentRoundId: null,
      currentRoundScore: 0,
      totalScore: 0,
      solvedThisRound: false,
      solvedAt: null,
    };
    room.players.set(playerId, player);
    room.playerIds.push(playerId);
    this.playerToRoom.set(socketId, roomId);
    return { player, room };
  }

  leaveRoom(socketId: string): { roomId: string; playerId: string } | null {
    const roomId = this.playerToRoom.get(socketId);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.playerToRoom.delete(socketId);
      return null;
    }
    let removedPlayerId: string | null = null;
    for (const [pid, p] of room.players) {
      if (p.socketId === socketId) {
        removedPlayerId = pid;
        room.players.delete(pid);
        const idx = room.playerIds.indexOf(pid);
        if (idx > -1) room.playerIds.splice(idx, 1);
        break;
      }
    }
    if (removedPlayerId) {
      this.playerToRoom.delete(socketId);
      return { roomId, playerId: removedPlayerId };
    }
    return null;
  }

  removeRoom(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    // Remove all player mappings
    for (const pid of room.playerIds) {
      const p = room.players.get(pid);
      if (p) {
        this.playerToRoom.delete(p.socketId);
      }
    }
    this.rooms.delete(roomId);
    return true;
  }

  getRoomState(roomId: string): any {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const players = Array.from(room.players.values()).map(p => ({
      playerId: p.playerId,
      displayName: p.displayName,
      status: p.status,
      solved: p.solvedThisRound,
      score: p.currentRoundScore,
    }));
    return {
      roomId: room.roomId,
      status: room.status,
      players,
      currentRound: null, // will be filled by GameManager
    };
  }

  setRoomStatus(roomId: string, status: RoomStatus): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    room.status = status;
    return true;
  }

  getPlayer(socketId: string): Player | undefined {
    const roomId = this.playerToRoom.get(socketId);
    if (!roomId) return undefined;
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    for (const p of room.players.values()) {
      if (p.socketId === socketId) return p;
    }
    return undefined;
  }

  getPlayerById(roomId: string, playerId: string): Player | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    return room.players.get(playerId);
  }
}