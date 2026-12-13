// Burners, a cast-iron pan, a pot of water and an oven, as lumped thermal masses; a toaster.
import { pv } from './params.js';
import { evapDrive, wair, wsat } from './heat.js';
import { LAYOUT, BURNER_TOP } from './layout.js';

const SIG = 5.670374e-8;

/** Hobs we have specs for: input power at the lowest setting (gas) and at 10, an optional booster,
 *  and how much of it reaches the pan. Induction settings are taken as linear in power from 0
 *  (assumed: setting 1 is a tenth of full power). */
export const HOBS = {
  gas: { min: 'burner_min', max: 'burner_max', eff: 'gas_eff' },
  miele_km7678fl: { min: null, max: 'miele_area_w', boost: 'miele_twinbooster_w', eff: 'induction_eff' },
};

export class Burner {
  constructor(i, hob = 'gas') { this.i = i; this.hob = hob; this.setting = 0; this.boost = false; this.x = LAYOUT.burners[i].x; this.z = LAYOUT.burners[i].z; }
  /** Heat delivered to the vessel (W). Output roughly linear between the lowest setting and max. */
  power() {
    const h = HOBS[this.hob];
    if (this.boost && h.boost) return pv(h.boost) * pv(h.eff);
    if (this.setting <= 0) return 0;
    const s = Math.min(10, this.setting) / 10, max = pv(h.max), min = h.min ? pv(h.min) : 0;
    return (min + (max - min) * s) * pv(h.eff);
  }
}

export class Pan {
  constructor(burner) {
    this.kind = 'pan'; this.burner = burner;
    this.x = burner.x; this.z = burner.z;
    this.r = LAYOUT.pan.r;
    this.surfaceY = BURNER_TOP + LAYOUT.pan.base; // cooking surface height
    this.mass = pv('castiron_mass'); this.cp = pv('castiron_cp');
    this.T = pv('Tamb');
    this.pool = 0; // juice / water lying in the pan (kg)
    this.oiled = true;
    this.Aloss = 0.14; // m² exposed to the room (inside + outside walls + rim)
    this.foodQ = 0; this.evap = 0;
  }
  level() { return 0; }
  contactH() { return this.oiled || this.pool > 0.0005 ? pv('h_contact_wet') : pv('h_contact_dry'); }
  smoking() { return this.smokePoint != null && this.T > this.smokePoint; }
  step(dt, Tamb) {
    if (this.hold != null) { this.T = this.hold; this.foodQ = 0; this.evap = 0; return; } // thermostatic (tests)
    const C = this.mass * this.cp;
    const Tk = this.T + 273.15, Ta = Tamb + 273.15;
    const loss = pv('pan_h_loss') * this.Aloss * (this.T - Tamb) + pv('castiron_eps') * SIG * this.Aloss * (Tk ** 4 - Ta ** 4);
    // juice in the pan boils off when the pan is above 100 °C (nucleate boiling, h ≈ 5000 W/m²K)
    let qEv = 0;
    if (this.pool > 0 && this.T > 100) {
      const Awet = Math.min(Math.PI * this.r * this.r, this.pool / (1000 * 0.0008));
      qEv = Math.min(5000 * Awet * (this.T - 100), (this.pool * pv('Lv')) / dt);
      this.pool -= (qEv * dt) / pv('Lv');
    }
    this.evap = qEv / pv('Lv');
    this.T += (dt * (this.burner.power() - loss - this.foodQ - qEv)) / (C + this.pool * 4180 + (this.fat || 0) * 2000);
    this.foodQ = 0;
  }
}

export class Pot {
  constructor(burner) {
    this.kind = 'pot'; this.burner = burner;
    this.x = burner.x; this.z = burner.z;
    this.r = LAYOUT.pot.r;
    this.bottomY = BURNER_TOP + LAYOUT.pot.base;
    this.water = pv('pot_water');
    this.T = pv('Tamb');
    this.steel = pv('pot_mass') * pv('steel_cp');
    this.lid = false;
    this.foodQ = 0; this.boiling = false; this.evap = 0;
  }
  level() { return this.bottomY + this.water / (1000 * Math.PI * this.r * this.r); }
  waterH() {
    // food in rolling-boiling water vs hot still water
    const t = Math.max(0, Math.min(1, (this.T - 95) / 5));
    return this.boiling ? pv('h_water_boil') : pv('h_water_still') + t * (pv('h_water_boil') - pv('h_water_still')) * 0.5;
  }
  step(dt, Tamb) {
    if (this.hold != null) { this.T = this.hold; this.boiling = false; this.foodQ = 0; return; } // thermostatic bath
    const Aside = 2 * Math.PI * this.r * LAYOUT.pot.h, Asurf = Math.PI * this.r * this.r;
    const sideLoss = pv('pan_h_loss') * Aside * (this.T - Tamb) + 0.3 * SIG * Aside * ((this.T + 273.15) ** 4 - (Tamb + 273.15) ** 4);
    // evaporation from the open surface (mass transfer, Lewis analogy); a lid traps most of it
    // (bulk temperature capped at 98 °C in the drive: the lumped model has no hot bottom layer)
    const hs = pv('h_pot_surface');
    let evap = this.water > 0 ? ((hs * Asurf) / 1006) * evapDrive(Math.min(this.T, 98), wair(Tamb, pv('RHamb'))) : 0;
    if (this.lid) evap *= 0.1;
    let net = this.burner.power() - sideLoss - evap * pv('Lv') - this.foodQ;
    this.water = Math.max(0, this.water - evap * dt);
    const C = this.steel + this.water * 4180;
    let T = this.T + (dt * net) / C;
    this.boiling = false;
    if (T >= 100 && this.water > 0) {
      // excess energy boils water away
      const excess = (T - 100) * C;
      const boiled = excess / pv('Lv');
      this.water = Math.max(0, this.water - boiled);
      evap += boiled / dt;
      T = 100;
      this.boiling = net > 0;
    }
    this.evap = evap;
    this.T = T;
    this.foodQ = 0;
  }
}

