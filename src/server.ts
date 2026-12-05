import type { DeploymentIdentity } from "./identity.js";

export interface VercelDeploymentEnvironment {
  readonly [key: string]: string | undefined;
  readonly VERCEL_DEPLOYMENT_ID?: string;
  readonly VERCEL_ENV?: string;
  readonly VERCEL_TARGET_ENV?: string;
  readonly VERCEL_GIT_COMMIT_REF?: string;
}

export interface VercelDeploymentIdentityOptions {
  /** Display label for the notice, such as the app's package version. */
  readonly version?: string;
  /** Stable alias shared by deployments in a non-production environment. */
  readonly channel?: string;
}

export function getVercelDeploymentIdentity(
  env: VercelDeploymentEnvironment,
  options: VercelDeploymentIdentityOptions = {},
): DeploymentIdentity | null {
  const id = env.VERCEL_DEPLOYMENT_ID?.trim();
  const environment = env.VERCEL_TARGET_ENV?.trim() || env.VERCEL_ENV?.trim();
  if (!id || !environment || environment === "development") return null;

  let scope = environment;
  if (environment !== "production") {
    const channel = options.channel?.trim() || env.VERCEL_GIT_COMMIT_REF?.trim();
    if (!channel) return null;
    scope = `${environment}:${channel}`;
  }

  const version = options.version?.trim();
  return version ? { id, scope, version } : { id, scope };
}

export function deploymentIdentityResponse(identity: DeploymentIdentity | null): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
  });

  if (!identity) return new Response(null, { status: 204, headers });

  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(identity), { headers });
}
