/** Size in metres of the room behind a shop window; every picture below shows this much. */
export const SHOP_WIDTH = 9.6;
export const SHOP_HEIGHT = 3.1;

const PACKETS = ['#c9b58b', '#a83a28', '#2f5d7c', '#6b7f35', '#d08a2a', '#e6dcc4', '#7a2f4a', '#3b7f78'];
const BOOK_SPINES = ['#7a2a22', '#23405e', '#335a3c', '#b08a45', '#5a3a5e', '#d2c5a4', '#2b2b30', '#96512c'];
const MEDICINES = ['#e9ece8', '#d5e3e4', '#7fb3b0', '#c2553d', '#e6d9a8', '#5a7fa8', '#8a4a20'];
const CLOTH = ['#2b3245', '#6e2130', '#8d8573', '#c9bda2', '#3f4b3a', '#a5522e', '#1f1f24', '#6f7d92', '#b8923f'];
const BREAD = ['#b8752f', '#c98d45', '#99581f', '#d9a860'];
const PETALS = ['#d8455a', '#f0b8c4', '#f4e6d0', '#e9a92c', '#8d5bb0', '#e2662e', '#fff4f0'];
const LEAVES = ['#2f5a2c', '#47763a', '#68904a', '#23472c'];
const FRUIT = ['#d8432c', '#e98a24', '#e8c23a', '#79a13a', '#6c2f55', '#b9cf63'];
const LAMPSHADES = ['#ffe2a6', '#ffcf80', '#fff0cc', '#f7a95e'];

/** Metres; narrower things get a plain shaded side, which is much quicker to paint than a gradient. */
const SMALL = 0.3;

const DARK_WOOD = '#3a2618';
const WOOD = '#74502f';
const PALE_WOOD = '#a67d4e';
const ENAMEL = '#dcdad2';
const STEEL = '#8d9294';
const IRON = '#26282a';

/** Draws in metres from the left and up from the floor, with light falling from the upper left. */
function createBrush(context, random) {
  const between = (low, high) => low + random() * (high - low);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const down = (up) => SHOP_HEIGHT - up;

  const box = (x, low, width, height, paint, round = 0) => {
    context.beginPath();
    context.roundRect(x, down(low + height), width, height, Math.min(round, width / 2, height / 2));
    context.fillStyle = paint;
    context.fill();
    if (width < SMALL) {
      context.fillStyle = 'rgba(0, 0, 0, 0.24)';
      context.fillRect(x + width * 0.62, down(low + height) + round * 0.5, width * 0.38, height - round);
      return;
    }
    const light = context.createLinearGradient(x, 0, x + width, 0);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    light.addColorStop(0.35, 'rgba(0, 0, 0, 0)');
    light.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    context.fillStyle = light;
    context.fill();
  };
  const oval = (x, up, across, tall, paint, turn = 0) => {
    context.beginPath();
    context.ellipse(x, down(up), across, tall, turn, 0, Math.PI * 2);
    context.fillStyle = paint;
    context.fill();
  };
  const ball = (x, up, radius, paint) => {
    oval(x, up, radius, radius, paint);
    oval(x + radius * 0.12, up - radius * 0.3, radius * 0.8, radius * 0.62, 'rgba(0, 0, 0, 0.2)');
    oval(x - radius * 0.3, up + radius * 0.35, radius * 0.28, radius * 0.22, 'rgba(255, 255, 255, 0.45)');
  };
  const shape = (points, paint) => {
    context.beginPath();
    for (const [x, up] of points) context.lineTo(x, down(up));
    context.closePath();
    context.fillStyle = paint;
    context.fill();
  };
  const line = (points, width, paint) => {
    context.beginPath();
    for (const [x, up] of points) context.lineTo(x, down(up));
    context.lineWidth = width;
    context.lineCap = context.lineJoin = 'round';
    context.strokeStyle = paint;
    context.stroke();
  };
  const ring = (x, up, radius, width, paint) => {
    context.beginPath();
    context.arc(x, down(up), radius, 0, Math.PI * 2);
    context.lineWidth = width;
    context.strokeStyle = paint;
    context.stroke();
  };
  const glow = (x, up, radius, strength) => {
    const light = context.createRadialGradient(x, down(up), 0, x, down(up), radius);
    light.addColorStop(0, `rgba(255, 226, 165, ${strength})`);
    light.addColorStop(1, 'rgba(255, 226, 165, 0)');
    context.fillStyle = light;
    context.fillRect(x - radius, down(up) - radius, radius * 2, radius * 2);
  };
  const wall = (paint, skirting = DARK_WOOD) => {
    context.fillStyle = paint;
    context.fillRect(0, 0, SHOP_WIDTH, SHOP_HEIGHT);
    const dusk = context.createLinearGradient(0, 0, 0, SHOP_HEIGHT);
    dusk.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
    dusk.addColorStop(0.3, 'rgba(0, 0, 0, 0)');
    dusk.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
    context.fillStyle = dusk;
    context.fillRect(0, 0, SHOP_WIDTH, SHOP_HEIGHT);
    box(0, 0, SHOP_WIDTH, 0.14, skirting);
  };
  return { between, pick, box, oval, ball, shape, line, ring, glow, wall };
}

