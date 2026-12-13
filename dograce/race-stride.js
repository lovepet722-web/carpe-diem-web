// Cosmetic only. Position, order and time come from the shared race.
const raceReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

class RaceStride {
  constructor(index, dog, badge, sprite) {
    this.badge = badge;
    this.sprite = sprite;
    this.offset = [0, 2, 1, 3, 2.5, 0.5][index];
    this.rhythm = [1, .98, 1.022, .992, 1.012, .972][index];
    const trail = document.createElement('canvas');
    trail.width = 450;
    trail.height = 75;
    trail.className = 'strideTrail';
    trail.setAttribute('aria-hidden', 'true');
    dog.prepend(trail);
    this.ctx = trail.getContext('2d');
    this.glow = this.ctx.createRadialGradient(207, 66, 0, 207, 66, 98);
    this.glow.addColorStop(0, '#87efff');
    this.glow.addColorStop(1, 'transparent');
    this.reset();
  }

  cancelHighlights() {
    this.laneEffect?.cancel();
    this.rankEffect?.cancel();
    this.laneEffect = this.rankEffect = null;
  }

  reset() {
    this.cancelHighlights();
    this.time = 0;
    this.progress = 0;
    this.speed = 0;
    this.phase = this.offset;
    this.rank = 0;
    this.passUntil = 0;
    this.lastPaint = -1;
    this.landing = null;
    this.clearTrail();
  }

  clearTrail() {
    if (this.trailVisible) this.ctx.clearRect(0, 0, 450, 75);
    this.trailVisible = false;
  }

  update(elapsed, duration, positions, order, rank, strides) {
    const progress = positions[order[rank]];
    const dt = elapsed - this.time;
    const delta = progress - this.progress;
    const resume = dt > .35 || dt < 0;
    const reduced = raceReducedMotion.matches;
    const previousSpeed = this.speed;
    const remaining = duration - elapsed;
    // One unit of speed is a complete track per race duration.
    if (resume || reduced || remaining <= 0) this.cancelHighlights();
    if (resume) {
      this.speed = 0;
      this.landing = null;
      this.passUntil = 0;
      this.lastPaint = -1;
    } else if (dt > 0) {
      const measured = Math.max(0, delta * duration / dt);
      this.speed += (measured - this.speed) * (1 - Math.exp(-dt / .105));
    }

    const place = rank + 1;
    if (this.rank !== place) {
      if (!reduced && !resume && this.rank && elapsed > .2 && remaining > 0) {
        if (place < this.rank) {
          this.passUntil = elapsed + .38;
          this.laneEffect?.cancel();
          this.laneEffect = this.badge.parentElement.animate([
            {boxShadow:'inset 0 -2px 0 #ffe18a, inset 0 -12px 22px #ffbd4b52'},
            {boxShadow:'inset 0 -2px 0 #83fff5, inset 0 -12px 22px #58dbff44',offset:.38},
            {boxShadow:'none'}
          ], {duration:380, easing:'ease-out'});
        }
        this.rankEffect?.cancel();
        this.rankEffect = this.badge.animate([
          {transform:'translateY(3px)', color:'#fff'},
          {transform:'translateY(-1px)', color:'#75ffe6', offset:.45},
          {transform:'none'}
        ], {duration:250, easing:'ease-out'});
      }
      this.badge.textContent = place + '위';
      this.rank = place;
    }
    this.time = elapsed;
    this.progress = progress;
    // Keep the running gait visible. Reduced motion suppresses only extra effects.
    if (elapsed <= 0 || remaining <= 0) {
      this.clearTrail();
      return 0;
    }
    if (delta <= 0 || dt <= 0 || resume) {
      if (resume || dt > 0) this.clearTrail();
      return Math.floor(this.phase) % 22;
    }

    const sprint = Math.min(1, Math.max(0, (5 - remaining) / .65));
    const acceleration = Math.max(0, this.speed - previousSpeed) / dt;
    const passing = Math.max(0, (this.passUntil - elapsed) / .38);
    const ahead = rank > 0 ? order[rank - 1] : -1;
    const gap = ahead < 0 ? Infinity : positions[ahead] - progress;
    // Build the wake as a faster runner closes the gap. No positional offsets.
    const closing = gap < .036 ? Math.max(0, this.speed - strides[ahead].speed) : 0;
    const chase = Math.min(1, closing * 3) * Math.max(0, 1 - gap / .036);
    const duel = sprint > 0 && (gap < .026 ||
      (rank < 5 && progress - positions[order[rank + 1]] < .026));

    // The sheet has two strides per 22 cells. Integrating cadence keeps the
    // legs in phase across speed changes instead of jumping to another pose.
    const cadence = Math.min(49, (12 + 22 * this.speed + sprint * 5) * this.rhythm);
    if (remaining < .52) {
      // Complete the last stride on the grounded frame used by travelDistance.
      if (!this.landing) {
        const target = Math.round((this.phase + cadence * remaining * .8) / 22) * 22;
        this.landing = {from:this.phase, to:Math.max(target, Math.ceil(this.phase / 22) * 22), span:remaining + dt};
      }
      const {from, to, span} = this.landing;
      this.phase = from + (to - from) * (1 - Math.pow(remaining / span, 1.25));
    } else {
      this.phase += cadence * dt;
    }
    const frame = Math.floor(this.phase) % 22;
    if (reduced) {
      this.clearTrail();
    } else if (elapsed - this.lastPaint >= 1 / 45) {
      this.lastPaint = elapsed;
      const boost = Math.min(1, acceleration * .12 + passing + chase * .72 + (duel ? .3 : 0));
      this.paintTrail(elapsed, frame, sprint, boost, passing);
    }
    return frame;
  }

  paintTrail(time, frame, sprint, boost, passing) {
    const ctx = this.ctx;
    const strength = Math.min(1, this.speed * .45 + boost * .4 + sprint * .36);
    ctx.clearRect(0, 0, 450, 75);
    this.trailVisible = true;
    ctx.globalAlpha = strength * .32 + passing * .14;
    ctx.fillStyle = this.glow;
    ctx.fillRect(100, 0, 215, 75);
    if (strength > .6) {
      ctx.globalAlpha = (strength - .6) * .35;
      ctx.drawImage(this.sprite, 136, 0);
    }

    // Local origin of the 150 x 75 runner is (150, 0); trails stay behind it.
    const length = 18 + 63 * strength + 22 * passing;
    ctx.fillStyle = passing ? '#ffe792' : '#b3f6ff';
    for (let i = 0; i < 4; i++) {
      const pulse = (time * 3 + i * .37 + this.offset) % 1;
      ctx.globalAlpha = strength * (.15 + .55 * Math.sin(pulse * Math.PI));
      ctx.fillRect(171 - pulse * 35 - length * (1 - i * .13), 24 + i * 9,
        length * (1 - i * .13), i === 1 ? 2 : 1);
    }

    // Bursts follow the two push-offs in the original sprite sequence.
    const kick = (frame % 11) < 5 ? 1 : .45;
    ctx.fillStyle = sprint ? '#ffdda4' : '#c4d6dc';
    for (let i = 0; i < 4 + strength * 5 + sprint * 2; i++) {
      const age = (time * 3.4 + i * .618 + this.offset) % 1;
      const x = 189 - age * (46 + strength * 60) - (i % 3) * 7;
      const y = 69 - Math.sin(age * Math.PI) * (4 + (i % 4) * 3);
      ctx.globalAlpha = (1 - age) * strength * kick;
      ctx.beginPath();
      ctx.arc(x, y, 1 + (i % 3) * .8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
