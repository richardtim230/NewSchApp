/**
 * Vercel serverless renderer for article social previews.
 * Keeps the public URL /campus-news-update?slug=... unchanged while returning
 * crawler-readable Open Graph/Twitter metadata before client-side JavaScript runs.
 */
const API_BASE = (process.env.EXAMGUARD_API_BASE || "https://examguide-cmc6.onrender.com/api").replace(/\/+$/, "");
const DEFAULT_IMAGE = "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80";
const SITE_NAME = "OAU ExamGuard";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHtml(value) {
  return String(value ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(value) {
  return String(value || "").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 110);
}

function setMeta(html, selector, value, attribute = "content") {
  const safeValue = escapeHtml(value);
  const patterns = {
    title: /<title\b[^>]*>[\s\S]*?<\/title>/i,
    description: /<meta\b(?=[^>]*\bname\s*=\s*["']description["'])[^>]*>/i,
    ogTitle: /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:title["'])[^>]*>/i,
    ogDescription: /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:description["'])[^>]*>/i,
    ogImage: /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:image["'])[^>]*>/i,
    ogUrl: /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:url["'])[^>]*>/i,
    ogType: /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:type["'])[^>]*>/i,
    twCard: /<meta\b(?=[^>]*\bname\s*=\s*["']twitter:card["'])[^>]*>/i,
    twTitle: /<meta\b(?=[^>]*\bname\s*=\s*["']twitter:title["'])[^>]*>/i,
    twDescription: /<meta\b(?=[^>]*\bname\s*=\s*["']twitter:description["'])[^>]*>/i,
    twImage: /<meta\b(?=[^>]*\bname\s*=\s*["']twitter:image["'])[^>]*>/i,
    canonical: /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i
  };
  const pattern = patterns[selector];
  if (!pattern) return html;
  const replacement = selector === "title"
    ? `<title>${safeValue}</title>`
    : selector === "canonical"
      ? `<link rel="canonical" id="canonical-url" href="${safeValue}">`
      : selector === "twCard"
        ? `<meta name="twitter:card" content="${safeValue}">`
        : `<meta ${selector.startsWith("og") ? "property" : "name"}="${selector.startsWith("og") ? ({ogTitle:"og:title",ogDescription:"og:description",ogImage:"og:image",ogUrl:"og:url",ogType:"og:type"}[selector]) : ({description:"description",twTitle:"twitter:title",twDescription:"twitter:description",twImage:"twitter:image"}[selector])}" content="${safeValue}">`;
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return html.replace(/<\/head>/i, `  ${replacement}\n</head>`);
}

async function fetchArticleBySlug(slug) {
  // The current public posts API returns published posts and supports pagination.
  // Search multiple pages so older published posts can still be shared correctly.
  for (let page = 1; page <= 10; page += 1) {
    const url = `${API_BASE}/public/posts?page=${page}&limit=200`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`Article API returned ${response.status}`);
    const payload = await response.json();
    const posts = Array.isArray(payload)
      ? payload
      : (payload.data || payload.posts || payload.articles || []);
    const found = posts.find(post => {
      const postSlug = String(post.slug || slugify(post.title));
      return postSlug === slug;
    });
    if (found) return found;
    if (posts.length < 200) break;
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }

  const requestUrl = new URL(req.url, `https://${req.headers.host || "www.examguard.com.ng"}`);
  const slug = String(requestUrl.searchParams.get("slug") || "").trim();
  const origin = `${requestUrl.protocol}//${requestUrl.host}`;
  const canonicalUrl = `${origin}/campus-news-update?slug=${encodeURIComponent(slug)}`;

  try {
    // Fetch the actual article page from the same Vercel deployment, not from Render.
    const pageResponse = await fetch(`${origin}/blog-details.html`, {
      redirect: "follow",
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(12000)
    });
    if (!pageResponse.ok) throw new Error(`Unable to load blog frontend (${pageResponse.status})`);
    let html = await pageResponse.text();

    let title = `Campus News & Updates | ${SITE_NAME}`;
    let description = "Read the latest campus news, student updates and educational stories on OAU ExamGuard.";
    let imageUrl = DEFAULT_IMAGE;
    let article = null;

    if (slug) {
      article = await fetchArticleBySlug(slug);
      if (article) {
        const articleTitle = stripHtml(article.title) || "Campus News Update";
        const articleText = stripHtml(article.excerpt || article.summary || article.description || article.content);
        title = `${articleTitle} | ${SITE_NAME}`;
        description = articleText.slice(0, 280) || `Read ${articleTitle} on ${SITE_NAME}.`;
        imageUrl = article.imageUrl || article.image || article.thumbnail || DEFAULT_IMAGE;
        if (!/^https?:\/\//i.test(imageUrl)) imageUrl = DEFAULT_IMAGE;
      } else {
        // A bad/unknown slug should not accidentally show a different article's data.
        title = `Article not found | ${SITE_NAME}`;
        description = "This article could not be found. Visit OAU ExamGuard for the latest campus updates.";
      }
    }

    html = setMeta(html, "title", title);
    html = setMeta(html, "description", description);
    html = setMeta(html, "ogTitle", title);
    html = setMeta(html, "ogDescription", description);
    html = setMeta(html, "ogImage", imageUrl);
    html = setMeta(html, "ogUrl", canonicalUrl);
    html = setMeta(html, "ogType", article ? "article" : "website");
    html = setMeta(html, "twCard", "summary_large_image");
    html = setMeta(html, "twTitle", title);
    html = setMeta(html, "twDescription", description);
    html = setMeta(html, "twImage", imageUrl);
    html = setMeta(html, "canonical", canonicalUrl);

    const jsonLd = article ? {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: stripHtml(article.title),
      description,
      image: [imageUrl],
      datePublished: article.date || article.createdAt || undefined,
      dateModified: article.updatedAt || article.date || article.createdAt || undefined,
      author: { "@type": "Organization", name: SITE_NAME },
      publisher: { "@type": "Organization", name: SITE_NAME },
      mainEntityOfPage: canonicalUrl
    } : null;
    if (jsonLd) {
      const script = `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`;
      html = html.replace(/<\/head>/i, `${script}\n</head>`);
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Vary", "User-Agent");
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(html);
  } catch (error) {
    console.error("Campus news social preview error:", error);
    return res.status(502).send("Unable to load this article preview. Please try again.");
  }
}
