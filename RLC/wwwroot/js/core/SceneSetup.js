import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bindViewDirty } from './viewDirty.js';

const PANEL = 0x1c1f26;
const ROOM_BG = 0xE8DCC4; // бежевый — совпадает с цветом стен
// Полный монитор с масштабом Windows легко даёт в несколько раз больше пикселей,
// чем панель предпросмотра. Бюджет держит кадр около 1280×720 — как эта панель.
const PIXEL_BUDGET = 1280 * 720;

function choosePixelRatio(width, height) {
    const dpr = window.devicePixelRatio || 1;
    const fit = Math.sqrt(PIXEL_BUDGET / Math.max(1, width * height));
    return Math.max(0.5, Math.min(dpr, fit));
}

export class SceneSetup {
    constructor() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(ROOM_BG);

        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(-6, 55, 130);

        this.contextLost = false;
        this._envRT = null;
        this._lostTimer = 0;
        this.dirty = true;
        this.interactive = false;
        this._camReady = false;
        bindViewDirty((interactive) => this.markDirty(interactive));

        this.renderer = this.#buildRenderer();
        this.controls = this.#buildControls();

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.#addEnvironment();
        this.#addLights();
        this.#addFloorAndGrid();

        window.addEventListener('resize', () => this.#onResize());
    }

    get canvas() { return this.renderer.domElement; }

    markDirty(interactive = false) {
        this.dirty = true;
        if (interactive) this.interactive = true;
    }

    clearDirty() {
        this.dirty = false;
        this.interactive = false;
    }

    // Сдвиг камеры с клавиатуры не всегда возвращает true из OrbitControls.update.
    noteCameraMotion() {
        const p = this.camera.position;
        const q = this.camera.quaternion;
        const t = this.controls.target;
        if (!this._camReady) {
            this.#storeCamera(p, q, t);
            return;
        }
        const moved = (p.x - this._cx) ** 2 + (p.y - this._cy) ** 2 + (p.z - this._cz) ** 2 > 1e-8
            || 8 * (1 - (q.x * this._qx + q.y * this._qy + q.z * this._qz + q.w * this._qw)) > 1e-8
            || (t.x - this._tx) ** 2 + (t.y - this._ty) ** 2 + (t.z - this._tz) ** 2 > 1e-8;
        if (!moved) return;
        this.#storeCamera(p, q, t);
        this.markDirty(true);
    }

