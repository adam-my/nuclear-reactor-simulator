export default function Pile({ value, max }: { value: number, max: number }) {
    const percent = Math.min(value / max, 1);

    const bg = percent > 0.5 ? 'bg-green' : percent > 0.25 ? 'bg-yellow' : 'bg-red';
    const border = percent > 0.5 ? 'border-darkgreen' : percent > 0.25 ? 'border-darkyellow' : 'border-darkred';

    return (
        <div className="flex flex-col items-center">
            {Array.from({ length: max }, (_, i) => (
                <div
                    key={i}
                    className={`w-8 h-3 border border-dotted ${border} ${i < value ? 'bg-black' : bg} ${i > 0 ? 'border-t-0' : ''}`}
                ></div>
            ))}
        </div>
    );

}