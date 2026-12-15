/** Backend desk modules — derived from ADMIN_NAV (single SSOT). */

import { ADMIN_NAV, type AdminNavSection } from '@/lib/admin/nav';

export type AdminModule = {
  href: string;
  label: string;
  manages: string;
};

export type AdminModuleGroup = {
  title: string;
  modules: AdminModule[];
};

export const ADMIN_MODULES: AdminModuleGroup[] = ADMIN_NAV.map((section: AdminNavSection) => ({
  title: section.title,
  modules: section.items.map((item) => ({
    href: item.href,
    label: item.label,
    manages: item.manages,
  })),
}));
