export type PipeProps = {
  /** SVG path along the direction of flow. */
  d: string;
  color: string;
  /** Distance the fluid has travelled so far; moves the dashes. */
  travel: number;
  flow: number;
};

const WIDTH = 5;

export default function Pipe({ d, color, travel, flow }: PipeProps) {
  const moving = flow > 0.005;
  return (
    <g fill="none">
      <path d={d} stroke="#000" strokeWidth={WIDTH + 5} />
      <path d={d} stroke="#888" strokeWidth={WIDTH + 2} />
      <path d={d} stroke="#000" strokeWidth={WIDTH} />
      {moving && (
        <path d={d} stroke={color} strokeWidth={WIDTH - 1} strokeDasharray="9 4" strokeDashoffset={-((travel * 26) % 13)} />
      )}
    </g>
  );
}

export function ValveSymbol({ x, y, position }: { x: number; y: number; position: number }) {
  const color = position > 0.95 ? "#00ff00" : position < 0.05 ? "#ff0000" : "#ffff00";
  return (
    <path
      d={`M${x - 7},${y - 6} L${x + 7},${y + 6} L${x + 7},${y - 6} L${x - 7},${y + 6} Z`}
      fill="#000" stroke={color} strokeWidth={2}
    />
  );
}

export function PumpSymbol({ x, y, speed }: { x: number; y: number; speed: number }) {
  const color = speed > 0.9 ? "#00ff00" : speed < 0.05 ? "#ff0000" : "#ffff00";
  return (
    <g stroke={color} strokeWidth={2} fill="#000">
      <circle cx={x} cy={y} r={8} />
      <path d={`M${x + 4},${y - 4} L${x - 4},${y} L${x + 4},${y + 4}`} fill="none" />
    </g>
  );
}
