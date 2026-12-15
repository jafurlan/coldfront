// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Component, type ReactNode } from 'react';
import { findComponent } from '@/plugins';
import type { SlotComponent } from '@/types';

class Boundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.error(`The plugin component ${this.props.name} failed to render.`, error);
    }

    render() {
        return this.state.failed ? <Unavailable /> : this.props.children;
    }
}

function Unavailable() {
    return (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-3">
            Part of this page comes from a plugin that isn't working right now.
        </p>
    );
}

export default function PluginSlot({ components = [] }: { components?: SlotComponent[] }) {
    return components.map(({ component: name, props }, index) => {
        const Found = findComponent(name);

        return (
            <Boundary key={`${name}-${index}`} name={name}>
                {Found ? <Found {...props} /> : <Unavailable />}
            </Boundary>
        );
    });
}
