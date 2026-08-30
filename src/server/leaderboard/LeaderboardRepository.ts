import { all, run } from '../db/database';
import { LeaderboardEntry } from '../../shared/types';
import { CONFIG } from '../../shared/constants';

export class LeaderboardRepository {
  async saveResult(roundId: string, playerId: string, displayName: string, score: number, elapsedMs: number, confidence: number): Promise<void> {
    const now = Date.now();
    await run(
      `INSERT INTO round_results (round_id, player_id, display_name, score, elapsed_ms, confidence, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [roundId, playerId, displayName, score, elapsedMs, confidence, now]
    );
  }

  async getTopScores(limit: number = CONFIG.LEADERBOARD_LIMIT): Promise<LeaderboardEntry[]> {
    const rows = await all(
      `SELECT id, round_id, player_id, display_name, score, elapsed_ms, confidence, created_at
       FROM round_results
       ORDER BY score DESC, elapsed_ms ASC, created_at ASC
       LIMIT ?`,
      [limit]
    );
    return rows.map((row: any) => ({
      id: row.id,
      roundId: row.round_id,
      playerId: row.player_id,
      displayName: row.display_name,
      score: row.score,
      elapsedMs: row.elapsed_ms,
      confidence: row.confidence,
      createdAt: row.created_at,
    }));
  }

  async getTopRanked(limit: number = CONFIG.LEADERBOARD_LIMIT): Promise<Array<{ rank: number; displayName: string; score: number }>> {
    const entries = await this.getTopScores(limit);
    return entries.map((entry, index) => ({
      rank: index + 1,
      displayName: entry.displayName,
      score: entry.score,
    }));
  }
}