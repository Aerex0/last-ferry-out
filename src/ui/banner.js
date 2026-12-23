import { RULES } from '../config.js';
import { LEGS, legAt } from '../world/route.js';
import { createElement, onChange, textBinding } from './dom.js';
import { formatCountdown, formatDistance, routeProgress } from './format.js';
import { icon } from './icons.js';

const URGENT_SECONDS = 10;

const waypoint = (leg, i) => `
  <li style="--at: ${(i + 1) / LEGS.length}">
    <span class="waypoint-icon">${icon(leg.icon)}</span>
    <span class="waypoint-name">${leg.waypoint}</span>
  </li>`;

const MARKUP = `
  <header class="banner">
    <div class="banner-head panel">
      <div class="banner-leg">
        <span class="label">Escape route</span>
        <strong class="leg-name"></strong>
      </div>
      <div class="banner-status">
        <span class="timer"></span>
        <span class="pips">${'<i></i>'.repeat(RULES.maxCrashes)}</span>
      </div>
      <div class="banner-distance">
        <span class="label">Checkpoint</span>
        <span class="distance"><b></b><small>m</small></span>
      </div>
    </div>
    <div class="route">
      <div class="route-line"><div class="route-fill"></div></div>
      <div class="route-marker"><i></i></div>
      <ol>${LEGS.map(waypoint).join('')}</ol>
    </div>
    <span class="bonus" aria-live="polite"></span>
  </header>`;

export function createBanner(events) {
  const element = createElement(MARKUP);
  const find = (selector) => element.querySelector(selector);
  const stops = [...element.querySelectorAll('li')];
  const pips = [...element.querySelectorAll('.pips i')];
  const timer = find('.timer');
  const bonus = find('.bonus');
  const fill = find('.route-fill');
  const marker = find('.route-marker');

  const setName = textBinding(find('.leg-name'));
  const setDistance = onChange((metres) => (find('.distance b').textContent = formatDistance(metres)));
  const setTimer = textBinding(timer);
  const setUrgent = onChange((urgent) => timer.classList.toggle('urgent', urgent));
  const setCrashes = onChange((crashes) => pips.forEach((pip, i) => pip.classList.toggle('spent', i < crashes)));
  const setPassed = onChange((count) => {
    stops.forEach((stop, i) => {
      stop.classList.toggle('passed', i < count);
      stop.classList.toggle('next', i === count);
    });
  });
  const setProgress = onChange((permille) => {
    fill.style.transform = `scaleX(${permille / 1000})`;
    marker.style.transform = `translateX(${permille / 10}%)`;
  });

  events.on('checkpoint', ({ bonus: seconds }) => {
    bonus.textContent = `+${Math.round(seconds)} s`;
    bonus.classList.remove('show');
    void bonus.offsetWidth;
    bonus.classList.add('show');
  });

  let current = legAt(0);

  return {
    element,
    update(player, run) {
      if (player.s >= current.end || player.s < current.start) current = legAt(player.s);
      setName(current.leg.name);
      setPassed(current.index % LEGS.length);
      setDistance(Math.round(current.end - player.s));
      setProgress(Math.round(routeProgress(player.s) * 1000));
      setTimer(formatCountdown(run.timer));
      setUrgent(run.timer < URGENT_SECONDS);
      setCrashes(run.crashes);
    },
  };
}
