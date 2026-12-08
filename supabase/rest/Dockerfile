FROM postgrest/postgrest:v14.18

# Copy busybox from the image itself. A named stage (AS bb) is dropped when
# Coolify rewrites this file for build secrets, and BuildKit then pulls
# docker.io/library/bb:latest, which does not exist.
COPY --from=busybox:1.37-musl /bin/busybox /usr/local/bin/busybox
COPY entrypoint.sh /usr/local/bin/elsx-rest-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/busybox", "sh", "/usr/local/bin/elsx-rest-entrypoint.sh"]
CMD ["/bin/postgrest"]
