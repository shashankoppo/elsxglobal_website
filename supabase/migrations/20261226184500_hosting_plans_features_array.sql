-- Repair hosting_plans.features that were stored as a JSON string
-- (double-encoded by an earlier sync-plans serializer). Checkout and
-- catalog UIs require a JSON array.

UPDATE public.hosting_plans
   SET features = (features #>> '{}')::jsonb
 WHERE jsonb_typeof(features) = 'string'
   AND left(features #>> '{}', 1) = '[';

UPDATE public.hosting_plans
   SET features = '[]'::jsonb
 WHERE features IS NULL
    OR jsonb_typeof(features) NOT IN ('array');
