# Server-authoritative multiplayer on Cloudflare Durable Objects

Each multiplayer Table runs as one Cloudflare Durable Object that holds the deck, hidden cards and betting state, and sends each player only what that player may see. The frontend stays a static build on GitHub Pages. We rejected a host player's browser running the Table (Supabase Realtime, WebRTC): any client that holds the deck can read hidden cards. We also rejected a self-run Node/Socket.IO server because it adds hosting work without benefit at this scale.

## Consequences

- The game engine must be pure TypeScript with no React, shared by the client (Practice) and the Durable Object (Multiplayer).
- Hand ranking at Showdown must be exact, not the heuristic used for bot decisions.
