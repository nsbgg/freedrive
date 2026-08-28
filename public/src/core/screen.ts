let wakeLock: WakeLockSentinel | null = null;
let navigationActive = false;

export async function enableAlwaysOn(): Promise<void> {
  navigationActive = true;

  if (!("wakeLock" in navigator)) {
    console.warn("Wake Lock API is not supported in this browser.");
    return;
  }

  try {
    wakeLock = await navigator.wakeLock.request("screen");

    wakeLock.addEventListener("release", () => {
      console.log("Wake lock released");
      wakeLock = null;
    });

    // console.log("Screen wake lock active");
  } catch (error) {
    console.warn("Could not enable wake lock:", error);
  }
}

export async function disableAlwaysOn(): Promise<void> {
  navigationActive = false;

  if (wakeLock !== null) {
    await wakeLock.release();
    wakeLock = null;
  }
}

document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible" && navigationActive) {
    await enableAlwaysOn();
  }
});