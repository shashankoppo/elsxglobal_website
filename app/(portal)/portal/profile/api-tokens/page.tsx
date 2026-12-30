import { redirect } from 'next/navigation';

export default function ProfileApiTokensRedirectPage() {
  redirect('/portal/account/api-tokens');
}
