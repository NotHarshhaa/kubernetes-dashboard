import type { Metadata } from "next";

import { MonitoringView } from "./_components/monitoring-view";

export const metadata: Metadata = {
  title: "Cluster Monitoring",
  description: "Node usage, pod capacity and workload health, sampled while the page is open.",
};

export default function Page() {
  return <MonitoringView />;
}
