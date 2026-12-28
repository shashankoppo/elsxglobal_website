import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import {
  acceptInvite,
  assertActiveReseller,
  createInvite,
  getConsoleSnapshot,
  getResellerByUserId,
  ledgerToCsv,
  linkCustomerByEmail,
  previewInvite,
  recordStaffPayout,
  revokeInvite,
  unlinkCustomer,
} from '@/lib/modules/reseller/service';
import { emitResellerInviteMail, resellerInvitePath } from '@/lib/modules/reseller/invite-mail';
import { mintResellerKey, revokeResellerKey, type ResellerKeyKind } from '@/lib/modules/reseller/keys';
import { presentResellerCommerce } from '@/lib/modules/reseller/tax-presentation';
import {
  beginIdempotent,
  finishIdempotent,
  requireIdempotencyKey,
} from '@/lib/modules/intelligence/idempotency';

export const dynamic = 'force-dynamic';

function domainErrorResponse(e: unknown) {
  if (e instanceof DomainError) {
    const problem = problemFromDomainError(e);
    return NextResponse.json({ ...problem, error: problem.detail }, { status: e.status });
  }
  return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
}

async function ownReseller() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const admin = createServiceClient();
  const reseller = await getResellerByUserId(admin, data.user.id);
  return { user: data.user, admin, reseller };
}

