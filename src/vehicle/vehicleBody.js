import { Body, Box, Plane, RaycastVehicle, Vec3, World } from 'cannon-es';
import { CAR, HANDLING } from '../config.js';
import { clamp, damp } from '../core/math.js';

const { chassis: CHASSIS, suspension: SUSPENSION } = HANDLING;
const { bumpStop: BUMP_STOP } = SUSPENSION;
const UP = new Vec3(0, 1, 0);
const FRONT = [0, 1];
const REAR = [2, 3];
const SAG = HANDLING.gravity / (4 * SUSPENSION.stiffness);
const RIDE_LENGTH = SUSPENSION.restLength - SAG;
const MOUNT_HEIGHT = CAR.wheelRadius + RIDE_LENGTH - CHASSIS.centreHeight;
const LEVELLING_RATE = 3;
const RIGHTING_SPEED = 2.4;
const RIGHTING_RESPONSE = 30;
const RIGHTING_HEIGHT = 1.3;

export const WHEELBASE = SUSPENSION.rearAxle - SUSPENSION.frontAxle;
export const WHEEL_PLACES = [SUSPENSION.frontAxle, SUSPENSION.rearAxle].flatMap((z) => [-1, 1].map((side) => ({ z, side })));

/** An endless floor at y = 0. */
export const createGround = () => {
  const ground = new Body({ type: Body.STATIC, shape: new Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  ground.aabbNeedsUpdate = true;
  return ground;
};

const createChassis = () => {
  const body = new Body({
    mass: CHASSIS.mass,
    linearDamping: 0,
    angularDamping: CHASSIS.angularDamping,
    allowSleep: false,
  });
  body.addShape(new Box(new Vec3(...CHASSIS.halfExtents)), new Vec3(0, CHASSIS.boxLift, 0));
  return body;
};

const addWheels = (vehicle) => {
  for (const { z, side } of WHEEL_PLACES) {
    vehicle.addWheel({
      radius: CAR.wheelRadius,
      chassisConnectionPointLocal: new Vec3(side * SUSPENSION.halfTrack, MOUNT_HEIGHT, z),
      directionLocal: new Vec3(0, -1, 0),
      axleLocal: new Vec3(-1, 0, 0),
      suspensionStiffness: SUSPENSION.stiffness,
      suspensionRestLength: SUSPENSION.restLength,
      maxSuspensionTravel: SUSPENSION.travel,
      dampingRelaxation: SUSPENSION.dampingRelaxation,
      dampingCompression: SUSPENSION.dampingCompression,
      maxSuspensionForce: SUSPENSION.maxForce,
      rollInfluence: SUSPENSION.rollInfluence,
      frictionSlip: HANDLING.grip.front,
    });
  }
};

/** The car as a rigid body on four sprung wheels, driven only through the functions returned here. */
export function createVehicleBody() {
  const world = new World({ gravity: new Vec3(0, -HANDLING.gravity, 0) });
  world.defaultContactMaterial.friction = 0.1;
  world.defaultContactMaterial.restitution = 0.1;
  world.addBody(createGround());
  const body = createChassis();
  const vehicle = new RaycastVehicle({
    chassisBody: body,
    indexRightAxis: 0,
    indexUpAxis: 1,
    indexForwardAxis: 2,
  });
  addWheels(vehicle);
  vehicle.addToWorld(world);
  const wheels = vehicle.wheelInfos;
  const direction = new Vec3();
  const offset = new Vec3();

  const heading = () => {
    body.quaternion.vmult(direction.set(0, 0, -1), direction);
    return Math.atan2(-direction.x, -direction.z);
  };

  /** Turns the car towards level: gently in the air, firmly when it lies on its side or roof. */
  const keepUpright = (step) => {
    body.quaternion.vmult(UP, direction);
    const tilt = Math.acos(clamp(direction.y, -1, 1));
    const toppled = tilt > HANDLING.uprightAngle;
    if (tilt < 1e-3 || (!toppled && vehicle.numWheelsOnGround > 0)) return;
    direction.set(-direction.z, 0, direction.x);
    if (direction.length() < 0.05) body.quaternion.vmult(direction.set(0, 0, 1), direction);
    direction.normalize();
    const rate = toppled ? RIGHTING_SPEED : tilt * LEVELLING_RATE;
    const response = toppled ? RIGHTING_RESPONSE : LEVELLING_RATE * 2;
    body.angularVelocity.x = damp(body.angularVelocity.x, direction.x * rate, response, step);
    body.angularVelocity.z = damp(body.angularVelocity.z, direction.z * rate, response, step);
    if (toppled) body.velocity.y = Math.max(body.velocity.y, RIGHTING_HEIGHT - body.position.y);
  };

  /** The end of the travel is stiff and strongly damped, so a hard landing is caught without a bounce. */
  const applyBumpStops = () => {
    for (const wheel of wheels) {
      const squeezed = Math.max(0, wheel.suspensionRestLength - wheel.suspensionLength - SAG - BUMP_STOP.from);
      const damping = 1 + squeezed * BUMP_STOP.damping;
      wheel.suspensionStiffness = SUSPENSION.stiffness * (1 + squeezed * BUMP_STOP.stiffening);
      wheel.dampingCompression = SUSPENSION.dampingCompression * damping;
      wheel.dampingRelaxation = SUSPENSION.dampingRelaxation * damping;
    }
  };

  return {
    position: body.position,
    quaternion: body.quaternion,
    velocity: body.velocity,
    angularVelocity: body.angularVelocity,
    heading,

    get wheelsOnGround() {
      return vehicle.numWheelsOnGround;
    },

    /** Spring compression relative to standing still, -1 (hanging) .. 1 (fully compressed). */
    get compression() {
      let length = 0;
      for (const wheel of wheels) length += wheel.suspensionLength / wheels.length;
      return clamp((RIDE_LENGTH - length) / SAG, -1, 1);
    },

    place(x, z, yaw, speed) {
      body.position.set(x, CHASSIS.centreHeight, z);
      body.quaternion.setFromAxisAngle(UP, yaw);
      body.velocity.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed);
      body.angularVelocity.setZero();
      body.force.setZero();
      body.torque.setZero();
      for (const wheel of wheels) {
        wheel.suspensionLength = RIDE_LENGTH;
        wheel.steering = 0;
        wheel.rotation = 0;
      }
    },

    /** Rear-wheel drive; newtons in total. */
    applyEngineForce(newtons) {
      for (const i of REAR) vehicle.applyEngineForce(newtons / REAR.length, i);
    },

    /** Braking force in newtons per axle. */
    setBrakes(front, rear, step) {
      for (const i of FRONT) vehicle.setBrake((front * step) / FRONT.length, i);
      for (const i of REAR) vehicle.setBrake((rear * step) / REAR.length, i);
    },

    setSteering(angle) {
      for (const i of FRONT) vehicle.setSteeringValue(angle, i);
    },

    setGrip(front, rear) {
      for (const i of FRONT) wheels[i].frictionSlip = front;
      for (const i of REAR) wheels[i].frictionSlip = rear;
    },

    /** Metres the road under a wheel stands above level. */
    setRoadHeight(index, height) {
      wheels[index].suspensionRestLength = SUSPENSION.restLength + height;
    },

    /** Horizontal push through the centre of mass, held for one step. */
    push(forceX, forceZ) {
      body.force.x += forceX;
      body.force.z += forceZ;
    },

    /** Sets the body rocking, in rad/s: pitch lifts the nose, roll lifts the right side. */
    tip(pitch, roll) {
      body.quaternion.vmult(direction.set(pitch, 0, roll), direction);
      body.angularVelocity.vadd(direction, body.angularVelocity);
    },

    step(dt) {
      keepUpright(dt);
      applyBumpStops();
      world.step(dt);
    },

    /** Writes the pose of the model origin (ground level under the resting car). */
    getChassisTransform(position, orientation) {
      body.quaternion.vmult(offset.set(0, -CHASSIS.centreHeight, 0), offset);
      position.x = body.position.x + offset.x;
      position.y = body.position.y + offset.y;
      position.z = body.position.z + offset.z;
      orientation.x = body.quaternion.x;
      orientation.y = body.quaternion.y;
      orientation.z = body.quaternion.z;
      orientation.w = body.quaternion.w;
    },

    /** Metres between a tyre and the road, 0 while it touches. */
    wheelLift(index) {
      const wheel = wheels[index];
      if (wheel.isInContact) return 0;
      body.pointToWorldFrame(wheel.chassisConnectionPointLocal, offset);
      const drop = body.quaternion.vmult(wheel.directionLocal, direction).y;
      return Math.max(0, offset.y + drop * wheel.suspensionLength - CAR.wheelRadius);
    },

    /** Writes hub height above level ground, steering angle and spin speed (rad/s, forwards positive). */
    getWheel(index, dt, forwardSpeed, target) {
      const wheel = wheels[index];
      const road = wheel.suspensionRestLength - SUSPENSION.restLength;
      target.height = CAR.wheelRadius + this.wheelLift(index) + road;
      target.steer = wheel.steering;
      target.spin = wheel.isInContact ? forwardSpeed / CAR.wheelRadius : wheel.deltaRotation / dt;
    },
  };
}
