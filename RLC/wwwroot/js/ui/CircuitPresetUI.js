/**
 * CircuitPresetUI
 * Нижний оверлей с кнопками пресетов внутренних соединений RLC-платы.
 * Студент сам подключает провода к генератору, динамику и осциллографу.
 *
 * Используется в App.js:
 *   const presetUI = new CircuitPresetUI(cableManager);
 *   presetUI.mount(document.body);
 */
export class CircuitPresetUI {
    constructor(cableManager) {
        this.cm = cableManager;
        this._activePreset = null;
        this._panel = null;
    }

    mount(parent = document.body) {
        const panel = document.createElement('div');
        panel.id = 'circuit-preset-panel';
        panel.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 6px;
            z-index: 50;
            background: rgba(12, 16, 26, 0.88);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 12px;
            padding: 10px 16px;
            backdrop-filter: blur(14px);
            font-family: "Segoe UI", system-ui, sans-serif;
            color: #e7eef8;
            font-size: 13px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
            user-select: none;
        `;

        const label = document.createElement('span');
        label.textContent = 'Схема:';
        label.style.cssText = 'color: #93a0b4; margin-right: 4px; white-space: nowrap;';
        panel.appendChild(label);

        const PRESETS = ['CLR', 'CL', 'CR', 'LR'];
        this._presetBtns = {};

        PRESETS.forEach(mode => {
            const btn = this._makeButton(mode, '#e7eef8', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.18)');
            btn.addEventListener('click', async () => {
                this._setActive(mode);
                await this.cm.setupCircuitPreset(mode);
            });
            this._presetBtns[mode] = btn;
            panel.appendChild(btn);
        });

        // разделитель
        const sep = document.createElement('span');
        sep.style.cssText = 'width:1px; height:20px; background:rgba(255,255,255,0.12); margin:0 4px;';
        panel.appendChild(sep);

        // кнопка «Очистить»
        const clearBtn = this._makeButton('Очистить', '#ff8d8d', 'rgba(255,141,141,0.08)', 'rgba(255,141,141,0.2)');
        clearBtn.addEventListener('click', () => {
            this._setActive(null);
            this.cm.clearAll();
        });
        panel.appendChild(clearBtn);

        this._panel = panel;
        parent.appendChild(panel);
    }

    // Подсветить активный пресет (вызывается и снаружи — из ComponentRail)
    _setActive(mode) {
        this._activePreset = mode;
        if (!this._presetBtns) return;
        Object.entries(this._presetBtns).forEach(([key, btn]) => {
            const isActive = key === mode;
            btn.style.background    = isActive ? 'rgba(255,193,77,0.22)' : 'rgba(255,255,255,0.08)';
            btn.style.borderColor   = isActive ? 'rgba(255,193,77,0.6)'  : 'rgba(255,255,255,0.18)';
            btn.style.color         = isActive ? '#ffc14d'               : '#e7eef8';
        });
    }

    _makeButton(text, color, bg, bgHover) {
        const btn = document.createElement('button');
        btn.textContent = text;
        btn.style.cssText = `
            padding: 5px 13px;
            border-radius: 7px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            background: ${bg};
            color: ${color};
            cursor: pointer;
            font-size: 13px;
            font-family: inherit;
            transition: background 0.12s, border-color 0.12s;
            white-space: nowrap;
        `;
        btn.addEventListener('mouseenter', () => { btn.style.background = bgHover; });
        btn.addEventListener('mouseleave', () => {
            // восстанавливаем только если это не активная кнопка
            if (btn.textContent !== this._activePreset) btn.style.background = bg;
        });
        return btn;
    }
}
