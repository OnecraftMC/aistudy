import { CONFIG } from '../../shared/constants';
import { TARGET_WORDS } from '../../shared/constants';

export function isValidDisplayName(name: string): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.length > CONFIG.MAX_NAME_LENGTH) return false;
  // Reject control characters
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return false;
  return true;
}

export function sanitizeDisplayName(name: string): string {
  let sanitized = name.trim();
  // Remove any control characters
  sanitized = sanitized.replace(/[\x00-\x1F\x7F]/g, '');
  // Limit length
  if (sanitized.length > CONFIG.MAX_NAME_LENGTH) {
    sanitized = sanitized.substring(0, CONFIG.MAX_NAME_LENGTH);
  }
  return sanitized;
}

export function isValidTargetWord(word: string): boolean {
  return TARGET_WORDS.includes(word as any);
}

export function isValidConfidence(confidence: number): boolean {
  return typeof confidence === 'number' && confidence >= 0 && confidence <= 1;
}