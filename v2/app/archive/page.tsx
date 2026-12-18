import type { Metadata } from 'next';

import Home from './_components/Home';

// the plain site that used to be the front page, kept as it was
export const metadata: Metadata = {
  title: 'Classic · Brian Nguyen',
  openGraph: {
    title: 'Hoàng Nguyễn (Brian)',
    description: 'A software engineer from Vietnam 🇻🇳 who builds things with love and cà phê sữa đá.',
    url: '/archive',
    siteName: 'hoangdesu',
    locale: 'en_US',
    type: 'website',
  },
  twitter: { card: 'summary' },
};

export default function ArchivePage() {
  return <Home />;
}
