import assert from "node:assert/strict";
import test from "node:test";
import {
  deploymentIdentityResponse,
  getVercelDeploymentIdentity,
} from "../dist/server.js";

test("production uses a stable scope across branches and deployment IDs", () => {
  const env = { VERCEL_ENV: "production" };
  const loaded = getVercelDeploymentIdentity({
    ...env,
    VERCEL_DEPLOYMENT_ID: "dpl_first",
    VERCEL_GIT_COMMIT_REF: "main",
  });
  const promoted = getVercelDeploymentIdentity(
    { ...env, VERCEL_DEPLOYMENT_ID: "dpl_second", VERCEL_GIT_COMMIT_REF: "release" },
    { version: "1.2.3" },
  );

  assert.deepEqual(loaded, { id: "dpl_first", scope: "production" });
  assert.deepEqual(promoted, { id: "dpl_second", scope: "production", version: "1.2.3" });
});

test("preview uses the branch and custom environments can supply a channel", () => {
  const env = {
    VERCEL_DEPLOYMENT_ID: "dpl_branch",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "feature/new-report",
  };
  assert.equal(getVercelDeploymentIdentity(env)?.scope, "preview:feature/new-report");
  assert.equal(
    getVercelDeploymentIdentity(
      { ...env, VERCEL_TARGET_ENV: "staging" },
      { channel: "staff" },
    )?.scope,
    "staging:staff",
  );
});

test("missing identifiers, development, and preview without a channel yield no identity", () => {
  assert.equal(getVercelDeploymentIdentity({ VERCEL_ENV: "production" }), null);
  assert.equal(getVercelDeploymentIdentity({ VERCEL_DEPLOYMENT_ID: "dpl_example" }), null);
  assert.equal(
    getVercelDeploymentIdentity({ VERCEL_DEPLOYMENT_ID: "dpl_example", VERCEL_ENV: "development" }),
    null,
  );
  assert.equal(
    getVercelDeploymentIdentity({ VERCEL_DEPLOYMENT_ID: "dpl_example", VERCEL_ENV: "preview" }),
    null,
  );
});

test("both endpoint responses disable browser and CDN caching", async () => {
  const identity = { id: "dpl_active", scope: "production" };
  const active = deploymentIdentityResponse(identity);
  const inactive = deploymentIdentityResponse(null);

  assert.equal(active.status, 200);
  assert.match(active.headers.get("Content-Type"), /^application\/json/);
  assert.deepEqual(await active.json(), identity);
  assert.equal(inactive.status, 204);
  assert.equal(await inactive.text(), "");
  for (const response of [active, inactive]) {
    for (const header of ["Cache-Control", "CDN-Cache-Control", "Vercel-CDN-Cache-Control"]) {
      assert.equal(response.headers.get(header), "no-store");
    }
  }
});
