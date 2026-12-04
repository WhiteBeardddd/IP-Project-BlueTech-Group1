import Link from "next/link";
import { Logo } from "./logo";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Logo />
        <nav className="footer-links" aria-label="Footer">
          <Link href="/jobs">Open roles</Link>
          <Link href="/about">About BlueTech</Link>
          <Link href="/register">Create an account</Link>
        </nav>
        <small className="footer-note">Jobs and application updates come straight from the BlueTech HR system.</small>
      </div>
    </footer>
  );
}
