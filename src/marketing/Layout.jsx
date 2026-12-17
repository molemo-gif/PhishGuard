import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { useSystemStatus } from "./useSystemStatus.js";
import Icon from "./Icon.jsx";

/** Internal paths use the router (no page reload); mailto:/external links stay normal anchors. */
export function A({ href, children, ...props }) {
  if (typeof href === "string" && href.startsWith("/")) return <Link to={href} {...props}>{children}</Link>;
  return <a href={href} {...props}>{children}</a>;
}

export function Logo({ light = false }) {
  return <A href="/" className={`logo ${light ? "logo-light" : ""}`} aria-label="PhishGuard home">
      <span className="logo-mark"><Icon name="shield" size={23} /></span>
      <span>Phish<span>Guard</span></span>
    </A>;
}

export const ButtonLink = ({ href, children, secondary = false, light = false }) => <A href={href} className={`button ${secondary ? "button-secondary" : ""} ${light ? "button-light" : ""}`}>{children}<Icon name="arrow" size={17} /></A>;

export function Header() {
  const [open, setOpen] = useState(false);
  const { session } = useAuth();
  const links = [["Home", "/"], ["Features", "/features"], ["How It Works", "/how-it-works"], ["Solutions", "/#solutions"], ["Pricing", "/pricing"], ["About Us", "/about"], ["Contact", "/contact"]];
  return <header className="site-header">
      <div className="nav-wrap">
        <Logo />
        <nav className={open ? "nav-links open" : "nav-links"} aria-label="Main navigation">
          {links.map(([label, href]) => <A key={href} href={href} onClick={() => setOpen(false)}>{label}</A>)}
          <div className="mobile-actions">{session ? <A className="button" href="/app/dashboard">Open app</A> : <><A href="/login">Log in</A><A className="button" href="/signup">Get Started</A></>}</div>
        </nav>
        <div className="nav-actions">{session ? <A className="button nav-cta" href="/app/dashboard">Open app</A> : <><A href="/login">Log in</A><A className="button nav-cta" href="/signup">Get Started</A></>}</div>
        <button className="menu-button" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
          <Icon name={open ? "x" : "menu"} />
        </button>
      </div>
    </header>;
}

function SystemStatus() {
  const status = useSystemStatus();
  if (!status) return null;
  return <span><i className={status.ok ? "" : "status-warn"} /> {status.label}</span>;
}

export function Footer() {
  return (
    <footer><div className="container"><div className="footer-main"><div className="footer-brand"><Logo light /><p>Smarter phishing protection for individuals, schools and growing organisations.</p></div>
      <div className="footer-links"><div><strong>Product</strong><A href="/features">Features</A><A href="/how-it-works">How It Works</A><A href="/pricing">Pricing</A><A href="/#solutions">Business Protection</A></div><div><strong>Company</strong><A href="/about">About Us</A><A href="/contact">Contact</A><A href="/privacy">Privacy Policy</A><A href="/terms">Terms of Service</A></div><div><strong>Get started</strong><A href="/login">Log in</A><A href="/signup">Create a free account</A><A href="/pricing#faq">FAQs</A></div></div></div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} PhishGuard. All rights reserved.</span><SystemStatus /><span>Designed for a safer digital South Africa.</span></div>
    </div></footer>
  );
}

/** Scrolls to #hash targets (e.g. /#solutions) and to the top on every other navigation. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function MarketingLayout() {
  return (
    <div className="mk">
      <ScrollManager />
      <Header />
      <main><Outlet /></main>
      <Footer />
    </div>
  );
}
