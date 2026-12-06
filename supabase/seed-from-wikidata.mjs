// Opinion Wall — refresh the leader roster from Wikidata (SPARQL).
// Cleaning rules (Li, 2026-12-05): forward-fetch from each country (Q6256)
// P35 head of state / P6 head of government; exclude deceased (P570);
// start date P580 >= 2010-01-01; country validated by P27/P17; dedupe by
// Wikidata QID; hide Antarctica / Bouvet / Heard Island.
// Usage (requires network; needs no keys):
//   node supabase/seed-from-wikidata.mjs > /tmp/leaders-fresh.json
// Then review the diff against src/data/leaders.ts before replacing it.
// This script only FETCHES — it never writes to the repo or the database.

const SPARQL = "https://query.wikidata.org/sparql";

const QUERY = `
SELECT DISTINCT ?country ?countryLabel ?person ?personLabel ?position ?start WHERE {
  ?country wdt:P31 wd:Q6256 .
  FILTER(?country NOT IN (wd:Q51, wd:Q23635, wd:Q25245))
  { ?country p:P35 ?st . ?st ps:P35 ?person . ?st pq:P580 ?start . BIND("P35" AS ?position) }
  UNION
  { ?country p:P6 ?st . ?st ps:P6 ?person . ?st pq:P580 ?start . BIND("P6" AS ?position) }
  FILTER(?start >= "2010-01-01T00:00:00Z"^^xsd:dateTime)
  FILTER NOT EXISTS { ?person wdt:P570 ?death . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY ?countryLabel ?personLabel
`;

async function main() {
  const url = SPARQL + "?query=" + encodeURIComponent(QUERY) + "&format=json";
  const res = await fetch(url, { headers: { "User-Agent": "OpinionWall-seed/1.0 (opinionwall.net)" } });
  if (!res.ok) throw new Error("SPARQL failed: " + res.status);
  const data = await res.json();
  const seen = new Set();
  const rows = [];
  for (const b of data.results.bindings) {
    const key = b.person.value + "|" + b.country.value;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      qid: b.person.value.split("/").pop(),
      person: b.personLabel.value,
      country: b.countryLabel.value,
      position: b.position.value,
      start: b.start.value.slice(0, 10),
    });
  }
  console.log(JSON.stringify({ count: rows.length, rows }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
