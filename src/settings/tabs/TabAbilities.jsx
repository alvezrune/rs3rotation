import React, { useState, useEffect, useMemo } from 'react';
import KeyRecorder from '../../components/KeyRecorder';
import IconPicker from '../../components/IconPicker';
import { matchesTab, normalizeStyle } from '../../utils/abilities';

const api = window.electronAPI;

const STYLE_TABS = [
    { id: 'Necromancy', label: '💀 Necro', color: 'var(--necro)' },
    { id: 'Melee', label: '⚔️ Melee', color: 'var(--melee)' },
    { id: 'Ranged', label: '🏹 Ranged', color: 'var(--ranged)' },
    { id: 'Magic', label: '🔮 Magic', color: 'var(--magic)' },
    { id: 'Defensivas', label: '🛡️ Defensives', color: 'var(--defensives, #64748b)' },
    { id: 'Utilitárias', label: '⭐ Util', color: 'var(--util)' },
];

export default function TabAbilities({ abilities, saveAbilities }) {
    const [activeStyle, setActiveStyle] = useState('Necromancy');
    const [search, setSearch] = useState('');
    const [expandedId, setExpandedId] = useState(null);
    const [iconCache, setIconCache] = useState({});

    useEffect(() => {
        (async () => {
            const cache = {};
            for (const id of Object.keys(abilities)) {
                cache[id] = await api.getIconPath(id);
            }
            setIconCache(cache);
        })();
    }, [abilities]);

    const filtered = useMemo(() => {
        return Object.values(abilities)
            .filter(ab => matchesTab(ab, activeStyle))
            .filter(ab => !search || (ab.name || '').toLowerCase().includes(search.toLowerCase()))
            .sort((a, b) => {
                if (a.category === 'auto' && b.category !== 'auto') return -1;
                if (a.category !== 'auto' && b.category === 'auto') return 1;
                return (a.name || '').localeCompare(b.name || '');
            });
    }, [abilities, activeStyle, search]);

    const totalCount = Object.values(abilities).filter(ab => matchesTab(ab, activeStyle)).length;
    const configuredCount = Object.values(abilities).filter(ab =>
        matchesTab(ab, activeStyle) && (ab.key?.base || ab.keybind)
    ).length;

    const updateAbility = (id, updates) => {
        saveAbilities({ ...abilities, [id]: { ...abilities[id], ...updates } });
    };

    const deleteAbility = (id) => {
        if (!confirm(`Deletar "${abilities[id]?.name}"?`)) return;
        const updated = { ...abilities };
        delete updated[id];
        saveAbilities(updated);
    };

    const createAbility = () => {
        const id = `custom_${Date.now()}`;
        const styleMap = { 'Utilitárias': 'util', 'Defensivas': 'defensives', 'Necromancy': 'necro' };
        const style = styleMap[activeStyle] || activeStyle.toLowerCase();
        saveAbilities({
            ...abilities,
            [id]: {
                id, name: 'Nova Habilidade', style, category: activeStyle,
                defaultKey: '', isPassive: false, cooldown: 0,
                key: { base: '', modifiers: [] },
            },
        });
        setExpandedId(id);
    };

    const refreshIcon = async (id) => {
        const url = await api.getIconPath(id);
        setIconCache(prev => ({ ...prev, [id]: url }));
    };

    return (
        <div className="tab-abilities">
            <div className="ab-search-bar">
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Buscar habilidade..." className="search-input" />
            </div>

            <div className="style-tabs">
                {STYLE_TABS.map(tab => (
                    <button
                        key={tab.id}
                        className={`style-tab ${activeStyle === tab.id ? 'active' : ''}`}
                        style={activeStyle === tab.id ? { color: tab.color, borderBottomColor: tab.color } : {}}
                        onClick={() => setActiveStyle(tab.id)}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="ab-counter">{configuredCount} / {totalCount} configuradas</div>

            <div className="ab-list">
                {filtered.map(ab => (
                    <div key={ab.id}>
                        <div
                            className={`ab-row ${expandedId === ab.id ? 'expanded' : ''} ${!ab.key?.base ? 'no-bind' : ''}`}
                            onClick={() => setExpandedId(expandedId === ab.id ? null : ab.id)}
                        >
                            <div className="ab-row-icon">
                                {iconCache[ab.id] ? (
                                    <img src={iconCache[ab.id]} alt={ab.name} className="ab-icon-img" />
                                ) : (
                                    <div className="ab-mini-icon" style={{ background: `var(--${ab.style}-dim)` }}>
                                        <span style={{ color: `var(--${ab.style})` }}>{ab.name?.substring(0, 2).toUpperCase()}</span>
                                    </div>
                                )}
                            </div>
                            <span className="ab-row-name">{ab.name}</span>
                            {(ab.isPassive || ab.category === 'auto' || ab.passive) && <span className="ab-passive-tag">AUTO</span>}
                            <span className="ab-row-bind">
                                {ab.category === 'auto' ? (
                                    <span className="auto-badge">AUTO</span>
                                ) : (ab.key?.base || ab.keybind) ? (
                                    <span className="key-badge">
                                        {ab.key?.modifiers?.length ? ab.key.modifiers.join('+') + '+' : ''}
                                        {(ab.key?.base || ab.keybind).toUpperCase()}
                                    </span>
                                ) : (
                                    <span className="no-bind-text">— sem bind —</span>
                                )}
                            </span>
                            <span className="ab-row-edit">✏</span>
                        </div>

                        {expandedId === ab.id && (
                            <div className="ab-edit-panel">
                                <div className="edit-field">
                                    <label>Nome de exibição</label>
                                    <input value={ab.name} onChange={e => updateAbility(ab.id, { name: e.target.value })} />
                                </div>
                                <div className="edit-field">
                                    <label>Keybind</label>
                                    <KeyRecorder value={ab.key} onChange={key => updateAbility(ab.id, { key })} />
                                </div>
                                <div className="edit-field">
                                    <label>Ícone</label>
                                    <IconPicker abilityId={ab.id} abilityName={ab.name} style={ab.style} onChanged={() => refreshIcon(ab.id)} />
                                </div>
                                <div className="edit-field">
                                    <label>Categoria</label>
                                    <select value={ab.category} onChange={e => {
                                        const cat = e.target.value;
                                        const styleMap = { 'Necromancy': 'necro', 'Melee': 'melee', 'Ranged': 'ranged', 'Magic': 'magic', 'Defensivas': 'defensives', 'Utilitárias': 'util' };
                                        updateAbility(ab.id, { category: cat, style: styleMap[cat] || 'util' });
                                    }}>
                                        <option value="Necromancy">💀 Necromancy</option>
                                        <option value="Melee">⚔️ Melee</option>
                                        <option value="Ranged">🏹 Ranged</option>
                                        <option value="Magic">🔮 Magic</option>
                                        <option value="Defensivas">🛡️ Defensives</option>
                                        <option value="Utilitárias">⭐ Utilitárias</option>
                                    </select>
                                </div>
                                <div className="edit-field edit-field-row">
                                    <label>
                                        <input type="checkbox" checked={ab.isPassive || false} onChange={e => updateAbility(ab.id, { isPassive: e.target.checked })} />
                                        É passivo — Avança automaticamente após o GCD (1.8s)
                                    </label>
                                </div>
                                <div className="edit-field">
                                    <label>Cooldown em ticks</label>
                                    <input type="number" value={ab.cooldown || 0} onChange={e => updateAbility(ab.id, { cooldown: parseInt(e.target.value) || 0 })} min="0" />
                                    <span className="field-hint">1 tick = 0.6s</span>
                                </div>
                                <div className="edit-buttons">
                                    <button className="btn-small btn-gold" onClick={() => setExpandedId(null)}>✓ Fechar</button>
                                    <button className="btn-small btn-danger" onClick={() => deleteAbility(ab.id)}>🗑 Deletar</button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <div className="ab-footer">
                <button className="btn-small btn-gold" onClick={createAbility}>+ Nova Habilidade</button>
            </div>
        </div>
    );
}
