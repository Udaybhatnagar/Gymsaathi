import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../lib/auth.jsx';

const features = [
  { icon: 'users', title: 'Member management', text: 'Manage plans, renewals and member profiles from one place.' },
  { icon: 'qr', title: 'QR attendance', text: 'Members scan a front-desk poster and check in with their registered mobile number.' },
  { icon: 'wallet', title: 'Payments and receipts', text: 'Track cash, UPI and card payments, see fees due and issue receipts.' },
  { icon: 'message', title: 'WhatsApp reminders', text: 'Send payment and renewal reminders with a UPI link.' },
  { icon: 'target', title: 'Lead follow-ups', text: 'Schedule a follow-up for every enquiry and turn interested prospects into members.' },
  { icon: 'bars', title: 'Gym reports', text: 'See revenue, renewal trends and attendance patterns across your gym.' },
];

const plans = [
  { name: 'Basic', price: '₹999', text: 'For small neighbourhood gyms', items: ['Members, plans and fees', 'Payment receipts', 'QR and desk attendance', 'One-tap WhatsApp reminders', '2 staff logins'] },
  { name: 'Growth', price: '₹1,999', text: 'For gyms that want more renewals', featured: true, items: ['Everything in Basic', 'Automatic WhatsApp messages', 'Dropout alerts and win-back', 'Enquiry tracker and follow-ups', 'Trainers and personal training', 'Unlimited staff logins'] },
];

const faqs = [
  ['Do my members need to install an app?', 'Members can scan the QR poster using their phone camera, check in from the browser and pay through any UPI app.'],
  ['Do I have to pay for WhatsApp messages?', 'In free one-tap mode, WhatsApp opens with your message ready to send. Automatic sending uses the WhatsApp Business API, which Meta charges for.'],
  ['Can my front-desk staff use it?', 'Yes. Staff and trainers can have their own logins. Gym owners manage plans, settings and staff access.'],
  ['Will it work on my phone?', 'Yes. GymSaathi runs in your phone, tablet or computer browser.'],
  ['Who sets it up?', 'GymSaathi sets up your owner login. Once you sign in, you can add members and edit your membership plans.'],
];

const primary = 'inline-flex min-h-12 items-center justify-center rounded-xl bg-signal px-5 font-extrabold text-ink transition hover:bg-[#edffa9] sm:px-6';

const walkthroughs = [
  { locale: 'en', label: 'English', language: 'English', duration: '1:55', src: '/walkthrough/english.mp4' },
  { locale: 'hi', label: 'हिन्दी', language: 'Hindi', duration: '2:23', src: '/walkthrough/hindi.mp4' },
];

function WalkthroughPlayer({ walkthrough }) {
  const player = useRef(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = player.current;
    return () => {
      if (!video.hasAttribute('src')) return;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, []);

  useEffect(() => {
    if (started) player.current.focus();
  }, [started]);

  function play() {
    const video = player.current;
    video.src = walkthrough.src;
    setStarted(true);
    video.play().catch(() => {
      if (video.error) setFailed(true);
    });
  }

  return (
    <div className="min-w-0">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/20 bg-black shadow-2xl">
        {!started ? <img src="/walkthrough/preview.webp" alt="" width="960" height="540" loading="lazy" decoding="async" className="absolute inset-0 block size-full object-cover" /> : null}
        <video
          ref={player}
          className="block size-full"
          aria-label={`GymSaathi walkthrough in ${walkthrough.language}`}
          aria-hidden={!started}
          tabIndex={started ? 0 : -1}
          controls={started}
          playsInline
          preload="none"
          onError={() => setFailed(true)}
        >
          <a href={walkthrough.src}>Open the walkthrough video</a>
        </video>
        {!started && !failed ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/20">
            <button
              type="button"
              aria-label={`Play walkthrough in ${walkthrough.language}`}
              onClick={play}
              className="pointer-events-auto grid size-15 place-items-center rounded-full bg-signal text-ink shadow-xl transition hover:bg-[#edffa9] focus-visible:outline-signal sm:size-20"
            >
              <Icon name="play" className="ml-1 size-7 fill-current sm:size-9" />
            </button>
          </div>
        ) : null}
      </div>
      {failed ? (
        <p role="status" className="mt-3 text-sm text-slate-300">
          The player couldn’t start. <a href={walkthrough.src} className="font-bold text-signal underline">Open the video directly.</a>
        </p>
      ) : null}
    </div>
  );
}

