"use client";

import { useCallback, useEffect, useState } from "react";
import { parseDeploymentIdentity, type DeploymentIdentity } from "./identity.js";

const DEFAULT_POLL_INTERVAL_MS = 5 * 60_000;
const DEFAULT_MIN_CHECK_GAP_MS = 1_000;
const REQUEST_TIMEOUT_MS = 10_000;

export interface DeploymentRefreshOptions {
  /** Identity from the deployment that rendered the initial page. */
  current: DeploymentIdentity | null;
  /** A same-origin URL returning the deployment identity. */
  endpoint?: string;
  enabled?: boolean;
  pollIntervalMs?: number;
  /** Lower bound between check starts, including focus and visibility events. */
  minCheckGapMs?: number;
  credentials?: "same-origin" | "omit";
}

export interface DeploymentRefresh {
  availableDeployment: DeploymentIdentity | null;
  dismiss: () => void;
  reload: () => void;
}

function reloadPage() {
  window.location.reload();
}

export function useDeploymentRefresh({
  current,
  endpoint = "/api/deployment-version",
  enabled = true,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  minCheckGapMs = DEFAULT_MIN_CHECK_GAP_MS,
  credentials = "same-origin",
}: DeploymentRefreshOptions): DeploymentRefresh {
  const { id, scope } = parseDeploymentIdentity(current) ?? {};
  const checkKey = JSON.stringify([id, scope, endpoint, credentials]);
  const [result, setResult] = useState<{ key: string; latest: DeploymentIdentity | null } | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !id || !scope) return;

    let url: URL;
    try {
      url = new URL(endpoint, window.location.origin);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin || url.username || url.password) return;

    const interval = Number.isFinite(pollIntervalMs) && pollIntervalMs > 0
      ? pollIntervalMs
      : DEFAULT_POLL_INTERVAL_MS;
    const minimumGap = Number.isFinite(minCheckGapMs) && minCheckGapMs >= 0
      ? minCheckGapMs
      : DEFAULT_MIN_CHECK_GAP_MS;
    let request: AbortController | null = null;
    let timeout: number | undefined;
    let lastStartedAt = -Infinity;

    const check = async () => {
      if (document.visibilityState !== "visible" || request) return;

      const now = window.performance.now();
      if (now - lastStartedAt < minimumGap) return;
      lastStartedAt = now;

      const active = new AbortController();
      request = active;
      timeout = window.setTimeout(() => active.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(url, {
          cache: "no-store",
          mode: "same-origin",
          redirect: "error",
          credentials,
          headers: { Accept: "application/json" },
          signal: active.signal,
        });
        if (!response.ok) return;

        const latest = parseDeploymentIdentity(await response.json());
        if (active.signal.aborted || latest?.scope !== scope) return;

        const update = latest.id === id ? null : latest;
        setResult((previous) => {
          if (
            previous?.key === checkKey &&
            previous.latest?.id === update?.id &&
            previous.latest?.version === update?.version
          ) return previous;

          return { key: checkKey, latest: update };
        });
      } catch {
        // The next check can recover from offline, blocked or unreadable responses.
      } finally {
        window.clearTimeout(timeout);
        request = null;
      }
    };

    void check();
    const timer = window.setInterval(check, interval);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
      request?.abort();
    };
  }, [checkKey, credentials, enabled, endpoint, id, minCheckGapMs, pollIntervalMs, scope]);

  const latest = enabled && result?.key === checkKey ? result.latest : null;
  const availabilityKey = latest ? JSON.stringify([checkKey, latest.id]) : null;
  const dismiss = useCallback(() => {
    if (availabilityKey) setDismissedKey(availabilityKey);
  }, [availabilityKey]);

  return {
    availableDeployment: availabilityKey === dismissedKey ? null : latest,
    dismiss,
    reload: reloadPage,
  };
}
