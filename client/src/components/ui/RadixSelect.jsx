import * as SelectPrimitive from '@radix-ui/react-select';

export function RadixSelect({ value, onValueChange, options = [], placeholder = 'Select...', ariaLabel }) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className="sp-input flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon className="text-xs text-muted">v</SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content className="sp-glass-dense rounded-control p-1 z-50 max-h-64 overflow-y-auto">
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={String(opt.value)}
                className="px-3 py-2 text-sm rounded-chip cursor-pointer outline-none data-[highlighted]:bg-subtle data-[state=checked]:font-semibold"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
