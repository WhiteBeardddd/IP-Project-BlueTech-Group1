import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <span>© 2025 BlueTech</span>
        <span>Building what moves us forward.</span>
        {/* The header's recruiter link is hidden on small screens, so keep one here too. */}
        <span className="footer-links">
          <Link href="/login">Recruiter sign in</Link>
          <Link href="/about">About BlueTech <span aria-hidden="true">↗</span></Link>
        </span>
      </div>
    </footer>
  );
}
