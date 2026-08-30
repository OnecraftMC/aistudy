import crypto from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes O/0, I/1 for clarity
const ID_LENGTH = 6;

export function generateRoomId(): string {
  let id = '';
  for (let i = 0; i < ID_LENGTH; i++) {
    const randomIndex = crypto.randomInt(0, ALPHABET.length);
    id += ALPHABET[randomIndex];
  }
  return id;
}

export function generatePlayerId(): string {
  return `p_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateRoundId(): string {
  return `r_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}