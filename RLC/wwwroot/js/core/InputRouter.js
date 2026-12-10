export class InputRouter {
    constructor(scene) {
        this.scene = scene;
        this.handlers = [];
        this._orbiting = false;
        this._hoverQueued = false;
        this._lastMove = null;

        const controls = scene.controls;
        controls.addEventListener('start', () => { this._orbiting = true; });
        controls.addEventListener('end', () => { this._orbiting = false; });

        this.#attach();
    }

    register(handler) {
        this.handlers.push(handler);
    }

    #viewDragging() {
        if (!this.scene.controls.enabled) return false;
        if (this._orbiting) return true;
        return Boolean(window.devices?.keyboard?.isLooking);
    }

    #dispatchMove(event) {
        for (const h of this.handlers) {
            if (h.onPointerMove?.(event, this.scene.raycaster, this.scene.mouse)) return;
        }
        document.body.style.cursor = 'default';
    }

    #attach() {
        const canvas = this.scene.canvas;

        // Отключаем стандартное меню браузера по правой кнопке мыши
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        canvas.addEventListener('pointerdown', (e) => {
            this.scene.updateMouse(e);
            for (const h of this.handlers) {
                if (h.onPointerDown?.(e, this.scene.raycaster, this.scene.mouse)) {
                    e.rlcHandled = true;
                    // Орбита уже получила этот клик. Сбрасываем её, только если прибор забрал управление.
                    if (!this.scene.controls.enabled) this._orbiting = false;
                    return;
                }
            }
        });

        canvas.addEventListener('pointermove', (e) => {
            this.scene.updateMouse(e);
            this._lastMove = e;

            // Вращение ручки идёт синхронно. Пока controls выключены, камера не крутится.
            if (!this.scene.controls.enabled) {
                this.#dispatchMove(e);
                return;
            }

            if (this.#viewDragging()) {
                if (!window.devices?.keyboard?.isLooking) document.body.style.cursor = 'default';
                return;
            }

            if (this._hoverQueued) return;
            this._hoverQueued = true;
            requestAnimationFrame(() => {
                this._hoverQueued = false;
                const move = this._lastMove;
                if (!move || this.#viewDragging()) return;
                this.#dispatchMove(move);
            });
        });

        window.addEventListener('pointerup', (e) => {
            this.handlers.forEach((h) => h.onPointerUp?.(e));
        });

        // Колёсико мыши — диспатчим в обработчики (например, RLCBoard меняет R)
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.scene.updateMouse(e);
            for (const h of this.handlers) {
                if (h.onWheel?.(e, this.scene.raycaster, this.scene.mouse)) return;
            }
        }, { passive: false });
    }
}
