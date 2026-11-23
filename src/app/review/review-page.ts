import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { RepertoireLibrary } from '../repertoires/repertoire-library';
import { Chessboard } from '../study/chessboard';
import { SplitResize } from '../study/split-resize';
import {
  type BoardMove,
  importRepertoire,
  playMove,
  type StudyPosition,
} from '../study/repertoire';
import { ReviewStorage } from './review-storage';
import {
  findStudyPath,
  isDue,
  positionKey,
  promptPath,
  type ReviewPrompt,
  reviewPrompts,
  scheduleReview,
  studyPathMoves,
} from './review';

interface Session {
  readonly loadError: string;
  readonly hasScope: boolean;
  readonly prompts: readonly ReviewPrompt[];
  readonly index: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly skipped: number;
  readonly wrongAttempts: number;
  readonly usedHint: boolean;
  readonly shownAt: number;
  readonly result: StudyPosition | null;
  readonly feedback: string;
}

@Component({
  selector: 'app-review-page',
  imports: [Chessboard, RouterLink, SplitResize],
  templateUrl: './review-page.html',
  styleUrls: ['../study/board-layout.css', './review-page.css'],
  host: { '(keydown)': 'handleSpace($event)' },
})
export class ReviewPage {
  readonly id = input.required<string>();
  private readonly library = inject(RepertoireLibrary);
  private readonly storage = inject(ReviewStorage);
  private readonly injector = inject(Injector);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private readonly nextButton = viewChild<ElementRef<HTMLButtonElement>>('nextButton');
  private readonly resultHeading = viewChild<ElementRef<HTMLElement>>('resultHeading');
  protected readonly entry = computed(() =>
    this.library.repertoires().find(({ id }) => id === this.id()),
  );
  private readonly pgn = computed(() => this.entry()?.pgn);
  private readonly sourcePath = computed(() => this.query()?.get('from'));
  protected readonly flipped = linkedSignal(() => this.entry()?.side === 'black');
  protected readonly autoAdvance = signal(false);
  protected readonly error = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected readonly scope = computed(() => {
    const pgn = this.pgn();
    const side = this.entry()?.side;
    const from = this.sourcePath();
    if (!pgn || !side) return [];
    const root = importRepertoire(pgn, true);
    const moves = from ? from.split(' ') : [];
    const path = findStudyPath(root, moves);
    if (path.length !== moves.length + 1) return [];
    if (this.query()?.get('only') === '1') {
      const key = positionKey(path[path.length - 1].fen);
      return reviewPrompts([root], side).filter((prompt) => prompt.key === key);
    }
    return reviewPrompts(path, side);
  });
  protected readonly session = linkedSignal({
    source: () => ({ id: this.id(), pgn: this.pgn(), query: this.query() }),
    computation: (): Session => untracked(() => this.startSession()),
  });
  protected readonly prompt = computed(() => this.session().prompts[this.session().index]);
  protected readonly hintMove = computed(() => this.prompt()?.answers.values().next().value);
  protected readonly position = computed(
    () => this.session().result ?? this.prompt()?.line.position,
  );
  protected readonly lichessUrl = computed(
    () =>
      'https://lichess.org/analysis?fen=' +
      encodeURIComponent(this.position()?.fen ?? '') +
      '&color=' +
      (this.flipped() ? 'black' : 'white'),
  );
  protected readonly studyPosition = computed(() => {
    const prompt = this.prompt();
    return { position: prompt ? studyPathMoves(promptPath(prompt)) : '' };
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected play(move: BoardMove): void {
    const prompt = this.prompt();
    const position = this.position();
    if (!prompt || !position || this.session().result) return;
    const played = playMove(position.fen, move);
    const answer = prompt.answers.get(positionKey(played.fen));
    if (!answer) {
      this.session.update((state) => ({
        ...state,
        wrongAttempts: state.wrongAttempts + 1,
        feedback: 'Try again. ' + played.move + ' is outside your repertoire for this position.',
      }));
      return;
    }
    if (!this.save(prompt, true)) return;
    this.session.update((state) => ({ ...state, result: answer, feedback: 'Correct.' }));
    if (this.autoAdvance()) this.scheduleAdvance();
    afterNextRender(() => this.nextButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected hint(): void {
    this.session.update((state) => ({ ...state, usedHint: true }));
    this.focusBoard();
  }

  protected skip(): void {
    const prompt = this.prompt();
    if (!prompt || this.session().result || !this.save(prompt, false)) return;
    this.session.update((state) => ({ ...state, skipped: state.skipped + 1 }));
    this.advance('Skipped. An earlier review was scheduled.');
  }

  protected next(): void {
    const state = this.session();
    if (!state.result) return;
    this.session.set({
      ...state,
      correct: state.correct + Number(!state.wrongAttempts),
      incorrect: state.incorrect + Number(!!state.wrongAttempts),
    });
    this.advance('');
  }

  protected toggleAutoAdvance(checked: boolean): void {
    this.autoAdvance.set(checked);
    clearTimeout(this.timer);
    if (checked && this.session().result) this.scheduleAdvance();
  }

  protected handleSpace(event: KeyboardEvent): void {
    if (event.key !== ' ' || event.defaultPrevented || !this.session().result) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (
      event.target instanceof Element &&
      event.target.closest('button, a, input, summary, textarea')
    )
      return;
    event.preventDefault();
    this.next();
  }

  private scheduleAdvance(): void {
    const solved = this.session();
    this.timer = setTimeout(() => {
      if (this.session() === solved) this.next();
    }, 1000);
  }

  private save(prompt: ReviewPrompt, solved: boolean): boolean {
    const { shownAt, wrongAttempts, usedHint } = this.session();
    const now = Date.now();
    try {
      const previous = this.storage.read(this.id(), prompt.key);
      this.storage.save(
        this.id(),
        prompt.key,
        scheduleReview(previous, now, {
          solved,
          elapsedMs: now - shownAt,
          wrongAttempts,
          usedHint,
        }),
      );
      this.error.set('');
      return true;
    } catch {
      this.error.set('Could not save review progress. Check that browser storage is available.');
      return false;
    }
  }

  private advance(feedback: string): void {
    clearTimeout(this.timer);
    this.session.update((state) => ({
      ...state,
      ...this.freshAttempt(),
      index: state.index + 1,
      feedback,
    }));
    this.focusBoard();
  }

  private startSession(): Session {
    let prompts: ReviewPrompt[] = [];
    let loadError = '';
    let hasScope = false;
    try {
      const now = Date.now();
      const scope = this.scope();
      hasScope = scope.length > 0;
      prompts =
        this.sourcePath() == null
          ? scope.filter(({ key }) => isDue(this.storage.read(this.id(), key), now))
          : scope;
    } catch {
      loadError = 'Could not load review. Check access to saved progress.';
    }
    return {
      prompts: this.query()?.get('limit') === '10' ? prompts.slice(0, 10) : prompts,
      hasScope,
      loadError,
      index: 0,
      correct: 0,
      incorrect: 0,
      skipped: 0,
      ...this.freshAttempt(),
    };
  }

  private freshAttempt() {
    return { shownAt: Date.now(), wrongAttempts: 0, usedHint: false, result: null, feedback: '' };
  }

  private focusBoard(): void {
    afterNextRender(
      () => {
        const target =
          this.board()?.nativeElement.querySelector<HTMLElement>('button[tabindex="0"]');
        (target ?? this.resultHeading()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }
}
