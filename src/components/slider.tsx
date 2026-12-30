import { clamp } from "@/simulation/util";
import { useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";

const HEIGHT = 150;

export type SliderProps = {
  min: number;
  max: number;
  value: number;
  label?: ReactNode;
  onChange: (value: number) => void;
  /** Lie on its side, lowest value at the left, and fill the available width. */
  horizontal?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
};

function Ticks({ horizontal = false }: { horizontal?: boolean }) {
  return <div className={`flex justify-evenly items-center ${horizontal ? "" : "flex-col"}`}>
    {Array.from({ length: 10 }, (_, index) => (
      <div key={index} className={`bg-black ${horizontal ? "w-px h-[5px]" : "w-[5px] h-px"}`} />
    ))}
  </div>;
}

export default function Slider({
  min,
  max,
  value,
  label,
  onChange,
  horizontal = false,
  ariaLabel,
  disabled = false,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  const fraction = (value - min) / (max - min);
  const knobPosition = horizontal
    ? { left: `calc(${fraction * 100}% - 8px)` } // 8 is half the knob
    : { top: `${HEIGHT - fraction * HEIGHT - 8}px` };

  const setFromMouse = (e: { clientX: number; clientY: number }) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const position = horizontal
      ? (e.clientX - rect.left) / rect.width
      : 1 - (e.clientY - rect.top) / rect.height;
    onChange(Math.round(min + clamp(position) * (max - min)));
  };

  const handleTrackClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!disabled) setFromMouse(e);
  };

  const handleKnobDrag = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;

    const onUp = () => {
      window.removeEventListener("mousemove", setFromMouse);
      window.removeEventListener("mouseup", onUp);
      setActive(false);
    };

    window.addEventListener("mousemove", setFromMouse);
    window.addEventListener("mouseup", onUp);

    setActive(true);
  };

  return (
    <div className={horizontal ? "flex-1" : "flex flex-col items-center mx-0.5 my-2"}>
      {label && (
        <div className="text-center mb-1 w-13 whitespace-nowrap text-sm">
          {label}
        </div>
      )}
      <div
        className={`slider ${horizontal ? "horizontal" : ""} ${active ? "active" : ""} ${disabled ? "opacity-50" : ""}`}
        style={horizontal ? undefined : { height: HEIGHT }}
        onMouseDown={handleTrackClick}
      >
        <Ticks horizontal={horizontal} />
        <div
          ref={trackRef}
          className={`slider-track ${horizontal ? "my-3" : "mx-3"}`}
        >
          <div
            className="slider-knob"
            style={knobPosition}
            onMouseDown={handleKnobDrag}
            tabIndex={0}
            onKeyDown={(e) => {
              const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
              if (!step || disabled) return;
              e.preventDefault();
              onChange(clamp(value + step, min, max));
            }}
            role="slider"
            aria-label={ariaLabel}
            aria-valuenow={value}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-orientation={horizontal ? "horizontal" : "vertical"}
          />
        </div>
        <Ticks horizontal={horizontal} />
      </div>
    </div>
  );
}
