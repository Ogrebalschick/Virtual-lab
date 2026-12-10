/**
 * CircuitPresetUI
 * Нижний оверлей: ComponentRail — порядок плат на столе слева направо.
 * Провода не собирает: их студент подключает сам.
 *
 * Используется в App.js:
 *   const presetUI = new CircuitPresetUI(rlcBoard, cableManager);
 *   presetUI.mount(document.body);
 */
export class CircuitPresetUI {
    /**
     * @param {object} board
     * @param {object} cableManager
     */
    constructor(board, cableManager) {
        this.board = board;
        this.cm = cableManager;
        this._activePreset = null;
    }

    mount(parent = document.body) {
        this._railUI = new ComponentRail(this.board, this.cm, this);
        this._railUI.mount(parent);
    }

    unmount() {
        this._railUI?.unmount();
    }

    // Вызывается из ComponentRail. Кнопок пресетов больше нет — подсветки нет.
    _setActivePreset(mode) {
        this._activePreset = mode;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
/**
 * ComponentRail
 * Горизонтальная дорожка с перетаскиваемыми чипами L / R / C.
 * Порядок слева направо — расстановка плат на столе.
 */
export class ComponentRail {
    /**
     * @param {object} board
     * @param {object} cableManager
     * @param {CircuitPresetUI|null} presetUI
     */
    constructor(board, cableManager, presetUI = null) {
        this.board     = board;
        this.cm        = cableManager;
        this.presetUI  = presetUI;
        this.order     = ['L', 'R', 'C'];
        this._rail     = null;
        this._dragSrc  = null;
    }

    mount(parent = document.body) {
        const rail = document.createElement('div');
        rail.id = 'component-rail';
        rail.style.cssText = `
            position: fixed;
            bottom: 20px;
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

            const chip = this._makeChip(comp);
            chain.appendChild(chip);
        });

        rail.appendChild(chain);

        // Подсказка
        const hint = document.createElement('span');
        hint.style.cssText = 'margin-left: 10px; font-size: 11px; color: #3c4452;';
        hint.textContent = '(перетащи)';
        rail.appendChild(hint);
    }

    // ─── Создание чипа ───────────────────────────────────────────────────────

    _makeChip(comp) {
        const chip = document.createElement('div');
        chip.dataset.comp = comp;
        chip.draggable = true;

        const borderColor  = 'rgba(255,193,77,0.5)';
        const bgColor      = 'rgba(255,193,77,0.15)';
        const textColor    = '#ffc14d';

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
        const saved = this.board?.layout;
        if (!this.board?.layoutRow) return;
        this.board.layoutRow({
            centerX: saved?.centerX,
            centerZ: saved?.centerZ,
            surfaceY: saved?.surfaceY,
            gap: saved?.gap,
            scale: saved?.scale,
            order: this.order.slice(),
        });
        this.cm?.resnapCables?.();
        this.presetUI?._setActivePreset(null);
    }
}
