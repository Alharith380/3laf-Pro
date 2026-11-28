"use client";

import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";
import styles from "./Form.module.css";

/** Field that wires label, id and aria-describedby automatically. */
export function LabelledField({
  label,
  error,
  hint,
  required,
  optional,
  children,
}: {
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  optional?: boolean;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}{required && <span className={styles.required} aria-hidden="true">*</span>}
        {optional && <span className={styles.optional}> (اختياري)</span>}
      </label>
      {children(id, error || hint ? hintId : undefined)}
      {error
        ? <span id={hintId} className={styles.error} role="alert"><Icon name="alert" size={13} />{error}</span>
        : hint ? <span id={hintId} className={styles.hint}>{hint}</span> : null}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function TextInput({ invalid, className, ...props }, ref) {
    return <input ref={ref} aria-invalid={invalid || undefined} className={cn(styles.control, className)} {...props} />;
  },
);

export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; showStrength?: boolean }>(
  function PasswordInput({ invalid, showStrength, className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    const value = typeof props.value === "string" ? props.value : "";
    const score = Math.min(3, [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length - 1);
    return (
      <>
        <span className={styles.affix}>
          <input
            ref={ref}
            type={visible ? "text" : "password"}
            aria-invalid={invalid || undefined}
            className={cn(styles.control, className)}
            {...props}
          />
          <button
            type="button"
            className={styles.affixButton}
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            tabIndex={-1}
          >
            <Icon name={visible ? "eyeOff" : "eye"} size={18} />
          </button>
        </span>
        {showStrength && value.length > 0 && (
          <span className={styles.strength} aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <i key={index} className={index <= score ? (score >= 2 ? styles.good : styles.on) : ""} />
            ))}
          </span>
        )}
      </>
    );
  },
);

export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function SelectInput({ invalid, className, children, ...props }, ref) {
    return (
      <select ref={ref} aria-invalid={invalid || undefined} className={cn(styles.control, className)} {...props}>
        {children}
      </select>
    );
  },
);

export const TextareaInput = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function TextareaInput({ invalid, className, ...props }, ref) {
    return <textarea ref={ref} aria-invalid={invalid || undefined} className={cn(styles.control, className)} {...props} />;
  },
);

export function CheckboxRow({ children, ...props }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={styles.checkboxRow}>
      <input type="checkbox" {...props} />
      <span>{children}</span>
    </label>
  );
}
