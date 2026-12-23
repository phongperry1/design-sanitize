document.documentElement.lang = chrome.i18n.getUILanguage().startsWith("vi") ? "vi" : "en";

document.querySelectorAll("[data-i18n]").forEach((el) => {
  const val = chrome.i18n.getMessage(el.dataset.i18n);
  if (val) el.textContent = val;
});

const title = chrome.i18n.getMessage("welcomeTitle");
if (title) document.title = title;
