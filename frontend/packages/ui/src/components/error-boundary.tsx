// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Alert, AlertDescription, AlertTitle } from './alert.js';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Named in the fallback and in the console, so a broken injection points at its owner. */
  label: string;
  onError?: (error: Error, info: ErrorInfo) => void;
  fallback?: (error: Error) => ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Contains a render-time failure to one injection point.
 *
 * Every place a plugin contributes UI -- a route, a tab, a slot, a table cell -- is wrapped in
 * one of these, so a plugin that throws degrades that one region instead of blanking the app.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[coldfront] ${this.props.label} failed to render`, error, info);
    this.props.onError?.(error, info);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (error === null) {
      return this.props.children;
    }
    if (this.props.fallback !== undefined) {
      return this.props.fallback(error);
    }
    return (
      <Alert variant="destructive">
        <AlertTitle>{this.props.label} could not be displayed</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }
}
