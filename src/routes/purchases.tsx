import { createFileRoute } from "@tanstack/react-router";
import { BillingScreen } from "@/components/billing-screen";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/purchases")({
  component: () => (
    <Shell>
      <BillingScreen kind="purchase" />
    </Shell>
  ),
});
