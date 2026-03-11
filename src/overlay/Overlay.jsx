import React, { useState, useEffect, useRef, useCallback } from 'react';
import AbilitySlot from './AbilitySlot';
import GCDBar from './GCDBar';
import PhaseBadge from '../components/PhaseBadge';
import RotationEngine from '../engine/rotation-engine';
import GCDTimer from '../engine/gcd-timer';
import { getStyleColor, formatKeyDisplay } from '../utils/abilities';

const api = window.electronAPI;

// ========== CUSTOM HOOK: useOverlayEngine ==========
function useOverlayEngine() {
    const [abilities, setAbilities] = useState({});
    const [rotations, setRotations] = useState([]);
    const rotationsRef = useRef([]);
    const [settings, setSettings] = useState(null);
    const [activeRotation, setActiveRotation] = useState(null);
    const [currentStep, setCurrentStep] = useState(null);
    const [isCurrentPassive, setIsCurrentPassive] = useState(false);
    const [nextSteps, setNextSteps] = useState([]);
    const [progress, setProgress] = useState({ current: 0, total: 0, percent: 0 });
    const [phase, setPhase] = useState(null);
    const [gcdProgress, setGcdProgress] = useState(0);
    const [gcdState, setGcdState] = useState('idle');
    const [gcdRemaining, setGcdRemaining] = useState('');
    const [isTracking, setIsTracking] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const [completed, setCompleted] = useState(false);
    const [iconCache, setIconCache] = useState({});

    // Refs
    const engineRef = useRef(null);
    const gcdRef = useRef(null);
    const preInputRef = useRef(null);
    const errorTimeoutRef = useRef(null);
    const passiveTimerRef = useRef(null);
    const gcdTimeoutRef = useRef(null);
    const mouseLeaveTimeoutRef = useRef(null);
    const mouseDepthRef = useRef(0);
    const iconLoadingRef = useRef(new Set());
    const iconCacheRef = useRef({});
    const lastKeyPressRef = useRef(0);

    // Latest-value refs to avoid stale closures
    const abilitiesRef = useRef(abilities);
    const settingsRef = useRef(settings);
    const completedRef = useRef(completed);

    useEffect(() => { abilitiesRef.current = abilities; }, [abilities]);
    useEffect(() => { settingsRef.current = settings; }, [settings]);
    useEffect(() => { completedRef.current = completed; }, [completed]);

    // Stable function refs
    const updateViewRef = useRef(null);
    const checkAutoAdvanceRef = useRef(null);
    const handleKeyPressRef = useRef(null);

    // ---- Engine & GCD init ----
    useEffect(() => {
        const engine = new RotationEngine();
        const gcd = new GCDTimer();
        engineRef.current = engine;
        gcdRef.current = gcd;

        gcd.onTick(({ progress: p, remaining: r }) => {
            setGcdProgress(p);
            setGcdRemaining(r + 's');
        });

        gcd.onComplete(() => {
            setGcdState(s => s === 'running' ? 'complete' : s);
            if (gcdTimeoutRef.current) clearTimeout(gcdTimeoutRef.current);
            gcdTimeoutRef.current = setTimeout(() => {
                setGcdState(s => s === 'complete' ? 'idle' : s);
            }, 300);
            setGcdProgress(0);
            setGcdRemaining('');

            // Pre-input
            if (preInputRef.current) {
                const key = preInputRef.current;
                preInputRef.current = null;
                handleKeyPressRef.current?.(key);
            }
        });

        return () => {
            gcd.removeAllListeners();
            clearTimeout(passiveTimerRef.current);
            clearTimeout(errorTimeoutRef.current);
            clearTimeout(gcdTimeoutRef.current);
            clearTimeout(mouseLeaveTimeoutRef.current);
        };
    }, []);

    // ---- Load initial data ----
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [ab, rots, sets] = await Promise.all([
                    api.loadAbilities(), api.loadRotations(), api.loadSettings(),
                ]);
                if (cancelled) return;
                const safeAb = ab || {};
                const safeRots = rots || [];
                setAbilities(safeAb);
                setRotations(safeRots);
                rotationsRef.current = safeRots;
                setSettings(sets);

                // Restore last rotation
                if (sets?.lastRotation && safeRots.length) {
                    const last = safeRots.find(r => r.id === sets.lastRotation);
                    if (last) selectRotationInternal(last, safeAb, sets);
                }
            } catch (err) {
                console.error('[Overlay] Failed to load:', err);
            }
        })();

        // Initial mouse pass-through
        api?.setIgnoreMouseEvents?.(true);

        return () => { cancelled = true; };
    }, []);

    // ---- IPC listeners ----
    useEffect(() => {
        const cleanups = [
            api.onSettingsChanged(data => setSettings(data)),
            api.onAbilitiesChanged(data => {
                setAbilities(data);
                iconCacheRef.current = {};
                setIconCache({});
            }),
            api.onRotationsChanged(data => {
                setRotations(data);
                rotationsRef.current = data;
            }),
            api.onRotationSelected(({ rotationId }) => {
                // Find rotation from current list and select it
                const rots = rotationsRef.current;
                const rot = rots.find(r => r.id === rotationId);
                if (rot) selectRotationInternal(rot, abilitiesRef.current, settingsRef.current);
            }),
        ];
        return () => cleanups.forEach(fn => fn?.());
    }, []);

    // ---- Key press listener ----
    useEffect(() => {
        return api.onKeyPressed(({ key }) => {
            if (!completedRef.current) handleKeyPressRef.current?.(key);
        });
    }, []);

    // ---- Keybinds sync ----
    useEffect(() => {
        if (isTracking && engineRef.current) {
            registerKeysInternal(engineRef.current, abilities);
        }
    }, [abilities, isTracking]);

    // ---- Icon resolver ----
    const preloadIcons = useCallback((steps) => {
        if (!steps) return;
        const fetchIds = [];
        for (const step of steps) {
            for (const s of (step?.skills || [])) {
                if (s.id && iconCacheRef.current[s.id] === undefined && !iconLoadingRef.current.has(s.id)) {
                    iconLoadingRef.current.add(s.id);
                    iconCacheRef.current[s.id] = null;
                    fetchIds.push(s.id);
                }
            }
        }
        if (fetchIds.length === 0) return;

        setIconCache(c => {
            const n = { ...c };
            fetchIds.forEach(id => n[id] = null);
            return n;
        });

        for (const id of fetchIds) {
            api.getIconPath(id).then(url => {
                iconLoadingRef.current.delete(id);
                iconCacheRef.current[id] = url;
                setIconCache(c => c[id] === url ? c : { ...c, [id]: url });
            }).catch(() => {
                iconLoadingRef.current.delete(id);
            });
        }
    }, []);

    // ---- Mouse pass-through ----
    const handleMouseEnter = useCallback(() => {
        clearTimeout(mouseLeaveTimeoutRef.current);
        mouseDepthRef.current += 1;
        if (mouseDepthRef.current === 1) api?.setIgnoreMouseEvents?.(false);
    }, []);

    const handleMouseLeave = useCallback(() => {
        mouseDepthRef.current = Math.max(0, mouseDepthRef.current - 1);
        if (mouseDepthRef.current === 0) {
            clearTimeout(mouseLeaveTimeoutRef.current);
            mouseLeaveTimeoutRef.current = setTimeout(() => {
                api?.setIgnoreMouseEvents?.(true);
            }, 400);
        }
    }, []);

    // ---- Internal functions (use refs) ----
    function updateViewFromEngine() {
        const engine = engineRef.current;
        if (!engine) return;

        const nextCount = settingsRef.current?.overlay?.nextSlotsCount || 4;
        const step = engine.getCurrentStep();
        const next = engine.getNextSteps(nextCount);

        setCurrentStep(step);
        setNextSteps(next);
        setProgress(engine.getProgress());
        setPhase(engine.getCurrentPhase());

        // Check if current step is passive
        if (step) {
            const abs = abilitiesRef.current;
            const allPassive = (step.skills || []).every(s => abs[s.id]?.isPassive);
            setIsCurrentPassive(allPassive || !!step.passive);
        } else {
            setIsCurrentPassive(false);
        }

        preloadIcons([step, ...next].filter(Boolean));
        checkAutoAdvanceRef.current?.(engine);
    }
    updateViewRef.current = updateViewFromEngine;

    function checkAutoAdvance(engine) {
        clearTimeout(passiveTimerRef.current);
        passiveTimerRef.current = null;

        const step = engine.getCurrentStep();
        if (!step) return;

        const abs = abilitiesRef.current;
        const allPassive = (step.skills || []).every(s => abs[s.id]?.isPassive);

        if (allPassive || step.passive) {
            const gcd = gcdRef.current;
            if (gcd) {
                gcd.reset();
                gcd.start();
                setGcdState('running');
            }
            passiveTimerRef.current = setTimeout(() => {
                engine.advance();
                updateViewRef.current?.();
            }, 1800);
        }
    }
    checkAutoAdvanceRef.current = checkAutoAdvance;

    function selectRotationInternal(rotation, abilitiesMap, settingsObj) {
        const engine = engineRef.current;
        if (!engine) return;

        engine.removeAllListeners();
        engine.load(rotation);

        setActiveRotation(rotation);
        setCompleted(false);
        completedRef.current = false;

        engine.onAdvance(() => updateViewRef.current?.());
        engine.onPhaseComplete(() => { });
        engine.onRotationComplete(() => {
            setCompleted(true);
            completedRef.current = true;
            setIsTracking(false);
            api.unregisterAllKeys();
        });

        updateViewFromEngine();
        registerKeysInternal(engine, abilitiesMap || abilitiesRef.current);
        setIsTracking(true);

        const s = { ...(settingsObj || settingsRef.current || {}), lastRotation: rotation.id };
        api.saveSettings(s);
    }

    function registerKeysInternal(engine, abilitiesMap) {
        const keyMap = {};
        for (const phase of (engine.phases || [])) {
            for (const step of (phase.steps || [])) {
                for (const skill of (step.skills || [])) {
                    const ab = abilitiesMap[skill.id];
                    if (ab?.key?.base) keyMap[skill.id] = ab.key;
                }
            }
        }
        api.registerRotationKeys(keyMap);
    }

    // ---- Key press handler ----
    const handleKeyPressInternal = useCallback((key) => {
        try {
            const now = Date.now();
            if (now - lastKeyPressRef.current < 150) return;
            lastKeyPressRef.current = now;

            const engine = engineRef.current;
            const gcd = gcdRef.current;
            if (!engine || !gcd) return;

            const step = engine.getCurrentStep();
            if (!step) return;

            if (!gcd.isReady()) {
                preInputRef.current = key;
                return;
            }

            const abs = abilitiesRef.current;
            let matched = false;

            for (const skill of (step.skills || [])) {
                const ab = abs[skill.id];
                if (!ab?.key?.base) continue;
                const mods = (ab.key.modifiers || []).map(m => m.toLowerCase());
                const parts = [];
                if (mods.includes('ctrl') || mods.includes('control')) parts.push('ctrl');
                if (mods.includes('shift')) parts.push('shift');
                if (mods.includes('alt')) parts.push('alt');
                if (mods.includes('meta')) parts.push('meta');
                parts.push(ab.key.base.toLowerCase());
                if (parts.join('+') === key) { matched = true; break; }
            }

            if (matched) {
                clearTimeout(passiveTimerRef.current);
                passiveTimerRef.current = null;
                gcd.reset();
                gcd.start();
                setGcdState('running');
                engine.advance();
                updateViewRef.current?.();
            } else {
                const s = settingsRef.current;
                if (s?.overlay?.flashOnError) setGcdState('error-key');

                const correctSkill = (step.skills || [])[0];
                const ab = abs[correctSkill?.id];
                const correctKey = ab?.key?.base ? formatKeyDisplay(ab.key) : '?';
                setErrorMsg(`✗ ${key.toUpperCase()} — Aperte ${correctKey}`);

                clearTimeout(errorTimeoutRef.current);
                errorTimeoutRef.current = setTimeout(() => {
                    setErrorMsg(null);
                    if (s?.overlay?.flashOnError) {
                        setGcdState(gcdRef.current?.isReady() ? 'idle' : 'running');
                    }
                }, 1000);
            }
        } catch (err) {
            console.error('[Overlay] Key handler error:', err);
        }
    }, []);

    useEffect(() => {
        handleKeyPressRef.current = handleKeyPressInternal;
    }, [handleKeyPressInternal]);

    // ---- Public actions ----
    const selectRotation = useCallback((rotation) => {
        selectRotationInternal(rotation, abilitiesRef.current, settingsRef.current);
    }, []);

    const resetAll = useCallback(() => {
        const engine = engineRef.current;
        const gcd = gcdRef.current;
        if (!engine || !gcd) return;

        engine.resetAll();
        gcd.reset();

        clearTimeout(passiveTimerRef.current);
        clearTimeout(errorTimeoutRef.current);
        clearTimeout(gcdTimeoutRef.current);
        passiveTimerRef.current = null;
        errorTimeoutRef.current = null;
        gcdTimeoutRef.current = null;
        preInputRef.current = null;

        setCompleted(false);
        completedRef.current = false;
        setGcdState('idle');
        setGcdProgress(0);
        setErrorMsg(null);
        updateViewFromEngine();
        registerKeysInternal(engine, abilitiesRef.current);
        setIsTracking(true);
    }, []);

    const changePhase = useCallback((phaseIndex) => {
        const engine = engineRef.current;
        const gcd = gcdRef.current;
        if (!engine || !gcd) return;

        engine.setPhaseByIndex(phaseIndex);
        gcd.reset();
        clearTimeout(passiveTimerRef.current);
        passiveTimerRef.current = null;
        setGcdState('idle');
        setGcdProgress(0);
        updateViewRef.current?.();
    }, []);

    const getAbility = useCallback((skillRef) => {
        if (!skillRef) return null;
        return abilities[skillRef.id] || { id: skillRef.id, name: skillRef.name || skillRef.id, style: 'util' };
    }, [abilities]);

    return {
        // State
        settings, activeRotation,
        currentStep, nextSteps, phase,
        gcdProgress, gcdState, gcdRemaining, isCurrentPassive,
        isTracking, errorMsg, completed, iconCache,
        engineRef,
        // Actions
        resetAll, changePhase, getAbility,
        handleMouseEnter, handleMouseLeave,
    };
}

