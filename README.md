# Nuclear Reactor Simulator

A playable, high-level nuclear power plant simulator that runs in your browser.

![The control room with the plant feeding the grid](screenshots/full-plant.png)

## Goals

- **Be fun.** Offer full control room to play with, see the simulation react to your actions without feeling too overwhelming.
- **Feel real without necessarily being accurate.** The plant is sized after the EPR using [published IAEA data](docs/epr-reference.md), but the physics are simplified.
- **Teach how nuclear power plants work** (or at least the basics).

This is a toy for learning, not an engineering tool.

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The interface is designed for a desktop-sized window.

## Learn to operate it

The menu opens with an **operator course**: short missions that each teach a few controls. One task at a time stays on top of the screen, whichever tab is open. The control it needs lights up, and controls that have not been taught yet are locked. After each task you read what just happened and why. Some tasks ask you to predict what the plant will do.

![The menu with five missions, challenges and free play](screenshots/menu.png)

| Mission | You learn |
| --- | --- |
| 1. First shift | Turbine load, clock, screens |
| 2. Hands on the rods | Moving the control rods yourself, coolant temperature |
| 3. Wake the reactor | Startup, turbine, synchronising |
| 4. The lines go down | Breaker, alarms, bypass, load rate |
| 5. Lights out | Decay heat, diesel, emergency pumps |

Each mission has three stars: one for finishing it and two for doing it well. They are kept in your browser. **Challenges** and **Free play** unlock every control from the start.

![A mission: the task on top, the control to use lit up, the rest locked](screenshots/mission.png)

## Things to try

Pick these scenarios from the **Menu**, under Challenges or Free play.

### Start the reactor and power the grid

The **Startup** scenario begins with the reactor shut down. The top of the screen shows the next step, and the **Guide** tab checks them off and explains them, from starting the coolant pumps to meeting the grid's demand.

![The startup checklist halfway through](screenshots/startup.png)

### Catch the wave

Before the generator can connect, it has to turn at 1500 rpm and be in phase with the grid. Watch the two waves slide past each other in the **Grid** tab and press **Sync** when they line up. Then set the **Turbine load**, or press **Follow grid** to let output follow the demand through the day. Once connected, the generator runs further ahead of the grid the more power it delivers: 44° at full power.

![Generator and grid waves lined up](screenshots/grid-sync.png)

### Follow the load

A modern plant does not run flat out all the time. With the rods on **Auto**, pick a rate per minute and move the **Turbine load**: the rods follow by keeping the coolant temperature on target, the way an EPR does. Switch them to **Sequence** and try to do it yourself.

### Lose the grid at full power

Press **OPEN BREAKER** at full power. The turbine valves slam shut, a bank of control rods drops into the core, the bypass takes the spare steam, and within a minute the reactor idles at 25% while the generator powers only the plant itself. The **Grid** tab shows the frequency of the European grid dip by a tenth of a hertz. Wait for the waves to line up, press **Sync**, and go back to full power.

![House load after losing the grid at full power](screenshots/house-load.png)

### Hold the grid together

The grid frequency shows from second to second whether Europe makes as much power as it uses. In the **Grid split** scenario a storm is about to cut your region off, and power will be missing. Make room by lowering the load, then switch on **Primary control** and **Secondary control** in the **Grid** tab and watch your plant react to every wobble. When the lines trip, the frequency drops within seconds, and your megawatts decide whether customers lose their power. It is based on 8 January 2021, when Europe split in two for an hour.

![The grid frequency falls after the region is cut off](screenshots/grid-split.png)

### Tame the xenon swing

In a core more than four metres high, power can swing slowly between the top and the bottom. Where there is little xenon, power goes up, and hours later that same power has made new xenon and drives it away again. In the **Xenon swing** scenario a clumsy load change has set this off. Open the **Core** tab and keep the dot inside the green band by moving bank **P3** a few percent at a time. Do nothing, and within hours the hottest fuel comes close to its operating limit of 470 W/cm. The tab counts the time you spend outside the band. **AO control: Auto** shows how the plant does it.

![The Core tab during a xenon swing: too much power at the top](screenshots/axial.png)

### Shape the core

Switch the rods to **Bank** and move each bank on its own. The core map shows the neutron flux, fuel temperature or the 89 rod clusters at their real EPR positions, and the **Reactivity** tab shows what is pushing the chain reaction up or down.

Banks P1 and P2 are grey: some of their rods are plain steel, so they dent the power less but have to travel further. Flamanville 3 has 8 such clusters, the UK EPR none. Pick **All black** in the **Instructor** tab and compare the hottest spot in the **Core** tab.

![Rod banks at different depths, with the reactivity balance](screenshots/rod-control.png)

### Balance the boron

Boron in the primary water absorbs neutrons too. Press **Dilute** or **Borate** to make up for slow changes such as xenon, and **Hold** to stop. **Auto** does it for you. The **Primary** tab shows the boron, and how the pressurizer keeps the water at 155 bar as it swells and shrinks.

