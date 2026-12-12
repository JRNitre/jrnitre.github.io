const element = (tagName, properties, children) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });
const whitespace = (node) => node.type === 'text' && !node.value.trim();

/** A [!compare] quote keeps both Markdown images in Astro's normal asset pipeline. */
export default function rehypeImageCompare({ before, after }) {
  return (tree, file) => {
    function visit(node) {
      if (node.tagName !== 'blockquote') {
        node.children?.forEach(visit);
        return;
      }
      const content = node.children.flatMap((child) => child.tagName === 'p' ? child.children : [child])
        .filter((child) => !whitespace(child) && child.tagName !== 'br');
      const marker = content[0];
      if (marker?.type !== 'text' || !/^\[!compare\](?:\s|$)/i.test(marker.value)) {
        node.children.forEach(visit);
        return;
      }
      const caption = marker.value.slice('[!compare]'.length).trim();
      const images = content.slice(1);
      if (images.length !== 2 || images.some((img) => img.tagName !== 'img' || !img.properties.src)) {
        file.fail('[!compare] expects an optional plain-text caption followed by exactly two Markdown images.', node);
      }
      const sides = images.map((img, index) => {
        const label = img.properties.title?.trim() || (index === 0 ? before : after);
        delete img.properties.title;
        img.properties.loading ??= 'lazy';
        img.properties.decoding ??= 'async';
        return element('div', { className: ['compare-side'] }, [
          img, element('span', { className: ['compare-label'] }, [text(label)]),
        ]);
      });
      node.tagName = 'figure';
      node.properties = { className: ['image-compare'] };
      node.children = [element('div', { className: ['compare-frame'] }, sides)];
      if (caption) node.children.push(element('figcaption', {}, [text(caption)]));
    }
    visit(tree);
  };
}
