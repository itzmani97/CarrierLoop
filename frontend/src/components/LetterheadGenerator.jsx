import React, { useState } from "react";
import { useAppContext } from "../context/AppContext";
import { buildApiUrl } from "../api";
import brandLogo from "../assets/logo.png";
import letterheadCorner from "../assets/letterhead_corner.png";

const PRESET_TEMPLATES = {
  driverConfirmation: {
    label: "Driver Employment Confirmation",
    reference: "Driver Employment Confirmation",
    body: `To Whom It May Concern,

This letter is to confirm that the referenced individual is employed as a commercial motor vehicle driver with our carrier organization in a permanent, full-time capacity. They operate commercial tractor-trailer equipment across Canada and the United States.

Duties and responsibilities:
• Picking up and delivering commercial freight safely across Canada and the USA.
• Performing daily pre-trip and post-trip vehicle inspections.
• Reporting any mechanical defects, delays, or safety issues to dispatch prior to departure.
• Verifying bills of lading (BOL), customs paperwork, and delivery documentation.

They remain an active member of our fleet in good standing. Please do not hesitate to contact us directly if you have any questions.`
  },
  authorization: {
    label: "Pickup / Delivery Authorization",
    reference: "Load Pickup Authorization",
    body: `To Whom It May Concern,

This letter serves as official authorization from our dispatch operations for our designated driver and equipment to pick up and transport the referenced commercial freight shipment.

Please release the cargo and provide all accompanying bills of lading (BOL), customs paperwork, and delivery manifests to the driver upon arrival.

Should you have any questions or require immediate dispatch verification, please contact our operations desk at (555) 000-0000 or via email at dispatch@example.com.

Thank you for your cooperation.`
  },
  employment: {
    label: "General Driver Employment Verification",
    reference: "Employment & Safety Record Verification",
    body: `To Whom It May Concern,

This letter is to officially verify that the specified individual is employed as a commercial motor vehicle driver with our carrier.

During their tenure with our fleet, they have operated commercial tractor-trailer combinations in cross-border Canadian and U.S. interstate freight operations in compliance with applicable Hours of Service (HOS) and Department of Transportation (DOT) safety regulations.

For further employment history or safety verification inquiries, please reach our administrative office at (555) 000-0000 or email dispatch@example.com.`
  },
  declaration: {
    label: "Operating Authority & Compliance",
    reference: "Carrier Declaration & Compliance Confirmation",
    body: `To Whom It May Concern,

Our carrier is an authorized, fully licensed and insured commercial freight carrier operating across Canada and the United States.

We hereby confirm that all equipment assigned to this transport meets required safety, mechanical, and regulatory standards, with comprehensive cargo and liability insurance maintained in good standing.

Please contact our dispatch and safety management team at (555) 000-0000 or dispatch@example.com if additional certificates or customs documentation are required.`
  },
  blank: {
    label: "Blank Letter",
    reference: "",
    body: ""
  }
};

