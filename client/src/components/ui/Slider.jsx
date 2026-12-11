import * as RadixSlider from '@radix-ui/react-slider';

export function Slider({ value = [3], min = 1, max = 5, step = 1, onValueChange, label }) {
  return (
    <div className="stack-2">
      {label && <span className="text-sm font-medium text-ink">{label}</span>}
      <RadixSlider.Root
        className="relative flex items-center select-none touch-none w-full h-6"
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={onValueChange}
      >
        <RadixSlider.Track className="bg-subtle relative grow rounded-full h-2 border border-border">
          <RadixSlider.Range className="absolute bg-accent rounded-full h-full" />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          aria-label={label || 'Slider'}
          className="block w-5 h-5 bg-surface border-2 border-accent rounded-full cursor-pointer"
        />
      </RadixSlider.Root>
    </div>
  );
}
