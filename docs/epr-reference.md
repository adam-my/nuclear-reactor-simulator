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
| PCSR 4.3, 4.4, 7.4 | EDF and AREVA, UK EPR Pre-Construction Safety Report: [4.3 Nuclear design](https://www.edfenergy.com/sites/default/files/sub-chapter_4.3_-_nuclear_design.pdf), [4.4 Thermal and hydraulic design](https://www.edfenergy.com/sites/default/files/sub-chapter_4.4_-_thermal_and_hydraulic_design.pdf), [7.4 Instrumentation and control](https://www.edfenergy.com/sites/default/files/sub-chapter_7.4_-_class_2_instrumentation_and_control_systems.pdf) |
| PCSR 18.1, 18.2 | The same report: [18.1 Human factors](https://www.edfenergy.com/media/20654/download), [18.2 Normal operation](https://www.edfenergy.com/media/20655/download) |
| ONR | Office for Nuclear Regulation, [assessment of the UK EPR human factors](https://www.onr.org.uk/media/15vlqtns/ukepr-hf-onr-gda-ar-11-028-r-rev-0.pdf) |
| NP-T-3.23 | IAEA Nuclear Energy Series NP-T-3.23, Non-baseload operation in nuclear power plants |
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

### Core

PCSR 4.3 lists several cores. All values here are for uranium fuel in cycles of 22 months, at the beginning of life.

| Quantity | Value | Source |
| --- | --- | --- |
| Moderator temperature coefficient | -20.6 pcm/°C at rated power | PCSR 4.3, table 3 |
| Boron worth | -6.0 pcm/ppm | PCSR 4.3, table 3 |
| Critical boron, all rods out, rated power | 1971 ppm without xenon, 1535 ppm with. So xenon takes 2616 pcm | PCSR 4.3, table 4 |
| Doppler coefficient | -2.5 pcm/°C. The report gives a range from -4.03 to -1.98 | PCSR 4.3, table 3 |
| Delayed neutrons | 650 pcm. The report gives a range from 450 to 730 | PCSR 4.3, table 3 |
| Rod clusters | 89, worth 10 930 pcm together | PCSR 4.3, table 5 |
| Position of every cluster, and the banks P1 to P5 and N | Sequence 1 of four that take turns during a cycle | PCSR 4.3, figure 29 |
| Average linear power | 166.7 W/cm | ARIS |
| Hottest rod | 1.8 times the average | PCSR 4.3, table 1 (limit used in the accident analysis) |
| Limit in operation, reactor trip | 470 W/cm, 590 W/cm | PCSR 4.4, table 1 |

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

## Axial power shape

`axial.ts` solves one-group neutron diffusion over the height of the core, in 20 slices. Each slice has its own fuel
temperature, coolant temperature, iodine, xenon, decay heat and rods. The largest eigenvalue is the reactivity of the
core, and its eigenvector the power shape. The shape follows changes at once.

| Quantity | Simulated | Published |
| --- | --- | --- |
| Axial offset at rated power, xenon in equilibrium | -18.4% | About -17% at the beginning of the first cycle and -3% at the end (PCSR 4.3, figures 19 and 20, read off the charts by eye) |
| Highest axial peak | 1.43 at 1.4 m | 1.40 at 1.4 m, and 1.33 at 0.4 m (same figures) |
| Period of a xenon oscillation | 29.2 h | About 30 h for large PWRs |
| Damping of that oscillation | -0.049 per hour | -0.049 and -0.014 per hour in two cases of a [stability study](https://www.epj-n.org/articles/epjn/pdf/2020/01/epjn190079.pdf) for another PWR |

None of these four results was used to choose a parameter. They do depend on the migration area, which is an assumption:

| Migration area | Axial offset | Period | Damping |
| --- | --- | --- | --- |
| 50 cm² | -19.6% | 28.5 h | -0.034 per hour |
| 60 cm² (used) | -18.4% | 29.2 h | -0.049 per hour |
| 70 cm² | -17.3% | 30.0 h | -0.062 per hour |

With 40 slices instead of 20 the offset is -18.3%, the period is the same and the damping is -0.050 per hour.

The axial offset is (top - bottom) / (top + bottom). The operating diagram in the Core tab shows it times the reactor
power, and allows 5% of rated power on either side of the reference (NP-T-3.23 gives ±5% for load following).

## Control

| Function | How it works here | Source |
| --- | --- | --- |
| Automatic rods | Hold the mean coolant temperature and the axial offset together. The temperature comes first | PCSR 4.3, section 5.2.3 |
| Which bank does what | P1 and P2 hold the temperature. P3 to P5 stay near the top and hold the axial offset | The split is an assumption, and so are the gains |
| Below 25% load | The rods hold the neutron flux instead of the temperature | PCSR 18.2 |
| Range | Hold any load from 25% to 100%. Below that the reactor stays at 25% and the bypass takes the spare steam | ARIS, section 10.3 |
| Automatic boron | Dilutes or borates until P1 and P2 are back where they belong at this power, because of xenon or of the other banks | Division of work between rods and boron: PCSR 4.3 and T1391, section 4.6.2.2 |
| Linear power above 470 W/cm | Alarm. No more load, and rods may not move in the direction that makes the peak worse | PCSR 4.4, section 6.2 |
| Linear power above 500 W/cm | Turbine load and reactor power come down | PCSR 4.4 describes this second setting without a value: assumption |
| Linear power above 590 W/cm | Reactor trip | PCSR 4.4, table 1 |
| Power limitation | Drops whole rod banks when the load is lost, or when a coolant or feedwater pump stops | Partial trip of the US EPR. The power levels, 60% and 55%, are assumptions |
| House load | When the grid is lost, the generator keeps powering the plant itself | ARIS, section on electrical systems |
| Reactor trip on slow coolant pumps | Two pumps or more below 90% speed | US EPR has trips on pump speed and on flow in two loops. The value is an assumption |

The limitation only works with the rods on automatic, so that manual control stays a challenge.

### Load changes the EPR is designed for

Simulated with automatic rods, starting from a steady plant. None of them trips the reactor or releases steam outside.

| Event | Source | Primary pressure | Highest steam pressure |
| --- | --- | --- | --- |
| 100-60-100% at 5% per minute | ARIS, T1391 | 154.0 to 156.7 bar | 87.8 bar |
| 60-25-60% at 2.5% per minute | ARIS, T1391 | 153.6 to 156.7 bar | 87.8 bar |
| 100-60-100% at 10% per minute | ARIS | 153.1 to 157.5 bar | 88.0 bar |
| Steps from 100% to 90% and back | T1391 | 152.8 to 158.5 bar | 82.5 bar |
| Full load rejection to house load | ARIS, T1391 | 148.2 to 157.7 bar | 92.4 bar |
| Turbine trip from 100% | ARIS, T1391 | 148.5 to 158.9 bar | 93.4 bar |
| One of four coolant pumps lost at 100% | ARIS | 149.6 to 158.6 bar | 85.3 bar |
| One of two feedwater pumps lost at 100% | ARIS, T1391 | 146.9 to 159.2 bar | 87.4 bar |

The axial offset stays in its band during the load changes in the first four rows, through a night at half load and through a day of
following the grid. It leaves the band for about 30 seconds after a load rejection, a turbine trip or the loss of a coolant pump, and for
less than two minutes after the loss of a feedwater pump. Starting a coolant pump again at 60% power pushes the pressure
to 160.1 bar, just enough for an alarm.

The relief valves open at 95 bar, and the reactor trips at 132.2 and 165.7 bar.

## Control room

Names follow the English version of the EPR documents (PCSR 18.1 and 18.2, ONR). The French names are RCV for CVCS, REA for
RBWMS, GCT for MSB, VDA for MSRT, ASG for EFWS and ARE for MFWS.

| In the game | In an EPR |
| --- | --- |
| REACTOR TRIP, TURBINE TRIP, OPEN BREAKER | The same three functions are hard-wired push buttons on the small panel between the two operators (inter workstation console), which works even when the screens fail |
| Display with tabs | Four identical workstations of five screens each, and four large screens for the overview of the plant |
| Alarm tiles | About 250 lit tiles on the conventional backup panel. Alarms on the screens are lists in four levels of severity |
| Guide tab | Procedures on the screens |
| Rod control Auto, Sequence, Bank | Automatic modes for the flux and the temperature are described in PCSR 18.2. The names of the manual modes are made up |

The colours, the layout and the switches are the game's own: no picture with enough detail was found. There is one switch per
function where an EPR has several trains.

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
| Migration area of neutrons | 60 cm² | Typical of a hot PWR core. See the table above for its effect |
| Reflection at the ends of the core | Flux falls to zero 10 cm outside the fuel | Order of magnitude |
| Worth of a rod cluster | The same for all 89 | The report only gives the total |
| Rods at full power | P1 45%, P3 10% inserted | About 140 pcm. PCSR 4.3 allows up to 400 pcm at rated power |
| Boron at full power and at startup | 1500 and 2000 ppm | Critical with the rods above, and with P3 half inserted |
| Radial power map | Square root of a cosine, dented by the rods | For display only, it does not change the reactivity |
| End of the game | Half of the fuel destroyed | About as much as melted at Three Mile Island, from memory |

## Time

Everything runs on one clock in real seconds. The speed buttons run the same model faster, up to 600 times, and do not
change its results.

| Process | Value | Source |
| --- | --- | --- |
| Iodine-135 / xenon-135 half-life | 6.57 h / 9.14 h | Standard nuclear data |
| Xenon burned by neutrons at full power | 3.5 times the decay rate | From the first version. Sets the peak: 1.8 times normal, 8 hours after a reactor trip |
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
- The core only has a height: no differences between its quarters, and no fuel burnup.
- All neutrons are treated as one group, and the hottest rod keeps the same radial factor whatever the rods do.
- The pressurizer steam is always saturated, and the density of the loop water does not depend on pressure.
- No safety injection, no breaks, and no boiling crisis: fuel only overheats when flow is low or water is missing.
- The generator keeps a constant inner voltage, and the grid a constant voltage. There are no short circuits, so the
  generator never falls out of step.
- The grid only moves because of this plant: no other plants fail, and consumption never surprises it.
- With the rods on manual, a turbine trip above 50% power trips the reactor.

## Checks

`npm test` covers the IF97 verification values, the rated steady state, conservation of primary water, pressure
after a reactor trip, every load change in the table above, ten hours at half load, a day of following the grid, the 30 minutes
without feedwater (ARIS), core uncovery, boron dilution, the startup guide and random operator actions. It also compares xenon
with its analytical solution, decay heat with ANS-5.1, and one scenario at three clock speeds.

For the core it compares a uniform core with diffusion theory (leakage and peak within 1%), the shape at rated power with the
published range, and the period of a xenon oscillation with 25 to 35 hours. It checks the total rod worth, that the parts of the
reactivity add up, and that automatic control, or an operator who corrects P3 every half hour, can stop the xenon swing.

Smaller integration steps, 0.025 s and 0.0125 s instead of 0.05 s, were checked by hand. The pressures in the load change table move
by at most 0.1 bar, the lowest pressure after a reactor trip by 0.01 bar, and the meltdown in an untouched blackout by about
one minute in 4.6 hours. With 40 slices instead of 20 the pressures also move by at most 0.1 bar. Without feedwater and
protection the core melts after 877 s, 833 s with half the step, 843 s with a quarter and 865 s with 40 slices, so that timing is
good to about 5%.
