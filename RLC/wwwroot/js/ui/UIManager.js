import { formatOhm } from './format.js';
import { speakerLinks } from './analysis.js?v=2';
import { ensureKatexCss, renderMath } from './katexView.js';
import { panelTemplate } from './panelTemplate.js?v=10';
import { setProbe } from './experiments.js?v=2';

const CONTROL_MODE_KEY = 'rlc-control-mode';
const TABS = new Set(['guide', 'exp1', 'exp2', 'exp3', 'settings']);

export class UIManager {
    constructor({ generator, rlcBoard, oscilloscope, cableManager, simManager, keyboard = null }) {
        this.generator = generator;
        this.rlc = rlcBoard;
        this.scope = oscilloscope;
        this.cableManager = cableManager;
        this.sim = simManager;
        this.keyboard = keyboard;
        this.controlMode = 'fly';
        this.busy = false;
        this._timer = 0;
        this._savedTab = 'guide';
        this.root = null;
        this.nodes = {};
    }

    mount(parent = document.body) {
        this.unmount();
        this.injectCss();

        this.root = document.createElement('aside');
        this.root.id = 'ui-panel';
        this.root.innerHTML = panelTemplate();
        parent.appendChild(this.root);

        this._helpBtn = document.createElement('button');
        this._helpBtn.id = 'help-toggle-btn';
        this._helpBtn.textContent = '?';
        this._helpBtn.title = 'Справка / Инструкция (?)';
        this._helpBtn.addEventListener('click', () => this.togglePanel());
        parent.appendChild(this._helpBtn);

        this._rBadge = document.createElement('div');
        this._rBadge.id = 'lab-r-badge';
        this._rBadge.innerHTML = '<span>R</span><b>—</b>';
        parent.appendChild(this._rBadge);
        this._rValue = this._rBadge.querySelector('b');

        this.cacheNodes();
        this.bind();
        this.#readSavedTab();
        this.setControlMode(this.#readControlMode(), false);
        this.switchTab(this._savedTab);
        this.refresh();
        renderMath(this.root);
        this._timer = window.setInterval(() => this.refresh(), 100);
    }

    togglePanel() {
        const isVisible = this.root.classList.toggle('visible');
        if (this._helpBtn) {
            this._helpBtn.textContent = isVisible ? '×' : '?';
            this._helpBtn.classList.toggle('is-open', isVisible);
            this._helpBtn.title = isVisible ? 'Закрыть панель' : 'Справка / Инструкция (?)';
        }
        if (isVisible) this.switchTab(this._savedTab || 'guide');
    }

    unmount() {
        window.clearInterval(this._timer);
        document.getElementById('ui-panel')?.remove();
        document.getElementById('help-toggle-btn')?.remove();
        document.getElementById('lab-r-badge')?.remove();
        this._helpBtn = null;
        this._rBadge = null;
        this._rValue = null;
    }

    injectCss() {
        ensureKatexCss();
        if (document.querySelector('link[data-rlc-ui]')) return;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'css/ui-panel.css?v=5';
        link.dataset.rlcUi = '1';
        document.head.appendChild(link);
    }

    cacheNodes() {
        const q = (id) => this.root.querySelector(id);
        this.nodes = {
            status: q('#lab-status'),
            wave: q('#lab-wave'),
            chipGen: q('#lab-chip-gen'),
            chipCircuit: q('#lab-chip-circuit'),
            chipSpk: q('#lab-chip-spk'),
            chipCh1: q('#lab-chip-ch1'),
            chipCh2: q('#lab-chip-ch2'),
        };
    }

    bind() {
        this.root.addEventListener('click', (event) => {
            const tab = event.target.closest('[data-tab]');
            if (tab && this.root.contains(tab)) {
                this.switchTab(tab.dataset.tab);
                return;
            }
            const btn = event.target.closest('[data-act]');
            if (!btn || this.busy) return;
            this.onAction(btn.dataset.act);
        });
        this.root.addEventListener('wheel', (event) => event.stopPropagation(), { capture: true });
        this.root.addEventListener('change', (event) => {
            if (event.target.name === 'control-mode') this.setControlMode(event.target.value);
        });
    }

    onAction(act) {
        if (act === 'probe-lc') setProbe(this, 'LC');
        else if (act === 'probe-c') setProbe(this, 'C');
    }

    setControlMode(mode, save = true) {
        const next = mode === 'mouse' ? 'mouse' : 'fly';
        this.controlMode = next;
        this.keyboard?.setEnabled(next === 'fly');
        this.root?.querySelectorAll('input[name="control-mode"]').forEach((el) => {
            el.checked = el.value === next;
        });
        if (!save) return;
        try { localStorage.setItem(CONTROL_MODE_KEY, next); } catch { /* настройка необязательна */ }
    }

    #readControlMode() {
        try {
            const saved = localStorage.getItem(CONTROL_MODE_KEY);
            if (saved === 'mouse' || saved === 'fly') return saved;
        } catch { /* хранилище недоступно */ }
        return 'fly';
    }

