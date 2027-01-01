import {
  Activity,
  Anchor,
  Boxes,
  BrainCircuit,
  ChartNoAxesColumn,
  CircleDollarSign,
  Container,
  FolderKey,
  GitFork,
  GitPullRequest,
  HardDrive,
  HardDriveDownload,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  Network,
  Package,
  Rocket,
  Scale,
  Server,
  Settings,
  ShieldCheck,
  SquareTerminal,
  Waypoints,
} from "lucide-react";

export type NavBadge = "new" | "updated" | "soon";

export interface NavItem {
  id: string;
  title: string;
  url: string;
  icon: LucideIcon;
  badge?: NavBadge;
}

/** A tab of the navigation bar. A group with a single screen links straight to it. */
export interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
  /** Left out of the navigation bar: reached through the account menu and the search. */
  secondary?: boolean;
}

export const sidebarItems: NavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    items: [{ id: "overview", title: "Overview", url: "/dashboard/overview", icon: LayoutDashboard }],
  },
  {
    id: "workloads",
    label: "Workloads",
    icon: Boxes,
    items: [
      { id: "workloads", title: "All Workloads", url: "/dashboard/workloads", icon: Boxes },
      { id: "pods", title: "Pods", url: "/dashboard/pods", icon: Container },
      { id: "deployments", title: "Deployments", url: "/dashboard/deployments", icon: Rocket },
      { id: "autoscaling", title: "Autoscaling (HPA)", url: "/dashboard/autoscaling", icon: Scale },
      {
        id: "ai-workloads",
        title: "AI & GPU Workloads",
        url: "/dashboard/ai-workloads",
        icon: BrainCircuit,
        badge: "new",
      },
      { id: "terminal", title: "Web Terminal", url: "/dashboard/terminal", icon: SquareTerminal },
    ],
  },
  {
    id: "cluster",
    label: "Cluster",
    icon: Server,
    items: [
      { id: "nodes", title: "Nodes", url: "/dashboard/nodes", icon: Server },
      { id: "namespaces", title: "Namespaces", url: "/dashboard/namespaces", icon: Layers },
      { id: "services", title: "Services & Ingress", url: "/dashboard/services", icon: Network },
      { id: "gateways", title: "Gateway API", url: "/dashboard/gateways", icon: GitFork },
      { id: "config", title: "Config & Secrets", url: "/dashboard/config", icon: FolderKey },
      { id: "storage", title: "Storage & PVs", url: "/dashboard/storage", icon: HardDrive },
      { id: "crds", title: "Custom Resources", url: "/dashboard/crds", icon: Package },
    ],
  },
  {
    id: "delivery",
    label: "Delivery",
    icon: GitPullRequest,
    items: [
      { id: "helm", title: "Helm Hub", url: "/dashboard/helm", icon: Anchor },
      { id: "gitops", title: "GitOps Hub", url: "/dashboard/gitops", icon: GitPullRequest, badge: "new" },
      { id: "registry", title: "Image Registry", url: "/dashboard/registry", icon: HardDriveDownload, badge: "new" },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    icon: ChartNoAxesColumn,
    items: [
      { id: "monitoring", title: "Monitoring", url: "/dashboard/monitoring", icon: Activity },
      { id: "topology", title: "Topology Map", url: "/dashboard/topology", icon: Waypoints },
      { id: "security", title: "Security", url: "/dashboard/security", icon: ShieldCheck },
      { id: "finops", title: "FinOps & Cost", url: "/dashboard/finops", icon: CircleDollarSign, badge: "new" },
    ],
  },
  {
    id: "system",
    label: "System",
    icon: Settings,
    secondary: true,
    items: [{ id: "settings", title: "Settings", url: "/dashboard/settings", icon: Settings }],
  },
];
