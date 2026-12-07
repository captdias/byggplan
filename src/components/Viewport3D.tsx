import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Layers, RotateCcw } from 'lucide-react';
import { BuildingConfig, DerivedGeometry, LayerVisibility } from '../types/building';
import { buildBuildingModel, BuiltBuildingModel } from '../three/buildBuildingModel';
import { CLADDING_FINISHES, CladdingFinishId, createMaterialLibrary, MaterialLibrary } from '../three/textures';

interface Viewport3DProps {
  config: BuildingConfig;
  geometry: DerivedGeometry;
  layers: LayerVisibility;
  claddingFinish: CladdingFinishId;
  onChangeCladdingFinish: (finish: CladdingFinishId) => void;
}

type CameraPreset = 'iso' | 'south' | 'north' | 'east' | 'top';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  config,
  geometry,
  layers,
  claddingFinish,
  onChangeCladdingFinish,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explodePercent, setExplodePercent] = useState(0);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  // Mutable refs accessed inside Three.js animation/render closures
  const targetExplodeRef = useRef(0);
  const currentExplodeRef = useRef(0);
  const layersRef = useRef<LayerVisibility>(layers);
  const builtModelRef = useRef<BuiltBuildingModel | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const sceneObjectsRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    materials: MaterialLibrary;
    isSoftwareGl: boolean;
  } | null>(null);

  const cameraAnimRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(7.5, 4.8, 8.2),
    targetLook: new THREE.Vector3(0, 1.5, 0),
  });

  // Sync explode slider to ref and kick render
  useEffect(() => {
    targetExplodeRef.current = explodePercent / 100;
    requestRenderRef.current();
  }, [explodePercent]);

  // Sync layers visibility immediately
  useEffect(() => {
    layersRef.current = layers;
    if (builtModelRef.current) {
      for (const p of builtModelRef.current.parts) {
        p.object.visible = layers[p.layerKey];
      }
      requestRenderRef.current();
    }
  }, [layers]);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRenderRef.current();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAECE7');
    scene.fog = new THREE.Fog('#EAECE7', 22, 55);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(7.8, 4.8, 8.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 1.5, 0);
    controls.minDistance = 2.5;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI * 0.485;

    // 3-point + outdoor studio lighting
    const hemi = new THREE.HemisphereLight('#D4E5F7', '#8B8778', 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF7E6', 2.05);
    sun.position.set(9, 14, 10);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    const d = 8.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const fill = new THREE.DirectionalLight('#DAE8F5', 0.55);
    fill.position.set(-10, 6, -8);
    scene.add(fill);

    // Architectural drafting site ground + subtle grid
    const groundGeo = new THREE.PlaneGeometry(80, 80);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#E2E4DE',
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(24, 24, '#B9BCB4', '#D1D4CC');
    grid.position.y = 0.001;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.65;
    scene.add(grid);

    // Compass direction markers (Sør, Nord)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const materials = createMaterialLibrary(maxAniso, isSoftwareGl, claddingFinish);

    sceneObjectsRef.current = {
      scene,
      camera,
      controls,
      renderer,
      materials,
      isSoftwareGl,
    };

    // On-demand coalesced rendering loop
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        let needsMoreFrames = false;

        // Smooth exploded view damping
        const targetExp = targetExplodeRef.current;
        if (Math.abs(currentExplodeRef.current - targetExp) > 0.0015) {
          currentExplodeRef.current = THREE.MathUtils.damp(
            currentExplodeRef.current,
            targetExp,
            8,
            dt,
          );
          needsMoreFrames = true;
        } else {
          currentExplodeRef.current = targetExp;
        }

        const model = builtModelRef.current;
        if (model) {
          const k = currentExplodeRef.current;
          for (const p of model.parts) {
            _vec3A.copy(p.basePos).addScaledVector(p.explodeOffset, k);
            p.object.position.copy(_vec3A);
          }
        }

        // Smooth camera preset damping
        if (cameraAnimRef.current.active) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraAnimRef.current.targetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraAnimRef.current.targetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraAnimRef.current.targetPos.z, 7, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraAnimRef.current.targetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraAnimRef.current.targetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraAnimRef.current.targetLook.z, 7, dt);

          const posDist = _vec3A.copy(camera.position).distanceTo(cameraAnimRef.current.targetPos);
          const tgtDist = _vec3B.copy(controls.target).distanceTo(cameraAnimRef.current.targetLook);
          if (posDist < 0.02 && tgtDist < 0.02) {
            cameraAnimRef.current.active = false;
          } else {
            needsMoreFrames = true;
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged) needsMoreFrames = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    controls.addEventListener('start', () => {
      cameraAnimRef.current.active = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      if (builtModelRef.current) {
        scene.remove(builtModelRef.current.root);
        builtModelRef.current.dispose();
      }
      materials.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneObjectsRef.current = null;
    };
  }, []);

  // Rebuild materials when cladding finish changes
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs) return;
    const oldMats = objs.materials;
    const maxAniso = objs.renderer.capabilities.getMaxAnisotropy();
    const newMats = createMaterialLibrary(maxAniso, objs.isSoftwareGl, claddingFinish);
    objs.materials = newMats;

    if (builtModelRef.current) {
      objs.scene.remove(builtModelRef.current.root);
      builtModelRef.current.dispose();
    }
    const built = buildBuildingModel(config, geometry, newMats);
    for (const p of built.parts) {
      p.object.visible = layersRef.current[p.layerKey];
      p.object.position.copy(p.basePos).addScaledVector(p.explodeOffset, currentExplodeRef.current);
    }
    builtModelRef.current = built;
    objs.scene.add(built.root);
    oldMats.dispose();
    requestRenderRef.current();
  }, [claddingFinish]);

  // Rebuild 3D geometry whenever parametric config changes
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs) return;

    if (builtModelRef.current) {
      objs.scene.remove(builtModelRef.current.root);
      builtModelRef.current.dispose();
    }
    const built = buildBuildingModel(config, geometry, objs.materials);
    for (const p of built.parts) {
      p.object.visible = layersRef.current[p.layerKey];
      p.object.position.copy(p.basePos).addScaledVector(p.explodeOffset, currentExplodeRef.current);
    }
    builtModelRef.current = built;
    objs.scene.add(built.root);

    if (!objs.isSoftwareGl) {
      objs.renderer.compile(objs.scene, objs.camera);
    }
    requestRenderRef.current();
  }, [config, geometry]);

  const setCameraPreset = (preset: CameraPreset) => {
    const maxDim = Math.max(config.lengthMm, config.widthMm) * 0.001;
    const dist = Math.max(6.5, maxDim * 1.45);
    const centerY = (geometry.wallTopY * 0.001) * 0.65;

    if (preset === 'iso') {
      cameraAnimRef.current.targetPos.set(dist * 0.85, dist * 0.56, dist * 0.9);
      cameraAnimRef.current.targetLook.set(0, centerY, 0);
    } else if (preset === 'south') {
      cameraAnimRef.current.targetPos.set(0, centerY + 0.4, dist * 1.15);
      cameraAnimRef.current.targetLook.set(0, centerY, 0);
    } else if (preset === 'north') {
      cameraAnimRef.current.targetPos.set(0, centerY + 0.4, -dist * 1.15);
      cameraAnimRef.current.targetLook.set(0, centerY, 0);
    } else if (preset === 'east') {
      cameraAnimRef.current.targetPos.set(dist * 1.15, centerY + 0.4, 0);
      cameraAnimRef.current.targetLook.set(0, centerY, 0);
    } else if (preset === 'top') {
      cameraAnimRef.current.targetPos.set(0.01, dist * 1.5, 0.01);
      cameraAnimRef.current.targetLook.set(0, 0.8, 0);
    }
    cameraAnimRef.current.active = true;
    requestRenderRef.current();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EAECE7] select-none">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#EAECE7]/90 text-sm text-zinc-700">
          3D-grafikkontekst ble avbrutt. Gjenoppretter visning...
        </div>
      )}

      {/* Top-left subtle orientation compass indicator */}
      <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-lg border border-zinc-300/80 bg-white/95 px-3 py-1.5 text-xs text-zinc-700 shadow-sm">
        <Compass className="h-3.5 w-3.5 text-blue-700" />
        <span className="font-medium">Sør = Front (+Z)</span>
        <span className="text-zinc-400">·</span>
        <span className="text-zinc-500">Dra for å rotere, skroll for zoom</span>
      </div>

      {/* Bottom Dock (no backdrop-filter over WebGL) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center w-[min(780px,94%)] pointer-events-none">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-sm hover:text-zinc-950 transition-colors"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Skjul 3D-verktøy' : 'Vis 3D-verktøy'}</span>
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-4">
            {/* Exploded View Slider */}
            <div className="flex items-center gap-3 min-w-[200px] flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 whitespace-nowrap">
                <Layers className="h-3.5 w-3.5 text-blue-700" />
                <span>Eksplodert</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={explodePercent}
                onChange={(e) => setExplodePercent(Number(e.target.value))}
                className="w-full"
                aria-label="Eksplodert visning"
              />
              <span className="font-mono text-xs text-zinc-600 w-9 text-right">
                {explodePercent}%
              </span>
              {explodePercent > 0 && (
                <button
                  type="button"
                  onClick={() => setExplodePercent(0)}
                  title="Nullstill eksplodert visning"
                  className="p-1 rounded text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="h-6 w-px bg-zinc-200 hidden sm:block" />

            {/* Camera Presets */}
            <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg">
              {(
                [
                  { id: 'iso', label: '3D Iso' },
                  { id: 'south', label: 'Sør' },
                  { id: 'north', label: 'Nord' },
                  { id: 'east', label: 'Øst' },
                  { id: 'top', label: 'Topp' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraPreset(cam.id)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md text-zinc-700 hover:bg-white hover:text-zinc-950 hover:shadow-xs transition-all whitespace-nowrap shrink-0"
                >
                  {cam.label}
                </button>
              ))}
            </div>

            <div className="h-6 w-px bg-zinc-200 hidden md:block" />

            {/* Cladding Finish Swatches */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-600 whitespace-nowrap">Farge:</span>
              <div className="flex items-center gap-1.5">
                {(Object.keys(CLADDING_FINISHES) as CladdingFinishId[]).map((fid) => {
                  const item = CLADDING_FINISHES[fid];
                  const active = claddingFinish === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      title={item.label}
                      onClick={() => onChangeCladdingFinish(fid)}
                      className={`w-5 h-5 rounded-full border transition-transform ${
                        active
                          ? 'ring-2 ring-blue-700 ring-offset-1 scale-110 border-zinc-900'
                          : 'border-zinc-400 hover:scale-105'
                      }`}
                      style={{ backgroundColor: item.swatch }}
                      aria-label={item.label}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