/** Fills one shelf after another; `put(x, low, room)` draws one kind of thing and returns the width it took. */
function fillShelves(brush, { from = 0.1, to = SHOP_WIDTH - 0.1, levels, wood = WOOD, back = '#2a1d14', bay = 1.55 }, put) {
  const [low, high] = [levels[0], levels.at(-1)];
  brush.box(from, low, to - from, high - low, back);
  for (let i = 0; i < levels.length - 1; i++) {
    const room = levels[i + 1] - levels[i] - 0.05;
    for (let x = from + 0.06; x < to - 0.3;) x += put(x, levels[i] + 0.03, room);
    brush.box(from, levels[i + 1] - 0.09, to - from, 0.07, 'rgba(0, 0, 0, 0.4)');
  }
  for (const level of levels) brush.box(from, level - 0.02, to - from, 0.05, wood);
  const bays = Math.round((to - from) / bay);
  for (let i = 0; i <= bays; i++) brush.box(from + ((to - from) * i) / bays - 0.03, 0, 0.06, high + 0.03, wood);
}

const LEVELS = [0.2, 0.62, 1.04, 1.44, 1.84, 2.24, 2.6];

const packets = (brush) => (x, low, room) => {
  const [width, height, count] = [brush.between(0.09, 0.2), room * brush.between(0.5, 0.92), Math.floor(brush.between(2, 6))];
  const [paint, label] = [brush.pick(PACKETS), brush.pick(PACKETS)];
  const isTin = brush.between(0, 1) < 0.4;
  for (let i = 0; i < count; i++) {
    const at = x + i * (width + 0.012);
    brush.box(at, low, width, height, paint, isTin ? 0.03 : 0);
    brush.box(at + (isTin ? 0 : width * 0.15), low + height * 0.3, width * (isTin ? 1 : 0.7), height * 0.36, label);
  }
  return count * (width + 0.012) + brush.between(0.01, 0.14);
};

const books = (brush) => (x, low, room) => {
  if (brush.between(0, 1) < 0.06) {
    for (let i = 0; i < 4; i++) brush.box(x + brush.between(0, 0.03), low + i * 0.055, 0.27, 0.05, brush.pick(BOOK_SPINES));
    return 0.34;
  }
  const [width, height] = [brush.between(0.026, 0.062), room * brush.between(0.62, 0.95)];
  brush.box(x, low, width, height, brush.pick(BOOK_SPINES));
  brush.box(x + 0.006, low + height * 0.72, width - 0.012, 0.016, '#d8bd78');
  return width + 0.004;
};

const bottle = (brush, x, low, width, height, paint) => {
  brush.box(x, low, width, height * 0.66, paint, width * 0.3);
  brush.box(x + width * 0.33, low + height * 0.6, width * 0.34, height * 0.4, paint);
  brush.box(x + width * 0.08, low + height * 0.16, width * 0.84, height * 0.28, '#e8e0c8');
};

const bottles = (brush) => (x, low, room) => {
  const [width, height, count] = [brush.between(0.07, 0.12), room * brush.between(0.55, 0.95), Math.floor(brush.between(2, 6))];
  const paint = brush.pick(MEDICINES);
  const isBoxed = brush.between(0, 1) < 0.35;
  for (let i = 0; i < count; i++) {
    if (isBoxed) brush.box(x + i * width * 1.1, low, width, height * 0.7, paint);
    else bottle(brush, x + i * width * 1.1, low, width, height, paint);
  }
  return count * width * 1.1 + brush.between(0.02, 0.12);
};

const garmentRail = (brush, from, to, up, length) => {
  for (let x = from + 0.08; x < to - 0.12;) {
    const [width, drop] = [brush.between(0.07, 0.15), length * brush.between(0.72, 1)];
    brush.box(x, up - 0.07 - drop, width, drop, brush.pick(CLOTH), 0.03);
    brush.line([[x + width / 2, up - 0.07], [x + width / 2, up]], 0.012, STEEL);
    x += width * brush.between(0.85, 1.25);
  }
  brush.line([[from, up], [to, up]], 0.035, STEEL);
};

const loaf = (brush, x, low, width, height) => {
  const crust = brush.pick(BREAD);
  brush.oval(x + width / 2, low + height * 0.45, width / 2, height / 2, crust);
  brush.oval(x + width / 2, low + height * 0.28, width * 0.45, height * 0.28, 'rgba(50, 20, 0, 0.32)');
  for (const share of [0.32, 0.5, 0.68]) brush.line([[x + width * share - 0.02, low + height * 0.55], [x + width * share + 0.02, low + height * 0.85]], 0.014, '#eccf98');
};

const leafCluster = (brush, x, up, spread, count) => {
  for (let i = 0; i < count; i++) {
    const [turn, reach] = [brush.between(0, Math.PI * 2), spread * Math.sqrt(brush.between(0, 1))];
    brush.oval(x + Math.cos(turn) * reach, up + Math.sin(turn) * reach, brush.between(0.05, 0.12), brush.between(0.02, 0.045), brush.pick(LEAVES), -turn);
  }
};

