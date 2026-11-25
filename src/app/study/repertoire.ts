import { parseGames } from '@mliebelt/pgn-parser';
import { Chess, DEFAULT_POSITION, type Move, type Square } from 'chess.js';

import { type BoardMark, parseMarks } from './board-mark';

export interface StudyPosition {
  readonly fen: string;
  readonly move: string | null;
  readonly comment?: string;
  readonly marks?: readonly BoardMark[];
  readonly nags?: readonly string[];
  readonly moveSquares?: readonly [Square, Square];
  readonly continuations: readonly StudyPosition[];
}

type ParsedMove = ReturnType<typeof parseGames>[number]['moves'][number];
type ImportPosition = Omit<StudyPosition, 'continuations'> & {
  continuations: ImportPosition[];
};

export type BoardMove = Pick<Move, 'from' | 'to' | 'promotion'>;

export function importRepertoire(pgn: string, allowEmpty = false): StudyPosition {
  if (pgn.trim().length === 0) {
    throw new Error('Paste a PGN with at least one move.');
  }
  if (pgn.length > 75_000) {
    throw new Error('This import supports PGN up to 75,000 characters.');
  }

  const [game, ...additionalGames] = parseGames(pgn);
  if (!game || additionalGames.length || (!allowEmpty && !game.moves.length)) {
    throw new Error('Import one PGN game with at least one move at a time.');
  }

  const root: ImportPosition = {
    fen: new Chess(game.tags?.FEN).fen(),
    move: null,
    comment: game.gameComment?.comment,
    marks: parseMarks(game.gameComment),
    continuations: [],
  };
  addLine(root, game.moves);
  return root;
}

function addLine(start: ImportPosition, moves: readonly ParsedMove[]): void {
  let position = start;
  for (const move of moves) {
    const child: ImportPosition = {
      ...playMove(position.fen, move.notation.notation),
      comment: move.commentAfter,
      marks: parseMarks(move.commentDiag),
      nags: move.nag?.length ? move.nag : undefined,
      continuations: [],
    };

    position.continuations.push(child);
    for (const variation of move.variations) {
      addLine(position, variation);
    }
    position = child;
  }
}

export function playMove(fen: string, move: BoardMove | string): StudyPosition {
  const board = new Chess(fen);
  const played = board.move(move, { strict: true });
  return {
    fen: board.fen(),
    move: played.san,
    moveSquares: [played.from, played.to],
    continuations: [],
  };
}

export function moveNumber(fen: string): string {
  const fields = fen.split(' ');
  return fields[5] + (fields[1] === 'w' ? '.' : '...');
}

export function updatePosition(
  path: readonly StudyPosition[],
  updated: StudyPosition,
): StudyPosition {
  for (let index = path.length - 2; index >= 0; index--) {
    const parent = path[index];
    const child = path[index + 1];
    updated = {
      ...parent,
      continuations: parent.continuations.map((next) => (next === child ? updated : next)),
    };
  }
  return updated;
}

export function exportRepertoire(root: StudyPosition): string {
  const tokens: string[] = [];
  const rootAnnotation = formatAnnotation(root);
  if (rootAnnotation) tokens.push(rootAnnotation);
  const pending: (string | { parent: StudyPosition; index: number })[] = [
    { parent: root, index: 0 },
  ];
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    if (typeof item === 'string') {
      tokens.push(item);
      continue;
    }
    const { parent, index } = item;
    const next = parent.continuations[index];
    if (!next) continue;
    tokens.push(moveNumber(parent.fen), next.move!, ...(next.nags ?? []));
    const annotation = formatAnnotation(next);
    if (annotation) tokens.push(annotation);
    pending.push({ parent: next, index: 0 });
    if (index === 0) {
      for (let sibling = parent.continuations.length - 1; sibling >= 1; sibling--) {
        pending.push(')', { parent, index: sibling }, '(');
      }
    }
  }
  const setup = root.fen === DEFAULT_POSITION ? '' : '[SetUp "1"]\n[FEN "' + root.fen + '"]\n\n';
  tokens.push('*');
  return setup + tokens.join(' ') + '\n';
}

function formatAnnotation(position: StudyPosition): string {
  const parts = position.comment ? [position.comment] : [];
  const arrows: string[] = [];
  const fields: string[] = [];
  for (const { color, from, to } of position.marks ?? []) {
    if (from === to) fields.push(color + from);
    else arrows.push(color + from + to);
  }
  if (arrows.length) parts.push('[%cal ' + arrows.join(',') + ']');
  if (fields.length) parts.push('[%csl ' + fields.join(',') + ']');
  return parts.length ? '{' + parts.join(' ') + '}' : '';
}

export const DEMO_PGN = '1. e4 e5 (1... c5 {Sicilian Defence} 2. Nf3 d6) 2. Nf3 Nc6 3. Bb5 *';
