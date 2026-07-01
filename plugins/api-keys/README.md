# @internal/plugin-api-keys

Frontend plugin for users to manage their programmatic API keys.

- Adds an **API Keys** page where a user can create, view and revoke their key
  pairs. A newly created secret is shown exactly once.
- Adds a sidebar item that is only visible to users allowed to access the page
  (controlled by `apiKeys.access.groups` on the backend; visible to everyone
  when unset).

The page and sidebar item talk to `@internal/plugin-api-keys-backend` through the
frontend `fetchApi` using `plugin://api-keys/...` URLs.
