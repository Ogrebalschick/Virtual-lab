/**
 * CircuitPresetUI
 * Три нижних оверлея:
 *   • Нижний   (bottom: 20px)  — пресеты внутренних соединений платы RLC.
 *   • Средний  (bottom: 70px)  — переключение CH2 щупа + индикатор динамика.
 *   • Верхний  (bottom: 120px) — ComponentRail: DnD-дорожка порядка C/L/R.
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
        // Верхняя дорожка компонентов (DnD порядок C/L/R)
        this._railUI = new ComponentRail(this.cm, this);
        this._railUI.mount(parent);
        // Обновляем индикатор динамика каждые 300 мс
        this._spkTimer = window.setInterval(() => this._refreshSpk(), 300);
    }

    unmount() {
        window.clearInterval(this._spkTimer);
        this._panel?.remove();
        this._ch2Panel?.remove();
        this._railUI?.unmount();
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

// ─────────────────────────────────────────────────────────────────────────────
/**
 * ComponentRail
 * Горизонтальная дорожка с перетаскиваемыми чипами C / L / R.
 *
 * Позволяет студенту:
 *   • Менять порядок компонентов перетаскиванием (C→L→R, L→C→R и т.д.)
 *   • Двойным кликом отключать компонент из цепи (режимы CL, CR, LR)
 *
 * При каждом изменении порядка/состава автоматически вызывает
 * `cableManager.setupCircuitPresetOrdered(active)` и снимает подсветку
 * с кнопок-пресетов (т.к. теперь активен кастомный порядок).
 */
export class ComponentRail {
    /**
     * @param {object} cableManager
     * @param {CircuitPresetUI|null} presetUI  — для синхронизации подсветки кнопок
     */
    constructor(cableManager, presetUI = null) {
        this.cm        = cableManager;
        this.presetUI  = presetUI;
        this.order     = ['C', 'L', 'R'];               // текущий порядок
        this.active    = new Set(['C', 'L', 'R']);       // включённые компоненты
        this._rail     = null;
        this._dragSrc  = null;                           // перетаскиваемый компонент
    }

    mount(parent = document.body) {
        const rail = document.createElement('div');
        rail.id = 'component-rail';
        rail.style.cssText = `
            position: fixed;
            bottom: 120px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 4px;
            z-index: 50;
            background: rgba(12, 16, 26, 0.88);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 12px;
            padding: 7px 14px;
            backdrop-filter: blur(14px);
            font-family: "Segoe UI", system-ui, sans-serif;
            font-size: 12px;
            color: #93a0b4;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
            user-select: none;
            white-space: nowrap;
        `;
        this._rail = rail;
        this._render();
        parent.appendChild(rail);
    }

    unmount() {
        this._rail?.remove();
        this._rail = null;
    }

    // ─── Перерисовка дорожки ─────────────────────────────────────────────────

    _render() {
        const rail = this._rail;
        rail.innerHTML = '';

        const label = document.createElement('span');
        label.textContent = 'Порядок:';
        label.style.cssText = 'margin-right: 6px; color: #93a0b4;';
        rail.appendChild(label);

        const chain = document.createElement('div');
        chain.style.cssText = 'display: flex; align-items: center; gap: 2px;';

        this.order.forEach((comp, idx) => {
            // Стрелка-разделитель
            if (idx > 0) {
                const arrow = document.createElement('span');
                arrow.textContent = '→';
                arrow.style.cssText = 'color: #3c4452; font-size: 15px; padding: 0 2px; pointer-events: none;';
                chain.appendChild(arrow);
            }

            const isActive = this.active.has(comp);
            const chip = this._makeChip(comp, isActive);
            chain.appendChild(chip);
        });

        rail.appendChild(chain);

        // Подсказка
        const hint = document.createElement('span');
        hint.style.cssText = 'margin-left: 10px; font-size: 11px; color: #3c4452;';
        hint.textContent = '(тащи · дбл-клик вкл/выкл)';
        rail.appendChild(hint);
    }

    // ─── Создание чипа ───────────────────────────────────────────────────────

    _makeChip(comp, isActive) {
        const chip = document.createElement('div');
        chip.dataset.comp = comp;
        chip.draggable = true;

        const borderColor  = isActive ? 'rgba(255,193,77,0.5)'  : 'rgba(255,255,255,0.1)';
        const bgColor      = isActive ? 'rgba(255,193,77,0.15)' : 'rgba(255,255,255,0.04)';
        const textColor    = isActive ? '#ffc14d'               : '#3c4452';

        chip.style.cssText = `
            padding: 4px 10px;
            border-radius: 6px;
            cursor: grab;
            border: 1px solid ${borderColor};
            background: ${bgColor};
            color: ${textColor};
            font-weight: bold;
            font-size: 13px;
            transition: border-color 0.1s, opacity 0.1s;
        `;
        chip.textContent = comp;

        // Двойной клик — включить / выключить компонент
        chip.addEventListener('dblclick', () => {
            if (this.active.has(comp)) {
                if (this.active.size > 1) this.active.delete(comp);
            } else {
                this.active.add(comp);
            }
            this._applyPreset();
            this._render();
        });

        // ── Drag-and-Drop ──────────────────────────────────────────────────

        chip.addEventListener('dragstart', (e) => {
            this._dragSrc = comp;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', comp);
            chip.style.opacity = '0.4';
        });

        chip.addEventListener('dragend', () => {
            chip.style.opacity = '1';
            this._dragSrc = null;
        });

        chip.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (this._dragSrc && this._dragSrc !== comp) {
                chip.style.borderColor = '#5ce1ff';
            }
        });

        chip.addEventListener('dragleave', () => {
            chip.style.borderColor = borderColor;
        });

        chip.addEventListener('drop', (e) => {
            e.preventDefault();
            chip.style.borderColor = borderColor;
            const dragged = this._dragSrc ?? e.dataTransfer.getData('text/plain');
            if (!dragged || dragged === comp) return;

            const fromIdx = this.order.indexOf(dragged);
            const toIdx   = this.order.indexOf(comp);
            if (fromIdx === -1 || toIdx === -1) return;

            // Переставляем в массиве
            this.order.splice(fromIdx, 1);
            this.order.splice(toIdx, 0, dragged);

            this._applyPreset();
            this._render();
        });

        return chip;
    }

    // ─── Применить пресет по текущему порядку ────────────────────────────────

    _applyPreset() {
        const active = this.order.filter(c => this.active.has(c));
        if (!active.length) return;

        // Снять подсветку с кнопок пресетов — теперь активна кастомная конфигурация
        this.presetUI?._setActivePreset(null);

        if (typeof this.cm.setupCircuitPresetOrdered === 'function') {
            this.cm.setupCircuitPresetOrdered(active);
        } else {
            // Fallback: канонические пресеты (если метод почему-то недоступен)
            const fallback = {
                CLR: 'CLR', CRL: 'CLR', LCR: 'CLR', LRC: 'CLR', RCL: 'CLR', RLC: 'CLR',
                CL: 'CL', LC: 'CL',
                CR: 'CR', RC: 'CR',
                LR: 'LR', RL: 'LR',
            };
            const key = active.join('');
            if (fallback[key]) this.cm.setupCircuitPreset(fallback[key]);
        }
    }
}
