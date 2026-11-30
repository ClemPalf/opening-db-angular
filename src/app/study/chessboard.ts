import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Chess, type Move, type Square } from 'chess.js';
import { BoardDrawings } from './board-drawings';
import type { BoardMark } from './board-mark';
import { boardTransition } from './board-transition';
import type { BoardMove } from './repertoire';

const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

@Component({
  selector: 'app-chessboard',
  imports: [NgOptimizedImage, BoardDrawings],
  template: `
    <figure aria-label="Chess position">
      <div
        class="board"
        [attr.role]="editable() ? 'group' : null"
        [attr.aria-label]="
          drawing()
            ? 'Draw on chessboard. Select two squares for an arrow or the same square twice for a circle.'
            : editable()
              ? 'Chessboard, ' + turn() + ' to move'
              : null
        "
        #boardElement
        [attr.aria-hidden]="editable() ? null : 'true'"
      >
        @for (square of squares(); track square.label) {
          <button
            type="button"
            [attr.data-square]="square.label"
            [class.dark]="square.dark"
            [class.last-move]="square.lastMove"
            [class.selected]="selected() === square.label"
            [class.hinted]="hintSquare() === square.label"
            [class.destination]="destinations().has(square.label)"
            [class.capture]="!!square.image"
            [disabled]="!editable()"
            [tabIndex]="editable() && square.label === focused() ? 0 : -1"
            [attr.aria-label]="
              square.description + (destinations().has(square.label) ? ', legal destination' : '')
            "
            [attr.aria-pressed]="selected() === square.label ? 'true' : null"
            [draggable]="editable() && !drawing() && square.canMove"
            (focus)="focused.set(square.label)"
            (keydown)="onKey($event, $index)"
            (click)="activate(square.label)"
            (pointerdown)="startMark($event, square.label)"
            (pointerup)="finishMark($event, square.label)"
            (pointercancel)="cancelMark()"
            (contextmenu)="suppressContext($event)"
            (dragstart)="startDrag($event, square.label)"
            (dragover)="allowDrop($event, square.label)"
            (drop)="drop($event, square.label)"
            (dragend)="dragging = false"
          >
            @if (square.image; as image) {
              <img [ngSrc]="image" alt="" fill loading="eager" draggable="false" />
            }
          </button>
        }
        <app-board-drawings [marks]="marks()" [flipped]="flipped()" />
        <div class="ranks" aria-hidden="true">
          @for (rank of ranks(); track rank) {
            <small>{{ rank }}</small>
          }
        </div>
        <div class="files" aria-hidden="true">
          @for (file of files(); track file) {
            <small>{{ file }}</small>
          }
        </div>
      </div>
      <figcaption>
        FEN <code>{{ fen() }}</code>
      </figcaption>
    </figure>
    <dialog #promotionDialog aria-label="Choose a promotion piece" (close)="promotion.set([])">
      <h2>Promote pawn</h2>
      <div class="promotion-choices">
        @for (choice of promotion(); track choice.promotion) {
          <button type="button" (click)="promote(choice)">{{ promotionName(choice) }}</button>
        }
        <button type="button" class="secondary" (click)="promotionDialog.close()">Cancel</button>
      </div>
    </dialog>
  `,
  styles: `
    figure {
      margin: 0;
    }
    .board {
      --light-square: #f0d9b6;
      --dark-square: #b58863;
      --legal-destination: #34412e;
      position: relative;
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      grid-template-rows: repeat(8, minmax(0, 1fr));
      aspect-ratio: 1;
      overflow: hidden;
      background: var(--light-square);
      container-type: inline-size;
    }
    .board > button {
      position: relative;
      display: grid;
      place-items: center;
      color: #1f2c29;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      opacity: 1;
    }
    .board > .hinted {
      box-shadow: inset 0 0 0 4px #19251f;
    }
    .board > button:focus-visible {
      z-index: 2;
      outline: 3px solid #19251f;
      outline-offset: -3px;
    }
    .board > .dark {
      background: var(--dark-square);
    }
    .board > .last-move {
      box-shadow: inset 0 0 0 100vmax #9cc70080;
    }
    .board > .selected {
      box-shadow: inset 0 0 0 100vmax #14551e60;
    }
    .destination::after {
      content: '';
      position: absolute;
      width: 25%;
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--legal-destination);
      pointer-events: none;
    }
    .destination.capture::after {
      width: 100%;
      border: clamp(2px, 0.7cqw, 4px) solid var(--legal-destination);
      background: transparent;
    }
    img {
      object-fit: contain;
      pointer-events: none;
    }
    small {
      font:
        700 0.625rem/1 system-ui,
        sans-serif;
      color: #50351f;
    }
    .ranks,
    .files {
      display: grid;
      position: absolute;
      pointer-events: none;
      z-index: 1;
    }
    .ranks {
      inset: 0 0 0 auto;
      grid-template-rows: repeat(8, 1fr);
    }
    .ranks small {
      padding: 2px 2px 0 0;
    }
    .files {
      inset: auto 0 0 0;
      grid-template-columns: repeat(8, 1fr);
    }
    .files small {
      padding: 0 0 2px 2px;
    }
    .ranks small:nth-child(odd),
    .files small:nth-child(odd) {
      color: #171009;
    }
    figcaption {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .promotion-choices {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class Chessboard {
  readonly fen = input.required<string>();
  readonly flipped = input(false);
  readonly lastMove = input<readonly [Square, Square]>();
  readonly editable = input(false);
  readonly marks = input<readonly BoardMark[]>([]);
  readonly drawEnabled = input(false);
  readonly drawing = input(false);
  readonly markPlayed = output<BoardMark>();
  readonly hintSquare = input<Square>();
  readonly movePlayed = output<BoardMove>();

  private readonly board = computed(() => new Chess(this.fen()));
  protected readonly turn = computed(() => (this.board().turn() === 'w' ? 'White' : 'Black'));
  private readonly legal = computed(() =>
    this.editable() && !this.drawing() ? this.board().moves({ verbose: true }) : [],
  );
  protected readonly selected = linkedSignal(() => {
    this.fen();
    this.drawing();
    return null as Square | null;
  });
  private readonly selections = computed(() =>
    this.legal().filter(({ from }) => from === this.selected()),
  );
  protected readonly destinations = computed(() => new Set(this.selections().map(({ to }) => to)));
  protected readonly focused = linkedSignal<Square>(() => (this.flipped() ? 'h1' : 'a8'));
  protected readonly files = computed(() => (this.flipped() ? 'hgfedcba' : 'abcdefgh'));
  protected readonly ranks = computed(() => (this.flipped() ? '12345678' : '87654321'));
  protected readonly promotion = signal<readonly Move[]>([]);
  private readonly boardElement = viewChild.required<ElementRef<HTMLElement>>('boardElement');
  private readonly promotionDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('promotionDialog');
  private readonly injector = inject(Injector);
  protected dragging = false;
  private droppedMove: Move | undefined;
  private readonly markStart = linkedSignal(() => {
    this.fen();
    this.drawing();
    return null as Square | null;
  });
  private rightStart: { square: Square; fen: string } | null = null;

  constructor() {
    let previous: { position: Chess; flipped: boolean } | undefined;
    afterRenderEffect({
      write: (onCleanup) => {
        const position = this.board();
        const flipped = this.flipped();
        const board = this.boardElement().nativeElement;
        const before = previous;
        previous = { position, flipped };
        const drop = this.droppedMove;
        this.droppedMove = undefined;
        if (
          !before ||
          before.flipped !== flipped ||
          board.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ) {
          return;
        }

        const transition = boardTransition(before.position, position);
        if (!transition) return;
        const { move, forward, slides } = transition;
        const dropped = forward && drop?.before === move.before && drop.after === move.after;
        for (const [index, slide] of slides.entries()) {
          if (index === 0 && dropped) continue;
          const from = forward ? slide.from : slide.to;
          const to = forward ? slide.to : slide.from;
          const image = board.querySelector<HTMLImageElement>(`[data-square="${to}"] img`);
          if (!image?.animate) continue;
          const direction = flipped ? -1 : 1;
          const x = (from.charCodeAt(0) - to.charCodeAt(0)) * direction * 100;
          const y = (Number(to[1]) - Number(from[1])) * direction * 100;
          const animation = image.animate(
            [
              { transform: `translate(${x}%, ${y}%)`, zIndex: 1 },
              { transform: 'translate(0%, 0%)', zIndex: 1 },
            ],
            { duration: 150, easing: 'cubic-bezier(0.645, 0.045, 0.355, 1)' },
          );
          onCleanup(() => animation.cancel());
        }
      },
    });
  }

  protected readonly squares = computed(() => {
    const board = this.board().board().flat();
    if (this.flipped()) {
      board.reverse();
    }
    const lastMove = new Set<string>(this.lastMove());
    return board.map((piece, index) => {
      const row = Math.floor(index / 8);
      const col = index % 8;
      const label = (this.files()[col] + this.ranks()[row]) as Square;
      return {
        label,
        description:
          (piece
            ? label + ', ' + (piece.color === 'w' ? 'white ' : 'black ') + pieceNames[piece.type]
            : label + ', empty') +
          this.marks()
            .filter(({ from }) => from === label)
            .map(({ from, to }) => (from === to ? ', circled' : ', arrow to ' + to))
            .join(''),
        canMove: this.legal().some(({ from }) => from === label),
        lastMove: lastMove.has(label),
        dark: (row + col) % 2 === 1,
        image: piece ? 'pieces/' + piece.color + piece.type + '.svg' : null,
      };
    });
  });

  focusBoard(): void {
    this.boardElement().nativeElement.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
  }

  protected startMark(event: PointerEvent, square: Square): void {
    if (event.button === 2 && this.drawEnabled()) {
      this.rightStart = { square, fen: this.fen() };
    }
  }

  protected finishMark(event: PointerEvent, square: Square): void {
    if (event.button !== 2) return;
    const start = this.rightStart;
    this.rightStart = null;
    if (this.drawEnabled() && start?.fen === this.fen()) {
      this.markPlayed.emit({ from: start.square, to: square, color: 'G' });
    }
  }

  protected cancelMark(): void {
    this.rightStart = null;
  }

  protected suppressContext(event: MouseEvent): void {
    if (this.drawEnabled() && event.button === 2 && !event.shiftKey) event.preventDefault();
  }

  protected activate(square: Square, fromDrop = false): void {
    this.droppedMove = undefined;
    if (this.drawing()) {
      const from = this.markStart();
      this.markStart.set(from ? null : square);
      this.selected.set(from ? null : square);
      if (from) this.markPlayed.emit({ from, to: square, color: 'G' });
      return;
    }
    const moves = this.selections().filter(({ to }) => to === square);
    if (moves.length === 1) {
      if (fromDrop) this.droppedMove = moves[0];
      this.selected.set(null);
      this.movePlayed.emit(moves[0]);
    } else if (moves.length > 1) {
      this.promotion.set(moves);
      afterNextRender(() => this.promotionDialog().nativeElement.showModal(), {
        injector: this.injector,
      });
    } else {
      const selectable = this.legal().some(({ from }) => from === square);
      this.selected.set(selectable && this.selected() !== square ? square : null);
    }
  }

  protected promotionName(move: Move): string {
    return move.promotion ? pieceNames[move.promotion] : '';
  }

  protected promote(move: Move): void {
    this.promotionDialog().nativeElement.close();
    this.selected.set(null);
    if (this.legal().some((legal) => legal.before === move.before && legal.san === move.san)) {
      this.movePlayed.emit(move);
    }
  }

  protected onKey(event: KeyboardEvent, index: number): void {
    const offsets: Record<string, number> = {
      ArrowUp: index >= 8 ? -8 : 0,
      ArrowDown: index < 56 ? 8 : 0,
      ArrowLeft: index % 8 > 0 ? -1 : 0,
      ArrowRight: index % 8 < 7 ? 1 : 0,
    };
    if (event.key === 'Escape') {
      this.selected.set(null);
      this.markStart.set(null);
    }
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const square = event.currentTarget as HTMLElement;
    const next = square.parentElement?.children[index + offsets[event.key]];
    if (next instanceof HTMLElement) next.focus();
  }

  protected startDrag(event: DragEvent, square: Square): void {
    event.dataTransfer?.setData('text/plain', square);
    this.selected.set(square);
    this.dragging = true;
  }

  protected allowDrop(event: DragEvent, square: Square): void {
    if (this.dragging && this.destinations().has(square)) event.preventDefault();
  }

  protected drop(event: DragEvent, square: Square): void {
    if (!this.dragging || !this.destinations().has(square)) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).focus();
    this.activate(square, true);
  }
}
