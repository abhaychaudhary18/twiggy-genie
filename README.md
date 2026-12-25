# Twiggy Genie

**Latest source:** [Twiggy-Genie.zip](./Twiggy-Genie.zip) contains the complete, portable source tree, original dataset and image assets. The root npm scripts automatically unpack the archive and install project dependencies on the first run (requires Node 24+ on Windows, macOS or Linux). Alternatively, extract it manually and run the Quick Start inside the extracted `twiggy-genie` directory. The individual root source files are for convenient review.

A functional food-ordering service with a responsive Genie chat, shared commerce API and authenticated MCP endpoint. Uses the provided 120 restaurants, 3,000 dishes, 40 intents across six Indian cities. No real payments or food delivery. The live Gemini function call was verified with a two-paratha order preview (₹456), and placement succeeded only after explicit yes. The native OAuth MCP view_cart tool also responded successfully.

## Quick start
Requires Node.js 24+ (uses built-in SQLite and Web Crypto).

```sh
npm ci
npm run build
npm test
npm run test:mcp
npm run test:model
npm run eval
npm start
```
Visit http://localhost:3000. Local data persists in twiggy.sqlite (set DB_FILE to override). The Cloudflare Worker deployment uses D1 and the migration in drizzle/. A model key is optional; deterministic fallback remains available. Configure server-only environment variables (never commit a key): `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite`, `GEMINI_DAILY_LIMIT=100` (UTC day). Start with `node --env-file=.env scripts/local.mjs` or export the variables before starting.

## Test token and MCP Inspector
```sh
curl -X POST http://localhost:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Copy the returned token. Open MCP Inspector (npx @modelcontextprotocol/inspector), select Streamable HTTP, enter http://localhost:3000/mcp (for the public hosted demo use the /api/mcp path below), and set Authorization: Bearer TOKEN. Initialize, list the eight tools, and call search_restaurants. No real payment is processed.

```sh
curl http://localhost:3000/mcp -X POST -H 'Authorization: Bearer TOKEN' \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.
Use `preview_order` to generate a five-minute confirmation_id, show the exact total, wait for approval, then use `place_order` with that ID. For totals above ₹2,000, ask once more and pass confirm_high_value=true. For sums over the profile budget, explicit confirm_over_budget=true is required. IDs are single-use, cart/profile-bound and scoped to the bearer user.

## API
| Route | Method | Purpose |
|---|---|---|
| /api/eval/token | POST | Fresh eval user with profile |
| /api/auth/signup | POST | Email/password/profile |
| /api/auth/login | POST | Return rotated bearer |
| /api/me | GET | Profile, cart, orders |
| /api/profile | PATCH | Update diet, allergens, city, address, budget |
| /api/restaurants | GET | Safe restaurant search |
| /api/menu/:id | GET | Safe menu |
| /api/tools/:name | POST | Shared tool operation |
| /api/orders | GET | Current order statuses |
| /api/chat | POST | Chat (JSON or text/event-stream) |
| /mcp | POST | Stateless MCP JSON-RPC |
| /health | GET | Runtime health |

## Evaluation
Run npm run build && npm run eval. For a deployed origin, use TWIGGY_BASE_URL=https://YOUR-HOST npm run eval. The local eval invokes the actual HTTP request handler with new authenticated users; it verifies profile and cart constraints and tests confirmation before simulated placement. See eval-results.json for per-intent results. The reproducible local benchmark uses deterministic mode and no LLM usage. Remote evaluations report model calls, input/output tokens, fallback count and estimated cost when you supply provider rates via GEMINI_INPUT_USD_PER_MILLION and GEMINI_OUTPUT_USD_PER_MILLION; absent rates produce null, not a fabricated cost.

| Metric | Measured local result |
|---|---:|
| Intents | 40 |
| Task success | 38/40 (95%) |
| Constraint violations | 0 |
| Mean tool calls | 2.38 |
| Mean latency | 5.79 ms |
| Estimated model cost | $0 (deterministic) |

