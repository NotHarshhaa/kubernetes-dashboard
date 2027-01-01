<p align="center">
  <img src="public/logo.svg" alt="Kubernetes Dashboard logo" width="96" height="96">
</p>

<h1 align="center">Kubernetes Dashboard</h1>

<p align="center">
  <strong>See what runs in your clusters, find out why it fails, and fix it from one place.</strong><br>
  Workloads, AI diagnostics, GitOps, costs, security and a web terminal, for every cluster in your kubeconfig.
</p>

<p align="center">
  <img src="https://img.shields.io/github/stars/NotHarshhaa/kubernetes-dashboard?style=social" alt="GitHub stars">
  <img src="https://img.shields.io/github/forks/NotHarshhaa/kubernetes-dashboard?style=social" alt="GitHub forks">
  <a href="https://hub.docker.com/r/harshhaareddy/kubernetes-dashboard"><img src="https://img.shields.io/docker/pulls/harshhaareddy/kubernetes-dashboard" alt="Docker pulls"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/images/banner.png" alt="Kubernetes Dashboard: your clusters, one command center" width="100%">
</p>

<p align="center">
  <a href="https://kubernetes-dashboard.vercel.app"><strong>Live demo</strong></a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#ai-diagnostics">AI diagnostics</a> ·
  <a href="#security">Security</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.webp">
    <img src="docs/images/overview.webp" alt="Overview with the workload timeline, node load, cost, warnings and quick actions" width="100%">
  </picture>
</p>

## Screenshots

