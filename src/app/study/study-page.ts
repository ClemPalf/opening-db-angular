import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { form, FormField } from '@angular/forms/signals';
import { Chess } from 'chess.js';
import { StudyAnalysis } from '../analysis/study-analysis';
import { RepertoireLibrary } from '../repertoires/repertoire-library';
import { ReviewStorage } from '../review/review-storage';
import { findStudyPath, isDue, reviewPrompts, studyPathMoves } from '../review/review';
import type { BoardMark } from './board-mark';
import { Chessboard } from './chessboard';
import { SplitResize } from './split-resize';
import {
  type BoardMove,
  DEMO_PGN,
  exportRepertoire,
  importRepertoire,
  moveNumber,
  playMove,
  type StudyPosition,
  updatePosition,
} from './repertoire';

@Component({
  selector: 'app-study-page',
  imports: [Chessboard, FormField, RouterLink, SplitResize, StudyAnalysis],
  templateUrl: './study-page.html',
  styleUrls: ['./board-layout.css', './study-page.css'],
})
export class StudyPage {
  readonly id = input<string>();
  private readonly library = inject(RepertoireLibrary);
  protected readonly libraryError = this.library.storageError;
  protected readonly entry = computed(() =>
    this.library.repertoires().find(({ id }) => id === this.id()),
  );
  protected readonly title = computed(
    () => this.entry()?.name ?? (this.id() ? 'Repertoire unavailable' : 'Study repertoire'),
  );
  private readonly savedPgn = computed(() => this.entry()?.pgn);
  private readonly repertoire = computed((): StudyPosition | null => {
    const pgn = this.savedPgn();
    if (this.id() && pgn === undefined) return null;
    try {
      return pgn === null
        ? { fen: new Chess().fen(), move: null, continuations: [] }
        : importRepertoire(pgn ?? DEMO_PGN, pgn !== undefined);
    } catch {
      return null;
    }
  });
  private readonly reviewStorage = inject(ReviewStorage);
  private readonly resume =
    inject(ActivatedRoute).snapshot.queryParamMap.get('position')?.split(' ') ?? [];
  protected readonly reviewDue = computed(() => {
    const root = this.repertoire();
    const entry = this.entry();
    if (!root || !entry) return 0;
    const now = Date.now();
    try {
      return reviewPrompts([root], entry.side).filter(({ key }) =>
        isDue(this.reviewStorage.read(entry.id, key), now),
      ).length;
    } catch {
      return null;
    }
  });
  protected readonly reviewFrom = computed(() => studyPathMoves(this.path()));
  protected readonly flipped = linkedSignal(() => this.entry()?.side === 'black');
  protected readonly path = linkedSignal<readonly StudyPosition[]>(() => {
    const root = this.repertoire();
    return root ? findStudyPath(root, this.resume) : [];
  });
  protected readonly pending = linkedSignal({
    source: this.repertoire,
    computation: (): readonly StudyPosition[] => [],
  });
  protected readonly displayedPath = computed(() => [...this.path(), ...this.pending()]);
  protected readonly position = computed(() => this.displayedPath().at(-1));
  protected readonly lichessUrl = computed(() => {
    const path = this.displayedPath();
    const current = path.at(-1);
    if (!current) return null;
    let line: StudyPosition | undefined;
    for (let index = path.length - 1; index >= 0; index--) {
      const { fen, move } = path[index];
      line = { fen, move, continuations: line ? [line] : [] };
    }
    const color = this.flipped() ? 'black' : 'white';
    const pgn = line ? encodeURIComponent(exportRepertoire(line).trimEnd()) : '';
    const analysis = 'https://lichess.org/analysis';
    return path.length > 1 && pgn.length <= 5000
      ? analysis + '/pgn/' + pgn + '?color=' + color
      : analysis + '?fen=' + encodeURIComponent(current.fen) + '&color=' + color;
  });
  protected readonly moveNumber = computed(() => moveNumber(this.position()?.fen ?? ''));
  protected readonly isRepertoireTurn = computed(() => {
    const activeColor = this.position()?.fen.split(' ')[1];
    const repertoireColor = this.entry()?.side === 'black' ? 'b' : 'w';
    return activeColor === repertoireColor;
  });
  protected readonly savableCount = computed(() =>
    Math.max(0, this.pending().length - (this.isRepertoireTurn() ? 1 : 0)),
  );
  protected readonly drawing = signal(false);
  protected readonly markStatus = linkedSignal(() => {
    this.position()?.fen;
    return '';
  });
  private readonly chessboard = viewChild(Chessboard);
  protected readonly editError = signal('');
  protected readonly edit = signal<{ kind: 'annotation' | 'delete'; move: StudyPosition } | null>(
    null,
  );
  private readonly annotation = signal({ comment: '' });
  protected readonly annotationForm = form(this.annotation);
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');

  private readonly pageHeading = viewChild.required<ElementRef<HTMLElement>>('pageHeading');
  private readonly playedMoves = viewChild<ElementRef<HTMLElement>>('playedMoves');
  private readonly injector = inject(Injector);
  constructor() {
    afterNextRender(() => this.pageHeading().nativeElement.focus());
  }

