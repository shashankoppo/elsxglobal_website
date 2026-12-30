import { EmailServiceDesk } from '../email-service-desk';

export default function EmailServiceLeafPage({ params }: { params: { leaf: string } }) {
  return <EmailServiceDesk leaf={params.leaf} />;
}
