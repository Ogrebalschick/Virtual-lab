let notify = () => {};

export function bindViewDirty(fn) {
    notify = typeof fn === 'function' ? fn : () => {};
}

// interactive: камера, ручка, провод — до 60 кадров. Иначе хватает 30.
export function markViewDirty(interactive = false) {
    notify(interactive);
}
