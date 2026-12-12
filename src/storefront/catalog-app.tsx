import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { z } from "zod";
import { type CatalogOptions, openCatalogApp } from "./catalog-mcp";
import sandbox from "./catalog-sandbox.html?raw";

export const CatalogSelection = createContext<{
  configurations: Record<number, { color: string }>;
  select(id: number, filamentId: string, direct: boolean): void;
} | null>(null);
const origin =
  import.meta.env.VITE_API_ORIGIN || "https://api.luluspeedworks.com";
const appVersion = "2026-01-26";
// A data URL gives the trusted proxy a unique origin, separate from the shop
// and API, even when the two branches are served from the same local server.
const sandboxUrl = `data:text/html;charset=utf-8,${encodeURIComponent(sandbox)}`;

function ColorFrame({
  html,
  options,
}: {
  html: string;
  options: CatalogOptions;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const selection = useContext(CatalogSelection);
  const saved = selection?.configurations[options.productId]?.color ?? "";
  const color = options.colors.some((option) => option.filamentId === saved)
    ? saved
    : "";
  const initialized = useRef(false);
  useLayoutEffect(() => {
    if (saved !== color) selection?.select(options.productId, "", false);
    if (initialized.current)
      frame.current?.contentWindow?.postMessage(
        {
          jsonrpc: "2.0",
          method: "ui/notifications/tool-result",
          params: {
            content: [],
            structuredContent: { ...options, selectedFilamentId: color },
          },
        },
        "*",
      );
  }, [options, color, saved, selection]);
  useLayoutEffect(() => {
    const receive = (event: MessageEvent) => {
      const child = frame.current?.contentWindow;
      if (!event.source || event.source !== child || event.origin !== "null")
        return;
      const send = (message: object) =>
        child.postMessage({ jsonrpc: "2.0", ...message }, "*");
      const parsed = z
        .object({
          jsonrpc: z.literal("2.0"),
          method: z.string(),
          id: z.union([z.number(), z.string()]).optional(),
          params: z.unknown(),
        })
        .safeParse(event.data);
      if (!parsed.success) return;
      const { method, id, params } = parsed.data;
      if (method === "ui/notifications/sandbox-proxy-ready") {
        send({
          method: "ui/notifications/sandbox-resource-ready",
          params: { html },
        });
      } else if (method === "ui/initialize") {
        send({
          id,
          result: {
            protocolVersion: appVersion,
            hostInfo: { name: "Pit Bench", version: "1.0.0" },
            hostCapabilities: { updateModelContext: {} },
            hostContext: {},
          },
        });
      } else if (method === "ui/notifications/initialized") {
        initialized.current = true;
        send({
          method: "ui/notifications/tool-input",
          params: { arguments: { productId: options.productId } },
        });
        send({
          method: "ui/notifications/tool-result",
          params: {
            content: [],
            structuredContent: { ...options, selectedFilamentId: color },
          },
        });
      } else if (method === "ui/update-model-context") {
        const value = z
          .object({
            structuredContent: z.object({
              productId: z.literal(options.productId),
              filamentId: z.string(),
            }),
          })
          .safeParse(params);
        if (
          value.success &&
          (value.data.structuredContent.filamentId === "" ||
            options.colors.some(
              (color) =>
                color.filamentId === value.data.structuredContent.filamentId,
            ))
        ) {
          selection?.select(
            options.productId,
            value.data.structuredContent.filamentId,
            true,
          );
          send({ id, result: {} });
        } else
          send({ id, error: { code: -32602, message: "Invalid selection" } });
      } else if (id !== undefined)
        send({ id, error: { code: -32601, message: "Unsupported method" } });
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [html, options, selection, color]);
  return (
    <iframe
      ref={frame}
      title={`Available colors for ${options.name}`}
      className="my-3 block h-20 w-full border-0 bg-background scheme-dark"
      sandbox="allow-scripts allow-same-origin"
      src={sandboxUrl}
    />
  );
}

/** Keyed by the host's run and product so late reads cannot replace the current view. */
export function CatalogApp({ id }: { id: number }) {
  const [view, setView] = useState<
    Awaited<ReturnType<typeof openCatalogApp>> | "error"
  >();
  useEffect(() => {
    const abort = new AbortController();
    openCatalogApp(origin, id, abort.signal).then(
      (result) => {
        if (!abort.signal.aborted) setView(result);
      },
      () => {
        if (!abort.signal.aborted) setView("error");
      },
    );
    return () => abort.abort();
  }, [id]);
  if (!view || view === "error")
    return (
      <p role="status">
        {view === "error"
          ? "Available colors could not be loaded."
          : "Loading available colors…"}
      </p>
    );
  return <ColorFrame {...view} />;
}
