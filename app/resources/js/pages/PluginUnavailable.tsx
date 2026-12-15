// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import Notice from '@/ui/notice';

export default function PluginUnavailable() {
    return (
        <Notice
            tone="danger"
            title="This page didn't load"
            message="The plugin that provides it has a problem. The rest of ColdFront still works."
        />
    );
}