Two sample intents request chicken biryani in Delhi/Pune, where the dataset has no matching open restaurants. Genie safely offers an alternative rather than silently substituting. An earlier spicy request failed because the parser treated “that” as a restaurant marker; requiring a word boundary fixed it. Results represent dataset outcomes, not hidden-test results.

See ARCHITECTURE.md for security and implementation tradeoffs. The hybrid planner uses Gemini function calling when configured, with deterministic validation and fallback. SSE streams completed tool results and reply chunks. The official MCP TypeScript SDK integration test passed locally and against the live hosted /api/mcp endpoint and connects over actual Streamable HTTP, checks all eight typed tools, diet/allergen and budget rejection, cross-account isolation, replay rejection, placement and tracking. Run npm run test:mcp or TWIGGY_BASE_URL=https://twiggy-genie-food.beneficialoffer128.chatgpt.site TWIGGY_MCP_PATH=/api/mcp npm run test:mcp. The hosted gateway owns /mcp; the standalone server accepts the required exact path.

## Web pages

- / — public homepage and automatic food carousel
- /dashboard — signed-in dashboard and nearby demo restaurants
- /explore — searchable/filterable demo restaurant discovery with distinct illustrative restaurant photos
- /real-food — verified direct external ordering links for real restaurants, cafés, bakeries and hotel dining
- /restaurant/R001 — restaurant menu with explicit add-to-cart
- /genie — streaming chat with tool traces, live cart and editable voice commands
- /cart — review items, select a simulated payment method, preview, confirmation and checkout
- /orders — live tracking and eligible cancellation
- /login, /signup — account authentication
- /profile — address, diet, allergens, budget
- /mcp-info — connection instructions and token access

**Public deployment:** https://twiggy-genie-food.beneficialoffer128.chatgpt.site

The hosting gateway reserves /mcp for its managed OAuth MCP integration (separate isolated default profile per authenticated platform identity). For direct external bearer-token clients on the hosted Site, use **https://twiggy-genie-food.beneficialoffer128.chatgpt.site/api/mcp**. The standalone Node server exposes the exact /mcp path required by the brief.

## Payment and real restaurants

Twiggy does not process real charges or transmit orders to real merchants. The hackathon dataset remains the demo catalogue. The checkout offers simulated UPI, card, and COD, with no payment credentials collected. The selected method is bound to the server-side preview and recorded with the simulated order, including payment status and a demo reference. Run `node scripts/check-payment.mjs` after building.

The real-food page links to independent official ordering websites (Domino’s, Pizza Hut, KFC, Theobroma, Bikanervala, Qmin, Faasos on EatSure, and McDelivery West & South). These are not Twiggy merchant partnerships; ordering, current menus, service availability, payment, and real tracking occur externally. No saved user profile is transferred. Restaurant and dish photographs are AI-generated illustrative photography and not verified photographs of the merchants or menu items.

## Voice ordering and returning sessions

Sign up once with your city, budget, dietary preferences and optional allergens. The same browser stores an account bearer token locally and returns to Genie instead of asking for login again. Account sessions expire after 30 days of inactivity; active sessions renew near expiry. Sign out revokes the token. Clearing browser storage or rotating the token by signing in elsewhere requires signing in again.

Genie greets signed-in users on arrival. Start voice chat to opt in to turn-based browser speech recognition and spoken replies. Final speech automatically sends the message, but interim speech never submits. Genie stops listening while speaking and waits for explicit confirmation after a cart preview; high-value confirmations remain required. Say “Place order” to confirm, or “End voice chat” to stop. The microphone button also supports manual editable dictation. Microphone and speech playback support depend on the browser, OS, network, permissions and available voices. Real microphone audio was not tested in the automated checks.

Genie recognizes names across the supplied catalogue, not merely a hard-coded short list. Garlic bread is absent from the supplied data; Genie explains this and suggests safe available alternatives without ordering a substitute. All commerce and payment simulation remains local to Twiggy.

Run `npm run build && node scripts/check-voice.mjs && node scripts/check-conversation.mjs` for the mocked speech lifecycle, reply sequencing, stale confirmation rejection, end-to-end confirmation, and account tests. The local deterministic eval remains at 38/40 with zero detected constraint violations.
