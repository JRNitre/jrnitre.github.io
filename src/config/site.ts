import { indexTerms } from '../lib/taxonomy';

// Site configuration: edit this file to make the theme yours.
export const SITE_CONFIG = {
  title: 'JRNitre\'s Blog',
  description: 'nullptr',
  author: 'JRNitre',
  url: 'https://jrnitre.cn',
  /**
   * IANA time zone for post dates, e.g. 'America/New_York' or 'Asia/Taipei'. Leave undefined to use
   * the build machine's time zone. Set it if your local and deploy machines differ, so dates do not
   * shift by a day.
   */
  timeZone: 'Asia/Shanghai' as string | undefined,
} as const;

// Default images (files in public/)
export const IMAGES = {
  /** Fallback social card for pages without a cover image. */
  defaultBlog: '/og-default.png',
  defaultAvatar: '/avatar.svg',
} as const;

// Legacy exports for backward compatibility
export const SITE_TITLE = SITE_CONFIG.title;
export const SITE_DESCRIPTION = SITE_CONFIG.description;
export const DEFAULT_BLOG_IMAGE = IMAGES.defaultBlog;
export const DEFAULT_AVATAR = IMAGES.defaultAvatar;

// Author block. Leave a link empty ('') to hide it.
export const AUTHOR = {
  name: 'JRNitre',
  role: '嵌入式开发 · 3D 打印',
  bio: '人生如逆旅，我亦是行人',
  avatar: IMAGES.defaultAvatar,
  links: {
    github: 'https://github.com/JRNitre',
    x: '',
    email: 'mailto:nichinichisou67@outlook.com',
    rss: '',
  },
} as const;

// Site footer.
export const FOOTER: {
  /** First year of the site, shown as "2021–2026". Leave undefined to show only the current year. */
  startYear?: number;
  /** License for your posts, shown on the right. Set to null to hide it. */
  license: { name: string; url: string } | null;
  /** Show "Built with Astro & Chapter". */
  showCredit: boolean;
} = {
  startYear: undefined,
  license: { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  showCredit: true,
};

// 在 Markdown 和网址中使用 id（仅英文字母，忽略大小写查重）。修改 name 不会改变链接。
// 分类顺序也决定年度分布图的颜色。
export const CATEGORIES = indexTerms([
  { id: 'Guides', name: '指南' },
  { id: 'Writing', name: '写作' },
  { id: 'Customization', name: '主题定制' },
  { id: 'Graphics', name: '计算机图形学' },
  { id: 'FlightSimulation', name: '模拟飞行' },
  { id: 'AmateurRadio', name: '业余无线电' },
  { id: 'NotCate', name: '未分类' },
]);

// 文章和随笔共用标签定义，分别统计。
export const TAGS = indexTerms([
  { id: 'Astro', name: 'Astro' },
  { id: 'Markdown', name: 'Markdown' },
  { id: 'CSS', name: 'CSS' },
  { id: 'TypeScript', name: 'TypeScript' },
  { id: 'Introduction', name: '入门' },
  { id: 'Code', name: '代码块' },
  { id: 'Math', name: '数学' },
  { id: 'Images', name: '图片' },
  { id: 'Tokens', name: '设计变量' },
  { id: 'CJK', name: '中日韩排版' },
  { id: 'Localization', name: '国际化' },
  { id: 'Deployment', name: '部署' },
  { id: 'Drafts', name: '草稿' },
  { id: 'Printing', name: '3D 打印' },
  { id: 'Photography', name: '摄影' },
  { id: 'Embedded', name: '嵌入式' },
  { id: 'Workbench', name: '工作台' },
  { id: 'Cpp', name: 'C++' },
  { id: 'Vulkan', name: 'Vulkan' },
  { id: 'Airbus', name: 'Airbus' },
  { id: 'FlyByWire', name: 'FlyByWire' },
  { id: 'SOP', name: 'SOP' },
  { id: 'Radio', name: '无线电' },
]);

/** Tag IDs treated as article series, in priority order. */
export const SITE_SERIES: readonly string[] = ['Introduction'];
