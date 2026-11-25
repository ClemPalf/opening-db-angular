import type { Square } from 'chess.js';

export interface BoardMark {
  readonly from: Square;
  readonly to: Square;
  readonly color: 'G' | 'R' | 'Y' | 'B';
}

export const markColors = { G: '#15781b', R: '#a51d25', Y: '#795500', B: '#154ab1' };

export function parseMarks(
  diagram?: {
    colorArrows?: readonly string[];
    colorFields?: readonly string[];
  } | null,
): BoardMark[] | undefined {
  const marks: BoardMark[] = [];
  for (const value of [...(diagram?.colorArrows ?? []), ...(diagram?.colorFields ?? [])]) {
    if (/^[GRYB][a-h][1-8](?:[a-h][1-8])?$/.test(value)) {
      marks.push({
        color: value[0] as BoardMark['color'],
        from: value.slice(1, 3) as Square,
        to: (value.slice(3) || value.slice(1, 3)) as Square,
      });
    }
  }
  return marks.length ? marks : undefined;
}
