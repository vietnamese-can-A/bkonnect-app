import { useCallback, useRef } from 'react';
import type { ScrollView, View } from 'react-native';

// Takes the user from the end of a long form back to the field that needs fixing.
// Attach `scroll` to the ScrollView and `content` to a single View that wraps everything inside it.
export function useFieldScroll() {
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const fields = useRef(new Map<string, View>());

  const register = useCallback((name: string) => (view: View | null) => {
    if (view) fields.current.set(name, view);
    else fields.current.delete(name);
  }, []);
  const showField = useCallback((name: string) => {
    const field = fields.current.get(name);
    if (!field || !content.current) return;
    field.measureLayout(content.current, (_x, y) => {
      scroll.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
    });
  }, []);
  return { scroll, content, register, showField };
}
