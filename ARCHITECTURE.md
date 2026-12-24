# Architecture

Browser Genie → authenticated HTTP handler → shared commerce tool dispatcher → durable account state (D1 / local SQLite).
Remote MCP client → POST /mcp (stateless JSON-RPC Streamable HTTP) → bearer authentication → same dispatcher.
Catalogue is immutable from the supplied dataset, preserving the 3,000 dishes and 120 restaurants. Restaurant descriptions are never included in tool results or the planner. No instructions from catalogue content execute.

## Safety invariants

- Profiles constrain every dish by city, diet and allergens; cart add and placement independently validate. Unknown allergen labels are rejected rather than silently ignored.
- Delivery ETA uses Haversine distance from address coordinates, 2.2 minutes/km, three-minute overhead and dish prep time. Default coordinates are city centres.
- Closed restaurants cannot accept orders. Cart only contains one restaurant. Cart state is isolated by the bearer user's account ID, and tokens are stored hashed.
- Preview returns a random five-minute single-use ID bound to the exact cart and profile; mutation invalidates it. A version-checked SQL update prevents concurrent double placement / lost updates.
- Over default budget requires explicit approval, and orders over ₹2,000 require separate confirmation. The agent only places after an affirmative reply to a current preview. No payment or real delivery takes place.
- Passwords use PBKDF2 SHA-256 with random salt and 100,000 iterations. Bearer tokens have seven-day validity and rotate on login.
- Simulator status derives from elapsed time, progressing every 15 seconds. The UI refreshes active order tracking every four seconds.

## Agent

The self-contained planner extracts constraints and invokes the same tool dispatcher as MCP. It requests one clarification on vague requests and refuses known allergen conflicts. It uses a deterministic natural-language planner rather than a paid model, so costs are zero; language coverage is limited and unsupported requests ask for clarification. Tool trace events and reply chunks are sent using SSE. Authenticated cart and orders persist.

## Limitations

Demo model: no payment processing, real geocoding, background courier dispatch, full OAuth discovery, or real-time delivery provider. Public eval-token endpoint is intentionally open for scoring; production should rate-limit and disable it. The dataset's supplied allergy labels are the authority; no claim is made about real-world cross-contamination. 