/** Ovens we have specs for. rate names a params.js warm-up rate (null: generic oven_heat_rate). */
export const OVENS = {
  // wide enough for any domestic oven (assumed)
  generic: { minT: 30, maxT: 290, steam: true, modes: {
    conventional: { fan: false, rate: null }, fan: { fan: true, rate: null } } },
  // Bosch HBA63S451A (Serie 6 built-in). No spec sheet found: generic warm-up rate; 30–275 °C is
  // the usual Serie 6 range, assumed.
  // Its thermostat switches the element on and off, so the oven swings around the set point.
  bosch_hba63s451a: { minT: 30, maxT: 275, steam: false, cycles: true, modes: {
    conventional: { fan: false, rate: null }, hotair_3d: { fan: true, rate: null } } },
  // Anova Precision Oven 2.0: 25–250 °C, steam 0–100 %, rear fan always runs (Anova manual).
  // It holds the set temperature without overshoot (RTINGS), so it is modelled as steady.
  anova_apo2: { minT: 25, maxT: 250, steam: true, modes: {
    bake: { fan: true, rate: 'apo2_rate_bake' }, convection: { fan: true, rate: 'apo2_rate_rear' },
    air_fry: { fan: true, rate: 'apo2_rate_airfry' } } },
};

/** An oven: air and walls warm towards the set temperature at a steady rate (or start there,
 *  preheated), then hold it or, with an on/off thermostat, swing around it. A fan stirs the air.
 *  humidity (0–1) is the steam share of the oven air by mass, capped at saturation below 100 °C.
 *  Not drawn yet: pieces go in with world.place(p, 'oven'). */
export class Oven {
  constructor() { this.kind = 'oven'; this.on = false; this.setT = 0; this.fan = false; this.humidity = 0; this.T = pv('Tamb'); }
  /** opts.model and opts.mode pick a row of OVENS, which sets fan, warm-up rate and limits;
   *  explicit fan/rate options override it. */
  start(setT, { preheated = false, fan, humidity = 0, rate, model = 'generic', mode = fan ? 'fan' : 'conventional' } = {}) {
    const spec = OVENS[model]?.modes[mode];
    if (!spec) throw new Error(`no oven mode ${model}/${mode}`);
    const lim = OVENS[model];
    if (humidity > 0 && !lim.steam) throw new Error(`${model} has no steam`);
    this.on = true; this.model = model; this.mode = mode;
    this.fan = fan ?? spec.fan; this.rate = rate ?? (spec.rate ? pv(spec.rate) : null);
    this.humidity = humidity; this.setT = Math.min(lim.maxT, Math.max(lim.minT, setT));
    this.cycles = !!lim.cycles; this.heating = true;
    if (preheated) this.T = this.setT;
  }
  stop() { this.on = false; }
  level() { return 0; }
  /** Vapour mass fraction of the oven air, given the room air's. The Anova's steam setting is
   *  relative humidity at or below 100 °C (its manual); above that it is steam output with the
   *  humidity unmeasured, so it is then taken as the steam mass fraction, an upper bound. */
  airW(wRoom) {
    if (this.model === 'anova_apo2' && this.T <= 100) return Math.max(wRoom, wair(this.T, this.humidity));
    return Math.max(wRoom, Math.min(this.humidity, wsat(Math.min(this.T, 100))));
  }
  step(dt, Tamb) {
    // switched off, it is opened to the room (cooling down with the door shut is not modelled)
    if (!this.on) { this.T = Tamb; return; }
    const r = this.rate ?? pv('oven_heat_rate');
    if (!this.cycles) { this.T = Math.min(this.setT, this.T + r * dt); return; }
    // on/off thermostat: the element heats past the set point by the swing, switches off, and the
    // oven cools to the swing below it; the cooling rate makes one cycle last the sourced period
    const A = pv('oven_swing'), cool = (2 * A) / Math.max(1, pv('oven_cycle_period') - (2 * A) / r);
    if (this.heating) { this.T += r * dt; if (this.T >= this.setT + A) this.heating = false; }
    else { this.T -= cool * dt; if (this.T <= this.setT - A) this.heating = true; }
  }
}

/** Two-slot pop-up toaster: nichrome elements on both sides of each slot radiate onto the bread. */
export class Toaster {
  constructor() {
    const L = LAYOUT.toaster;
    this.kind = 'toaster'; this.x = L.x; this.z = L.z;
    this.shade = 4; // 1 (light) … 7 (dark): sets the timer
    this.on = false; this.timer = 0; this.Te = pv('Tamb');
  }
  toastTime() { return pv('toast_t0') + pv('toast_dt') * (this.shade - 1); }
  start() { this.on = true; this.timer = this.toastTime(); }
  stop() { this.on = false; this.timer = 0; }
  level() { return this.on ? 1 : 0; } // part of the face-classification key, so bread re-classifies when it drops
  /** World position of a slot's centre line at floor height. */
  slotPos(i) { const L = LAYOUT.toaster; return [this.x, this.on ? L.floorDown : L.floorUp, this.z + L.slotZ[i]]; }
  step(dt, Tamb) {
    let popped = false;
    if (this.on) { this.timer -= dt; if (this.timer <= 0) { this.on = false; this.timer = 0; popped = true; } }
    const target = this.on ? pv('toaster_element') : Tamb;
    this.Te += (target - this.Te) * (1 - Math.exp(-dt / pv('toaster_tau')));
    return popped;
  }
}
