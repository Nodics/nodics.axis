# Sales Channels

Axis renders the authorized Store workspace against the discovered Operational
Store connection. Store supplies the current Enterprise's Stores, saved
channels, deployment application choices and each application's supported
channels. It also supplies management permission and presentation. A project
adds application choices through the owner metadata. Transport verification
and code generation stay in the owning backend.

An administrator selects a Store, an available application and a channel, then
names the placement. The application and channel are independent business
selections. Saved channels can be renamed, enabled or disabled. Enabling and
disabling require explicit confirmation. Existing legacy rows remain available
through the same scoped management. Managers can use **Assign application and
channel** on an unassigned legacy channel. This keeps the original channel,
Store, status and checkout selection. Only compatible available placements
are offered. A read-only actor can browse authorized
records. Missing authority, owner or confirmed data leave the workspace unavailable.

Store determines whether a channel can be used for web checkout. One channel per
Store can be selected. Clear the prior channel before selecting a replacement.
A paused channel retains its selection until a manager clears it. The controls
send the exact original record revision. A malformed or uncertain result
requires fresh inspection before another write. Commands run only on explicit
submission and never retry automatically.

The responsive list and forms use shared Axis components. Customer presentation
can reuse the typed client and the same authorized Store connection. Keep
application discovery, scope, permissions, placement and writes with the
[Store contract](https://github.com/Nodics/nodics.ai/tree/main/nodics.commerce/modules/baseCommerce/modules/store/llm/contracts).
Verify extensions with `test/salesChannels/SalesChannelsRoutePage.test.tsx`.
