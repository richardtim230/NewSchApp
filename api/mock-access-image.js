import React from "react";
import { ImageResponse } from "@vercel/og";

export const config = { runtime: "edge" };

function safeText(value, fallback, maxLength) {
  const cleaned = String(value || "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
}

export default async function handler(req) {
  const url = new URL(req.url);
  const title = safeText(url.searchParams.get("title"), "Online Mock Exams", 90);
  const code = safeText(url.searchParams.get("code"), "EXAM PRACTICE", 45);

  // The image is a normal static asset served by Vercel, not bundled into
  // this Edge Function. This keeps the function comfortably below 1 MB.
  const backgroundImage = new URL(
    "/assets/examcompass-social-preview.jpg",
    url.origin
  ).toString();

  const element = React.createElement(
    "div",
    {
      style: {
        width: "1200px",
        height: "630px",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#061633",
        fontFamily: "Arial, sans-serif"
      }
    },
    React.createElement("img", {
      src: backgroundImage,
      width: 1200,
      height: 630,
      style: {
        position: "absolute",
        inset: 0,
        width: "1200px",
        height: "630px",
        objectFit: "cover"
      }
    }),
    React.createElement(
      "div",
      {
        style: {
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: "154px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "18px 66px 20px",
          boxSizing: "border-box",
          background: "linear-gradient(90deg, rgba(3,13,34,0.97), rgba(5,25,58,0.94))",
          borderTop: "4px solid #e9b83e"
        }
      },
      React.createElement(
        "div",
        {
          style: {
            color: "#f2c85c",
            fontSize: "20px",
            fontWeight: 700,
            letterSpacing: "4px",
            textTransform: "uppercase",
            marginBottom: "8px",
            display: "flex"
          }
        },
        code
      ),
      React.createElement(
        "div",
        {
          style: {
            color: "#ffffff",
            fontSize: title.length > 52 ? "34px" : "42px",
            fontWeight: 700,
            lineHeight: 1.12,
            display: "flex",
            maxWidth: "1060px",
            overflow: "hidden"
          }
        },
        title
      )
    )
  );

  return new ImageResponse(element, {
    width: 1200,
    height: 630,
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "Content-Type": "image/png"
    }
  });
}
