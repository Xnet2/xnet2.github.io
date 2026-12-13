# Xnet2 desktop proxy

Standalone reverse proxy for testing. Routes `/desktop/*` to the existing Vercel desktop sandbox (including WebSocket upgrades), and all other paths to the existing GitHub Pages site. It does not change the site's default branch or DNS.
