import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { CATEGORIES, TAGS } from './config/site';

// The content files always reference IDs. Changing a display name needs no migration.
const categoryId = z.enum([...CATEGORIES.keys()], { error: '请填写 src/config/site.ts 中已注册的分类 ID' });
const tagIds = z.array(z.enum([...TAGS.keys()], { error: '请填写 src/config/site.ts 中已注册的标签 ID' }));
const unique = (ids: string[]) => new Set(ids).size === ids.length;

const blog = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
  // Type-check frontmatter using a schema
  schema: z.object({
    title: z.string(),
    // Optional: `toPost` falls back to the first paragraph of the body, then to the title.
    description: z.string().optional(),
    // Transform string to Date object
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    heroImage: z.string().optional(),
    tags: tagIds.min(1).max(3).refine(unique, '文章中不能重复使用同一个标签 ID'),
    isDraft: z.boolean().default(false),
    category: categoryId,
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    pubDate: z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.date()]),
    title: z.string().trim().optional(),
    tags: tagIds.refine(unique, '随笔中不能重复使用同一个标签 ID').default([]),
    isDraft: z.boolean().default(false),
  }),
});

export const collections = { blog, notes };
