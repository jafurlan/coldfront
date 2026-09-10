// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * `@coldfront/ui` -- the component library shared by the host SPA and every plugin bundle.
 *
 * This is a real package built into the host's module graph and exposed through the import map,
 * rather than shadcn's usual copy-paste-into-your-app arrangement. Plugins import from it and get
 * the host's component instances and the host's CSS, so a plugin's buttons are the host's buttons.
 */

export { cn } from './lib/cn.js';
export {
  Alert,
  AlertDescription,
  AlertTitle,
  alertVariants,
  type AlertProps,
} from './components/alert.js';
export { Badge, badgeVariants, type BadgeProps } from './components/badge.js';
export { ChevronIcon, LeavesAppIcon, MenuIcon, PlusIcon, SearchIcon } from './components/icons.js';
export { Button, buttonVariants, type ButtonProps } from './components/button.js';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './components/card.js';
export { ErrorBoundary, type ErrorBoundaryProps } from './components/error-boundary.js';
export { FormField, Label, type FormFieldProps } from './components/field.js';
export { Checkbox, Input, Select, Textarea, controlClassName } from './components/input.js';
export { Separator, type SeparatorProps } from './components/separator.js';
export { Skeleton } from './components/skeleton.js';
