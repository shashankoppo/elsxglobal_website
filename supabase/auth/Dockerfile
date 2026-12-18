# GOTRUE_IMAGE may be overridden by docker-compose.harness.yml to pin by digest (A1).
ARG GOTRUE_IMAGE=supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b
FROM ${GOTRUE_IMAGE}

# Use COPY --chmod so we never RUN chmod inside the non-root GoTrue image
# (chmod fails with "Operation not permitted" on Coolify/BuildKit hosts).
COPY --chmod=755 entrypoint.sh /usr/local/bin/elsx-auth-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/elsx-auth-entrypoint.sh"]
CMD ["auth"]
