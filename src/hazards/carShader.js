import { GAP_PARS } from './panelGaps.js';

/** What is drawn on a part of a car: the whole part of `vCar.z`. */
export const PARTS = { none: 0, plain: 1, panel: 2, deck: 3, glass: 4, headlamp: 5, tailLamp: 6, grille: 7, plate: 8 };

/** The letters and digits of number plates, five by six dots each, from the top row down. */
const GLYPHS = [
  '01110 10001 10001 10001 10001 01110', '00100 01100 00100 00100 00100 01110', '01110 10001 00010 00100 01000 11111', '11110 00001 01110 00001 00001 11110',
  '00010 00110 01010 11111 00010 00010', '11111 10000 11110 00001 00001 11110', '01110 10000 11110 10001 10001 01110', '11111 00001 00010 00100 01000 01000',
  '01110 10001 01110 10001 10001 01110', '01110 10001 01111 00001 00001 01110', '01110 10001 10001 11111 10001 10001', '11111 10000 11110 10000 10000 11111',
  '10001 10010 11100 10010 10001 10001', '10001 11011 10101 10001 10001 10001', '11110 10001 11110 10100 10010 10001', '11111 00100 00100 00100 00100 00100',
].map((rows) => parseInt(rows.replaceAll(' ', ''), 2));

