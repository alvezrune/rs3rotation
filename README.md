# 🎮 RS3 Rotation Overlay

A floating **always-on-top overlay** for RuneScape 3 PvM that tracks your ability rotation in real-time. Built with Electron + React.

> **Safe to use** — does **not** inject inputs, read memory, or interact with the game in any way. It only listens for your keyboard shortcuts globally.

---

## ✨ Features

- **🖼️ Always-on-top overlay** — floats transparently over RuneScape 3
- **⌨️ Real-time key tracking** — global keyboard listener detects your ability presses (supports **every key**: numpad, F1-F24, Page Up/Down, Print Screen, arrows, etc.)
- **🎯 Visual rotation track** — current ability glowing, upcoming abilities visible ahead
- **📝 Full rotation editor** — create, edit, delete and reorder your rotations with drag & drop
- **🔑 Per-skill keybind configurator** — click to capture your exact RS3 keybind
- **📊 Phase support** — split rotations into multiple phases (P1, P2, etc.)
- **🎨 Ability palette** — drag abilities from the palette to build your rotation
- **⚡ Same-tick combos** — merge multiple abilities into the same step
- **🔄 GCD Timer** — visual global cooldown bar
- **🪟 Transparent & draggable** — position and resize it anywhere on screen
- **💾 Data persistence** — all your rotations and keybinds are saved locally

---

## 📥 Installation

### Option 1: Download the Installer (Recommended)

1. Go to the [**Releases**](../../releases) page
2. Download `RS3.Rotation.Overlay.Setup.2.0.0.exe`
3. Run the installer
4. Launch **RS3 Rotation Overlay** from your Desktop or Start Menu
5. Done! 🎉

### Option 2: Run from Source

**Requirements:** [Node.js 18+](https://nodejs.org) (LTS version)

```bash
# 1. Clone the repository
git clone https://github.com/alvezrune/rs3rotation.git
cd rs3rotation

# 2. Install dependencies
npm install

# 3. Run the app
npm start
```

---

## 🕹️ How to Use

1. **Launch** the app — a small floating overlay appears on screen
2. Open **Settings** (⚙ icon on the overlay)
3. Go to the **Rotação** tab → select or create a rotation
4. Click **▶ Usar no Overlay** to activate it
5. **Press your ability keys** in RS3 — the overlay automatically advances when you press the correct key
6. **Wrong key** = red flash feedback
7. When rotation completes → **green completion** → auto restarts

---

## ⚙️ Setting Up Your Keybinds

1. Open **Settings** (⚙ icon)
2. Go to the **Abilities** tab
3. Select a skill and click to expand it
4. Click **🎹 Capturar** → press your RS3 keybind
5. The key is instantly saved

### Supported Keys

| Category | Keys |
|---|---|
| **Letters** | A-Z |
| **Numbers** | 0-9 (top row) |
| **Numpad** | Num0-Num9, Num+, Num-, Num*, Num/, Num. |
| **Function** | F1 through F24 |
| **Navigation** | Page Up, Page Down, Home, End, Insert, Delete |
| **Arrows** | ← ↑ → ↓ |
| **Special** | Space, Tab, Backspace, Enter, CapsLock |
| **Modifiers** | Ctrl+Key, Shift+Key, Alt+Key combos |
| **Others** | Print Screen, Scroll Lock, Num Lock, ; = , - . / ` [ \ ] ' |

---

## 📋 Creating Custom Rotations

1. Settings → **Rotação** tab → click **＋ Nova**
2. Name your rotation and choose a style (Necromancy, Melee, Ranged, Magic)
3. Select abilities from the **palette** at the bottom (organized by combat style)
4. **Click** an ability to add it, or **drag** it onto the track
5. **Drag onto an existing step** to create a same-tick combo (⚡)
6. **Drag steps** to reorder them
7. Add **phases** with the ＋ button (P1, P2, etc.)
8. Click **💾 Salvar** to save
9. Click **▶ Usar no Overlay** to activate it

---

## 🖥️ Overlay Settings

In the **Overlay** tab you can customize:

- **Opacity** — make the overlay more transparent
- **Show previous slot** — display the last used ability
- **Show skill names** — toggle name labels
- **Icon size** — small / medium / large
- **Pulse speed** — animation speed of the current ability

---

## 📁 Data Storage

All your data is saved locally in your AppData folder:

- **Windows:** `%APPDATA%/rs3-rotation-overlay/`

Files:
- `settings.json` — overlay position, opacity, preferences
- `rotations/` — your custom rotations (one JSON file each)
- `abilities.json` — ability definitions and keybinds

---

## 🔒 Safety & Compliance

This overlay:
- ✅ Uses **Electron's global keyboard listener** (uiohook-napi)
- ✅ Only **reads** key presses, never injects or sends inputs
- ✅ Does **not** read game memory, packets, or interact with RS3 processes
- ✅ Is functionally equivalent to having a rotation guide on a second monitor
- ❌ Does **not** automate gameplay in any way

---

## 🛠️ Development

```bash
# Run in development mode (hot reload)
npm run dev

# Build the frontend (Vite)
npm run build

# Package as portable .exe
npm run package

# Build Windows installer (.exe)
npm run dist
```

---

## 📄 License

MIT License — feel free to use, modify and distribute.
