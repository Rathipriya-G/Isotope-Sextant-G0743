/* ========================================
   G0743: Isotope Sextant — Phase 9 — Battery-Powered High-Speed Dash
   ======================================== */

(function () {
  'use strict';

  // ------------------------------------------------------------------
  // Configuration
  // ------------------------------------------------------------------
  const CONFIG = {
    bgColor: '#05070a',
    // Cohesive palette: cyan, pale blue, restrained amber warnings
    cyan: '#00d9ff',
    paleBlue: '#bfe3ff',
    amber: '#ffb300',
    metalDark: '#141a24',
    metalMid: '#233040',
    metalLight: '#354558',
    // Geometry
    particleCount: 36,
    ringCount: 5,
    baseRadius: 50,
    ringSpacing: 58,
    ringScaleBase: 400,
    // Player rig
    rigRadius: 22,
    rigSpeed: 0.28,
    rigAccel: 0.018,
    rigFriction: 0.86,
    rigMargin: 28,
    rigCoreColor: '#00d9ff',
    rigPointerColor: '#bfe3ff',
    rigReticleColor: '#00d9ff',
    // Horizon mirror alignment
    alignment: {
      targetAngle: -0.5 * Math.PI,        // target direction (straight up)
      tolerance: 0.12,                    // radians (~7 deg) for "aligned"
      nearTolerance: 0.4,                 // radians (~23 deg) for "nearly aligned"
      holdTime: 1.5,                      // seconds to hold alignment before completion
      mirrorDistance: 150,                // distance from center to mirror
      mirrorAngle: -0.75 * Math.PI,       // mirror position angle from center
      beamLength: 320,                    // length of beam from mirror
      pointerRotateSpeed: 0.035,          // radians per frame when adjusting
    },
    // Safe sea-lane charting
    seaLane: {
      checkpointRadius: 18,               // checkpoint marker radius
      completionRadius: 55,               // how close rig must be to complete
      pulseSpeed: 0.003,                  // signal pulse animation speed
      segmentWidth: 3,                    // lane line width
      pulseLength: 60,                    // length of signal pulse along segment
      colors: {
        safe: '#00d9ff',                  // charted segment (cyan)
        current: '#bfe3ff',               // current target segment (pale blue)
        uncharted: 'rgba(0, 217, 255, 0.15)', // uncharted segment
        danger: '#ff2a2a',                // dangerous area hint
      },
    },
    // Moving shoal hazards
    shoals: {
      count: 4,
      radius: 14,
      hitboxRadius: 20,
      baseSpeed: 0.10,
      speedVariance: 0.06,
      colors: {
        core: '#ff2a2a',
        glow: 'rgba(255, 42, 42, 0.35)',
        ring: '#ffb300',
      },
      cooldownSeconds: 1.0,
      integrityPenalty: 15,
    },
    // Dual-battery resource system
    battery: {
      maxCapacity: 100,
      drainRate: 8,        // charge per second while active
      recoverRate: 6,      // charge per second while idle
      lowThreshold: 30,    // percent below which warning shows
      depletionPenalty: 2, // integrity per second when either battery is depleted
    },
    // Battery-powered high-speed dash
    dash: {
      speed: 2.5,          // dash speed multiplier vs normal movement
      duration: 0.25,      // seconds the dash lasts
      cooldown: 1.5,       // seconds between dashes
      batteryCost: 25,     // charge consumed per dash (from active battery)
      key: 'Shift',        // keyboard trigger
      trailLength: 6,      // number of trail segments
      trailColor: '#bfe3ff',
    },
    // Decaying particle trail hazards
    trailHazard: {
      lifetime: 2.0,            // seconds a trail segment remains visible
      hazardDelay: 0.5,         // seconds before a segment becomes dangerous
      damageRadius: 18,         // collision hitbox radius
      integrityDamage: 10,      // integrity lost on collision
      colors: {
        safe: '#00d9ff',        // cyan — newly created, not yet hazardous
        danger: '#ffb300',      // amber — dangerous to touch
        decay: 'rgba(255, 42, 42, 0.35)', // red — fading out
      },
    },
  };

  // ------------------------------------------------------------------
  // Centralized game state — values consumed by the HUD and future phases
  // ------------------------------------------------------------------
  const GAME_STATE = {
    level: 1,
    levelName: 'Containment Chamber',
    objective: 'Align the sextant',
    progress: 0, // 0-100
    batteryA: 100, // 0-100
    batteryB: 100, // 0-100
    survivalTime: 0, // seconds
    integrity: 100, // 0-100
    lives: 3,
  };

  // ------------------------------------------------------------------
  // Alignment state
  // ------------------------------------------------------------------
  let alignmentPointerAngle = 0;          // current pointer direction (radians)
  let alignmentHoldTimer = 0;             // seconds held within tolerance
  let alignmentCompleted = false;         // whether target has been aligned
  let mirrorX = 0;                        // mirror position (calculated each frame)
  let mirrorY = 0;
  let alignmentLastTime = 0;              // for delta-time tracking

  // ------------------------------------------------------------------
  // Safe sea-lane charting state
  // ------------------------------------------------------------------
  let seaLaneCheckpoints = [];            // array of {x, y, requiredAngle, completed}
  let seaLaneCurrentIndex = 0;            // index of checkpoint currently being targeted
  let seaLaneCompletedCount = 0;          // number of checkpoints completed
  let seaLaneRouteCharted = false;        // all checkpoints + destination done
  let seaLaneSignalPulse = 0;             // animated pulse position along current segment (0-1)
  let seaLaneSegmentParticles = [];       // particles when a segment becomes charted

  // ------------------------------------------------------------------
  // Moving shoal hazard state
  // ------------------------------------------------------------------
  let shoals = [];                        // array of {x, y, vx, vy, radius, path, bounds}
  let shoalCollisionCooldown = 0;         // seconds remaining before next penalty allowed

  // ------------------------------------------------------------------
  // Canvas setup
  // ------------------------------------------------------------------
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let centerX = 0;
  let centerY = 0;
  let animationId = null;
  let startTime = 0;

  // Input state
  const keys = new Set();
  let mouseX = centerX;
  let mouseY = centerY;
  let mouseActive = false;

  // HUD element references
  const hudEls = {
    container: null,
    level: null,
    levelName: null,
    objective: null,
    progress: null,
    progressText: null,
    batteryA: null,
    batteryAText: null,
    batteryB: null,
    batteryBText: null,
    time: null,
    integrity: null,
  };

  // ------------------------------------------------------------------
  // Resize handling
  // ------------------------------------------------------------------
  function resize() {
    const container = canvas.parentElement;
    width = container.clientWidth;
    height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;
    placeWarningLights();
    initSeaLaneCheckpoints();
    initShoals();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  // Keyboard input
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    keys.delete(e.key.toLowerCase());
  });

  // Mouse positioning — rig drifts toward cursor
  window.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
    mouseActive = true;
  });

  // Shift key held for dash
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
      keys.add('Shift');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
      keys.delete('Shift');
    }
  });

  // ------------------------------------------------------------------
  // Particle system — atmospheric dust / fog (recycled, no new creation)
  // ------------------------------------------------------------------
  class Particle {
    constructor() {
      this.init();
    }

    init() {
      this.x = Math.random() * width;
      this.y = Math.random() * height;
      this.vx = (Math.random() - 0.5) * 0.25;
      this.vy = (Math.random() - 0.5) * 0.25;
      this.size = Math.random() * 1.5 + 0.5;
      this.alpha = Math.random() * 0.08 + 0.10;
      this.color = Math.random() > 0.5 ? CONFIG.cyan : CONFIG.paleBlue;
      this.life = Math.random() * 200 + 100;
      this.age = 0;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.age += 1;

      // Wrap around screen edges
      if (this.x < 0) this.x = width;
      if (this.x > width) this.x = 0;
      if (this.y < 0) this.y = height;
      if (this.y > height) this.y = 0;

      // Fade and reset when old
      if (this.age >= this.life) {
        this.init();
      }
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha * (1 - this.age / this.life);
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const particles = [];
  for (let i = 0; i < CONFIG.particleCount; i++) {
    particles.push(new Particle());
  }

  // ------------------------------------------------------------------
  // Burst particles — short-lived success burst at alignment completion
  // ------------------------------------------------------------------
  class BurstParticle {
    constructor(x, y, angle) {
      this.x = x;
      this.y = y;
      const speed = Math.random() * 3 + 1;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.size = Math.random() * 2 + 0.5;
      this.alpha = 1;
      this.life = Math.random() * 40 + 20;
      this.age = 0;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.age++;
      this.alpha = Math.max(0, 1 - this.age / this.life);
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.fillStyle = CONFIG.cyan;
      ctx.shadowColor = CONFIG.cyan;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const burstParticles = [];

  function createBurst(x, y, angle) {
    burstParticles.length = 0;
    for (let i = 0; i < 12; i++) {
      const spread = (i / 12) * Math.PI * 2;
      burstParticles.push(new BurstParticle(x, y, spread));
    }
  }

  function updateBurstParticles() {
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const p = burstParticles[i];
      p.update();
      if (p.age >= p.life) {
        burstParticles.splice(i, 1);
      }
    }
  }

  function drawBurstParticles() {
    if (burstParticles.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of burstParticles) {
      p.draw();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Sea-lane segment particles — short-lived burst when a segment is charted
  // ------------------------------------------------------------------
  class SegmentParticle {
    constructor(x, y, angle) {
      this.x = x;
      this.y = y;
      const speed = Math.random() * 2.5 + 0.5;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.size = Math.random() * 1.5 + 0.5;
      this.alpha = 1;
      this.life = Math.random() * 30 + 15;
      this.age = 0;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.age++;
      this.alpha = Math.max(0, 1 - this.age / this.life);
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.fillStyle = CONFIG.seaLane.colors.safe;
      ctx.shadowColor = CONFIG.seaLane.colors.safe;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function createSegmentParticles(x, y, angle) {
    seaLaneSegmentParticles.length = 0;
    for (let i = 0; i < 8; i++) {
      const spread = (i / 8) * Math.PI * 2;
      seaLaneSegmentParticles.push(new SegmentParticle(x, y, spread));
    }
  }

  function updateSegmentParticles() {
    for (let i = seaLaneSegmentParticles.length - 1; i >= 0; i--) {
      const p = seaLaneSegmentParticles[i];
      p.update();
      if (p.age >= p.life) {
        seaLaneSegmentParticles.splice(i, 1);
      }
    }
  }

  function drawSegmentParticles() {
    if (seaLaneSegmentParticles.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of seaLaneSegmentParticles) {
      p.draw();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Initialize sea-lane checkpoints (scales with canvas size)
  // ------------------------------------------------------------------
  function initSeaLaneCheckpoints() {
    const scale = Math.min(width, height) / 400;
    const cx = centerX;
    const cy = centerY;

    // Level 1 checkpoint layout: rig -> CP1 -> CP2 -> CP3 -> Destination
    const layout = [
      { angle: -0.75 * Math.PI, dist: 140, requiredAngle: -0.75 * Math.PI },
      { angle: 0, dist: 190, requiredAngle: 0 },
      { angle: 0.75 * Math.PI, dist: 140, requiredAngle: 0.75 * Math.PI },
      { angle: -0.25 * Math.PI, dist: 210, requiredAngle: -0.25 * Math.PI }, // destination
    ];

    seaLaneCheckpoints = layout.map((cp) => ({
      x: cx + Math.cos(cp.angle) * cp.dist * scale,
      y: cy + Math.sin(cp.angle) * cp.dist * scale,
      requiredAngle: cp.requiredAngle,
      completed: false,
    }));

    seaLaneCurrentIndex = 0;
    seaLaneCompletedCount = 0;
    seaLaneRouteCharted = false;
    seaLaneSignalPulse = 0;
    seaLaneSegmentParticles.length = 0;
  }

  // ------------------------------------------------------------------
  // Shoal class — moving hazard with oscillating path
  // ------------------------------------------------------------------
  class Shoal {
    constructor(index) {
      this.index = index;
      this.radius = CONFIG.shoals.radius;
      this.hitboxRadius = CONFIG.shoals.hitboxRadius;
      this.reset();
    }

    reset() {
      const angle = (this.index / CONFIG.shoals.count) * Math.PI * 2;
      const dist = 180 + (this.index % 3) * 40;
      const scale = Math.min(width, height) / 400;
      this.x = centerX + Math.cos(angle) * dist * scale;
      this.y = centerY + Math.sin(angle) * dist * scale;

      const pathAngle = angle + Math.PI / 2;
      this.pathAngle = pathAngle;
      this.pathLength = 120 + Math.random() * 60;
      this.pathOffset = Math.random() * Math.PI * 2;
      this.speed = CONFIG.shoals.baseSpeed + Math.random() * CONFIG.shoals.speedVariance;
      if (this.index % 2 === 1) this.speed = -this.speed;
      this.pulsePhase = Math.random() * Math.PI * 2;
    }

    update() {
      const t = Date.now() * 0.001 * this.speed + this.pathOffset;
      const oscillation = Math.sin(t);

      this.x = centerX + Math.cos(this.pathAngle) * (oscillation * this.pathLength * 0.5);
      this.y = centerY + Math.sin(this.pathAngle) * (oscillation * this.pathLength * 0.5);

      const m = CONFIG.shoals.hitboxRadius + 10;
      if (this.x < m) this.x = m;
      if (this.x > width - m) this.x = width - m;
      if (this.y < m) this.y = m;
      if (this.y > height - m) this.y = height - m;

      this.pulsePhase += 0.05;
    }

    draw() {
      const pulse = Math.sin(this.pulsePhase) * 0.4 + 0.6;
      const glowAlpha = 0.3 + pulse * 0.4;

      ctx.save();
      ctx.translate(this.x, this.y);

      ctx.strokeStyle = CONFIG.shoals.colors.glow;
      ctx.lineWidth = 2;
      ctx.globalAlpha = glowAlpha;
      ctx.shadowColor = CONFIG.shoals.colors.core;
      ctx.shadowBlur = 12 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = CONFIG.shoals.colors.ring;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.7;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = CONFIG.shoals.colors.core;
      ctx.globalAlpha = 0.9;
      ctx.shadowBlur = 8 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#05070a';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(-this.radius * 0.5, -this.radius * 0.5);
      ctx.lineTo(this.radius * 0.5, this.radius * 0.5);
      ctx.moveTo(this.radius * 0.5, -this.radius * 0.5);
      ctx.lineTo(-this.radius * 0.5, this.radius * 0.5);
      ctx.stroke();

      ctx.restore();
    }
  }
  // ------------------------------------------------------------------
  class Rig {
    constructor() {
      this.x = centerX;
      this.y = centerY;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0; // facing direction in radians
      this.radius = CONFIG.rigRadius;
      this.bobOffset = Math.random() * Math.PI * 2;
    }

    update() {
      // Keyboard acceleration — ArrowLeft/ArrowRight reserved for alignment pointer
      let ax = 0;
      let ay = 0;

      if (keys.has('KeyA') || keys.has('a')) ax -= 1;
      if (keys.has('KeyD') || keys.has('d')) ax += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW') || keys.has('w')) ay -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS') || keys.has('s')) ay += 1;

      // Normalize diagonal input so speed is consistent
      if (ax !== 0 || ay !== 0) {
        const len = Math.sqrt(ax * ax + ay * ay);
        ax /= len;
        ay /= len;
        this.vx += ax * CONFIG.rigAccel;
        this.vy += ay * CONFIG.rigAccel;

        // Face the direction of movement
        this.angle = Math.atan2(ay, ax);
        mouseActive = false;
      } else {
        // Apply friction when no keys pressed
        this.vx *= CONFIG.rigFriction;
        this.vy *= CONFIG.rigFriction;
      }

      // Mouse control: when mouse moves, rig drifts toward it
      if (mouseActive) {
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 4) {
          this.vx += (dx / dist) * CONFIG.rigAccel * 0.6;
          this.vy += (dy / dist) * CONFIG.rigAccel * 0.6;
          this.angle = Math.atan2(dy, dx);
        }
      }

      // Apply velocity
      this.x += this.vx;
      this.y += this.vy;

      // Clamp inside canvas bounds with margin
      const m = CONFIG.rigMargin;
      if (this.x < m) this.x = m;
      if (this.x > width - m) this.x = width - m;
      if (this.y < m) this.y = m;
      if (this.y > height - m) this.y = height - m;

      // Stop tiny residual velocity to save CPU
      if (Math.abs(this.vx) < 0.005) this.vx = 0;
      if (Math.abs(this.vy) < 0.005) this.vy = 0;
    }

    draw(time) {
      const cx = this.x;
      const cy = this.y;
      const bob = Math.sin(time * 0.004 + this.bobOffset) * 1.5;

      ctx.save();
      ctx.translate(cx, cy + bob);

      // Outer targeting reticle (faint, pulsing)
      const pulse = Math.sin(time * 0.005) * 0.3 + 0.7;
      ctx.strokeStyle = CONFIG.rigReticleColor;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.35 * pulse;
      ctx.shadowColor = CONFIG.rigReticleColor;
      ctx.shadowBlur = 6 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();

      // Reticle crosshair
      ctx.beginPath();
      ctx.moveTo(0, -(this.radius + 6));
      ctx.lineTo(0, this.radius + 6);
      ctx.moveTo(-(this.radius + 6), 0);
      ctx.lineTo(this.radius + 6, 0);
      ctx.stroke();

      // Alignment pointer (direction indicator)
      ctx.save();
      ctx.rotate(this.angle);
      ctx.strokeStyle = CONFIG.rigPointerColor;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.85;
      ctx.shadowColor = CONFIG.rigPointerColor;
      ctx.shadowBlur = 10;
      // Pointer shaft
      ctx.beginPath();
      ctx.moveTo(this.radius + 2, 0);
      ctx.lineTo(this.radius + 16, 0);
      ctx.stroke();
      // Pointer arrowhead
      ctx.beginPath();
      ctx.moveTo(this.radius + 16, 0);
      ctx.lineTo(this.radius + 10, -4);
      ctx.lineTo(this.radius + 10, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Central core (glowing)
      ctx.fillStyle = CONFIG.rigCoreColor;
      ctx.globalAlpha = 0.9;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Inner dark core
      ctx.fillStyle = CONFIG.bgColor;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Sector markings around the core (navigation feel)
      ctx.strokeStyle = CONFIG.rigPointerColor;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45;
      ctx.shadowBlur = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r1 = this.radius * 0.55;
        const r2 = this.radius * 0.72;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // ------------------------------------------------------------------
  // Initialize shoals (scales with canvas size)
  // ------------------------------------------------------------------
  function initShoals() {
    shoals = [];
    for (let i = 0; i < CONFIG.shoals.count; i++) {
      shoals.push(new Shoal(i));
    }
    shoalCollisionCooldown = 0;
  }

  // ------------------------------------------------------------------
  // Update shoals — move along oscillating paths
  // ------------------------------------------------------------------
  function updateShoals() {
    for (const shoal of shoals) {
      shoal.update();
    }

    if (shoalCollisionCooldown > 0) {
      shoalCollisionCooldown -= 1 / 60;
      if (shoalCollisionCooldown < 0) shoalCollisionCooldown = 0;
    }
  }

  // ------------------------------------------------------------------
  // Draw shoals
  // ------------------------------------------------------------------
  function drawShoals() {
    for (const shoal of shoals) {
      shoal.draw();
    }
  }

  // ------------------------------------------------------------------
  // Check collisions between rig and shoals
  // ------------------------------------------------------------------
  function checkShoalCollisions() {
    if (shoalCollisionCooldown > 0) return;

    for (const shoal of shoals) {
      const dx = rig.x - shoal.x;
      const dy = rig.y - shoal.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= rig.radius + shoal.hitboxRadius) {
        shoalCollisionCooldown = CONFIG.shoals.cooldownSeconds;
        GAME_STATE.integrity = Math.max(0, GAME_STATE.integrity - CONFIG.shoals.integrityPenalty);
        createBurst(shoal.x, shoal.y, Math.atan2(dy, dx));

        if (GAME_STATE.integrity <= 30) {
          GAME_STATE.objective = 'WARNING — Integrity critical';
        } else if (GAME_STATE.integrity <= 60) {
          GAME_STATE.objective = 'CAUTION — Integrity degraded';
        }

        break;
      }
    }
  }

  // ------------------------------------------------------------------
  // Battery-powered high-speed dash state
  // ------------------------------------------------------------------
  let dashIsActive = false;        // whether a dash is currently in progress
  let dashTimer = 0;               // seconds remaining in current dash
  let dashCooldownTimer = 0;       // seconds remaining before next dash
  let dashTrail = [];              // array of {x, y, age} trail segments
  let dashDirection = { x: 1, y: 0 }; // normalized direction of current dash

  // ------------------------------------------------------------------
  // Decaying trail hazard state
  // ------------------------------------------------------------------
  let trailHazardCooldown = 0;      // seconds before next trail-hazard penalty allowed

  // ------------------------------------------------------------------
  // Dual-battery resource system — drain on active gameplay, recover when idle
  // ------------------------------------------------------------------
  function updateBatteries() {
    const now = Date.now() * 0.001;
    const dt = now - (updateBatteries._last || now);
    updateBatteries._last = now;
    if (dt <= 0) return;

    const alignmentActive = alignmentHoldTimer > 0;
    const rigMoving = Math.abs(rig.vx) > 0.01 || Math.abs(rig.vy) > 0.01;

    if (alignmentActive) {
      GAME_STATE.batteryA = Math.max(0, GAME_STATE.batteryA - CONFIG.battery.drainRate * dt);
    } else {
      GAME_STATE.batteryA = Math.min(CONFIG.battery.maxCapacity, GAME_STATE.batteryA + CONFIG.battery.recoverRate * dt);
    }

    if (rigMoving) {
      GAME_STATE.batteryB = Math.max(0, GAME_STATE.batteryB - CONFIG.battery.drainRate * dt);
    } else {
      GAME_STATE.batteryB = Math.min(CONFIG.battery.maxCapacity, GAME_STATE.batteryB + CONFIG.battery.recoverRate * dt);
    }

    if (GAME_STATE.batteryA <= 0 || GAME_STATE.batteryB <= 0) {
      GAME_STATE.integrity = Math.max(0, GAME_STATE.integrity - CONFIG.battery.depletionPenalty * dt);
      if (GAME_STATE.integrity <= 30) {
        GAME_STATE.objective = 'WARNING — Integrity critical';
      } else if (GAME_STATE.integrity <= 60) {
        GAME_STATE.objective = 'CAUTION — Integrity degraded';
      }
    }
  }

  // ------------------------------------------------------------------
  // High-speed dash — consumes battery, moves rig rapidly in one direction
  // ------------------------------------------------------------------
  function startDash() {
    if (dashIsActive || dashCooldownTimer > 0) return;

    // Determine dash direction from rig movement or facing
    const moving = Math.abs(rig.vx) > 0.01 || Math.abs(rig.vy) > 0.01;
    let dx = rig.vx;
    let dy = rig.vy;
    if (!moving) {
      dx = Math.cos(rig.angle);
      dy = Math.sin(rig.angle);
    }
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.01) return; // no direction to dash

    dashDirection.x = dx / len;
    dashDirection.y = dy / len;

    // Consume battery — prefer Battery B (movement battery), fall back to A
    const cost = CONFIG.dash.batteryCost;
    if (GAME_STATE.batteryB >= cost) {
      GAME_STATE.batteryB = Math.max(0, GAME_STATE.batteryB - cost);
    } else if (GAME_STATE.batteryA >= cost) {
      GAME_STATE.batteryA = Math.max(0, GAME_STATE.batteryA - cost);
    } else {
      return; // insufficient battery
    }

    dashIsActive = true;
    dashTimer = CONFIG.dash.duration;
    dashCooldownTimer = CONFIG.dash.cooldown;
    dashTrail.length = 0;
  }

  function updateDash() {
    // Decrement cooldown
    if (dashCooldownTimer > 0) {
      dashCooldownTimer = Math.max(0, dashCooldownTimer - 1 / 60);
    }

    // Trigger dash on Shift press (edge detection via keys set)
    if (keys.has('Shift')) {
      startDash();
      keys.delete('Shift'); // consume the key press so it doesn't repeat
    }

    // Update dash timer and trail
    if (dashIsActive) {
      dashTimer = Math.max(0, dashTimer - 1 / 60);

      // Record trail position
      dashTrail.push({ x: rig.x, y: rig.y, age: 0 });
      if (dashTrail.length > CONFIG.dash.trailLength) {
        dashTrail.shift();
      }

      // Move rig rapidly along dash direction
      const dashSpeed = CONFIG.dash.speed;
      rig.x += dashDirection.x * dashSpeed;
      rig.y += dashDirection.y * dashSpeed;

      // Clamp to canvas bounds with margin
      const m = CONFIG.rigMargin;
      if (rig.x < m) rig.x = m;
      if (rig.x > width - m) rig.x = width - m;
      if (rig.y < m) rig.y = m;
      if (rig.y > height - m) rig.y = height - m;

      // Trail aging
      for (const t of dashTrail) {
        t.age += 1 / 60;
      }
      dashTrail = dashTrail.filter((t) => t.age < CONFIG.dash.duration);

      if (dashTimer <= 0) {
        dashIsActive = false;
      }
    } else {
      // Age trail even after dash ends
      for (const t of dashTrail) {
        t.age += 1 / 60;
      }
      dashTrail = dashTrail.filter((t) => t.age < CONFIG.dash.duration);
    }
  }

  function drawDashTrail() {
    if (dashTrail.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < dashTrail.length; i++) {
      const t = dashTrail[i];
      const alpha = 1 - t.age / CONFIG.dash.duration;
      const width = 4 * alpha;

      ctx.strokeStyle = CONFIG.dash.trailColor;
      ctx.globalAlpha = 0.6 * alpha;
      ctx.lineWidth = width;
      ctx.shadowColor = CONFIG.dash.trailColor;
      ctx.shadowBlur = 8 * alpha;

      ctx.beginPath();
      ctx.arc(t.x, t.y, width * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Decaying trail hazard logic — trails from dashes become temporary dangers
  // ------------------------------------------------------------------
  function updateTrailHazards() {
    // Decrement hazard cooldown
    if (trailHazardCooldown > 0) {
      trailHazardCooldown = Math.max(0, trailHazardCooldown - 1 / 60);
    }

    // Check collision between rig and each hazardous trail segment
    if (trailHazardCooldown <= 0 && dashTrail.length > 0) {
      for (let i = dashTrail.length - 1; i >= 0; i--) {
        const t = dashTrail[i];

        // Only segments past the hazard delay are dangerous
        if (t.age < CONFIG.trailHazard.hazardDelay) continue;

        const dx = rig.x - t.x;
        const dy = rig.y - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= CONFIG.rigRadius + CONFIG.trailHazard.damageRadius) {
          // Collision with trail hazard
          trailHazardCooldown = CONFIG.shoals.cooldownSeconds;
          GAME_STATE.integrity = Math.max(0, GAME_STATE.integrity - CONFIG.trailHazard.integrityDamage);
          createBurst(t.x, t.y, Math.atan2(dy, dx));

          if (GAME_STATE.integrity <= 30) {
            GAME_STATE.objective = 'WARNING — Integrity critical';
          } else if (GAME_STATE.integrity <= 60) {
            GAME_STATE.objective = 'CAUTION — Integrity degraded';
          }

          break; // one penalty per frame
        }
      }
    }
  }

  function drawTrailHazards() {
    if (dashTrail.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';

    for (const t of dashTrail) {
      const agePct = t.age / CONFIG.trailHazard.lifetime;
      const isHazardous = t.age >= CONFIG.trailHazard.hazardDelay;

      let color, alpha, blur;
      if (isHazardous && agePct > 0.8) {
        // Decaying — red tint
        color = CONFIG.trailHazard.colors.decay;
        alpha = 0.4 * (1 - agePct);
        blur = 4 * (1 - agePct);
      } else if (isHazardous) {
        // Dangerous — amber warning
        color = CONFIG.trailHazard.colors.danger;
        alpha = 0.7 * (1 - agePct);
        blur = 10 * (1 - agePct);
      } else {
        // Safe — cyan, newly created
        color = CONFIG.trailHazard.colors.safe;
        alpha = 0.5 * (1 - agePct);
        blur = 6 * (1 - agePct);
      }

      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;

      const size = 4 * (1 - agePct);
      ctx.beginPath();
      ctx.arc(t.x, t.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  const rig = new Rig();

  // ------------------------------------------------------------------
  // Containment rings — cyclotron visual with ticks & markings
  // ------------------------------------------------------------------
  class Ring {
    constructor(index) {
      this.index = index;
      this.baseRadius = CONFIG.baseRadius + index * CONFIG.ringSpacing;
      this.rotation = Math.random() * Math.PI * 2;
      this.speed = (0.0004 + index * 0.00012) * (index % 2 === 0 ? 1 : -1);
      this.color = index % 2 === 0 ? CONFIG.cyan : CONFIG.paleBlue;
      this.tickCount = 24 + index * 6;
    }

    update() {
      this.rotation += this.speed;
    }

    draw() {
      const scale = Math.min(width, height) / CONFIG.ringScaleBase;
      const radius = this.baseRadius * scale;
      if (radius <= 0) return;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(this.rotation);

      // Main containment ring
      ctx.lineWidth = 1.5 + this.index * 0.5;
      ctx.strokeStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 8 + this.index * 3;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Measurement ticks around the ring
      ctx.lineWidth = 1;
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < this.tickCount; i++) {
        const angle = (i / this.tickCount) * Math.PI * 2;
        const r1 = radius - 6;
        const r2 = radius + 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
        ctx.stroke();
      }

      // Major quadrant markings
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].forEach((angle) => {
        const r1 = radius - 10;
        const r2 = radius + 10;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
        ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
        ctx.stroke();
      });

      ctx.restore();
    }
  }

  const rings = [];
  for (let i = 0; i < CONFIG.ringCount; i++) {
    rings.push(new Ring(i));
  }

  function drawRings() {
    for (const ring of rings) {
      ring.update();
      ring.draw();
    }
  }

  // ------------------------------------------------------------------
  // Warning lights — amber, pulsing with controlled flicker
  // ------------------------------------------------------------------
  class WarningLight {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.baseAlpha = 0.35 + Math.random() * 0.35;
      this.phase = Math.random() * Math.PI * 2;
      this.speed = 0.0018 + Math.random() * 0.0025;
      this.flickerChance = Math.random() > 0.75 ? 0.02 : 0;
      this.size = 3.5 + Math.random() * 2.5;
    }

    draw(time) {
      const pulse = Math.sin(time * this.speed + this.phase) * 0.45 + 0.55;
      let alpha = this.baseAlpha * pulse;
      if (this.flickerChance && Math.random() < this.flickerChance) {
        alpha *= 0.2;
      }
      ctx.save();
      ctx.fillStyle = CONFIG.amber;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = CONFIG.amber;
      ctx.shadowBlur = 10 * pulse;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const warningLights = [];

  function placeWarningLights() {
    warningLights.length = 0;
    const margin = 40;
    const topY = height * 0.18;
    const bottomY = height * 0.82;
    const leftX = width * 0.18;
    const rightX = width * 0.82;
    const positions = [
      { x: leftX, y: topY },
      { x: centerX, y: topY },
      { x: rightX, y: topY },
      { x: leftX, y: bottomY },
      { x: centerX, y: bottomY },
      { x: rightX, y: bottomY },
      { x: margin, y: centerY },
      { x: width - margin, y: centerY },
    ];
    for (const p of positions) {
      warningLights.push(new WarningLight(p.x, p.y));
    }
  }

  function drawWarningLights(time) {
    for (const light of warningLights) {
      light.draw(time);
    }
  }

  // ------------------------------------------------------------------
  // Chamber structure — wall panels, conduits, control console
  // ------------------------------------------------------------------
  function drawBackground() {
    ctx.save();
    ctx.fillStyle = CONFIG.bgColor;
    ctx.fillRect(0, 0, width, height);

    // Radial glow at center
    const gradient = ctx.createRadialGradient(
      centerX, centerY, 0,
      centerX, centerY, Math.max(width, height) * 0.55
    );
    gradient.addColorStop(0, 'rgba(0, 217, 255, 0.04)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  function drawWallPanels() {
    ctx.save();
    const pad = 24;
    const panelW = width * 0.22;
    const panelH = height * 0.16;

    ctx.fillStyle = CONFIG.metalDark;
    ctx.strokeStyle = CONFIG.metalMid;
    ctx.lineWidth = 2;

    const panels = [
      { x: centerX - panelW, y: pad, w: panelW * 2, h: panelH },
      { x: centerX - panelW, y: height - pad - panelH, w: panelW * 2, h: panelH },
      { x: pad, y: centerY - panelH, w: panelW, h: panelH * 2 },
      { x: width - pad - panelW, y: centerY - panelH, w: panelW, h: panelH * 2 },
    ];

    for (const p of panels) {
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      // Corner rivets
      ctx.fillStyle = CONFIG.metalLight;
      const r = 2.5;
      [
        [p.x + r, p.y + r],
        [p.x + p.w - r, p.y + r],
        [p.x + r, p.y + p.h - r],
        [p.x + p.w - r, p.y + p.h - r],
      ].forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
  }

  function drawConduits() {
    ctx.save();
    ctx.strokeStyle = CONFIG.metalMid;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    const drawConduit = (x1, y1, x2, y2, cp1x, cp1y, cp2x, cp2y) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x2, y2);
      ctx.stroke();
    };

    const m = 60;
    drawConduit(m, m * 0.7, centerX, m * 0.5, m * 1.2, m * 0.5, centerX - 80, m * 0.9);
    drawConduit(centerX, m * 0.5, width - m, m * 0.7, centerX + 80, m * 0.9, width - m * 1.2, m * 0.5);

    drawConduit(m, height - m * 0.7, centerX, height - m * 0.5, m * 1.2, height - m * 0.9, centerX - 80, height - m * 0.5);
    drawConduit(centerX, height - m * 0.5, width - m, height - m * 0.7, centerX + 80, height - m * 0.9, width - m * 1.2, height - m * 0.7);

    ctx.restore();
  }

  function drawControlConsole() {
    ctx.save();
    const consoleW = width * 0.5;
    const consoleH = height * 0.14;
    const x = centerX - consoleW / 2;
    const y = height - consoleH - 30;

    // Console base
    ctx.fillStyle = CONFIG.metalDark;
    ctx.fillRect(x, y, consoleW, consoleH);
    ctx.strokeStyle = CONFIG.metalMid;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, consoleW, consoleH);

    // Display screens
    ctx.fillStyle = '#0b1520';
    ctx.fillRect(x + 20, y + 12, 110, 40);
    ctx.fillRect(x + 150, y + 12, 110, 40);
    ctx.strokeStyle = 'rgba(0, 217, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 20, y + 12, 110, 40);
    ctx.strokeRect(x + 150, y + 12, 110, 40);

    // Indicator bars with gentle pulse
    const pulse = Math.sin(Date.now() * 0.005) * 0.4 + 0.6;
    ctx.fillStyle = CONFIG.cyan;
    ctx.globalAlpha = 0.7 * pulse;
    ctx.fillRect(x + 30, y + 24, 40 * pulse, 4);
    ctx.fillRect(x + 160, y + 24, 40 * pulse, 4);

    ctx.restore();
  }

  function drawCenterCore() {
    ctx.save();
    ctx.translate(centerX, centerY);
    const pulse = Math.sin(Date.now() * 0.003) * 0.3 + 0.7;
    const size = 14 + pulse * 6;

    ctx.fillStyle = CONFIG.cyan;
    ctx.shadowColor = CONFIG.cyan;
    ctx.shadowBlur = 15 * pulse;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark core
    ctx.fillStyle = CONFIG.bgColor;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.fillStyle = CONFIG.cyan;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      p.draw();
    }
    ctx.restore();
  }

  function drawFlickerOverlay(time) {
    // Subtle, controlled ambient light flicker across the chamber structure.
    const dip = Math.sin(time * 0.003) > 0.992 ? 0.12 : 0;
    const flicker = Math.sin(time * 0.007) * 0.01 + 0.99 - dip;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, ' + (1 - flicker) + ')';
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // HUD helpers
  // ------------------------------------------------------------------
  function initHUDRefs() {
    hudEls.container = document.getElementById('game-hud');
    hudEls.level = document.getElementById('hud-level');
    hudEls.levelName = document.getElementById('hud-level-name');
    hudEls.objective = document.getElementById('hud-objective');
    hudEls.progress = document.getElementById('hud-progress');
    hudEls.progressText = document.getElementById('hud-progress-text');
    hudEls.batteryA = document.getElementById('hud-battery-a');
    hudEls.batteryAText = document.getElementById('hud-battery-a-text');
    hudEls.batteryB = document.getElementById('hud-battery-b');
    hudEls.batteryBText = document.getElementById('hud-battery-b-text');
    hudEls.time = document.getElementById('hud-time');
    hudEls.integrity = document.getElementById('hud-integrity');
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  function updateHUD(time) {
    if (!hudEls.container) return;

    const survivalSeconds = time / 1000;
    GAME_STATE.survivalTime = survivalSeconds;

    // Level
    if (hudEls.level) hudEls.level.textContent = GAME_STATE.level;
    if (hudEls.levelName) hudEls.levelName.textContent = GAME_STATE.levelName;

    // Objective
    if (hudEls.objective) hudEls.objective.textContent = GAME_STATE.objective;
    if (hudEls.progress) hudEls.progress.style.width = GAME_STATE.progress + '%';
    if (hudEls.progressText) hudEls.progressText.textContent = GAME_STATE.progress + '%';

    // Batteries — amber warning below 30%
    const setBattery = (fillEl, textEl, value) => {
      if (fillEl) {
        fillEl.style.width = value + '%';
        fillEl.classList.toggle('warn', value < 30);
      }
      if (textEl) textEl.textContent = value + '%';
    };
    setBattery(hudEls.batteryA, hudEls.batteryAText, GAME_STATE.batteryA);
    setBattery(hudEls.batteryB, hudEls.batteryBText, GAME_STATE.batteryB);

    // Time
    if (hudEls.time) hudEls.time.textContent = formatTime(survivalSeconds);

    // Integrity
    if (hudEls.integrity) hudEls.integrity.textContent = GAME_STATE.integrity + '%';
  }

  function showHUD() {
    if (hudEls.container) {
      hudEls.container.classList.remove('hud-hidden');
    }
  }

  function hideHUD() {
    if (hudEls.container) {
      hudEls.container.classList.add('hud-hidden');
    }
  }

  // ------------------------------------------------------------------
  // Horizon mirror alignment logic
  // ------------------------------------------------------------------
  function normalizeAngle(a) {
    return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  }

  function angularDifference(a, b) {
    let diff = a - b;
    diff = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
    return diff;
  }

  function updateAlignment(time) {
    const dt = alignmentLastTime === 0 ? 0 : (time - alignmentLastTime) / 1000;
    alignmentLastTime = time;

    // Adjust pointer angle with Left/Right arrows (independent of rig movement)
    if (keys.has('ArrowLeft')) {
      alignmentPointerAngle -= CONFIG.alignment.pointerRotateSpeed;
    }
    if (keys.has('ArrowRight')) {
      alignmentPointerAngle += CONFIG.alignment.pointerRotateSpeed;
    }

    // Mouse control: when cursor is near the mirror, pointer tracks toward it
    const mouseToMirrorDx = mouseX - mirrorX;
    const mouseToMirrorDy = mouseY - mirrorY;
    const mouseToMirrorDist = Math.sqrt(mouseToMirrorDx * mouseToMirrorDx + mouseToMirrorDy * mouseToMirrorDy);
    if (mouseToMirrorDist < 120 && mouseToMirrorDist > 8) {
      alignmentPointerAngle = Math.atan2(mouseToMirrorDy, mouseToMirrorDx);
    }

    alignmentPointerAngle = normalizeAngle(alignmentPointerAngle);

    // Mirror position (recalculated each frame for responsiveness)
    mirrorX = centerX + Math.cos(CONFIG.alignment.mirrorAngle) * CONFIG.alignment.mirrorDistance;
    mirrorY = centerY + Math.sin(CONFIG.alignment.mirrorAngle) * CONFIG.alignment.mirrorDistance;

    // Angular difference between pointer and target
    const diff = angularDifference(alignmentPointerAngle, CONFIG.alignment.targetAngle);
    const absDiff = Math.abs(diff);

    const isAligned = absDiff <= CONFIG.alignment.tolerance;
    const isNearly = absDiff <= CONFIG.alignment.nearTolerance;

    if (!alignmentCompleted) {
      if (isAligned) {
        alignmentHoldTimer += dt;
        if (alignmentHoldTimer >= CONFIG.alignment.holdTime) {
          alignmentCompleted = true;
          GAME_STATE.progress = 100;
          GAME_STATE.objective = 'Alignment locked';
          createBurst(mirrorX, mirrorY, alignmentPointerAngle);
        }
      } else {
        // Decay hold timer when misaligned, faster when far off
        const decayRate = isNearly ? 0.5 : 1.5;
        alignmentHoldTimer = Math.max(0, alignmentHoldTimer - dt * decayRate);
      }
    }

    return { isAligned, isNearly, absDiff, diff, alignmentHoldTimer };
  }

  function drawMirror(state) {
    ctx.save();
    ctx.translate(mirrorX, mirrorY);

    // Mirror base ring
    ctx.fillStyle = CONFIG.metalDark;
    ctx.strokeStyle = CONFIG.metalMid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mirror surface line
    const surfaceAngle = CONFIG.alignment.mirrorAngle + Math.PI / 2;
    ctx.strokeStyle = CONFIG.cyan;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(surfaceAngle) * 9, Math.sin(surfaceAngle) * 9);
    ctx.lineTo(Math.cos(surfaceAngle + Math.PI) * 9, Math.sin(surfaceAngle + Math.PI) * 9);
    ctx.stroke();

    // Target angle indicator (outer ring + marker)
    ctx.strokeStyle = CONFIG.paleBlue;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.rotate(CONFIG.alignment.targetAngle);
    ctx.strokeStyle = CONFIG.paleBlue;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.restore();

    // Rotating alignment pointer
    const pointerColor = state.isAligned
      ? CONFIG.cyan
      : state.isNearly
        ? CONFIG.amber
        : '#ff2a2a';
    const pointerAlpha = state.isAligned ? 0.95 : 0.6;
    const pointerBlur = state.isAligned ? 18 : 6;

    ctx.save();
    ctx.rotate(alignmentPointerAngle);
    ctx.strokeStyle = pointerColor;
    ctx.lineWidth = 3;
    ctx.globalAlpha = pointerAlpha;
    ctx.shadowColor = pointerColor;
    ctx.shadowBlur = pointerBlur;
    // Pointer shaft
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(26, 0);
    ctx.stroke();
    // Pointer head
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(22, -3);
    ctx.lineTo(22, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Hold timer ring (fills up as alignment is held)
    if (!alignmentCompleted && alignmentHoldTimer > 0) {
      const holdPct = alignmentHoldTimer / CONFIG.alignment.holdTime;
      ctx.strokeStyle = CONFIG.cyan;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(0, 0, 16, -0.5 * Math.PI, (-0.5 + holdPct * 2) * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBeam(state) {
    const beamColor = state.isAligned
      ? CONFIG.cyan
      : state.isNearly
        ? CONFIG.amber
        : 'rgba(255, 42, 42, 0.25)';
    const beamAlpha = state.isAligned ? 0.85 : state.isNearly ? 0.5 : 0.3;
    const beamWidth = state.isAligned ? 3.5 : state.isNearly ? 2 : 1;
    const beamBlur = state.isAligned ? 22 : state.isNearly ? 10 : 4;

    ctx.save();
    ctx.globalAlpha = beamAlpha;
    ctx.strokeStyle = beamColor;
    ctx.lineWidth = beamWidth;
    ctx.lineCap = 'round';
    ctx.shadowColor = beamColor;
    ctx.shadowBlur = beamBlur;

    // Beam segment 1: rig -> mirror
    ctx.beginPath();
    ctx.moveTo(rig.x, rig.y);
    ctx.lineTo(mirrorX, mirrorY);
    ctx.stroke();

    // Beam segment 2: mirror -> along pointer direction
    ctx.beginPath();
    ctx.moveTo(mirrorX, mirrorY);
    ctx.lineTo(
      mirrorX + Math.cos(alignmentPointerAngle) * CONFIG.alignment.beamLength,
      mirrorY + Math.sin(alignmentPointerAngle) * CONFIG.alignment.beamLength
    );
    ctx.stroke();

    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Safe sea-lane charting logic
  // ------------------------------------------------------------------
  function updateSeaLane(time) {
    if (seaLaneRouteCharted || seaLaneCheckpoints.length === 0) return;

    const cp = seaLaneCheckpoints[seaLaneCurrentIndex];
    if (!cp) return;

    const dx = rig.x - cp.x;
    const dy = rig.y - cp.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    seaLaneSignalPulse += CONFIG.seaLane.pulseSpeed;
    if (seaLaneSignalPulse > 1) seaLaneSignalPulse = 0;

    const angleDiff = Math.abs(angularDifference(alignmentPointerAngle, cp.requiredAngle));
    const isAlignedForCheckpoint = angleDiff <= CONFIG.alignment.tolerance;

    if (!cp.completed && dist <= CONFIG.seaLane.completionRadius && isAlignedForCheckpoint && alignmentCompleted) {
      cp.completed = true;
      seaLaneCompletedCount++;
      createSegmentParticles(cp.x, cp.y, alignmentPointerAngle);

      if (seaLaneCurrentIndex < seaLaneCheckpoints.length - 1) {
        seaLaneCurrentIndex++;
        alignmentCompleted = false;
        alignmentHoldTimer = 0;
        CONFIG.alignment.targetAngle = seaLaneCheckpoints[seaLaneCurrentIndex].requiredAngle;
        alignmentPointerAngle = 0;
      } else {
        seaLaneRouteCharted = true;
        GAME_STATE.progress = 100;
        GAME_STATE.objective = 'Route charted — safe lane established';
      }

      if (!seaLaneRouteCharted) {
        const remaining = seaLaneCheckpoints.length - seaLaneCurrentIndex;
        GAME_STATE.objective = `Chart lane — ${remaining} checkpoint${remaining !== 1 ? 's' : ''} remaining`;
      }
      GAME_STATE.progress = Math.round((seaLaneCompletedCount / seaLaneCheckpoints.length) * 100);
    }
  }

  function drawSeaLane(time) {
    if (seaLaneCheckpoints.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';

    const routePoints = [{ x: rig.x, y: rig.y }];
    for (const cp of seaLaneCheckpoints) {
      routePoints.push({ x: cp.x, y: cp.y });
    }

    for (let i = 0; i < routePoints.length - 1; i++) {
      const p1 = routePoints[i];
      const p2 = routePoints[i + 1];
      const segmentIndex = i;

      const isCharted = segmentIndex < seaLaneCompletedCount;
      const isCurrent = segmentIndex === seaLaneCompletedCount && !seaLaneRouteCharted;

      let color, alpha, width, blur;
      if (isCharted) {
        color = CONFIG.seaLane.colors.safe;
        alpha = 0.9;
        width = CONFIG.seaLane.segmentWidth;
        blur = 14;
      } else if (isCurrent) {
        color = CONFIG.seaLane.colors.current;
        alpha = 0.6;
        width = CONFIG.seaLane.segmentWidth;
        blur = 8;
      } else {
        color = CONFIG.seaLane.colors.uncharted;
        alpha = 0.25;
        width = 1.5;
        blur = 0;
      }

      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;

      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      if (isCurrent && !seaLaneRouteCharted) {
        const segAngle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const pulseX = p1.x + (p2.x - p1.x) * seaLaneSignalPulse;
        const pulseY = p1.y + (p2.y - p1.y) * seaLaneSignalPulse;
        ctx.strokeStyle = CONFIG.seaLane.colors.safe;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = CONFIG.seaLane.colors.safe;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(pulseX - Math.cos(segAngle) * CONFIG.seaLane.pulseLength,
                   pulseY - Math.sin(segAngle) * CONFIG.seaLane.pulseLength);
        ctx.lineTo(pulseX, pulseY);
        ctx.stroke();
      }
    }

    for (let i = 0; i < seaLaneCheckpoints.length; i++) {
      const cp = seaLaneCheckpoints[i];
      const isCompleted = cp.completed;
      const isCurrent = i === seaLaneCurrentIndex && !seaLaneRouteCharted;

      ctx.fillStyle = isCompleted
        ? CONFIG.seaLane.colors.safe
        : isCurrent
          ? CONFIG.seaLane.colors.current
          : CONFIG.seaLane.colors.uncharted;
      ctx.globalAlpha = isCompleted || isCurrent ? 0.9 : 0.3;
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = isCompleted || isCurrent ? 10 : 0;

      ctx.beginPath();
      ctx.arc(cp.x, cp.y, CONFIG.seaLane.checkpointRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#05070a';
      ctx.globalAlpha = 0.9;
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), cp.x, cp.y);
    }

    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Expose route completion state for later phases
  // ------------------------------------------------------------------
  function isRouteCharted() {
    return seaLaneRouteCharted;
  }

  // ------------------------------------------------------------------
  // Animation loop — requestAnimationFrame with elapsed time
  // ------------------------------------------------------------------
  function animate(timestamp) {
    if (!startTime) startTime = timestamp;
    const time = timestamp - startTime;

    drawBackground();
    drawWallPanels();
    drawConduits();
    drawControlConsole();
    drawRings();
    drawCenterCore();

    // Controlled ambient flicker on structural elements only
    drawFlickerOverlay(time);

    // Self-illuminated effects drawn on top (not dimmed by ambient flicker)
    drawParticles();
    drawWarningLights(time);

    // Horizon mirror alignment — update and draw
    const alignmentState = updateAlignment(time);

    // Beam drawn before rig so rig sits on top
    drawBeam(alignmentState);
    drawMirror(alignmentState);
    updateBurstParticles();
    drawBurstParticles();

    // Safe sea-lane charting — update and draw
    updateSeaLane(time);
    drawSeaLane(time);
    updateSegmentParticles();
    drawSegmentParticles();

    // Moving shoals — update, draw, and collision check
    updateShoals();
    drawShoals();
    checkShoalCollisions();

    // Player rig — drawn last so it sits on top of the chamber
    rig.update();
    rig.draw(time);

    // Update HUD from centralized game state
    updateHUD(time);

    updateBatteries();

    // High-speed dash — update and draw trail
    updateDash();
    drawDashTrail();

animationId = requestAnimationFrame(animate);
  }

  // ------------------------------------------------------------------
  // Start button handling
  // ------------------------------------------------------------------
  const startBtn = document.getElementById('start-btn');

  function startGame() {
    if (startBtn) {
      startBtn.textContent = 'INITIALIZING…';
      startBtn.disabled = true;
    }

    // Fade out the title screen after a short delay
    setTimeout(() => {
      const titleScreen = document.getElementById('title-screen');
      if (titleScreen) {
        titleScreen.style.opacity = '0';
        titleScreen.style.transition = 'opacity 0.6s ease';
        setTimeout(() => {
          titleScreen.style.display = 'none';
        }, 600);
      }

      // Animation loop continues; game mechanics will be added in later phases.
      // Reset alignment state for a fresh game
      alignmentPointerAngle = 0;
      alignmentHoldTimer = 0;
      alignmentCompleted = false;
      GAME_STATE.progress = 0;
      GAME_STATE.objective = 'Align the sextant';
      burstParticles.length = 0;

      // Reset sea-lane charting state for a fresh game
      initSeaLaneCheckpoints();

      // Reset shoal hazards for a fresh game
      initShoals();

      // Reset dual batteries for a fresh game
      GAME_STATE.batteryA = CONFIG.battery.maxCapacity;
      GAME_STATE.batteryB = CONFIG.battery.maxCapacity;

      // Reset dash state for a fresh game
      dashIsActive = false;
      dashTimer = 0;
      dashCooldownTimer = 0;
      dashTrail.length = 0;

      showHUD();
    }, 600);
  }

  if (startBtn) {
    startBtn.addEventListener('click', startGame);
    startBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startGame();
      }
    });
  }

  // ------------------------------------------------------------------
  // Error handling
  // ------------------------------------------------------------------
  window.addEventListener('error', (e) => {
    console.error('G0743 runtime error:', e.message);
  });

  // ------------------------------------------------------------------
  // Initialize
  // ------------------------------------------------------------------
  resize();
  initHUDRefs();
  hideHUD();
  animate();
})();