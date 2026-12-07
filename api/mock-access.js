const BACKEND_URL = (
  process.env.EXAMCOMPASS_BACKEND_URL ||
  "https://examguide.onrender.com"
).replace(/\/+$/, "");

// Dynamic image endpoint adds the exam title and course code to the selected branded thumbnail.
const PREVIEW_IMAGE_PATH = "/api/mock-access-image";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clean(value, max = 90) {
  return String(value ?? "")
    .replace(/[<>\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function setTag(html, regex, replacement) {
  return regex.test(html)
    ? html.replace(regex, replacement)
    : html.replace(/<\/head>/i, `${replacement}\n</head>`);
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

  const accessCode = clean(
    requestUrl.searchParams.get("accessCode"),
    100
  );

  const requestedCourse = clean(
    requestUrl.searchParams.get("courseCode"),
    40
  );

  const requestedType = clean(
    requestUrl.searchParams.get("type"),
    20
  ).toLowerCase();

  const origin = `${requestUrl.protocol}//${requestUrl.host}`;
  const canonicalUrl = `${origin}/mock-access`;

  try {
    // Load the actual mock examination frontend from Vercel.
    const pageResponse = await fetch(
      `${origin}/tutor/mock.html`,
      { redirect: "follow" }
    );

    if (!pageResponse.ok) {
      throw new Error(
        `Unable to load mock frontend (${pageResponse.status})`
      );
    }

    let html = await pageResponse.text();

    // Default social preview information.
    let title =
      "ExamCompass Africa | Online Mock Exams & Exam Practice";

    let description =
      "Access online mock exams and focused exam practice on ExamCompass Africa.";
    let previewExamTitle = "Online Mock Exams";
    let previewCourseCode = requestedCourse || "EXAM PRACTICE";

    // The final image URL is assembled after exam title and course code are known.
    let imageUrl = new URL(PREVIEW_IMAGE_PATH, origin).toString();

    // Use URL course code as a fallback even if Render metadata is unavailable.
    if (requestedCourse) previewCourseCode = requestedCourse;

    // Retrieve public examination metadata when an access code exists.
    if (accessCode) {
      const metadataUrl =
        `${BACKEND_URL}/api/public/exam-preview` +
        `?accessCode=${encodeURIComponent(accessCode)}`;

      const metadataResponse = await fetch(metadataUrl, {
        headers: {
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(10000)
      });

      if (metadataResponse.ok) {
        const exam = await metadataResponse.json();

        const subject = clean(
          exam.subject ||
          requestedCourse ||
          exam.title ||
          "Mock Exam"
        );

        const examName = clean(
          exam.title || subject || "Mock Examination"
        );

        const course = clean(
          requestedCourse || exam.courseCode || ""
        );

        const durationSeconds = Number(exam.duration);

        const durationMinutes =
          Number.isFinite(durationSeconds) && durationSeconds > 0
            ? Math.max(1, Math.round(durationSeconds / 60))
            : null;

        const rawType = clean(
          exam.examType || requestedType || "cbt",
          20
        ).toLowerCase();

        const typeLabels = {
          cbt: "CBT",
          theory: "THEORY",
          hybrid: "HYBRID"
        };

        const type = typeLabels[rawType] || "MOCK EXAM";

        const context = [
          exam.examCategory,
          exam.institutionName,
          exam.academicLevel || exam.studyLevel
        ]
          .map(value => clean(value, 60))
          .filter(Boolean)
          .join(" · ");

        title =
          `${examName} Mock Exam | ExamCompass Africa`;
        previewExamTitle = examName;
        previewCourseCode = course || requestedCourse || "EXAM PRACTICE";

        description =
          `${subject}` +
          `${course ? ` (${course})` : ""} ` +
          `${type.toLowerCase()} mock examination on ExamCompass Africa.` +
          `${context ? ` ${context}.` : ""}` +
          `${durationMinutes ? ` Duration: ${durationMinutes} minutes.` : ""} ` +
          `Open the link to practise.`;
      }
    }

    // Build a dedicated PNG preview with a clean title/code underlay.
    const imageEndpoint = new URL(PREVIEW_IMAGE_PATH, origin);
    imageEndpoint.searchParams.set("title", previewExamTitle);
    imageEndpoint.searchParams.set("code", previewCourseCode);
    imageUrl = imageEndpoint.toString();

    // Escape all dynamic content before inserting it into HTML.
    const safeTitle = escapeHtml(title);
    const safeDescription = escapeHtml(description);
    const safeImage = escapeHtml(imageUrl);
    const safeCanonical = escapeHtml(canonicalUrl);

    // ==========================================
    // STANDARD HTML METADATA
    // ==========================================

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

    // ==========================================
    // OPEN GRAPH METADATA FOR WHATSAPP
    // ==========================================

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

    // Explicit HTTPS image URL.
    html = setTag(
      html,
      /<meta\s+property=["']og:image:secure_url["'][^>]*>/i,
      `<meta property="og:image:secure_url" content="${safeImage}">`
    );

    // Image format.
    html = setTag(
      html,
      /<meta\s+property=["']og:image:type["'][^>]*>/i,
      `<meta property="og:image:type" content="image/png">`
    );

    // Image dimensions.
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

    // Image accessibility description.
    html = setTag(
      html,
      /<meta\s+property=["']og:image:alt["'][^>]*>/i,
      `<meta property="og:image:alt" content="ExamCompass Africa Mock Examination">`
    );

    html = setTag(
      html,
      /<meta\s+property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${safeCanonical}">`
    );

    // ==========================================
    // CANONICAL URL
    // ==========================================

    html = setTag(
      html,
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${safeCanonical}">`
    );

    // ==========================================
    // TWITTER / X SOCIAL PREVIEW
    // ==========================================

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

    // ==========================================
    // RESPONSE HEADERS
    // ==========================================

    res.setHeader(
      "Content-Type",
      "text/html; charset=utf-8"
    );

    // Prevent stale HTML metadata from being cached.
    res.setHeader(
      "Cache-Control",
      "no-store, max-age=0"
    );

    return res.status(200).send(html);

  } catch (error) {
    console.error(
      "Mock-access social preview error:",
      error
    );

    return res
      .status(502)
      .send(
        "Unable to load the mock exam page. Please try again."
      );
  }
}