All screenshots show the built-in demo data. You can try it yourself in the [live demo](https://kubernetes-dashboard.vercel.app).

<table>
  <tr>
    <td width="50%"><img src="docs/images/diagnosis.webp" alt="Pod diagnosis with root cause, impact, actions and commands"><br><strong>AI diagnostics</strong>: why a pod fails and what to do</td>
    <td width="50%"><img src="docs/images/pods.webp" alt="Table of pods with status, restarts, node and age"><br><strong>Pods</strong>: logs, shell, YAML, restart and delete</td>
  </tr>
  <tr>
    <td><img src="docs/images/gitops.webp" alt="Argo CD and Flux applications with sync status and health"><br><strong>GitOps</strong>: Argo CD and Flux in one list</td>
    <td><img src="docs/images/finops.webp" alt="Monthly cost, potential savings and recommendations"><br><strong>FinOps</strong>: estimated cost and how to lower it</td>
  </tr>
  <tr>
    <td><img src="docs/images/monitoring.webp" alt="CPU and memory trend, pods per node and node health"><br><strong>Monitoring</strong>: live use of CPU, memory and pods</td>
    <td><img src="docs/images/security.webp" alt="Security scores per category and a list of findings"><br><strong>Security</strong>: risky settings, each with a fix</td>
  </tr>
  <tr>
    <td><img src="docs/images/topology.webp" alt="A service selected in the topology, with everything connected to it highlighted"><br><strong>Topology</strong>: from ingress to node</td>
    <td><img src="docs/images/registry.webp" alt="Docker Hub images with a deploy button"><br><strong>Image registry</strong>: find an image and deploy it</td>
  </tr>
  <tr>
    <td><img src="docs/images/helm.webp" alt="Helm releases with status, chart and revision"><br><strong>Helm</strong>: releases and popular charts</td>
    <td><img src="docs/images/ai-workloads.webp" alt="GPU nodes and AI serving workloads"><br><strong>AI &amp; GPU workloads</strong>: who uses which GPU</td>
  </tr>
  <tr>
    <td><img src="docs/images/terminal.webp" alt="Web terminal with the output of ps and df"><br><strong>Web terminal</strong>: commands inside a container</td>
    <td><img src="docs/images/overview-dark.webp" alt="The overview in dark mode"><br><strong>Dark mode</strong>: on every screen</td>
  </tr>
</table>

## Features

**Run workloads**

- **Workloads**: Pods, Deployments, StatefulSets, DaemonSets, Jobs and CronJobs, with scale, restart, trigger and delete.
- **Logs**: Follow, filter, copy and download the logs of any container.
- **Web terminal**: Each command runs in its own shell, so `cd` and variables do not carry over, and interactive programs such as `vim` do not work.
- **Autoscaling**: HPAs with their replica range, current use and conditions.
- **AI & GPU workloads**: GPUs per node, and the vLLM, Ollama, KubeRay and TGI workloads that use them.

**Understand the cluster**

- **AI diagnostics**: The likely cause of a failing pod, from its status, events and logs. [Works without an API key](#ai-diagnostics).
- **Monitoring and topology**: Live usage, node health, and how ingresses, services, workloads, pods and nodes connect.
- **Security checks**: Workloads, network, RBAC and configuration. This is not an image scan or a CIS audit.
- **FinOps**: Cost per namespace and recommendations, from AWS, Google Cloud, Azure or bare-metal list prices. Your real bill will differ. Right-sizing needs metrics-server.
- **Resources**: Nodes, namespaces, services, ingresses, the Gateway API, storage, ConfigMaps, Secrets and custom resources.

**Deliver**

- **GitOps**: Sync, suspend and resume Argo CD and Flux. Drift from Git is shown for Argo CD.
- **Helm**: Install, roll back and uninstall. This needs the `helm` command on the machine that runs the dashboard.
- **Image registry**: Search Docker Hub, connect an account for private images, and deploy as a Deployment or Pod.

Switch between clusters from the header, and jump to any screen with `Ctrl J` or `⌘ J`.

## Quick start

> [!WARNING]
> **The API has no authentication.** Keep the dashboard on `localhost` or behind a proxy that authenticates users. See [Security](#security).

### Docker

```bash
docker run -p 127.0.0.1:3000:3000 \
  -v ~/.kube/config:/home/nextjs/.kube/config:ro \
  harshhaareddy/kubernetes-dashboard:latest
```

Open [http://localhost:3000](http://localhost:3000). To look around without a cluster, replace the `-v` line with `-e NEXT_PUBLIC_DEMO_MODE=true`.

To build the image yourself and start it with demo data, run `docker compose up -d` in this repository.

### From source

Needs Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Set `NEXT_PUBLIC_DEMO_MODE=true` in `.env.local` to use demo data. The dashboard also uses it when there is no kubeconfig. A cluster that cannot be reached shows an error instead.

### In a cluster

```bash
kubectl apply -f k8s/
```

Before you run this, read [Security](#security): the manifests open NodePort `30007` on every node. To reach the dashboard without it, remove that Service and use `kubectl port-forward`.

### Other images

The default image is based on Alpine. `Dockerfile.distroless`, `Dockerfile.chainguard` and `Dockerfile.debian` build on other bases, with `npm run docker:build:<name>`. [SECURITY.md](./SECURITY.md) compares them.

## AI diagnostics

Without an API key, built-in rules explain common failures such as `OOMKilled`, `ImagePullBackOff`, missing commands, permission errors and timeouts. For a deeper analysis, choose a provider under **Settings → AI Diagnostics**, enter a key and select **Test Connection**.

| Provider | Suggested models |
|---|---|
| **Anthropic Claude** | `claude-opus-5-6`, `claude-sonnet-5-6`, `claude-haiku-5-5` |
| **OpenAI** | `gpt-6-luna` |
| **Google Gemini** | `gemini-3.8-flash` |
| **Local or custom** (Ollama, vLLM) | `llama3`, `mistral`, `deepseek-r1`, `qwen2.5` or any other |

A local or custom provider must first be allowed on the server. Set `ALLOWED_AI_ENDPOINT_ORIGINS` to a comma-separated list of origins, for example `http://localhost:11434`, and restart the dashboard.

The key stays in the browser until you close the tab. Each diagnosis sends the key and the pod's details, events and logs through the dashboard server to the provider.

## Security

- **No authentication on the API.** The sign-in page only runs in the browser, and its demo account is published in this repository. Anyone who can reach the port can read secrets, run commands in containers and delete resources.
- **Permissions.** The dashboard acts with your kubeconfig or, in a cluster, with the ServiceAccount in [`k8s/rbac.yaml`](./k8s/rbac.yaml). That file explains how to make it read-only.
- **NodePort.** [`k8s/deployment.yaml`](./k8s/deployment.yaml) opens port `30007`. Remove that Service unless the nodes are on a trusted network.

To report a vulnerability, see [SECURITY.md](./SECURITY.md).

## License

MIT, see [LICENSE](./LICENSE).
