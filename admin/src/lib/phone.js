/** "+254712345678" -> "(+254) 712 345 678". Spreadsheets would turn the bare form into a number such as 2.5E+11. */
export const readablePhone = (text) => text.replace(/^\+254(\d{3})(\d{3})(\d{3})$/, "(+254) $1 $2 $3");
