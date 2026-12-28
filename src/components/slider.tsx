import React, { useRef } from "react";

export type SliderProps = {
  min: number;
  max: number;
  value: number;
  label: string;
  onChange: (value: number) => void;
  height?: number;
};

export function Ticks() {
  return <div className="flex flex-col justify-evenly items-center">
    {new Array(10).fill(0).map((_, index) => (
      <svg key={index} width="5" height="1" viewBox="0 0 5 1">
        <line x1="0" y1="0" x2="5" y2="0" stroke="#000" strokeWidth={2} />
      </svg>
    ))}
  </div>;
}

export default function Slider({
  min,
  max,
  value,
  label,
  onChange,
  height = 150,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(false);

  // Calculate knob position (0 at bottom, 1 at top)
  const percent = (value - min) / (max - min);
  const knobPosition = height - percent * height - 8; // 8 is half knob height

  // Handle click or drag on track
  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const newPercent = 1 - y / height;
    const newValue = Math.round(min + newPercent * (max - min));
    onChange(Math.max(min, Math.min(max, newValue)));
  };

  // Handle knob drag
  const handleKnobDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startValue = value;

    const onMove = (moveEvent: MouseEvent) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      let deltaY = moveEvent.clientY - rect.top;
      let percent = 1 - deltaY / height;
      percent = Math.max(0, Math.min(1, percent));
      const newValue = Math.round(min + percent * (max - min));
      onChange(newValue);
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setActive(false);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    setActive(true);
  };

  return (
    <div className="flex flex-col items-center m-2">
      <div className="text-center mb-1">
        {label}
      </div>
      <div
        className={`slider ${active ? "active" : ""}`}
        style={{ height: `${height}px` }}
        onMouseDown={handleTrackClick}
      >
        <Ticks />
        <div
          ref={trackRef}
          className="slider-track mx-3"
        >
          <div
            className="slider-knob"
            style={{
              top: `${knobPosition}px`,
            }}
            onMouseDown={handleKnobDrag}
            tabIndex={0}
            role="slider"
            aria-valuenow={value}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-orientation="vertical"
          />
        </div>
        <Ticks />
      </div>
    </div>
  );
}
