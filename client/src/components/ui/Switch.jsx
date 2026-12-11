import * as RadixSwitch from '@radix-ui/react-switch';

export function Switch({ checked, onCheckedChange, id, label, ...rest }) {
  return (
    <div className="row">
      <RadixSwitch.Root
        id={id}
        checked={Boolean(checked)}
        onCheckedChange={onCheckedChange}
        className="w-10 h-6 rounded-full border border-border bg-subtle data-[state=checked]:bg-accent relative transition-colors cursor-pointer shrink-0"
        {...rest}
      >
        <RadixSwitch.Thumb className="block w-4 h-4 rounded-full bg-surface border border-border transition-transform translate-x-1 data-[state=checked]:translate-x-5" />
      </RadixSwitch.Root>
      {label && (
        <label htmlFor={id} className="text-sm text-ink cursor-pointer">
          {label}
        </label>
      )}
    </div>
  );
}
