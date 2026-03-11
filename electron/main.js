const { app, BrowserWindow, ipcMain, screen, dialog, shell } = require('electron');
const { uIOhook, UiohookKey } = require('uiohook-napi');
const path = require('path');
const fs = require('fs');
const https = require('https');
const KeybindManager = require('./keybind-manager');

// ============ PATHS ============
const DATA_DIR = path.join(app.getPath('userData'), 'data');
const ICONS_DIR = path.join(app.getPath('userData'), 'abilities-icons');
const ABILITIES_PATH = path.join(DATA_DIR, 'abilities.json');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const ROTATIONS_DIR = path.join(DATA_DIR, 'rotations');

// Ensure data directories exist
[DATA_DIR, ROTATIONS_DIR, ICONS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ============ MIGRATION ============
function migrateData() {
    const legacyIconsDir = path.join(__dirname, '..', 'assets', 'abilities-icons');
    if (fs.existsSync(legacyIconsDir)) {
        try {
            const files = fs.readdirSync(legacyIconsDir).filter(f => f.endsWith('.png') || f.endsWith('.webp'));
            for (const file of files) {
                const dest = path.join(ICONS_DIR, file);
                if (!fs.existsSync(dest)) {
                    fs.copyFileSync(path.join(legacyIconsDir, file), dest);
                }
            }
        } catch (e) {
            console.error('Icons migration failed:', e);
        }
    }

    const oldDataDir = path.join(__dirname, '..', 'data');
    if (fs.existsSync(oldDataDir) && oldDataDir !== DATA_DIR) {
        try {
            const oldSettings = path.join(oldDataDir, 'settings.json');
            if (fs.existsSync(oldSettings) && !fs.existsSync(SETTINGS_PATH)) {
                fs.copyFileSync(oldSettings, SETTINGS_PATH);
            }
            const oldAbilities = path.join(oldDataDir, 'abilities.json');
            if (fs.existsSync(oldAbilities) && !fs.existsSync(ABILITIES_PATH)) {
                fs.copyFileSync(oldAbilities, ABILITIES_PATH);
            }
            const oldRotationsDir = path.join(oldDataDir, 'rotations');
            if (fs.existsSync(oldRotationsDir)) {
                for (const file of fs.readdirSync(oldRotationsDir).filter(f => f.endsWith('.json'))) {
                    const dest = path.join(ROTATIONS_DIR, file);
                    if (!fs.existsSync(dest)) {
                        fs.copyFileSync(path.join(oldRotationsDir, file), dest);
                    }
                }
            }
        } catch (e) {
            console.error('Data migration failed:', e);
        }
    }

    // Merge default abilities: add any new abilities from bundled data without overwriting user's existing ones
    const defaultAbilitiesPaths = [
        path.join(__dirname, '..', 'assets', 'abilities.json'),
        path.join(__dirname, '..', 'data', 'abilities.json'),
    ];
    for (const defaultPath of defaultAbilitiesPaths) {
        if (fs.existsSync(defaultPath)) {
            try {
                const defaults = JSON.parse(fs.readFileSync(defaultPath, 'utf8'));
                if (fs.existsSync(ABILITIES_PATH)) {
                    // Merge: add new abilities without overwriting existing ones
                    const existing = JSON.parse(fs.readFileSync(ABILITIES_PATH, 'utf8'));
                    let added = 0;
                    for (const [id, ability] of Object.entries(defaults)) {
                        if (!existing[id]) {
                            existing[id] = ability;
                            added++;
                        }
                    }
                    if (added > 0) {
                        fs.writeFileSync(ABILITIES_PATH, JSON.stringify(existing, null, 2), 'utf8');
                        console.log(`Merged ${added} new abilities from defaults.`);
                    }
                } else {
                    // First run: copy the whole file
                    fs.copyFileSync(defaultPath, ABILITIES_PATH);
                }
                break; // Use the first available default file
            } catch (e) {
                console.error('Failed to merge default abilities:', e);
            }
        }
    }
}
migrateData();

// ============ STATE ============
let overlayWindow = null;
let settingsWindow = null;
const keybindManager = new KeybindManager();
let savePositionTimeout = null;
let saveSizeTimeout = null;

// ============ DATA HELPERS ============
function loadJSON(filePath, fallback = {}) {
    try {
        if (fs.existsSync(filePath)) {
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        }
    } catch (e) {
        console.error(`Error loading ${filePath}:`, e);
    }
    return fallback;
}

function saveJSON(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error(`Error saving ${filePath}:`, e);
        return false;
    }
}

