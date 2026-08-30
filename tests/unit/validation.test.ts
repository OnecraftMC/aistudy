import { describe, it, expect } from 'vitest';
import { isValidDisplayName, sanitizeDisplayName, isValidTargetWord, isValidConfidence } from '../../src/server/utils/validation';

describe('Validation', () => {
  it('validates display names', () => {
    expect(isValidDisplayName('Alice')).toBe(true);
    expect(isValidDisplayName('')).toBe(false);
    expect(isValidDisplayName('   ')).toBe(false);
    expect(isValidDisplayName('a'.repeat(17))).toBe(false);
    expect(isValidDisplayName('Bob123')).toBe(true);
    expect(isValidDisplayName('Test\x00')).toBe(false);
  });

  it('sanitizes display names', () => {
    expect(sanitizeDisplayName('  Alice  ')).toBe('Alice');
    expect(sanitizeDisplayName('Test\x00')).toBe('Test');
    expect(sanitizeDisplayName('a'.repeat(20))).toHaveLength(16);
  });

  it('validates target words', () => {
    expect(isValidTargetWord('cat')).toBe(true);
    expect(isValidTargetWord('dog')).toBe(true);
    expect(isValidTargetWord('elephant')).toBe(false);
  });

  it('validates confidence', () => {
    expect(isValidConfidence(0.9)).toBe(true);
    expect(isValidConfidence(1.2)).toBe(false);
    expect(isValidConfidence(-0.1)).toBe(false);
  });
});