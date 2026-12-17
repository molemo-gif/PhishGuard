import { Link } from "react-router-dom";
import BrandLogo from "../components/BrandLogo.jsx";
import { usePageTitle } from "../lib/usePageTitle.js";

export default function NotFoundPage() {
  usePageTitle("Page not found");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <Link to="/" className="no-underline"><BrandLogo /></Link>
      <p className="mt-10 text-[13px] font-semibold uppercase tracking-widest text-primary">Error 404</p>
      <h1 className="mt-2 text-[40px]">We can't find that page.</h1>
      <p className="mt-3 max-w-md text-[17px] text-muted">The link may be old or mistyped. Let's get you back on track.</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="btn btn-primary">Go to home</Link>
        <Link to="/app/dashboard" className="btn btn-outline">Open the app</Link>
      </div>
    </div>
  );
}
