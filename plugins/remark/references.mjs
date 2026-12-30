// Only move a final, links-only section. Never discard prose or unsupported markup.
export default function remarkReferences() {
  return (tree, file) => {
    const nodes = tree.children;
    const start = nodes.findLastIndex(n => n.type === 'heading' && n.depth <= 2);
    const heading = nodes[start];
    if (heading?.depth !== 2 || heading.children.length !== 1 ||
        !['参考链接', '相关资料'].includes(heading.children[0].value)) return;

    const groups = [];
    let group = { title: '', links: [] };
    for (const node of nodes.slice(start + 1)) {
      if (node.type === 'heading' && node.depth === 3 && node.children.length === 1 &&
          node.children[0].type === 'text') {
        if (group.title && !group.links.length) return;
        group = { title: node.children[0].value, links: [] };
        continue;
      }
      if (node.type !== 'list') return;
      for (const item of node.children) {
        if (item.checked != null || item.children.length !== 1) return;
        const [line] = item.children;
        if (line.type !== 'paragraph' || line.children.length !== 1) return;
        const [link] = line.children;
        if (link.type !== 'link' || !/^https?:\/\//i.test(link.url) || !URL.canParse(link.url) ||
            !link.children.every(n => n.type === 'text' || n.type === 'inlineCode')) return;
        if (!group.links.length) groups.push(group);
        group.links.push({
          label: link.children.map(n => n.value).join('') || link.url,
          url: link.url,
          title: link.title ?? undefined,
        });
      }
    }
    if (!group.links.length) return;
    file.data.astro.frontmatter.referenceGroups = groups;
    nodes.splice(start);
  };
}