function loadSettings() {
    const defaults = {
        overlay: {
            x: 100, y: 50, width: 640, height: 115, opacity: 0.90,
            showPreviousSlot: true, showSkillNames: true, iconSize: 'medium',
            pulseSpeed: 'normal', alertDuration: 4000, flashOnError: false,
        },
        lastRotation: null,
        sounds: { onError: true, onError_volume: 0.5, onPhaseComplete: true },
    };
    const saved = loadJSON(SETTINGS_PATH, defaults);
    return { ...defaults, ...saved, overlay: { ...defaults.overlay, ...saved.overlay } };
}

function saveSettings(data) {
    return saveJSON(SETTINGS_PATH, data);
}

function loadAbilities() {
    return loadJSON(ABILITIES_PATH, {});
}

function saveAbilities(data) {
    return saveJSON(ABILITIES_PATH, data);
}

function loadRotations() {
    const rotations = [];
    try {
        if (fs.existsSync(ROTATIONS_DIR)) {
            for (const file of fs.readdirSync(ROTATIONS_DIR).filter(f => f.endsWith('.json'))) {
                try {
                    const data = JSON.parse(fs.readFileSync(path.join(ROTATIONS_DIR, file), 'utf8'));
                    // Ensure every rotation has an id (use filename as fallback for legacy files)
                    if (!data.id) {
                        data.id = file.replace('.json', '');
                    }
                    data._fileName = file;
                    rotations.push(data);
                } catch (e) {
                    console.error(`Error loading rotation ${file}:`, e);
                }
            }
        }
    } catch (e) {
        console.error('Error listing rotations:', e);
    }

    // Legacy rotations.json from assets
    const legacyPath = path.join(__dirname, '..', 'assets', 'rotations.json');
    if (fs.existsSync(legacyPath)) {
        try {
            const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
            if (legacy.bosses && Array.isArray(legacy.bosses)) {
                for (const boss of legacy.bosses) {
                    if (!rotations.find(r => r.id === boss.id)) {
                        rotations.push({
                            id: boss.id || boss.name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
                            name: boss.name,
                            style: boss.category || 'util',
                            bossGroup: boss.bossGroup || '',
                            phases: [{
                                id: 'default',
                                name: 'Rotação',
                                steps: (boss.rotation || []).map(skill => ({
                                    skills: [skill], note: '', passive: false,
                                })),
                            }],
                        });
                    }
                }
            }
        } catch (e) {
            console.error('Error loading legacy rotations:', e);
        }
    }
    return rotations;
}

function saveRotation(name, data) {
    const safeName = name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    const filePath = path.join(ROTATIONS_DIR, `${safeName}.json`);
    return saveJSON(filePath, { ...data, id: data.id || safeName });
}

function deleteRotation(identifier) {
    if (!identifier) return false;
    const safeName = identifier.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    const fileByName = path.join(ROTATIONS_DIR, `${safeName}.json`);
    try {
        // Try direct filename match
        if (fs.existsSync(fileByName)) {
            fs.unlinkSync(fileByName);
            return true;
        }
        // Try exact identifier as filename (for legacy files with mixed case)
        const exactFile = path.join(ROTATIONS_DIR, `${identifier}.json`);
        if (fs.existsSync(exactFile)) {
            fs.unlinkSync(exactFile);
            return true;
        }
        // Search by id or _fileName inside JSON files
        for (const file of fs.readdirSync(ROTATIONS_DIR).filter(f => f.endsWith('.json'))) {
            try {
                const filePath = path.join(ROTATIONS_DIR, file);
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                if (data.id === identifier || data._fileName === `${identifier}.json` || data.name === identifier) {
                    fs.unlinkSync(filePath);
                    return true;
                }
            } catch (e) { /* skip invalid */ }
        }
    } catch (e) {
        console.error('Error deleting rotation:', e);
    }
    return false;
}

// ============ BROADCAST HELPERS ============
function broadcastToOverlay(channel, data) {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send(channel, data);
    }
}

function broadcastToSettings(channel, data) {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.webContents.send(channel, data);
    }
}

