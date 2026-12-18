// The jungle reuses the Hội An content and adds an achievements section.
// Each section lives in one clearing of the jungle (see _components/level.ts).

import { type Section, sections as shared } from '../world/content';

export type { Entry, Section } from '../world/content';
export { resumeHref } from '../world/content';

// Draft: built from facts already in the resume, needs a proper list
const achievements: Section = {
  id: 'achievements',
  vi: 'Thành tích',
  en: 'Achievements',
  tagline: 'Milestones carved in stone',
  draft: true,
  entries: [
    {
      title: 'NAB Starcamp, batch 1',
      meta: 'NAB Innovation Centre Vietnam',
      points: [
        'Graduated from the first batch of the Starcamp engineering programme',
      ],
    },
    {
      title: 'A student’s full scholarship',
      points: [
        'Helped a student earn a 100% scholarship to the University of Michigan',
      ],
    },
    {
      title: 'Exchange year in the USA',
      meta: 'Pius X High School · Lincoln, Nebraska · 2015 – 2016',
    },
  ],
};

const ORDER = [
  'about',
  'experience',
  'projects',
  'achievements',
  'students',
  'testimonials',
  'contact',
];

export const sections: Section[] = ORDER.map(
  (id) => (id === 'achievements' ? achievements : shared.find((s) => s.id === id))!,
);

export const sectionById = (id: string) => sections.find((s) => s.id === id);
