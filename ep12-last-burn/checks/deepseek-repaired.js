function stepSim(dt){
  if(!sim.running || sim.finished) return;

  // Handle immediate ignition / already at or below ignition altitude
  // (including dt=0 and events coincident with ignition)
  const ignitionNeeded = !sim.engineCut && !sim.engineFiring &&
    sim.alt <= sim.ignitionAlt;

  // We must process events in chronological order within the step:
  // 1) ignition event (if pending)
  // 2) cutoff event (velocity reaches zero while firing)
  // 3) touchdown event
  // Because ignition can occur at the start of the step, and cutoff can occur
  // mid-step, we advance in segments using exact constant-acceleration math.

  let remaining = dt;
  let localTime = 0; // accumulated time within this step
  let guard = 0;

  // Ensure we always advance sim.time by full dt even if events occur,
  // but track touchdown elapsed time accurately.

  // Helper to integrate a segment with constant accel a, duration segDt,
  // starting from current sim.alt and sim.vel. Returns event info.
  // We'll inline logic for clarity.

  // First, if ignition is pending and alt <= ignitionAlt, ignite immediately
  // at the start of this step (time 0 within step).
  if(ignitionNeeded){
    sim.engineFiring = true;
    sim.ignitionTime = sim.time;
    sim.phase = 'engine';
    playIgnition();
    startEngineLoop();
  }

  // Now loop segments. We need to handle:
  // - If engine firing, cutoff when vel reaches 0 (upward) -> engineCut
  // - Touchdown when alt reaches 0
  // - Otherwise integrate to end of dt.
  // Because vel is negative downward initially, "reaches zero" means vel >= 0
  // (moving upward or stopped). Actually thrust ends when downward speed
  // reaches zero, i.e., vel becomes >= 0 (vel is negative downward, so
  // downward speed = -vel; reaching zero means vel >= 0). We'll treat
  // cutoff when vel >= 0 while firing.
  // Note: after cutoff, gravity resumes immediately.

  // We'll use a while loop with remaining time.
  // Need to be careful: if ignition occurs mid-step (alt crosses ignitionAlt
  // during descent), we must split the step at the crossing time.
  // The original code ignited at the start of the step if alt <= ignitionAlt.
  // But the spec says "When descending through the selected altitude, ignite once."
  // That means ignition should happen exactly when alt crosses ignitionAlt.
  // If alt is already <= ignitionAlt at step start (e.g., dt=0 or first step
  // after crossing in a previous step), ignite immediately.
  // We'll handle crossing detection.

  // However, the original stepSim already ignited at the start of the step if
  // alt <= ignitionAlt. But for fractional ignition settings, the crossing
  // might happen mid-step. We must detect crossing exactly.

  // Let's restructure: We'll process the step in segments, detecting:
  // - ignition crossing (if not yet fired and not cut)
  // - cutoff (vel >= 0 while firing)
  // - touchdown (alt <= 0)

  // We'll start from current sim.alt, sim.vel, sim.time.
  // We'll advance by segments.

  // To avoid infinite loops, limit iterations.
  let iterations = 0;
  const maxIter = 10;

  // We'll track whether we already ignited in this step.
  let ignitedThisStep = false;

  // If ignitionNeeded was true above, we already ignited at step start.
  // But we also need to handle crossing mid-step if alt > ignitionAlt at start
  // and descending through it.

  // Determine current acceleration based on engine state.
  // We'll recompute each segment.

  // We need to handle the case where ignition happens mid-step:
  // We split the step at the crossing time.

  // Also handle immediate ignition: if alt <= ignitionAlt at start and not cut,
  // ignite immediately (already done above if ignitionNeeded).

  // Now, if we already ignited at start, we don't need to detect crossing again
  // unless engineCut becomes true later (but then ignition is spent).
  // Actually engineCut means engine permanently spent; no re-ignition.

  // Let's implement segment loop.

  // We'll use a helper to compute exact time to reach a target altitude
  // under constant acceleration, or time to reach zero velocity.

  // We'll track if we've already handled ignition at start.
  let ignitionHandled = ignitionNeeded;

  // If ignitionNeeded was true, we ignited above. But we must also consider
  // that ignition could happen at time 0 within step if alt == ignitionAlt
  // exactly? The spec: "When descending through the selected altitude, ignite once."
  // If alt == ignitionAlt exactly at step start, that's "descending through"
  // (already at it). So ignition at start is correct.

  // However, if alt > ignitionAlt at start and we descend through it mid-step,
  // we need to split.

  // We'll loop until remaining <= 0 or finished.

  // We'll also need to handle the case where dt is 0 or negative.
  if(dt <= 0){
    // Still need to process immediate events? The original returned if dt<=0?
    // Actually original didn't check dt<=0. We'll handle dt=0 by processing
    // immediate ignition/contact if conditions met.
    // But we must not advance time.
    // We'll just handle immediate ignition if alt <= ignitionAlt and not cut.
    // and touchdown if alt <= 0.
    // But original code would have dt=0 and still check ignition and contact.
    // Let's handle dt=0 separately at end? We'll let the loop handle with
    // remaining=0 and check events.
  }

  // We'll use a while loop with remaining > 0, but also handle dt=0 case
  // by checking immediate events.

  // Let's define a function to integrate a segment of duration segDt with
  // constant acceleration a, starting from current sim.alt, sim.vel.
  // Returns new alt, vel, and event flags.

  // We'll inline.

  // We need to be careful about the order of events:
  // 1) Ignition crossing (if not fired and not cut)
  // 2) Cutoff (if firing and vel reaches >= 0)
  // 3) Touchdown (alt <= 0)

  // We'll process in chronological order within the step.

  // Let's start.

  let segStartTime = sim.time;
  let segStartAlt = sim.alt;
  let segStartVel = sim.vel;

  // We'll accumulate time within step.
  let elapsedInStep = 0;

  // We'll use a loop that advances by the smallest event time.

  // To avoid infinite loops, we'll limit iterations.
  let loopCount = 0;
  const maxLoops = 20;

  // We'll track if we've already ignited at start.
  let ignitedAtStart = ignitionNeeded;

  // If ignitionNeeded was true, we already set engineFiring etc above.
  // But we also need to set ignitedThisStep? We'll use a flag.

  // We'll handle dt=0 case: just check immediate events.
  if(dt <= 0){
    // Check touchdown if alt <= 0
    if(sim.alt <= 0){
      // Handle touchdown at current state
      sim.alt = 0;
      sim.touchdownSpeed = Math.abs(sim.vel);
      sim.landed = true;
      if(sim.touchdownSpeed <= SUCCESS_SPEED){
        sim.outcome = 'success';
        sim.crashed = false;
        sim.padGlow = 1.0;
        sim.settleTimer = 0;
        playSuccessTone();
        sim.successTonePlayed = true;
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
    // Check ignition if alt <= ignitionAlt and not cut
    if(!sim.engineCut && !sim.engineFiring && sim.alt <= sim.ignitionAlt){
      sim.engineFiring = true;
      sim.ignitionTime = sim.time;
      sim.phase = 'engine';
      playIgnition();
      startEngineLoop();
    }
    return;
  }

  // Main loop for dt > 0
  while(remaining > 1e-12 && !sim.finished && loopCount < maxLoops){
    loopCount++;

    // Determine current acceleration
    let a;
    if(sim.engineFiring && !sim.engineCut){
      a = NET_ACC; // upward
    } else {
      a = -GRAV; // downward
    }

    // Current state
    const alt0 = sim.alt;
    const vel0 = sim.vel;

    // We need to find the earliest event time within remaining:
    // - ignition crossing (if not fired and not cut, and alt0 > ignitionAlt
    //   and vel0 < 0, descending through ignitionAlt)
    // - cutoff (if firing and vel0 < 0 and a > 0, vel reaches 0)
    // - touchdown (alt reaches 0)
    // We'll compute candidate times.

    let eventTime = remaining; // default: advance full remaining
    let eventType = 'none';

    // Candidate 1: ignition crossing
    // Only if not fired and not cut, and alt0 > ignitionAlt, and vel0 < 0
    // (descending). Also if alt0 == ignitionAlt? Already handled at start.
    // If alt0 > ignitionAlt and we will cross it.
    if(!sim.engineFiring && !sim.engineCut && alt0 > sim.ignitionAlt && vel0 < 0){
      // Solve alt(t) = ignitionAlt: alt0 + vel0*t + 0.5*a*t^2 = ignitionAlt
      // with a = -GRAV (since not firing)
      const aIgn = -GRAV;
      const c = alt0 - sim.ignitionAlt;
      // 0.5*a*t^2 + vel0*t + c = 0
      // discriminant
      const disc = vel0*vel0 - 2*aIgn*c;
      if(disc >= 0){
        const sqrtDisc = Math.sqrt(disc);
        // roots: (-vel0 ± sqrtDisc) / aIgn
        // We need smallest positive root.
        // Since aIgn < 0, denominator negative.
        // We'll compute both and pick smallest positive.
        const t1 = (-vel0 - sqrtDisc) / aIgn;
        const t2 = (-vel0 + sqrtDisc) / aIgn;
        let tCross = Infinity;
        if(t1 > 0 && t1 < tCross) tCross = t1;
        if(t2 > 0 && t2 < tCross) tCross = t2;
        if(tCross > 0 && tCross <= remaining + 1e-12){
          eventTime = Math.min(eventTime, tCross);
          eventType = 'ignition';
        }
      }
    }

    // Candidate 2: cutoff (vel reaches 0 while firing)
    // Only if firing and not cut, and vel0 < 0 and a > 0
    if(sim.engineFiring && !sim.engineCut && vel0 < 0 && a > 0){
      // vel(t) = vel0 + a*t = 0 => t = -vel0 / a
      const tCut = -vel0 / a;
      if(tCut > 0 && tCut <= remaining + 1e-12){
        if(tCut < eventTime){
          eventTime = tCut;
          eventType = 'cutoff';
        } else if(Math.abs(tCut - eventTime) < 1e-12 && eventType === 'none'){
          // tie, handle cutoff
          eventType = 'cutoff';
        }
      }
    }

    // Candidate 3: touchdown (alt reaches 0)
    // Solve alt(t) = 0: alt0 + vel0*t + 0.5*a*t^2 = 0
    // We need smallest positive root.
    // Use quadratic formula.
    // discriminant
    const discGround = vel0*vel0 - 2*a*alt0;
    if(discGround >= 0){
      const sqrtDisc = Math.sqrt(discGround);
      // roots: (-vel0 ± sqrtDisc) / a
      // We need smallest positive root.
      let tHit = Infinity;
      if(Math.abs(a) < 1e-12){
        // linear: vel0*t + alt0 = 0 => t = -alt0/vel0
        if(Math.abs(vel0) > 1e-12){
          const tLin = -alt0 / vel0;
          if(tLin > 0) tHit = tLin;
        }
      } else {
        const t1 = (-vel0 - sqrtDisc) / a;
        const t2 = (-vel0 + sqrtDisc) / a;
        if(t1 > 0 && t1 < tHit) tHit = t1;
        if(t2 > 0 && t2 < tHit) tHit = t2;
      }
      if(tHit > 0 && tHit <= remaining + 1e-12){
        if(tHit < eventTime){
          eventTime = tHit;
          eventType = 'touchdown';
        } else if(Math.abs(tHit - eventTime) < 1e-12 && eventType === 'none'){
          eventType = 'touchdown';
        }
      }
    }

    // Clamp eventTime to remaining
    if(eventTime > remaining) eventTime = remaining;

    // Advance by eventTime
    const segDt = eventTime;

    // Integrate
    const newVel = vel0 + a * segDt;
    const newAlt = alt0 + vel0 * segDt + 0.5 * a * segDt * segDt;

    // Update sim
    sim.vel = newVel;
    sim.alt = newAlt;
    sim.time += segDt;
    remaining -= segDt;

    // Handle event
    if(eventType === 'ignition'){
      // Ignite
      sim.engineFiring = true;
      sim.ignitionTime = sim.time;
      sim.phase = 'engine';
      playIgnition();
      startEngineLoop();
      // Note: after ignition, acceleration changes for next segment.
      // We'll continue loop.
      // Also, we must check if alt <= 0 at ignition? (contact coincident)
      // We'll handle touchdown in next iteration if alt <= 0.
      // But if alt <= 0 exactly at ignition, we should handle touchdown.
      // We'll check alt <= 0 at end of segment.
      // Also, if ignition happens exactly at alt=0? That's contact coincident.
      // We'll handle in touchdown check below.
    } else if(eventType === 'cutoff'){
      // Cutoff
      sim.engineFiring = false;
      sim.engineCut = true;
      stopEngineLoop();
      // Gravity resumes immediately.
    } else if(eventType === 'touchdown'){
      // Touchdown
      // Clamp alt to 0
      sim.alt = 0;
      sim.touchdownSpeed = Math.abs(sim.vel);
      sim.landed = true;
      if(sim.touchdownSpeed <= SUCCESS_SPEED){
        sim.outcome = 'success';
        sim.crashed = false;
        sim.padGlow = 1.0;
        sim.settleTimer = 0;
        playSuccessTone();
        sim.successTonePlayed = true;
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

    // Check if alt <= 0 after segment (touchdown might have occurred
    // without being detected as event due to numeric precision)
    if(sim.alt <= 0 && !sim.finished){
      // Handle touchdown
      sim.alt = 0;
      sim.touchdownSpeed = Math.abs(sim.vel);
      sim.landed = true;
      if(sim.touchdownSpeed <= SUCCESS_SPEED){
        sim.outcome = 'success';
        sim.crashed = false;
        sim.padGlow = 1.0;
        sim.settleTimer = 0;
        playSuccessTone();
        sim.successTonePlayed = true;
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

    // Check cutoff condition if firing and vel >= 0
    if(sim.engineFiring && !sim.engineCut && sim.vel >= 0){
      sim.engineFiring = false;
      sim.engineCut = true;
      stopEngineLoop();
    }

    // Check ignition condition if not fired and not cut and alt <= ignitionAlt
    // (for cases where ignition crossing was missed due to numeric precision)
    if(!sim.engineFiring && !sim.engineCut && sim.alt <= sim.ignitionAlt){
      sim.engineFiring = true;
      sim.ignitionTime = sim.time;
      sim.phase = 'engine';
      playIgnition();
      startEngineLoop();
    }

    // Break if finished
    if(sim.finished) break;

    // If remaining is very small, break to avoid infinite loop
    if(remaining < 1e-12) break;
  }

  // Ensure we consumed full dt if not finished (numeric drift)
  if(!sim.finished && remaining > 1e-12){
    // Advance remaining with current acceleration
    let a;
    if(sim.engineFiring && !sim.engineCut){
      a = NET_ACC;
    } else {
      a = -GRAV;
    }
    const vel0 = sim.vel;
    const alt0 = sim.alt;
    sim.vel = vel0 + a * remaining;
    sim.alt = alt0 + vel0 * remaining + 0.5 * a * remaining * remaining;
    sim.time += remaining;

    // Check touchdown
    if(sim.alt <= 0){
      sim.alt = 0;
      sim.touchdownSpeed = Math.abs(sim.vel);
      sim.landed = true;
      if(sim.touchdownSpeed <= SUCCESS_SPEED){
        sim.outcome = 'success';
        sim.crashed = false;
        sim.padGlow = 1.0;
        sim.settleTimer = 0;
        playSuccessTone();
        sim.successTonePlayed = true;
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

    // Check cutoff
    if(sim.engineFiring && !sim.engineCut && sim.vel >= 0){
      sim.engineFiring = false;
      sim.engineCut = true;
      stopEngineLoop();
    }

    // Check ignition
    if(!sim.engineFiring && !sim.engineCut && sim.alt <= sim.ignitionAlt){
      sim.engineFiring = true;
      sim.ignitionTime = sim.time;
      sim.phase = 'engine';
      playIgnition();
      startEngineLoop();
    }
  }

  // Final check for immediate ignition if not fired and not cut
  // (e.g., if dt was very small and alt <= ignitionAlt at start)
  if(!sim.finished && !sim.engineFiring && !sim.engineCut && sim.alt <= sim.ignitionAlt){
    sim.engineFiring = true;
    sim.ignitionTime = sim.time;
    sim.phase = 'engine';
    playIgnition();
    startEngineLoop();
  }

  // Final check for touchdown if alt <= 0
  if(!sim.finished && sim.alt <= 0){
    sim.alt = 0;
    sim.touchdownSpeed = Math.abs(sim.vel);
    sim.landed = true;
    if(sim.touchdownSpeed <= SUCCESS_SPEED){
      sim.outcome = 'success';
      sim.crashed = false;
      sim.padGlow = 1.0;
      sim.settleTimer = 0;
      playSuccessTone();
      sim.successTonePlayed = true;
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

  // Final cutoff check
  if(!sim.finished && sim.engineFiring && !sim.engineCut && sim.vel >= 0){
    sim.engineFiring = false;
    sim.engineCut = true;
    stopEngineLoop();
  }
}
