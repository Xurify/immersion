import { test, expect } from "bun:test";
import { cleanTitle } from "../lib/engine/title";

test("cleanTitle drops the unread count and the YouTube suffix", () => {
  expect(cleanTitle("(3) Un día en Madrid - YouTube")).toBe("Un día en Madrid");
  expect(cleanTitle("Plain title")).toBe("Plain title");
  expect(cleanTitle("(12)   Spaced out   -  YouTube")).toBe("Spaced out");
});

test("cleanTitle leaves a title alone when only part of the suffix matches", () => {
  expect(cleanTitle("YouTube tips - part 2")).toBe("YouTube tips - part 2");
});

test("cleanTitle drops Rutube watch and shorts suffixes", () => {
  expect(
    cleanTitle(
      "Гуанджоу: путешествие в Китай | Катя Мотовилова - смотреть видео онлайн от «Kate Motovilova» в хорошем качестве, бесплатно опубликованное 7 декабря 2025 года в 14:44:01 00:34:35.",
    ),
  ).toBe("Гуанджоу: путешествие в Китай | Катя Мотовилова");
  expect(
    cleanTitle(
      "Нашли Запасы Оружия У Деда — смотреть короткие видео (Shorts) от МИСТЕР БИСТ на Русском в хорошем качестве и бесплатно на RUTUBE длительность: 00:00:57",
    ),
  ).toBe("Нашли Запасы Оружия У Деда");
  expect(cleanTitle("Пример видео — RUTUBE")).toBe("Пример видео");
});
