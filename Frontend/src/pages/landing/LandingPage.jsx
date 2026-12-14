import { useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { MarketingLayout } from "./marketing";
import { ContactSalesSection, usePublicPlans, useContactSales } from "./sales";
import { FaqSection } from "./faq";
import { SplashController } from "./home/Splash";
import { Hero } from "./home/Hero";
import { MessyToSorted, InvoiceJourney } from "./home/Story";
import { ModulesBento } from "./home/Bento";
import { GstCalculator, Assistant } from "./home/Tools";
import { GetPaid, Numbers } from "./home/Payments";
import { WhoFor, IntegrationsHub } from "./home/Audience";
import { FinalCta } from "./home/Closing";

export default function LandingPage() {
  const navigate = useNavigate();
  const { user, authInitialized } = useContext(AuthContext);
  const { plans } = usePublicPlans();
  const { selectedPlan } = useContactSales();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  // If already signed in, redirect to respective dashboard
  useEffect(() => {
    if (authInitialized && user) {
      navigate("/dashboard", { replace: true });
    }
  }, [authInitialized, user, navigate]);

  return (
    <MarketingLayout footerCta={false} curtain>
      <SplashController onReady={onReady} />
      <Hero ready={ready} />
      <MessyToSorted />
      <InvoiceJourney />
      <ModulesBento />
      <GstCalculator />
      <Assistant />
      <GetPaid />
      <Numbers />
      <WhoFor />
      <IntegrationsHub />
      <FaqSection />
      <ContactSalesSection plans={plans} selectedPlan={selectedPlan} />
      <FinalCta />
    </MarketingLayout>
  );
}
