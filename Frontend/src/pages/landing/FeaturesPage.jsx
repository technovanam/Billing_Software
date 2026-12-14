/**
 * Features page ("Universe" design). Content lives in ./features/data.jsx.
 */
import { MarketingLayout } from "./marketing";
import Universe from "./features/Universe";

export default function FeaturesPage() {
  return (
    <MarketingLayout footerCta={false}>
      <Universe />
    </MarketingLayout>
  );
}
