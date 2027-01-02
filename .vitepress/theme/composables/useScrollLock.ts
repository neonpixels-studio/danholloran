import { watch, onMounted, onUnmounted, type Ref } from "vue";

// Shared by every modal so that one closing never releases a lock another still
// holds, whichever of their watchers runs last.
const lockHolders = new Set<symbol>();

function lock(holder: symbol) {
  lockHolders.add(holder);
  document.body.style.overflow = "hidden";
}

function release(holder: symbol) {
  if (!lockHolders.delete(holder)) {
    return;
  }
  if (lockHolders.size > 0) {
    return;
  }
  document.body.style.overflow = "";
}

/**
 * Stops the page behind a modal dialog from scrolling while `isLocked` is true,
 * releasing on deactivation or unmount.
 */
export function useScrollLock(isLocked: Readonly<Ref<boolean>>) {
  const holder = Symbol("scroll-lock");

  function sync(shouldLock: boolean) {
    if (shouldLock) {
      lock(holder);
      return;
    }
    release(holder);
  }

  watch(isLocked, sync);
  // Not an immediate watcher: that would touch `document` during SSR.
  onMounted(() => sync(isLocked.value));
  onUnmounted(() => release(holder));
}
