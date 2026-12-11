chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("options.html?welcome=1") });
  }
});

chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const msg = message as { type?: string };
  if (msg?.type === "ts:open-settings") {
    void chrome.runtime.openOptionsPage();
    reply({ ok: true });
    return true;
  }
  return false;
});
