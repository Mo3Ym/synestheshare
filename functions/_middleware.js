import { ogImageUrl as buildOgImageUrl } from '../lib/og-url.js';
import comparison from '../lib/comparison.js';
/**
 * functions/_middleware.js
 * result.html の OGP meta タグをサーバー側で書き換える
 *
 * Twitter/X などのクローラーは JS を実行しないため、
 * 静的 HTML に埋め込まれた og:image (content="") をそのまま見てしまう。
 * このミドルウェアが URL パラメータから正しい og:image URL を構築し、
 * HTMLRewriter で meta タグを上書きしてクローラーに返す。
 */

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);
  const resultPage = /^\/result(?:-en)?(?:\.html)?\/?$/.test(url.pathname);
  if (/^\/(?:debug|admin-votes)/i.test(url.pathname) ||
      (resultPage && (url.searchParams.get('debug') === '1' || url.searchParams.get('adminVotes') === '1'))) {
    const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    const password = context.env.ADMIN_DEBUG_PASSWORD;
    if (!/^[!-~]{24,}$/.test(password ?? '')) return new Response('Not found', { status: 404, headers });

    const supplied = request.headers.get('Authorization') || '';
    const expected = 'Basic ' + btoa('admin:' + password);
    const encoder = new TextEncoder();
    const hash = value => crypto.subtle.digest('SHA-256', encoder.encode(value));
    const [actual, required] = await Promise.all([hash(supplied), hash(expected)]);
    if (!crypto.subtle.timingSafeEqual(actual, required)) {
      headers.set('WWW-Authenticate', 'Basic realm="SynestheShare Admin"');
      return new Response('Authentication required', { status: 401, headers });
    }
    const response = await next();
    const protectedResponse = new Response(response.body, response);
    headers.forEach((value, name) => protectedResponse.headers.set(name, value));
    return protectedResponse;
  }
  if (/^\/result(?:-en)?(?:\.html)?$/.test(url.pathname) && url.href.length <= 2048 && url.searchParams.has('compare')) {
    const pair = comparison.fromParams(url.searchParams);
    if (pair?.rows.length) {
      const language = /\/result-en(?:\.html)?$/.test(url.pathname) || url.searchParams.get('lang') === 'en' ? 'en' : 'ja';
      const { title, description, page, image } = comparison.metadata(url, pair, language);
      const tags = {
        'og:title': title, 'og:description': description, 'og:url': page, 'og:image': image,
        'twitter:title': title, 'twitter:description': description, 'twitter:image': image,
        'twitter:card': 'summary_large_image',
      };
      const response = await next();
      if (!response.ok) return response;
      const rewriter = new HTMLRewriter();
      for (const [tag, value] of Object.entries(tags)) {
        rewriter.on(`meta[${tag.startsWith('og:') ? 'property' : 'name'}="${tag}"]`,
          { element: element => element.setAttribute('content', value) });
      }
      return rewriter.transform(response);
    }
  }

  // result.html 以外はそのままパス
  const path = url.pathname;
  if (!path.endsWith('/result.html') && !path.endsWith('/result')) {
    return next();
  }

  // r パラメータがなければ書き換え不要
  const r    = url.searchParams.get('r');
  const mode = url.searchParams.get('mode') || '10';
  if (!r) return next();

  // OGP 画像 URL（og.js エンドポイント）
  const ogImageUrl = buildOgImageUrl(url.href);
  const pageUrl    = url.href;

  // 静的ファイルを取得
  const response = await next();
  if (!response.ok) return response;

  // HTMLRewriter で meta タグを書き換え
  return new HTMLRewriter()
    .on('meta[property="og:image"]',       { element: el => el.setAttribute('content', ogImageUrl) })
    .on('meta[property="og:url"]',         { element: el => el.setAttribute('content', pageUrl)    })
    .on('meta[name="twitter:image"]',      { element: el => el.setAttribute('content', ogImageUrl) })
    .on('meta[name="twitter:card"]',       { element: el => el.setAttribute('content', 'summary_large_image') })
    .transform(response);
}
