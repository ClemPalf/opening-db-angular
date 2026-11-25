import { parseGames } from '@mliebelt/pgn-parser';
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { positionKey } from '../review/review';

export interface ObservedMove {
  readonly move: Move;
  readonly games: number;
}

export function indexOpeningGames(pgn: string): ReadonlyMap<string, readonly ObservedMove[]> {
  if (!pgn.trim() || pgn.length > 150_000) {
    throw new Error('Paste a game sample of up to 150,000 PGN characters.');
  }
  const games = parseGames(pgn);
  if (!games.length || games.length > 200 || games.some(({ moves }) => !moves.length)) {
    throw new Error('Paste between 1 and 200 games with moves.');
  }

  const positions = new Map<string, Map<string, ObservedMove>>();
  for (const game of games) {
    const seen = new Set<string>();
    const board = new Chess(game.tags?.FEN);
    for (const { notation } of game.moves.slice(0, 60)) {
      const key = positionKey(board.fen());
      const move = board.move(notation.notation, { strict: true });
      if (seen.has(key)) continue;
      seen.add(key);
      const counts = positions.get(key) ?? new Map<string, ObservedMove>();
      counts.set(move.san, { move, games: (counts.get(move.san)?.games ?? 0) + 1 });
      positions.set(key, counts);
    }
  }
  return new Map(
    [...positions].map(([key, moves]) => [
      key,
      [...moves.values()].sort((a, b) => b.games - a.games || a.move.san.localeCompare(b.move.san)),
    ]),
  );
}

const value: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

export interface MoveSuggestion {
  readonly move: Move;
  readonly score: number;
}

export function suggestMoves(fen: string): MoveSuggestion[] {
  const board = new Chess(fen);
  if (board.isGameOver()) return [];
  return orderedMoves(board)
    .map((move) => {
      board.move(move);
      const score = -search(board, 2, -Infinity, Infinity);
      board.undo();
      return { move, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

function search(board: Chess, depth: number, alpha: number, beta: number): number {
  if (board.isCheckmate()) return -100_000 - depth;
  if (board.isDraw()) return 0;
  if (depth === 0) {
    const material = board
      .board()
      .flat()
      .reduce((score, piece) => {
        if (!piece) return score;
        const rank = Number(piece.square[1]) - 1;
        const file = piece.square.charCodeAt(0) - 97;
        const centrality = 7 - Math.abs(rank - 3.5) - Math.abs(file - 3.5);
        const bonus = piece.type === 'k' || piece.type === 'r' ? 0 : centrality * 4;
        return score + (piece.color === board.turn() ? 1 : -1) * (value[piece.type] + bonus);
      }, 0);
    return material;
  }
  let best = -Infinity;
  for (const move of orderedMoves(board)) {
    board.move(move);
    best = Math.max(best, -search(board, depth - 1, -beta, -alpha));
    board.undo();
    if (best >= beta) break;
    alpha = Math.max(alpha, best);
  }
  return best;
}

function orderedMoves(board: Chess): Move[] {
  const priority = (move: Move) =>
    (move.captured ? value[move.captured] : 0) + (move.promotion ? value[move.promotion] : 0);
  return board.moves({ verbose: true }).sort((a, b) => priority(b) - priority(a));
}
