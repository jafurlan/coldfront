// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Head, usePage } from '@inertiajs/react';
import { Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import WeatherMap from '@/ui/weather-map';

/** For pages that people see before they log in. */
export default function GuestLayout({ title, children }: { title: string; children: ReactNode }) {
    const { name } = usePage<SharedProps>().props;

    return (
        <div className="grid min-h-svh lg:grid-cols-[minmax(26rem,2fr)_3fr]">
            <Head title={title} />
            <main className="flex flex-col px-6 py-8 sm:px-12">
                <p className="flex items-center gap-2 text-base font-semibold">
                    <Snowflake className="text-brand size-5" aria-hidden />
                    {name}
                </p>
                <div className="my-auto grid w-full max-w-sm gap-6 py-10">{children}</div>
            </main>
            <div className="bg-sidebar relative hidden border-l lg:block">
                <div className="absolute inset-0">
                    <WeatherMap />
                </div>
            </div>
        </div>
    );
}
