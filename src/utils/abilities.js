/**
 * Shared ability/style utilities used by both overlay and settings
 */

// Style color map
export const STYLE_COLORS = {
    necro: 'var(--necro)',
    melee: 'var(--melee)',
    ranged: 'var(--ranged)',
    magic: 'var(--magic)',
    util: 'var(--util)',
    defensives: 'var(--defensives, #64748b)',
};

/**
 * Normalizes a style/category string for consistent comparison
 */
export function normalizeStyle(str) {
    if (!str) return '';
    const s = str.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .trim();
    if (s === 'necromancy' || s === 'necro') return 'necro';
    if (s === 'utilitarias' || s === 'util' || s === 'utility') return 'util';
    if (s === 'defensivas' || s === 'defensives' || s === 'defence' || s === 'defense') return 'defensives';
    return s;
}

/**
 * Checks if an ability matches a given style tab name
 */
export function matchesTab(ab, tabName) {
    const target = normalizeStyle(tabName);
    return normalizeStyle(ab.category) === target || normalizeStyle(ab.style) === target;
}

/**
 * Returns the CSS color for a given combat style
 */
export function getStyleColor(style) {
    return STYLE_COLORS[style] || 'var(--util)';
}

/**
 * Formats a key object for display  e.g. { base: 'a', modifiers: ['Ctrl'] } → "Ctrl+A"
 */
export function formatKeyDisplay(keyObj) {
    if (!keyObj?.base) return '';
    const parts = [];
    const mods = keyObj.modifiers || [];
    if (mods.includes('Ctrl') || mods.includes('Control')) parts.push('Ctrl');
    if (mods.includes('Shift')) parts.push('Shift');
    if (mods.includes('Alt')) parts.push('Alt');
    parts.push(keyObj.base.toUpperCase());
    return parts.join('+');
}
