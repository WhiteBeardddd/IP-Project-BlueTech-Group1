/** `YYYY-MM-DD` (Postgres `date`). */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** `HH:MM` or `HH:MM:SS` (Postgres `time`). */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
export const ISO_DATE_MESSAGE = '$property must be a date in YYYY-MM-DD format';
export const TIME_MESSAGE = '$property must be a time in HH:MM or HH:MM:SS format';
