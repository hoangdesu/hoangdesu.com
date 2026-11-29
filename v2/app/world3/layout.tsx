import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Rừng · Brian Nguyen',
  description:
    'Explore a Vietnamese jungle from above, lift the fog and find the places that tell my story, together with whoever else is visiting.',
};

// a game screen: fill the notch area and don't let pinches zoom the page
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0d211b',
};

export default function JungleLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
