# Twiggy Genie
A functional food-ordering service with a responsive Genie chat, shared commerce API and authenticated MCP endpoint. Uses the provided 120 restaurants, 3,000 dishes, 40 intents across six Indian cities. No real payments or food delivery.

## Quick start
Requires Node.js 24+ (uses built-in SQLite and Web Crypto).

```sh
npm run build
npm test
npm run eval
npm start
```
Visit http://localhost:3000. Local data persists in twiggy.sqlite (set DB_FILE to override). The Cloudflare Worker deployment uses D1 and the migration in migration.sql. No model key is required.

## Test token and MCP Inspector
```sh
curl -X POST http://localhost:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Copy the returned token. Open MCP Inspector (npx @modelcontextprotocol/inspector), select Streamable HTTP, enter http://localhost:3000/mcp (or the deployed origin followed by /mcp), and set Authorization: Bearer TOKEN. Initialize, list the eight tools, and call search_restaurants. No real payment is processed.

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
Run npm run build && npm run eval. For a deployed origin, use TWIGGY_BASE_URL=https://YOUR-HOST npm run eval. The local eval invokes the actual HTTP request handler with new authenticated users; it verifies profile and cart constraints and tests confirmation before simulated placement. See eval-results.json for per-intent results. No LLM usage is charged.

| Metric | Measured local result |
|---|---:|
| Intents | 40 |
| Task success | 38/40 (95%) |
| Constraint violations | 0 |
| Mean tool calls | 2.38 |
| Mean latency | 6.62 ms |
| Estimated model cost | $0 (deterministic) |

Two sample intents request chicken biryani in Delhi/Pune, where the dataset has no matching open restaurants. Genie safely offers an alternative rather than silently substituting. An earlier spicy request failed because the parser treated “that” as a restaurant marker; requiring a word boundary fixed it. Results represent dataset outcomes, not hidden-test results.

See ARCHITECTURE.md for security and implementation tradeoffs. The planner is deterministic and SSE streams completed tool results and reply chunks; it is not a general-purpose LLM. Real external MCP Inspector verification still needs a client.

## Web pages

- / — homepage, cuisine categories, top restaurants
- /explore — searchable/filterable restaurant discovery
- /restaurant/R001 — restaurant menu with explicit add-to-cart
- /genie — streaming chat with tool traces and live cart
- /cart — review items, preview, confirmation and checkout
- /orders — live tracking and eligible cancellation
- /login, /signup — account authentication
- /profile — address, diet, allergens, budget
- /mcp-info — connection instructions and token access

**Public deployment:** https://twiggy-genie-food.beneficialoffer128.chatgpt.site

The hosting gateway reserves /mcp for its managed MCP integration. For direct external bearer-token clients on the hosted Site, use **https://twiggy-genie-food.beneficialoffer128.chatgpt.site/api/mcp**. The standalone Node server exposes the exact /mcp path required by the brief.
