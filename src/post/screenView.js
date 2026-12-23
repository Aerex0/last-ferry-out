import * as THREE from 'three';
import { smoothstep } from '../core/math.js';

const CAR_CENTRE = 0.6;
const CAR_HALF_SIZE = { width: 1.45, height: 1.2 };
const SUN_FADE = 0.45;
/** Metres between two frames: less is standing still, more is a cut to another place. */
const MOVEMENT = { least: 0.001, most: 6 };

/** Where the things the effects turn around sit on screen; x and y run 0..1 from the bottom left. */
export function createScreenView({ camera, track }) {
  const direction = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const view = {
    aspect: { value: 1 },
    inverseRange: new THREE.Vector2(1, 1),
    /** Half the width and height of the picture at a distance of one metre. */
    lens: new THREE.Vector2(1, 1),
    /** Which way the camera itself moves: z is forwards, x and y are in shares of the picture at one metre. */
    heading: new THREE.Vector3(0, 0, 1),
    horizon: 0.5,
    car: new THREE.Vector4(0.5, 0.3, 0.2, 0.2),
    sun: new THREE.Vector2(0.5, 0.5),
    /** 1 while the sun is in the picture, fading to 0 as it leaves. */
    sunInView: 0,
  };

  const toScreen = (x, y, z, target) => {
    target.x = 0.5 + (0.5 * x) / (-z * view.lens.x);
    target.y = 0.5 + (0.5 * y) / (-z * view.lens.y);
  };

  const followMovement = () => {
    direction.setFromMatrixPosition(camera.matrixWorld).sub(eye);
    eye.add(direction);
    const moved = direction.length();
    if (moved < MOVEMENT.least || moved > MOVEMENT.most) return;
    direction.transformDirection(camera.matrixWorldInverse);
    view.heading.set((0.5 * direction.x) / view.lens.x, (0.5 * direction.y) / view.lens.y, -direction.z);
  };

  const placeHorizon = () => {
    const lookingDown = Math.asin(camera.matrixWorld.elements[9]);
    view.horizon = 0.5 + (0.5 * Math.tan(lookingDown)) / view.lens.y;
  };

  const placeCar = (player) => {
    track.toWorld(player.s, player.x, player.y + CAR_CENTRE, direction);
    const { x, y, z } = direction.applyMatrix4(camera.matrixWorldInverse);
    const nearest = Math.min(z, -1);
    toScreen(x, y, nearest, view.car);
    view.car.z = (0.5 * CAR_HALF_SIZE.width) / (-nearest * view.lens.x);
    view.car.w = (0.5 * CAR_HALF_SIZE.height) / (-nearest * view.lens.y);
  };

  const placeSun = ({ sunAzimuth, sunElevation }) => {
    const flat = Math.cos(sunElevation);
    direction.set(Math.sin(sunAzimuth) * flat, Math.sin(sunElevation), -Math.cos(sunAzimuth) * flat);
    const { x, y, z } = direction.transformDirection(camera.matrixWorldInverse);
    if (z > -0.05) {
      view.sunInView = 0;
      return;
    }
    toScreen(x, y, z, view.sun);
    const outside = Math.max(Math.abs(view.sun.x - 0.5), Math.abs(view.sun.y - 0.5)) - 0.5;
    view.sunInView = 1 - smoothstep(0, SUN_FADE, outside);
  };

  /** Call after the scene was drawn, when the camera matrices are those of this frame. */
  view.update = (player, atmosphere) => {
    const { elements } = camera.projectionMatrix;
    view.aspect.value = camera.aspect;
    view.inverseRange.set(1 / camera.near, 1 / camera.far);
    view.lens.set(1 / elements[0], 1 / elements[5]);
    followMovement();
    placeHorizon();
    placeSun(atmosphere);
    placeCar(player);
  };

  return view;
}
