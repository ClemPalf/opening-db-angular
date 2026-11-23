import { positionKey, type ReviewPrompt, reviewPrompts } from '../review/review';
import type { StudyPosition } from '../study/repertoire';

export interface OpeningComparison {
  readonly familiarPositions: number;
  readonly deviation?: { readonly prompt: ReviewPrompt; readonly played: StudyPosition };
}

export function compareOpening(
  repertoire: StudyPosition,
  game: StudyPosition,
  side: 'white' | 'black',
): OpeningComparison {
  const prompts = new Map(reviewPrompts([repertoire], side).map((prompt) => [prompt.key, prompt]));
  let familiarPositions = 0;
  for (
    let position = game, move = position.continuations[0];
    move;
    move = position.continuations[0]
  ) {
    const prompt = prompts.get(positionKey(position.fen));
    if (prompt) {
      familiarPositions++;
      if (!prompt.answers.has(positionKey(move.fen))) {
        return { familiarPositions, deviation: { prompt, played: move } };
      }
    }
    position = move;
  }
  return { familiarPositions };
}
