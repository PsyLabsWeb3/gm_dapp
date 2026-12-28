// Maya lore of the home world, kept free of three.js so it can be tested.

const dayNames = ['Imix', "Ik'", "Ak'bal", "K'an", 'Chikchan', 'Kimi', "Manik'", 'Lamat', 'Muluk', 'Ok',
  'Chuwen', 'Eb', 'Ben', 'Ix', 'Men', 'Kib', 'Kaban', "Etz'nab", 'Kawak', 'Ajaw']
const monthNames = ['Pop', 'Wo', 'Sip', "Sotz'", 'Sek', 'Xul', "Yaxk'in", 'Mol', "Ch'en", 'Yax', "Sak'",
  'Keh', 'Mak', "K'ank'in", 'Muwan', 'Pax', "K'ayab", "Kumk'u", 'Wayeb']

// Long Count, Tzolk'in and Haab' of the visitor's calendar date (GMT correlation, 584283).
export function mayaDate(date: Date) {
  const unixDays = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  const days = unixDays + 2_440_588 - 584_283
  // Day zero was 4 Ajaw 8 Kumk'u.
  const year = (days + 348) % 365
  return {
    longCount: [
      Math.floor(days / 144_000),
      Math.floor(days / 7200) % 20,
      Math.floor(days / 360) % 20,
      Math.floor(days / 20) % 18,
      days % 20,
    ],
    tzolkin: `${((days + 3) % 13) + 1} ${dayNames[(days + 19) % 20]}`,
    haab: `${year % 20} ${monthNames[Math.floor(year / 20)]}`,
  }
}
