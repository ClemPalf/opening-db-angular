import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepertoireLibrary } from '../repertoires/repertoire-library';
import { StudyPage } from './study-page';

describe('StudyPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => localStorage.removeItem('chessbook.repertoires'));
  it('lets the user choose a variation and return to the root', async () => {
    const fixture = TestBed.createComponent(StudyPage);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (text: string) => {
      const button = Array.from(page.querySelectorAll('button')).find(
        (candidate) => candidate.textContent.trim() === text,
      );
      expect(button).toBeDefined();
      button?.click();
      await fixture.whenStable();
    };

    await click('e4');
    await click('c5');
    expect(page.textContent).toContain('Sicilian Defence');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('c5');

    await click('Start');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('Start');
    expect(page.textContent).not.toContain('Sicilian Defence');
  });

  it('follows the chosen branch to its end and returns to the start', async () => {
    const fixture = TestBed.createComponent(StudyPage);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      const button = page.querySelector<HTMLButtonElement>(selector);
      expect(button).toBeDefined();
      button?.click();
      await fixture.whenStable();
    };

    await click('[aria-label="Next move"]');
    const continuation = Array.from(page.querySelectorAll('button')).find(
      (button) => button.textContent.trim() === 'c5',
    );
    expect(continuation).toBeDefined();
    continuation?.click();
    await fixture.whenStable();
    expect(page.querySelectorAll('.last-move')).toHaveLength(2);

    await click('[aria-label="Go to end of line"]');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('d6');
    await click('[aria-label="Go to start"]');
    expect(page.querySelectorAll('.last-move')).toHaveLength(0);
  });

  it('keeps board shortcuts separate from split-view resizing', async () => {
    const fixture = TestBed.createComponent(StudyPage);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const press = async (element: Element, key: string) => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await fixture.whenStable();
    };
    const separator = page.querySelector('[role="separator"]')!;
    const controls = page.querySelector('.board-controls')!;

    await press(separator, 'End');
    expect(separator.getAttribute('aria-valuenow')).toBe('70');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('Start');

    await press(controls, 'ArrowRight');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('e4');
    await press(controls, 'f');
    expect(page.querySelector('[aria-label="Flip board"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('saves a new branch through the last repertoire move and retains the pending reply', async () => {
    const library = TestBed.inject(RepertoireLibrary);
    library.create('White', 'white', '1. e4 e5 *');
    const [saved] = library.repertoires();
    const fixture = TestBed.createComponent(StudyPage);
    fixture.componentRef.setInput('id', saved.id);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      const button = page.querySelector<HTMLButtonElement>(selector);
      expect(button).toBeTruthy();
      button!.click();
      await fixture.whenStable();
    };
    const play = async (from: string, to: string) => {
      await click(`button[aria-label^="${from},"]`);
      await click(`button[aria-label^="${to},"]`);
    };

    await play('e2', 'e4');
    await play('c7', 'c5');
    expect(page.querySelector<HTMLButtonElement>('.card button:disabled')?.textContent).toContain(
      'Save',
    );
    expect(library.repertoires()[0].moveCount).toBe(2);
    await play('g1', 'f3');
    await play('d7', 'd6');
    await click('.card .button-row button:not(.secondary)');
    expect(library.repertoires()[0].moveCount).toBe(4);
    expect(library.repertoires()[0].pgn).toContain('1... c5 2. Nf3');
    expect(library.repertoires()[0].pgn).not.toContain('d6');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('d6');
    expect(page.querySelectorAll('.pending')).toHaveLength(1);
    await click('[aria-label="Previous move"]');
    expect(page.querySelector('[aria-current="step"]')?.textContent.trim()).toBe('Nf3');
    expect(page.querySelectorAll('.pending')).toHaveLength(0);
  });
});
