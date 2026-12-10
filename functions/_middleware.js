// Opinion Wall — Pages Function middleware (D06, 2026-12-10):
// 301 www.opinionwall.net -> opinionwall.net (apex), keeping path +
// query. Runs on every request before static assets are served.
//
// Why middleware and not _redirects: Cloudflare Pages _redirects
// matches the source against the PATH only — domain-level redirects
// are unsupported, so a rule like
//   https://www.opinionwall.net/* https://opinionwall.net/:splat 301
// parses fine and is then silently ignored (verified live 2026-12-10:
// www kept returning 200). A zone-level Redirect Rule in the
// Cloudflare dashboard would also work, but this keeps the rule in
// the repo and deploys with the site. public/_redirects keeps only a
// comment pointing here so nobody re-adds the dead rule.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === "www.opinionwall.net") {
    url.hostname = "opinionwall.net";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