async function withIdempotency(
  request: Request,
  admin: ReturnType<typeof createServiceClient>,
  scope: string,
  payload: unknown,
  run: () => Promise<{ status: number; body: unknown }>
) {
  const rawKey = requireIdempotencyKey(request.headers.get('idempotency-key'));
  const begun = await beginIdempotent(admin, { scope, rawKey, payload });
  if (begun.hit) {
    return NextResponse.json(begun.body, { status: begun.status });
  }
  const result = await run();
  await finishIdempotent(admin, {
    scope,
    keyHash: begun.keyHash,
    status: result.status,
    body: result.body,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function GET(request: Request) {
  try {
    const ctx = await ownReseller();
    if ('error' in ctx && ctx.error) return ctx.error;
    if (!ctx.reseller) {
      return NextResponse.json({
        reseller: null,
        customers: [],
        orders: [],
        ledger: [],
        payouts: [],
        invites: [],
      });
    }
    if (ctx.reseller.status !== 'active' || (ctx.reseller.license && ctx.reseller.license.allowed !== true)) {
      return NextResponse.json({
        reseller: ctx.reseller,
        customers: [],
        orders: [],
        ledger: [],
        payouts: [],
        invites: [],
        blocked: true,
        commerce: presentResellerCommerce(ctx.reseller),
      });
    }

    const url = new URL(request.url);
    if (url.searchParams.get('export') === 'ledger') {
      const snap = await getConsoleSnapshot(ctx.admin, ctx.reseller);
      const csv = ledgerToCsv(snap.ledger);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="reseller-ledger-${ctx.reseller.id}.csv"`,
        },
      });
    }

    if (url.searchParams.get('export') === 'statement') {
      const { buildResellerStatement, statementToCsv } = await import('@/lib/modules/reseller/statements');
      const statement = await buildResellerStatement(ctx.admin, ctx.reseller, {
        since: url.searchParams.get('since') || undefined,
        until: url.searchParams.get('until') || undefined,
      });
      if (url.searchParams.get('format') === 'json') {
        return NextResponse.json(statement);
      }
      const csv = statementToCsv(statement);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="reseller-statement-${ctx.reseller.id}.csv"`,
        },
      });
    }

    const snap = await getConsoleSnapshot(ctx.admin, ctx.reseller);
    const { getCollaborationSettings } = await import('@/lib/partners/collaborationSettings');
    const { resellerPanelTier } = await import('@/lib/licensing/tiers');
    const { getLicenseForHolder } = await import('@/lib/licensing/store');
    const collab = await getCollaborationSettings(ctx.admin, ctx.reseller.user_id, 'reseller');
    const loaded = await getLicenseForHolder(ctx.admin, {
      productId: 'reseller_panel',
      holderType: 'reseller',
      holderId: ctx.reseller.id,
    }).catch(() => ({ license: null as { tier?: string } | null }));
    const keysAllowed =
      collab.allow_api_keys !== false &&
      (!loaded.license || resellerPanelTier(String(loaded.license.tier || 'starter')).features.api_keys !== false);
    return NextResponse.json({
      ...snap,
      apiKeys: keysAllowed ? snap.apiKeys : [],
      keysAllowed,
    });
  } catch (e) {
    return domainErrorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));

    if (body?.action === 'record_payout') {
      const session = createUserScopedClient();
      const { data, error } = await session.auth.getUser();
      if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
      if (!isStaffAdminFromAppMetadata(data.user)) {
        return NextResponse.json({ error: 'Only staff can record a payout' }, { status: 403 });
      }
      const admin = createServiceClient();
      return withIdempotency(request, admin, `reseller-console:staff:record_payout:${data.user.id}`, body, async () => {
        const result = await recordStaffPayout(admin, {
          resellerId: String(body.resellerId || ''),
          grossPaise: Number(body.grossPaise ?? body.amountPaise),
          tdsPaise: body.tdsPaise != null ? Number(body.tdsPaise) : 0,
          gstPaise: body.gstPaise != null ? Number(body.gstPaise) : 0,
          resellerInvoiceNo: body.resellerInvoiceNo ? String(body.resellerInvoiceNo) : undefined,
          bankUtr: body.bankUtr ? String(body.bankUtr) : undefined,
          note: String(body.note || ''),
          recordedBy: data.user.id,
        });
        return {
          status: 200,
          body: {
            ok: true,
            payoutId: result.payoutId,
            message: 'Payout recorded with GST/TDS fields. No bank transfer was sent.',
          },
        };
      });
    }

    const ctx = await ownReseller();
    if ('error' in ctx && ctx.error) return ctx.error;
    const action = String(body?.action || (body?.email ? 'link_customer' : ''));
    if (!action) {
      return NextResponse.json({ error: 'A reseller action is required', detail: 'A reseller action is required' }, { status: 400 });
    }

    if (action === 'preview_invite' || action === 'accept_invite') {
      return withIdempotency(
        request,
        ctx.admin,
        `reseller-invite:${ctx.user.id}:${action}`,
        body,
        async () => {
          if (action === 'preview_invite') {
            const preview = await previewInvite(ctx.admin, String(body.token || ''));
            return { status: 200, body: { ok: true, ...preview } };
          }
          const accepted = await acceptInvite(ctx.admin, {
            token: String(body.token || ''),
            userId: ctx.user.id,
            userEmail: String(ctx.user.email || ''),
          });
          return {
            status: 200,
            body: {
              ok: true,
              ...accepted,
              message: 'Invite accepted. You are linked to this reseller. Pay orders from Billing.',
            },
          };
        }
      );
    }

    const reseller = await assertActiveReseller(ctx.reseller);

    return withIdempotency(
      request,
      ctx.admin,
      `reseller-console:${reseller.id}:${action}`,
      body,
      async () => {
        if (body?.action === 'unlink_customer') {
          await unlinkCustomer(ctx.admin, {
            resellerId: reseller.id,
            customerUserId: String(body.customerUserId || body.customer_user_id || ''),
          });
          return { status: 200, body: { ok: true } };
        }

        if (body?.action === 'invite') {
          const { getCollaborationSettings } = await import('@/lib/partners/collaborationSettings');
          const collab = await getCollaborationSettings(ctx.admin, ctx.user.id, 'reseller');
          if (collab.allow_customer_invites === false) {
            throw new DomainError('forbidden', 'Customer invites are disabled in partner settings', 403);
          }
          const { resellerPanelTier } = await import('@/lib/licensing/tiers');
          const maxCustomers = reseller.license?.tier
            ? resellerPanelTier(String(reseller.license.tier)).maxCustomers
            : 0;
          if (maxCustomers > 0) {
            const { count } = await ctx.admin
              .from('reseller_customers')
              .select('id', { count: 'exact', head: true })
              .eq('reseller_id', reseller.id);
            if ((count || 0) >= maxCustomers) {
              throw new DomainError('forbidden', 'This reseller license customer cap is reached', 403);
            }
          }
          const invite = await createInvite(ctx.admin, {
            resellerId: reseller.id,
            email: String(body.email || ''),
          });
          const mail = await emitResellerInviteMail({
            to: String(body.email || '').trim().toLowerCase(),
            token: invite.token,
            companyName: reseller.company_name,
            expiresAt: invite.expiresAt,
          });
          return {
            status: 200,
            body: {
              ok: true,
              inviteId: invite.inviteId,
              expiresAt: invite.expiresAt,
              token: invite.token,
              acceptPath: resellerInvitePath(invite.token),
              mailed: mail.mailed,
              message: mail.mailed
                ? 'Invite emailed. Copy the accept link if the customer does not see the mail.'
                : 'Invite created. Mail was not delivered — share the accept link securely.',
            },
          };
        }

        if (body?.action === 'revoke_invite') {
          await revokeInvite(ctx.admin, {
            resellerId: reseller.id,
            inviteId: String(body.inviteId || body.invite_id || ''),
          });
          return { status: 200, body: { ok: true } };
        }

        if (body?.action === 'mint_key') {
          const { getCollaborationSettings } = await import('@/lib/partners/collaborationSettings');
          const collab = await getCollaborationSettings(ctx.admin, ctx.user.id, 'reseller');
          if (collab.allow_api_keys === false || reseller.license?.features?.api_keys === false) {
            throw new DomainError('forbidden', 'API keys are disabled for this reseller', 403);
          }
          const kind = String(body.kind || 'read') as ResellerKeyKind;
          if (!['read', 'provision', 'billing'].includes(kind)) {
            throw new DomainError('validation', 'kind must be read | provision | billing');
          }
          const minted = await mintResellerKey(ctx.admin, {
            resellerId: reseller.id,
            userId: ctx.user.id,
            name: String(body.name || 'Reseller key'),
            kind,
            maxOrderPaise: body.maxOrderPaise != null ? Number(body.maxOrderPaise) : null,
            dailySpendCapPaise: body.dailySpendCapPaise != null ? Number(body.dailySpendCapPaise) : null,
          });
          return {
            status: 200,
            body: {
              ok: true,
              ...minted,
              message: 'Copy the apiKey now. It is not stored in plaintext.',
            },
          };
        }

        if (body?.action === 'revoke_key') {
          await revokeResellerKey(ctx.admin, {
            resellerId: reseller.id,
            keyId: String(body.keyId || ''),
          });
          return { status: 200, body: { ok: true } };
        }

        if (body?.action === 'order_create') {
          const { createResellerCustomerOrder } = await import('@/lib/modules/reseller/createOrder');
          const result = await createResellerCustomerOrder(ctx.admin, {
            resellerId: reseller.id,
            planId: String(body.planId || body.plan_id || ''),
            billingCycle: body.billingCycle === 'annual' ? 'annual' : 'monthly',
            customerUserId: body.customerUserId ? String(body.customerUserId) : undefined,
            customerEmail: body.customerEmail ? String(body.customerEmail) : undefined,
            domain: body.domain ? String(body.domain) : undefined,
            location: body.location ? String(body.location) : undefined,
            os: body.os ? String(body.os) : undefined,
            billingCountry: body.billingCountry
              ? String(body.billingCountry)
              : body.billing_country
                ? String(body.billing_country)
                : undefined,
            buyerGstin: body.buyerGstin
              ? String(body.buyerGstin)
              : body.buyer_gstin
                ? String(body.buyer_gstin)
                : undefined,
            taxProfile: body.taxProfile
              ? String(body.taxProfile)
              : body.tax_profile
                ? String(body.tax_profile)
                : undefined,
            useCredit: Boolean(body.useCredit),
          });
          return {
            status: 200,
            body: {
              ok: true,
              ...result,
              message:
                result.paymentPath === 'wholesale_credit'
                  ? 'Credit drawn and order claimed for fulfillment.'
                  : 'Order created as pending_payment. Customer completes Razorpay checkout; commission accrues after atomic claim.',
              checkoutHint:
                result.paymentPath === 'wholesale_credit'
                  ? '/portal/service/'
                  : `/portal/billing/`,
              customerPayPath: '/portal/billing/',
            },
          };
        }

        if (body?.action === 'save_storefront') {
          const { updateStorefrontSlug } = await import('@/lib/modules/reseller/storefront');
          const slug = await updateStorefrontSlug(ctx.admin, {
            resellerId: reseller.id,
            slug: String(body.slug || ''),
          });
          return { status: 200, body: { ok: true, slug, href: `/r/${slug}/` } };
        }

        if (body?.action === 'save_site') {
          const { saveResellerSite } = await import('@/lib/modules/reseller/site');
          const config = await saveResellerSite(ctx.admin, {
            resellerId: reseller.id,
            companyName: reseller.company_name,
            tagline: reseller.brand_tagline,
            hidePlatformBrandAllowed: Boolean(reseller.license?.features?.hide_platform_brand),
            config: body.config ?? body,
          });
          return { status: 200, body: { ok: true, config } };
        }

        if (body?.action === 'attach_domain') {
          const { attachResellerDomain } = await import('@/lib/modules/reseller/domain');
          const domain = await attachResellerDomain(ctx.admin, {
            resellerId: reseller.id,
            domain: String(body.domain || ''),
            customDomainAllowed: Boolean(reseller.license?.features?.custom_domain),
          });
          return { status: 200, body: { ok: true, domain } };
        }

        if (body?.action === 'verify_domain') {
          const { verifyResellerDomain } = await import('@/lib/modules/reseller/domain');
          const domain = await verifyResellerDomain(ctx.admin, { resellerId: reseller.id });
          return { status: 200, body: { ok: true, domain } };
        }

        if (body?.action === 'clear_domain') {
          const { clearResellerDomain } = await import('@/lib/modules/reseller/domain');
          const domain = await clearResellerDomain(ctx.admin, { resellerId: reseller.id });
          return { status: 200, body: { ok: true, domain } };
        }

        if (body?.action === 'save_brand') {
          const { updateResellerBrand } = await import('@/lib/modules/reseller/brand');
          const brand = await updateResellerBrand(ctx.admin, {
            resellerId: reseller.id,
            brand_logo_url: body.brand_logo_url,
            brand_support_email: body.brand_support_email,
            brand_primary_color: body.brand_primary_color,
            brand_tagline: body.brand_tagline,
            brand_website_url: body.brand_website_url,
          });
          return { status: 200, body: { ok: true, brand } };
        }

        if (body?.action === 'create_webhook') {
          if (reseller.license?.features?.webhooks === false) {
            throw new DomainError('forbidden', 'Webhooks require a Pro or Business reseller license', 403);
          }
          const { createWebhookEndpoint } = await import('@/lib/modules/reseller/webhooks');
          const created = await createWebhookEndpoint(ctx.admin, {
            resellerId: reseller.id,
            url: String(body.url || ''),
            description: body.description ? String(body.description) : undefined,
            events: Array.isArray(body.events) ? body.events.map(String) : undefined,
          });
          return {
            status: 200,
            body: {
              ok: true,
              ...created,
              message: 'Copy the webhook secret now. It is sealed server-side and not shown again.',
            },
          };
        }

        if (body?.action === 'revoke_webhook') {
          const { revokeWebhookEndpoint } = await import('@/lib/modules/reseller/webhooks');
          await revokeWebhookEndpoint(ctx.admin, {
            resellerId: reseller.id,
            endpointId: String(body.endpointId || ''),
          });
          return { status: 200, body: { ok: true } };
        }

        if (action === 'link_customer') {
          const linked = await linkCustomerByEmail(ctx.admin, {
            resellerId: reseller.id,
            email: String(body.email || ''),
            actorUserId: ctx.user.id,
          });
          return { status: 200, body: { ok: true, customer_user_id: linked.customer_user_id } };
        }

        throw new DomainError('validation', `Unknown reseller action: ${action}`, 400);
      }
    );
  } catch (e) {
    return domainErrorResponse(e);
  }
}
