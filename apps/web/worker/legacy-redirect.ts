// The Worker left in the old personal Cloudflare account under the old name, so
// inset-shelf.levexis.workers.dev, which app versions released before the move
// open for Help and Send Feedback…, keeps leading to the site. A feedback page
// left open from before the move can't send: its post would turn cross-origin.
// Deploy it with legacy-redirect.jsonc.
const SITE = "https://inset-shelf.com";

const worker = {
  fetch: (request: Request): Response => {
    const { pathname, search } = new URL(request.url);

    return Response.redirect(`${SITE}${pathname}${search}`, 308);
  },
};

export default worker;
