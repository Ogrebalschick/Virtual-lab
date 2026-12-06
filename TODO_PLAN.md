# TODO_PLAN.md — Виртуальная лабораторная №25 (RLC-цепь)

> **Стек:** Blazor WebAssembly (.NET 10) + Three.js (WebGL)  
> **Ключевые файлы:** `RLC/wwwroot/js/` (все скрипты), `RLC/wwwroot/models/` (GLB-модели)  
> **Дата аудита:** 01.12.2026 | **Обновлено:** 01.12.2026  
> **Аудит проводил:** Claude Sonnet 4.6

---

## Итог аудита

| # | Задача | Сложность | Зависимости | Статус |
|---|--------|-----------|-------------|--------|
| 1 | Добавить стол на сцену | 🟢 Простая | — | ✅ Готово |
| 2 | Добавить стены и улучшить среду | 🟡 Средняя | #1 | ⬜ Ожидает |
| 3 | Убрать автосборку, пресеты цепей | 🔴 Сложная | — | ⬜ Ожидает |
| 4 | Удалить кнопку «Найти резонанс» | 🟢 Простая | — | ⬜ Ожидает |
| 5 | Управление резистором колёсиком мыши | 🟡 Средняя | — | ⬜ Ожидает |
| 6 | Правая панель → Help-меню (кнопка «?») | 🟡 Средняя | — | ⬜ Ожидает |
| 7 | CH2/SPK — ручное подключение внешних устройств | 🟡 Средняя | #3 | ⬜ Ожидает |
| ~~8~~ | ~~Перекрасить корпуса приборов~~ | — | — | ✅ **Done by Teammate (Blender)** |
| 9 | Убрать лишние анимации кликов | 🟢 Простая | — | ⬜ Ожидает |
| 10 | Drag-and-Drop компонентов + смена топологии | 🔴 Сложная | #1, #3 | ⬜ Ожидает |

**Самые технически сложные:** #3 (рефакторинг App.js + CableManager + UI), #10 (DnD + граф топологии), #7 (явная проверка ручной сборки).

---

#### 📋 Задача #1: Добавить стол на сцену

**Цель:** Загрузить модель `Table.glb` в сцену и позиционировать её так, чтобы все приборы стояли на ней.

**Зависимости:** Нет.

**Детали реализации:**
- Файл модели: `RLC/wwwroot/models/Table.glb` — уже есть в проекте.
- Загрузка через существующий `ModelLoader` (класс в `js/loaders/ModelLoader.js`).
- Добавить загрузку **до** `collisionWorld.addObject(...)` в `App.js`, потому что стол нужно включить в коллизии для правильного провисания кабелей.
- Позиция стола: Y ≈ -1.5 (уровень пола), X/Z ≈ 0, масштаб подобрать экспериментально — стол должен накрывать генератор (-35, 0, 0), осциллограф (-1.4, 0, -11.6), RLC-плату (3.3, 0, 18) и динамик (25.3, 0, 0). Возможно, нужно два объекта стола или масштаб ≈ 18–20.
- После загрузки добавить в `collisionWorld.addObject(tableModel, 'Стол')` и вызвать `collisionWorld.drapeOver()`.
- Стол не имеет клемм — не регистрировать в `TerminalRegistry`.

**🤖 Промпт для выполнения:**
> Файл `RLC/wwwroot/js/app/App.js` — мастер-оркестратор Three.js сцены. В нём уже загружаются Generator, RLCBoard, Oscilloscope и Speaker через `ModelLoader`. В папке `RLC/wwwroot/models/` есть файл `Table.glb`, но он нигде не загружается.
>
> **Задача:** Добавить загрузку `Table.glb` в `App.js` по образцу загрузки Speaker.
>
> 1. После загрузки Speaker (строки ~52–67 в App.js) добавь блок:
> ```js
> // Стол
> const tableModel = await loader.load({
>     path: 'models/Table.glb',
>     position: { x: 0, y: -1.5, z: 0 },
>     scale: 1,
> });
> scene.scene.add(tableModel);
> tableModel.scale.setScalar(S); // S = 18
> tableModel.position.set(0, -1.5, 0);
> tableModel.receiveShadow = true;
> ```
> 2. После строки `collisionWorld.addObject(speakerModel, 'Динамик')` добавь:
> ```js
> collisionWorld.addObject(tableModel, 'Стол');
> ```
> 3. Запусти проект и проверь, что стол виден в сцене и не проваливается сквозь пол. Если масштаб/позиция не подходят, подбери значения `scale.setScalar()` и `position.set()` так, чтобы стол покрывал область от x=-40 до x=30, z=-15 до z=20. Высота поверхности стола должна совпадать с y≈-1.4 (на которой стоят приборы).
> 4. Убедись, что у стола включён `castShadow = false` и `receiveShadow = true`.

---

#### 📋 Задача #2: Добавить стены и улучшить освещение

**Цель:** Создать ощущение лабораторного помещения: добавить 3 стены (задняя + две боковые), настроить освещение на более мягкое и контрастное, убрать видимую сетку пола.

**Зависимости:** #1 (желательно, но не обязательно).

**Детали реализации:**
- Файл: `RLC/wwwroot/js/core/SceneSetup.js`, метод `#addFloorAndGrid()`.
- Текущее состояние: есть только `PlaneGeometry(100,100)` пол и `GridHelper`. Цвет фона `0x1c1f26` (тёмно-синий).
- Добавить 3 плоскости-стены (задняя стена и две боковые) из `PlaneGeometry`, материал — `MeshStandardMaterial` с цветом `0x2a2d35` (тёмно-серый, чуть светлее фона), `roughness: 0.9`.
- Убрать `GridHelper` или сделать его очень слабым (`opacity: 0.1`).
- Пол перекрасить в тёмно-серый `0x1e2128` с добавлением текстуры плитки (если доступна) или оставить матовым.
- В `#addLights()` немного увеличить `AmbientLight` intensity до 1.0 и добавить второй `DirectionalLight` с позиции (−5, 7, −8) для устранения жёстких теней на приборах.
- Начальная позиция камеры: `camera.position.set(0, 8, 20)` для более широкого обзора стола.

