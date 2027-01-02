import Link from 'next/link';

export default function OrgInvitePage() {
  const next = encodeURIComponent('/portal/organization');
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-8 space-y-4">
        <h1 className="text-2xl font-semibold text-text-primary-v4">Organization invite</h1>
        <p className="text-sm text-text-secondary-v4">
          A teammate invited this email to an ELSxGlobal organization. Sign in or create an account with the invited
          address, then open Agency / Org to accept or decline. Shared seats stay closed until you accept.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/portal/login?redirect=${next}`} className="console-btn" data-variant="primary">
            Sign in to accept
          </Link>
          <Link href={`/portal/signup?redirect=${next}`} className="console-btn">
            Create account
          </Link>
        </div>
      </div>
    </div>
  );
}
