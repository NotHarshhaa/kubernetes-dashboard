"use client";

import { Container, Info, RefreshCw, Rocket, Search, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { type DockerAccount, getStoredDockerAccount } from "@/lib/docker-registry";

import { DeployImageDialog, type DeployTarget } from "./deploy-image-dialog";
import { DockerAccountDialog } from "./docker-account-dialog";
import { ImageCard } from "./image-card";

const CATEGORIES = ["All", "Databases", "Web Servers", "Languages & Runtimes", "Monitoring & Tools", "Base OS"];

type Source = "all" | "official" | "community" | "mine";

export function RegistryView() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [source, setSource] = useState<Source>("all");
  const [account, setAccount] = useState<DockerAccount | null>(null);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [deployTarget, setDeployTarget] = useState<DeployTarget | null>(null);

  useEffect(() => setAccount(getStoredDockerAccount()), []);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Categories exist for the built-in list only, which is what shows while nothing is searched for.
  const isBrowsing = query === "" && source !== "mine";
  const { data, error, loading, refreshing, refresh } = useClusterData(
    () => apiClient.searchRegistry(query, source, isBrowsing && category !== "All" ? category : undefined, account),
    {
      key: JSON.stringify([query, source, isBrowsing && category, account?.username, account?.connectedAt]),
      auto: false,
    },
  );
  const images = data?.results ?? [];

  const resetFilters = () => {
    setSearch("");
    setQuery("");
    setCategory("All");
    setSource("all");
  };

  const handleAccountChange = (next: DockerAccount | null) => {
    setAccount(next);
    if (!next?.token && source === "mine") setSource("all");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Image Registry" description="Find images on Docker Hub and run them in your cluster">
        <Button variant="outline" size="sm" onClick={() => setAccountDialogOpen(true)}>
          <User />
          {account ? `@${account.username}` : "Connect account"}
        </Button>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
          Refresh
        </Button>
        <Button size="sm" onClick={() => setDeployTarget("by-name")}>
          <Rocket />
          Deploy by name
        </Button>
      </PageHeader>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              placeholder="Search for an image or a publisher, such as redis or bitnami"
              aria-label="Search images"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pr-9 pl-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <Select value={source} onValueChange={(value) => setSource(value as Source)}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="official">Official images</SelectItem>
              <SelectItem value="community">Community images</SelectItem>
              {account?.token && <SelectItem value="mine">My repositories</SelectItem>}
            </SelectContent>
          </Select>
        </div>

        {isBrowsing && (
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((name) => (
              <Button
                key={name}
                variant={category === name ? "default" : "secondary"}
                size="sm"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
                className="rounded-full"
              >
                {name}
              </Button>
            ))}
          </div>
        )}
      </div>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />
      {data?.warning && (
        <Alert>
          <Info />
          <AlertDescription>{data.warning}</AlertDescription>
        </Alert>
      )}

      {data && (
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {images.length} {images.length === 1 ? "image" : "images"}
          {data.source === "curated" && !data.warning && " from a list of popular ones. Search to find any other."}
          {data.matchedNamespace && `, including those published by ${data.matchedNamespace}`}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : images.length > 0 ? (
        <div
          className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 ${refreshing ? "opacity-60" : ""}`}
        >
          {images.map((image) => (
            <ImageCard
              key={image.repoName}
              image={image}
              onDeploy={() => setDeployTarget({ image: image.repoName, description: image.shortDescription })}
            />
          ))}
        </div>
      ) : (
        data && (
          <Card className="items-center gap-3 border-dashed p-12 text-center">
            <Container className="text-muted-foreground size-8" />
            <div>
              <h2 className="font-medium">No images found</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {query
                  ? `Nothing on Docker Hub matches "${query}" with these filters.`
                  : "No image matches these filters."}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          </Card>
        )
      )}

      <DockerAccountDialog
        open={accountDialogOpen}
        onOpenChange={setAccountDialogOpen}
        account={account}
        onAccountChange={handleAccountChange}
      />
      <DeployImageDialog target={deployTarget} account={account} onClose={() => setDeployTarget(null)} />
    </div>
  );
}