function broadcastToAll(channel, data) {
    broadcastToOverlay(channel, data);
    broadcastToSettings(channel, data);
}

// ============ WINDOW CREATION ============
const isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';

function getRendererURL(page) {
    if (isDev) return `http://localhost:5173/${page}/index.html`;
    return `file://${path.join(__dirname, '..', 'dist-vite', page, 'index.html')}`;
}

function createOverlayWindow() {
    const settings = loadSettings();
    const { width: screenW } = screen.getPrimaryDisplay().workAreaSize;

    overlayWindow = new BrowserWindow({
        width: settings.overlay.width || 640,
        height: settings.overlay.height || 115,
        x: settings.overlay.x ?? Math.floor(screenW / 2 - 320),
        y: settings.overlay.y ?? 50,
        show: false,
        backgroundColor: '#00000000',
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: false,
        resizable: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            webSecurity: false,
            backgroundThrottling: false,
        },
    });

    overlayWindow.once('ready-to-show', () => overlayWindow.show());
    overlayWindow.loadURL(getRendererURL('overlay'));
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.setVisibleOnAllWorkspaces(true);

    if (settings.overlay.opacity != null) {
        overlayWindow.setOpacity(settings.overlay.opacity);
    }

    // Save position with debounce
    overlayWindow.on('moved', () => {
        clearTimeout(savePositionTimeout);
        savePositionTimeout = setTimeout(() => {
            if (!overlayWindow || overlayWindow.isDestroyed()) return;
            const [x, y] = overlayWindow.getPosition();
            const s = loadSettings();
            s.overlay.x = x;
            s.overlay.y = y;
            saveSettings(s);
        }, 500);
    });

    // Save size with debounce
    overlayWindow.on('resize', () => {
        clearTimeout(saveSizeTimeout);
        saveSizeTimeout = setTimeout(() => {
            if (!overlayWindow || overlayWindow.isDestroyed()) return;
            const [width, height] = overlayWindow.getSize();
            const s = loadSettings();
            s.overlay.width = width;
            s.overlay.height = height;
            saveSettings(s);
        }, 500);
    });

    overlayWindow.on('closed', () => { overlayWindow = null; });

    if (isDev) overlayWindow.webContents.openDevTools({ mode: 'detach' });
}

function createSettingsWindow() {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.focus();
        return;
    }

    settingsWindow = new BrowserWindow({
        width: 880,
        height: 620,
        frame: false,
        transparent: false,
        backgroundColor: '#08090f',
        alwaysOnTop: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            webSecurity: false,
        },
    });

    settingsWindow.loadURL(getRendererURL('settings'));
    settingsWindow.on('closed', () => { settingsWindow = null; });

    if (isDev) settingsWindow.webContents.openDevTools({ mode: 'detach' });
}