const pendant = (brush, x, up, paint = IRON) => {
  brush.line([[x, SHOP_HEIGHT], [x, up + 0.18]], 0.014, IRON);
  brush.glow(x, up - 0.06, 0.55, 0.5);
  brush.shape([[x - 0.06, up + 0.2], [x + 0.06, up + 0.2], [x + 0.21, up], [x - 0.21, up]], paint);
  brush.oval(x, up, 0.17, 0.05, '#fff3cf');
};

const framed = (brush, x, low, width, height) => {
  brush.box(x, low, width, height, IRON);
  const [sky, land] = brush.pick([['#7fb4c9', '#2c6a7c'], ['#eec27a', '#a24f2c'], ['#b9d3cf', '#4d7a4a'], ['#e7dcc0', '#24446a'], ['#d9694a', '#4a2340']]);
  const [left, foot, w, h] = [x + 0.03, low + 0.03, width - 0.06, height - 0.06];
  brush.box(left, foot, w, h, sky);
  brush.shape([[left, foot], [left, foot + h * 0.35], [left + w * 0.3, foot + h * 0.55], [left + w * 0.6, foot + h * 0.3], [left + w, foot + h * 0.5], [left + w, foot]], land);
  brush.oval(left + w * 0.7, foot + h * 0.76, h * 0.09, h * 0.09, '#fff2d2');
};

