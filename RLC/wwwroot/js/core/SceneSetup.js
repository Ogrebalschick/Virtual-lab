import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PANEL = 0x1c1f26;
const FLOOR = 0x23262e;
const GRID_MAJOR = 0x3c4452;
const GRID_MINOR = 0x2a303a;

export class SceneSetup {
    constructor() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(PANEL);

        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 4.5, 11);

        this.contextLost = false;
        this._envRT = null;
        this._lostTimer = 0;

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

    updateMouse(event) {
        this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    }

    #buildRenderer() {
        try {
            const renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: false,
            });
            renderer.setClearColor(PANEL, 1);
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFShadowMap;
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
        controls.target.set(0, -0.5, 0);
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
        // заполняющий свет, чтобы корпуса не проваливались в силуэт на тёмном фоне
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
        this.scene.add(new THREE.HemisphereLight(0xd8dee8, 0x1c1f26, 0.45));

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
        dirLight.position.set(4, 9, 6);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(1024, 1024);
        dirLight.shadow.radius = 2;
        dirLight.shadow.bias = -0.00015;
        dirLight.shadow.normalBias = 0.02;
        const cam = dirLight.shadow.camera;
        cam.near = 1;
        cam.far = 22;
        cam.left = -7;
        cam.right = 7;
        cam.top = 7;
        cam.bottom = -7;
        this.scene.add(dirLight);
    }

    #addFloorAndGrid() {
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(100, 100),
            new THREE.MeshStandardMaterial({ color: FLOOR, roughness: 0.96, metalness: 0 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -1.5;
        floor.receiveShadow = true;
        this.scene.add(floor);

        const gridHelper = new THREE.GridHelper(100, 100, GRID_MAJOR, GRID_MINOR);
        gridHelper.position.y = -1.49;
        this.scene.add(gridHelper);
    }

    #onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
}