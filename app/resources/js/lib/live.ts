// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/** False when the site was built without Reverb's settings. Pages then refresh on a timer where they have to. */
export const live = Boolean(import.meta.env.VITE_REVERB_APP_KEY);
