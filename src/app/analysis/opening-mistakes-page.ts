import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { RepertoireLibrary, type SavedRepertoire } from '../repertoires/repertoire-library';
import { promptPath, studyPathMoves } from '../review/review';
import { Chessboard } from '../study/chessboard';
import { importRepertoire } from '../study/repertoire';
import { compareOpening, type OpeningComparison } from './opening-mistakes';

@Component({
  selector: 'app-opening-mistakes',
  imports: [Chessboard, FormField, RouterLink],
  styleUrls: ['../study/board-layout.css', './opening-mistakes-page.css'],
  templateUrl: './opening-mistakes-page.html',
})
export class OpeningMistakesPage {
  private readonly library = inject(RepertoireLibrary);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly resultHeading = viewChild<ElementRef<HTMLElement>>('resultHeading');
  protected readonly entries = this.library.repertoires;
  protected readonly libraryError = this.library.storageError;
  private readonly game = signal({ id: '', pgn: '' });
  protected readonly gameForm = form(this.game);
  protected readonly comparison = signal<{
    entry: SavedRepertoire;
    outcome: OpeningComparison;
    path: string;
  } | null>(null);
  protected readonly error = signal('');

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  protected compare(event: SubmitEvent): void {
    event.preventDefault();
    this.comparison.set(null);
    this.error.set('');
    const { id, pgn } = this.game();
    const entry = this.entries().find((entry) => entry.id === id);
    if (!entry?.moveCount || !entry.pgn) {
      this.error.set('Choose a repertoire with saved moves.');
      return;
    }
    try {
      const outcome = compareOpening(
        importRepertoire(entry.pgn),
        importRepertoire(pgn),
        entry.side,
      );
      this.comparison.set({
        entry,
        outcome,
        path: outcome.deviation ? studyPathMoves(promptPath(outcome.deviation.prompt)) : '',
      });
      afterNextRender(() => this.resultHeading()?.nativeElement.focus(), {
        injector: this.injector,
      });
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not read this game.');
    }
  }
}
