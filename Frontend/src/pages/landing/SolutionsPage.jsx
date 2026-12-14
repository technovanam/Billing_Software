/**
 * Solutions page ("Voyage" design).
 */
import { MarketingLayout } from "./marketing";
import Voyage from "./solutions/Voyage";

export default function SolutionsPage() {
  return (
    <MarketingLayout footerCta={false}>
      <Voyage />
    </MarketingLayout>
  );
}
