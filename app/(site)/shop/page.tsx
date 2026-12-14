import type { Metadata } from 'next';

import Breadcrumbs from '@/components/Breadcrumbs';
import CenteredHead from '@/components/CenteredHead';
import CtaLine from '@/components/CtaLine';
import JsonLd from '@/components/JsonLd';
import ShopGrid from '@/components/ShopGrid';
import { orderHref, products, shopKinds, shopLive } from '@/lib/shop';
import { pageMetadata, pages, site, whatsappHref } from '@/lib/site';

import './shop.css';

export const metadata: Metadata = pageMetadata({ ...pages.shop, index: shopLive });

/**
 * The Shop: the opening, then one collection grid with a filter for each
 * kind (prints, merchandise). Each card goes straight to its checkout; see
 * lib/shop.ts.
 */
export default function ShopPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/shop/', label: 'Shop' }]} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: pages.shop.title,
          url: `${site.url}/shop/`,
          isPartOf: { '@id': `${site.url}/#website` },
        }}
      />

      <section className="section section--first">
        <CenteredHead
          pattern="drops"
          title="Take the Journey Home."
          lede="Framed prints from the archive, and the things we take on every trip."
        />
        <ShopGrid
          items={products.map((p) => ({ ...p, href: orderHref(p) }))}
          kinds={shopKinds}
        />
      </section>

      <CtaLine
        location="shop"
        line="Seen a frame in our work you would like on a wall?"
        label="Ask us"
        href={whatsappHref ?? '/contact/'}
      />
    </>
  );
}
