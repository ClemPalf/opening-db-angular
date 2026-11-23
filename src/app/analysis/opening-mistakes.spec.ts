import { describe, expect, it } from 'vitest';
import { importRepertoire } from '../study/repertoire';
import { compareOpening } from './opening-mistakes';

describe('opening mistakes', () => {
  const repertoire = importRepertoire('1. e4 e5 (1... c5) 2. Nf3 Nc6 3. Bb5 *');

  it('finds the first own-side deviation at a known position', () => {
    const game = importRepertoire('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *');
    const result = compareOpening(repertoire, game, 'white');
    expect(result.familiarPositions).toBe(3);
    expect(result.deviation?.played.move).toBe('Bc4');
    expect([...result.deviation!.prompt.answers.values()].map(({ move }) => move)).toEqual(['Bb5']);
  });

  it('accepts a black alternative and distinguishes an unfamiliar game', () => {
    const alternative = importRepertoire('1. e4 c5 2. a3 *');
    expect(compareOpening(repertoire, alternative, 'black')).toEqual({ familiarPositions: 1 });
    const unknown = importRepertoire('1. d4 d5 *');
    expect(compareOpening(repertoire, unknown, 'black')).toEqual({ familiarPositions: 0 });
  });
});