**🤖 Промпт для выполнения:**
> Файл `RLC/wwwroot/js/core/SceneSetup.js` — инициализация Three.js сцены. Текущее состояние: тёмный фон `0x1c1f26`, пол `PlaneGeometry(100,100)` на y=−1.5, `GridHelper` 100×100.
>
> **Задача:** Улучшить окружение сцены.
>
> 1. В методе `#addFloorAndGrid()` замени GridHelper и пол на следующее:
> ```js
> // Пол без сетки
> const floor = new THREE.Mesh(
>     new THREE.PlaneGeometry(120, 120),
>     new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.95, metalness: 0 })
> );
> floor.rotation.x = -Math.PI / 2;
> floor.position.y = -1.5;
> floor.receiveShadow = true;
> this.scene.add(floor);
>
> // Задняя стена
> const wallMat = new THREE.MeshStandardMaterial({ color: 0x252830, roughness: 0.9, metalness: 0 });
> const backWall = new THREE.Mesh(new THREE.PlaneGeometry(120, 30), wallMat);
> backWall.position.set(0, 13.5, -25);
> this.scene.add(backWall);
>
> // Боковая стена (левая)
> const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), wallMat);
> leftWall.rotation.y = Math.PI / 2;
> leftWall.position.set(-50, 13.5, 0);
> this.scene.add(leftWall);
>
> // Боковая стена (правая)
> const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), wallMat);
> rightWall.rotation.y = -Math.PI / 2;
> rightWall.position.set(50, 13.5, 0);
> this.scene.add(rightWall);
> ```
>
> 2. В методе `#addLights()` измени параметры:
>    - `AmbientLight` intensity: `0.85` → `1.1`
>    - `DirectionalLight` intensity: `1.6` → `1.4`, позиция оставь прежней `(4, 9, 6)`
>    - Добавь второй заполняющий `DirectionalLight(0xd0d8f0, 0.5)` с позиции `(-5, 7, -8)`, `castShadow = false`
>
> 3. В конструкторе измени начальную позицию камеры:
>    - `this.camera.position.set(0, 4.5, 11)` → `this.camera.position.set(0, 7, 22)`
>    - `controls.target.set(0, -0.5, 0)` → `controls.target.set(0, 0, 3)`
>
> 4. Убедись, что тени от стен не падают на приборы странным образом. Если тени слишком жёсткие — уменьши `dirLight.shadow.radius` до 1.

---

#### 📋 Задача #3: Убрать автосборку, добавить пресеты внутренних соединений RLC

**Цель:** Студент должен собирать цепь вручную. Убрать вызов `setupStandardCircuit()` при старте. Добавить простой UI-оверлей (мини-панель поверх 3D) с четырьмя пресетами: **CLR, CL, CR, LR** — которые задают лишь внутренние перемычки на плате RLC, **но НЕ подключают генератор, осциллограф и динамик** — их студент подключает сам проводами.

