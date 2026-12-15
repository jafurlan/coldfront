// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

export interface WorkData {
    id: number;
    title: string;
    details: string;
    url: string;
}

export default function Work({ work }: { work: WorkData }) {
    return (
        <div className="min-w-0">
            <p className="font-medium text-pretty">
                {work.url ? (
                    <a href={work.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {work.title}
                    </a>
                ) : (
                    work.title
                )}
            </p>
            <p className="text-muted-foreground">{work.details}</p>
        </div>
    );
}
