// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps, ReactNode } from 'react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { sentence } from '@/lib/utils';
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
                            <Plot chart={chart} />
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

function Plot({ chart }: { chart: Chart }) {
    switch (chart.kind) {
        case 'rows':
            return <Rows chart={chart} />;
        case 'ring':
            return <Ring chart={chart} />;
        case 'statuses':
            return <Statuses chart={chart} />;
        default:
            return <OverTime chart={chart} />;
    }
}

const pale = 'color-mix(in oklab, var(--primary) 45%, var(--background))';

/** Columns, an area or steps. The period that isn't over yet is paler, or dashed on a line. */
function OverTime({ chart }: { chart: Chart }) {
    const { bars } = chart;
    // A line needs two points.
    const kind = bars.length > 1 ? chart.kind : 'columns';
    const ticks = new Map(bars.map((bar) => [bar.label, bar.tick || bar.label]));
    const open = bars.findIndex((bar) => bar.partial);
    const points = bars.map((bar, index) => ({
        ...bar,
        fill: bar.partial ? pale : 'var(--primary)',
        done: open < 0 || index < open ? bar.value : null,
        // Both lines share the last finished point, so they meet there.
        rest: open >= 0 && index >= open - 1 ? bar.value : null,
    }));
    const line = {
        type: kind === 'steps' ? ('stepAfter' as const) : ('linear' as const),
        stroke: 'var(--primary)',
        strokeWidth: 2,
        fill: 'var(--primary)',
        fillOpacity: 0.1,
        dot: {
            r: 4,
            fill: 'var(--primary)',
            fillOpacity: 1,
            stroke: 'var(--background)',
            strokeWidth: 2,
            strokeDasharray: '0',
        },
        activeDot: { r: 5, stroke: 'var(--background)', strokeWidth: 2 },
        isAnimationActive: false,
    };

    return (
        <ChartContainer
            config={{ value: { label: chart.title } }}
            className="aspect-auto h-48 w-full"
            role="img"
            aria-label={`${chart.title}. The Tables tab has the numbers.`}
        >
            <ComposedChart data={points} margin={{ top: 8, right: kind === 'columns' ? 0 : 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                    dataKey="label"
                    tickFormatter={(label: string) => ticks.get(label) ?? label}
                    tick={axis}
                    tickLine={false}
                    axisLine={false}
                    scale={kind === 'columns' ? 'band' : 'point'}
                    padding={kind === 'columns' ? undefined : { left: 12, right: 12 }}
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
                <Hover
                    chart={chart}
                    cursor={
                        kind === 'columns'
                            ? { fill: 'var(--muted)', stroke: 'none' }
                            : { stroke: 'var(--muted-foreground)', strokeWidth: 1 }
                    }
                />
                {kind === 'columns' ? (
                    <Bar dataKey="value" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                ) : (
                    [
                        <Area key="rest" dataKey="rest" {...line} strokeDasharray="4 4" />,
                        <Area key="done" dataKey="done" {...line} />,
                    ]
                )}
            </ComposedChart>
        </ChartContainer>
    );
}

/** Shares of a whole, with the whole in the middle. */
function Ring({ chart }: { chart: Chart }) {
    const shares = chart.bars.map((bar, index) => ({ ...bar, fill: `var(--chart-${index + 1})` }));
    const total = chart.bars.reduce((sum, bar) => sum + bar.value, 0);

    return (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <div className="relative size-44 shrink-0">
                <ChartContainer
                    config={{ value: { label: chart.title } }}
                    className="size-full"
                    role="img"
                    aria-label={`${chart.title}. The numbers are in the list next to it.`}
                >
                    <PieChart>
                        <Hover chart={chart} />
                        <Pie
                            data={shares}
                            dataKey="value"
                            nameKey="label"
                            innerRadius="66%"
                            outerRadius="100%"
                            startAngle={90}
                            endAngle={-270}
                            stroke={shares.filter((share) => share.value > 0).length > 1 ? 'var(--background)' : 'none'}
                            strokeWidth={2}
                            isAnimationActive={false}
                        />
                    </PieChart>
                </ChartContainer>
                <p className="pointer-events-none absolute inset-0 grid place-content-center text-center">
                    <span className="text-2xl font-semibold">{format(total, chart.currency)}</span>
                    <span className="text-muted-foreground text-xs">in total</span>
                </p>
            </div>
            <Key>
                {shares
                    .filter((share) => share.value > 0)
                    .map((share) => (
                        <KeyRow key={share.label} color={share.fill} label={share.label}>
                            {format(share.value, chart.currency)}
                        </KeyRow>
                    ))}
            </Key>
        </div>
    );
}

const statusColors: Record<string, string> = {
    requested: 'var(--info)',
    approved: 'var(--primary)',
    active: 'var(--success)',
    denied: 'var(--destructive)',
    revoked: 'var(--muted-foreground)',
    expired: 'color-mix(in oklab, var(--muted-foreground) 50%, var(--background))',
};

/** One bar that splits by status, above a list of the numbers. */
function Statuses({ chart }: { chart: Chart }) {
    return (
        <>
            <div aria-hidden className="mb-4 flex h-7 gap-0.5">
                {chart.bars.map((bar) => (
                    <span
                        key={bar.label}
                        title={`${sentence(bar.label)}: ${format(bar.value, chart.currency)}`}
                        className="min-w-1 rounded-sm"
                        style={{ flex: `${bar.value} 0 0`, background: statusColors[bar.label] }}
                    />
                ))}
            </div>
            <Key>
                {chart.bars.map((bar) => (
                    <KeyRow key={bar.label} color={statusColors[bar.label]} label={sentence(bar.label)}>
                        {format(bar.value, chart.currency)}
                    </KeyRow>
                ))}
            </Key>
        </>
    );
}

function Key({ children }: { children: ReactNode }) {
    return <ul className="grid min-w-40 flex-1 gap-1.5">{children}</ul>;
}

function KeyRow({ color, label, children }: { color: string; label: string; children: ReactNode }) {
    return (
        <li className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
            {label}
            <span className="ml-auto tabular-nums">{children}</span>
        </li>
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
                <Hover chart={chart} cursor={{ fill: 'var(--muted)', stroke: 'none' }} />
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

function Hover({ chart, cursor }: { chart: Chart; cursor?: ComponentProps<typeof ChartTooltip>['cursor'] }) {
    return (
        <ChartTooltip
            cursor={cursor}
            isAnimationActive={false}
            content={({ payload }) => {
                const bar = payload[0]?.payload as ChartBar | undefined;

                return bar ? (
                    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 shadow-sm">
                        <p className="font-semibold">{format(bar.value, chart.currency)}</p>
                        <p className="text-muted-foreground text-xs">{name(chart, bar)}</p>
                    </div>
                ) : null;
            }}
        />
    );
}

function name(chart: Chart, bar: ChartBar): string {
    const label = chart.kind === 'statuses' ? sentence(bar.label) : bar.label;

    return bar.partial ? `${label} so far` : label;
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
                        <TableCell className="py-1.5">{name(chart, bar)}</TableCell>
                        <TableCell className="py-1.5 text-right tabular-nums">
                            {format(bar.value, chart.currency)}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