**Зависимости:** Нет (но влияет на #7, #10).

**Детали реализации:**
- **Файл 1:** `RLC/wwwroot/js/app/App.js` — удалить/закомментировать строку `await cableManager.setupStandardCircuit();` (строка ~100).
- **Файл 2:** `RLC/wwwroot/js/cables/CableManager.js` — добавить метод `setupCircuitPreset(mode)`.
- **Файл 3:** Создать `RLC/wwwroot/js/ui/CircuitPresetUI.js` — маленький HTML-оверлей (кнопки пресетов).

**Схема внутренних соединений на плате RLC (клеммы из `RLCBoard.js`):**
```
Все пресеты всегда подключают: Input_Red → первый элемент, последний элемент → Output_Red (аналогично для чёрных).
Топологии:
  CLR: Input → C_Red → (перемычка C_Black↔L_Red) → (перемычка L_Black↔R_Red) → R_Black → Output
  CL:  Input → C_Red → (перемычка C_Black↔L_Red) → L_Black → Output  (R не включён)
  CR:  Input → C_Red → (перемычка C_Black↔R_Red) → R_Black → Output  (L не включён)
  LR:  Input → L_Red → (перемычка L_Black↔R_Red) → R_Black → Output  (C не включён)
```
- Оверлей: фиксированная HTML-панель `position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%)` с 4 кнопками пресетов + кнопка «Очистить всё».
- При выборе пресета: `cableManager.clearAll()`, затем `cableManager.setupCircuitPreset(mode)`.

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная по RLC-цепям.
>
> **Контекст файлов:**
> - `RLC/wwwroot/js/app/App.js` — мастер-оркестратор. На строке ~100 вызывается `await cableManager.setupStandardCircuit()`, которая автоматически собирает всю схему при загрузке.
> - `RLC/wwwroot/js/cables/CableManager.js` — содержит `createCableBetween(term1, term2)`, `clearAll()`, `findTerminal(name)`.
>
> **Задача:**
>
> **Шаг 1.** В `App.js` закомментируй строку:
> ```js
> // await cableManager.setupStandardCircuit(); // Студент собирает вручную
> ```
>
> **Шаг 2.** В `CableManager.js` добавь метод `setupCircuitPreset(mode)` перед закрывающей скобкой класса:
> ```js
> async setupCircuitPreset(mode) {
>     this.clearAll();
>     const t = (name) => this.findTerminal(name);
>     // Пресеты задают ТОЛЬКО внутренние перемычки на плате RLC.
>     // Генератор, осциллограф и динамик студент подключает сам.
>     const presets = {
>         'CLR': [
>             ['Input_Red_Clemma',  'C_Red_Clemma'],
>             ['Input_Black_Clemma','Output_Black_Clemma'], // общий провод
>             ['C_Black_Clemma',   'L_Red_Clemma'],
>             ['L_Black_Clemma',   'R_Red_Clemma'],
>             ['R_Black_Clemma',   'Output_Red_Clemma'],
>         ],
>         'CL': [
>             ['Input_Red_Clemma',  'C_Red_Clemma'],
>             ['Input_Black_Clemma','Output_Black_Clemma'],
>             ['C_Black_Clemma',   'L_Red_Clemma'],
>             ['L_Black_Clemma',   'Output_Red_Clemma'],
>         ],
>         'CR': [
>             ['Input_Red_Clemma',  'C_Red_Clemma'],
>             ['Input_Black_Clemma','Output_Black_Clemma'],
>             ['C_Black_Clemma',   'R_Red_Clemma'],
>             ['R_Black_Clemma',   'Output_Red_Clemma'],
>         ],
>         'LR': [
>             ['Input_Red_Clemma',  'L_Red_Clemma'],
>             ['Input_Black_Clemma','Output_Black_Clemma'],
>             ['L_Black_Clemma',   'R_Red_Clemma'],
>             ['R_Black_Clemma',   'Output_Red_Clemma'],
>         ],
>     };
>     const pairs = presets[mode];
>     if (!pairs) { console.warn('Неизвестный пресет:', mode); return; }
>     for (const [a, b] of pairs) {
>         await this.createCableBetween(t(a), t(b));
>     }
> }
> ```
>
> **Шаг 3.** Создай файл `RLC/wwwroot/js/ui/CircuitPresetUI.js`:
> ```js
> export class CircuitPresetUI {
>     constructor(cableManager) {
>         this.cm = cableManager;
>     }
>     mount(parent = document.body) {
>         const panel = document.createElement('div');
>         panel.id = 'circuit-preset-panel';
>         panel.style.cssText = `
>             position:fixed; bottom:20px; left:50%; transform:translateX(-50%);
>             display:flex; gap:8px; z-index:50;
>             background:rgba(12,16,26,0.85); border:1px solid rgba(255,255,255,0.15);
>             border-radius:12px; padding:10px 16px; backdrop-filter:blur(12px);
>             font-family:"Segoe UI",system-ui,sans-serif; color:#e7eef8; font-size:13px;
>         `;
>         panel.innerHTML = `
>             <span style="line-height:30px;margin-right:4px;color:#93a0b4">Схема:</span>
>             <button data-preset="CLR">CLR</button>
>             <button data-preset="CL">CL</button>
>             <button data-preset="CR">CR</button>
>             <button data-preset="LR">LR</button>
>             <button data-preset="clear" style="margin-left:8px;color:#ff8d8d">Очистить</button>
>         `;
>         panel.querySelectorAll('button').forEach(btn => {
>             btn.style.cssText = `
>                 padding:5px 12px; border-radius:6px; border:1px solid rgba(255,255,255,0.2);
>                 background:rgba(255,255,255,0.08); color:#e7eef8; cursor:pointer;
>                 font-size:13px; transition:background 0.15s;
>             `;
>             btn.addEventListener('click', () => {
>                 const p = btn.dataset.preset;
>                 if (p === 'clear') this.cm.clearAll();
>                 else this.cm.setupCircuitPreset(p);
>             });
>         });
>         parent.appendChild(panel);
>     }
> }
> ```
>
> **Шаг 4.** В `App.js` импортируй и монтируй `CircuitPresetUI` после создания `UIManager`:
> ```js
> import { CircuitPresetUI } from '../ui/CircuitPresetUI.js';
> // ... после mount UIManager:
> const presetUI = new CircuitPresetUI(cableManager);
> presetUI.mount(document.body);
> ```
>
> **Ожидаемый результат:** При открытии приложения все провода отсутствуют. Студент видит кнопки схем внизу экрана. При нажатии «CLR» на плате появляются только внутренние перемычки между C, L, R. Студент сам тянет провода: от генератора к `Input_Red/Black_Clemma`, от `Output_Red/Black_Clemma` к динамику, от `CH2_INPUT` осциллографа к нужной клемме платы.

---

#### 📋 Задача #4: Удалить кнопку «Найти резонанс»

**Цель:** Убрать кнопку `«Найти резонанс»` из UI-панели — студент должен искать резонанс вручную, изменяя частоту генератора.

**Зависимости:** Нет.

**Детали реализации:**
- **Файл 1:** `RLC/wwwroot/js/ui/panelTemplate.js`, строка ~62 — удалить `<button type="button" class="primary" data-act="find-resonance">Найти резонанс</button>`.
- **Файл 2:** `RLC/wwwroot/js/ui/UIManager.js` — найти в методе `bind()` блок `case 'find-resonance': findResonance(this); break;` и удалить его.
- Кнопки «Взять текущие UC и εm» (`data-act="take-live"`) и «Зафиксировать точку» (`data-act="capture"`) **оставить** — они нужны для журнала измерений.
- Функцию `findResonance` из `experiments.js` **не удалять** — она может понадобиться для режима «Заочник».

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная по RLC-цепям.
>
> **Задача:** Удалить кнопку «Найти резонанс» из UI-панели, но сохранить функциональность для режима «Заочник».
>
> **Шаг 1.** Открой `RLC/wwwroot/js/ui/panelTemplate.js`. Найди секцию `data-panel="exp1"`. Там есть блок:
> ```html
> <div class="ui-actions">
>   <button type="button" class="primary" data-act="find-resonance">Найти резонанс</button>
>   <button type="button" data-act="capture">Зафиксировать точку</button>
>   <button type="button" data-act="take-live">Взять текущие ...</button>
> </div>
> ```
> Удали только строку с `data-act="find-resonance"`. Остальные кнопки оставь.
>
> **Шаг 2.** Открой `RLC/wwwroot/js/ui/UIManager.js`. Найди метод `bind()`. Там должен быть обработчик примерно такого вида:
> ```js
> case 'find-resonance': findResonance(this); break;
> ```
> Закомментируй эту строку (не удаляй — нужна для заочника):
> ```js
> // case 'find-resonance': findResonance(this); break;
> ```
>
> **Шаг 3.** Убедись, что в секции `data-panel="remote"` (вкладка «Заочник») кнопка «Найти резонанс» при наличии — **остаётся** (если там есть отдельная кнопка с тем же `data-act`, она должна работать через метод `powerOn` или отдельный вызов).
>
> **Ожидаемый результат:** Во вкладке «Опыт 1» кнопки «Зафиксировать точку» и «Взять текущие UC» видны, кнопки «Найти резонанс» нет.

---

#### 📋 Задача #5: Управление резистором RLC колёсиком мыши

**Цель:** При наведении курсора на ручку потенциометра RLC-платы (или на саму плату) прокрутка колёсика мыши изменяет значение `state.R` от 10 до 1000 Ом.

**Зависимости:** Нет.

**Детали реализации:**
- **Файл 1:** `RLC/wwwroot/js/devices/rlc/RLCBoard.js` — добавить метод `onWheel(event, raycaster, mouse)`.
- **Файл 2:** `RLC/wwwroot/js/core/InputRouter.js` — добавить `wheel` event listener на canvas и диспатчить в обработчики.
- Логика: при `wheel` событии делать raycast. Если пересечение с `this.model` — изменить `state.R` на ±5 Ом (шаг). `deltaY > 0` → R увеличить, `deltaY < 0` → R уменьшить. Зажатый `Shift` — шаг 50 Ом.
- Обновить визуальный угол ручки (`this.rKnob.rotation.z`) через `KnobController` (или напрямую).
- Снять `rLocked` флаг при вращении колёсиком (аналогично нажатию ручки).

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js.
>
> **Контекст:**
> - `RLC/wwwroot/js/devices/rlc/RLCBoard.js` — устройство RLC-платы. Имеет `this.state.R` (10–1000 Ом), `this.rKnob` (THREE.Object3D ручки), `this.knobs` (экземпляр KnobController), `this.model` (THREE.Group всей платы). Текущее управление — click+drag.
> - `RLC/wwwroot/js/core/InputRouter.js` — роутер событий мыши. Вешает `pointerdown/move/up` на canvas. Имеет массив `this.handlers`.
>
> **Задача:**
>
> **Шаг 1.** В `InputRouter.js` добавь обработку `wheel` события. Найди конструктор класса (или метод, где вешаются события) и добавь:
> ```js
> scene.renderer.domElement.addEventListener('wheel', (e) => {
>     e.preventDefault();
>     scene.updateMouse(e);
>     for (const h of this.handlers) {
>         if (typeof h.onWheel === 'function') {
>             const consumed = h.onWheel(e, scene.raycaster, scene.mouse);
>             if (consumed) break;
>         }
>     }
> }, { passive: false });
> ```
> (Параметр `scene` — это экземпляр `SceneSetup`; адаптируй к тому, как InputRouter получает доступ к raycaster и mouse.)
>
> **Шаг 2.** В `RLCBoard.js` добавь метод `onWheel(event, raycaster, mouse)`:
> ```js
> onWheel(event, raycaster, mouse) {
>     if (!this.model) return false;
>     raycaster.setFromCamera(mouse, this.camera);
>     const intersects = raycaster.intersectObject(this.model, true);
>     if (intersects.length === 0) return false;
>
>     const step = event.shiftKey ? 50 : 5;
>     const delta = event.deltaY > 0 ? step : -step;
>     this.rLocked = false;
>     this.state.R = Math.min(1000, Math.max(10, this.state.R + delta));
>
>     // Визуально повернуть ручку
>     if (this.rKnob) {
>         const minDeg = this.knobs.minAngleDeg ?? -140;
>         const maxDeg = this.knobs.maxAngleDeg ?? 145;
>         const norm = (this.state.R - 10) / 990; // 0..1
>         const angleDeg = minDeg + norm * (maxDeg - minDeg);
>         this.rKnob.rotation.z = THREE.MathUtils.degToRad(angleDeg);
>     }
>     return true;
> }
> ```
>
> **Шаг 3.** Убедись, что `RLCBoard` добавлен в `input.handlers` в `App.js` (он там уже есть).
>
> **Ожидаемый результат:** При наведении курсора на RLC-плату и прокрутке колёсика мыши ручка потенциометра поворачивается, значение R в HUD обновляется. `Shift`+колёсико — грубая настройка шагом 50 Ом.

---

#### 📋 Задача #6: Убрать правую панель инструкции, создать Help-кнопку «?»

**Цель:** Правая панель `#ui-panel` по умолчанию скрыта. В правом верхнем углу экрана появляется маленькая кнопка `«?»`. Клик — панель появляется/исчезает. Вкладки с экспериментами (Опыт 1–3, Заочник) **остаются** в панели. Убрать вкладку «Инструкция» из панели — она переходит в отдельное модальное окно Help.

**Зависимости:** Нет.

**Детали реализации:**
- **Файл 1:** `RLC/wwwroot/css/ui-panel.css` — по умолчанию `#ui-panel { display: none }`. При CSS-классе `#ui-panel.visible { display: flex }`.
- **Файл 2:** `RLC/wwwroot/js/ui/UIManager.js`, метод `mount()` — не добавлять класс `visible` при монтировании. Добавить кнопку `«?»` в DOM.
- Вкладка «Инструкция» (`data-tab="guide"`) может остаться внутри панели, но по умолчанию скрытая. Или вынести в отдельное модальное окно с кнопкой `«Инструкция»`.
- Кнопка «?»: `position: fixed; top: 12px; right: 12px; z-index: 50;` — с анимацией появления. При открытии панели кнопка меняется на «×».
- ⚠️ **Проверить:** В старых версиях `UIManager.js` могла существовать кнопка с текстом «Открыть» (`button[data-act="open"]` или аналогичная). Если она присутствует в DOM или HTML-шаблоне — удалить полностью. Баранов жаловался на её наличие.

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная по RLC.
>
> **Контекст:**
> - `RLC/wwwroot/css/ui-panel.css` — стили для `#ui-panel`. Сейчас `position: fixed; top: 12px; right: 12px; display: flex;` (всегда видна).
> - `RLC/wwwroot/js/ui/UIManager.js` — метод `mount()` создаёт `<aside id="ui-panel">` и добавляет в `parent`.
> - `RLC/wwwroot/js/ui/panelTemplate.js` — HTML-шаблон панели.
>
> **Задача:**
>
> **Шаг 0 (Проверка).** Перед всем остальным — найди в `UIManager.js`, `panelTemplate.js` и `ui-panel.css` любые упоминания кнопки «Открыть» (кнопка с текстом «Открыть», атрибутом `data-act="open"` или `id="open-btn"` и т.п.). Если найдена — удали её из шаблона и из обработчиков в `bind()`. Эта кнопка была убрана по требованию преподавателя.
>
> **Шаг 1.** В `ui-panel.css` найди `#ui-panel { ... }`. Добавь в этот блок:
> ```css
> display: none;
> transition: opacity 0.2s ease, transform 0.2s ease;
> opacity: 0;
> transform: translateX(20px);
> ```
> Добавь новое правило:
> ```css
> #ui-panel.visible {
>     display: flex;
>     opacity: 1;
>     transform: translateX(0);
> }
> ```
>
> **Шаг 2.** В `UIManager.js`, метод `mount(parent)`, после `parent.appendChild(this.root)` добавь создание кнопки Help:
> ```js
> // Кнопка помощи «?»
> this._helpBtn = document.createElement('button');
> this._helpBtn.id = 'help-toggle-btn';
> this._helpBtn.textContent = '?';
> this._helpBtn.setAttribute('title', 'Справка / Инструкция');
> this._helpBtn.style.cssText = `
>     position:fixed; top:12px; right:12px; z-index:60;
>     width:36px; height:36px; border-radius:50%;
>     background:rgba(12,16,26,0.85); color:#5ce1ff;
>     border:1px solid rgba(92,225,255,0.4); font-size:18px; font-weight:bold;
>     cursor:pointer; backdrop-filter:blur(8px);
>     display:flex; align-items:center; justify-content:center;
>     transition:background 0.15s;
> `;
> this._helpBtn.addEventListener('click', () => this.togglePanel());
> parent.appendChild(this._helpBtn);
> ```
>
> **Шаг 3.** Добавь метод `togglePanel()` в класс `UIManager`:
> ```js
> togglePanel() {
>     const isVisible = this.root.classList.toggle('visible');
>     this._helpBtn.textContent = isVisible ? '×' : '?';
>     this._helpBtn.style.color = isVisible ? '#ff8d8d' : '#5ce1ff';
>     if (isVisible) this.switchTab(this._savedTab || 'guide');
> }
> ```
>
> **Шаг 4.** В методе `switchTab()` убедись, что при смене вкладки не вызывается никаких действий с видимостью панели.
>
> **Ожидаемый результат:** При загрузке приложения видна только 3D-сцена и маленькая кнопка «?» в правом верхнем углу. Нажатие «?» — панель плавно выезжает справа. Нажатие «×» — скрывается. Кнопки «Открыть» больше нет нигде в DOM.

---

#### 📋 Задача #7: Ручное подключение CH2 осциллографа и SPK динамика

**Цель:** Студент обязан **сам** тянуть провода к внешним устройствам:
- `CH2_INPUT` (осциллограф) ← клемма на RLC-плате (красная сигнальная)
- `Red_Clemma` / `Black_Clemma` (динамик) ← `Output_Red_Clemma` / `Output_Black_Clemma` (выход платы)

Система **не автоподключает** эти цепи. UI предоставляет кнопки-подсказки «переставить CH2 на C/L/R/LC», которые физически перемещают уже натянутый провод, **а не создают его автоматически при старте**.

**Зависимости:** #3 (после того как автосборка убрана).

**Детали реализации:**
- `getCH2Source()` в `SimulationManager.js` уже умеет детектировать C, L, R, LC по имени подключённой клеммы.
- `setCH2Probe(termName)` в `CableManager.js` уже умеет перемещать CH2 провод к любой клемме (если провод уже существует).
- Соглашение (от Гуптора): `CH2_INPUT` — сигнальный вход осциллографа; чёрные клеммы (`Black_Clemma*`) — земля; красные (`Red_Clemma*`) — сигнал.
- **Нужно:** UI кнопки «CH2: C», «CH2: L», «CH2: R», «CH2: LC» в оверлее — но они перемещают **существующий** провод, а не создают новый. Если CH2 не подключён студентом — показывать предупреждение «Сначала подключи провод к CH2_INPUT».
- Маппинг: C → `C_Red_Clemma`, L → `L_Red_Clemma`, R → `R_Red_Clemma`, LC → `Output_Red_Clemma`.
- Текущая активная точка подключения подсвечивается в кнопке.
- **Для динамика:** Студент должен вручную соединить `Output_Red_Clemma` → `Red_Clemma` (динамик+) и `Output_Black_Clemma` → `Black_Clemma` (динамик–). Без этих проводов звук не воспроизводится (логика уже в `SimulationManager.js`: проверка `speakerSignal && speakerGround`).

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная по RLC.
>
> **Контекст:**
> - `RLC/wwwroot/js/cables/CableManager.js`:
>   - `setCH2Probe(termName)` — находит CH2_INPUT и перемещает к нему провод. Если провода нет — создаёт. Нам нужно изменить поведение: **не создавать**, а только перемещать существующий. Если CH2 не подключён — возвращать `{ ok: false, reason: 'CH2 не подключён студентом' }`.
>   - `findTerminal(name)` — ищет клемму по имени в реестре.
> - `RLC/wwwroot/js/app/SimulationManager.js`:
>   - `getCH2Source()` — детектирует R/L/C/LC по имени второй клеммы провода, подключённого к CH2_INPUT.
>   - `speakerSignal`/`speakerGround` — флаги, отключающие звук, если динамик не подключён.
> - Клеммы динамика: `Red_Clemma` (сигнал +), `Black_Clemma` (земля –).
> - Клеммы выхода платы: `Output_Red_Clemma` (+), `Output_Black_Clemma` (–).
>
> **Задача:**
>
> **Шаг 1.** Измени `setCH2Probe` в `CableManager.js` так, чтобы он **не создавал** новый провод если CH2 ещё не подключён:
> ```js
> async setCH2Probe(targetName) {
>     const ch2 = this.findTerminal('CH2_INPUT');
>     const target = this.findTerminal(targetName);
>     if (!ch2 || !target) {
>         return { ok: false, reason: !ch2 ? 'нет CH2_INPUT' : `нет ${targetName}` };
>     }
>     // Найти существующий провод CH2
>     const idx = this.cables.findIndex(c => c.term1 === ch2 || c.term2 === ch2);
>     if (idx === -1) {
>         // Провод CH2 не натянут студентом — не создаём автоматически
>         return { ok: false, reason: 'CH2 не подключён: студент должен натянуть провод вручную' };
>     }
>     this.removeCable(idx);
>     const occupied = this.cables.some(c => c.term1 === target || c.term2 === target);
>     const created = await this.createCableBetween(ch2, target, {
>         allow2: occupied,
>         offset2: occupied ? new THREE.Vector3(2.2, 3.2, 0) : undefined,
>     });
>     return { ok: !!created, shared: occupied };
> }
> ```
>
> **Шаг 2.** Создай файл `RLC/wwwroot/js/ui/CircuitPresetUI.js` (или дополни уже существующий из задачи #3). Добавь строку CH2:
> ```js
> const CH2_TARGETS = {
>     'C':  'C_Red_Clemma',
>     'L':  'L_Red_Clemma',
>     'R':  'R_Red_Clemma',
>     'LC': 'Output_Red_Clemma',
> };
>
> const ch2Row = document.createElement('div');
> ch2Row.style.cssText = `
>     position:fixed; bottom:70px; left:50%; transform:translateX(-50%);
>     display:flex; gap:8px; z-index:50;
>     background:rgba(12,16,26,0.85); border:1px solid rgba(255,255,255,0.15);
>     border-radius:12px; padding:8px 16px; backdrop-filter:blur(12px);
>     font-family:"Segoe UI",system-ui,sans-serif; color:#e7eef8; font-size:13px;
> `;
> const ch2Label = document.createElement('span');
> ch2Label.style.cssText = 'line-height:30px;margin-right:4px;color:#93a0b4';
> ch2Label.textContent = 'CH2:';
> ch2Row.appendChild(ch2Label);
>
> Object.entries(CH2_TARGETS).forEach(([label, termName]) => {
>     const btn = document.createElement('button');
>     btn.textContent = label;
>     btn.dataset.ch2 = label;
>     btn.style.cssText = `padding:5px 12px; border-radius:6px; border:1px solid rgba(92,225,255,0.3);
>         background:rgba(92,225,255,0.08); color:#5ce1ff; cursor:pointer; font-size:13px;`;
>     btn.addEventListener('click', async () => {
>         const result = await this.cm.setCH2Probe(termName);
>         if (!result.ok) {
>             // Показать подсказку студенту
>             ch2Label.textContent = '⚠ Сначала подключи CH2!';
>             ch2Label.style.color = '#ff8d8d';
>             setTimeout(() => {
>                 ch2Label.textContent = 'CH2:';
>                 ch2Label.style.color = '#93a0b4';
>             }, 2500);
>             return;
>         }
>         // Подсветка активной кнопки
>         ch2Row.querySelectorAll('[data-ch2]').forEach(b => b.style.background = 'rgba(92,225,255,0.08)');
>         btn.style.background = 'rgba(92,225,255,0.25)';
>     });
>     ch2Row.appendChild(btn);
> });
> parent.appendChild(ch2Row);
> ```
>
> **Шаг 3.** Добавь подсказку для динамика в тот же оверлей или в статус-панель. Динамик должен быть подключён студентом вручную. `SimulationManager.js` уже проверяет флаги `speakerSignal` и `speakerGround` — звук не пойдёт, пока студент не подключит оба провода. Добавь визуальную индикацию: если `speakerSignal || speakerGround` не true — показывай иконку 🔇 рядом с надписью «SPK» в оверлее.
>
> **Ожидаемый результат:**
> - CH2 кнопки-переключатели перемещают **существующий** провод, но не создают его сами.
> - Если студент не подключил CH2 — показывается предупреждение «Сначала подключи CH2!».
> - Звук работает только при наличии ОБОИХ проводов динамика (`Output_Red_Clemma` → `Red_Clemma` и `Output_Black_Clemma` → `Black_Clemma`).
> - Кнопка «×» (Очистить всё) не удаляет провода к внешним устройствам — только внутренние перемычки RLC-платы. *(Опционально: добавь параметр `clearExternal: false` в `clearAll()`)*

---

#### ~~📋 Задача #8: Перекрасить корпуса приборов~~ — ✅ ВЫПОЛНЕНО ТИМЛИДОМ

> **Статус:** `Done by Teammate (Blender)`
> Гуптор перекрашивает корпуса вручную в Blender и загружает готовые GLB-модели.
> **Код менять не нужно.** При загрузке новых GLB-файлов убедиться, что `capObjectTextures()` в `ModelLoader.js` всё ещё применяется (ограничение текстур до 512px).

---

#### 📋 Задача #9: Убрать лишние анимации кликов

**Цель:** Убрать ненужные click-анимации в UI-панели и 3D-сцене, которые отвлекают студента. Конкретно: убрать плавные CSS-переходы при клике на кнопки панели, убрать мигание/расширение элементов осциллографа при взаимодействии с ним.

**Зависимости:** Нет.

**Детали реализации:**
- **Файл 1:** `RLC/wwwroot/css/ui-panel.css` — найти все `transition: ...` и `animation: ...` на кнопках и карточках внутри `#ui-panel`. Оставить только transitions на основном теле панели (задача #6). Убрать переходы на `.ui-card`, `.ui-actions button:active`.
- **Файл 2:** `RLC/wwwroot/js/core/TerminalRegistry.js` — проверить метод `setHighlight()`. Если при клике применяется плавное включение жёлтой эмиссии (tween/fade), упростить до мгновенного включения/выключения. Жёлтое выделение клеммы **оставить** — оно нужно для UX выбора провода.
- **Файл 3:** `RLC/wwwroot/js/devices/oscilloscope/OscilloscopeDevice.js` — проверить, есть ли при клике на кнопки осциллографа какой-либо `scale` или `position` анимации типа «кнопка нажимается». Если есть — удалить или свести к минимуму (не более 1 кадра смещения).

