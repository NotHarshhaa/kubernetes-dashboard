"use client";

import {
  Bot,
  Download,
  Eye,
  EyeOff,
  HardDriveDownload,
  Info,
  Key,
  RefreshCw,
  Save,
  Server,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { DockerAccountDialog } from "@/app/(main)/dashboard/registry/_components/docker-account-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useClusterData } from "@/hooks/use-cluster-data";
import {
  type AiProvider,
  type AiSettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_MODELS,
  getClientAiSettings,
  saveClientAiSettings,
} from "@/lib/ai-diagnostics";
import { apiClient, type ContextItem } from "@/lib/api-client";
import { downloadText } from "@/lib/browser";
import {
  DEFAULT_REFRESH_INTERVAL,
  getClusterDisplayName,
  getRefreshInterval,
  saveDashboardSettings,
} from "@/lib/dashboard-settings";
import { type DockerAccount, getStoredDockerAccount } from "@/lib/docker-registry";

const MODEL_PRESETS: Record<AiProvider, string[]> = {
  openai: ["gpt-6-luna"],
  gemini: ["gemini-3.8-flash"],
  anthropic: ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"],
  custom: ["llama3", "mistral", "deepseek-r1", "qwen2.5"],
};

const KEY_PLACEHOLDERS: Record<AiProvider, string> = {
  openai: "sk-...",
  gemini: "AIza...",
  anthropic: "sk-ant-...",
  custom: "Only if your endpoint needs one",
};

export function SettingsView() {
  const [clusterName, setClusterName] = useState("");
  const [refreshInterval, setRefreshInterval] = useState(String(DEFAULT_REFRESH_INTERVAL));
  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [currentContext, setCurrentContext] = useState("");
  const { data: clusterInfo, error, refreshing, refresh } = useClusterData(apiClient.getClusterInfo, { auto: false });

  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);

  const [dockerAccount, setDockerAccount] = useState<DockerAccount | null>(null);
  const [dockerDialogOpen, setDockerDialogOpen] = useState(false);

  useEffect(() => {
    setClusterName(getClusterDisplayName());
    setRefreshInterval(String(getRefreshInterval()));
    setAiSettings(getClientAiSettings());
    setDockerAccount(getStoredDockerAccount());
    apiClient
      .getContexts()
      .then((res) => {
        setContexts(res.contexts);
        setCurrentContext(res.currentContext);
      })
      .catch(() => {
        // The connection card already reports that the server does not answer.
      });
  }, []);

  // A key belongs to one provider: it must not be sent to the next one.
  const handleProviderChange = (provider: AiProvider) => {
    setAiSettings((prev) => ({
      ...prev,
      provider,
      model: "",
      apiKey: "",
      customEndpoint: provider === "custom" ? prev.customEndpoint || "http://localhost:11434/v1" : prev.customEndpoint,
    }));
  };

  const isAiConfigured =
    aiSettings.provider === "custom"
      ? Boolean(aiSettings.customEndpoint?.trim() && aiSettings.model.trim())
      : aiSettings.apiKey.trim() !== "";

  const handleTestAiConnection = async () => {
    setTestingAi(true);
    try {
      const res = await apiClient.diagnoseWithAi(
        {
          podName: "connection-test-pod",
          namespace: "default",
          container: "test",
          status: "Running",
          userQuery: "This is a connection test. Answer in one short sentence.",
        },
        { ...aiSettings, enabled: true },
      );
      if (res.isAiGenerated) {
        toast.success(`${res.providerUsed} answered${res.modelUsed ? ` with ${res.modelUsed}` : ""}`);
      } else {
        toast.error(res.warning ?? "The provider did not answer");
      }
    } catch (err) {
      toast.error(`Connection failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setTestingAi(false);
    }
  };

  const handleSave = () => {
    try {
      saveDashboardSettings({ clusterName, refreshInterval: Number(refreshInterval) });
      saveClientAiSettings({ ...aiSettings, apiKey: aiSettings.apiKey.trim(), model: aiSettings.model.trim() });
      toast.success("Settings saved");
    } catch {
      toast.error("The browser did not allow the settings to be stored");
    }
  };

  const handleExport = () => {
    const { apiKey, ...exportedAiSettings } = aiSettings;
    const config = {
      clusterName,
      refreshInterval: Number(refreshInterval),
      activeContext: currentContext,
      aiSettings: { ...exportedAiSettings, hasApiKey: apiKey !== "" },
      exportedAt: new Date().toISOString(),
    };
    downloadText("k8s-dashboard-config.json", JSON.stringify(config, null, 2), "application/json");
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Settings" description="Kept in this browser. They apply to the screens you open after saving.">
        <Button variant="outline" size="sm" onClick={handleExport}>
          <Download className="size-3.5" />
          Export
        </Button>
        <Button size="sm" onClick={handleSave}>
          <Save />
          Save
        </Button>
      </PageHeader>
      <Card>
        <CardContent className="flex flex-col gap-6 py-6">
          {/* General Section */}
          <div className="flex flex-col gap-4">
            <CardTitle className="text-muted-foreground text-xs font-semibold ">General</CardTitle>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="cluster-name" className="text-xs font-medium">
                  Display name
                </label>
                <Input
                  id="cluster-name"
                  value={clusterName}
                  onChange={(e) => setClusterName(e.target.value)}
                  placeholder={currentContext}
                  className="h-8 text-xs"
                />
                <span className="text-muted-foreground text-[10px]">
                  Shown on the Overview screen. Leave empty to use the name of the context.
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="refresh-interval" className="text-xs font-medium">
                  Auto-refresh interval
                </label>
                <Select value={refreshInterval} onValueChange={setRefreshInterval}>
                  <SelectTrigger id="refresh-interval" className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 seconds</SelectItem>
                    <SelectItem value="10">10 seconds</SelectItem>
                    <SelectItem value="30">30 seconds</SelectItem>
                    <SelectItem value="60">1 minute</SelectItem>
                    <SelectItem value="0">Disabled</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-muted-foreground text-[10px]">
                  How often the screens load fresh data while their tab is visible.
                </span>
              </div>
            </div>
          </div>

          <Separator />

          {/* AI Copilot & Diagnostics Section */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-muted-foreground flex items-center gap-2 text-xs font-semibold ">
                  <Sparkles className="size-3.5" />
                  AI Diagnostics
                </CardTitle>
                <p className="text-muted-foreground mt-0.5 text-[11px]">
                  Finds the likely cause of failing pods from their status, events and logs, and suggests fixes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-xs">{aiSettings.enabled ? "Enabled" : "Disabled"}</span>
                <Switch
                  checked={aiSettings.enabled}
                  onCheckedChange={(checked) => setAiSettings((prev) => ({ ...prev, enabled: checked }))}
                  aria-label="Toggle AI Diagnostics"
                />
              </div>
            </div>

            <div className="rounded-xl bg-surface p-4 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {/* Provider selection */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ai-provider" className="text-xs font-medium flex items-center gap-1.5">
                    <Bot className="size-3.5 text-primary" />
                    AI Provider
                  </label>
                  <Select value={aiSettings.provider} onValueChange={(val) => handleProviderChange(val as AiProvider)}>
                    <SelectTrigger id="ai-provider" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="openai">OpenAI (ChatGPT)</SelectItem>
                      <SelectItem value="gemini">Google Gemini</SelectItem>
                      <SelectItem value="anthropic">Anthropic Claude</SelectItem>
                      <SelectItem value="custom">Custom / Local (Ollama, vLLM)</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-muted-foreground text-[10px]">Changing the provider clears the key.</span>
                </div>

                {/* Model selection */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ai-model" className="text-xs font-medium">
                    Model
                  </label>
                  <Input
                    id="ai-model"
                    list="ai-model-presets"
                    placeholder={DEFAULT_MODELS[aiSettings.provider] || "Name of the model"}
                    value={aiSettings.model}
                    onChange={(e) => setAiSettings((prev) => ({ ...prev, model: e.target.value }))}
                    className="h-8 text-xs"
                  />
                  <datalist id="ai-model-presets">
                    {MODEL_PRESETS[aiSettings.provider].map((model) => (
                      <option key={model} value={model} />
                    ))}
                  </datalist>
                  <span className="text-muted-foreground text-[10px]">
                    {DEFAULT_MODELS[aiSettings.provider]
                      ? `Leave empty to use ${DEFAULT_MODELS[aiSettings.provider]}.`
                      : "As your endpoint calls it."}
                  </span>
                </div>
              </div>

              {/* API Key input */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="ai-api-key" className="text-xs font-medium flex items-center gap-1.5">
                  <Key className="size-3.5 text-primary" />
                  API Key
                </label>
                <div className="relative">
                  <Input
                    id="ai-api-key"
                    type={showApiKey ? "text" : "password"}
                    placeholder={KEY_PLACEHOLDERS[aiSettings.provider]}
                    autoComplete="off"
                    value={aiSettings.apiKey}
                    onChange={(e) => setAiSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
                    className="h-8 pr-10 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer p-0.5"
                    aria-label={showApiKey ? "Hide API key" : "Show API key"}
                  >
                    {showApiKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </button>
                </div>
                <span className="text-muted-foreground text-[10px]">
                  Kept until you close this browser tab. It is sent to the provider through the dashboard server, along
                  with the pod details and logs. Without a key, built-in rules are used.
                </span>
              </div>

              {/* Custom endpoint if provider is custom */}
              {aiSettings.provider === "custom" && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ai-endpoint" className="text-xs font-medium">
                    Endpoint URL (OpenAI-compatible)
                  </label>
                  <Input
                    id="ai-endpoint"
                    placeholder="http://localhost:11434/v1"
                    value={aiSettings.customEndpoint || ""}
                    onChange={(e) => setAiSettings((prev) => ({ ...prev, customEndpoint: e.target.value }))}
                    className="h-8 text-xs"
                  />
                  <span className="text-muted-foreground text-[10px]">
                    The dashboard server connects to it, so localhost means the machine or container the dashboard runs
                    in.
                  </span>
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center justify-between pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestAiConnection}
                  disabled={testingAi || !isAiConfigured}
                  className="h-7.5 gap-1.5 text-xs"
                >
                  <RefreshCw className={`size-3.5 ${testingAi ? "animate-spin" : ""}`} />
                  {testingAi ? "Testing..." : "Test Connection"}
                </Button>

                <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground">
                  <span
                    className={`size-1.5 rounded-full ${isAiConfigured ? "bg-lime-500" : "bg-muted-foreground/50"}`}
                  />
                  {isAiConfigured ? "Configured" : "Using built-in rules"}
                </Badge>
              </div>
            </div>
          </div>

          <Separator />

          {/* Docker & Container Registry Section */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-muted-foreground text-xs font-semibold ">Container Registry</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDockerDialogOpen(true)}
                className="h-7 text-xs gap-1.5"
              >
                <HardDriveDownload className="size-3.5" />
                {dockerAccount?.isConnected ? "Manage Account" : "Connect Account"}
              </Button>
            </div>

            <div className="bg-surface flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full p-2 bg-foreground/8 text-foreground">
                  <HardDriveDownload className="size-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold">
                      {dockerAccount?.isConnected ? `@${dockerAccount.username}` : "Docker Hub without an account"}
                    </p>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${
                        dockerAccount?.isConnected
                          ? "border-transparent bg-foreground/8 text-foreground"
                          : "border-transparent bg-foreground/8 text-muted-foreground"
                      }`}
                    >
                      {dockerAccount?.isConnected ? "Connected" : "Public images"}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-[11px] mt-0.5">
                    {dockerAccount?.isConnected
                      ? "Image pull secrets can be created from this account when you deploy an image."
                      : "Connect an account to browse your private repositories and deploy private images."}
                  </p>
                </div>
              </div>

              <div className="flex gap-2 shrink-0">
                <Button variant="secondary" size="sm" asChild className="h-8 text-xs">
                  <Link href="/dashboard/registry">Open Registry</Link>
                </Button>
              </div>
            </div>
          </div>

          <Separator />

          {/* Cluster Connection Section */}
          <div className="flex flex-col gap-4">
            <CardTitle className="text-muted-foreground text-xs font-semibold ">Cluster Connection</CardTitle>
            <LoadError error={error} onRetry={refresh} retrying={refreshing} />
            <div className="grid gap-3 md:grid-cols-2">
              <div className="bg-surface flex items-start gap-3 rounded-xl p-3">
                <div className="text-primary rounded-xl p-2 bg-surface">
                  <Server className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Active context</p>
                  <p className="text-muted-foreground truncate text-[11px]">{currentContext || "-"}</p>
                  <Badge variant="outline" className="mt-1.5 gap-1 text-[10px]">
                    <span
                      className={`size-1.5 rounded-full ${error ? "bg-destructive" : clusterInfo ? "bg-lime-500" : "bg-muted-foreground/40"}`}
                    />
                    {error ? "Not reachable" : clusterInfo ? "Connected" : "Connecting"}
                  </Badge>
                </div>
              </div>
              <div className="bg-surface flex items-start gap-3 rounded-xl p-3">
                <div className="text-foreground rounded-xl p-2 bg-surface">
                  <Info className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Cluster info</p>
                  <p className="text-muted-foreground text-[11px]">
                    Kubernetes {clusterInfo?.version ?? "-"} • {clusterInfo?.nodes ?? "-"} nodes •{" "}
                    {clusterInfo?.namespaces ?? "-"} namespaces
                  </p>
                  <p className="text-muted-foreground mt-1 text-[10px]">
                    {contexts.length} kubeconfig context{contexts.length === 1 ? "" : "s"} available
                  </p>
                </div>
              </div>
            </div>
            <p className="text-muted-foreground text-[11px]">
              Switch clusters with the context selector in the header. Theme and layout have their own controls there.
            </p>
          </div>
        </CardContent>
      </Card>

      <DockerAccountDialog
        open={dockerDialogOpen}
        onOpenChange={setDockerDialogOpen}
        account={dockerAccount}
        onAccountChange={setDockerAccount}
      />
    </div>
  );
}
