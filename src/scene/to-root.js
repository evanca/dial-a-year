// The built site's page at the old address /app/main/
// (tools/site-root.mjs): the game now lives at `/`. Old links go on there
// with their query (?year=, ?board=, …) and hash.
location.replace(`/${location.search}${location.hash}`);
