export type SeasonalTheme = "natal" | "ano-novo" | "recesso" | "default";

const manaus = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  timeZone: "America/Manaus",
  month: "2-digit",
  day: "2-digit",
});

export function getManausDay(date = new Date()) {
  return manaus.format(date);
}

export function getSeasonalTheme(
  date = new Date(),
  override?: string | null,
): SeasonalTheme {
  if (override === "default") return "default";
  if (override === "natal" || override === "ano-novo" || override === "recesso")
    return override;
  const day = getManausDay(date).slice(5);
  if (day >= "12-18" && day <= "12-25") return "natal";
  if (day >= "12-26" || day === "01-01") return "ano-novo";
  return day <= "01-06" ? "recesso" : "default";
}

export const greetings = {
  natal: "Feliz Natal",
  "ano-novo": "Feliz Ano Novo",
  recesso: "Recesso forense",
} as const;