/** What stands along the walls. */
const WALLS = {
  groceries(brush) {
    brush.wall('#8c8468');
    fillShelves(brush, { levels: LEVELS, wood: ENAMEL, back: '#57503f' }, packets(brush));
  },
  books(brush) {
    brush.wall('#5b4632');
    fillShelves(brush, { levels: LEVELS, wood: DARK_WOOD }, books(brush));
  },
  bottles(brush) {
    brush.wall('#a9b3a6');
    fillShelves(brush, { levels: [0.95, 1.3, 1.62, 1.94, 2.26, 2.58], wood: PALE_WOOD, back: '#4c5049', bay: 1.9 }, bottles(brush));
    brush.box(0.1, 0, SHOP_WIDTH - 0.2, 0.92, WOOD);
    for (let x = 0.2; x < SHOP_WIDTH - 0.5; x += 0.47) {
      for (const low of [0.12, 0.38, 0.64]) {
        brush.box(x, low, 0.42, 0.22, PALE_WOOD);
        brush.ball(x + 0.21, low + 0.11, 0.022, '#d8c48a');
      }
    }
  },
  clothes(brush) {
    brush.wall('#a3937a');
    for (const [from, to, isLong] of [[0.3, 2.9, false], [3.3, 6.1, true], [6.5, 9.3, false]]) {
      brush.box(from - 0.1, 0.1, to - from + 0.2, 2.5, '#4b3c2f');
      if (isLong) garmentRail(brush, from, to, 2.15, 1.5);
      else for (const up of [2.15, 1.15]) garmentRail(brush, from, to, up, 0.82);
      brush.box(from - 0.1, 2.24, to - from + 0.2, 0.04, WOOD);
      for (let x = from; x < to - 0.3; x += 0.44) for (let i = 0; i < 4; i++) brush.box(x, 2.28 + i * 0.065, 0.36, 0.06, brush.pick(CLOTH), 0.02);
    }
  },
  kitchen(brush) {
    brush.wall('#a8643e');
    brush.box(0, 0, SHOP_WIDTH, 1.55, '#cfc9b8');
    for (let up = 0.15; up < 1.55; up += 0.14) brush.line([[0, up], [SHOP_WIDTH, up]], 0.01, 'rgba(60, 50, 40, 0.35)');
    for (const x of [0.6, 3.1, 7.2]) {
      brush.box(x, 1.72, 1.9, 0.95, DARK_WOOD);
      brush.box(x + 0.05, 1.77, 1.8, 0.85, '#1c2422');
      for (let row = 0; row < 6; row++) brush.line([[x + 0.16, 2.48 - row * 0.12], [x + 0.16 + brush.between(0.5, 1), 2.48 - row * 0.12]], 0.026, '#cfd2c4');
      for (let row = 1; row < 6; row++) brush.line([[x + 1.46, 2.48 - row * 0.12], [x + 1.64, 2.48 - row * 0.12]], 0.026, '#e2b75e');
    }
    brush.box(5.3, 1.05, 1.6, 1.3, '#f1d9a0');
    brush.box(5.3, 1.05, 1.6, 0.2, STEEL);
    for (const x of [5.5, 5.85, 6.2, 6.5]) brush.oval(x, 2.1, 0.12, 0.09, IRON);
    brush.box(0.3, 0, 4.6, 1.02, '#3d2a1d');
    brush.box(0.2, 1.02, 4.8, 0.07, PALE_WOOD);
    brush.box(1.1, 1.09, 0.85, 0.5, STEEL, 0.06);
    for (const x of [1.3, 1.7]) brush.box(x, 1.12, 0.12, 0.22, IRON);
    for (let x = 2.3; x < 4.6; x += 0.17) brush.box(x, 1.09, 0.11, brush.between(0.1, 0.26), brush.pick(['#e8e2d2', '#c9c2b0', '#6d2f20', '#31493c']), 0.02);
  },
  bakery(brush) {
    brush.wall('#c9ab7d');
    fillShelves(brush, { levels: [0.9, 1.36, 1.8, 2.22, 2.6], wood: PALE_WOOD, back: '#7a5634', bay: 1.9 }, (x, low, room) => {
      const [width, height] = [brush.between(0.2, 0.46), room * brush.between(0.5, 0.75)];
      loaf(brush, x, low, width, height);
      return width * 0.92;
    });
    brush.box(0.1, 0, SHOP_WIDTH - 0.2, 0.88, '#e0d3b8');
  },
  tools(brush) {
    brush.wall('#7d7a6a');
    brush.box(0.15, 1, SHOP_WIDTH - 0.3, 1.65, '#b08c5a');
    for (let x = 0.4; x < SHOP_WIDTH - 0.4; x += brush.between(0.3, 0.44)) {
      for (const up of [2.45, 1.72]) {
        const paint = brush.pick(['#a9542a', '#33363a', '#8d9294', '#b22f22', '#d29a2a']);
        const draw = brush.between(0, 1);
        if (draw < 0.4) {
          brush.line([[x, up], [x, up - 0.26]], 0.035, IRON);
          brush.ball(x, up - 0.38, 0.14, paint);
        } else if (draw < 0.7) {
          brush.line([[x, up], [x, up - 0.42]], 0.045, WOOD);
          brush.box(x - 0.11, up - 0.04, 0.22, 0.08, STEEL);
        } else {
          brush.ring(x, up - 0.17, 0.12, 0.04, paint);
          brush.line([[x, up - 0.3], [x, up - 0.55]], 0.04, paint);
        }
      }
    }
    brush.box(0.15, 0, SHOP_WIDTH - 0.3, 0.95, '#46525a');
    for (let x = 0.25; x < SHOP_WIDTH - 0.5; x += 0.38) {
      for (const low of [0.14, 0.4, 0.66]) {
        brush.box(x, low, 0.34, 0.22, '#71808a');
        brush.box(x + 0.1, low + 0.1, 0.14, 0.05, '#dcd6c4');
      }
    }
  },
  washers(brush) {
    brush.wall('#9fc0c4');
    for (let x = 0.2; x < SHOP_WIDTH - 0.9; x += 0.94) {
      for (const low of [0.06, 1.12]) {
        brush.box(x, low, 0.88, 1.02, ENAMEL, 0.04);
        brush.box(x + 0.06, low + 0.86, 0.76, 0.1, '#5d7480');
        brush.ball(x + 0.72, low + 0.91, 0.028, '#f0b64a');
        brush.oval(x + 0.44, low + 0.44, 0.31, 0.31, STEEL);
        brush.oval(x + 0.44, low + 0.44, 0.25, 0.25, '#1d2a31');
        brush.oval(x + 0.44, low + 0.34, 0.2, 0.12, brush.pick(CLOTH));
        brush.line([[x + 0.3, low + 0.58], [x + 0.42, low + 0.63]], 0.03, 'rgba(255, 255, 255, 0.6)');
      }
    }
    brush.box(0, 2.3, SHOP_WIDTH, 0.22, '#2f7fa3');
  },
  mirrors(brush) {
    brush.wall('#8c2f2f');
    brush.box(0, 0, SHOP_WIDTH, 0.95, '#d9d2c0');
    for (let x = 0.5; x < SHOP_WIDTH - 1.5; x += 1.9) {
      brush.box(x, 1.12, 1.3, 1.35, PALE_WOOD, 0.05);
      brush.box(x + 0.07, 1.19, 1.16, 1.21, '#a9bcc0');
      brush.shape([[x + 0.2, 1.19], [x + 0.55, 1.19], [x + 1.1, 2.4], [x + 0.75, 2.4]], 'rgba(255, 255, 255, 0.35)');
      for (const up of [1.3, 1.65, 2, 2.3]) {
        for (const side of [0.03, 1.27]) {
          brush.glow(x + side, up, 0.2, 0.5);
          brush.ball(x + side, up, 0.035, '#fff3cf');
        }
      }
      brush.box(x - 0.15, 0.92, 1.6, 0.07, DARK_WOOD);
      for (let at = x; at < x + 1.2; at += 0.15) bottle(brush, at, 0.99, 0.08, brush.between(0.16, 0.3), brush.pick(MEDICINES));
    }
  },
  spectacles(brush) {
    brush.wall('#c9d3d6');
    for (const from of [0.4, 2.7, 5, 7.3]) {
      brush.box(from, 0.85, 1.9, 1.75, '#eef0ec', 0.04);
      for (let up = 1.05; up < 2.5; up += 0.24) {
        brush.box(from + 0.06, up - 0.07, 1.78, 0.02, STEEL);
        for (let x = from + 0.2; x < from + 1.75; x += 0.29) {
          const frame = brush.pick(['#1c1d20', '#7a3a1c', '#8c2030', '#2c4a7a']);
          for (const side of [-0.052, 0.052]) brush.ring(x + side, up, 0.042, 0.018, frame);
          brush.line([[x - 0.012, up + 0.01], [x + 0.012, up + 0.01]], 0.014, frame);
        }
      }
      brush.box(from, 0, 1.9, 0.8, '#5d7686');
    }
  },
  plants(brush) {
    brush.wall('#6f7f66');
    for (const up of [0.75, 1.35, 1.95]) {
      brush.box(0.1, up, SHOP_WIDTH - 0.2, 0.05, PALE_WOOD);
      for (let x = 0.35; x < SHOP_WIDTH - 0.3; x += brush.between(0.38, 0.6)) {
        leafCluster(brush, x, up + 0.36, brush.between(0.16, 0.27), 34);
        brush.box(x - 0.1, up + 0.05, 0.2, 0.18, brush.pick(['#a5522e', '#d8d0bd', '#3b5a62']), 0.03);
      }
    }
    for (let x = 0.4; x < SHOP_WIDTH; x += 0.7) leafCluster(brush, x, 2.75, 0.3, 26);
  },
  posters(brush) {
    brush.wall('#d3c8ad');
    for (let x = 0.3; x < SHOP_WIDTH - 0.9;) {
      const width = brush.between(0.65, 1.1);
      framed(brush, x, 1.95, width, 0.7);
      framed(brush, x, 1.08, width, 0.78);
      x += width + 0.14;
    }
    for (const x of [1, 4, 7]) {
      brush.box(x, 0, 1.8, 0.78, WOOD);
      brush.box(x - 0.08, 0.78, 1.96, 0.06, PALE_WOOD);
      brush.box(x + 0.3, 0.84, 0.44, 0.34, IRON, 0.03);
      for (let i = 0; i < 4; i++) brush.box(x + 1.1, 0.84 + i * 0.03, 0.4, 0.028, brush.pick(PACKETS));
    }
  },
  lamps(brush) {
    brush.wall('#39424a');
    for (const up of [0.8, 1.6]) {
      brush.box(0.1, up, SHOP_WIDTH - 0.2, 0.06, WOOD);
      for (let x = 0.5; x < SHOP_WIDTH - 0.3; x += brush.between(0.6, 0.95)) {
        const reach = brush.between(0.13, 0.22);
        brush.glow(x, up + 0.42, 0.6, 0.65);
        brush.line([[x, up + 0.06], [x, up + 0.34]], 0.05, brush.pick(['#b8923f', '#dcdad2', '#7a3a24']));
        brush.shape([[x - reach, up + 0.32], [x + reach, up + 0.32], [x + reach * 0.6, up + 0.6], [x - reach * 0.6, up + 0.6]], brush.pick(LAMPSHADES));
      }
    }
  },
};

