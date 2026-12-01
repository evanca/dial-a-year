// The articles in one English Wikipedia category (direct members only, at
// most 500), checked against the schema before use. A category that does
// not exist answers an empty list.
const WP = 'https://en.wikipedia.org/w/api.php';

export const categorySchema = {
  type: 'object',
  required: ['query'],
  properties: {
    query: {
      type: 'object',
      required: ['categorymembers'],
      properties: {
        categorymembers: {
          type: 'array', maxItems: 500,
          items: { type: 'object', required: ['title', 'ns'], properties: { title: { type: 'string', maxLength: 500 }, ns: { type: 'integer' } } },
        },
      },
    },
  },
};

export async function categoryMembers(wikipedia, category, ctx) {
  const params = { action: 'query', format: 'json', formatversion: '2', list: 'categorymembers', cmtitle: `Category:${category}`, cmnamespace: '0', cmlimit: '500' };
  const { data } = await wikipedia.request({ url: `${WP}?${new URLSearchParams(params)}`, schema: categorySchema, ...ctx });
  return data.query.categorymembers.filter((m) => m.ns === 0).map((m) => m.title);
}
