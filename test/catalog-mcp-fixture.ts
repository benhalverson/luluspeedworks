const uri = "ui://lulu/catalog/colors.html";
export const blue = "11111111-1111-4111-8111-111111111111";
export const red = "22222222-2222-4222-8222-222222222222";

export function catalogReply(
  request: {
    method: string;
    id?: number;
    params?: { arguments?: { productId: number } };
  },
  name = "Pit tray",
) {
  const productId = request.params?.arguments?.productId;
  const replies: Record<string, object> = {
    initialize: { protocolVersion: "2025-11-25" },
    "tools/list": {
      tools: [
        { name: "catalog_search" },
        { name: "selection_options", _meta: { ui: { resourceUri: uri } } },
      ],
    },
    "resources/read": {
      contents: [
        {
          uri,
          mimeType: "text/html;profile=mcp-app",
          text: "<title>Catalog fixture</title>",
        },
      ],
    },
    "tools/call": {
      structuredContent: {
        productId,
        name,
        material: "PLA",
        colors: [
          { filamentId: blue, color: "Blue" },
          { filamentId: red, color: "Red" },
        ],
      },
    },
  };
  return { jsonrpc: "2.0", id: request.id, result: replies[request.method] };
}
