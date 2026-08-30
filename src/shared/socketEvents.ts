// Display -> Server
export const DISPLAY_CREATE = 'display:create';
export const DISPLAY_START_ROUND = 'display:start-round';
export const DISPLAY_RESET_ROOM = 'display:reset-room';
export const DISPLAY_NEXT_ROUND = 'display:next-round';

// Player -> Server
export const PLAYER_JOIN = 'player:join';
export const PLAYER_LEAVE = 'player:leave';
export const PLAYER_SOLVED = 'player:solved';
export const PLAYER_REQUEST_STATE_SYNC = 'player:request-state-sync';

// Server -> Display/Player
export const ROOM_CREATED = 'room:created';
export const ROOM_STATE = 'room:state';
export const PLAYER_JOINED = 'player:joined';
export const PLAYER_LEFT = 'player:left';
export const PLAYER_STATUS = 'player:status';
export const GAME_COUNTDOWN = 'game:countdown';
export const GAME_START = 'game:start';
export const GAME_STATE = 'game:state';
export const PLAYER_SOLVED_BROADCAST = 'player:solved'; // server broadcast
export const PLAYER_RESULT = 'player:result';
export const GAME_OVER = 'game:over';
export const LEADERBOARD_UPDATE = 'leaderboard:update';
export const SERVER_ERROR = 'server:error';
export const STATE_SYNC = 'state:sync';