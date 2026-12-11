import * as RadixTabs from '@radix-ui/react-tabs';
import { Segmented } from '../Segmented';

export const TabsRoot = RadixTabs.Root;

export function TabsList({ className = '', children, ...rest }) {
  return (
    <RadixTabs.List asChild {...rest}>
      <Segmented className={className}>{children}</Segmented>
    </RadixTabs.List>
  );
}

export function TabsTrigger({ className = '', children, ...rest }) {
  return (
    <RadixTabs.Trigger className={`sp-tab ${className}`} {...rest}>
      {children}
    </RadixTabs.Trigger>
  );
}

export const TabsContent = RadixTabs.Content;
