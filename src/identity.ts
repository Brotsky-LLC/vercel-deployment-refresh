/** Identifies the deployment served on an environment's stable URL. */
export interface DeploymentIdentity {
  readonly id: string;
  readonly scope: string;
  readonly version?: string;
}

export function parseDeploymentIdentity(value: unknown): DeploymentIdentity | null {
  if (typeof value !== "object" || value === null) return null;

  const { id, scope, version } = value as Record<string, unknown>;
  if (typeof id !== "string" || !id.trim() || typeof scope !== "string" || !scope.trim()) {
    return null;
  }

  return typeof version === "string" && version.trim()
    ? { id, scope, version }
    : { id, scope };
}
