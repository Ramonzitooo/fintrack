import React, { useEffect, useRef, useState } from 'react';
import {
  BR_DECIMAL_PATTERN,
  BR_SIGNED_DECIMAL_PATTERN,
  MAX_SAFE_MONEY,
  parseDecimalBR,
} from '../../utils/financeMath';

export interface DecimalInputProps {
  id?: string;
  value: number;
  onValueChange: (val: number) => void;
  onTextChange?: (raw: string) => void;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  decimals?: number;
  minDecimals?: number;
  emptyAsZero?: boolean;
  privacy?: boolean;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  title?: string;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  dataTestId?: string;
}

function formatPtBrDraft(
  val: number,
  decimals: number,
  minDecimals: number,
  emptyAsZero: boolean
): string {
  if (!Number.isFinite(val)) return emptyAsZero ? '' : '0';
  if (val === 0 && emptyAsZero) return '';
  return val.toLocaleString('pt-BR', {
    useGrouping: false,
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Input controlado em formato decimal brasileiro (`pt-BR`) sem restrições nativas
 * incompatíveis de `<input type="number">` ou `min`/`max`/`step` em `type="text"`.
 * Emite atualizações ao vivo enquanto o texto for numérico e dentro da faixa segura.
 */
export const DecimalInput: React.FC<DecimalInputProps> = ({
  id,
  value,
  onValueChange,
  onTextChange,
  allowNegative = false,
  min,
  max = MAX_SAFE_MONEY,
  decimals = 2,
  minDecimals = 0,
  emptyAsZero = false,
  privacy = false,
  className = '',
  placeholder,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid,
  title,
  disabled = false,
  required = false,
  autoFocus = false,
  dataTestId,
}) => {
  const effectiveMin = min !== undefined ? min : allowNegative ? -MAX_SAFE_MONEY : 0;
  const isFocusedRef = useRef(false);
  const lastEmittedValueRef = useRef<number>(value);
  const [draft, setDraft] = useState<string>(() =>
    formatPtBrDraft(value, decimals, minDecimals, emptyAsZero)
  );

  useEffect(() => {
    const externallyChanged = !Object.is(value, lastEmittedValueRef.current);
    if (!isFocusedRef.current || externallyChanged) {
      lastEmittedValueRef.current = value;
      setDraft(formatPtBrDraft(value, decimals, minDecimals, emptyAsZero));
    }
  }, [value, decimals, minDecimals, emptyAsZero]);

  const roundToDecimals = (num: number): number => {
    const factor = Math.pow(10, Math.max(0, Math.min(6, decimals)));
    return Math.round(num * factor) / factor;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    onTextChange?.(raw);

    const trimmed = raw.trim();
    if (!trimmed) {
      if (emptyAsZero) {
        lastEmittedValueRef.current = 0;
        onValueChange(0);
      }
      return;
    }

    const parsed = parseDecimalBR(trimmed);
    if (!Number.isFinite(parsed)) return;
    if (parsed < effectiveMin || parsed > max) return;

    const rounded = roundToDecimals(parsed);
    lastEmittedValueRef.current = rounded;
    onValueChange(rounded);
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const trimmed = draft.trim();
    if (!trimmed) {
      if (emptyAsZero) {
        lastEmittedValueRef.current = 0;
        onValueChange(0);
        setDraft('');
      } else {
        setDraft(formatPtBrDraft(value, decimals, minDecimals, emptyAsZero));
      }
      return;
    }

    const parsed = parseDecimalBR(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(formatPtBrDraft(value, decimals, minDecimals, emptyAsZero));
      return;
    }

    const clamped = roundToDecimals(Math.min(max, Math.max(effectiveMin, parsed)));
    if (clamped !== value) {
      lastEmittedValueRef.current = clamped;
      onValueChange(clamped);
    }
    setDraft(formatPtBrDraft(clamped, decimals, minDecimals, emptyAsZero));
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
  };

  const baseClassName = `${privacy ? 'privacy-val ' : ''}font-mono tabular-nums ${className}`.trim();

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      pattern={allowNegative ? BR_SIGNED_DECIMAL_PATTERN : BR_DECIMAL_PATTERN}
      value={draft}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      title={title}
      disabled={disabled}
      required={required}
      autoFocus={autoFocus}
      data-testid={dataTestId}
      className={baseClassName}
    />
  );
};
