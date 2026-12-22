import data from "../public/data/calendar.json";
export const calendar = data;
export const today = new Date().toISOString().slice(0, 10);
export const upcoming = data.events.filter((e) => e.date >= today);
