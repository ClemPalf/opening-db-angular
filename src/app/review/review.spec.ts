import { describe, expect, it } from 'vitest';
import { importRepertoire } from '../study/repertoire';
import { isDue, reviewPrompts, scheduleReview } from './review';

describe('review', () => {
  it('indexes one prompt per position and accepts moves from transposing lines', () => {
    const root = importRepertoire('1. Nf3 Nf6 (1... Nc6 2. Nc3 Nf6 3. e4) 2. Nc3 Nc6 3. d4 *');
    const prompts = reviewPrompts([root], 'white');
    const transposition = prompts.find(({ answers }) => answers.size === 2);
    expect([...transposition!.answers.values()].map(({ move }) => move)).toEqual(['d4', 'e4']);
    expect(prompts.filter(({ key }) => key === transposition!.key)).toHaveLength(1);
    expect(reviewPrompts([root, root.continuations[0]], 'black')[0].answers.size).toBe(2);
  });

  it('uses the Flutter mastery gains and intervals and treats the due instant as inclusive', () => {
    const now = 123456;
    const attempt = { solved: true, elapsedMs: 3000, wrongAttempts: 0, usedHint: false };
    const solved = scheduleReview(undefined, now, attempt);
    expect(solved.mastery).toBeCloseTo(44.112);
    expect(solved.dueAt).toBe(now + 810 * 60_000);
    expect(isDue(solved, solved.dueAt - 1)).toBe(false);
    expect(isDue(solved, solved.dueAt)).toBe(true);
    const helped = scheduleReview(undefined, now, { ...attempt, usedHint: true, wrongAttempts: 1 });
    expect(helped.dueAt).toBeLessThan(solved.dueAt);
    const skipped = scheduleReview(undefined, now, { ...attempt, solved: false });
    expect(skipped.mastery).toBeCloseTo(20.9);
    expect(skipped.dueAt).toBe(now + 28 * 60_000);
  });
});
