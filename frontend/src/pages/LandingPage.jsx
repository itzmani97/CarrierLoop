import { useState } from "react";
import { useNavigate } from "react-router-dom";
import carrierloopLogo from "../assets/carrierloop_logo.png";
import heroImg from "../assets/truck_hero.jpg";

export default function LandingPage({ onOpenAuth }) {
  const [trackingCode, setTrackingCode] = useState("");
  const [isAnnual, setIsAnnual] = useState(false);
  const navigate = useNavigate();

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    if (!trackingCode.trim()) return;
    navigate(`/track/${trackingCode.trim()}`);
  };

  const handleAuth = (mode) => {
    if (onOpenAuth) {
      onOpenAuth(mode);
    } else {
      navigate(mode === "register" ? "/register" : "/login");
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      width: "100%",
      background: "#0a0f1d",
      color: "#f8fafc",
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      display: "flex",
      flexDirection: "column"
    }}>
      {/* 🧭 Top Navigation */}
      <header style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "1.25rem 3rem",
        borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
        background: "rgba(10, 15, 29, 0.95)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <img src={carrierloopLogo} alt="CarrierLoop" style={{ height: "36px", width: "auto", objectFit: "contain" }} />
          <span style={{ fontSize: "0.72rem", fontWeight: 700, background: "rgba(59,130,246,0.15)", color: "#60a5fa", padding: "0.2rem 0.5rem", borderRadius: "4px" }}>
            CLOUD TMS
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <button
            onClick={() => handleAuth("login")}
            style={{
              background: "transparent",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              color: "#f8fafc",
              padding: "0.5rem 1.1rem",
              borderRadius: "6px",
              fontSize: "0.88rem",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            Sign In
          </button>
          <button
            onClick={() => handleAuth("register")}
            style={{
              background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
              border: "1px solid #3b82f6",
              color: "#fff",
              padding: "0.5rem 1.25rem",
              borderRadius: "6px",
              fontSize: "0.88rem",
              fontWeight: 700,
              cursor: "pointer"
            }}
          >
            Start Free Trial
          </button>
        </div>
      </header>

      {/* 🌟 Main Content Section */}
      <main style={{
        flex: 1,
        maxWidth: "1280px",
        margin: "0 auto",
        padding: "3.5rem 3rem",
        display: "grid",
        gridTemplateColumns: "1.15fr 0.85fr",
        gap: "4rem",
        alignItems: "center"
      }}>
        {/* Left Column: Value Prop, 4 Features & Tracking */}
        <div>
          <h1 style={{
            fontSize: "2.85rem",
            fontWeight: 900,
            lineHeight: 1.18,
            letterSpacing: "-0.03em",
            marginBottom: "1.5rem"
          }}>
            The Modern Cloud TMS <br />
            <span style={{ color: "#3b82f6" }}>Built to Scale Your Fleet.</span>
          </h1>

          {/* 4 Core Features */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "2rem" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
              <span style={{ fontSize: "1.25rem" }}>🚚</span>
              <div>
                <strong style={{ color: "#f1f5f9", fontSize: "0.95rem" }}>Smart Dispatch & Trip Sequencing</strong>
                <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Relays, trailer switches, empty miles.</div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
              <span style={{ fontSize: "1.25rem" }}>🛰️</span>
              <div>
                <strong style={{ color: "#f1f5f9", fontSize: "0.95rem" }}>Hardware-Free GPS Tracking</strong>
                <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Live breadcrumb trail, driver check-in pings.</div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
              <span style={{ fontSize: "1.25rem" }}>📄</span>
              <div>
                <strong style={{ color: "#f1f5f9", fontSize: "0.95rem" }}>Automated Invoicing & Driver Settlements</strong>
                <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Multi-currency CAD/USD aging & PDF generation.</div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
              <span style={{ fontSize: "1.25rem" }}>🧠</span>
              <div>
                <strong style={{ color: "#f1f5f9", fontSize: "0.95rem" }}>AI Rate-Con OCR Extraction</strong>
                <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>3-second document ingestion.</div>
              </div>
            </div>
          </div>

          {/* Quick Tracking Widget */}
          <div style={{
            background: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            borderRadius: "10px",
            padding: "0.5rem",
            display: "flex",
            gap: "0.5rem",
            maxWidth: "460px"
          }}>
            <input
              type="text"
              placeholder="Track shipment (e.g. 7100, RE7101)..."
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleTrackSubmit(e)}
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#fff",
                fontSize: "0.92rem",
                padding: "0.5rem 0.75rem"
              }}
            />
            <button
              onClick={handleTrackSubmit}
              style={{
                background: "#2563eb",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                padding: "0.6rem 1.25rem",
                fontWeight: 700,
                fontSize: "0.88rem",
                cursor: "pointer"
              }}
            >
              Track
            </button>
          </div>
        </div>

        {/* Right Column: Pricing Plan Card */}
        <div style={{
          background: "linear-gradient(180deg, rgba(30, 41, 59, 0.6) 0%, rgba(15, 23, 42, 0.9) 100%)",
          border: "2px solid #3b82f6",
          borderRadius: "16px",
          padding: "2.5rem 2rem",
          boxShadow: "0 20px 45px -10px rgba(37, 99, 235, 0.25)",
          display: "flex",
          flexDirection: "column",
          position: "relative"
        }}>
          <div style={{
            position: "absolute",
            top: "-12px",
            right: "24px",
            background: "#3b82f6",
            color: "#fff",
            fontSize: "0.72rem",
            fontWeight: 800,
            padding: "0.25rem 0.75rem",
            borderRadius: "50px",
            textTransform: "uppercase"
          }}>
            All-Inclusive Plan
          </div>

          <h3 style={{ fontSize: "1.4rem", fontWeight: 800, margin: "0 0 0.5rem" }}>
            Carrier All-Access
          </h3>
          <p style={{ fontSize: "0.88rem", color: "#94a3b8", margin: "0 0 1.5rem" }}>
            Complete access to dispatch, live telematics, settlements, AI extractions, and white-labeled branding.
          </p>

          {/* Pricing Toggle */}
          <div style={{
            display: "flex",
            alignItems: "baseline",
            gap: "0.5rem",
            marginBottom: "1.5rem"
          }}>
            <div style={{ fontSize: "3rem", fontWeight: 900, color: "#fff" }}>
              ${isAnnual ? "79" : "99"}
            </div>
            <div style={{ color: "#94a3b8", fontSize: "0.9rem" }}>
              / month
            </div>
          </div>

          {/* Annual Toggle Button */}
          <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.75rem",
            background: "rgba(255, 255, 255, 0.05)",
            padding: "0.4rem 0.75rem",
            borderRadius: "8px",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            marginBottom: "2rem",
            cursor: "pointer",
            width: "fit-content"
          }}
          onClick={() => setIsAnnual(!isAnnual)}
          >
            <div style={{
              width: "36px",
              height: "20px",
              background: isAnnual ? "#10b981" : "#475569",
              borderRadius: "10px",
              position: "relative",
              transition: "background 0.2s"
            }}>
              <div style={{
                width: "16px",
                height: "16px",
                background: "#fff",
                borderRadius: "50%",
                position: "absolute",
                top: "2px",
                left: isAnnual ? "18px" : "2px",
                transition: "left 0.2s"
              }} />
            </div>
            <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              Pay Annually <span style={{ color: "#34d399", fontWeight: 700 }}>(Save 20%)</span>
            </span>
          </div>

          {/* CTA Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <button
              onClick={() => handleAuth("register")}
              style={{
                background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                border: "1px solid #3b82f6",
                color: "#fff",
                padding: "0.85rem",
                borderRadius: "8px",
                fontSize: "1rem",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 4px 14px rgba(37, 99, 235, 0.4)"
              }}
            >
              Start 14-Day Free Trial →
            </button>
            <button
              onClick={() => handleAuth("login")}
              style={{
                background: "transparent",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                color: "#f8fafc",
                padding: "0.75rem",
                borderRadius: "8px",
                fontSize: "0.9rem",
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              Already have an account? Sign In
            </button>
          </div>
        </div>
      </main>

      {/* 🏁 Clean Footer */}
      <footer style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "1.5rem 3rem",
        borderTop: "1px solid rgba(255, 255, 255, 0.08)",
        fontSize: "0.82rem",
        color: "#64748b"
      }}>
        <span>© {new Date().getFullYear()} CarrierLoop Technologies Inc.</span>
        <button
          onClick={() => handleAuth("login")}
          style={{
            background: "none",
            border: "none",
            color: "#38bdf8",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "0.82rem"
          }}
        >
          Staff Portal →
        </button>
      </footer>
    </div>
  );
}
