// Keep in-page navigation inside the shell's scroll area, including on mobile.
export function scrollHomeSection(id: string): void {
  const target = document.getElementById(id);
  const container = target?.closest(".app-content-scroll");
  if (!(target instanceof HTMLElement) || !(container instanceof HTMLElement)) return;
  container.scrollTo({
    top:
      container.scrollTop +
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top -
      16,
    behavior: "instant",
  });
  (target.querySelector("summary") ?? target).focus({ preventScroll: true });
}
