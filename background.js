// FloatFrame — Universal PiP Injector (Keyboard Shortcut Alt+P)
async function triggerPiP(tabId) {
  try {
    // Pass 1: inspect all frames for existing PiP or best video candidate (including Shadow DOM)
    const inspectResults = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: async () => {
        if (document.pictureInPictureElement) {
          try { await document.exitPictureInPicture(); } catch {}
          if ("mediaSession" in navigator) {
            try {
              navigator.mediaSession.setActionHandler("seekbackward", null);
              navigator.mediaSession.setActionHandler("seekforward", null);
            } catch {}
          }
          return { exited: true };
        }
        const vids = [];
        const stack = [document];
        while (stack.length) {
          const root = stack.pop();
          if (!root?.querySelectorAll) continue;
          root.querySelectorAll("video").forEach((v) => vids.push(v));
          const all = root.querySelectorAll("*");
          for (let i = 0; i < all.length; i++) {
            if (all[i].shadowRoot) stack.push(all[i].shadowRoot);
          }
        }
        const ready = vids.filter((v) => v.readyState >= 1 && v.videoWidth > 140);
        if (!ready.length) return { score: 0 };
        const best = ready.find((v) => !v.paused) ||
          ready.sort((a, b) => (b.videoWidth * b.videoHeight) - (a.videoWidth * a.videoHeight))[0];
        const score = (best.paused ? 1 : 10000000) + (best.videoWidth * best.videoHeight);
        return { score };
      }
    });

    if (inspectResults.some((r) => r.result?.exited)) return "exited";
    const bestFrame = inspectResults
      .filter((r) => r.result?.score > 0)
      .sort((a, b) => b.result.score - a.result.score)[0];

    if (!bestFrame) return "none";

    // Pass 2: request PiP strictly on the winning frame
    const [enterRes] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [bestFrame.frameId] },
      func: async () => {
        const vids = [];
        const stack = [document];
        while (stack.length) {
          const root = stack.pop();
          if (!root?.querySelectorAll) continue;
          root.querySelectorAll("video").forEach((v) => vids.push(v));
          const all = root.querySelectorAll("*");
          for (let i = 0; i < all.length; i++) {
            if (all[i].shadowRoot) stack.push(all[i].shadowRoot);
          }
        }
        const ready = vids.filter((v) => v.readyState >= 1 && v.videoWidth > 140);
        const target = ready.find((v) => !v.paused) ||
          ready.sort((a, b) => (b.videoWidth * b.videoHeight) - (a.videoWidth * a.videoHeight))[0];
        if (!target) return "none";
        target.removeAttribute("disablePictureInPicture");
        target.disablePictureInPicture = false;
        try {
          if ("mediaSession" in navigator) {
            navigator.mediaSession.setActionHandler("seekbackward", () => {
              target.currentTime = Math.max(0, target.currentTime - 10);
            });
            navigator.mediaSession.setActionHandler("seekforward", () => {
              target.currentTime += 10;
            });
          }
          target.addEventListener("leavepictureinpicture", () => {
            if ("mediaSession" in navigator) {
              try {
                navigator.mediaSession.setActionHandler("seekbackward", null);
                navigator.mediaSession.setActionHandler("seekforward", null);
              } catch {}
            }
          }, { once: true });
          await target.requestPictureInPicture();
          return "entered";
        } catch {
          return "blocked";
        }
      }
    });
    return enterRes?.result || "none";
  } catch {
    return "error";
  }
}

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "toggle-pip") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) triggerPiP(tab.id);
});
