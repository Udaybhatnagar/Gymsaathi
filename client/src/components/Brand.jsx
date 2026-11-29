import { Link } from 'react-router-dom';

export function BrandMark({ className = '' }) {
  return <img src="/gymsaathi-logo.png" width="144" height="144" alt="" className={`shrink-0 object-contain ${className}`} />;
}

export function Logo({ light = false, to = '/' }) {
  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-2 rounded-lg max-[359px]:gap-1.5 sm:gap-2.5" aria-label={to === '/' ? 'GymSaathi home' : 'GymSaathi overview'}>
      <BrandMark className="size-12 sm:size-14" />
      <span className={`text-[20px] leading-none font-extrabold tracking-[-0.045em] whitespace-nowrap max-[359px]:text-lg sm:text-[22px] ${light ? 'text-white' : 'text-ink'}`}>
        Gym<span className={light ? 'text-signal' : 'text-brand-600'}>Saathi</span>
      </span>
    </Link>
  );
}
