import { forwardRef, useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import clsx from 'clsx'

type FieldShellProps = {
  label?: string
  hint?: string
  error?: string
  className?: string
  children: React.ReactNode
  htmlFor?: string
}

/** 表单字段外壳：label + 控件 + hint/error。统一字阶与间距。 */
export function Field({ label, hint, error, className, children, htmlFor }: FieldShellProps) {
  return (
    <div className={clsx('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="input-label">
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs font-medium text-[var(--app-danger-text)]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[var(--app-muted)]">{hint}</p>
      ) : null}
    </div>
  )
}

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  hint?: string
  error?: string
  /** 外层容器类名（控件本身仍占满宽度） */
  wrapperClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, className, wrapperClassName, id, ...rest },
  ref,
) {
  const generated = useId()
  const inputId = id ?? generated

  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} className={wrapperClassName}>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={clsx('glass-input', error && '!border-[#ff3b30]', className)}
        {...rest}
      />
    </Field>
  )
})

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string
  hint?: string
  error?: string
  wrapperClassName?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className, wrapperClassName, id, ...rest },
  ref,
) {
  const generated = useId()
  const fieldId = id ?? generated

  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        className={clsx('glass-input min-h-[96px] resize-y', error && '!border-[#ff3b30]', className)}
        {...rest}
      />
    </Field>
  )
})

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string
  hint?: string
  error?: string
  wrapperClassName?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, className, wrapperClassName, id, children, ...rest },
  ref,
) {
  const generated = useId()
  const fieldId = id ?? generated

  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId} className={wrapperClassName}>
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        className={clsx('glass-input cursor-pointer', error && '!border-[#ff3b30]', className)}
        {...rest}
      >
        {children}
      </select>
    </Field>
  )
})
