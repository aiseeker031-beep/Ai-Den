import * as THREE from 'three';
import type { AgentConfig, AgentStatus, Vec3 } from '@/lib/types';
import { CENTRAL_BOARD_POS } from '@/lib/default-workforce';
import type { ArticulatedAgentRig } from './character-rig';
import { computeOfficeWaypoints, computeTaskBoardWaypoints } from './pathfinding';

export type AnimationPose =
  | 'sitting_idle'
  | 'typing'
  | 'standing_up'
  | 'picking_up'
  | 'walking'
  | 'carrying_walk'
  | 'handover_give'
  | 'handover_receive'
  | 'returning'
  | 'planning_board'
  | 'reviewing'
  | 'celebrating'
  | 'blocked';

export interface OfficeFurnishingRefs {
  agentId: string;
  chairGroup: THREE.Group;
  chairRestZ: number;
  chairPullDirection: number; // +1 for north wing (slides south), -1 for south wing (slides north)
  doorPanel: THREE.Mesh;
  doorClosedX: number;
  doorOpenOffset: number;
  doorPosition: Vec3;
  monitorScreenMat: THREE.MeshStandardMaterial;
  progressBarFill: THREE.Mesh;
}

interface ActiveTrip {
  kind: 'handoff' | 'task_board' | 'return';
  phase: 'stand_up' | 'pick_up' | 'walk_out' | 'interact' | 'walk_back' | 'sit_down';
  phaseTimer: number;
  waypoints: Vec3[];
  waypointIndex: number;
  targetAgentId?: string;
  carrying: boolean;
}

export class AgentAnimationController {
  readonly agentId: string;
  readonly rig: ArticulatedAgentRig;
  readonly furniture: OfficeFurnishingRefs;
  agent: AgentConfig;

  pose: AnimationPose = 'sitting_idle';
  chairSlide = 0; // 0 = tucked in, 1 = slid back for standing
  sitBlend = 1; // 1 = seated, 0 = standing
  walkCycle = 0;
  celebrationTimer = 0;
  receiveAckTimer = 0;
  trip: ActiveTrip | null = null;

  private readonly pos = new THREE.Vector3();
  private yaw = 0;

