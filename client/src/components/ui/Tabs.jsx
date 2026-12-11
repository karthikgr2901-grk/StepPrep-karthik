import * as RadixTabs from '@radix-ui/react-tabs';

export const TabsRoot = RadixTabs.Root;

export function TabsList({ className = '', children, ...rest }) {
  return (
    <RadixTabs.List
      className={`sp-glass inline-flex flex-wrap items-center gap-1 p-1 rounded-control ${className}`}
      {...rest}
    >
      {children}
    </RadixTabs.List>
  );
}

export function TabsTrigger({ className = '', children, ...rest }) {
  return (
    <RadixTabs.Trigger
      className={`px-3 py-1.5 text-sm font-medium rounded-chip transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-ink text-ink hover:bg-subtle ${className}`}
      {...rest}
    >
      {children}
    </RadixTabs.Trigger>
  );
}

export const TabsContent = RadixTabs.Content;
