# Kubernetes Dashboard

![GitHub stars](https://img.shields.io/github/stars/NotHarshhaa/kubernetes-dashboard?style=social)
![GitHub forks](https://img.shields.io/github/forks/NotHarshhaa/kubernetes-dashboard?style=social)
![Docker Pulls](https://img.shields.io/docker/pulls/harshhaareddy/kubernetes-dashboard)
![License](https://img.shields.io/badge/license-MIT-blue)

> **A Kubernetes dashboard for platform engineers, SREs and DevOps teams.**
>
> Built with Next.js 16, shadcn/ui and Tailwind CSS v4. It brings workloads, **AI Diagnostics**, **FinOps**, **GitOps (Argo CD and Flux)**, monitoring, GPU workloads, the Gateway API and a web terminal into one place, for every cluster in your kubeconfig.

---

## 🌟 Key Features

- **🤖 AI Diagnostics**: Finds the likely cause of a failing pod (`CrashLoopBackOff`, `OOMKilled`, `ImagePullBackOff`, exit codes 126, 127 and 137) from its status, events and logs, and gives `kubectl` commands you can copy. Works with **OpenAI**, **Google Gemini**, **Anthropic Claude** and **local LLMs (Ollama / vLLM)**. Without an API key it uses built-in rules.
- **💰 FinOps & Cost Optimizer**: Estimates monthly cost from list prices for **AWS (EKS)**, **Google Cloud (GKE)**, **Azure (AKS)** or bare metal, splits it by namespace, and recommends smaller requests and unused volumes to remove. Exports to JSON.
- **🔄 GitOps Hub**: Sync status, health and history for **Argo CD** (`Application`, `ApplicationSet`) and **Flux v2** (`Kustomization`, `GitRepository`, `HelmRelease`), with manual sync, suspend and resume. Shows drift from Git for Argo CD applications.
- **📦 Container Registry & Docker Hub Explorer**: Search Docker Hub, connect an account to see your private repositories, look at tags with their sizes and architectures, and deploy an image as a Deployment or a single Pod, with an image pull secret when it needs one.
- **Modern UI Shell**: Top navigation with pill menus, rounded cards, and lime for whatever needs attention. Light, dark and system modes, page layout controls, and a search for screens on `Ctrl J` / `⌘ J`. Works on phones and tablets.
- **Multi-Cluster Context Switcher**: Seamlessly switch between KubeConfig contexts (minikube, EKS, GKE, AKS, Talos, local) from the header.
- **📊 Real-Time Monitoring & Telemetry**: Dedicated live monitoring screen (`/dashboard/monitoring`) tracking cluster saturation, node resource pressure, workload distribution, and active warning alerts.
- **AI Workloads & GPU Observability**: GPU models, memory and allocation per node, and the AI serving runtimes in the cluster (**vLLM**, **Ollama**, **KubeRay**, **HuggingFace TGI**).
- **Workload Autoscaling (HPA)**: Dedicated autoscaling view with replica ranges, utilization vs. thresholds, and scaling conditions.
- **Web Terminal**: Runs commands in a container through the Kubernetes `exec` API, with history and shortcuts, in an `@xterm/xterm` terminal. Each command runs in its own shell, so `cd` and variables do not carry over, and interactive programs such as `vim` are not supported.
- **Dynamic CRD Explorer**: Auto-discover, search, and inspect Custom Resource Definitions (Cert-Manager, Istio, Prometheus, Karpenter, Kyverno) with live YAML viewing.
- **Gateway API Dashboard**: First-class support for `gateway.networking.k8s.io` (`Gateway`, `HTTPRoute`) with listener protocols, ports, and backends.
- **Live Pod Log Streaming**: Real-time log inspection with container selectors, auto-refresh follow mode, filtering, one-click AI log diagnosis, and clipboard/download export.
- **Interactive Topology Map**: End-to-end visual dependency graph tracing traffic from Ingress → Service → Deployment → Pod → Node.
- **Comprehensive Workload Management**: Pods, Deployments, StatefulSets, DaemonSets, Jobs, and CronJobs with instant scale, restart, trigger, and delete actions.
- **Storage, Config & Secrets**: PersistentVolumes, claims, storage classes, ConfigMaps, and Secrets with YAML inspection.
- **Security Checks**: Checks workloads, network, RBAC and configuration for common risks, with a score per category and a way to fix each finding. It does not scan images for CVEs and is not a CIS benchmark audit.
- **Helm Hub**: Releases in the cluster, popular charts, install, rollback and uninstall. Install, rollback and uninstall need the `helm` command on the machine that runs the dashboard.
- **Demo mode**: Sample data for every screen, used when `NEXT_PUBLIC_DEMO_MODE=true` or when there is no kubeconfig. If a configured cluster cannot be reached, the dashboard shows an error instead of sample data.

---

## 🤖 AI Diagnostics

Open a failing pod and choose **Diagnose with AI** to get the likely cause, the impact and the next steps.

```
+-----------------------------------------------------------------------------------+
|  Pod Diagnosis                                                                    |
|  Target Pod: payment-service-5c4d6f789-qx7k2 • production • [CRITICAL]            |
+-----------------------------------------------------------------------------------+
|  Provider: Google Gemini (gemini-3.8-flash)                                       |
|                                                                                   |
|  Summary:                                                                         |
|  Container 'payment-gateway' was terminated by Linux OOM Killer (Exit Code 137). |
|                                                                                   |
|  Root Cause Analysis:                                                             |
|  The container exceeded its configured memory limit (resources.limits.memory).    |
|  The Linux kernel terminated process PID 14 to protect host stability.            |
|                                                                                   |
|  Recommended Action Plan:                                                         |
|  > Inspect Pod memory limits and increase resources.limits.memory in Deployment   |
|  > Profile heap allocations (Node.js --max-old-space-size or JVM -XX:MaxRAM)     |
|                                                                                   |
|  Remediation CLI Commands:                                                        |
|  $ kubectl set resources deployment -n production --limits=memory=1Gi [Copy]      |
|  $ kubectl describe pod payment-service-5c4d6f789-qx7k2 -n production [Terminal] |
+-----------------------------------------------------------------------------------+
```

### Supported Providers & Models

| Provider | Suggested Models | Authentication | Endpoint |
|---|---|---|---|
| **OpenAI** | `gpt-6-luna` | Bearer API Key | `https://api.openai.com/v1` |
| **Google Gemini** | `gemini-3.8-flash` | Gemini API Key | Google AI Studio REST API |
| **Anthropic Claude** | `claude-opus-5-6`, `claude-sonnet-5-6`, `claude-haiku-5-5` | `x-api-key` | `https://api.anthropic.com/v1` |
| **Local / Custom LLM** | `llama3`, `mistral`, `deepseek-r1`, `qwen2.5`, any custom | Optional API Key | `http://localhost:11434/v1` (Ollama/vLLM) |

### Setting Up Your API Key in Dashboard Settings

1. Navigate to **Dashboard Settings** (`/dashboard/settings`).
2. Find the **AI Diagnostics** section.
3. Toggle the switch to **Enabled**.
4. Select your preferred **AI Provider** and **Model**.
5. Enter your **API Key**. It stays in the browser's `sessionStorage` until you close the tab, and goes to the provider through the dashboard server.
6. If using **Ollama** or **vLLM**, select **Custom / Local** and configure your local endpoint (e.g. `http://localhost:11434/v1`).
7. Click **Test Connection** to immediately verify API connectivity.
8. Click **Save**.

> [!TIP]
> **No API key?** The dashboard then uses built-in rules for `OOMKilled` (137), `ImagePullBackOff`, missing or non-executable commands (`127`/`126`), permission errors and network timeouts.

---

## 💰 FinOps & Cost Optimizer

`/dashboard/finops` estimates what the cluster costs, who uses it, and what could be smaller. The figures come from list prices and resource requests, so your real bill depends on instance types and discounts.

```
+-------------------------------------------------------------------------------------------+
|  FinOps & Cost Optimizer                                                                  |
|  Prices: AWS (EKS / gp3)                                                                  |
+-------------------------------------------------------------------------------------------+
|  Monthly cost          Potential savings     Unclaimed capacity    Capacity in use        |
|  $8,079 a month        $320 a month          $2,560 a month        68%, Grade C           |
+-------------------------------------------------------------------------------------------+
```

### Core FinOps Capabilities

- **Pricing profiles**: AWS EKS, Google Cloud GKE, Azure AKS or bare metal.
- **Right-sizing**: Compares requests with current usage and suggests smaller ones. Apply them with one click or copy the `kubectl set resources` command. Needs metrics-server, and looks at usage at that moment, so check peak usage first.
- **Unused storage**: Finds volumes and claims that no pod uses.
- **Node consolidation**: Points out nodes with little on them and shows the command to drain them. You decide and run it yourself.
- **Cost per namespace**: CPU, memory, storage and GPU cost, with how much of the requests is used.
- **Forecast**: Current cost compared with the cost after the recommendations.
- **Export**: The whole report as JSON.

---

## 🔄 GitOps Hub

`/dashboard/gitops` shows what **Argo CD** and **Flux v2** manage in the cluster. The tools must already be installed there.

```
+-------------------------------------------------------------------------------------------+
|  GitOps                                                                                   |
|  [All Engines] [Argo CD] [Flux]                                                           |
+-------------------------------------------------------------------------------------------+
|  Applications          Synced                Healthy               Drift                  |
|  6                     5 of 6                5 of 6                1 resource             |
+-------------------------------------------------------------------------------------------+
```

### Core GitOps Capabilities

- **Both engines**: **Argo CD** (`Application`, `ApplicationSet`) and **Flux v2** (`Kustomization`, `GitRepository`, `HelmRelease`).
- **Drift**: Lists the resources Argo CD reports as different from Git. Flux does not report this, so Flux resources have no drift view.
- **Drift details**: The value in Git next to the value in the cluster, where Argo CD provides both.
- **Sync**: Starts a sync in Argo CD or a reconciliation in Flux.
- **Suspend and resume**: Turns automated sync off and on. If the resource itself is managed from Git, Git can turn it on again.
- **History**: The syncs recorded on the resources. Argo CD keeps a limited number, and Flux keeps the last revision.

---

## 📦 Container Registry & Docker Hub Explorer

`/dashboard/registry` finds images on Docker Hub and runs them in your cluster.

```
+-------------------------------------------------------------------------------------------+
|  Image Registry                        [Connect account] [Refresh] [Deploy by name]       |
+-------------------------------------------------------------------------------------------+
|  Search for an image or a publisher, such as redis or bitnami        [All sources v]      |
|  [All] [Databases] [Web Servers] [Languages & Runtimes] [Monitoring & Tools] [Base OS]    |
+-------------------------------------------------------------------------------------------+
|  +------------------------+  +------------------------+  +------------------------+        |
|  | nginx                  |  | redis                  |  | postgres               |        |
|  | [Official] Docker Inc  |  | [Official] Docker Inc  |  | [Official] PostgreSQL  |        |
|  | High-performance HTTP  |  | In-memory key-value    |  | Object-relational DB   |        |
|  | ⬇ 13.5B+  ⭐ 21.4K     |  | ⬇ 11.6B+  ⭐ 13.6K     |  | ⬇ 5.4B+   ⭐ 15.4K     |        |
|  | [🚀 Deploy to Cluster] |  | [🚀 Deploy to Cluster] |  | [🚀 Deploy to Cluster] |        |
|  +------------------------+  +------------------------+  +------------------------+        |
+-------------------------------------------------------------------------------------------+
```

### Core Registry Capabilities

- **Docker Hub account**: Connect with your username and a Personal Access Token, in Settings or on the Registry screen.
- **Search**: Public images on Docker Hub, with categories for popular ones. With an account, also the private repositories in your own namespace.
- **Tags**: Compressed size and architectures (`amd64`, `arm64` and others). Signature tags are left out.
- **Deploy**: As a Deployment with replicas or as a single Pod, with a port and environment variables.
- **Image pull secrets**: With a connected account, the dashboard creates the secret in the namespace. Without one, name a secret that already exists.
- **Commands**: The matching `kubectl` and `docker pull` commands, ready to copy.

---

## 🐳 Docker Hub Quick Start

[![Docker Hub](https://img.shields.io/badge/Docker%20Hub-harshhaareddy%2Fkubernetes--dashboard-blue?style=for-the-badge&logo=docker)](https://hub.docker.com/r/harshhaareddy/kubernetes-dashboard)

```bash
# Pull and run the dashboard container
docker run -p 127.0.0.1:3000:3000 -v ~/.kube/config:/home/nextjs/.kube/config:ro harshhaareddy/kubernetes-dashboard:latest

# Access at http://localhost:3000
```

---

## 🚀 Deployment Options

### Option 1: Docker Compose
```bash
docker-compose up -d
```

### Option 2: Kubernetes Manifests
```bash
# Deploy to your Kubernetes cluster
kubectl apply -f k8s/

# Access via NodePort: http://<node-ip>:30007
```

Read the [security notes](#-security-notes) first: anyone who can reach that port can control the cluster.

---

## 🛠️ Local Development

```bash
# Install dependencies (npm)
npm install

# Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you are redirected to the Cluster Overview at `/dashboard/overview`.

With `NEXT_PUBLIC_DEMO_MODE=true` in `.env.local` the dashboard runs against the built-in demo engine (sample cluster data, simulated exec, FinOps, GitOps and built-in diagnosis rules), so you can explore every screen without a real cluster.

### Available Commands

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create an optimized Next.js 16 production build |
| `npm run start` | Serve the production build |
| `npm run type-check` | TypeScript strict project check (`tsc --noEmit`) |
| `npm run lint` | Biome linter check |
| `npm run check` | Biome lint + format validation |
| `npm run check:fix` | Auto-fix Biome lint/format issues |
| `npm run docker:build` | Build default hardened Alpine container image |
| `npm run docker:build:distroless` | Build zero-shell Google Distroless container image |
| `npm run docker:build:chainguard` | Build Chainguard Wolfi container image |
| `npm run docker:build:debian` | Build glibc-compatible Debian Bookworm Slim image |
| `npm run docker:run` | Run the Docker container locally |
| `npm run k8s:deploy` / `k8s:delete` | Apply / remove in-cluster manifests |

---

## 🧱 Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack, React Compiler), React 19
- **UI & Design**: shadcn/ui (radix-nova style), Tailwind CSS v4, Lucide React icons, Recharts visualizations
- **Diagnostics, FinOps & GitOps**: Own API routes on top of the Kubernetes API, no extra services
- **Kubernetes**: `@kubernetes/client-node` with automatic kubeconfig discovery. Each request names its context in a header, with a cookie as the fallback
- **Terminal**: `@xterm/xterm` + `@xterm/addon-fit`
- **Containers**: Non-root images based on Alpine, Distroless, Chainguard and Debian
- **Toasts**: sonner
- **Tooling**: Biome (lint + format), Husky + lint-staged, GitHub Actions CI

---

## 📂 Project Structure

```
src/
├── app/
│   ├── api/                  # 34 API routes (pods, nodes, exec, helm, finops, gitops, ai/diagnose, ...)
│   │   ├── ai/diagnose/      # AI Diagnostics endpoint
│   │   ├── finops/           # FinOps cost attribution & optimization actions endpoint
│   │   └── gitops/           # GitOps endpoint for Argo CD and Flux
│   ├── (main)/dashboard/     # Dashboard screens (overview, pods, nodes, terminal, monitoring, finops, gitops, ...)
│   │   ├── finops/           # FinOps & Cost Optimizer screen and attribution tabs
│   │   ├── gitops/           # GitOps screen for Argo CD and Flux
│   │   ├── monitoring/       # Real-time telemetry and cluster saturation metrics
│   │   ├── pods/             # Pod fleet view with "Diagnose with AI" action
│   │   ├── settings/         # Dashboard, AI provider and Docker Hub settings
│   │   └── _components/      # Shared shell: header with the top navigation, dialogs, page header, stat cards
│   ├── layout.tsx            # Root layout with theme + preferences boot
│   └── page.tsx              # Redirects to /dashboard/overview
├── components/ui/            # shadcn/ui primitives (do not edit directly)
├── lib/                      # gitops, finops, ai-diagnostics, k8s-client, k8s-store (demo engine), api-client
├── navigation/sidebar/       # Entries of the top navigation
└── config/app-config.ts      # App name, repository, metadata
```

---

## 🛡️ Container Security & Image Profiles

There are **four container profiles** to choose from. They follow common hardening practice (non-root, few tools, small images). They are not certified against any compliance standard, and using one does not make a deployment compliant.

### Profile Comparison Matrix

| Profile | Dockerfile | Base Image | Size | Shell (`/bin/sh`) | Package Manager | Security Controls & Best For |
|---|---|---|---|---|---|---|
| **Hardened Alpine** *(Default)* | `Dockerfile` | `node:22-alpine3.23` | ~88 MB | Yes | **Removed** | **Production Balanced.** OS packages upgraded, package manager (`/sbin/apk`) and build tools (`npm`, `npx`, `corepack`) completely stripped, non-root user (`nextjs:1001`), `dumb-init` signal handling. |
| **Google Distroless** | `Dockerfile.distroless` | `gcr.io/distroless/nodejs22-debian12` | ~76 MB | **None** | **None** | **Fewest tools.** No shell, package manager, `curl` or `wget`, which leaves an attacker less to work with. Runs as `nonroot:65532`. |
| **Chainguard Wolfi** | `Dockerfile.chainguard` | `cgr.dev/chainguard/node:latest` | ~90 MB | Minimal | **None** | **Frequently patched base.** Chainguard rebuilds the base image often, with signatures and an SBOM for it. Runs as `node:1000`. |
| **Debian Bookworm Slim** | `Dockerfile.debian` | `node:22-bookworm-slim` | ~104 MB | Yes | `apt` (cleaned) | **Enterprise APM & Glibc.** High compatibility for native C++ addons and enterprise monitoring/tracing sidecars (Datadog, Dynatrace, New Relic). Hardened with non-root user (`nextjs:1001`). |

---

### Security Controls Implemented Across All Profiles

1. **Non-Root Execution (Least Privilege)**:
   - Containers never run as `root` (UID 0).
   - Profiles enforce dedicated unprivileged system users: `nextjs` (UID 1001), `nonroot` (UID 65532), or `node` (UID 1000).
2. **Build Tool & Package Manager Stripping**:
   - `npm`, `npx`, `corepack`, and their 40+ bundled CLI dependencies are completely removed from production runtime images, eliminating attack surfaces.
   - The Alpine image also removes `apk`. The Debian image keeps `apt`, with its caches cleared.
3. **PID 1 Signal Handling & Zombie Reaping**:
   - The Alpine and Debian images use `dumb-init` to properly trap and forward POSIX signals (`SIGTERM`, `SIGINT`) for graceful pod shutdown during Kubernetes rolling deployments.
4. **Shell-Independent Native Healthchecks**:
   - The Alpine and Debian images have a health check that runs through Node.js native `fetch()` without invoking an interactive shell or external binary dependencies.
5. **Next.js Standalone Multi-Stage Bundling**:
   - Only production server artifacts and tree-shaken dependencies from `.next/standalone` are copied into the image, keeping the footprint under 100 MB.

---

### Building & Running Profiles

```bash
# Option 1: Hardened Alpine (Default)
npm run docker:build
docker run -p 3000:3000 -v ~/.kube/config:/home/nextjs/.kube/config:ro kubernetes-dashboard:latest

# Option 2: Google Distroless (Zero Shell)
npm run docker:build:distroless
docker run -p 3000:3000 -v ~/.kube/config:/home/nonroot/.kube/config:ro kubernetes-dashboard:distroless

# Option 3: Chainguard Wolfi
npm run docker:build:chainguard
docker run -p 3000:3000 -v ~/.kube/config:/home/node/.kube/config:ro kubernetes-dashboard:chainguard

# Option 4: Debian Bookworm Slim (APM Compatible)
npm run docker:build:debian
docker run -p 3000:3000 -v ~/.kube/config:/home/nextjs/.kube/config:ro kubernetes-dashboard:debian
```

---

### Hardened Kubernetes SecurityContext (PSS Restricted)

For Kubernetes deployments enforcing the **Restricted Pod Security Standard**, apply the following `securityContext` in [`k8s/deployment.yaml`](./k8s/deployment.yaml):

```yaml
spec:
  securityContext:
    runAsNonRoot: true
    runAsUser: 1001
    runAsGroup: 1001
    fsGroup: 1001
    seccompProfile:
      type: RuntimeDefault
  containers:
    - name: kubernetes-dashboard
      securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities:
          drop:
            - ALL
```

---

## 🔐 Security Notes

> [!WARNING]
> **The API has no authentication.** The sign-in page only runs in the browser, and its demo account is published in this repository. The API routes behind it, including secrets, `exec` and delete, answer anyone who can reach the port, with the permissions of your kubeconfig or ServiceAccount. Keep the dashboard on `localhost`, or put it behind a proxy that authenticates users. `k8s/deployment.yaml` also opens NodePort `30007` on every node: remove that Service unless the nodes are on a trusted network.

- It reads your **kubeconfig** (`loadFromDefault`) and does not copy or store it.
- The AI provider's API key stays in the browser's session storage until you close the tab. The dashboard server passes it to the provider with each diagnosis, together with the pod's details, events and logs, and does not store it.
- In-cluster deployments use the ServiceAccount with the rules in `k8s/rbac.yaml`. These allow changing and deleting workloads, reading secrets and running commands in containers. The file explains how to make them read-only.
- Demo mode never touches a real cluster.
- For our full vulnerability disclosure policy, container hardening controls, and deployment guidelines, see [SECURITY.md](./SECURITY.md).

## 📄 License

MIT — see [LICENSE](./LICENSE).
