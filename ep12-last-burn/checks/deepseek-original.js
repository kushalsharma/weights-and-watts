  function stepSim(dt){
    if(!sim.running || sim.finished) return;

    sim.time += dt;

    // Determine engine firing
    if(!sim.engineCut && sim.alt <= sim.ignitionAlt && !sim.engineFiring){
      sim.engineFiring = true;
      sim.ignitionTime = sim.time;
      sim.phase = 'engine';
      playIgnition();
      startEngineLoop();
    }

    // Acceleration
    let acc;
    if(sim.engineFiring && !sim.engineCut){
      // Net upward acceleration 4 m/s^2
      acc = NET_ACC; // upward
    } else {
      // Gravity only, downward
      acc = -GRAV;
    }

    // Integrate with precise constant-acceleration equations
    // We use analytic updates for each frame step.
    const prevAlt = sim.alt;
    const prevVel = sim.vel;

    // v = v0 + a*t
    // For downward velocity, we treat positive as upward.
    // Our sim.vel is negative downward (starts -8).
    // Let's define vel as vertical velocity (positive = upward).
    // So initial vel = -8 (downward).
    // Gravity acceleration = -1.6 (downward).
    // Engine net acceleration = +4.0 (upward).
    let a = acc; // positive upward or negative downward

    // Update velocity
    let newVel = prevVel + a * dt;
    let newAlt = prevAlt + prevVel * dt + 0.5 * a * dt * dt;

    // Check ground contact
    if(newAlt <= 0){
      // Find exact time to ground using quadratic: alt = 0
      // 0.5*a*t^2 + prevVel*t + prevAlt = 0
      let tHit = dt;
      if(Math.abs(a) < 1e-9){
        tHit = prevAlt > 0 ? prevAlt / Math.max(0.0001, -prevVel) : 0;
      } else {
        const disc = prevVel*prevVel - 2*a*prevAlt;
        if(disc >= 0){
          const t1 = (-prevVel - Math.sqrt(disc)) / a;
          const t2 = (-prevVel + Math.sqrt(disc)) / a;
          // choose smallest positive
          const cands = [t1, t2].filter(t => t >= 0);
          tHit = cands.length ? Math.min(...cands) : dt;
        }
      }
      // clamp
      if(tHit < 0) tHit = 0;
      if(tHit > dt) tHit = dt;

      const hitVel = prevVel + a * tHit;
      const hitAlt = 0;

      sim.alt = hitAlt;
      sim.vel = hitVel;
      sim.time += tHit;

      // Evaluate touchdown speed
      sim.touchdownSpeed = Math.abs(hitVel);
      sim.landed = true;

      if(sim.touchdownSpeed <= SUCCESS_SPEED){
        sim.outcome = 'success';
        sim.crashed = false;
        sim.padGlow = 1.0;
        sim.settleTimer = 0;
        playSuccessTone();
        sim.successTonePlayed = true;
        // spawn gentle dust
        spawnDust(0, 0, 18, Math.PI*0.9, true);
      } else {
        sim.outcome = 'fail';
        sim.crashed = true;
        sim.shake = 1.0;
        sim.lastImpactX = 0;
        sim.lastImpactY = 0;
        sim.impactTime = sim.time;
        playImpact();
        playFailTone();
        sim.failTonePlayed = true;
        spawnExplosion(0, 0);
      }
      sim.engineFiring = false;
      sim.engineCut = true;
      stopEngineLoop();
      sim.finished = true;
      sim.running = false;
      sim.phase = 'post';
      showOverlay();
      return;
    }

    sim.vel = newVel;
    sim.alt = newAlt;

    // Engine cutoff if upward velocity reaches zero (or becomes positive)
    if(sim.engineFiring && !sim.engineCut){
      if(sim.vel >= 0){
        sim.engineFiring = false;
        sim.engineCut = true;
        stopEngineLoop();
      }
    }

    // If engine cut and not firing, gravity resumes (already handled by acc logic)
    // Check if engine was cut and we're falling again
    if(sim.engineCut && !sim.engineFiring){
      // already gravity-only
    }
  }
