// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatAmount } from '@/lib/amounts';
import { formatDate } from '@/lib/dates';
import type { Usage, UsageRecord } from '@/types';

const axis = { fill: 'var(--muted-foreground)', fontSize: 12 };

/** Puts ticks on round numbers of the unit the axis shows, such as 5 TB. */
function ticks(highest: number, unit: Usage['unit']): number[] {
    const base = unit === 'bytes' ? 1024 ** Math.floor(Math.log2(Math.max(highest, 1)) / 10) : 1;
    const rough = highest / base / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = ([1, 2, 2.5, 5].find((size) => size * power >= rough) ?? 10) * power * base;

    return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step);
}

function shortDate(date: string): string {
    return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export default function UsageChart({ usage }: { usage: Usage }) {
    const { label, unit, records } = usage;
    const last = records[records.length - 1];
    const scale = ticks(Math.max(...records.map((record) => Math.max(record.used, record.allowance))), unit);

    return (
        <>
            <ul className="text-muted-foreground mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                <li className="flex items-center gap-2">
                    <span aria-hidden className="bg-primary h-0.5 w-4" />
                    {label}
                </li>
                <li className="flex items-center gap-2">
                    <span aria-hidden className="border-muted-foreground w-4 border-t-2 border-dashed" />
                    Allowance, {formatAmount(last.allowance, unit)}
                </li>
            </ul>
            <div className="h-56" role="img" aria-label={`${label} over time. The table below has the values.`}>
                <ResponsiveContainer>
                    <ComposedChart data={records} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" />
                        <XAxis
                            dataKey="recorded_on"
                            tickFormatter={shortDate}
                            tick={axis}
                            tickLine={false}
                            axisLine={false}
                            minTickGap={48}
                        />
                        <YAxis
                            width={64}
                            ticks={scale}
                            domain={[0, scale[scale.length - 1]]}
                            tickFormatter={(value: number) => formatAmount(value, unit)}
                            tick={axis}
                            tickLine={false}
                            axisLine={false}
                        />
                        <Tooltip
                            cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }}
                            isAnimationActive={false}
                            content={({ payload }) => {
                                const record = payload[0]?.payload as UsageRecord | undefined;

                                return record ? <Reading record={record} unit={unit} /> : null;
                            }}
                        />
                        <Area
                            dataKey="used"
                            stroke="var(--primary)"
                            strokeWidth={2}
                            fill="var(--primary)"
                            fillOpacity={0.1}
                            activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
                            isAnimationActive={false}
                        />
                        <Line
                            dataKey="allowance"
                            type="stepAfter"
                            stroke="var(--muted-foreground)"
                            strokeWidth={1.5}
                            strokeDasharray="6 4"
                            dot={false}
                            activeDot={false}
                            isAnimationActive={false}
                        />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <details className="mt-3">
                <summary className="text-primary cursor-pointer">Show as a table</summary>
                <div className="mt-2 max-h-56 overflow-y-auto">
                    <table className="w-full text-left tabular-nums">
                        <thead className="text-muted-foreground">
                            <tr>
                                <th className="py-1 font-medium">Day</th>
                                <th className="py-1 text-right font-medium">Used</th>
                                <th className="py-1 pr-2 text-right font-medium">Allowance</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {records.toReversed().map((record) => (
                                <tr key={record.recorded_on}>
                                    <td className="py-1">{formatDate(record.recorded_on)}</td>
                                    <td className="py-1 text-right">{formatAmount(record.used, unit)}</td>
                                    <td className="py-1 pr-2 text-right">{formatAmount(record.allowance, unit)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </>
    );
}

function Reading({ record, unit }: { record: UsageRecord; unit: Usage['unit'] }) {
    return (
        <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 shadow-sm">
            <p className="font-semibold">{formatAmount(record.used, unit)}</p>
            <p className="text-muted-foreground text-xs">
                of {formatAmount(record.allowance, unit)} on {formatDate(record.recorded_on)}
            </p>
        </div>
    );
}
