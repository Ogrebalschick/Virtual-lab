/**
 * CircuitPresetUI
 * Два нижних оверлея:
 *   • Нижний (bottom: 20px)  — пресеты внутренних соединений платы RLC.
 *   • Верхний (bottom: 70px) — переключение CH2 щупа + индикатор динамика.
 *
 * Студент сам подключает провода к генератору, динамику и осциллографу.
 * setCH2Probe() только ПЕРЕМЕЩАЕТ существующий CH2-провод, не создаёт новый.
 *
 * Используется в App.js:
 *   const presetUI = new CircuitPresetUI(cableManager, simManager);
 *   presetUI.mount(document.body);
 */
export class CircuitPresetUI {
    /**
     * @param {object} cableManager
     * @param {object|null} simManager  — опционально; нужен для индикатора динамика
     */
    constructor(cableManager, simManager = null) {
        this.cm  = cableManager;
        this.sim = simManager;
        this._activePreset  = null;
        this._activeCh2     = null;
        this._panel         = null;
        this._ch2Panel      = null;
        this._ch2Label      = null;
        this._ch2Btns       = {};
        this._spkBadge      = null;
        this._spkTimer      = 0;
        this._presetBtns    = {};
    }

    mount(parent = document.body) {
        this._mountPresetRow(parent);
        this._mountCh2Row(parent);
        // Обновляем индикатор динамика каждые 300 мс
        this._spkTimer = window.setInterval(() => this._refreshSpk(), 300);
    }

    unmount() {
        window.clearInterval(this._spkTimer);
        this._panel?.remove();
        this._ch2Panel?.remove();
    }

    // ─── Нижний ряд: пресеты схемы ───────────────────────────────────────────

    _mountPresetRow(parent) {
        const panel = document.createElement('div');
        panel.id = 'circuit-preset-panel';
        panel.style.cssText = this._rowStyle('20px');

        const label = this._makeSpan('Схема:', '#93a0b4');
        panel.appendChild(label);

        const PRESETS = ['CLR', 'CL', 'CR', 'LR'];
        PRESETS.forEach(mode => {
            const btn = this._makeButton(mode, '#e7eef8', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.18)');
            btn.addEventListener('click', async () => {
                this._setActivePreset(mode);
                await this.cm.setupCircuitPreset(mode);
            });
            this._presetBtns[mode] = btn;
            panel.appendChild(btn);
        });

        panel.appendChild(this._makeSep());

        const clearBtn = this._makeButton('Очистить', '#ff8d8d', 'rgba(255,141,141,0.08)', 'rgba(255,141,141,0.2)');
        clearBtn.addEventListener('click', () => {
            this._setActivePreset(null);
            this._setActiveCh2(null);
            this.cm.clearAll();
        });
        panel.appendChild(clearBtn);

        this._panel = panel;
        parent.appendChild(panel);
    }

    // ─── Верхний ряд: переключение CH2 + индикатор динамика ──────────────────

    _mountCh2Row(parent) {
        const panel = document.createElement('div');
        panel.id = 'circuit-ch2-panel';
        panel.style.cssText = this._rowStyle('70px');

        // Метка CH2 — она же показывает предупреждение если провод не натянут
        this._ch2Label = this._makeSpan('CH2:', '#93a0b4');
        panel.appendChild(this._ch2Label);

        const CH2_TARGETS = {
            C:  'C_Red_Clemma',
            L:  'L_Red_Clemma',
            R:  'R_Red_Clemma',
            LC: 'Output_Red_Clemma',
        };

        Object.entries(CH2_TARGETS).forEach(([label, termName]) => {
            const btn = this._makeButton(label, '#5ce1ff', 'rgba(92,225,255,0.07)', 'rgba(92,225,255,0.18)');
            btn.dataset.ch2 = label;
            btn.addEventListener('click', async () => {
                const result = await this.cm.setCH2Probe(termName);
                if (!result.ok) {
                    this._showCh2Warning();
                    return;
                }
                this._setActiveCh2(label);
            });
            this._ch2Btns[label] = btn;
            panel.appendChild(btn);
        });

        panel.appendChild(this._makeSep());

        // Индикатор динамика
        this._spkBadge = document.createElement('span');
        this._spkBadge.id = 'spk-badge';
        this._spkBadge.title = 'Динамик: подключи Output_Red → Red_Clemma и Output_Black → Black_Clemma';
        this._spkBadge.style.cssText = `
            font-size: 14px;
            line-height: 1;
            cursor: default;
            user-select: none;
            transition: opacity 0.2s;
        `;
        this._spkBadge.textContent = '🔇';
        panel.appendChild(this._spkBadge);

        this._ch2Panel = panel;
        parent.appendChild(panel);
    }

