import Link from 'next/link';
import { AuthScreen } from '@/components/portal/auth/AuthScreen';

export default function AuthCodeErrorPage() {
  return (
    <AuthScreen
      title="Sign-in link did not complete"
      subtitle="The email or provider code was missing, expired, or already used. Request a new link and try again."
    >
      <div className="space-y-3">
        <Link href="/portal/login" className="console-btn w-full justify-center" data-variant="primary">
          Back to sign in
        </Link>
        <Link href="/portal/forgot-password" className="console-btn w-full justify-center">
          Reset password
        </Link>
      </div>
    </AuthScreen>
  );
}
