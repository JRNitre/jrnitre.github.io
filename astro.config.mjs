import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { createIndex } from 'pagefind';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import react from "@astrojs/react";
import remarkMath from "remark-math";
import rehypeMathjax from "rehype-mathjax"
import tailwindcss from "@tailwindcss/vite";
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import remarkToc from 'remark-toc';
import remarkGfm from 'remark-gfm';
import swup from '@swup/astro';

import ExpressiveCode, { pluginFramesTexts } from 'astro-expressive-code';
import { pluginCollapsibleSections, pluginCollapsibleSectionsTexts } from '@expressive-code/plugin-collapsible-sections';
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers';
import { pluginLanguageBadge } from './plugins/expressive-code/language-badge';
import rehypeWrapTables from './plugins/rehype/wrap-tables';
import rehypeImageCompare from './plugins/rehype/image-compare.mjs';
import remarkTypst from './plugins/remark/typst.mjs';
import remarkSlicer from './plugins/remark/slicer.mjs';
import remarkLogic from './plugins/remark/logic.mjs';
import remarkRegister from './plugins/remark/register.mjs';
import remarkReferences from './plugins/remark/references.mjs';
import remarkWordCount from './plugins/remark/word-count.mjs';
import { SITE_CONFIG } from './src/config/site';
import { LOCALE, UI } from './src/config/ui';

const { collapsedLines, ...frameTexts } = UI.code;
pluginFramesTexts.addLocale(LOCALE.lang, frameTexts);
pluginCollapsibleSectionsTexts.addLocale(LOCALE.lang, { collapsedLines });

// https://astro.build/config
export default defineConfig({
  // On Vercel, use the production domain so a deployed demo does not point to the placeholder URL.
  site: process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : SITE_CONFIG.url,
  integrations: [swup({
    theme: false,
    animationClass: "transition-swup-",
    containers: ["#swup-header", "#swup-shell"],
    smoothScrolling: false,
    cache: true,
    preload: true,
    accessibility: true,
    updateHead: true,
    updateBodyClass: false,
    globalInstance: true,
  }), ExpressiveCode(
    {
      defaultLocale: LOCALE.lang,
      // v2: light uses github-light, dark uses tokyo-night
      themes: ['github-light', 'tokyo-night'],
      useDarkModeMediaQuery: false,
      // EC prefixes this with :root, so use class-only selectors (.dark is set on <html>)
      themeCssSelector: (theme) => (theme.type === 'dark' ? '.dark' : false),
      plugins: [
        pluginCollapsibleSections(),
        pluginLineNumbers(),
        pluginLanguageBadge(),
      ],
      defaultProps: {
        wrap: false,
        overridesByLang: {
          'shellsession': {
            showLineNumbers: false,
          },
        },
      },
      styleOverrides: {
        borderRadius: '12px',
        borderColor: 'transparent',
        codeBackground: 'var(--color-code-bg)',
        codeFontFamily: 'var(--font-mono)',
        codeFontSize: '0.84em',
        codeLineHeight: '1.75',
        frames: {
          editorBackground: 'var(--color-code-bg)',
          terminalBackground: 'var(--color-code-bg)',
          editorTabBarBackground: 'var(--color-code-header)',
          terminalTitlebarBackground: 'var(--color-code-header)',
          editorActiveTabBackground: 'transparent',
          editorActiveTabIndicatorTopColor: 'transparent',
          editorActiveTabIndicatorBottomColor: 'var(--color-accent)',
          editorTabBarBorderBottomColor: 'transparent',
          terminalTitlebarBorderBottomColor: 'transparent',
        },
        textMarkers: {
          delHue: 0,
          insHue: 180,
          markHue: 250
        }
      },
      frames: {
        showCopyToClipboardButton: true,
      }
    }
  ), sitemap({
    changefreq: 'weekly',
    priority: 0.7,
    entryLimit: 10000,
  }), react(), {
    name: 'chapter-search',
    hooks: {
      'astro:config:setup'({ command, injectRoute }) {
        if (command === 'dev') {
          injectRoute({
            pattern: '/pagefind/[...asset]',
            entrypoint: './src/lib/pagefind-dev.ts',
            prerender: false,
          });
        }
      },
      async 'astro:build:done'({ dir, logger }) {
        const { index, errors } = await createIndex({ excludeSelectors: ['.expressive-code .gutter'] });
        if (!index) throw new Error(errors.join('\n'));
        try {
          const scan = await index.addDirectory({ path: fileURLToPath(dir), glob: 'post/**/*.html' });
          if (scan.errors.length) throw new Error(scan.errors.join('\n'));
          const output = await index.writeFiles({ outputPath: fileURLToPath(new URL('pagefind/', dir)) });
          if (output.errors.length) throw new Error(output.errors.join('\n'));
          logger.info(`Indexed ${scan.page_count} posts`);
        } finally {
          await index.deleteIndex();
        }
      },
    },
  }],
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Vite 8 minifies CSS with Lightning CSS, which keeps only the last of
      // `-webkit-backdrop-filter` / `backdrop-filter`. esbuild keeps both.
      cssMinify: 'esbuild',
    },
  },
  markdown: {
    syntaxHighlight: false,
    // Astro 7 defaults to the Sätteri processor; the remark/rehype plugins below need unified().
    processor: unified({
      remarkPlugins: [
        remarkReferences,
        remarkWordCount,
        [remarkTypst, { defaultAlt: UI.post.typstFigure }],
        [remarkSlicer, UI.slicer],
        [remarkLogic, { title: UI.logic.title }],
        [remarkRegister, UI.register],
        remarkMath,
        remarkGfm,
        [remarkToc, { heading: 'Table of Contents', maxDepth: 3 }],
      ],
      rehypePlugins: [
        [rehypeImageCompare, UI.imageCompare.labels],
        rehypeWrapTables,
        rehypeSlug,
        [rehypeAutolinkHeadings, {
          behavior: 'append',
          properties: {
            class: 'heading-link',
            ariaLabel: UI.post.headingLink,
          },
        }],
        rehypeMathjax,
      ],
    }),
  },
  base: '',
  redirects: {
    '/1/': '/',
  },
});
