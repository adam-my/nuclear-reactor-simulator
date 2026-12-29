# EPR reference data

Where the numbers in `src/simulation` come from, how they were checked, and which ones are assumptions.
The simulator stays a learning toy: it is not validated against a real plant.

## Sources

| Tag | Document |
| --- | --- |
| ARIS | IAEA ARIS, [Status Report - EPR (France)](https://aris.iaea.org/api/DSR/Download?DSRRequestId=10) |
| T1391 | [IAEA-TECDOC-1391](https://www-pub.iaea.org/MTCD/publications/PDF/te_1391_web.pdf), Status of advanced light water reactor designs 2004, section 4.6 |
| TCS-68 | [IAEA Training Course Series 68](https://www-pub.iaea.org/MTCD/Publications/PDF/TCS-68web.pdf), PCTRAN Generic PWR Simulator Exercise Handbook, appendix A. **A generic 1800 MWth plant with two loops, not an EPR** |
| T1496 | [IAEA-TECDOC-1496](https://www-pub.iaea.org/MTCD/Publications/PDF/te_1496_web.pdf), Thermophysical properties of reactor materials |
| IF97 | IAPWS-IF97, saturation line. Densities and enthalpies were generated with CoolProp 8.2.0 (IAPWS-95) |

ARIS and T1391 describe two stages of the design (4590 and 4250 MWth). Powers, temperatures and flows are
all taken from ARIS. T1391 only fills in what ARIS leaves out.

## Published EPR values

| Quantity | Value | Source |
| --- | --- | --- |
| Thermal / gross electric power | 4590 MWth / 1770 MWe | ARIS |
| Core inlet / outlet | 295.2 / 330 °C | ARIS |
| Primary / steam pressure | 155 / 77.2 bar | ARIS |
| Feedwater temperature | 230 °C | ARIS |
| Pressurizer volume | 75 m³ | ARIS, T1391 |
| Primary volume without pressurizer | 380 m³ | T1391 |
| Pressurizer heaters | 2592 kW | T1391 |
| Primary design pressure | 176 bar | T1391 |
| Turbine bypass | 50% of rated steam flow | T1391 |
| Fuel | 241 assemblies of 265 rods, 4.2 m active height | ARIS, T1391 |
| Control rod speed | 75 steps of 10 mm per minute | T1391 |
| Turbine / generator | 1500 rpm, four poles | T1391, ARIS |
| Coolant temperature constant above 60% power, steam pressure constant below | sets the no-load steam temperature | T1391 |

## Derived values

| Quantity | Value | How |
| --- | --- | --- |
| Primary flow | 131.9 MW/K, about 22 400 kg/s | Rated power over the core temperature rise |
| Steam flow | 2590 kg/s | Rated power over the heat needed per kg of steam. ARIS states 2604 kg/s (0.5% more) |
| Heat transfer per steam generator | 87 MW/K | Gives 77.2 bar at rated power |
| No-load steam conditions | 300.6 °C, 87 bar | Heat balance at 60% power with the rated mean coolant temperature |
| Heat stored in the primary water | 1590 MJ/K | 380 m³ at the mean coolant temperature |
| Heat stored in the fuel | 46 MJ/K | About 147 t of UO₂ from the fuel geometry, heat capacity from T1496 |

### Values in the sources that were not used

- ARIS gives a primary flow of 33 978 kg/s. With the stated temperatures that would carry about 7000 MW, not 4590 MW.
- ARIS gives a steam temperature of 98 912.1 °C, which is the containment volume in the wrong row. The boiling point at 77.2 bar is used instead.
- The table in T1391 calls the generator two-pole. At 1500 rpm and 50 Hz it must have four poles, as the text of T1391 and ARIS say.

## Borrowed from the generic PWR (TCS-68)

- Reactor trip at 165.7 bar and 132.2 bar primary pressure
- Pressure control: spray from +0.6 to +5 bar, heaters from 0 to -1.1 bar, heaters off below 17% level
- Pressurizer 56.5% full at rated power
- Core starts to run dry when half of the loop water is lost, and is dry at 64%

## Assumptions

No published EPR value was found for these.

| Quantity | Value | Reason |
| --- | --- | --- |
| Pressurizer spray | 40 kg/s | Typical size for a PWR with four loops. The generic plant's flow, scaled by volume (12 kg/s), handles the EPR load changes below but trips the reactor during a quick startup |
| Pressurizer safety valves | Open from 174 to 176 bar | Fully open at the design pressure. At 176 bar they are treated as always large enough |
| Water per steam generator | 80 t at normal level | Passes the EPR requirement of more than 30 minutes without any feedwater, together with a reactor trip at 30% level |
| Steam relief valves | Open from 95 to 100 bar | Above the no-load pressure |
| Charging flow for boron changes | 5 kg/s of pure water, 1.25 kg/s of 7000 ppm boric acid | Slow enough to control by hand |
| Net flow of the level control | Up to 10 kg/s | Order of magnitude of the generic plant |
| Condenser, cooling tower, rotor inertia, diesel and auxiliary pumps | Scaled from the first version of the simulator | |
| Reactivity coefficients, rod and boron worth, xenon worth, delayed neutrons | Unchanged from the first version | They need the core design chapter of an EPR safety report |

## Known simplifications

- **Two clocks.** Xenon, boron and the grid demand run 60 times faster than pumps, rods and temperatures. A load ramp in % per minute therefore refers to the fast part of the plant, not to the clock on the wall.
- The core is a single point: no axial power shape or xenon oscillations.
- The pressurizer steam is always saturated, and the density of the loop water does not depend on pressure.
- No safety injection, no breaks, and no boiling crisis: fuel only overheats when flow is low or water is missing.
- The reactor trips when the turbine trips above 50% power. A real EPR is designed to ride through this.

## Checks

`npm test` covers the IF97 verification values, the rated steady state, conservation of primary water, pressure
after a SCRAM, a 10% load step, ramps of 5% and 10% per minute between 60% and 100% (ARIS), the 30 minutes without
feedwater (ARIS), core uncovery, boron dilution, the startup guide and random operator actions.

Halving the integration step from 0.05 s to 0.025 s was checked by hand. The lowest pressure after a SCRAM moves by
0.01 bar, and the meltdown without feedwater and protection by 1 s in 2746 s.
