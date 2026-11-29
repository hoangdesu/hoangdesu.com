// Content for the 3D portfolio. Each section is one house on the Hội An street,
// shown on the notice board in front of it. Boards fit up to 3 entries (columns).
// Sections marked `draft` still need real content (see the Notion draft).

export type Link = { label: string; href: string };

export type Entry = {
  title: string;
  meta?: string;
  points?: string[];
  links?: Link[];
};

export type Section = {
  id: string;
  vi: string;
  en: string;
  tagline: string;
  entries: Entry[];
  draft?: boolean;
};

export const greetings = [
  'Hi 👋',
  'I am Hoàng',
  'Tớ tên Hoàng',
  '僕はホアンです',
];

export const resumeHref = '/resume/Hoang Nguyen (Brian) CV.pdf';

export const sections: Section[] = [
  {
    id: 'about',
    vi: 'Nhà Hoàng',
    en: 'About',
    tagline: 'I’m a software engineer. I build things with love and coffee.',
    entries: [
      {
        title: 'Hoàng Nguyễn (Brian)',
        meta: 'Software engineer from Vietnam',
        points: [
          'Vietnamese and English, conversational Japanese',
          'Design and media: UI/UX, Figma, Sketch, Photoshop, Premiere, Final Cut Pro',
        ],
        links: [{ label: 'Resume', href: resumeHref }],
      },
      {
        title: 'Education',
        points: [
          'RMIT University Vietnam, BSc Software Engineering, 2018 – 2022',
          'Pius X High School, Lincoln, Nebraska, USA, 2015 – 2016',
        ],
      },
      {
        title: 'Toolbox',
        points: [
          'Python, JavaScript, TypeScript, Java, Swift, Lua, C#, C++, SQL',
          'React, Next.js, Node.js, Spring, GraphQL, AWS, Docker, Jenkins',
          'MongoDB, PostgreSQL, Kafka, OpenCV, Unity, Löve2D, SwiftUI',
        ],
      },
    ],
  },
  {
    id: 'experience',
    vi: 'Kinh nghiệm',
    en: 'Experience',
    tagline: 'Where I’ve worked',
    entries: [
      {
        title: 'New Tofu Limited',
        meta: 'Senior Software Engineer · Hong Kong (remote) · 2024',
        points: [
          'Customised RAG chat systems for customers in Hong Kong',
          'Web apps and APIs with React, Next.js 14, Node.js, FastAPI, MongoDB',
          'Integrated LLMs (GPT, Llama 3, Gemini) into the products',
        ],
      },
      {
        title: 'National Australia Bank',
        meta: 'Software Engineer · Ho Chi Minh City · 2021 – 2023',
        points: [
          'Enterprise apps for Open Data Engineering: front end and BFF with React, Node, GraphQL',
          'CI with Jenkins, code reviews, unit and acceptance testing',
          'Graduated from Starcamp batch 1 at NAB Innovation Centre Vietnam',
        ],
      },
      {
        title: 'Live Italian Luxury',
        meta: 'Web Developer · Ho Chi Minh City · 2018 – 2020',
        points: [
          'Designed and built the company websites and SEO-driven product campaigns',
        ],
        links: [
          {
            label: 'liveitalianluxury.com',
            href: 'https://www.liveitalianluxury.com/',
          },
          { label: 'miceriumlab.net', href: 'https://www.miceriumlab.net/' },
        ],
      },
    ],
  },
  {
    id: 'projects',
    vi: 'Dự án',
    en: 'Projects',
    tagline: 'Things I’ve built',
    draft: true,
    entries: [
      {
        title: 'Featured projects',
        points: [
          'The featured project list in the Notion draft is still empty. Add projects here.',
        ],
        links: [{ label: 'GitHub', href: 'https://github.com/hoangdesu' }],
      },
    ],
  },
  {
    id: 'students',
    vi: 'Học trò',
    en: 'Students',
    tagline: 'Teaching programming since 2019',
    entries: [
      {
        title: 'Private tutor',
        meta: 'Computer Science, Programming, IELTS · 2019 – present',
        points: [
          'Python, Java, JavaScript, A-level and AP Computer Science, Arduino, Scratch',
          'Students from middle school to university level',
          'Helped a student earn a 100% scholarship to the University of Michigan',
        ],
      },
      {
        title: 'Where my students study',
        points: [
          'Vietnam: Vinschool, Lê Hồng Phong, BIS, VAS, TAS, VFIS, RMIT Vietnam',
          'Singapore: Nanyang, SIM',
          'USA: Michigan, George Mason',
          'Canada: Waterloo',
        ],
      },
    ],
  },
  {
    id: 'testimonials',
    vi: 'Cảm nhận',
    en: 'Testimonials',
    tagline: 'What people say',
    draft: true,
    entries: [
      {
        title: 'Coming soon',
        points: ['Collect quotes from students, colleagues and managers.'],
      },
    ],
  },
  {
    id: 'contact',
    vi: 'Liên hệ',
    en: 'Contact',
    tagline: 'Say hi',
    entries: [
      {
        title: 'Write to me',
        links: [
          { label: 'hoangdesu@gmail.com', href: 'mailto:hoangdesu@gmail.com' },
          { label: 'Resume', href: resumeHref },
        ],
      },
      {
        title: 'Find me',
        links: [
          { label: 'LinkedIn', href: 'https://www.linkedin.com/in/hoangdesu/' },
          { label: 'GitHub', href: 'https://github.com/hoangdesu' },
          { label: 'LeetCode', href: 'https://leetcode.com/u/hoangdesu/' },
        ],
      },
      {
        title: 'Say hi',
        links: [
          { label: 'Instagram', href: 'https://www.instagram.com/hoang.desu/' },
          { label: 'Facebook', href: 'https://www.facebook.com/Hoangdayo/' },
        ],
      },
    ],
  },
];
