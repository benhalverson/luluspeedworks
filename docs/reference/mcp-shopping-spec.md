# Pit Bench MCP shopping

## Customer outcome

A guest on luluspeedworks.com asks for a part, sees the matching catalog item and its available colors, then says “add the blue one.” If one item and color match, the existing Pit Bench bag shows that item in blue with the quantity returned by the commerce API. The guest can make the same selection using the visible controls.

## First milestone

Pit Bench hosts the MCP App on the storefront. The host’s shopping model interprets the request and composes the shopping view using Lulu’s approved A2UI components. The MCP server exposes the existing catalog, selection, and cart operations. Tool calls from the app use those operations directly. A click on an available color can therefore update the selection without another model call.

| Responsibility | Repository | Expected behavior |
| --- | --- | --- |
| Host the shopping view | `luluspeedworks` | Open the MCP App in Pit Bench. Render validated A2UI product cards, color choices, and cart information. Let the customer use chat or direct controls. |
| Supply product facts | `3dprinter-farm` | Return matching catalog items and the currently available colors for a specific item and material. Validate the selection again when adding it. |
| Update the bag | Both | Use the same cart and ownership checks as the existing storefront. Display the API-confirmed result. Preserve guest-cart persistence as it works today. |

MCP Apps supplies the connection between the host, the tool, and its interactive view. A2UI supplies Lulu’s component and data-binding format within that view. The web storefront is the first host for acceptance. Support for another chat client can be evaluated separately.

## Acceptance scenarios

1. **Find a part.** Given a catalog item with two available colors, a guest asks for it by name. Pit Bench shows the matching item and the colors the API currently offers for it.
2. **Add by conversation.** With that item in focus and blue available, the guest says “add the blue one.” With the default quantity of one, the existing bag gains one unit of the exact item and filament. Opening the regular bag shows the same line and quantity.
3. **Add using the controls.** In the same starting state, selecting blue and pressing Add produces the same cart result. Selecting a color by itself leaves the cart quantity unchanged.
4. **Clarify an ambiguous selection.** If two displayed parts have a blue option and neither is in focus, “add the blue one” prompts the guest to identify the part. The cart changes only after the selection is unambiguous.
5. **Handle a changed result.** If blue becomes unavailable before Add, show the current options and leave the bag unchanged. If an add succeeds but its response is lost, use the existing cart recovery behavior so the shopper sees the confirmed quantity once. Existing items remain in the bag.

## Later milestones

**Account and quote.** When the customer asks to check out, connect their Lulu account, use the existing guest-cart handoff, and present the API’s shipping-inclusive quote for the current cart revision.

**Payment and order status.** Once Square Sandbox is configured, let the customer explicitly confirm the reviewed total and continue to Square. A subsequent order-status question reads the payment attempt or order belonging to the signed-in customer.

Temporal is deferred. The browse-and-cart milestone uses the existing commerce operations and can be verified before Square setup.

## References

- [Storefront decision](docs/adr/0003-mcp-shopping-view.md)
- [Existing cart and selection contract](https://github.com/benhalverson/3dprinter-farm/blob/main/docs/shopping-cart-agent.md)
- [Checkout review and order lookup](https://github.com/benhalverson/3dprinter-farm/blob/main/docs/shopping-checkout-agent.md)
- [MCP Apps](https://apps.extensions.modelcontextprotocol.io/api/index.html)
- [Rendering A2UI inside an MCP App](https://a2ui.org/guides/a2ui-in-mcp-apps/)