// ============ CRASH HANDLERS ============
process.on('uncaughtException', (err) => {
    console.error('[CRASH] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason) => {
    console.error('[CRASH] Unhandled Rejection:', reason);
});

// ============ UIOHOOK ============
const keycodeToChar = {};

function setupUiohook() {
    const manualMap = {
        // Letters
        [UiohookKey.A]: 'a', [UiohookKey.B]: 'b', [UiohookKey.C]: 'c',
        [UiohookKey.D]: 'd', [UiohookKey.E]: 'e', [UiohookKey.F]: 'f',
        [UiohookKey.G]: 'g', [UiohookKey.H]: 'h', [UiohookKey.I]: 'i',
        [UiohookKey.J]: 'j', [UiohookKey.K]: 'k', [UiohookKey.L]: 'l',
        [UiohookKey.M]: 'm', [UiohookKey.N]: 'n', [UiohookKey.O]: 'o',
        [UiohookKey.P]: 'p', [UiohookKey.Q]: 'q', [UiohookKey.R]: 'r',
        [UiohookKey.S]: 's', [UiohookKey.T]: 't', [UiohookKey.U]: 'u',
        [UiohookKey.V]: 'v', [UiohookKey.W]: 'w', [UiohookKey.X]: 'x',
        [UiohookKey.Y]: 'y', [UiohookKey.Z]: 'z',
        // Number row
        [UiohookKey[0]]: '0', [UiohookKey[1]]: '1', [UiohookKey[2]]: '2',
        [UiohookKey[3]]: '3', [UiohookKey[4]]: '4', [UiohookKey[5]]: '5',
        [UiohookKey[6]]: '6', [UiohookKey[7]]: '7', [UiohookKey[8]]: '8',
        [UiohookKey[9]]: '9',
        // Function keys
        [UiohookKey.F1]: 'f1', [UiohookKey.F2]: 'f2', [UiohookKey.F3]: 'f3',
        [UiohookKey.F4]: 'f4', [UiohookKey.F5]: 'f5', [UiohookKey.F6]: 'f6',
        [UiohookKey.F7]: 'f7', [UiohookKey.F8]: 'f8', [UiohookKey.F9]: 'f9',
        [UiohookKey.F10]: 'f10', [UiohookKey.F11]: 'f11', [UiohookKey.F12]: 'f12',
        [UiohookKey.F13]: 'f13', [UiohookKey.F14]: 'f14', [UiohookKey.F15]: 'f15',
        [UiohookKey.F16]: 'f16', [UiohookKey.F17]: 'f17', [UiohookKey.F18]: 'f18',
        [UiohookKey.F19]: 'f19', [UiohookKey.F20]: 'f20', [UiohookKey.F21]: 'f21',
        [UiohookKey.F22]: 'f22', [UiohookKey.F23]: 'f23', [UiohookKey.F24]: 'f24',
        // Common special keys
        [UiohookKey.Space]: 'space', [UiohookKey.Tab]: 'tab',
        [UiohookKey.Escape]: 'escape', [UiohookKey.Backspace]: 'backspace',
        [UiohookKey.Enter]: 'enter', [UiohookKey.CapsLock]: 'capslock',
        // Navigation keys
        [UiohookKey.PageUp]: 'pageup', [UiohookKey.PageDown]: 'pagedown',
        [UiohookKey.End]: 'end', [UiohookKey.Home]: 'home',
        [UiohookKey.Insert]: 'insert', [UiohookKey.Delete]: 'delete',
        // Arrow keys
        [UiohookKey.ArrowLeft]: 'arrowleft', [UiohookKey.ArrowUp]: 'arrowup',
        [UiohookKey.ArrowRight]: 'arrowright', [UiohookKey.ArrowDown]: 'arrowdown',
        // Numpad digits
        [UiohookKey.Numpad0]: 'num0', [UiohookKey.Numpad1]: 'num1',
        [UiohookKey.Numpad2]: 'num2', [UiohookKey.Numpad3]: 'num3',
        [UiohookKey.Numpad4]: 'num4', [UiohookKey.Numpad5]: 'num5',
        [UiohookKey.Numpad6]: 'num6', [UiohookKey.Numpad7]: 'num7',
        [UiohookKey.Numpad8]: 'num8', [UiohookKey.Numpad9]: 'num9',
        // Numpad operators
        [UiohookKey.NumpadMultiply]: 'nummultiply', [UiohookKey.NumpadAdd]: 'numadd',
        [UiohookKey.NumpadSubtract]: 'numsubtract', [UiohookKey.NumpadDecimal]: 'numdecimal',
        [UiohookKey.NumpadDivide]: 'numdivide',
        // Punctuation & symbols
        [UiohookKey.Semicolon]: ';', [UiohookKey.Equal]: '=',
        [UiohookKey.Comma]: ',', [UiohookKey.Minus]: '-',
        [UiohookKey.Period]: '.', [UiohookKey.Slash]: '/',
        [UiohookKey.Backquote]: '`', [UiohookKey.BracketLeft]: '[',
        [UiohookKey.Backslash]: '\\', [UiohookKey.BracketRight]: ']',
        [UiohookKey.Quote]: "'",
        // Lock & misc keys
        [UiohookKey.NumLock]: 'numlock', [UiohookKey.ScrollLock]: 'scrolllock',
        [UiohookKey.PrintScreen]: 'printscreen',
    };
    Object.assign(keycodeToChar, manualMap);

    try {
        uIOhook.on('keydown', (e) => {
            try {
                if (!keybindManager.isTracking) return;
                const baseKey = keycodeToChar[e.keycode];
                if (!baseKey) return;

                const parts = [];
                if (e.ctrlKey) parts.push('ctrl');
                if (e.shiftKey) parts.push('shift');
                if (e.altKey) parts.push('alt');
                if (e.metaKey) parts.push('meta');
                parts.push(baseKey);
                const comboStr = parts.join('+');

                if (keybindManager.isRegistered(comboStr)) {
                    broadcastToOverlay('key-pressed', { key: comboStr });
                }
            } catch (err) {
                console.error('[uIOhook] keydown error:', err);
            }
        });
        uIOhook.start();
    } catch (err) {
        console.error('[CRASH] Error starting uIOhook:', err);
    }
}

// ============ APP LIFECYCLE ============
app.whenReady().then(() => {
    createOverlayWindow();
    setupUiohook();
});

app.on('will-quit', () => {
    try { keybindManager.unregisterAll(); } catch (e) { /* ignore */ }
});

app.on('window-all-closed', () => {
    try { uIOhook.stop(); } catch (e) { /* ignore */ }
    app.quit();
});

// ============ IPC: WINDOW ============
ipcMain.on('close-overlay', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.close();
    app.quit();
});

