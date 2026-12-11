const $ = (id) => document.getElementById(id);

function showMsg(txt) {
  const msg = $("pipMsg");
  msg.style.display = txt ? "block" : "none";
  msg.textContent = txt || "";
}

function isHttpTab(tab) {
  return Boolean(tab?.id && tab?.url && /^https?:/i.test(tab.url));
}

async function queryTabState(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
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
        const pipEl = document.pictureInPictureElement;
        const ready = vids.filter((v) => v.readyState >= 1 && v.videoWidth > 140);
        const target = pipEl || ready.find((v) => !v.paused) ||
          ready.sort((a, b) => (b.videoWidth * b.videoHeight) - (a.videoWidth * a.videoHeight))[0] || null;
        if (!target) return { hasVideo: false, isPip: Boolean(pipEl) };
        const score = (pipEl ? 1e9 : 0) + (target.paused ? 1 : 1e7) + (target.videoWidth * target.videoHeight);
        return {
          hasVideo: true,
          isPip: Boolean(pipEl),
          paused: target.paused,
          muted: target.muted,
          rate: target.playbackRate,
          score
        };
      }
    });
    const best = results.map((r) => ({ ...r.result, frameId: r.frameId }))
      .filter((r) => r.hasVideo || r.isPip)
      .sort((a, b) => (b.score || 0) - (a.score || 0))[0];
    return best || { hasVideo: false, isPip: false };
  } catch {
    return { hasVideo: false, isPip: false, restricted: true };
  }
}

async function triggerPiPDirect(tabId) {
  // Pass 1: check all frames for active PiP or best video candidate (including Shadow DOM)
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
      return { score: (best.paused ? 1 : 10000000) + (best.videoWidth * best.videoHeight) };
    }
  });

  if (inspectResults.some((r) => r.result?.exited)) return "exited";
  const bestFrame = inspectResults
    .filter((r) => r.result?.score > 0)
    .sort((a, b) => b.result.score - a.result.score)[0];
  if (!bestFrame) return "none";

  // Pass 2: enter PiP only on the selected frame (preserves transient user activation)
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
}

async function runControl(action, value = null) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isHttpTab(tab)) return showMsg("Open a webpage with a video to control playback.");
  const state = await queryTabState(tab.id);
  const targetObj = state.frameId !== undefined
    ? { tabId: tab.id, frameIds: [state.frameId] }
    : { tabId: tab.id, allFrames: true };

  await chrome.scripting.executeScript({
    target: targetObj,
    args: [action, value],
    func: async (act, val) => {
      if (act === "reset") {
        if (document.pictureInPictureElement) {
          try { await document.exitPictureInPicture(); } catch {}
        }
        if ("mediaSession" in navigator) {
          try {
            navigator.mediaSession.setActionHandler("seekbackward", null);
            navigator.mediaSession.setActionHandler("seekforward", null);
          } catch {}
        }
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
      const pipEl = document.pictureInPictureElement;
      const ready = vids.filter((v) => v.readyState >= 1 && v.videoWidth > 140);
      const target = pipEl || ready.find((v) => !v.paused) || ready[0];
      if (!target) return;
      if (act === "playPause") { if (target.paused) target.play().catch(() => {}); else target.pause(); }
      else if (act === "seek") target.currentTime = Math.max(0, target.currentTime + val);
      else if (act === "mute") target.muted = !target.muted;
      else if (act === "speed") { target.preservesPitch = true; target.playbackRate = val; }
      else if (act === "reset") { target.playbackRate = 1.0; }
    }
  }).catch(() => {});
  refreshStatus();
}

