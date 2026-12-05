"use client";

import { useDeploymentRefresh, type DeploymentRefreshOptions } from "./useDeploymentRefresh.js";

export interface DeploymentRefreshNoticeProps extends DeploymentRefreshOptions {
  className?: string;
  message?: string;
  refreshLabel?: string;
  dismissLabel?: string;
}

export function DeploymentRefreshNotice({
  className,
  message = "A new version is available.",
  refreshLabel = "Refresh",
  dismissLabel = "Later",
  ...options
}: DeploymentRefreshNoticeProps) {
  const { availableDeployment, reload, dismiss } = useDeploymentRefresh(options);

  if (!availableDeployment) return null;

  return (
    <section className={className} aria-label="Application update">
      <p role="status">{message}</p>
      <button type="button" onClick={reload}>{refreshLabel}</button>
      <button type="button" onClick={dismiss}>{dismissLabel}</button>
    </section>
  );
}
