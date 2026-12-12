import {
  type A2uiClientAction,
  type A2uiMessage,
  MessageProcessor,
} from "@a2ui/web_core/v0_9";
import type { QueryClient } from "@tanstack/react-query";
import { createShoppingAgent } from "./agent";
import type { AgentCommerce } from "./agent-commerce";
import { requestSchema } from "./agent-contract";
import type { CatalogSnapshot } from "./api";
import { componentCatalog } from "./catalog";
import {
  categoryNames,
  initialMessages,
  loadingRail,
  surfaceId,
  wireVersion,
} from "./messages";

export type Category = keyof typeof categoryNames;

export function browse(
  snapshot: CatalogSnapshot,
  category: Category,
  page: number,
) {
  const rc = snapshot.categories.filter(
    (item) => item.categoryName.trim().toLowerCase() === "rc parts",
  );
  const pit = snapshot.categories.filter((item) =>
    ["pit tools", "pit stuff"].includes(item.categoryName.trim().toLowerCase()),
  );
  const mappings = category === "all" ? [] : [category === "rc" ? rc : pit];
  const available = mappings.every((mapping) => mapping.length === 1);
  const ids = new Set(mappings.flat().map((item) => item.categoryId));
  const products = available
    ? snapshot.products.filter(
        (product) =>
          category === "all" || product.categoryIds.some((id) => ids.has(id)),
      )
    : [];
  const totalPages = Math.max(1, Math.ceil(products.length / 10));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  return {
    available,
    entries: products.slice((currentPage - 1) * 10, currentPage * 10),
    count: products.length,
    page: currentPage,
    totalPages,
  };
}

const prices = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/**
 * Own the trusted A2UI shell, catalog bindings and one shopping-agent visit.
 * Direct actions invalidate generated guidance; dispose with the mounted view.
 */
export function createCatalogController(
  client: QueryClient,
  onAction: (name: string, context: A2uiClientAction["context"]) => void,
  origin = "https://api.luluspeedworks.com",
  commerce?: AgentCommerce,
) {
  const processor = new MessageProcessor(
    [componentCatalog],
    (action) => {
      if (action.name === "ask-shopping") {
        const request = requestSchema.safeParse(action.context);
        if (request.success) void agent.send(request.data.message);
      } else if (action.name === "cancel-shopping") agent.cancel();
      else {
        interact();
        onAction(action.name, action.context);
      }
    },
    { version: wireVersion },
  );
  processor.processMessages(structuredClone(initialMessages));
  let composed = false;
  let disposed = false;
  let location = "";
  let identity: string | null | undefined;
  const agent = createShoppingAgent(client, origin, {
    commerce: commerce
      ? {
          ...commerce,
          async apply(effects) {
            await commerce.apply(effects);
            if (!disposed) interact();
          },
        }
      : undefined,
    /** Publish agent status without allowing model data to replace shell controls. */
    view(value) {
      processor.processMessages([
        {
          version: wireVersion,
          updateDataModel: {
            surfaceId,
            path: "/agent",
            value: { ...value, active: composed },
          },
        },
      ]);
    },
    /** Apply a validated browse graph atomically, restoring trusted category actions. */
    apply(batch) {
      // Keep direct category navigation in the trusted shell. The server may
      // compose and order the validated browse/focus nodes, never purchase UI.
      const [data, graph] = batch.messages;
      const nodes = graph.updateComponents.components;
      const entries = nodes.filter((node) => node.component === "ProductEntry");
      const optionsOwner =
        nodes
          .filter((node) => node.component === "ProductFocus")
          .find((node) => node.active) ??
        (entries.length === 1 ? entries[0] : undefined);
      processor.processMessages([
        data,
        {
          ...graph,
          updateComponents: {
            ...graph.updateComponents,
            components: [
              ...nodes.map((node) =>
                node.component === "ProductRail"
                  ? {
                      ...node,
                      controls: ["category-all", "category-rc", "category-pit"],
                    }
                  : node === optionsOwner
                    ? { ...node, picker: "catalog-colors" }
                    : node,
              ),
              ...(optionsOwner
                ? [
                    {
                      id: "catalog-colors",
                      component: "ColorPicker",
                      href: optionsOwner.href,
                      run: batch.runId,
                    },
                  ]
                : []),
            ],
          },
        },
      ]);
      composed = true;
    },
  });
  /** Cancel guidance and restore deterministic browsing before a direct action. */
  function interact() {
    const restore = composed;
    composed = false;
    agent.interrupt();
    if (!restore) return;
    for (const message of initialMessages) {
      if ("updateComponents" in message) processor.processMessages([message]);
    }
  }

  function update(
    value: Record<
      string,
      | string
      | boolean
      | {
          name: string;
          description: string;
          image: string;
          price: string;
          href: string;
        }[]
    >,
  ) {
    processor.processMessages([
      ...Object.entries(value).map(
        ([key, value]): A2uiMessage => ({
          version: wireVersion,
          updateDataModel: { surfaceId, path: `/rail/${key}`, value },
        }),
      ),
    ]);
  }

  function publish(
    snapshot: CatalogSnapshot | undefined,
    category: Category,
    page: number,
    status: string,
    failed: boolean,
  ) {
    const selection = {
      all: category === "all",
      rc: category === "rc",
      pit: category === "pit",
    };
    if (!snapshot) {
      update({ ...loadingRail, ...selection, status, retryVisible: failed });
      return;
    }
    const result = browse(snapshot, category, page);
    page = result.page;
    const label = categoryNames[category];
    update({
      ...selection,
      entries: result.entries.map((product) => ({
        href: `/products/${product.id}`,
        name: product.name,
        description: product.description,
        image: product.image,
        price: prices.format(product.price),
      })),
      status: !result.available
        ? `${label} unavailable: required categories are missing or ambiguous.`
        : result.count === 0
          ? `No products in ${label}.`
          : `${label}: ${result.count} products. Page ${page} of ${result.totalPages}.`,
      paging: result.available
        ? `${result.count} results · Page ${page} of ${result.totalPages}`
        : "",
      previousDisabled: page === 1,
      nextDisabled: page === result.totalPages,
      retryVisible: !result.available,
    });
  }

  return {
    surface: processor.model.getSurface(surfaceId),
    identity(next: string | null | undefined) {
      if (next === identity) return;
      identity = next;
      interact();
      agent.reset();
    },
    interact,
    interruptSelection: agent.interrupt,
    /** Invalidate guidance on a route change; same-URL clicks use interact directly. */
    navigate(next: string) {
      if (location === next) return;
      location = next;
      interact();
    },
    publishCart(value: import("./cart-view").CartView) {
      processor.processMessages([
        {
          version: wireVersion,
          updateDataModel: { surfaceId, path: "/cart", value },
        },
      ]);
    },
    publishDetail(value: import("./product").DetailView) {
      processor.processMessages([
        {
          version: wireVersion,
          updateDataModel: { surfaceId, path: "/detail", value },
        },
      ]);
    },
    publish,
    /** Release agent work and renderer subscriptions owned by this mounted controller. */
    dispose() {
      disposed = true;
      agent.dispose();
      processor.model.dispose();
    },
  };
}
