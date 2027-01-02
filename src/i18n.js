let chinese = false;
try {
  chinese = localStorage.getItem("key-piano-language") === "zh-CN";
} catch {
  // Offline pages can still switch languages when storage is disabled.
}

function localize(en, zh) {
  return chinese ? zh : en;
}

function translatePage() {
  document.documentElement.lang = localize("en", "zh-CN");
  for (const el of document.querySelectorAll("[data-zh]")) {
    el.dataset.en ??= el.textContent;
    el.textContent = localize(el.dataset.en, el.dataset.zh);
  }
  reset.title = localize("Restart (Backspace)", "重新开始（Backspace / ⌫）");
  const toggle = document.getElementById("language");
  toggle.lang = localize("zh-CN", "en");
  toggle.textContent = localize("中文", "English");
}
