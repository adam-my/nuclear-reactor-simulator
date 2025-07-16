import React from "react";

type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
};

const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  label,
  disabled = false
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!disabled) {
      onChange(e.target.checked);
    }
  };

  const checkboxId = React.useId();

  return (
    <div className="checkbox-container">
      <input
        id={checkboxId}
        type="checkbox"
        checked={checked}
        onChange={handleChange}
        disabled={disabled}
        aria-checked={checked}
        aria-label={label}
        className="sr-only"
      />
      <label
        htmlFor={checkboxId}
        className={`checkbox mr-2 ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
      >
        {checked && <span className="checkmark"></span>}
      </label>
      <label htmlFor={checkboxId} className="checkbox-label">
        {label}
      </label>
    </div>
  );
};

export default Checkbox;