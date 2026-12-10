document.addEventListener("DOMContentLoaded", async () => {
  const rawTextarea = document.getElementById("raw-text");
  const refineBtn = document.getElementById("refine-btn");
  const btnText = document.getElementById("btn-text");
  const btnSpinner = document.getElementById("btn-spinner");
  const resultContainer = document.getElementById("result-container");
  const resultText = document.getElementById("result-text");
  const copyBtn = document.getElementById("copy-btn");
  const errorContainer = document.getElementById("error-container");
  const apiKeyNotice = document.getElementById("api-key-notice");
  const apiKeyNoticeText = document.getElementById("api-key-notice-text");
  const setupKeyLink = document.getElementById("setup-key-link");
  const goToSettings = document.getElementById("go-to-settings");

  let apiProvider = "openrouter";
  let apiKey = "";
  let openaiModel = "gpt-4o-mini";

  // Check for the API key on load
  const checkApiKey = async () => {
    const storage = await chrome.storage.local.get([
      "apiProvider",
      "openrouterKey",
      "openaiKey",
      "openaiModel",
      "geminiKey"
    ]);

    apiProvider = storage.apiProvider || "openrouter";
    openaiModel = storage.openaiModel || "gpt-4o-mini";

    if (apiProvider === "openai") {
      apiKey = storage.openaiKey || "";
      apiKeyNoticeText.textContent = "⚠️ OpenAI API key is not configured.";
    } else if (apiProvider === "gemini") {
      apiKey = storage.geminiKey || "";
      apiKeyNoticeText.textContent = "⚠️ Gemini API key is not configured.";
    } else {
      apiKey = storage.openrouterKey || "";
      apiKeyNoticeText.textContent = "⚠️ OpenRouter API key is not configured.";
    }

    if (!apiKey) {
      apiKeyNotice.classList.remove("hidden");
      refineBtn.disabled = true;
      refineBtn.style.opacity = "0.5";
    } else {
      apiKeyNotice.classList.add("hidden");
      refineBtn.disabled = false;
      refineBtn.style.opacity = "1";
    }
  };

  await checkApiKey();

  // Navigation to settings/options page
  const openOptions = (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  };

  goToSettings.addEventListener("click", openOptions);
  setupKeyLink.addEventListener("click", openOptions);

  // Refine text grammar
  refineBtn.addEventListener("click", async () => {
    const text = rawTextarea.value.trim();
    if (!text) {
      showError("Please enter some text to refine.");
      return;
    }

    // Reset UI
    hideError();
    resultContainer.classList.add("hidden");
    setLoading(true);

    try {
      let refinedText;
      if (apiProvider === "openai") {
        refinedText = await callOpenAiApi(text, apiKey, openaiModel);
      } else if (apiProvider === "gemini") {
        refinedText = await callGeminiApi(text, apiKey);
      } else {
        refinedText = await callOpenRouterApi(text, apiKey);
      }
      resultText.textContent = refinedText;
      resultContainer.classList.remove("hidden");
    } catch (err) {
      showError(err.message || "Failed to connect to AI API.");
    } finally {
      setLoading(false);
    }
  });

  // Copy to clipboard
  copyBtn.addEventListener("click", () => {
    const textToCopy = resultText.textContent;
    navigator.clipboard.writeText(textToCopy).then(() => {
      copyBtn.textContent = "Copied! ✓";
      copyBtn.style.background = "#10b981";
      copyBtn.style.borderColor = "#10b981";
      setTimeout(() => {
        copyBtn.textContent = "Copy";
        copyBtn.style.background = "";
        copyBtn.style.borderColor = "";
      }, 1500);
    });
  });

  function setLoading(isLoading) {
    if (isLoading) {
      refineBtn.disabled = true;
      btnSpinner.classList.remove("hidden");
      btnText.textContent = "Refining...";
    } else {
      refineBtn.disabled = false;
      btnSpinner.classList.add("hidden");
      btnText.textContent = "Refine English";
    }
  }

  function showError(msg) {
    errorContainer.textContent = msg;
    errorContainer.classList.remove("hidden");
  }

  function hideError() {
    errorContainer.textContent = "";
    errorContainer.classList.add("hidden");
  }

  // Call the OpenRouter API
  async function callOpenRouterApi(text, key) {
    const url = "https://openrouter.ai/api/v1/chat/completions";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: [{
          role: "user",
          content: `You are a professional editor. Revise the following text to correct any grammatical errors, spelling mistakes, and awkward phrasing. Make it sound natural, professional, and clear. Output ONLY the corrected text. Do not include any introductions, explanations, quotes, or conversational filler. Text to revise:\n\n${text}`
        }]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      let parsedError;
      try {
        parsedError = JSON.parse(errorText);
      } catch (e) {}
      const displayMsg = parsedError?.error?.message || `HTTP ${response.status}`;
      throw new Error(`OpenRouter API Error: ${displayMsg}`);
    }

    const data = await response.json();
    const refined = data.choices?.[0]?.message?.content;
    if (!refined) {
      throw new Error("No response received from OpenRouter.");
    }
    return refined.trim();
  }

  // Call the OpenAI API
  async function callOpenAiApi(text, key, model) {
    const url = "https://api.openai.com/v1/chat/completions";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: model,
        messages: [{
          role: "user",
          content: `You are a professional editor. Revise the following text to correct any grammatical errors, spelling mistakes, and awkward phrasing. Make it sound natural, professional, and clear. Output ONLY the corrected text. Do not include any introductions, explanations, quotes, or conversational filler. Text to revise:\n\n${text}`
        }]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      let parsedError;
      try {
        parsedError = JSON.parse(errorText);
      } catch (e) {}
      const displayMsg = parsedError?.error?.message || `HTTP ${response.status}`;
      throw new Error(`OpenAI API Error: ${displayMsg}`);
    }

    const data = await response.json();
    const refined = data.choices?.[0]?.message?.content;
    if (!refined) {
      throw new Error("No response received from OpenAI.");
    }
    return refined.trim();
  }

  // Call the Google Gemini API
  async function callGeminiApi(text, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `You are a professional editor. Revise the following text to correct any grammatical errors, spelling mistakes, and awkward phrasing. Make it sound natural, professional, and clear. Output ONLY the corrected text. Do not include any introductions, explanations, quotes, or conversational filler. Text to revise:\n\n${text}`
          }]
        }]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      let parsedError;
      try {
        parsedError = JSON.parse(errorText);
      } catch (e) {}
      const displayMsg = parsedError?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Gemini API Error: ${displayMsg}`);
    }

    const data = await response.json();
    const refined = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!refined) {
      throw new Error("No response received from Gemini.");
    }
    return refined.trim();
  }
});
