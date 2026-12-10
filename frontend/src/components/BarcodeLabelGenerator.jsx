import React, { useState, useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { useAppContext } from "../context/AppContext";

export default function BarcodeLabelGenerator() {
  const { showToast } = useAppContext();

  // Configuration State
  const [carrierCode, setCarrierCode] = useState("1A2B");
  const [labelType, setLabelType] = useState("PARS"); // 'PARS', 'PAPS', 'CUSTOM'
  const [customType, setCustomType] = useState("");
  const [sequenceNumber, setSequenceNumber] = useState("002073");
  const [companyName, setCompanyName] = useState("CARRIERLOOP LOGISTICS");
  const [barcodeFormat, setBarcodeFormat] = useState("CODE128");
  const [encodeSpace, setEncodeSpace] = useState(false);
  const [sheetMode, setSheetMode] = useState("sequential"); // 'sequential' or 'identical'
  const [sheetLabelsCount, setSheetLabelsCount] = useState(30);

  const barcodeSvgRef = useRef(null);
  const stickerRef = useRef(null);

  // Derive human readable and encoded text
  const typeText = labelType === "CUSTOM" ? customType.trim().toUpperCase() : labelType;
  const humanReadableText = [carrierCode.trim(), typeText, sequenceNumber.trim()].filter(Boolean).join(" ");
  const encodedText = encodeSpace
    ? humanReadableText
    : [carrierCode.trim(), typeText, sequenceNumber.trim()].filter(Boolean).join("");

  // Re-generate barcode SVG whenever configuration changes
  useEffect(() => {
    if (!barcodeSvgRef.current) return;
    if (!encodedText.trim()) return;

    try {
      JsBarcode(barcodeSvgRef.current, encodedText, {
        format: barcodeFormat,
        lineColor: "#000000",
        width: 2,
        height: 60,
        displayValue: false, // We render our own clean, exact human-readable text below
        margin: 0
      });
    } catch (err) {
      console.warn("Barcode rendering error:", err.message);
    }
  }, [encodedText, barcodeFormat]);

  // Quick increment/decrement maintaining zero-padding
  const handleIncrement = (delta) => {
    const raw = sequenceNumber.trim();
    const len = raw.length;
    const num = parseInt(raw, 10);
    if (isNaN(num)) return;
    const nextNum = Math.max(0, num + delta);
    setSequenceNumber(String(nextNum).padStart(len, "0"));
  };

  // Preset switchers
  const applyPreset = (preset) => {
    if (preset === "pars") {
      setCarrierCode("1A2B");
      setLabelType("PARS");
      setCompanyName("CARRIERLOOP LOGISTICS");
      setEncodeSpace(false);
    } else if (preset === "paps") {
      setCarrierCode("CRLP");
      setLabelType("PAPS");
      setCompanyName("CARRIERLOOP LOGISTICS");
      setEncodeSpace(false);
    }
  };

  // Helper to render a sticker canvas element for copy/download
  const renderStickerToCanvas = (encoded, human, company) => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 175;
      const ctx = canvas.getContext("2d");

      // White background with rounded corners
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Create a temporary SVG element for barcode rendering
      const tempSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      try {
        JsBarcode(tempSvg, encoded, {
          format: barcodeFormat,
          lineColor: "#000000",
          width: 2,
          height: 65,
          displayValue: false,
          margin: 0
        });
      } catch (e) {
        return reject(e);
      }

      const svgData = new XMLSerializer().serializeToString(tempSvg);
      const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const URL = window.URL || window.webkitURL || window;
      const blobURL = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        // Draw barcode centered horizontally at top
        const barcodeWidth = Math.min(img.width, 360);
        const startX = (canvas.width - barcodeWidth) / 2;
        ctx.drawImage(img, startX, 14, barcodeWidth, 65);
        URL.revokeObjectURL(blobURL);

        // Human readable text (bold, clean sans-serif)
        ctx.fillStyle = "#000000";
        ctx.font = "bold 22px 'Arial', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(human, canvas.width / 2, 106);

        // Company name with visible gap below PARS code
        ctx.font = "700 11px 'Arial', sans-serif";
        ctx.fillText(company, canvas.width / 2, 148);

        resolve(canvas);
      };
      img.onerror = reject;
      img.src = blobURL;
    });
  };

  // Copy sticker image to clipboard
  const handleCopyImage = async () => {
    try {
      const canvas = await renderStickerToCanvas(encodedText, humanReadableText, companyName);
      canvas.toBlob(async (blob) => {
        if (!blob) {
          showToast("Failed to create image", "error");
          return;
        }
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob })
          ]);
          showToast("Barcode sticker copied to clipboard!");
        } catch (err) {
          showToast("Clipboard copy failed: " + err.message, "error");
        }
      }, "image/png");
    } catch (err) {
      showToast("Error generating image: " + err.message, "error");
    }
  };

  // Download sticker as PNG file
  const handleDownloadImage = async () => {
    try {
      const canvas = await renderStickerToCanvas(encodedText, humanReadableText, companyName);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${typeText}_${carrierCode}_${sequenceNumber}.png`;
      a.click();
      showToast("Barcode downloaded successfully!");
    } catch (err) {
      showToast("Error downloading image: " + err.message, "error");
    }
  };

  // Print Single Sticker (Thermal label size or single cutout)
  const handlePrintSingle = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showToast("Please allow popups to print label", "error");
      return;
    }

    const svgHtml = barcodeSvgRef.current ? barcodeSvgRef.current.outerHTML : "";

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print Label - ${humanReadableText}</title>
          <style>
            @page {
              size: 3in 1.25in;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              display: flex;
              justify-content: center;
              align-items: center;
              width: 100vw;
              height: 100vh;
              font-family: Arial, Helvetica, sans-serif;
              background: #fff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .label-card {
              width: 2.85in;
              height: 1.15in;
              box-sizing: border-box;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              padding: 2px 4px;
            }
            .barcode-svg {
              max-width: 95%;
              height: 48px;
            }
            .human-text {
              font-size: 13.5pt;
              font-weight: 800;
              letter-spacing: 0.04em;
              color: #000;
              margin: 3px 0 0 0;
            }
            .company-text {
              font-size: 7.5pt;
              font-weight: 700;
              letter-spacing: 0.05em;
              color: #000;
              text-transform: uppercase;
              margin-top: 10px;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            ${svgHtml}
            <div class="human-text">${humanReadableText}</div>
            <div class="company-text">${companyName}</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Print Sheet (Avery 5160 format: 3 columns x 10 rows = 30 labels on Letter sheet)
  const handlePrintSheet = async () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showToast("Please allow popups to print sheet", "error");
      return;
    }

    const startNum = parseInt(sequenceNumber.trim(), 10) || 0;
    const len = sequenceNumber.trim().length || 6;
    const count = parseInt(sheetLabelsCount, 10) || 30;

    let labelsHtml = "";
    for (let i = 0; i < count; i++) {
      const curNumStr = sheetMode === "sequential"
        ? String(startNum + i).padStart(len, "0")
        : sequenceNumber.trim();
      
      const curHuman = [carrierCode.trim(), typeText, curNumStr].filter(Boolean).join(" ");
      const curEncoded = encodeSpace ? curHuman : [carrierCode.trim(), typeText, curNumStr].filter(Boolean).join("");

      // Render temporary SVG string
      const tempSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      try {
        JsBarcode(tempSvg, curEncoded, {
          format: barcodeFormat,
          lineColor: "#000000",
          width: 1.5,
          height: 38,
          displayValue: false,
          margin: 0
        });
      } catch (e) {
        console.warn(e);
      }

      labelsHtml += `
        <div class="label-item">
          ${tempSvg.outerHTML}
          <div class="human-code">${curHuman}</div>
          <div class="comp-title">${companyName}</div>
        </div>
      `;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print Label Sheet - ${typeText} (${count} labels)</title>
          <style>
            @page {
              size: letter portrait;
              margin: 0.5in 0.1875in;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: Arial, Helvetica, sans-serif;
              background: #fff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            /* Avery 5160 30-up Grid: 3 columns, 10 rows */
            .avery-grid {
              display: grid;
              grid-template-columns: repeat(3, 2.625in);
              grid-auto-rows: 1in;
              column-gap: 0.125in;
              row-gap: 0in;
              justify-content: center;
            }
            .label-item {
              box-sizing: border-box;
              width: 2.625in;
              height: 1in;
              padding: 4px 6px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              overflow: hidden;
            }
            .label-item svg {
              max-width: 95%;
              height: 38px;
            }
            .human-code {
              font-size: 10.5pt;
              font-weight: 800;
              letter-spacing: 0.03em;
              color: #000;
              margin: 2px 0 0 0;
            }
            .comp-title {
              font-size: 6.5pt;
              font-weight: 700;
              color: #000;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              margin-top: 6px;
            }
          </style>
        </head>
        <body>
          <div class="avery-grid">
            ${labelsHtml}
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* Header Presets Bar */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "1rem",
        background: "var(--panel)",
        border: "1px solid var(--border)",
        borderRadius: "10px",
        padding: "0.85rem 1.25rem"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <span style={{ fontSize: "1.3rem" }}>🏷️</span>
          <div>
            <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>Customs Barcode Label Generator</h4>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-muted)" }}>
              Generate CBSA PARS (Canada) and CBP PAPS (USA) linear barcode stickers on-demand
            </p>
          </div>
        </div>

        {/* Quick Presets */}
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>Quick Presets:</span>
          <button
            type="button"
            className="action-button"
            onClick={() => applyPreset("pars")}
            style={{
              padding: "0.35rem 0.75rem",
              fontSize: "0.8rem",
              fontWeight: 600,
              background: labelType === "PARS" && carrierCode === "1W66" ? "var(--clr-primary, #2563eb)" : "var(--panel-soft)",
              color: labelType === "PARS" && carrierCode === "1W66" ? "#fff" : "var(--ink)",
              border: "1px solid var(--border)",
              borderRadius: "6px",
              cursor: "pointer"
            }}
          >
            🇨🇦 1W66 PARS (Canada)
          </button>
          <button
            type="button"
            className="action-button"
            onClick={() => applyPreset("paps")}
            style={{
              padding: "0.35rem 0.75rem",
              fontSize: "0.8rem",
              fontWeight: 600,
              background: labelType === "PAPS" && carrierCode === "ROHN" ? "var(--clr-primary, #2563eb)" : "var(--panel-soft)",
              color: labelType === "PAPS" && carrierCode === "ROHN" ? "#fff" : "var(--ink)",
              border: "1px solid var(--border)",
              borderRadius: "6px",
              cursor: "pointer"
            }}
          >
            🇺🇸 ROHN PAPS (USA)
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "1.5rem", alignItems: "start" }}>
        {/* Left Side: Controls & Form */}
        <div style={{
          background: "var(--panel)",
          border: "1px solid var(--border)",
          borderRadius: "10px",
          padding: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "1.1rem"
        }}>
          <h5 style={{ margin: 0, fontSize: "0.92rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--ink-muted)" }}>
            Label Parameters
          </h5>

          {/* Carrier Code & Label Type */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Carrier Code (SCAC / CBSA):</label>
              <input
                type="text"
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value.toUpperCase())}
                placeholder="e.g. 1W66 or ROHN"
                style={{
                  padding: "0.55rem 0.75rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontWeight: 600,
                  fontSize: "0.95rem"
                }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Type:</label>
              <select
                value={labelType}
                onChange={(e) => setLabelType(e.target.value)}
                style={{
                  padding: "0.55rem 0.75rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontWeight: 600,
                  fontSize: "0.95rem"
                }}
              >
                <option value="PARS">PARS (Canada Customs)</option>
                <option value="PAPS">PAPS (USA Customs)</option>
                <option value="CUSTOM">Custom Prefix</option>
              </select>
            </div>
          </div>

          {labelType === "CUSTOM" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Custom Identifier / Prefix:</label>
              <input
                type="text"
                value={customType}
                onChange={(e) => setCustomType(e.target.value.toUpperCase())}
                placeholder="e.g. BOL or INB"
                style={{
                  padding: "0.55rem 0.75rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontSize: "0.95rem"
                }}
              />
            </div>
          )}

          {/* Sequence / Cargo Control Number */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Sequential Cargo Control Number (CCN):
            </label>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <button
                type="button"
                className="action-button"
                onClick={() => handleIncrement(-1)}
                title="Decrement Number (-1)"
                style={{
                  padding: "0.55rem 1rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontWeight: 700,
                  fontSize: "1.1rem",
                  cursor: "pointer"
                }}
              >
                –
              </button>
              <input
                type="text"
                value={sequenceNumber}
                onChange={(e) => setSequenceNumber(e.target.value)}
                placeholder="e.g. 002073"
                style={{
                  flex: 1,
                  padding: "0.55rem 0.75rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontWeight: 700,
                  fontSize: "1.15rem",
                  fontFamily: "monospace",
                  textAlign: "center",
                  letterSpacing: "0.1em"
                }}
              />
              <button
                type="button"
                className="action-button"
                onClick={() => handleIncrement(1)}
                title="Increment Number (+1)"
                style={{
                  padding: "0.55rem 1rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontWeight: 700,
                  fontSize: "1.1rem",
                  cursor: "pointer"
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Company Name */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Company Name on Sticker:</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value.toUpperCase())}
              placeholder="e.g. YOUR CARRIER NAME"
              style={{
                padding: "0.55rem 0.75rem",
                borderRadius: "6px",
                border: "1px solid var(--border)",
                background: "var(--panel-soft)",
                fontSize: "0.9rem",
                fontWeight: 600
              }}
            />
          </div>

          {/* Technical Options */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "1rem",
            paddingTop: "0.75rem",
            borderTop: "1px dashed var(--border)"
          }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Barcode Symbology:</label>
              <select
                value={barcodeFormat}
                onChange={(e) => setBarcodeFormat(e.target.value)}
                style={{
                  padding: "0.45rem 0.65rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  background: "var(--panel-soft)",
                  fontSize: "0.85rem"
                }}
              >
                <option value="CODE128">Code 128 (Standard)</option>
                <option value="CODE39">Code 39</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "1.2rem" }}>
              <input
                type="checkbox"
                id="encodeSpaceCheckbox"
                checked={encodeSpace}
                onChange={(e) => setEncodeSpace(e.target.checked)}
                style={{ width: "16px", height: "16px", cursor: "pointer" }}
              />
              <label htmlFor="encodeSpaceCheckbox" style={{ fontSize: "0.8rem", cursor: "pointer" }}>
                Include spaces in barcode scan
              </label>
            </div>
          </div>

          {/* Encoded vs Display info */}
          <div style={{
            background: "var(--panel-soft)",
            padding: "0.6rem 0.85rem",
            borderRadius: "6px",
            fontSize: "0.78rem",
            color: "var(--ink-muted)",
            display: "flex",
            flexDirection: "column",
            gap: "0.2rem"
          }}>
            <div><strong>Scanner Reads:</strong> <code>{encodedText}</code></div>
            <div><strong>Human Reads:</strong> <strong>{humanReadableText}</strong></div>
          </div>
        </div>

        {/* Right Side: Live Sticker Preview & Print Actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {/* Live Preview Box */}
          <div style={{
            background: "var(--panel)",
            border: "1px solid var(--border)",
            borderRadius: "10px",
            padding: "1.5rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "1rem"
          }}>
            <h5 style={{ margin: 0, fontSize: "0.92rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--ink-muted)", alignSelf: "flex-start" }}>
              Live Sticker Preview
            </h5>

            {/* The Actual Sticker (Styled to match the reference photo) */}
            <div
              ref={stickerRef}
              style={{
                width: "360px",
                minHeight: "150px",
                background: "#ffffff",
                border: "1.5px solid #d1d5db",
                borderRadius: "8px",
                padding: "12px 16px 10px 16px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
                transition: "all 0.15s ease"
              }}
            >
              {/* Barcode SVG */}
              <div style={{ width: "100%", display: "flex", justifyContent: "center", overflow: "hidden" }}>
                <svg ref={barcodeSvgRef} style={{ maxWidth: "100%", height: "60px" }}></svg>
              </div>

              {/* Human Readable Code */}
              <div style={{
                fontFamily: "Arial, Helvetica, sans-serif",
                fontSize: "1.35rem",
                fontWeight: 800,
                color: "#111827",
                letterSpacing: "0.04em",
                margin: "4px 0 0 0",
                textAlign: "center"
              }}>
                {humanReadableText}
              </div>

              {/* Company Name with gap */}
              <div style={{
                fontFamily: "Arial, Helvetica, sans-serif",
                fontSize: "0.72rem",
                fontWeight: 700,
                color: "#374151",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                textAlign: "center",
                marginTop: "18px"
              }}>
                {companyName}
              </div>
            </div>

            {/* Quick Actions for the single sticker */}
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center", marginTop: "0.5rem" }}>
              <button
                type="button"
                onClick={handlePrintSingle}
                className="action-button"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  padding: "0.55rem 1rem",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  background: "var(--clr-primary, #2563eb)",
                  color: "#fff",
                  borderRadius: "6px",
                  border: "none",
                  cursor: "pointer"
                }}
              >
                <span>🖨️</span>
                <span>Print Single Sticker</span>
              </button>

              <button
                type="button"
                onClick={handleCopyImage}
                className="action-button"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  padding: "0.55rem 0.9rem",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  cursor: "pointer"
                }}
              >
                <span>📋</span>
                <span>Copy Image</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadImage}
                className="action-button"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  padding: "0.55rem 0.9rem",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  cursor: "pointer"
                }}
              >
                <span>💾</span>
                <span>Download PNG</span>
              </button>
            </div>
          </div>

          {/* Avery Sheet Printing Panel */}
          <div style={{
            background: "var(--panel)",
            border: "1px solid var(--border)",
            borderRadius: "10px",
            padding: "1.25rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.9rem"
          }}>
            <h5 style={{ margin: 0, fontSize: "0.92rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--ink-muted)" }}>
              📄 Avery 5160 Sheet Printer (30 Labels / Sheet)
            </h5>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-muted)" }}>
              Print standard laser/inkjet label sheets (3 columns x 10 rows on 8.5" x 11" paper).
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Sequence Mode:</label>
                <select
                  value={sheetMode}
                  onChange={(e) => setSheetMode(e.target.value)}
                  style={{
                    padding: "0.45rem 0.65rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    background: "var(--panel-soft)",
                    fontSize: "0.85rem"
                  }}
                >
                  <option value="sequential">Sequential (+1 on each sticker)</option>
                  <option value="identical">Identical (Repeat same number)</option>
                </select>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Number of Labels:</label>
                <select
                  value={sheetLabelsCount}
                  onChange={(e) => setSheetLabelsCount(Number(e.target.value))}
                  style={{
                    padding: "0.45rem 0.65rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    background: "var(--panel-soft)",
                    fontSize: "0.85rem"
                  }}
                >
                  <option value={30}>30 labels (1 full sheet)</option>
                  <option value={60}>60 labels (2 sheets)</option>
                  <option value={90}>90 labels (3 sheets)</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handlePrintSheet}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                padding: "0.65rem 1.25rem",
                fontWeight: 700,
                fontSize: "0.9rem",
                background: "var(--panel-soft)",
                color: "var(--ink)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease"
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--clr-primary, #2563eb)"; e.currentTarget.style.color = "var(--clr-primary, #2563eb)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--ink)"; }}
            >
              <span>🖨️</span>
              <span>Print {sheetLabelsCount} Label Sheet (Avery 5160)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
