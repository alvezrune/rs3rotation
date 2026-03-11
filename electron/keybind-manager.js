/**
 * KeybindManager — Manages keybind registration and conflict detection for uiohook-napi
 */
class KeybindManager {
    constructor() {
        this.registeredKeys = new Map(); // combo string -> abilityId
        this.isTracking = false;
    }

    /**
     * Registers keybinds for the active rotation
     * @param {Object} keyMap - { [abilityId]: { base, modifiers } }
     */
    registerRotationKeys(keyMap) {
        this.registeredKeys.clear();
        for (const [abilityId, keyObj] of Object.entries(keyMap)) {
            const combo = this.serializeCombo(keyObj);
            if (combo) {
                this.registeredKeys.set(combo, abilityId);
            }
        }
        this.isTracking = true;
    }

    /**
     * Updates keybind for a specific ability
     */
    updateAbility(abilityId, newCombo) {
        // Remove old binding
        for (const [combo, id] of this.registeredKeys.entries()) {
            if (id === abilityId) {
                this.registeredKeys.delete(combo);
                break;
            }
        }
        // Add new binding
        if (newCombo?.base) {
            const comboStr = this.serializeCombo(newCombo);
            if (comboStr) {
                this.registeredKeys.set(comboStr, abilityId);
            }
        }
    }

    /** Remove all registered keybinds */
    unregisterAll() {
        this.registeredKeys.clear();
        this.isTracking = false;
    }

    /**
     * Checks for conflicts with a given combo
     * @returns {string|null} Conflicting ability ID, or null
     */
    getConflicts(combo, excludeId = null) {
        const comboStr = typeof combo === 'string' ? combo : this.serializeCombo(combo);
        const existing = this.registeredKeys.get(comboStr);
        if (existing && existing !== excludeId) return existing;
        return null;
    }

    /** Check if a combo string is registered */
    isRegistered(comboStr) {
        return this.registeredKeys.has(comboStr);
    }

    /**
     * Serializes a key object to a consistent combo string
     * Format: ctrl+shift+alt+meta+base
     */
    serializeCombo(keyObj) {
        if (!keyObj?.base) return '';
        const mods = (keyObj.modifiers || []).map(m => m.toLowerCase());
        const parts = [];
        if (mods.includes('ctrl') || mods.includes('control')) parts.push('ctrl');
        if (mods.includes('shift')) parts.push('shift');
        if (mods.includes('alt')) parts.push('alt');
        if (mods.includes('meta') || mods.includes('win') || mods.includes('cmd')) parts.push('meta');
        parts.push(keyObj.base.toLowerCase());
        return parts.join('+');
    }

    /**
     * Parses a combo string into a key object
     */
    parseCombo(comboStr) {
        if (!comboStr) return { base: '', modifiers: [] };
        const parts = comboStr.split('+');
        const modifiers = [];
        let base = '';
        for (const part of parts) {
            if (['ctrl', 'shift', 'alt', 'meta'].includes(part)) {
                modifiers.push(part.charAt(0).toUpperCase() + part.slice(1));
            } else {
                base = part;
            }
        }
        return { base, modifiers };
    }
}

module.exports = KeybindManager;
