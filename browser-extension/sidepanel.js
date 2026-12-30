const PRESETS = [
  { id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com/" },
  { id: "gemini", label: "Gemini", url: "https://gemini.google.com/app" },
  { id: "claude", label: "Claude", url: "https://claude.ai/new" },
  { id: "google", label: "Google", url: "https://www.google.com/" },
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
];

const SCRATCHPAD_KEY = "companion_sidepanel_scratchpad_v1";

let activeUrl = PRESETS[0].url;
const tabsEl = document.getElementById("tabs");
const urlInput = document.getElementById("url-input");
const searchForm = document.getElementById("search-form");
const openPopupBtn = document.getElementById("open-popup");
const openTabBtn = document.getElementById("open-tab");
const scratchpad = document.getElementById("scratchpad");
const pasteBtn = document.getElementById("paste-btn");
const copyBtn = document.getElementById("copy-btn");
const clearBtn = document.getElementById("clear-btn");
const statusEl = document.getElementById("status");

function setStatus(msg) {
  statusEl.textContent = msg;
  if (msg) {
    window.setTimeout(() => {
      if (statusEl.textContent === msg) statusEl.textContent = "";
    }, 2600);
  }
}

function normalizeInputToUrl(raw) {
  const value = raw.trim();
  if (!value) return activeUrl;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.includes(".") && !value.includes(" ")) return `https://${value}`;
  return `https://www.google.com/search?q=${encodeURIComponent(value)}`;
}

function renderTabs() {
  tabsEl.innerHTML = "";
  for (const preset of PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = preset.label;
    btn.className = preset.url === activeUrl ? "tab-btn active" : "tab-btn";
    btn.addEventListener("click", () => {
      activeUrl = preset.url;
      urlInput.value = preset.url;
      renderTabs();
      setStatus(`${preset.label} seleccionado`);
    });
    tabsEl.appendChild(btn);
  }
}

function openDockedPopup(targetUrl) {
  const width = 460;
  const height = Math.min(900, Math.max(640, (window.screen.availHeight || 860) - 40));
  const left = Math.max(0, (window.screen.availWidth || 1440) - width - 12);
  chrome.windows.create({
    url: targetUrl,
    type: "popup",
    width,
    height,
    left,
    top: 20,
  });
  setStatus("Ventana lateral abierta con tu sesión real.");
}

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  activeUrl = normalizeInputToUrl(urlInput.value);
  openDockedPopup(activeUrl);
});

openPopupBtn.addEventListener("click", () => {
  openDockedPopup(activeUrl);
});

openTabBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: activeUrl });
  setStatus("Abierto en nueva pestaña.");
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      scratchpad.value = text;
      chrome.storage?.local?.set({ [SCRATCHPAD_KEY]: text });
      setStatus("Prompt pegado.");
    }
  } catch {
    setStatus("Usá Ctrl+V dentro del cuadro.");
  }
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(scratchpad.value);
    setStatus("Copiado al portapapeles.");
  } catch {
    setStatus("No se pudo copiar.");
  }
});

clearBtn.addEventListener("click", () => {
  scratchpad.value = "";
  chrome.storage?.local?.remove(SCRATCHPAD_KEY);
  setStatus("Notas limpiadas.");
});

scratchpad.addEventListener("input", () => {
  chrome.storage?.local?.set({ [SCRATCHPAD_KEY]: scratchpad.value });
});

chrome.storage?.local?.get([SCRATCHPAD_KEY], (data) => {
  if (typeof data?.[SCRATCHPAD_KEY] === "string") {
    scratchpad.value = data[SCRATCHPAD_KEY];
  }
});

renderTabs();
urlInput.value = activeUrl;
