import React from 'react';

// ---- Sub-components (module-level to avoid re-creation) ----

function KeybindBadge({ ability, isPassive, compact = false }) {
    const parts = formatKey(ability, isPassive);
    if (!parts) return null;
    const isAuto = parts.base === 'AUTO';

    return (
        <div className={`kb-badge ${parts.mod ? 'has-mod' : 'single'} ${isAuto ? 'is-auto' : ''} ${compact ? 'is-compact' : ''}`}>
            {parts.mod && <span className="kb-mod">{parts.mod}</span>}
            <span className="kb-base">{parts.base}</span>
        </div>
    );
}

function IconContent({ ability, size, color, isCurrent }) {
    if (!ability) return null;
    const iconUrl = ability._iconUrl;
    if (!iconUrl) return null;

    return (
        <img
            src={iconUrl}
            alt={ability.name || ''}
            className="slot-icon-img"
            style={{
                width: size, height: size,
                filter: isCurrent ? `drop-shadow(0 0 8px ${color}b3)` : 'none',
            }}
            onError={(e) => {
                e.target.style.display = 'none';
                if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
            }}
        />
    );
}

function Placeholder({ ability, size, color }) {
    if (!ability) return null;
    return (
        <div
            className="slot-icon-placeholder"
            style={{
                width: size, height: size,
                background: `color-mix(in srgb, ${color} 20%, transparent)`,
                display: ability._iconUrl ? 'none' : 'flex',
            }}
        >
            <span style={{ color }}>{getInitials(ability.name)}</span>
        </div>
    );
}

// ---- Helpers ----

function getInitials(name) {
    if (!name) return '?';
    const words = name.split(' ').filter(Boolean);
    return words.length === 1
        ? words[0].substring(0, 3).toUpperCase()
        : words.map(w => w[0]).join('').substring(0, 3).toUpperCase();
}

function formatKey(ability, isPassive) {
    if (!ability) return null;
    if (isPassive) return { base: 'AUTO', mod: null };
    if (ability.keybind) {
        const parts = ability.keybind.split('+');
        if (parts.length === 1) return { base: parts[0].toUpperCase(), mod: null };
        return { base: parts[parts.length - 1].toUpperCase(), mod: parts[0] };
    }
    if (!ability.key?.base) return null;
    const mods = ability.key.modifiers || [];
    const base = ability.key.base.toUpperCase();
    return { base, mod: mods.length > 0 ? mods[0] : null };
}

// ---- Main Component ----

const ICON_SIZES = {
    next1: 26, next2: 20, next3: 16, next4: 14, next5: 12, next6: 10,
};

/**
 * AbilitySlot — Renders a single step with its skills
 * 
 * Props:
 *   step: { skills: [{id}], note, passive }
 *   variant: 'current' | 'next1' | 'next2' | ... | 'done'
 *   getAbility: (skillRef) => ability object (with _iconUrl attached)
 *   getStyleColor: (style) => css color
 *   iconCache: { [abilityId]: url }
 *   showName: boolean
 *   showKeybind: boolean
 */
export default function AbilitySlot({ step, variant, getAbility, getStyleColor, iconCache, showName = true, showKeybind = false }) {
    if (!step || variant === 'done') return null;

    const skills = step.skills || [];
    if (skills.length === 0) return null;

    const isGrouped = skills.length > 1;
    const primarySkill = skills[0];
    const ab = getAbility(primarySkill);
    if (!ab) return null;

    // Attach icon URL to ability for sub-components
    const enrichAbility = (ability) => ({
        ...ability,
        _iconUrl: iconCache?.[ability.id] || null,
    });

    const color = getStyleColor(ab.style || 'util');
    const isPassive = ab.isPassive || step.passive;

    // ======= VARIANT: current =======
    if (variant === 'current') {
        return (
            <div className={`ability-slot slot-current style-${ab.style || 'util'} ${isPassive ? 'slot-passive' : ''} ${isGrouped ? 'is-grouped-slot' : ''}`}>
                <div className={`slot-icon-wrap slot-icon-current ${isGrouped ? 'is-grouped' : ''}`}>
                    {isGrouped ? (
                        <div className="grouped-content-current">
                            <div className="grouped-lightning-top">⚡</div>
                            {skills.map((skill, i) => {
                                const sAb = enrichAbility(getAbility(skill));
                                if (!sAb) return null;
                                return (
                                    <React.Fragment key={`${skill.id || i}-${i}`}>
                                        <div className="grouped-row-current">
                                            <div className="mini-icon-wrap-current">
                                                <IconContent ability={sAb} size={34} color={color} isCurrent />
                                                <Placeholder ability={sAb} size={34} color={color} />
                                            </div>
                                            {showKeybind && <KeybindBadge ability={sAb} isPassive={sAb.isPassive} />}
                                        </div>
                                        {i < skills.length - 1 && <div className="grouped-divider" />}
                                    </React.Fragment>
                                );
                            })}
                        </div>
                    ) : (
                        <>
                            <IconContent ability={enrichAbility(ab)} size={48} color={color} isCurrent />
                            <Placeholder ability={enrichAbility(ab)} size={48} color={color} />
                        </>
                    )}
                </div>
                {showName && !isGrouped && (
                    <div className="slot-name">
                        {ab.name || '?'}
                        {isPassive && <span className="passive-label">passivo</span>}
                    </div>
                )}
                {showKeybind && !isGrouped && <KeybindBadge ability={ab} isPassive={isPassive} />}
            </div>
        );
    }

    // ======= VARIANTS: next1 - next6 =======
    const iconSize = ICON_SIZES[variant] || 10;

    return (
        <div className={`ability-slot slot-next slot-${variant}`}>
            <div
                className={`slot-icon-wrap ${isGrouped ? 'is-grouped' : ''}`}
                style={{
                    width: isGrouped ? 'auto' : iconSize,
                    minWidth: iconSize,
                    height: isGrouped ? 'auto' : iconSize,
                }}
            >
                {isGrouped ? (
                    <div className="grouped-icons next-grouped">
                        {skills.map((skill, i) => {
                            const sAb = enrichAbility(getAbility(skill));
                            if (!sAb) return null;
                            return (
                                <div className="grouped-inner-row" key={`${skill.id || i}-${i}`}>
                                    <div className="mini-icon-wrap">
                                        <IconContent ability={sAb} size={iconSize} color={color} />
                                        <Placeholder ability={sAb} size={iconSize} color={color} />
                                    </div>
                                    {showKeybind && <KeybindBadge ability={sAb} isPassive={sAb.isPassive} compact />}
                                </div>
                            );
                        })}
                        <div className="grouped-tick-badge">⚡</div>
                    </div>
                ) : (
                    <>
                        <IconContent ability={enrichAbility(ab)} size={iconSize} color={color} />
                        <Placeholder ability={enrichAbility(ab)} size={iconSize} color={color} />
                    </>
                )}
            </div>
            {!isGrouped && showKeybind && <KeybindBadge ability={ab} isPassive={isPassive} compact />}
        </div>
    );
}
