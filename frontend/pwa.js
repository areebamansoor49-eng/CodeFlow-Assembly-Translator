let installPrompt = null;

const installButton = () => document.getElementById("pwa-install");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      console.log("CodeFlow PWA service worker registered.");
    } catch (error) {
      console.error("PWA registration failed:", error);
    }
  });
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;

  const button = installButton();
  if (button) {
    button.hidden = false;
    button.textContent = "↓ Install CodeFlow App";
  }
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  const button = installButton();
  if (button) button.textContent = "✓ CodeFlow Installed";
});

document.addEventListener("DOMContentLoaded", () => {
  const button = installButton();
  if (!button) return;

  button.addEventListener("click", async () => {
    if (window.matchMedia("(display-mode: standalone)").matches ||
        navigator.standalone === true) {
      alert("CodeFlow is already installed on this device.");
      return;
    }

    if (installPrompt) {
      installPrompt.prompt();
      const result = await installPrompt.userChoice;
      installPrompt = null;

      if (result.outcome === "accepted") {
        button.textContent = "Installing CodeFlow...";
      }
      return;
    }

    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

    if (isIOS) {
      alert("To install CodeFlow: tap the Share button in Safari, then choose 'Add to Home Screen'.");
    } else {
      alert("CodeFlow is not installable yet. Open this website in Chrome or Edge using HTTPS, wait for the page to load, then try again. You can also use the browser menu → Install CodeFlow.");
    }
  });
});