const PARS = /* glsl */ `
  varying vec4 vCar;
  varying vec3 vCarPlace;
  varying vec3 vCarRay;
  flat varying vec3 vCarOwn;
  vec3 carDaylight = vec3(0.0);
  float carMirror = 0.04;
  const int CAR_GLYPHS[16] = int[16](${GLYPHS.join(', ')});
  ${GAP_PARS}

  struct CarFinish {
    vec3 colour;
    vec3 glow;
    float rough;
    float metal;
    float mirror;
    vec2 slope;
    float open;
  };

  float carNoise(vec2 at) { return texture2D(uNoise, at).r; }
  /** A place on the body for stains and scratches, alike on no two sides. */
  vec2 carSpot() { return vec2(vCarPlace.z + 0.5 * (vCarPlace.y - vCarPlace.x), 0.87 * (vCarPlace.y + vCarPlace.x)) + vCarOwn.x * 7.0; }
  /** Noise on the body as seen from its side, from above and from ahead, by how much it faces there. */
  float carStain(vec3 facing, float size) {
    vec3 at = vCarPlace / size + vCarOwn.x * 7.0;
    return dot(facing * facing, vec3(carNoise(at.zy), carNoise(at.zx), carNoise(at.xy)));
  }
  float carBar(vec2 at, vec2 from, vec2 to) { vec2 way = to - from; return length(at - from - way * clamp(dot(at - from, way) / dot(way, way), 0.0, 1.0)); }
  float carBox(vec2 at, vec2 half_, float round_) { vec2 out_ = abs(at) - half_ + round_; return length(max(out_, 0.0)) + min(max(out_.x, out_.y), 0.0) - round_; }

  /** How a height with the slope \`rise\` along \`at\` changes from one pixel to the next, to the right and upwards. */
  vec2 carSlope(vec2 rise, vec2 at) { return vec2(dot(rise, dFdx(at)), dot(rise, dFdy(at))); }

  /** Slope of the noise at a place, for a height of one metre. */
  vec2 carRise(vec2 at, float size) {
    float here = carNoise(at / size);
    float step_ = 0.012;
    return vec2(carNoise(at / size + vec2(step_, 0.0)) - here, carNoise(at / size + vec2(0.0, step_)) - here) / (step_ * size);
  }

  /** Tilts a surface by how much its height changes from one pixel to the next. */
  vec3 carTilt(vec3 surface, vec2 slope) {
    vec3 across = -dFdx(vViewPosition);
    vec3 up = -dFdy(vViewPosition);
    vec3 right = cross(up, surface);
    vec3 above = cross(surface, across);
    float area = dot(across, right);
    return normalize(abs(area) * surface - sign(area) * (slope.x * right + slope.y * above));
  }

  /** Road dirt on the paint: from the ground up, thrown up behind the wheels and over the tail, washed into runs by rain. */
  float carDirt(bool isDeck, float broad, float fine) {
    if (isDeck) return 0.12 * broad;
    vec2 at = vCarPlace.zy;
    float behind = min(abs(at.x + 0.72), abs(at.x - 2.0));
    float low = 1.0 - smoothstep(0.16, 0.78, at.y + (broad - 0.5) * 0.5);
    float spray = smoothstep(0.62, 0.0, behind) * smoothstep(0.95, 0.3, at.y + (fine - 0.5) * 0.3);
    float tail = smoothstep(1.85, 2.15, at.x) * smoothstep(1.15, 0.5, at.y) * 0.5;
    float runs = carNoise(vec2((vCar.x + (vCarPlace.x > 0.0 ? 0.0 : 3.7)) / 0.21, at.y / 2.6) + vCarOwn.x * 5.0);
    return (low * 0.75 + spray * 0.55 + tail) * (0.5 + 0.5 * fine) * mix(1.0, 0.45 + 1.1 * runs, 0.35 + 0.4 * uWetness);
  }

  /** Paint under clear coat, with the gaps between the panels, dirt from the road and what age or a crash did to it. */
  CarFinish carPanel(vec3 tint, bool isDeck, float facing, float upward, float pixel) {
    vec2 at = vCar.xy;
    vec2 spot = carSpot();
    float own = vCarOwn.x;
    float worn = clamp(vCar.w, 0.0, 1.0);
    float age = smoothstep(0.35, 1.0, fract(own * 5.7));
    float dull = smoothstep(0.55, 0.75, fract(own * 13.3));
    float broad = carNoise(spot / 1.9);
    float fine = carNoise(spot / 0.37);
    bool isRight = vCarPlace.x > 0.0;
    float gap = gapAt(at, isDeck, isRight);
    float crack = clamp((0.0026 - gap) / pixel + 0.5, 0.0, 1.0) * min(1.0, 0.0062 / pixel);
    CarFinish skin = CarFinish(tint, vec3(0.0), 0.07, 0.0, 0.07, vec2(0.0), 0.0);
    skin.colour *= fract(own * 9.1) > 0.4 ? mix(0.55, 1.1, facing * facing) : 0.92;
    skin.colour = mix(skin.colour, vec3(dot(skin.colour, vec3(0.3, 0.59, 0.11))) * 1.1 + 0.012, dull * 0.4);
    skin.rough = mix(skin.rough, 0.4 + 0.15 * fine, dull * (0.55 + 0.45 * smoothstep(0.1, 0.8, upward)));

    float bleached = age * smoothstep(0.6, 0.98, upward) * smoothstep(0.4, 0.64, broad * 0.75 + fine * 0.25);
    skin.colour = mix(skin.colour, skin.colour * 0.92 + 0.035, bleached * 0.8);
    skin.rough = mix(skin.rough, 0.45, bleached * 0.6);
    float low = isDeck ? 0.0 : 1.0 - smoothstep(0.18, 0.6, at.y + (broad - 0.5) * 0.45);
    float rust = age * smoothstep(0.64, 0.73, fine * 0.55 + broad * 0.35 + low * 0.24 + smoothstep(0.02, 0.0, gap) * 0.05);
    skin.colour = mix(skin.colour, mix(vec3(0.05, 0.022, 0.011), vec3(0.17, 0.066, 0.022), carNoise(spot / 0.09)), rust);
    skin.rough = mix(skin.rough, 0.9, rust);

    float scratches = carNoise(vec2(vCarPlace.z / 0.9, (vCarPlace.y + vCarPlace.x) / 0.085) + own * 3.0);
    float scraped = smoothstep(0.96, 1.12, worn * 0.62 + scratches * 0.45 + fine * 0.35);
    skin.colour = mix(skin.colour, mix(vec3(0.045, 0.043, 0.04), vec3(0.3, 0.3, 0.29), smoothstep(0.35, 0.6, scratches)), scraped);
    skin.rough = mix(skin.rough, 0.42, scraped);
    skin.metal = scraped * 0.6;
    if (worn > 0.0) skin.slope += carSlope(carRise(spot, 0.8) * 0.02 * worn, spot);

    float dirt = min(0.92, carDirt(isDeck, broad, fine) * (0.8 + 0.5 * fract(own * 3.1)) + 0.3 * smoothstep(0.022, 0.003, gap) * (0.4 + broad));
    float dust = carDust * smoothstep(0.1, 0.9, upward) * (0.55 + 0.45 * smoothstep(0.3, 0.65, fine)) * (0.65 + 0.7 * broad);
    skin.colour = mix(skin.colour, vec3(0.082, 0.068, 0.052) * (0.75 + 0.5 * fine), dirt);
    skin.colour = mix(skin.colour, vec3(0.27, 0.23, 0.18), min(0.7, dust * 0.5));
    skin.rough = mix(skin.rough, 0.85, min(1.0, dirt + dust * 0.6));
    skin.mirror *= 1.0 - 0.75 * min(1.0, dirt + dust * 0.5);
    skin.rough = mix(skin.rough, 0.1, uWetness * (0.45 + 0.4 * smoothstep(0.0, 0.7, upward)) * (1.0 - 0.4 * dirt));
    skin.colour *= 1.0 - 0.25 * uWetness * dirt;

    skin.colour *= mix(0.5, 1.0, isDeck ? 1.0 : smoothstep(0.12, 0.6, at.y)) * (1.0 - 0.97 * crack);
    skin.mirror *= 1.0 - crack;
    if (gap < 0.012 && pixel < 0.006) {
      float step_ = 0.006;
      vec2 away = vec2(gapAt(at + vec2(step_, 0.0), isDeck, isRight) - gapAt(at - vec2(step_, 0.0), isDeck, isRight), gapAt(at + vec2(0.0, step_), isDeck, isRight) - gapAt(at - vec2(0.0, step_), isDeck, isRight)) / (2.0 * step_);
      skin.slope += carSlope(away * 0.75 * smoothstep(0.0095, 0.0025, gap) * (1.0 - crack) * smoothstep(0.006, 0.002, pixel), at);
    }
    return skin;
  }

  /** What a fire leaves of the bodywork: grey where it was hottest, rust below, soot in between. */
  CarFinish carCharred(bool isDeck) {
    vec2 spot = carSpot();
    vec3 facing = normalize(cross(dFdx(vCarPlace), dFdy(vCarPlace)));
    float middle = carStain(facing, 0.55);
    float fine = carStain(facing, 0.09);
    float height = smoothstep(0.3, 1.35, vCarPlace.y);
    vec3 rust = mix(vec3(0.04, 0.02, 0.013), vec3(0.12, 0.05, 0.023), smoothstep(0.3, 0.75, middle * 0.5 + fine * 0.5));
    vec3 ash = vec3(0.115, 0.108, 0.1) * (0.6 + 0.8 * fine);
    vec3 colour = mix(rust, ash, smoothstep(0.42, 0.78, carStain(facing, 2.3) * 0.6 + height * 0.3 + middle * 0.15));
    float soot = smoothstep(0.36, 0.7, carStain(facing, 1.3) * 0.75 + middle * 0.25);
    colour = mix(colour, vec3(0.014, 0.013, 0.012), soot * 0.8) * mix(0.05, 1.0, smoothstep(0.002, 0.006, gapAt(vCar.xy, isDeck, true)));
    return CarFinish(colour * (1.0 - 0.35 * uWetness), vec3(0.0), 0.93 - 0.35 * uWetness, 0.0, 0.025, carSlope(carRise(spot, 0.42) * 0.02, spot), 0.0);
  }

  void carLayer(inout vec4 seen, vec3 colour, float cover) { seen = mix(seen, vec4(colour, 0.0), clamp(cover, 0.0, 1.0)); }

  /** The cabin behind a window: its colours, and in .a how much daylight falls in from the other side. */
  vec4 cabinBehind(vec3 from, vec3 along, float pixel, bool isBurnt) {
    from.y -= vCarOwn.y;
    float soft = pixel * 1.5 + 0.004;
    float leaning = along.z - 1.85 * along.y;
    float rising = along.z + 1.7 * along.y;
    float side = (sign(along.x) * 0.73 - from.x) / along.x;
    float end = along.y > 0.0 ? (1.37 - from.y) / along.y : (0.5 - from.y) / along.y;
    float ahead = leaning < 0.0 ? (-1.02 + (from.y - 0.95) * 1.85 - from.z) / leaning : 9.0;
    float behind = rising > 0.0 ? (1.75 - (from.y - 1.0) * 1.7 - from.z) / rising : 9.0;
    float reach = min(min(side, end), min(ahead < 0.02 ? 9.0 : ahead, behind < 0.02 ? 9.0 : behind));
    vec3 last = from + along * reach;
    vec3 cloth = isBurnt ? vec3(0.016, 0.01, 0.007) : fract(vCarOwn.x * 4.3) > 0.6 ? vec3(0.15, 0.115, 0.08) : vec3(0.026, 0.027, 0.03);

    bool isPost = reach == side && (abs(last.z - 0.3) < 0.05 || last.z > 1.22 + (1.0 - last.y) * 0.9 || last.z < -0.72 + (last.y - 0.95) * 1.7);
    bool isWindow = last.y > 0.985 && last.y < 1.34 && !isPost && reach < 8.0;
    vec4 seen = isWindow ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(cloth * (reach == end && along.y > 0.0 ? 2.2 : 0.4) * mix(0.35, 1.0, smoothstep(0.5, 1.2, last.y)), 0.0);
    if (reach == ahead && last.y < 0.985) seen = vec4(vec3(0.01), 0.0);

    float bench = (1.14 + (from.y - 0.6) * 0.26 - from.z) / (along.z - 0.26 * along.y);
    float seats = (0.3 + (from.y - 0.6) * 0.27 - from.z) / (along.z - 0.27 * along.y);
    float wheel = (-0.32 - (from.y - 0.88) * 0.5 - from.z) / (along.z + 0.5 * along.y);
    float dash = (0.925 - from.y) / along.y;
    vec3 there = from + along * bench;
    if (bench > 0.0 && bench < reach) {
      float shape = min(carBox(there.xy - vec2(0.0, 0.72), vec2(0.64, 0.27), 0.1), carBox(vec2(abs(there.x) - 0.36, there.y - 1.045), vec2(0.13, 0.07), 0.05));
      carLayer(seen, cloth * mix(0.35, 1.0, smoothstep(0.6, 1.05, there.y)), 0.5 - shape / soft);
    }
    for (int turn = 0; turn < 2; turn++) {
      bool isSeats = (turn == 0) == (seats > wheel);
      if (isSeats && seats > 0.0 && seats < reach) {
        there = from + along * seats;
        vec2 on = vec2(abs(there.x) - 0.37, there.y);
        float shape = min(carBox(on - vec2(0.0, 0.76), vec2(0.235, 0.27), 0.11), carBox(on - vec2(0.0, 1.125), vec2(0.13, 0.08), 0.055));
        shape = min(shape, carBox(on - vec2(0.0, 1.03), vec2(0.045, 0.06), 0.01));
        if (isBurnt) shape = max(shape, 0.022 - abs(shape + 0.022));
        carLayer(seen, cloth * mix(0.45, 1.25, smoothstep(0.6, 1.15, there.y)), 0.5 - shape / soft);
      }
      if (!isSeats && wheel > 0.0 && wheel < reach) {
        there = from + along * wheel;
        vec2 on = (there.xy - vec2(-0.37, 0.88)) * vec2(1.0, 1.12);
        float ring = abs(length(on) - 0.18) - 0.013;
        ring = min(ring, max(carBox(on + vec2(0.0, 0.02), vec2(0.17, 0.022), 0.01), length(on) - 0.18));
        carLayer(seen, vec3(0.011), 0.5 - min(ring, length(on) - 0.058) / soft);
      }
    }
    if (along.y < 0.0 && dash > 0.0 && dash < reach) {
      there = from + along * dash;
      float front = max(there.z + 0.44, -0.2 - there.z - 1.0);
      carLayer(seen, vec3(0.017), 0.5 - front / soft);
    }
    return seen;
  }

  /** Lines that run out from where a stone or a head hit the glass, and rings between them. */
  float shattered(vec2 from, float pixel) {
    float away = length(from) + 1e-4;
    float turn = atan(from.y, from.x) / 6.2832 * 23.0 + (carNoise(vec2(away * 0.7, 0.3)) - 0.5) * 2.2;
    float spoke = abs(fract(turn) - 0.5) / 23.0 * 6.2832 * away;
    float ring = away * 11.0 + carNoise(vec2(floor(turn) * 0.137, 0.71)) * 5.0;
    float rings = abs(fract(ring) - 0.5) / 11.0;
    float width = 0.0011 + pixel * 0.5;
    float lines = (1.0 - smoothstep(0.0, width, spoke)) * smoothstep(0.95, 0.35, away) + (1.0 - smoothstep(0.0, width, rings)) * smoothstep(0.55, 0.1, away);
    return clamp(lines * min(1.0, 0.004 / pixel) + 0.55 * smoothstep(0.1, 0.02, away), 0.0, 1.0);
  }

  CarFinish carGlass(vec3 along, float upward, float pixel) {
    vec2 size = vColor.xy;
    float kind = vColor.z;
    bool isGone = vCar.w > 1.5;
    vec4 seen = cabinBehind(vCarPlace, along, pixel, vCar.w > 2.5);
    CarFinish pane = CarFinish(seen.rgb, vec3(0.0), 0.045, 0.0, 0.085, vec2(0.0), seen.a * 0.5);
    if (isGone) return CarFinish(seen.rgb * 1.6, vec3(0.0), 1.0, 0.0, 0.0, vec2(0.0), seen.a * 0.8);

    vec2 edge = (0.5 - abs(vCar.xy - 0.5)) * size;
    float corner = 0.055;
    float inside = max(edge.x, edge.y) < corner || (edge.x < corner && edge.y < corner) ? corner - length(max(corner - edge, 0.0)) : min(edge.x, edge.y);
    float border = kind > 0.5 ? 0.034 : 0.007;
    vec2 dots = fract(vCar.xy * size / 0.0085) - 0.5;
    float fading = border + 0.02 * step(0.5, kind) * smoothstep(0.42, 0.1, length(dots));
    float print = clamp((mix(border, fading, step(pixel, 0.003)) - inside) / pixel + 0.5, 0.0, 1.0);
    if (kind > 1.5) {
      float wire = abs(fract(vCar.y * size.y / 0.034) - 0.5) * 0.034;
      print = max(print, 0.75 * clamp((0.0009 - wire) / pixel + 0.5, 0.0, 1.0) * min(1.0, 0.002 / pixel));
    }
    vec2 spot = vCar.xy * size;
    float shade = 0.0;
    float film = 0.06 + 0.2 * carDust * smoothstep(0.35, 0.65, carNoise(carSpot() / 1.1));
    if (kind > 0.5 && kind < 1.5) {
      shade = smoothstep(0.76, 0.98, vCar.y) * 0.75;
      vec2 pivots = vec2(size.x * 0.5 - 0.47, size.x * 0.5 + 0.1);
      vec2 reach = vec2(length(spot - vec2(pivots.x, -0.03)), length(spot - vec2(pivots.y, -0.03)));
      film *= 1.0 - 0.75 * max(smoothstep(0.012, 0.0, abs(reach.x - 0.36) - 0.24), smoothstep(0.012, 0.0, abs(reach.y - 0.36) - 0.24));
      float wiper = min(carBar(spot, vec2(pivots.x + 0.03, 0.05), vec2(pivots.x + 0.54, 0.075)), carBar(spot, vec2(pivots.y + 0.03, 0.05), vec2(pivots.y + 0.54, 0.075)));
      print = max(print, clamp((0.0065 - wiper) / pixel + 0.5, 0.0, 1.0));
    }
    film *= 1.0 - uWetness;
    pane.colour = mix(pane.colour * (1.0 - shade), vec3(0.2, 0.18, 0.15), film);
    pane.colour = mix(pane.colour, vec3(0.006), print);
    pane.open *= (1.0 - print) * (1.0 - film) * (1.0 - shade);
    pane.rough = mix(pane.rough, 0.4, film);
    if (vCar.w > 0.5) {
      float lines = shattered((vCar.xy - vec2(0.62, 0.45)) * size, pixel);
      pane.colour = mix(pane.colour, vec3(0.42, 0.46, 0.46), lines);
      pane.open *= 1.0 - lines;
      pane.rough = mix(0.07, 0.5, lines);
      pane.slope = carSlope(carRise(vCar.xy * size, 0.5) * 0.012 * size, vCar.xy);
    }
    return pane;
  }

  /** The black frame round a lens with rounded corners, from 1 on the lens to 0 on the frame. */
  float carLens(float pixel) { return clamp((-carBox(vCar.xy, vColor.xy, 0.03) - 0.007) / pixel + 0.5, 0.0, 1.0); }

  /** Bowls and bulbs behind the lens of a headlamp. */
  CarFinish carHeadlamp(vec3 ray, float lit, float pixel) {
    vec3 half_ = vColor.xyz;
    vec2 at = vCar.xy + ray.xy / max(ray.z, 0.12) * half_.z;
    CarFinish lamp = CarFinish(vec3(0.03), vec3(0.0), 0.04, 0.0, 0.075, vec2(0.0), 0.0);
    float radius = min(half_.y * 0.92, 0.072);
    vec2 bowl = vec2(abs(at.x + 0.012) - half_.x * 0.44, at.y) / radius;
    float away = length(bowl);
    vec3 thrown = reflect(ray, normalize(vec3(-bowl * 1.2, -1.0)));
    float chrome = mix(0.05, 0.85, smoothstep(-0.25, 0.45, thrown.y)) * (0.9 + 0.1 * sin(away * 26.0));
    lamp.colour = vec3(chrome) * smoothstep(1.02, 0.9, away) + vec3(0.09) * smoothstep(0.98, 1.06, away) * step(abs(at.y), half_.y) * smoothstep(-0.02, 0.03, at.y + half_.y * 0.3);
    lamp.colour = mix(lamp.colour, vec3(0.9), smoothstep(0.24, 0.17, away));
    float amber = smoothstep(0.76, 0.8, at.x / half_.x);
    lamp.colour = mix(lamp.colour, vec3(0.42, 0.13, 0.015) * (0.75 + 0.25 * sin(at.y * 900.0) * min(1.0, 0.002 / pixel)), amber);
    float lens = carLens(pixel);
    if (vCar.w > 0.5) return CarFinish((vec3(0.012) + 0.1 * chrome * step(away, 0.9)) * lens, vec3(0.0), 0.8, 0.0, 0.01, vec2(0.0), 0.0);
    lamp.glow = vec3(1.0, 0.9, 0.72) * lit * lens * (0.05 + 0.34 * smoothstep(1.0, 0.7, away) + 2.6 * exp(-away * away * 9.0)) * (1.0 - amber);
    lamp.colour = mix(vec3(0.008), lamp.colour, lens);
    return lamp;
  }

  /** Chambers of ribbed red, clear and amber plastic. */
  CarFinish carTailLamp(vec3 ray, float lit, float pixel) {
    vec3 half_ = vColor.xyz;
    vec2 at = vCar.xy + ray.xy / max(-ray.z, 0.2) * 0.022;
    vec2 share = at / half_.xy;
    float prism = 0.78 + 0.3 * sin(vCar.x * 1300.0) * min(1.0, 0.0016 / pixel);
    float radius = min(half_.x, half_.y) * 0.62;
    vec2 bowls = vec2(abs(at.x + half_.x * 0.08) - half_.x * 0.46, at.y - half_.y * 0.3);
    float bowl = length(bowls) / radius;
    vec3 colour = vec3(0.23, 0.006, 0.005) * (0.3 + 0.9 * smoothstep(1.0, 0.1, bowl) + 0.7 * smoothstep(0.09, 0.0, abs(bowl - 0.96)));
    bool isLow = share.y < -0.42;
    if (isLow) colour = share.x > 0.1 ? vec3(0.3, 0.085, 0.01) : vec3(0.33, 0.32, 0.31);
    float seam = min(abs(share.y + 0.42) * half_.y, isLow ? abs(share.x - 0.1) * half_.x : 1.0);
    float lens = carLens(pixel);
    colour *= prism * lens * mix(0.12, 1.0, smoothstep(0.001, 0.003 + pixel, seam));
    if (vCar.w > 0.5) return CarFinish(colour * 0.12, vec3(0.0), 0.8, 0.0, 0.01, vec2(0.0), 0.0);
    vec3 glow = isLow ? vec3(0.0) : vec3(1.0, 0.045, 0.025) * lit * prism * lens * (0.08 + 0.7 * smoothstep(1.1, 0.1, bowl));
    return CarFinish(colour, glow, 0.05, 0.0, 0.06, vec2(0.0), 0.0);
  }

  CarFinish carGrille(vec3 ray, float pixel) {
    float depth = ray.y / max(abs(ray.z), 0.15);
    float bar = abs(fract(vCar.y / 0.027) - 0.5) * 0.027;
    float deeper = abs(fract((vCar.y + depth * 0.03) / 0.027) - 0.5) * 0.027;
    float cover = clamp((0.0046 - bar) / pixel + 0.5, 0.0, 1.0);
    float shaded = smoothstep(0.012, 0.004, deeper) * 0.02;
    return CarFinish(mix(vec3(shaded), vec3(0.03), cover), vec3(0.0), mix(1.0, 0.28, cover), 0.0, 0.05 * cover, vec2(0.0), 0.0);
  }

  float carDot(int glyph, ivec2 at) { return any(lessThan(at, ivec2(0))) || at.x > 4 || at.y > 5 ? 0.0 : float((CAR_GLYPHS[glyph] >> (29 - at.y * 5 - at.x)) & 1); }

  CarFinish carPlate(float pixel) {
    vec2 at = vCar.xy * vec2(0.52, 0.11);
    vec2 cell = vec2((at.x - 0.035) / 0.0565, (at.y - 0.02) / 0.07);
    int place = int(floor(cell.x));
    float ink = 0.0;
    if (place >= 0 && place < 8 && place != 3 && abs(cell.y - 0.5) < 0.6) {
      int glyph = int(fract(vCarOwn.x * 91.7 + float(place) * (0.618 + vCarOwn.x)) * (place < 3 ? 6.0 : 10.0)) + (place < 3 ? 10 : 0);
      vec2 dots = vec2(fract(cell.x) * 6.2, (1.0 - cell.y) * 6.0) - 0.5;
      ivec2 dot_ = ivec2(floor(dots));
      vec2 part = dots - floor(dots);
      float above = mix(carDot(glyph, dot_), carDot(glyph, dot_ + ivec2(1, 0)), part.x);
      float below = mix(carDot(glyph, dot_ + ivec2(0, 1)), carDot(glyph, dot_ + ivec2(1, 1)), part.x);
      float soft = 0.08 + 60.0 * pixel;
      ink = mix(smoothstep(0.45 - soft, 0.45 + soft, mix(above, below, part.y)), 0.42, smoothstep(0.004, 0.012, pixel));
    }
    float frame = 1.0 - smoothstep(0.0025, 0.0035 + pixel, min(min(at.x, 0.52 - at.x), min(at.y, 0.11 - at.y)));
    vec3 colour = mix(vec3(0.4, 0.39, 0.355), vec3(0.015, 0.02, 0.05), max(ink, frame));
    colour = mix(colour, vec3(0.082, 0.068, 0.052), 0.25 + 0.4 * smoothstep(0.4, 0.65, carNoise(at * 2.1 + vCarOwn.x)));
    return CarFinish(colour, vec3(0.0), 0.42, 0.0, 0.04, vec2(0.0), 0.0);
  }`;

