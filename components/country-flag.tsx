/* oxlint-disable next/no-img-element -- Local SVG flags preserve their vector detail without image transforms. */
import { countryFlagSource } from '@/lib/country-flag';
import './country-flag.css';

export default function CountryFlag({ code }: { code?: string }) {
  const src = countryFlagSource(code);
  return src ? (
    <img
      className="country-flag-image"
      src={src}
      alt=""
      aria-hidden="true"
      width={32}
      height={24}
      decoding="async"
    />
  ) : null;
}