    // ─── Обновление индикатора динамика ──────────────────────────────────────

    _refreshSpk() {
        if (!this._spkBadge) return;
        const r = this.sim?.reading;
        if (!r) return;
        const ok = r.speakerSignal && r.speakerGround;
        this._spkBadge.textContent = ok ? '🔊' : '🔇';
        this._spkBadge.style.opacity = ok ? '1' : '0.55';
        this._spkBadge.title = ok
            ? 'Динамик подключён — звук работает'
            : 'Динамик не подключён: натяни Output_Red → Red_Clemma и Output_Black → Black_Clemma';
    }

    // ─── Вспомогательные методы ───────────────────────────────────────────────

    // Подсветить активный пресет (вызывается и снаружи — из ComponentRail)
    _setActivePreset(mode) {
        this._activePreset = mode;
        Object.entries(this._presetBtns).forEach(([key, btn]) => {
            const active = key === mode;
            btn.style.background  = active ? 'rgba(255,193,77,0.22)' : 'rgba(255,255,255,0.08)';
            btn.style.borderColor = active ? 'rgba(255,193,77,0.6)'  : 'rgba(255,255,255,0.18)';
            btn.style.color       = active ? '#ffc14d'               : '#e7eef8';
        });
    }

    _setActiveCh2(label) {
        this._activeCh2 = label;
        Object.entries(this._ch2Btns).forEach(([key, btn]) => {
            const active = key === label;
            btn.style.background  = active ? 'rgba(92,225,255,0.22)' : 'rgba(92,225,255,0.07)';
            btn.style.borderColor = active ? 'rgba(92,225,255,0.6)'  : 'rgba(92,225,255,0.2)';
        });
        // Обновляем метку
        if (this._ch2Label) {
            this._ch2Label.textContent = label ? `CH2 → ${label}:` : 'CH2:';
        }
    }

    _showCh2Warning() {
        if (!this._ch2Label) return;
        const prev = this._ch2Label.textContent;
        this._ch2Label.textContent = '⚠ Подключи CH2 вручную!';
        this._ch2Label.style.color = '#ff8d8d';
        clearTimeout(this._warnTimer);
        this._warnTimer = setTimeout(() => {
            this._ch2Label.textContent = prev;
            this._ch2Label.style.color = '#93a0b4';
        }, 2500);
    }

    _rowStyle(bottom) {
        return `
            position: fixed;
            bottom: ${bottom};
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 6px;
            z-index: 50;
            background: rgba(12, 16, 26, 0.88);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 12px;
            padding: 8px 14px;
            backdrop-filter: blur(14px);
            font-family: "Segoe UI", system-ui, sans-serif;
            color: #e7eef8;
            font-size: 13px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
            user-select: none;
            white-space: nowrap;
        `;
    }

    _makeSpan(text, color) {
        const el = document.createElement('span');
        el.textContent = text;
        el.style.cssText = `color: ${color}; margin-right: 2px;`;
        return el;
    }

    _makeSep() {
        const sep = document.createElement('span');
        sep.style.cssText = 'width:1px; height:18px; background:rgba(255,255,255,0.12); margin:0 4px; flex-shrink:0;';
        return sep;
    }

    _makeButton(text, color, bg, bgHover) {
        const btn = document.createElement('button');
        btn.textContent = text;
        btn.style.cssText = `
            padding: 4px 11px;
            border-radius: 7px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            background: ${bg};
            color: ${color};
            cursor: pointer;
            font-size: 13px;
            font-family: inherit;
            white-space: nowrap;
        `;
        btn.addEventListener('mouseenter', () => { btn.style.background = bgHover; });
        btn.addEventListener('mouseleave', () => {
            const isActivePreset = text === this._activePreset;
            const isActiveCh2   = btn.dataset.ch2 && btn.dataset.ch2 === this._activeCh2;
            if (!isActivePreset && !isActiveCh2) btn.style.background = bg;
        });
        return btn;
    }
}