const FINISH = /* glsl */ `
  int carPart = int(vCar.z + 0.5);
  vec2 carStep = fwidth(vCar.xy);
  if (carPart > 0) {
    normal = nonPerturbedNormal;
    vec3 carSight = normalize(vViewPosition);
    vec3 carAlong = normalize(vCarRay);
    vec3 carOutward = vec3(vCarPlace.x < 0.0 ? -carAlong.x : carAlong.x, carAlong.yz);
    float carFacing = abs(dot(normal, carSight));
    float carUpward = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float carPixel = max(length(dFdx(vViewPosition)) + length(dFdy(vViewPosition)), 1e-4) * 0.6;
    float carLit = carPower < 0.0 ? -carPower * step(fract(carClock * 1.3 + vCarOwn.x), 0.5) : carPower;
    CarFinish skin = CarFinish(vColor.rgb, vec3(0.0), vCar.x, vCar.y, 0.04, vec2(0.0), 0.0);
    bool isPaint = carPart == ${PARTS.panel} || carPart == ${PARTS.deck};
    if (isPaint && vCar.w > 1.5) skin = carCharred(carPart == ${PARTS.deck});
    else if (isPaint) skin = carPanel(vColor.rgb, carPart == ${PARTS.deck}, carFacing, carUpward, carPixel);
    else if (carPart == ${PARTS.glass}) skin = carGlass(carAlong, carUpward, carPixel);
    else if (carPart == ${PARTS.headlamp}) skin = carHeadlamp(carOutward, carLit, carPixel);
    else if (carPart == ${PARTS.tailLamp}) skin = carTailLamp(carOutward, carLit, carPixel);
    else if (carPart == ${PARTS.grille}) skin = carGrille(carAlong, carPixel);
    else if (carPart == ${PARTS.plate}) skin = carPlate(carPixel);
    else {
      float splashed = 1.0 - smoothstep(0.1, 0.55, vCarPlace.y);
      skin.colour = mix(skin.colour, vec3(0.115, 0.095, 0.073), splashed * 0.5 * carNoise(carSpot() / 0.6));
      skin.rough = mix(skin.rough, min(skin.rough, 0.3), uWetness * 0.5);
    }
    if (uWetness > 0.0 && carPart != ${PARTS.grille} && carPixel < 0.004) {
      vec2 rained = abs(carUpward) > 0.6 ? vCarPlace.xz : vec2(vCarPlace.x + vCarPlace.z, vCarPlace.y * 0.55);
      float drops = smoothstep(0.54, 0.62, carNoise(rained / 0.13)) * smoothstep(0.004, 0.002, carPixel);
      skin.slope += carSlope(carRise(rained, 0.13) * 0.006 * uWetness * drops, rained);
    }
    diffuseColor.rgb = skin.colour;
    roughnessFactor = skin.rough;
    metalnessFactor = skin.metal;
    totalEmissiveRadiance = skin.glow;
    carMirror = skin.mirror;
    normal = carTilt(normal, skin.slope);
    #ifdef USE_ENVMAP
      if (skin.open > 0.0) carDaylight = skin.open * getIBLRadiance(carSight, normalize(cross(carSight, vec3(0.31, 0.9, 0.2))), 0.22);
    #endif
  }`;

const VERTEX_PARS = /* glsl */ `
  varying vec4 vCar;
  varying vec3 vCarPlace;
  varying vec3 vCarRay;
  flat varying vec3 vCarOwn;
  /** The eye as seen from a car that stands at \`stand\`, in the car's own metres. */
  vec3 carEye(mat4 stand) { return (cameraPosition - stand[3].xyz) * mat3(stand) / dot(stand[0].xyz, stand[0].xyz); }`;

/**
 * Draws the parts of cars into a standard material whose shaders know uNoise and uWetness. `vertex` is GLSL that sets
 * vCar (its place on the finish, the part and how worn it is), vCarPlace, vCarRay (from the eye to there) and vCarOwn
 * (a number of its own from 0 to 1, how much higher its cabin stands). `values` defines carDust, carPower and carClock.
 */
export function drawCars(shader, { vertex, values, ready = '' }) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>\n${vertex}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${values}\n${PARS}`)
    .replace('#include <lights_physical_fragment>', `${FINISH}\n${ready}\n#include <lights_physical_fragment>\nif (carPart > 0) material.specularColor = mix(vec3(carMirror), diffuseColor.rgb, metalnessFactor);`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular += carDaylight;');
}
