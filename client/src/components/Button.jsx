import { forwardRef } from 'react';
import './Button.css';

export const Button = forwardRef(function Button(
  {
    variant = 'default',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    className = '',
    children,
    ...rest
  },
  ref
) {
  const classes = [
    'sp-btn',
    variant !== 'default' ? `sp-btn--${variant}` : '',
    size !== 'md' ? `sp-btn--${size}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} {...rest}>
      {loading ? 'Working...' : children}
    </button>
  );
});
