import { readFile } from "node:fs/promises";
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dean office API · Swagger UI</title><link rel="stylesheet" href="/api/docs/swagger-ui.css"><style>body{margin:0;background:#fafbfc}header{padding:20px 32px;background:#15273b;color:#fff;font:15px/1.5 system-ui,sans-serif}header h1{font-size:23px;margin:0 0 6px}header p{margin:5px 0;max-width:90ch}header a{color:#b6ddff}header nav{display:flex;gap:24px;margin-top:12px}.swagger-ui .info{margin:28px 0}.swagger-ui .scheme-container{padding:12px 0}a:focus-visible{outline:3px solid #4a9ee8;outline-offset:4px}@media(max-width:600px){header{padding:20px}header nav{flex-wrap:wrap;gap:12px}}</style></head><body><header><h1>Dean office API</h1><p>Interactive API reference · Fictional demo data · No authentication</p><p>“Try it out” uses this app’s database. Start with GET /api/dashboard for the current termId and version. Use that version as expectedVersion; refresh it after each change. Record edits also require recordsVersion from GET /api/records.</p><nav><a href="/">Back to approval desk</a><a href="/api/openapi.json" download="dean-office-openapi.json">Download OpenAPI JSON</a></nav></header><div id="swagger-ui"></div><script src="/api/docs/swagger-ui-bundle.js"></script><script src="/api/docs/init.js"></script></body></html>`;
const init = `window.ui=SwaggerUIBundle({url:'/api/openapi.json',dom_id:'#swagger-ui',deepLinking:true,filter:true,displayRequestDuration:true,docExpansion:'list',defaultModelsExpandDepth:0,validatorUrl:null,supportedSubmitMethods:['get','post'],presets:[SwaggerUIBundle.presets.apis],layout:'BaseLayout'});`;
const assets = {
  "/api/docs/swagger-ui.css": ["swagger-ui.css", "text/css; charset=utf-8"],
  "/api/docs/swagger-ui-bundle.js": [
    "swagger-ui-bundle.js",
    "text/javascript; charset=utf-8",
  ],
};
export async function documentationResponse(path, res) {
  let content, type;
  if (path === "/api/docs" || path === "/api/docs/") {
    content = html;
    type = "text/html; charset=utf-8";
  } else if (path === "/api/docs/init.js") {
    content = init;
    type = "text/javascript; charset=utf-8";
  } else if (assets[path]) {
    const [file, mime] = assets[path];
    content = await readFile(new URL("./assets/" + file, import.meta.url));
    type = mime;
  } else return false;
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
  });
  res.end(content);
  return true;
}
