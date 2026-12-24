import styles from "./login.module.css";

const monthName = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  timeZone: "UTC",
});

export function SeasonalCalendarBadge({ day }: { day: string }) {
  const month = monthName.format(new Date(day + "T12:00:00Z"));
  return (
    <time
      className={styles.calendar}
      dateTime={day}
      aria-label={day.slice(8) + " de " + month + " de " + day.slice(0, 4)}
    >
      <span aria-hidden="true" className={styles.binding} />
      <span className={styles.month}>{month}</span>
      <strong>{day.slice(8)}</strong>
    </time>
  );
}
