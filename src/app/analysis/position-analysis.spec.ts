import { DEFAULT_POSITION } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { positionKey } from '../review/review';
import { indexOpeningGames, suggestMoves } from './position-analysis';

describe('opening frequencies', () => {
  it('counts only the first encounter per game and ignores side variations', () => {
    const games = indexOpeningGames(
      '1. Nf3 (1. e4) Nf6 2. Ng1 Ng8 3. d4 *\n\n1. Nf3 d5 *\n\n1. d4 *',
    );
    expect(
      games.get(positionKey(DEFAULT_POSITION))?.map(({ move, games }) => [move.san, games]),
    ).toEqual([
      ['Nf3', 2],
      ['d4', 1],
    ]);
    expect(() => indexOpeningGames('1. e5 *')).toThrow();
  });
});

describe('local move suggestions', () => {
  it('finds mate in one and handles a finished game', () => {
    const [mate] = suggestMoves('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
    expect(mate.move.san).toMatch(/#$/);
    expect(mate.score).toBeGreaterThan(100_000);
    expect(suggestMoves(mate.move.after)).toEqual([]);
  });
});
