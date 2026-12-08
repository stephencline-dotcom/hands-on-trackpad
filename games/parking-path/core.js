(function (root) {
  'use strict';
  const W = 360, H = 640, EDGE = 10, SPEED = 122, STEP = 1 / 120;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mix = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const end = points => points[points.length - 1];

  function trimAtBay(points, bay) {
    const forward = {x:Math.cos(bay.a), y:Math.sin(bay.a)};
    const depth = p => (p.x - bay.x) * forward.x + (p.y - bay.y) * forward.y;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const before = depth(a), after = depth(b);
      if (before >= 0 || after < -1e-8 || (after - before) / distance(a, b) < .56) continue;
      const arrival = mix(a, b, -before / (after - before));
      if (distance(arrival, bay) > 12) continue;

      // Blend toward the center before the gate. Appending it from the far
      // side of the bay would otherwise make the car turn back at the end.
      let j = i - 1, remaining = 15 - distance(a, arrival);
      while (j > 0 && remaining > distance(points[j], points[j - 1])) {
        remaining -= distance(points[j], points[j - 1]);
        j--;
      }
      const prefix = points.slice(0, j + 1);
      if (remaining > 0 && j > 0) {
        const previous = points[j - 1], current = points[j];
        const blend = mix(current, previous, remaining / distance(current, previous));
        prefix.pop();
        if (distance(previous, blend) >= 1.5) prefix.push(blend);
      }
      return prefix;
    }
    return null;
  }

  function route(points, bay) {
    let clean = [];
    for (const p of points) {
      if (!clean.length || distance(end(clean), p) >= 1.5) clean.push(p);
    }
    const gate = bay && trimAtBay(clean, bay);
    if (gate) {
      clean = [...gate, {x: bay.x, y: bay.y}];
    } else if (bay && clean.length > 1 && distance(end(clean), bay) <= 19 &&
        Math.cos(angle(clean.at(-2), end(clean)) - bay.a) >= .56) {
      if (distance(end(clean), bay) < 3 && clean.length > 1) clean.pop();
      clean.push({x: bay.x, y: bay.y});
    }

    // Keep straight runs intact and round hand-drawn corners by a bounded amount.
    const simplified = [clean[0]];
    for (let i = 1; i < clean.length - 1; i++) {
      const a = end(simplified), p = clean[i], b = clean[i + 1];
      const ab = distance(a, b);
      const cross = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
      const forward = (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y);
      if (ab < 1 || cross / ab > 0.55 || forward < 0) simplified.push(p);
    }
    if (clean.length > 1) simplified.push(end(clean));
    const samples = [simplified[0]];
    for (let i = 1; i < simplified.length - 1; i++) {
      const a = simplified[i - 1], p = simplified[i], b = simplified[i + 1];
      const radius = Math.min(20, distance(p, a) * .38, distance(p, b) * .38);
      const entry = mix(p, a, radius / distance(p, a));
      const exit = mix(p, b, radius / distance(p, b));
      samples.push(entry);
      for (let j = 1; j <= 8; j++) {
        const t = j / 8;
        samples.push(mix(mix(entry, p, t), mix(p, exit, t), t));
      }
    }
    if (simplified.length > 1) samples.push(end(simplified));
    let length = 0;
    const marks = [0];
    for (let i = 1; i < samples.length; i++) {
      length += distance(samples[i - 1], samples[i]);
      marks.push(length);
    }
    return {samples, marks, length, snapped: !!bay && distance(end(clean), bay) < .01};
  }

  function pointAt(path, s) {
    s = Math.min(path.length, Math.max(0, s));
    let lo = 0, hi = path.marks.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (path.marks[m] > s) hi = m;
      else lo = m;
    }
    const span = path.marks[hi] - path.marks[lo];
    return span ? mix(path.samples[lo], path.samples[hi], (s - path.marks[lo]) / span) : path.samples[lo];
  }

  function pose(car, path, seconds) {
    if (seconds <= 0 || !path.length) return {...car};
    const s = Math.min(path.length, seconds * SPEED);
    return {...pointAt(path, s), a: angle(pointAt(path, s - 7), pointAt(path, s + 7))};
  }

  function collider(x, y, a, length, width) {
    const u = {x: Math.cos(a), y: Math.sin(a)}, v = {x: -u.y, y: u.x};
    return {x, y, u, v, hl: length / 2, hw: width / 2};
  }

  function radius(box, axis) {
    return Math.abs(box.u.x * axis.x + box.u.y * axis.y) * box.hl +
      Math.abs(box.v.x * axis.x + box.v.y * axis.y) * box.hw;
  }

  function overlaps(a, b) {
    return [a.u, a.v, b.u, b.v].every(axis =>
      Math.abs((b.x - a.x) * axis.x + (b.y - a.y) * axis.y) < radius(a, axis) + radius(b, axis));
  }

  function createRun(level, paths) {
    const walls = level.walls.map(({x, y, w, h}) => collider(x + w / 2, y + h / 2, 0, w, h));
    return {level, paths, walls, tick: 0, outcome: null, parked: [], positions: level.cars.map(({start}) => ({...start}))};
  }

  function step(run) {
    if (run.outcome) return run.outcome;
    run.tick++;
    const now = run.tick * STEP;
    run.positions = run.level.cars.map(({start}, i) => pose(start, run.paths[i], now));
    const boxes = run.level.cars.map(({length, width}, i) => {
      const p = run.positions[i];
      return collider(p.x, p.y, p.a, length, width);
    });
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i], x = radius(b, {x: 1, y: 0}), y = radius(b, {x: 0, y: 1});
      const p = run.positions[i];
      if (b.x - x < EDGE || b.x + x > W - EDGE || b.y - y < EDGE || b.y + y > H - EDGE ||
          run.walls.some(w => overlaps(b, w))) {
        return (run.outcome = {kind: 'wall', point: p, car: i});
      }
      for (let j = 0; j < i; j++) {
        if (overlaps(b, boxes[j])) {
          return (run.outcome = {kind: 'traffic', point: mix(p, run.positions[j], .5), cars: [j, i]});
        }
      }
    }
    const arrived = run.paths.map(path => now * SPEED + 1e-8 >= path.length);
    run.parked = run.level.cars.map(({bay},i) => arrived[i] && run.paths[i].snapped &&
      Math.cos(run.positions[i].a - bay.a) >= .56);
    if (!arrived.every(Boolean)) return null;
    const wrong = run.parked.indexOf(false);
    return (run.outcome = wrong < 0 ? {kind: 'win'} : {kind: 'bay', car: wrong});
  }

  const api = {W, H, SPEED, STEP, EDGE, distance, route, pose, createRun, step};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ParkingCore = api;
})(globalThis);
