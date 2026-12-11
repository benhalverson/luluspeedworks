import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CatalogApp } from "../src/storefront/catalog-app";
import { blue, catalogReply } from "./catalog-mcp-fixture";

it("accepts only validated messages from the sandbox window and its current product", async () => {
  vi.mocked(fetch).mockImplementation(async (_, init) =>
    Response.json(catalogReply(JSON.parse(String(init?.body)))),
  );
  render(<CatalogApp id={1} />);
  const frame = await screen.findByTitle<HTMLIFrameElement>(
    "Available colors for Pit tray",
  );
  const child = frame.contentWindow;
  if (!child) throw Error("Missing frame");
  const post = vi.spyOn(child, "postMessage");
  function message(
    data: unknown,
    source: Window | null = child,
    origin = "null",
  ) {
    window.dispatchEvent(
      new window.MessageEvent("message", { source, origin, data }),
    );
  }
  const init = { jsonrpc: "2.0", id: 1, method: "ui/initialize" };
  message(init, null);
  message(init, window);
  message(init, child, "https://example.com");
  message({});
  expect(post).not.toHaveBeenCalled();
  message({ jsonrpc: "2.0", method: "ui/notifications/sandbox-proxy-ready" });
  expect(post.mock.lastCall?.[0]).toMatchObject({
    method: "ui/notifications/sandbox-resource-ready",
    params: { html: expect.stringContaining("Catalog fixture") },
  });
  message(init);
  expect(post.mock.lastCall?.[0]).toMatchObject({
    id: 1,
    result: { hostInfo: { name: "Pit Bench" } },
  });
  message({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  expect(post.mock.lastCall?.[0]).toMatchObject({
    method: "ui/notifications/tool-result",
    params: { structuredContent: { productId: 1 } },
  });
  const selection = (productId: number, filamentId: string) =>
    message({
      ...init,
      method: "ui/update-model-context",
      params: { structuredContent: { productId, filamentId } },
    });
  selection(2, blue);
  selection(1, "unavailable");
  expect(post.mock.lastCall?.[0]).toMatchObject({ error: { code: -32602 } });
  selection(1, blue);
  selection(1, "");
  expect(post.mock.lastCall?.[0]).toMatchObject({ result: {} });
  message({ ...init, method: "tools/call" });
  expect(post.mock.lastCall?.[0]).toMatchObject({ error: { code: -32601 } });
  message({ jsonrpc: "2.0", method: "unexpected/notification" });
});

it.each([
  "wrong product",
  "duplicate filament",
  "missing tool",
  "tool failure",
  "wrong resource",
  "bad correlation",
  "unsupported version",
  "offline",
])("rejects %s before mounting resource HTML", async (failure) => {
  vi.mocked(fetch).mockImplementation(async (_, init) => {
    const request = JSON.parse(String(init?.body));
    const reply = catalogReply(request);
    if (failure === "offline") return Response.json({}, { status: 503 });
    if (failure === "bad correlation") reply.id = 100;
    if (failure === "missing tool" && request.method === "tools/list")
      reply.result = { tools: [] };
    if (failure === "unsupported version" && request.method === "initialize")
      reply.result = { protocolVersion: "unknown" };
    if (failure === "wrong resource" && request.method === "resources/read")
      reply.result = { contents: [] };
    if (
      request.method === "tools/call" &&
      ["wrong product", "duplicate filament", "tool failure"].includes(failure)
    )
      reply.result = {
        isError: failure === "tool failure",
        structuredContent: {
          productId: failure === "wrong product" ? 2 : 1,
          name: "Tray",
          material: "PLA",
          colors: Array(2).fill({ filamentId: blue, color: "Blue" }),
        },
      };
    return Response.json(reply);
  });
  render(<CatalogApp id={1} />);
  await screen.findByText("Available colors could not be loaded.");
  expect(document.querySelector("iframe")).toBeNull();
});

it.each(["success", "failure"])(
  "discards late %s after product change",
  async (mode) => {
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.mocked(fetch).mockImplementation(async (_, init) => {
      const request = JSON.parse(String(init?.body));
      if (request.params?.arguments?.productId === 1) {
        await delayed;
        if (mode === "failure") throw Error("Provider unavailable");
      }
      return Response.json(catalogReply(request));
    });
    const view = render(<CatalogApp key="first" id={1} />);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBe(5));
    view.rerender(<CatalogApp key="second" id={2} />);
    const frame = await screen.findByTitle("Available colors for Pit tray");
    await act(async () => release());
    expect(screen.getByTitle("Available colors for Pit tray")).toBe(frame);
  },
);
