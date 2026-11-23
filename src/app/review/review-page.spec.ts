import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withComponentInputBinding } from '@angular/router';
import { Component } from '@angular/core';
import { afterEach, expect, it } from 'vitest';
import { RepertoireLibrary } from '../repertoires/repertoire-library';
import { ReviewPage } from './review-page';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class TestHost {}

afterEach(() => localStorage.clear());

it('retries a wrong move, accepts an alternative, and reloads the saved schedule', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'review/:id', component: ReviewPage }], withComponentInputBinding()),
    ],
  });
  const library = TestBed.inject(RepertoireLibrary);
  library.create('Open games', 'white', '1. e4 (1. d4) e5 2. Nf3 *');
  const [{ id }] = library.repertoires();
  const router = TestBed.inject(Router);
  const fixture = TestBed.createComponent(TestHost);
  const page: HTMLElement = fixture.nativeElement;
  const url = '/review/' + id;
  await router.navigateByUrl(url);
  await fixture.whenStable();
  const click = async (label: string) => {
    const button = Array.from(page.querySelectorAll('button')).find(
      (element) =>
        element.getAttribute('aria-label')?.startsWith(label) ||
        element.textContent.trim() === label,
    );
    expect(button).toBeDefined();
    button?.click();
    await fixture.whenStable();
  };

  await click('c2,');
  await click('c4,');
  expect(page.textContent).toContain('Try again.');
  await click('Hint');
  expect(page.textContent).toContain('Try a move from e2');
  await click('d2,');
  await click('d4,');
  expect(page.textContent).toContain('Correct.');
  await click('Continue');
  expect(page.textContent).toContain('1 incorrect');
  await click('Skip');
  expect(page.textContent).toContain('Session complete');
  expect(page.textContent).toContain('1 skipped');

  await router.navigateByUrl(url + '?limit=10');
  await fixture.whenStable();
  expect(page.textContent).toContain('Nothing due right now');
  await router.navigateByUrl(url + '?from=');
  await fixture.whenStable();
  expect(page.textContent).toContain('Move 1 of 2');
});
