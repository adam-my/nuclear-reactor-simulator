import Terms from "@/components/term";

export type RodIndicatorProps = {
    targetValue: number;
    currentValues: number[];
    label: string;
};

export default function RodIndicator({ targetValue, currentValues, label }: RodIndicatorProps) {
    const circles = [];
    const markers = [];

    for (let i = 0; i < 21; i++) {
        const col = i == targetValue ? "#00ff00" : currentValues.includes(i) ? "#ff0000" : "#000000";
        circles.push(
            <rect x="4" y={i * 10} width="12" height="6" fill={col} stroke="#ffffff" strokeWidth={1} key={i} />
        );

        if (i % 5 === 0) {
            markers.push(
                <line
                    x1="20"
                    y1={i * 10 + 3}
                    x2="30"
                    y2={i * 10 + 3}
                    stroke="#ffffff"
                    strokeWidth={1}
                    key={`marker-${i}`}
                />
            );
            markers.push(
                <text
                    x="32"
                    y={i * 10 + 6}
                    fill="#ffffff"
                    fontSize="12"
                    fontFamily="Arial"
                    key={`text-${i}`}
                >
                    {i * 5}
                </text>
            );
        }
    }
  
    return (
        <div className="flex flex-col items-start text-white">
            <p>
                <Terms>{label}</Terms>
            </p>
            <svg width={50} height={220} viewBox="0 0 50 205" fill="none" xmlns="http://www.w3.org/2000/svg">
                {circles}
                {markers}
            </svg>
        </div>
  );
}
