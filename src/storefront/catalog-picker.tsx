import { createComponentImplementation } from "@a2ui/react/v0_9";
import { CommonSchemas } from "@a2ui/web_core/v0_9";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { z } from "zod";
import { type CatalogOptions, readCatalogOptions } from "./catalog-mcp";
import { ColorField } from "./color-field";

export const CatalogSelection = createContext<{
  configurations: Record<number, { color: string }>;
  select(id: number, filamentId: string, direct: boolean): void;
} | null>(null);
const origin =
  import.meta.env.VITE_API_ORIGIN || "https://api.luluspeedworks.com";

export function CatalogPicker({ id }: { id: number }) {
  const [options, setOptions] = useState<CatalogOptions | "error">();
  const selection = useContext(CatalogSelection);
  const saved = selection?.configurations[id]?.color ?? "";
  useEffect(() => {
    const abort = new AbortController();
    readCatalogOptions(origin, id, abort.signal).then(
      (view) => {
        if (!abort.signal.aborted) setOptions(view);
      },
      () => {
        if (!abort.signal.aborted) setOptions("error");
      },
    );
    return () => abort.abort();
  }, [id]);
  const ready = options && options !== "error";
  const withdrawn =
    ready &&
    saved !== "" &&
    !options.colors.some((row) => row.filamentId === saved);
  useLayoutEffect(() => {
    if (selection && withdrawn) selection.select(id, "", false);
  }, [id, selection, withdrawn]);
  if (!ready)
    return (
      <p role="status">
        {options === "error"
          ? "Available colors could not be loaded."
          : "Loading available colors…"}
      </p>
    );
  return (
    <ColorField
      value={withdrawn ? "" : saved}
      disabled={!options.colors.length}
      status={
        options.colors.length
          ? options.material
          : `No available colors for ${options.material}`
      }
      onChange={(value) => selection?.select(id, value, true)}
    >
      {options.colors.map((row) => (
        <option key={row.filamentId} value={row.filamentId}>
          {row.name && row.name !== row.color
            ? `${row.color} — ${row.name}`
            : row.color}
        </option>
      ))}
    </ColorField>
  );
}

export const ColorPicker = createComponentImplementation(
  {
    name: "ColorPicker",
    schema: z.object({ run: z.string(), href: CommonSchemas.DynamicString }),
  },
  ({ props }) => (
    <CatalogPicker
      key={props.run + props.href}
      id={Number(props.href.split("/").pop())}
    />
  ),
);
