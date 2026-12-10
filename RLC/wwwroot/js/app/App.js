import * as THREE from 'three';
import { SceneSetup } from '../core/SceneSetup.js?v=11';
import { InputRouter } from '../core/InputRouter.js?v=6';
import { RenderLoop } from '../core/RenderLoop.js';
import { KeyboardControls } from '../core/KeyboardControls.js?v=10';
import { TerminalRegistry } from '../core/TerminalRegistry.js';
import { ModelLoader, capObjectTextures } from '../loaders/ModelLoader.js';
import { GeneratorDevice } from '../devices/generator/GeneratorDevice.js?v=6';
import { RLCBoard } from '../devices/rlc/RLCBoard.js?v=6';
import { OscilloscopeDevice } from '../devices/oscilloscope/OscilloscopeDevice.js?v=6';
import { CableManager } from '../cables/CableManager.js?v=6';
import { TerminalSelector } from '../cables/TerminalSelector.js?v=6';
import { STATIC_MODELS } from '../config/models.js';
import { resolveSnap } from '../config/snapPresets.js';
import { CollisionWorld } from '../cables/CollisionWorld.js';
import { SimulationManager } from './SimulationManager.js';
import { CircuitPresetUI } from '../ui/CircuitPresetUI.js';

export class App {
    async boot() {
        const scene = new SceneSetup();
        const registry = new TerminalRegistry();
        const loader = new ModelLoader();
        const input = new InputRouter(scene);
        const loop = new RenderLoop(scene);

        const S = 18;

        // 1. Генератор
        const generator = new GeneratorDevice({
            scene: scene.scene, renderer: scene.renderer, camera: scene.camera,
            controls: scene.controls, registry, loader,
            position: { x: -35, y: 10.0, z: 0.0 },
        });
        await generator.load();
        generator.model.scale.setScalar(S);
        generator.model.position.set(-35, 10.0, 0);
        {
            const _b = new THREE.Box3().setFromObject(generator.model);
            console.log('[BBox] Generator',
                'minX=', _b.min.x.toFixed(2), 'maxX=', _b.max.x.toFixed(2),
                'minY=', _b.min.y.toFixed(2), 'maxY=', _b.max.y.toFixed(2),
                'minZ=', _b.min.z.toFixed(2), 'maxZ=', _b.max.z.toFixed(2),
                '| scale=', generator.model.scale.x, generator.model.scale.y, generator.model.scale.z,
                '| pos=', generator.model.position.x.toFixed(2), generator.model.position.y.toFixed(2), generator.model.position.z.toFixed(2));
        }

        // 2. Плата RLC
        const rlcBoard = new RLCBoard({
            scene: scene.scene, renderer: scene.renderer, camera: scene.camera,
            controls: scene.controls, registry, loader,
            position: { x: 3.3, y: 13.26, z: 18.0 },
        });
        await rlcBoard.load();
        rlcBoard.model.scale.setScalar(S);
        rlcBoard.model.position.set(3.3, 13.26, 18);
        {
            const _b = new THREE.Box3().setFromObject(rlcBoard.model);
            console.log('[BBox] RLCBoard',
                'minX=', _b.min.x.toFixed(2), 'maxX=', _b.max.x.toFixed(2),
                'minY=', _b.min.y.toFixed(2), 'maxY=', _b.max.y.toFixed(2),
                'minZ=', _b.min.z.toFixed(2), 'maxZ=', _b.max.z.toFixed(2),
                '| scale=', rlcBoard.model.scale.x, rlcBoard.model.scale.y, rlcBoard.model.scale.z,
                '| pos=', rlcBoard.model.position.x.toFixed(2), rlcBoard.model.position.y.toFixed(2), rlcBoard.model.position.z.toFixed(2));
        }

        // 3. Осциллограф
        const oscilloscope = new OscilloscopeDevice({
            scene: scene.scene, renderer: scene.renderer, camera: scene.camera,
            controls: scene.controls, registry, loader,
            position: { x: -1.4, y: 10.0, z: -11.6 },
        });
        await oscilloscope.load();
        oscilloscope.model.scale.setScalar(S);
        oscilloscope.model.position.set(-1.4, 10.0, -11.6);
        {
            const _b = new THREE.Box3().setFromObject(oscilloscope.model);
            console.log('[BBox] Oscilloscope',
                'minX=', _b.min.x.toFixed(2), 'maxX=', _b.max.x.toFixed(2),
                'minY=', _b.min.y.toFixed(2), 'maxY=', _b.max.y.toFixed(2),
                'minZ=', _b.min.z.toFixed(2), 'maxZ=', _b.max.z.toFixed(2),
                '| scale=', oscilloscope.model.scale.x, oscilloscope.model.scale.y, oscilloscope.model.scale.z,
                '| pos=', oscilloscope.model.position.x.toFixed(2), oscilloscope.model.position.y.toFixed(2), oscilloscope.model.position.z.toFixed(2));
        }

        // 4. Динамик
        let speakerModel = null;
        const otherModels = STATIC_MODELS.filter(m => !m.path.includes('RLC') && !m.path.includes('Oscillator'));
        for (const cfg of otherModels) {
            const model = await loader.load(cfg);
            scene.scene.add(model);
            if (cfg.path.includes('Dynamic')) {
                speakerModel = model;
                speakerModel.position.set(25.3, 10.0, 0.0);
                speakerModel.scale.setScalar(S);
                {
                    const _b = new THREE.Box3().setFromObject(speakerModel);
                    console.log('[BBox] Speaker',
                        'minX=', _b.min.x.toFixed(2), 'maxX=', _b.max.x.toFixed(2),
                        'minY=', _b.min.y.toFixed(2), 'maxY=', _b.max.y.toFixed(2),
                        'minZ=', _b.min.z.toFixed(2), 'maxZ=', _b.max.z.toFixed(2),
                        '| scale=', speakerModel.scale.x, speakerModel.scale.y, speakerModel.scale.z,
                        '| pos=', speakerModel.position.x.toFixed(2), speakerModel.position.y.toFixed(2), speakerModel.position.z.toFixed(2));
                }
            }

            for (const t of cfg.terminals) {
                registry.registerMany(loader.findTerminals(model, t.names), resolveSnap(t.snap));
            }
        }

        // 5. Стол
        // Центр между генератором (x≈-35) и динамиком (x≈25) → x≈-5
        let tableModel = null;
        try {
            tableModel = await loader.load({
                path: 'models/Table.glb',
                position: { x: 0, y: 0, z: 0 },
                scale: 1,
            });
            tableModel.scale.set(14.51, 6.0, 17.95);
            tableModel.position.set(-61.83, -1.5, 1.37);
            tableModel.traverse(c => {
                if (c.isMesh) {
                    c.castShadow = false;
                    c.receiveShadow = true;
                }
            });
            scene.scene.add(tableModel);

            // Временный полный BBox стола (X/Y/Z)
            const _b = new THREE.Box3().setFromObject(tableModel);
            window._tableSurfaceY = _b.max.y;
            console.log('[BBox] Table',
                'minX=', _b.min.x.toFixed(2), 'maxX=', _b.max.x.toFixed(2),
                'minY=', _b.min.y.toFixed(2), 'maxY=', _b.max.y.toFixed(2),
                'minZ=', _b.min.z.toFixed(2), 'maxZ=', _b.max.z.toFixed(2),
                '| scale=', tableModel.scale.x, tableModel.scale.y, tableModel.scale.z,
                '| pos=', tableModel.position.x.toFixed(2), tableModel.position.y.toFixed(2), tableModel.position.z.toFixed(2));
        } catch (err) {
            console.warn('Стол (Table.glb) не загружен:', err);
        }

        // 6. Боксы коллизий. Только после scale и position: размер берётся из уже стоящей модели.
        const collisionWorld = new CollisionWorld({ floorY: -1.5, pinIgnoreRadius: 1.6 });
        collisionWorld.addObject(generator.model, 'Генератор');
        collisionWorld.addObject(rlcBoard.model, 'RLC');
        collisionWorld.addObject(oscilloscope.model, 'Осциллограф');
        if (speakerModel) collisionWorld.addObject(speakerModel, 'Динамик');
        if (tableModel) collisionWorld.addObject(tableModel, 'Стол');

        // 7. Менеджер кабелей
        const cableManager = new CableManager({
            scene: scene.scene, camera: scene.camera, controls: scene.controls, registry,
            collisionWorld,
        });

        // 8. Селектор клемм
        const terminalSelector = new TerminalSelector(
            scene.scene, scene.camera, registry, cableManager
        );

        input.handlers = [cableManager, terminalSelector, generator, rlcBoard, oscilloscope];

        const simManager = new SimulationManager(generator, rlcBoard, oscilloscope, cableManager);

        capObjectTextures(scene.scene);

        const keyboard = new KeyboardControls(scene.camera, scene.controls);
        loop.add(cableManager);
        loop.add(simManager);
        loop.add(keyboard);
        loop.start();

        document.body.appendChild(scene.canvas);
        window.devices = { generator, rlcBoard, cableManager, oscilloscope, simManager, collisionWorld, keyboard };

        // Студент собирает схему сам: готовая схема при старте не подключается.
        // await cableManager.setupStandardCircuit();

        // Дорожка порядка компонентов
        const presetUI = new CircuitPresetUI(cableManager);
        presetUI.mount(document.body);
        window.devices.presetUI = presetUI;

        try {
            const { UIManager } = await import('../ui/UIManager.js?v=7');
            const ui = new UIManager({ generator, rlcBoard, oscilloscope, cableManager, simManager, keyboard });
            ui.mount(document.body);
            window.devices.ui = ui;
        } catch (err) {
            console.error('Панель лаборатории не запустилась', err);
        }

        await Promise.race([
            loop.waitForFrame(),
            new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
}