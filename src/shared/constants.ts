export const CONFIG = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || 'http://localhost:3000',
  MAX_PLAYERS: parseInt(process.env.MAX_PLAYERS || '10', 10),
  ROUND_DURATION_MS: parseInt(process.env.ROUND_DURATION_MS || '20000', 10),
  COUNTDOWN_SECONDS: parseInt(process.env.COUNTDOWN_SECONDS || '3', 10),
  AI_CONFIDENCE_THRESHOLD: parseFloat(process.env.AI_CONFIDENCE_THRESHOLD || '0.90'),
  AI_INFERENCE_INTERVAL_MS: parseInt(process.env.AI_INFERENCE_INTERVAL_MS || '200', 10),
  LEADERBOARD_LIMIT: parseInt(process.env.LEADERBOARD_LIMIT || '10', 10),
  SQLITE_PATH: process.env.SQLITE_PATH || './data/game.db',
  ROOM_ID_LENGTH: 6,
  MAX_NAME_LENGTH: 16,
};

export const TARGET_WORDS = [
  'cat',
  'dog',
  'car',
  'bicycle',
  'house',
  'tree',
  'apple',
  'book',
  'phone',
  'star',
] as const;

export type TargetWord = typeof TARGET_WORDS[number];

export const ROOM_STATUS = {
  LOBBY: 'LOBBY',
  COUNTDOWN: 'COUNTDOWN',
  ACTIVE: 'ACTIVE',
  GAME_OVER: 'GAME_OVER',
  RESETTING: 'RESETTING',
} as const;

export type RoomStatus = typeof ROOM_STATUS[keyof typeof ROOM_STATUS];

export const PLAYER_STATUS = {
  CONNECTED: 'CONNECTED',
  WAITING: 'WAITING',
  ACTIVE: 'ACTIVE',
  SOLVED: 'SOLVED',
  DISCONNECTED: 'DISCONNECTED',
} as const;

export type PlayerStatus = typeof PLAYER_STATUS[keyof typeof PLAYER_STATUS];

export const ROUND_STATUS = {
  COUNTDOWN: 'COUNTDOWN',
  ACTIVE: 'ACTIVE',
  GAME_OVER: 'GAME_OVER',
} as const;

export type RoundStatus = typeof ROUND_STATUS[keyof typeof ROUND_STATUS];

export const ERROR_CODES = {
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  INVALID_NAME: 'INVALID_NAME',
  ROOM_NOT_JOINABLE: 'ROOM_NOT_JOINABLE',
  INVALID_EVENT: 'INVALID_EVENT',
  NOT_AUTHORIZED: 'NOT_AUTHORIZED',
  NOT_ACTIVE: 'NOT_ACTIVE',
  ALREADY_SOLVED: 'ALREADY_SOLVED',
  ROUND_EXPIRED: 'ROUND_EXPIRED',
  SERVER_ERROR: 'SERVER_ERROR',
  MODEL_LOAD_FAILED: 'MODEL_LOAD_FAILED',
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];