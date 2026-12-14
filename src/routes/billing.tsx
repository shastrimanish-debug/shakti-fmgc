import { createFileRoute } from "@tanstack/react-router";
import { BillingScreen } from "@/components/billing-screen";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/billing")({
  component: () => (
    <Shell>
      <BillingScreen kind="sale" />
    </Shell>
  ),
});
