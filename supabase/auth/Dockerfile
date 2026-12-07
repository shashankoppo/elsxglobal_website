FROM supabase/gotrue:v2.197.0

# Use COPY --chmod so we never RUN chmod inside the non-root GoTrue image
# (chmod fails with "Operation not permitted" on Coolify/BuildKit hosts).
COPY --chmod=755 entrypoint.sh /usr/local/bin/elsx-auth-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/elsx-auth-entrypoint.sh"]
CMD ["auth"]