![Pressurizer, primary pressure and boron](screenshots/primary.png)

### Get poisoned by xenon

Run at full power, press **REACTOR TRIP**, and set the clock to 600x. Xenon keeps building up for eight hours after the shutdown and absorbs neutrons, which makes restarting harder until it decays. It takes a day to get back to normal.

![Xenon building up for eight hours after a reactor trip](screenshots/xenon.png)

### Survive a blackout

In the **Blackout** scenario, the grid fails at full power and the diesel generator is off. The chain reaction stops, but decay heat does not. Switch on the emergency diesel (**EDG**) and the pumps it can run (**EFWP**, **ACP**) to keep the reactor cool. The steam generators hold enough water for two hours, and the grid stays away for eight.

![Station blackout: pumps stopped, steam generators venting](screenshots/blackout.png)

### Stop a leak

In the **Small break** scenario a hole five centimetres across lets out 200 kg of water per second, and half of the safety injection is out of service. The plant defends itself for the first minutes. After that it is your job to bring it to cold shutdown. The **Safety** tab works like the automatic diagnosis of a real EPR control room: it does not say what broke, but which of six vital functions is in trouble, and what the procedure wants.

![The Safety tab after a small break](screenshots/small-break.png)

### Find the broken tube

In the **Tube rupture** scenario one of 24 000 thin tubes breaks, and radioactive water leaks into a steam generator. Nothing trips by itself. Find out which one it is, isolate it, and bring the pressure down until the leak stops, before any of that steam gets outside.

![A tube leak in one of the steam generators](screenshots/tube-rupture.png)

### Play the instructor

Training simulators have a hidden desk from which the instructor breaks things. The **Instructor** tab is yours: three sizes of pipe break, broken tubes, failed safety trains, lost feedwater, a lost or split grid, and 3000 MW missing in Europe. Combine them, and find out how much an EPR can take.

### Melt it down

Start at **Full power**, set the rods to **Bank**, turn off **Auto protection**, close all four feedwater valves (**FWV-1** to **FWV-4**) and set the clock to 60x. It drops back to 1x at every new alarm, so speed it up again. The steam generators boil dry, the coolant boils and escapes through the pressurizer safety valves, and once the top of the core has been dry for a while, an hour later on the plant clock, you get to see this:

| Fuel damage                                                       | Meltdown                                                   |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| ![Fuel temperature map glowing](screenshots/fuel-damage.png) | ![The core meltdown screen](screenshots/meltdown.png) |

### Let things go wrong

Turn on **Random events** while connected to the grid. Pumps fail, control rods get stuck, the weather changes, other plants drop out, the grid occasionally disappears, and once in a while a steam generator tube breaks.

## What is simulated

- **Reactor:** delayed neutrons, five control rod banks (two of them grey) and a shutdown bank, fuel and coolant temperature feedback, xenon and decay heat
- **Power over the height of the core:** 20 slices with their own temperature, xenon and rods, so that power can swing between top and bottom
- **Four coolant loops**, each with its own pump and steam generator
- **Pressurizer:** primary pressure and level, with heaters, spray and safety valves
- **Boron** in the primary water, diluted or added by the operator or automatically
- **Automatic control:** rods that follow the turbine load and keep the power evenly spread, load ramps, and a power limitation that keeps the reactor running when the grid, the turbine or a pump is lost
- **Turbine and generator:** speed, grid phase and load angle
- **Grid:** a frequency that never stands still, with the statistics of the European grid, and that dips when a large plant drops out
- **Frequency control:** primary (k x Δf) and secondary (signal N) control, load shedding, and a region that can be cut off
- **Accidents:** pipe breaks from 20 to 830 cm² and broken steam generator tubes, compared with the EPR safety report
- **Safety systems:** four trains of medium and low head injection, accumulators, partial cooldown, residual heat removal, borating system, and a containment with spray
- **Condenser and cooling tower:** a warmer condenser makes the turbine less efficient
- **Protection systems** that trip the reactor or turbine when a limit is crossed

At 1x everything happens in real time: pumps stop within seconds, a load change takes minutes and xenon takes hours. Speed the clock up to 10x, 60x or 600x for the slow parts. It drops back to 1x when something goes wrong.

[docs/epr-reference.md](docs/epr-reference.md) lists the sources, the assumptions and the known simplifications.

## Project structure

| Path | Contents |
| --- | --- |
| `src/simulation` | The plant model and the missions in plain TypeScript, plus the React hook that runs them |
| `tests` | Physics checks, run with `npm test` |
| `docs` | Sources and assumptions |
| `src/components` | Control panels, core map and charts |
| `src/components/displays` | The tabs in the central display |
| `src/app` | The Next.js page, styles and font |

Built with [Next.js](https://nextjs.org), React, TypeScript and Tailwind CSS. The font is W95FA by Alina Sava, under the SIL Open Font License.
