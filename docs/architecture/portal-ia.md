# Portal information architecture

## Route groups

| Group | Path | Audience |
|-------|------|----------|
| `(marketing)` | `/`, `/partners`, `/privacy` | Public brand |
| `(vaulthost)` | `/vaulthost/*` | Product marketing + checkout |
| `(portal)` | `/portal/*` | Authenticated customer / partner / reseller |
| `admin` | `/admin/*` | Staff |

## Personas (portal chrome)

- **Customer** — billing, cloud, support, referrals, usage; may see **reseller brand chrome** when linked
- **Partner** — `/portal/partners`, settings (brand kit mirrors to reseller)
- **Reseller** — `/portal/reseller` (finance + brand kit)
- **Investor / deal** — `/portal/deal-room`, claims data room

Persona switcher: `components/portal/PortalShell.tsx`.  
Platform app directory: `lib/apps` + `/portal/manage`.  
Catalog entitlements: `/portal/marketplace` (Enable module — not package download).  
VPS panel stacks: `/portal/deploy` (Queue panel stack — SSH command on owned service).  
Brand chrome: `lib/reseller/brandContext.ts` + `GET /api/portal/brand` → `layout-client.tsx`.

## Honesty split (do not conflate)

| Surface | What it does | What it does not |
|---------|--------------|------------------|
| Modules | Upsert `marketplace_installs` entitlement | Download/install packages |
| Queue panel stack | Save SSH install command on a service | Enable App Store modules |
| Brand chrome | Logo/name/color in portal shell | Custom domain / MoR checkout |

## Middleware

See `middleware.ts`: session for portal; staff for admin; API guards for cloud/admin.
