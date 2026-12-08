import type { Metadata } from 'next';

import Home from './_components/Home';

export const metadata: Metadata = {
  openGraph: {
    title: 'Hoàng Nguyễn (Brian)',
    description: 'A software engineer from Vietnam 🇻🇳 who builds things with love and cà phê sữa đá.',
    url: '/',
    siteName: 'hoangdesu',
    locale: 'en_US',
    type: 'website',
  },
  twitter: { card: 'summary' },
};

export default function HomePage() {
  return <Home />;
}
