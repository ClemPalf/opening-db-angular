import { Component, computed, input } from '@angular/core';
import type { Square } from 'chess.js';
import { type BoardMark, markColors } from './board-mark';

@Component({
  selector: 'app-board-drawings',
  template: `
    <svg aria-hidden="true" viewBox="0 0 800 800">
      @for (mark of shapes(); track $index) {
        @if (mark.from === mark.to) {
          <circle
            [attr.cx]="mark.x1"
            [attr.cy]="mark.y1"
            r="42"
            fill="none"
            [attr.stroke]="mark.color"
            stroke-width="9"
          />
        } @else {
          <g [attr.transform]="mark.transform" [attr.fill]="mark.color">
            <path [attr.d]="mark.arrow" />
          </g>
        }
      }
    </svg>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      opacity: 0.75;
    }
  `,
})
export class BoardDrawings {
  readonly marks = input.required<readonly BoardMark[]>();
  readonly flipped = input.required<boolean>();

  protected readonly shapes = computed(() =>
    this.marks().map(({ from, to, color }) => {
      const [x1, y1] = this.center(from);
      const [x2, y2] = this.center(to);
      const length = Math.hypot(x2 - x1, y2 - y1) - 14;
      const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      return {
        from,
        to,
        x1,
        y1,
        color: markColors[color],
        transform: `translate(${x1} ${y1}) rotate(${angle})`,
        arrow: `M 0 -8 H ${length - 30} V -21 L ${length} 0 L ${length - 30} 21 V 8 H 0 Z`,
      };
    }),
  );

  private center(square: Square): [number, number] {
    const x = (square.charCodeAt(0) - 97) * 100 + 50;
    const y = (8 - Number(square[1])) * 100 + 50;
    return this.flipped() ? [800 - x, 800 - y] : [x, y];
  }
}
