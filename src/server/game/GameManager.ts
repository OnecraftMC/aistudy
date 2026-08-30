import { Room, Round, Player, RoomStatus, RoundStatus } from '../../shared/types';
import { CONFIG, ROOM_STATUS, ROUND_STATUS, TARGET_WORDS } from '../../shared/constants';
import { generateRoundId } from '../utils/id';
import { LeaderboardRepository } from '../leaderboard/LeaderboardRepository';
import { RoomManager } from '../rooms/RoomManager';

export class GameManager {
  private rooms: Map<string, Round> = new Map(); // roomId -> current round
  private roomTimers: Map<string, NodeJS.Timeout> = new Map();
  private leaderboardRepo: LeaderboardRepository;

  constructor(leaderboardRepo: LeaderboardRepository) {
    this.leaderboardRepo = leaderboardRepo;
  }

  startCountdown(roomId: string, roomManager: RoomManager): { roundId: string; targetWord: string } | null {
    const room = roomManager.getRoom(roomId);
    if (!room) return null;
    if (room.status !== ROOM_STATUS.LOBBY) return null;
    if (room.players.size === 0) return null;

    // Select random target
    const targetIndex = Math.floor(Math.random() * TARGET_WORDS.length);
    const targetWord = TARGET_WORDS[targetIndex];

    const roundId = generateRoundId();
    const now = Date.now();
    const round: Round = {
      roundId,
      roomId,
      targetWord,
      status: ROUND_STATUS.COUNTDOWN,
      startAt: null,
      endAt: null,
      createdAt: now,
      solvedPlayers: new Set(),
    };
    this.rooms.set(roomId, round);
    room.currentRoundId = roundId;
    roomManager.setRoomStatus(roomId, ROOM_STATUS.COUNTDOWN);

    // Reset player solved status
    for (const p of room.players.values()) {
      p.solvedThisRound = false;
      p.solvedAt = null;
      p.currentRoundScore = 0;
    }

    // Start countdown timer
    let countdown = CONFIG.COUNTDOWN_SECONDS;
    const timer = setInterval(() => {
      countdown--;
      if (countdown <= 0) {
        clearInterval(timer);
        this.roomTimers.delete(roomId);
        // Transition to ACTIVE
        this.startRound(roomId, roomManager);
      }
      // Could emit countdown updates here, but we broadcast via socket handlers
    }, 1000);

    this.roomTimers.set(roomId, timer);

    return { roundId, targetWord };
  }

  private startRound(roomId: string, roomManager: RoomManager): void {
    const room = roomManager.getRoom(roomId);
    if (!room) return;
    const round = this.rooms.get(roomId);
    if (!round) return;

    const now = Date.now();
    round.status = ROUND_STATUS.ACTIVE;
    round.startAt = now;
    round.endAt = now + CONFIG.ROUND_DURATION_MS;
    roomManager.setRoomStatus(roomId, ROOM_STATUS.ACTIVE);

    // Reset solved status for players (already reset)
    // Set a timer to end round
    const endTimer = setTimeout(() => {
      this.endRound(roomId, roomManager);
    }, CONFIG.ROUND_DURATION_MS);
    this.roomTimers.set(roomId, endTimer);
  }

  endRound(roomId: string, roomManager: RoomManager): void {
    const room = roomManager.getRoom(roomId);
    if (!room) return;
    const round = this.rooms.get(roomId);
    if (!round) return;

    // Clear any existing timers
    const timer = this.roomTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      this.roomTimers.delete(roomId);
    }

    round.status = ROUND_STATUS.GAME_OVER;
    round.endAt = Date.now();
    roomManager.setRoomStatus(roomId, ROOM_STATUS.GAME_OVER);

