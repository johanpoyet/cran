import { ExtensionStorage } from '@bacons/apple-targets';

/** Shared with the widget: see app.config.ts and targets/widget/CranWidget.swift. */
const storage = new ExtensionStorage('group.fr.johanpoyet.cran');
const KEY = 'days';

/** Gives the days to the widget and redraws it; null empties it. Does nothing on Android. */
export function writeWidget(days: string | null): void {
  if (days === null) storage.remove(KEY);
  else storage.set(KEY, days);
  ExtensionStorage.reloadWidget();
}
