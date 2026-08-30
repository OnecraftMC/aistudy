import { TARGET_WORDS, ROOM_STATUS, PLAYER_STATUS, ROUND_STATUS, ERROR_CODES } from './constants';

export type TargetWord = typeof TARGET_WORDS[number];
export type RoomStatus = typeof ROOM_STATUS[keyof typeof ROOM_STATUS];
export type PlayerStatus = typeof PLAYER_STATUS[keyof typeof PLAYER_STATUS];
export type RoundStatus = typeof ROUND_STATUS[keyof typeof ROUND_STATUS];
export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];

export interface Player {
  playerId: string;
  socketId: string;
  roomId: string;
  displayName: string;
  status: PlayerStatus;
  connectedAt: number;
  currentRoundId: string | null;
  currentRoundScore: number;
  totalScore: number;
  solvedThisRound: boolean;
  solvedAt: number | null;
}

export interface Room {
  roomId: string;
  status: RoomStatus;
  displaySocketId: string | null;
  gameMode: string;
  playerIds: string[];
  currentRoundId: string | null;
  createdAt: number;
  maxPlayers: number;
  players: Map<string, Player>;
}

export interface Round {
  roundId: string;
  roomId: string;
  targetWord: TargetWord;
  status: RoundStatus;
  startAt: number | null;
  endAt: number | null;
  createdAt: number;
  solvedPlayers: Set<string>;
}

export interface LeaderboardEntry {
  id: number;
  roundId: string;
  playerId: string;
  displayName: string;
  score: number;
  elapsedMs: number;
  confidence: number;
  createdAt: number;
}

export interface RoomCreatedPayload {
  roomId: string;
  controllerUrl: string;
  status: RoomStatus;
  gameMode: string;
  maxPlayers: number;
}

export interface PlayerJoinPayload {
  roomId: string;
  displayName: string;
}

export interface PlayerJoinedPayload {
  player: {
    playerId: string;
    displayName: string;
    status: PlayerStatus;
  };
  playerCount: number;
}

export interface GameCountdownPayload {
  roundId: string;
  secondsRemaining: number;
  targetWord: TargetWord;
}

export interface GameStartPayload {
  roundId: string;
  targetWord: TargetWord;
  startAt: number;
  endAt: number;
}

export interface PlayerSolvedPayload {
  playerId: string;
  roundId: string;
  prediction: string;
  confidence: number;
}

export interface PlayerResultPayload {
  playerId: string;
  roundId: string;
  solved: boolean;
  score: number;
  elapsedMs: number;
  rank: number | null;
}

export interface GameOverPayload {
  roundId: string;
  rankings: Array<{
    playerId: string;
    displayName: string;
    score: number;
    elapsedMs: number;
    rank: number;
  }>;
}

export interface LeaderboardUpdatePayload {
  entries: Array<{
    rank: number;
    displayName: string;
    score: number;
  }>;
}

export interface StateSyncPayload {
  roomId: string;
  roomStatus: RoomStatus;
  round: {
    roundId: string | null;
    targetWord: TargetWord | null;
    startAt: number | null;
    endAt: number | null;
    status: RoundStatus | null;
  };
  players: Array<{
    playerId: string;
    displayName: string;
    status: PlayerStatus;
    solved: boolean;
    score: number;
  }>;
}

export interface ServerErrorPayload {
  code: ErrorCode;
  message: string;
}

export interface RoomState {
  roomId: string;
  status: RoomStatus;
  players: Player[];
  currentRound: Round | null;
}