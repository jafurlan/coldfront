// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Reactive field gating: when a controlling checkbox (a BooleanField, typically
// rendered as a switch) is checked, disable other fields on the same form — mark
// each `inert` (blocks mouse + keyboard) and dim it, *without* clearing its value,
// so toggling back off restores the field untouched.
//
// Relies on the switch dispatching a native `change` event when toggled — see the
// `switchInput` patch in coldfront.ts, which makes the kit switch behave like a
// real checkbox.
//
// Declared on a form-fields wrapper:
//   <div x-data="fieldToggle({ source: 'notify_all', disable: ['users', 'groups'] })">
// `source` and `disable` are Django field names. Each disabled field's wrapper is
// the crispy field container `#div_id_<name>` (crispy_cotton/field.html).

// Alpine ships without bundled types; we only need `data()` here.
type AlpineLike = { data: (name: string, callback: unknown) => void };

type FieldToggleConfig = { source: string; disable: string[] };

// Alpine's `this` isn't typed; cast locally where a magic is needed (matching
// select/comboBox.ts).
type AlpineRoot = { $root: HTMLElement };

export function registerFieldToggle(Alpine: AlpineLike): void {
  Alpine.data('fieldToggle', (config: FieldToggleConfig) => ({
    init() {
      const root = (this as unknown as AlpineRoot).$root;
      const source = root.querySelector<HTMLInputElement>(
        `[name="${config.source}"]`
      );
      const targets = config.disable
        .map((name) => root.querySelector<HTMLElement>(`#div_id_${name}`))
        .filter((el): el is HTMLElement => el !== null);

      const apply = () => {
        const on = Boolean(source?.checked);
        for (const el of targets) {
          el.toggleAttribute('inert', on);
          el.classList.toggle('opacity-50', on);
        }
      };

      apply();
      source?.addEventListener('change', apply);
    },
  }));
}
