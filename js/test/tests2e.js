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
      const W = new World(); W.oven.start(100, { steam: true, preheated: true });
      const p = W.add('salmon', { mass: 0.1135, thickness: 0.025 }); W.place(p, 'oven');
      let maxSurf = 0;
      for (let t = 0; t < 900; t++) { W.tick(1); maxSurf = Math.max(maxSurf, p.surfaceT()); }
      const brown = p.skinMean(p.grid.brown);
      return { pass: brown < 0.01 && maxSurf <= 100.5 && p.coreT() > 80, info: { core: r2(p.coreT(), 1), surface_max: r2(maxSurf, 1), browning: r2(brown, 3) } };
    },
  },
];
