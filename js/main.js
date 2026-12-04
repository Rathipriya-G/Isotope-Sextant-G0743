/* ========================================
   G0743: Isotope Sextant — Phase 2 — Atmospheric Cyclotron Chamber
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
  };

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
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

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
  animate();
})();