'use client';

import { NotificationsDesk } from '../notifications-desk';

export default function NotificationsLeafPage({ params }: { params: { leaf: string } }) {
  return <NotificationsDesk initialLeaf={params.leaf} />;
}
