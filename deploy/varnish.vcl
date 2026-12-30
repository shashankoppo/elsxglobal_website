vcl 4.1;

backend default {
  .host = "127.0.0.1";
  .port = "9";
}

sub vcl_recv {
  if (req.http.X-Vault-Origin) {
    set req.http.X-Forwarded-Origin = req.http.X-Vault-Origin;
  }
  if (req.method != "GET" && req.method != "HEAD") {
    return (pass);
  }
}

sub vcl_backend_fetch {
  if (bereq.http.X-Vault-Origin) {
    set bereq.http.Host = regsub(bereq.http.X-Vault-Origin, "^https?://", "");
  }
}
