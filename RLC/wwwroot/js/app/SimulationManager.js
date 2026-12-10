import { RLCPhysics } from '../physics/RLCPhysics.js';

const SCOPE_STEP = 1 / 30;

function cableToSuffix(cables, suffix, exact) {
    return cables.some(c => {
        const a = c.term1?.name;
        const b = c.term2?.name;
        if (!a || !b) return false;
        return (a.endsWith(suffix) && b === exact) || (b.endsWith(suffix) && a === exact);
    });
}

const CH2_SOURCE = { C_CH2: 'C', L_CH2: 'L', R_CH2: 'R' };

export class SimulationManager {
    constructor(generator, rlcBoard, oscilloscope, cableManager) {
        this.generator = generator;
        this.rlcBoard = rlcBoard;
        this.oscilloscope = oscilloscope;
        this.cableManager = cableManager;
        this.animationTime = 0;
        this.lastTime = performance.now();
        this.probeOverride = null;
        this.reading = null;
        this._scopeAcc = 0;
        this._scopeKey = '';
        this._scopeReady = false;
        this._scopeStale = false;
        this._scopePowerWas = false;
        this._scopeWasLive = false;
    }

    getCH1Source() {
        return this.cableManager.cables.some(c =>
            c.term1?.name === 'CH1_INPUT' || c.term2?.name === 'CH1_INPUT'
        );
    }

    getCH2Source() {
        const cable = this.cableManager.cables.find(c =>
            c.term1?.name === 'CH2_INPUT' || c.term2?.name === 'CH2_INPUT'
        );
        if (!cable?.term1?.name || !cable?.term2?.name) return 'None';

        const otherTerm = cable.term1.name === 'CH2_INPUT' ? cable.term2.name : cable.term1.name;
        return CH2_SOURCE[otherTerm] || 'None';
    }

    update() {
        const now = performance.now();
        const dt = (now - this.lastTime) / 1000;
        this.lastTime = now;

        const isGenOn = this.generator.buttons?.isPowerOn;
        const hasCH1 = this.getCH1Source();
        const ch2Detected = this.getCH2Source();
        const ch2Source = this.probeOverride || ch2Detected;

        const f = this.generator.state.frequencyHz;
        const Em = isGenOn ? this.generator.state.amplitudeV : 0;
        const { R, L, C } = this.rlcBoard.state;

        const res = RLCPhysics.calculate(f, R, L, C, Em);

        let displayAmp = 0;
        let displayPhase = 0;
        let ch2Label = 'None';

        if (ch2Source === 'C') { displayAmp = res.UCm; displayPhase = res.psi; ch2Label = 'C'; }
        else if (ch2Source === 'L') { displayAmp = res.ULm; displayPhase = res.psiL; ch2Label = 'L'; }
        else if (ch2Source === 'R') { displayAmp = res.URm; displayPhase = res.psiR; ch2Label = 'R'; }
        else if (ch2Source === 'LC') { displayAmp = res.ULCm; displayPhase = res.psiLC; ch2Label = 'LC'; }
        else { ch2Label = ch2Source; }

        const cables = this.cableManager.cables;
        const speakerSignal = cableToSuffix(cables, '_Spk_Plus', 'Red_Clemma');
        const speakerGround = cableToSuffix(cables, '_Spk_Minus', 'Black_Clemma');
        const rlcToSpeaker = speakerSignal && speakerGround;

        const isCircuitValid = this.cableManager.isCircuitValid();

        if (this.generator.audio && isGenOn && isCircuitValid && rlcToSpeaker && Em > 0.1) {
            const maxCurrent = Em / 10;
            const currentRatio = res.Im / maxCurrent;
            const volumeLevel = Math.min(0.15, currentRatio * 0.15);
            this.generator.audio.setVolume(volumeLevel);
        } else if (this.generator.audio) {
            this.generator.audio.setVolume(0);
        }

        if (this.oscilloscope?.isRunning) {
            this.animationTime += dt * 3.0;
        }

        this.#drawScope(dt, {
            Em, displayAmp, displayPhase, f, ch2Label, hasCH1,
        });

        this.reading = {
            isGenOn: !!isGenOn,
            hasCH1,
            ch2: ch2Label,
            ch2Detected,
            probeOverride: this.probeOverride,
            f, Em, R, L, C,
            UCm: res.UCm,
            ULm: res.ULm,
            URm: res.URm,
            ULCm: res.ULCm,
            Im: res.Im,
            Z: res.Z,
            XL: res.XL,
            XC: res.XC,
            psi: res.psi,
            psiLC: res.psiLC,
            Q: res.Q,
            isCircuitValid,
            speakerSignal,
            speakerGround,
            rlcToSpeaker,
            waveform: this.generator.buttons?.activeWaveform ?? null,
        };
    }

    // Живая дорожка — 30 Гц и только в кадре. Застывший экран рисуется один раз.
    #drawScope(dt, sample) {
        const scope = this.oscilloscope;
        const display = scope?.display;
        if (!display) return;

        const powered = !!scope.isPowered;
        if (powered && !this._scopePowerWas) this._scopeStale = true;
        this._scopePowerWas = powered;
        if (!powered) return;

        const { Em, displayAmp, displayPhase, f, ch2Label, hasCH1 } = sample;
        const inView = display.isInView(scope.camera);
        const voltsPerDiv = scope.getVoltsPerDiv();
        const periodsToShow = scope.getPeriodsToShow();
        const waveType = this.generator.buttons?.activeWaveform ?? 'Sine_Wave';
        const show1 = !!(hasCH1 && scope.showCH1);
        const show2 = ch2Label !== 'None' && !!scope.showCH2;
        const traceOn = !!(scope.isRunning && (show1 || show2));
        const key = [
            Em, displayAmp, displayPhase, f, ch2Label,
            show1, show2, scope.showMeasurements, scope.autoScale,
            voltsPerDiv, periodsToShow, waveType, scope.isRunning,
        ].join('|');
        const paramsChanged = key !== this._scopeKey;
        this._scopeKey = key;

        if (traceOn) this._scopeAcc += dt;
        const tick = traceOn && this._scopeAcc >= SCOPE_STEP;
        if (tick) this._scopeAcc %= SCOPE_STEP;

        if (!inView) {
            if (paramsChanged || traceOn) this._scopeStale = true;
            return;
        }

        const started = traceOn && !this._scopeWasLive;
        this._scopeWasLive = traceOn;
        const refresh = !traceOn && (paramsChanged || this._scopeStale || !this._scopeReady);
        const liveFrame = traceOn && (tick || started || this._scopeStale || !this._scopeReady);
        if (!refresh && !liveFrame) return;

        this._scopeStale = false;
        this._scopeReady = true;
        display.isRunning = scope.isRunning;
        display.draw(
            Em, displayAmp, displayPhase, f,
            ch2Label,
            hasCH1,
            scope.showCH1,
            scope.showCH2,
            scope.showMeasurements,
            this.animationTime,
            scope.autoScale,
            voltsPerDiv,
            periodsToShow,
            waveType
        );
    }
}