async function refreshStatus() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const btn = $("pipBtn");
  const pill = $("pipStatusPill");

  if (!isHttpTab(tab)) {
    pill.className = "pill muted";
    pill.textContent = "Restricted";
    btn.textContent = "Pop Out Active Video (Alt+P)";
    showMsg("Chrome internal pages do not allow video injection.");
    return;
  }

  const st = await queryTabState(tab.id);
  if (st.isPip) {
    pill.className = "pill";
    pill.textContent = "PiP Active";
    btn.textContent = "Exit Picture-in-Picture";
    showMsg("");
  } else if (st.hasVideo) {
    pill.className = "pill accent";
    pill.textContent = st.paused ? "Paused" : "Playing";
    btn.textContent = "Pop Out Active Video (Alt+P)";
    showMsg("");
  } else {
    pill.className = "pill muted";
    pill.textContent = "No Video";
    btn.textContent = "Pop Out Active Video (Alt+P)";
  }

  if (st.hasVideo) {
    $("cPlayPause").textContent = st.paused ? "Play" : "Pause";
    $("cMute").textContent = st.muted ? "Unmute" : "Mute";
    document.querySelectorAll(".speed-btn").forEach((b) => {
      b.classList.toggle("btn-primary", Math.abs(Number(b.dataset.spd) - (st.rate || 1)) < 0.05);
    });
  }
}

$("pipBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isHttpTab(tab)) return showMsg("Cannot run on Chrome internal pages.");
  const status = await triggerPiPDirect(tab.id).catch(() => "error");
  if (status === "entered" || status === "exited") {
    await refreshStatus();
    if (status === "entered") window.close();
  } else if (status === "blocked") {
    showMsg("PiP blocked by site policy.");
  } else {
    showMsg("No active HTML5 video found on this page.");
  }
});

$("cPlayPause").addEventListener("click", () => runControl("playPause"));
$("cSeekBack").addEventListener("click", () => runControl("seek", -10));
$("cSeekFwd").addEventListener("click", () => runControl("seek", 10));
$("cMute").addEventListener("click", () => runControl("mute"));
$("resetPipBtn").addEventListener("click", () => runControl("reset"));
document.querySelectorAll(".speed-btn").forEach((b) => {
  b.addEventListener("click", () => runControl("speed", Number(b.dataset.spd)));
});

(async () => {
  await refreshStatus();
  const tabs = await chrome.tabs.query({ audible: true });
  const list = $("audList");
  list.textContent = "";
  if (!tabs.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No tabs playing media right now.";
    list.appendChild(empty);
    return;
  }

  tabs.forEach((t) => {
    const row = document.createElement("div");
    row.className = "list-item";

    const sp = document.createElement("span");
    sp.className = "truncate";
    sp.style.cssText = "flex:1;cursor:pointer";
    sp.textContent = `🔊 ${t.title || t.url}`;
    sp.title = "Jump to tab";
    sp.addEventListener("click", async () => {
      await chrome.windows.update(t.windowId, { focused: true });
      await chrome.tabs.update(t.id, { active: true });
      window.close();
    });

    const acts = document.createElement("div");
    acts.className = "row";
    acts.style.gap = "4px";

    const popBtn = document.createElement("button");
    popBtn.className = "btn btn-primary";
    popBtn.textContent = "Pop Out";
    popBtn.style.cssText = "padding:3px 9px;font-size:11px";
    popBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      if (!isHttpTab(t)) return showMsg("Cannot pop out restricted page.");
      await chrome.windows.update(t.windowId, { focused: true });
      await chrome.tabs.update(t.id, { active: true });
      const res = await triggerPiPDirect(t.id).catch(() => "error");
      if (res === "entered" || res === "exited") window.close();
      else showMsg("Could not pop out video on that tab.");
    });

    const jumpBtn = document.createElement("button");
    jumpBtn.className = "btn btn-ghost";
    jumpBtn.textContent = "Jump";
    jumpBtn.style.cssText = "padding:3px 7px;font-size:11px";
    jumpBtn.addEventListener("click", async () => {
      await chrome.windows.update(t.windowId, { focused: true });
      await chrome.tabs.update(t.id, { active: true });
      window.close();
    });

    acts.append(popBtn, jumpBtn);
    row.append(sp, acts);
    list.appendChild(row);
  });
})();
