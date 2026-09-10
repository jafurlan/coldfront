// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The `@coldfront/ui` public surface.
 *
 * Plugin bundles import from this specifier and it resolves, via the page's import map, to the
 * host's already-loaded copy. Anything exported here is API that plugins may depend on, so treat
 * removals as breaking changes.
 *
 * Styling has a matching contract that this file cannot carry, because CSS is not a module:
 * a plugin compiling its own Tailwind imports `static/src/inertia/theme.css` for the design
 * tokens. See docs/plugins/react-frontend.md.
 */

/* ColdFront components. */
export { AppShell } from './AppShell';
export { Card, Badge } from './Card';
export { Cell } from '../components/Cell';
/* A ColdFront status colour name -- `success`, `danger`, ... -- resolved to the theme token that
   paints it. Exported because any plugin rendering a workflow state needs the same mapping, and
   a copy of it in each plugin is exactly the drift this barrel exists to prevent. */
export { statusColor } from '../components/Cell';
export { DataTable } from '../components/DataTable';
export { FormRenderer } from '../components/FormRenderer';
export { ApiSelect } from '../components/ApiSelect';
export { Slot } from '../components/Slot';

/* Utilities. */
export { cn } from '../lib/utils';

/*
 * shadcn/ui primitives. Re-exported so a plugin gets the host's copy -- and, just as importantly,
 * the host's already-compiled CSS for them. A plugin that builds a card out of these needs no
 * stylesheet of its own; it only needs one if it writes raw utility classes.
 */
export { Alert, AlertDescription, AlertTitle } from './shadcn/alert';
export { Badge as UiBadge, badgeVariants } from './shadcn/badge';
export {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './shadcn/breadcrumb';
export { Button, buttonVariants } from './shadcn/button';
export {
  Card as UiCard,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './shadcn/card';
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './shadcn/command';
export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './shadcn/dialog';
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './shadcn/dropdown-menu';
export { Checkbox } from './shadcn/checkbox';
export { Input } from './shadcn/input';
export { Label } from './shadcn/label';
export { Popover, PopoverContent, PopoverTrigger } from './shadcn/popover';
export {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './shadcn/select';
export { Separator } from './shadcn/separator';
export { Skeleton } from './shadcn/skeleton';
export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './shadcn/table';
export { Tabs, TabsContent, TabsList, TabsTrigger } from './shadcn/tabs';
export { Textarea } from './shadcn/textarea';
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './shadcn/tooltip';

/* Prop contract emitted by coldfront.inertia; keep in sync with the Python serializers. */
export type {
  SharedProps,
  NavGroup,
  NavItem,
  AuthProps,
  PluginBundle,
  PluginStylesheet,
  PageWithFlash,
  FlashMessage,
  PluginPageMap,
  ActionProps,
  BreadcrumbProps,
  CellProps,
  ColumnProps,
  FieldProps,
  FieldsetProps,
  FormProps,
  ModelProps,
  ObjectProps,
  PaginationProps,
  RowProps,
  TableProps,
  TabProps,
  SlotComponent,
  SlotMap,
} from '../types';