function Walkthrough() {
  const [walkthrough, setWalkthrough] = useState(walkthroughs[0]);

  return (
    <section id="walkthrough" aria-labelledby="walkthrough-heading" className="scroll-mt-6 border-t border-white/10 bg-[#151c2b]">
      <div className="mx-auto grid max-w-7xl gap-5 px-5 py-10 sm:gap-7 sm:px-8 sm:py-18 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)] lg:items-center lg:gap-12 lg:px-10 lg:py-20">
        <div>
          <h2 id="walkthrough-heading" className="font-display text-4xl leading-none font-bold uppercase sm:text-6xl">
            See GymSaathi <span className="block text-signal">in action</span>
          </h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-slate-200 sm:mt-4 sm:text-lg">
            See how to manage memberships, track payments and check members in with QR codes. No sign-in required.
          </p>
          <div role="group" aria-label="Walkthrough language" className="mt-4 inline-flex gap-1 rounded-xl border border-white/15 bg-ink/70 p-1 sm:mt-5">
            {walkthroughs.map((option) => {
              const selected = option === walkthrough;
              return (
                <button
                  key={option.locale}
                  type="button"
                  lang={option.locale}
                  aria-pressed={selected}
                  className={`min-h-11 min-w-20 rounded-lg px-3.5 text-sm font-bold transition ${selected ? 'bg-signal text-ink' : 'text-slate-200 hover:bg-white/10'}`}
                  onClick={() => setWalkthrough(option)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p aria-live="polite" className="mt-3 flex items-center gap-2 text-sm text-slate-300">
            <Icon name="clock" className="size-4 shrink-0 text-signal" />
            {walkthrough.duration} · {walkthrough.language} audio and captions
          </p>
        </div>
        <WalkthroughPlayer key={walkthrough.locale} walkthrough={walkthrough} />
      </div>
    </section>
  );
}

function Preview() {
  return (
    <div className="w-full max-w-[332px] justify-self-end rounded-2xl border border-white/20 bg-ink/90 p-5 shadow-2xl backdrop-blur-sm sm:p-6">
      <div className="flex items-center justify-between gap-3 text-white">
        <span className="text-sm font-bold">Dashboard preview</span>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-300">Demo data</span>
      </div>
      <div className="mt-5 flex items-start justify-between gap-4 rounded-xl bg-white/8 p-4">
        <div>
          <p className="text-sm text-slate-300">Today's collection</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">₹12,600</p>
        </div>
        <Icon name="wallet" className="mt-1 size-5 text-signal" />
      </div>
      <dl className="mt-2 divide-y divide-white/10 text-sm">
        <div className="flex justify-between gap-4 py-3"><dt className="text-slate-300">Active members</dt><dd className="font-bold">128</dd></div>
        <div className="flex justify-between gap-4 pt-3"><dt className="text-slate-300">Check-ins today</dt><dd className="font-bold">38</dd></div>
      </dl>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="bg-ink text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 max-[359px]:gap-1.5 max-[359px]:px-3 sm:min-h-[76px] sm:gap-4 sm:px-8 lg:px-10">
          <Logo light />
          <nav aria-label="Main" className="mx-auto hidden items-center gap-5 text-sm font-semibold text-slate-300 md:flex lg:gap-8">
            <a href="#walkthrough" className="hover:text-white">Walkthrough</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-2.5 max-[359px]:gap-1.5 sm:gap-5">
            {user ? (
              <Link to="/app" aria-label="Open dashboard" className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-white/20 px-3 text-sm font-extrabold whitespace-nowrap text-white transition hover:bg-white/10 md:min-h-12 md:border-transparent md:bg-signal md:px-6 md:text-base md:text-ink md:hover:bg-[#edffa9]">
                <span className="hidden sm:inline">Open&nbsp;</span><span className="capitalize sm:normal-case">dashboard</span>
              </Link>
            ) : (
              <Link to="/login" className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-white/20 px-4 text-sm font-extrabold whitespace-nowrap text-white transition hover:bg-white/10 md:border-transparent md:bg-signal md:text-ink md:hover:bg-[#edffa9]">Log in</Link>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="site-photo site-hero" aria-labelledby="landing-title">
          <div className="mx-auto grid max-w-7xl gap-5 px-5 pt-10 pb-6 sm:px-8 sm:pt-14 md:min-h-[600px] md:grid-cols-[1.65fr_1fr] md:items-center md:gap-6 md:py-20 lg:px-10">
            <div className="min-w-0">
              <p className="mb-3 text-xs font-bold tracking-[0.13em] text-signal uppercase md:mb-5 md:text-base">Gym management software</p>
              <h1 id="landing-title" className="landing-hero-title max-w-[740px] font-display font-extrabold tracking-[-0.015em] uppercase">
                <span className="block">Run your gym.</span>
                <span className="block text-signal">Build your business.</span>
              </h1>
              <p className="mt-4 max-w-[470px] text-base leading-relaxed text-pretty text-slate-200 md:mt-7 md:text-lg">
                Manage memberships, fees and QR check-ins from one dashboard.
              </p>
              <div className="mt-6 flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:gap-3 md:mt-8 md:flex-wrap">
                <Link to="/login?demo=1" className={`${primary} gap-2.5`}>
                  Try the demo <Icon name="arrowRight" className="size-4 shrink-0" />
                </Link>
                <a href="#walkthrough" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-slate-100 transition hover:bg-white/10 hover:text-white md:min-h-12 md:border md:border-signal/60 md:bg-ink/25 md:px-5 md:text-base md:text-signal md:hover:bg-signal/10">
                  <Icon name="play" className="size-4 shrink-0 fill-current text-signal" /> Watch walkthrough
                </a>
              </div>
            </div>
            <div className="landing-hero-media overflow-hidden rounded-2xl border border-white/12 md:hidden" aria-hidden="true" />
            <div className="hidden min-w-0 self-end md:grid">
              <Preview />
            </div>
          </div>
        </section>

        <Walkthrough />

        <section id="features" className="bg-canvas text-ink">
          <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-22">
            <h2 className="font-display text-4xl leading-none font-bold uppercase sm:text-6xl">Your gym, in one place</h2>
            <div className="mt-6 grid gap-3.5 sm:mt-8 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon, title, text }) => (
                <article key={title} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3.5 rounded-2xl border border-gray-200 bg-white p-4 sm:block sm:p-6">
                  <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name={icon} className="size-5" /></span>
                  <div className="min-w-0 sm:mt-5">
                    <h3 className="text-base font-extrabold sm:text-lg">{title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted sm:text-base">{text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-22">
          <h2 className="font-display text-4xl leading-none font-bold uppercase sm:text-6xl">Pick a plan for your gym</h2>
          <p className="mt-3 text-slate-300">Setup is free. Pay yearly and get two months free.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {plans.map(({ name, price, text, featured, items }) => (
              <article key={name} className={`flex flex-col rounded-2xl border p-6 sm:p-8 ${featured ? 'border-signal/55 bg-[#222921]' : 'border-white/15 bg-white/5'}`}>
                <h3 className="text-xl font-extrabold">{name}</h3>
                <p className="mt-1 text-slate-300">{text}</p>
                <p className="mt-6 text-4xl font-extrabold tracking-tight">{price}<span className="text-base font-medium tracking-normal text-slate-300"> / month</span></p>
                <ul className="mt-5 flex flex-1 flex-col gap-3 text-sm text-slate-200">
                  {items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-signal" />{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section id="faq" className="bg-white text-ink">
          <div className="mx-auto grid max-w-7xl gap-6 px-5 py-12 sm:gap-8 sm:px-8 sm:py-16 md:grid-cols-[1fr_1.7fr] lg:px-10 lg:py-22">
            <h2 className="font-display text-4xl leading-none font-bold uppercase sm:text-6xl">Questions gym owners ask</h2>
            <div className="divide-y divide-gray-200 border-y border-gray-200">
              {faqs.map(([question, answer]) => (
                <details key={question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                    {question}
                    <Icon name="chevronDown" className="size-5 shrink-0 text-gray-500 transition group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 pr-6 leading-relaxed text-muted">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-8 text-sm text-slate-300 sm:px-8 lg:px-10">
        <Logo light />
        <p>Made for gyms across India</p>
        <p>© {new Date().getFullYear()} GymSaathi</p>
      </footer>
    </div>
  );
}