/** What stands in the window and again deeper in the shop, with nothing behind it. */
const DISPLAYS = {
  crates(brush) {
    for (let x = 0.3; x < SHOP_WIDTH - 1; x += 1.02) {
      if (Math.abs(x + 0.5 - SHOP_WIDTH / 2) < 0.7) continue;
      brush.box(x + 0.04, 0, 0.84, 0.5, DARK_WOOD);
      for (const low of [0.78, 0.44]) {
        const paint = brush.pick(FRUIT);
        for (let i = 0; i < 26; i++) brush.ball(x + brush.between(0.08, 0.84), low + brush.between(0.2, 0.34), 0.055, paint);
        brush.box(x, low, 0.92, 0.2, PALE_WOOD);
        brush.box(x, low + 0.09, 0.92, 0.015, DARK_WOOD);
      }
    }
  },
  mannequins(brush) {
    for (const x of [0.9, 2.3, 3.6, 6.1, 7.5, 8.8]) {
      const [paint, isDress] = [brush.pick(CLOTH), brush.between(0, 1) < 0.5];
      brush.line([[x, 0], [x, 0.9]], 0.04, IRON);
      brush.box(x - 0.2, 0.02, 0.4, 0.04, IRON);
      if (isDress) brush.shape([[x - 0.12, 1.12], [x + 0.12, 1.12], [x + 0.34, 0.42], [x - 0.34, 0.42]], paint);
      else for (const side of [-0.17, 0.02]) brush.box(x + side, 0.3, 0.15, 0.75, '#2c2f38', 0.02);
      brush.shape([[x - 0.08, 1.62], [x + 0.08, 1.62], [x + 0.25, 1.52], [x + 0.17, 1.02], [x - 0.17, 1.02], [x - 0.25, 1.52]], paint);
      for (const side of [-1, 1]) brush.line([[x + side * 0.22, 1.47], [x + side * 0.29, 1.2], [x + side * 0.24, 0.96]], 0.085, paint);
      brush.shape([[x - 0.05, 1.62], [x + 0.05, 1.62], [x, 1.32]], '#e6ddc9');
      brush.line([[x, 1.6], [x, 1.7]], 0.07, '#d9c3a3');
      brush.oval(x, 1.8, 0.085, 0.115, '#d9c3a3');
      brush.oval(x + 0.03, 1.79, 0.05, 0.1, 'rgba(0, 0, 0, 0.16)');
    }
  },
  tables(brush) {
    for (const x of [1.3, 3.4, 6.3, 8.3]) {
      for (const side of [-1, 1]) {
        const seat = x + side * 0.62;
        brush.line([[seat + side * 0.2, 0], [seat + side * 0.2, 0.95]], 0.045, DARK_WOOD);
        brush.line([[seat - side * 0.16, 0], [seat - side * 0.16, 0.46]], 0.045, DARK_WOOD);
        brush.box(seat - 0.21, 0.44, 0.42, 0.05, WOOD);
        for (const up of [0.65, 0.78, 0.9]) brush.line([[seat + side * 0.2, up], [seat + side * 0.13, up]], 0.05, WOOD);
      }
      brush.line([[x, 0], [x, 0.72]], 0.06, IRON);
      brush.box(x - 0.44, 0.72, 0.88, 0.05, '#c8b592', 0.02);
      brush.box(x - 0.26, 0.77, 0.09, 0.1, ENAMEL, 0.02);
      brush.box(x + 0.16, 0.77, 0.09, 0.1, ENAMEL, 0.02);
      bottle(brush, x - 0.04, 0.77, 0.075, 0.27, '#31553c');
      pendant(brush, x, 2);
    }
  },
  cakes(brush) {
    brush.box(0.3, 0, SHOP_WIDTH - 0.6, 0.52, '#e8dcc6');
    for (let x = 0.4; x < SHOP_WIDTH - 0.6; x += 0.6) brush.box(x, 0.06, 0.52, 0.4, '#c9b48f');
    for (const low of [0.55, 0.92]) {
      for (let x = 0.5; x < SHOP_WIDTH - 0.8;) {
        const width = brush.between(0.24, 0.36);
        if (brush.between(0, 1) < 0.5) {
          brush.box(x, low, width, 0.17, brush.pick(['#f3e3d3', '#5a2c1a', '#e8a9b0', '#f0c86a']), 0.03);
          for (let i = 0; i < 4; i++) brush.ball(x + 0.04 + i * (width / 4.4), low + 0.18, 0.024, '#c22f35');
        } else {
          for (let i = 0; i < 3; i++) brush.ball(x + 0.05 + (i * width) / 3, low + 0.06, 0.065, brush.pick(BREAD));
        }
        x += width + 0.08;
      }
      brush.box(0.35, low - 0.03, SHOP_WIDTH - 0.7, 0.03, STEEL);
    }
    brush.box(0.3, 1.26, SHOP_WIDTH - 0.6, 0.05, PALE_WOOD);
    for (const x of [1.4, 7.9]) {
      for (const [low, half] of [[1.31, 0.24], [1.47, 0.17], [1.63, 0.1]]) {
        brush.box(x - half, low, half * 2, 0.16, '#f6ead9', 0.02);
        brush.box(x - half, low, half * 2, 0.03, '#d98a95');
      }
    }
  },
  flowers(brush) {
    for (let x = 0.4; x < SHOP_WIDTH - 0.2; x += brush.between(0.42, 0.56)) {
      if (Math.abs(x - SHOP_WIDTH / 2) < 0.6) continue;
      const [low, petal] = [brush.pick([0.1, 0.42]), brush.pick(PETALS)];
      brush.box(x - 0.16, 0, 0.32, low, WOOD);
      for (let i = 0; i < 9; i++) brush.line([[x, low + 0.25], [x + brush.between(-0.24, 0.24), low + brush.between(0.5, 0.75)]], 0.016, LEAVES[1]);
      leafCluster(brush, x, low + 0.5, 0.2, 14);
      for (let i = 0; i < 16; i++) brush.ball(x + brush.between(-0.25, 0.25), low + brush.between(0.48, 0.86), brush.between(0.03, 0.055), petal);
      brush.box(x - 0.13, low, 0.26, 0.34, brush.pick(['#8f999c', '#54666b', '#b9b3a2']), 0.02);
    }
    for (const x of [1.1, 3, 6.6, 8.5]) {
      const petal = brush.pick(PETALS);
      brush.line([[x, SHOP_HEIGHT], [x, 2.35]], 0.014, IRON);
      leafCluster(brush, x, 2.22, 0.27, 40);
      for (let i = 0; i < 10; i++) brush.ball(x + brush.between(-0.25, 0.25), 2.2 + brush.between(-0.2, 0.18), 0.035, petal);
    }
  },
  bicycles(brush) {
    for (const [x, low] of [[0.6, 0], [2.5, 0], [6, 0], [7.8, 0], [1.6, 1.4], [6.9, 1.4]]) {
      const paint = brush.pick(['#b3252b', '#2f7f86', '#d9a11e', '#e2ddd0', '#2c4a7a']);
      const [back, front, axle] = [x + 0.1, x + 1.12, low + 0.34];
      for (const wheel of [back, front]) {
        brush.ring(wheel, axle, 0.31, 0.045, '#17181a');
        brush.ring(wheel, axle, 0.275, 0.014, '#b9bcbc');
        for (let i = 0; i < 6; i++) {
          const [across, up] = [Math.cos((i / 6) * Math.PI) * 0.27, Math.sin((i / 6) * Math.PI) * 0.27];
          brush.line([[wheel - across, axle - up], [wheel + across, axle + up]], 0.005, '#9a9d9d');
        }
      }
      const [crank, saddle, head] = [[x + 0.55, axle - 0.02], [x + 0.42, axle + 0.5], [x + 0.95, axle + 0.48]];
      brush.line([[back, axle], crank, saddle, [back, axle]], 0.04, paint);
      brush.line([saddle, head, crank], 0.045, paint);
      brush.line([[front, axle], head, [head[0] - 0.03, head[1] + 0.13], [head[0] + 0.14, head[1] + 0.15]], 0.036, paint);
      brush.box(saddle[0] - 0.13, saddle[1] + 0.05, 0.26, 0.055, IRON, 0.03);
      brush.ring(...crank, 0.075, 0.025, STEEL);
    }
  },
  bookTable(brush) {
    for (const [from, to] of [[0.4, 4], [5.6, 9.2]]) {
      brush.box(from, 0.62, to - from, 0.07, WOOD);
      for (const x of [from + 0.1, to - 0.18]) brush.box(x, 0, 0.08, 0.62, DARK_WOOD);
      for (let x = from + 0.1; x < to - 0.4; x += 0.4) {
        if (brush.between(0, 1) < 0.5) {
          brush.box(x, 0.69, 0.27, 0.38, brush.pick(BOOK_SPINES));
          brush.box(x + 0.045, 0.92, 0.18, 0.06, '#eadfc2');
          brush.oval(x + 0.135, 0.81, 0.06, 0.06, brush.pick(PACKETS));
        } else {
          const count = Math.floor(brush.between(3, 8));
          for (let i = 0; i < count; i++) brush.box(x + brush.between(0, 0.04), 0.69 + i * 0.048, 0.28, 0.044, brush.pick(BOOK_SPINES));
        }
      }
    }
  },
  stock(brush) {
    for (const [x, rows] of [[1.3, 5], [3.4, 4], [6.4, 4], [8.3, 5]]) {
      const [paint, label, size] = [brush.pick(PACKETS), brush.pick(PACKETS), brush.between(0.2, 0.25)];
      brush.box(x - 0.75, 0, 1.5, 0.45, DARK_WOOD);
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < rows - row; i++) {
          const [at, low] = [x + (i - (rows - row) / 2) * size * 1.06, 0.45 + row * size];
          brush.box(at, low, size, size * 0.96, paint, 0.02);
          brush.box(at, low + size * 0.25, size, size * 0.42, label);
        }
      }
    }
  },
  radios(brush) {
    for (const [from, to] of [[0.4, 4], [5.6, 9.2]]) {
      for (const up of [0.5, 1.05]) {
        brush.box(from, up, to - from, 0.05, WOOD);
        for (let x = from + 0.12; x < to - 0.6; x += brush.between(0.68, 0.86)) {
          const height = brush.between(0.3, 0.42);
          brush.box(x, up + 0.05, 0.56, height, brush.pick(['#7a4526', '#e0d4b8', '#3b5a62', '#8c2f2f']), 0.06);
          brush.oval(x + 0.17, up + 0.05 + height / 2, 0.12, 0.12, '#2a1c12');
          brush.box(x + 0.33, up + 0.05 + height * 0.55, 0.18, 0.07, '#f6d58a');
          for (const side of [0.37, 0.47]) brush.ball(x + side, up + 0.05 + height * 0.28, 0.03, '#e0c98c');
          brush.line([[x + 0.5, up + 0.05 + height], [x + 0.62, up + 0.2 + height]], 0.01, STEEL);
        }
      }
      for (const x of [from, to - 0.06]) brush.box(x, 0, 0.06, 1.1, DARK_WOOD);
    }
  },
  toys(brush) {
    for (const [from, to] of [[0.4, 4], [5.6, 9.2]]) {
      brush.box(from, 0, to - from, 0.5, '#2f7fa3');
      for (let x = from + 0.3; x < to - 0.2; x += 0.62) {
        const paint = brush.pick(['#d8432c', '#e8c23a', '#2f7fa3', '#79a13a', '#e98a24']);
        const draw = brush.between(0, 1);
        if (draw < 0.4) {
          const fur = brush.pick(['#8a5a30', '#c49a62', '#5b4636']);
          for (const side of [-1, 1]) brush.ball(x + side * 0.1, 1.07, 0.05, fur);
          brush.ball(x, 0.68, 0.17, fur);
          brush.ball(x, 0.95, 0.13, fur);
          brush.oval(x, 0.92, 0.05, 0.04, '#e8d2a8');
        } else if (draw < 0.7) {
          brush.ball(x, 0.7, 0.2, paint);
          brush.oval(x, 0.7, 0.2, 0.05, '#fff4e0');
        } else {
          for (const [side, up] of [[-0.11, 0.5], [0.11, 0.5], [0, 0.7]]) brush.box(x + side - 0.1, up, 0.2, 0.19, brush.pick(['#d8432c', '#e8c23a', '#2f7fa3', '#79a13a']), 0.02);
        }
      }
      for (const x of [from + 0.7, to - 0.8]) {
        brush.line([[x, SHOP_HEIGHT], [x, 2.1]], 0.01, IRON);
        brush.shape([[x, 2.45], [x + 0.26, 2.1], [x, 1.7], [x - 0.26, 2.1]], brush.pick(['#d8432c', '#e8c23a', '#79a13a']));
        brush.shape([[x, 2.45], [x + 0.26, 2.1], [x, 2.1]], 'rgba(255, 255, 255, 0.3)');
      }
    }
  },
  barberChairs(brush) {
    for (const x of [1.2, 3.3, 6.4, 8.4]) {
      brush.oval(x, 0.05, 0.32, 0.05, STEEL);
      brush.box(x - 0.05, 0.05, 0.1, 0.42, STEEL);
      brush.box(x - 0.32, 0.45, 0.62, 0.17, '#7c1c20', 0.06);
      brush.box(x + 0.16, 0.55, 0.18, 0.72, '#8f2226', 0.07);
      brush.box(x + 0.17, 1.3, 0.15, 0.2, '#8f2226', 0.05);
      brush.line([[x - 0.3, 0.8], [x + 0.2, 0.8]], 0.06, ENAMEL);
      brush.line([[x - 0.3, 0.5], [x - 0.52, 0.18], [x - 0.7, 0.18]], 0.05, STEEL);
    }
  },
  records(brush) {
    for (const [from, to] of [[0.4, 4], [5.6, 9.2]]) {
      for (let x = from + 0.03; x < to - 0.3; x += 0.045) brush.box(x, 0.7, 0.31, brush.between(0.26, 0.33), brush.pick([...PACKETS, ...PETALS]));
      brush.box(from, 0.36, to - from, 0.46, WOOD);
      for (let x = from; x < to; x += 0.6) brush.box(x, 0.36, 0.04, 0.46, DARK_WOOD);
      for (const x of [from + 0.1, to - 0.18]) brush.box(x, 0, 0.08, 0.36, IRON);
    }
    for (const x of [0.8, 1.5, 2.9, 6.2, 7.6, 8.3]) {
      brush.line([[x + 0.17, SHOP_HEIGHT], [x + 0.17, 2.3]], 0.01, IRON);
      brush.box(x, 1.95, 0.35, 0.35, brush.pick(PACKETS));
      brush.oval(x + 0.175, 2.125, 0.13, 0.13, '#141416');
      brush.oval(x + 0.175, 2.125, 0.045, 0.045, brush.pick(PETALS));
    }
  },
  hangingLamps(brush) {
    for (const [x, up] of [[0.8, 2], [1.7, 1.7], [2.7, 2.1], [3.7, 1.8], [5.9, 1.75], [6.9, 2.1], [7.8, 1.7], [8.8, 2]]) pendant(brush, x, up, brush.pick(['#b8923f', '#7a3a24', '#3b5a62', '#d8d0bd']));
    for (const x of [1.2, 3.2, 6.4, 8.3]) {
      brush.glow(x, 1.42, 0.7, 0.6);
      brush.line([[x, 0], [x, 1.3]], 0.035, IRON);
      brush.box(x - 0.17, 0, 0.34, 0.04, IRON);
      brush.shape([[x - 0.26, 1.24], [x + 0.26, 1.24], [x + 0.15, 1.58], [x - 0.15, 1.58]], brush.pick(LAMPSHADES));
    }
  },
  benches(brush) {
    for (const [from, to] of [[0.5, 3.8], [5.8, 9.1]]) {
      brush.box(from, 0.42, to - from, 0.08, PALE_WOOD);
      for (const x of [from + 0.15, to - 0.2]) brush.box(x, 0, 0.06, 0.42, STEEL);
      for (let x = from + 0.2; x < to - 0.7; x += brush.between(0.8, 1.15)) {
        for (let i = 0; i < 6; i++) brush.oval(x + brush.between(0.12, 0.46), 0.76 + brush.between(0, 0.1), 0.13, 0.08, brush.pick([...CLOTH, '#e9e6dc', '#a9c4cc']));
        brush.box(x, 0.5, 0.58, 0.28, brush.pick(['#d9e0dc', '#4f93a8', '#d8a03c']), 0.05);
        for (let at = x + 0.08; at < x + 0.52; at += 0.09) brush.box(at, 0.56, 0.03, 0.15, 'rgba(0, 0, 0, 0.35)');
      }
    }
  },
};

const PICTURES = [...Object.entries(WALLS), ...Object.entries(DISPLAYS)];
export const PICTURE_COUNT = PICTURES.length;

/** The number of a picture by its name, or -1. */
export const pictureNumber = (name) => PICTURES.findIndex(([own]) => own === name);

/** Paints picture `number` into a rectangle of the sheet. */
export function paintPicture(context, number, { x, y, width, height }, random) {
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.translate(x, y);
  context.scale(width / SHOP_WIDTH, height / SHOP_HEIGHT);
  const [, paint] = PICTURES[number];
  paint(createBrush(context, random));
  context.restore();
}
