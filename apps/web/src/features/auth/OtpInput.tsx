"use client";

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "../../shared/lib/cn";
import styles from "./OtpInput.module.css";

const LENGTH = 6;

export function OtpInput({
  value,
  onChange,
  invalid = false,
  disabled = false,
  autoFocus = true,
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  function setDigit(index: number, digit: string) {
    const clean = digit.replace(/\D/g, "").slice(-1);
    const next = value.split("");
    while (next.length <= index) next.push("");
    next[index] = clean;
    onChange(next.join("").slice(0, LENGTH));
    if (clean && index < LENGTH - 1) refs.current[index + 1]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === "Backspace" && !value[index] && index > 0) refs.current[index - 1]?.focus();
    if (event.key === "ArrowLeft") refs.current[Math.max(0, index - 1)]?.focus();
    if (event.key === "ArrowRight") refs.current[Math.min(LENGTH - 1, index + 1)]?.focus();
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
    if (!digits) return;
    event.preventDefault();
    onChange(digits);
    refs.current[Math.min(digits.length, LENGTH - 1)]?.focus();
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.digits}>
        {Array.from({ length: LENGTH }).map((_, index) => (
          <input
            key={index}
            ref={(node) => { refs.current[index] = node; }}
            className={cn(styles.digit, value[index] && styles.filled, invalid && styles.error)}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            maxLength={1}
            value={value[index] ?? ""}
            disabled={disabled}
            aria-label={`الرقم ${index + 1} من رمز التحقق`}
            aria-invalid={invalid || undefined}
            onChange={(event) => setDigit(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onPaste={handlePaste}
            onFocus={(event) => event.target.select()}
          />
        ))}
      </div>
    </div>
  );
}
