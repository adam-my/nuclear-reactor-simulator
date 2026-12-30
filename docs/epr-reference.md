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
| US EPR | U.S. EPR Final Safety Analysis Report, NRC, for example [ML13220A749](https://www.nrc.gov/docs/ML1322/ML13220A749.pdf). **Only read through search engine extracts**, because the NRC site refuses automated downloads |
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
| Coolant temperature constant above 60% power, steam pressure constant below | sets the no-load steam temperature and the target of the automatic rods | T1391 |
| Net electric power | 1650 MWe, so the plant itself uses 120 MWe | ARIS |
| Generator rating | 1950 MVA | T1391 |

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

## Control

| Function | How it works here | Source |
| --- | --- | --- |
| Automatic rods | Move on two signals: the gap between the mean coolant temperature and its target, and a sudden gap between reactor and turbine power | Same principle in TCS-68 (section 2.1.2) and US EPR. The gains are tuned for this model |
| Range | Hold any load from 25% to 100%. Below that the reactor stays at 25% and the bypass takes the spare steam | ARIS, section 10.3 |
| Automatic boron | Dilutes or borates until the rods are back where they belong at this power, mostly because of xenon | Division of work between rods and boron: T1391, section 4.6.2.2 |
| Power limitation | Drops rods within a second when the load is lost, or when a coolant or feedwater pump stops | Partial trip of the US EPR. The power levels, 60% and 55%, are assumptions |
| House load | When the grid is lost, the generator keeps powering the plant itself | ARIS, section on electrical systems |
| Reactor trip on slow coolant pumps | Two pumps or more below 90% speed | US EPR has trips on pump speed and on flow in two loops. The value is an assumption |

In a real partial trip a few rods fall all the way in. Here all control groups fall part of the way, which is the same
for a core without a power shape. The limitation only works with the rods on automatic, so that manual control stays a challenge.

### Load changes the EPR is designed for

Simulated with automatic rods, starting from a steady plant. None of them trips the reactor or releases steam outside.

| Event | Source | Primary pressure | Highest steam pressure |
| --- | --- | --- | --- |
| 100-60-100% at 5% per minute | ARIS, T1391 | 154.5 to 156.3 bar | 87.6 bar |
| 60-25-60% at 2.5% per minute | ARIS, T1391 | 154.2 to 156.4 bar | 87.6 bar |
| 100-60-100% at 10% per minute | ARIS | 154.3 to 156.3 bar | 87.8 bar |
| Steps from 100% to 90% and back | T1391 | 154.2 to 156.5 bar | 81.1 bar |
| Full load rejection to house load | ARIS, T1391 | 147.5 to 155.2 bar | 91.7 bar |
| Turbine trip from 100% | ARIS, T1391 | 148.3 to 155.6 bar | 92.7 bar |
| One of four coolant pumps lost at 100% | ARIS | 152.5 to 156.7 bar | 81.1 bar |
| One of two feedwater pumps lost at 100% | ARIS, T1391 | 151.1 to 155.7 bar | 87.5 bar |

The relief valves open at 95 bar, and the reactor trips at 132.2 and 165.7 bar.

Not simulated: grey rods, primary frequency control, and the failure of a control system.

## Generator and grid

The load angle follows from the generator's own output: P = Pmax sin δ. With a rating of 1950 MVA (T1391) and a
synchronous reactance of 1.9 per unit, the generator could deliver up to 2550 MW, and the angle at rated output is 44°. The
reactance is an assumption: an [MIT problem set](https://www.ocw.mit.edu/courses/6-685-electric-machines-fall-2013/ee954276168ad9682113ab26969c7743_MIT6_685F13_ps09ans.pdf)
gives 1.8 and 2.0 for a 600 MVA machine. The rotor swings around this angle at a rate set by its inertia.

The difference between output and demand moves the frequency of the grid. Continental Europe is designed so that losing
3000 MW changes it by at most 0.2 Hz, and to be back to normal in about 15 minutes
([ENTSO-E](https://consultations.entsoe.eu/system-development/stakeholder-consultation-on-cba-article-156-11/user_uploads/entso-e_all-ce-and-nordic-tsos-results-of-article-156-11--cba_for-consultation.pdf),
read through search engine extracts). That gives 15 000 MW/Hz, a cautious value: dropping this plant from full power lowers
the frequency by 0.12 Hz. A lasting surplus has no further effect, because other plants make room for it. The normal range
of 50 mHz, which lights the GRID FREQ alarm, was entered from memory.

## Assumptions

No published EPR value was found for these.

| Quantity | Value | Reason |
| --- | --- | --- |
| Pressurizer spray | 40 kg/s | Typical size for a PWR with four loops. The generic plant's flow, scaled by volume (12 kg/s), handles the EPR load changes below but trips the reactor during a quick startup |
| Pressurizer safety valves | Open from 174 to 176 bar | Fully open at the design pressure. At 176 bar they are treated as always large enough |
| Water per steam generator | 80 t at normal level | Passes the EPR requirement of more than 30 minutes without any feedwater, together with a reactor trip at 30% level |
| Steam relief valves | Open from 95 to 100 bar | Above the no-load pressure |
| Charging flow for boron changes | 10 kg/s of pure water, 2.5 kg/s of 7000 ppm boric acid | About 2 ppm per minute down and 3 ppm per minute up, faster than xenon changes. T1391 gives 7000 ppm for the EPR's extra boration system |
| Net flow of the level control | Up to 10 kg/s | Order of magnitude of the generic plant |
| Rotor inertia | 10 000 MJ at 1500 rpm | About 5 s at the generator rating, usual for large turbine generators |
| Pressure loss between steam generators and turbine | 2 bar at rated flow | Lets the four steam generators share one header, with check valves against reverse flow |
| Condenser, cooling tower, diesel and auxiliary pumps | Scaled from the first version of the simulator | |
| Pump repair, stuck rod, grid outage | 1.5 h, 3 h, 2 h | Chosen for the game |
| Reactivity coefficients, rod and boron worth, xenon worth, delayed neutrons | Unchanged from the first version | They need the core design chapter of an EPR safety report |

## Time

Everything runs on one clock in real seconds. The speed buttons run the same model faster, up to 600 times, and do not
change its results.

| Process | Value | Source |
| --- | --- | --- |
| Iodine-135 / xenon-135 half-life | 6.57 h / 9.14 h | Standard nuclear data |
| Xenon burned by neutrons at full power | 3.5 times the decay rate | From the first version. Sets the peak: 1.8 times normal, 8 hours after a SCRAM |
| Decay heat | 6.5% at shutdown, 1.2% after 1 h, 0.4% after 1 day | Seven groups fitted to the U-235 curve of ANSI/ANS-5.1-1979 after a year at power |
| Blackout scenario | 8 h without a grid | Coping time asked of new plants by US utilities (T1391, section 3.2.2.2) |

The ANS-5.1 constants were entered from memory, not copied from the standard. They add up to the 13.18 MeV per fission of
the standard, and agree with the Way-Wigner formula to about 5% from 8 hours on, and to about 25% before.
Decay heat from plutonium and actinides is left out.

Without any action, the steam generators run dry two hours into a blackout and the core melts after less than five.
The EPR's batteries last two hours, and its blackout diesels have to be started by hand within that time (T1391, section
4.6). The dry-out time depends on the water mass assumed above, so this agreement is not a proof.

## Known simplifications

- Steam in the core does not slow the chain reaction down, as it would in a real PWR. If the reactor fails to trip, it
  therefore keeps making heat for too long, and loses its water too quickly.
- The core is a single point: no axial power shape or xenon oscillations.
- The pressurizer steam is always saturated, and the density of the loop water does not depend on pressure.
- No safety injection, no breaks, and no boiling crisis: fuel only overheats when flow is low or water is missing.
- The generator keeps a constant inner voltage, and the grid a constant voltage. There are no short circuits, so the
  generator never falls out of step.
- The grid only moves because of this plant: no other plants fail, and consumption never surprises it.
- With the rods on manual, a turbine trip above 50% power trips the reactor.

## Checks

`npm test` covers the IF97 verification values, the rated steady state, conservation of primary water, pressure
after a SCRAM, every load change in the table above, ten hours at half load, a day of following the grid, the 30 minutes
without feedwater (ARIS), core uncovery, boron dilution, the startup guide and random operator actions. It also compares xenon
with its analytical solution, decay heat with ANS-5.1, and one scenario at three clock speeds.

Smaller integration steps, 0.025 s and 0.0125 s instead of 0.05 s, were checked by hand. The lowest pressure after a
SCRAM moves by 0.01 bar, the pressures in the load change table by at most 0.02 bar in the events that were compared (load
rejection, turbine trip, a 10% per minute ramp and a lost feedwater pump), and the meltdown in an untouched blackout by
one minute in 4.7 hours. The meltdown without feedwater and protection is more sensitive: 1514 s, 1599 s with half the
step and 1641 s with a quarter, so its timing is only good to about 10%.
