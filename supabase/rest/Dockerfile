FROM busybox:1.37-musl AS bb
FROM postgrest/postgrest:v14.18

COPY --from=bb /bin/busybox /usr/local/bin/busybox
COPY entrypoint.sh /usr/local/bin/elsx-rest-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/busybox", "sh", "/usr/local/bin/elsx-rest-entrypoint.sh"]
CMD ["/bin/postgrest"]
