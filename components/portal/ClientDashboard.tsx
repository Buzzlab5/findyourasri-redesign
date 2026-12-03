'use client';

/**
 * A client's dashboard: what is running, the brief behind each campaign, every ad as people see it, and every
 * report. First built for Boat Time (/client/boattime/), and written to take any client's payload of the same shape.
 *
 * Same lock as the runsheet pages (PortalApp): the site is a static export, so the login IS the encryption. The key
 * is derived from "<name>\n<password>" with PBKDF2-SHA256, so a right password with the wrong name opens nothing.
 * The text is one ciphertext; every image and PDF is its own ciphertext under m/, fetched and decrypted only when it
 * scrolls into view or is asked for, so the page paints at once and no filename says what it holds.
 *
 * The payload is built and encrypted outside this repo, from Asri's record: clients/boattime/portal/ in the Asri
 * folder (build.py, then encrypt.py). Re-running those and pushing is what updates this page.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { b64, deriveKey, openBlob, toB64, type Meta } from '@/components/portal/PortalApp';

import './client-dashboard.css';

type Img = { id: string; w: number; h: number };
type Pdf = { id: string; name: string; kb: number };
type Card = { headline: string; description: string; img: Img | null };
type Ad = {
  id: string;
  platform: 'Meta' | 'Google' | string;
  campaign: string;
  group: string;
  brief: string;
  status: string;
  since: string;
  status_note: string;
  name: string;
  format: string;
  primary_text: string;
  headline: string;
  description: string;
  cta: string;
  link: string;
  headlines: string[];
  descriptions: string[];
  cards: Card[];
  imgs: Img[];
  held: string[];
  ai: boolean;
  results: { window: string; text: string } | null;
};
type Channel = {
  platform: string;
  name: string;
  state: string;
  budget_aud: number;
  ends: string;
  checked?: string;
  ads_running: number;
};
type Running = Channel & { brief: string; title: string };
type Brief = {
  brief: string;
  title: string;
  status: string;
  window: string;
  objective: string;
  offer: string[];
  audience: string;
  channels: Channel[];
  landing: string;
  measure: string;
  results: string[];
  story: { date: string; what: string }[];
  next: string;
  gaps: string[];
  ads: string[];
  ads_running: number;
};
type Report = {
  id: string;
  date: string;
  date_human: string;
  title: string;
  kind: string;
  period: string;
  summary: string;
  findings: string[];
  pdf: Pdf | null;
};
type Span = { k: 'text' | 'b' | 'code' | 'a'; v: string; href?: string; b?: boolean };
type Block =
  | { t: 'h2' | 'h3'; id: string; text: Span[] }
  | { t: 'p'; text: Span[] }
  | { t: 'ul' | 'ol'; items: Span[][] }
  | { t: 'tasks'; items: { done: boolean; text: Span[] }[] }
  | { t: 'table'; head: Span[][]; rows: Span[][][] }
  | { t: 'flights' };
type Flight = { n: string; name: string; runs: string; start: string; end: string };
type Plan = {
  id: string;
  tab: string;
  kicker: string;
  title: string;
  note: string;
  flights: Flight[];
  window: [string, string];
  today: string;
  toc: { id: string; text: string }[];
  blocks: Block[];
};
type Stat = { big: string; what: string; note?: string };
type MailStep = { label: string; subject: string; body: string };
type MailCampaign = {
  id: string;
  title: string;
  status: string;
  window: string;
  audience: string;
  sender: string;
  offer: string;
  results: Stat[];
  steps: MailStep[];
  notes: string[];
};
type EmailT = { intro: string; tiles: Stat[]; campaigns: MailCampaign[]; planned: string };
type SeoT = {
  asof?: string;
  search_console?: {
    window: string;
    impressions: number;
    clicks: number;
    avg_position: number;
    ctr: string;
    compared?: string;
  } | null;
  series?: { label: string; impressions: number; clicks: number; avg_position: number }[];
  rankings?: {
    query: string;
    position: number;
    clicks: number;
    impressions: number;
    page: string;
    before?: string | null;
  }[];
  ai?: { window: string; summary: string; findings: string[] } | null;
  posts?: { title: string; url: string; status: string; published?: string | null; target: string }[];
  listings?: { name: string; status: string; note: string }[];
  fixes?: { date: string; what: string; status: string }[];
  gaps?: string[];
};
type Tally = { bookings: number; guests: number; value: number };
type Week = {
  start: string;
  label: string;
  end_label: string;
  now: number;
  ly: number;
  now_guests: number;
  ly_guests: number;
  now_made: number;
  ly_made: number;
};
type Sailing = {
  product: string;
  when: string;
  date: string;
  seats: number;
  sold: number;
  left: number;
  closed: boolean;
};
type BookingsT = {
  read_human: string;
  window: string;
  window_ly: string;
  tiles: Stat[];
  weeks: Week[];
  products: { name: string; now: Tally; ly: Tally }[];
  channels: { name: string; now: Tally; ly: Tally }[];
  sailings: Sailing[];
  notes: string[];
};
type Payload = {
  client: string;
  viewer: string;
  built: string;
  built_human: string;
  cover: { kicker: string; title: string; lede: string };
  tiles: { big: string; what: string; note: string }[];
  running: Running[];
  daily_aud: number;
  asks: { title: string; need: string; unlocks: string }[];
  briefs: Brief[];
  ads: Ad[];
  reports: Report[];
  plans?: Plan[];
  email?: EmailT | null;
  seo?: SeoT | null;
  bookings?: BookingsT | null;
  contact: { name: string; role: string };
  footer: { provenance: string; snapshot: string; privacy: string };
};

type Tab = 'overview' | 'bookings' | 'campaigns' | 'ads' | 'email' | 'search' | 'plan' | 'reports';
const ALL_TABS: Tab[] = ['overview', 'bookings', 'campaigns', 'ads', 'email', 'search', 'plan', 'reports'];

const STATUS_LABEL: Record<string, string> = {
  live: 'Live',
  'in review': 'In review',
  draft: 'Draft',
  submitted: 'Submitted',
  'to do': 'To do',
  open: 'Open',
  running: 'Running',
  paused: 'Paused',
  held: 'Held',
  ended: 'Ended',
  'built-not-run': 'Built, not run',
};

/** A name typed in any case, or as an email address, reduces to the same login name. */
const loginName = (s: string) => s.trim().toLowerCase().split('@')[0];

