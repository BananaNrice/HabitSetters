// Link previews: fetched once on the sender's phone and saved with the post. No other imports, so tests can load it.

export type LinkPreview = { url: string; title: string | null; image: string | null; site: string | null };

const URL_PATTERN = /https:\/\/[^\s<>"']+/i;

/** The first https link in the text, without trailing punctuation. */
export function firstUrl(text: string): string | null {
  const match = URL_PATTERN.exec(text);
  return match ? match[0].replace(/[).,!?;:]+$/, '') : null;
}

function decode(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function meta(html: string, key: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (name !== key) continue;
    const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    const value = content?.[1] ?? content?.[2];
    if (value) return decode(value);
  }
  return null;
}

/** Best effort: returns just the link when the page cannot be read in a few seconds. */
export async function fetchPreview(url: string): Promise<LinkPreview> {
  const bare: LinkPreview = { url, title: null, image: null, site: new URL(url).hostname.replace(/^www\./, '') };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    let html: string;
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'text/html' } });
      if (!response.ok || !(response.headers.get('content-type') ?? '').includes('html')) return bare;
      // The time limit covers reading the page too, not only its first answer.
      html = (await response.text()).slice(0, 200000);
    } finally {
      clearTimeout(timer);
    }
    const title = meta(html, 'og:title') ?? (/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ? decode(/<title[^>]*>([^<]*)<\/title>/i.exec(html)![1]) : null);
    let image = meta(html, 'og:image');
    if (image) {
      try {
        const resolved = new URL(image, url).toString();
        image = resolved.startsWith('https://') && resolved.length <= 500 ? resolved : null;
      } catch {
        image = null;
      }
    }
    return { url, title: title ? title.slice(0, 200) : null, image, site: (meta(html, 'og:site_name') ?? bare.site)?.slice(0, 100) ?? null };
  } catch {
    return bare;
  }
}

