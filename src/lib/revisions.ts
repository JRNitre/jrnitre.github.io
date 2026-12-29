import { z } from 'astro/zod';
import { formatListDate } from './posts-core';

const revision = z.object({
  version: z.string().trim().min(1, '请填写版本号')
    .transform((value) => value.replace(/^v?(?=\d)/i, 'v')),
  // YAML can supply a Date. Keep only its calendar day in the site's timezone.
  date: z.union([z.iso.date(), z.date().transform(date => formatListDate(date).replaceAll('.', '-'))])
    .transform(day => new Date(day)),
  changes: z.array(z.string().trim().min(1, '修订说明不能为空')).min(1, '请至少填写一条修订说明'),
});

export type Revision = z.output<typeof revision>;
export const revisionsSchema = z.array(revision).optional();

interface ArticleDates {
  title: string;
  pubDate: Date;
  updatedDate?: Date;
  revisions?: Revision[];
}

export function checkRevisions({ title, pubDate, updatedDate, revisions }: ArticleDates, ctx: z.RefinementCtx) {
  if (!revisions?.length) return;
  const published = formatListDate(pubDate);
  const versions = new Set<string>();
  let latest = '';
  for (const [i, { version, date }] of revisions.entries()) {
    if (versions.has(version)) {
      ctx.addIssue({ code: 'custom', path: ['revisions', i, 'version'], message: `版本号重复：${version}` });
    }
    versions.add(version);
    const day = formatListDate(date);
    if (day < published) {
      ctx.addIssue({ code: 'custom', path: ['revisions', i, 'date'], message: '修订日期不能早于发布日期' });
    }
    if (day > latest) latest = day;
  }
  if (updatedDate && formatListDate(updatedDate) !== latest) {
    console.warn(`《${title}》的 updatedDate 与修订记录不一致，将使用最新修订日期 ${latest}。`);
  }
}
