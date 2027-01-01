// Demo Gateway API resources and autoscalers. They reference workloads that exist in the demo store.

import type { GatewayItem, HorizontalPodAutoscalerItem, HTTPRouteItem } from "./api-client";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();

export const DEMO_GATEWAYS = (): GatewayItem[] => [
  {
    name: "prod-edge-gateway",
    namespace: "production",
    gatewayClassName: "cilium",
    listeners: [
      { name: "http", port: 80, protocol: "HTTP", routesCount: 2 },
      { name: "https", port: 443, protocol: "HTTPS", routesCount: 2 },
    ],
    addresses: ["198.51.100.24"],
    status: "Programmed",
    creationTimestamp: hoursAgo(24 * 14),
  },
  {
    name: "staging-gateway",
    namespace: "staging",
    gatewayClassName: "cilium",
    listeners: [{ name: "http", port: 8080, protocol: "HTTP", routesCount: 1 }],
    addresses: [],
    status: "Accepted",
    creationTimestamp: hoursAgo(24 * 3),
  },
];

export const DEMO_ROUTES = (): HTTPRouteItem[] => [
  {
    name: "frontend-route",
    namespace: "production",
    hostnames: ["app.example.com"],
    parentGateways: ["prod-edge-gateway"],
    rules: [
      {
        matches: [{ path: { type: "PathPrefix", value: "/" } }],
        backendRefs: [{ name: "frontend-web-service", port: 80, weight: 100 }],
      },
    ],
    status: "Accepted",
    creationTimestamp: hoursAgo(24 * 10),
  },
  {
    name: "api-route",
    namespace: "production",
    hostnames: ["api.example.com"],
    parentGateways: ["prod-edge-gateway"],
    rules: [
      {
        matches: [{ path: { type: "PathPrefix", value: "/users" } }],
        backendRefs: [{ name: "user-service", port: 8080, weight: 100 }],
      },
      {
        matches: [{ path: { type: "PathPrefix", value: "/payments" } }],
        backendRefs: [
          { name: "payment-processor", port: 8000, weight: 90 },
          { name: "payment-service", port: 8000, weight: 10 },
        ],
      },
    ],
    status: "Accepted",
    creationTimestamp: hoursAgo(24 * 12),
  },
  {
    name: "staging-route",
    namespace: "staging",
    hostnames: ["staging.example.com"],
    parentGateways: ["staging-gateway"],
    rules: [
      {
        matches: [{ path: { type: "PathPrefix", value: "/" } }],
        backendRefs: [{ name: "staging-backend", port: 8080, weight: 100 }],
      },
    ],
    status: "Pending",
    creationTimestamp: hoursAgo(24 * 2),
  },
];

type DemoHpa = Omit<HorizontalPodAutoscalerItem, "currentReplicas" | "desiredReplicas" | "status" | "conditions">;

/** Replica counts, status and conditions are derived from the target when the autoscalers are read. */
export const DEMO_HPAS = (): DemoHpa[] => [
  {
    name: "api-gateway-hpa",
    namespace: "production",
    targetKind: "Deployment",
    targetName: "api-gateway",
    minReplicas: 2,
    maxReplicas: 12,
    metrics: [
      { type: "Resource: CPU", currentUtilization: 58, targetUtilization: 75 },
      { type: "Resource: Memory", currentUtilization: 62, targetUtilization: 80 },
    ],
    lastScaleTime: hoursAgo(2),
    creationTimestamp: hoursAgo(24 * 14),
  },
  {
    name: "user-service-hpa",
    namespace: "production",
    targetKind: "Deployment",
    targetName: "user-service",
    minReplicas: 3,
    maxReplicas: 10,
    metrics: [
      { type: "Resource: CPU", currentUtilization: 41, targetUtilization: 70 },
      { type: "Pods: http_requests_per_second", currentValue: "84", targetValue: "150" },
    ],
    lastScaleTime: hoursAgo(26),
    creationTimestamp: hoursAgo(24 * 12),
  },
  {
    name: "frontend-web-hpa",
    namespace: "production",
    targetKind: "Deployment",
    targetName: "frontend-web",
    minReplicas: 2,
    maxReplicas: 4,
    metrics: [{ type: "Resource: CPU", currentUtilization: 88, targetUtilization: 80 }],
    lastScaleTime: hoursAgo(0.5),
    creationTimestamp: hoursAgo(24 * 20),
  },
];
