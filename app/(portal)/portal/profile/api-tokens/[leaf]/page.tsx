import { redirect } from 'next/navigation';

export default function ProfileApiTokensLeafRedirectPage({ params }: { params: { leaf: string } }) {
  const leaf = params.leaf === 'overview' ? '' : `/${params.leaf}`;
  redirect(`/portal/account/api-tokens${leaf}`);
}
