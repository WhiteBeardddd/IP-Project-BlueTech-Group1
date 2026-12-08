import Link from "next/link";

/** Wordmark with a plain geometric monogram. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link className="logo" href={href} aria-label="BlueTech Careers home">
      <span className="logo-mark" aria-hidden="true">B</span>
      <span className="logo-word">BlueTech <span>Careers</span></span>
    </Link>
  );
}
