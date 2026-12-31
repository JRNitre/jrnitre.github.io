import dusk from '../assets/fragment-dusk.svg';

type Fragment = {
  date: string; // Shanghai local time, YYYY-MM-DDTHH:mm
  text: [string, string];
  images?: { src: string; alt: [string, string] }[];
  link?: { url: string; label: string };
};

const examples: Fragment[] = [
  {
    date: '2026-12-31T17:42',
    text: [
      '太阳落下去以后，山脊之间还留着一层橙色。试着把这几分钟画了下来。',
      'A thin band of orange lingered between the ridges after sunset. I tried to draw those few minutes.',
    ],
    images: [{ src: dusk.src, alt: ['暮色中的层叠山峦', 'Mountain ridges at dusk'] }],
  },
];

const published: Fragment[] = [];
const preview = import.meta.env.DEV && !published.length;
export const fragments = (preview ? examples : published)
  .slice()
  .sort((a, b) => b.date.localeCompare(a.date));