    #readSavedTab() {
        try {
            const tab = localStorage.getItem('rlc-lab25-tab');
            if (TABS.has(tab)) this._savedTab = tab;
        } catch { /* вкладка необязательна */ }
    }

    switchTab(id) {
        const next = TABS.has(id) ? id : 'guide';
        this._savedTab = next;
        if (!this.busy) this.setStatus('');
        this.root.querySelectorAll('[data-tab]').forEach((btn) => {
            btn.setAttribute('aria-selected', String(btn.dataset.tab === next));
        });
        this.root.querySelectorAll('[data-panel]').forEach((panel) => {
            panel.hidden = panel.dataset.panel !== next;
        });
        try { localStorage.setItem('rlc-lab25-tab', next); } catch { /* вкладка необязательна */ }
    }

    setStatus(text) {
        if (this.nodes.status) this.nodes.status.textContent = text || '';
    }

    async withBusy(fn) {
        if (this.busy) return;
        this.busy = true;
        this.root.classList.add('is-busy');
        try {
            await fn();
        } catch (err) {
            console.error(err);
            this.setStatus(err?.message || 'Ошибка операции');
        } finally {
            this.busy = false;
            this.root.classList.remove('is-busy');
        }
    }

    refresh() {
        const on = !!this.generator.buttons?.isPowerOn;
        if (this._rValue) this._rValue.textContent = formatOhm(this.rlc.state.R);

        const valid = !!this.cableManager.isCircuitValid?.();
        const sp = speakerLinks(this.cableManager.cables);
        const ch1 = typeof this.sim.getCH1Source === 'function' ? this.sim.getCH1Source() : false;
        const detected = typeof this.sim.getCH2Source === 'function' ? this.sim.getCH2Source() : 'None';
        const ch2 = this.sim.probeOverride || detected;
        const spText = sp.ok
            ? 'Динамик подключён'
            : sp.signal ? 'Динамик: нет земли'
                : sp.ground ? 'Динамик: нет сигнала'
                    : 'Динамик не подключён';

        this.chip(this.nodes.chipGen, on ? 'Генератор включён' : 'Генератор выкл', on);
        this.chip(this.nodes.chipCircuit, valid ? 'Цепь собрана' : 'Цепь не собрана', valid);
        this.chip(this.nodes.chipSpk, spText, sp.ok);
        this.chip(this.nodes.chipCh1, ch1 ? 'CH1: ЭДС' : 'CH1: нет', !!ch1);
        const logical = !!this.sim.probeOverride;
        this.chip(this.nodes.chipCh2, `CH2: ${ch2}${logical ? ' (логич.)' : ''}`, ch2 !== 'None');

        const wave = this.generator.buttons?.activeWaveform;
        const odd = typeof wave === 'string' && /square|triangle|saw|rect|pulse|меандр/i.test(wave);
        this.nodes.wave.hidden = !odd;
        if (odd) this.nodes.wave.textContent = 'Сейчас на генераторе не синус. Для этой работы оставь синус и нажми SELECT.';
    }

    chip(el, text, ok) {
        el.textContent = text;
        el.classList.toggle('is-ok', !!ok);
        el.classList.toggle('is-bad', !ok);
    }
}
