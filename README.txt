ExamCompass Africa SEO update

Files in this package:
- index.html: your uploaded homepage file with SEO title, description, canonical URL, robots directive, Open Graph/Twitter sharing metadata, and Organization/WebSite/WebPage structured data added to the head. Existing page content, styles, and scripts have been preserved.
- sitemap.xml: XML sitemap using the www hostname consistently.

Before publishing:
1. Confirm https://www.examguard.com.ng/ is the canonical host and that the non-www host redirects to it. If your live canonical host is non-www, change the host consistently in both files.
2. Confirm every sitemap URL returns HTTP 200, is public, and is not marked noindex. Remove any URL that redirects, is private, or is not a real page. The /mock-exams route is included because it is linked from the supplied index.html.
3. Confirm /assets/examcompass-social-preview.png exists and is publicly accessible. If not, change the OG/Twitter image tags to the actual public preview-image URL.
4. Upload index.html to the correct homepage location and sitemap.xml to the website root so it is available at https://www.examguard.com.ng/sitemap.xml.
5. Submit the sitemap in Google Search Console and Bing Webmaster Tools.

The sitemap intentionally omits changefreq and priority; Google ignores those fields. Add lastmod only when you can provide accurate modification dates.
