const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  wallet: "M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7m18 6h-6v4h6",
  analytics: "M3 3v18h18M7 16v-5m5 5V6m5 10v-8",
  budget: "M10 3a9 9 0 1 0 11 11H10z M13 2v9h9a10 10 0 0 0-9-9z",
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0",
  bell: "M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zm6 3q2 3 4 0",
  up: "M12 20V4m-6 6 6-6 6 6",
  down: "M12 4v16m-6-6 6 6 6-6",
  swap: "M3 7h17l-4-4M21 17H4l4 4",
  back: "m14 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  share: "M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3",
  bolt: "m14 2-10 12h7l-1 8 10-13h-7z",
  plus: "M12 4v16M4 12h16",
  check: "m4 12 5 5L20 6",
  edit: "m4 16 12-12 4 4L8 20l-5 1z",
  close: "m5 5 14 14M19 5 5 19",
  food: "M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 8h3.5",
  bag: "M5 8h14l-1 13H6zm4 0V6a3 3 0 0 1 6 0v2",
  car: "M5 16V11l2-5h10l2 5v5M3 16h18v3h-3v-1H6v1H3zM5 11h14M7 14h1m8 0h1",
  heart:
    "M12 20s-8-4.6-8-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.8C20 15.4 12 20 12 20z",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  wifi: "M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01",
  phone:
    "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm3 17h2",
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zm3 5h6m-6 4h6m-6 4h3",
  house: "M3 11 12 4l9 7M5 10v10h14V10",
  filter: "M4 6h16M7 12h10m-7 6h4",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  download: "M12 4v11m-5-5 5 5 5-5M5 20h14",
  upload: "M12 15V4m-5 5 5-5 5 5M5 20h14",
};
function icon(id) {
  return (
    '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (id === "dots" ? 3 : 1.65) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[id] +
    '"/></svg>'
  );
}