/* ------------------------------------------------------------------ the vault */
/** Holds the key and decrypts media on demand, each file once per session. */
class Vault {
  private urls = new Map<string, Promise<string>>();
  constructor(
    readonly key: CryptoKey,
    readonly base: string,
  ) {}
  url(id: string, mime: string) {
    let p = this.urls.get(id);
    if (!p) {
      p = fetch(`${this.base}/m/${id}.bin`, { cache: 'no-store' })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.arrayBuffer();
        })
        .then((buf) => openBlob(this.key, buf))
        .then((plain) => URL.createObjectURL(new Blob([plain], { type: mime })));
      this.urls.set(id, p);
    }
    return p;
  }
  close() {
    this.urls.forEach((p) => p.then((u) => URL.revokeObjectURL(u)).catch(() => undefined));
    this.urls.clear();
  }
}
const VaultCtx = createContext<Vault | null>(null);

function SecureImg({ img, alt, className }: { img: Img; alt: string; className?: string }) {
  const vault = useContext(VaultCtx);
  const ref = useRef<HTMLDivElement | null>(null);
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !vault) return;
    let live = true;
    const load = () =>
      vault
        .url(img.id, 'image/jpeg')
        .then((u) => live && setSrc(u))
        .catch(() => live && setFailed(true));
    if (!('IntersectionObserver' in window)) {
      load();
      return () => {
        live = false;
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [img.id, vault]);

  return (
    <div ref={ref} className={`cd-img ${className ?? ''}`} style={{ aspectRatio: `${img.w} / ${img.h}` }}>
      { }
      {src ? <img src={src} alt={alt} width={img.w} height={img.h} /> : null}
      {failed ? <span className="cd-img-note">This image did not load. Refresh to try again.</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ the login */
function Login({
  onOpen,
  error,
  busy,
}: {
  onOpen: (name: string, pw: string) => void;
  error: string;
  busy: boolean;
}) {
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const ready = loginName(name) !== '' && pw !== '';
  return (
    <div className="cd-lock">
      <form
        className="cd-lock-box"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onOpen(name, pw);
        }}
      >
        { }
        <img src="/img/asri-white.png" alt="Asri" className="cd-lock-mark" />
        <p className="cd-kick">Client dashboard</p>
        <h1>Sign in</h1>
        <p className="cd-lock-lede">Use the name and password we sent you.</p>
        <label htmlFor="cd-name">Name or email</label>
        <input
          id="cd-name"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <label htmlFor="cd-pw">Password</label>
        <input
          id="cd-pw"
          type="password"
          autoComplete="current-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        <button type="submit" disabled={busy || !ready}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
        {error ? (
          <p className="cd-err" role="alert">
            {error}
          </p>
        ) : null}
        <p className="cd-lock-note">Encrypted. Nothing on this page can be read until you sign in.</p>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ small parts */
function Pill({ status }: { status: string }) {
  return <span className={`cd-pill cd-pill-${status}`}>{STATUS_LABEL[status] ?? status}</span>;
}

function PlatformTag({ platform }: { platform: string }) {
  return <span className={`cd-plat cd-plat-${platform.toLowerCase()}`}>{platform}</span>;
}

function SectionHead({ kick, title, sub }: { kick: string; title: string; sub?: string }) {
  return (
    <header className="cd-head">
      <p className="cd-kick">{kick}</p>
      <h2>{title}</h2>
      {sub ? <p className="cd-sub">{sub}</p> : null}
    </header>
  );
}

const host = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const crumb = (link: string) => {
  try {
    const u = new URL(link);
    const seg = u.pathname.split('/').filter(Boolean)[0];
    return [u.hostname.replace(/^www\./, ''), seg].filter(Boolean).join(' › ');
  } catch {
    return link;
  }
};

/* ------------------------------------------------------------------ the ads */
function MetaAd({ ad }: { ad: Ad }) {
  const [more, setMore] = useState(false);
  const long = ad.primary_text.length > 150;
  const cards = ad.cards.filter((c) => c.img);
  return (
    <div className="cd-meta">
      <div className="cd-meta-top">
        <span className="cd-meta-avatar" aria-hidden="true">
          { }
          <img src="/img/logo-boattime.png" alt="" />
        </span>
        <span>
          <strong>Boattime Yacht Charters</strong>
          <small>Sponsored</small>
        </span>
      </div>
      {ad.primary_text ? (
        <p className={`cd-meta-text ${long && !more ? 'cd-clamp' : ''}`}>
          {ad.primary_text}
          {long ? (
            <button type="button" className="cd-more" onClick={() => setMore((m) => !m)}>
              {more ? 'less' : 'more'}
            </button>
          ) : null}
        </p>
      ) : null}
      {cards.length ? (
        <div className="cd-carousel" tabIndex={0} aria-label={`${cards.length} cards; scroll sideways`}>
          {cards.map((c, i) => (
            <figure key={i} className="cd-card">
              <SecureImg img={c.img as Img} alt={c.headline || `Card ${i + 1}`} />
              <figcaption>
                <strong>{c.headline}</strong>
                {c.description ? <span>{c.description}</span> : null}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : ad.imgs[0] ? (
        <SecureImg img={ad.imgs[0]} alt={ad.headline || ad.name} className="cd-meta-media" />
      ) : (
        <div className="cd-meta-none">{ad.held[0] ?? 'No image on file for this ad.'}</div>
      )}
      {!cards.length ? (
        <div className="cd-meta-foot">
          <span>
            <small>{host(ad.link).toUpperCase()}</small>
            <strong>{ad.headline}</strong>
            {ad.description ? <em>{ad.description}</em> : null}
          </span>
          {ad.cta ? <span className="cd-meta-cta">{ad.cta}</span> : null}
        </div>
      ) : null}
      {ad.imgs.length > 1 && !cards.length ? (
        <div className="cd-meta-also">
          <p>Other sizes of this ad</p>
          <div>
            {ad.imgs.slice(1).map((im) => (
              <SecureImg key={im.id} img={im} alt={`${ad.name}, another size`} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GoogleAd({ ad }: { ad: Ad }) {
  const shown = ad.headlines.slice(0, 3).join(' | ') || ad.headline;
  const desc = ad.descriptions.slice(0, 2).join(' ') || ad.description;
  return (
    <div className="cd-google">
      <p className="cd-g-spons">Sponsored</p>
      <div className="cd-g-site">
        <span className="cd-g-fav" aria-hidden="true">
          B
        </span>
        <span>
          <strong>Boattime Yacht Charters</strong>
          <small>{crumb(ad.link)}</small>
        </span>
      </div>
      <p className="cd-g-head">{shown}</p>
      <p className="cd-g-desc">{desc}</p>
      {ad.headlines.length || ad.descriptions.length ? (
        <details className="cd-g-all">
          <summary>
            All {ad.headlines.length} headlines and {ad.descriptions.length} descriptions
          </summary>
          <p className="cd-g-why">
            Google mixes these, showing up to three headlines and two descriptions at a time, and learns which
            combinations get clicked.
          </p>
          <ol>
            {ad.headlines.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ol>
          <ul>
            {ad.descriptions.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function AdCard({ ad, briefTitle }: { ad: Ad; briefTitle: string }) {
  return (
    <article className="cd-ad">
      <div className="cd-ad-mock">{ad.platform === 'Google' ? <GoogleAd ad={ad} /> : <MetaAd ad={ad} />}</div>
      <div className="cd-ad-meta">
        <p className="cd-ad-line">
          <Pill status={ad.status} />
          <PlatformTag platform={ad.platform} />
          <span className="cd-ad-fmt">{ad.format}</span>
        </p>
        <h3>{ad.name}</h3>
        <p className="cd-ad-where">
          {briefTitle}
          {ad.group ? <span> · {ad.group}</span> : null}
        </p>
        {ad.status_note ? <p className="cd-ad-note">{ad.status_note}</p> : null}
        {ad.results ? (
          <p className="cd-ad-res">
            <span>{ad.results.window || 'Results'}</span> {ad.results.text}
          </p>
        ) : null}
        {ad.ai ? (
          <p className="cd-ad-flag">The image is your own photo, relit or extended with AI.</p>
        ) : null}
        {ad.held.map((h) => (
          <p key={h} className="cd-ad-flag">
            {h}
          </p>
        ))}
        {ad.link ? (
          <p className="cd-ad-link">
            Lands on{' '}
            <a href={ad.link} target="_blank" rel="noreferrer">
              {crumb(ad.link)}
            </a>
          </p>
        ) : null}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ the tabs */
function Overview({ c, go }: { c: Payload; go: (t: Tab, brief?: string) => void }) {
  const latest = c.reports[0];
  const plan = c.plans?.[0];
  return (
    <>
      <section className="cd-hero">
        <div className="cd-in">
          <p className="cd-kick">{c.cover.kicker}</p>
          <h1 className="cd-title">{c.cover.title}</h1>
          <p className="cd-lede">{c.cover.lede}</p>
          <p className="cd-stamp">
            <span className="cd-live" aria-hidden="true" />
            Updated {c.built_human}
            <span className="cd-dot">·</span>
            {c.footer.snapshot}
          </p>
          <div className="cd-tiles">
            {c.tiles.map((t) => (
              <div className="cd-tile" key={t.what}>
                <span className="cd-big">{t.big}</span>
                <span className="cd-what">{t.what}</span>
                <span className="cd-note">{t.note}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cd-sec">
        <div className="cd-in">
          <SectionHead kick="Running now" title={`AUD ${c.daily_aud} a day, ${c.running.length} campaigns`} />
          <ul className="cd-run">
            {c.running.map((r) => (
              <li key={`${r.platform}-${r.name}`}>
                <PlatformTag platform={r.platform} />
                <button type="button" className="cd-run-name" onClick={() => go('campaigns', r.brief)}>
                  <strong>{r.name}</strong>
                  <span>{r.title}</span>
                </button>
                <span className="cd-run-fig cd-run-budget">
                  AUD {r.budget_aud}
                  <small>a day</small>
                </span>
                <span className="cd-run-fig cd-run-ads">
                  {r.ads_running}
                  <small>{r.ads_running === 1 ? 'ad on' : 'ads on'}</small>
                </span>
                <span className="cd-run-ends">
                  {r.ends}
                  {r.checked ? <small>{r.checked}</small> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {c.asks.length ? (
        <section className="cd-sec cd-sec-cream">
          <div className="cd-in">
            <SectionHead
              kick="What we need from you"
              title={`${c.asks.length} things only you can give us`}
              sub="Each one says what it unlocks. Reply to us directly with any of them."
            />
            <ol className="cd-asks">
              {c.asks.map((a, i) => (
                <li key={a.title}>
                  <span className="cd-ask-n">{i + 1}</span>
                  <div>
                    <h3>{a.title}</h3>
                    <p>{a.need}</p>
                    <p className="cd-unlocks">
                      <span>Unlocks</span> {a.unlocks}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {plan ? (
        <section className="cd-sec">
          <div className="cd-in">
            <SectionHead kick={plan.kicker} title={plan.title} sub={plan.note} />
            <ol className="cd-plan-mini">
              {plan.flights.map((f) => (
                <li key={f.n}>
                  <span>{f.n}</span>
                  <strong>{f.name}</strong>
                  <small>{f.runs}</small>
                </li>
              ))}
            </ol>
            <button type="button" className="cd-btn" onClick={() => go('plan')}>
              Read the {plan.tab.toLowerCase()}
            </button>
          </div>
        </section>
      ) : null}

      {latest ? (
        <section className="cd-sec">
          <div className="cd-in">
            <SectionHead kick="Latest report" title={latest.title} sub={`${latest.date_human} · ${latest.period}`} />
            <p className="cd-lede cd-lede-sm">{latest.summary}</p>
            <button type="button" className="cd-btn cd-btn-ghost" onClick={() => go('reports')}>
              All {c.reports.length} reports
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}

function Campaigns({
  c,
  focus,
  seeAds,
}: {
  c: Payload;
  focus: string;
  seeAds: (brief: string) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(focus ? [focus] : c.briefs.filter((b) => b.status === 'running').slice(0, 1).map((b) => b.brief)),
  );
  const refs = useRef<Record<string, HTMLElement | null>>({});
  // Arriving from the overview with a campaign named: it is opened by the initial state above (the component is
  // keyed on the focus, so a new focus is a fresh mount) and scrolled to here.
  useEffect(() => {
    if (focus) refs.current[focus]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [focus]);
  const adsById = useMemo(() => new Map(c.ads.map((a) => [a.id, a])), [c.ads]);
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead
          kick="Campaigns"
          title="The brief behind every campaign"
          sub="What each one is for, who sees it, what it costs, how we judge it, and what has happened so far."
        />
        <div className="cd-briefs">
          {c.briefs.map((b) => {
            const isOpen = open.has(b.brief);
            // Thumbnails come from the live ads only, so a brief never shows a picture it has stopped running;
            // a brief with nothing live falls back to its other ads.
            const mine = b.ads.map((id) => adsById.get(id)).filter((a): a is Ad => Boolean(a));
            const live = mine.filter((a) => a.status === 'running');
            const thumbs = (live.length ? live : mine)
              .flatMap((a) => [a.imgs[0] ?? a.cards.find((x) => x.img)?.img].filter((x): x is Img => Boolean(x)))
              .slice(0, 4);
            return (
              <article
                key={b.brief}
                className={`cd-brief ${isOpen ? 'cd-brief-open' : ''}`}
                ref={(el) => {
                  refs.current[b.brief] = el;
                }}
              >
                <button
                  type="button"
                  className="cd-brief-top"
                  aria-expanded={isOpen}
                  onClick={() => toggle(b.brief)}
                >
                  <Pill status={b.status} />
                  <span className="cd-brief-title">{b.title}</span>
                  <span className="cd-brief-window">{b.window}</span>
                  <span className="cd-chev" aria-hidden="true" />
                </button>
                {isOpen ? (
                  <div className="cd-brief-body">
                    <p className="cd-brief-obj">{b.objective}</p>
                    <dl className="cd-facts">
                      {b.offer.length ? (
                        <div>
                          <dt>The offer</dt>
                          <dd>
                            <ul>
                              {b.offer.map((o) => (
                                <li key={o}>{o}</li>
                              ))}
                            </ul>
                          </dd>
                        </div>
                      ) : null}
                      {b.audience ? (
                        <div>
                          <dt>Who sees it</dt>
                          <dd>{b.audience}</dd>
                        </div>
                      ) : null}
                      {b.channels.length ? (
                        <div>
                          <dt>Where it runs</dt>
                          <dd>
                            <ul className="cd-chans">
                              {b.channels.map((ch) => (
                                <li key={`${ch.platform}-${ch.name}`}>
                                  <PlatformTag platform={ch.platform} />
                                  <span>
                                    {ch.name}
                                    <small>
                                      {ch.state === 'running' ? `AUD ${ch.budget_aud} a day · ` : ''}
                                      {ch.ends}
                                      {ch.checked ? ` · ${ch.checked}` : ''}
                                    </small>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </dd>
                        </div>
                      ) : null}
                      {b.landing ? (
                        <div>
                          <dt>Where it lands</dt>
                          <dd>{b.landing}</dd>
                        </div>
                      ) : null}
                      {b.measure ? (
                        <div>
                          <dt>How we judge it</dt>
                          <dd>{b.measure}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {b.results.length ? (
                      <div className="cd-results">
                        <h4>Results so far</h4>
                        {b.results.map((r) => (
                          <p key={r}>{r}</p>
                        ))}
                      </div>
                    ) : null}
                    {b.story.length ? (
                      <div className="cd-story">
                        <h4>What has happened</h4>
                        <ol>
                          {b.story.map((s) => (
                            <li key={s.date + s.what}>
                              <span>{s.date}</span>
                              {s.what}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}
                    {b.next ? (
                      <p className="cd-next">
                        <span>Next</span> {b.next}
                      </p>
                    ) : null}
                    {b.gaps.map((g) => (
                      <p key={g} className="cd-gap">
                        <span>Worth knowing</span> {g}
                      </p>
                    ))}
                    {b.ads.length ? (
                      <div className="cd-brief-ads">
                        <div className="cd-thumbs">
                          {thumbs.map((im) => (
                            <SecureImg key={im.id} img={im} alt="" />
                          ))}
                        </div>
                        <button type="button" className="cd-btn" onClick={() => seeAds(b.brief)}>
                          See its {b.ads.length} {b.ads.length === 1 ? 'ad' : 'ads'}
                          {b.ads_running ? `, ${b.ads_running} switched on` : ''}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Ads({
  c,
  brief,
  setBrief,
}: {
  c: Payload;
  brief: string;
  setBrief: (b: string) => void;
}) {
  const [status, setStatus] = useState<'running' | 'all' | 'paused'>(brief ? 'all' : 'running');
  const [platform, setPlatform] = useState<'all' | 'Meta' | 'Google'>('all');
  const titles = useMemo(() => new Map(c.briefs.map((b) => [b.brief, b.title])), [c.briefs]);
  const list = c.ads.filter(
    (a) =>
      (status === 'all' || (status === 'running' ? a.status === 'running' : a.status !== 'running')) &&
      (platform === 'all' || a.platform === platform) &&
      (!brief || a.brief === brief),
  );
  const count = (s: typeof status) =>
    c.ads.filter(
      (a) =>
        (s === 'all' || (s === 'running' ? a.status === 'running' : a.status !== 'running')) &&
        (!brief || a.brief === brief),
    ).length;

  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead
          kick="Ads"
          title="Every ad, as people see it"
          sub="Copy as we wrote and loaded it. Meta ads are shown in the feed; Google ads as a search result."
        />
        <div className="cd-filters" role="group" aria-label="Filter the ads">
          <div className="cd-seg">
            {(['running', 'paused', 'all'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === 'running' ? 'Live' : s === 'paused' ? 'Not live' : 'All'}
                <small>{count(s)}</small>
              </button>
            ))}
          </div>
          <div className="cd-seg">
            {(['all', 'Meta', 'Google'] as const).map((p) => (
              <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>
                {p === 'all' ? 'Both' : p}
              </button>
            ))}
          </div>
          <label className="cd-select">
            <span className="cd-vh">Campaign</span>
            <select value={brief} onChange={(e) => setBrief(e.target.value)}>
              <option value="">Every campaign</option>
              {c.briefs
                .filter((b) => b.ads.length)
                .map((b) => (
                  <option key={b.brief} value={b.brief}>
                    {b.title}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {list.length ? (
          <div className="cd-ads">
            {list.map((a) => (
              <AdCard key={a.id} ad={a} briefTitle={titles.get(a.brief) ?? a.campaign} />
            ))}
          </div>
        ) : (
          <p className="cd-empty">No ads match these filters.</p>
        )}
      </div>
    </section>
  );
}

function Reports({ c }: { c: Payload }) {
  const vault = useContext(VaultCtx);
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState('');
  const download = async (pdf: Pdf) => {
    if (!vault) return;
    setBusy(pdf.id);
    setFailed('');
    try {
      const url = await vault.url(pdf.id, 'application/pdf');
      const a = document.createElement('a');
      a.href = url;
      a.download = pdf.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setFailed(pdf.id);
    } finally {
      setBusy('');
    }
  };
  const size = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);

  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead
          kick="Reports"
          title="What our reports found"
          sub="Newest first, with each figure as the report states it. Where a later report corrected a figure, the older one is left out."
        />
        <ol className="cd-reports">
          {c.reports.map((r) => (
            <li key={r.id} className="cd-report">
              <p className="cd-report-when">
                <time dateTime={r.date}>{r.date_human}</time>
                {r.kind ? <span>{r.kind}</span> : null}
              </p>
              <div>
                <h3>{r.title}</h3>
                {r.period ? <p className="cd-report-period">{r.period}</p> : null}
                <p className="cd-report-sum">{r.summary}</p>
                {r.findings.length ? (
                  <ul>
                    {r.findings.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : null}
                {r.pdf ? (
                  <button
                    type="button"
                    className="cd-btn cd-btn-ghost"
                    onClick={() => download(r.pdf as Pdf)}
                    disabled={busy === r.pdf.id}
                  >
                    {busy === r.pdf.id ? 'Decrypting' : `Download the PDF (${size(r.pdf.kb)})`}
                  </button>
                ) : null}
                {failed === r.pdf?.id ? (
                  <p className="cd-err" role="alert">
                    The PDF did not download. Refresh the page and try again.
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ email */
/** Per-guest variables are written in [brackets] in the copy; they show as tags, the way the guest's own value would sit. */
function MailBody({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return (
    <div className="cd-mail-body">
      {parts.map((p, i) => (p.startsWith('[') && p.endsWith(']') ? <mark key={i}>{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>))}
    </div>
  );
}

function EmailView({ e, go }: { e: EmailT; go: (t: Tab) => void }) {
  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead kick="Email" title="Emails to your past guests" sub={e.intro} />
        <div className="cd-tiles cd-tiles-flat">
          {e.tiles.map((t) => (
            <div className="cd-tile" key={t.what}>
              <span className="cd-big">{t.big}</span>
              <span className="cd-what">{t.what}</span>
              {t.note ? <span className="cd-note">{t.note}</span> : null}
            </div>
          ))}
        </div>
        {e.campaigns.map((c) => (
          <article key={c.id} className="cd-mail">
            <header className="cd-mail-head">
              <Pill status={c.status} />
              <h3>{c.title}</h3>
              <p className="cd-note">{c.window}</p>
            </header>
            <dl className="cd-facts">
              <div>
                <dt>The offer</dt>
                <dd>{c.offer}</dd>
              </div>
              <div>
                <dt>Who gets it</dt>
                <dd>{c.audience}</dd>
              </div>
              <div>
                <dt>Sent from</dt>
                <dd>{c.sender}</dd>
              </div>
            </dl>
            <div className="cd-stats">
              {c.results.map((r) => (
                <div key={r.what}>
                  <b>{r.big}</b>
                  <span>
                    {r.what}
                    {r.note ? <small> · {r.note}</small> : null}
                  </span>
                </div>
              ))}
            </div>
            <div className="cd-mails">
              {c.steps.map((st) => (
                <figure key={st.label} className="cd-mailmock">
                  <figcaption>{st.label}</figcaption>
                  <div className="cd-mail-meta">
                    <p>
                      <span>From</span> {c.sender.split(',')[0]}
                    </p>
                    <p>
                      <span>Subject</span> {st.subject || <em>a reply in the same thread as email 1</em>}
                    </p>
                  </div>
                  <MailBody text={st.body} />
                </figure>
              ))}
            </div>
            {c.notes.map((n) => (
              <p key={n} className="cd-gap cd-gap-quiet">
                {n}
              </p>
            ))}
          </article>
        ))}
        {e.planned ? (
          <p className="cd-next">
            <span>Next</span> {e.planned}{' '}
            <button type="button" className="cd-linkbtn" onClick={() => go('plan')}>
              Open the plan
            </button>
          </p>
        ) : null}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ search */
const fmt = (n: number) => n.toLocaleString('en-AU');
/** Google reports positions as averages to four places; one is all a reader needs. */
const pos = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/* ---------------------------------------------------------------- bookings */
/** A clean ceiling and step for the axis: 0 / 50 / 100 / 150 / 200, never 0 / 47 / 94. */
const bookingsWord = (n: number) => (n === 1 ? 'booking' : 'bookings');

function niceScale(max: number) {
  const raw = Math.max(max, 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  return { top: Math.ceil(Math.max(max, 1) / step) * step, step };
}

function WeekChart({ weeks }: { weeks: Week[] }) {
  const [on, setOn] = useState<number | null>(null);
  const { top, step } = niceScale(Math.max(...weeks.map((w) => Math.max(w.now, w.ly))));
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  const pct = (n: number) => `${(100 * n) / top}%`;
  const w = on === null ? null : weeks[on];
  return (
    <figure className="cd-wk">
      <div className="cd-wk-legend" aria-hidden="true">
        <span>
          <i className="cd-wk-key-bar" /> This season
        </span>
        <span>
          <i className="cd-wk-key-ly" /> The same week last year
        </span>
      </div>
      <div className="cd-wk-frame">
        <div className="cd-wk-y" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: pct(t) }}>
              {fmt(t)}
            </span>
          ))}
        </div>
        <div className="cd-wk-plot" onMouseLeave={() => setOn(null)}>
          {ticks.map((t) => (
            <span key={t} className="cd-wk-grid" style={{ bottom: pct(t) }} aria-hidden="true" />
          ))}
          {weeks.map((x, i) => (
            <button
              key={x.start}
              type="button"
              className="cd-wk-col"
              data-on={on === i ? '' : undefined}
              aria-label={`Week of ${x.label} to ${x.end_label}: ${x.now} of ${x.now_made} ${bookingsWord(x.now_made)} made still confirmed; last year ${x.ly} of ${x.ly_made}`}
              onMouseEnter={() => setOn(i)}
              onFocus={() => setOn(i)}
              onBlur={() => setOn(null)}
            >
              <span className="cd-wk-bar" style={{ height: pct(x.now) }} />
              <span className="cd-wk-ly" style={{ bottom: pct(x.ly) }} />
            </button>
          ))}
          {w && on !== null ? (
            <div
              className="cd-wk-tip"
              role="status"
              style={{ left: `${((on + 0.5) * 100) / weeks.length}%` }}
              data-side={on > weeks.length / 2 ? 'left' : 'right'}
            >
              <p className="cd-wk-tip-head">
                {w.label} to {w.end_label}
              </p>
              <p>
                <i className="cd-wk-key-bar" />
                <b>{fmt(w.now)}</b> still confirmed, of {fmt(w.now_made)} {bookingsWord(w.now_made)} made
              </p>
              <p>
                <i className="cd-wk-key-ly" />
                <b>{fmt(w.ly)}</b> last year, of {fmt(w.ly_made)} made
              </p>
            </div>
          ) : null}
        </div>
        <div className="cd-wk-x" aria-hidden="true">
          {weeks.map((x, i) => (
            <span key={x.start} data-k2={i % 2 ? '' : undefined} data-k4={i % 4 ? '' : undefined}>
              {x.label}
            </span>
          ))}
        </div>
      </div>
      <details className="cd-wk-table">
        <summary>Show the numbers</summary>
        <div className="cd-doc-table" tabIndex={0} role="region" aria-label="Bookings by week">
          <table>
            <thead>
              <tr>
                <th>Week</th>
                <th className="cd-num">Made</th>
                <th className="cd-num">Still confirmed</th>
                <th className="cd-num">Last year made</th>
                <th className="cd-num">Still confirmed</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((x) => (
                <tr key={x.start}>
                  <td>
                    {x.label} to {x.end_label}
                  </td>
                  <td className="cd-num">{fmt(x.now_made)}</td>
                  <td className="cd-num">{fmt(x.now)}</td>
                  <td className="cd-num cd-muted">{fmt(x.ly_made)}</td>
                  <td className="cd-num cd-muted">{fmt(x.ly)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function SplitTable({ label, rows }: { label: string; rows: BookingsT['products'] }) {
  return (
    <div className="cd-doc-table" tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead>
          <tr>
            <th>{label}</th>
            <th className="cd-num">Confirmed</th>
            <th className="cd-num">Last year</th>
            <th className="cd-num">Value, AUD</th>
            <th className="cd-num">Last year</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              <td className="cd-num">{fmt(r.now.bookings)}</td>
              <td className="cd-num cd-muted">{fmt(r.ly.bookings)}</td>
              <td className="cd-num">{fmt(r.now.value)}</td>
              <td className="cd-num cd-muted">{fmt(r.ly.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BookingsView({ b }: { b: BookingsT }) {
  const products = [...new Set(b.sailings.map((s) => s.product))];
  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead
          kick="Bookings"
          title="What was booked, as Rezdy holds it"
          sub={`Bookings made in the last four weeks, ${b.window}, and how many are still confirmed, beside the same days last year, ${b.window_ly}. Read on ${b.read_human}.`}
        />
        <div className="cd-tiles cd-tiles-flat">
          {b.tiles.map((t) => (
            <div className="cd-tile" key={t.what}>
              <span className="cd-big">{t.big}</span>
              <span className="cd-what">{t.what}</span>
              {t.note ? <span className="cd-note">{t.note}</span> : null}
            </div>
          ))}
        </div>

        <h3 className="cd-subhead">Bookings made each week that are still confirmed</h3>
        <WeekChart weeks={b.weeks} />

        <div className="cd-bk-split">
          <div>
            <h3 className="cd-subhead">By what was booked, last four weeks</h3>
            <SplitTable label="Booked" rows={b.products} />
          </div>
          <div>
            <h3 className="cd-subhead">By where it was booked</h3>
            <SplitTable label="Booked through" rows={b.channels} />
          </div>
        </div>

        {b.sailings.length ? (
          <>
            <h3 className="cd-subhead">Seats on the coming sailings</h3>
            <div className="cd-seats">
              {products.map((p) => (
                <div key={p} className="cd-seat-group">
                  <h4>{p}</h4>
                  <ul>
                    {b.sailings
                      .filter((s) => s.product === p)
                      .map((s) => (
                        <li key={s.date + s.when} data-closed={s.closed ? '' : undefined}>
                          <span className="cd-seat-when">{s.when}</span>
                          <span
                            className="cd-seat-bar"
                            role="img"
                            aria-label={s.closed ? 'No seats open' : `${s.sold} of ${s.seats} seats sold`}
                          >
                            {s.closed ? null : (
                              <span
                                style={{
                                  width: `${(100 * s.sold) / Math.max(s.seats, 1)}%`,
                                }}
                              />
                            )}
                          </span>
                          <span className="cd-seat-fig">
                            {s.closed ? (
                              'No seats open'
                            ) : (
                              <>
                                <b>{fmt(s.sold)}</b> of {fmt(s.seats)} sold
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <ul className="cd-bk-notes">
          {b.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function SearchView({ s }: { s: SeoT }) {
  const sc = s.search_console;
  return (
    <section className="cd-sec">
      <div className="cd-in">
        <SectionHead
          kick="Search"
          title="How you show up on Google and in AI answers"
          sub="Where your pages rank, what people searched to find you, the articles we have written for your site, and the listings that point to it."
        />
        {sc ? (
          <>
            <div className="cd-tiles cd-tiles-flat">
              <div className="cd-tile">
                <span className="cd-big">{fmt(sc.impressions)}</span>
                <span className="cd-what">Times you appeared on Google</span>
                <span className="cd-note">{sc.window}</span>
              </div>
              <div className="cd-tile">
                <span className="cd-big">{fmt(sc.clicks)}</span>
                <span className="cd-what">Clicks to your site</span>
                <span className="cd-note">{sc.ctr} of those who saw you</span>
              </div>
              <div className="cd-tile">
                <span className="cd-big">{pos(sc.avg_position)}</span>
                <span className="cd-what">Average position</span>
                <span className="cd-note">across every search you appeared in</span>
              </div>
              {s.posts ? (
                <div className="cd-tile">
                  <span className="cd-big">{s.posts.filter((p) => p.status === 'live').length}</span>
                  <span className="cd-what">Articles live</span>
                  <span className="cd-note">{s.posts.filter((p) => p.status !== 'live').length} more in review or draft</span>
                </div>
              ) : null}
            </div>
            {sc.compared ? <p className="cd-sub cd-after-tiles">{sc.compared}</p> : null}
          </>
        ) : null}

        {s.rankings?.length ? (
          <>
            <h3 className="cd-subhead">What people searched, and where you ranked</h3>
            <div className="cd-doc-table" tabIndex={0} role="region" aria-label="Rankings table, scrolls sideways">
              <table>
                <thead>
                  <tr>
                    <th>Search</th>
                    <th>Position</th>
                    <th>Before</th>
                    <th>Clicks</th>
                    <th>Seen</th>
                    <th>Page</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rankings.map((r) => (
                    <tr key={r.query}>
                      <td>{r.query}</td>
                      <td className="cd-num">{pos(r.position)}</td>
                      <td className="cd-muted">{r.before ?? ''}</td>
                      <td className="cd-num">{fmt(r.clicks)}</td>
                      <td className="cd-num">{fmt(r.impressions)}</td>
                      <td className="cd-muted">{r.page ? <code>{r.page}</code> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="cd-note">Position 1 is the top of the page. Google reports an average across every time you appeared.</p>
          </>
        ) : null}

        {s.series && s.series.length > 1 ? (
          <>
            <h3 className="cd-subhead">Over time</h3>
            <div className="cd-doc-table" tabIndex={0} role="region" aria-label="Search over time">
              <table>
                <thead>
                  <tr>
                    <th>Window</th>
                    <th>Seen</th>
                    <th>Clicks</th>
                    <th>Average position</th>
                  </tr>
                </thead>
                <tbody>
                  {s.series.map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td className="cd-num">{fmt(r.impressions)}</td>
                      <td className="cd-num">{fmt(r.clicks)}</td>
                      <td className="cd-num">{r.avg_position}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        {s.ai ? (
          <>
            <h3 className="cd-subhead">In AI answers</h3>
            <div className="cd-results">
              <p>{s.ai.summary}</p>
            </div>
            <ul className="cd-plainlist">
              {s.ai.findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="cd-note">{s.ai.window}</p>
          </>
        ) : null}

        {s.posts?.length ? (
          <>
            <h3 className="cd-subhead">Articles on your site</h3>
            <ul className="cd-posts">
              {s.posts.map((p) => (
                <li key={p.url || p.title}>
                  <Pill status={p.status} />
                  <div>
                    {p.status === 'live' && p.url ? (
                      <a href={p.url} target="_blank" rel="noreferrer">
                        {p.title}
                      </a>
                    ) : (
                      <strong>{p.title}</strong>
                    )}
                    <span>
                      {p.published ? `${p.published} · ` : ''}Written for: {p.target}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {s.listings?.length ? (
          <>
            <h3 className="cd-subhead">Listings and links to your site</h3>
            <ul className="cd-posts">
              {s.listings.map((l) => (
                <li key={l.name}>
                  <Pill status={l.status} />
                  <div>
                    <strong>{l.name}</strong>
                    <span>{l.note}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {s.fixes?.length ? (
          <>
            <h3 className="cd-subhead">What we have fixed on your site for search</h3>
            <div className="cd-story">
              <ol>
                {s.fixes.map((f) => (
                  <li key={f.date + f.what}>
                    <span>{f.date}</span>
                    {f.what}
                    {f.status !== 'live' ? ` (${STATUS_LABEL[f.status] ?? f.status})` : ''}
                  </li>
                ))}
              </ol>
            </div>
          </>
        ) : null}

        {s.gaps?.map((g) => (
          <p key={g} className="cd-gap">
            <span>Worth knowing</span> {g}
          </p>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ the plan */
function Rich({ s }: { s: Span[] }) {
  return (
    <>
      {s.map((x, i) => {
        const inner =
          x.k === 'code' ? (
            <code key={i}>{x.v}</code>
          ) : x.k === 'a' ? (
            <a key={i} href={x.href} target="_blank" rel="noreferrer">
              {x.v}
            </a>
          ) : (
            x.v
          );
        return x.b ? <strong key={i}>{inner}</strong> : <span key={i}>{inner}</span>;
      })}
    </>
  );
}

const DAY = 86_400_000;
const utc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** The campaign flights, redrawn from the plan's own table: one bar per campaign across the season, today marked. */
function Flights({ plan }: { plan: Plan }) {
  const [a, z] = plan.window.map(utc);
  const span = (z - a) / DAY + 1;
  const pos = (iso: string) => ((utc(iso) - a) / DAY / span) * 100;
  const months: { label: string; left: number; width: number }[] = [];
  for (let t = a; t <= z; ) {
    const d = new Date(t);
    const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const end = Math.min(next, z + DAY);
    months.push({
      label: d.toLocaleString('en-AU', { month: 'long', timeZone: 'UTC' }),
      left: ((t - a) / DAY / span) * 100,
      width: ((end - t) / DAY / span) * 100,
    });
    t = next;
  }
  const today = utc(plan.today);
  const showToday = today >= a && today <= z;
  return (
    <figure className="cd-flights" aria-label="Campaign flights, December to February">
      <div className="cd-fl-grid">
        <div className="cd-fl-months" aria-hidden="true">
          {months.map((m) => (
            <span key={m.label} style={{ left: `${m.left}%`, width: `${m.width}%` }}>
              {m.label}
            </span>
          ))}
        </div>
        {plan.flights.map((f) => {
          const left = pos(f.start);
          const width = pos(f.end) - left + 100 / span;
          return (
            <div className="cd-fl-row" key={f.n}>
              <span className="cd-fl-name">
                <b>{f.n}</b> {f.name}
              </span>
              <span className="cd-fl-track">
                {months.slice(1).map((m) => (
                  <i key={m.label} className="cd-fl-rule" style={{ left: `${m.left}%` }} aria-hidden="true" />
                ))}
                <span className="cd-fl-bar" style={{ left: `${left}%`, width: `${width}%` }} title={f.runs}>
                  <em>{f.runs}</em>
                </span>
                {showToday ? (
                  <i className="cd-fl-today" style={{ left: `${pos(plan.today)}%` }} aria-hidden="true" />
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      {showToday ? <figcaption>The line marks today.</figcaption> : null}
    </figure>
  );
}

function PlanView({ plan }: { plan: Plan }) {
  const jump = (id: string) => document.getElementById(`pl-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return (
    <section className="cd-sec">
      <div className="cd-in">
        <header className="cd-head cd-plan-head">
          <p className="cd-kick">{plan.kicker}</p>
          <h2>{plan.title}</h2>
          <p className="cd-sub">{plan.note}</p>
        </header>
        <nav className="cd-toc" aria-label="Sections of the plan">
          {plan.toc.map((t) => (
            <button key={t.id} type="button" onClick={() => jump(t.id)}>
              {t.text}
            </button>
          ))}
        </nav>
        <article className="cd-doc">
          {plan.blocks.map((b, i) => {
            switch (b.t) {
              case 'h2':
                return (
                  <h3 key={i} id={`pl-${b.id}`} className="cd-doc-h2">
                    <Rich s={b.text} />
                  </h3>
                );
              case 'h3':
                return (
                  <h4 key={i} id={`pl-${b.id}`} className="cd-doc-h3">
                    <Rich s={b.text} />
                  </h4>
                );
              case 'p':
                return (
                  <p key={i}>
                    <Rich s={b.text} />
                  </p>
                );
              case 'ul':
                return (
                  <ul key={i}>
                    {b.items.map((it, j) => (
                      <li key={j}>
                        <Rich s={it} />
                      </li>
                    ))}
                  </ul>
                );
              case 'ol':
                return (
                  <ol key={i}>
                    {b.items.map((it, j) => (
                      <li key={j}>
                        <Rich s={it} />
                      </li>
                    ))}
                  </ol>
                );
              case 'tasks':
                return (
                  <ul key={i} className="cd-doc-tasks">
                    {b.items.map((it, j) => (
                      <li key={j} className={it.done ? 'cd-done' : ''}>
                        <span className="cd-box" aria-hidden="true">
                          {it.done ? '✓' : ''}
                        </span>
                        <span>
                          <Rich s={it.text} />
                        </span>
                      </li>
                    ))}
                  </ul>
                );
              case 'table':
                return (
                  <div key={i} className="cd-doc-table" tabIndex={0} role="region" aria-label="Table, scrolls sideways">
                    <table>
                      <thead>
                        <tr>
                          {b.head.map((h, j) => (
                            <th key={j}>
                              <Rich s={h} />
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {b.rows.map((r, j) => (
                          <tr key={j}>
                            {r.map((c, k) => (
                              <td key={k}>
                                <Rich s={c} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              case 'flights':
                return <Flights key={i} plan={plan} />;
              default:
                return null;
            }
          })}
        </article>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ the dashboard */
function Dashboard({ c, onSignOut }: { c: Payload; onSignOut: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [focus, setFocus] = useState('');
  const [adBrief, setAdBrief] = useState('');
  const topRef = useRef<HTMLDivElement | null>(null);

  // The tab lives in the hash, so the browser's back button and a shared link both land on the right one.
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.replace('#', '') as Tab;
      if (ALL_TABS.includes(h)) setTab(h);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const go = useCallback((t: Tab, brief?: string) => {
    setTab(t);
    if (t === 'campaigns') setFocus(brief ?? '');
    if (window.location.hash !== `#${t}`) window.history.pushState(null, '', `#${t}`);
    if (t !== 'campaigns' || !brief) topRef.current?.scrollIntoView({ block: 'start' });
  }, []);

  const plan = c.plans?.[0];
  const tabs: { key: Tab; label: string; count: string }[] = [
    { key: 'overview', label: 'Overview', count: '' },
    ...(c.bookings ? [{ key: 'bookings' as Tab, label: 'Bookings', count: '' }] : []),
    { key: 'campaigns', label: 'Campaigns', count: String(c.briefs.length) },
    { key: 'ads', label: 'Ads', count: String(c.ads.length) },
    ...(c.email ? [{ key: 'email' as Tab, label: 'Email', count: '' }] : []),
    ...(c.seo ? [{ key: 'search' as Tab, label: 'Search', count: '' }] : []),
    ...(plan ? [{ key: 'plan' as Tab, label: plan.tab, count: '' }] : []),
    { key: 'reports', label: 'Reports', count: String(c.reports.length) },
  ];

  return (
    <div className="cd" ref={topRef}>
      <header className="cd-bar">
        <div className="cd-in cd-bar-in">
          <span className="cd-brand">
            { }
            <img src="/img/asri-white.png" alt="Asri" />
            <span className="cd-brand-x" aria-hidden="true">
              ×
            </span>
            <span className="cd-brand-client">{c.client}</span>
          </span>
          <span className="cd-who">
            <span className="cd-who-name">{c.viewer}</span>
            <button type="button" onClick={onSignOut}>
              Sign out
            </button>
          </span>
        </div>
        <nav className="cd-tabs" aria-label="Dashboard">
          <div className="cd-in cd-tabs-in">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-current={tab === t.key ? 'page' : undefined}
                onClick={() => go(t.key)}
              >
                {t.label}
                {t.count ? <small>{t.count}</small> : null}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="cd-main">
        {tab === 'overview' ? <Overview c={c} go={go} /> : null}
        {tab === 'bookings' && c.bookings ? <BookingsView b={c.bookings} /> : null}
        {tab === 'campaigns' ? (
          <Campaigns
            key={focus}
            c={c}
            focus={focus}
            seeAds={(b) => {
              setAdBrief(b);
              go('ads');
            }}
          />
        ) : null}
        {tab === 'ads' ? <Ads c={c} brief={adBrief} setBrief={setAdBrief} /> : null}
        {tab === 'email' && c.email ? <EmailView e={c.email} go={go} /> : null}
        {tab === 'search' && c.seo ? <SearchView s={c.seo} /> : null}
        {tab === 'plan' && plan ? <PlanView plan={plan} /> : null}
        {tab === 'reports' ? <Reports c={c} /> : null}
      </main>

      <footer className="cd-foot">
        <div className="cd-in">
          <p>
            <strong>Where these numbers come from.</strong> {c.footer.provenance}
          </p>
          <p>
            Questions, approvals, anything urgent: {c.contact.name}, {c.contact.role}.
          </p>
          <p className="cd-note">
            {c.footer.privacy} Updated {c.built_human}.
          </p>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------- the app */
export default function ClientDashboard({ slug }: { slug: string }) {
  const base = `/portal-data/${slug}`;
  const sessionKey = `asri-dashboard-${slug}-key`;

  const [content, setContent] = useState<Payload | null>(null);
  const [vault, setVault] = useState<Vault | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unlock = useCallback(
    async (key: CryptoKey) => {
      const buf = await fetch(`${base}/payload.bin`, { cache: 'no-store' }).then((r) => r.arrayBuffer());
      const plain = await openBlob(key, buf);
      setContent(JSON.parse(new TextDecoder().decode(plain)) as Payload);
      setVault(new Vault(key, base));
      try {
        const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
        sessionStorage.setItem(sessionKey, toB64(raw));
      } catch {
        /* storage may be blocked; the reader signs in again next time */
      }
    },
    [base, sessionKey],
  );

  const onLogin = useCallback(
    async (name: string, pw: string) => {
      setBusy(true);
      setError('');
      try {
        const meta: Meta = await fetch(`${base}/meta.json`, { cache: 'no-store' }).then((r) => r.json());
        const key = await deriveKey(`${loginName(name)}\n${pw}`, meta);
        await unlock(key);
      } catch {
        setError('That name and password did not open the dashboard. Check both and try again.');
      } finally {
        setBusy(false);
      }
    },
    [base, unlock],
  );

  const signOut = useCallback(() => {
    try {
      sessionStorage.removeItem(sessionKey);
    } catch {
      /* ignore */
    }
    vault?.close();
    setVault(null);
    setContent(null);
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, [sessionKey, vault]);

  // A reload in the same browser session opens straight away, so a refresh shows the newest build.
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(sessionKey);
    } catch {
      raw = null;
    }
    if (!raw) return;
    crypto.subtle
      .importKey('raw', b64(raw), 'AES-GCM', true, ['decrypt'])
      .then(unlock)
      .catch(() => {
        try {
          sessionStorage.removeItem(sessionKey);
        } catch {
          /* ignore */
        }
      });
  }, [sessionKey, unlock]);

  return content && vault ? (
    <VaultCtx.Provider value={vault}>
      <Dashboard c={content} onSignOut={signOut} />
    </VaultCtx.Provider>
  ) : (
    <Login onOpen={onLogin} error={error} busy={busy} />
  );
}
