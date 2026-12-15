// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { Discussion, Tag } from '@/types';
import { Button } from '@/ui/shadcn/button';
import { Checkbox } from '@/ui/shadcn/checkbox';
import { Label } from '@/ui/shadcn/label';

const colors: Record<string, string> = {
    gray: 'bg-muted-foreground',
    blue: 'bg-primary',
    teal: 'bg-info',
    green: 'bg-success',
    orange: 'bg-warning',
    red: 'bg-destructive',
};

export function TagLabel({ tag }: { tag: Omit<Tag, 'id'> }) {
    return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', colors[tag.color])} />
            {tag.name}
        </span>
    );
}

export function TagList({ tags }: { tags?: Tag[] }) {
    if (!tags?.length) {
        return null;
    }

    return (
        <span className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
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

    if (!editing || !choices) {
        return (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <TagList tags={tags} />
                {choices !== null && choices.length > 0 && (
                    <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setEditing(true)}>
                        {tags.length > 0 ? 'Edit tags' : 'Add tags'}
                    </Button>
                )}
            </div>
        );
    }

    return (
        <Form
            action={`/records/${discussion.type}/${discussion.id}/tags`}
            method="put"
            options={{ preserveScroll: true }}
            onSuccess={() => setEditing(false)}
            className="text-foreground flex flex-wrap items-center gap-x-4 gap-y-2"
        >
            {({ processing }) => (
                <>
                    {choices.map((tag) => (
                        <span key={tag.id} className="flex items-center gap-1.5">
                            <Checkbox
                                id={`tag-${tag.id}`}
                                name="tag_ids[]"
                                value={String(tag.id)}
                                defaultChecked={tags.some((current) => current.id === tag.id)}
                            />
                            <Label htmlFor={`tag-${tag.id}`} className="font-normal">
                                <TagLabel tag={tag} />
                            </Label>
                        </span>
                    ))}
                    <span className="flex gap-2">
                        <Button type="submit" size="sm" disabled={processing}>
                            Save tags
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
                            Cancel
                        </Button>
                    </span>
                </>
            )}
        </Form>
    );
}
