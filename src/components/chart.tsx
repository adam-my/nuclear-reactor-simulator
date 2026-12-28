"use client";

export type ChartProps = {
  data: { x: number; y: number }[];
  width?: number;
  height?: number;
}

export default function Chart({
  data,
  width = 600,
  height = 400,
}: ChartProps) {
  return (
    <>
      <div className="relative">
        <div className="flex flex-col">
          <div className="flex">
            <div className="w-8 h-8 border border-[#888] border-dotted"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-l-0"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-l-0"></div>
          </div>
          <div className="flex">
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0 border-l-0"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0 border-l-0"></div>
          </div>
          <div className="flex">
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0 border-l-0"></div>
            <div className="w-8 h-8 border border-[#888] border-dotted border-t-0 border-l-0"></div>
          </div>
        </div>
        <div className="absolute top-0 left-0 w-full h-full">
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className="absolute top-0 left-0"
          >
            <path
              d={`M ${data[0].x} ${data[0].y} ${data
                .map((point) => `L ${point.x} ${point.y}`)
                .join(" ")}`}
              fill="none"
              stroke="#ff0000"
              strokeWidth="2"
            />
          </svg>
        </div>
      </div>
    </>
  );
}
