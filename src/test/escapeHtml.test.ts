// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { escapeHtml } from '@/lib/utils';
import { encodeCourse, decodeCourse } from '@/utils/courseShare';
import type { Hole } from '@/types/game';

describe('F3 — XSS via a shared course link', () => {
  it('neutralises the tag-injection payload', () => {
    const out = escapeHtml('<img src=x onerror=alert(document.cookie)>');
    // `onerror=` survives as literal text — harmless, because no tag can form
    // around it once the angle brackets are escaped.
    expect(out).not.toContain('<');
    expect(out).not.toContain('>');
    expect(out).toBe('&lt;img src=x onerror=alert(document.cookie)&gt;');
  });

  it('neutralises the attribute-breakout payload', () => {
    const out = escapeHtml('Bar" onclick="alert(1)');
    expect(out).not.toContain('"');
    expect(out).toBe('Bar&quot; onclick=&quot;alert(1)');
  });

  it('escapes single quotes and ampersands', () => {
    expect(escapeHtml("O'Brien & Sons")).toBe('O&#39;Brien &amp; Sons');
  });

  it('handles non-string values without throwing', () => {
    expect(escapeHtml(4)).toBe('4');
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('a crafted share link survives decode but renders inert', () => {
    const holes: Hole[] = [
      { name: '<img src=x onerror=alert(1)>', drink: 'Beer', par: 4, time: '20:00', flags: [], activeRules: [] },
    ];
    const decoded = decodeCourse(encodeCourse(holes, 'münchen', 'biergolf'));
    expect(decoded).not.toBeNull();
    // The payload does survive decoding — that is fine; the popup must escape it.
    expect(decoded!.holes[0].name).toContain('<img');

    const popupFragment = `<div>1. ${escapeHtml(decoded!.holes[0].name)}</div>`;
    expect(popupFragment).not.toContain('<img');
    expect(popupFragment).toBe('<div>1. &lt;img src=x onerror=alert(1)&gt;</div>');
  });
});