ipcMain.on('minimize-overlay', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.minimize();
});

ipcMain.on('open-settings', () => createSettingsWindow());

ipcMain.on('use-rotation-in-overlay', (_, rotationId) => {
    // Save as last rotation in settings
    const s = loadSettings();
    s.lastRotation = rotationId;
    saveSettings(s);
    // Tell overlay to load this rotation
    broadcastToOverlay('rotation-selected', { rotationId });
});

ipcMain.on('close-settings', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
});

ipcMain.on('set-opacity', (_, val) => {
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.setOpacity(val);
});

ipcMain.on('set-ignore-mouse-events', (event, ignore) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
        win.setIgnoreMouseEvents(ignore, { forward: true });
    }
});

// ============ IPC: DATA ============
ipcMain.handle('load-abilities', () => loadAbilities());

ipcMain.handle('save-abilities', (_, data) => {
    saveAbilities(data);
    broadcastToOverlay('abilities-changed', data);
    return true;
});

ipcMain.handle('load-rotations', () => loadRotations());

ipcMain.handle('save-rotation', (_, name, data) => {
    saveRotation(name, data);
    const rots = loadRotations();
    broadcastToAll('rotations-changed', rots);
    return true;
});

ipcMain.handle('delete-rotation', (_, name) => {
    deleteRotation(name);
    const rots = loadRotations();
    broadcastToAll('rotations-changed', rots);
    return true;
});

ipcMain.handle('load-settings', () => loadSettings());

ipcMain.handle('save-settings', (_, data) => {
    saveSettings(data);
    if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('settings-changed', data);
        if (data.overlay?.opacity != null) {
            overlayWindow.setOpacity(Number(data.overlay.opacity));
        }
    }
    return true;
});

// ============ IPC: ICONS ============
ipcMain.handle('choose-icon', async (_, abilityId) => {
    const win = settingsWindow || overlayWindow;
    if (!win) return null;

    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        title: 'Selecione a imagem do ícone',
        filters: [{ name: 'Imagens', extensions: ['png', 'webp', 'jpg'] }],
        properties: ['openFile'],
    });
    if (canceled || filePaths.length === 0) return null;

    try {
        fs.copyFileSync(filePaths[0], path.join(ICONS_DIR, `${abilityId}.png`));
        return true;
    } catch (err) {
        console.error('Error copying icon:', err);
        return null;
    }
});

ipcMain.handle('remove-icon', (_, abilityId) => {
    const iconPath = path.join(ICONS_DIR, `${abilityId}.png`);
    try {
        if (fs.existsSync(iconPath)) {
            fs.unlinkSync(iconPath);
            return true;
        }
    } catch (e) {
        console.error('Error removing icon:', e);
    }
    return false;
});

ipcMain.on('open-icons-folder', () => shell.openPath(ICONS_DIR));

ipcMain.handle('get-icon-path', (_, abilityId) => {
    if (!abilityId) return null;
    const iconPath = path.join(ICONS_DIR, `${abilityId}.png`);
    if (fs.existsSync(iconPath)) {
        return `file:///${iconPath.replace(/\\/g, '/')}`;
    }
    return null;
});

