'use client';

import { NotificationsDesk } from './notifications-desk';

/** Inbox, rules, and preferences show a recoverable error when stored rows could not be loaded. */
export default function NotificationsPage() {
  return <NotificationsDesk initialLeaf="inbox" />;
}
