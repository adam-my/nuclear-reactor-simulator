'use client';

import Pile from "@/components/pile";
import ReactorSlice, { generateSlice } from "@/components/reactor-slice";
import RodIndicator from "@/components/rod-indicator";
import SGControls from "@/components/sg-controls";
import Slider from "@/components/slider";
import StatusMatrix from "@/components/status-matrix";
import Switch from "@/components/switch";
import { useState } from "react";

export default function Home() {
  const sliceRows = generateSlice(7);

  const [sliderVal, setSliderVal] = useState(50);

  return (
    <>
      <div className="flex justify-between items-center w-full">
        <div className="scrn p-4 inline-block text-lime">
          REACTOR STABLE
        </div>
        <p className="text-3xl text-center">
          Reactor Control
        </p>
        <div>
          <div className="scrn p-4 inline-block text-red font-bold">
            1200 MWth
          </div>
        </div>
      </div>
      <div className="flex justify-between items-start mt-4">
        <div className="flex flex-col">
          <div className="flex">
            <StatusMatrix
              cells={[
                { label: "POWER OUTPUT", state: "success" },
                { label: "NO GRID", state: "error" },
                { label: "BACKUP POWER", state: "warning" },
                { label: "POWER LOST", state: "nominal" },
                { label: "REACTOR OPERAT", state: "success" },
                { label: "REACTOR STARTUP", state: "nominal" },
                { label: "REACTOR SHTDWN", state: "warning" },
                { label: "REACTOR SCRAM", state: "error" },
                { label: "REACT INCR", state: "warning" },
                { label: "REACT DECR", state: "nominal" },
                { label: "REACT HIGH", state: "error" },
                { label: "REACT LOW", state: "error" },
                { label: "RODS ZERO", state: "nominal" },
                { label: "RODS MAX", state: "warning" },
                { label: "RODS MOVING", state: "warning" },
                { label: "RODS FAIL", state: "error" },
              ]}
              columns={4}
            />
          </div>
          <div className="scrn p-4 mt-2 w-70">
            <pre className="text-lime text-wrap h-80">
              [2025-01-01 12:00:00] Warning: Reactor power is above 1000 MWth. Please monitor the reactor closely.<br />
              [2025-01-01-12:03:00] Emergency shutdown engaged.<br />
              [2025-01-01 12:04:00] Control rods in-position.<br />
              [2025-01-01 12:05:00] Control rod group 1 unresponsive.<br />
            </pre>
          </div>
          <div className="flex flex-col mt-2 gap-1 justify-end">
            <button className="btn">Clear</button>
            <button className="btn">Silence warnings</button>
            <button className="btn">Silence all</button>
            <button className="btn">Reset</button>
          </div>
          {/* <div className="mt-2 flex justify-between">
            <SGControls name="SG-1" />
            <SGControls name="SG-2" />
            <SGControls name="SG-3" />
            <SGControls name="SG-4" />
          </div> */}
        </div>
        <div className="flex flex-col">
          <div className="flex">
            <div className="flex flex-col">
              <div className="flex gap-4">
                <div className="flex flex-col inset-panel">
                  <div className="flex items-end">
                    <div className="flex flex-col items-end justify-between text-sm" style={{ height: '160px' }}>
                      <div className="text-center">0% &mdash; </div>
                      <div className="text-center">25% &mdash; </div>
                      <div className="text-center">50% &mdash; </div>
                      <div className="text-center">75% &mdash; </div>
                      <div className="text-center">100% &mdash; </div>
                    </div>
                    <Slider
                      label="CR Grp-1"
                      min={0}
                      max={100}
                      value={sliderVal}
                      onChange={setSliderVal}
                    />
                    <Slider
                      label="CR Grp-2"
                      min={0}
                      max={100}
                      value={sliderVal}
                      onChange={setSliderVal}
                    />
                    <Slider
                      label="CR Grp-3"
                      min={0}
                      max={100}
                      value={sliderVal}
                      onChange={setSliderVal}
                    />
                  </div>
                  {/* <Checkbox
                    checked={cbChecked}
                    onChange={() => setCbChecked(!cbChecked)}
                    label="Linked Group Control"
                  /> */}
                  <p className="mt-2">
                    Control mode
                  </p>
                  <div className="flex justify-center gap-2 mt-2">
                    <button className="btn selected w-32">
                      Linked
                    </button>
                    <button className="btn w-32">
                      Independent
                    </button>
                  </div>
                </div>
                <div className="flex flex-col inset-panel w-28">
                  <p className="text-center mb-2">CR Presets</p>
                  <button className="btn mb-1 w-full text-darkred">0%</button>
                  <button className="btn mb-1 w-full">25%</button>
                  <button className="btn mb-1 w-full">50%</button>
                  <button className="btn mb-1 w-full">75%</button>
                  <button className="btn mb-1 w-full text-darkred">100%</button>
                </div>
              </div>
              <button className="btn w-full text-darkred mt-4 font-bold text-xl">SCRAM</button>
            </div>
            <div className="inset-panel p-4 ml-4 flex gap-6">
              <div className="flex flex-col">
                <p>PCP-1</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PCP-2</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PCP-3</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PCP-4</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">ACP</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
              </div>
              <div className="flex flex-col">
                <p>LCV-1</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-2</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-3</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-4</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PDV</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
              </div>
              <div className="flex flex-col">
                <p>LCV-1</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-2</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-3</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-4</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PDV</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
              </div>
              <div className="flex flex-col">
                <p>LCV-1</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-2</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-3</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">LCV-4</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
                <p className="mt-2">PDV</p>
                <Switch
                  active={true}
                  onChange={(active) => console.log(active)}
                />
              </div>
            </div>
          </div>
          <div className="mt-4 flex h-80">
            <div className="flex flex-col">
              <div className="scrn h-1/2 w-38 pt-4 flex flex-col justify-center">
                <SGControls name="SG-1" />
              </div>
              <div className="scrn h-1/2 w-38 pt-4 flex flex-col justify-center">
                <SGControls name="SG-3" />
              </div>
            </div>
            <div className="flex flex-col">
              <div className="scrn h-1/2 w-38 pt-4 flex flex-col justify-center">
                <SGControls name="SG-4" />
              </div>
              <div className="scrn h-1/2 w-38 pt-4 flex flex-col justify-center">
                <SGControls name="SG-4" />
              </div>
            </div>
            <div className="flex flex-col">
              <div className="scrn h-1/2 w-60 flex flex-col justify-center items-center">
                <div className="flex flex-row mt-6">
                  <img src="turbine.png" alt="Turbine" width={80} />
                  <div>
                    <p className="text-lime text-sm">Operational</p>
                    <p className="text-white text-sm">5000 MWth</p>
                    <p className="text-white text-sm">100% Capacity</p>
                  </div>
                </div>
                <p className="text-white mt-4 text-md">Turbine</p>
              </div>
              <div className="scrn h-1/2 w-60 flex flex-col justify-center items-center">
                <div className="flex flex-row mt-6">
                  <img src="generator.png" alt="Generator" width={80} className="mr-4" />
                  <div>
                    <p className="text-lime text-sm">Operational</p>
                    <p className="text-white text-sm">5000 MWe</p>
                    <p className="text-white text-sm">100% Capacity</p>
                  </div>
                </div>
                <p className="text-white mt-4 text-md">Generator</p>
              </div>
            </div>
            <div className="scrn flex-1 flex flex-col justify-center items-center">
              <div className="flex flex-col items-center">
                <div className="flex flex-row items-center">
                  <img src="tower.png" alt="Cooling Tower" width={100} className="mb-4" />
                  <div>
                    <p className="text-lime text-sm">Operational</p>
                    <p className="text-white text-sm">100% Capacity</p>
                    <p className="text-white text-sm">315.15 K</p>
                  </div>
                </div>
                <p className="text-white text-md">Cooling Tower</p>
              </div>
            </div>
          </div>
          <div className="flex mt-4 w-full gap-2">
            <button className="btn w-32 flex-1">Test</button>
            <button className="btn w-32 flex-1">Test</button>
            <button className="btn w-32 flex-1">Test</button>
            <button className="btn w-32 flex-1">Test</button>
            <button className="btn w-32 flex-1">Test</button>
            <button className="btn w-32 flex-1">Test</button>
          </div>
        </div>
        <div className="flex flex-col">
          <div className="scrn p-4 flex justify-evenly mb-4">
            <RodIndicator label="CR-G1" targetValue={5} currentValues={[2, 12, 4]} />
            <RodIndicator label="CR-G2" targetValue={5} currentValues={[2, 12, 4]} />
            <RodIndicator label="CR-G3" targetValue={5} currentValues={[2, 12, 4]} />
            <RodIndicator label="CR-X" targetValue={5} currentValues={[2, 12, 4]} />
          </div>
          <div className="scrn p-4 inline-block">
            <ReactorSlice rows={sliceRows} />
          </div>
          {/* <div className="scrn p-4 pb-2 justify-evenly flex mb-4">
            <div>
              <Chart
                data={[
                  { x: 0, y: 40 },
                  { x: 10, y: 40 },
                  { x: 20, y: 40 },
                  { x: 50, y: 40 },
                  { x: 80, y: 18 },
                  { x: 96, y: 23 },
                ]}
                width={300}
                height={200}
              />
              <p className="text-center text-white mt-2">Core React</p>
            </div>
            <div>
              <Chart
                data={[
                  { x: 0, y: 40 },
                  { x: 10, y: 40 },
                  { x: 20, y: 40 },
                  { x: 50, y: 40 },
                  { x: 80, y: 18 },
                  { x: 96, y: 23 },
                ]}
                width={300}
                height={200}
              />
              <p className="text-center text-white mt-2">Core React</p>
            </div>
            <div>
              <Chart
                data={[
                  { x: 0, y: 40 },
                  { x: 10, y: 40 },
                  { x: 20, y: 40 },
                  { x: 50, y: 40 },
                  { x: 80, y: 18 },
                  { x: 96, y: 23 },
                ]}
                width={300}
                height={200}
              />
              <p className="text-center text-white mt-2">Core Temp</p>
            </div>
          </div> */}
        </div>
      </div>
    </>
  );
}
