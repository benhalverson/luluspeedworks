import { z } from "zod";

const uri = "ui://lulu/catalog/colors.html";
const mimeType = "text/html;profile=mcp-app";
const version = "2025-11-25";
const productId = z.number().int().positive().safe();
const optionsSchema = z.object({
  productId,
  material: z.string().min(1),
  name: z.string(),
  colors: z
    .array(
      z.object({
        filamentId: z.string().uuid(),
        color: z.string().trim().min(1),
        name: z.string().trim().min(1).optional(),
      }),
    )
    .max(512)
    .refine(
      (colors) =>
        new Set(colors.map((color) => color.filamentId)).size === colors.length,
    ),
});
export type CatalogOptions = z.infer<typeof optionsSchema>;

/** Pit Bench uses the public, stateless JSON transport on Lulu's API Worker. */
export async function openCatalogApp(
  origin: string,
  id: number,
  signal: AbortSignal,
) {
  const url = new URL("/mcp", origin);
  let sequence = 0;
  const post = async (message: object) => {
    const response = await fetch(url, {
      method: "POST",
      signal,
      credentials: "omit",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": version,
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...message }),
    });
    if (!response.ok) throw Error("Catalog connection unavailable");
    return response;
  };
  async function rpc(method: string, params: object) {
    const id = ++sequence;
    const response = await post({ id, method, params });
    return z
      .object({
        jsonrpc: z.literal("2.0"),
        id: z.literal(id),
        result: z.object({}).passthrough(),
      })
      .parse(await response.json()).result;
  }
  const init = await rpc("initialize", {
    protocolVersion: version,
    clientInfo: { name: "Pit Bench", version: "1.0.0" },
    capabilities: {
      extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [mimeType] } },
    },
  });
  z.literal(version).parse(init.protocolVersion);
  await post({ method: "notifications/initialized" });
  const discovery = await rpc("tools/list", {});
  const tool = z
    .array(z.object({ name: z.string(), _meta: z.unknown() }))
    .parse(discovery.tools)
    .find((tool) => tool.name === "selection_options");
  z.object({ ui: z.object({ resourceUri: z.literal(uri) }) }).parse(
    tool?._meta,
  );
  const [resource, result] = await Promise.all([
    rpc("resources/read", { uri }),
    rpc("tools/call", {
      name: "selection_options",
      arguments: { productId: id },
    }),
  ]);
  const [document] = z
    .tuple([
      z.object({
        uri: z.literal(uri),
        mimeType: z.literal(mimeType),
        text: z.string().min(1).max(1_048_576),
      }),
    ])
    .parse(resource.contents);
  const options = optionsSchema.extend({ productId: z.literal(id) }).parse(
    z
      .object({
        isError: z.literal(false).optional(),
        structuredContent: z.unknown(),
      })
      .parse(result).structuredContent,
  );
  return { html: document.text, options };
}
