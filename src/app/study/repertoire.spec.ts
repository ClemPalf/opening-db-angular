import { describe, expect, it } from 'vitest';
import { exportRepertoire, importRepertoire, playMove } from './repertoire';

describe('importRepertoire', () => {
  it('attaches an alternative to the position before the move it replaces', () => {
    const [e4] = importRepertoire('1. e4 e5 (1... c5 {Sicilian} 2. Nf3) 2. Bc4 *').continuations;
    const [e5, c5] = e4.continuations;
    expect(e5.move).toBe('e5');
    expect(e5.continuations[0].move).toBe('Bc4');
    expect(c5.move).toBe('c5');
    expect(c5.comment).toBe('Sicilian');
    expect(c5.continuations[0].move).toBe('Nf3');
  });

  it('supports a PGN starting from a custom FEN and preserves the side to move', () => {
    const tree = importRepertoire(
      '[SetUp "1"]\n[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 40"]\n\n40... Ke3 *',
    );
    expect(tree.fen).toContain(' b ');
    expect(tree.continuations[0].move).toBe('Ke3');
    expect(tree.continuations[0].fen).toContain(' w ');
  });

  it('rejects an impossible move', () => {
    expect(() => importRepertoire('1. e5 *')).toThrow();
  });

  it('rejects empty and multiple-game imports', () => {
    expect(() => importRepertoire('')).toThrow('Paste a PGN');
    expect(() => importRepertoire('1. d4 *\n\n1. e4 *')).toThrow('one PGN game');
  });
});

describe('editing and exporting', () => {
  it('round trips a black-to-move setup with nested variations and annotations', () => {
    const root = importRepertoire(
      '[SetUp "1"]\n[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 40"]\n\n' +
        '40... Ke3 $1 {Main ( move )} (40... Kc3 41. Ke2 (41. Kc1) Kd4) 41. Ke1 *',
    );
    expect(importRepertoire(exportRepertoire(root))).toEqual(root);
    expect(root.continuations[0].nags).toEqual(['$1']);
    expect(importRepertoire(exportRepertoire({ ...root, continuations: [] }), true).fen).toBe(
      root.fen,
    );
  });

  it('preserves arrows and circled squares on the root, main line and alternatives', () => {
    const root = importRepertoire(
      '{Start [%cal Ge2e4]} 1. e4 {King pawn [%csl Ge4]} (1. d4 {[%cal Rd2d4]}) *',
    );
    expect(root.comment).toBe('Start');
    expect(root.marks).toEqual([{ color: 'G', from: 'e2', to: 'e4' }]);
    expect(root.continuations[0].marks).toEqual([{ color: 'G', from: 'e4', to: 'e4' }]);
    expect(importRepertoire(exportRepertoire(root))).toEqual(root);
  });

  it('applies castling, en passant and underpromotion and rejects illegal coordinates', () => {
    const castle = playMove('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', { from: 'e1', to: 'g1' });
    expect(castle.move).toBe('O-O');
    expect(castle.fen).toContain('R4RK1');
    const capture = playMove('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', { from: 'e5', to: 'd6' });
    expect(capture.fen).toContain('/3P4/8/');
    const fen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
    expect(playMove(fen, { from: 'a7', to: 'a8', promotion: 'n' }).move).toBe('a8=N');
    expect(() => playMove(fen, { from: 'a7', to: 'a8' })).toThrow();
  });
});
