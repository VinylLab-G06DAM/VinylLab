function reservationEnd(date, start, duration) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Introduce una fecha con formato AAAA-MM-DD.");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("La fecha no es válida.");
  }
  if (!/^\d{2}:\d{2}$/.test(start)) throw new Error("Introduce una hora con formato HH:MM.");
  const [hour, minute] = start.split(":").map(Number);
  if (hour > 23 || minute > 59 || !Number.isInteger(duration) || duration <= 0) {
    throw new Error("La hora o la duración no son válidas.");
  }
  const end = hour * 60 + minute + duration;
  if (hour * 60 + minute < 600 || end > 1200) {
    throw new Error("La reserva debe transcurrir entre las 10:00 y las 20:00.");
  }
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}:00`;
}

module.exports = { reservationEnd };
