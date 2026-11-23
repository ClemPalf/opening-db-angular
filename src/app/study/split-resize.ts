import { Directive, input, signal } from '@angular/core';

@Directive({
  selector: '[appSplitResize]',
  exportAs: 'splitResize',
  host: {
    role: 'separator',
    tabindex: '0',
    'aria-label': 'Board panel width',
    'aria-orientation': 'vertical',
    'aria-valuemin': '30',
    'aria-valuemax': '70',
    '[attr.aria-valuenow]': 'width()',
    '(pointerdown)': 'startResize($event, appSplitResize())',
    '(pointermove)': 'resize($event)',
    '(lostpointercapture)': 'stopResize($event)',
    '(keydown)': 'resizeWithKeyboard($event)',
  },
})
export class SplitResize {
  readonly appSplitResize = input.required<HTMLElement>();
  readonly width = signal(55);
  private drag:
    { pointerId: number; startX: number; startWidth: number; totalWidth: number } | undefined;

  protected startResize(event: PointerEvent, layout: HTMLElement): void {
    if (event.button !== 0 || !event.isPrimary) return;
    const separator = event.currentTarget as HTMLElement;
    separator.setPointerCapture(event.pointerId);
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: this.width(),
      totalWidth: layout.clientWidth,
    };
  }

  protected resize(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    this.setBoardWidth(drag.startWidth + ((event.clientX - drag.startX) / drag.totalWidth) * 100);
  }

  protected stopResize(event: PointerEvent): void {
    if (this.drag?.pointerId === event.pointerId) this.drag = undefined;
  }

  protected resizeWithKeyboard(event: KeyboardEvent): void {
    let nextWidth: number;
    switch (event.key) {
      case 'ArrowLeft':
        nextWidth = this.width() - 2;
        break;
      case 'ArrowRight':
        nextWidth = this.width() + 2;
        break;
      case 'Home':
        nextWidth = 30;
        break;
      case 'End':
        nextWidth = 70;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.setBoardWidth(nextWidth);
  }

  private setBoardWidth(width: number): void {
    this.width.set(Math.min(70, Math.max(30, Math.round(width))));
  }
}
