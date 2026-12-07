import React from "react";
import { ImageResponse } from "@vercel/og";

export const config = { runtime: "edge" };

function safeText(value, fallback, maxLength) {
  const cleaned = String(value || "")
    .replace(/[<>\\r\\n]+/g, " ")
    .replace(/\\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
}

export default async function handler(req) {
  const url = new URL(req.url);
  const title = safeText(url.searchParams.get("title"), "Online Mock Exams", 90);
  const code = safeText(url.searchParams.get("code"), "EXAM PRACTICE", 45);
  const backgroundImage = new URL(
    "/assets/examcompass-social-preview.jpg",
    url.origin
  ).toString();

  const longTitle = title.length > 52;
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
          padding: "16px 66px 18px",
          boxSizing: "border-box",
          background: "linear-gradient(100deg, rgba(3,12,31,0.98), rgba(7,27,59,0.96))",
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
            letterSpacing: "3px",
            textTransform: "uppercase",
            marginBottom: "9px",
            display: "flex",
            lineHeight: 1.1
          }
        },
        code
      ),
      React.createElement(
        "div",
        {
          style: {
            color: "#ffffff",
            fontSize: longTitle ? "32px" : "40px",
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
