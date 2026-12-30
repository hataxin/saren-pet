// dsh-pet e80878a, MIT (LICENSE-dsh-pet.txt). Desktop subset of src/shared.
(() => {
  // constants.ts
  var CANVAS_H = 360;
  var FEET_Y = 330;
  var HIT_BOX = { x0: 200, y0: 50, x1: 440, y1: 335 };
  var DRAG_THRESHOLD = 5;
  var MIN_REACHABLE_PX = 24;
  var SLINGSHOT_DOUBLE_MS = 200;
  var PET_REF_WIDTH = 462;
  // pickers.ts
  var pick = (pool, exclude) => {
    const entries = exclude ? pool.filter((n) => n !== exclude) : pool;
    const src = entries.length ? entries : pool;
    return src[Math.floor(Math.random() * src.length)];
  };
  var randomBetween = (min, max) => Math.floor(min + Math.random() * (max - min));
  var pickWeightedCategory = (categories, facing) => {
    const cats = categories.filter((c) => c.actions.length > 0);
    if (!cats.length) return null;
    const filtered = cats.filter((c) => !(c.noMirror && facing === "right"));
    const eligible = filtered.length ? filtered : cats;
    const totalW = eligible.reduce((s, c) => s + c.weight, 0) || 1;
    let t = Math.random() * totalW;
    for (const c of eligible) {
      t -= c.weight;
      if (t <= 0) return c;
    }
    return eligible[eligible.length - 1];
  };
  var rollKind = (roll, w, opts) => {
    const turn = opts?.fixed ? 0 : w.turn;
    const move = opts?.fixed ? 0 : w.move;
    const topEnd = (w.idle + turn + move) / 100;
    if (roll < w.idle / 100) return "idle";
    if (roll < (w.idle + turn) / 100) return "turn";
    if (roll < topEnd) return "move";
    return "action";
  };
  var pickCategoryAction = (categories, idlePool, facing, current) => {
    const cat = pickWeightedCategory(categories, facing);
    if (!cat) return { id: "FALLBACK", name: pick(idlePool, current) };
    return { id: cat.id, name: pick(cat.actions, current) };
  };

  // displays.ts
  var rectRight = (r) => r.x + r.width;
  var rectBottom = (r) => r.y + r.height;
  var pointInRect = (r, x, y) => x >= r.x && x < rectRight(r) && y >= r.y && y < rectBottom(r);
  var rectAtPoint = (rects, x, y) => {
    for (const r of rects) if (pointInRect(r, x, y)) return r;
    return null;
  };
  var indexAtPoint = (rects, x, y) => {
    for (let i = 0; i < rects.length; i++) if (pointInRect(rects[i], x, y)) return i;
    return -1;
  };
  var distToRectSq = (r, x, y) => {
    const dx = Math.max(r.x - x, 0, x - rectRight(r));
    const dy = Math.max(r.y - y, 0, y - rectBottom(r));
    return dx * dx + dy * dy;
  };
  var nearestIndex = (rects, x, y) => {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < rects.length; i++) {
      const d = distToRectSq(rects[i], x, y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  var resolveRect = (rects, x, y) => {
    const hit = rectAtPoint(rects, x, y);
    if (hit) return hit;
    const i = nearestIndex(rects, x, y);
    return i < 0 ? null : rects[i];
  };
  var clampPointInRect = (r, x, y) => ({
    x: Math.min(Math.max(x, r.x), rectRight(r) - 1),
    y: Math.min(Math.max(y, r.y), rectBottom(r) - 1)
  });
  var clampPointToRegion = (rects, x, y) => {
    if (rectAtPoint(rects, x, y)) return { x, y };
    const i = nearestIndex(rects, x, y);
    return i < 0 ? { x, y } : clampPointInRect(rects[i], x, y);
  };
  var rebaseCenter = (center, fromView, toView, areas) => clampPointToRegion(areas, center.x + fromView.x - toView.x, center.y + fromView.y - toView.y);
  var translateRects = (rects, dx, dy) => rects.map((r) => ({ x: r.x + dx, y: r.y + dy, width: r.width, height: r.height }));

  // motion.ts
  var sampleTimedMove = (o) => {
    if (o.elapsedSec <= o.leadSec) return { x: o.startXRatio, y: o.startYRatio, done: false };
    if (o.elapsedSec >= o.durationSec - o.tailSec) return { x: o.targetXRatio, y: o.targetYRatio, done: true };
    const travelWindow = Math.max(0.1, o.durationSec - o.leadSec - o.tailSec);
    const progress = (o.elapsedSec - o.leadSec) / travelWindow;
    return {
      x: o.startXRatio + (o.targetXRatio - o.startXRatio) * progress,
      y: o.startYRatio + (o.targetYRatio - o.startYRatio) * progress,
      done: false
    };
  };
  var planMove = (o) => {
    const side = o.sideAllow ?? 0;
    const distance = randomBetween(o.minDist, o.maxDist);
    const target = o.cx + o.dir * distance;
    if (o.areas && o.areas.length > 0) {
      const bodyHalf = o.halfW - side;
      if (!rectAtPoint(o.areas, target - bodyHalf - o.margin, o.cy)) return null;
      if (!rectAtPoint(o.areas, target + bodyHalf + o.margin, o.cy)) return null;
    } else {
      const leftBound = o.margin + o.halfW - side;
      const rightBound = o.W - o.margin - o.halfW + side;
      if (target < leftBound || target > rightBound) return null;
    }
    return {
      startRatio: o.cx / o.W,
      startYRatio: o.cy / o.H,
      targetRatio: target / o.W,
      totalRatio: Math.abs(target - o.cx) / o.W
    };
  };
  var anchorPixel = (o) => {
    const height = o.size * 9 / 16;
    const a = o.area ?? { x: 0, y: 0, width: o.W, height: o.H };
    const left = a.x + o.marginX;
    const top = a.y + o.marginY;
    const right = a.x + a.width - o.size - o.marginX;
    const bottom = a.y + a.height - height - o.marginY;
    switch (o.corner) {
      case "top-left":
        return { x: left, y: top };
      case "top-right":
        return { x: right, y: top };
      case "bottom-left":
        return { x: left, y: bottom };
      case "bottom-right":
        return { x: right, y: bottom };
    }
  };
  var windowFitKey = (fit) => fit.x + "," + fit.y + "," + fit.width + "," + fit.height + "," + fit.offsetX + "," + fit.offsetY;

  // physics/constants.ts
  var SPRING_K = 200;
  var SPRING_C = 30;
  var TRAIL_KEEP_MS = 200;
  var RELEASE_WINDOW_MS = 150;
  var RELEASE_STALE_MS = 150;
  var MIN_SPAN_MS = 20;
  var SEG_MIN_DT_MS = 8;
  var DEAD_ZONE_SPEED = 500;
  var MAX_THROW_SPEED = 3600;
  var PEAK_WEIGHT = 0.5;
  var ACCEL_REF = 8e3;
  var ACCEL_GAIN_MAX = 0.6;
  var GRAVITY = 1400;
  var RESTITUTION = 0.78;
  var GROUND_FRICTION = 2.5;
  var DEFAULT_PHYSICS = {
    gravity: GRAVITY,
    restitution: RESTITUTION,
    groundFriction: GROUND_FRICTION,
    ceilingBounce: true,
    throwPower: 1,
    petCollision: true,
    hapticEnabled: true,
    tiltGravity: true,
    shakeThrow: true,
    dragSpring: true,
    flightTilt: true
  };
  var DEFAULT_THROW_POWER = 1;
  var REST_NORMAL = 40;
  var REST_TANGENT = 15;
  var REST_NORMAL_EPS = 1;
  var MAX_STEP_DT = 0.05;
  var THROW_SPEED_ANCHOR = 1200;
  var SLINGSHOT_REF_RATIO = 0.6;
  var SUBSTEP_PX = 8;
  var SUBSTEP_MAX = 64;

  // physics/contact.ts
  var CONTACT_NORMALS = {
    left: { nx: 1, ny: 0 },
    right: { nx: -1, ny: 0 },
    ceiling: { nx: 0, ny: 1 },
    floor: { nx: 0, ny: -1 }
  };
  var resolveContact = (speed, edge, physics, dt) => {
    const { nx, ny } = CONTACT_NORMALS[edge];
    const tx = -ny;
    const ty = nx;
    const vn = speed.vx * nx + speed.vy * ny;
    const vt = speed.vx * tx + speed.vy * ty;
    const normalSpeed = Math.abs(vn) < REST_NORMAL ? 0 : Math.abs(vn) * physics.restitution;
    const tangentSpeed = vt * Math.max(0, 1 - physics.groundFriction * dt);
    return {
      vx: normalSpeed * nx + tangentSpeed * tx,
      vy: normalSpeed * ny + tangentSpeed * ty,
      normalSpeed,
      tangentSpeed
    };
  };
  var isRestingOnContacts = (edges, speed) => {
    if (edges.length === 0) return false;
    return edges.every((edge) => {
      const { nx, ny } = CONTACT_NORMALS[edge];
      const normal = Math.abs(speed.vx * nx + speed.vy * ny);
      const tangent = Math.abs(speed.vx * -ny + speed.vy * nx);
      return normal < REST_NORMAL_EPS && tangent < REST_TANGENT;
    });
  };

  // physics/throw.ts
  var throwBoundsIn = (area, size, sideAllow) => {
    const h = size * 9 / 16;
    return {
      minX: area.x - sideAllow,
      minY: area.y,
      maxX: rectRight(area) - size + sideAllow,
      maxY: rectBottom(area) - h
    };
  };
  var throwSpace = (o) => ({
    bounds: o.areas.map((a) => throwBoundsIn(a, o.size, o.sideAllow)),
    areas: o.areas,
    panels: o.panels && o.panels.length === o.areas.length ? o.panels : o.areas,
    // 面板缺失或不同序：退化用工作区
    size: o.size,
    sideAllow: o.sideAllow
  });
  var screenOfBox = (space, x, y) => {
    const cx = x + space.size / 2;
    const cy = y + space.size * 9 / 16 / 2;
    const hit = indexAtPoint(space.areas, cx, cy);
    return hit >= 0 ? hit : nearestIndex(space.areas, cx, cy);
  };
  var throwStepRegion = (s, dtRaw, space, physics = DEFAULT_PHYSICS, lockScreen = -1, gravity) => {
    const dt = Math.min(Math.max(dtRaw, 0), MAX_STEP_DT);
    const g = gravity ?? { gx: 0, gy: physics.gravity };
    let { x, y, vx, vy } = s;
    vx += g.gx * dt;
    vy += g.gy * dt;
    x += vx * dt;
    y += vy * dt;
    if (space.areas.length === 0) {
      return { x, y, vx, vy, screen: -1, bounced: false, atRest: false, hit: null, contacts: [] };
    }
    const h = space.size * 9 / 16;
    let bounced = false;
    let hit = null;
    const contacts = [];
    const record = (edge, speed) => {
      contacts.push(edge);
      if (hit === null || speed > hit.speed) hit = { edge, speed };
    };
    const locked = Number.isInteger(lockScreen) && lockScreen >= 0 && lockScreen < space.areas.length;
    const pick2 = (i) => locked ? lockScreen : i;
    let cur = screenOfBox(space, x, y);
    let b = space.bounds[pick2(cur)];
    let a = space.areas[pick2(cur)];
    const pa = space.panels[pick2(cur)] || a;
    const cy = y + h / 2;
    if (x < b.minX) {
      if (locked || indexAtPoint(space.panels, pa.x - 1, cy) < 0) {
        record("left", Math.abs(vx));
        x = b.minX;
        const out = resolveContact({ vx, vy }, "left", physics, dt);
        vx = out.vx;
        vy = out.vy;
        bounced = true;
      }
    } else if (x > b.maxX) {
      if (locked || indexAtPoint(space.panels, rectRight(pa), cy) < 0) {
        record("right", Math.abs(vx));
        x = b.maxX;
        const out = resolveContact({ vx, vy }, "right", physics, dt);
        vx = out.vx;
        vy = out.vy;
        bounced = true;
      }
    }
    cur = screenOfBox(space, x, y);
    b = space.bounds[pick2(cur)];
    a = space.areas[pick2(cur)];
    const pa2 = space.panels[pick2(cur)] || a;
    const cx = x + space.size / 2;
    if (y < b.minY) {
      if (physics.ceilingBounce && (locked || indexAtPoint(space.panels, cx, pa2.y - 1) < 0)) {
        record("ceiling", Math.abs(vy));
        y = b.minY;
        const out = resolveContact({ vx, vy }, "ceiling", physics, dt);
        vx = out.vx;
        vy = out.vy;
        bounced = true;
      }
    } else if (y >= b.maxY) {
      if (locked || indexAtPoint(space.panels, cx, rectBottom(pa2)) < 0) {
        record("floor", Math.abs(vy));
        y = b.maxY;
        const out = resolveContact({ vx, vy }, "floor", physics, dt);
        vx = out.vx;
        vy = out.vy;
        bounced = true;
      }
    }
    cur = pick2(screenOfBox(space, x, y));
    return {
      x,
      y,
      vx,
      vy,
      screen: cur,
      bounced,
      atRest: isRestingOnContacts(contacts, { vx, vy }),
      hit,
      contacts
    };
  };
  var throwSubsteps = (vx, vy, dt) => {
    const travel = Math.hypot(vx, vy) * Math.min(Math.max(dt, 0), MAX_STEP_DT);
    if (!(travel > SUBSTEP_PX)) return 1;
    return Math.min(SUBSTEP_MAX, Math.ceil(travel / SUBSTEP_PX));
  };
  var runThrowSubsteps = (s, dtRaw, step) => {
    const substeps = throwSubsteps(s.vx, s.vy, dtRaw);
    if (substeps === 1) return step(s, dtRaw);
    const subDt = Math.min(Math.max(dtRaw, 0), MAX_STEP_DT) / substeps;
    let res = step(s, subDt);
    let bounced = res.bounced;
    let hit = res.hit;
    const contacts = [...res.contacts];
    for (let i = 1; i < substeps && !res.atRest; i++) {
      res = step(res, subDt);
      if (res.bounced) bounced = true;
      if (res.hit !== null && (hit === null || res.hit.speed > hit.speed)) hit = res.hit;
      for (const edge of res.contacts) {
        if (!contacts.includes(edge)) contacts.push(edge);
      }
    }
    return { ...res, bounced, hit, contacts };
  };
  var throwFrameRegion = (s, dtRaw, space, physics = DEFAULT_PHYSICS, lockScreen = -1, gravity) => runThrowSubsteps(s, dtRaw, (cur, subDt) => throwStepRegion(cur, subDt, space, physics, lockScreen, gravity));

  // physics/spring.ts
  var springStep = (v, x, target, dt, power = DEFAULT_THROW_POWER) => v + ((target - x) * SPRING_K - v * SPRING_C) * power * dt;
  var softClampSpeed = (speed) => {
    if (speed <= 0) return 0;
    return MAX_THROW_SPEED * (1 - Math.exp(-speed / MAX_THROW_SPEED));
  };

  // physics/release.ts
  var trimTrail = (trail, now) => {
    const cutoff = now - TRAIL_KEEP_MS;
    let i = 0;
    while (i < trail.length && trail[i].t < cutoff) i++;
    return i === 0 ? trail : trail.slice(i);
  };
  var slingshotRefDist = (size) => size > 0 ? size * SLINGSHOT_REF_RATIO : 0;
  var slingshotPower = (dist, size) => {
    const ref = slingshotRefDist(size);
    if (!(ref > 0) || !(dist > 0) || !Number.isFinite(dist)) return 0;
    return dist / ref;
  };
  var pullAngle = (pullX, pullY) => Math.atan2(pullY, -pullX) * 180 / Math.PI;
  var slingshotVelocity = (angleDeg, power, throwPower = DEFAULT_THROW_POWER) => {
    const speed = Math.min(MAX_THROW_SPEED, THROW_SPEED_ANCHOR * Math.max(0, power) * Math.max(0, throwPower));
    if (speed === 0) return { vx: 0, vy: 0 };
    const rad = angleDeg * Math.PI / 180;
    return { vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed };
  };
  var estimateReleaseVelocity = (trail, now, physics = DEFAULT_PHYSICS) => {
    if (trail.length === 0) return null;
    const last = trail[trail.length - 1];
    if (now - last.t > RELEASE_STALE_MS) return null;
    const win = trail.filter((s) => now - s.t <= RELEASE_WINDOW_MS);
    if (win.length < 2) return null;
    const t0 = win[0].t;
    const x0 = win[0].x;
    const y0 = win[0].y;
    const t1 = win[win.length - 1].t;
    const x1 = win[win.length - 1].x;
    const y1 = win[win.length - 1].y;
    const spanMs = t1 - t0;
    if (spanMs < MIN_SPAN_MS) return null;
    const baseVx = (x1 - x0) / spanMs * 1e3;
    const baseVy = (y1 - y0) / spanMs * 1e3;
    const baseSpeed = Math.hypot(baseVx, baseVy);
    if (baseSpeed < 1e-6) return null;
    const segSpeeds = [];
    let px = x0;
    let py = y0;
    let pt = t0;
    for (const s of win.slice(1)) {
      const dt = s.t - pt;
      if (dt >= SEG_MIN_DT_MS) {
        segSpeeds.push({ speed: Math.hypot(s.x - px, s.y - py) / dt * 1e3, tEnd: s.t });
        px = s.x;
        py = s.y;
        pt = s.t;
      }
    }
    const peakSpeed = segSpeeds.length ? Math.max(...segSpeeds.map((v) => v.speed)) : baseSpeed;
    let accel = 0;
    if (segSpeeds.length >= 2) {
      const lastSeg = segSpeeds[segSpeeds.length - 1];
      const firstSeg = segSpeeds[0];
      accel = (lastSeg.speed - firstSeg.speed) / Math.max((lastSeg.tEnd - firstSeg.tEnd) / 1e3, MIN_SPAN_MS / 1e3);
    }
    const speedBeforeClamp = ((1 - PEAK_WEIGHT) * baseSpeed + PEAK_WEIGHT * peakSpeed) * (1 + Math.min(Math.max(accel, 0) / ACCEL_REF, 1) * ACCEL_GAIN_MAX);
    const speed = softClampSpeed(speedBeforeClamp) * physics.throwPower;
    if (speed < DEAD_ZONE_SPEED) return null;
    return { vx: baseVx / baseSpeed * speed, vy: baseVy / baseSpeed * speed };
  };

  // physics/impact.ts
  var IMPACT_ANIM_MIN_SPEED = 1200;
  function impactAnimReady(pool, enabled, current, speed) {
    if (!enabled || !pool || pool.length === 0) return false;
    if (!(speed >= IMPACT_ANIM_MIN_SPEED)) return false;
    return !pool.includes(current);
  }

  // score.ts
  var SCORE_MIN_SPEED = 400;
  var SCORE_SPEED_PER_POINT = 100;
  var clickScore = (speed, size) => {
    if (speed <= 0 || size <= 0) return 0;
    return Math.max(1, Math.round(speed / SCORE_SPEED_PER_POINT * (PET_REF_WIDTH / size)));
  };

  // score-popup.ts
  var SCORE_POPUP_DURATION_MS = 2200;
  var SCORE_POPUP_CSS = [
    ".dsh-pet-score{position:fixed;z-index:2147483002;min-width:120px;text-align:center;",
    "background:rgba(255,255,255,.97);border:1px solid rgba(255,179,0,.35);border-radius:12px;",
    "box-shadow:0 10px 32px rgba(0,0,0,.22);padding:8px 16px 9px;user-select:none;pointer-events:auto;",
    // 字体族走全局配置变量（两端注入在 documentElement）：弹窗挂在 body 下，继承不到宠物根容器。
    // 字号固定 px——配置的 font.size 只作用于气泡与悬浮提示。
    "font-family:var(--dsh-pet-font-family,'ShangshouSoftCandy','Yuanti SC','YouYuan','幼圆','Comic Sans MS','PingFang SC','Microsoft YaHei',sans-serif);}",
    ".dsh-pet-score.is-in{animation:dshPetScorePop .28s ease}",
    ".dsh-pet-score-val{font-size:22px;line-height:1.25;font-weight:700;color:#ff8f00;font-variant-numeric:tabular-nums}",
    ".dsh-pet-score-sub{font-size:11px;line-height:1.4;color:rgba(43,43,43,.6);margin-top:2px;white-space:nowrap}",
    // 粒子层：整屏固定、不挡交互；粒子为绝对定位小圆点，位移与透明度由 rAF 直接写
    ".dsh-pet-score-burst{position:fixed;inset:0;pointer-events:none;z-index:2147483002}",
    ".dsh-pet-score-particle{position:absolute;border-radius:50%;pointer-events:none}",
    "@keyframes dshPetScorePop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}"
  ].join("");
  var scoreCssInjected = false;
  function injectScoreCss() {
    if (scoreCssInjected || typeof document === "undefined") return;
    scoreCssInjected = true;
    const tag = document.createElement("style");
    tag.dataset.plugin = "dsh-pet";
    tag.dataset.pluginCss = "dsh-pet/score";
    tag.textContent = SCORE_POPUP_CSS;
    document.head.appendChild(tag);
  }
  var BURST_COUNT = 20;
  var BURST_SPEED_MIN = 120;
  var BURST_SPEED_MAX = 460;
  var BURST_GRAVITY = 700;
  var BURST_LIFE_MIN = 500;
  var BURST_LIFE_MAX = 900;
  var BURST_RADIUS_MIN = 3;
  var BURST_RADIUS_MAX = 7;
  var BURST_COLORS = ["#ffb300", "#ff8f00", "#ff7043", "#f4511e", "#ffc400", "#ffd54f", "#ef5350"];
  function spawnScoreBurst(x, y) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    injectScoreCss();
    const root = document.createElement("div");
    root.className = "dsh-pet-score-burst";
    document.body.appendChild(root);
    const parts = [];
    for (let i = 0; i < BURST_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = BURST_SPEED_MIN + Math.random() * (BURST_SPEED_MAX - BURST_SPEED_MIN);
      const r = BURST_RADIUS_MIN + Math.random() * (BURST_RADIUS_MAX - BURST_RADIUS_MIN);
      const el = document.createElement("div");
      el.className = "dsh-pet-score-particle";
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.width = r * 2 + "px";
      el.style.height = r * 2 + "px";
      el.style.background = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
      root.appendChild(el);
      parts.push({
        el,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        t0: performance.now(),
        life: BURST_LIFE_MIN + Math.random() * (BURST_LIFE_MAX - BURST_LIFE_MIN)
      });
    }
    const step = () => {
      const now = performance.now();
      let alive = false;
      for (const p of parts) {
        const tSec = (now - p.t0) / 1e3;
        const lifeRatio = (now - p.t0) / p.life;
        if (lifeRatio >= 1) continue;
        alive = true;
        p.el.style.transform = "translate(" + p.vx * tSec + "px," + (p.vy * tSec + 0.5 * BURST_GRAVITY * tSec * tSec) + "px)";
        p.el.style.opacity = String(Math.max(0, 1 - lifeRatio));
      }
      if (alive) requestAnimationFrame(step);
      else root.remove();
    };
    requestAnimationFrame(step);
  }
  function mountScorePopup(opts) {
    injectScoreCss();
    const x = opts.x;
    const y = opts.y;
    const root = document.createElement("div");
    root.className = "dsh-pet-score";
    const val = document.createElement("div");
    val.className = "dsh-pet-score-val";
    val.textContent = "+" + opts.score;
    const sub = document.createElement("div");
    sub.className = "dsh-pet-score-sub";
    sub.textContent = "速度 " + Math.round(opts.speed) + " · 大小 " + Math.round(opts.size);
    root.appendChild(val);
    root.appendChild(sub);
    document.body.appendChild(root);
    const rr = root.getBoundingClientRect();
    root.style.left = Math.max(4, Math.min(x - rr.width / 2, window.innerWidth - rr.width - 4)) + "px";
    root.style.top = Math.max(4, y - rr.height - 14) + "px";
    void root.offsetWidth;
    root.classList.add("is-in");
    let closed = false;
    let timer = null;
    const close = () => {
      if (closed) return;
      closed = true;
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      document.removeEventListener("mousedown", onDocPointerDown, true);
      document.removeEventListener("keydown", onDocKeyDown, true);
      root.remove();
      if (opts.onClose) opts.onClose();
    };
    const mountedAt = performance.now();
    let graceConsumed = false;
    const onDocPointerDown = (e) => {
      if (closed) return;
      if (!graceConsumed) {
        graceConsumed = true;
        if (e.timeStamp - mountedAt < 300) return;
      }
      if (root.contains(e.target)) return;
      close();
    };
    const onDocKeyDown = (e) => {
      if (closed) return;
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDocPointerDown, true);
    document.addEventListener("keydown", onDocKeyDown, true);
    timer = window.setTimeout(close, SCORE_POPUP_DURATION_MS);
    return { el: root, close };
  }

  // work-status.ts
  var WORK_STATUS_INDEX = {
    thinking: 0,
    // turn/start → 思考
    working: 1,
    // tool/call → 工作
    result: 2,
    // tool/result → 整理
    waiting: 3,
    // approval/asked → 等待
    success: 4,
    // turn/end completed → 完成
    error: 5
    // turn/end error/max-tokens → 出错
  };

  window.PetShared = { CANVAS_H, FEET_Y, HIT_BOX, MIN_REACHABLE_PX, SCORE_MIN_SPEED, DRAG_THRESHOLD, SLINGSHOT_DOUBLE_MS, PET_REF_WIDTH, DEFAULT_PHYSICS, WORK_STATUS_INDEX, trimTrail, springStep, pickCategoryAction, pick, rollKind, rebaseCenter, rectAtPoint, resolveRect, clampPointToRegion, translateRects, planMove, sampleTimedMove, impactAnimReady, slingshotPower, slingshotVelocity, pullAngle, windowFitKey, anchorPixel, throwFrameRegion, throwSpace, estimateReleaseVelocity, clickScore, spawnScoreBurst, mountScorePopup, MAX_THROW_SPEED };
})();
