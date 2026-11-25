import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { positionKey } from '../review/review';
import type { BoardMove } from '../study/repertoire';
import { indexOpeningGames, type MoveSuggestion } from './position-analysis';

type SearchResult = 'idle' | 'running' | 'unavailable' | readonly MoveSuggestion[];

@Component({
  selector: 'app-study-analysis',
  imports: [FormField],
  templateUrl: './study-analysis.html',
  styles: `
    :host {
      display: block;
      margin-top: 16px;
    }
    summary {
      cursor: pointer;
      color: var(--accent);
      padding: 10px 0;
    }
    form {
      display: grid;
      gap: 8px;
      margin-bottom: 16px;
    }
    textarea {
      width: 100%;
    }
    form button {
      justify-self: start;
    }
    ul {
      padding-inline-start: 1.25rem;
    }
    li + li {
      margin-top: 8px;
    }
    li button {
      display: inline-flex;
      gap: 12px;
    }
  `,
})
export class StudyAnalysis {
  readonly fen = input.required<string>();
  readonly editable = input(false);
  readonly movePlayed = output<BoardMove>();
  private readonly pgn = signal({ sample: '' });
  protected readonly sampleForm = form(this.pgn);
  private readonly index = signal<ReturnType<typeof indexOpeningGames> | null>(null);
  protected readonly error = signal('');
  protected readonly observed = computed(() => this.index()?.get(positionKey(this.fen())) ?? []);
  protected readonly hasSample = computed(() => this.index() !== null);
  protected readonly total = computed(() =>
    this.observed().reduce((sum, move) => sum + move.games, 0),
  );
  protected readonly scores = linkedSignal<SearchResult>(() => {
    this.fen();
    return 'idle';
  });
  protected readonly suggestions = computed(() => {
    const result = this.scores();
    return typeof result === 'string' ? [] : result;
  });
  private readonly summary = viewChild.required<ElementRef<HTMLElement>>('summary');
  private readonly request = linkedSignal<{ fen: string } | null>(() => {
    this.fen();
    return null;
  });

  constructor() {
    effect((onCleanup) => {
      const request = this.request();
      const fen = this.fen();
      if (request?.fen !== fen) return;
      let worker: Worker | undefined;
      try {
        worker = new Worker(new URL('./position-analysis.worker', import.meta.url));
        const activeWorker = worker;
        const finish = (result: SearchResult) => {
          if (this.fen() === fen && this.request() === request) this.scores.set(result);
          this.request.update((active) => (active === request ? null : active));
        };
        const timeout = setTimeout(() => finish('unavailable'), 12_000);
        onCleanup(() => {
          clearTimeout(timeout);
          activeWorker.terminate();
        });
        activeWorker.onmessage = ({ data }: MessageEvent<MoveSuggestion[]>) => finish(data);
        activeWorker.onerror = () => finish('unavailable');
        activeWorker.postMessage(fen);
      } catch {
        worker?.terminate();
        this.scores.set('unavailable');
      }
    });
  }

  protected analyze(): void {
    if (this.scores() === 'running') return;
    this.scores.set('running');
    this.request.set({ fen: this.fen() });
  }

  protected loadSample(event: Event): void {
    event.preventDefault();
    try {
      this.index.set(indexOpeningGames(this.pgn().sample));
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not read the PGN sample.');
    }
  }

  protected percent(games: number): string {
    return (games / this.total()).toLocaleString(undefined, {
      style: 'percent',
      maximumFractionDigits: 1,
    });
  }

  protected evaluation(score: number): string {
    if (score >= 100_000) return 'Forced mate';
    if (score <= -100_000) return 'Allows mate';
    return (score > 0 ? '+' : '') + (score / 100).toFixed(2);
  }

  protected play(move: BoardMove): void {
    this.summary().nativeElement.focus();
    this.movePlayed.emit(move);
  }
}
