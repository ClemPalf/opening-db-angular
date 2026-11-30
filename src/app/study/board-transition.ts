import type { Chess, Square } from 'chess.js';

type PieceSlide = { from: Square; to: Square };

export function boardTransition(previous: Chess, current: Chess) {
  const previousFen = previous.fen();
  const currentFen = current.fen();
  const ply = (fen: string) => {
    const [, turn, , , , fullMove] = fen.split(' ');
    return Number(fullMove) * 2 + (turn === 'b' ? 1 : 0);
  };
  const distance = ply(currentFen) - ply(previousFen);
  if (Math.abs(distance) !== 1) return;

  const forward = distance === 1;
  const earlier = forward ? previous : current;
  const laterFen = forward ? currentFen : previousFen;
  const move = earlier.moves({ verbose: true }).find(({ after }) => after === laterFen);
  if (!move) return;

  const slides: PieceSlide[] = [{ from: move.from, to: move.to }];
  const kingside = move.isKingsideCastle();
  if (kingside || move.isQueensideCastle()) {
    const rank = move.from[1];
    slides.push({
      from: ((kingside ? 'h' : 'a') + rank) as Square,
      to: ((kingside ? 'f' : 'd') + rank) as Square,
    });
  }
  return { move, forward, slides };
}
