---
title: 'Configuring Chapter'
description: 'Everything that makes the site yours lives in a few files under src/config/. Here is what each setting does.'
pubDate: 'November 8 2026'
tags: ['Introduction', 'Astro']
category: 'Guides'
---

You can make Chapter yours without touching a component. Settings live in four files under `src/config/`.

## Site and author

`src/config/site.ts` holds the site title, URL and the author block in the left rail.

```ts title="src/config/site.ts"
export const SITE_CONFIG = {
  title: 'My Blog',
  description: 'Notes on the things I build.',
  author: 'Your Name',
  url: 'https://example.com',
  timeZone: 'America/New_York',
} as const;
```

Set `url` to your real domain: the sitemap, RSS feed, canonical links and `robots.txt` are built from it.

`timeZone` decides which calendar day a post belongs to. Leave it out and the build machine's time zone is used, which is fine until you build locally in one time zone and deploy from a server in another.

In `AUTHOR`, any link left as an empty string is hidden:

```ts
links: {
  github: 'https://github.com/you',
  x: '', // hidden
  email: 'mailto:you@example.com',
  rss: '/rss.xml',
},
```

## Categories, tags and series

Each post has one category and one to three tags.

- **Categories** are listed in `CATEGORIES`. Their order determines the colours in the yearly archive chart.
- **Tags** are listed in `TAGS`. Register an English-letter ID and a display name, for example `{ id: 'Printing', name: '3D 打印' }`. Use the ID in Markdown. You can change the display name without changing the URL.
- **Series** are tags listed in `SITE_SERIES`. Posts sharing a series tag are numbered "Part 1, Part 2…" by publish date, and each one lists the whole series under its title.

## Banner and footer

The home page banner draws a grid pattern in the theme colours until you add your own images in `src/config/banner.ts`, one for light mode and one for dark:

```ts title="src/config/banner.ts"
export const BANNER_CONFIG = {
  light: { src: '/banner/light.webp', position: 'center 60%' },
  dark: { src: '/banner/dark.webp', credit: { text: 'Artist', url: 'https://example.com' } },
};
```

Credit artwork you did not make: `credit` adds a small attribution pill.

`FOOTER` in `site.ts` sets the copyright line, the start year (shown as "2021–2026"), the license for your posts and the "Built with Astro & Chapter" credit. Set `license` to `null` to hide the license line on posts and in the footer.

## Interface text

Every label in the interface comes from `src/config/ui.ts`. To translate the theme, edit the strings there and set `LOCALE`:

```ts title="src/config/ui.ts"
export const LOCALE = {
  lang: 'en',
  ogLocale: 'en_US',
  dates: 'en-US',
} as const;
```

`dates` is passed to `Intl.DateTimeFormat`, so `'de-DE'` gives "1. November 2026" and `'ja-JP'` gives "2026年11月1日".