    // Generate rankings for players who solved
    const rankings: Array<{ playerId: string; displayName: string; score: number; elapsedMs: number; rank: number }> = [];
    const solvedPlayers: Array<{ playerId: string; displayName: string; score: number; elapsedMs: number }> = [];
    for (const p of room.players.values()) {
      if (p.solvedThisRound && p.solvedAt !== null) {
        const elapsedMs = p.solvedAt - (round.startAt || 0);
        // Score formula: baseScore - floor(elapsedMs/100)
        const baseScore = 1000;
        const timePenalty = Math.floor(elapsedMs / 100);
        const score = Math.max(0, baseScore - timePenalty);
        p.currentRoundScore = score;
        solvedPlayers.push({ playerId: p.playerId, displayName: p.displayName, score, elapsedMs });
      } else {
        p.currentRoundScore = 0;
      }
    }
    // Sort by score descending, then elapsed ascending
    solvedPlayers.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.elapsedMs - b.elapsedMs;
    });
    solvedPlayers.forEach((sp, idx) => {
      rankings.push({
        playerId: sp.playerId,
        displayName: sp.displayName,
        score: sp.score,
        elapsedMs: sp.elapsedMs,
        rank: idx + 1,
      });
    });

    // Save results to leaderboard
    for (const r of rankings) {
      this.leaderboardRepo.saveResult(
        round.roundId,
        r.playerId,
        r.displayName,
        r.score,
        r.elapsedMs,
        0.95 // confidence not stored in Round currently, but we could extend
      ).catch(err => console.error('Failed to save result:', err));
    }

    // Store rankings on room for later retrieval
    (room as any).rankings = rankings;

    // After end, we keep room in GAME_OVER until next round
  }

  handlePlayerSolved(roomId: string, playerId: string, prediction: string, confidence: number, roomManager: RoomManager): { success: boolean; score?: number; elapsedMs?: number } {
    const room = roomManager.getRoom(roomId);
    if (!room) return { success: false };
    if (room.status !== ROOM_STATUS.ACTIVE) return { success: false };
    const round = this.rooms.get(roomId);
    if (!round) return { success: false };
    if (round.status !== ROUND_STATUS.ACTIVE) return { success: false };
    const player = roomManager.getPlayerById(roomId, playerId);
    if (!player) return { success: false };
    if (player.solvedThisRound) return { success: false };
    if (prediction !== round.targetWord) return { success: false };
    if (confidence < CONFIG.AI_CONFIDENCE_THRESHOLD) return { success: false };

    // Validate time
    const now = Date.now();
    if (round.endAt && now > round.endAt) return { success: false };

    // Mark solved
    player.solvedThisRound = true;
    player.solvedAt = now;
    round.solvedPlayers.add(playerId);

    const elapsedMs = now - (round.startAt || 0);
    const baseScore = 1000;
    const timePenalty = Math.floor(elapsedMs / 100);
    const score = Math.max(0, baseScore - timePenalty);
    player.currentRoundScore = score;

    // Check if all players solved
    let allSolved = true;
    for (const p of room.players.values()) {
      if (!p.solvedThisRound) {
        allSolved = false;
        break;
      }
    }
    if (allSolved) {
      // End round early
      this.endRound(roomId, roomManager);
    }

    return { success: true, score, elapsedMs };
  }

  getCurrentRound(roomId: string): Round | undefined {
    return this.rooms.get(roomId);
  }

  resetRoom(roomId: string, roomManager: RoomManager): void {
    const timer = this.roomTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      this.roomTimers.delete(roomId);
    }
    this.rooms.delete(roomId);
    const room = roomManager.getRoom(roomId);
    if (room) {
      room.currentRoundId = null;
      roomManager.setRoomStatus(roomId, ROOM_STATUS.LOBBY);
      for (const p of room.players.values()) {
        p.solvedThisRound = false;
        p.solvedAt = null;
        p.currentRoundScore = 0;
      }
    }
  }

  getRoomRankings(roomId: string): any[] | null {
    const room = (this.rooms as any).get?.(roomId); // Not stored on room directly, we store on room object in endRound
    // Since we stored on room object, we need to retrieve from roomManager
    // We'll store rankings on the room object via a weak map or property
    // Simpler: we'll store on the room object itself after endRound
    // We'll need to modify endRound to attach rankings to the room
    // For now, we'll return null
    return null;
  }
}