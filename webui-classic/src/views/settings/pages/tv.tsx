// The settings of the TV schedule
import { useMemo } from 'react';
import type { SettingDefinition } from '../../../api/settingsTypes';
import { SettingFields } from '../../../components/forms/SettingFields';
import { withSearch } from '../../../lib/settingsSearch';
import { DEVICE_ZONE, deviceZone, MAX_QUALITY, TV_DEFAULTS, zoneNames } from '../../../lib/tvSettings';
import { tvDoc } from '../../../store/docs';
import { Note, Page, useDocForm } from '../form';
import { SyncNote } from './personal';

const DEFINITIONS: SettingDefinition[] = [
  {
    key: 'enabled',
    title: 'Enable the TV schedule',
    type: 'boolean',
    default_value: TV_DEFAULTS.enabled,
    help: 'When disabled, its toolbar button and menu entry are gone, and nothing is fetched from TVmaze.',
  },
  {
    key: 'timezone',
    title: 'Local time',
    type: 'string',
    default_value: TV_DEFAULTS.timezone,
    help: 'The time zone of the days and times in the TV schedule. The rest of the web interface isn’t affected.',
  },
  {
    key: 'quality',
    title: 'Search quality',
    type: 'string',
    default_value: TV_DEFAULTS.quality,
    help: 'Added to searches from the TV schedule, as in “Show name S01E02 1080p”. Leave empty to add nothing.',
  },
];

const TvSettingsForm = () => {
  const form = useDocForm(tvDoc);
  const chosen = form.value.timezone;
  const zones = useMemo(zoneNames, []);
  const definitions = DEFINITIONS.map((def) =>
    def.key === 'timezone'
      ? {
          ...def,
          options: [
            { id: DEVICE_ZONE, name: `Automatic: the zone of this device (${deviceZone()})` },
            // Browsers don't all use the same names, and another device may have chosen one that isn't listed here
            ...(chosen === DEVICE_ZONE || zones.includes(chosen) ? zones : [chosen, ...zones]).map((id) => ({
              id,
              name: id,
            })),
          ],
        }
      : def,
  );

  return (
    <Page form={form}>
      <SyncNote doc={tvDoc} />
      <SettingFields
        definitions={definitions}
        values={{ ...form.value }}
        onChange={(key, v) =>
          form.update((value) => ({
            ...value,
            [key]: key === 'quality' ? String(v).slice(0, MAX_QUALITY) : v,
          }))
        }
      />
      <Note>The sources and filters are chosen in the TV schedule window itself, in each browser.</Note>
    </Page>
  );
};

export const TvPage = withSearch(TvSettingsForm, {
  words: 'tv schedule television episodes series shows tvmaze',
  items: DEFINITIONS.map((def) => ({
    title: def.title,
    help: def.help,
    words: `tv schedule ${def.key === 'timezone' ? 'time zone timezone clock' : def.key === 'quality' ? '1080p 720p 2160p resolution' : 'disable turn off toolbar icon'}`,
    selector: `[data-key="${def.key}"]`,
  })),
});
