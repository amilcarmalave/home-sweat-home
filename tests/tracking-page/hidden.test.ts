import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/**
 * Elements marked `hidden` must really be gone. A CSS `display` rule on a class
 * overrides the browser's [hidden] rule, which once left an invisible overlay
 * on top of the "Start camera" button and swallowed every click.
 */
test('every [hidden] element on the tracking page computes display:none', () => {
  const html = readFileSync(join(process.cwd(), 'tracking.html'), 'utf8');
  const css = readFileSync(join(process.cwd(), 'src', 'tracking-page', 'style.css'), 'utf8');
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const hiddenEls = [...document.querySelectorAll<HTMLElement>('[hidden]')];
  expect(hiddenEls.length).toBeGreaterThan(0);
  for (const el of hiddenEls) {
    expect(getComputedStyle(el).display, `#${el.id}`).toBe('none');
  }
});
