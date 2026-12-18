# FloatFrame — Smart Always-on-Top Picture-in-Picture Player

> Pop any playing video out into a resizable, always-on-top mini window with 1 click or Alt+P, complete with live playback controls and cross-tab audible video finder.

**Manifest V3 (`v1.1.0`)** · Local-First · Zero Login · Zero Tracking

![FloatFrame Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Floating PiP Console | 2. Smart Video Check |
| :---: | :---: |
| ![1. Floating PiP Console](docs/01-overview.png)<br>_Pop active HTML5 video streams into an Always-on-Top window._ | ![2. Smart Video Check](docs/02-action.png)<br>_Gracefully detects stream readiness before engaging Picture-in-Picture._ |

| 3. Quick Transport & Shortcuts | 4. Safe Idle State |
| :---: | :---: |
| ![3. Quick Transport & Shortcuts](docs/03-controls.png)<br>_Configure quick seek/skip or Alt+P floating toggle controls._ | ![4. Safe Idle State](docs/04-result.png)<br>_Clean status indicator without interfering with tab audio._ |

## Overview
Pop any playing video into an always-on-top floating window with 1 click or Alt+P, plus quick playback controls. Built using `Toolbar Action Popup, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- 1-click / `Alt+P` universal PiP overriding `disablePictureInPicture`, executed directly with transient user activation
- 2-pass multi-frame & Shadow DOM video detection (eliminates iframe PiP races)
- Live PiP status indicator (`Pop Out Active Video` ↔ `Exit Picture-in-Picture`) + quick controls (`Play/Pause`, `−10s`, `+10s`, `Mute`, `1×/1.5×/2×`, `Exit PiP / Reset`)
- Clean `mediaSession` ±10s seek handler wiring & teardown on PiP exit
- Audible Tabs list with direct **Pop Out** and **Jump** buttons

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Exit PiP / Reset`

## Keyboard Shortcuts
- `Alt+P` — Toggle Picture-in-Picture

_Shortcuts can be customized anytime at `chrome://extensions/shortcuts`._

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `activeTab, scripting, tabs`

- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`scripting`**: Injects local styles or reader/helper scripts into pages when requested.
- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.

- **Host access (`http://*/*, https://*/*`)**: Used solely for local DOM integration without sending page data off-device.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/floatframe.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `floatframe` folder.

## Project Structure
```text
floatframe/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
