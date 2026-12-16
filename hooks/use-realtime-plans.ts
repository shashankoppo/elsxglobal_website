import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { PLAN_REGISTRY, type PlanCategory, type PlanDefinition } from '@/lib/platform/plan-registry';

type Plan = {
  id: string;
  slug: string;
  tier: string;
  name: string;
  short_description: string;
  price_monthly: number;
  price_annual: number;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
  cpu?: string;
  ram?: string;
  storage?: string;
  bandwidth?: string;
};

const TIER_CATEGORY: Record<string, PlanCategory> = {
  shared: 'shared_hosting',
  wordpress: 'wordpress',
  vps: 'vps',
  cloud: 'cloud_vps',
  dedicated: 'dedicated',
  email: 'email_hosting',
  'website-builder': 'website_builder',
  managed_database: 'managed_db',
  backup: 'backup',
  domains: 'domains',
};

function toCard(plan: PlanDefinition, tier: string): Plan {
  return {
    id: plan.id,
    slug: plan.id,
    tier,
    name: plan.name,
    short_description: plan.short_description,
    price_monthly: Math.round(plan.price_monthly_paise / 100),
    price_annual: Math.round(plan.price_annual_paise / 100),
    features: plan.features,
    is_popular: Boolean(plan.is_popular),
    is_active: plan.is_active !== false,
    sort_order: plan.sort_order || 0,
  };
}

function getFallbackPlans(tier?: string): Plan[] {
  const category = tier ? TIER_CATEGORY[tier] : undefined;
  return PLAN_REGISTRY
    .filter((plan) => plan.is_active !== false && (!category || plan.category === category))
    .map((plan) => toCard(plan, tier || plan.category))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function useRealtimePlans(initialTier?: string) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const supabase = createClient();

    const fetchPlans = async () => {
      try {
        let query = supabase.from('hosting_plans').select('*').eq('is_active', true);
        const category = initialTier ? TIER_CATEGORY[initialTier] : undefined;
        if (category) {
          query = query.eq('category', category);
        } else if (initialTier) {
          query = query.eq('tier', initialTier);
        }
        const { data } = await query.order('sort_order', { ascending: true });
        if (isMounted) {
          setPlans(data && data.length > 0 ? data : getFallbackPlans(initialTier));
        }
      } catch {
        if (isMounted) setPlans(getFallbackPlans(initialTier));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchPlans();

    const channel = supabase
      .channel('public:hosting_plans')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'hosting_plans' },
        (payload) => {
          if (!isMounted) return;

          if (payload.eventType === 'INSERT') {
            const newPlan = payload.new as Plan;
            if (newPlan.is_active && (!initialTier || newPlan.tier === initialTier)) {
              setPlans(prev => [...prev, newPlan].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)));
            }
          } else if (payload.eventType === 'UPDATE') {
            const updatedPlan = payload.new as Plan;
            setPlans(prev => {
              if (!updatedPlan.is_active || (initialTier && updatedPlan.tier !== initialTier)) {
                return prev.filter(p => p.id !== updatedPlan.id);
              }
              const exists = prev.some(p => p.id === updatedPlan.id);
              if (exists) {
                return prev.map(p => p.id === updatedPlan.id ? updatedPlan : p).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
              }
              return [...prev, updatedPlan].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
            });
          } else if (payload.eventType === 'DELETE') {
            setPlans(prev => prev.filter(p => p.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [initialTier]);

  return { plans, loading };
}
