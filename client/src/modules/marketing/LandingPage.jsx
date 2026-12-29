import { HeroSection } from "./components/HeroSection.jsx";
import { PlatformOverview } from "./components/PlatformOverview.jsx";
import { ProductShowcase } from "./components/ProductShowcase.jsx";
import { HowItWorks } from "./components/HowItWorks.jsx";
import { CapabilitiesSection } from "./components/CapabilitiesSection.jsx";
import { SecuritySection } from "./components/SecuritySection.jsx";
import { DemoSection } from "./components/DemoSection.jsx";

export function LandingPage() {
  return (
    <>
      <title>MarketPulse — B2B Sales &amp; Marketing Intelligence</title>
      <meta
        name="description"
        content="Unify customer relationships, website engagement, deterministic buying-intent scoring, lead lifecycle management and campaign attribution in one connected B2B intelligence platform."
      />
      <HeroSection />
      <PlatformOverview />
      <ProductShowcase />
      <HowItWorks />
      <CapabilitiesSection />
      <SecuritySection />
      <DemoSection />
    </>
  );
}

export default LandingPage;
