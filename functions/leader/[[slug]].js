// Opinion Wall — Pages Function: DB-only leader URLs must return 200.
//
// A leader added from the site (admin add / approve-and-add /
// auto-review) lives in the DB but has no pre-rendered page until the
// next build, so a direct visit to /leader/<slug>/ used to get HTTP
// 404 even though the 404 shell client-renders the leader fine.
// This Function runs only for /leader/* (see _routes.json, generated
// by Pages CI from the functions/ directory). It first lets the static
// asset server answer (context.next): pre-rendered leader pages pass
// through untouched with their real HTML. Only when there is no static
// page (a leader added after the last build, or an unknown slug) does
// it re-serve the custom 404 shell — which client-renders the leader
// via DbLeaderFallback, or "Leader not found" for an unknown slug —
// with status 200 instead of 404, so the URL is a real page and not
// a dead link. No vote, moderation, auth or backend behavior changes;
// this only changes the HTTP status of the shell response.

export async function onRequest(context) {
  const response = await context.next();
  if (response.status !== 404) return response;
  return new Response(response.body, {
    status: 200,
    headers: response.headers,
  });
}
