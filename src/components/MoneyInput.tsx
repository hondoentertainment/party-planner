import { useState } from "react";
import { parseMoneyToCents } from "../lib/format";

interface MoneyInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> {
  cents: number | undefined;
  onCentsChange: (cents: number) => void;
}

/**
 * Dollar amount field. Keeps exactly what was typed until the field is left:
 * reformatting on every keystroke turned "12" into "1.002".
 */
export function MoneyInput({ cents, onCentsChange, ...props }: MoneyInputProps) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      {...props}
      inputMode="decimal"
      value={text ?? (cents ? (cents / 100).toFixed(2) : "")}
      onChange={(e) => {
        setText(e.target.value);
        onCentsChange(parseMoneyToCents(e.target.value));
      }}
      onBlur={() => setText(null)}
    />
  );
}
