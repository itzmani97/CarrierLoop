document.addEventListener("DOMContentLoaded", async () => {
  const providerSelect = document.getElementById("api-provider");
  const openrouterSection = document.getElementById("openrouter-section");
  const openaiSection = document.getElementById("openai-section");
  const geminiSection = document.getElementById("gemini-section");
  
  const openrouterKeyInput = document.getElementById("api-key");
  const openaiKeyInput = document.getElementById("openai-key");
  const openaiModelSelect = document.getElementById("openai-model");
  const geminiKeyInput = document.getElementById("gemini-key");
  
  const saveBtn = document.getElementById("save-btn");
  const statusMsg = document.getElementById("status-msg");

  // Load existing settings from storage
  const storage = await chrome.storage.local.get([
    "apiProvider",
    "openrouterKey",
    "openaiKey",
    "openaiModel",
    "geminiKey"
  ]);

  // Set default provider to openrouter if not set
  const apiProvider = storage.apiProvider || "openrouter";
  providerSelect.value = apiProvider;
  
  if (storage.openrouterKey) {
    openrouterKeyInput.value = storage.openrouterKey;
  }
  
  if (storage.openaiKey) {
    openaiKeyInput.value = storage.openaiKey;
  }
  
  if (storage.openaiModel) {
    openaiModelSelect.value = storage.openaiModel;
  }

  if (storage.geminiKey) {
    geminiKeyInput.value = storage.geminiKey;
  }

  // Helper to toggle visible options based on provider selection
  const updateVisibility = () => {
    const provider = providerSelect.value;
    if (provider === "openai") {
      openaiSection.classList.remove("hidden");
      openrouterSection.classList.add("hidden");
      geminiSection.classList.add("hidden");
    } else if (provider === "gemini") {
      geminiSection.classList.remove("hidden");
      openrouterSection.classList.add("hidden");
      openaiSection.classList.add("hidden");
    } else {
      openrouterSection.classList.remove("hidden");
      openaiSection.classList.add("hidden");
      geminiSection.classList.add("hidden");
    }
  };

  // Initial call and listener for changes
  updateVisibility();
  providerSelect.addEventListener("change", updateVisibility);

  // Save settings to storage
  saveBtn.addEventListener("click", async () => {
    const provider = providerSelect.value;
    const openrouterKey = openrouterKeyInput.value.trim();
    const openaiKey = openaiKeyInput.value.trim();
    const openaiModel = openaiModelSelect.value;
    const geminiKey = geminiKeyInput.value.trim();

    await chrome.storage.local.set({
      apiProvider: provider,
      openrouterKey,
      openaiKey,
      openaiModel,
      geminiKey
    });

    statusMsg.textContent = "Settings saved successfully! ✓";
    statusMsg.className = "status success";

    setTimeout(() => {
      statusMsg.textContent = "";
      statusMsg.className = "status";
    }, 2500);
  });
});
