import { Slider } from "@/components/ui/slider";

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  hint?: React.ReactNode;
}

export function SliderField({
  label, value, min, max, step, format, onChange, hint,
}: SliderFieldProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{format(value)}</span>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
      />
      {hint && <div className="-mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** Slider over a fraction, shown and stepped in percentage points. */
export function PercentField({
  value, onChange, digits = 0, ...props
}: Omit<SliderFieldProps, "format"> & { digits?: number }) {
  return (
    <SliderField
      {...props}
      // Cut float noise such as 7.000000000000001.
      value={Number((value * 100).toFixed(4))}
      format={(points) => `${points.toFixed(digits)}%`}
      onChange={(points) => onChange(Number((points / 100).toFixed(6)))}
    />
  );
}
