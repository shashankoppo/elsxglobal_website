FROM supabase/gotrue:v2.197.0

COPY entrypoint.sh /usr/local/bin/elsx-auth-entrypoint.sh
RUN chmod +x /usr/local/bin/elsx-auth-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/elsx-auth-entrypoint.sh"]
CMD ["auth"]
