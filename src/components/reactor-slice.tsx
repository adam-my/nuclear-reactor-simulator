export type SliceCell = {
    name: string;
    highlight?: 'red' | 'green' | 'blue' | 'yellow';
}

export default function ReactorSlice({ rows }: { rows: SliceCell[][] }) {
    return (
        <div className="flex flex-col items-center monospace">
            {rows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex">
                    {row.map((cell, cellIndex) => (
                        <div
                            key={cellIndex}
                            className={`w-8 h-8 border border-${cell.highlight ? 'white' : '[#888]'} border-dotted ${cell.highlight ? `bg-${cell.highlight}` : ''} flex justify-center items-center ${cell.highlight ? 'text-white' : 'text-[#888]'} text-[10px] ${cell.highlight ? 'font-bold' :''}`}
                        >
                            {cell.name}
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

export function generateSlice(radius: number): SliceCell[][] {
    const rows: SliceCell[][] = [];
    for (let i = -radius; i <= radius; i++) {
        const row: SliceCell[] = [];
        for (let j = -radius; j <= radius; j++) {
            if (i*i + j*j <= radius*radius) {
                const x = j + radius;
                const y = i + radius;
                const letter = String.fromCharCode(65 + x);
                row.push({ name: `${letter}${y < 9 ? '0' : ''}${y + 1}` });
            }
        }
        rows.push(row);
    }
    return rows;
}