  protected navigateWithKeyboard(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key.toLowerCase()) {
      case 'arrowleft':
        if (this.displayedPath().length > 1) this.rewind(this.displayedPath().length - 2);
        break;
      case 'arrowright':
        this.advance(false);
        break;
      case 'home':
        this.rewind(0);
        break;
      case 'end':
        this.advance(true);
        break;
      case 'f':
        this.flipped.update((flipped) => !flipped);
        break;
      default:
        return;
    }
    event.preventDefault();
    const focused = event.target;
    afterNextRender(
      () => {
        if (focused instanceof HTMLButtonElement && focused.disabled) {
          focused.closest('nav')?.focus();
        }
      },
      { injector: this.injector },
    );
  }

  protected choose(position: StudyPosition): void {
    this.path.update((path) => [...path, position]);
    afterNextRender(() => this.playedMoves()?.nativeElement.focus(), { injector: this.injector });
  }

  protected play(move: BoardMove): void {
    const current = this.position();
    if (!current || !this.entry()) return;
    this.editError.set('');
    const played = playMove(current.fen, move);
    const known = current.continuations.find((next) => next.move === played.move);
    if (known) this.path.update((path) => [...path, known]);
    else this.pending.update((pending) => [...pending, played]);
  }

  protected toggleDrawing(event: MouseEvent): void {
    this.drawing.update((drawing) => !drawing);
    this.markStatus.set('');
    if (this.drawing() && event.detail === 0) {
      afterNextRender(() => this.chessboard()?.focusBoard(), { injector: this.injector });
    }
  }

  protected toggleMark(mark: BoardMark): void {
    const position = this.position();
    if (!position) return;
    const marks = position.marks ?? [];
    const existing = marks.find(({ from, to }) => from === mark.from && to === mark.to);
    this.saveMarks(existing ? marks.filter((item) => item !== existing) : [...marks, mark]);
  }

  protected saveMarks(marks: readonly BoardMark[]): void {
    const position = this.position();
    if (!position || !this.entry()) return;
    const updated = { ...position, marks };
    if (this.pending().length) {
      this.pending.update((pending) => [...pending.slice(0, -1), updated]);
    } else if (!this.saveChanges(updated)) {
      return;
    }
    this.markStatus.set(marks.length + (marks.length === 1 ? ' drawing' : ' drawings'));
  }

  protected savePending(): void {
    const path = this.path();
    const current = path.at(-1);
    const count = this.savableCount();
    if (!current || !count) return;
    const saved = this.pending().slice(0, count);
    const remaining = this.pending().slice(count);
    let branch = saved[count - 1];
    for (let index = count - 2; index >= 0; index--) {
      branch = { ...saved[index], continuations: [branch] };
    }
    if (this.saveChanges({ ...current, continuations: [...current.continuations, branch] })) {
      const updatedPath = [...this.path()];
      let position = updatedPath.at(-1)?.continuations.at(-1);
      while (position) {
        updatedPath.push(position);
        position = position.continuations[0];
      }
      this.path.set(updatedPath);
      this.pending.set(remaining);
      afterNextRender(() => this.playedMoves()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected discardPending(): void {
    this.pending.set([]);
    this.editError.set('');
    afterNextRender(() => this.playedMoves()?.nativeElement.focus(), { injector: this.injector });
  }

  protected openEdit(kind: 'annotation' | 'delete', move: StudyPosition): void {
    this.editError.set('');
    this.annotation.set({ comment: move.comment ?? '' });
    this.edit.set({ kind, move });
    afterNextRender(() => this.editDialog().nativeElement.showModal(), { injector: this.injector });
  }

  protected closeEdit(): void {
    this.editDialog().nativeElement.close();
    this.edit.set(null);
    this.editError.set('');
  }

  protected submitEdit(event: Event): void {
    event.preventDefault();
    const edit = this.edit();
    const current = this.position();
    if (!edit || !current?.continuations.includes(edit.move)) {
      this.editError.set('This position changed. Close the dialog and try again.');
      return;
    }
    const comment = this.annotation().comment.trim();
    if (edit.kind === 'annotation' && /[{}]/.test(comment)) {
      this.editError.set('PGN comments cannot contain curly braces.');
      return;
    }
    const continuations =
      edit.kind === 'delete'
        ? current.continuations.filter((next) => next !== edit.move)
        : current.continuations.map((next) =>
            next === edit.move ? { ...next, comment: comment || undefined } : next,
          );
    if (this.saveChanges({ ...current, continuations })) {
      this.closeEdit();
      afterNextRender(() => this.playedMoves()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  private saveChanges(updated: StudyPosition): boolean {
    const entry = this.entry();
    if (!entry) return false;
    const path = this.path();
    const root = updatePosition(path, updated);
    const indices = path.slice(1).map((node, index) => path[index].continuations.indexOf(node));
    try {
      this.library.saveStudy(entry, root);
      const saved = this.repertoire();
      if (saved) {
        const restoredPath = [saved];
        for (const index of indices) restoredPath.push(restoredPath.at(-1)!.continuations[index]);
        this.path.set(restoredPath);
      }
      this.editError.set('');
      return true;
    } catch (error) {
      this.editError.set(error instanceof Error ? error.message : 'Could not save changes.');
      return false;
    }
  }

  protected advance(toEnd: boolean): void {
    const continuation = this.position()?.continuations[0];
    if (!continuation) return;
    const path = [...this.path(), continuation];
    if (toEnd) {
      let next = continuation.continuations[0];
      while (next) {
        path.push(next);
        next = next.continuations[0];
      }
    }
    this.path.set(path);
  }

  protected rewind(index: number): void {
    const savedLength = this.path().length;
    this.pending.update((pending) => pending.slice(0, Math.max(0, index + 1 - savedLength)));
    if (index < savedLength) this.path.update((path) => path.slice(0, index + 1));
  }
}
