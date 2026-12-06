const BACKEND_URL = (process.env.EXAMCOMPASS_BACKEND_URL || "https://examguard-8rxe.onrender.com").replace(/\/+$/, "");
const DEFAULT_IMAGE = "https://res.cloudinary.com/da7o22rnq/image/upload/v1766033098/editor-uploads/hqkaws7fzstlyyuamlxf.png";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setMeta(html, pattern, replacement) {
  return html.replace(pattern, replacement);
}

function makePreviewImage(subject, durationMinutes, typeLabel) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || "da7o22rnq";
  const base = `https://res.cloudinary.com/${cloud}/image/upload`;
  const subjectText = encodeURIComponent(subject || "Mock Exam");
  const durationText = encodeURIComponent(durationMinutes ? `${durationMinutes} MINUTES` : "MOCK EXAM");
  const typeText = encodeURIComponent(typeLabel.toUpperCase());
  const layers = [
    `l_text:Arial_80_bold:${subjectText},c_fit,w_900,h_260,co_rgb:1e40af,g_north,y_75`,
    `l_text:Arial_42_bold:${durationText},c_fit,w_900,h_100,co_rgb:666666,g_center,y_15`,
    `l_text:Arial_32_bold:${typeText},c_fit,w_900,h_100,co_rgb:ffd500,g_south,y_55`
  ].join("/");
  return `${base}/c_fill,w_1200,h_630/${layers}/v1766033098/editor-uploads/hqkaws7fzstlyyuamlxf.png`;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method not allowed");
  }

  const requestUrl = new URL(req.url, `https://${req.headers.host || "www.examguard.com.ng"}`);
  const accessCode = (requestUrl.searchParams.get("accessCode") || "").trim();
  const requestedCourse = (requestUrl.searchParams.get("courseCode") || "").trim();
  const requestedType = (requestUrl.searchParams.get("type") || "").trim().toLowerCase();
  const origin = `${requestUrl.protocol}//${requestUrl.host}`;
  const canonicalUrl = `${origin}/mock-access`;

  try {
    // Fetch the actual static frontend from Vercel. Render is used only as the API backend.
    const pageResponse = await fetch(`${origin}/tutor/mock.html`, { redirect: "follow" });
    if (!pageResponse.ok) throw new Error(`Unable to load mock frontend (${pageResponse.status})`);
    let html = await pageResponse.text();

    let title = "ExamCompass Africa | Online Mock Exams & Exam Practice";
    let description = "Access online mock exams and focused exam practice on ExamCompass Africa. Your exam, our priority.";
    let imageUrl = DEFAULT_IMAGE;

    if (accessCode) {
      const metadataUrl = `${BACKEND_URL}/api/public/exam-preview?accessCode=${encodeURIComponent(accessCode)}`;
      const metadataResponse = await fetch(metadataUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000)
      });

      if (metadataResponse.ok) {
        const exam = await metadataResponse.json();
        const subject = String(exam.subject || requestedCourse || exam.title || "Mock Exam").trim();
        const examName = String(exam.title || subject || "Mock Exam").trim();
        const durationSeconds = Number(exam.duration);
        const durationMinutes = Number.isFinite(durationSeconds) && durationSeconds > 0
          ? Math.max(1, Math.round(durationSeconds / 60)) : null;
        const type = String(exam.examType || requestedType || "cbt").toLowerCase();
        const labels = { cbt: "Multiple-choice CBT", theory: "Theory examination", hybrid: "Hybrid examination" };
        const typeLabel = labels[type] || "Mock examination";
        const context = [exam.examCategory, exam.institutionName, exam.academicLevel || exam.studyLevel]
          .map(value => String(value || "").trim()).filter(Boolean).join(" · ");
        const durationText = durationMinutes ? ` Duration: ${durationMinutes} minutes.` : "";

        title = `${examName} Mock Exam | ExamCompass Africa`;
        description = `Prepare for ${subject} with this ${typeLabel.toLowerCase()} on ExamCompass Africa.${context ? ` ${context}.` : ""}${durationText} Open the exam to practise and test your readiness.`;
        imageUrl = makePreviewImage(subject, durationMinutes, typeLabel);
      }
    }

    const safeTitle = escapeHtml(title);
    const safeDescription = escapeHtml(description);
    const safeImage = escapeHtml(imageUrl);
    const safeCanonical = escapeHtml(canonicalUrl);

    html = setMeta(html, /<title\b[^>]*id=["']page-title["'][^>]*>[\s\S]*?<\/title>/i,
      `<title id="page-title">${safeTitle}</title>`);
    html = setMeta(html, /(<meta\s+name=["']description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeDescription}$2`);
    html = setMeta(html, /(<meta\s+property=["']og:site_name["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1ExamCompass Africa$2`);
    html = setMeta(html, /(<meta\s+property=["']og:title["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeTitle}$2`);
    html = setMeta(html, /(<meta\s+property=["']og:description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeDescription}$2`);
    html = setMeta(html, /(<meta\s+property=["']og:image["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeImage}$2`);
    html = setMeta(html, /(<meta\s+property=["']og:url["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeCanonical}$2`);
    html = setMeta(html, /(<link\s+rel=["']canonical["'][^>]*href=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeCanonical}$2`);
    html = setMeta(html, /(<meta\s+name=["']twitter:title["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeTitle}$2`);
    html = setMeta(html, /(<meta\s+name=["']twitter:description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeDescription}$2`);
    html = setMeta(html, /(<meta\s+name=["']twitter:image["'][^>]*content=["'])[^"']*(["'][^>]*>)/i,
      `$1${safeImage}$2`);

    // Keep all app-facing query parameters intact; only social canonical metadata omits the access code.
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.status(200).send(html);
  } catch (error) {
    console.error("Mock-access social preview error:", error);
    return res.status(502).send("Unable to load the mock exam page. Please try again.");
  }
}
