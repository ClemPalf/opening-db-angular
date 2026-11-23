import { DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';
import { type ReviewProgress } from './review';

const prefix = 'chessbook.review.v1.';

@Service()
export class ReviewStorage {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly changed = signal(0);

  constructor() {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(prefix))
        this.changed.update((value) => value + 1);
    };
    this.browser?.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => this.browser?.removeEventListener('storage', onStorage));
  }

  read(id: string, key: string): ReviewProgress | undefined {
    this.changed();
    try {
      const raw = this.browser?.localStorage.getItem(this.key(id, key));
      if (!raw) return undefined;
      const data: unknown = JSON.parse(raw);
      if (
        typeof data === 'object' &&
        data !== null &&
        'mastery' in data &&
        typeof data.mastery === 'number' &&
        data.mastery >= 0 &&
        data.mastery <= 100 &&
        'dueAt' in data &&
        typeof data.dueAt === 'number' &&
        Number.isFinite(data.dueAt)
      ) {
        return { mastery: data.mastery, dueAt: data.dueAt };
      }
    } catch {
      throw new Error('Could not read saved review progress.');
    }
    throw new Error('Could not read saved review progress.');
  }

  save(id: string, key: string, progress: ReviewProgress): void {
    if (!this.browser) throw new Error('Browser storage is unavailable.');
    this.browser.localStorage.setItem(this.key(id, key), JSON.stringify(progress));
    this.changed.update((value) => value + 1);
  }

  private key(id: string, position: string): string {
    return prefix + id + '.' + position;
  }
}
