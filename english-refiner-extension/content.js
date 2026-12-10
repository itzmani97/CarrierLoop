// Handle messages from the background service worker
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "ping") {
    sendResponse({ status: "alive" });
    return true;
  }

  if (request.action === "showLoading") {
    showOverlayLoading();
  } else if (request.action === "showError") {
    showOverlayError(request.message);
  } else if (request.action === "showResult") {
    showOverlayResult(request.originalText, request.correctedText);
  }
});

let overlayEl = null;

// Inject CSS styles into the host page
const styleId = "ai-english-refiner-styles";
if (!document.getElementById(styleId)) {
  const styleEl = document.createElement("style");
  styleEl.id = styleId;
  styleEl.textContent = `
    #ai-refiner-overlay {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 360px;
      background: rgba(15, 23, 42, 0.96);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 12px;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      z-index: 9999999999;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      animation: ai-slide-in 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @keyframes ai-slide-in {
      from { transform: translateY(40px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    .ai-refiner-header {
      background: rgba(255, 255, 255, 0.03);
      padding: 10px 16px;
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #60a5fa;
    }
    .ai-refiner-close {
      background: transparent;
      border: none;
      color: #94a3b8;
      cursor: pointer;
      font-size: 1.1rem;
      line-height: 1;
      padding: 0;
      display: flex;
      align-items: center;
    }
    .ai-refiner-close:hover {
      color: #f8fafc;
    }
    .ai-refiner-body {
      padding: 14px 16px;
      font-size: 0.88rem;
      line-height: 1.5;
      max-height: 220px;
      overflow-y: auto;
    }
    .ai-refiner-original {
      font-size: 0.76rem;
      color: #94a3b8;
      background: rgba(0, 0, 0, 0.25);
      padding: 8px 12px;
      border-radius: 6px;
      margin-bottom: 12px;
      max-height: 60px;
      overflow-y: auto;
      border-left: 3px solid #475569;
      white-space: pre-wrap;
    }
    .ai-refiner-corrected {
      font-weight: 500;
      color: #f1f5f9;
      white-space: pre-wrap;
    }
    .ai-refiner-error-msg {
      color: #ef4444;
      font-weight: 500;
    }
    .ai-refiner-actions {
      padding: 10px 16px;
      background: rgba(0, 0, 0, 0.2);
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .ai-refiner-btn {
      border: none;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    .ai-refiner-btn-secondary {
      background: transparent;
      color: #cbd5e1;
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
    .ai-refiner-btn-secondary:hover {
      background: rgba(255, 255, 255, 0.05);
      color: #f8fafc;
    }
    .ai-refiner-btn-primary {
      background: #2563eb;
      color: #ffffff;
    }
    .ai-refiner-btn-primary:hover {
      background: #1d4ed8;
    }
    /* Loading style */
    .ai-refiner-loading {
      display: flex;
      align-items: center;
      gap: 10px;
      color: #cbd5e1;
    }
    .ai-refiner-spinner {
      width: 14px;
      height: 14px;
      border: 2px solid rgba(255, 255, 255, 0.1);
      border-top-color: #60a5fa;
      border-radius: 50%;
      animation: ai-spin 0.75s linear infinite;
    }
    @keyframes ai-spin {
      to { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(styleEl);
}

function removeOverlay() {
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
}

function createOverlayContainer() {
  removeOverlay();
  overlayEl = document.createElement("div");
  overlayEl.id = "ai-refiner-overlay";
  document.body.appendChild(overlayEl);
  return overlayEl;
}

function showOverlayLoading() {
  const overlay = createOverlayContainer();
  overlay.innerHTML = `
    <div class="ai-refiner-header">
      <span>AI ENGLISH REFINER</span>
      <button class="ai-refiner-close" id="ai-close-btn">×</button>
    </div>
    <div class="ai-refiner-body">
      <div class="ai-refiner-loading">
        <span class="ai-refiner-spinner"></span>
        <span>Revising text with AI...</span>
      </div>
    </div>
  `;
  document.getElementById("ai-close-btn").onclick = removeOverlay;
}

function showOverlayError(message) {
  const overlay = createOverlayContainer();
  overlay.innerHTML = `
    <div class="ai-refiner-header">
      <span>REFINER ERROR</span>
      <button class="ai-refiner-close" id="ai-close-btn">×</button>
    </div>
    <div class="ai-refiner-body">
      <div class="ai-refiner-error-msg">
        ⚠️ ${message}
      </div>
    </div>
    <div class="ai-refiner-actions">
      <button class="ai-refiner-btn ai-refiner-btn-secondary" id="ai-ok-btn">OK</button>
    </div>
  `;
  document.getElementById("ai-close-btn").onclick = removeOverlay;
  document.getElementById("ai-ok-btn").onclick = removeOverlay;
}

function showOverlayResult(originalText, correctedText) {
  const overlay = createOverlayContainer();
  overlay.innerHTML = `
    <div class="ai-refiner-header">
      <span>REVISED TEXT</span>
      <button class="ai-refiner-close" id="ai-close-btn">×</button>
    </div>
    <div class="ai-refiner-body">
      <div class="ai-refiner-original">${escapeHtml(originalText)}</div>
      <div class="ai-refiner-corrected">${escapeHtml(correctedText)}</div>
    </div>
    <div class="ai-refiner-actions">
      <button class="ai-refiner-btn ai-refiner-btn-secondary" id="ai-copy-btn">Copy</button>
      <button class="ai-refiner-btn ai-refiner-btn-primary" id="ai-insert-btn">Insert</button>
    </div>
  `;

  document.getElementById("ai-close-btn").onclick = removeOverlay;

  // Copy to clipboard
  const copyBtn = document.getElementById("ai-copy-btn");
  copyBtn.onclick = () => {
    navigator.clipboard.writeText(correctedText).then(() => {
      copyBtn.textContent = "Copied! ✓";
      setTimeout(() => {
        copyBtn.textContent = "Copy";
      }, 1500);
    });
  };

  // Insert/Replace text in active inputs or rich-text editors
  const activeEl = document.activeElement;
  const isInput = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
  const isContentEditable = activeEl && activeEl.getAttribute("contenteditable") === "true";

  const insertBtn = document.getElementById("ai-insert-btn");
  
  if (!isInput && !isContentEditable) {
    // Hide insert button if no active input is focused
    insertBtn.style.display = "none";
  }

  insertBtn.onclick = () => {
    if (isInput) {
      replaceTextInInputElement(activeEl, correctedText);
    } else if (isContentEditable) {
      replaceTextInContentEditable(correctedText);
    }
    removeOverlay();
  };
}

// Safely escape HTML characters
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Replace text in standard HTML text inputs
function replaceTextInInputElement(el, newText) {
  const start = el.selectionStart;
  const end = el.selectionEnd;
  if (start !== undefined && end !== undefined) {
    const val = el.value;
    el.value = val.substring(0, start) + newText + val.substring(end);
    el.selectionStart = el.selectionEnd = start + newText.length;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

// Replace text in rich-text editable containers (contenteditable)
function replaceTextInContentEditable(newText) {
  const sel = window.getSelection();
  if (sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(newText));
  }
}
