// Gives the page the icon and the name that the user has chosen

import { create } from 'zustand';
import { getBasePath } from '../api/socket';
import darkIcon from '../assets/icons/dark.png';
import defaultIcon from '../assets/icons/default.png';
import {
  appName,
  DEFAULT_APP_NAME,
  pngSize,
  sanitizeAppIcon,
  webManifest,
  type AppIconSettings,
  type IconChoice,
} from '../lib/appIcon';
import { load, save } from '../lib/storage';
import { appIconDoc, isConnected } from './docs';

const LAST_ICON = 'last-icon';

/** The icons that come with the web UI, with the size of the files */
export const BUILT_IN_ICONS: Record<Exclude<IconChoice, 'own'>, { src: string; width: number; height: number }> = {
  default: { src: defaultIcon, width: 225, height: 225 },
  dark: { src: darkIcon, width: 512, height: 512 },
};

/** The name that the page uses at the moment */
export const useShownName = create(() => ({ name: DEFAULT_APP_NAME }));

/** The picture of a setting */
export const iconPicture = ({ choice, image }: Pick<AppIconSettings, 'choice' | 'image'>) =>
  choice === 'own' ? { src: image, ...pngSize(image) } : BUILT_IN_ICONS[choice];

const complete = (address: string) => new URL(address, document.baseURI).href;

/** Puts a link into the head of the page, in place of any of its kind */
const setLink = (rel: string, href: string, type?: string) => {
  const current = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (current?.href !== href) {
    // A new element, as not every browser notices a changed address
    current?.remove();
    const element = document.createElement('link');
    element.rel = rel;
    if (type) {
      element.type = type;
    }

    element.href = href;
    document.head.append(element);
  }
};

/** Sets a named value in the head of the page */
const setMeta = (name: string, content: string) => {
  let element = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.name = name;
    document.head.append(element);
  }

  element.content = content;
};

const apply = (settings: AppIconSettings) => {
  const name = appName(settings.name);
  const picture = iconPicture(settings);
  const src = complete(picture.src);
  // The browser tab and notifications
  setLink('icon', src, 'image/png');
  // The home screen of Apple devices
  setLink('apple-touch-icon', src);
  setMeta('apple-mobile-web-app-title', name);
  // An app with its own window and icon
  const start = new URL(getBasePath(location.pathname), location.href).href;
  setLink('manifest', webManifest(start, { ...picture, src }, name));
  // The title of the browser tab
  useShownName.setState({ name });
};

/** Shows the icon and name of the logged in user and remembers them for the login page and the next start */
export const showUserIcon = () => {
  // Until the client has answered, the value may be the default of a user who has chosen something else
  if (appIconDoc.getSnapshot().loaded) {
    const { choice, image } = appIconDoc.value;
    const name = appName(appIconDoc.value.name);
    const standard = choice === 'default' && name === DEFAULT_APP_NAME;
    apply(appIconDoc.value);
    save(LAST_ICON, standard ? null : { choice, image: choice === 'own' ? image : '', name });
  }
};

export const initAppIcon = () => {
  // Until a user has logged in, what was used last is shown. Only the picture was remembered earlier.
  const last = load<unknown>(LAST_ICON, null);
  apply(sanitizeAppIcon(typeof last === 'string' ? { image: last } : (last ?? { choice: 'default' })));
  appIconDoc.subscribe(() => {
    if (isConnected()) {
      showUserIcon();
    }
  });
};
