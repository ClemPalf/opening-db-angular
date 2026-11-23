import type { StudyPosition } from '../study/repertoire';

interface ReviewPath {
  readonly position: StudyPosition;
  readonly previous?: ReviewPath;
}

export interface ReviewPrompt {
  readonly key: string;
  readonly line: ReviewPath;
  readonly answers: ReadonlyMap<string, StudyPosition>;
}

export interface ReviewProgress {
  readonly mastery: number;
  readonly dueAt: number;
}

export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function findStudyPath(root: StudyPosition, moves: readonly string[]): StudyPosition[] {
  const path = [root];
  for (const move of moves) {
    const next = path.at(-1)?.continuations.find((child) => child.move === move);
    if (!next) break;
    path.push(next);
  }
  return path;
}

export function studyPathMoves(path: readonly StudyPosition[]): string {
  return path
    .slice(1)
    .map(({ move }) => move)
    .join(' ');
}

export function reviewPrompts(
  path: readonly StudyPosition[],
  side: 'white' | 'black',
): ReviewPrompt[] {
  const prompts = new Map<string, ReviewPrompt>();
  let start: ReviewPath | undefined;
  for (const position of path) start = { position, previous: start };
  if (!start) return [];
  const pending = [start];
  for (let line = pending.pop(); line; line = pending.pop()) {
    const { position } = line;
    if (!position.continuations.length) continue;

    if (position.fen.split(' ')[1] === (side === 'white' ? 'w' : 'b')) {
      const key = positionKey(position.fen);
      const previous = prompts.get(key);
      const answers = new Map(previous?.answers);
      for (const move of position.continuations) {
        const result = positionKey(move.fen);
        if (!answers.has(result)) answers.set(result, move);
      }
      prompts.set(key, { key, line: previous?.line ?? line, answers });
    }
    for (let index = position.continuations.length - 1; index >= 0; index--) {
      pending.push({ position: position.continuations[index], previous: line });
    }
  }
  return [...prompts.values()];
}

export function promptPath(prompt: ReviewPrompt): StudyPosition[] {
  const path: StudyPosition[] = [];
  for (let line: ReviewPath | undefined = prompt.line; line; line = line.previous) {
    path.push(line.position);
  }
  return path.reverse();
}

export function isDue(progress: ReviewProgress | undefined, now: number): boolean {
  return !progress || progress.dueAt <= now;
}

export function scheduleReview(
  previous: ReviewProgress | undefined,
  now: number,
  attempt: { solved: boolean; elapsedMs: number; wrongAttempts: number; usedHint: boolean },
): ReviewProgress {
  const mastery = previous?.mastery ?? 30;
  if (!attempt.solved) {
    const penalty = Math.max(
      8,
      mastery * 0.22 + (attempt.wrongAttempts + 1) * 2.5 + (attempt.usedHint ? 3 : 0),
    );
    const next = Math.max(0, mastery - penalty);
    return { mastery: next, dueAt: now + Math.round(20 + next * 0.4) * 60_000 };
  }

  const bonus =
    attempt.elapsedMs <= 3000
      ? 0.12
      : attempt.elapsedMs <= 8000
        ? 0.05
        : attempt.elapsedMs > 20000
          ? -0.08
          : 0;
  const quality = Math.min(
    1.2,
    Math.max(0.25, 1 + bonus - attempt.wrongAttempts * 0.12 - (attempt.usedHint ? 0.15 : 0)),
  );
  const next = mastery + (100 - mastery) * 0.18 * quality;
  const hours = Math.min(24 * 180, Math.max(0.5, 4 * Math.pow(1.09, next - 30)));
  return { mastery: next, dueAt: now + Math.round(hours * 60) * 60_000 };
}
