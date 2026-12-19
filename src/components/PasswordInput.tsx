'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  containerClassName?: string;
  toggleLabel?: string;
}

export function PasswordInput({
  label,
  id,
  className = 'w-full px-3 py-2 rounded border ctgm-surface text-sm',
  containerClassName = '',
  toggleLabel,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={containerClassName}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium mb-1">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          {...rest}
          id={id}
          type={visible ? 'text' : 'password'}
          className={`${className} pr-11`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          onMouseDown={(e) => e.preventDefault()}
          aria-label={
            toggleLabel
              ? `${visible ? 'Hide' : 'Show'} ${toggleLabel}`
              : visible
              ? 'Hide password'
              : 'Show password'
          }
          aria-pressed={visible}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute right-0 top-0 bottom-0 w-10 flex items-center justify-center rounded-r ctgm-muted hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B6F3E] cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
