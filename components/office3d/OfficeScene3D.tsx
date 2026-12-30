'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useWorkforceStore } from '@/lib/client/store';
import type { AgentConfig } from '@/lib/types';
import { AgentAnimationController } from './animation-controller';
import { buildArticulatedCharacter } from './character-rig';
import { buildFuturisticOffice } from './office-builder';
import { computeOfficeWaypoints } from './pathfinding';
import { createContactShadowTexture, drawTaskBoardCanvas } from './textures';

interface HoverInfo {
  agentId: string;
  name: string;
  role: string;
  status: string;
  activity: string;
  x: number;
  y: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function OfficeScene3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 1024;
    const height = container.clientHeight || 640;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d1015');
    scene.fog = new THREE.FogExp2('#0d1015', 0.0155);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 140);
    camera.position.set(0, 18.5, 24.5);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => setContextLost(true));
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    // Studio PBR environment reflection via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting rig (1 shadow caster)
    const hemiLight = new THREE.HemisphereLight('#a8ccf0', '#1c2433', 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.85);
    keyLight.position.set(16, 28, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#5eead4', 0.55);
    rimLight.position.set(-18, 14, -18);
    scene.add(rimLight);

    const hubPointLight = new THREE.PointLight('#10b981', 2.2, 18, 1.8);
    hubPointLight.position.set(0, 3.6, 0.5);
    scene.add(hubPointLight);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.2, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.update();

    let manualOverride = false;
    let lastCameraNonce = -1;
    const onControlStart = () => {
      manualOverride = true;
    };
    controls.addEventListener('start', onControlStart);

    // Build office architecture & articulated agent rigs
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const initialAgents: AgentConfig[] = useWorkforceStore.getState().agents;
    const officeScene = buildFuturisticOffice(initialAgents, isSoftwareGl, maxAniso);
    scene.add(officeScene.root);

    const shadowTex = createContactShadowTexture();
    const controllers = new Map<string, AgentAnimationController>();
    const interactables: THREE.Object3D[] = [...officeScene.officeHitboxes];

    for (const agent of initialAgents) {
      const furniture = officeScene.furnishings.get(agent.id);
      if (!furniture) continue;
      const rig = buildArticulatedCharacter(agent, shadowTex);
      scene.add(rig.root);
      interactables.push(rig.hitbox);
      controllers.set(agent.id, new AgentAnimationController(agent, rig, furniture));
    }

    // Track triggered handoffs & celebrations so each event starts its physical trip once
    const triggeredHandoffIds = new Set<string>();
    let lastCelebratedStamp = useWorkforceStore.getState().lastCelebrationAt;
    let lastBoardHash = '';

    // Active visual route tubes between offices
    const routeMeshes = new Map<string, { mesh: THREE.Mesh; createdAt: number }>();
    const routeMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.72,
    });

    function addHandoffRouteRibbon(id: string, fromAgent: AgentConfig, toAgent: AgentConfig) {
      if (routeMeshes.has(id)) return;
      const pts = computeOfficeWaypoints(fromAgent.office, toAgent.office).map(
        (p) => new THREE.Vector3(p.x, 0.14, p.z),
      );
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 32, 0.06, 6, false);
      const mesh = new THREE.Mesh(geo, routeMat);
      officeScene.handoffArcGroup.add(mesh);
      routeMeshes.set(id, { mesh, createdAt: performance.now() });
    }

    // Throttled raycasting for hover tooltip & click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastAt = 0;

    const getHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      return hits[0]?.object ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastAt < 75) return;
      lastRaycastAt = now;

      const hit = getHit(e.clientX, e.clientY);
      if (hit && hit.userData?.kind === 'agent') {
        const ag = useWorkforceStore.getState().agents.find((a) => a.id === hit.userData.agentId);
        if (ag) {
          renderer.domElement.style.cursor = 'pointer';
          const rect = renderer.domElement.getBoundingClientRect();
          setHoverInfo({
            agentId: ag.id,
            name: ag.name,
            role: ag.role,
            status: ag.status,
            activity: ag.currentActivity || 'Standing by',
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          return;
        }
      }
      renderer.domElement.style.cursor = hit?.userData?.kind === 'office' ? 'pointer' : 'grab';
      setHoverInfo((prev) => (prev ? null : prev));
    };

    const onPointerDown = (e: PointerEvent) => {
      const hit = getHit(e.clientX, e.clientY);
      if (!hit) return;
      const store = useWorkforceStore.getState();
      if (hit.userData?.kind === 'agent') {
        store.selectAgent(hit.userData.agentId);
      } else if (hit.userData?.kind === 'office') {
        store.selectAgent(hit.userData.agentId);
        store.setCameraMode('focusOffice', hit.userData.agentId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for clean container responsiveness (panels collapse/expand)
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Main render loop with software-WebGL afterDraw() pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function syncCameraGoal(dt: number) {
      const st = useWorkforceStore.getState();
      if (st.cameraNonce !== lastCameraNonce) {
        lastCameraNonce = st.cameraNonce;
        manualOverride = false;
      }

      if (manualOverride && st.cameraMode !== 'followAgent' && st.cameraMode !== 'followTask' && st.cameraMode !== 'cinematic') {
        return;
      }

      const lambda = 4.5;
      if (st.cameraMode === 'overview') {
        _camGoalPos.set(0, 18.5, 24.5);
        _camGoalTarget.set(0, 1.1, 0);
      } else if (st.cameraMode === 'topDown') {
        _camGoalPos.set(0, 31, 3.2);
        _camGoalTarget.set(0, 0, 0);
      } else if (st.cameraMode === 'cinematic') {
        const angle = elapsed * 0.16;
        _camGoalPos.set(Math.sin(angle) * 23, 13.5, Math.cos(angle) * 21);
        _camGoalTarget.set(0, 1.4, 0);
      } else if (st.cameraMode === 'focusOffice') {
        const targetId = st.focusOfficeAgentId || st.selectedAgentId;
        const ag = st.agents.find((a) => a.id === targetId);
        if (ag) {
          const isNorth = ag.office.deskPosition.z < 0;
          _camGoalPos.set(
            ag.office.roomBounds.x + 2.4,
            5.8,
            ag.office.roomBounds.z + (isNorth ? 7.2 : -7.2),
          );
          _camGoalTarget.set(ag.office.deskPosition.x, 1.2, ag.office.deskPosition.z);
        }
      } else if (st.cameraMode === 'followAgent') {
        const ctrl = controllers.get(st.selectedAgentId);
        if (ctrl) {
          ctrl.getWorldPosition(_vecA);
          _camGoalPos.set(_vecA.x + 3.6, 5.4, _vecA.z + 5.2);
          _camGoalTarget.set(_vecA.x, 1.35, _vecA.z);
        }
      } else if (st.cameraMode === 'followTask') {
        // Follow any agent currently carrying a handoff folder; fallback to active working agent
        let tracked: AgentAnimationController | undefined;
        for (const c of controllers.values()) {
          if (c.isCarryingFolder()) {
            tracked = c;
            break;
          }
        }
        if (!tracked) {
          for (const c of controllers.values()) {
            if (c.agent.status === 'Working' || c.agent.status === 'Planning') {
              tracked = c;
              break;
            }
          }
        }
        if (tracked) {
          tracked.getWorldPosition(_vecA);
          _camGoalPos.set(_vecA.x + 4.0, 5.8, _vecA.z + 5.8);
          _camGoalTarget.set(_vecA.x, 1.3, _vecA.z);
        } else {
          _camGoalPos.set(0, 12.5, 16);
          _camGoalTarget.set(0, 1.4, -0.5);
        }
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, lambda, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, lambda, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, lambda, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, lambda, dt);

      if (
        (st.cameraMode === 'overview' || st.cameraMode === 'topDown' || st.cameraMode === 'focusOffice') &&
        camera.position.distanceTo(_camGoalPos) < 0.15
      ) {
        manualOverride = true;
      }
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const st = useWorkforceStore.getState();

      // Apply dynamic pixel ratio quality setting (only on GPU)
      if (!isSoftwareGl) {
        const targetDpr =
          st.settings.renderQuality === 'low'
            ? 0.85
            : st.settings.renderQuality === 'balanced'
              ? 1.25
              : Math.min(window.devicePixelRatio, 2);
        if (Math.abs(renderer.getPixelRatio() - targetDpr) > 0.05) {
          renderer.setPixelRatio(targetDpr);
        }
      }

      const simDt = st.playbackPaused ? 0 : rawDt;
      elapsed += simDt;

      // Sync latest agent statuses to controllers
      for (const ag of st.agents) {
        controllers.get(ag.id)?.syncAgentConfig(ag);
      }

      // Trigger physical handoff walks + route ribbons from real WorkforceEvents
      for (const h of st.activeHandoffs) {
        if (!triggeredHandoffIds.has(h.id)) {
          triggeredHandoffIds.add(h.id);
          const fromCtrl = controllers.get(h.fromAgentId);
          const fromAg = st.agents.find((a) => a.id === h.fromAgentId);
          const toAg = st.agents.find((a) => a.id === h.toAgentId);
          if (fromCtrl && fromAg && toAg) {
            fromCtrl.startHandoffTrip(toAg);
            addHandoffRouteRibbon(h.id, fromAg, toAg);
          }
        }
      }

      // Expire completed handoff route ribbons cleanly
      for (const [id, item] of routeMeshes.entries()) {
        if (now - item.createdAt > 11_000) {
          officeScene.handoffArcGroup.remove(item.mesh);
          item.mesh.geometry.dispose();
          routeMeshes.delete(id);
        }
      }

      // Trigger celebration animation when a task completes
      if (st.lastCelebrationAt > lastCelebratedStamp) {
        lastCelebratedStamp = st.lastCelebrationAt;
        for (const c of controllers.values()) {
          if (c.agent.status === 'Completed' || c.agent.id === 'agent-manager') {
            c.triggerCelebration();
          }
        }
      }

      // Update central holographic task board texture only when task data changes
      const activeTask =
        st.tasks.find((t) => t.status === 'in_progress' || t.status === 'planning') ||
        st.tasks[0];
      const boardHash = activeTask
        ? `${activeTask.title}|${activeTask.currentStage}|${activeTask.progress}|${activeTask.status}`
        : 'idle';
      if (boardHash !== lastBoardHash) {
        lastBoardHash = boardHash;
        drawTaskBoardCanvas(
          officeScene.taskBoardCanvas,
          activeTask?.title || 'Ready for Task Assignment',
          activeTask?.currentStage || 'Submit a task to activate the AI team',
          activeTask?.progress ?? 0,
          activeTask?.status || 'standby',
        );
        officeScene.taskBoardTexture.needsUpdate = true;
      }

      // Update all articulated character controllers
      for (const ctrl of controllers.values()) {
        ctrl.update(simDt, elapsed, st.settings.reducedMotion, controllers);
      }

      // Proximity-driven sliding glass doors (open smoothly when any agent walks through doorway)
      for (const furn of officeScene.furnishings.values()) {
        let shouldOpen = false;
        for (const ctrl of controllers.values()) {
          ctrl.getWorldPosition(_vecB);
          const d = Math.hypot(
            _vecB.x - furn.doorPosition.x,
            _vecB.z - furn.doorPosition.z,
          );
          if (d < 1.95) {
            shouldOpen = true;
            break;
          }
        }
        const targetX = furn.doorClosedX + (shouldOpen ? furn.doorOpenOffset : 0);
        furn.doorPanel.position.x = THREE.MathUtils.damp(
          furn.doorPanel.position.x,
          targetX,
          7,
          Math.max(rawDt, 0.016),
        );
      }

      syncCameraGoal(rawDt);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      for (const ctrl of controllers.values()) {
        ctrl.rig.disposables.forEach((d) => d.dispose());
      }
      officeScene.disposables.forEach((d) => d.dispose());
      for (const item of routeMeshes.values()) {
        item.mesh.geometry.dispose();
      }
      routeMat.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
    // Mount WebGLRenderer once; store updates sync via stateRef without resetting scene
  }, []);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0d1015] p-6 text-center">
        <div className="max-w-md space-y-2 border border-white/10 bg-[#141923] p-6 rounded-xl">
          <h3 className="font-display text-base font-semibold text-slate-100">
            3D WebGL Context Unavailable
          </h3>
          <p className="text-sm text-slate-400">
            Switch to 2D Floorplan Mode using the viewport toolbar to keep monitoring agents and
            workflows seamlessly.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0d1015]"
      data-testid="office-3d-viewport"
    >
      <div ref={mountRef} className="h-full w-full" />

      {/* Crisp solid-surface hover tooltip (no backdrop-filter over WebGL) */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 w-56 rounded-lg border border-white/15 bg-[#121721]/95 px-3 py-2.5 shadow-xl"
          style={{
            left: Math.min(hoverInfo.x + 14, 720),
            top: Math.max(12, hoverInfo.y - 12),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-display text-xs font-semibold text-slate-100">
              {hoverInfo.name}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-emerald-400">
              {hoverInfo.status}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">{hoverInfo.role}</p>
          <p className="mt-1.5 truncate border-t border-white/10 pt-1.5 text-[11px] text-slate-300">
            {hoverInfo.activity}
          </p>
        </div>
      )}
    </div>
  );
}
