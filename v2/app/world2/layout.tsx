import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Sài Gòn · Brian Nguyen',
  description:
    'Walk down Nguyễn Huệ at golden hour and explore my work through the landmarks of Saigon.',
};

// a game screen: fill the notch area and don't let pinches zoom the page
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#e9a27f',
};

export default function SaigonLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
