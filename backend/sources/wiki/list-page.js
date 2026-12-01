// The wikitext of one Wikipedia list article (e.g. "List of reported UFO
// sightings"), checked against the schema before use. A missing page or an
// answer for another page is a DataError, never another page's rows.
import { DataError } from '../../fetch/client.js';
import { articleUrl, norm, yearPageSchema } from './api.js';

const WP = 'https://en.wikipedia.org/w/api.php';

export async function listPage(wikipedia, title, ctx) {
  const params = { action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: title, redirects: '1' };
  const { data, fetchedAt } = await wikipedia.request({ url: `${WP}?${new URLSearchParams(params)}`, schema: yearPageSchema, ...ctx });
  const page = data.query.pages[0];
  if (!page || page.missing || !page.revisions) throw new DataError({ source: 'wikipedia', kind: 'empty' });
  const redirected = (data.query.redirects ?? []).find((r) => r.from === norm(title))?.to;
  if (page.title !== norm(title) && page.title !== redirected) throw new DataError({ source: 'wikipedia', kind: 'shape' });
  return { title: page.title, wikitext: page.revisions[0].slots.main.content, url: articleUrl(page.title), fetchedAt };
}
