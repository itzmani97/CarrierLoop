// Listen for extension installation and register selection context menu
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "refine-english",
    title: "Revise English with AI",
    contexts: ["selection"]
  });
});

// Listener for context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "refine-english") {
    const originalText = info.selectionText;
    if (!originalText || !tab || !tab.id) return;

    // Helper to ensure content script is injected
    const ensureContentScript = async () => {
      try {
        await chrome.tabs.sendMessage(tab.id, { action: "ping" });
      } catch (err) {
        // Content script is not loaded, inject it
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content.js"]
        });
      }
    };

    await ensureContentScript();

    // Send a message to content script that correction is loading
    chrome.tabs.sendMessage(tab.id, { action: "showLoading" }).catch(() => {});

    try {
      const storage = await chrome.storage.local.get([
        "apiProvider",
        "openrouterKey",
        "openaiKey",
        "openaiModel",
        "geminiKey"
      ]);
      const provider = storage.apiProvider || "openrouter";
      const openrouterKey = storage.openrouterKey;
      const openaiKey = storage.openaiKey;
      const openaiModel = storage.openaiModel || "gpt-4o-mini";
      const geminiKey = storage.geminiKey;

      let correctedText;
      if (provider === "openai") {
        if (!openaiKey) {
          chrome.tabs.sendMessage(tab.id, { 
            action: "showError", 
            message: "OpenAI API key is not configured. Please open extension options to set it up." 
          }).catch(() => {});
          return;
        }
        correctedText = await callOpenAiApi(originalText, openaiKey, openaiModel);
      } else if (provider === "gemini") {
        if (!geminiKey) {
          chrome.tabs.sendMessage(tab.id, { 
            action: "showError", 
            message: "Gemini API key is not configured. Please open extension options to set it up." 
          }).catch(() => {});
          return;
        }
        correctedText = await callGeminiApi(originalText, geminiKey);
      } else {
        if (!openrouterKey) {
          chrome.tabs.sendMessage(tab.id, { 
            action: "showError", 
            message: "OpenRouter API key is not configured. Please open extension options to set it up." 
          }).catch(() => {});
          return;
        }
        correctedText = await callOpenRouterApi(originalText, openrouterKey);
      }

      chrome.tabs.sendMessage(tab.id, { 
        action: "showResult", 
        originalText,
        correctedText 
      }).catch(() => {});

    } catch (err) {
      chrome.tabs.sendMessage(tab.id, { 
        action: "showError", 
        message: err.message || "Failed to connect to AI API." 
      }).catch(() => {});
    }
  }
});

// Function to call the OpenRouter API
async function callOpenRouterApi(text, apiKey) {
  const url = "https://openrouter.ai/api/v1/chat/completions";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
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

// Function to call the OpenAI API
async function callOpenAiApi(text, apiKey, model) {
  const url = "https://api.openai.com/v1/chat/completions";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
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

// Function to call the Google Gemini API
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
