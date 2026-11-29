import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Hội An · Brian Nguyen',
  description:
    'Walk around a little Hội An street to explore my work, students and projects.',
};

export default function WorldLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