// ========== OVERLAY COMPONENT ==========
export default function Overlay() {
    const {
        settings, activeRotation,
        currentStep, nextSteps, phase,
        gcdProgress, gcdState, gcdRemaining, isCurrentPassive,
        isTracking, errorMsg, completed, iconCache,
        engineRef,
        resetAll, changePhase, getAbility,
        handleMouseEnter, handleMouseLeave,
    } = useOverlayEngine();

    return (
        <div className="overlay-container">
            {/* TITLEBAR — entire bar is draggable */}
            <div className="overlay-titlebar" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
                <div className="titlebar-left">
                    <span className="titlebar-icon">⚔</span>
                    <span className="titlebar-brand">RS3 ROTATION</span>
                </div>

                <div className="titlebar-center">
                    {activeRotation ? (
                        <span className="titlebar-rotation-name">
                            {activeRotation.name}
                            {activeRotation.style && (
                                <span className="titlebar-style-badge" style={{ color: getStyleColor(activeRotation.style) }}>
                                    {' — '}{activeRotation.style.charAt(0).toUpperCase() + activeRotation.style.slice(1)}
                                </span>
                            )}
                        </span>
                    ) : (
                        <span className="titlebar-placeholder">Abra as configurações para selecionar</span>
                    )}
                </div>

                <div className="titlebar-controls">
                    <button className="tb-btn" onClick={() => api.openSettings()} title="Configurações">⚙</button>
                    <button className="tb-btn" onClick={resetAll} title="Reset rotação">↺</button>
                    <button className="tb-btn" onClick={() => api.minimizeOverlay()} title="Minimizar">─</button>
                    <button className="tb-btn tb-btn-close" onClick={() => api.closeOverlay()} title="Fechar">✕</button>
                </div>
            </div>

            {/* CONTENT */}
            <div className="overlay-content">
                {!activeRotation ? (
                    <div className="overlay-empty" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
                        <div className="empty-icon">⚔️</div>
                        <div className="empty-text">USE UMA ROTAÇÃO NAS CONFIGURAÇÕES</div>
                        <button className="empty-btn" onClick={() => api.openSettings()}>
                            ⚙ Abrir Configurações
                        </button>
                    </div>
                ) : completed ? (
                    <div className="overlay-completed" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
                        <div className="completed-icon">✅</div>
                        <div className="completed-text">Completo!</div>
                        <div className="completed-sub">Rotação finalizada</div>
                        <button className="completed-btn" onClick={resetAll}>↺ Reiniciar</button>
                    </div>
                ) : (
                    <div className="overlay-active" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
                        <div className="skills-track">
                            {/* Phase Badge */}
                            {phase && engineRef.current?.phases.length > 1 && (
                                <PhaseBadge
                                    phase={phase}
                                    phaseIndex={engineRef.current.currentPhaseIndex}
                                    totalPhases={engineRef.current.phases.length}
                                    onChange={changePhase}
                                />
                            )}

                            {/* Current slot */}
                            {currentStep && (
                                <AbilitySlot
                                    step={currentStep} variant="current"
                                    getAbility={getAbility} getStyleColor={getStyleColor}
                                    iconCache={iconCache}
                                    showName={settings?.overlay?.showSkillNames !== false}
                                    showKeybind
                                />
                            )}

                            {/* Next slots */}
                            {nextSteps.map((step, i) => (
                                <React.Fragment key={i}>
                                    <span className="slot-arrow">›</span>
                                    <AbilitySlot
                                        step={step} variant={`next${i + 1}`}
                                        getAbility={getAbility} getStyleColor={getStyleColor}
                                        iconCache={iconCache} showName={false} showKeybind
                                    />
                                </React.Fragment>
                            ))}

                            {/* Note */}
                            {currentStep?.note && (
                                <span className="step-note" title={currentStep.note}>📝</span>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* GCD BAR */}
            {activeRotation && !completed && (
                <GCDBar progress={gcdProgress} state={gcdState} remaining={gcdRemaining} isPassive={isCurrentPassive} />
            )}

            {/* ERROR MSG */}
            {errorMsg && <div className="error-message">{errorMsg}</div>}

            {/* TRACKING DOT */}
            <div className={`tracking-indicator ${isTracking ? 'active' : ''}`} />
        </div>
    );
}
