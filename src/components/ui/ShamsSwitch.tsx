import React from 'react';

export interface ShamsSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  label?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  id?: string;
  className?: string;
  labelClassName?: string;
}

export const ShamsSwitch: React.FC<ShamsSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  label,
  size = 'md',
  disabled = false,
  id,
  className = '',
  labelClassName = '',
}) => {
  const handleToggle = () => {
    if (disabled) return;
    onChange(!checked);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      handleToggle();
    }
  };

  const trackSize = size === 'sm' ? 'h-6 w-11' : 'h-7 w-13';
  const knobSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const knobTranslate =
    size === 'sm'
      ? checked
        ? 'translate-x-[23px] rtl:-translate-x-[23px] ltr:translate-x-[23px]'
        : 'translate-x-[3px] rtl:-translate-x-[3px] ltr:translate-x-[3px]'
      : checked
      ? 'translate-x-[27px] rtl:-translate-x-[27px] ltr:translate-x-[27px]'
      : 'translate-x-[3px] rtl:-translate-x-[3px] ltr:translate-x-[3px]';

  const switchButton = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleToggle}
      onKeyDown={handleKeyDown}
      className={`relative inline-flex ${trackSize} shrink-0 items-center justify-start rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] focus-visible:ring-offset-1 ${
        checked
          ? 'bg-emerald-600 border-emerald-700'
          : 'bg-slate-300 dark:bg-slate-700 border-slate-400 dark:border-slate-600'
      } ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${!label ? className : ''}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block ${knobSize} transform rounded-full bg-white shadow transition-transform duration-200 ease-out ${knobTranslate}`}
      />
    </button>
  );

  if (!label) {
    return switchButton;
  }

  return (
    <div
      className={`inline-flex items-center gap-2 shrink-0 ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      {switchButton}
      <span
        onClick={handleToggle}
        className={`text-xs font-black select-none ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        } ${
          checked
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-[#475569] dark:text-[#94A3B8]'
        } ${labelClassName}`}
      >
        {label}
      </span>
    </div>
  );
};