ipcMain.handle('get-all-icon-status', () => {
    const abilities = loadAbilities();
    const result = { withIcon: [], withoutIcon: [], total: 0, iconDir: ICONS_DIR };
    for (const id of Object.keys(abilities)) {
        if (fs.existsSync(path.join(ICONS_DIR, `${id}.png`))) {
            result.withIcon.push(id);
        } else {
            result.withoutIcon.push(id);
        }
        result.total++;
    }
    return result;
});

// ============ IPC: KEYBINDS ============
let registerKeysTimeout = null;

ipcMain.on('register-rotation-keys', (_, keyMap) => {
    clearTimeout(registerKeysTimeout);
    registerKeysTimeout = setTimeout(() => {
        try {
            keybindManager.unregisterAll();
            keybindManager.registerRotationKeys(keyMap);
        } catch (e) {
            console.error('Error registering rotation keys:', e);
        }
    }, 50);
});

ipcMain.on('unregister-all-keys', () => {
    try { keybindManager.unregisterAll(); } catch (e) { /* ignore */ }
});

ipcMain.handle('register-keybind', (_, combo, abilityId) => {
    keybindManager.updateAbility(abilityId, keybindManager.parseCombo(combo));
    return true;
});

ipcMain.handle('unregister-keybind', () => true);

ipcMain.handle('check-conflict', (_, combo, excludeId) => {
    return keybindManager.getConflicts(keybindManager.parseCombo(combo), excludeId);
});

// ============ IPC: PVME FETCH ============
function fetchHTTPS(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'RS3-Rotation-Overlay-App' } }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) resolve(data);
                else reject(new Error(`Status Code: ${res.statusCode}`));
            });
        }).on('error', reject);
    });
}

function capitalizeFormat(str) {
    return str.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

ipcMain.handle('fetch-pvme-github', async () => {
    const API_BASE = 'https://api.github.com/repos/pvme/pvme-guides/git/trees/master?recursive=1';
    const RAW_BASE = 'https://raw.githubusercontent.com/pvme/pvme-guides/master/';

    const treeData = JSON.parse(await fetchHTTPS(API_BASE));
    const txtFiles = treeData.tree.filter(item =>
        item.type === 'blob' &&
        item.path.startsWith('rs3-full-boss-guides/') &&
        item.path.endsWith('.txt') &&
        !item.path.includes('index.txt') &&
        !item.path.includes('README.txt')
    );

    const bossesFound = [];
    for (const item of txtFiles) {
        try {
            const text = await fetchHTTPS(RAW_BASE + item.path);
            const pathParts = item.path.split('/');
            const isSubDir = pathParts.length > 2;
            const groupRaw = isSubDir ? pathParts[1] : pathParts[1].replace('.txt', '');
            const bossGroup = capitalizeFormat(groupRaw);

            let bossName = bossGroup;
            if (isSubDir) {
                bossName += ' - ' + capitalizeFormat(pathParts[pathParts.length - 1].replace('.txt', ''));
            }

            let category = isSubDir ? bossGroup : capitalizeFormat(item.path.split('/')[1].replace('.txt', ''));
            const lowerName = item.path.toLowerCase();
            if (lowerName.includes('hybrid')) category = 'Custom';
            else if (lowerName.includes('magic') || lowerName.includes('mage')) category = 'Magic';
            else if (lowerName.includes('melee')) category = 'Melee';
            else if (lowerName.includes('ranged') || lowerName.includes('range')) category = 'Ranged';
            else if (lowerName.includes('necro')) category = 'Necromancy';

            const lines = text.split('\n');
            let inRotation = false;
            const chunks = [];

            for (const line of lines) {
                const lower = line.toLowerCase();
                if (lower.includes('## __rotation__') ||
                    lower.includes('### inside instance') ||
                    lower.includes('### phase 1') ||
                    lower.includes('### p1')) {
                    inRotation = true;
                }
                if (lower.includes('## __example kill__') || lower.includes('__table of contents__')) break;
                if (inRotation) chunks.push(line);
            }

            const combined = chunks.join('\n').trim();
            if (combined.length > 20) {
                bossesFound.push({
                    id: item.path.replace(/\//g, '_').replace('.txt', '').replace(/-/g, '_'),
                    bossGroup, name: bossName, category, rawText: combined,
                });
            }
        } catch (err) {
            console.error('Error parsing:', item.path);
        }
    }
    return bossesFound;
});
