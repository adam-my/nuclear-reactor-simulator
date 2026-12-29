type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
};

export default function Checkbox({ checked, onChange, label }: CheckboxProps) {
  return (
    <label className="checkbox-container">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="checkbox mr-2 peer-focus-visible:outline-2">
        {checked && <span className="checkmark" />}
      </span>
      {label}
    </label>
  );
}
