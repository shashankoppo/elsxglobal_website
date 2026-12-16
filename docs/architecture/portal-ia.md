# Portal information architecture

## Route groups

| Group | Path | Audience |
|-------|------|----------|
| `(marketing)` | `/`, `/partners`, `/privacy` | Public brand |
| `(vaulthost)` | `/vaulthost/*` | Product marketing + checkout |
| `(portal)` | `/portal/*` | Authenticated customer / partner / reseller |
| `admin` | `/admin/*` | Staff |

## Personas (portal chrome)

- **Customer** — billing, cloud, support, referrals, usage
- **Partner** — `/portal/partners`, settings
- **Reseller** — `/portal/reseller`
- **Investor / deal** — `/portal/deal-room`, claims data room

Persona switcher: `components/portal/PortalShell.tsx`.  
Module enablement: `lib/apps` + `/portal/manage`.

## Middleware

See `middleware.ts`: session for portal; staff for admin; API guards for cloud/admin.
