/**
 * The Shop (Tony, 14 Dec 2026): prints and merchandise.
 *
 * Tony has not picked the prints or the merchandise yet, so everything
 * below is a stand-in, prices included: CC0 photographs in
 * public/img/shop/ (prints from StockSnap and rawpixel, merchandise from
 * Unsplash via Wikimedia Commons), none of them Asri's.
 * While `shopLive` is false the page is noindex, out of the sitemap and
 * out of the nav.
 *
 * Paying: a product with a `buyUrl` (a Stripe Payment Link) goes to
 * Stripe's own checkout. Without one, it opens WhatsApp with the order
 * line filled in. Card details never touch this site either way.
 */
import type { Pic } from '@/lib/expeditions';
import { mailto, site } from '@/lib/site';

export const shopLive = false;

export type Product = {
  slug: string;
  kind: 'print' | 'merch';
  name: string;
  /** Size, paper or material, one line. */
  line: string;
  /** As shown, e.g. "S$ 120". Left out until Tony sets it. */
  price?: string;
  /** A short tag on the picture, as "New" or "Limited". */
  badge?: string;
  pic: Pic;
  /** The product's Stripe Payment Link (https://buy.stripe.com/...). */
  buyUrl?: string;
};

export const shopKinds = [
  { kind: 'print', title: 'Prints' },
  { kind: 'merch', title: 'Merchandise' },
] as const;

export const products: Product[] = [
  {
    slug: 'figure-in-pastel',
    kind: 'print',
    name: 'Figure in Pastel',
    line: 'Framed, A3 to A1',
    price: 'From S$ 180',
    pic: { src: '/img/shop/print-framed-1.jpg', w: 960, h: 641, alt: 'A framed pastel print on a white shelf beside a potted plant', pos: '35% 50%' },
  },
  {
    slug: 'still-life',
    kind: 'print',
    name: 'Still Life',
    line: 'Framed, A3 to A1',
    price: 'From S$ 180',
    pic: { src: '/img/shop/print-framed-2.jpg', w: 1024, h: 683, alt: 'A pineapple in a thin black frame against a pale wood wall', pos: '68% 50%' },
  },
  {
    slug: 'black-and-white',
    kind: 'print',
    name: 'Black and White',
    line: 'Framed, A2',
    price: 'S$ 240',
    badge: 'Limited',
    pic: { src: '/img/shop/print-framed-3.jpg', w: 960, h: 640, alt: 'Black-and-white photographs in black frames along a gallery wall', pos: '78% 50%' },
  },
  {
    slug: 'the-pavilion',
    kind: 'print',
    name: 'The Pavilion',
    line: 'Framed, A4',
    price: 'S$ 120',
    pic: { src: '/img/shop/print-framed-4.jpg', w: 960, h: 640, alt: 'A woman looking at a small framed photograph of a seaside pavilion', pos: '22% 50%' },
  },
  {
    slug: 'peaks-set-of-eight',
    kind: 'print',
    name: 'Peaks, Set of Eight',
    line: 'Eight framed prints, 20 x 20 cm',
    price: 'S$ 480',
    badge: 'Set of 8',
    pic: { src: '/img/shop/print-framed-5.jpg', w: 960, h: 540, alt: 'Eight small framed mountain photographs hung in two rows' },
  },
  {
    slug: 'pink-study',
    kind: 'print',
    name: 'Pink Study',
    line: 'Gold frame, A3',
    price: 'S$ 150',
    pic: { src: '/img/shop/print-framed-6.jpg', w: 683, h: 1024, alt: 'A pink print in a gold frame on a side table beside a lamp, against brick' },
  },
  {
    slug: 'asri-tee',
    kind: 'merch',
    name: 'Asri Tee',
    line: 'Cotton, sizes to come',
    price: 'S$ 45',
    badge: 'New',
    pic: { src: '/img/shop/merch-tee.jpg', w: 1280, h: 848, alt: 'A man in a white t-shirt, seen from behind, facing a forest' },
  },
  {
    slug: 'asri-hoodie',
    kind: 'merch',
    name: 'Asri Hoodie',
    line: 'Brushed fleece, sizes to come',
    price: 'S$ 89',
    pic: { src: '/img/shop/merch-hoodie.jpg', w: 1280, h: 853, alt: 'A person in a grey hoodie looking out over a misty shore', pos: '60% 50%' },
  },
  {
    slug: 'asri-cap',
    kind: 'merch',
    name: 'Asri Cap',
    line: 'Cotton twill, one size',
    price: 'S$ 39',
    pic: { src: '/img/shop/merch-cap.jpg', w: 728, h: 1100, alt: 'A man in a cap and backpack, seen from behind, on a city street' },
  },
  {
    slug: 'asri-mug',
    kind: 'merch',
    name: 'Asri Mug',
    line: 'Stoneware, holds a long coffee',
    price: 'S$ 29',
    pic: { src: '/img/shop/merch-mug.jpg', w: 1280, h: 721, alt: 'A white mug of coffee and a biscuit on a wooden table', pos: '35% 50%' },
  },
  {
    slug: 'field-notebook',
    kind: 'merch',
    name: 'Field Notebook',
    line: 'Leather cover, plain pages',
    price: 'S$ 35',
    pic: { src: '/img/shop/merch-notebook.jpg', w: 1280, h: 853, alt: 'A brown leather notebook and a pen on a pale table', pos: '58% 50%' },
  },
  {
    slug: 'asri-crewneck',
    kind: 'merch',
    name: 'Asri Crewneck',
    line: 'Cotton fleece, sizes to come',
    price: 'S$ 79',
    badge: 'New',
    pic: { src: '/img/shop/merch-crewneck.jpg', w: 1280, h: 853, alt: 'A woman in a white sweatshirt lying in a field of yellow flowers' },
  },
];

/** Where the product's button goes: Stripe if it has a link, else WhatsApp, else email. */
export function orderHref(p: Product) {
  if (p.buyUrl) return p.buyUrl;
  const text = `Hello Asri, I would like to order ${p.name}.`;
  return site.whatsapp
    ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`
    : `${mailto.split('?')[0]}?subject=${encodeURIComponent(`Order: ${p.name}`)}`;
}
