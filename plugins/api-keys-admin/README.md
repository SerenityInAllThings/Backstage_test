# @internal/plugin-api-keys-admin

Frontend plugin for administering API-key usage across the platform.

- An **API Key Usage** page with two tables: all usage ordered by date, and a
  per-user summary (active key count + last usage).
- A sidebar item visible only to users allowed to access the page (controlled by
  `apiKeysAdmin.access.groups` on the backend; visible to everyone when unset).

The page talks to `@internal/plugin-api-keys-admin-backend` through the frontend
`fetchApi` using `plugin://api-keys-admin/...` URLs.
