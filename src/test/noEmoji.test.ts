/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// The app draws its own icons (PinIcon, Glyph). This fails if an emoji or a
// stock line icon creeps back in, or a pin name has no file.
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

// shadcn primitives the app does not render are left as generated
const RENDERED_UI = ['dialog', 'sheet', 'toast'].map(n => join('src', 'components', 'ui', `${n}.tsx`));
const files = walk('src').filter(
  p => /\.(tsx?|css)$/.test(p) && !p.includes(`${join('src', 'test')}`) &&
    (!p.includes(join('components', 'ui')) || RENDERED_UI.includes(p)),
);

describe('icons', () => {
  it.each(files)('%s has no emoji or stock icon', file => {
    const src = readFileSync(file, 'utf8');
    expect(src.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u)?.[0]).toBeUndefined();
    expect(src).not.toContain('lucide-react');
  });

  it('every pin named in the source has a file', () => {
    const names = files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/(?:<PinIcon name=|popupPin\(|flag: |icon=)["']([a-z0-9-]+)["']/g)].map(m => m[1]));
    expect(names.length).toBeGreaterThan(30);
    expect(names.filter(n => !existsSync(join('public', 'emoji', `${n}.svg`)))).toEqual([]);
  });
});
