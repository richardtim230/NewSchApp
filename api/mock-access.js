const BACKEND_URL = (
  process.env.EXAMCOMPASS_BACKEND_URL ||
  "https://examguide-cmc6.onrender.com"
).replace(/\/+$/, "");

const CLOUDINARY_BASE = "https://res.cloudinary.com/da7o22rnq/image/upload";
const CLOUDINARY_SOURCE =
  "v1796678551/editor-uploads/ve9gryeq9qbuerxvfmlj.png";

function clean(value, max = 100) {
  return String(value ?? "")
    .replace(/[<>\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setTag(html, regex, replacement) {
  if (regex.test(html)) return html.replace(regex, replacement);
  return html.replace(/<\/head>/i, `${replacement}\n</head>`);
}

function cloudinaryText(value, max = 42) {
  return encodeURIComponent(
    clean(value, max).replace(/[\/,:%]/g, " ")
  );
}

function buildPreviewImage(course, examType, durationText) {
  const courseText = cloudinaryText(course || "EXAM PRACTICE", 38);
  const typeText = cloudinaryText(examType || "MOCK EXAM", 24);
  const duration = cloudinaryText(durationText || "PRACTICE WITH CONFIDENCE", 32);

  // Text overlays are rendered by Cloudinary on the existing ExamCompass
  // branded image, producing a crawler-readable 1200x630 social card.
  const transformations = [
    "c_fill,w_1200,h_630",
    `l_text:Arial_78_bold:${courseText},c_fit,w_1020,h_180,co_rgb:ffffff,g_north,y_105`,
    `l_text:Arial_38_bold:${typeText},c_fit,w_1000,h_90,co_rgb:62e6a4,g_center,y_15`,
    `l_text:Arial_30:${duration},c_fit,w_1000,h_80,co_rgb:ffffff,g_south,y_105`
  ].join("/");

  return `${CLOUDINARY_BASE}/${transformations}/${CLOUDINARY_SOURCE}`;
}

function unwrapExam(payload) {
  if (!payload || typeof payload !== "object") return {};
  return payload.exam ||
    payload.examSet ||
    payload.data?.exam ||
    payload.data?.examSet ||
    payload.data ||
    payload;
}

async function fetchExamMetadata(accessCode) {
  const endpoint =
    `${BACKEND_URL}/api/public/exam-preview?accessCode=${encodeURIComponent(accessCode)}`;

  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000)
  });

  if (!response.ok) {
    console.warn(
      `Exam preview metadata endpoint returned HTTP ${response.status}`
    );
    return {};
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    console.warn("Exam preview metadata endpoint did not return JSON.");
    return {};
  }

  return unwrapExam(await response.json());
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method not allowed");
  }

  const requestUrl = new URL(
    req.url,
    `https://${req.headers.host || "www.examguard.com.ng"}`
  );

  const accessCode = clean(requestUrl.searchParams.get("accessCode"), 100);
  const requestedCourse = clean(
    requestUrl.searchParams.get("courseCode") ||
    requestUrl.searchParams.get("examCode") ||
    requestUrl.searchParams.get("subject"),
    50
  );
  const requestedType = clean(
    requestUrl.searchParams.get("type") ||
    requestUrl.searchParams.get("examType") ||
    "cbt",
    20
  ).toLowerCase();

  const origin = requestUrl.origin;
  const typeLabels = {
    cbt: "CBT MOCK EXAM",
    theory: "THEORY MOCK EXAM",
    hybrid: "HYBRID MOCK EXAM"
  };

  try {
    // Vercel serves the actual exam access page; Render is used only for
    // optional public exam metadata.
    const pageResponse = await fetch(`${origin}/tutor/mock.html`, {
      redirect: "follow",
      headers: { Accept: "text/html" }
    });

    if (!pageResponse.ok) {
      throw new Error(`Unable to load /tutor/mock.html (HTTP ${pageResponse.status})`);
    }

    let html = await pageResponse.text();
    let exam = {};

    if (accessCode) {
      try {
        exam = await fetchExamMetadata(accessCode);
      } catch (error) {
        // Keep the preview useful even when Render is waking up or its
        // optional metadata endpoint is unavailable.
        console.warn("Could not retrieve public exam metadata:", error.message);
      }
    }

    const subject = clean(
      exam.subject ||
      exam.courseName ||
      exam.name ||
      requestedCourse ||
      exam.title ||
      "Mock Examination",
      90
    );

    const course = clean(
      requestedCourse ||
      exam.courseCode ||
      exam.course ||
      subject,
      50
    ).toUpperCase();

    const examName = clean(
      exam.title ||
      exam.examTitle ||
      subject ||
      `${course} Mock Examination`,
      100
    );

    const rawType = clean(
      exam.examType || exam.type || requestedType,
      20
    ).toLowerCase();

    const typeLabel = typeLabels[rawType] || "MOCK EXAM";

    const durationValue = Number(
      exam.duration ??
      exam.durationSeconds ??
      exam.timeLimit ??
      0
    );

    // The existing exam page stores duration in seconds.
    const durationMinutes =
      Number.isFinite(durationValue) && durationValue > 0
        ? Math.max(1, Math.round(durationValue > 1000 ? durationValue / 60 : durationValue / 60))
        : null;

    const durationText = durationMinutes
      ? `${durationMinutes} MINUTES`
      : "ONLINE EXAM PRACTICE";

    const title = `${examName} | ${typeLabel} | ExamCompass Africa`;
    const description = [
      `${subject}${course && course !== subject.toUpperCase() ? ` (${course})` : ""}`,
      `${typeLabel.toLowerCase()} on ExamCompass Africa`,
      durationMinutes ? `Duration: ${durationMinutes} minutes` : "",
      "Open the link to access your examination."
    ].filter(Boolean).join(". ");

    const imageUrl = buildPreviewImage(course, typeLabel, durationText);

    // Do not expose the access code in canonical or social metadata.
    const canonical = new URL("/mock-access", origin);
    if (course) canonical.searchParams.set("courseCode", course);
    canonical.searchParams.set("type", rawType);

    const safeTitle = escapeHtml(title);
    const safeDescription = escapeHtml(description);
    const safeImage = escapeHtml(imageUrl);
    const safeCanonical = escapeHtml(canonical.toString());

    html = setTag(
      html,
      /<title\b[^>]*>[\s\S]*?<\/title>/i,
      `<title>${safeTitle}</title>`
    );
    html = setTag(
      html,
      /<meta\s+name=["']description["'][^>]*>/i,
      `<meta name="description" content="${safeDescription}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:site_name["'][^>]*>/i,
      `<meta property="og:site_name" content="ExamCompass Africa">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:type["'][^>]*>/i,
      `<meta property="og:type" content="website">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:title["'][^>]*>/i,
      `<meta property="og:title" content="${safeTitle}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:description["'][^>]*>/i,
      `<meta property="og:description" content="${safeDescription}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image["'][^>]*>/i,
      `<meta property="og:image" content="${safeImage}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image:secure_url["'][^>]*>/i,
      `<meta property="og:image:secure_url" content="${safeImage}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image:type["'][^>]*>/i,
      `<meta property="og:image:type" content="image/png">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image:width["'][^>]*>/i,
      `<meta property="og:image:width" content="1200">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image:height["'][^>]*>/i,
      `<meta property="og:image:height" content="630">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:image:alt["'][^>]*>/i,
      `<meta property="og:image:alt" content="${escapeHtml(`${course} ${typeLabel} preview - ExamCompass Africa`)}">`
    );
    html = setTag(
      html,
      /<meta\s+property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${safeCanonical}">`
    );
    html = setTag(
      html,
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${safeCanonical}">`
    );
    html = setTag(
      html,
      /<meta\s+name=["']twitter:card["'][^>]*>/i,
      `<meta name="twitter:card" content="summary_large_image">`
    );
    html = setTag(
      html,
      /<meta\s+name=["']twitter:title["'][^>]*>/i,
      `<meta name="twitter:title" content="${safeTitle}">`
    );
    html = setTag(
      html,
      /<meta\s+name=["']twitter:description["'][^>]*>/i,
      `<meta name="twitter:description" content="${safeDescription}">`
    );
    html = setTag(
      html,
      /<meta\s+name=["']twitter:image["'][^>]*>/i,
      `<meta name="twitter:image" content="${safeImage}">`
    );

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
    res.setHeader("X-Robots-Tag", "noindex, follow");
    return res.status(200).send(html);
  } catch (error) {
    console.error("Mock-access social preview error:", error);
    return res.status(502).send(
      "Unable to load the mock examination page. Please try again."
    );
  }
}
