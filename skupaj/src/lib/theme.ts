// Topla, umirjena paleta: krem podlaga, terakota za »pri meni«, žajbelj za »pri drugem staršu«.
export const colors = {
  bg: '#F7F3EE',
  surface: '#FFFFFF',
  bgAlt: '#EFE9E1',
  border: '#E8E1D7',
  borderStrong: '#D2C8BA',
  ink: '#1F1B17',
  body: '#3A342D',
  muted: '#655C51',
  faint: '#776E63',
  accent: '#B4532B',
  accentDark: '#8F3E1C',
  accentSoft: '#F7E7DB',
  accentSoftBorder: '#EBC9B1',
  other: '#E2ECE5',
  otherBorder: '#BCD2C3',
  otherInk: '#1D3A2A',
  warnBg: '#FDF4E4',
  warnBorder: '#EBD3A2',
  warnInk: '#6A4A0C',
  okBg: '#E6F0E7',
  okInk: '#22502B',
  errBg: '#F9E6E3',
  errInk: '#7A2A22',
};

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };

/** Mehka senca za kartice in gumbe (splet in telefon). */
export const shadow = {
  card: {
    shadowColor: '#1F1B17',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  button: {
    shadowColor: '#8F3E1C',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
};

export const fonts = {
  // Na spletu uporabimo pisave strani; na telefonu sistemske, dokler ne dodamo datotek pisav.
  heading: 'Newsreader, Georgia, serif',
  body: 'Work Sans, system-ui, sans-serif',
};
