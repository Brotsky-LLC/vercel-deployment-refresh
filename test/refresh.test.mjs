import assert from "node:assert/strict";
import { test } from "node:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { DeploymentRefreshNotice, useDeploymentRefresh } from "../dist/index.js";

const originalFetch = globalThis.fetch;
const production = { id: "dpl_current", scope: "production" };
const nextDeployment = { ...production, id: "dpl_new", version: "2.1.0" };

function mount(t, fetcher) {
  const browser = new Window({ url: "https://app.example.com/workspace#tab" });
  Object.assign(globalThis, {
    window: browser,
    document: browser.document,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: fetcher,
  });
  const container = browser.document.createElement("div");
  browser.document.body.append(container);
  const root = createRoot(container);
  t.after(async () => {
    await act(() => root.unmount());
    await browser.happyDOM.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.fetch = originalFetch;
  });
  return { root, container, browser };
}

function hookHarness(t, fetcher) {
  const { root, browser } = mount(t, fetcher);
  let value;
  function Probe(props) {
    value = useDeploymentRefresh(props);
    return null;
  }
  return {
    browser,
    render: (props = {}) => act(() => root.render(createElement(Probe, {
      current: production,
      minCheckGapMs: 0,
      ...props,
    }))),
    focus: () => act(() => browser.dispatchEvent(new browser.Event("focus"))),
    get value() { return value; },
  };
}

test("probes the same origin without caching and rejects mismatched scopes", async (t) => {
  const requests = [];
  let response = { ...nextDeployment, scope: "preview:another-branch" };
  const app = hookHarness(t, async (url, options) => {
    requests.push({ url: url.href, options });
    return Response.json(response);
  });
  await app.render();
  assert.equal(app.value.availableDeployment, null);
  response = nextDeployment;
  await app.focus();
  assert.deepEqual(app.value.availableDeployment, nextDeployment);

  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://app.example.com/api/deployment-version");
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(requests[0].options.credentials, "same-origin");
  assert.equal(requests[0].options.mode, "same-origin");
  assert.equal(requests[0].options.redirect, "error");

  await app.render({ endpoint: "//other.example.com/api/version" });
  await app.focus();
  assert.equal(requests.length, 2);
  assert.equal(app.value.availableDeployment, null);
});

test("ignores invalid responses, dismisses one deployment and surfaces another", async (t) => {
  const rollback = { ...production, id: "dpl_previous" };
  const responses = [
    Response.json(production),
    new Response("<html>Sign in</html>"),
    Response.json(nextDeployment),
    Response.json(nextDeployment),
    Response.json(rollback),
    new Response(null, { status: 503 }),
    Response.json(production),
  ];
  const app = hookHarness(t, async () => responses.shift());
  await app.render();
  assert.equal(app.value.availableDeployment, null);
  await app.focus();
  assert.equal(app.value.availableDeployment, null);
  await app.focus();
  assert.deepEqual(app.value.availableDeployment, nextDeployment);

  await act(() => app.value.dismiss());
  await app.focus();
  assert.equal(app.value.availableDeployment, null);
  await app.focus();
  assert.deepEqual(app.value.availableDeployment, rollback);
  await app.focus();
  assert.deepEqual(app.value.availableDeployment, rollback);
  await app.focus();
  assert.equal(app.value.availableDeployment, null);
});

test("checks when a tab becomes visible, avoids overlap and aborts on disable", async (t) => {
  let releaseRequest;
  let activeSignal;
  let requestCount = 0;
  const app = hookHarness(t, async (_url, options) => {
    requestCount += 1;
    activeSignal = options.signal;
    return new Promise((resolve) => { releaseRequest = resolve; });
  });
  let visibility = "hidden";
  Object.defineProperty(app.browser.document, "visibilityState", { get: () => visibility });

  await app.render();
  await app.focus();
  assert.equal(requestCount, 0);

  visibility = "visible";
  await act(() => app.browser.document.dispatchEvent(new app.browser.Event("visibilitychange")));
  await app.focus();
  assert.equal(requestCount, 1);
  assert.equal(activeSignal.aborted, false);

  await app.render({ enabled: false });
  assert.equal(activeSignal.aborted, true);
  await act(() => releaseRequest(Response.json(nextDeployment)));
  assert.equal(app.value.availableDeployment, null);
});

test("polls a visible tab while the build is known", async (t) => {
  let requests = 0;
  const app = hookHarness(t, async (_url, options) => {
    assert.equal(options.credentials, "omit");
    requests += 1;
    return Response.json(requests === 1 ? production : nextDeployment);
  });
  await app.render({ current: null, pollIntervalMs: 10, credentials: "omit" });
  assert.equal(requests, 0);
  await app.render({ pollIntervalMs: 10, credentials: "omit" });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 60)); });
  assert.ok(requests >= 2);
  assert.deepEqual(app.value.availableDeployment, nextDeployment);
});

test("the notice leaves the page intact until Refresh is clicked", async (t) => {
  const { root, container, browser } = mount(t, async () => Response.json(nextDeployment));
  let reloads = 0;
  Object.defineProperty(browser.location, "reload", { value: () => { reloads += 1; } });

  await act(() => root.render(createElement(DeploymentRefreshNotice, { current: production })));
  assert.equal(container.querySelector("[role=status]").textContent, "A new version is available.");
  const buttons = [...container.querySelectorAll("button")];
  assert.deepEqual(buttons.map((button) => button.textContent), ["Refresh", "Later"]);
  assert.equal(reloads, 0);

  await act(() => buttons[0].click());
  assert.equal(reloads, 1);
  await act(() => buttons[1].click());
  assert.equal(container.querySelector("[role=status]"), null);
  assert.equal(reloads, 1);
});