    #storeCamera(p, q, t) {
        this._cx = p.x; this._cy = p.y; this._cz = p.z;
        this._qx = q.x; this._qy = q.y; this._qz = q.z; this._qw = q.w;
        this._tx = t.x; this._ty = t.y; this._tz = t.z;
        this._camReady = true;
    }

    updateMouse(event) {
        this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    }

    #buildRenderer() {
        try {
            const renderer = new THREE.WebGLRenderer({
                // Буфер и так ниже родного разрешения: MSAA почти не виден и удваивает закраску.
                antialias: false,
                alpha: false,
                powerPreference: 'high-performance',
            });
            renderer.setClearColor(ROOM_BG, 1);
            renderer.setPixelRatio(choosePixelRatio(window.innerWidth, window.innerHeight));
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFShadowMap;
            // Геометрия стоит на месте, пока не крутят ручку и не двигают провод.
            renderer.shadowMap.autoUpdate = false;
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            this.#bindContextEvents(renderer);
            this.#startMemoryLog(renderer);
            return renderer;
        } catch (e) {
            console.error('Критическая ошибка инициализации WebGL:', e);
            try {
                console.warn('Попытка fallback инициализации WebGL без antialias и теней...');
                const fallbackRenderer = new THREE.WebGLRenderer({
                    antialias: false,
                    powerPreference: 'default',
                });
                fallbackRenderer.setSize(window.innerWidth, window.innerHeight);
                fallbackRenderer.setPixelRatio(1);
                this.#bindContextEvents(fallbackRenderer);
                this.#startMemoryLog(fallbackRenderer);
                return fallbackRenderer;
            } catch (fallbackError) {
                document.body.innerHTML = `
                    <div style="color:red; text-align:center; margin-top:100px; font-family:sans-serif; padding:20px;">
                        <h2>Ошибка инициализации 3D-графики</h2>
                        <p>Браузер не может получить доступ к видеокарте.</p>
                        <p>1. Полностью закройте браузер и откройте снова.</p>
                        <p>2. Проверьте, не отключено ли аппаратное ускорение в настройках браузера.</p>
                        <button onclick="location.reload()" style="padding:10px 20px; margin-top:10px; cursor:pointer;">Перезагрузить страницу</button>
                    </div>
                `;
                throw fallbackError;
            }
        }
    }

    #bindContextEvents(renderer) {
        const canvas = renderer.domElement;
        canvas.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
            this.contextLost = true;
            console.warn('WebGL контекст потерян. Попытка восстановления...');
            this.#showContextLostOverlay(false);
            clearTimeout(this._lostTimer);
            this._lostTimer = window.setTimeout(() => this.#showContextLostOverlay(true), 4000);
        });
        canvas.addEventListener('webglcontextrestored', () => {
            console.log('WebGL контекст восстановлен');
            this.contextLost = false;
            clearTimeout(this._lostTimer);
            this.#restoreGpuResources();
            this.#hideContextLostOverlay();
        });
    }

    #restoreGpuResources() {
        this.#addEnvironment();
        this.scene.traverse((obj) => {
            const geo = obj.geometry;
            if (geo) {
                if (geo.index) geo.index.needsUpdate = true;
                for (const name in geo.attributes) geo.attributes[name].needsUpdate = true;
            }
            const mats = obj.material ? [].concat(obj.material) : [];
            for (const mat of mats) {
                if (!mat) continue;
                mat.needsUpdate = true;
                for (const key in mat) {
                    if (mat[key]?.isTexture) mat[key].needsUpdate = true;
                }
            }
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.needsUpdate = true;
        this.markDirty(true);
    }

    #showContextLostOverlay(needReload) {
        let el = document.getElementById('webgl-lost-overlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'webgl-lost-overlay';
            document.body.appendChild(el);
        }
        el.innerHTML = needReload
            ? '<p>Нехватка видеопамяти: WebGL-контекст потерян и не восстановился.</p><button type="button" id="webgl-reload">Перезагрузить</button>'
            : '<p>WebGL-контекст потерян, восстанавливаем…</p>';
        el.hidden = false;
        el.querySelector('#webgl-reload')?.addEventListener('click', () => location.reload());
    }

    #hideContextLostOverlay() {
        const el = document.getElementById('webgl-lost-overlay');
        if (el) el.hidden = true;
    }

    #startMemoryLog(renderer) {
        window.setInterval(() => {
            if (this.contextLost) return;
            const { memory, render, programs } = renderer.info;
            console.log('WebGL info:', {
                geometries: memory.geometries,
                textures: memory.textures,
                programs: programs.length,
                calls: render.calls,
                triangles: render.triangles,
            });
        }, 5000);
    }

    #buildControls() {
        const controls = new OrbitControls(this.camera, this.renderer.domElement);
        controls.enableDamping = true;
        controls.target.set(-6, 18, 2.7);
        controls.maxPolarAngle = Math.PI / 2 - 0.05;
        return controls;
    }

    #addEnvironment() {
        this._envRT?.dispose();
        this._envRT = null;
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        const envScene = new RoomEnvironment();
        const envRT = pmremGenerator.fromScene(envScene, 0.04);
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 0.7;
        this._envRT = envRT;
        const released = new Set();
        envScene.traverse((obj) => {
            if (obj.geometry && !released.has(obj.geometry)) {
                released.add(obj.geometry);
                obj.geometry.dispose();
            }
            const mats = obj.material ? [].concat(obj.material) : [];
            for (const mat of mats) {
                if (!mat || released.has(mat)) continue;
                released.add(mat);
                for (const key of Object.keys(mat)) {
                    const tex = mat[key];
                    if (tex?.isTexture && !released.has(tex)) {
                        released.add(tex);
                        tex.dispose();
                    }
                }
                mat.dispose?.();
            }
        });
        pmremGenerator.dispose();
    }

    #addLights() {
        // Общий мягкий свет — бежевая комната требует больше ambient
        this.scene.add(new THREE.AmbientLight(0xffffff, 1.4));
        this.scene.add(new THREE.HemisphereLight(0xfff5e6, 0xD4C8B0, 0.5));

        // Основной направленный — тёплый белый
        const dirLight = new THREE.DirectionalLight(0xfff5e6, 1.6);
        dirLight.position.set(-10, 80, 40);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(1024, 1024);
        dirLight.shadow.radius = 2;
        dirLight.shadow.bias = -0.00015;
        dirLight.shadow.normalBias = 0.02;
        const cam = dirLight.shadow.camera;
        cam.near = 1;
        cam.far = 160;
        cam.left = -80;
        cam.right = 80;
        cam.top = 50;
        cam.bottom = -50;
        this.scene.add(dirLight);

        // Заполняющий — убирает жёсткие тени с тыльных сторон
        const fillLight = new THREE.DirectionalLight(0xd0d8f0, 0.7);
        fillLight.position.set(-30, 60, -20);
        fillLight.castShadow = false;
        this.scene.add(fillLight);

        // Точечный свет над столом — подсвечивает приборы снизу-сверху
        const tableLight = new THREE.PointLight(0xfff0d0, 0.8, 120);
        tableLight.position.set(-6, 55, 3);
        this.scene.add(tableLight);
    }

    #addFloorAndGrid() {
        // Светло-серый линолеум с плиткой, холоднее бежевых стен.
        const floorMat = new THREE.MeshLambertMaterial({
            map: this.#universityFloorTexture(),
            color: 0xffffff,
        });
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(820, 820), floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -1.5;
        floor.receiveShadow = true;
        this.scene.add(floor);

        // Комната 800×800, высота 160. Низ стен на y=-1.5, верх на y=158.5.
        const wallMat = new THREE.MeshLambertMaterial({
            color: 0xE8DCC4,
        });
        const wallY = 78.5;

        const backWall = new THREE.Mesh(new THREE.PlaneGeometry(800, 160), wallMat);
        backWall.position.set(0, wallY, -400);
        this.scene.add(backWall);

        const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(800, 160), wallMat);
        frontWall.rotation.y = Math.PI;
        frontWall.position.set(0, wallY, 400);
        this.scene.add(frontWall);

        const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(800, 160), wallMat);
        leftWall.rotation.y = Math.PI / 2;
        leftWall.position.set(-400, wallY, 0);
        this.scene.add(leftWall);

        const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(800, 160), wallMat);
        rightWall.rotation.y = -Math.PI / 2;
        rightWall.position.set(400, wallY, 0);
        this.scene.add(rightWall);

        const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), wallMat);
        ceiling.rotation.x = Math.PI / 2;
        ceiling.position.y = 158.5;
        this.scene.add(ceiling);
    }

    #universityFloorTexture() {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#c5c7c0';
        ctx.fillRect(0, 0, size, size);

        const pixels = ctx.getImageData(0, 0, size, size);
        const data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
            const grain = (Math.random() - 0.5) * 16;
            data[i] = Math.max(0, Math.min(255, data[i] + grain));
            data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
            data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain * 0.8));
        }
        ctx.putImageData(pixels, 0, 0);

        ctx.strokeStyle = '#9ea198';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, size - 8, size - 8);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = 4;
        texture.repeat.set(40, 40);
        return texture;
    }

    #onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(choosePixelRatio(window.innerWidth, window.innerHeight));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.markDirty(true);
    }
}