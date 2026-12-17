import { usePageTitle } from "../lib/usePageTitle.js";
import {
  AboutSection, AudienceSection, FAQ, FeaturesSection, FinalCta, Hero, HowSection,
  PricingSection, ProductDemo, SolutionsSection,
} from "./sections.jsx";

// The fixed header is 76px tall; dedicated pages start below it.
const Offset = ({ children }) => <div className="page-offset">{children}</div>;

export function HomePage() {
  usePageTitle("");
  return (
    <>
      <Hero />
      <AudienceSection />
      <FeaturesSection />
      <HowSection />
      <SolutionsSection />
      <ProductDemo />
      <PricingSection />
      <AboutSection />
      <FAQ />
      <FinalCta />
    </>
  );
}

export function FeaturesPage() {
  usePageTitle("Features");
  return (
    <>
      <Offset><FeaturesSection /></Offset>
      <AudienceSection />
      <FinalCta />
    </>
  );
}

export function HowItWorksPage() {
  usePageTitle("How it works");
  return (
    <>
      <Offset><HowSection /></Offset>
      <ProductDemo />
      <FinalCta />
    </>
  );
}

export function PricingPage() {
  usePageTitle("Pricing");
  return (
    <>
      <Offset><PricingSection /></Offset>
      <FAQ />
      <FinalCta />
    </>
  );
}

export function AboutPage() {
  usePageTitle("About");
  return (
    <>
      <Offset><AboutSection /></Offset>
      <SolutionsSection />
      <FinalCta />
    </>
  );
}
