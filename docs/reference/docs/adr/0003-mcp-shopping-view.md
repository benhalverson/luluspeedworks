# Let the MCP host compose the Lulu shopping view

Pit Bench on luluspeedworks.com is the first MCP host. Customers can find a part and add it to their cart directly on the storefront.

The host’s model composes product cards, color choices, and cart views from Lulu’s approved A2UI components. Lulu’s API supplies catalog data and available colors, and both conversational requests and direct controls use the existing shopping cart. This lets a shopper ask for a comparison or select a color directly while keeping prices and cart contents consistent across both interactions.

The first milestone ends when a guest asks for a part, says “add the blue one,” and sees the correct item, color, and quantity in the existing Pit Bench cart. The MCP view uses the storefront’s existing guest cart and inherits its persistence across tab closure. Checkout and Square setup follow separately.
