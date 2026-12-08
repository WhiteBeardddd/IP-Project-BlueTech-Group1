import Link from "next/link";
import { Logo } from "./logo";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand"><Logo /><p>Find your place. Make your next move.</p></div>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/jobs">Open roles</Link>
          <Link href="/about">About BlueTech</Link>
          <Link href="/register">Create an account</Link>
          <Link href="/#how-to-apply">How to apply</Link>
        </nav>
        <small className="footer-note">BlueTech Careers. Opportunities, applications and your next chapter, all in one place.</small>
      </div>
    </footer>
  );
}
