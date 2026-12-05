# Vercel Deployment Refresh for React apps

`@brotskyllc/vercel-deployment-refresh` detects when the URL of an open React app starts serving a different Vercel deployment and lets users choose when to refresh.

[npm package](https://www.npmjs.com/package/@brotskyllc/vercel-deployment-refresh) · [License](./LICENSE)

<p>
  <a href="https://www.prlane.com/"><img src="https://www.prlane.com/brand/prlane/prlane-symbol-dark.png" alt="" height="24" align="absmiddle"> Proudly uses PRLane</a>
  &nbsp;·&nbsp;
  <a href="https://www.brotskydesigns.com/"><img src="https://www.brotskydesigns.com/apple-touch-icon.png" alt="" height="24" align="absmiddle"> By Brotsky, LLC</a>
</p>

## Used by

<p>
  <a href="https://www.myguardforce.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://www.myguardforce.com/myguardforce-logo-dark.svg"><img src="https://www.myguardforce.com/myguardforce-logo.png" alt="" height="24" align="absmiddle"></picture> MyGuardForce</a>
  &nbsp;·&nbsp;
  <a href="https://www.prlane.com/"><img src="https://www.prlane.com/brand/prlane/prlane-symbol-dark.png" alt="" height="24" align="absmiddle"> PRLane</a>
  &nbsp;·&nbsp;
  <a href="https://app.mentionmoth.com/"><img src="https://app.mentionmoth.com/apple-touch-icon.png" alt="" height="24" align="absmiddle"> MentionMoth</a>
</p>

MyGuardForce, PRLane, and MentionMoth run the original deployment refresh notices that informed this package.

## Install

```sh
npm install @brotskyllc/vercel-deployment-refresh
```

The client supports React 18.2 and 19. The server helper uses standard Web
`Response` APIs and works with Node.js 18 and later.

## Next.js App Router

Enable Vercel's system environment variables for the project. In Next.js 15
or later, add a route that reports the deployment serving the request.

```ts
// app/api/deployment-version/route.ts
import { connection } from "next/server";
import {
  deploymentIdentityResponse,
  getVercelDeploymentIdentity,
} from "@brotskyllc/vercel-deployment-refresh/server";

export async function GET() {
  await connection();
  return deploymentIdentityResponse(getVercelDeploymentIdentity(process.env));
}
```

Place the notice inside the layout where users should see it. The server
passes the identity of the deployment that rendered their page.

```tsx
// app/layout.tsx
import type { ReactNode } from "react";
import { DeploymentRefreshNotice } from "@brotskyllc/vercel-deployment-refresh";
import { getVercelDeploymentIdentity } from "@brotskyllc/vercel-deployment-refresh/server";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DeploymentRefreshNotice current={getVercelDeploymentIdentity(process.env)} />
        {children}
      </body>
    </html>
  );
}
```

For an existing notification design, use the hook in a Client Component.
Pass `enabled` to match your app's own authentication or UI rules.

```tsx
"use client";

import {
  useDeploymentRefresh,
  type DeploymentIdentity,
} from "@brotskyllc/vercel-deployment-refresh";

export function AppUpdate({ current }: { current: DeploymentIdentity | null }) {
  const { availableDeployment, dismiss, reload } = useDeploymentRefresh({ current });
  if (!availableDeployment) return null;

  return (
    <section aria-label="Application update">
      <p role="status">A new deployment is available.</p>
      <button type="button" onClick={reload}>Refresh</button>
      <button type="button" onClick={dismiss}>Later</button>
    </section>
  );
}
```

## Polling and deployment scope

- The hook checks on mount, tab focus, return to visibility, and every five
  minutes while visible. `pollIntervalMs` and `minCheckGapMs` control cadence.
  It checks one request at a time and retries on the next trigger after a
  failed request. A missing current identity keeps the hook idle.
- The default endpoint is `/api/deployment-version`. Set `endpoint` to a
  same-origin URL if your app uses a different route. The response contract is
  `{ "id": "dpl_...", "scope": "production", "version": "2.1.0" }`. The
  `version` label is optional and may be set with the helper's `version` option.
  Keep the endpoint uncached. The response helper sets browser and CDN cache
  headers.
- The helper uses the opaque `VERCEL_DEPLOYMENT_ID` so a same-commit redeploy
  or a rollback can prompt for a refresh. It scopes responses to the target
  environment and, for previews, their branch. Set `channel` to a unique,
  stable alias identifier when Git branch metadata is unavailable. The
  initial page and route must use the same channel.
- Production domains and branch aliases can move to a new deployment.
  An individual deployment URL continues serving its original build.
  Use the same origin that users visit for the check. [Vercel deployment URLs](https://vercel.com/docs/deployments/generated-urls)
- The hook uses an ordinary browser request and does not add skew-pinning
  headers or parameters. If your app pins requests using Vercel's `__vdpl`
  cookie, cookie-backed checks can stay on the earlier deployment. A public
  endpoint can use `credentials: "omit"`. The default `"same-origin"` keeps
  cookies available for authenticated endpoints. [Vercel Skew Protection](https://vercel.com/docs/skew-protection#how-it-works)
- Dismissing a deployment hides its prompt for the mounted component. The hook
  can show the prompt again when another deployment becomes active.

## Development

Use Node.js 22 and Bun 1.4.2 for the test environment.

```sh
bun install --frozen-lockfile
npm test
npm pack --dry-run
```

## Frequently asked questions

### Can it detect a redeploy of the same Git commit?

Yes, when Vercel’s deployment ID is available. The library prefers deployment identity, so two deployments of the same commit can be distinguished.

## Releases

The GitHub Actions workflow in `release.yml` publishes when a tag matches the
version in `package.json`. In npm, set the package's GitHub Actions trusted
publisher to owner `Brotsky-LLC`, repository `vercel-deployment-refresh`, and
workflow `release.yml`. Bootstrap a new package with an authenticated first
publish before configuring its trusted publisher.

MIT © Brotsky, LLC
