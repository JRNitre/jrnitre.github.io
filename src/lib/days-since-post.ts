import { formatListDate } from './posts-core';

// 按站点时区的日历日期计算，跨过午夜即算一天。
export function daysSincePost(dateText: string, now = new Date()): number {
  const midnight = (date: string) => Date.parse(date.replaceAll('.', '-') + 'T00:00:00Z');
  return Math.max(0, (midnight(formatListDate(now)) - midnight(dateText)) / 86_400_000);
}
