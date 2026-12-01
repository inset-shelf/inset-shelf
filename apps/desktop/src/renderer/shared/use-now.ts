import { useEffect, useState } from "react";

/** Today, kept fresh: date chips and archive date buckets turn at midnight and when the window comes back. */
export const useNow = (): Date => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = (): void => {
      setNow(new Date());
    };

    const timer = setInterval(tick, 60_000);

    window.addEventListener("focus", tick);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);

  return now;
};
