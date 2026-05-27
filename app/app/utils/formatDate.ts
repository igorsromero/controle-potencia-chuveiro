export function formatDate(input: string): string {
    const [datePart, timePart] = input.split(" ");
    const [year, month, day] = datePart.split("-");
    const time = timePart?.substring(0, 5) || ''; // HH:MM (sem segundos)

    return `${day}/${month}/${year} - ${time}`;
}