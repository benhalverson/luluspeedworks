import { A2uiSurface, createComponentImplementation } from "@a2ui/react/v0_9";
import { Catalog, CommonSchemas, MessageProcessor } from "@a2ui/web_core/v0_9";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { ColorOption } from "../src/storefront/color-option";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "../src/styles.css";

const optionsSchema = z.object({
  productId: z.number().int().positive(),
  material: z.string().min(1),
  selectedFilamentId: z.string().optional(),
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
      (rows) => new Set(rows.map((row) => row.filamentId)).size === rows.length,
    ),
});
let options: z.infer<typeof optionsSchema> | undefined;
let nextId = 2;
const send = (message: object) =>
  parent.postMessage({ jsonrpc: "2.0", ...message }, "*");
const picker = createComponentImplementation(
  {
    name: "ColorPicker",
    schema: z.object({
      colors: CommonSchemas.ChildList,
      selected: CommonSchemas.DynamicString,
      status: CommonSchemas.DynamicString,
      disabled: CommonSchemas.DynamicBoolean,
    }),
  },
  ({ props, buildChild }) => (
    <div className="grid gap-1.5 px-1 py-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label className="shrink-0 font-semibold" htmlFor="available-color">
          Available colors
        </label>
        <span
          role="status"
          className="text-right text-xs text-muted-foreground"
        >
          {props.status}
        </span>
      </div>
      <select
        id="available-color"
        className="h-11 w-full min-w-0 rounded border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        disabled={props.disabled}
        value={props.selected}
        onChange={(event) => {
          if (!options) return;
          const filamentId = event.currentTarget.value;
          update(options, filamentId);
          send({
            id: nextId++,
            method: "ui/update-model-context",
            params: {
              structuredContent: { productId: options.productId, filamentId },
            },
          });
        }}
      >
        <option value="">Choose a color</option>
        {props.colors.map((child) =>
          typeof child === "string"
            ? buildChild(child)
            : buildChild(child.id, child.basePath),
        )}
      </select>
    </div>
  ),
);
const catalog = new Catalog("https://luluspeedworks.com/catalog/colors/v1", [
  picker,
  ColorOption,
]);
const processor = new MessageProcessor([catalog], () => {});
const surfaceId = "colors";
const version = "v0.9.1";
processor.processMessages([
  { version, createSurface: { surfaceId, catalogId: catalog.id } },
  {
    version,
    updateComponents: {
      surfaceId,
      components: [
        {
          id: "root",
          component: "ColorPicker",
          colors: { componentId: "option", path: "/colors" },
          selected: { path: "/selected" },
          status: { path: "/status" },
          disabled: { path: "/disabled" },
        },
        {
          id: "option",
          component: "ColorOption",
          value: { path: "value" },
          label: { path: "label" },
        },
      ],
    },
  },
]);
function update(view: typeof options, selected = "") {
  processor.processMessages([
    {
      version,
      updateDataModel: {
        surfaceId,
        path: "/",
        value: {
          colors:
            view?.colors.map((row) => ({
              value: row.filamentId,
              label:
                row.name && row.name !== row.color
                  ? row.color + " — " + row.name
                  : row.color,
            })) ?? [],
          selected,
          disabled: !view?.colors.length,
          status: view
            ? view.colors.length
              ? view.material
              : "No available colors for " + view.material
            : "Available colors could not be loaded.",
        },
      },
    },
  ]);
}
update(undefined);
createRoot(document.getElementById("picker")!).render(
  <A2uiSurface surface={processor.model.getSurface(surfaceId)!} />,
);
addEventListener("message", (event) => {
  if (event.source !== parent || event.data?.jsonrpc !== "2.0") return;
  const m = event.data;
  if (m.id === 1 && m.result) send({ method: "ui/notifications/initialized" });
  if (m.method !== "ui/notifications/tool-result") return;
  const result = optionsSchema.safeParse(m.params?.structuredContent);
  options = !m.params?.isError && result.success ? result.data : undefined;
  update(options, options?.selectedFilamentId);
});
send({
  id: 1,
  method: "ui/initialize",
  params: {
    appInfo: { name: "Lulu catalog", version: "1.0.0" },
    appCapabilities: {},
    protocolVersion: "2026-01-26",
  },
});
