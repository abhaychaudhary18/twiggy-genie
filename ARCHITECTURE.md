# Architecture

Browser Genie → authenticated HTTP handler → shared commerce tool dispatcher → durable account state (D1 / local SQLite).
Remote MCP client → POST /mcp (standalone) or /api/mcp (managed hosted demo, raw bearer) → bearer authentication → same dispatcher. The managed hosting gateway reserves /mcp for platform OAuth; identities there get isolated default profiles.
Catalogue is immutable from the supplied dataset, preserving the 3,000 dishes and 120 restaurants. Restaurant descriptions are never included in tool results or the planner. No instructions from catalogue content execute.

## Safety invariants

- Profiles constrain every dish by city, diet and allergens; cart add and placement independently validate. Unknown allergen labels are rejected rather than silently ignored.
- Delivery ETA uses Haversine distance from address coordinates, 2.2 minutes/km, three-minute overhead and dish prep time. Default coordinates are city centres.
- Closed restaurants cannot accept orders. Cart only contains one restaurant. Cart state is isolated by the bearer user's account ID, and tokens are stored hashed.
- Preview returns a random five-minute single-use ID bound to the exact cart and profile; mutation invalidates it. A version-checked SQL update prevents concurrent double placement / lost updates.
- Over default budget requires explicit approval, and orders over ₹2,000 require separate confirmation. The agent only places after an affirmative reply to a current preview. No payment or real delivery takes place.
- Passwords use PBKDF2 SHA-256 with random salt and 100,000 iterations. Bearer tokens have 30-day inactivity expiry, renew near expiry, and rotate on login.
- Simulator status derives from elapsed time, progressing every 15 seconds. The UI refreshes active order tracking every four seconds.

## Agent

The hybrid agent invokes Gemini through a server-only function-calling planner to extract food, quantity, and constraints. The only model tools are search intent and clarification; it cannot mutate cart or place orders directly. A deterministic parser merges constraints conservatively before dispatching the same commerce tools used by MCP. Confirmation (including high-value and over-budget approval), cart revision, user isolation and safety checks are enforced in code. Restaurant descriptions never enter the model context. An atomic database quota caps model requests at 100 per UTC day; model errors, quota exhaustion, and unsupported output fall back to deterministic planning. Tool trace events and reply chunks are sent using SSE. Authenticated cart and orders persist.

## Limitations

Demo model: no payment processing, real geocoding, background courier dispatch, standalone OAuth discovery, or real-time delivery provider. Public eval-token endpoint is intentionally open for scoring; production should rate-limit and disable it. The dataset's supplied allergy labels are the authority; no claim is made about real-world cross-contamination. 
