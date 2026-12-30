import { expect, it } from 'vitest';
import { daysSincePost } from '../days-since-post';

it('counts calendar days across midnight in Shanghai', () => {
  expect(daysSincePost('2026.12.31', new Date('2026-12-31T15:59:59Z'))).toBe(0);
  expect(daysSincePost('2026.12.31', new Date('2026-12-31T16:00:00Z'))).toBe(1);
  expect(daysSincePost('2024.02.28', new Date('2024-03-01T00:00:00Z'))).toBe(2);
});
