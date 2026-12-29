import { parseCapture, time, trace } from '../../src/lib/logic.ts';

const text = value => ({ type: 'text', value });
const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });

// The static view remains useful with scripting disabled or while the interactive module loads.
function overview({ channels, duration }) {
  return el('div', { className: ['la-static'] }, [
    el('div', { className: ['la-range'] }, [text('0 s'), el('span', {}, [text(time(duration))])]),
    ...channels.map((channel, i) => el('div', { className: ['la-row'], dataColor: i % 6 }, [
      el('span', { className: ['la-label'] }, [text(channel.name)]),
      el('svg', { viewBox: '0 0 1000 40', preserveAspectRatio: 'none', ariaHidden: 'true' }, [
        el('path', { d: trace(channel, 0, duration), vectorEffect: 'non-scaling-stroke' }),
      ]),
      ...(channel.frames.length ? [el('div', { className: ['la-summary'] }, [
        text(channel.frames.slice(0, 20).map(frame => frame.label).join('   ') + (channel.frames.length > 20 ? ' …' : '')),
      ])] : []),
    ])),
  ]);
}

export default function remarkLogic({ title }) {
  return (tree, file) => {
    function visit(node) {
      if (node.type !== 'code' || node.lang?.toLowerCase() !== 'logic') {
        node.children?.forEach(visit);
        return;
      }
      const label = node.meta?.trim() || title;
      let capture;
      try {
        capture = parseCapture(node.value);
      } catch (error) {
        file.fail('logic ' + (file.path || 'Markdown') + ':' + node.position?.start.line + ' ' + error.message, node);
      }
      node.data = {
        hName: 'logic-analyzer',
        hProperties: { role: 'group', ariaLabel: label, dataSource: node.value },
        hChildren: [
          el('div', { className: ['la-header'] }, [
            el('svg', { viewBox: '0 0 24 20', width: 24, height: 20, ariaHidden: 'true' }, [
              el('path', { d: 'M1 15H5V5H12V15H19V5H23', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }),
            ]),
            el('span', { className: ['la-title'] }, [text(label)]),
          ]),
          overview(capture),
        ],
      };
      node.type = 'paragraph';
      node.children = [];
      delete node.lang;
      delete node.meta;
      delete node.value;
    }
    visit(tree);
  };
}
