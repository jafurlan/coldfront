// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import type { Chart, Bar as ChartBar } from '@/types';
import Panel from '@/ui/panel';
import { ChartContainer, ChartTooltip } from '@/ui/shadcn/chart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/shadcn/tabs';

const axis = { fill: 'var(--muted-foreground)', fontSize: 12 };

function format(value: number, currency: string): string {
    const digits = currency && !Number.isInteger(value) ? 2 : 0;

    return value.toLocaleString(undefined, {
        ...(currency && { style: 'currency', currency }),
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
}

/** Writes every number on one axis the same way, so 8K stands next to 16K. */
function axisFormat({ bars, currency }: Chart): (value: number) => string {
    const compact = Math.max(...bars.map((bar) => bar.value)) >= 10_000;
    const numbers = new Intl.NumberFormat(undefined, {
        ...(currency && { style: 'currency', currency }),
        ...(compact && { notation: 'compact' }),
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
    });

    return (value) => numbers.format(value);
}

export default function Statistics({ charts }: { charts: Chart[] }) {
    return (
        <Tabs defaultValue="charts">
            <Panel
                title="Statistics"
                className="mt-10 lg:mt-0"
                action={
                    <TabsList>
                        <TabsTrigger value="charts">Charts</TabsTrigger>
                        <TabsTrigger value="tables">Tables</TabsTrigger>
                    </TabsList>
                }
            >
                <TabsContent value="charts" className="grid gap-x-12 gap-y-10 *:min-w-0 lg:grid-cols-2">
                    {charts.map((chart) => (
                        <figure key={chart.title}>
                            <Caption chart={chart} />
                            {chart.horizontal ? <Rows chart={chart} /> : <Columns chart={chart} />}
                        </figure>
                    ))}
                </TabsContent>
                <TabsContent value="tables" className="grid gap-x-12 gap-y-10 *:min-w-0 lg:grid-cols-2">
                    {charts.map((chart) => (
                        <figure key={chart.title}>
                            <Caption chart={chart} />
                            <Numbers chart={chart} />
                        </figure>
                    ))}
                </TabsContent>
            </Panel>
        </Tabs>
    );
}

function Caption({ chart }: { chart: Chart }) {
    return (
        <figcaption className="mb-3">
            <h3 className="font-semibold">{chart.title}</h3>
            <p className="text-muted-foreground text-xs">{chart.caption}</p>
        </figcaption>
    );
}

/** Bars over time. The period that isn't over yet is paler. */
function Columns({ chart }: { chart: Chart }) {
    const ticks = new Map(chart.bars.map((bar) => [bar.label, bar.tick || bar.label]));
    const bars = chart.bars.map((bar) => ({
        ...bar,
        fill: bar.partial ? 'color-mix(in oklab, var(--primary) 45%, var(--background))' : 'var(--primary)',
    }));

    return (
        <ChartContainer
            config={{ value: { label: chart.title } }}
            className="aspect-auto h-48 w-full"
            role="img"
            aria-label={`${chart.title}. The Tables tab has the numbers.`}
        >
            <BarChart data={bars} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                    dataKey="label"
                    tickFormatter={(label: string) => ticks.get(label) ?? label}
                    tick={axis}
                    tickLine={false}
                    axisLine={false}
                />
                <YAxis
                    width={48}
                    allowDecimals={false}
                    tickCount={4}
                    tickFormatter={axisFormat(chart)}
                    tick={axis}
                    tickLine={false}
                    axisLine={false}
                />
                <Hover currency={chart.currency} />
                <Bar dataKey="value" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
        </ChartContainer>
    );
}

/** Named bars with their values at the ends. */
function Rows({ chart }: { chart: Chart }) {
    return (
        <ChartContainer
            config={{ value: { label: chart.title } }}
            className="aspect-auto w-full"
            style={{ height: chart.bars.length * 34 }}
            role="img"
            aria-label={`${chart.title}. The Tables tab has the numbers.`}
        >
            <BarChart data={chart.bars} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
                <XAxis type="number" hide domain={[0, 'dataMax']} />
                <YAxis
                    type="category"
                    dataKey="label"
                    width={120}
                    tick={{ ...axis, fill: 'var(--foreground)', textAnchor: 'start', dx: -112 }}
                    tickLine={false}
                    axisLine={false}
                />
                <Hover currency={chart.currency} />
                <Bar
                    dataKey="value"
                    fill="var(--primary)"
                    maxBarSize={16}
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                >
                    <LabelList
                        dataKey="value"
                        position="right"
                        formatter={(value) => format(Number(value), chart.currency)}
                        className="fill-foreground text-xs"
                    />
                </Bar>
            </BarChart>
        </ChartContainer>
    );
}

function Hover({ currency }: { currency: string }) {
    return (
        <ChartTooltip
            cursor={{ fill: 'var(--muted)', stroke: 'none' }}
            isAnimationActive={false}
            content={({ payload }) => {
                const bar = payload[0]?.payload as ChartBar | undefined;

                return bar ? (
                    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 shadow-sm">
                        <p className="font-semibold">{format(bar.value, currency)}</p>
                        <p className="text-muted-foreground text-xs">{name(bar)}</p>
                    </div>
                ) : null;
            }}
        />
    );
}

function name(bar: ChartBar): string {
    return bar.partial ? `${bar.label} so far` : bar.label;
}

function Numbers({ chart }: { chart: Chart }) {
    return (
        <Table>
            <TableHeader className="sr-only">
                <TableRow>
                    <TableHead>Group</TableHead>
                    <TableHead>{chart.title}</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {chart.bars.map((bar) => (
                    <TableRow key={bar.label}>
                        <TableCell className="py-1.5">{name(bar)}</TableCell>
                        <TableCell className="py-1.5 text-right tabular-nums">
                            {format(bar.value, chart.currency)}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
