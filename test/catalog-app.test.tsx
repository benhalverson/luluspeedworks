import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CatalogPicker } from "../src/storefront/catalog-picker";
import { blue, catalogReply } from "./catalog-mcp-fixture";

it.each([false, true])(
  "renders structured choices in the storefront (empty %s)",
  async (empty) => {
    const methods: string[] = [];
    vi.mocked(fetch).mockImplementation(async (_, init) => {
      const request = JSON.parse(String(init?.body));
      methods.push(request.method);
      const reply = catalogReply(request);
      if (request.method === "tools/call")
        reply.result = {
          structuredContent: {
            productId: 1,
            material: "PLA",
            name: "Pit tray",
            colors: empty
              ? []
              : [{ filamentId: blue, color: "Blue", name: "Ocean" }],
          },
        };
      return Response.json(reply);
    });
    render(<CatalogPicker id={1} />);
    const picker = await screen.findByRole("combobox", {
      name: "Available colors",
    });
    expect(document.querySelector("iframe")).toBeNull();
    expect(methods).toEqual([
      "initialize",
      "notifications/initialized",
      "tools/list",
      "tools/call",
    ]);
    if (empty) {
      expect(picker).toBeDisabled();
      expect(screen.getByRole("status")).toHaveTextContent(
        "No available colors for PLA",
      );
    } else {
      expect(screen.getByRole("option", { name: "Blue — Ocean" })).toHaveValue(
        blue,
      );
      fireEvent.change(picker, { target: { value: blue } });
    }
  },
);

it.each([
  "wrong product",
  "duplicate filament",
  "missing tool",
  "tool failure",
  "bad correlation",
  "unsupported version",
  "offline",
])("rejects %s before rendering choices", async (failure) => {
  vi.mocked(fetch).mockImplementation(async (_, init) => {
    const request = JSON.parse(String(init?.body));
    const reply = catalogReply(request);
    if (failure === "offline") return Response.json({}, { status: 503 });
    if (failure === "bad correlation") reply.id = 100;
    if (failure === "missing tool" && request.method === "tools/list")
      reply.result = { tools: [] };
    if (failure === "unsupported version" && request.method === "initialize")
      reply.result = { protocolVersion: "unknown" };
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
          colors: Array(failure === "duplicate filament" ? 2 : 1).fill({
            filamentId: blue,
            color: "Blue",
          }),
        },
      };
    return Response.json(reply);
  });
  render(<CatalogPicker id={1} />);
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
    const view = render(<CatalogPicker key="first" id={1} />);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBe(4));
    view.rerender(<CatalogPicker key="second" id={2} />);
    const picker = await screen.findByRole("combobox", {
      name: "Available colors",
    });
    await act(async () => release());
    expect(screen.getByRole("combobox", { name: "Available colors" })).toBe(
      picker,
    );
  },
);
