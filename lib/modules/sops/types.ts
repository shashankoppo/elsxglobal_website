export type SopCategory =
  | 'ops'
  | 'security'
  | 'billing'
  | 'reseller'
  | 'fulfillment'
  | 'incident'
  | 'ai'
  | 'connector'
  | 'compliance';

export type SopAudience = 'staff' | 'reseller' | 'customer' | 'partner' | 'public';
export type SopStatus = 'draft' | 'published' | 'retired';

export interface SopStepDef {
  order: number;
  title: string;
  body: string;
  actionHint?: string;
  isHumanGate?: boolean;
}

export interface SopFormatDef {
  key: string;
  label: string;
  mime: string;
  templateBody: string;
}

export interface SopDefinition {
  slug: string;
  title: string;
  category: SopCategory;
  audience: SopAudience;
  riskTier: 0 | 1 | 2 | 3;
  status: SopStatus;
  summary: string;
  kbSlug?: string;
  connectorId?: string;
  targetService?: string;
  sortOrder?: number;
  steps: SopStepDef[];
  formats?: SopFormatDef[];
}

export interface SopRecord {
  id: string;
  slug: string;
  title: string;
  category: SopCategory;
  audience: SopAudience;
  risk_tier: number;
  status: SopStatus;
  summary: string;
  kb_slug: string | null;
  connector_id: string | null;
  target_service: string | null;
  version: number;
  sort_order: number;
  source: string;
  updated_at: string;
  steps?: Array<{
    id?: string;
    step_order: number;
    title: string;
    body: string;
    action_hint: string | null;
    is_human_gate: boolean;
  }>;
  formats?: Array<{
    id?: string;
    format_key: string;
    label: string;
    mime: string;
    template_body: string;
  }>;
}
