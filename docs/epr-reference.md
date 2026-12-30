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
| PCSR 5.3, 6.2 to 6.8 | The same report: 5.3 Reactor vessel, [6.2 Containment](https://www.edfenergy.com/media/20576/download), [6.3 Safety injection](https://www.edfenergy.com/media/20577/download), [6.6 Emergency feedwater](https://www.edfenergy.com/media/20580/download), [6.7 Extra borating system](https://www.edfenergy.com/media/20581/download), [6.8 Main steam relief train](https://www.edfenergy.com/media/20582/download) |
| PCSR 14.1, 14.4, 14.5 | The same report: [14.1 Plant characteristics](https://www.edfenergy.com/media/20625/download), [14.4 PCC-3 events](https://www.edfenergy.com/media/20627/download) (small break, one tube), [14.5 PCC-4 events](https://www.edfenergy.com/media/20629/download) (larger breaks) |
| PCSR 18.3 | The same report: [18.3 Abnormal operation](https://www.edfenergy.com/media/20656/download) |
| ONR | Office for Nuclear Regulation, [assessment of the UK EPR human factors](https://www.onr.org.uk/media/15vlqtns/ukepr-hf-onr-gda-ar-11-028-r-rev-0.pdf) |
| RDS FA3 | EDF, safety report of Flamanville 3, public version 2023, [chapter 4: Reactor and core physics](https://reglementation-controle.asnr.fr/content/download/189832/file/4.%20R%C3%A9acteur%20%E2%80%93%20physique%20du%20c%C5%93ur%20-%20Rapport%20de%20s%C3%BBret%C3%A9.pdf) (in French, partly blacked out) |
| NEA 2011 | OECD Nuclear Energy Agency, [Technical and economic aspects of load following with nuclear power plants](https://www.oecd-nea.org/ndd/reports/2011/load-following-npp.pdf) |
| Muniglia | M. Muniglia, [thesis on load following with pressurized water reactors](https://theses.hal.science/tel-01678043/document), CEA and Université Paris-Saclay (in French). **A 1300 MW plant, not an EPR** |
| NP-T-3.23 | IAEA Nuclear Energy Series NP-T-3.23, Non-baseload operation in nuclear power plants |
| UCTE | UCTE Operation Handbook, [appendix 1: Load-frequency control and performance](https://www.entsoe.eu/fileadmin/user_upload/_library/publications/entsoe/Operation_Handbook/Policy_1_Appendix%20_final.pdf), 2004 |
| LFC 2024 | ENTSO-E, [Load-frequency control annual report 2024](https://eepublicdownloads.entsoe.eu/clean-documents/SOC%20documents/LFC/20260211_ALFC_report_2024_updated.pdf) |
| Split 2021 | ENTSO-E, [final report on the separation of continental Europe on 8 January 2021](https://eepublicdownloads.entsoe.eu/clean-documents/SOC%20documents/SOC%20Reports/Continental%20Europe%20Synchronous%20Area%20Separation%20on%2008%20January%202021%20-%20Main%20Report_updated.pdf) |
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
| Rod clusters, all black | 89, worth 10 930 pcm together | PCSR 4.3, table 5 |
| Rod clusters at Flamanville 3 | 81 black and 8 grey | RDS FA3, section 4.1 |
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

- Pressure control: spray from +0.6 to +5 bar, heaters from 0 to -1.1 bar, heaters off below 17% level
- Pressurizer 56.5% full at rated power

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

The published values are for a core without grey rods, so the simulated ones in this section are too. With the grey rods of
Flamanville 3 the axial offset at rated power is -14.1% and the peak 1.39.

None of these four results was used to choose a parameter. They do depend on the migration area, which is an assumption:

| Migration area | Axial offset | Period | Damping |
| --- | --- | --- | --- |
| 50 cm² | -19.6% | 28.5 h | -0.034 per hour |
| 60 cm² (used) | -18.4% | 29.2 h | -0.049 per hour |
| 70 cm² | -17.3% | 30.0 h | -0.062 per hour |

With 40 slices instead of 20 the offset is -18.3%, the period is the same and the damping is -0.050 per hour.

The axial offset is (top - bottom) / (top + bottom). The operating diagram in the Core tab shows it times the reactor
power, and allows 5% of rated power on either side of the reference (NP-T-3.23 gives ±5% for load following).

## Grey rods

A black cluster has 24 absorbing rods. In a grey one some of them are plain steel, so it disturbs the power less. French plants
have used grey rods for load following since the 1980s, and an N4 plant has 8 grey clusters as well (NEA 2011). The design in ARIS and the UK EPR
have none, Flamanville 3 has 8. The game starts with the 8 grey clusters, and the Instructor tab switches to all black.

| Quantity | Value | Reason |
| --- | --- | --- |
| Which banks are grey | P1 and P2 | **An inference.** The safety report blacks out this figure. These two banks have 8 clusters together and go deepest into the core, like bank X1 of an N4 plant |
| Strength of a grey cluster | 0.48 of a black one | Muniglia, figures 2.7 and 2.8: banks G1 and G2 have 59 pcm per cluster, N1, N2 and R have 123 pcm. Read off the curves, with a possible range from 0.42 to 0.60. The black value is the same as in the EPR, 10 930 / 89 = 123 pcm. NEA 2011 only says "several times less efficient" |
| All rods together | 10 420 pcm instead of 10 930 pcm | Follows from the above |

The curves of the thesis were integrated from the drawing. Their sum is 8% below the total that the same figure shows.

What the grey rods change in this model, with automatic control:

| | 8 grey | All black |
| --- | --- | --- |
| Hottest spot at rated power | 416 W/cm | 430 W/cm |
| Hottest spot during a day with a night at 60% | 422 W/cm | 439 W/cm |
| Largest axial offset error that day | 3.5% | 2.2% |
| Distance travelled by all banks that day | 10.3 core heights | 5.8 core heights |
| Water / boric acid used that day | 23 t / 7.5 t | 20 t / 6.8 t |
| Coolant off target, 100-60-100% at 5% per minute | 1.9 K | 1.7 K |
| Coolant off target, the same at 10% per minute | 6.2 K | 2.5 K |

So the grey rods lower the peak at the price of more movement. They are not strong enough for 10% per minute, twice what the
EPR is designed for: the drives run at full speed, and P3 has to help, which pushes the axial offset out of its band for about 5 minutes.
Published advantages that **do not show up here** are less water and acid and a better axial offset (NEA 2011). The banks of the game are too few and too
simply controlled for that, and the model does not know that a black rod also distorts the power around it sideways.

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
| Power limitation | Drops whole rod banks when the load is lost, or when a coolant or feedwater pump stops: those that together come closest to the power that has to go | Partial trip of the US EPR. The power levels, 60% and 55%, and the choice of the banks are assumptions |
| Primary frequency control | The turbine valves react to the frequency at once: 44 MW for 50 mHz (droop 4%), at most 2.5% of rated output | Droop of French plants, 3.6 and 3.8%: NP-T-3.23. Steps of 2.5%: PCSR 18.2 |
| Secondary frequency control | Adds N x 7.5% of rated output, at 1% per minute. The grid operator sends N, from -1 to +1 | NP-T-3.23, annex II-5.1. Both controls together 10%: T1391. Ramp: PCSR 18.2 |
| House load | When the grid is lost, the generator keeps powering the plant itself | ARIS, section on electrical systems |
| Reactor trip on slow coolant pumps | Two pumps or more below 90% speed | US EPR has trips on pump speed and on flow in two loops. The value is an assumption |

The limitation only works with the rods on automatic, so that manual control stays a challenge.

### Load changes the EPR is designed for

Simulated with automatic rods, starting from a steady plant. None of them trips the reactor or releases steam outside.

| Event | Source | Primary pressure | Highest steam pressure |
| --- | --- | --- | --- |
| 100-60-100% at 5% per minute | ARIS, T1391 | 152.9 to 157.4 bar | 87.7 bar |
| 60-25-60% at 2.5% per minute | ARIS, T1391 | 153.4 to 156.7 bar | 87.7 bar |
| 100-60-100% at 10% per minute | ARIS | 151.4 to 158.0 bar | 88.1 bar |
| Steps from 100% to 90% and back | T1391 | 151.9 to 158.8 bar | 83.0 bar |
| Full load rejection to house load | ARIS, T1391 | 148.9 to 155.8 bar | 92.0 bar |
| Turbine trip from 100% | ARIS, T1391 | 149.4 to 155.9 bar | 93.0 bar |
| One of four coolant pumps lost at 100% | ARIS | 151.6 to 157.6 bar | 83.4 bar |
| One of two feedwater pumps lost at 100% | ARIS, T1391 | 149.4 to 162.7 bar | 89.2 bar |

These values are for the core with 8 grey clusters. With black rods only the pressure stays between 148.4 and 159.2 bar in all eight.

The axial offset stays in its band during the load changes in the first four rows, except at 10% per minute, through a night at half load
and through a day of following the grid. It leaves the band for less than 10 seconds after a load rejection, a turbine trip or the loss of a
pump, and for about a minute and a half when the feedwater pump comes back. The loss of a feedwater pump and starting a coolant pump
again at 60% power (161.0 bar) push the pressure past the alarm at 160 bar, but not to the trip at 166.5 bar.

The relief valves open at 95 bar, and the reactor trips at 135 and 166.5 bar (PCSR 14.1).

## Control room

Names follow the English version of the EPR documents (PCSR 18.1 and 18.2, ONR). The French names are RCV for CVCS, REA for
RBWMS, GCT for MSB, VDA for MSRT, ASG for EFWS and ARE for MFWS.

| In the game | In an EPR |
| --- | --- |
| REACTOR TRIP, TURBINE TRIP, OPEN BREAKER | The same three functions are hard-wired push buttons on the small panel between the two operators (inter workstation console), which works even when the screens fail |
| Display with tabs | Four identical workstations of five screens each, and four large screens for the overview of the plant |
| Alarm tiles | About 250 lit tiles on the conventional backup panel. Alarms on the screens are lists in four levels of severity |
| Guide tab | Procedures on the screens |
| Safety tab, left half | Automatic diagnosis (AD) of the state oriented approach: six state functions, and the strategy that fits. The names of the functions and of most strategies are from PCSR 18.3, the limits between OK, degraded and lost are assumptions |
| Safety tab, right half | Screens and buttons of the safeguard systems |
| Instructor tab | Not in the plant: the station of the instructor in a training simulator |
| Rod control Auto, Sequence, Bank | Automatic modes for the flux and the temperature are described in PCSR 18.2. The names of the manual modes are made up |

The colours, the layout and the switches are the game's own: no picture with enough detail was found. There is one switch per
function where an EPR has several trains.

Not simulated: the failure of a control system.

## Accidents

### What was built in

| Quantity | Value | Source |
| --- | --- | --- |
| Reactor trip on primary pressure | 135 and 166.5 bar | PCSR 14.1, table 9 |
| Safety injection signal, partial cooldown | 115 bar. The relief setpoint goes from 95 to 60 bar at 250 K per hour, the bypass stays a little below it (55 bar at the end) | PCSR 14.1, 14.4 |
| Start of the pumps | 15 s after the signal, 40 s with diesels | PCSR 14.1 |
| MHSI, four trains | 200 t/h at 0 bar, 100 t/h at 57 bar, nothing above 85 bar. The lowest guaranteed curve | PCSR 14.1, read off the figure |
| LHSI, four trains | 450 t/h at 1 bar, 300 t/h at 10 bar, nothing above 20 bar. The lowest guaranteed curve | PCSR 14.1, read off the figure |
| Accumulators | Four of 47 m³ with 32.5 t of water at 47 bar | PCSR 14.1 gives 30 to 35 m³ and 45 to 50 bar |
| IRWST | 1900 t at 30 °C with 2600 ppm of boron | PCSR 14.1 gives 1850 to 1940 m³, 10 to 50 °C, 2450 to 2750 ppm |
| Extra borating system | Two trains of 2.8 kg/s with 11 200 ppm | PCSR 14.1 |
| Residual heat removal | Below 30 bar and 180 °C | PCSR 14.1 |
| Coolant pumps stop | With the injection signal and less than 80% of the pressure rise, which is taken from the steam in the loops | PCSR 14.1 |
| Letdown line shuts | Below 12% pressurizer level | PCSR 14.1 |
| Broken tube | 28 kg/s at full power, proportional to the root of the pressure difference | PCSR 14.4 |
| Containment | 80 235 m³, designed for 5.5 bar | PCSR 6.2 |
| Choked water flow | G = sqrt(2 ρ (p - 0.9 psat)). It gives 219 kg/s through 20 cm², the report about 215 | The factor 0.9 was chosen to fit PCSR 14.4 |
| Choked steam flow | G = 0.635 sqrt(p ρ) | Ideal nozzle. Within 5% of Napier's formula |

### Comparison with the safety report

The report (PCSR 14.4 and 14.5) assumes that the grid is lost, that one train of the safety injection works and that three
accumulators reach the core. The table uses the same assumptions. Times in seconds, simulated / published.

| Break | Reactor trip | Injection signal | MHSI delivers | Core uncovered | Accumulators | LHSI delivers | Least water |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 20 cm² (all but the last in a cold leg) | 72 / 82 | 188 / 296 | 404 / 752 | no / no | no / no | no / no | 107 t after 3000 s / 83 t at 2375 s |
| 45 cm² | 30 / 44 | 51 / 83 | 268 / 269 | no / no | 2332 / no | no / no | 85 / 86 t |
| 100 cm² | 13 / 20 | 28 / 39 | 238 / 228 | 664 / no | 874 / 1142 | no / no | 63 / 65 t |
| 140 cm² | 10 / 15 | 23 / 33 | 224 / 223 | 459 / 588 | 630 / 768 | 1557 / 2575 | 60 / 55 t |
| 180 cm² | 7 / 13 | 20 / 29 | 209 / 217 | 350 / 505 | 501 / 589 | 1072 / 1279 | 57 / 49 t |
| 200 cm² | 7 / 12 | 19 / 28 | 202 / 211 | 316 / 454 | 454 / 525 | 902 / 1062 | 56 / 48 t |
| 390 cm² | 3 / 9 | 13 / 22 | 127 / 151 | 185 / 221 | 241 / 260 | 436 / 369 | 59 / 43 t |
| Surge line, 830 cm² on the side of the loops | 2 / 5 | 9 / 9 | 49 / 75 | 101 / 108 | 113 / 120 | 185 / 140 | 66 / 45 t |

- Simulated masses include the steam in the circuit, 2 to 13 t.
- For 20 cm² the report cools down at 100 K per hour. The game only knows the newer 250 K per hour, so its MHSI pumps deliver much
  earlier and less water is lost.
- The simulated reactor trips earlier, because the report uses pessimistic setpoints and adds delays.
- The core dries out 7 to 31% too early, and the accumulators start 6 to 24% too early. At 100 cm² the simulated core is briefly
  uncovered. In the report that only begins at 120 cm².
- For 390 cm² and the surge line, LHSI water arrives 18 to 32% too late. For the smaller breaks it arrives 15 to 40% too early.
- In both, one train is enough to keep the fuel far from damage. With all four trains at most a tenth of the core is uncovered.
- The highest containment pressure is 4.6 bar for the surge line. PCSR 6.2 states 4.5 bar for its most pessimistic case.
- After a small break the primary pressure settles about 2 bar above the steam generators in both.

**This is not an independent proof.** Four numbers were chosen to fit these two chapters: the heat stored in steel, the extra water that a
strong flow carries along, the steam share of a large break, and the water mass at which the core dries out. The heat transfer to
the containment walls was chosen to fit its pressure. What was not fitted: the times of the trip, the signal and the MHSI pumps, the
two bar between primary and secondary (only its order of magnitude was chosen), and how the times depend on the size of the break.

One broken tube: the letdown line shuts after about 1050 s (published 1095 s), and the reactor does not trip by itself within 50 minutes, so that the operators have to
do it, as in the report. The leak stops when the primary pressure has fallen to that of the isolated steam generator, at 80 to 85 bar.
The report has about 90 bar, because it uses the strongest possible MHSI pumps.

### Assumptions about accidents

| Quantity | Value | Reason |
| --- | --- | --- |
| Steel in contact with primary water | 600 MJ/K, given off in 100 s | About 1200 t. The vessel alone has 526 t (PCSR 5.3). Fitted, see above |
| Core uncovered | From 62 t of water, dry at 28 t | From the masses and levels in PCSR 14.5 |
| Where steam reaches the break | Between 100 and 80 t of water left for 20 cm², 22 t less from 100 cm² on | PCSR 14.4, and fitted |
| Steam in the loops and the chain reaction | Counts like warmer water of the same density | Same physics as the moderator coefficient |
| Heat transfer to condensing steam in the tubes | 10% of the normal value | Two bar between primary and secondary |
| Isolated steam generator | Hot water stays on top, so its pressure falls very slowly. Water leaking in compresses the steam | Known from tests and real events, the rate is an assumption |
| Residual heat removal and IRWST cooling | 0.4 MW/K per train | Order of magnitude |
| Containment spray | 30 MW at 150 °C | Order of magnitude |
| Charging and letdown | Stop during the safety injection signal | Simplification: in an EPR only the letdown stops |
| Primary pressure during the slow cooldown | 40 K above boiling, down to 15 K to match an isolated steam generator | Simplification of what operators do with the spray |

## Generator and grid

The load angle follows from the generator's own output: P = Pmax sin δ. With a rating of 1950 MVA (T1391) and a
synchronous reactance of 1.9 per unit, the generator could deliver up to 2550 MW, and the angle at rated output is 44°. The
reactance is an assumption: an [MIT problem set](https://www.ocw.mit.edu/courses/6-685-electric-machines-fall-2013/ee954276168ad9682113ab26969c7743_MIT6_685F13_ps09ans.pdf)
gives 1.8 and 2.0 for a 600 MVA machine. The rotor swings around this angle at a rate set by its inertia.

The grid is one large rotor. Missing power slows it down until the primary control of all other plants makes up for it.
Secondary control then brings it back to 50 Hz, and slower plants take over from there.

| Quantity | Value | Source |
| --- | --- | --- |
| Consumption of continental Europe | 300 GW | UCTE, peak load |
| Energy in all rotors | 10.7 s of consumption | Split 2021, table 2.4. UCTE: 10 to 12 s |
| Consumption falls with the frequency | 2% per Hz | Split 2021, table 2.4 |
| Primary control of all plants | 15 000 MW/Hz, with a lag of 8 s | 3000 MW at 200 mHz within 30 s: UCTE. The lag is an assumption within that |
| Secondary control | Time constant 5 min | Back to normal within 15 minutes |
| Secondary reserve behind N | 1000 MW | Between 500 and 1180 MW in France ([RTE](https://www.services-rte.com/files/live/sites/services-rte/files/pdf/MECAPA/2021-04-22%20Accord%20de%20bloc%20RFP%20France.pdf), read through search engine extracts) |
| Normal range, GRID FREQ alarm | 50 mHz | LFC 2024 |
| Customers disconnected automatically | 15% each at 49, 48.5 and 48 Hz | UCTE: 10 to 20%, then 10 to 15% |
| All generators disconnect | 47.5 and 52.5 Hz | UCTE |

The frequency is never quite still. The size of these fluctuations was chosen to match the published standard deviation, and
their shape, a few sine waves and a step at every full hour, is made up.

| | Simulated | Published |
| --- | --- | --- |
| Standard deviation on an ordinary day | 22.7 mHz | 22.1 mHz in 2023, 21.9 mHz in 2024 (LFC 2024) |
| Time outside 50 mHz | 13 300 minutes per year | 9000 to 15 400 between 2020 and 2024 (LFC 2024) |
| Loss of 3000 MW: lowest, then steady | -206 mHz, -118 mHz after 30 s | Not more than -800 and -180 mHz (UCTE) |
| 8 January 2021, north-west: lowest | -303 mHz after 7.5 s | About -260 mHz after about 15 s (Split 2021) |
| 8 January 2021, north-west: steady | -166 mHz | About -150 mHz (Split 2021) |

The last two rows use what was measured that day: 326 GW, 5900 MW missing, 968 MW of generators that dropped out as well, 3280 MW
of primary control, 1662 MW of factories switched off and 554 MW through direct current lines. So they check the rotor and the
balance, not the 15 000 MW/Hz used in the game. The model falls too fast and a little too far, because all plants share one lag.

Dropping this plant from full power lowers the frequency by 0.12 Hz. A lasting surplus has no further effect, because other
plants make room for it.

On frequency control for half a day around 90% load, the plant moved between 83 and 97%, the coolant stayed within 1.1 K of its
target, the pressure between 153.3 and 157.0 bar, and the axial offset in its band.

### The Grid split scenario

The region is made up: 20 GW of consumption, 1000 MW/Hz of primary control, 400 MW of secondary reserve, and 800 MW missing
after its lines are lost. It is small so that one plant can make the difference. The lines can be closed again when the
frequency has been within 100 mHz of 50 Hz for a minute (100 mHz: Split 2021). After half an hour the grid operator
disconnects customers by hand (assumption).

| What the operator does | Lines closed after | Customers disconnected |
| --- | --- | --- |
| 80% load, both controls on, then full load a minute after the split | 5 min | None |
| 80% load, both controls on, nothing else | 34 min | 230 MW |
| Stays at full load, controls off | 36 min | 440 MW |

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
| Worth of a black rod cluster | The same for all of them | The report only gives the total |
| Rods at full power | P1 45%, P3 10% inserted | About 80 pcm with grey rods, 140 pcm with black ones only. PCSR 4.3 allows up to 400 pcm at rated power |
| Boron at full power and at startup | 1500 and 2060 ppm, or 2000 ppm with black rods only | Critical with the rods above, and with P3 half inserted |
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

Without any action, the steam generators run dry two hours into a blackout and the core melts after about five.
The EPR's batteries last two hours, and its blackout diesels have to be started by hand within that time (T1391, section
4.6). The dry-out time depends on the water mass assumed above, so this agreement is not a proof.

## Known simplifications

- The core only has a height: no differences between its quarters, and no fuel burnup.
- All neutrons are treated as one group, and the hottest rod keeps the same radial factor whatever the rods do.
- The pressurizer steam is always saturated, and the density of the loop water does not depend on pressure.
- No boiling crisis: fuel only overheats when flow is low or water is missing. There is no separate cladding temperature, so the
  first seconds of a large break look calmer than they are.
- After a break, water and steam in the primary circuit share one boiling point, and both halves of the loops stay equally full. There is
  no separate vessel level and no water plug in the pipes.
- Boron stays behind when water boils, but it never crystallises.
- No steam line breaks. No hydrogen, and no leak from the containment.
- The amount of radioactivity is not calculated, only the steam and water released from a leaking steam generator.
- The generator keeps a constant inner voltage, and the grid a constant voltage. There are no short circuits, so the
  generator never falls out of step.
- The whole grid has one frequency. The control areas have no exchange programmes, and secondary control only looks at the frequency.
- Every plant in a cut off region shares the same reserve, and all customers disconnected come back at once when the lines close.
- With the rods on manual, a turbine trip above 50% power trips the reactor.

## Checks

`npm test` covers the IF97 verification values, the rated steady state, conservation of primary water, pressure
after a reactor trip, every load change in the table above and ten hours at half load with both sets of rods, a day of following the grid, the 30 minutes
without feedwater (ARIS), core uncovery, boron dilution, the startup guide and random operator actions. It also compares xenon
with its analytical solution, decay heat with ANS-5.1, and one scenario at three clock speeds.

For accidents it compares three break sizes and a tube rupture with the safety report (times within 36%), checks that no water disappears,
that a break without injection melts the core, that feed and bleed works, and plays both accident scenarios to cold shutdown by following
the guide.

For the grid it checks the rows of the comparison above, the droop and limits of primary control, the ramp of secondary control,
a day on frequency control, the Grid split scenario with and without help, and load shedding when the plant trips in a cut off region.

For the core it compares a uniform core with diffusion theory (leakage and peak within 1%), the shape at rated power with the
published range, and the period of a xenon oscillation with 25 to 35 hours. It checks the total rod worth, the strength of the grey rods against the thesis, that the parts of the
reactivity add up, and that automatic control, or an operator who corrects P3 every half hour, can stop the xenon swing.

Smaller integration steps, 0.025 s and 0.0125 s instead of 0.05 s, were checked by hand. The pressures in the load change table move
by at most 0.1 bar, the lowest pressure after a reactor trip by 0.01 bar, and the meltdown in an untouched blackout by about
one minute in 4.6 hours. With 40 slices instead of 20 the pressures also move by at most 0.1 bar. With a quarter
of the step, the times after breaks of 45, 180 and 830 cm² change by at most one second. The checks of the load changes were
made before the accident model was added. Without feedwater and protection the core melts after about an hour:
steam in the core ends the chain reaction within minutes, and then decay heat has to boil the water away.
