'use client';

import { useState } from 'react';

export type ShopItem = {
  slug: string;
  kind: string;
  name: string;
  line: string;
  price?: string;
  badge?: string;
  href: string;
  pic: { src: string; w: number; h: number; alt: string; pos?: string };
};

/**
 * The shop's collection: a filter row with the count, then the gallery of
 * cards (picture on a mat, name, line, price). Cards carry no `.reveal`:
 * GSAP binds those once, and a filter would bring back cards it never saw.
 */
export default function ShopGrid({
  items,
  kinds,
}: {
  items: ShopItem[];
  kinds: readonly { kind: string; title: string }[];
}) {
  const [kind, setKind] = useState<string | null>(null);
  const shown = kind ? items.filter((p) => p.kind === kind) : items;
  const tabs = [{ kind: null, title: 'All' }, ...kinds.filter((k) => items.some((p) => p.kind === k.kind))];

  return (
    <div className="shop">
      <div className="shop-bar reveal">
        <div className="chips" role="group" aria-label="Filter the shop">
          {tabs.map((t) => (
            <button
              key={t.title}
              type="button"
              className={`chip${kind === t.kind ? ' is-on' : ''}`}
              aria-pressed={kind === t.kind}
              onClick={() => setKind(t.kind)}
            >
              {t.title}
            </button>
          ))}
        </div>
        <p className="shop-bar__count" aria-live="polite">
          {shown.length} {shown.length === 1 ? 'product' : 'products'}
        </p>
      </div>

      <ul className="shop-grid reveal">
        {shown.map((p) => (
          <li key={p.slug}>
            <a
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className="product"
              data-track="cta_click"
              data-cta-location={`shop_${p.slug}`}
            >
              <span className="product__media">
                <img
                  src={p.pic.src}
                  alt={p.pic.alt}
                  width={p.pic.w}
                  height={p.pic.h}
                  loading="lazy"
                  decoding="async"
                  style={p.pic.pos ? { objectPosition: p.pic.pos } : undefined}
                />
                {p.badge ? <span className="product__badge">{p.badge}</span> : null}
              </span>
              <span className="product__info">
                <span className="product__name">{p.name}</span>
                <span className="product__meta">{p.line}</span>
                <span className="product__price">{p.price ?? 'Price on request'}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
