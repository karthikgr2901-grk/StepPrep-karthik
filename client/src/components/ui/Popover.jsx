import * as RadixPopover from '@radix-ui/react-popover';

export const PopoverRoot = RadixPopover.Root;
export const PopoverTrigger = RadixPopover.Trigger;

export function PopoverContent({ className = '', children, align = 'end', ...rest }) {
  return (
    <RadixPopover.Portal>
      <RadixPopover.Content
        align={align}
        sideOffset={8}
        className={`sp-glass-dense w-80 max-w-[92vw] p-4 rounded-card z-50 ${className}`}
        {...rest}
      >
        {children}
      </RadixPopover.Content>
    </RadixPopover.Portal>
  );
}
