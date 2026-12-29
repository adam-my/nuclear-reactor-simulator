export type SliceCell = {
    /** Unique position in the core, unlike the displayed name. */
    id: string;
    name: string;
    fill?: string;
    ink?: string;
    bold?: boolean;
    title?: string;
}

export default function ReactorSlice({ rows }: { rows: SliceCell[][] }) {
    return (
        <div className="flex flex-col items-center monospace">
            {rows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex">
                    {row.map((cell) => (
                        <div
                            key={cell.id}
                            data-tip={cell.title}
                            style={{ backgroundColor: cell.fill, color: cell.ink ?? '#888' }}
                            className={`w-8 h-8 border border-dotted ${cell.bold ? 'border-white font-bold' : 'border-[#888]'} flex justify-center items-center text-[10px]`}
                        >
                            {cell.name}
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

export function generateSlice(radius: number): { name: string; dx: number; dy: number }[][] {
    const rows = [];
    for (let i = -radius; i <= radius; i++) {
        const row = [];
        for (let j = -radius; j <= radius; j++) {
            if (i*i + j*j <= radius*radius) {
                const x = j + radius;
                const y = i + radius;
                const letter = String.fromCharCode(65 + x);
                row.push({ name: `${letter}${y < 9 ? '0' : ''}${y + 1}`, dx: j, dy: i });
            }
        }
        rows.push(row);
    }
    return rows;
}
