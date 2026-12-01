import type { Metadata } from 'next';
import { Open_Sans } from 'next/font/google';

import ClientDashboard from '@/components/portal/ClientDashboard';

/**
 * Boat Time's dashboard: what is running, the brief behind each campaign, every ad and every report, behind a name
 * and password. The title and description name no client, because a link preview is visible before anyone signs in.
 *
 * Set in Open Sans on white (Tony, 1 Dec 2026), loaded here rather than in the root layout so no other page pays for
 * it. next/font self-hosts the files at build time, so the static export carries them.
 */
const openSans = Open_Sans({
  subsets: ['latin'],
  variable: '--font-open-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { absolute: 'Client dashboard | Asri' },
  description: 'A private client dashboard from Asri. Sign in with the name and password you were sent.',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <div className={openSans.variable}>
      <ClientDashboard slug="boattime" />
    </div>
  );
}
