# Editable locations

- Offices are real operating locations documented in `lib/locations/registry.ts`
- Agents may update location pages, footer, contact, About, and VaultHost footer copy
- Contact fields (phone/email) must always import from `lib/contact.ts`
- Do not invent street addresses or local DIDs — use corridor-level lines + CONTACT channels
- `tools/contact-guard.mjs` enforces contact normalization in CI
