import { forwardRef, useId } from 'react';
import './FormField.css';

export const Input = forwardRef(function Input(
  { label, error, hint, id, className = '', ...rest },
  ref
) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <div className="sp-field">
      {label && (
        <label htmlFor={fieldId} className="sp-field__label">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? 'true' : 'false'}
        className={`sp-input ${error ? 'sp-input--error' : ''} ${className}`}
        {...rest}
      />
      {hint && !error && <span className="sp-field__hint">{hint}</span>}
      {error && (
        <span className="sp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
});

export const Select = forwardRef(function Select(
  { label, error, hint, id, children, options, className = '', ...rest },
  ref
) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <div className="sp-field">
      {label && (
        <label htmlFor={fieldId} className="sp-field__label">
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? 'true' : 'false'}
        className={`sp-select ${error ? 'sp-select--error' : ''} ${className}`}
        {...rest}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {hint && !error && <span className="sp-field__hint">{hint}</span>}
      {error && (
        <span className="sp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, error, hint, id, className = '', ...rest },
  ref
) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <div className="sp-field">
      {label && (
        <label htmlFor={fieldId} className="sp-field__label">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={fieldId}
        aria-invalid={error ? 'true' : 'false'}
        className={`sp-textarea ${error ? 'sp-textarea--error' : ''} ${className}`}
        {...rest}
      />
      {hint && !error && <span className="sp-field__hint">{hint}</span>}
      {error && (
        <span className="sp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
});
