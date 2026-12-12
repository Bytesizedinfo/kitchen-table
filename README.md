# Kitchen Table

A realistic 3D food preparation simulator in the browser. Heat really moves through every piece of food on a 1–3 mm grid, so a seared steak shows a true grey band and pink centre when you cut it, a boiled egg's yolk sets on the clock, and browning only starts once a surface has dried out.

**Live:** https://bytesizedinfo.github.io/kitchen-table/

## What you can do (phase 1)

- Take a strip steak, an egg (from the fridge or at room temperature) or a potato from the pantry.
- Cook on a two-burner gas hob: a 2.4 kg cast-iron pan and a pot of water, with the flame you set. Cold food cools the pan; the pot simmers or boils.
- Flip with tongs, probe the centre with a thermometer (live chart, fast-forward to a target temperature), and cut with a knife to see inside.
- Thermal view colours every surface and cut face by temperature. Time runs at 1× to 60×.
- Readouts: centre and coldest-point temperature, doneness, USDA safety (63 °C + 3 min for beef), cooking loss, browning.

## Phase 2a: knife & vegetables

- Fruit & veg with USDA compositions: onion (real layers), carrot, tomato, apple, lemon, banana, strawberry, avocado, garlic, red pepper, potato.
- Knife presets with the culinary-school sizes: slices, batonnet, julienne, small/medium/large dice, brunoise. Mass, water and heat are conserved exactly; small pieces become light "bits" you can drag as a pile, fry and stir with the spatula.
- Peeler, lemon juice and ascorbic acid. Cut apple, avocado, banana and potato brown in air (browning enzyme, slowed by acid, stopped by heat).
- Onion sweats, turns translucent, golden, then deep brown; tomato skins split after 30–60 s in boiling water; bananas brown in the fridge.
- Fats and oils with smoke points (butter, ghee, olive oils, canola, sunflower, peanut).

## Phase 2b: cold & melting

- Fridge (4 °C) and freezer (−18 °C). Freezing uses the Miles ice-fraction model with latent heat: a frozen steak frosts over, sits on a plateau just below −1.7 °C while freezing, and thaws in the fridge over hours.
- Butter, dark and milk chocolate, vanilla ice cream, cheddar and mozzarella. Melted food runs off into puddles that can set again: butter foams, turns to brown butter and smokes; ice cream drips; chocolate melts at its Form V point and blooms if it sets without tempering.
- Pantry items start "as stored" (fridge, freezer or room), or at a temperature you pick.

## Phase 2c: jellies, gummies & sweets

- Jelly dessert that wobbles at the frequency its gelatin stiffness gives (≈4 Hz for a 5 cm jelly), melts at 28–30 °C and sets again below 22 °C. Poke it with the hand. Make your own: warm jelly mix in a glass mould sets in the fridge in 2–4 h; unmould it too soon and it runs.
- Gummy worms as soft chains: grab one end and pull to stretch it until it tears, cut it with the knife, melt it in a warm pan. Gummy bears, marshmallows (trapped air expands as they warm; they deflate after going gooey), and lollipops that turn tacky above their glass transition.

## Phase 2d: meat, fish & bakery

- Chicken breast with its own protein transitions (54.9–76.1 °C) and USDA safety at 74 °C inside: poached it keeps about 77 % of its weight; held at 60 °C for an hour it loses about 6.6 %.
- Salmon fillet with silver skin and white fat lines; it turns opaque, then flakes, and loses less water than chicken (ratio from Kong 2008). Safe at 63 °C inside.
- Bacon renders its fat into the pan (about 91 % of it) and crisps at about 31 % of its raw weight. Pork sausage cooks through to 71 °C in 10–25 min at about 80 % yield; roll it a quarter turn at a time; its casing can split in a hot pan.
- Two-slot toaster with a shade dial (sets the timer) and a lever: the elements glow, the bread browns on both faces, then pops up.
- White bread, croissant, glazed donut, chocolate-chip cookie (the chips melt in place), a layer cake (sponge, jam, buttercream) and a cheesecake to slice and plate.

## Phase 2e: oven and food sizes (simulation only)

- An oven that warms from cold at a domestic oven's rate (350 °F in about 13 minutes) or starts preheated, with still air or a fan, and any steam level from dry to 100 %. Below the dew point steam condenses onto the food, giving up its latent heat and wetting the surface, so steam cooks faster and keeps the surface pale; once the surface passes the dew point it dries and can brown.
- Oven profiles (`OVENS`): a generic oven, a Bosch HBA63S451A (conventional, 3D hot air; an on/off thermostat swinging ±14 °C over an ≈8 min cycle, per ThermoWorks) and an Anova Precision Oven 2.0 (bake, convection, air fry; warm-up rates from RTINGS; holds its temperature; steam % is relative humidity at or below 100 °C, per its manual). Oven air convection uses measured domestic-oven coefficients (6 W/m²K still, 16 fan).
- Hob profiles (`HOBS`): gas, and a Miele KM 7678 FL induction hob (2.6 kW per area, 3.65 kW TwinBooster, 84 % to the pan). `new World({ hob: 'miele_km7678fl' })`; `burner.boost = true` for TwinBooster.
- Doneness from the outside in: every cell remembers the hottest it has been, so `piece.donenessProfile()` gives the share of the piece on each rung of its doneness ladder (and how deep the layer beyond each rung is), and `piece.waterKept(depth)` the water left near the surface. Salmon's ladder follows America's Test Kitchen's tasting (medium-rare 120–125 °F is best; past 145 °F it dries; `piece.bestRung()`). Taking a fillet to medium-rare at its centre in a 220 °C fan oven leaves 32 % of it past 145 °F; at 120 °C, 4 %.
- Any food at a recipe's size: `world.add(food, { mass, thickness })` stretches its shape to the given thickness and scales it across to the given weight, keeping its grid resolution.
- Not in the 3D kitchen yet: put food in with `world.place(piece, 'oven')` and `world.oven.start(°C, { preheated, model, mode, humidity })`.

## The science

Every number is in [SOURCES.md](SOURCES.md) (also in the app under **Sources**), tagged as sourced, calibrated or constant. Tests in `js/test/tests.js` check the simulator against exact heat-conduction solutions and against the sourced behaviours (Williams' boiled egg, egg proteins at 64 °C, surfaces held below boiling while wet, pectin kinetics, USDA holds, steak doneness and cooking loss).

## Run and test locally

```
python -I tools/serve.py 8931          # static server with correct MIME types
node js/test/node.mjs                  # simulation tests under Node
python -I tools/pw.py "test=all&norender" out.png        # same tests in headless Edge
python -I tools/pw.py "scene=steak" steak.png 1400 860 200 --gpu --wait=9000
```

No build step: plain ES modules, three.js 0.186.0 vendored in `vendor/three` (MIT).
