import { useEffect, useState } from 'react';
import {
  BookOpenText, CalendarCheck, CaretDown, EnvelopeSimple, MapPin, Phone, ShieldCheck, Storefront, UsersThree,
} from '@phosphor-icons/react';
import { FALLBACK_RELEASE, fetchLatestRelease, formatSizeMB } from './release.js';
import {
  APP_URL, SMS_SHORTCODE, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_INTL, copy, faqs, meta, pages,
} from './content.js';

const LANG_KEY = 'kaaj-lang';
const RELEASE_CACHE_KEY = 'kaaj-latest-apk';
const RELEASE_CACHE_MS = 30 * 60 * 1000;
const STOP_SMS = `sms:${SMS_SHORTCODE}?body=${encodeURIComponent('STOP kaaj')}`;
const moreIcons = { learn: BookOpenText, business: Storefront, community: UsersThree, diary: CalendarCheck };

function initialLanguage() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (fromUrl === 'en' || fromUrl === 'bn') return fromUrl;
    if (window.localStorage.getItem(LANG_KEY) === 'en') return 'en';
  } catch { /* storage can be blocked */ }
  return 'bn';
}

/** 'privacy' for /privacy and /privacy.html; null for the home page. */
function currentPage() {
  const name = window.location.pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '');
  return Object.hasOwn(pages, name) ? name : null;
}

function readCachedRelease() {
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(RELEASE_CACHE_KEY) || 'null');
    if (cached && Date.now() - cached.savedAt < RELEASE_CACHE_MS && cached.release?.downloadUrl) return cached.release;
  } catch { /* ignore */ }
  return null;
}

// Starts with the bundled fallback so rendering never waits on GitHub.
function useLatestRelease() {
  const [release, setRelease] = useState(() => readCachedRelease() || FALLBACK_RELEASE);
  useEffect(() => {
    if (readCachedRelease()) return undefined;
    let active = true;
    fetchLatestRelease().then((latest) => {
      if (!active) return;
      setRelease(latest);
      if (latest.source !== 'github') return;
      try {
        window.sessionStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), release: latest }));
      } catch { /* ignore */ }
    });
    return () => { active = false; };
  }, []);
  return release;
}

function Steps({ title, items }) {
  return <div>
    <h2>{title}</h2>
    <ol className="steps">{items.map((item) => <li key={item}><span>{item}</span></li>)}</ol>
  </div>;
}

