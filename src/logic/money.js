// The sums behind Fair Share. Money is counted in paise, as whole numbers, never as rupees with decimals:
// in JavaScript 0.1 + 0.2 is 0.30000000000000004, but 10 + 20 is exactly 30. Nothing in this file draws
// anything, so check.mjs can test it on your computer, without a phone.

export const RUPEE = '\u20B9';                 // the rupee sign, written so that this file stays plain ASCII
export const TIPS = [0, 5, 10, 15];            // the tip choices, in per cent
export const MAX_PEOPLE = 50;
export const MAX_BILL_PAISE = 10000000;        // one lakh rupees: 1,00,000.00

// Read the bill amount typed in the box, and give back { paise, error }.
export function readAmount(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return { paise: 0, error: 'Enter the bill amount.' };
  }

  const cleaned = trimmed.replace(/[\s,]/g, '');
  if (!cleaned) {
    return { paise: 0, error: 'Enter an amount like 1250 or 1250.50.' };
  }

  if (cleaned.startsWith('-')) {
    return { paise: 0, error: 'The amount cannot be below zero.' };
  }

  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) {
    return { paise: 0, error: 'Enter an amount like 1250 or 1250.50.' };
  }

  const [whole = '0', frac = ''] = cleaned.split('.');
  const paise = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0'));

  if (paise === 0) {
    return { paise: 0, error: 'The bill must be more than zero.' };
  }

  if (paise > MAX_BILL_PAISE) {
    return { paise: 0, error: 'That is more than this app can split.' };
  }

  return { paise, error: '' };
}

// Read the number of people, and give back { people, error }.
export function readPeople(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return { people: 0, error: 'Enter how many people are paying.' };
  }

  if (trimmed.startsWith('-')) {
    return { people: 0, error: 'The number of people cannot be below zero.' };
  }

  if (!/^\d+$/.test(trimmed)) {
    return { people: 0, error: 'Use a whole number of people, like 4.' };
  }

  const people = Number(trimmed);
  if (people === 0) {
    return { people: 0, error: 'At least one person has to pay.' };
  }

  if (people > MAX_PEOPLE) {
    return { people: 0, error: 'This app splits between 50 people at most.' };
  }

  return { people, error: '' };
}

// Done for you: the - and + buttons. The number in the box, moved by step and kept between 1 and MAX_PEOPLE,
// as text for the box. If the box does not hold a whole number, it starts again from 1.
export function stepPeople(text, step) {
  const now = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 1;
  return String(Math.min(MAX_PEOPLE, Math.max(1, now + step)));
}

// Split the bill in whole paise.
export function splitBill({ billPaise, tipPercent, people, roundUp }) {
  const tipPaise = Math.round((billPaise * tipPercent) / 100);
  const totalPaise = billPaise + tipPaise;

  if (!roundUp) {
    const eachPaise = Math.floor(totalPaise / people);
    const onePaisaMore = totalPaise % people;
    return { tipPaise, totalPaise, eachPaise, onePaisaMore, extraPaise: 0 };
  }

  const rupeeStep = people * 100;
  const eachRupees = Math.floor((totalPaise + rupeeStep - 1) / rupeeStep);
  const eachPaise = eachRupees * 100;
  const extraPaise = eachPaise * people - totalPaise;

  return { tipPaise, totalPaise, eachPaise, onePaisaMore: 0, extraPaise };
}

// Paise as rupees for the screen, with the rupee sign, Indian commas and two decimals.
export function formatRupees(paise) {
  const whole = Math.floor(paise / 100);
  const frac = String(paise % 100).padStart(2, '0');
  const digits = String(whole);

  if (digits.length <= 3) {
    return `${RUPEE}${digits}.${frac}`;
  }

  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${RUPEE}${rest},${last3}.${frac}`;
}
