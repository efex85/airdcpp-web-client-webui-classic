// The icon and the name of the web UI. The icon is one of those that come with it, or a picture of the user's own.

/** The coloured AirDC++ icon, the dark one, or the uploaded picture */
export type IconChoice = 'default' | 'dark' | 'own';

export interface AppIconSettings {
  choice: IconChoice;
  /** The user's own picture as a PNG data address, kept also while another icon is chosen; empty if there is none */
  image: string;
  /** What the web UI calls itself on browser tabs and as an app. It can be empty or untidy while it's being typed. */
  name: string;
}

export const DEFAULT_APP_NAME = 'AirDC++ Classic';
export const MAX_APP_NAME = 40;

export const APP_ICON_DEFAULTS: AppIconSettings = { choice: 'default', image: '', name: DEFAULT_APP_NAME };

/** The name to use: the given one without control characters and outer spaces, or the standard one if none is left */
export const appName = (name: unknown): string => {
  const text = typeof name === 'string' ? name.replace(/\p{Cc}+/gu, ' ').trim() : '';
  // Cut between characters, so that no half of an emoji remains
  return Array.from(text).slice(0, MAX_APP_NAME).join('').trim() || DEFAULT_APP_NAME;
};

const PREFIX = 'data:image/png;base64,';

/** Width and height that large pictures are stored with */
export const ICON_SIZE = 192;

/**
 * Longest address that is stored. A PNG of that size stays below it whatever it shows, and the client accepts 256 KiB
 * for each item of user data.
 */
export const MAX_ICON_LENGTH = 200_000;

export const isIcon = (image: unknown): image is string =>
  typeof image === 'string' &&
  image.length <= MAX_ICON_LENGTH &&
  image.startsWith(PREFIX) &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(image.slice(PREFIX.length));

export const sanitizeAppIcon = (value: unknown): AppIconSettings => {
  const stored = value as Partial<AppIconSettings> | null | undefined;
  const image = isIcon(stored?.image) ? stored.image : '';
  // Until there was a choice only a picture was stored, and it was used when there was one
  const choice = stored?.choice ?? 'own';
  return {
    choice: choice === 'dark' ? 'dark' : choice === 'own' && image ? 'own' : 'default',
    image,
    name: appName(stored?.name),
  };
};

/** Width and height of a PNG data address, as its header states them; 0 if it can't be read */
export const pngSize = (address: string): { width: number; height: number } => {
  try {
    // Signature (8 bytes), length and name of the first block (8), then width and height (4 each): 32 characters
    const bytes = atob(address.slice(PREFIX.length, PREFIX.length + 32));
    const number = (at: number) => [0, 1, 2, 3].reduce((sum, i) => sum * 256 + bytes.charCodeAt(at + i), 0);
    return bytes.slice(12, 16) === 'IHDR' ? { width: number(16), height: number(20) } : { width: 0, height: 0 };
  } catch {
    return { width: 0, height: 0 };
  }
};

/**
 * The web app manifest as a data address. Browsers read it when the web UI is added as an app with its own window and
 * icon (Firefox takes the name and the icon from it, not from the tab). With "standalone", Chrome and the browsers
 * built on it install it as an app with its own window (without it they only make a shortcut that opens a tab, with a
 * generic icon), and a phone opens it from the home screen without the address bar.
 *
 * @param start the address of the web UI; a manifest of this kind needs complete addresses
 * @param icon address of the picture, with its size
 * @param name what the app is called
 */
export const webManifest = (
  start: string,
  icon: { src: string; width: number; height: number },
  name = DEFAULT_APP_NAME,
): string => {
  const manifest = {
    name,
    // For places with little room, such as under an icon on a phone
    short_name: name === DEFAULT_APP_NAME ? 'AirDC++' : name,
    // Keeps the app the same one when the name or the icon is changed
    id: start,
    start_url: start,
    scope: start,
    display: 'standalone',
    background_color: '#1f1d23',
    theme_color: '#1f1d23',
    icons: [
      {
        src: icon.src,
        ...(icon.width && icon.height ? { sizes: `${icon.width}x${icon.height}` } : {}),
        type: 'image/png',
      },
    ],
  };
  return `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}`;
};

/** The size that a picture is stored with: it isn't enlarged beyond its longer side */
export const iconSide = (width: number, height: number): number =>
  Math.min(ICON_SIZE, Math.max(1, Math.round(Math.max(width, height))));

/** Where a picture goes in a square: as large as possible, in the middle, with its proportions */
export const fitSquare = (width: number, height: number, side: number) => {
  const scale = side / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { x: Math.round((side - w) / 2), y: Math.round((side - h) / 2), width: w, height: h };
};