function Home({ t, lang }) {
  const release = useLatestRelease();
  const size = formatSizeMB(release.sizeBytes, lang);
  return <main id="main" tabIndex="-1">
    <section className="hero" id="top">
      <div className="container hero-grid">
        <div>
          <h1>{t.heroTitle.map((line) => <span key={line}>{line}</span>)}</h1>
          <p className="hero-lead">{t.heroBody}</p>
          <div className="actions">
            <a className="btn btn-light" href={APP_URL}>{t.openBrowser}</a>
            <a className="btn btn-outline" href="#download">{t.getAndroid}</a>
          </div>
          <p className="hero-note">{t.heroNote}</p>
        </div>
        <img className="hero-phone" src={`./assets/img/app-${lang}.webp`} width="720" height="1040" fetchPriority="high" alt={t.phoneAlt} />
      </div>
    </section>

    <section className="container section two" id="how">
      <Steps title={t.findTitle} items={t.findSteps} />
      <Steps title={t.hireTitle} items={t.hireSteps} />
    </section>

    <section className="tint">
      <div className="container section">
        <h2>{t.moreTitle}</h2>
        <ul className="more">
          {t.more.map(([key, title, body]) => {
            const Icon = moreIcons[key];
            return <li key={key}><Icon aria-hidden="true" /><h3>{title}</h3><p>{body}</p></li>;
          })}
        </ul>
      </div>
    </section>

    <section className="container section two" id="pricing">
      <div><h2>{t.priceTitle}</h2><p className="lead">{t.priceBody}</p></div>
      <div className="stop">
        <h3>{t.stopTitle}</h3>
        <p>{t.stopBefore} <code>STOP kaaj</code> {t.stopAfter}</p>
        <p><strong>{t.stopWarning}</strong></p>
        <a className="link" href={STOP_SMS}>{t.stopSms}</a>
      </div>
    </section>

    <section className="dark" id="safety">
      <div className="container section safe">
        <ShieldCheck aria-hidden="true" />
        <div><h2>{t.safeTitle}</h2><p>{t.safeBody}</p></div>
      </div>
    </section>

    <section className="container section two" id="download">
      <div>
        <h2>{t.downloadTitle}</h2>
        <p className="lead">{t.version} {release.version}{size && `, ${size} MB`}. {t.needs}.</p>
        <div className="actions">
          <a className="btn btn-primary" href={release.downloadUrl} rel="noopener">{t.download}</a>
          <a className="link" href={release.releaseUrl} target="_blank" rel="noopener noreferrer">{t.releaseLink}</a>
        </div>
        {release.sha256 && <details className="checksum"><summary>{t.checksum}</summary><code>{release.sha256}</code></details>}
      </div>
      <ol className="steps">
        {t.installSteps.map(([title, body]) => <li key={title}>
          <span><strong>{title}</strong><small>{body.replace('{size}', size || '60')}</small></span>
        </li>)}
      </ol>
    </section>

    <section className="tint" id="faq">
      <div className="container section two">
        <h2>{t.faqTitle}</h2>
        <div>
          {faqs[lang].map(([question, answer]) => <details className="faq" key={question}>
            <summary>{question}<CaretDown weight="bold" aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>)}
        </div>
      </div>
    </section>
  </main>;
}

function LegalPage({ page, t }) {
  return <main id="main" tabIndex="-1" className="container section legal">
    <h1>{page.title}</h1>
    <p className="lead">{page.intro}</p>
    {page.sections.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}
    <p className="muted">{t.updated}</p>
    <a className="link" href="./">{t.backHome}</a>
  </main>;
}

export function App() {
  const [lang, setLang] = useState(initialLanguage);
  const name = currentPage();
  const page = name && pages[name][lang];
  const t = copy[lang];
  const home = name ? './' : '';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = page ? `${page.title} | KAAJ` : meta[lang].title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', page ? page.intro : meta[lang].description);
    try { window.localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
  }, [lang, page]);

  return <>
    <a className="skip-link" href="#main">{t.skip}</a>
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href={name ? './' : '#top'} aria-label={t.homeLabel}>
          <img src="./assets/img/logo-96.webp" width="36" height="36" alt="" />KAAJ
        </a>
        <nav className="main-nav" aria-label={t.navLabel}>
          {t.nav.map(([id, label]) => <a key={id} href={`${home}#${id}`}>{label}</a>)}
        </nav>
        <button className="lang" type="button" lang={lang === 'bn' ? 'en' : 'bn'} aria-label={t.langSwitchLabel} onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{t.langSwitch}</button>
        <a className="btn btn-primary btn-sm" href={APP_URL}>{t.openApp}</a>
      </div>
    </header>

    {page ? <LegalPage page={page} t={t} /> : <Home t={t} lang={lang} />}

    <footer className="site-footer" id="contact">
      <div className="container footer-top">
        <h2>{t.contactTitle}</h2>
        <address>
          <a href={`tel:${SUPPORT_PHONE_INTL}`}><Phone aria-hidden="true" />{SUPPORT_PHONE}</a>
          <a href={`mailto:${SUPPORT_EMAIL}`}><EnvelopeSimple aria-hidden="true" />{SUPPORT_EMAIL}</a>
          <span><MapPin aria-hidden="true" />{t.location}</span>
        </address>
      </div>
      <div className="container footer-links">
        <strong>KAAJ</strong>
        <a href="./privacy">{t.privacy}</a>
        <a href="./terms">{t.terms}</a>
        <a href="./delete-account">{t.deleteAccount}</a>
        <a className="emergency" href="tel:999">{t.emergency}</a>
      </div>
    </footer>
  </>;
}