export default function LetterheadGenerator() {
  const { token, showToast } = useAppContext();

  const todayStr = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  const [date, setDate] = useState(todayStr);
  const [reference, setReference] = useState(PRESET_TEMPLATES.driverConfirmation.reference);
  const [body, setBody] = useState(PRESET_TEMPLATES.driverConfirmation.body);
  const [signerName, setSignerName] = useState("Authorized Signer");
  const [signerTitle, setSignerTitle] = useState("Director");
  const [includeSignature, setIncludeSignature] = useState(true);
  const [textAlign, setTextAlign] = useState("left");
  const [downloading, setDownloading] = useState(false);
  const [downloadingBlank, setDownloadingBlank] = useState(false);

  const handleApplyTemplate = (key) => {
    const tmpl = PRESET_TEMPLATES[key];
    if (!tmpl) return;
    if (body.trim() && !window.confirm("Replace current letter body with this template?")) {
      return;
    }
    setReference(tmpl.reference || "");
    setBody(tmpl.body || "");
    showToast(`Applied template: ${tmpl.label}`);
  };

  const handleDownloadPdf = async (isBlank = false) => {
    if (isBlank) {
      setDownloadingBlank(true);
    } else {
      setDownloading(true);
    }

    try {
      const response = await fetch(buildApiUrl("/letterhead/generate"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          date,
          reference,
          body,
          isBlank,
          includeSignature,
          signerName,
          signerTitle,
          textAlign
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.message || "Failed to generate letterhead PDF");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const refSuffix = reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 25);
      a.download = isBlank
        ? "CarrierLoop_Blank_Letterhead.pdf"
        : `CarrierLoop_Letter_${refSuffix || "Official"}_${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast(isBlank ? "Blank letterhead PDF downloaded!" : "Official Letterhead PDF generated and downloaded!");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDownloading(false);
      setDownloadingBlank(false);
    }
  };

  // Helper to render parsed paragraphs and bullet points for the live preview
  const renderPreviewBody = () => {
    if (!body || !body.trim()) {
      return (
        <div
          style={{
            padding: "50px 20px",
            border: "1.5px dashed #cbd5e1",
            borderRadius: "6px",
            textAlign: "center",
            color: "#94a3b8",
            fontSize: "9.5pt",
            background: "#f8fafc",
            margin: "20px 0"
          }}
        >
          <i className="fas fa-pen-fancy" style={{ fontSize: "1.5rem", marginBottom: "8px", display: "block" }}></i>
          Letter content is empty. Type in the box on the left, or choose a quick template above.
        </div>
      );
    }

    const lines = body.split(/\r?\n/);
    const elements = [];
    let currentParagraph = [];

    const flushParagraph = (key) => {
      if (currentParagraph.length > 0) {
        elements.push(
          <p key={`p-${key}`} style={{ margin: "0 0 10px 0", textAlign: textAlign }}>
            {currentParagraph.join(" ")}
          </p>
        );
        currentParagraph = [];
      }
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        flushParagraph(idx);
        return;
      }

      const isBullet = trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("*");
      if (isBullet) {
        flushParagraph(idx);
        const bulletText = trimmed.replace(/^[\s•\-\*]+/, "").trim();
        elements.push(
          <div
            key={`bullet-${idx}`}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "8px",
              margin: "3px 0 3px 12px",
              textAlign: textAlign
            }}
          >
            <span style={{ color: "#1f2937", fontSize: "10pt", lineHeight: "1.5" }}>&bull;</span>
            <span style={{ flex: 1, lineHeight: "1.5" }}>{bulletText}</span>
          </div>
        );
      } else {
        currentParagraph.push(trimmed);
      }
    });

    flushParagraph("final");
    return elements;
  };

  return (
    <div className="letterhead-generator-wrapper" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* Top Header Card */}
      <div
        style={{
          background: "var(--card-bg, #1e293b)",
          padding: "1.25rem 1.5rem",
          borderRadius: "10px",
          border: "1px solid var(--border-color, #334155)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem"
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--ink-rich, #f8fafc)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <i className="fas fa-file-signature" style={{ color: "#c8102e" }}></i>
            Official Company Letterhead Generator
          </h2>
          <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--ink-muted, #94a3b8)" }}>
            Generate verified carrier letters matching official company stationery or export blank branded templates.
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleDownloadPdf(true)}
            disabled={downloadingBlank}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "#334155",
              color: "#f8fafc",
              border: "1px solid #475569",
              padding: "0.55rem 1rem",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "0.85rem"
            }}
          >
            <i className="fas fa-file-pdf"></i>
            {downloadingBlank ? "Generating Blank..." : "Download Blank Letterhead"}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleDownloadPdf(false)}
            disabled={downloading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "#c8102e",
              color: "#ffffff",
              border: "none",
              padding: "0.55rem 1.25rem",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "0.85rem",
              boxShadow: "0 2px 8px rgba(200, 16, 46, 0.35)"
            }}
          >
            <i className="fas fa-download"></i>
            {downloading ? "Generating PDF..." : "Download Completed Letter"}
          </button>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(340px, 460px) 1fr",
          gap: "1.5rem",
          alignItems: "start"
        }}
      >
        {/* Left Column: Form & Controls */}
        <div
          style={{
            background: "var(--card-bg, #1e293b)",
            padding: "1.25rem",
            borderRadius: "10px",
            border: "1px solid var(--border-color, #334155)",
            display: "flex",
            flexDirection: "column",
            gap: "1.2rem"
          }}
        >
          {/* Preset Template Selector */}
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>
              Quick Templates
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
              {Object.entries(PRESET_TEMPLATES).map(([key, t]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleApplyTemplate(key)}
                  style={{
                    fontSize: "0.75rem",
                    padding: "5px 9px",
                    borderRadius: "4px",
                    border: "1px solid #475569",
                    background: "#0f172a",
                    color: "#cbd5e1",
                    cursor: "pointer",
                    fontWeight: 600
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Input */}
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>
              Date
            </label>
            <input
              type="text"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="e.g. October 26, 2026"
              style={{
                width: "100%",
                padding: "8px 10px",
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "6px",
                color: "#f8fafc",
                fontSize: "0.9rem"
              }}
            />
          </div>

          {/* Reference Input */}
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>
              Subject / Reference (Re:)
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. Driver Name or Load #1001"
              style={{
                width: "100%",
                padding: "8px 10px",
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "6px",
                color: "#f8fafc",
                fontSize: "0.9rem"
              }}
            />
          </div>

          {/* Letter Body Textarea */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Letter Content / Message
              </label>
              <button
                type="button"
                onClick={() => setBody("")}
                style={{ fontSize: "0.7rem", color: "#94a3b8", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}
              >
                Clear
              </button>
            </div>
            <textarea
              rows={12}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Type or paste the letter body here... Use a blank line between paragraphs, and bullet points starting with • or -."
              style={{
                width: "100%",
                padding: "10px",
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "6px",
                color: "#f8fafc",
                fontSize: "0.88rem",
                lineHeight: "1.5",
                fontFamily: "inherit",
                resize: "vertical"
              }}
            />
          </div>

          {/* Signer Customization */}
          <div
            style={{
              padding: "12px",
              background: "#0f172a",
              border: "1px solid #334155",
              borderRadius: "6px",
              display: "flex",
              flexDirection: "column",
              gap: "8px"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase" }}>
                Signer & Title
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", color: "#cbd5e1", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={includeSignature}
                  onChange={(e) => setIncludeSignature(e.target.checked)}
                />
                Include Signature
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Signer Name"
                style={{
                  padding: "6px 8px",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: "4px",
                  color: "#f8fafc",
                  fontSize: "0.82rem"
                }}
              />
              <input
                type="text"
                value={signerTitle}
                onChange={(e) => setSignerTitle(e.target.value)}
                placeholder="Signer Title"
                style={{
                  padding: "6px 8px",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: "4px",
                  color: "#f8fafc",
                  fontSize: "0.82rem"
                }}
              />
            </div>
          </div>

          {/* Alignment Controls */}
          <div
            style={{
              padding: "10px 12px",
              background: "#0f172a",
              border: "1px solid #334155",
              borderRadius: "6px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between"
            }}
          >
            <span style={{ fontSize: "0.8rem", color: "#cbd5e1", fontWeight: 600 }}>Text Alignment:</span>
            <div style={{ display: "inline-flex", background: "#1e293b", padding: "2px", borderRadius: "4px" }}>
              <button
                type="button"
                onClick={() => setTextAlign("left")}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  borderRadius: "3px",
                  border: "none",
                  cursor: "pointer",
                  background: textAlign === "left" ? "#c8102e" : "transparent",
                  color: textAlign === "left" ? "#ffffff" : "#94a3b8"
                }}
              >
                Left
              </button>
              <button
                type="button"
                onClick={() => setTextAlign("justify")}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  borderRadius: "3px",
                  border: "none",
                  cursor: "pointer",
                  background: textAlign === "justify" ? "#c8102e" : "transparent",
                  color: textAlign === "justify" ? "#ffffff" : "#94a3b8"
                }}
              >
                Justify
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Sheet Preview */}
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--ink-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Live Letterhead Preview (Letter Size)
            </span>
            <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
              Exact 1:1 Vector Replica &bull; Ready to Print/Export
            </span>
          </div>

          {/* Simulated White Paper Sheet */}
          <div
            style={{
              background: "#ffffff",
              color: "#1e293b",
              borderRadius: "8px",
              boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
              padding: "36px 44px 28px",
              minHeight: "820px",
              position: "relative",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
            }}
          >
            {/* Top Branded Header */}
            <div style={{ textAlign: "center", marginBottom: "20px" }}>
              <img
                src={brandLogo}
                alt="CarrierLoop Logo"
                style={{ height: "54px", width: "auto", display: "inline-block", objectFit: "contain" }}
              />
              <div
                style={{
                  color: "#c8102e",
                  fontWeight: 800,
                  fontSize: "11.5pt",
                  letterSpacing: "0.2px",
                  marginTop: "8px",
                  textTransform: "none"
                }}
              >
                123 Main Street, City, State/Province, Postal
              </div>
              <div
                style={{
                  height: "1.5px",
                  background: "#c8102e",
                  width: "100%",
                  marginTop: "16px"
                }}
              ></div>
            </div>

            {/* Content Body Area */}
            <div style={{ flex: 1, zIndex: 2, marginBottom: "90px" }}>
              {/* Date */}
              {date && (
                <div style={{ fontSize: "11.5pt", color: "#111827", marginBottom: "16px" }}>
                  {date}
                </div>
              )}

              {/* Reference */}
              {reference && (
                <div style={{ fontSize: "11pt", color: "#111827", marginBottom: "18px" }}>
                  <span>Re: </span>
                  <strong style={{ fontWeight: 800 }}>
                    {reference.trim().toLowerCase().startsWith("re:")
                      ? reference.trim().slice(3).trim()
                      : reference.trim().toLowerCase().startsWith("ref:")
                      ? reference.trim().slice(4).trim()
                      : reference.trim()}
                  </strong>
                </div>
              )}

              {/* Parsed Letter Body */}
              <div style={{ fontSize: "10.5pt", lineHeight: "1.55", color: "#1f2937" }}>
                {renderPreviewBody()}
              </div>

              {/* Signer Block */}
              <div style={{ marginTop: "24px" }}>
                <div style={{ fontSize: "13.5pt", fontWeight: 800, color: "#111827" }}>
                  {signerName}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "4px" }}>
                  <span style={{ fontSize: "11.5pt", color: "#111827" }}>
                    {signerTitle}
                  </span>
                  {includeSignature && (
                    <span
                      style={{
                        fontFamily: "Georgia, 'Times New Roman', serif",
                        fontStyle: "italic",
                        fontSize: "10.5pt",
                        color: "#334155",
                        borderBottom: "1px solid #94a3b8",
                        padding: "0 8px 1px 8px"
                      }}
                    >
                      {signerName || "Authorized Signature"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Footer Area */}
            <div
              style={{
                position: "absolute",
                bottom: "24px",
                left: "44px",
                right: "44px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                pointerEvents: "none",
                zIndex: 1
              }}
            >
              {/* Left Connected Contact Badges */}
              <div style={{ display: "flex", flexDirection: "column", gap: "14px", position: "relative" }}>
                {/* Connecting Vertical Red Line */}
                <div
                  style={{
                    position: "absolute",
                    left: "8px",
                    top: "10px",
                    bottom: "10px",
                    width: "2px",
                    background: "#c8102e",
                    zIndex: 0
                  }}
                ></div>

                {/* Badge 1: Phone */}
                <div style={{ display: "flex", alignItems: "center", gap: "12px", zIndex: 1 }}>
                  <div
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      background: "#c8102e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#ffffff",
                      fontSize: "8px"
                    }}
                  >
                    <i className="fas fa-phone"></i>
                  </div>
                  <div style={{ fontSize: "8pt", color: "#1f2937", lineHeight: "1.3" }}>
                    <div>(555) 000-0000</div>
                  </div>
                </div>

                {/* Badge 2: Web / Email */}
                <div style={{ display: "flex", alignItems: "center", gap: "12px", zIndex: 1 }}>
                  <div
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      background: "#c8102e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#ffffff",
                      fontSize: "8px"
                    }}
                  >
                    <i className="fas fa-globe"></i>
                  </div>
                  <div style={{ fontSize: "8pt", color: "#1f2937", lineHeight: "1.3" }}>
                    <div>dispatch@example.com</div>
                    <div>www.example.com</div>
                  </div>
                </div>

                {/* Badge 3: Address / Location */}
                <div style={{ display: "flex", alignItems: "center", gap: "12px", zIndex: 1 }}>
                  <div
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      background: "#c8102e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#ffffff",
                      fontSize: "8px"
                    }}
                  >
                    <i className="fas fa-map-marker-alt"></i>
                  </div>
                  <div style={{ fontSize: "8pt", color: "#1f2937", lineHeight: "1.3" }}>
                    <div>123 Main Street</div>
                    <div>City, State/Province, Postal</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Decorative Corner Graphic */}
            <img
              src={letterheadCorner}
              alt="Corner Graphic"
              style={{
                position: "absolute",
                right: 0,
                bottom: 0,
                width: "210px",
                height: "auto",
                pointerEvents: "none",
                zIndex: 0
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
