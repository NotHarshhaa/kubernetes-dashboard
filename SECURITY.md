# Security Policy

The Kubernetes Dashboard team takes the security of our application, container images, and user clusters seriously. This document outlines our security policies, supported versions, coordinated vulnerability disclosure process, and container hardening.

---

## 📋 Supported Versions

Security patches and vulnerability updates are actively backported to the following versions:

| Version | Supported | Minimum Node.js Engine | Container Profiles |
|---|:---:|---|---|
| `1.x.x` | :white_check_mark: Active | `>=20.0.0` (Recommended `22.x` LTS) | Alpine, Distroless, Chainguard, Debian |
| `< 1.0.0` | :x: Unsupported | Legacy | Deprecated |

---

## 🔒 Reporting a Vulnerability

If you discover a potential security vulnerability in Kubernetes Dashboard, **please do not disclose it publicly** via GitHub Issues, public pull requests, or discussion boards.

### Preferred Reporting Channels:
1. **GitHub Private Security Advisory**: Submit a confidential report via [GitHub Security Advisory](https://github.com/NotHarshhaa/kubernetes-dashboard/security/advisories/new).
2. **Direct Security Contact**: Email the maintainers directly with the subject tag `[SECURITY BUG]` to coordinate a fix.

### What to Include in Your Report:
To help us triage and resolve the issue quickly, please provide:
- A clear description of the vulnerability and its potential security impact.
- Affected components (specific API route, dashboard screen, or container base image).
- Step-by-step reproduction instructions or a minimal Proof of Concept (PoC).
- Relevant environment details (Kubernetes version, KubeConfig setup, container image tag/profile, OS/browser).
- Any proposed remediation or mitigation steps (if available).

### Response SLA:
- **Initial Acknowledgment**: Within **24–48 hours** of receiving the report.
- **Triage & Severity Assessment**: Within **3–5 business days**.
- **Fix & Disclosure Schedule**: Critical and High severity issues are prioritized for release within **7–14 calendar days**, followed by a public advisory and CVE publication.

---

## 🛡️ Container & Supply Chain Security

The container images follow common hardening practice, such as the ideas in the **CIS Docker Benchmark** and **NIST SP 800-190**. They have not been audited or certified against them:

### 1. Vulnerability Scans
- GitHub Actions scans the repository and the image with **Trivy** for critical and high CVEs. Findings are reported and do not block a release, so check the results before you deploy.
- The images leave out build tools (`npm`, `npx`, `corepack`) and, except for Debian, the package manager.

### 2. Specialized Container Profiles
Choose the image that fits your environment:
- **Hardened Alpine (`:latest`, `:alpine`)**: Default balanced profile. Package managers and npm runtime tools are stripped; runs as unprivileged user `nextjs` (UID 1001).
- **Google Distroless (`:distroless`)**: No `/bin/sh`, `/bin/bash` or other shell tools, which leaves an attacker less to work with. Runs as `nonroot` (UID 65532).
- **Chainguard Wolfi (`:chainguard`)**: A base image that Chainguard rebuilds often and publishes with signatures and an SBOM. Runs as `node` (UID 1000).
- **Debian Bookworm Slim (`:debian`)**: Full glibc compatibility for enterprise APM tracing agents (Datadog, Dynatrace, New Relic) and native C++ binaries.

### 3. Non-Root Execution
- Containers never run as root (`UID 0`).
- Pods are pre-configured with `runAsNonRoot: true` to prevent privilege escalation.

### 4. PID 1 Signal Forwarding
- The Alpine and Debian images use `dumb-init` as PID 1 to handle `SIGTERM` and `SIGINT`, so pods stop cleanly during rolling updates.

---

## 🔐 Cluster & Runtime Security Safeguards

### No Authentication on the API

The sign-in page runs only in the browser and uses a published demo account. **The API routes do not check who is calling.** Anyone who can reach the port can read secrets, run commands in containers and delete resources, with the permissions of the kubeconfig or ServiceAccount in use.

- Bind the dashboard to `localhost`, or put it behind a proxy that authenticates users.
- Remove the NodePort Service (`30007`) in [`k8s/deployment.yaml`](./k8s/deployment.yaml) unless the nodes are on a trusted network.
- Reduce [`k8s/rbac.yaml`](./k8s/rbac.yaml) to what you need.

### 1. KubeConfig Credential Isolation
- The dashboard reads your local KubeConfig using `@kubernetes/client-node` (`loadFromDefault`).
- **Cluster credentials are never written to disk or sent to a third party.** AI diagnosis, when you add a key, sends pod details, events and logs to the provider you choose.
- In demo mode (`NEXT_PUBLIC_DEMO_MODE=true`), all cluster operations are intercepted by the in-memory demo engine and never touch real network infrastructure.

### 2. In-Cluster RBAC
- When deployed within a Kubernetes cluster, the dashboard communicates via the in-cluster ServiceAccount token.
- [`k8s/rbac.yaml`](./k8s/rbac.yaml) grants what the screens need. That includes creating, changing and deleting workloads, reading secrets, and `exec`. The comment at the top of the file explains how to make it read-only.

### 3. Web Terminal (xterm.js) Execution Security
- Commands run through the Kubernetes API server over a secure WebSocket.
- Commands executed within the terminal are subject to the underlying Kubernetes RBAC permissions of the active KubeConfig or ServiceAccount.

---

## ☸️ Kubernetes Pod Security Standards (PSS Restricted)

When deploying to Kubernetes clusters enforcing the **Restricted** Pod Security Standard, apply the following `securityContext` from [`k8s/deployment.yaml`](./k8s/deployment.yaml):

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

## 🤖 Automated Security Scans

The repository runs automated security checks on every pull request and weekly via GitHub Actions:
- **Trivy Repository Scan**: Scans repository filesystem and dependencies for known CVEs and committed secrets.
- **Trivy Container Scan**: Builds and scans container images against the latest CVE databases.
- **Biome Lint & Type Check**: Enforces static code analysis, strict TypeScript typing, and safe imports.
