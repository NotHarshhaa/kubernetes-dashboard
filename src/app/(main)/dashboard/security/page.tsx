import type { Metadata } from "next";

import { SecurityView } from "./_components/security-view";

export const metadata: Metadata = {
  title: "Security",
  description: "Configuration checks for workloads, network and RBAC, with a fix for each finding.",
};

export default function Page() {
  return <SecurityView />;
}
