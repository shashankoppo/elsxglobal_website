-- Public hostname lookup for named-tunnel ingress.
-- Route hostnames stay on cloud_tunnels.routes JSON. This function is read-only.

CREATE OR REPLACE FUNCTION public.lookup_tunnel_public_host(p_host text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN count(*) = 1 THEN min(t.name) ELSE NULL END
    FROM public.cloud_tunnels t
   WHERE EXISTS (
     SELECT 1
       FROM jsonb_array_elements(COALESCE(t.routes, '[]'::jsonb)) AS route
      WHERE lower(coalesce(route->>'hostname', '')) = lower(trim(both FROM coalesce(p_host, '')))
   );
$$;

REVOKE ALL ON FUNCTION public.lookup_tunnel_public_host(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_tunnel_public_host(text) TO anon, authenticated, service_role;
