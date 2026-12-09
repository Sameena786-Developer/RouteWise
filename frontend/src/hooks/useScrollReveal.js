import { useEffect, useRef, useState } from 'react';

/**
 * Triggers a one-time visibility class when an element scrolls into view.
 */
export function useScrollReveal(options = { threshold: 0.14 }) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setIsVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.unobserve(entry.target);
        }
      });
    }, options);

    observer.observe(element);
    return () => observer.disconnect();
  }, [options.threshold]);

  return { ref, isVisible };
}
