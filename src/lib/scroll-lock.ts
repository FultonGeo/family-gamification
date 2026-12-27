"use client";

let locked = false;
let savedScrollY = 0;

export function setBodyScrollLocked(shouldLock: boolean): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  if (shouldLock && !locked) {
    locked = true;
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    if (scrollbarW > 0) {
      document.body.style.paddingRight = `${scrollbarW}px`;
    }
  } else if (!shouldLock && locked) {
    locked = false;
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    document.body.style.paddingRight = "";
    window.scrollTo(0, savedScrollY);
  }
}

/**
 * Watches the DOM for any active full-screen overlay/modal (`.fixed.inset-0`)
 * and locks the underlying page scroll until all overlays close.
 */
export function installGlobalModalScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};

  const check = () => {
    const hasModal = Boolean(document.querySelector(".fixed.inset-0"));
    setBodyScrollLocked(hasModal);
  };

  check();

  const observer = new MutationObserver(check);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });

  return () => {
    observer.disconnect();
    setBodyScrollLocked(false);
  };
}
