(() => {
  const SETTINGS_API_PATH = "/api/settings";

  function parseEnabled(value, fallback = true) {
    if (typeof value === "boolean") {
      return value;
    }

    if (value === null || typeof value === "undefined") {
      return fallback;
    }

    return String(value) !== "false";
  }

  function getGameActiveKey() {
    const body = document.body;
    if (!body) {
      return null;
    }

    return body.dataset.gameActiveKey || null;
  }

  function blockGameAccess() {
    const destination = "index.html";
    if (window.location.pathname.endsWith(destination)) {
      return;
    }

    window.location.replace(destination);
  }

  async function verifyGameAccess() {
    const gameActiveKey = getGameActiveKey();
    if (!gameActiveKey) {
      return;
    }

    // A student's cached availability can be older than the teacher's setting.
    // Check the current server value before redirecting; use cache on outages.
    let enabled = true;
    try {
      enabled = parseEnabled(localStorage.getItem(gameActiveKey), true);
    } catch {
      // Storage restrictions must not prevent a server check.
    }

    try {
      const response = await fetch(SETTINGS_API_PATH, { cache: "no-store" });
      const type = response.headers.get("content-type") || "";
      if (response.ok && !response.redirected && type.toLowerCase().includes("application/json")) {
        const settings = await response.json();
        enabled = parseEnabled(settings?.[gameActiveKey], enabled);
        try {
          localStorage.setItem(gameActiveKey, String(enabled));
        } catch {
          // A confirmed server value remains valid even if caching fails.
        }
      }
    } catch {
      // Temporary failures preserve the last confirmed availability.
    }

    if (!enabled) {
      blockGameAccess();
    }
  }

  verifyGameAccess();
})();
