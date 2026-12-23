/**
 * brain.js — finite state machine (FSM) for game AI.
 *
 * Kyun FSM: if-else ka dher banta jaata hai ("agar dushman dekha to...,
 * agar paas aaya to..., agar kho gaya to..."). FSM me har state ka apna
 * kaam, aur transition saaf likha hota hai. Test karna aasan.
 *
 * States: idle -> patrol -> chase -> attack -> flee -> dead
 */
(function (root) {
  'use strict';

  function Brain(states, initial) {
    this.states = states;          // {name: {enter, update, exit}}
    this.state = initial;
    this.time = 0;                 // is state me kitna time
    this.blackboard = {};          // shared data
    if (states[initial] && states[initial].enter) {
      states[initial].enter(this);
    }
  }

  /** State badlo — exit purana, enter naya. */
  Brain.prototype.change = function (name) {
    if (name === this.state) return false;
    const cur = this.states[this.state];
    if (cur && cur.exit) cur.exit(this);
    this.state = name;
    this.time = 0;
    const nxt = this.states[name];
    if (nxt && nxt.enter) nxt.enter(this);
    return true;
  };

  Brain.prototype.update = function (dt) {
    this.time += dt;
    const s = this.states[this.state];
    if (s && s.update) s.update(this, dt);
  };

  /** Dushman ka poora dimaag — ready-made. */
  function enemyBrain(opt) {
    opt = opt || {};
    const sight = opt.sight || 6;        // meter
    const reach = opt.reach || 1.2;      // attack range
    const speed = opt.speed || 1.8;

    // `seePlayer` flag par bharosa nahi — distance se khud nikalo.
    // Warna caller bhool jaye to dushman deewar ke paar bhi "dekh" lega.
    function sees(b) {
      var d = b.blackboard.distToPlayer;
      if (d === undefined) return false;
      return d < sight;
    }

    const brain = new Brain({
      idle: {
        update: function (b, dt) {
          b.blackboard.vx = 0;
          if (sees(b)) b.change('chase');
          else if (b.time > 1.0) b.change('patrol');
        }
      },
      patrol: {
        enter: function (b) { b.blackboard.dir = b.blackboard.dir || 1; },
        update: function (b, dt) {
          // BUG tha: vx PEHLE compute hota tha, dir reversal BAAD me.
          // Isliye reversal wale frame par vx purani direction ka rehta,
          // aur hitWall agle frame phir true — dir har frame palat ta,
          // vx kabhi negative nahi hota, aur dushman deewar par HAMESHA
          // atka rehta (naapa: x=30.3 par frozen).
          // Fix: pehle palto, phir vx nikalo.
          if (b.blackboard.hitWall) {
            b.blackboard.dir = -(b.blackboard.dir || 1);
            b.blackboard.hitWall = false;      // ek hi baar palto
          }
          b.blackboard.vx = speed * (b.blackboard.dir || 1);
          if (sees(b)) { b.change('chase'); return; }
        }
      },
      chase: {
        enter: function (b) { b.blackboard.alert = 0; },
        update: function (b, dt) {
          var d = b.blackboard.distToPlayer;
          if (d === undefined) { b.change('patrol'); return; }
          if (d <= reach) { b.change('attack'); return; }
          if (d > sight * 1.5) {         // kho gaya
            b.blackboard.alert += dt;
            if (b.blackboard.alert > 1.5) b.change('patrol');
          } else {
            b.blackboard.alert = 0;
          }
          b.blackboard.vx = (b.blackboard.playerX > b.blackboard.x ? 1 : -1) * speed * 1.4;
        }
      },
      attack: {
        enter: function (b) { b.blackboard.vx = 0; b.blackboard.attacked = false; },
        update: function (b, dt) {
          b.blackboard.vx = 0;
          if (b.time > 0.35 && !b.blackboard.attacked) {
            b.blackboard.attacked = true;
            b.blackboard.onAttack && b.blackboard.onAttack();
          }
          if (b.time > 0.7) b.change('chase');
        }
      },
      flee: {
        update: function (b, dt) {
          b.blackboard.vx = (b.blackboard.playerX > b.blackboard.x ? -1 : 1) * speed * 1.6;
        }
      },
      dead: {
        enter: function (b) { b.blackboard.vx = 0; b.blackboard.dead = true; },
        update: function () {}
      }
    }, 'idle');

    brain.sight = sight;
    brain.reach = reach;
    return brain;
  }

  const api = { Brain: Brain, enemyBrain: enemyBrain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFBrain = api;

})(typeof window !== 'undefined' ? window : this);