  constructor(agent: AgentConfig, rig: ArticulatedAgentRig, furniture: OfficeFurnishingRefs) {
    this.agentId = agent.id;
    this.agent = agent;
    this.rig = rig;
    this.furniture = furniture;

    // Start seated at desk facing monitor
    this.pos.set(
      agent.office.chairPosition.x,
      0,
      agent.office.chairPosition.z,
    );
    this.yaw = agent.office.facingAngle;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  syncAgentConfig(agent: AgentConfig): void {
    const prevStatus = this.agent.status;
    this.agent = agent;

    // Update overhead progress bar & monitor glow brightness based on real status
    const pct = Math.max(0.02, Math.min(1, (agent.progress || 0) / 100));
    this.furniture.progressBarFill.scale.x = pct;
    this.furniture.progressBarFill.visible =
      agent.status === 'Working' ||
      agent.status === 'Planning' ||
      agent.status === 'Reviewing' ||
      agent.status === 'Handover';

    const activeGlow =
      agent.status === 'Working' || agent.status === 'Planning' || agent.status === 'Reviewing';
    this.furniture.monitorScreenMat.emissiveIntensity = activeGlow ? 0.95 : 0.35;

    // Manager walks to central task board when entering Planning
    if (
      agent.id === 'agent-manager' &&
      agent.status === 'Planning' &&
      prevStatus !== 'Planning' &&
      !this.trip
    ) {
      this.startTaskBoardTrip();
    }

    // Return to desk if manager finished planning at the board
    if (
      agent.id === 'agent-manager' &&
      this.trip?.kind === 'task_board' &&
      this.trip.phase === 'interact' &&
      agent.status !== 'Planning'
    ) {
      this.trip.phase = 'walk_back';
      this.trip.waypoints = [...this.trip.waypoints].reverse();
      this.trip.waypointIndex = 0;
    }
  }

  startHandoffTrip(targetAgent: AgentConfig): void {
    const waypoints = computeOfficeWaypoints(this.agent.office, targetAgent.office);
    this.trip = {
      kind: 'handoff',
      phase: 'stand_up',
      phaseTimer: 0,
      waypoints,
      waypointIndex: 0,
      targetAgentId: targetAgent.id,
      carrying: true,
    };
  }

  startTaskBoardTrip(): void {
    const waypoints = computeTaskBoardWaypoints(this.agent.office);
    this.trip = {
      kind: 'task_board',
      phase: 'stand_up',
      phaseTimer: 0,
      waypoints,
      waypointIndex: 0,
      carrying: false,
    };
  }

  triggerReceiveAck(): void {
    this.receiveAckTimer = 1.6;
  }

  triggerCelebration(): void {
    this.celebrationTimer = 3.2;
  }

  isCarryingFolder(): boolean {
    return this.rig.carriedFolder.visible;
  }

  getWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos);
  }

  update(
    dt: number,
    elapsed: number,
    reducedMotion: boolean,
    allControllers: Map<string, AgentAnimationController>,
  ): void {
    const stepDt = Math.min(dt, 0.08);
    const speed = reducedMotion ? 4.5 : 3.2;

    if (this.celebrationTimer > 0) {
      this.celebrationTimer = Math.max(0, this.celebrationTimer - stepDt);
    }
    if (this.receiveAckTimer > 0) {
      this.receiveAckTimer = Math.max(0, this.receiveAckTimer - stepDt);
    }

    // State machine for active physical trips (stand up -> pick up -> walk -> handover -> return -> sit)
    if (this.trip) {
      this.updateTrip(stepDt, speed, allControllers);
    } else {
      // Stationary desk posture driven strictly by actual orchestration status
      this.sitBlend = THREE.MathUtils.damp(this.sitBlend, 1, 7, stepDt);
      this.chairSlide = THREE.MathUtils.damp(this.chairSlide, 0, 7, stepDt);
      this.pos.x = THREE.MathUtils.damp(this.pos.x, this.agent.office.chairPosition.x, 7, stepDt);
      this.pos.z = THREE.MathUtils.damp(this.pos.z, this.agent.office.chairPosition.z, 7, stepDt);
      this.yaw = dampAngle(this.yaw, this.agent.office.facingAngle, 7, stepDt);
      this.rig.carriedFolder.visible = false;

      if (this.celebrationTimer > 0) {
        this.pose = 'celebrating';
      } else if (this.receiveAckTimer > 0) {
        this.pose = 'handover_receive';
      } else {
        this.pose = statusToDeskPose(this.agent.status);
      }
    }

    // Apply chair sliding animation
    this.furniture.chairGroup.position.z =
      this.furniture.chairRestZ + this.chairSlide * 0.58 * this.furniture.chairPullDirection;

    // Apply root world transform
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;

    // Apply articulated body pose
    this.applyKinematics(elapsed, stepDt, reducedMotion);

    // Status halo color & opacity
    this.updateStatusHalo(elapsed);
  }

  private updateTrip(
    dt: number,
    speed: number,
    allControllers: Map<string, AgentAnimationController>,
  ): void {
    const trip = this.trip!;
    trip.phaseTimer += dt;

    if (trip.phase === 'stand_up') {
      this.pose = 'standing_up';
      this.chairSlide = THREE.MathUtils.damp(this.chairSlide, 1, 8, dt);
      this.sitBlend = THREE.MathUtils.damp(this.sitBlend, 0, 8, dt);
      this.pos.x = THREE.MathUtils.damp(this.pos.x, this.agent.office.standPosition.x, 5, dt);
      this.pos.z = THREE.MathUtils.damp(this.pos.z, this.agent.office.standPosition.z, 5, dt);
      if (trip.phaseTimer >= 0.55) {
        trip.phase = trip.carrying ? 'pick_up' : 'walk_out';
        trip.phaseTimer = 0;
      }
      return;
    }

    if (trip.phase === 'pick_up') {
      this.pose = 'picking_up';
      this.yaw = dampAngle(this.yaw, this.agent.office.facingAngle, 9, dt);
      if (trip.phaseTimer >= 0.25) {
        this.rig.carriedFolder.visible = true;
      }
      if (trip.phaseTimer >= 0.55) {
        trip.phase = 'walk_out';
        trip.phaseTimer = 0;
      }
      return;
    }

    if (trip.phase === 'walk_out') {
      this.pose = trip.carrying ? 'carrying_walk' : 'walking';
      this.rig.carriedFolder.visible = trip.carrying;
      const arrived = this.advanceAlongWaypoints(trip, dt, speed);
      if (arrived) {
        trip.phase = 'interact';
        trip.phaseTimer = 0;
        if (trip.kind === 'handoff' && trip.targetAgentId) {
          allControllers.get(trip.targetAgentId)?.triggerReceiveAck();
        }
      }
      return;
    }

    if (trip.phase === 'interact') {
      if (trip.kind === 'handoff') {
        this.pose = 'handover_give';
        // Face target agent's desk
        const target = trip.targetAgentId ? allControllers.get(trip.targetAgentId) : undefined;
        if (target) {
          const dx = target.agent.office.chairPosition.x - this.pos.x;
          const dz = target.agent.office.chairPosition.z - this.pos.z;
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
        }
        if (trip.phaseTimer >= 0.65) {
          this.rig.carriedFolder.visible = false;
        }
        if (trip.phaseTimer >= 1.15) {
          trip.phase = 'walk_back';
          trip.carrying = false;
          trip.waypoints = [...trip.waypoints].reverse();
          trip.waypointIndex = 0;
          trip.phaseTimer = 0;
        }
      } else {
        // Manager reviewing at central task board
        this.pose = 'planning_board';
        const dx = CENTRAL_BOARD_POS.x - this.pos.x;
        const dz = CENTRAL_BOARD_POS.z - this.pos.z;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
        if (trip.phaseTimer >= 3.0 && this.agent.status !== 'Planning') {
          trip.phase = 'walk_back';
          trip.waypoints = [...trip.waypoints].reverse();
          trip.waypointIndex = 0;
          trip.phaseTimer = 0;
        }
      }
      return;
    }

    if (trip.phase === 'walk_back') {
      this.pose = 'returning';
      this.rig.carriedFolder.visible = false;
      const arrived = this.advanceAlongWaypoints(trip, dt, speed * 1.08);
      if (arrived) {
        trip.phase = 'sit_down';
        trip.phaseTimer = 0;
      }
      return;
    }

    if (trip.phase === 'sit_down') {
      this.pose = 'sitting_idle';
      this.pos.x = THREE.MathUtils.damp(this.pos.x, this.agent.office.chairPosition.x, 7, dt);
      this.pos.z = THREE.MathUtils.damp(this.pos.z, this.agent.office.chairPosition.z, 7, dt);
      this.yaw = dampAngle(this.yaw, this.agent.office.facingAngle, 8, dt);
      this.sitBlend = THREE.MathUtils.damp(this.sitBlend, 1, 8, dt);
      this.chairSlide = THREE.MathUtils.damp(this.chairSlide, 0, 8, dt);
      if (trip.phaseTimer >= 0.55) {
        this.trip = null;
      }
    }
  }

  private advanceAlongWaypoints(trip: ActiveTrip, dt: number, speed: number): boolean {
    if (trip.waypointIndex >= trip.waypoints.length) return true;
    const wp = trip.waypoints[trip.waypointIndex];
    const dx = wp.x - this.pos.x;
    const dz = wp.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.12) {
      trip.waypointIndex += 1;
      return trip.waypointIndex >= trip.waypoints.length;
    }

    const move = Math.min(dist, speed * dt);
    this.pos.x += (dx / dist) * move;
    this.pos.z += (dz / dist) * move;
    const targetYaw = Math.atan2(dx, dz);
    this.yaw = dampAngle(this.yaw, targetYaw, 10, dt);
    this.walkCycle += dt * speed * 2.4;
    return false;
  }

  private applyKinematics(elapsed: number, dt: number, reducedMotion: boolean): void {
    const r = this.rig;
    const breathe = reducedMotion ? 0 : Math.sin(elapsed * 2.1 + this.agentId.length) * 0.012;

    // Default target angles
    let hipY = THREE.MathUtils.lerp(0.88, 0.62, this.sitBlend);
    let torsoPitch = 0;
    let headPitch = 0;
    let headYaw = 0;
    let lShoulderX = 0;
    let lShoulderZ = 0.06;
    let lElbowX = -0.15;
    let rShoulderX = 0;
    let rShoulderZ = -0.06;
    let rElbowX = -0.15;
    let lHipX = this.sitBlend * -1.45;
    let lKneeX = this.sitBlend * 1.45;
    let rHipX = this.sitBlend * -1.45;
    let rKneeX = this.sitBlend * 1.45;

    switch (this.pose) {
      case 'typing': {
        torsoPitch = 0.08;
        headPitch = 0.1;
        headYaw = Math.sin(elapsed * 1.1) * 0.12;
        const typeL = reducedMotion ? 0 : Math.sin(elapsed * 14) * 0.14;
        const typeR = reducedMotion ? 0 : Math.cos(elapsed * 14 + 0.8) * 0.14;
        lShoulderX = -0.82;
        rShoulderX = -0.82;
        lElbowX = -0.65 + typeL;
        rElbowX = -0.65 + typeR;
        break;
      }
      case 'reviewing': {
        torsoPitch = 0.04;
        headPitch = 0.06;
        headYaw = Math.sin(elapsed * 0.9) * 0.22;
        lShoulderX = -0.65;
        lElbowX = -0.9;
        rShoulderX = -0.78;
        rElbowX = -0.5;
        break;
      }
      case 'picking_up': {
        torsoPitch = 0.28;
        headPitch = 0.22;
        lShoulderX = -0.95;
        rShoulderX = -0.95;
        lElbowX = -0.35;
        rElbowX = -0.35;
        break;
      }
      case 'walking':
      case 'returning': {
        const stride = reducedMotion ? 0 : Math.sin(this.walkCycle);
        hipY = 0.88 + Math.abs(stride) * 0.032;
        lHipX = stride * 0.55;
        rHipX = -stride * 0.55;
        lKneeX = Math.max(0, -stride * 0.5);
        rKneeX = Math.max(0, stride * 0.5);
        lShoulderX = -stride * 0.42;
        rShoulderX = stride * 0.42;
        lElbowX = -0.25;
        rElbowX = -0.25;
        break;
      }
      case 'carrying_walk': {
        const stride = reducedMotion ? 0 : Math.sin(this.walkCycle);
        hipY = 0.88 + Math.abs(stride) * 0.025;
        lHipX = stride * 0.5;
        rHipX = -stride * 0.5;
        lKneeX = Math.max(0, -stride * 0.45);
        rKneeX = Math.max(0, stride * 0.45);
        lShoulderX = -0.62;
        rShoulderX = -0.62;
        lElbowX = -0.92;
        rElbowX = -0.92;
        lShoulderZ = -0.14;
        rShoulderZ = 0.14;
        break;
      }
      case 'handover_give': {
        torsoPitch = 0.1;
        lShoulderX = -1.15;
        rShoulderX = -1.15;
        lElbowX = -0.3;
        rElbowX = -0.3;
        break;
      }
      case 'handover_receive': {
        headPitch = Math.sin(elapsed * 5) * 0.14;
        lShoulderX = -0.95;
        rShoulderX = -0.95;
        lElbowX = -0.5;
        rElbowX = -0.5;
        break;
      }
      case 'planning_board': {
        headPitch = -0.14;
        headYaw = Math.sin(elapsed * 1.4) * 0.25;
        rShoulderX = -1.15 + Math.sin(elapsed * 2.5) * 0.15;
        rElbowX = -0.55;
        lShoulderX = -0.4;
        lElbowX = -0.8;
        break;
      }
      case 'celebrating': {
        const bounce = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 6.5)) * 0.08;
        hipY = THREE.MathUtils.lerp(0.88, 0.65, this.sitBlend) + bounce;
        lShoulderX = -2.55;
        rShoulderX = -2.55;
        lShoulderZ = 0.35;
        rShoulderZ = -0.35;
        lElbowX = -0.3;
        rElbowX = -0.3;
        break;
      }
      case 'blocked': {
        headYaw = reducedMotion ? 0 : Math.sin(elapsed * 4.5) * 0.24;
        torsoPitch = 0.12;
        lShoulderX = -0.7;
        rShoulderX = -0.7;
        lElbowX = -1.2;
        rElbowX = -1.2;
        break;
      }
      default: {
        // sitting_idle / standing_up
        headYaw = Math.sin(elapsed * 0.6 + this.agentId.length) * 0.12;
        lShoulderX = this.sitBlend * -0.45;
        rShoulderX = this.sitBlend * -0.45;
        lElbowX = this.sitBlend * -0.75;
        rElbowX = this.sitBlend * -0.75;
        break;
      }
    }

    const k = 12;
    r.hips.position.y = THREE.MathUtils.damp(r.hips.position.y, hipY + breathe, k, dt);
    r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, torsoPitch, k, dt);
    r.headGroup.rotation.x = THREE.MathUtils.damp(r.headGroup.rotation.x, headPitch, k, dt);
    r.headGroup.rotation.y = THREE.MathUtils.damp(r.headGroup.rotation.y, headYaw, k, dt);
    r.leftShoulder.rotation.x = THREE.MathUtils.damp(r.leftShoulder.rotation.x, lShoulderX, k, dt);
    r.leftShoulder.rotation.z = THREE.MathUtils.damp(r.leftShoulder.rotation.z, lShoulderZ, k, dt);
    r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, lElbowX, k, dt);
    r.rightShoulder.rotation.x = THREE.MathUtils.damp(r.rightShoulder.rotation.x, rShoulderX, k, dt);
    r.rightShoulder.rotation.z = THREE.MathUtils.damp(r.rightShoulder.rotation.z, rShoulderZ, k, dt);
    r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, rElbowX, k, dt);
    r.leftHip.rotation.x = THREE.MathUtils.damp(r.leftHip.rotation.x, lHipX, k, dt);
    r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, lKneeX, k, dt);
    r.rightHip.rotation.x = THREE.MathUtils.damp(r.rightHip.rotation.x, rHipX, k, dt);
    r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, rKneeX, k, dt);
  }

  private updateStatusHalo(elapsed: number): void {
    const mat = this.rig.statusHaloMaterial;
    const status = this.agent.status;
    if (status === 'Blocked') {
      mat.color.set('#f43f5e');
      mat.opacity = 0.85;
    } else if (status === 'Working' || status === 'Planning' || status === 'Handover') {
      mat.color.set(this.agent.accentColor);
      mat.opacity = 0.55 + Math.sin(elapsed * 3.5) * 0.2;
    } else if (status === 'Completed' && this.celebrationTimer > 0) {
      mat.color.set('#10b981');
      mat.opacity = 0.8;
    } else {
      mat.opacity = 0;
    }
  }
}

function statusToDeskPose(status: AgentStatus): AnimationPose {
  switch (status) {
    case 'Working':
    case 'Planning':
      return 'typing';
    case 'Reviewing':
      return 'reviewing';
    case 'Blocked':
      return 'blocked';
    default:
      return 'sitting_idle';
  }
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}
