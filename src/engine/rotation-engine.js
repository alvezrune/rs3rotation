/**
 * RotationEngine — Manages rotation logic with phase support
 */
export default class RotationEngine {
    constructor() {
        this.rotationData = null;
        this.phases = [];
        this.currentPhaseIndex = 0;
        this.currentStepIndex = 0;
        this._callbacks = {
            advance: [],
            phaseComplete: [],
            rotationComplete: [],
            error: [],
        };
    }

    /**
     * Loads rotation data
     * @param {Object} data - { name, style, phases: [{ id, name, steps: [{skills, note, passive}] }] }
     */
    load(data) {
        this.rotationData = data;
        this.phases = data?.phases || [];

        // Compat: no phases, use steps as single phase
        if (this.phases.length === 0 && data?.steps) {
            this.phases = [{ id: 'default', name: 'Rotação', steps: data.steps }];
        }

        // Compat: legacy rotation array
        if (Array.isArray(data?.rotation)) {
            this.phases = [{
                id: 'default',
                name: 'Rotação',
                steps: data.rotation.map(skill => ({
                    skills: [skill], note: '', passive: false,
                })),
            }];
        }

        this.currentPhaseIndex = 0;
        this.currentStepIndex = 0;
    }

    /** Set active phase by ID */
    setPhase(phaseId) {
        const idx = this.phases.findIndex(p => p.id === phaseId);
        if (idx !== -1) {
            this.currentPhaseIndex = idx;
            this.currentStepIndex = 0;
        }
    }

    /** Set active phase by index */
    setPhaseByIndex(index) {
        if (index >= 0 && index < this.phases.length) {
            this.currentPhaseIndex = index;
            this.currentStepIndex = 0;
        }
    }

    /** Get current phase object */
    getCurrentPhase() {
        return this.phases[this.currentPhaseIndex] || null;
    }

    /** Get all steps in current phase */
    getPhaseSteps() {
        return this.getCurrentPhase()?.steps || [];
    }

    /** Get current step */
    getCurrentStep() {
        return this.getPhaseSteps()[this.currentStepIndex] || null;
    }

    /** Get next N steps */
    getNextSteps(n = 3) {
        const steps = this.getPhaseSteps();
        const result = [];
        for (let i = 1; i <= n; i++) {
            const idx = this.currentStepIndex + i;
            if (idx < steps.length) result.push(steps[idx]);
        }
        return result;
    }

    /** Get previous step */
    getPreviousStep() {
        const steps = this.getPhaseSteps();
        return this.currentStepIndex > 0 ? steps[this.currentStepIndex - 1] : null;
    }

    /** Advance to next step */
    advance() {
        const steps = this.getPhaseSteps();
        if (this.currentStepIndex < steps.length - 1) {
            this.currentStepIndex++;
            this._emit('advance', this.getCurrentStep());
            return true;
        }

        // Phase complete
        this._emit('phaseComplete', this.getCurrentPhase());

        // Try next phase
        if (this.currentPhaseIndex < this.phases.length - 1) {
            this.currentPhaseIndex++;
            this.currentStepIndex = 0;
            this._emit('advance', this.getCurrentStep());
            return true;
        }

        // Rotation complete
        this._emit('rotationComplete');
        return false;
    }

    /** Reset current phase to step 0 */
    reset() {
        this.currentStepIndex = 0;
    }

    /** Reset to first phase, step 0 */
    resetAll() {
        this.currentPhaseIndex = 0;
        this.currentStepIndex = 0;
    }

    /** Check if current phase is complete */
    isPhaseComplete() {
        return this.currentStepIndex >= this.getPhaseSteps().length - 1;
    }

    /** Check if entire rotation is complete */
    isRotationComplete() {
        return this.isPhaseComplete() && this.currentPhaseIndex >= this.phases.length - 1;
    }

    /** Get progress info */
    getProgress() {
        const steps = this.getPhaseSteps();
        return {
            current: this.currentStepIndex,
            total: steps.length,
            phaseIndex: this.currentPhaseIndex,
            totalPhases: this.phases.length,
            percent: steps.length > 0 ? (this.currentStepIndex / steps.length) * 100 : 0,
        };
    }

    // --- Events ---
    onAdvance(fn) { this._callbacks.advance.push(fn); }
    onPhaseComplete(fn) { this._callbacks.phaseComplete.push(fn); }
    onRotationComplete(fn) { this._callbacks.rotationComplete.push(fn); }
    onError(fn) { this._callbacks.error.push(fn); }
    emitError(data) { this._emit('error', data); }

    removeAllListeners() {
        this._callbacks = { advance: [], phaseComplete: [], rotationComplete: [], error: [] };
    }

    _emit(event, data) {
        (this._callbacks[event] || []).forEach(fn => fn(data));
    }
}
