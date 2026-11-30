// Which functions the buttons at the bottom of the menu on phones have
import { RotateCcw } from 'lucide-react';
import type { SettingDefinition } from '../../../api/settingsTypes';
import { SettingFields } from '../../../components/forms/SettingFields';
import { equal } from '../../../lib/merge';
import {
  chooseQuick,
  QUICK_DEFAULTS,
  QUICK_FUNCTIONS,
  QUICK_SLOTS,
  type QuickChoice,
  type QuickSlot,
} from '../../../lib/quickAccess';
import { withSearch } from '../../../lib/settingsSearch';
import { quickDoc, tvDoc, useDoc } from '../../../store/docs';
import { Note, Page, useDocForm } from '../form';
import { SyncNote } from './personal';

const OPTIONS = [...QUICK_FUNCTIONS.map((f) => ({ id: f.id, name: f.name })), { id: 'none', name: 'No button' }];

const TITLES = ['First button (left)', 'Second button', 'Third button', 'Fourth button (right)'];

const DEFINITIONS: SettingDefinition[] = QUICK_SLOTS.map((slot, index) => ({
  key: slot,
  title: TITLES[index]!,
  type: 'string',
  default_value: QUICK_DEFAULTS[slot],
  options: OPTIONS,
}));

const QuickAccess = () => {
  const form = useDocForm(quickDoc);
  const tvEnabled = useDoc(tvDoc).enabled;
  const definitions = tvEnabled
    ? DEFINITIONS
    : DEFINITIONS.map((def) => ({
        ...def,
        options: def.options!.map((o) => (o.id === 'tv' ? { ...o, name: `${o.name} (disabled, no button)` } : o)),
      }));
  return (
    <Page form={form}>
      <SyncNote doc={quickDoc} />
      <Note>
        The buttons at the bottom of the menu on phones. Choosing a function that another button has lets the two swap
        places.
      </Note>
      <SettingFields
        definitions={definitions}
        values={{ ...form.value }}
        onChange={(key, v) => form.update((value) => chooseQuick(value, key as QuickSlot, v as QuickChoice))}
      />
      <div className="settings-actions">
        <button
          type="button"
          disabled={equal(form.value, QUICK_DEFAULTS)}
          onClick={() => form.update(() => QUICK_DEFAULTS)}
        >
          <RotateCcw size={13} />
          Default buttons
        </button>
      </div>
    </Page>
  );
};

export const QuickAccessPage = withSearch(QuickAccess, {
  words: 'quick access phone mobile menu buttons shortcuts',
  items: DEFINITIONS.map((def) => ({
    title: def.title,
    words: `mobile quick access ${OPTIONS.map((o) => o.name).join(' ')}`,
    selector: `[data-key="${def.key}"]`,
  })),
});
