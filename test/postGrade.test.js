import assert from 'node:assert/strict';
import test from 'node:test';
import { createGrade, updateGrade } from '../src/post/grade.js';

const ZONE = {
  gradeTint: [1, 1, 1], gradeSaturation: 1, gradeContrast: 1,
  fogColor: [0.4, 0.4, 0.4], enclosed: 0, sunElevation: 1, sunIntensity: 4,
};
const gradeOf = (zone) => updateGrade(createGrade(), { ...ZONE, ...zone });

test('a neutral zone leaves lights neutral and adds no contrast', () => {
  const grade = gradeOf();
  assert.deepEqual(grade.gain, [1, 1, 1]);
  assert.equal(grade.contrast, 0);
  assert.equal(grade.accent, 1);
});

test('the tint colours the lights more than the midtones', () => {
  const { gain, power } = gradeOf({ gradeTint: [1.1, 1, 0.9] });
  assert.ok(gain[0] > gain[1] && gain[1] > gain[2]);
  assert.ok(power[0] < power[1] && power[1] < power[2]);
  assert.ok(gain[0] / gain[2] > power[2] / power[0]);
});

test('blacks are deep everywhere, and bright haze is taken off them', () => {
  const least = gradeOf({ fogColor: [0, 0, 0] }).black;
  assert.ok(least > 0 && least < 0.03);
  assert.equal(gradeOf({ fogColor: [0.3, 0.15, 0.1] }).black, least);
  assert.ok(gradeOf({ fogColor: [0.5, 0.6, 0.7] }).black > 0.05);
});

test('shadows open up in a dim zone outdoors, not in a bright one or in the tunnel', () => {
  const dim = [0.3, 0.12, 0.1];
  assert.ok(gradeOf({ fogColor: dim }).opening > 0.5);
  assert.equal(gradeOf({ fogColor: [0.6, 0.6, 0.6] }).opening, 0);
  assert.equal(gradeOf({ fogColor: dim, enclosed: 1 }).opening, 0);
});

test('warm things stand out under a cold sky, cool shadows under a warm one', () => {
  const cold = gradeOf({ fogColor: [0.4, 0.5, 0.6] });
  const warm = gradeOf({ fogColor: [0.8, 0.5, 0.2] });
  assert.ok(cold.accent > 1.2 && warm.accent === 1);
  assert.ok(warm.lift[2] > cold.lift[2] && warm.lift[0] < cold.lift[0]);
});

test('evening comes with a low sun and goes as clouds cover it', () => {
  assert.equal(gradeOf({ sunElevation: 0.5 }).evening, 0);
  assert.equal(gradeOf({ sunElevation: 0.1 }).evening, 1);
  assert.equal(gradeOf({ sunElevation: 0.1, sunIntensity: 0.4 }).evening, 0);
  assert.equal(gradeOf({ sunElevation: 0.1, enclosed: 1 }).evening, 0);
});
