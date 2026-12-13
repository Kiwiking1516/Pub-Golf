// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { getScoreInfo, getScoreColor, formatScoreVsPar } from '@/utils/scoring';

describe('F8 — colour thresholds mirror the score labels', () => {
  const par = 4;
  const cases: Array<[number, string, string]> = [
    [par - 3, 'Albatross', 'text-score-albatross'],
    [par - 2, 'Eagle', 'text-score-eagle'],
    [par - 1, 'Birdie', 'text-score-birdie'],
    [par, 'Par', 'text-score-par'],
    [par + 1, 'Bogey', 'text-score-bogey'],
    [par + 2, 'Double', 'text-score-double'],
    [par + 3, 'Triple', 'text-score-triple'],
  ];

  it.each(cases)('score %i is %s / %s', (score, label, colorClass) => {
    expect(getScoreInfo(score, par).label).toBe(label);
    expect(getScoreColor(score, par)).toBe(colorClass);
  });

  it('label and colour never disagree across a wide range', () => {
    for (let score = 1; score <= 12; score++) {
      const { label } = getScoreInfo(score, par);
      const color = getScoreColor(score, par);
      expect(color).toBe(`text-score-${label.toLowerCase()}`);
    }
  });
});

describe('score formatting', () => {
  it('renders even par as E and signs the rest', () => {
    expect(formatScoreVsPar(0)).toBe('E');
    expect(formatScoreVsPar(3)).toBe('+3');
    expect(formatScoreVsPar(-3)).toBe('-3');
  });
});
