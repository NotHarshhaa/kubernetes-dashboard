import type { SVGProps } from "react";

/** The dashboard's mark: a helm wheel on a lime tile. Same drawing as public/logo.svg. */
export function AppLogo(props: SVGProps<SVGSVGElement>) {
  // Plain colors, because the app icons are drawn by next/og, which has no theme tokens: lime-300 and neutral-900.
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width={24} height={24} aria-hidden="true" {...props}>
      <rect width="32" height="32" rx="10" fill="#bef264" />
      <circle cx="16" cy="16" r="6.6" fill="none" stroke="#171717" strokeWidth="2.6" />
      <path
        d="M16 9.4L16 5M21.72 12.7L25.53 10.5M21.72 19.3L25.53 21.5M16 22.6L16 27M10.28 19.3L6.47 21.5M10.28 12.7L6.47 10.5"
        fill="none"
        stroke="#171717"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.6" fill="#171717" />
    </svg>
  );
}
