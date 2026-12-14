export type Country = { code: string; name: string; currency: string };

export const COUNTRIES: Country[] = [
  ["AF", "Afghanistan", "AFN"], ["AR", "Argentina", "ARS"], ["AU", "Australia", "AUD"], ["AT", "Austria", "EUR"],
  ["BD", "Bangladesh", "BDT"], ["BE", "Belgium", "EUR"], ["BR", "Brazil", "BRL"], ["CA", "Canada", "CAD"],
  ["CL", "Chile", "CLP"], ["CN", "China", "CNY"], ["CO", "Colombia", "COP"], ["CZ", "Czechia", "CZK"],
  ["DK", "Denmark", "DKK"], ["EG", "Egypt", "EGP"], ["ET", "Ethiopia", "ETB"], ["FI", "Finland", "EUR"],
  ["FR", "France", "EUR"], ["DE", "Germany", "EUR"], ["GH", "Ghana", "GHS"], ["GR", "Greece", "EUR"],
  ["HK", "Hong Kong", "HKD"], ["HU", "Hungary", "HUF"], ["IN", "India", "INR"], ["ID", "Indonesia", "IDR"],
  ["IE", "Ireland", "EUR"], ["IL", "Israel", "ILS"], ["IT", "Italy", "EUR"], ["JP", "Japan", "JPY"],
  ["KE", "Kenya", "KES"], ["KR", "South Korea", "KRW"], ["MY", "Malaysia", "MYR"], ["MX", "Mexico", "MXN"],
  ["MA", "Morocco", "MAD"], ["NP", "Nepal", "NPR"], ["NL", "Netherlands", "EUR"], ["NZ", "New Zealand", "NZD"],
  ["NG", "Nigeria", "NGN"], ["NO", "Norway", "NOK"], ["PK", "Pakistan", "PKR"], ["PH", "Philippines", "PHP"],
  ["PL", "Poland", "PLN"], ["PT", "Portugal", "EUR"], ["QA", "Qatar", "QAR"], ["RO", "Romania", "RON"],
  ["RU", "Russia", "RUB"], ["SA", "Saudi Arabia", "SAR"], ["SG", "Singapore", "SGD"], ["ZA", "South Africa", "ZAR"],
  ["ES", "Spain", "EUR"], ["LK", "Sri Lanka", "LKR"], ["SE", "Sweden", "SEK"], ["CH", "Switzerland", "CHF"],
  ["TW", "Taiwan", "TWD"], ["TZ", "Tanzania", "TZS"], ["TH", "Thailand", "THB"], ["TR", "Turkey", "TRY"],
  ["UG", "Uganda", "UGX"], ["UA", "Ukraine", "UAH"], ["AE", "United Arab Emirates", "AED"], ["GB", "United Kingdom", "GBP"],
  ["US", "United States", "USD"], ["VN", "Vietnam", "VND"],
].map(([code, name, currency]) => ({ code, name, currency }));

export const CURRENCIES = [...new Set(COUNTRIES.map((country) => country.currency))].sort();

export function countryOf(code: string): Country | undefined {
  return COUNTRIES.find((country) => country.code === code.toUpperCase());
}

export function currencyOf(code: string, fallback = "USD"): string {
  const next = code.toUpperCase();
  return CURRENCIES.includes(next) ? next : fallback;
}
