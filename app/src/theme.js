import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, PlatformColor, useColorScheme } from 'react-native';
import { DarkTheme, DefaultTheme } from '@react-navigation/native';
import { storage } from './AuthContext';

const MODE_KEY = 'theme_mode';
const SCHEME_KEY = 'theme_scheme';

// Each scheme only picks an accent and a background per mode; every other token is derived in buildPalette.
export const SCHEMES = [
  { key: 'default', name: 'CBRverse', dark: ['#2f6ae8', '#111111'], light: ['#2f63d8', '#f7f8fc'] },
  { key: 'dynamic', name: 'Dinámico', dark: ['#2f6ae8', '#111111'], light: ['#2f63d8', '#f7f8fc'] },
  { key: 'cappuccino', name: 'Capuchino', dark: ['#d4a373', '#1c1713'], light: ['#8b5e34', '#faf6f1'] },
  { key: 'greenApple', name: 'Manzana verde', dark: ['#7bd389', '#101612'], light: ['#2e7d32', '#f4faf4'] },
  { key: 'lavender', name: 'Lavanda', dark: ['#b39ddb', '#15121c'], light: ['#6a4fb3', '#f8f5fd'] },
  { key: 'midnightDusk', name: 'Crepúsculo de medianoche', dark: ['#f06292', '#16151d'], light: ['#bb2c64', '#fbf6f8'] },
  { key: 'nord', name: 'Norteño', dark: ['#88c0d0', '#2e3440'], light: ['#4f74a0', '#eceff4'] },
  { key: 'strawberry', name: 'Daiquiri de fresa', dark: ['#ff6b8b', '#1a1013'], light: ['#d6336c', '#fff5f7'] },
  { key: 'tako', name: 'Tako', dark: ['#f3b375', '#26213a'], light: ['#66577e', '#f6f3fa'] },
  { key: 'navy', name: 'Azul marino', dark: ['#64b5f6', '#0a1626'], light: ['#1565c0', '#f2f6fb'] },
  { key: 'tidal', name: 'Marea', dark: ['#4dd0c4', '#0b1a1c'], light: ['#00796b', '#f0f8f7'] },
  { key: 'yinyang', name: 'Yin yang', dark: ['#ffffff', '#000000'], light: ['#000000', '#ffffff'] },
  { key: 'yotsuba', name: 'Yotsuba', dark: ['#ffab70', '#1d1612'], light: ['#c2541c', '#fff7f2'] },
  { key: 'tokyoNight', name: 'Tokyo Night', dark: ['#7aa2f7', '#1a1b26'], light: ['#34548a', '#e1e2e7'] },
  { key: 'monochrome', name: 'Monocromo', dark: ['#cfcfcf', '#141414'], light: ['#3a3a3a', '#f5f5f5'] },
];

export const THEME_MODES = {
  system: { label: 'Sistema', icon: 'phone-portrait-outline' },
  light: { label: 'Claro', icon: 'sunny-outline' },
  dark: { label: 'Oscuro', icon: 'moon-outline' },
};

// Material You colors come from the wallpaper; Android exposes them from 12 (API 31).
export const DYNAMIC_SUPPORTED = Platform.OS === 'android' && Platform.Version >= 31;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const luminance = (h) => {
  const [r, g, b] = hex(h).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// Text on an accent: white or near-black, whichever reads better (WCAG contrast).
const readableOn = (bg) => (1.05 / (luminance(bg) + 0.05) >= (luminance(bg) + 0.05) / 0.056 ? '#ffffff' : '#111111');

function buildPalette([primary, background], dark) {
  const text = dark ? '#f2f2f4' : '#17171c';
  return {
    background,
    surface: mix(background, text, 0.06),
    surfaceHigh: mix(background, text, 0.11),
    border: mix(background, text, 0.14),
    text,
    textSecondary: mix(text, background, 0.25),
    textMuted: mix(text, background, 0.5),
    primary,
    onPrimary: readableOn(primary),
    danger: dark ? '#ff6b6b' : '#d32f2f',
  };
}

const sys = (name) => PlatformColor(`@android:color/${name}`);
const dynamicPalette = (dark) =>
  dark
    ? {
        background: sys('system_neutral1_900'),
        surface: sys('system_neutral1_800'),
        surfaceHigh: sys('system_neutral2_700'),
        border: sys('system_neutral2_700'),
        text: sys('system_neutral1_50'),
        textSecondary: sys('system_neutral2_200'),
        textMuted: sys('system_neutral2_400'),
        primary: sys('system_accent1_200'),
        onPrimary: sys('system_accent1_800'),
        danger: '#ff6b6b',
      }
    : {
        background: sys('system_neutral1_10'),
        surface: sys('system_neutral1_50'),
        surfaceHigh: sys('system_neutral2_100'),
        border: sys('system_neutral2_200'),
        text: sys('system_neutral1_900'),
        textSecondary: sys('system_neutral2_700'),
        textMuted: sys('system_neutral2_500'),
        primary: sys('system_accent1_600'),
        onPrimary: sys('system_accent1_0'),
        danger: '#d32f2f',
      };

export const paletteFor = (scheme, dark) =>
  scheme.key === 'dynamic' && DYNAMIC_SUPPORTED
    ? dynamicPalette(dark)
    : buildPalette(dark ? scheme.dark : scheme.light, dark);

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState('system');
  const [schemeKey, setSchemeState] = useState('default');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([storage.getItemAsync(MODE_KEY), storage.getItemAsync(SCHEME_KEY)])
      .then(([m, s]) => {
        if (m) setModeState(m);
        if (s && SCHEMES.some((x) => x.key === s)) setSchemeState(s);
      })
      .finally(() => setLoaded(true));
  }, []);

  const dark = mode === 'system' ? systemScheme !== 'light' : mode === 'dark';
  const value = useMemo(() => {
    const scheme = SCHEMES.find((s) => s.key === schemeKey) ?? SCHEMES[0];
    // React Navigation parses its theme colors as strings, so it always gets a plain palette.
    const plain = buildPalette(dark ? scheme.dark : scheme.light, dark);
    const colors = paletteFor(scheme, dark);
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      colors,
      dark,
      mode,
      schemeKey,
      setMode: (m) => {
        setModeState(m);
        storage.setItemAsync(MODE_KEY, m);
      },
      setScheme: (s) => {
        setSchemeState(s);
        storage.setItemAsync(SCHEME_KEY, s);
      },
      navTheme: {
        ...base,
        colors: {
          ...base.colors,
          primary: plain.primary,
          background: plain.background,
          card: plain.background,
          text: plain.text,
          border: plain.border,
        },
      },
    };
  }, [dark, mode, schemeKey]);

  if (!loaded) return null; // a quick local read; avoids flashing the wrong theme
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

// Styles that depend on the palette: pass a module-level `(colors) => StyleSheet.create(...)`.
export function useThemedStyles(makeStyles) {
  const { colors } = useTheme();
  return useMemo(() => makeStyles(colors), [colors, makeStyles]);
}
