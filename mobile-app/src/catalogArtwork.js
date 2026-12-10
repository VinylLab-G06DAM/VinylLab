const vinylArtwork = [
  require("../assets/figma/disc-azul-profundo.png"),
  require("../assets/figma/disc-concrete-garden.png"),
  require("../assets/figma/disc-verano-lento.png"),
  require("../assets/figma/disc-midnight-pressing.png"),
  require("../assets/figma/disc-tarde-de-sal.png"),
  require("../assets/figma/disc-mareas.png"),
];

const serviceArtwork = {
  cleaning: require("../assets/figma/service-limpieza-profesional.png"),
  turntable: require("../assets/figma/service-calibracion-tocadiscos.png"),
  collection: require("../assets/figma/service-valoracion-colecciones.png"),
  advice: require("../assets/figma/service-asesoramiento-musical.png"),
  digitizing: require("../assets/figma/service-digitalizacion-discos.png"),
  listening: require("../assets/figma/service-cabina-escucha.png"),
};

function normalized(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function artworkForVinyl(item) {
  const name = normalized(item?.name);
  const figmaNames = ["azul profundo", "concrete garden", "verano lento", "midnight pressing", "tarde de sal", "mareas"];
  const figmaIndex = figmaNames.indexOf(name);
  if (figmaIndex >= 0) return vinylArtwork[figmaIndex];

  const genre = normalized(item?.genre);
  const genreIndex = { jazz: 0, rock: 1, pop: 2, electronic: 3, electronica: 3, soul: 4, clasica: 5 }[genre];
  if (genreIndex != null) return vinylArtwork[genreIndex];

  const idIndex = Number.isInteger(item?.id) && item.id > 0 ? item.id - 1 : 0;
  return vinylArtwork[idIndex % vinylArtwork.length];
}

export function artworkForService(item) {
  const name = normalized(item?.name);
  if (/limpieza|ultrasonido/.test(name)) return serviceArtwork.cleaning;
  if (/tocadiscos|calibracion|revision/.test(name)) return serviceArtwork.turntable;
  if (/tasacion|valoracion|coleccion/.test(name)) return serviceArtwork.collection;
  if (/asesoramiento/.test(name)) return serviceArtwork.advice;
  if (/digitalizacion|grabacion/.test(name)) return serviceArtwork.digitizing;
  if (/escucha|cabina/.test(name)) return serviceArtwork.listening;

  const fallback = [serviceArtwork.cleaning, serviceArtwork.turntable, serviceArtwork.collection,
    serviceArtwork.advice, serviceArtwork.digitizing, serviceArtwork.listening];
  const idIndex = Number.isInteger(item?.id) && item.id > 0 ? item.id - 1 : 0;
  return fallback[idIndex % fallback.length];
}

export const homeServiceHighlights = [
  { id: 1, name: "Limpieza profesional", price: 25, artwork: require("../assets/figma/home-service-cleaning.png") },
  { id: 2, name: "Calibración de tocadiscos", price: 40, artwork: require("../assets/figma/home-service-turntable.png") },
];

export const homeVinylHighlights = [
  {
    id: "azul-profundo", name: "Azul Profundo", author: "Marta Salas",
    price: "28 € · Alq. 5 €", availability: "Disponible", artwork: vinylArtwork[0],
  },
  {
    id: "concrete-garden", name: "Concrete Garden", author: "The Pale Hours",
    price: "32 € · Alq. 6 €", availability: "Disponible", artwork: vinylArtwork[1],
  },
  {
    id: "verano-lento", name: "Verano Lento", author: "Nube Nueve",
    price: "24 € · Alq. 4 €", availability: "Disponible", artwork: vinylArtwork[2],
  },
  {
    id: "midnight-pressing", name: "Midnight Pressing", author: "Kaito Mori",
    price: "45 € · Alq. 7 €", availability: "1 ejemplar", artwork: vinylArtwork[3],
  },
];
