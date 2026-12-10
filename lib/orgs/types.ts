export type OrgMemberRole = 'owner' | 'operator' | 'billing' | 'viewer'

export type Organization = {
  id: string
  name: string
  slug: string
  billing_email?: string | null
  gst_number?: string | null
  status: string
  created_by?: string | null
  created_at?: string
}

export type OrganizationMember = {
  id: string
  org_id: string
  user_id: string
  role: OrgMemberRole | string
  invited_email?: string | null
  status: string
}
