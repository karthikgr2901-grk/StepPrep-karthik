import * as RadixDropdown from '@radix-ui/react-dropdown-menu';

export const DropdownRoot = RadixDropdown.Root;
export const DropdownTrigger = RadixDropdown.Trigger;

export function DropdownContent({ className = '', children, align = 'end', ...rest }) {
  return (
    <RadixDropdown.Portal>
      <RadixDropdown.Content
        align={align}
        sideOffset={8}
        className={`sp-glass-dense min-w-[200px] p-1.5 rounded-card z-50 flex flex-col gap-0.5 ${className}`}
        {...rest}
      >
        {children}
      </RadixDropdown.Content>
    </RadixDropdown.Portal>
  );
}

export function DropdownItem({ className = '', children, ...rest }) {
  return (
    <RadixDropdown.Item
      className={`px-3 py-2 text-sm text-ink-strong rounded-chip cursor-pointer outline-none select-none data-[highlighted]:bg-subtle data-[disabled]:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </RadixDropdown.Item>
  );
}

export function DropdownSeparator() {
  return <RadixDropdown.Separator className="my-1 h-px bg-border" />;
}
