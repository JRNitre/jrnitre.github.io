import { getWordCount } from '../../src/lib/utils/readingTime.ts';

// Count authored prose before the diagram, slicer and TOC plugins generate markup.
function count(node) {
  if (node.type === 'text') return getWordCount(node.value.replace(/^\[!compare\](?=\s|$)/i, ''));
  if (node.type === 'inlineCode') return getWordCount(node.value);
  if (node.type === 'link' && node.children.length === 1) {
    const label = node.children[0].value;
    if (label === node.url || 'mailto:' + label === node.url || 'http://' + label === node.url) return 0;
  }
  if (node.type === 'code' && node.lang?.toLowerCase() === 'typst') {
    return getWordCount(node.meta?.match(/(?:^|\s)caption="([^"]*)"/)?.[1] ?? '');
  }
  // Code blocks, images, raw HTML and math have no prose children.
  return node.children?.reduce((total, child) => total + count(child), 0) ?? 0;
}

export default function remarkWordCount() {
  return (tree, file) => {
    file.data.astro.frontmatter.wordCount = count(tree);
  };
}
