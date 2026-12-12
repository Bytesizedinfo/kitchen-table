// Phase 2e tests: the oven (preheated, from cold, fan, steam) and foods at a recipe's size.
import { World } from '../sim/world.js';
import { pv } from '../sim/params.js';

const r2 = (x, d = 2) => +(+x).toFixed(d);
const Z = { h: 0, T: 0 };
const hold = (T, h = 1e4) => () => ({ con: { ...Z }, air: { h, T, Trad: T, eps: 0, w: 0 }, wat: { ...Z }, ins: { h, T }, oil: { ...Z } });
const height = (p) => { const b = p.bounds(); return b.hi[1] - b.lo[1]; };

export const TESTS_2E = [
  {
    name: 'resized_food_has_the_asked_mass_and_thickness', tag: 'V',
    run() {
      // a 4 oz (113 g) salmon fillet 25 mm thick, from the 245 g, 21 mm default
      const p = new World().add('salmon', { mass: 0.1135, thickness: 0.025 });
      const m = p.mass(), th = height(p);
      return { pass: Math.abs(m / 0.1135 - 1) < 0.03 && Math.abs(th - 0.025) < 0.002, info: { mass_g: r2(m * 1000, 1), thickness_mm: r2(th * 1000, 1) } };
    },
  },
  {
    name: 'resized_slab_heats_like_one_built_that_size', tag: 'V',
    run() {
      // a 20 mm slab resized to 10 mm must heat exactly as a 10 mm slab built at that size
      const heat = (o) => {
        const W = new World();
        const p = W.add('t_slab', { Lx: 0.2, Ly: 0.02, Lz: 0.2, cell: [0.01, 0.001, 0.01], T0: 20, ...o });
        p.envOverride = hold(80);
        let t = 0;
        while (p.coreT() < 60 && t < 20000) { W.tick(1); t++; }
        return t;
      };
      const resized = heat({ thickness: 0.01 }), built = heat({ Ly: 0.01, cell: [0.01, 0.0005, 0.01] });
      return { pass: resized === built, info: { resized_s: resized, built_s: built } };
    },
  },
  {
    name: 'oven_preheats_to_350F_in_12_to_15_min', tag: 'P',
    run() {
      const W = new World(); W.oven.start(177);
      let t = 0;
      while (W.oven.T < 177 && t < 3600) { W.tick(1); t++; }
      return { pass: t >= 11 * 60 && t <= 16 * 60, info: { minutes: r2(t / 60, 1), sourced: '350 °F in 12–15 min (Whirlpool)' } };
    },
  },
  {
    name: 'salmon_in_cold_oven_lags_preheated', tag: 'F',
    run() {
      const core = (preheated) => {
        const W = new World(); W.oven.start(200, { preheated });
        const p = W.add('salmon', { mass: 0.1135, thickness: 0.025 }); W.place(p, 'oven');
        for (let t = 0; t < 900; t++) W.tick(1);
        return p.coreT();
      };
      const hot = core(true), cold = core(false);
      return { pass: hot - cold > 15, info: { preheated_core: r2(hot, 1), cold_start_core: r2(cold, 1), after_min: 15 } };
    },
  },
  {
    name: 'steam_oven_cooks_fast_without_browning', tag: 'P',
    run() {
      // condensing steam: the surface stays wet at no more than 100 °C, so it cannot brown
      const W = new World(); W.oven.start(100, { humidity: 1, preheated: true });
      const p = W.add('salmon', { mass: 0.1135, thickness: 0.025 }); W.place(p, 'oven');
      let maxSurf = 0;
      for (let t = 0; t < 900; t++) { W.tick(1); maxSurf = Math.max(maxSurf, p.surfaceT()); }
      const brown = p.skinMean(p.grid.brown);
      return { pass: brown < 0.01 && maxSurf <= 100.5 && p.coreT() > 80, info: { core: r2(p.coreT(), 1), surface_max: r2(maxSurf, 1), browning: r2(brown, 3) } };
    },
  },
  {
    name: 'apo2_preheats_at_rtings_speeds', tag: 'P',
    run() {
      const mins = (mode, T) => {
        const W = new World(); W.oven.start(T, { model: 'anova_apo2', mode });
        let t = 0; while (W.oven.T < T && t < 3600) { W.tick(1); t++; }
        return t / 60;
      };
      const bake = mins('bake', 175), conv = mins('convection', 225), fry = mins('air_fry', 225);
      const near = (x, want) => Math.abs(x - want) < 1;
      return { pass: near(bake, 9.45) && near(conv, 10) && near(fry, 19),
        info: { bake_175: r2(bake, 1), convection_225: r2(conv, 1), air_fry_225: r2(fry, 1), sourced: '9.45 / ~10 / ~19 min (RTINGS)' } };
    },
  },
  {
    name: 'steam_assist_speeds_a_200C_oven', tag: 'P',
    run() {
      // below the dew point (~80 °C at 50 % steam) vapour condenses on the cold fish and gives up its latent heat
      const core = (humidity) => {
        const W = new World(); W.oven.start(200, { model: 'anova_apo2', mode: 'convection', humidity, preheated: true });
        const p = W.add('salmon', { mass: 0.1135, thickness: 0.025 }); W.place(p, 'oven');
        for (let t = 0; t < 300; t++) W.tick(1);
        return p.coreT();
      };
      const dry = core(0), wet = core(0.5);
      return { pass: wet - dry > 3, info: { dry_core_5min: r2(dry, 1), steam50_core_5min: r2(wet, 1) } };
    },
  },
  {
    name: 'miele_induction_boils_water_faster_than_gas', tag: 'P',
    run() {
      // same pot of water, full power: gas 3.5 kW at 40 %, induction 2.6 kW at 84 %, TwinBooster 3.65 kW
      const boil = (hob, boost) => {
        const W = new World({ hob }); W.burners[1].setting = 10; W.burners[1].boost = boost;
        let t = 0; while (W.pot.T < 99.5 && t < 7200) { W.tick(1); t++; }
        return t / 60;
      };
      const gas = boil('gas', false), ind = boil('miele_km7678fl', false), twin = boil('miele_km7678fl', true);
      return { pass: twin < ind && ind < gas && gas / ind > 1.3, info: { gas_min: r2(gas, 1), induction_min: r2(ind, 1), twinbooster_min: r2(twin, 1) } };
    },
  },
  {
    name: 'hot_oven_leaves_a_thicker_dry_band_than_a_gentle_one', tag: 'P',
    run() {
      // the same fillet taken to 'cooked through' at its centre: at 220 °C the outside has long passed
      // 68 °C (dry) by then; at 120 °C the gradient is shallower (though the longer cook evaporates
      // about as much water from the outer layer)
      const atDone = (T) => {
        const W = new World(); W.oven.start(T, { fan: true, preheated: true });
        const p = W.add('salmon', { mass: 0.1135, thickness: 0.025 }); W.place(p, 'oven');
        let t = 0; while (p.doneness() !== 'cooked through, flakes' && t < 7200) { W.tick(1); t++; }
        const prof = p.donenessProfile(), dry = prof.find((r) => r.label === 'dry');
        const sum = prof.reduce((a, r) => a + r.frac, 0);
        return { min: t / 60, dry_frac: dry.frac, dry_mm: prof.find((r) => r.label === 'cooked through, flakes').beyond_mm, sum,
          water_outer: p.waterKept(0.002).outer, surface: p.surfaceT() };
      };
      const hot = atDone(220), gentle = atDone(120);
      const ok = Math.abs(hot.sum - 1) < 1e-6 && hot.dry_mm > 1.3 * gentle.dry_mm && hot.dry_frac > gentle.dry_frac;
      const f = (x) => ({ min: r2(x.min, 1), dry_pct: r2(100 * x.dry_frac, 0), dry_mm: r2(x.dry_mm, 1), outer_2mm_water_kept: r2(x.water_outer, 2), surface: r2(x.surface, 0) });
      return { pass: ok, info: { at_220C: f(hot), at_120C: f(gentle) } };
    },
  },
  {
    name: 'bosch_cycles_around_the_set_point_apo_holds_it', tag: 'P',
    run() {
      const trace = (model, mode) => {
        const W = new World(); W.oven.start(200, { model, mode, preheated: true });
        let lo = 1e9, hi = -1e9, sum = 0, peaks = [], prev = 0, rising = true;
        for (let t = 0; t < 3600; t++) {
          W.tick(1); const T = W.oven.T;
          if (t >= 600) { lo = Math.min(lo, T); hi = Math.max(hi, T); sum += T; }
          if (rising && T < prev) { peaks.push(t); rising = false; } else if (T > prev) rising = true;
          prev = T;
        }
        const gaps = peaks.slice(1).map((p, i) => p - peaks[i]);
        return { lo, hi, mean: sum / 3000, period_min: gaps.length ? gaps.reduce((a, b) => a + b) / gaps.length / 60 : null };
      };
      const b = trace('bosch_hba63s451a', 'hotair_3d'), a = trace('anova_apo2', 'convection');
      const ok = b.hi - b.lo > 25 && Math.abs(b.mean - 200) < 3 && Math.abs(b.period_min - 8) < 0.5 && a.hi - a.lo < 0.01;
      const f = (x) => ({ min: r2(x.lo, 0), max: r2(x.hi, 0), mean: r2(x.mean, 1), period_min: x.period_min && r2(x.period_min, 1) });
      return { pass: ok, info: { bosch: f(b), apo: f(a) } };
    },
  },
];
