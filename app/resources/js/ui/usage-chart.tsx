// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
import { formatAmount } from '@/lib/amounts';
import { formatDate } from '@/lib/dates';
import type { Usage, UsageRecord } from '@/types';
import { Button } from '@/ui/shadcn/button';
import { ChartContainer, ChartTooltip } from '@/ui/shadcn/chart';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/ui/shadcn/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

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
            <ChartContainer
                config={{ used: { label, color: 'var(--primary)' } }}
                className="aspect-auto h-56 w-full"
                role="img"
                aria-label={`${label} over time. The readings are also in a table.`}
            >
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
                    <ChartTooltip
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
            </ChartContainer>
            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="mt-3">
                        Show readings
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[80svh] grid-rows-[auto_minmax(0,1fr)]">
                    <DialogHeader>
                        <DialogTitle>{label}</DialogTitle>
                        <DialogDescription>One reading a day, newest first.</DialogDescription>
                    </DialogHeader>
                    <div className="overflow-y-auto">
                        <Table className="tabular-nums">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Day</TableHead>
                                    <TableHead className="text-right">Used</TableHead>
                                    <TableHead className="text-right">Allowance</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {records.toReversed().map((record) => (
                                    <TableRow key={record.recorded_on}>
                                        <TableCell>{formatDate(record.recorded_on)}</TableCell>
                                        <TableCell className="text-right">{formatAmount(record.used, unit)}</TableCell>
                                        <TableCell className="text-right">
                                            {formatAmount(record.allowance, unit)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </DialogContent>
            </Dialog>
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
