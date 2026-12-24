/* Crownvale — Explicit Finite State Machine (FSM) for Units
 * States: IDLE -> MOVE -> CHASE -> ATTACK -> DEAD
 */
(function (root) {
  "use strict";

  const STATES = {
    IDLE: "IDLE",
    MOVE: "MOVE",
    CHASE: "CHASE",
    ATTACK: "ATTACK",
    DEAD: "DEAD"
  };

  function setState(unit, next) {
    if (unit.state === next) return;
    unit.state = next;
    unit.stateTime = 0;
  }

  function stepUnitState(unit, dt, ctx) {
    if (unit.hp <= 0) {
      setState(unit, STATES.DEAD);
      return;
    }
    unit.stateTime = (unit.stateTime || 0) + dt;
    unit.atkCd = Math.max(0, (unit.atkCd || 0) - dt);
    unit.hitFlash = Math.max(0, (unit.hitFlash || 0) - dt);

    const target = ctx.findTarget(unit);
    if (!target) {
      if (unit.patrolX !== undefined && unit.patrolY !== undefined) {
        const d = Math.hypot(unit.patrolX - unit.x, unit.patrolY - unit.y);
        if (d > 0.25) {
          setState(unit, STATES.MOVE);
          ctx.moveToward(unit, unit.patrolX, unit.patrolY, dt);
          return;
        }
      }
      setState(unit, STATES.IDLE);
      return;
    }

    const tx = target.x;
    const ty = target.y;
    const dist = Math.hypot(tx - unit.x, ty - unit.y);
    const atkRange = (unit.range || 0.9) + (target.radius || 0.35);

    if (dist <= atkRange) {
      setState(unit, STATES.ATTACK);
      unit.facing = tx >= unit.x ? 1 : -1;
      if (unit.atkCd <= 0) {
        ctx.performAttack(unit, target);
        unit.atkCd = unit.atkRate || 1.0;
        unit.lunge = 1.0;
      }
    } else {
      setState(unit, STATES.CHASE);
      ctx.chaseTarget(unit, target, dt);
    }
  }

  root.CV_FSM = { STATES, setState, stepUnitState };
})(window);
