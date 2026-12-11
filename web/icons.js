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
};
function icon(id) {
  return (
    '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[id] +
    '"/></svg>'
  );
}
