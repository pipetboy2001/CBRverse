// Textos cortos para mostrar un número en poco espacio.

// "Thor #802" -> "#802"; "#1 – #16 · Parte 2" -> "Parte 2"; sin nada más corto, el título entero.
export function issueLabel(title) {
  const numbers = title.match(/#\s?\d+(?:\.\d+)?/g) ?? [];
  if (numbers.length === 1) return numbers[0].replace(/\s/, '');
  return title.split(' · ').pop();
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const UNITS = { m: 'min', h: 'h' };

// Fechas como las escribe marmota: "10 horas ago", "26 de diciembre de 2026" o "2026-12-26 11:59:46".
export function releaseLabel(date, now = new Date()) {
  const ago = date.match(/^(\d+)\s+(\S+)\s+ago$/i);
  if (ago) return `hace ${ago[1]} ${UNITS[ago[2][0].toLowerCase()] ?? ago[2]}`;
  const long = date.match(/^(\d+) de (\p{L}{3})\p{L}* de (\d{4})/u);
  const iso = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const [year, month, day] = long ? [long[3], MONTHS.indexOf(long[2].toLowerCase()), long[1]] : iso ? [iso[1], iso[2] - 1, iso[3]] : [];
  if (!MONTHS[month]) return '';
  return `${Number(day)} ${MONTHS[month]}${Number(year) === now.getFullYear() ? '' : ` ${year}`}`;
}
