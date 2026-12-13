const http = require("http");
const httpProxy = require("http-proxy");

const SITE = "https://xnet2.github.io";
const DESKTOP = "https://sb-30a12giyclp2.vercel.run";
const proxy = httpProxy.createProxyServer({ changeOrigin: true, ws: true, xfwd: true });

function send(res, status, body) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/health") return send(res, 200, "ok");

  if (url.pathname === "/desktop") {
    res.writeHead(308, { location: "/desktop/" });
    return res.end();
  }

  const isDesktop = url.pathname === "/desktop/" || url.pathname.startsWith("/desktop/");
  if (isDesktop) {
    req._isDesktopProxy = true;
    req.url = (url.pathname.slice("/desktop".length) || "/") + url.search;
    return proxy.web(req, res, { target: DESKTOP, selfHandleResponse: true }, err => {
      console.error("Desktop proxy error:", err.message);
      send(res, 502, "Desktop upstream unavailable");
    });
  }

  return proxy.web(req, res, { target: SITE }, err => {
    console.error("Website proxy error:", err.message);
    send(res, 502, "Website upstream unavailable");
  });
});

proxy.on("proxyRes", (proxyRes, req, res) => {
  // GitHub Pages responses are streamed by http-proxy normally.
  // Only the desktop response is intercepted and rewritten for the /desktop prefix.
  if (!req._isDesktopProxy) return;

  const contentType = String(proxyRes.headers["content-type"] || "");
  const headers = cleanHeaders(proxyRes.headers);

  if (!/(text\/html|javascript|text\/css)/i.test(contentType)) {
    res.writeHead(proxyRes.statusCode, headers);
    proxyRes.pipe(res);
    return;
  }

  const chunks = [];
  proxyRes.on("data", chunk => chunks.push(chunk));
  proxyRes.on("end", () => {
    let body = Buffer.concat(chunks).toString("utf8");
    body = body.replace(/(src|href)=(["'])\/(?!\/)/g, "$1=$2/desktop/");
    body = body.replace(/url\((['"]?)\/(?!\/)/g, "url($1/desktop/");
    body = body.replace(/(["'])\/(?!\/|desktop\/)/g, "$1/desktop/");

    headers["content-length"] = Buffer.byteLength(body);
    res.writeHead(proxyRes.statusCode, headers);
    res.end(body);
  });
});

function cleanHeaders(headers) {
  const out = { ...headers };
  delete out["content-security-policy"];
  delete out["content-security-policy-report-only"];
  delete out["x-frame-options"];
  delete out["content-length"];
  delete out["transfer-encoding"];
  return out;
}

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/desktop" || url.pathname.startsWith("/desktop/")) {
    req.url = (url.pathname.slice("/desktop".length) || "/") + url.search;
    proxy.ws(req, socket, head, { target: DESKTOP });
  } else {
    socket.destroy();
  }
});

server.listen(process.env.PORT || 10000, "0.0.0.0", () => {
  console.log("Xnet2 desktop proxy listening");
});
