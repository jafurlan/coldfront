// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { Discussion, Tag } from '@/types';
import { Badge } from '@/ui/shadcn/badge';
import { Button } from '@/ui/shadcn/button';
import { Checkbox } from '@/ui/shadcn/checkbox';
import { Field, FieldGroup, FieldLabel } from '@/ui/shadcn/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/shadcn/popover';

const colors: Record<string, string> = {
    gray: 'bg-muted-foreground',
    blue: 'bg-primary',
    teal: 'bg-[oklch(0.65_0.1_200)]',
    green: 'bg-success',
    orange: 'bg-warning',
    red: 'bg-destructive',
};

export function TagLabel({ tag }: { tag: Omit<Tag, 'id'> }) {
    return (
        <Badge variant="outline" className="font-normal">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', colors[tag.color])} />
            {tag.name}
        </Badge>
    );
}

export function TagList({ tags }: { tags?: Tag[] }) {
    if (!tags?.length) {
        return null;
    }

    return (
        <span className="flex flex-wrap gap-1">
            {tags.map((tag) => (
                <TagLabel key={tag.id} tag={tag} />
            ))}
        </span>
    );
}

/** A record's tags, with a form to change them for users who may. */
export default function Tags({ discussion }: { discussion: Discussion }) {
    const [editing, setEditing] = useState(false);
    const { tags, choices } = discussion;

    return (
        <div className="text-foreground flex flex-wrap items-center gap-1">
            <TagList tags={tags} />
            {choices !== null && choices.length > 0 && (
                <Popover open={editing} onOpenChange={setEditing}>
                    <PopoverTrigger asChild>
                        <Button variant="ghost" size="xs" className="text-muted-foreground print:hidden">
                            {tags.length > 0 ? 'Edit tags' : 'Add tags'}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64">
                        <Form
                            action={`/records/${discussion.type}/${discussion.id}/tags`}
                            method="put"
                            options={{ preserveScroll: true }}
                            onSuccess={() => setEditing(false)}
                        >
                            {({ processing }) => (
                                <FieldGroup className="gap-3">
                                    {choices.map((tag) => (
                                        <Field key={tag.id} orientation="horizontal" className="gap-2">
                                            <Checkbox
                                                id={`tag-${tag.id}`}
                                                name="tag_ids[]"
                                                value={String(tag.id)}
                                                defaultChecked={tags.some((current) => current.id === tag.id)}
                                            />
                                            <FieldLabel htmlFor={`tag-${tag.id}`}>
                                                <TagLabel tag={tag} />
                                            </FieldLabel>
                                        </Field>
                                    ))}
                                    <Button type="submit" size="sm" disabled={processing}>
                                        Save tags
                                    </Button>
                                </FieldGroup>
                            )}
                        </Form>
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}