**🤖 Промпт для выполнения:**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная. Нужно убрать «лишние анимации кликов» в UI и 3D-сцене.
>
> **Задача:**
>
> **Шаг 1.** Открой `RLC/wwwroot/css/ui-panel.css`. Найди все объявления `transition:` и `animation:` внутри `#ui-panel`. Список действий:
> - На `#ui-panel` кнопках (`button`) — убери все `transition` кроме `background` (hover-цвет оставить: `transition: background 0.1s`).
> - На `.ui-card` (если есть) — убери `transition: max-height`, `animation: fadeIn`, `transform: scale()` при `:active`.
> - На `.ui-tabs button` — убери `transition` кроме `color` и `border-bottom`.
> - **Не трогай:** transition на `#ui-panel` самой панели (нужен для задачи #6).
>
> **Шаг 2.** Открой `RLC/wwwroot/js/core/TerminalRegistry.js`. Найди метод `setHighlight(terminal, bool)`. Убедись, что он **не** использует `setTimeout`/`requestAnimationFrame` для постепенного fade-in эмиссии. Если используется — замени на мгновенное:
> ```js
> setHighlight(terminal, bool) {
>     terminal.traverse(child => {
>         if (!child.isMesh || !child.material) return;
>         const mat = Array.isArray(child.material) ? child.material[0] : child.material;
>         if (bool) {
>             mat.emissive?.set(0xffcc00);
>             mat.emissiveIntensity = 0.6;
>         } else {
>             const orig = child.userData.originalEmissive ?? 0x000000;
>             mat.emissive?.setHex(orig);
>             mat.emissiveIntensity = 0;
>         }
>         mat.needsUpdate = true;
>     });
> }
> ```
>
> **Шаг 3.** Открой `RLC/wwwroot/js/devices/oscilloscope/OscilloscopeDevice.js`. Найди метод `onPointerDown` или `onButtonClick`. Если при нажатии кнопки осциллографа объект получает анимацию (scale, position, z-offset) через несколько кадров — сократи до однократного мгновенного смещения (или удали полностью).
>
> **Ожидаемый результат:** Клики по кнопкам — мгновенные, без «расползания» UI-карточек и «нажатия» 3D-кнопок с задержкой. Жёлтое выделение клемм при выборе провода — остаётся.

---

#### 📋 Задача #10: Drag-and-Drop компонентов RLC и смена топологии (Seq/Par)

**Цель:** Студент может мышью перетаскивать 3D-модели отдельных компонентов (Resistor, Capacitor, Inductor) по поверхности стола. При их расположении в определённом порядке или подключении клемм система предлагает собрать последовательную или параллельную цепь. Реализует требование Баранова «собрать цепь самому» и идею Гуптора «CLR можно двигать и менять местами».

**Зависимости:** #1 (стол должен быть в сцене), #3 (автосборка убрана).

> ⚠️ **Важное архитектурное замечание:** В текущей сцене используется монолитная модель `RLC.glb` (единый объект с платой и клеммами). Отдельные модели `Resistor.glb`, `Capacitor.glb`, `Inductor.glb` существуют, но **не загружены в главную сцену**. Эта задача требует либо перехода на отдельные компоненты, либо эмуляции перемещения через изменение пресетов + визуальные подсказки. Описан **MVP-вариант** (быстрее в реализации) и **Full DnD** (требует больше времени).

**MVP-вариант (рекомендуется для старта):**
Вместо реального физического DnD — визуальный порядок компонентов на схематичной 2D-дорожке внизу экрана (rail). Студент перетаскивает иконки C, L, R в нужном порядке вдоль этой дорожки. Порядок определяет, какой пресет активировать (C→L→R = CLR, L→R→C = LRC и т.д.). Дорожка интегрируется в `CircuitPresetUI.js`.

**Full DnD-вариант:**
1. Загрузить `Resistor.glb`, `Capacitor.glb`, `Inductor.glb` в сцену отдельными объектами.
2. Добавить `ComponentDragController.js` — Raycasting для захвата компонента, перемещение вдоль плоскости стола (y = const).
3. Добавить `SnapZone` маркеры — 3–4 позиции на столе, к которым компоненты «притягиваются» при подносе.
4. `TopologyResolver.js` — анализирует, какие компоненты в каких SnapZone стоят, определяет топологию (seq/par), обновляет `CircuitPresetUI`.
5. При соединении компонентов в параллель (два компонента в одной зоне) — `RLCPhysics` должен получить эквивалентные L/C/R параллельного контура.

**Детали реализации (Full DnD):**
- **Новый файл:** `RLC/wwwroot/js/components/ComponentDragController.js`
  - `constructor(scene, camera, controls, floor)` — принимает ссылки на Three.js объекты.
  - `addComponent(mesh, name)` — регистрирует перетаскиваемый объект.
  - `onPointerDown/Move/Up` — реализация DnD: `Raycaster` захватывает mesh, перемещение на плоскости `y = -1.4` через пересечение с невидимой плоскостью `PlaneGeometry` на уровне стола.
  - `snapToZone(mesh)` — если компонент находится ближе чем X единиц от `SnapZone` — притягивает. Визуально: эмиссивная подсветка зоны при наведении.
- **Новый файл:** `RLC/wwwroot/js/components/TopologyResolver.js`
  - `resolve(zones)` — принимает массив зон с компонентами, возвращает `{ mode: 'seq'|'par', order: ['C','L','R'] }`.
  - Последовательная: компоненты стоят в разных зонах по линии → parity mode = `seq`.
  - Параллельная: два компонента в одной зоне → `par`, для этой пары вычислить эквивалентный номинал.
- **Обновить:** `RLCBoard.js` — добавить метод `setParallelLC({ L1, L2 })` и `setParallelRC({ R1, R2 })` для расчёта эквивалентных номиналов.
- **Обновить:** `CableManager.js` — `setupCircuitPreset` должен принимать не только `mode` ('CLR'), но и `order` (['C','L','R']), чтобы строить провода в правильном порядке.

**🤖 Промпт для выполнения (MVP — визуальная дорожка):**
> Проект: Blazor WebAssembly + Three.js, виртуальная лабораторная по RLC-цепям.
>
> **Контекст:**
> - `RLC/wwwroot/js/ui/CircuitPresetUI.js` — уже существует (создан в задаче #3). Содержит кнопки пресетов CLR/CL/CR/LR и строку CH2.
> - `RLC/wwwroot/js/cables/CableManager.js` — содержит `setupCircuitPreset(mode)`. Пресет задаёт внутренние перемычки в порядке C→L→R.
> - Нужно дать студенту возможность **менять порядок** компонентов (например, L→C→R вместо C→L→R) через интерактивный UI.
>
> **Задача (MVP): Добавить визуальную дорожку компонентов с Drag-and-Drop иконок.**
>
> **Шаг 1.** В `CircuitPresetUI.js` добавь класс `ComponentRail` — горизонтальную дорожку с перетаскиваемыми чипами компонентов:
> ```js
> export class ComponentRail {
>     constructor(cableManager) {
>         this.cm = cableManager;
>         this.order = ['C', 'L', 'R']; // текущий порядок
>         this.activeComponents = new Set(['C', 'L', 'R']); // включённые
>     }
>
>     mount(parent = document.body) {
>         const rail = document.createElement('div');
>         rail.id = 'component-rail';
>         rail.style.cssText = `
>             position:fixed; bottom:120px; left:50%; transform:translateX(-50%);
>             display:flex; align-items:center; gap:4px; z-index:50;
>             background:rgba(12,16,26,0.85); border:1px solid rgba(255,255,255,0.15);
>             border-radius:12px; padding:8px 16px; backdrop-filter:blur(12px);
>             font-family:"Segoe UI",system-ui,sans-serif; font-size:12px; color:#93a0b4;
>             user-select:none;
>         `;
>         this._rail = rail;
>         this._render();
>         parent.appendChild(rail);
>     }
>
>     _render() {
>         this._rail.innerHTML = '<span style="margin-right:6px">Порядок:</span>';
>
>         // Линия-путь сигнала
>         const chain = document.createElement('div');
>         chain.style.cssText = 'display:flex; align-items:center; gap:2px;';
>
>         this.order.forEach((comp, idx) => {
>             if (idx > 0) {
>                 const arrow = document.createElement('span');
>                 arrow.textContent = '→';
>                 arrow.style.cssText = 'color:#3c4452; font-size:16px; padding:0 2px;';
>                 chain.appendChild(arrow);
>             }
>
>             const chip = document.createElement('div');
>             chip.dataset.comp = comp;
>             chip.draggable = true;
>             const isActive = this.activeComponents.has(comp);
>             chip.style.cssText = `
>                 padding:4px 10px; border-radius:6px; cursor:grab;
>                 border:1px solid ${isActive ? 'rgba(255,193,77,0.5)' : 'rgba(255,255,255,0.1)'};
>                 background:${isActive ? 'rgba(255,193,77,0.15)' : 'rgba(255,255,255,0.04)'};
>                 color:${isActive ? '#ffc14d' : '#3c4452'}; font-weight:bold; font-size:13px;
>                 transition:border-color 0.1s, opacity 0.1s;
>             `;
>             chip.textContent = comp;
>
>             // Двойной клик — включить/выключить компонент
>             chip.addEventListener('dblclick', () => {
>                 if (this.activeComponents.has(comp)) {
>                     if (this.activeComponents.size > 1) this.activeComponents.delete(comp);
>                 } else {
>                     this.activeComponents.add(comp);
>                 }
>                 this._applyPreset();
>                 this._render();
>             });
>
>             // Drag-and-Drop для перестановки порядка
>             chip.addEventListener('dragstart', e => {
>                 e.dataTransfer.setData('text/plain', comp);
>                 chip.style.opacity = '0.4';
>             });
>             chip.addEventListener('dragend', () => { chip.style.opacity = '1'; });
>             chip.addEventListener('dragover', e => { e.preventDefault(); chip.style.borderColor = '#5ce1ff'; });
>             chip.addEventListener('dragleave', () => {
>                 chip.style.borderColor = isActive ? 'rgba(255,193,77,0.5)' : 'rgba(255,255,255,0.1)';
>             });
>             chip.addEventListener('drop', e => {
>                 e.preventDefault();
>                 const dragged = e.dataTransfer.getData('text/plain');
>                 const targetComp = comp;
>                 if (dragged === targetComp) return;
>                 const fromIdx = this.order.indexOf(dragged);
>                 const toIdx = this.order.indexOf(targetComp);
>                 // Переставить в массиве
>                 this.order.splice(fromIdx, 1);
>                 this.order.splice(toIdx, 0, dragged);
>                 this._applyPreset();
>                 this._render();
>             });
>
>             chain.appendChild(chip);
>         });
>         this._rail.appendChild(chain);
>
>         // Подсказка
>         const hint = document.createElement('span');
>         hint.style.cssText = 'margin-left:10px; font-size:11px; color:#3c4452;';
>         hint.textContent = '(тащи · дбл-клик вкл/выкл)';
>         this._rail.appendChild(hint);
>     }
>
>     _applyPreset() {
>         // Определить режим из активных компонентов и их порядка
>         const active = this.order.filter(c => this.activeComponents.has(c));
>         const key = active.join('');
>         if (typeof this.cm.setupCircuitPresetOrdered === 'function') {
>             this.cm.setupCircuitPresetOrdered(active);
>         } else {
>             // Fallback — стандартные пресеты по ключу
>             const fallback = { 'CLR':'CLR','CRL':'CLR','LCR':'CLR','LRC':'CLR','RCL':'CLR','RLC':'CLR',
>                                'CL':'CL','LC':'CL', 'CR':'CR','RC':'CR', 'LR':'LR','RL':'LR' };
>             if (fallback[key]) this.cm.setupCircuitPreset(fallback[key]);
>         }
>     }
> }
> ```
>
> **Шаг 2.** В `CableManager.js` добавь метод `setupCircuitPresetOrdered(components)`, который строит последовательную цепь в произвольном порядке:
> ```js
> async setupCircuitPresetOrdered(components) {
>     // components = ['L', 'C', 'R'] — произвольный порядок активных компонентов
>     this.clearAll();
>     const t = (name) => this.findTerminal(name);
>     const redMap   = { C: 'C_Red_Clemma',   L: 'L_Red_Clemma',   R: 'R_Red_Clemma' };
>     const blackMap = { C: 'C_Black_Clemma',  L: 'L_Black_Clemma', R: 'R_Black_Clemma' };
>
>     if (!components.length) return;
>
>     // Вход → первый элемент
>     await this.createCableBetween(t('Input_Red_Clemma'), t(redMap[components[0]]));
>     await this.createCableBetween(t('Input_Black_Clemma'), t('Output_Black_Clemma'));
>
>     // Последовательные перемычки между элементами
>     for (let i = 0; i < components.length - 1; i++) {
>         await this.createCableBetween(
>             t(blackMap[components[i]]),
>             t(redMap[components[i + 1]])
>         );
>     }
>
>     // Последний элемент → выход
>     await this.createCableBetween(t(blackMap[components[components.length - 1]]), t('Output_Red_Clemma'));
> }
> ```
>
> **Шаг 3.** В `CircuitPresetUI.js` или `App.js` смонтируй `ComponentRail`:
> ```js
> import { ComponentRail } from './CircuitPresetUI.js';
> const rail = new ComponentRail(cableManager);
> rail.mount(document.body);
> ```
>
> **Ожидаемый результат:**
> - Над строкой пресетов появляется дорожка: `Порядок: [C] → [L] → [R]`
> - Студент перетаскивает чипы местами: `[L] → [C] → [R]` — цепь пересобирается автоматически.
> - Двойной клик на чип — компонент выключается из цепи (CR, LR, CL режимы).
> - Жёлтые чипы = активны, серые = выключены.

---

## Порядок выполнения

```
Параллельно (нет зависимостей):
  #1 Стол → #2 Стены
  #4 Убрать «Найти резонанс»
  #5 Колёсико мыши
  #9 Убрать анимации

После #1 и параллельно:
  #3 Убрать автосборку + пресеты → #6 Help-меню

После #3:
  #7 CH2/SPK ручное подключение (кнопки перемещения CH2)
  #10 DnD дорожка компонентов (MVP)

✅ #8 Перекраска корпусов — выполнено Гуптором в Blender
```

---

## Отложенные задачи (не делаем сейчас)

- ❌ **Физический DnD 3D-компонентов** — Full-вариант задачи #10. Требует загрузки `Resistor.glb`, `Capacitor.glb`, `Inductor.glb` отдельными объектами и `ComponentDragController.js`. Описание архитектуры есть в задаче #10.
- ❌ **Параллельная топология** — подключение двух компонентов параллельно (L‖C, R‖C). Требует `TopologyResolver.js` и расчёта эквивалентных номиналов в `RLCPhysics.js`.
- ❌ **Замена модели конденсатора** — `Capacitor.glb` существует, но в сцене используется монолитный `RLC.glb`. Визуальная замена — через Blender (Гуптор).
- ❌ **Физика кабелей (свисание)** — уже реализована (`CablePhysics.js`), оставляем.
- ❌ **Переключатель форм сигнала** — только синусоида. Square/Triangle кнопки можно скрыть, но не критично.
- ❌ **Заземление осциллографа** — общая земля уже в логике расчёта напряжения (`RLCPhysics.js`).
