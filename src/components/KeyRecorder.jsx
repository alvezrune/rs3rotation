import React, { useState, useEffect } from 'react';

// Normalize browser e.key names to match the backend uiohook key names exactly
const KEY_NORMALIZE = {
    // Navigation
    'PageUp': 'pageup', 'PageDown': 'pagedown',
    'Home': 'home', 'End': 'end',
    'Insert': 'insert', 'Delete': 'delete',
    // Arrows
    'ArrowLeft': 'arrowleft', 'ArrowUp': 'arrowup',
    'ArrowRight': 'arrowright', 'ArrowDown': 'arrowdown',
    // Common
    ' ': 'space', 'Tab': 'tab', 'Escape': 'escape',
    'Backspace': 'backspace', 'Enter': 'enter', 'CapsLock': 'capslock',
    'NumLock': 'numlock', 'ScrollLock': 'scrolllock',
    'PrintScreen': 'printscreen',
    // Function keys
    'F1': 'f1', 'F2': 'f2', 'F3': 'f3', 'F4': 'f4', 'F5': 'f5', 'F6': 'f6',
    'F7': 'f7', 'F8': 'f8', 'F9': 'f9', 'F10': 'f10', 'F11': 'f11', 'F12': 'f12',
    'F13': 'f13', 'F14': 'f14', 'F15': 'f15', 'F16': 'f16', 'F17': 'f17', 'F18': 'f18',
    'F19': 'f19', 'F20': 'f20', 'F21': 'f21', 'F22': 'f22', 'F23': 'f23', 'F24': 'f24',
};

// Numpad e.code -> backend name (e.location === 3)
const NUMPAD_CODE_MAP = {
    'Numpad0': 'num0', 'Numpad1': 'num1', 'Numpad2': 'num2', 'Numpad3': 'num3',
    'Numpad4': 'num4', 'Numpad5': 'num5', 'Numpad6': 'num6', 'Numpad7': 'num7',
    'Numpad8': 'num8', 'Numpad9': 'num9',
    'NumpadMultiply': 'nummultiply', 'NumpadAdd': 'numadd',
    'NumpadSubtract': 'numsubtract', 'NumpadDecimal': 'numdecimal',
    'NumpadDivide': 'numdivide', 'NumpadEnter': 'enter',
};

// User-friendly display names for special keys
const DISPLAY_NAMES = {
    'space': 'Space', 'tab': 'Tab', 'escape': 'Esc', 'backspace': '⌫',
    'enter': 'Enter', 'capslock': 'CapsLk', 'numlock': 'NumLk',
    'scrolllock': 'ScrLk', 'printscreen': 'PrtSc',
    'pageup': 'PgUp', 'pagedown': 'PgDn', 'home': 'Home', 'end': 'End',
    'insert': 'Ins', 'delete': 'Del',
    'arrowleft': '←', 'arrowup': '↑', 'arrowright': '→', 'arrowdown': '↓',
    'num0': 'Num0', 'num1': 'Num1', 'num2': 'Num2', 'num3': 'Num3',
    'num4': 'Num4', 'num5': 'Num5', 'num6': 'Num6', 'num7': 'Num7',
    'num8': 'Num8', 'num9': 'Num9',
    'nummultiply': 'Num*', 'numadd': 'Num+', 'numsubtract': 'Num-',
    'numdecimal': 'Num.', 'numdivide': 'Num/',
    'f1': 'F1', 'f2': 'F2', 'f3': 'F3', 'f4': 'F4', 'f5': 'F5', 'f6': 'F6',
    'f7': 'F7', 'f8': 'F8', 'f9': 'F9', 'f10': 'F10', 'f11': 'F11', 'f12': 'F12',
    'f13': 'F13', 'f14': 'F14', 'f15': 'F15', 'f16': 'F16', 'f17': 'F17', 'f18': 'F18',
    'f19': 'F19', 'f20': 'F20', 'f21': 'F21', 'f22': 'F22', 'f23': 'F23', 'f24': 'F24',
};

function normalizeKey(e) {
    // Numpad keys: use e.code for precise detection (e.location === 3 is numpad)
    if (e.location === 3 && NUMPAD_CODE_MAP[e.code]) {
        return NUMPAD_CODE_MAP[e.code];
    }
    // Named special keys
    if (KEY_NORMALIZE[e.key]) {
        return KEY_NORMALIZE[e.key];
    }
    // Single character keys (letters, digits, symbols like ; , . / etc.)
    if (e.key.length === 1) {
        return e.key.toLowerCase();
    }
    // Fallback: lowercase the key name
    return e.key.toLowerCase();
}

export default function KeyRecorder({ value, onChange, compact = false }) {
    const [listening, setListening] = useState(false);

    useEffect(() => {
        if (!listening) return;

        const handler = (e) => {
            e.preventDefault();
            e.stopPropagation();

            if (e.key === 'Escape') { setListening(false); return; }
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

            const modifiers = [];
            if (e.ctrlKey) modifiers.push('Ctrl');
            if (e.shiftKey) modifiers.push('Shift');
            if (e.altKey) modifiers.push('Alt');

            const base = normalizeKey(e);
            onChange({ base, modifiers });
            setListening(false);
        };

        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [listening, onChange]);

    const clearKey = () => onChange({ base: '', modifiers: [] });

    const formatDisplay = () => {
        if (!value?.base) return null;
        const displayBase = DISPLAY_NAMES[value.base] || value.base.toUpperCase();
        return [...(value.modifiers || []), displayBase];
    };

    const display = formatDisplay();

    if (compact) {
        return (
            <div className="kr-compact">
                {display ? (
                    <span className="kr-badges">
                        {display.map((part, i) => <span key={i} className="kr-badge">{part}</span>)}
                    </span>
                ) : (
                    <span className="kr-empty">—</span>
                )}
                <button className="kr-btn" onClick={() => setListening(true)} title="Capturar">🎹</button>
                {display && <button className="kr-btn kr-clear" onClick={clearKey} title="Limpar">✕</button>}
                {listening && <span className="kr-listening">Aguardando... (ESC cancela)</span>}
            </div>
        );
    }

    return (
        <div className={`key-recorder ${listening ? 'recording' : ''}`}>
            <div className="kr-display">
                {display ? (
                    <div className="kr-badges">
                        {display.map((part, i) => (
                            <React.Fragment key={i}>
                                {i > 0 && <span className="kr-plus">+</span>}
                                <span className="kr-badge">{part}</span>
                            </React.Fragment>
                        ))}
                    </div>
                ) : (
                    <span className="kr-empty">— sem bind —</span>
                )}
            </div>
            <div className="kr-actions">
                <button className="btn-small btn-ghost" onClick={() => setListening(true)}>🎹 Capturar</button>
                {display && <button className="btn-small btn-ghost" onClick={clearKey}>✕</button>}
            </div>
            {listening && (
                <div className="kr-overlay">
                    <span className="kr-listening-text">Aguardando tecla... (ESC cancela)</span>
                </div>
            )}
        </div>
    );
}
