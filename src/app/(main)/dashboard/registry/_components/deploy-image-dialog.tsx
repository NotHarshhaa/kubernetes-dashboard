"use client";

import { Boxes, Container, Copy, Loader2, Plus, Rocket, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";
import { copyText } from "@/lib/browser";
import {
  type DockerAccount,
  type DockerImageTag,
  formatBytes,
  getDefaultPortForImage,
  isDockerHub,
  toImageReference,
} from "@/lib/docker-registry";
import { isDnsLabel } from "@/lib/k8s-format";

/** An image found on Docker Hub, or one that is typed in by name. */
export type DeployTarget = { image: string; description: string } | "by-name";

interface DeployImageDialogProps {
  target: DeployTarget | null;
  account: DockerAccount | null;
  onClose: () => void;
}

export function DeployImageDialog({ target, account, onClose }: DeployImageDialogProps) {
  const shown = useLastValue(target);
  const image = shown && shown !== "by-name" ? shown.image : "";
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="break-all">Deploy {image || "an image"}</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {shown && shown !== "by-name" ? shown.description : "Any image that the nodes of your cluster can pull"}
          </DialogDescription>
        </DialogHeader>
        {shown && <DeployForm key={image} image={image} account={account} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const suggestName = (image: string) =>
  (image.split("/").pop() ?? "")
    .split(/[:@]/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);

interface EnvVar {
  id: number;
  name: string;
  value: string;
}

function DeployForm({
  image,
  account,
  onClose,
}: {
  image: string;
  account: DockerAccount | null;
  onClose: () => void;
}) {
  const namespaces = useNamespaces();
  const [typedImage, setTypedImage] = useState("");
  const [tags, setTags] = useState<DockerImageTag[]>([]);
  const [tagsError, setTagsError] = useState<string | null>(null);
  const [loadingTags, setLoadingTags] = useState(image !== "");
  const [selectedTag, setSelectedTag] = useState("latest");
  const [customTag, setCustomTag] = useState("");
  const [workloadType, setWorkloadType] = useState<"deployment" | "pod">("deployment");
  const [name, setName] = useState(suggestName(image));
  const [namespace, setNamespace] = useState("default");
  const [replicas, setReplicas] = useState("1");
  const [port, setPort] = useState(image ? String(getDefaultPortForImage(image)) : "");
  const [envVars, setEnvVars] = useState<EnvVar[]>([]);

  // Images listed here come from Docker Hub, so the login of another registry is of no use for them.
  const credentials =
    account?.pullToken && (!image || isDockerHub(account.registryUrl))
      ? { server: account.registryUrl ?? "", username: account.username, password: account.pullToken }
      : undefined;
  const [usePullSecret, setUsePullSecret] = useState(credentials !== undefined);
  const [secretName, setSecretName] = useState("docker-registry-secret");
  const [deploying, setDeploying] = useState(false);

  useEffect(() => {
    if (!image) return;
    let isCurrent = true;
    apiClient
      .getRegistryTags(image, account)
      .then((res) => {
        if (!isCurrent) return;
        setTags(res.tags);
        if (res.tags.length > 0 && !res.tags.some((t) => t.name === "latest")) setSelectedTag(res.tags[0].name);
      })
      .catch((err: unknown) => {
        if (isCurrent) setTagsError(err instanceof Error ? err.message : "Could not list the tags");
      })
      .finally(() => {
        if (isCurrent) setLoadingTags(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [image, account]);

  const imageName = image || typedImage.trim();
  const tag = customTag.trim() || (image ? selectedTag : "latest");
  const registry = usePullSecret ? credentials?.server : undefined;
  const reference = imageName ? toImageReference(imageName, tag, registry) : "";
  const isNameValid = isDnsLabel(name);
  const env = envVars.map((e) => ({ name: e.name.trim(), value: e.value })).filter((e) => e.name);

  const portFlag = port ? ` --port=${port}` : "";
  const deployCommand =
    workloadType === "deployment"
      ? `kubectl create deployment ${name} --image=${reference} --replicas=${replicas || 1}${portFlag} -n ${namespace}`
      : `kubectl run ${name} --image=${reference}${portFlag} -n ${namespace}`;
  const envCommand =
    env.length > 0
      ? `kubectl set env ${workloadType}/${name} ${env.map((e) => `${e.name}='${e.value.replaceAll("'", "'\\''")}'`).join(" ")} -n ${namespace}`
      : null;
  const commands = [
    { label: "Create it with kubectl", command: deployCommand },
    // The environment of a pod cannot be changed once it exists.
    ...(envCommand && workloadType === "deployment" ? [{ label: "Set its environment", command: envCommand }] : []),
    { label: "Pull it with Docker", command: `docker pull ${reference}` },
  ];

  const updateEnv = (id: number, change: Partial<EnvVar>) =>
    setEnvVars((vars) => vars.map((v) => (v.id === id ? { ...v, ...change } : v)));

  const handleDeploy = async (event: FormEvent) => {
    event.preventDefault();
    setDeploying(true);
    try {
      const result = await apiClient.deployRegistryImage({
        image: imageName,
        tag,
        name,
        namespace,
        workloadType,
        replicas: workloadType === "deployment" ? Number(replicas) : undefined,
        port: port ? Number(port) : undefined,
        env,
        useImagePullSecret: usePullSecret,
        secretName: usePullSecret ? secretName.trim() : undefined,
        registryCredentials: usePullSecret ? credentials : undefined,
      });
      toast.success(result.message);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not deploy the image");
    } finally {
      setDeploying(false);
    }
  };

  return (
    <Tabs defaultValue="configure">
      <TabsList className="w-full">
        <TabsTrigger value="configure">Configure</TabsTrigger>
        <TabsTrigger value="cli">Commands</TabsTrigger>
      </TabsList>

      <TabsContent value="configure">
        <form onSubmit={handleDeploy} className="space-y-4 pt-2">
          {!image && (
            <div className="space-y-2">
              <Label htmlFor="image-name">Image</Label>
              <Input
                id="image-name"
                value={typedImage}
                onChange={(e) => {
                  // Follow the image name until the workload name is edited by hand.
                  if (name === suggestName(typedImage)) setName(suggestName(e.target.value));
                  setTypedImage(e.target.value);
                }}
                placeholder="ghcr.io/my-team/my-app"
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="image-tag">Tag</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {image && (
                <Select value={selectedTag} onValueChange={setSelectedTag} disabled={loadingTags || tags.length === 0}>
                  <SelectTrigger className="w-full" aria-label="Published tags">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {tags.length === 0 && <SelectItem value={selectedTag}>{selectedTag}</SelectItem>}
                    {tags.map((t) => (
                      <SelectItem key={t.name} value={t.name}>
                        <span>{t.name}</span>
                        {t.size > 0 && <span className="text-muted-foreground text-xs">{formatBytes(t.size)}</span>}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Input
                id="image-tag"
                placeholder={image ? "Or type another tag" : "latest"}
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
              />
            </div>
            {tagsError && <p className="text-destructive text-xs">{tagsError}. You can still type a tag.</p>}
            {reference && (
              <p className="text-muted-foreground text-xs">
                Deploys <code className="text-foreground font-mono break-all">{reference}</code>
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Workload</Label>
              <div className="flex gap-2">
                {(["deployment", "pod"] as const).map((type) => (
                  <Button
                    key={type}
                    type="button"
                    variant={workloadType === type ? "default" : "outline"}
                    aria-pressed={workloadType === type}
                    className="flex-1"
                    onClick={() => setWorkloadType(type)}
                  >
                    {type === "deployment" ? <Boxes /> : <Container />}
                    {type === "deployment" ? "Deployment" : "Single pod"}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="workload-name">Name</Label>
              <Input
                id="workload-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={name !== "" && !isNameValid}
                aria-describedby="workload-name-help"
                required
              />
              {name !== "" && !isNameValid && (
                <p id="workload-name-help" className="text-destructive text-xs">
                  Use lowercase letters, numbers and dashes, up to 63 characters
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="deploy-namespace">Namespace</Label>
              <Select value={namespace} onValueChange={setNamespace}>
                <SelectTrigger id="deploy-namespace" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(namespaces.length > 0 ? namespaces : ["default"]).map((ns) => (
                    <SelectItem key={ns} value={ns}>
                      {ns}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {workloadType === "deployment" && (
              <div className="space-y-2">
                <Label htmlFor="replicas">Replicas</Label>
                <Input
                  id="replicas"
                  type="number"
                  min={0}
                  max={100}
                  value={replicas}
                  onChange={(e) => setReplicas(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="container-port">Container port</Label>
              <Input
                id="container-port"
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="None"
              />
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Environment variables</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEnvVars((vars) => [...vars, { id: Date.now(), name: "", value: "" }])}
              >
                <Plus /> Add
              </Button>
            </div>
            {envVars.map((v) => (
              <div key={v.id} className="flex items-center gap-2">
                <Input
                  placeholder="NAME"
                  aria-label="Variable name"
                  value={v.name}
                  onChange={(e) => updateEnv(v.id, { name: e.target.value })}
                />
                <Input
                  placeholder="value"
                  aria-label={`Value of ${v.name || "the variable"}`}
                  value={v.value}
                  onChange={(e) => updateEnv(v.id, { value: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${v.name || "the variable"}`}
                  onClick={() => setEnvVars((vars) => vars.filter((other) => other.id !== v.id))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-xl p-3 bg-foreground/5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="pull-secret-switch">Image pull secret</Label>
                <p className="text-muted-foreground text-xs">
                  {credentials
                    ? `Created from your account @${credentials.username}. Needed for private images only.`
                    : "Uses a secret that already exists in the namespace. Needed for private images only."}
                </p>
              </div>
              <Switch id="pull-secret-switch" checked={usePullSecret} onCheckedChange={setUsePullSecret} />
            </div>
            {usePullSecret && (
              <Input
                value={secretName}
                onChange={(e) => setSecretName(e.target.value)}
                aria-label="Name of the pull secret"
                required
              />
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={deploying || !imageName || !isNameValid}>
              {deploying ? <Loader2 className="animate-spin" /> : <Rocket />}
              Deploy
            </Button>
          </DialogFooter>
        </form>
      </TabsContent>

      <TabsContent value="cli" className="space-y-4 pt-2">
        {commands.map(({ label, command }) => (
          <div key={label} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{label}</p>
              <Button variant="ghost" size="sm" disabled={!reference} onClick={() => copyText(command)}>
                <Copy /> Copy
              </Button>
            </div>
            <pre className="bg-foreground/5 rounded-xl p-3 font-mono text-xs break-all whitespace-pre-wrap">
              {command}
            </pre>
          </div>
        ))}
        <p className="text-muted-foreground text-xs">
          These commands do not include the image pull secret
          {workloadType === "pod" && env.length > 0 ? " or the environment variables" : ""}.
        </p>
      </TabsContent>
    </Tabs>
  );
}
